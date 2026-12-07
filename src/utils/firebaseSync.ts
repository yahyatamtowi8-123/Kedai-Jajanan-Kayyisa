import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  CustomerAccount,
  Expense,
  MonthlyWinner,
  Order,
  Product,
  RewardClaim,
  StoreSettings,
} from '../types';

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

function clampStr(val: string | undefined, max: number): string {
  return String(val ?? '').slice(0, max);
}

function ensureMinStr(val: string | undefined, min: number, max: number, fallback: string): string {
  const cleaned = clampStr(String(val ?? '').trim(), max);
  return cleaned.length >= min ? cleaned : clampStr(fallback, max);
}

function sanitizeId(raw: string): string {
  const clean = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '-');
  return (clean.length >= 2 ? clean : `id-${clean || Date.now()}`).slice(0, 128);
}

function buildProductPayload(product: Product): Record<string, unknown> {
  const cleanPriceOptions = Array.isArray(product.priceOptions)
    ? product.priceOptions
        .slice(0, 20)
        .map((opt, idx) => ({
          id: sanitizeId(opt.id || `opt-${idx + 1}`),
          label: ensureMinStr(opt.label, 1, 60, `Harga ${idx + 1}`),
          costPrice: Math.max(0, Math.min(100000000, Number(opt.costPrice) || 0)),
          price: Math.max(0, Math.min(100000000, Number(opt.price) || 0)),
        }))
        .filter((opt) => opt.price > 0)
    : [];

  const cleanVariations = Array.isArray(product.variations)
    ? Array.from(
        new Set(
          product.variations
            .map((v) => clampStr(String(v ?? '').trim(), 60))
            .filter(Boolean)
        )
      ).slice(0, 30)
    : [];

  const primaryOption = cleanPriceOptions[0];
  const basePrice = primaryOption
    ? primaryOption.price
    : Math.max(0, Math.min(100000000, Number(product.price) || 0));
  const baseCost = primaryOption
    ? primaryOption.costPrice
    : Math.max(0, Math.min(100000000, Number(product.costPrice) || 0));

  const payload: Record<string, unknown> = {
    id: sanitizeId(product.id),
    name: ensureMinStr(product.name, 1, 120, 'Menu'),
    category: product.category === 'Minuman' ? 'Minuman' : 'Makanan',
    description: clampStr(product.description, 500),
    price: basePrice,
    costPrice: baseCost,
    available: Boolean(product.available),
    createdAt: clampStr(product.createdAt || new Date().toISOString(), 64),
  };
  if (cleanPriceOptions.length > 0) {
    payload.priceOptions = cleanPriceOptions;
  }
  if (cleanVariations.length > 0) {
    payload.variations = cleanVariations;
  }
  if (product.updatedAt) {
    payload.updatedAt = clampStr(product.updatedAt, 64);
  }
  if (product.imageUrl) {
    payload.imageUrl = clampStr(product.imageUrl, 150000);
  }
  if (product.artworkId) {
    payload.artworkId = clampStr(product.artworkId, 40);
  }
  return stripUndefinedDeep(payload);
}

