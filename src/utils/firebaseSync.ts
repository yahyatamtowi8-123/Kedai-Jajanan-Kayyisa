import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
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

function clampStr(val: string | undefined, max: number): string {
  return String(val ?? '').slice(0, max);
}

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '-');
  return (clean.length >= 2 ? clean : `id-${clean || Date.now()}`).slice(0, 128);
}

function buildProductPayload(product: Product): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: sanitizeId(product.id),
    name: clampStr(product.name.trim(), 120) || 'Menu',
    category: product.category === 'Minuman' ? 'Minuman' : 'Makanan',
    description: clampStr(product.description, 500),
    price: Math.max(0, Math.min(100000000, Number(product.price) || 0)),
    costPrice: Math.max(0, Math.min(100000000, Number(product.costPrice) || 0)),
    available: Boolean(product.available),
    createdAt: clampStr(product.createdAt || new Date().toISOString(), 64),
  };
  if (product.updatedAt) {
    payload.updatedAt = clampStr(product.updatedAt, 64);
  }
  if (product.imageUrl) {
    payload.imageUrl = clampStr(product.imageUrl, 150000);
  }
  if (product.artworkId) {
    payload.artworkId = clampStr(product.artworkId, 40);
  }
  return payload;
}

function buildOrderPayload(order: Order): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: sanitizeId(order.id),
    orderNumber: clampStr(order.orderNumber, 64),
    customerName: clampStr(order.customerName.trim(), 100) || 'Pelanggan',
    customerWhatsapp: clampStr(order.customerWhatsapp, 20),
    orderType: order.orderType === 'Antar ke Alamat' ? 'Antar ke Alamat' : 'Ambil di Tempat',
    deliveryAddress: clampStr(order.deliveryAddress, 300),
    paymentMethod: order.paymentMethod,
    notes: clampStr(order.notes, 300),
    items: order.items.slice(0, 100),
    totalAmount: Math.max(0, Number(order.totalAmount) || 0),
    totalCost: Math.max(0, Number(order.totalCost) || 0),
    status: order.status,
    source: order.source,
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
  return payload;
}

function buildCustomerPayload(customer: CustomerAccount): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: sanitizeId(customer.id),
    name: clampStr(customer.name.trim(), 100),
    address: clampStr(customer.address.trim(), 300),
    phone: clampStr(customer.phone.trim(), 20),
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
  return payload;
}

function buildExpensePayload(expense: Expense): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: sanitizeId(expense.id),
    title: clampStr(expense.title.trim(), 140),
    category: clampStr(expense.category.trim(), 80),
    amount: Math.max(0, Number(expense.amount) || 0),
    date: clampStr(expense.date, 10),
  };
  if (expense.updatedAt) {
    payload.updatedAt = clampStr(expense.updatedAt, 64);
  }
  if (expense.notes) {
    payload.notes = clampStr(expense.notes, 300);
  }
  return payload;
}

function buildRewardClaimPayload(claim: RewardClaim): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: sanitizeId(claim.id),
    monthKey: clampStr(claim.monthKey, 7),
    rank: Math.max(1, Math.min(20, Number(claim.rank) || 1)),
    customerId: clampStr(claim.customerId, 128),
    customerName: clampStr(claim.customerName, 100),
    customerPhone: clampStr(claim.customerPhone, 20),
    prizeTitle: clampStr(claim.prizeTitle, 160),
    voucherCode: clampStr(claim.voucherCode, 40),
    claimedAt: clampStr(claim.claimedAt || new Date().toISOString(), 64),
  };
  if (claim.customerUid) {
    payload.customerUid = clampStr(claim.customerUid, 128);
  }
  return payload;
}

function buildSettingsPayload(settings: StoreSettings): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    storeName: clampStr(settings.storeName.trim() || 'Kedai Jajanan Kayyisa', 100),
    tagline: clampStr(settings.tagline, 200),
    address: clampStr(settings.address, 250),
    whatsappNumber: clampStr(settings.whatsappNumber, 20),
    customLogoUrl: clampStr(settings.customLogoUrl, 150000),
    waOpeningTemplate: clampStr(settings.waOpeningTemplate, 300),
    waClosingTemplate: clampStr(settings.waClosingTemplate, 300),
  };
  if (settings.updatedAt) {
    payload.updatedAt = clampStr(settings.updatedAt, 64);
  }
  if (settings.rewardSettings) {
    payload.rewardSettings = settings.rewardSettings;
  }
  if (settings.spreadsheetConfig) {
    payload.spreadsheetConfig = settings.spreadsheetConfig;
  }
  return payload;
}

