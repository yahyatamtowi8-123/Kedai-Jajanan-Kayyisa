import type {
  AdminCredentials,
  CustomerAccount,
  Expense,
  Order,
  OrderGuideState,
  Product,
  RewardClaim,
  StoreSettings,
} from '../types';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  DEFAULT_ORDER_NOTIFICATION_SETTINGS,
  DEFAULT_REWARD_SETTINGS,
  DEFAULT_SPREADSHEET_CONFIG,
  DEFAULT_STORE_SETTINGS,
  INITIAL_CUSTOMERS,
  INITIAL_PRODUCTS,
  createInitialExpenses,
  createInitialOrders,
} from '../data/seed';
import { normalizeCustomerUsernames } from './business';

const KEYS = {
  PRODUCTS: 'kayyisa_products_v2',
  ORDERS: 'kayyisa_orders_v2',
  EXPENSES: 'kayyisa_expenses_v2',
  SETTINGS: 'kayyisa_settings_v2',
  CREDENTIALS: 'kayyisa_credentials_v2',
  SESSION: 'kayyisa_admin_session_v2',
  CUSTOMERS: 'kayyisa_customers_v2',
  CUSTOMER_SESSION: 'kayyisa_customer_session_v2',
  REWARD_CLAIMS: 'kayyisa_reward_claims_v2',
  DELETED_IDS: 'kayyisa_deleted_ids_v2',
  ORDER_GUIDE: 'kayyisa_order_guide_v1',
};

export const ORDERS_STORAGE_KEY = KEYS.ORDERS;

function readJson<T>(key: string, fallback: () => T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      const initial = fallback();
      window.localStorage.setItem(key, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Abaikan error kuota penyimpanan
  }
}

export function loadProducts(): Product[] {
  return readJson<Product[]>(KEYS.PRODUCTS, () => INITIAL_PRODUCTS);
}

export function saveProducts(products: Product[]): void {
  writeJson(KEYS.PRODUCTS, products);
}

export function loadOrders(): Order[] {
  return readJson<Order[]>(KEYS.ORDERS, createInitialOrders);
}

export function saveOrders(orders: Order[]): void {
  writeJson(KEYS.ORDERS, orders);
}

export function loadExpenses(): Expense[] {
  return readJson<Expense[]>(KEYS.EXPENSES, createInitialExpenses);
}

export function saveExpenses(expenses: Expense[]): void {
  writeJson(KEYS.EXPENSES, expenses);
}

export function loadSettings(): StoreSettings {
  const loaded = readJson<StoreSettings>(KEYS.SETTINGS, () => DEFAULT_STORE_SETTINGS);
  const loadedSheet = loaded.spreadsheetConfig || {};
  const rawLogo = (loaded.customLogoUrl || '').trim();
  const safeLogo =
    rawLogo.startsWith('data:image/') && rawLogo.length >= 149000 ? '' : rawLogo;
  const rawQris = (loaded.qrisImageUrl || '').trim();
  const safeQris =
    rawQris.startsWith('data:image/') && rawQris.length >= 150001 ? '' : rawQris;
  return {
    ...DEFAULT_STORE_SETTINGS,
    ...loaded,
    customLogoUrl: safeLogo,
    qrisImageUrl: safeQris,
    waAdminOpeningTemplate:
      loaded.waAdminOpeningTemplate ?? DEFAULT_STORE_SETTINGS.waAdminOpeningTemplate,
    waAdminClosingTemplate:
      loaded.waAdminClosingTemplate ?? DEFAULT_STORE_SETTINGS.waAdminClosingTemplate,
    notificationSettings: {
      ...DEFAULT_ORDER_NOTIFICATION_SETTINGS,
      ...(loaded.notificationSettings || {}),
    },
    rewardSettings: {
      ...DEFAULT_REWARD_SETTINGS,
      ...(loaded.rewardSettings || {}),
    },
    surveySettings: {
      ...(DEFAULT_STORE_SETTINGS.surveySettings || {
        enabled: false,
        title: 'Survei Kepuasan Pelanggan',
        description:
          'Bantu kami menjadi lebih baik dengan membagikan penilaian dan masukan pengalaman belanjamu di Kedai Jajanan Kayyisa.',
      }),
      ...(loaded.surveySettings || {}),
    },
    announcements: Array.isArray(loaded.announcements) ? loaded.announcements : [],
    spreadsheetConfig: {
      ...DEFAULT_SPREADSHEET_CONFIG,
      ...loadedSheet,
      appsScriptUrl:
        (loadedSheet as { appsScriptUrl?: string }).appsScriptUrl?.trim() ||
        DEFAULT_SPREADSHEET_CONFIG.appsScriptUrl,
      spreadsheetUrl:
        (loadedSheet as { spreadsheetUrl?: string }).spreadsheetUrl?.trim() ||
        DEFAULT_SPREADSHEET_CONFIG.spreadsheetUrl,
    },
  };
}

