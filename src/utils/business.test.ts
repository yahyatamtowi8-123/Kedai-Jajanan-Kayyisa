import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  DEFAULT_REWARD_SETTINGS,
  DEFAULT_STORE_SETTINGS,
  INITIAL_CUSTOMERS,
  INITIAL_PRODUCTS,
  createInitialExpenses,
  createInitialOrders,
} from '../data/seed';
import type { CustomerAccount, Order, Product } from '../types';
import {
  applyCustomerOrderEdits,
  authenticateUnifiedLogin,
  buildAdminWhatsAppOrderText,
  buildBackdatedOrderTimestamp,
  buildBulkProducts,
  buildWhatsAppReceiptText,
  buildWhatsAppUrl,
  calculateCartTotals,
  calculateFinancialSummary,
  calculateMonthlyWinners,
  calculateSevenDaySales,
  calculateTopBuyers,
  canCustomerClaimWinnerReward,
  canCustomerEditOrder,
  doesCustomerMatchWinner,
  filterByPeriod,
  formatOrderItemDisplayName,
  generateEntityId,
  generateFinancialCsv,
  generateOrderNumber,
  generateRewardVoucherCode,
  generateUniqueUsername,
  getActiveAnnouncedMonthKey,
  getActiveStorefrontAnnouncements,
  getCartItemKey,
  getNextMonotonicTimestamp,
  getProductPriceOptions,
  getProductPriceSummary,
  getProductVariations,
  getRewardOptionsForWinner,
  getStorefrontRewardStatus,
  hasRewardChoicesForWinner,
  hasStoreSettingsChanged,
  isEndOfMonthWindow,
  isValidAppsScriptUrl,
  mergeRecordsPermanently,
  mergeStoreSettingsSafely,
  normalizeCustomerUsernames,
  ORDER_GUIDE_TTL_MS,
  resolveOrderGuideVisibility,
  syncRewardPrizesCount,
  toOrderItems,
  validateBackupPayload,
  validateCheckoutForm,
  validateCustomerRegistration,
  validatePosOrderInput,
  verifyForgotPasswordIdentity,
} from './business';

const SAMPLE_PRODUCT: Product = {
  id: 'p1',
  name: 'Seblak Cobek',
  category: 'Makanan',
  description: 'Pedas mantap',
  price: 18000,
  costPrice: 9000,
  available: true,
  createdAt: '2026-11-29T08:00:00.000Z',
};

const SAMPLE_CUSTOMERS: CustomerAccount[] = [
  {
    id: 'cust-nadia',
    username: 'nadiaazzahra',
    name: 'Nadia Azzahra',
    address: 'Jl. Kemang No. 22',
    phone: '6281288990011',
    password: 'nadia123',
    createdAt: '2026-11-01T09:00:00.000Z',
  },
  {
    id: 'cust-dinda',
    username: 'dindapermata',
    name: 'Dinda Permata',
    address: 'Jl. Melati No. 14',
    phone: '6281377665544',
    password: 'dinda123',
    createdAt: '2026-11-02T09:00:00.000Z',
  },
  {
    id: 'cust-budi',
    username: 'budisantoso',
    name: 'Budi Santoso',
    address: 'Jl. Kenanga No. 5',
    phone: '6281911223344',
    password: 'budi123',
    createdAt: '2026-11-03T09:00:00.000Z',
  },
  {
    id: 'cust-citra',
    username: 'citralestari',
    name: 'Citra Lestari',
    address: 'Jl. Mawar No. 9',
    phone: '6281755667788',
    password: 'citra123',
    createdAt: '2026-11-04T09:00:00.000Z',
  },
];

