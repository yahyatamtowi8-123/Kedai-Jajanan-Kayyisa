import type {
  CustomerAccount,
  Expense,
  Order,
  Product,
  RewardClaim,
  StoreSettings,
} from '../types';
import { isValidAppsScriptUrl } from './business';

export interface SpreadsheetSyncPayload {
  action: 'sync_all';
  syncedAt: string;
  storeName: string;
  products: Product[];
  orders: Order[];
  customers: CustomerAccount[];
  expenses: Expense[];
  rewardClaims: RewardClaim[];
  deletedIds?: string[];
  settings?: StoreSettings;
}

export interface AppsScriptPullData {
  products?: Product[];
  orders?: Order[];
  customers?: CustomerAccount[];
  expenses?: Expense[];
  rewardClaims?: RewardClaim[];
  deletedIds?: string[];
  settings?: Partial<StoreSettings>;
}

export const GOOGLE_APPS_SCRIPT_CODE = `// Google Apps Script (Realtime Bidirectional Merge Sync) - Kedai Jajanan Kayyisa
// 1. Buka Google Spreadsheet -> Extensions -> Apps Script
// 2. Tempel seluruh kode ini -> Save -> Deploy -> New deployment -> Web app
// 3. Execute as: Me | Who has access: Anyone -> Deploy & salin URL Web App (/exec)

function getOrCreateSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#FDF2F8');
  }
  return sheet;
}

function writeRows_(ss, name, headers, rows) {
  var sheet = getOrCreateSheet_(ss, name, headers);
  sheet.clearContents();
  sheet.appendRow(headers);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#FDF2F8');
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
}

function readJsonRecords_(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var jsonCol = headers.indexOf('RawJSON');
  var out = [];
  for (var i = 1; i < values.length; i++) {
    if (jsonCol >= 0 && values[i][jsonCol]) {
      try {
        out.push(JSON.parse(String(values[i][jsonCol])));
      } catch (err) {}
    }
  }
  return out;
}

function mergeDeletedIds_(ss, incomingDeleted) {
  var existing = readJsonRecords_(ss, 'Deleted_IDs');
  var map = {};
  for (var i = 0; i < existing.length; i++) {
    if (existing[i] && existing[i].id) map[existing[i].id] = existing[i];
  }
  if (Array.isArray(incomingDeleted)) {
    var now = new Date().toISOString();
    for (var j = 0; j < incomingDeleted.length; j++) {
      var id = String(incomingDeleted[j] || '').trim();
      if (id && !map[id]) {
        map[id] = { id: id, deletedAt: now };
      }
    }
  }
  var list = Object.keys(map).map(function (k) { return map[k]; }).slice(-500);
  writeRows_(
    ss,
    'Deleted_IDs',
    ['ID', 'DeletedAt', 'RawJSON'],
    list.map(function (item) {
      return [item.id, item.deletedAt || '', JSON.stringify(item)];
    })
  );
  var deletedMap = {};
  for (var m = 0; m < list.length; m++) {
    deletedMap[list[m].id] = true;
  }
  return deletedMap;
}

function mergeRecords_(existing, incoming, deletedMap) {
  var map = {};
  for (var i = 0; i < existing.length; i++) {
    var ex = existing[i];
    if (!ex || !ex.id || deletedMap[ex.id]) continue;
    map[ex.id] = ex;
  }
  for (var j = 0; j < incoming.length; j++) {
    var inc = incoming[j];
    if (!inc || !inc.id || deletedMap[inc.id]) continue;
    var cur = map[inc.id];
    if (!cur) {
      map[inc.id] = inc;
      continue;
    }
    var curTs = cur.updatedAt || cur.claimedAt || cur.createdAt || '';
    var incTs = inc.updatedAt || inc.claimedAt || inc.createdAt || '';
    if (!curTs || (incTs && incTs >= curTs)) {
      map[inc.id] = inc;
    }
  }
  return Object.keys(map).map(function (k) { return map[k]; });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var deletedMap = mergeDeletedIds_(ss, payload.deletedIds);

    if (Array.isArray(payload.products)) {
      var mergedProducts = mergeRecords_(readJsonRecords_(ss, 'Produk'), payload.products, deletedMap);
      writeRows_(
        ss,
        'Produk',
        ['ID', 'Nama Produk', 'Kategori', 'Harga Jual', 'Modal HPP', 'Status', 'Deskripsi', 'Dibuat', 'RawJSON'],
        mergedProducts.map(function (p) {
          return [p.id, p.name, p.category, p.price, p.costPrice, p.available ? 'Tersedia' : 'Habis', p.description || '', p.createdAt || '', JSON.stringify(p)];
        })
      );
    }

    if (Array.isArray(payload.orders)) {
      var mergedOrders = mergeRecords_(readJsonRecords_(ss, 'Pesanan'), payload.orders, deletedMap);
      mergedOrders.sort(function (a, b) {
        return (b.createdAt || '') > (a.createdAt || '') ? 1 : -1;
      });
      writeRows_(
        ss,
        'Pesanan',
        ['ID', 'No Order', 'Tanggal', 'Nama Pemesan', 'No WhatsApp', 'Sumber', 'Tipe', 'Alamat', 'Pembayaran', 'Daftar Item', 'Total Omzet', 'Total HPP', 'Status', 'Catatan', 'RawJSON'],
        mergedOrders.map(function (o) {
          var itemStr = (o.items || []).map(function (it) { return it.quantity + 'x ' + it.name; }).join(', ');
          return [o.id, o.orderNumber, o.createdAt, o.customerName, "'" + (o.customerWhatsapp || ''), o.source, o.orderType, o.deliveryAddress || '', o.paymentMethod, itemStr, o.totalAmount, o.totalCost, o.status, o.notes || '', JSON.stringify(o)];
        })
      );
    }

    if (Array.isArray(payload.customers)) {
      var mergedCustomers = mergeRecords_(readJsonRecords_(ss, 'Pelanggan'), payload.customers, deletedMap);
      writeRows_(
        ss,
        'Pelanggan',
        ['ID', 'Username', 'Nama Lengkap', 'No HP', 'Alamat Lengkap', 'Tanggal Daftar', 'RawJSON'],
        mergedCustomers.map(function (c) {
          return [c.id, c.username || '', c.name, "'" + (c.phone || ''), c.address || '', c.createdAt || '', JSON.stringify(c)];
        })
      );
    }

    if (Array.isArray(payload.expenses)) {
      var mergedExpenses = mergeRecords_(readJsonRecords_(ss, 'Pengeluaran'), payload.expenses, deletedMap);
      writeRows_(
        ss,
        'Pengeluaran',
        ['ID', 'Tanggal', 'Keterangan', 'Kategori', 'Nominal', 'Catatan', 'RawJSON'],
        mergedExpenses.map(function (ex) {
          return [ex.id, ex.date, ex.title, ex.category, ex.amount, ex.notes || '', JSON.stringify(ex)];
        })
      );
    }

    if (Array.isArray(payload.rewardClaims)) {
      var mergedClaims = mergeRecords_(readJsonRecords_(ss, 'Klaim_Reward'), payload.rewardClaims, deletedMap);
      writeRows_(
        ss,
        'Klaim_Reward',
        ['ID', 'Bulan', 'Juara', 'Nama Pemesan', 'No HP', 'Hadiah', 'Kode Voucher', 'Waktu Klaim', 'RawJSON'],
        mergedClaims.map(function (rc) {
          return [rc.id, rc.monthKey, rc.rank, rc.customerName, "'" + (rc.customerPhone || ''), rc.prizeTitle, rc.voucherCode, rc.claimedAt, JSON.stringify(rc)];
        })
      );
    }

    if (payload.settings && typeof payload.settings === 'object') {
      var existingSettings = readJsonRecords_(ss, 'Pengaturan');
      var curSettings = existingSettings.length > 0 ? existingSettings[0] : null;
      var curSettingsTs = (curSettings && curSettings.updatedAt) || '';
      var incSettingsTs = payload.settings.updatedAt || '';
      var chosenSettings = (!curSettings || !curSettingsTs || (incSettingsTs && incSettingsTs >= curSettingsTs))
        ? payload.settings
        : curSettings;
      writeRows_(
        ss,
        'Pengaturan',
        ['Key', 'Nama Toko', 'No WhatsApp', 'Diperbarui', 'RawJSON'],
        [['store', chosenSettings.storeName || '', "'" + (chosenSettings.whatsappNumber || ''), payload.syncedAt || new Date().toISOString(), JSON.stringify(chosenSettings)]]
      );
    }

    return ContentService.createTextOutput(JSON.stringify({ ok: true, syncedAt: new Date().toISOString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function doGet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets().map(function (s) { return s.getName(); });
  var settingsArr = readJsonRecords_(ss, 'Pengaturan');
  var deletedRecords = readJsonRecords_(ss, 'Deleted_IDs');
  var data = {
    products: readJsonRecords_(ss, 'Produk'),
    orders: readJsonRecords_(ss, 'Pesanan'),
    customers: readJsonRecords_(ss, 'Pelanggan'),
    expenses: readJsonRecords_(ss, 'Pengeluaran'),
    rewardClaims: readJsonRecords_(ss, 'Klaim_Reward'),
    deletedIds: deletedRecords.map(function (d) { return d.id; }).filter(Boolean),
    settings: settingsArr.length > 0 ? settingsArr[0] : null
  };
  return ContentService.createTextOutput(JSON.stringify({ ok: true, spreadsheetUrl: ss.getUrl(), sheets: sheets, data: data }))
    .setMimeType(ContentService.MimeType.JSON);
}
`;