export async function saveProductToCloud(product: Product): Promise<void> {
  const docId = sanitizeId(product.id);
  const path = `products/${docId}`;
  try {
    await setDoc(doc(db, 'products', docId), buildProductPayload(product));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductFromCloud(productId: string): Promise<void> {
  const docId = sanitizeId(productId);
  const path = `products/${docId}`;
  try {
    await deleteDoc(doc(db, 'products', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveOrderToCloud(order: Order): Promise<void> {
  const docId = sanitizeId(order.id);
  const path = `orders/${docId}`;
  try {
    await setDoc(doc(db, 'orders', docId), buildOrderPayload(order));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteOrderFromCloud(orderId: string): Promise<void> {
  const docId = sanitizeId(orderId);
  const path = `orders/${docId}`;
  try {
    await deleteDoc(doc(db, 'orders', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCustomerToCloud(customer: CustomerAccount): Promise<void> {
  const docId = sanitizeId(customer.id);
  const path = `customers/${docId}`;
  try {
    await setDoc(doc(db, 'customers', docId), buildCustomerPayload(customer));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCustomerFromCloud(customerId: string): Promise<void> {
  const docId = sanitizeId(customerId);
  const path = `customers/${docId}`;
  try {
    await deleteDoc(doc(db, 'customers', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveExpenseToCloud(expense: Expense): Promise<void> {
  const docId = sanitizeId(expense.id);
  const path = `expenses/${docId}`;
  try {
    await setDoc(doc(db, 'expenses', docId), buildExpensePayload(expense));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteExpenseFromCloud(expenseId: string): Promise<void> {
  const docId = sanitizeId(expenseId);
  const path = `expenses/${docId}`;
  try {
    await deleteDoc(doc(db, 'expenses', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSettingsToCloud(settings: StoreSettings): Promise<void> {
  const path = 'settings/store';
  try {
    await setDoc(doc(db, 'settings', 'store'), buildSettingsPayload(settings));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveRewardClaimToCloud(claim: RewardClaim): Promise<void> {
  const docId = sanitizeId(claim.id);
  const path = `reward_claims/${docId}`;
  try {
    await setDoc(doc(db, 'reward_claims', docId), buildRewardClaimPayload(claim));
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
        customerName: clampStr(w.name, 100),
        orderCount: Math.max(1, w.orderCount),
        totalSpent: Math.max(0, w.totalSpent),
        prizeTitle: clampStr(w.prizeTitle, 160),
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
}

export function subscribePublicStorefront(callbacks: {
  onProducts: (products: Product[], removedIds: string[]) => void;
  onSettings: (settings: StoreSettings) => void;
  onSyncState?: (state: { hasSnapshot: boolean; fromCache: boolean }) => void;
  onError?: (err: Error) => void;
}): Unsubscribe {
  let hasInitialProducts = false;
  let productsFromCache = true;
  let settingsFromCache = true;
  let hasProductsSnap = false;
  let hasSettingsSnap = false;

  const emitSyncState = () => {
    callbacks.onSyncState?.({
      hasSnapshot: hasProductsSnap || hasSettingsSnap,
      fromCache:
        (hasProductsSnap ? productsFromCache : true) &&
        (hasSettingsSnap ? settingsFromCache : true),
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
      const items = snap.docs.map((d) => d.data() as Product);
      callbacks.onProducts(items, removedIds);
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
      if (snap.exists()) {
        callbacks.onSettings(snap.data() as StoreSettings);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, 'settings/store');
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  return () => {
    unsubProducts();
    unsubSettings();
  };
}

export function subscribeAdminCloudCollections(callbacks: {
  onOrders: (orders: Order[], removedIds: string[]) => void;
  onCustomers: (customers: CustomerAccount[], removedIds: string[]) => void;
  onExpenses: (expenses: Expense[], removedIds: string[]) => void;
  onRewardClaims: (claims: RewardClaim[], removedIds: string[]) => void;
  onError?: (err: Error) => void;
}): Unsubscribe {
  let hasInitialOrders = false;
  let hasInitialCustomers = false;
  let hasInitialExpenses = false;
  let hasInitialClaims = false;

  const unsubOrders = onSnapshot(
    collection(db, 'orders'),
    (snap) => {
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
    (snap) => {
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

  return () => {
    unsubOrders();
    unsubCustomers();
    unsubExpenses();
    unsubClaims();
  };
}

export function subscribeCustomerCloudCollections(
  uid: string,
  callbacks: {
    onOrders: (orders: Order[]) => void;
    onRewardClaims: (claims: RewardClaim[]) => void;
    onError?: (err: Error) => void;
  }
): Unsubscribe {
  const unsubOrders = onSnapshot(
    query(collection(db, 'orders'), where('customerUid', '==', uid)),
    (snap) => {
      callbacks.onOrders(snap.docs.map((d) => d.data() as Order));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  const unsubClaims = onSnapshot(
    query(collection(db, 'reward_claims'), where('customerUid', '==', uid)),
    (snap) => {
      callbacks.onRewardClaims(snap.docs.map((d) => d.data() as RewardClaim));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'reward_claims');
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  return () => {
    unsubOrders();
    unsubClaims();
  };
}