const SAMPLE_ORDERS: Order[] = [
  {
    id: 'o1',
    orderNumber: 'KY-20261120-001',
    customerId: 'cust-nadia',
    customerName: 'Nadia Azzahra',
    customerWhatsapp: '6281288990011',
    orderType: 'Ambil di Tempat',
    deliveryAddress: '',
    paymentMethod: 'QRIS',
    notes: '',
    items: [{ productId: 'p1', name: 'Seblak', category: 'Makanan', quantity: 3, price: 20000, costPrice: 10000 }],
    totalAmount: 60000,
    totalCost: 30000,
    status: 'Selesai',
    source: 'Online',
    createdAt: '2026-11-20T10:00:00.000Z',
  },
  {
    id: 'o2',
    orderNumber: 'KY-20261121-001',
    customerId: 'cust-dinda',
    customerName: 'Dinda Permata',
    customerWhatsapp: '6281377665544',
    orderType: 'Ambil di Tempat',
    deliveryAddress: '',
    paymentMethod: 'Tunai',
    notes: '',
    items: [{ productId: 'p1', name: 'Seblak', category: 'Makanan', quantity: 2, price: 20000, costPrice: 10000 }],
    totalAmount: 40000,
    totalCost: 20000,
    status: 'Selesai',
    source: 'Kasir',
    createdAt: '2026-11-21T10:00:00.000Z',
  },
  {
    id: 'o3',
    orderNumber: 'KY-20261122-001',
    customerId: 'cust-budi',
    customerName: 'Budi Santoso',
    customerWhatsapp: '6281911223344',
    orderType: 'Ambil di Tempat',
    deliveryAddress: '',
    paymentMethod: 'QRIS',
    notes: '',
    items: [{ productId: 'p1', name: 'Seblak', category: 'Makanan', quantity: 1, price: 25000, costPrice: 12000 }],
    totalAmount: 25000,
    totalCost: 12000,
    status: 'Selesai',
    source: 'Online',
    createdAt: '2026-11-22T10:00:00.000Z',
  },
  {
    id: 'o4',
    orderNumber: 'KY-20261123-001',
    customerId: 'cust-citra',
    customerName: 'Citra Lestari',
    customerWhatsapp: '6281755667788',
    orderType: 'Ambil di Tempat',
    deliveryAddress: '',
    paymentMethod: 'QRIS',
    notes: '',
    items: [{ productId: 'p1', name: 'Seblak', category: 'Makanan', quantity: 1, price: 15000, costPrice: 8000 }],
    totalAmount: 15000,
    totalCost: 8000,
    status: 'Selesai',
    source: 'Online',
    createdAt: '2026-11-23T10:00:00.000Z',
  },
];

test('default seed data starts completely empty for manual entry', () => {
  assert.equal(INITIAL_PRODUCTS.length, 0);
  assert.equal(INITIAL_CUSTOMERS.length, 0);
  assert.equal(createInitialOrders().length, 0);
  assert.equal(createInitialExpenses().length, 0);
});

test('calculateCartTotals computes subtotal, totalQty, and HPP', () => {
  const result = calculateCartTotals([{ product: SAMPLE_PRODUCT, quantity: 3 }]);
  assert.equal(result.subtotal, 54000);
  assert.equal(result.totalQty, 3);
  assert.equal(result.totalHpp, 27000);
});

test('generateOrderNumber increments daily sequence cleanly', () => {
  const now = new Date(2026, 10, 29, 12, 0, 0);
  assert.equal(generateOrderNumber([], now), 'KY-20261129-001');
  assert.equal(
    generateOrderNumber(
      [{ ...SAMPLE_ORDERS[0], orderNumber: 'KY-20261129-003' }],
      now
    ),
    'KY-20261129-004'
  );
});

test('validateCheckoutForm and validatePosOrderInput prevent wrong or dummy customer data', () => {
  const invalid = validateCheckoutForm({
    customerName: '---',
    customerWhatsapp: '080000000000',
    orderType: 'Antar ke Alamat',
    deliveryAddress: 'Jl. A',
    paymentMethod: 'QRIS',
    notes: '',
  });
  assert.ok(invalid.customerName);
  assert.ok(invalid.customerWhatsapp);
  assert.ok(invalid.deliveryAddress);

  const valid = validateCheckoutForm({
    customerName: 'Siti Aminah',
    customerWhatsapp: '081234567890',
    orderType: 'Antar ke Alamat',
    deliveryAddress: 'Jl. Melati No. 10, Jakarta Selatan',
    paymentMethod: 'QRIS',
    notes: '',
  });
  assert.deepEqual(valid, {});

  assert.ok(
    validatePosOrderInput({
      customerName: 'A',
      customerWhatsapp: '123',
      orderType: 'Ambil di Tempat',
      deliveryAddress: '',
    })
  );
  assert.equal(
    validatePosOrderInput({
      customerName: 'Nadia Azzahra',
      customerWhatsapp: '081288990011',
      orderType: 'Ambil di Tempat',
      deliveryAddress: '',
    }),
    null
  );
});