function buildOrderPayload(order: Order): Record<string, unknown> {
  const safeItems =
    Array.isArray(order.items) && order.items.length > 0
      ? order.items.slice(0, 100).map((it) => {
          const entry: Record<string, unknown> = {
            productId: sanitizeId(it.productId || 'item'),
            name: ensureMinStr(it.name, 1, 180, 'Menu'),
            category: it.category === 'Minuman' ? 'Minuman' : 'Makanan',
            quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
            price: Math.max(0, Math.min(100000000, Number(it.price) || 0)),
            costPrice: Math.max(0, Math.min(100000000, Number(it.costPrice) || 0)),
          };
          if (it.priceOptionLabel) {
            entry.priceOptionLabel = clampStr(it.priceOptionLabel, 60);
          }
          if (it.variation) {
            entry.variation = clampStr(it.variation, 60);
          }
          return entry;
        })
      : [
          {
            productId: 'item-1',
            name: 'Pesanan',
            category: 'Makanan',
            quantity: 1,
            price: Math.max(0, Number(order.totalAmount) || 0),
            costPrice: Math.max(0, Number(order.totalCost) || 0),
          },
        ];

  const payload: Record<string, unknown> = {
    id: sanitizeId(order.id),
    orderNumber: ensureMinStr(order.orderNumber, 4, 64, `KY-${Date.now()}`),
    customerName: ensureMinStr(order.customerName, 2, 100, 'Pelanggan'),
    customerWhatsapp: clampStr(order.customerWhatsapp, 20),
    orderType: order.orderType === 'Antar ke Alamat' ? 'Antar ke Alamat' : 'Ambil di Tempat',
    deliveryAddress: clampStr(order.deliveryAddress, 300),
    paymentMethod:
      order.paymentMethod === 'Tunai' || order.paymentMethod === 'Transfer'
        ? order.paymentMethod
        : 'QRIS',
    notes: clampStr(order.notes, 300),
    items: safeItems,
    totalAmount: Math.max(0, Math.min(1000000000, Number(order.totalAmount) || 0)),
    totalCost: Math.max(0, Math.min(1000000000, Number(order.totalCost) || 0)),
    status:
      order.status === 'Diproses' ||
      order.status === 'Selesai' ||
      order.status === 'Dibatalkan'
        ? order.status
        : 'Menunggu Konfirmasi',
    source: order.source === 'Kasir' ? 'Kasir' : 'Online',
    createdAt: clampStr(order.createdAt || new Date().toISOString(), 64),
  };
  if (order.updatedAt) {
    payload.updatedAt = clampStr(order.updatedAt, 64);
  }
  if (order.customerId) {
    payload.customerId = clampStr(order.customerId, 128);
  }
  if (order.customerUid) {
    payload.customerUid = clampStr(order.customerUid, 128);
  }
  return stripUndefinedDeep(payload);
}

function buildCustomerPayload(customer: CustomerAccount): Record<string, unknown> {
  const safePhone = ensureMinStr(customer.phone, 10, 20, '628000000000');
  const payload: Record<string, unknown> = {
    id: sanitizeId(customer.id),
    name: ensureMinStr(customer.name, 2, 100, 'Pelanggan'),
    address: ensureMinStr(customer.address, 5, 300, 'Alamat pelanggan'),
    phone: safePhone,
    password: clampStr(customer.password, 128),
    createdAt: clampStr(customer.createdAt || new Date().toISOString(), 64),
  };
  if (customer.username && customer.username.trim().length >= 2) {
    payload.username = clampStr(customer.username.trim().toLowerCase(), 64);
  }
  if (customer.updatedAt) {
    payload.updatedAt = clampStr(customer.updatedAt, 64);
  }
  if (customer.uid) {
    payload.uid = clampStr(customer.uid, 128);
  }
  if (customer.avatarUrl) {
    payload.avatarUrl = clampStr(customer.avatarUrl, 150000);
  }
  return stripUndefinedDeep(payload);
}

function buildExpensePayload(expense: Expense): Record<string, unknown> {
  const rawDate = String(expense.date || '').trim();
  const safeDate =
    rawDate.length === 10 ? rawDate : new Date().toISOString().slice(0, 10);
  const payload: Record<string, unknown> = {
    id: sanitizeId(expense.id),
    title: ensureMinStr(expense.title, 2, 140, 'Pengeluaran'),
    category: ensureMinStr(expense.category, 1, 80, 'Operasional'),
    amount: Math.max(0, Math.min(1000000000, Number(expense.amount) || 0)),
    date: safeDate,
  };
  if (expense.updatedAt) {
    payload.updatedAt = clampStr(expense.updatedAt, 64);
  }
  if (expense.notes) {
    payload.notes = clampStr(expense.notes, 300);
  }
  return stripUndefinedDeep(payload);
}

function buildRewardClaimPayload(claim: RewardClaim): Record<string, unknown> {
  const rawMonth = String(claim.monthKey || '').trim();
  const safeMonth =
    rawMonth.length === 7 ? rawMonth : new Date().toISOString().slice(0, 7);
  const payload: Record<string, unknown> = {
    id: sanitizeId(claim.id),
    monthKey: safeMonth,
    rank: Math.max(1, Math.min(20, Number(claim.rank) || 1)),
    customerId: ensureMinStr(claim.customerId, 2, 128, 'cust'),
    customerName: ensureMinStr(claim.customerName, 2, 100, 'Pemenang'),
    customerPhone: ensureMinStr(claim.customerPhone, 10, 20, '628000000000'),
    prizeTitle: ensureMinStr(claim.prizeTitle, 2, 160, 'Hadiah Reward'),
    voucherCode: ensureMinStr(claim.voucherCode, 4, 40, 'KYS-REWARD'),
    claimedAt: clampStr(claim.claimedAt || new Date().toISOString(), 64),
  };
  if (claim.customerUid) {
    payload.customerUid = clampStr(claim.customerUid, 128);
  }
  return stripUndefinedDeep(payload);
}

