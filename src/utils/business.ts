import type {
  AdminCredentials,
  CartItem,
  CheckoutFormValues,
  CustomerAccount,
  Expense,
  MonthlyWinner,
  Order,
  OrderGuideState,
  OrderItem,
  OrderType,
  PaymentMethod,
  PeriodFilter,
  Product,
  ProductCategory,
  ProductPriceOption,
  RewardClaim,
  RewardPrize,
  RewardSettings,
  StoreAnnouncement,
  StoreBackupData,
  StoreSettings,
} from '../types';
import { formatDateTime, formatRupiah, normalizeWhatsAppNumber, toLocalDateKey } from './format';

let entityCounter = 0;

export function generateEntityId(prefix: string): string {
  entityCounter = (entityCounter + 1) % 10000;
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${Date.now()}-${String(entityCounter).padStart(3, '0')}${rand}`;
}

export function getNextMonotonicTimestamp(
  previousIso?: string,
  now: Date = new Date()
): string {
  const nowMs = now.getTime();
  const prevMs = previousIso ? Date.parse(previousIso) : Number.NaN;
  if (Number.isFinite(prevMs) && prevMs >= nowMs) {
    return new Date(prevMs + 1).toISOString();
  }
  const isoNow = now.toISOString();
  if (previousIso && previousIso >= isoNow) {
    return new Date(nowMs + 1).toISOString();
  }
  return isoNow;
}

export function getProductPriceOptions(product: Product): ProductPriceOption[] {
  if (Array.isArray(product.priceOptions) && product.priceOptions.length > 0) {
    const valid = product.priceOptions
      .filter((opt) => opt && Number.isFinite(Number(opt.price)) && Number(opt.price) > 0)
      .map((opt, idx) => ({
        id: opt.id || `opt-${idx + 1}`,
        label: (opt.label || '').trim() || `Pilihan ${idx + 1}`,
        costPrice: Math.max(0, Math.round(Number(opt.costPrice) || 0)),
        price: Math.max(0, Math.round(Number(opt.price) || 0)),
      }));
    if (valid.length > 0) {
      return valid;
    }
  }
  return [
    {
      id: 'default',
      label: 'Standar',
      costPrice: Math.max(0, Math.round(Number(product.costPrice) || 0)),
      price: Math.max(0, Math.round(Number(product.price) || 0)),
    },
  ];
}

export function getProductVariations(product: Product): string[] {
  if (!Array.isArray(product.variations)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of product.variations) {
    const clean = String(raw || '').trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function getProductPriceSummary(product: Product): {
  minPrice: number;
  maxPrice: number;
  minCost: number;
  maxCost: number;
  hasMultiplePrices: boolean;
} {
  const options = getProductPriceOptions(product);
  const prices = options.map((o) => o.price);
  const costs = options.map((o) => o.costPrice);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const minCost = Math.min(...costs);
  const maxCost = Math.max(...costs);
  return {
    minPrice,
    maxPrice,
    minCost,
    maxCost,
    hasMultiplePrices: options.length > 1,
  };
}

export function getCartItemKey(
  productId: string,
  priceOptionId?: string,
  variation?: string
): string {
  const optKey = (priceOptionId || 'default').trim() || 'default';
  const varKey = (variation || '').trim().toLowerCase();
  return `${productId}::${optKey}::${varKey}`;
}

export function resolveCartItemUnitPrice(item: CartItem): number {
  if (item.selectedPriceOption && Number.isFinite(Number(item.selectedPriceOption.price))) {
    return Math.max(0, Math.round(Number(item.selectedPriceOption.price)));
  }
  return Math.max(0, Math.round(Number(item.product.price) || 0));
}

export function resolveCartItemUnitCost(item: CartItem): number {
  if (item.selectedPriceOption && Number.isFinite(Number(item.selectedPriceOption.costPrice))) {
    return Math.max(0, Math.round(Number(item.selectedPriceOption.costPrice)));
  }
  return Math.max(0, Math.round(Number(item.product.costPrice) || 0));
}

export function formatOrderItemDisplayName(
  productName: string,
  priceOptionLabel?: string,
  variation?: string,
  hasMultiplePriceOptions = false
): string {
  const cleanVar = (variation || '').trim();
  const cleanOpt = (priceOptionLabel || '').trim();
  const includeOpt =
    Boolean(cleanOpt) &&
    (hasMultiplePriceOptions || cleanOpt.toLowerCase() !== 'standar');
  const parts: string[] = [];
  if (cleanVar) parts.push(cleanVar);
  if (includeOpt) parts.push(cleanOpt);
  if (parts.length === 0) return productName;
  return `${productName} (${parts.join(' · ')})`;
}

export function calculateCartTotals(items: CartItem[]): {
  subtotal: number;
  totalQty: number;
  totalHpp: number;
} {
  let subtotal = 0;
  let totalQty = 0;
  let totalHpp = 0;

  for (const item of items) {
    const qty = Math.max(0, item.quantity);
    subtotal += resolveCartItemUnitPrice(item) * qty;
    totalHpp += resolveCartItemUnitCost(item) * qty;
    totalQty += qty;
  }

  return { subtotal, totalQty, totalHpp };
}

export function toOrderItems(cartItems: CartItem[]): OrderItem[] {
  return cartItems.map((item) => {
    const priceOptions = getProductPriceOptions(item.product);
    const chosenOption = item.selectedPriceOption;
    const chosenVar = item.selectedVariation?.trim() || undefined;
    const priceOptionLabel = chosenOption?.label?.trim() || undefined;
    const displayName = formatOrderItemDisplayName(
      item.product.name,
      priceOptionLabel,
      chosenVar,
      priceOptions.length > 1
    );

    const orderItem: OrderItem = {
      productId: item.product.id,
      name: displayName,
      category: item.product.category,
      quantity: item.quantity,
      price: resolveCartItemUnitPrice(item),
      costPrice: resolveCartItemUnitCost(item),
    };
    if (
      priceOptionLabel &&
      (priceOptions.length > 1 || priceOptionLabel.toLowerCase() !== 'standar')
    ) {
      orderItem.priceOptionLabel = priceOptionLabel;
    }
    if (chosenVar) {
      orderItem.variation = chosenVar;
    }
    return orderItem;
  });
}

export function generateOrderNumber(existingOrders: Order[], now: Date = new Date()): string {
  const datePart = toLocalDateKey(now).replace(/-/g, '');
  const prefix = `KY-${datePart}-`;
  let maxSeq = 0;

  for (const order of existingOrders) {
    if (order.orderNumber.startsWith(prefix)) {
      const seqStr = order.orderNumber.slice(prefix.length);
      const seq = Number.parseInt(seqStr, 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

function isRepeatedDigitsPhone(digits: string): boolean {
  const stripped = digits.replace(/^628?/, '');
  return (stripped.length > 0 && /^(\d)\1+$/.test(stripped)) || digits.startsWith('6280');
}

export function validateCheckoutForm(form: CheckoutFormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  const cleanName = form.customerName.trim();

  if (!cleanName) {
    errors.customerName = 'Nama pemesan wajib diisi.';
  } else if (cleanName.length < 2 || !/[a-zA-Z\u00C0-\u024F]/.test(cleanName)) {
    errors.customerName = 'Masukkan nama asli pemesan (minimal 2 huruf).';
  }

  const normalizedWa = normalizeWhatsAppNumber(form.customerWhatsapp);
  if (!normalizedWa) {
    errors.customerWhatsapp = 'Nomor WhatsApp pemesan wajib diisi.';
  } else if (
    normalizedWa.length < 10 ||
    normalizedWa.length > 15 ||
    isRepeatedDigitsPhone(normalizedWa)
  ) {
    errors.customerWhatsapp = 'Nomor WhatsApp tidak valid (10–15 digit angka aktif).';
  }

  if (form.orderType === 'Antar ke Alamat') {
    const cleanAddr = form.deliveryAddress.trim();
    if (!cleanAddr) {
      errors.deliveryAddress = 'Alamat pengiriman wajib diisi untuk layanan antar.';
    } else if (cleanAddr.length < 8) {
      errors.deliveryAddress = 'Tuliskan alamat pengiriman yang lengkap (minimal 8 karakter).';
    }
  }

  return errors;
}

export function validatePosOrderInput(input: {
  customerName: string;
  customerWhatsapp: string;
  orderType: OrderType;
  deliveryAddress: string;
}): string | null {
  const cleanName = input.customerName.trim();
  if (!cleanName || cleanName.length < 2 || !/[a-zA-Z\u00C0-\u024F]/.test(cleanName)) {
    return 'Masukkan nama asli pelanggan (minimal 2 huruf).';
  }

  if (input.customerWhatsapp.trim()) {
    const normalized = normalizeWhatsAppNumber(input.customerWhatsapp);
    if (normalized.length < 10 || normalized.length > 15 || isRepeatedDigitsPhone(normalized)) {
      return 'Nomor WhatsApp pelanggan tidak valid (harus 10–15 digit atau kosongkan).';
    }
  }

  if (input.orderType === 'Antar ke Alamat' && input.deliveryAddress.trim().length < 8) {
    return 'Alamat pengiriman lengkap wajib diisi (minimal 8 karakter).';
  }

  return null;
}

export function validateCustomerRegistration(
  input: {
    name: string;
    address: string;
    phone: string;
    password: string;
  },
  existingCustomers: CustomerAccount[],
  excludeCustomerId?: string
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!input.name.trim() || input.name.trim().length < 2) {
    errors.name = 'Nama lengkap minimal 2 karakter.';
  }
  if (!input.address.trim() || input.address.trim().length < 5) {
    errors.address = 'Alamat lengkap wajib diisi.';
  }
  const normalizedPhone = normalizeWhatsAppNumber(input.phone);
  if (
    !normalizedPhone ||
    normalizedPhone.length < 10 ||
    normalizedPhone.length > 15 ||
    isRepeatedDigitsPhone(normalizedPhone)
  ) {
    errors.phone = 'Nomor HP tidak valid (10–15 digit).';
  } else {
    const duplicate = existingCustomers.find(
      (c) =>
        c.id !== excludeCustomerId &&
        normalizeWhatsAppNumber(c.phone) === normalizedPhone
    );
    if (duplicate) {
      errors.phone = 'Nomor HP ini sudah terdaftar. Silakan login.';
    }
  }

  if (!excludeCustomerId && input.password.length < 4) {
    errors.password = 'Password minimal 4 karakter.';
  } else if (excludeCustomerId && input.password && input.password.length < 4) {
    errors.password = 'Password baru minimal 4 karakter.';
  }

  return errors;
}

export function generateUniqueUsername(
  fullName: string,
  existingCustomers: Array<Pick<CustomerAccount, 'id' | 'username'>>,
  excludeCustomerId?: string,
  reservedUsernames: string[] = ['admin']
): string {
  const sanitized = fullName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  const base = (sanitized || 'pelanggan').slice(0, 48);
  const used = new Set<string>(
    reservedUsernames.map((r) => r.trim().toLowerCase()).filter(Boolean)
  );

  for (const cust of existingCustomers) {
    if (excludeCustomerId && cust.id === excludeCustomerId) continue;
    if (cust.username && cust.username.trim()) {
      used.add(cust.username.trim().toLowerCase());
    }
  }

  if (!used.has(base)) {
    return base;
  }

  let suffix = 2;
  while (used.has(`${base}${suffix}`)) {
    suffix += 1;
  }
  return `${base}${suffix}`;
}

export function normalizeCustomerUsernames(
  customers: CustomerAccount[],
  reservedUsernames: string[] = ['admin']
): CustomerAccount[] {
  const assigned: CustomerAccount[] = [];
  const used = new Set<string>(
    reservedUsernames.map((r) => r.trim().toLowerCase()).filter(Boolean)
  );

  for (const customer of customers) {
    const existingClean = (customer.username || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

    let username = existingClean;
    if (!username || used.has(username)) {
      username = generateUniqueUsername(
        customer.name || 'pelanggan',
        assigned,
        undefined,
        Array.from(used)
      );
    }

    used.add(username);
    assigned.push({
      ...customer,
      username,
    });
  }

  return assigned;
}

export function mergeRecordsPermanently<
  T extends { id: string; updatedAt?: string },
>(localItems: T[], remoteItems: T[], deletedIds: string[] = []): T[] {
  const deletedSet = new Set(deletedIds);
  const map = new Map<string, T>();

  for (const local of localItems) {
    if (!local?.id || deletedSet.has(local.id)) continue;
    map.set(local.id, local);
  }

  for (const remote of remoteItems) {
    if (!remote?.id || deletedSet.has(remote.id)) continue;
    const existing = map.get(remote.id);
    if (!existing) {
      map.set(remote.id, remote);
      continue;
    }

    if (existing.updatedAt && (!remote.updatedAt || existing.updatedAt > remote.updatedAt)) {
      continue;
    }
    map.set(remote.id, remote);
  }

  return Array.from(map.values());
}

export function mergeStoreSettingsSafely(
  prev: StoreSettings,
  remote: Partial<StoreSettings>,
  defaults: {
    rewardSettings: RewardSettings;
    spreadsheetConfig: NonNullable<StoreSettings['spreadsheetConfig']>;
  },
  options?: { forcePreferLocal?: boolean }
): StoreSettings {
  const preferLocal =
    Boolean(options?.forcePreferLocal) ||
    (Boolean(prev.updatedAt) &&
      (!remote.updatedAt || prev.updatedAt! > remote.updatedAt));

  const base = preferLocal ? { ...remote, ...prev } : { ...prev, ...remote };
  const rawLogo = String(base.customLogoUrl || '').trim();
  const safeLogo =
    rawLogo.startsWith('data:image/') && rawLogo.length >= 149000 ? '' : rawLogo;
  const rawQris = String(base.qrisImageUrl || '').trim();
  const safeQris =
    rawQris.startsWith('data:image/') && rawQris.length >= 150001 ? '' : rawQris;

  let resolvedUpdatedAt = base.updatedAt;
  if (preferLocal && remote.updatedAt && (!prev.updatedAt || prev.updatedAt <= remote.updatedAt)) {
    resolvedUpdatedAt = getNextMonotonicTimestamp(remote.updatedAt);
  }

  const prevReward = prev.rewardSettings || defaults.rewardSettings;
  const remReward: Partial<RewardSettings> = remote.rewardSettings || {};
  const mergedReward: RewardSettings = preferLocal
    ? { ...defaults.rewardSettings, ...remReward, ...prevReward }
    : { ...defaults.rewardSettings, ...prevReward, ...remReward };

  const prevSurvey = prev.surveySettings;
  const remSurvey = remote.surveySettings;
  const mergedSurvey =
    prevSurvey || remSurvey
      ? preferLocal
        ? { ...(remSurvey || {}), ...(prevSurvey || {}) }
        : { ...(prevSurvey || {}), ...(remSurvey || {}) }
      : undefined;

  const prevSheet = prev.spreadsheetConfig || defaults.spreadsheetConfig;
  const remSheet: Partial<NonNullable<StoreSettings['spreadsheetConfig']>> =
    remote.spreadsheetConfig || {};

  const prevAnnouncements = Array.isArray(prev.announcements) ? prev.announcements : undefined;
  const remAnnouncements = Array.isArray(remote.announcements) ? remote.announcements : undefined;
  const mergedAnnouncements = preferLocal
    ? prevAnnouncements ?? remAnnouncements ?? []
    : remAnnouncements ?? prevAnnouncements ?? [];

  const prevTone = prev.customNotificationTone;
  const remTone = remote.customNotificationTone;
  const mergedTone = preferLocal ? prevTone ?? remTone : remTone ?? prevTone;

  const prevNotifSettings = prev.notificationSettings;
  const remNotifSettings = remote.notificationSettings;
  const mergedNotifSettings =
    prevNotifSettings || remNotifSettings
      ? preferLocal
        ? { ...(remNotifSettings || {}), ...(prevNotifSettings || {}) }
        : { ...(prevNotifSettings || {}), ...(remNotifSettings || {}) }
      : undefined;

  return {
    ...base,
    customLogoUrl: safeLogo,
    qrisImageUrl: safeQris,
    customNotificationTone: mergedTone,
    notificationSettings: mergedNotifSettings as StoreSettings['notificationSettings'],
    updatedAt: resolvedUpdatedAt,
    rewardSettings: mergedReward,
    surveySettings: mergedSurvey as StoreSettings['surveySettings'],
    announcements: mergedAnnouncements,
    spreadsheetConfig: {
      ...defaults.spreadsheetConfig,
      appsScriptUrl:
        (preferLocal ? prevSheet.appsScriptUrl : remSheet.appsScriptUrl) ||
        remSheet.appsScriptUrl ||
        prevSheet.appsScriptUrl ||
        '',
      spreadsheetUrl:
        (preferLocal ? prevSheet.spreadsheetUrl : remSheet.spreadsheetUrl) ||
        remSheet.spreadsheetUrl ||
        prevSheet.spreadsheetUrl ||
        '',
      autoSync: preferLocal
        ? prevSheet.autoSync ?? true
        : remSheet.autoSync ?? prevSheet.autoSync ?? true,
      lastSyncedAt: remSheet.lastSyncedAt || prevSheet.lastSyncedAt || '',
    },
  };
}

export function hasStoreSettingsChanged(a: StoreSettings, b: StoreSettings): boolean {
  if (a.storeName !== b.storeName) return true;
  if (a.tagline !== b.tagline) return true;
  if (a.address !== b.address) return true;
  if (a.whatsappNumber !== b.whatsappNumber) return true;
  if (a.customLogoUrl !== b.customLogoUrl) return true;
  if ((a.qrisImageUrl || '') !== (b.qrisImageUrl || '')) return true;
  if (a.waOpeningTemplate !== b.waOpeningTemplate) return true;
  if (a.waClosingTemplate !== b.waClosingTemplate) return true;
  if ((a.waAdminOpeningTemplate || '') !== (b.waAdminOpeningTemplate || '')) return true;
  if ((a.waAdminClosingTemplate || '') !== (b.waAdminClosingTemplate || '')) return true;
  if ((a.updatedAt || '') !== (b.updatedAt || '')) return true;
  if (
    JSON.stringify(a.customNotificationTone || null) !==
    JSON.stringify(b.customNotificationTone || null)
  ) {
    return true;
  }
  if (
    JSON.stringify(a.notificationSettings || null) !==
    JSON.stringify(b.notificationSettings || null)
  ) {
    return true;
  }
  if (JSON.stringify(a.rewardSettings || null) !== JSON.stringify(b.rewardSettings || null)) {
    return true;
  }
  if (JSON.stringify(a.surveySettings || null) !== JSON.stringify(b.surveySettings || null)) {
    return true;
  }
  if (JSON.stringify(a.announcements || []) !== JSON.stringify(b.announcements || [])) {
    return true;
  }
  const sa = a.spreadsheetConfig;
  const sb = b.spreadsheetConfig;
  if (
    (sa?.appsScriptUrl || '') !== (sb?.appsScriptUrl || '') ||
    (sa?.spreadsheetUrl || '') !== (sb?.spreadsheetUrl || '') ||
    Boolean(sa?.autoSync ?? true) !== Boolean(sb?.autoSync ?? true) ||
    (sa?.lastSyncedAt || '') !== (sb?.lastSyncedAt || '')
  ) {
    return true;
  }
  return false;
}

export function authenticateUnifiedLogin(
  identifier: string,
  password: string,
  adminCreds: AdminCredentials,
  customers: CustomerAccount[]
):
  | { role: 'admin' }
  | { role: 'customer'; customer: CustomerAccount }
  | null {
  const cleanId = identifier.trim();
  if (!cleanId || !password) return null;

  if (cleanId === adminCreds.username && password === adminCreds.password) {
    return { role: 'admin' };
  }

  const normalizedPhone = normalizeWhatsAppNumber(cleanId);
  const lowerId = cleanId.toLowerCase();

  const found = customers.find((c) => {
    if (c.password !== password) return false;
    const usernameMatch = Boolean(
      c.username && c.username.trim().toLowerCase() === lowerId
    );
    const phoneMatch =
      normalizedPhone.length >= 8 &&
      normalizeWhatsAppNumber(c.phone) === normalizedPhone;
    const nameMatch = c.name.trim().toLowerCase() === lowerId;
    return usernameMatch || phoneMatch || nameMatch;
  });

  if (found) {
    return { role: 'customer', customer: found };
  }

  return null;
}

export function verifyForgotPasswordIdentity(
  username: string,
  phone: string,
  customers: CustomerAccount[]
): CustomerAccount | null {
  const cleanUser = username.trim().toLowerCase().replace(/^@+/, '');
  const normalizedPhone = normalizeWhatsAppNumber(phone);
  if (!cleanUser || normalizedPhone.length < 10) return null;

  return (
    customers.find((c) => {
      const custUser = (c.username || '').trim().toLowerCase();
      const custPhone = normalizeWhatsAppNumber(c.phone);
      return custUser === cleanUser && custPhone === normalizedPhone;
    }) || null
  );
}

export interface BulkProductRowInput {
  name: string;
  category: ProductCategory;
  costPrice: string | number;
  price: string | number;
  available?: boolean;
  description?: string;
}

export function buildBulkProducts(
  rows: BulkProductRowInput[],
  nowIso: string = new Date().toISOString()
): { validProducts: Product[]; errors: string[] } {
  const validProducts: Product[] = [];
  const errors: string[] = [];

  rows.forEach((row, index) => {
    const name = String(row.name || '').trim();
    const costRaw = String(row.costPrice ?? '').trim();
    const priceRaw = String(row.price ?? '').trim();
    const desc = String(row.description || '').trim();

    // Lewati baris yang benar-benar kosong
    if (!name && !costRaw && !priceRaw && !desc) {
      return;
    }

    const rowNum = index + 1;
    if (!name || name.length < 2) {
      errors.push(`Baris ${rowNum}: Nama produk minimal 2 karakter.`);
      return;
    }

    const cost = costRaw === '' ? 0 : Number(costRaw);
    const sell = Number(priceRaw);

    if (!Number.isFinite(cost) || cost < 0) {
      errors.push(`Baris ${rowNum} (${name}): Harga modal / HPP tidak valid.`);
      return;
    }
    if (!Number.isFinite(sell) || sell <= 0) {
      errors.push(`Baris ${rowNum} (${name}): Harga jual harus lebih dari 0.`);
      return;
    }

    validProducts.push({
      id: generateEntityId('prod'),
      name,
      category: row.category === 'Minuman' ? 'Minuman' : 'Makanan',
      description:
        desc || 'Jajanan spesial Kedai Jajanan Kayyisa yang dibuat segar setiap hari.',
      costPrice: Math.round(cost),
      price: Math.round(sell),
      available: row.available !== false,
      artworkId: 'default_snack',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  });

  if (validProducts.length === 0 && errors.length === 0) {
    errors.push('Isi minimal 1 baris produk yang lengkap terlebih dahulu.');
  }

  return { validProducts, errors };
}

export function buildWhatsAppReceiptText(order: Order, settings: StoreSettings): string {
  const opening =
    settings.waOpeningTemplate.trim() ||
    `Halo *${settings.storeName}*, saya ingin memesan jajanan berikut:`;
  const closing =
    settings.waClosingTemplate.trim() ||
    'Terima kasih! Mohon konfirmasi pesanan saya ya.';

  const itemLines = order.items
    .map(
      (item, index) =>
        `${index + 1}. ${item.name} (${item.quantity}x ${formatRupiah(item.price)}) = *${formatRupiah(
          item.price * item.quantity
        )}*`
    )
    .join('\n');

  const lines = [
    opening,
    '',
    `*No. Order:* ${order.orderNumber}`,
    `*Waktu:* ${formatDateTime(order.createdAt)}`,
    `*Nama Pemesan:* ${order.customerName}`,
    `*No. WhatsApp:* ${order.customerWhatsapp}`,
    `*Tipe Pesanan:* ${order.orderType}`,
  ];

  if (order.orderType === 'Antar ke Alamat' && order.deliveryAddress.trim()) {
    lines.push(`*Alamat Antar:* ${order.deliveryAddress.trim()}`);
  }

  lines.push(
    `*Metode Pembayaran:* ${order.paymentMethod}`,
    '',
    '*Daftar Pesanan:*',
    itemLines,
    '',
    `*Total Pembayaran:* ${formatRupiah(order.totalAmount)}`
  );

  if (order.notes.trim()) {
    lines.push(`*Catatan:* ${order.notes.trim()}`);
  }

  lines.push('', closing);

  return lines.join('\n');
}

function interpolateAdminWaTemplate(
  template: string,
  order: Order,
  settings: StoreSettings,
  deliveryStatusText: string
): string {
  return template
    .replace(/\{customerName\}/gi, order.customerName)
    .replace(/\{storeName\}/gi, settings.storeName)
    .replace(/\{orderNumber\}/gi, order.orderNumber)
    .replace(/\{orderType\}/gi, order.orderType)
    .replace(/\{totalAmount\}/gi, formatRupiah(order.totalAmount))
    .replace(/\{deliveryStatusText\}/gi, deliveryStatusText);
}

export function buildAdminWhatsAppOrderText(
  order: Order,
  settings: StoreSettings
): string {
  const deliveryStatusText =
    order.orderType === 'Antar ke Alamat'
      ? 'siap diantar ke alamat Anda'
      : 'sudah bisa dijemput di kedai';

  const defaultOpening =
    'Halo Kak *{customerName}*, kabar baik dari *{storeName}*! Pesanan Anda *{orderNumber}* sudah selesai disiapkan dan *{deliveryStatusText}*.';
  const defaultClosing =
    'Terima kasih sudah berbelanja di *Kedai Jajanan Kayyisa*! Kabari kami jika ada catatan tambahan ya.';

  const openingRaw = (settings.waAdminOpeningTemplate || '').trim() || defaultOpening;
  const closingRaw = (settings.waAdminClosingTemplate || '').trim() || defaultClosing;

  const opening = interpolateAdminWaTemplate(
    openingRaw,
    order,
    settings,
    deliveryStatusText
  );
  const closing = interpolateAdminWaTemplate(
    closingRaw,
    order,
    settings,
    deliveryStatusText
  );

  const itemLines = order.items
    .map(
      (item, index) =>
        `${index + 1}. ${item.name} (${item.quantity}x ${formatRupiah(item.price)}) = *${formatRupiah(
          item.price * item.quantity
        )}*`
    )
    .join('\n');

  const lines = [
    opening,
    '',
    `*Status Pesanan:* Selesai (${order.orderType === 'Antar ke Alamat' ? 'Siap Diantar' : 'Siap Dijemput'})`,
    `*No. Order:* ${order.orderNumber}`,
    `*Waktu Order:* ${formatDateTime(order.createdAt)}`,
    `*Nama Pemesan:* ${order.customerName}`,
    `*Tipe Pesanan:* ${order.orderType}`,
  ];

  if (order.orderType === 'Antar ke Alamat' && order.deliveryAddress.trim()) {
    lines.push(`*Alamat Antar:* ${order.deliveryAddress.trim()}`);
  } else if (settings.address.trim()) {
    lines.push(`*Lokasi Penjemputan:* ${settings.address.trim()}`);
  }

  lines.push(
    `*Metode Pembayaran:* ${order.paymentMethod}`,
    '',
    '*Rincian Pesanan:*',
    itemLines,
    '',
    `*Total Tagihan:* ${formatRupiah(order.totalAmount)}`
  );

  if (order.notes.trim()) {
    lines.push(`*Catatan:* ${order.notes.trim()}`);
  }

  lines.push('', closing);

  return lines.join('\n');
}

export function buildBackdatedOrderTimestamp(
  dateKey: string,
  now: Date = new Date()
): { createdAt: string; orderNumberDate: Date } {
  const todayKey = toLocalDateKey(now);
  const cleanKey = String(dateKey || '').trim();
  if (!cleanKey || cleanKey === todayKey || !/^\d{4}-\d{2}-\d{2}$/.test(cleanKey)) {
    return {
      createdAt: now.toISOString(),
      orderNumberDate: now,
    };
  }

  const [yStr, mStr, dStr] = cleanKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!year || !month || !day) {
    return {
      createdAt: now.toISOString(),
      orderNumberDate: now,
    };
  }

  const targetDate = new Date(
    year,
    month - 1,
    day,
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
    now.getMilliseconds()
  );

  if (Number.isNaN(targetDate.getTime())) {
    return {
      createdAt: now.toISOString(),
      orderNumberDate: now,
    };
  }

  return {
    createdAt: targetDate.toISOString(),
    orderNumberDate: targetDate,
  };
}

export function canCustomerEditOrder(order: Pick<Order, 'status'>): boolean {
  return order.status === 'Menunggu Konfirmasi';
}

export function applyCustomerOrderEdits(
  existingOrder: Order,
  nextItems: OrderItem[],
  edits: {
    orderType: OrderType;
    deliveryAddress: string;
    paymentMethod: PaymentMethod;
    notes: string;
  },
  nowIso: string = new Date().toISOString()
): Order {
  const sanitizedItems = nextItems
    .filter((item) => item && item.quantity > 0)
    .map((item) => ({
      ...item,
      quantity: Math.max(1, Math.round(item.quantity)),
      price: Math.max(0, Math.round(item.price)),
      costPrice: Math.max(0, Math.round(item.costPrice)),
    }));

  const totalAmount = sanitizedItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const totalCost = sanitizedItems.reduce(
    (sum, item) => sum + item.costPrice * item.quantity,
    0
  );

  return {
    ...existingOrder,
    items: sanitizedItems,
    totalAmount,
    totalCost,
    orderType: edits.orderType,
    deliveryAddress:
      edits.orderType === 'Antar ke Alamat' ? edits.deliveryAddress.trim() : '',
    paymentMethod: edits.paymentMethod,
    notes: edits.notes.trim(),
    updatedAt: getNextMonotonicTimestamp(existingOrder.updatedAt, new Date(nowIso)),
  };
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const normalized = normalizeWhatsAppNumber(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function filterByPeriod<T>(
  records: T[],
  getDateStr: (item: T) => string,
  period: PeriodFilter,
  customRange?: { start: string; end: string },
  now: Date = new Date()
): T[] {
  if (period === 'all') return records;

  const todayKey = toLocalDateKey(now);
  const currentMonthPrefix = todayKey.slice(0, 7); // YYYY-MM

  return records.filter((record) => {
    const raw = getDateStr(record);
    const key = raw.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : toLocalDateKey(raw);
    if (!key) return false;

    if (period === 'today') {
      return key === todayKey;
    }
    if (period === 'month') {
      return key.startsWith(currentMonthPrefix);
    }
    if (period === 'custom') {
      const start = customRange?.start || '';
      const end = customRange?.end || '';
      if (start && key < start) return false;
      if (end && key > end) return false;
      return true;
    }
    return true;
  });
}

export interface FinancialSummary {
  completedOrderCount: number;
  totalOmzet: number;
  totalHpp: number;
  totalOperationalExpense: number;
  totalModal: number;
  labaBersih: number;
  grossMarginPct: number;
}

export function calculateFinancialSummary(
  orders: Order[],
  expenses: Expense[]
): FinancialSummary {
  const completedOrders = orders.filter((o) => o.status === 'Selesai');
  const totalOmzet = completedOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalHpp = completedOrders.reduce((sum, o) => sum + o.totalCost, 0);
  const totalOperationalExpense = expenses.reduce((sum, e) => sum + e.amount, 0);
  const totalModal = totalHpp + totalOperationalExpense;
  const labaBersih = totalOmzet - totalModal;
  const grossMarginPct = totalOmzet > 0 ? Math.round((labaBersih / totalOmzet) * 1000) / 10 : 0;

  return {
    completedOrderCount: completedOrders.length,
    totalOmzet,
    totalHpp,
    totalOperationalExpense,
    totalModal,
    labaBersih,
    grossMarginPct,
  };
}

export interface DailySalesPoint {
  dateKey: string;
  label: string;
  omzet: number;
  laba: number;
  orderCount: number;
}

export function calculateSevenDaySales(
  orders: Order[],
  now: Date = new Date()
): DailySalesPoint[] {
  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const points: DailySalesPoint[] = [];
  const map = new Map<string, DailySalesPoint>();

  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - offset);
    const dateKey = toLocalDateKey(d);
    const label = `${dayNames[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(
      d.getMonth() + 1
    ).padStart(2, '0')}`;
    const point: DailySalesPoint = { dateKey, label, omzet: 0, laba: 0, orderCount: 0 };
    points.push(point);
    map.set(dateKey, point);
  }

  for (const order of orders) {
    if (order.status !== 'Selesai') continue;
    const key = toLocalDateKey(order.createdAt);
    const target = map.get(key);
    if (target) {
      target.omzet += order.totalAmount;
      target.laba += order.totalAmount - order.totalCost;
      target.orderCount += 1;
    }
  }

  return points;
}

export interface TopBuyer {
  customerKey: string;
  name: string;
  whatsapp: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string;
}

export function calculateTopBuyers(orders: Order[]): TopBuyer[] {
  const buyers = new Map<string, TopBuyer>();

  for (const order of orders) {
    if (order.status !== 'Selesai') continue;

    const cleanWa = normalizeWhatsAppNumber(order.customerWhatsapp);
    const cleanName = order.customerName.trim() || 'Pelanggan';
    const key = order.customerId || cleanWa || cleanName.toLowerCase();

    const existing = buyers.get(key);
    if (!existing) {
      buyers.set(key, {
        customerKey: key,
        name: cleanName,
        whatsapp: cleanWa || order.customerWhatsapp,
        orderCount: 1,
        totalSpent: order.totalAmount,
        lastOrderAt: order.createdAt,
      });
    } else {
      existing.orderCount += 1;
      existing.totalSpent += order.totalAmount;
      if (order.createdAt > existing.lastOrderAt) {
        existing.lastOrderAt = order.createdAt;
        existing.name = cleanName;
        if (cleanWa) existing.whatsapp = cleanWa;
      }
    }
  }

  return Array.from(buyers.values()).sort((a, b) => {
    if (b.totalSpent !== a.totalSpent) return b.totalSpent - a.totalSpent;
    return b.orderCount - a.orderCount;
  });
}

export function getCurrentMonthKey(now: Date = new Date()): string {
  return toLocalDateKey(now).slice(0, 7);
}

export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month) return monthKey;
  const d = new Date(year, month - 1, 1);
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function isEndOfMonthWindow(now: Date = new Date()): boolean {
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return now.getDate() >= daysInMonth - 1;
}

export function syncRewardPrizesCount(
  currentPrizes: RewardPrize[],
  winnerCount: number
): RewardPrize[] {
  const safeCount = Math.max(1, Math.min(20, Math.round(winnerCount || 1)));
  const result: RewardPrize[] = [];
  for (let rank = 1; rank <= safeCount; rank += 1) {
    const existing = currentPrizes.find((p) => p.rank === rank);
    const cleanedOptions = Array.isArray(existing?.options)
      ? existing.options.map((opt) => opt.trim()).filter(Boolean)
      : undefined;
    result.push({
      rank,
      title: existing?.title || `Hadiah Juara ${rank}`,
      ...(cleanedOptions && cleanedOptions.length > 0 ? { options: cleanedOptions } : {}),
    });
  }
  return result;
}

export function getRewardOptionsForWinner(
  winner: Pick<MonthlyWinner, 'rank' | 'prizeTitle'>,
  rewardSettings: RewardSettings | undefined
): string[] {
  const prize = rewardSettings?.prizes.find((p) => p.rank === winner.rank);
  const dedupe = (items: string[]): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of items) {
      const clean = raw.trim();
      const key = clean.toLowerCase();
      if (!clean || seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
    return out;
  };

  const explicitOptions = dedupe(Array.isArray(prize?.options) ? prize.options : []);
  if (explicitOptions.length >= 2) {
    return explicitOptions;
  }

  const primaryTitle = (prize?.title || winner.prizeTitle || '').trim();
  if (explicitOptions.length === 1) {
    const combined = dedupe([primaryTitle, ...explicitOptions]);
    if (combined.length >= 2) {
      return combined;
    }
  }

  if (/[|;]/.test(primaryTitle)) {
    const split = dedupe(primaryTitle.split(/[|;]/));
    if (split.length >= 2) {
      return split;
    }
  }

  return [];
}

export function hasRewardChoicesForWinner(
  winner: Pick<MonthlyWinner, 'rank' | 'prizeTitle'>,
  rewardSettings: RewardSettings | undefined
): boolean {
  return getRewardOptionsForWinner(winner, rewardSettings).length >= 2;
}

export function getActiveAnnouncedMonthKey(
  rewardSettings: RewardSettings | undefined,
  now: Date = new Date()
): string {
  if (!rewardSettings || !rewardSettings.enabled) return '';
  if (rewardSettings.announcedMonthKey.trim()) {
    return rewardSettings.announcedMonthKey.trim();
  }
  if (rewardSettings.autoAnnounceEndOfMonth && isEndOfMonthWindow(now)) {
    return getCurrentMonthKey(now);
  }
  return '';
}

export function calculateMonthlyWinners(
  orders: Order[],
  monthKey: string,
  rewardSettings: RewardSettings | undefined
): MonthlyWinner[] {
  if (!rewardSettings || !rewardSettings.enabled || !monthKey) return [];
  const monthOrders = orders.filter(
    (o) => o.status === 'Selesai' && toLocalDateKey(o.createdAt).startsWith(monthKey)
  );
  const ranked = calculateTopBuyers(monthOrders);
  const limit = Math.max(1, rewardSettings.winnerCount || 3);

  return ranked.slice(0, limit).map((buyer, idx) => {
    const rank = idx + 1;
    const prize = rewardSettings.prizes.find((p) => p.rank === rank);
    return {
      rank,
      customerKey: buyer.customerKey,
      name: buyer.name,
      whatsapp: buyer.whatsapp,
      orderCount: buyer.orderCount,
      totalSpent: buyer.totalSpent,
      prizeTitle: prize?.title || `Hadiah Juara ${rank}`,
      monthKey,
    };
  });
}

export interface StorefrontRewardStatus {
  monthKey: string;
  isOfficial: boolean;
  winners: MonthlyWinner[];
}

export function getStorefrontRewardStatus(
  orders: Order[],
  rewardSettings: RewardSettings | undefined,
  now: Date = new Date()
): StorefrontRewardStatus {
  if (!rewardSettings || !rewardSettings.enabled) {
    return { monthKey: '', isOfficial: false, winners: [] };
  }

  const officialMonthKey = getActiveAnnouncedMonthKey(rewardSettings, now);
  if (officialMonthKey) {
    return {
      monthKey: officialMonthKey,
      isOfficial: true,
      winners: calculateMonthlyWinners(orders, officialMonthKey, rewardSettings),
    };
  }

  const provisionalMonthKey = getCurrentMonthKey(now);
  return {
    monthKey: provisionalMonthKey,
    isOfficial: false,
    winners: calculateMonthlyWinners(orders, provisionalMonthKey, rewardSettings),
  };
}

export function doesCustomerMatchWinner(
  customer: CustomerAccount,
  winner: MonthlyWinner
): boolean {
  if (winner.customerKey && winner.customerKey === customer.id) return true;
  const custPhone = normalizeWhatsAppNumber(customer.phone);
  const winPhone = normalizeWhatsAppNumber(winner.whatsapp);
  if (custPhone && winPhone) {
    return custPhone === winPhone;
  }
  return !winPhone && customer.name.trim().toLowerCase() === winner.name.trim().toLowerCase();
}

export function findRewardClaimForWinner(
  claims: RewardClaim[],
  monthKey: string,
  rank: number
): RewardClaim | undefined {
  return claims.find((c) => c.monthKey === monthKey && c.rank === rank);
}

export function canCustomerClaimWinnerReward(params: {
  customer: CustomerAccount | null;
  winner: MonthlyWinner;
  rewardSettings: RewardSettings | undefined;
  announcedMonthKey: string;
  claims: RewardClaim[];
}): { allowed: boolean; reason?: string } {
  const { customer, winner, rewardSettings, announcedMonthKey, claims } = params;
  if (!customer) {
    return { allowed: false, reason: 'Silakan login sebagai pemenang terlebih dahulu.' };
  }
  if (!rewardSettings?.enabled) {
    return { allowed: false, reason: 'Program reward sedang tidak aktif.' };
  }
  if (!announcedMonthKey || announcedMonthKey !== winner.monthKey) {
    return {
      allowed: false,
      reason: 'Reward baru dapat diklaim setelah pemenang resmi diumumkan di akhir bulan.',
    };
  }
  if (winner.rank < 1 || winner.rank > rewardSettings.winnerCount) {
    return {
      allowed: false,
      reason: `Klaim reward hanya tersedia bagi Juara 1 s.d. ${rewardSettings.winnerCount}.`,
    };
  }
  if (!doesCustomerMatchWinner(customer, winner)) {
    return {
      allowed: false,
      reason: 'Klaim reward hanya diperbolehkan untuk akun pemenang yang terdaftar.',
    };
  }
  if (findRewardClaimForWinner(claims, winner.monthKey, winner.rank)) {
    return { allowed: false, reason: 'Reward peringkat ini sudah pernah diklaim.' };
  }
  const alreadyClaimedByCustomer = claims.some(
    (c) => c.monthKey === winner.monthKey && c.customerId === customer.id
  );
  if (alreadyClaimedByCustomer) {
    return { allowed: false, reason: 'Akun Anda sudah mengklaim reward bulan ini.' };
  }

  return { allowed: true };
}

export function generateRewardVoucherCode(
  monthKey: string,
  rank: number,
  customerId: string
): string {
  const compactMonth = monthKey.replace(/-/g, '');
  const suffix = customerId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || 'KAYY';
  return `KYS-${compactMonth}-J${rank}-${suffix}`;
}

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.includes('/macros/')
    );
  } catch {
    return false;
  }
}

export function isValidSpreadsheetUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.hostname === 'docs.google.com';
  } catch {
    return false;
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateFinancialCsv(orders: Order[], expenses: Expense[]): string {
  const completedOrders = orders.filter((o) => o.status === 'Selesai');
  const summary = calculateFinancialSummary(orders, expenses);

  const lines: string[] = [
    'RINGKASAN LAPORAN KEUANGAN - KEDAI JAJANAN KAYYISA',
    `Total Pesanan Selesai,${summary.completedOrderCount}`,
    `Total Omzet (Pendapatan Kotor),${summary.totalOmzet}`,
    `Total HPP Produk Terjual,${summary.totalHpp}`,
    `Total Pengeluaran Operasional,${summary.totalOperationalExpense}`,
    `Total Modal Keseluruhan,${summary.totalModal}`,
    `Laba Bersih,${summary.labaBersih}`,
    '',
    'RINCIAN PESANAN SELESAI',
    'No Order,Tanggal,Pelanggan,No WhatsApp,Sumber,Tipe,Pembayaran,Omzet (Rp),HPP (Rp),Laba Kotor (Rp)',
  ];

  for (const o of completedOrders) {
    lines.push(
      [
        o.orderNumber,
        toLocalDateKey(o.createdAt),
        o.customerName,
        o.customerWhatsapp,
        o.source,
        o.orderType,
        o.paymentMethod,
        o.totalAmount,
        o.totalCost,
        o.totalAmount - o.totalCost,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  lines.push('', 'RINCIAN PENGELUARAN OPERASIONAL', 'Tanggal,Keterangan,Kategori,Nominal (Rp),Catatan');
  for (const e of expenses) {
    lines.push(
      [e.date, e.title, e.category, e.amount, e.notes || ''].map(escapeCsvCell).join(',')
    );
  }

  return lines.join('\r\n');
}

export function validateBackupPayload(payload: unknown): payload is StoreBackupData {
  if (!payload || typeof payload !== 'object') return false;
  const candidate = payload as Partial<StoreBackupData>;
  return (
    Array.isArray(candidate.products) &&
    Array.isArray(candidate.orders) &&
    Array.isArray(candidate.expenses) &&
    Boolean(candidate.settings && typeof candidate.settings.storeName === 'string') &&
    Boolean(candidate.credentials && typeof candidate.credentials.username === 'string')
  );
}

export const ORDER_GUIDE_TTL_MS = 24 * 60 * 60 * 1000;

export function getActiveStorefrontAnnouncements(
  settings: Pick<StoreSettings, 'announcements'>
): StoreAnnouncement[] {
  if (!Array.isArray(settings.announcements)) return [];
  return settings.announcements
    .filter(
      (item) =>
        Boolean(item) &&
        Boolean(item.enabled) &&
        Boolean(String(item.title || '').trim() || String(item.message || '').trim())
    )
    .sort((a, b) => {
      const ta = a.updatedAt || a.createdAt || '';
      const tb = b.updatedAt || b.createdAt || '';
      return tb.localeCompare(ta);
    });
}

export function resolveOrderGuideVisibility(
  state: OrderGuideState | null | undefined,
  nowMs: number = Date.now(),
  options?: { customerCreatedAt?: string }
): { visible: boolean; expired: boolean; dismissed: boolean } {
  if (state?.dismissedAt) {
    return { visible: false, expired: false, dismissed: true };
  }

  if (options?.customerCreatedAt) {
    const custMs = Date.parse(options.customerCreatedAt);
    if (Number.isFinite(custMs) && nowMs - custMs >= ORDER_GUIDE_TTL_MS) {
      return { visible: false, expired: true, dismissed: false };
    }
  }

  if (state?.firstSeenAt) {
    const seenMs = Date.parse(state.firstSeenAt);
    if (Number.isFinite(seenMs) && nowMs - seenMs >= ORDER_GUIDE_TTL_MS) {
      return { visible: false, expired: true, dismissed: false };
    }
  }

  return { visible: true, expired: false, dismissed: false };
}