test('generateUniqueUsername creates unique lowercase usernames even for identical names', () => {
  const u1 = generateUniqueUsername('Rian Hidayat', []);
  assert.equal(u1, 'rianhidayat');

  const existing = [{ id: 'c1', username: u1 }];
  const u2 = generateUniqueUsername('Rian Hidayat', existing);
  assert.equal(u2, 'rianhidayat2');

  const u3 = generateUniqueUsername('Rian Hidayat', [...existing, { id: 'c2', username: u2 }]);
  assert.equal(u3, 'rianhidayat3');

  const reservedCollision = generateUniqueUsername('Admin', [], undefined, ['admin']);
  assert.equal(reservedCollision, 'admin2');

  const normalized = normalizeCustomerUsernames([
    { ...SAMPLE_CUSTOMERS[0], id: 'r1', username: '', name: 'Rian Hidayat' },
    { ...SAMPLE_CUSTOMERS[1], id: 'r2', username: '', name: 'Rian Hidayat' },
  ]);
  assert.deepEqual(
    normalized.map((c) => c.username),
    ['rianhidayat', 'rianhidayat2']
  );
});

test('mergeRecordsPermanently respects deletions and newer local updates', () => {
  const local = [
    { id: 'p1', name: 'Seblak Baru', updatedAt: '2026-11-29T12:00:00.000Z' },
  ];
  const remote = [
    { id: 'p1', name: 'Seblak Lama', updatedAt: '2026-11-29T10:00:00.000Z' },
    { id: 'p2', name: 'Risol', updatedAt: '2026-11-29T11:00:00.000Z' },
    { id: 'p-deleted', name: 'Item Dihapus', updatedAt: '2026-11-29T11:00:00.000Z' },
  ];
  const merged = mergeRecordsPermanently(local, remote, ['p-deleted']);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((i) => i.id === 'p1')?.name, 'Seblak Baru');
  assert.equal(merged.some((i) => i.id === 'p-deleted'), false);
});

test('validateCustomerRegistration & authenticateUnifiedLogin work for Admin, phone, and generated username', () => {
  const regErr = validateCustomerRegistration(
    {
      name: 'Nadia',
      address: 'Jl. Kemang Selatan No. 5',
      phone: '081288990011',
      password: 'abc',
    },
    SAMPLE_CUSTOMERS
  );
  assert.ok(regErr.phone);
  assert.ok(regErr.password);

  const adminLogin = authenticateUnifiedLogin(
    DEFAULT_ADMIN_CREDENTIALS.username,
    DEFAULT_ADMIN_CREDENTIALS.password,
    DEFAULT_ADMIN_CREDENTIALS,
    SAMPLE_CUSTOMERS
  );
  assert.deepEqual(adminLogin, { role: 'admin' });

  const custLoginPhone = authenticateUnifiedLogin(
    '081288990011',
    'nadia123',
    DEFAULT_ADMIN_CREDENTIALS,
    SAMPLE_CUSTOMERS
  );
  assert.equal(custLoginPhone?.role, 'customer');
  assert.equal(custLoginPhone?.role === 'customer' && custLoginPhone.customer.id, 'cust-nadia');

  const custLoginUsername = authenticateUnifiedLogin(
    'nadiaazzahra',
    'nadia123',
    DEFAULT_ADMIN_CREDENTIALS,
    SAMPLE_CUSTOMERS
  );
  assert.equal(custLoginUsername?.role, 'customer');
  assert.equal(custLoginUsername?.role === 'customer' && custLoginUsername.customer.id, 'cust-nadia');
});