function buildSettingsPayload(settings: StoreSettings): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    storeName: clampStr(String(settings.storeName || '').trim() || 'Kedai Jajanan Kayyisa', 100),
    tagline: clampStr(settings.tagline, 200),
    address: clampStr(settings.address, 250),
    whatsappNumber: clampStr(settings.whatsappNumber, 20),
    customLogoUrl: clampStr(settings.customLogoUrl, 150000),
    waOpeningTemplate: clampStr(settings.waOpeningTemplate, 300),
    waClosingTemplate: clampStr(settings.waClosingTemplate, 300),
    waAdminOpeningTemplate: clampStr(settings.waAdminOpeningTemplate, 350),
    waAdminClosingTemplate: clampStr(settings.waAdminClosingTemplate, 350),
  };
  if (settings.customNotificationTone && typeof settings.customNotificationTone === 'object') {
    const t = settings.customNotificationTone;
    const rawData = String(t.dataUrl || '');
    const safeData = rawData.length <= 450000 ? rawData : '';
    payload.customNotificationTone = {
      fileName: clampStr(t.fileName, 140),
      mimeType: clampStr(t.mimeType || 'audio/mpeg', 80),
      sizeBytes: Math.max(0, Math.min(5000000, Number(t.sizeBytes) || 0)),
      dataUrl: safeData,
      updatedAt: clampStr(t.updatedAt || new Date().toISOString(), 64),
    };
  }
  if (settings.updatedAt) {
    payload.updatedAt = clampStr(settings.updatedAt, 64);
  }
  if (settings.rewardSettings) {
    payload.rewardSettings = stripUndefinedDeep(settings.rewardSettings);
  }
  if (settings.spreadsheetConfig) {
    payload.spreadsheetConfig = stripUndefinedDeep(settings.spreadsheetConfig);
  }
  if (Array.isArray(settings.announcements)) {
    payload.announcements = settings.announcements.slice(0, 20).map((ann, idx) => {
      const cat =
        ann.category === 'Kebijakan Baru' ||
        ann.category === 'Promo & Jadwal' ||
        ann.category === 'Penting'
          ? ann.category
          : 'Informasi';
      const item: Record<string, unknown> = {
        id: sanitizeId(ann.id || `ann-${idx + 1}`),
        title: clampStr(String(ann.title || '').trim(), 120),
        message: clampStr(String(ann.message || '').trim(), 1000),
        category: cat,
        enabled: Boolean(ann.enabled),
        createdAt: clampStr(ann.createdAt || new Date().toISOString(), 64),
      };
      if (ann.updatedAt) {
        item.updatedAt = clampStr(ann.updatedAt, 64);
      }
      return item;
    });
  }
  return stripUndefinedDeep(payload);
}

export const DEVICE_SESSION_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `dev-${crypto.randomUUID().slice(0, 12)}`
    : `dev-${Math.random().toString(36).slice(2, 10)}`;

let pendingSignalTimer: ReturnType<typeof setTimeout> | null = null;

export async function emitGlobalSyncSignal(): Promise<void> {
  if (pendingSignalTimer !== null) {
    clearTimeout(pendingSignalTimer);
    pendingSignalTimer = null;
  }
  try {
    await setDoc(doc(db, 'sync_signals', 'global'), {
      last_updated: serverTimestamp(),
      updated_by: DEVICE_SESSION_ID,
    });
  } catch (error) {
    // Jangan gagalkan operasi utama bila signal throttle/offline
    console.warn('Global sync signal warning:', error);
  }
}

export function scheduleEmitGlobalSyncSignal(delayMs = 800): void {
  if (pendingSignalTimer !== null) {
    clearTimeout(pendingSignalTimer);
  }
  pendingSignalTimer = setTimeout(() => {
    pendingSignalTimer = null;
    void emitGlobalSyncSignal();
  }, delayMs);
}

