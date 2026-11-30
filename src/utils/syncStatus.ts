import type { Order } from '../types';
import { toLocalDateKey } from './format';

export type ServiceSyncState = 'online' | 'syncing' | 'offline';

export interface SyncConnectionStatus {
  browserOnline: boolean;
  firebaseState: ServiceSyncState;
  firebaseLabel: 'Online' | 'Menyinkronkan' | 'Offline';
  firebaseDetail: string;
  spreadsheetState: ServiceSyncState;
  spreadsheetLabel: 'Online' | 'Menyinkronkan' | 'Offline';
  spreadsheetDetail: string;
  overallState: ServiceSyncState;
  overallLabel: string;
}

export interface ComputeSyncStatusInput {
  browserOnline: boolean;
  firebaseHasSnapshot: boolean;
  firebaseFromCache: boolean;
  firebaseError: string | null;
  hasValidAppsScriptUrl: boolean;
  spreadsheetSyncing: boolean;
  spreadsheetLastOk: boolean | null;
  spreadsheetLastError: string | null;
  lastSyncedAt?: string;
}

export function computeSyncConnectionStatus(
  input: ComputeSyncStatusInput
): SyncConnectionStatus {
  const {
    browserOnline,
    firebaseHasSnapshot,
    firebaseFromCache,
    firebaseError,
    hasValidAppsScriptUrl,
    spreadsheetSyncing,
    spreadsheetLastOk,
    spreadsheetLastError,
  } = input;

  let firebaseState: ServiceSyncState = 'syncing';
  let firebaseLabel: SyncConnectionStatus['firebaseLabel'] = 'Menyinkronkan';
  let firebaseDetail = 'Menghubungkan ke Firestore...';

  if (!browserOnline) {
    firebaseState = 'offline';
    firebaseLabel = 'Offline';
    firebaseDetail = 'Perangkat sedang offline (pakai cache lokal)';
  } else if (firebaseError) {
    firebaseState = 'offline';
    firebaseLabel = 'Offline';
    firebaseDetail = firebaseError;
  } else if (firebaseHasSnapshot && !firebaseFromCache) {
    firebaseState = 'online';
    firebaseLabel = 'Online';
    firebaseDetail = 'Terhubung realtime dengan Firebase Cloud';
  } else if (firebaseHasSnapshot && firebaseFromCache) {
    firebaseState = 'syncing';
    firebaseLabel = 'Menyinkronkan';
    firebaseDetail = 'Memuat pembaruan server Firebase...';
  }

  let spreadsheetState: ServiceSyncState = 'offline';
  let spreadsheetLabel: SyncConnectionStatus['spreadsheetLabel'] = 'Offline';
  let spreadsheetDetail = 'URL Web App Google Apps Script belum diatur';

  if (!browserOnline) {
    spreadsheetState = 'offline';
    spreadsheetLabel = 'Offline';
    spreadsheetDetail = 'Perangkat sedang offline';
  } else if (!hasValidAppsScriptUrl) {
    spreadsheetState = 'offline';
    spreadsheetLabel = 'Offline';
    spreadsheetDetail = 'URL Apps Script belum dikonfigurasi';
  } else if (spreadsheetSyncing) {
    spreadsheetState = 'syncing';
    spreadsheetLabel = 'Menyinkronkan';
    spreadsheetDetail = 'Sedang menyinkronkan Google Spreadsheet...';
  } else if (spreadsheetLastOk === true) {
    spreadsheetState = 'online';
    spreadsheetLabel = 'Online';
    spreadsheetDetail = 'Terhubung & sinkron dengan Google Spreadsheet';
  } else if (spreadsheetLastOk === false) {
    spreadsheetState = 'offline';
    spreadsheetLabel = 'Offline';
    spreadsheetDetail = spreadsheetLastError || 'Gagal menghubungi Google Spreadsheet';
  } else {
    spreadsheetState = 'syncing';
    spreadsheetLabel = 'Menyinkronkan';
    spreadsheetDetail = 'Menghubungkan ke Google Spreadsheet...';
  }

  let overallState: ServiceSyncState = 'offline';
  let overallLabel = 'Offline';

  if (!browserOnline) {
    overallState = 'offline';
    overallLabel = 'Offline';
  } else if (firebaseState === 'online' && spreadsheetState === 'online') {
    overallState = 'online';
    overallLabel = 'Semua Online';
  } else if (firebaseState === 'online' || spreadsheetState === 'online') {
    overallState = 'online';
    overallLabel =
      firebaseState === 'online' ? 'Firebase Online' : 'Spreadsheet Online';
  } else if (firebaseState === 'syncing' || spreadsheetState === 'syncing') {
    overallState = 'syncing';
    overallLabel = 'Menyinkronkan';
  } else {
    overallState = 'offline';
    overallLabel = 'Offline';
  }

  return {
    browserOnline,
    firebaseState,
    firebaseLabel,
    firebaseDetail,
    spreadsheetState,
    spreadsheetLabel,
    spreadsheetDetail,
    overallState,
    overallLabel,
  };
}