test('provisional results slice strictly to top 3 and only winners can claim official rewards', () => {
  const settings3 = {
    ...DEFAULT_REWARD_SETTINGS,
    winnerCount: 3,
    autoAnnounceEndOfMonth: true,
    announcedMonthKey: '',
  };

  // Mid-month (15 Nov 2026): provisional top 3 shown, claim NOT allowed yet
  const midMonth = new Date(2026, 10, 15, 10, 0, 0);
  const provisional = getStorefrontRewardStatus(SAMPLE_ORDERS, settings3, midMonth);
  assert.equal(provisional.isOfficial, false);
  assert.equal(provisional.winners.length, 3);
  assert.deepEqual(
    provisional.winners.map((w) => w.name),
    ['Nadia Azzahra', 'Dinda Permata', 'Budi Santoso']
  );

  // Winner tries to claim before official announcement -> blocked
  const earlyClaimCheck = canCustomerClaimWinnerReward({
    customer: SAMPLE_CUSTOMERS[0],
    winner: provisional.winners[0],
    rewardSettings: settings3,
    announcedMonthKey: '',
    claims: [],
  });
  assert.equal(earlyClaimCheck.allowed, false);

  // End of month (30 Nov 2026): official announcement active
  const endMonth = new Date(2026, 10, 30, 10, 0, 0);
  assert.equal(isEndOfMonthWindow(endMonth), true);
  const officialKey = getActiveAnnouncedMonthKey(settings3, endMonth);
  assert.equal(officialKey, '2026-11');

  const official = getStorefrontRewardStatus(SAMPLE_ORDERS, settings3, endMonth);
  assert.equal(official.isOfficial, true);
  assert.equal(official.winners.length, 3);

  // Non-winner (Citra, rank 4) is NOT in official.winners and cannot claim
  assert.equal(
    official.winners.some((w) => doesCustomerMatchWinner(SAMPLE_CUSTOMERS[3], w)),
    false
  );
  const citraSpoofAttempt = canCustomerClaimWinnerReward({
    customer: SAMPLE_CUSTOMERS[3],
    winner: official.winners[0], // Trying to claim Nadia's rank 1!
    rewardSettings: settings3,
    announcedMonthKey: officialKey,
    claims: [],
  });
  assert.equal(citraSpoofAttempt.allowed, false);

  // Rank 1 winner Nadia CAN claim once
  const nadiaCheck = canCustomerClaimWinnerReward({
    customer: SAMPLE_CUSTOMERS[0],
    winner: official.winners[0],
    rewardSettings: settings3,
    announcedMonthKey: officialKey,
    claims: [],
  });
  assert.equal(nadiaCheck.allowed, true);

  // Duplicate claim blocked
  const duplicateCheck = canCustomerClaimWinnerReward({
    customer: SAMPLE_CUSTOMERS[0],
    winner: official.winners[0],
    rewardSettings: settings3,
    announcedMonthKey: officialKey,
    claims: [
      {
        id: 'c1',
        monthKey: '2026-11',
        rank: 1,
        customerId: 'cust-nadia',
        customerName: 'Nadia Azzahra',
        customerPhone: '6281288990011',
        prizeTitle: 'Hadiah Juara 1',
        voucherCode: generateRewardVoucherCode('2026-11', 1, 'cust-nadia'),
        claimedAt: '2026-11-30T11:00:00.000Z',
      },
    ],
  });
  assert.equal(duplicateCheck.allowed, false);

  const synced5 = syncRewardPrizesCount(settings3.prizes, 5);
  assert.equal(synced5.length, 5);
  assert.equal(calculateMonthlyWinners(SAMPLE_ORDERS, '2026-11', { ...settings3, winnerCount: 5 }).length, 4);
});

test('Apps Script URL validation, financial summary, and CSV export work reliably', () => {
  assert.equal(
    isValidAppsScriptUrl('https://script.google.com/macros/s/AKfycb123/exec'),
    true
  );
  assert.equal(isValidAppsScriptUrl('http://localhost:3000/test'), false);
  assert.equal(isValidAppsScriptUrl('javascript:alert(1)'), false);

  const summary = calculateFinancialSummary(SAMPLE_ORDERS, [
    { id: 'e1', title: 'Gas', category: 'Dapur', amount: 20000, date: '2026-11-29' },
  ]);
  assert.equal(summary.completedOrderCount, 4);
  assert.equal(summary.totalOmzet, 140000);
  assert.equal(summary.totalHpp, 70000);
  assert.equal(summary.labaBersih, 50000);

  const buyers = calculateTopBuyers(SAMPLE_ORDERS);
  assert.equal(buyers[0].name, 'Nadia Azzahra');
  assert.equal(calculateSevenDaySales(SAMPLE_ORDERS).length, 7);

  const csv = generateFinancialCsv(SAMPLE_ORDERS, []);
  assert.ok(csv.includes('KY-20261120-001'));

  const receipt = buildWhatsAppReceiptText(SAMPLE_ORDERS[0], DEFAULT_STORE_SETTINGS);
  assert.ok(receipt.includes('Nadia Azzahra'));
  assert.ok(buildWhatsAppUrl('081234567890', 'Halo').startsWith('https://wa.me/6281234567890'));

  assert.equal(
    validateBackupPayload({
      version: 2,
      exportedAt: new Date().toISOString(),
      products: [],
      orders: [],
      expenses: [],
      settings: DEFAULT_STORE_SETTINGS,
      credentials: DEFAULT_ADMIN_CREDENTIALS,
    }),
    true
  );
});