export async function saveTombstoneToCloud(entityId: string): Promise<void> {
  const docId = sanitizeId(entityId);
  const path = `tombstones/${docId}`;
  try {
    await setDoc(doc(db, 'tombstones', docId), {
      id: docId,
      deletedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearTombstoneFromCloud(entityId: string): Promise<void> {
  const docId = sanitizeId(entityId);
  const path = `tombstones/${docId}`;
  try {
    await deleteDoc(doc(db, 'tombstones', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveProductToCloud(product: Product): Promise<void> {
  const docId = sanitizeId(product.id);
  const path = `products/${docId}`;
  try {
    await setDoc(doc(db, 'products', docId), buildProductPayload(product));
    scheduleEmitGlobalSyncSignal();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductFromCloud(productId: string): Promise<void> {
  const docId = sanitizeId(productId);
  const path = `products/${docId}`;
  try {
    await Promise.all([
      deleteDoc(doc(db, 'products', docId)),
      setDoc(doc(db, 'tombstones', docId), {
        id: docId,
        deletedAt: new Date().toISOString(),
      }),
    ]);
    scheduleEmitGlobalSyncSignal();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveOrderToCloud(order: Order): Promise<void> {
  const docId = sanitizeId(order.id);
  const path = `orders/${docId}`;
  try {
    await setDoc(doc(db, 'orders', docId), buildOrderPayload(order));
    scheduleEmitGlobalSyncSignal();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteOrderFromCloud(orderId: string): Promise<void> {
  const docId = sanitizeId(orderId);
  const path = `orders/${docId}`;
  try {
    await Promise.all([
      deleteDoc(doc(db, 'orders', docId)),
      setDoc(doc(db, 'tombstones', docId), {
        id: docId,
        deletedAt: new Date().toISOString(),
      }),
    ]);
    scheduleEmitGlobalSyncSignal();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCustomerToCloud(customer: CustomerAccount): Promise<void> {
  const docId = sanitizeId(customer.id);
  const path = `customers/${docId}`;
  try {
    await setDoc(doc(db, 'customers', docId), buildCustomerPayload(customer));
    scheduleEmitGlobalSyncSignal();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCustomerFromCloud(customerId: string): Promise<void> {
  const docId = sanitizeId(customerId);
  const path = `customers/${docId}`;
  try {
    await Promise.all([
      deleteDoc(doc(db, 'customers', docId)),
      setDoc(doc(db, 'tombstones', docId), {
        id: docId,
        deletedAt: new Date().toISOString(),
      }),
    ]);
    scheduleEmitGlobalSyncSignal();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveExpenseToCloud(expense: Expense): Promise<void> {
  const docId = sanitizeId(expense.id);
  const path = `expenses/${docId}`;
  try {
    await setDoc(doc(db, 'expenses', docId), buildExpensePayload(expense));
    scheduleEmitGlobalSyncSignal();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteExpenseFromCloud(expenseId: string): Promise<void> {
  const docId = sanitizeId(expenseId);
  const path = `expenses/${docId}`;
  try {
    await Promise.all([
      deleteDoc(doc(db, 'expenses', docId)),
      setDoc(doc(db, 'tombstones', docId), {
        id: docId,
        deletedAt: new Date().toISOString(),
      }),
    ]);
    scheduleEmitGlobalSyncSignal();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSettingsToCloud(settings: StoreSettings): Promise<void> {
  const path = 'settings/store';
  try {
    await setDoc(doc(db, 'settings', 'store'), buildSettingsPayload(settings));
    scheduleEmitGlobalSyncSignal();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveRewardClaimToCloud(claim: RewardClaim): Promise<void> {
  const docId = sanitizeId(claim.id);
  const path = `reward_claims/${docId}`;
  try {
    await setDoc(doc(db, 'reward_claims', docId), buildRewardClaimPayload(claim));
    scheduleEmitGlobalSyncSignal();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncLeaderboardToCloud(
  winners: MonthlyWinner[],
  announced: boolean
): Promise<void> {
  for (const w of winners) {
    const id = sanitizeId(`win-${w.monthKey}-${w.rank}`);
    const path = `leaderboard/${id}`;
    try {
      await setDoc(doc(db, 'leaderboard', id), {
        id,
        monthKey: clampStr(w.monthKey, 7),
        rank: w.rank,
        customerName: ensureMinStr(w.name, 2, 100, 'Pelanggan'),
        orderCount: Math.max(1, w.orderCount),
        totalSpent: Math.max(0, w.totalSpent),
        prizeTitle: ensureMinStr(w.prizeTitle, 2, 160, 'Hadiah Reward'),
        announced,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function pushAllLocalDataToCloud(data: {
  products: Product[];
  orders: Order[];
  expenses: Expense[];
  customers: CustomerAccount[];
  rewardClaims: RewardClaim[];
  settings: StoreSettings;
}): Promise<void> {
  await saveSettingsToCloud(data.settings);
  await Promise.all([
    ...data.products.map((p) => saveProductToCloud(p)),
    ...data.orders.map((o) => saveOrderToCloud(o)),
    ...data.expenses.map((e) => saveExpenseToCloud(e)),
    ...data.customers.map((c) => saveCustomerToCloud(c)),
    ...data.rewardClaims.map((r) => saveRewardClaimToCloud(r)),
  ]);
  await emitGlobalSyncSignal();
}

export async function resetCloudStoreCollections(params: {
  productIds: string[];
  orderIds: string[];
  expenseIds: string[];
  customerIds: string[];
  rewardClaimIds: string[];
  defaultSettings: StoreSettings;
}): Promise<void> {
  await saveSettingsToCloud(params.defaultSettings);
  await Promise.all([
    ...params.productIds.map((id) => deleteProductFromCloud(id)),
    ...params.orderIds.map((id) => deleteOrderFromCloud(id)),
    ...params.expenseIds.map((id) => deleteExpenseFromCloud(id)),
    ...params.customerIds.map((id) => deleteCustomerFromCloud(id)),
    ...params.rewardClaimIds.map(async (rawId) => {
      const docId = sanitizeId(rawId);
      const path = `reward_claims/${docId}`;
      try {
        await Promise.all([
          deleteDoc(doc(db, 'reward_claims', docId)),
          setDoc(doc(db, 'tombstones', docId), {
            id: docId,
            deletedAt: new Date().toISOString(),
          }),
        ]);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    }),
  ]);
}

export function subscribeAllStoreCollections(callbacks: {
  onProducts: (products: Product[], removedIds: string[], fromCache: boolean) => void;
  onSettings: (settings: StoreSettings | null, fromCache: boolean) => void;
  onOrders: (orders: Order[], removedIds: string[]) => void;
  onCustomers: (customers: CustomerAccount[], removedIds: string[]) => void;
  onExpenses: (expenses: Expense[], removedIds: string[]) => void;
  onRewardClaims: (claims: RewardClaim[], removedIds: string[]) => void;
  onTombstones: (deletedIds: string[]) => void;
  onSyncSignal?: (signal: { updatedBy: string; lastUpdatedIso: string }) => void;
  onSyncState?: (state: { hasSnapshot: boolean; fromCache: boolean }) => void;
  onError?: (err: Error) => void;
}): Unsubscribe {
  let hasInitialProducts = false;
  let hasInitialOrders = false;
  let hasInitialCustomers = false;
  let hasInitialExpenses = false;
  let hasInitialClaims = false;

  let productsFromCache = true;
  let settingsFromCache = true;
  let ordersFromCache = true;
  let customersFromCache = true;
  let hasProductsSnap = false;
  let hasSettingsSnap = false;
  let hasOrdersSnap = false;
  let hasCustomersSnap = false;

  const emitSyncState = () => {
    const anySnap =
      hasProductsSnap || hasSettingsSnap || hasOrdersSnap || hasCustomersSnap;
    const anyServerSnap =
      (hasProductsSnap && !productsFromCache) ||
      (hasSettingsSnap && !settingsFromCache) ||
      (hasOrdersSnap && !ordersFromCache) ||
      (hasCustomersSnap && !customersFromCache);

    callbacks.onSyncState?.({
      hasSnapshot: anySnap,
      fromCache: anySnap ? !anyServerSnap : true,
    });
  };

  const unsubProducts = onSnapshot(
    collection(db, 'products'),
    { includeMetadataChanges: true },
    (snap) => {
      hasProductsSnap = true;
      productsFromCache = snap.metadata.fromCache;
      emitSyncState();
      const removedIds = hasInitialProducts
        ? snap
            .docChanges()
            .filter((ch) => ch.type === 'removed')
            .map((ch) => ch.doc.id)
        : [];
      hasInitialProducts = true;
      callbacks.onProducts(
        snap.docs.map((d) => d.data() as Product),
        removedIds,
        snap.metadata.fromCache
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'products');
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  const unsubSettings = onSnapshot(
    doc(db, 'settings', 'store'),
    { includeMetadataChanges: true },
    (snap) => {
      hasSettingsSnap = true;
      settingsFromCache = snap.metadata.fromCache;
      emitSyncState();
      callbacks.onSettings(
        snap.exists() ? (snap.data() as StoreSettings) : null,
        snap.metadata.fromCache
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, 'settings/store');
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  const unsubOrders = onSnapshot(
    collection(db, 'orders'),
    { includeMetadataChanges: true },
    (snap) => {
      hasOrdersSnap = true;
      ordersFromCache = snap.metadata.fromCache;
      emitSyncState();
      const removedIds = hasInitialOrders
        ? snap
            .docChanges()
            .filter((ch) => ch.type === 'removed')
            .map((ch) => ch.doc.id)
        : [];
      hasInitialOrders = true;
      callbacks.onOrders(
        snap.docs.map((d) => d.data() as Order),
        removedIds
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  const unsubCustomers = onSnapshot(
    collection(db, 'customers'),
    { includeMetadataChanges: true },
    (snap) => {
      hasCustomersSnap = true;
      customersFromCache = snap.metadata.fromCache;
      emitSyncState();
      const removedIds = hasInitialCustomers
        ? snap
            .docChanges()
            .filter((ch) => ch.type === 'removed')
            .map((ch) => ch.doc.id)
        : [];
      hasInitialCustomers = true;
      callbacks.onCustomers(
        snap.docs.map((d) => d.data() as CustomerAccount),
        removedIds
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'customers');
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  const unsubExpenses = onSnapshot(
    collection(db, 'expenses'),
    (snap) => {
      const removedIds = hasInitialExpenses
        ? snap
            .docChanges()
            .filter((ch) => ch.type === 'removed')
            .map((ch) => ch.doc.id)
        : [];
      hasInitialExpenses = true;
      callbacks.onExpenses(
        snap.docs.map((d) => d.data() as Expense),
        removedIds
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'expenses');
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  const unsubClaims = onSnapshot(
    collection(db, 'reward_claims'),
    (snap) => {
      const removedIds = hasInitialClaims
        ? snap
            .docChanges()
            .filter((ch) => ch.type === 'removed')
            .map((ch) => ch.doc.id)
        : [];
      hasInitialClaims = true;
      callbacks.onRewardClaims(
        snap.docs.map((d) => d.data() as RewardClaim),
        removedIds
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'reward_claims');
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  const unsubTombstones = onSnapshot(
    collection(db, 'tombstones'),
    (snap) => {
      const ids = snap.docs
        .map((d) => (d.data() as { id?: string }).id || d.id)
        .filter(Boolean);
      if (ids.length > 0) {
        callbacks.onTombstones(ids);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'tombstones');
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  let lastSeenSignalStamp = '';
  const unsubSyncSignal = onSnapshot(
    doc(db, 'sync_signals', 'global'),
    (snap) => {
      if (!snap.exists() || snap.metadata.hasPendingWrites) return;
      const data = snap.data() as {
        updated_by?: string;
        last_updated?: { toDate?: () => Date } | string;
      };
      const updatedBy = String(data?.updated_by || '');
      if (!updatedBy || updatedBy === DEVICE_SESSION_ID) return;
      const rawUpdated = data?.last_updated;
      const iso =
        rawUpdated && typeof rawUpdated === 'object' && typeof rawUpdated.toDate === 'function'
          ? rawUpdated.toDate().toISOString()
          : typeof rawUpdated === 'string'
            ? rawUpdated
            : '';
      if (!iso || iso === lastSeenSignalStamp) return;
      lastSeenSignalStamp = iso;
      callbacks.onSyncSignal?.({ updatedBy, lastUpdatedIso: iso });
    },
    (error) => {
      console.warn('Global sync signal listener warning:', error);
    }
  );

  return () => {
    unsubProducts();
    unsubSettings();
    unsubOrders();
    unsubCustomers();
    unsubExpenses();
    unsubClaims();
    unsubTombstones();
    unsubSyncSignal();
  };
}
