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
  settings?: StoreSettings;
}

export interface AppsScriptPullData {
  products?: Product[];
  orders?: Order[];
  customers?: CustomerAccount[];
  expenses?: Expense[];
  rewardClaims?: RewardClaim[];
  settings?: Partial<StoreSettings>;
}

export const GOOGLE_APPS_SCRIPT_CODE = `// Google Apps Script (Bidirectional Sync) - Kedai Jajanan Kayyisa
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

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || '{}');
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (Array.isArray(payload.products)) {
      writeRows_(
        ss,
        'Produk',
        ['ID', 'Nama Produk', 'Kategori', 'Harga Jual', 'Modal HPP', 'Status', 'Deskripsi', 'Dibuat', 'RawJSON'],
        payload.products.map(function (p) {
          return [p.id, p.name, p.category, p.price, p.costPrice, p.available ? 'Tersedia' : 'Habis', p.description || '', p.createdAt || '', JSON.stringify(p)];
        })
      );
    }

    if (Array.isArray(payload.orders)) {
      writeRows_(
        ss,
        'Pesanan',
        ['ID', 'No Order', 'Tanggal', 'Nama Pemesan', 'No WhatsApp', 'Sumber', 'Tipe', 'Alamat', 'Pembayaran', 'Daftar Item', 'Total Omzet', 'Total HPP', 'Status', 'Catatan', 'RawJSON'],
        payload.orders.map(function (o) {
          var itemStr = (o.items || []).map(function (it) { return it.quantity + 'x ' + it.name; }).join(', ');
          return [o.id, o.orderNumber, o.createdAt, o.customerName, "'" + (o.customerWhatsapp || ''), o.source, o.orderType, o.deliveryAddress || '', o.paymentMethod, itemStr, o.totalAmount, o.totalCost, o.status, o.notes || '', JSON.stringify(o)];
        })
      );
    }

    if (Array.isArray(payload.customers)) {
      writeRows_(
        ss,
        'Pelanggan',
        ['ID', 'Username', 'Nama Lengkap', 'No HP', 'Alamat Lengkap', 'Tanggal Daftar', 'RawJSON'],
        payload.customers.map(function (c) {
          return [c.id, c.username || '', c.name, "'" + (c.phone || ''), c.address || '', c.createdAt || '', JSON.stringify(c)];
        })
      );
    }

    if (Array.isArray(payload.expenses)) {
      writeRows_(
        ss,
        'Pengeluaran',
        ['ID', 'Tanggal', 'Keterangan', 'Kategori', 'Nominal', 'Catatan', 'RawJSON'],
        payload.expenses.map(function (ex) {
          return [ex.id, ex.date, ex.title, ex.category, ex.amount, ex.notes || '', JSON.stringify(ex)];
        })
      );
    }

    if (Array.isArray(payload.rewardClaims)) {
      writeRows_(
        ss,
        'Klaim_Reward',
        ['ID', 'Bulan', 'Juara', 'Nama Pemesan', 'No HP', 'Hadiah', 'Kode Voucher', 'Waktu Klaim', 'RawJSON'],
        payload.rewardClaims.map(function (rc) {
          return [rc.id, rc.monthKey, rc.rank, rc.customerName, "'" + (rc.customerPhone || ''), rc.prizeTitle, rc.voucherCode, rc.claimedAt, JSON.stringify(rc)];
        })
      );
    }

    if (payload.settings && typeof payload.settings === 'object') {
      writeRows_(
        ss,
        'Pengaturan',
        ['Key', 'Nama Toko', 'No WhatsApp', 'Diperbarui', 'RawJSON'],
        [['store', payload.settings.storeName || '', "'" + (payload.settings.whatsappNumber || ''), payload.syncedAt || new Date().toISOString(), JSON.stringify(payload.settings)]]
      );
    }

    return ContentService.createTextOutput(JSON.stringify({ ok: true, syncedAt: new Date().toISOString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets().map(function (s) { return s.getName(); });
  var settingsArr = readJsonRecords_(ss, 'Pengaturan');
  var data = {
    products: readJsonRecords_(ss, 'Produk'),
    orders: readJsonRecords_(ss, 'Pesanan'),
    customers: readJsonRecords_(ss, 'Pelanggan'),
    expenses: readJsonRecords_(ss, 'Pengeluaran'),
    rewardClaims: readJsonRecords_(ss, 'Klaim_Reward'),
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
  appsScriptUrl: string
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
      ? window.setTimeout(() => controller.abort(), 9000)
      : undefined;

  try {
    const res = await fetch(appsScriptUrl.trim(), {
      method: 'GET',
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