test('verifyForgotPasswordIdentity matches username + phone strictly', () => {
  const matched = verifyForgotPasswordIdentity(
    '@NadiaAzzahra',
    '0812-8899-0011',
    SAMPLE_CUSTOMERS
  );
  assert.equal(matched?.id, 'cust-nadia');

  const wrongPhone = verifyForgotPasswordIdentity(
    'nadiaazzahra',
    '081377665544',
    SAMPLE_CUSTOMERS
  );
  assert.equal(wrongPhone, null);

  const wrongUser = verifyForgotPasswordIdentity(
    'tidakada',
    '081288990011',
    SAMPLE_CUSTOMERS
  );
  assert.equal(wrongUser, null);
});

test('buildBulkProducts validates collective rows and generates unique IDs', () => {
  const res = buildBulkProducts(
    [
      {
        name: 'Risol Mayo',
        category: 'Makanan',
        costPrice: '3500',
        price: '6000',
        description: 'Isi smoked beef dan telur',
      },
      { name: '', category: 'Makanan', costPrice: '', price: '' }, // blank skipped
      {
        name: 'Es Teh Manis',
        category: 'Minuman',
        costPrice: 1500,
        price: 5000,
      },
      {
        name: 'A',
        category: 'Makanan',
        costPrice: 1000,
        price: 0,
      },
    ],
    '2026-11-30T10:00:00.000Z'
  );

  assert.equal(res.validProducts.length, 2);
  assert.equal(res.errors.length, 1);
  assert.notEqual(res.validProducts[0].id, res.validProducts[1].id);
  assert.equal(res.validProducts[1].category, 'Minuman');

  const ids = new Set(Array.from({ length: 20 }, () => generateEntityId('prod')));
  assert.equal(ids.size, 20);
});

test('filterByPeriod filters orders accurately by today, month, and custom range', () => {
  const now = new Date(2026, 10, 21, 12, 0, 0);
  const todayOrders = filterByPeriod(SAMPLE_ORDERS, (o) => o.createdAt, 'today', undefined, now);
  assert.equal(todayOrders.length, 1);
  assert.equal(todayOrders[0].id, 'o2');

  const monthOrders = filterByPeriod(SAMPLE_ORDERS, (o) => o.createdAt, 'month', undefined, now);
  assert.equal(monthOrders.length, 4);

  const customOrders = filterByPeriod(
    SAMPLE_ORDERS,
    (o) => o.createdAt,
    'custom',
    { start: '2026-11-21', end: '2026-11-22' },
    now
  );
  assert.equal(customOrders.length, 2);
  assert.deepEqual(
    customOrders.map((o) => o.id),
    ['o2', 'o3']
  );
});

test('getRewardOptionsForWinner & hasRewardChoicesForWinner distinguish multi-choice rewards from fixed prizes', () => {
  const rewardWithChoices = {
    ...DEFAULT_REWARD_SETTINGS,
    winnerCount: 3,
    prizes: [
      {
        rank: 1,
        title: 'Pilih Hadiah Juara 1',
        options: ['Paket Cireng Spesial', 'Voucher Belanja Rp 50.000', 'Tumbler Pink Kayyisa'],
      },
      {
        rank: 2,
        title: 'Paket Camilan Favorit | Voucher Rp 25.000',
      },
      {
        rank: 3,
        title: 'Free Es Kopi Susu Kayyisa',
      },
    ],
  };

  assert.equal(
    hasRewardChoicesForWinner({ rank: 1, prizeTitle: 'Pilih Hadiah Juara 1' }, rewardWithChoices),
    true
  );
  assert.deepEqual(
    getRewardOptionsForWinner({ rank: 1, prizeTitle: 'Pilih Hadiah Juara 1' }, rewardWithChoices),
    ['Paket Cireng Spesial', 'Voucher Belanja Rp 50.000', 'Tumbler Pink Kayyisa']
  );

  assert.equal(
    hasRewardChoicesForWinner(
      { rank: 2, prizeTitle: 'Paket Camilan Favorit | Voucher Rp 25.000' },
      rewardWithChoices
    ),
    true
  );
  assert.deepEqual(
    getRewardOptionsForWinner(
      { rank: 2, prizeTitle: 'Paket Camilan Favorit | Voucher Rp 25.000' },
      rewardWithChoices
    ),
    ['Paket Camilan Favorit', 'Voucher Rp 25.000']
  );

  assert.equal(
    hasRewardChoicesForWinner({ rank: 3, prizeTitle: 'Free Es Kopi Susu Kayyisa' }, rewardWithChoices),
    false
  );
  assert.deepEqual(
    getRewardOptionsForWinner({ rank: 3, prizeTitle: 'Free Es Kopi Susu Kayyisa' }, rewardWithChoices),
    []
  );

  const synced = syncRewardPrizesCount(rewardWithChoices.prizes, 4);
  assert.equal(synced.length, 4);
  assert.deepEqual(synced[0].options, [
    'Paket Cireng Spesial',
    'Voucher Belanja Rp 50.000',
    'Tumbler Pink Kayyisa',
  ]);
});

