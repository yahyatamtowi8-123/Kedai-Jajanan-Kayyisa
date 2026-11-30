import test from 'node:test';
import assert from 'node:assert/strict';
import type { Order } from '../types';
import {
  buildNetlifyEnvConfig,
  computeSyncConnectionStatus,
  detectNewIncomingOrders,
  getDashboardOrderAlerts,
} from './syncStatus';

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord-1',
    orderNumber: 'KY-20261130-001',
    customerName: 'Nadia Azzahra',
    customerWhatsapp: '6281288990011',
    orderType: 'Ambil di Tempat',
    deliveryAddress: '',
    paymentMethod: 'QRIS',
    notes: '',
    items: [
      {
        productId: 'p1',
        name: 'Seblak Cobek',
        category: 'Makanan',
        quantity: 2,
        price: 15000,
        costPrice: 8000,
      },
    ],
    totalAmount: 30000,
    totalCost: 16000,
    status: 'Menunggu Konfirmasi',
    source: 'Online',
    createdAt: '2026-11-30T10:00:00.000Z',
    ...overrides,
  };
}

test('computeSyncConnectionStatus accurately reflects Online, Menyinkronkan, and Offline states', () => {
  const allOnline = computeSyncConnectionStatus({
    browserOnline: true,
    firebaseHasSnapshot: true,
    firebaseFromCache: false,
    firebaseError: null,
    hasValidAppsScriptUrl: true,
    spreadsheetSyncing: false,
    spreadsheetLastOk: true,
    spreadsheetLastError: null,
  });
  assert.equal(allOnline.firebaseState, 'online');
  assert.equal(allOnline.firebaseLabel, 'Online');
  assert.equal(allOnline.spreadsheetState, 'online');
  assert.equal(allOnline.spreadsheetLabel, 'Online');
  assert.equal(allOnline.overallLabel, 'Semua Online');

  const deviceOffline = computeSyncConnectionStatus({
    browserOnline: false,
    firebaseHasSnapshot: true,
    firebaseFromCache: false,
    firebaseError: null,
    hasValidAppsScriptUrl: true,
    spreadsheetSyncing: false,
    spreadsheetLastOk: true,
    spreadsheetLastError: null,
  });
  assert.equal(deviceOffline.firebaseState, 'offline');
  assert.equal(deviceOffline.firebaseLabel, 'Offline');
  assert.equal(deviceOffline.spreadsheetState, 'offline');
  assert.equal(deviceOffline.spreadsheetLabel, 'Offline');

  const partialAndSyncing = computeSyncConnectionStatus({
    browserOnline: true,
    firebaseHasSnapshot: true,
    firebaseFromCache: true,
    firebaseError: null,
    hasValidAppsScriptUrl: false,
    spreadsheetSyncing: false,
    spreadsheetLastOk: null,
    spreadsheetLastError: null,
  });
  assert.equal(partialAndSyncing.firebaseState, 'syncing');
  assert.equal(partialAndSyncing.firebaseLabel, 'Menyinkronkan');
  assert.equal(partialAndSyncing.spreadsheetState, 'offline');
  assert.equal(partialAndSyncing.spreadsheetLabel, 'Offline');

  const sheetFailed = computeSyncConnectionStatus({
    browserOnline: true,
    firebaseHasSnapshot: true,
    firebaseFromCache: false,
    firebaseError: null,
    hasValidAppsScriptUrl: true,
    spreadsheetSyncing: false,
    spreadsheetLastOk: false,
    spreadsheetLastError: 'Timeout',
  });
  assert.equal(sheetFailed.firebaseState, 'online');
  assert.equal(sheetFailed.spreadsheetState, 'offline');
  assert.equal(sheetFailed.overallLabel, 'Firebase Online');
});

