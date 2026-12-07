import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStoreSpreadsheetTabRows,
  extractSpreadsheetIdFromUrl,
  parseProductsFromSheetRows,
} from './googleSheetsApi';
import { DEFAULT_STORE_SETTINGS } from '../data/seed';

test('extractSpreadsheetIdFromUrl extracts ID from URL or accepts raw ID', () => {
  assert.equal(
    extractSpreadsheetIdFromUrl(
      'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'
    ),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(
    extractSpreadsheetIdFromUrl('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(extractSpreadsheetIdFromUrl('https://example.com/not-a-sheet'), '');
});

test('buildStoreSpreadsheetTabRows generates structured rows for all 6 tabs', () => {
  const tabs = buildStoreSpreadsheetTabRows({
    settings: DEFAULT_STORE_SETTINGS,
    products: [
      {
        id: 'prod-1',
        name: 'Baso Aci',
        category: 'Makanan',
        description: 'Enak',
        costPrice: 7000,
        price: 12000,
        available: true,
        variations: ['Original', 'Pedas'],
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ],
    orders: [
      {
        id: 'ord-1',
        orderNumber: 'KYS-001',
        customerName: 'Rian',
        customerWhatsapp: '6281234567890',
        orderType: 'Ambil di Tempat',
        deliveryAddress: '',
        paymentMethod: 'QRIS',
        notes: '',
        items: [
          {
            productId: 'prod-1',
            name: 'Baso Aci',
            category: 'Makanan',
            quantity: 2,
            price: 12000,
            costPrice: 7000,
          },
        ],
        totalAmount: 24000,
        totalCost: 14000,
        status: 'Selesai',
        source: 'Online',
        createdAt: '2026-12-01T11:00:00.000Z',
      },
    ],
    customers: [],
    expenses: [],
    rewardClaims: [],
  });

  assert.equal(tabs.Produk.length, 2);
  assert.equal(tabs.Produk[1][1], 'Baso Aci');
  assert.equal(tabs.Pesanan.length, 2);
  assert.equal(tabs.Ringkasan.find((r) => r[0] === 'Laba Bersih (Rp)')?.[1], 10000);
});

test('parseProductsFromSheetRows parses both compact and exported formats safely', () => {
  const compact = parseProductsFromSheetRows([
    ['Nama Produk', 'Kategori', 'HPP', 'Harga Jual', 'Deskripsi'],
    ['Es Teh Manis', 'Minuman', '2000', '5000', 'Segar'],
    ['', '', '', '', ''],
  ]);
  assert.equal(compact.length, 1);
  assert.equal(compact[0].name, 'Es Teh Manis');
  assert.equal(compact[0].category, 'Minuman');
  assert.equal(compact[0].costPrice, 2000);
  assert.equal(compact[0].price, 5000);

  const exported = parseProductsFromSheetRows([
    ['ID', 'Nama Produk', 'Kategori', 'HPP Dasar (Rp)', 'Harga Jual Dasar (Rp)', 'Tersedia', 'Variasi Menu', 'Pilihan Harga', 'Deskripsi'],
    ['prod-99', 'Seblak Jeletot', 'Makanan', '8000', '15000', 'Tersedia', 'Original | Pedas', '', 'Kuah gurih'],
  ]);
  assert.equal(exported.length, 1);
  assert.equal(exported[0].id, 'prod-99');
  assert.deepEqual(exported[0].variations, ['Original', 'Pedas']);
});