test('multi-price HPP options and menu variations resolve prices, HPP, cart keys, and order items accurately', () => {
  const multiProduct: Product = {
    ...SAMPLE_PRODUCT,
    id: 'p-multi',
    name: 'Baso Aci Mercon',
    price: 12000,
    costPrice: 6000,
    priceOptions: [
      { id: 'reguler', label: 'Reguler', costPrice: 6000, price: 12000 },
      { id: 'jumbo', label: 'Jumbo', costPrice: 10000, price: 20000 },
    ],
    variations: ['Original', 'Pedas Manis', 'pedas manis', 'Keju Lumer'],
  };

  const options = getProductPriceOptions(multiProduct);
  assert.equal(options.length, 2);
  const variations = getProductVariations(multiProduct);
  assert.deepEqual(variations, ['Original', 'Pedas Manis', 'Keju Lumer']);

  const summary = getProductPriceSummary(multiProduct);
  assert.equal(summary.hasMultiplePrices, true);
  assert.equal(summary.minPrice, 12000);
  assert.equal(summary.maxPrice, 20000);
  assert.equal(summary.minCost, 6000);
  assert.equal(summary.maxCost, 10000);

  const key1 = getCartItemKey(multiProduct.id, 'reguler', 'Original');
  const key2 = getCartItemKey(multiProduct.id, 'jumbo', 'Keju Lumer');
  assert.notEqual(key1, key2);

  const totals = calculateCartTotals([
    {
      cartKey: key1,
      product: multiProduct,
      quantity: 2,
      selectedPriceOption: options[0],
      selectedVariation: 'Original',
    },
    {
      cartKey: key2,
      product: multiProduct,
      quantity: 1,
      selectedPriceOption: options[1],
      selectedVariation: 'Keju Lumer',
    },
  ]);
  assert.equal(totals.totalQty, 3);
  assert.equal(totals.subtotal, 44000);
  assert.equal(totals.totalHpp, 22000);

  const orderItems = toOrderItems([
    {
      cartKey: key2,
      product: multiProduct,
      quantity: 1,
      selectedPriceOption: options[1],
      selectedVariation: 'Keju Lumer',
    },
  ]);
  assert.equal(orderItems[0].price, 20000);
  assert.equal(orderItems[0].costPrice, 10000);
  assert.equal(orderItems[0].priceOptionLabel, 'Jumbo');
  assert.equal(orderItems[0].variation, 'Keju Lumer');
  assert.equal(
    formatOrderItemDisplayName('Baso Aci Mercon', 'Jumbo', 'Keju Lumer', true),
    'Baso Aci Mercon (Keju Lumer · Jumbo)'
  );
});

test('mergeStoreSettingsSafely preserves recent local store identity edits against clock skew or background polls', () => {
  const futureRemoteUpdatedAt = '2099-01-01T00:00:00.000Z';
  const monotonic = getNextMonotonicTimestamp(futureRemoteUpdatedAt);
  assert.ok(monotonic > futureRemoteUpdatedAt);

  const localEdited = {
    ...DEFAULT_STORE_SETTINGS,
    storeName: 'Kedai Kayyisa Baru',
    tagline: 'Paling Laris',
    whatsappNumber: '6281234567899',
    updatedAt: monotonic,
  };

  const staleRemote = {
    ...DEFAULT_STORE_SETTINGS,
    storeName: 'Kedai Lama',
    updatedAt: futureRemoteUpdatedAt,
  };

  const merged = mergeStoreSettingsSafely(localEdited, staleRemote, {
    rewardSettings: DEFAULT_REWARD_SETTINGS,
    spreadsheetConfig: DEFAULT_STORE_SETTINGS.spreadsheetConfig!,
  });
  assert.equal(merged.storeName, 'Kedai Kayyisa Baru');
  assert.equal(merged.whatsappNumber, '6281234567899');
  assert.equal(hasStoreSettingsChanged(localEdited, merged), false);

  // Even when remote updatedAt is slightly ahead during an active save window, forcePreferLocal wins
  const forced = mergeStoreSettingsSafely(
    { ...DEFAULT_STORE_SETTINGS, storeName: 'Nama Baru Paksa', updatedAt: '2026-11-01T00:00:00.000Z' },
    staleRemote,
    {
      rewardSettings: DEFAULT_REWARD_SETTINGS,
      spreadsheetConfig: DEFAULT_STORE_SETTINGS.spreadsheetConfig!,
    },
    { forcePreferLocal: true }
  );
  assert.equal(forced.storeName, 'Nama Baru Paksa');
  assert.ok((forced.updatedAt || '') > futureRemoteUpdatedAt);
});