export function saveSettings(settings: StoreSettings): void {
  writeJson(KEYS.SETTINGS, settings);
}

export function loadCredentials(): AdminCredentials {
  return readJson<AdminCredentials>(KEYS.CREDENTIALS, () => DEFAULT_ADMIN_CREDENTIALS);
}

export function saveCredentials(credentials: AdminCredentials): void {
  writeJson(KEYS.CREDENTIALS, credentials);
}

export function loadAdminSession(): boolean {
  try {
    return window.localStorage.getItem(KEYS.SESSION) === '1';
  } catch {
    return false;
  }
}

export function saveAdminSession(isLoggedIn: boolean): void {
  try {
    if (isLoggedIn) {
      window.localStorage.setItem(KEYS.SESSION, '1');
    } else {
      window.localStorage.removeItem(KEYS.SESSION);
    }
  } catch {
    // Abaikan error penyimpanan
  }
}

export function loadCustomers(): CustomerAccount[] {
  const raw = readJson<CustomerAccount[]>(KEYS.CUSTOMERS, () => INITIAL_CUSTOMERS);
  const creds = loadCredentials();
  const normalized = normalizeCustomerUsernames(raw, [creds.username || 'admin']);
  if (
    raw.some((c, idx) => !c.username || c.username !== normalized[idx]?.username)
  ) {
    saveCustomers(normalized);
  }
  return normalized;
}

export function saveCustomers(customers: CustomerAccount[]): void {
  writeJson(KEYS.CUSTOMERS, customers);
}

export function loadCustomerSessionId(): string | null {
  try {
    return window.localStorage.getItem(KEYS.CUSTOMER_SESSION);
  } catch {
    return null;
  }
}

export function saveCustomerSessionId(customerId: string | null): void {
  try {
    if (customerId) {
      window.localStorage.setItem(KEYS.CUSTOMER_SESSION, customerId);
    } else {
      window.localStorage.removeItem(KEYS.CUSTOMER_SESSION);
    }
  } catch {
    // Abaikan error penyimpanan
  }
}

export function loadRewardClaims(): RewardClaim[] {
  return readJson<RewardClaim[]>(KEYS.REWARD_CLAIMS, () => []);
}

export function saveRewardClaims(claims: RewardClaim[]): void {
  writeJson(KEYS.REWARD_CLAIMS, claims);
}

export function loadDeletedIds(): string[] {
  return readJson<string[]>(KEYS.DELETED_IDS, () => []);
}

export function addDeletedId(id: string): string[] {
  const current = loadDeletedIds();
  if (current.includes(id)) return current;
  const next = [...current, id].slice(-500);
  writeJson(KEYS.DELETED_IDS, next);
  return next;
}

export function mergeDeletedIds(ids: string[]): string[] {
  if (!ids.length) return loadDeletedIds();
  const current = loadDeletedIds();
  const merged = Array.from(new Set([...current, ...ids])).slice(-500);
  writeJson(KEYS.DELETED_IDS, merged);
  return merged;
}

export function clearDeletedIds(): void {
  writeJson(KEYS.DELETED_IDS, []);
}

export function loadOrInitOrderGuideState(
  nowIso: string = new Date().toISOString()
): OrderGuideState {
  return readJson<OrderGuideState>(KEYS.ORDER_GUIDE, () => ({
    firstSeenAt: nowIso,
  }));
}

export function dismissOrderGuideState(
  nowIso: string = new Date().toISOString()
): OrderGuideState {
  const current = loadOrInitOrderGuideState(nowIso);
  const next: OrderGuideState = {
    ...current,
    dismissedAt: current.dismissedAt || nowIso,
  };
  writeJson(KEYS.ORDER_GUIDE, next);
  return next;
}

export function resetAllStoreData(): {
  products: Product[];
  orders: Order[];
  expenses: Expense[];
  settings: StoreSettings;
  credentials: AdminCredentials;
  customers: CustomerAccount[];
  rewardClaims: RewardClaim[];
} {
  const products = INITIAL_PRODUCTS;
  const orders = createInitialOrders();
  const expenses = createInitialExpenses();
  const settings = DEFAULT_STORE_SETTINGS;
  const credentials = DEFAULT_ADMIN_CREDENTIALS;
  const customers = INITIAL_CUSTOMERS;
  const rewardClaims: RewardClaim[] = [];

  saveProducts(products);
  saveOrders(orders);
  saveExpenses(expenses);
  saveSettings(settings);
  saveCredentials(credentials);
  saveCustomers(customers);
  saveRewardClaims(rewardClaims);
  clearDeletedIds();

  return { products, orders, expenses, settings, credentials, customers, rewardClaims };
}
