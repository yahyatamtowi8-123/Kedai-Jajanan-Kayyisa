import type {
  CustomerAccount,
  Expense,
  Order,
  Product,
  RewardClaim,
  StoreSettings,
} from '../types';
import { calculateFinancialSummary, generateEntityId } from './business';
import { toLocalDateKey } from './format';

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  webViewLink: string;
  modifiedTime?: string;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetTitles: string[];
}

export interface GoogleSheetSyncPayload {
  settings: StoreSettings;
  products: Product[];
  orders: Order[];
  customers: CustomerAccount[];
  expenses: Expense[];
  rewardClaims: RewardClaim[];
}

const SHEET_TABS = [
  'Ringkasan',
  'Produk',
  'Pesanan',
  'Pelanggan',
  'Pengeluaran',
  'Klaim Reward',
] as const;

export function extractSpreadsheetIdFromUrl(urlOrId: string): string {
  const trimmed = String(urlOrId || '').trim();
  if (!trimmed) return '';

  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,})/);
  if (match?.[1]) {
    return match[1];
  }

  if (/^[a-zA-Z0-9_-]{15,128}$/.test(trimmed)) {
    return trimmed;
  }

  return '';
}

function quoteSheetTabRange(sheetTitle: string, rangeA1?: string): string {
  const escapedTitle = sheetTitle.replace(/'/g, "''");
  if (!rangeA1 || !rangeA1.trim()) {
    return `'${escapedTitle}'!A1:Z200`;
  }
  const cleanRange = rangeA1.trim();
  if (cleanRange.includes('!')) {
    return cleanRange;
  }
  return `'${escapedTitle}'!${cleanRange}`;
}

export function buildStoreSpreadsheetTabRows(
  payload: GoogleSheetSyncPayload
): Record<(typeof SHEET_TABS)[number], (string | number)[][]> {
  const summary = calculateFinancialSummary(payload.orders, payload.expenses);
  const nowStr = new Date().toISOString();

  const summaryRows: (string | number)[][] = [
    ['Metrik Keuangan & Toko', 'Nilai'],
    ['Nama Toko', payload.settings.storeName || 'Kedai Jajanan Kayyisa'],
    ['Terakhir Sinkron', nowStr],
    ['Total Produk', payload.products.length],
    ['Total Pelanggan Terdaftar', payload.customers.length],
    ['Total Pesanan Selesai', summary.completedOrderCount],
    ['Total Omzet (Rp)', summary.totalOmzet],
    ['Total HPP Produk Terjual (Rp)', summary.totalHpp],
    ['Total Pengeluaran Operasional (Rp)', summary.totalOperationalExpense],
    ['Total Modal Keseluruhan (Rp)', summary.totalModal],
    ['Laba Bersih (Rp)', summary.labaBersih],
  ];

  const productRows: (string | number)[][] = [
    [
      'ID',
      'Nama Produk',
      'Kategori',
      'HPP Dasar (Rp)',
      'Harga Jual Dasar (Rp)',
      'Tersedia',
      'Variasi Menu',
      'Pilihan Harga',
      'Deskripsi',
    ],
    ...payload.products.map((p) => [
      p.id,
      p.name,
      p.category,
      p.costPrice,
      p.price,
      p.available ? 'Tersedia' : 'Habis',
      Array.isArray(p.variations) ? p.variations.join(' | ') : '',
      Array.isArray(p.priceOptions)
        ? p.priceOptions.map((o) => `${o.label}: ${o.price} (HPP ${o.costPrice})`).join(' | ')
        : '',
      p.description || '',
    ]),
  ];

  const orderRows: (string | number)[][] = [
    [
      'ID',
      'No. Order',
      'Tanggal',
      'Nama Pelanggan',
      'No. WhatsApp',
      'Sumber',
      'Tipe Pesanan',
      'Pembayaran',
      'Status',
      'Rincian Item',
      'Total HPP (Rp)',
      'Total Pembayaran (Rp)',
      'Catatan',
    ],
    ...payload.orders.map((o) => [
      o.id,
      o.orderNumber,
      toLocalDateKey(o.createdAt) || o.createdAt,
      o.customerName,
      o.customerWhatsapp,
      o.source,
      o.orderType,
      o.paymentMethod,
      o.status,
      o.items.map((i) => `${i.quantity}x ${i.name}`).join(', '),
      o.totalCost,
      o.totalAmount,
      o.notes || '',
    ]),
  ];

  const customerRows: (string | number)[][] = [
    ['ID', 'Username', 'Nama Lengkap', 'No. HP / WhatsApp', 'Alamat', 'Tanggal Daftar'],
    ...payload.customers.map((c) => [
      c.id,
      c.username,
      c.name,
      c.phone,
      c.address,
      toLocalDateKey(c.createdAt) || c.createdAt,
    ]),
  ];

  const expenseRows: (string | number)[][] = [
    ['ID', 'Tanggal', 'Keterangan', 'Kategori', 'Nominal (Rp)', 'Catatan'],
    ...payload.expenses.map((e) => [
      e.id,
      e.date,
      e.title,
      e.category,
      e.amount,
      e.notes || '',
    ]),
  ];

  const rewardRows: (string | number)[][] = [
    [
      'ID',
      'Bulan',
      'Peringkat',
      'Pelanggan',
      'No. HP',
      'Hadiah',
      'Kode Voucher',
      'Waktu Klaim',
    ],
    ...payload.rewardClaims.map((r) => [
      r.id,
      r.monthKey,
      `Juara ${r.rank}`,
      r.customerName,
      r.customerPhone,
      r.prizeTitle,
      r.voucherCode,
      r.claimedAt,
    ]),
  ];

  return {
    Ringkasan: summaryRows,
    Produk: productRows,
    Pesanan: orderRows,
    Pelanggan: customerRows,
    Pengeluaran: expenseRows,
    'Klaim Reward': rewardRows,
  };
}

export function parseProductsFromSheetRows(rows: string[][]): Product[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const firstRowLower = rows[0].map((c) => String(c || '').trim().toLowerCase());
  const looksLikeHeader =
    firstRowLower.some(
      (cell) =>
        cell.includes('nama') ||
        cell.includes('produk') ||
        cell.includes('harga') ||
        cell === 'id'
    );
  const dataRows = looksLikeHeader ? rows.slice(1) : rows;
  const now = new Date().toISOString();
  const parsed: Product[] = [];

  for (const row of dataRows) {
    if (!Array.isArray(row) || row.every((cell) => !String(cell || '').trim())) continue;

    // Dukung format penuh (9 kolom hasil export) maupun format ringkas (Nama, Kategori, HPP, Harga)
    const hasIdCol =
      firstRowLower[0] === 'id' &&
      row.length >= 5 &&
      !Number.isFinite(Number(row[1]));

    const rawId = hasIdCol ? String(row[0] || '').trim() : '';
    const name = String(hasIdCol ? row[1] || '' : row[0] || '').trim();
    if (name.length < 2) continue;

    const rawCat = String(hasIdCol ? row[2] || '' : row[1] || '').trim().toLowerCase();
    const category = rawCat.includes('minum') ? 'Minuman' : 'Makanan';

    const rawCost = String(hasIdCol ? row[3] || '' : row[2] || '').replace(/[^\d]/g, '');
    const rawPrice = String(hasIdCol ? row[4] || '' : row[3] || '').replace(/[^\d]/g, '');
    const costPrice = Math.max(0, Number(rawCost) || 0);
    const price = Math.max(0, Number(rawPrice) || 0);
    if (price <= 0) continue;

    const rawAvailable = hasIdCol
      ? String(row[5] || '').trim().toLowerCase()
      : 'tersedia';
    const available = !rawAvailable.includes('habis') && rawAvailable !== 'false';

    const rawVariations = hasIdCol ? String(row[6] || '').trim() : '';
    const variations = rawVariations
      ? Array.from(
          new Set(
            rawVariations
              .split('|')
              .map((v) => v.trim())
              .filter(Boolean)
          )
        )
      : undefined;

    const description =
      (hasIdCol ? String(row[8] || '').trim() : String(row[4] || '').trim()) ||
      'Jajanan spesial Kedai Jajanan Kayyisa yang dibuat segar setiap hari.';

    parsed.push({
      id: rawId && /^[a-zA-Z0-9_-]{2,128}$/.test(rawId) ? rawId : generateEntityId('prod'),
      name: name.slice(0, 120),
      category,
      description: description.slice(0, 500),
      costPrice,
      price,
      available,
      artworkId: 'default_snack',
      createdAt: now,
      updatedAt: now,
      ...(variations && variations.length > 0 ? { variations } : {}),
    });
  }

  return parsed;
}

async function parseGoogleError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as {
      error?: { message?: string; status?: string };
    };
    const msg = body?.error?.message;
    if (msg) return msg;
  } catch {
    // Abaikan jika body bukan JSON
  }
  return `${fallback} (HTTP ${res.status})`;
}