test('getActiveStorefrontAnnouncements and mergeStoreSettingsSafely handle announcements properly', () => {
  const annActiveOld = {
    id: 'ann-1',
    title: 'Jam Buka Baru',
    message: 'Buka setiap hari pukul 09.00 - 21.00 WIB.',
    category: 'Informasi' as const,
    enabled: true,
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
  };
  const annDisabled = {
    id: 'ann-2',
    title: 'Draft Tersembunyi',
    message: 'Belum dipublikasikan.',
    category: 'Penting' as const,
    enabled: false,
    createdAt: '2026-12-02T08:00:00.000Z',
    updatedAt: '2026-12-02T08:00:00.000Z',
  };
  const annActiveNew = {
    id: 'ann-3',
    title: 'Kebijakan Pengantaran',
    message: 'Gratis ongkir minimal belanja Rp 50.000.',
    category: 'Kebijakan Baru' as const,
    enabled: true,
    createdAt: '2026-12-03T08:00:00.000Z',
    updatedAt: '2026-12-03T08:00:00.000Z',
  };

  const active = getActiveStorefrontAnnouncements({
    announcements: [annActiveOld, annDisabled, annActiveNew],
  });
  assert.deepEqual(
    active.map((a) => a.id),
    ['ann-3', 'ann-1']
  );

  // Deleting all local announcements (empty array) with forcePreferLocal must stay empty
  const prevEmpty = {
    ...DEFAULT_STORE_SETTINGS,
    announcements: [],
    updatedAt: '2026-12-03T09:00:00.000Z',
  };
  const remoteWithAnn = {
    ...DEFAULT_STORE_SETTINGS,
    announcements: [annActiveNew],
    updatedAt: '2026-12-03T08:00:00.000Z',
  };
  const merged = mergeStoreSettingsSafely(prevEmpty, remoteWithAnn, {
    rewardSettings: DEFAULT_REWARD_SETTINGS,
    spreadsheetConfig: DEFAULT_STORE_SETTINGS.spreadsheetConfig!,
  });
  assert.equal(merged.announcements?.length, 0);
  assert.equal(hasStoreSettingsChanged(prevEmpty, remoteWithAnn), true);
});

test('resolveOrderGuideVisibility shows only for new users and disappears permanently after 24 hours or dismiss', () => {
  const t0Iso = '2026-12-01T08:00:00.000Z';
  const t0 = Date.parse(t0Iso);

  // Brand-new visitor at t=0
  assert.equal(resolveOrderGuideVisibility({ firstSeenAt: t0Iso }, t0).visible, true);

  // Still within 24 hours (23h 59m)
  assert.equal(
    resolveOrderGuideVisibility({ firstSeenAt: t0Iso }, t0 + ORDER_GUIDE_TTL_MS - 1000).visible,
    true
  );

  // Exactly 24 hours elapsed -> hidden permanently
  const after24h = resolveOrderGuideVisibility({ firstSeenAt: t0Iso }, t0 + ORDER_GUIDE_TTL_MS);
  assert.equal(after24h.visible, false);
  assert.equal(after24h.expired, true);

  // Closed manually by user before 24h -> hidden immediately
  const dismissed = resolveOrderGuideVisibility(
    { firstSeenAt: t0Iso, dismissedAt: '2026-12-01T08:05:00.000Z' },
    t0 + 10 * 60 * 1000
  );
  assert.equal(dismissed.visible, false);
  assert.equal(dismissed.dismissed, true);

  // Returning customer account created > 24h ago on a fresh device -> hidden
  const returningCustomer = resolveOrderGuideVisibility(
    { firstSeenAt: '2026-12-03T08:00:00.000Z' },
    Date.parse('2026-12-03T08:01:00.000Z'),
    { customerCreatedAt: '2026-11-20T08:00:00.000Z' }
  );
  assert.equal(returningCustomer.visible, false);
  assert.equal(returningCustomer.expired, true);
});