export interface DashboardOrderAlerts {
  unconfirmedOrders: Order[];
  todayIncomingOrders: Order[];
  unconfirmedCount: number;
  todayIncomingCount: number;
}

export function getDashboardOrderAlerts(
  orders: Order[],
  now: Date = new Date()
): DashboardOrderAlerts {
  const todayKey = toLocalDateKey(now);
  const sorted = [...orders].sort((a, b) =>
    b.createdAt > a.createdAt ? 1 : b.createdAt < a.createdAt ? -1 : 0
  );

  const unconfirmedOrders = sorted.filter((o) => o.status === 'Menunggu Konfirmasi');
  const todayIncomingOrders = sorted.filter((o) => toLocalDateKey(o.createdAt) === todayKey);

  return {
    unconfirmedOrders,
    todayIncomingOrders,
    unconfirmedCount: unconfirmedOrders.length,
    todayIncomingCount: todayIncomingOrders.length,
  };
}

export function detectNewIncomingOrders(
  previousKnownIds: Set<string>,
  orders: Order[]
): {
  newOrders: Order[];
  newUnconfirmedOrders: Order[];
  nextKnownIds: Set<string>;
} {
  const nextKnownIds = new Set(orders.map((o) => o.id));
  const newOrders = orders.filter((o) => !previousKnownIds.has(o.id));
  const newUnconfirmedOrders = newOrders.filter(
    (o) => o.status === 'Menunggu Konfirmasi'
  );

  return {
    newOrders,
    newUnconfirmedOrders,
    nextKnownIds,
  };
}

export interface NetlifyEnvConfigPreview {
  hasEmbeddedAppsScriptUrl: boolean;
  effectiveAppsScriptUrl: string;
  effectiveSpreadsheetUrl: string;
  envSnippet: string;
  isAppsScriptValid: boolean;
}

export function buildNetlifyEnvConfig(input: {
  appsScriptUrl?: string;
  spreadsheetUrl?: string;
  embeddedAppsScriptUrl?: string;
  embeddedSpreadsheetUrl?: string;
}): NetlifyEnvConfigPreview {
  const embeddedScript = String(input.embeddedAppsScriptUrl || '').trim();
  const embeddedSheet = String(input.embeddedSpreadsheetUrl || '').trim();
  const effectiveAppsScriptUrl = String(input.appsScriptUrl || '').trim() || embeddedScript;
  const effectiveSpreadsheetUrl = String(input.spreadsheetUrl || '').trim() || embeddedSheet;

  const isAppsScriptValid =
    effectiveAppsScriptUrl.startsWith('https://script.google.com/macros/');
  const hasEmbeddedAppsScriptUrl =
    embeddedScript.startsWith('https://script.google.com/macros/');

  const scriptLine = `VITE_APPS_SCRIPT_URL=${effectiveAppsScriptUrl || 'https://script.google.com/macros/s/PASTE_DEPLOYMENT_ID/exec'}`;
  const sheetLine = `VITE_SPREADSHEET_URL=${effectiveSpreadsheetUrl || 'https://docs.google.com/spreadsheets/d/PASTE_SHEET_ID/edit'}`;

  return {
    hasEmbeddedAppsScriptUrl,
    effectiveAppsScriptUrl,
    effectiveSpreadsheetUrl,
    envSnippet: `${scriptLine}\n${sheetLine}`,
    isAppsScriptValid,
  };
}