export async function syncDataToAppsScript(
  appsScriptUrl: string,
  payload: SpreadsheetSyncPayload
): Promise<{ ok: boolean; message: string }> {
  if (!isValidAppsScriptUrl(appsScriptUrl)) {
    return {
      ok: false,
      message: 'URL Web App Google Apps Script harus diawali https://script.google.com/macros/...',
    };
  }

  try {
    // Google Apps Script Web App mendukung JSON body via text/plain agar menghindari preflight CORS
    await fetch(appsScriptUrl.trim(), {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    return {
      ok: true,
      message: 'Data berhasil dikirim ke Google Spreadsheet melalui Google Apps Script.',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Gagal menghubungi Google Apps Script.',
    };
  }
}

export async function pullDataFromAppsScript(
  appsScriptUrl: string,
  timeoutMs = 9000
): Promise<{
  ok: boolean;
  spreadsheetUrl?: string;
  sheets?: string[];
  data?: AppsScriptPullData;
  message: string;
}> {
  if (!isValidAppsScriptUrl(appsScriptUrl)) {
    return {
      ok: false,
      message: 'URL harus valid (https://script.google.com/macros/...).',
    };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : undefined;

  try {
    const cleanUrl = appsScriptUrl.trim();
    const cacheBuster = cleanUrl.includes('?') ? `&_t=${Date.now()}` : `?_t=${Date.now()}`;
    const res = await fetch(`${cleanUrl}${cacheBuster}`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (!res.ok) {
      return { ok: false, message: `Server merespons status ${res.status}.` };
    }
    const json = (await res.json()) as {
      ok?: boolean;
      spreadsheetUrl?: string;
      sheets?: string[];
      data?: {
        products?: unknown;
        orders?: unknown;
        customers?: unknown;
        expenses?: unknown;
        rewardClaims?: unknown;
        deletedIds?: unknown;
        settings?: unknown;
      };
    };

    if (!json?.ok) {
      return { ok: false, message: 'Respons Apps Script tidak valid.' };
    }

    const rawData = json.data || {};
    const sanitized: AppsScriptPullData = {
      products: Array.isArray(rawData.products)
        ? (rawData.products as Product[])
        : undefined,
      orders: Array.isArray(rawData.orders) ? (rawData.orders as Order[]) : undefined,
      customers: Array.isArray(rawData.customers)
        ? (rawData.customers as CustomerAccount[])
        : undefined,
      expenses: Array.isArray(rawData.expenses)
        ? (rawData.expenses as Expense[])
        : undefined,
      rewardClaims: Array.isArray(rawData.rewardClaims)
        ? (rawData.rewardClaims as RewardClaim[])
        : undefined,
      deletedIds: Array.isArray(rawData.deletedIds)
        ? rawData.deletedIds.map((x) => String(x)).filter(Boolean)
        : undefined,
      settings:
        rawData.settings && typeof rawData.settings === 'object'
          ? (rawData.settings as Partial<StoreSettings>)
          : undefined,
    };

    return {
      ok: true,
      spreadsheetUrl: json.spreadsheetUrl,
      sheets: json.sheets,
      data: sanitized,
      message: `Terhubung ke Google Spreadsheet (${(json.sheets || []).length} sheet).`,
    };
  } catch {
    return {
      ok: false,
      message:
        'Tidak dapat membaca respons GET (pastikan akses Web App diset ke Anyone).',
    };
  } finally {
    if (timeoutId !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(timeoutId);
    }
  }
}

export async function verifyAppsScriptConnection(
  appsScriptUrl: string
): Promise<{ ok: boolean; spreadsheetUrl?: string; message: string }> {
  const res = await pullDataFromAppsScript(appsScriptUrl);
  return {
    ok: res.ok,
    spreadsheetUrl: res.spreadsheetUrl,
    message: res.message,
  };
}