test('buildAdminWhatsAppOrderText distinguishes delivery readiness for pickup vs delivery orders', () => {
  const pickupOrder: Order = {
    ...SAMPLE_ORDERS[0],
    orderType: 'Ambil di Tempat',
  };
  const deliveryOrder: Order = {
    ...SAMPLE_ORDERS[0],
    orderType: 'Antar ke Alamat',
    deliveryAddress: 'Jl. Melati No. 12',
  };

  const pickupText = buildAdminWhatsAppOrderText(pickupOrder, DEFAULT_STORE_SETTINGS);
  assert.ok(pickupText.includes('sudah bisa dijemput di kedai'));
  assert.ok(pickupText.includes('KY-20261120-001'));

  const deliveryText = buildAdminWhatsAppOrderText(deliveryOrder, DEFAULT_STORE_SETTINGS);
  assert.ok(deliveryText.includes('siap diantar ke alamat Anda'));
  assert.ok(deliveryText.includes('Jl. Melati No. 12'));
});

test('buildBackdatedOrderTimestamp preserves historical dates for missed POS entries', () => {
  const now = new Date(2026, 11, 7, 14, 30, 0);
  const sameDay = buildBackdatedOrderTimestamp('2026-12-07', now);
  assert.equal(sameDay.createdAt, now.toISOString());

  const pastDay = buildBackdatedOrderTimestamp('2026-12-05', now);
  assert.equal(pastDay.orderNumberDate.getFullYear(), 2026);
  assert.equal(pastDay.orderNumberDate.getMonth(), 11);
  assert.equal(pastDay.orderNumberDate.getDate(), 5);
  assert.equal(generateOrderNumber([], pastDay.orderNumberDate), 'KY-20261205-001');
});

test('canCustomerEditOrder & applyCustomerOrderEdits allow edits only while unconfirmed', () => {
  const pending: Order = { ...SAMPLE_ORDERS[0], status: 'Menunggu Konfirmasi' };
  const confirmed: Order = { ...SAMPLE_ORDERS[0], status: 'Diproses' };
  const finished: Order = { ...SAMPLE_ORDERS[0], status: 'Selesai' };

  assert.equal(canCustomerEditOrder(pending), true);
  assert.equal(canCustomerEditOrder(confirmed), false);
  assert.equal(canCustomerEditOrder(finished), false);

  const edited = applyCustomerOrderEdits(
    pending,
    [
      { productId: 'p1', name: 'Seblak', category: 'Makanan', quantity: 2, price: 20000, costPrice: 10000 },
      { productId: 'p2', name: 'Es Teh', category: 'Minuman', quantity: 1, price: 5000, costPrice: 2000 },
    ],
    {
      orderType: 'Antar ke Alamat',
      deliveryAddress: 'Jl. Kenanga Raya No. 8',
      paymentMethod: 'Transfer',
      notes: 'Kurangi pedas',
    },
    '2026-12-07T10:00:00.000Z'
  );

  assert.equal(edited.totalAmount, 45000);
  assert.equal(edited.totalCost, 22000);
  assert.equal(edited.orderType, 'Antar ke Alamat');
  assert.equal(edited.deliveryAddress, 'Jl. Kenanga Raya No. 8');
  assert.equal(edited.paymentMethod, 'Transfer');
  assert.equal(edited.notes, 'Kurangi pedas');
});

test('mergeStoreSettingsSafely preserves waAdmin templates and synced customNotificationTone', () => {
  const tone = {
    fileName: 'gojek-custom.wav',
    mimeType: 'audio/wav',
    sizeBytes: 12000,
    dataUrl: 'data:audio/wav;base64,UklGRg==',
    updatedAt: '2026-12-07T11:00:00.000Z',
  };
  const local = {
    ...DEFAULT_STORE_SETTINGS,
    waAdminOpeningTemplate: 'Custom admin open',
    waAdminClosingTemplate: 'Custom admin close',
    customNotificationTone: tone,
    updatedAt: '2026-12-07T11:00:00.000Z',
  };
  const remoteOlder = {
    ...DEFAULT_STORE_SETTINGS,
    updatedAt: '2026-12-07T09:00:00.000Z',
  };
  const merged = mergeStoreSettingsSafely(local, remoteOlder, {
    rewardSettings: DEFAULT_REWARD_SETTINGS,
    spreadsheetConfig: DEFAULT_STORE_SETTINGS.spreadsheetConfig!,
  });
  assert.equal(merged.waAdminOpeningTemplate, 'Custom admin open');
  assert.equal(merged.waAdminClosingTemplate, 'Custom admin close');
  assert.deepEqual(merged.customNotificationTone, tone);
  assert.equal(hasStoreSettingsChanged(DEFAULT_STORE_SETTINGS, merged), true);
});