test('getDashboardOrderAlerts lists unconfirmed orders newest-first and counts today incoming orders', () => {
  const now = new Date(2026, 10, 30, 14, 0, 0);
  const orders: Order[] = [
    makeOrder({
      id: 'ord-old',
      orderNumber: 'KY-20261129-001',
      status: 'Selesai',
      createdAt: '2026-11-29T09:00:00.000Z',
    }),
    makeOrder({
      id: 'ord-pending-1',
      orderNumber: 'KY-20261130-001',
      status: 'Menunggu Konfirmasi',
      createdAt: '2026-11-30T08:00:00.000Z',
    }),
    makeOrder({
      id: 'ord-done-today',
      orderNumber: 'KY-20261130-002',
      status: 'Diproses',
      createdAt: '2026-11-30T09:00:00.000Z',
    }),
    makeOrder({
      id: 'ord-pending-2',
      orderNumber: 'KY-20261130-003',
      status: 'Menunggu Konfirmasi',
      createdAt: '2026-11-30T11:30:00.000Z',
    }),
  ];

  const alerts = getDashboardOrderAlerts(orders, now);
  assert.equal(alerts.unconfirmedCount, 2);
  assert.equal(alerts.todayIncomingCount, 3);
  assert.deepEqual(
    alerts.unconfirmedOrders.map((o) => o.id),
    ['ord-pending-2', 'ord-pending-1']
  );
});

test('detectNewIncomingOrders triggers only on newly arrived unconfirmed order IDs', () => {
  const initialKnown = new Set(['ord-1', 'ord-2']);
  const updatedOrders: Order[] = [
    makeOrder({ id: 'ord-1', status: 'Menunggu Konfirmasi' }),
    makeOrder({ id: 'ord-2', status: 'Selesai' }),
    makeOrder({ id: 'ord-3', status: 'Selesai', source: 'Kasir' }),
    makeOrder({ id: 'ord-4', status: 'Menunggu Konfirmasi', orderNumber: 'KY-20261130-004' }),
  ];

  const res = detectNewIncomingOrders(initialKnown, updatedOrders);
  assert.equal(res.newOrders.length, 2);
  assert.equal(res.newUnconfirmedOrders.length, 1);
  assert.equal(res.newUnconfirmedOrders[0].id, 'ord-4');
  assert.equal(res.nextKnownIds.size, 4);

  // Subsequent check with same set produces zero new notifications
  const res2 = detectNewIncomingOrders(res.nextKnownIds, updatedOrders);
  assert.equal(res2.newUnconfirmedOrders.length, 0);
});

test('buildNetlifyEnvConfig builds copyable VITE_APPS_SCRIPT_URL snippet and embedded status', () => {
  const emptyPreview = buildNetlifyEnvConfig({
    appsScriptUrl: '',
    spreadsheetUrl: '',
    embeddedAppsScriptUrl: '',
    embeddedSpreadsheetUrl: '',
  });
  assert.equal(emptyPreview.hasEmbeddedAppsScriptUrl, false);
  assert.equal(emptyPreview.isAppsScriptValid, false);
  assert.ok(emptyPreview.envSnippet.includes('VITE_APPS_SCRIPT_URL=https://script.google.com/macros/s/'));

  const livePreview = buildNetlifyEnvConfig({
    appsScriptUrl: 'https://script.google.com/macros/s/AKfycbTest123/exec',
    spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/SheetABC/edit',
    embeddedAppsScriptUrl: 'https://script.google.com/macros/s/AKfycbTest123/exec',
    embeddedSpreadsheetUrl: '',
  });
  assert.equal(livePreview.hasEmbeddedAppsScriptUrl, true);
  assert.equal(livePreview.isAppsScriptValid, true);
  assert.ok(
    livePreview.envSnippet.includes(
      'VITE_APPS_SCRIPT_URL=https://script.google.com/macros/s/AKfycbTest123/exec'
    )
  );
  assert.ok(
    livePreview.envSnippet.includes(
      'VITE_SPREADSHEET_URL=https://docs.google.com/spreadsheets/d/SheetABC/edit'
    )
  );
});