export async function listDriveSpreadsheets(
  accessToken: string
): Promise<DriveSpreadsheetFile[]> {
  const params = new URLSearchParams({
    q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
    fields: 'files(id,name,webViewLink,modifiedTime)',
    orderBy: 'modifiedTime desc',
    pageSize: '25',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(await parseGoogleError(res, 'Gagal memuat daftar spreadsheet dari Google Drive'));
  }
  const data = (await res.json()) as { files?: DriveSpreadsheetFile[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const fields = 'spreadsheetId,properties.title,spreadsheetUrl,sheets.properties(sheetId,title)';
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=${encodeURIComponent(fields)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(await parseGoogleError(res, 'Gagal membaca metadata Google Spreadsheet'));
  }
  const data = (await res.json()) as {
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{ properties?: { title?: string } }>;
  };

  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    title: data.properties?.title || 'Spreadsheet Toko',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetTitles: (data.sheets || [])
      .map((s) => s.properties?.title || '')
      .filter(Boolean),
  };
}

export async function createGoogleSpreadsheet(
  accessToken: string,
  title: string
): Promise<SpreadsheetMetadata> {
  const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title: title.trim() || 'Kedai Jajanan Kayyisa - Data Toko' },
      sheets: SHEET_TABS.map((tabTitle) => ({
        properties: { title: tabTitle },
      })),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseGoogleError(res, 'Gagal membuat Google Spreadsheet baru'));
  }
  const data = (await res.json()) as {
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{ properties?: { title?: string } }>;
  };
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || title,
    spreadsheetUrl:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheetTitles: (data.sheets || [])
      .map((s) => s.properties?.title || '')
      .filter(Boolean),
  };
}

export async function readSheetTabValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rangeA1: string = 'A1:M200'
): Promise<string[][]> {
  const fullRange = quoteSheetTabRange(sheetTitle, rangeA1);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(fullRange)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(await parseGoogleError(res, 'Gagal membaca data dari Google Sheet'));
  }
  const data = (await res.json()) as { values?: string[][] };
  return Array.isArray(data.values) ? data.values : [];
}

export async function syncStoreDataToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  payload: GoogleSheetSyncPayload
): Promise<{
  spreadsheetUrl: string;
  updatedTabs: string[];
  totalRowsWritten: number;
}> {
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  const existingSet = new Set(meta.sheetTitles);
  const missingTabs = SHEET_TABS.filter((tab) => !existingSet.has(tab));

  if (missingTabs.length > 0) {
    const addRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingTabs.map((tabTitle) => ({
            addSheet: { properties: { title: tabTitle } },
          })),
        }),
      }
    );
    if (!addRes.ok) {
      throw new Error(await parseGoogleError(addRes, 'Gagal menyiapkan tab di Google Spreadsheet'));
    }
  }

  const tabRows = buildStoreSpreadsheetTabRows(payload);
  const rangesToClear = SHEET_TABS.map((tab) => quoteSheetTabRange(tab, 'A1:Z5000'));

  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ranges: rangesToClear }),
    }
  );
  if (!clearRes.ok) {
    throw new Error(await parseGoogleError(clearRes, 'Gagal membersihkan rentang lama di Google Sheet'));
  }

  const valueUpdates = SHEET_TABS.map((tab) => ({
    range: quoteSheetTabRange(tab, 'A1'),
    majorDimension: 'ROWS',
    values: tabRows[tab],
  }));

  const writeRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: valueUpdates,
      }),
    }
  );
  if (!writeRes.ok) {
    throw new Error(await parseGoogleError(writeRes, 'Gagal menulis data ke Google Spreadsheet'));
  }

  const totalRowsWritten = SHEET_TABS.reduce((sum, tab) => sum + tabRows[tab].length, 0);
  return {
    spreadsheetUrl: meta.spreadsheetUrl,
    updatedTabs: [...SHEET_TABS],
    totalRowsWritten,
  };
}
