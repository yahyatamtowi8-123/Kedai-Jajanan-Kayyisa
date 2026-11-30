import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatedBackground } from './components/AnimatedBackground';
import { AuthScreen } from './components/AuthScreen';
import { CartDrawer } from './components/CartDrawer';
import { CustomerAccountView } from './components/CustomerAccountView';
import { LoadingOverlay } from './components/LoadingOverlay';
import { OpeningAnimation } from './components/OpeningAnimation';
import { ReceiptModal } from './components/ReceiptModal';
import { StorefrontView } from './components/StorefrontView';
import { AdminLayout, type AdminTabId } from './components/admin/AdminLayout';
import { DEFAULT_REWARD_SETTINGS, DEFAULT_SPREADSHEET_CONFIG } from './data/seed';
import { CustomersTab } from './components/admin/CustomersTab';
import { DashboardTab } from './components/admin/DashboardTab';
import { FinanceTab } from './components/admin/FinanceTab';
import { OrdersTab } from './components/admin/OrdersTab';
import { PosTab } from './components/admin/PosTab';
import { SettingsTab } from './components/admin/SettingsTab';
import { TopBuyersTab } from './components/admin/TopBuyersTab';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  auth,
  signInWithGoogleFirebase,
  signOutFirebase,
} from './firebase';
import type {
  AdminCredentials,
  CartItem,
  CheckoutFormValues,
  CustomerAccount,
  Expense,
  MonthlyWinner,
  Order,
  OrderStatus,
  Product,
  RewardClaim,
  SpreadsheetSyncConfig,
  StoreBackupData,
  StoreSettings,
} from './types';
import {
  pullDataFromAppsScript,
  syncDataToAppsScript,
} from './utils/appsScriptSync';
import {
  buildWhatsAppReceiptText,
  buildWhatsAppUrl,
  calculateCartTotals,
  canCustomerClaimWinnerReward,
  generateOrderNumber,
  generateRewardVoucherCode,
  getStorefrontRewardStatus,
  isValidAppsScriptUrl,
  mergeRecordsPermanently,
  normalizeCustomerUsernames,
  toOrderItems,
} from './utils/business';
import {
  deleteCustomerFromCloud,
  deleteExpenseFromCloud,
  deleteOrderFromCloud,
  deleteProductFromCloud,
  pushAllLocalDataToCloud,
  saveCustomerToCloud,
  saveExpenseToCloud,
  saveOrderToCloud,
  saveProductToCloud,
  saveRewardClaimToCloud,
  saveSettingsToCloud,
  subscribeAdminCloudCollections,
  subscribeCustomerCloudCollections,
  subscribePublicStorefront,
  syncLeaderboardToCloud,
} from './utils/firebaseSync';
import { normalizeWhatsAppNumber } from './utils/format';
import {
  addDeletedId,
  loadAdminSession,
  loadCredentials,
  loadCustomerSessionId,
  loadCustomers,
  loadDeletedIds,
  loadExpenses,
  loadOrders,
  loadProducts,
  loadRewardClaims,
  loadSettings,
  resetAllStoreData,
  saveAdminSession,
  saveCredentials,
  saveCustomerSessionId,
  saveCustomers,
  saveExpenses,
  saveOrders,
  saveProducts,
  saveRewardClaims,
  saveSettings,
} from './utils/storage';

type ViewMode = 'opening' | 'auth' | 'storefront' | 'customer-account' | 'admin';

function shouldAutostart(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

function mergeSettingsSafely(
  prev: StoreSettings,
  remote: Partial<StoreSettings>
): StoreSettings {
  const preferLocal =
    Boolean(prev.updatedAt) &&
    (!remote.updatedAt || prev.updatedAt! > remote.updatedAt);
  const base = preferLocal ? { ...remote, ...prev } : { ...prev, ...remote };
  const rawLogo = String(base.customLogoUrl || '').trim();
  const safeLogo =
    rawLogo.startsWith('data:image/') && rawLogo.length >= 149000 ? '' : rawLogo;
  return {
    ...base,
    customLogoUrl: safeLogo,
    rewardSettings: {
      ...DEFAULT_REWARD_SETTINGS,
      ...(prev.rewardSettings || {}),
      ...(remote.rewardSettings || {}),
      ...(preferLocal ? prev.rewardSettings || {} : {}),
    },
    spreadsheetConfig: {
      ...DEFAULT_SPREADSHEET_CONFIG,
      appsScriptUrl:
        (preferLocal
          ? prev.spreadsheetConfig?.appsScriptUrl
          : remote.spreadsheetConfig?.appsScriptUrl) ||
        remote.spreadsheetConfig?.appsScriptUrl ||
        prev.spreadsheetConfig?.appsScriptUrl ||
        '',
      spreadsheetUrl:
        (preferLocal
          ? prev.spreadsheetConfig?.spreadsheetUrl
          : remote.spreadsheetConfig?.spreadsheetUrl) ||
        remote.spreadsheetConfig?.spreadsheetUrl ||
        prev.spreadsheetConfig?.spreadsheetUrl ||
        '',
      autoSync:
        preferLocal
          ? prev.spreadsheetConfig?.autoSync ?? true
          : remote.spreadsheetConfig?.autoSync ??
            prev.spreadsheetConfig?.autoSync ??
            true,
      lastSyncedAt:
        remote.spreadsheetConfig?.lastSyncedAt ||
        prev.spreadsheetConfig?.lastSyncedAt ||
        '',
    },
  };
}

export default function App() {
  const [products, setProducts] = useState<Product[]>(() => loadProducts());
  const [orders, setOrders] = useState<Order[]>(() => loadOrders());
  const [expenses, setExpenses] = useState<Expense[]>(() => loadExpenses());
  const [settings, setSettings] = useState<StoreSettings>(() => loadSettings());
  const [credentials, setCredentials] = useState<AdminCredentials>(() =>
    loadCredentials()
  );
  const [customers, setCustomers] = useState<CustomerAccount[]>(() => loadCustomers());
  const [rewardClaims, setRewardClaims] = useState<RewardClaim[]>(() =>
    loadRewardClaims()
  );

  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() =>
    loadAdminSession()
  );
  const [customerSessionId, setCustomerSessionId] = useState<string | null>(() =>
    loadCustomerSessionId()
  );
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (shouldAutostart()) {
      return loadAdminSession() ? 'admin' : 'storefront';
    }
    return 'opening';
  });

  const [activeAdminTab, setActiveAdminTab] = useState<AdminTabId>('dashboard');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [latestOnlineOrder, setLatestOnlineOrder] = useState<Order | null>(null);
  const [loadingMessage, setLoadingMessage] = useState<string | null>(null);
  const loadingTimerRef = useRef<number | null>(null);
  const pulledSheetUrlsRef = useRef<Set<string>>(new Set());

  const isFirebaseAdmin = Boolean(
    firebaseUser?.email &&
      firebaseUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
      firebaseUser.emailVerified
  );

  const loggedInCustomer = useMemo(
    () => customers.find((c) => c.id === customerSessionId) || null,
    [customers, customerSessionId]
  );

  const rewardStatus = useMemo(
    () => getStorefrontRewardStatus(orders, settings.rewardSettings),
    [orders, settings.rewardSettings]
  );

  // Ref snapshot terbaru untuk keperluan auto-sync Spreadsheet
  const latestDataRef = useRef({
    products,
    orders,
    customers,
    expenses,
    rewardClaims,
    settings,
  });
  latestDataRef.current = {
    products,
    orders,
    customers,
    expenses,
    rewardClaims,
    settings,
  };

  useEffect(() => {
    document.title = `${settings.storeName} — Jajanan Kekinian & Pemesanan Online`;
  }, [settings.storeName]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [viewMode, activeAdminTab]);

  useEffect(() => {
    return () => {
      if (loadingTimerRef.current !== null) {
        window.clearTimeout(loadingTimerRef.current);
      }
    };
  }, []);

  const runWithLoading = useCallback(
    (message: string, action: () => void, durationMs = 550) => {
      if (loadingTimerRef.current !== null) {
        window.clearTimeout(loadingTimerRef.current);
      }
      setLoadingMessage(message);
      loadingTimerRef.current = window.setTimeout(() => {
        loadingTimerRef.current = null;
        action();
        setLoadingMessage(null);
      }, durationMs);
    },
    []
  );

  // Pantau status Firebase Auth (tersimpan permanen lewat browserLocalPersistence)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
    });
    return () => unsub();
  }, []);

  // Langganan koleksi publik Firestore (produk & pengaturan) dengan merge permanen
  useEffect(() => {
    const unsub = subscribePublicStorefront({
      onProducts: (cloudProducts) => {
        const deletedIds = loadDeletedIds();
        setProducts((prev) => {
          const merged = mergeRecordsPermanently(prev, cloudProducts, deletedIds);
          saveProducts(merged);
          return merged;
        });
      },
      onSettings: (cloudSettings) => {
        setSettings((prev) => {
          const merged = mergeSettingsSafely(prev, cloudSettings);
          saveSettings(merged);
          return merged;
        });
      },
      onError: (err) => {
        console.warn('Public Firestore listener warning:', err.message);
      },
    });
    return () => unsub();
  }, []);

  // Langganan koleksi admin atau pelanggan saat Firebase Auth aktif
  useEffect(() => {
    if (!firebaseUser) return;

    if (isFirebaseAdmin) {
      const unsub = subscribeAdminCloudCollections({
        onOrders: (cloudOrders) => {
          if (cloudOrders.length > 0) {
            const deletedIds = loadDeletedIds();
            setOrders((prev) => {
              const merged = mergeRecordsPermanently(
                prev,
                cloudOrders,
                deletedIds
              ).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
              saveOrders(merged);
              return merged;
            });
          }
        },
        onCustomers: (cloudCustomers) => {
          if (cloudCustomers.length > 0) {
            const deletedIds = loadDeletedIds();
            setCustomers((prev) => {
              const merged = normalizeCustomerUsernames(
                mergeRecordsPermanently(prev, cloudCustomers, deletedIds),
                [credentials.username || 'admin']
              );
              saveCustomers(merged);
              return merged;
            });
          }
        },
        onExpenses: (cloudExpenses) => {
          if (cloudExpenses.length > 0) {
            const deletedIds = loadDeletedIds();
            setExpenses((prev) => {
              const merged = mergeRecordsPermanently(
                prev,
                cloudExpenses,
                deletedIds
              );
              saveExpenses(merged);
              return merged;
            });
          }
        },
        onRewardClaims: (cloudClaims) => {
          if (cloudClaims.length > 0) {
            const deletedIds = loadDeletedIds();
            setRewardClaims((prev) => {
              const merged = mergeRecordsPermanently(
                prev,
                cloudClaims,
                deletedIds
              );
              saveRewardClaims(merged);
              return merged;
            });
          }
        },
        onError: (err) => {
          console.warn('Admin Firestore listener warning:', err.message);
        },
      });
      return () => unsub();
    }

    const unsubCustomer = subscribeCustomerCloudCollections(firebaseUser.uid, {
      onOrders: (cloudOrders) => {
        if (cloudOrders.length > 0) {
          const deletedIds = loadDeletedIds();
          setOrders((prev) => {
            const merged = mergeRecordsPermanently(
              prev,
              cloudOrders,
              deletedIds
            ).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
            saveOrders(merged);
            return merged;
          });
        }
      },
      onRewardClaims: (cloudClaims) => {
        if (cloudClaims.length > 0) {
          const deletedIds = loadDeletedIds();
          setRewardClaims((prev) => {
            const merged = mergeRecordsPermanently(
              prev,
              cloudClaims,
              deletedIds
            );
            saveRewardClaims(merged);
            return merged;
          });
        }
      },
      onError: (err) => {
        console.warn('Customer Firestore listener warning:', err.message);
      },
    });
    return () => unsubCustomer();
  }, [firebaseUser, isFirebaseAdmin, credentials.username]);

  // Sinkronkan papan peringkat publik jika Admin Firebase sedang login
  useEffect(() => {
    if (!isFirebaseAdmin || !rewardStatus.monthKey || rewardStatus.winners.length === 0) {
      return;
    }
    void syncLeaderboardToCloud(rewardStatus.winners, rewardStatus.isOfficial).catch((err) => {
      console.warn('Leaderboard sync warning:', err);
    });
  }, [isFirebaseAdmin, rewardStatus]);

  const handlePullFromSpreadsheet = useCallback(
    async (appsScriptUrl: string): Promise<{ ok: boolean; message: string }> => {
      const res = await pullDataFromAppsScript(appsScriptUrl);
      if (!res.ok || !res.data) {
        return { ok: false, message: res.message };
      }

      const deletedIds = loadDeletedIds();
      const remote = res.data;

      if (remote.products && remote.products.length > 0) {
        setProducts((prev) => {
          const merged = mergeRecordsPermanently(prev, remote.products!, deletedIds);
          saveProducts(merged);
          return merged;
        });
      }
      if (remote.orders && remote.orders.length > 0) {
        setOrders((prev) => {
          const merged = mergeRecordsPermanently(
            prev,
            remote.orders!,
            deletedIds
          ).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
          saveOrders(merged);
          return merged;
        });
      }
      if (remote.customers && remote.customers.length > 0) {
        setCustomers((prev) => {
          const merged = normalizeCustomerUsernames(
            mergeRecordsPermanently(prev, remote.customers!, deletedIds),
            [credentials.username || 'admin']
          );
          saveCustomers(merged);
          return merged;
        });
      }
      if (remote.expenses && remote.expenses.length > 0) {
        setExpenses((prev) => {
          const merged = mergeRecordsPermanently(prev, remote.expenses!, deletedIds);
          saveExpenses(merged);
          return merged;
        });
      }
      if (remote.rewardClaims && remote.rewardClaims.length > 0) {
        setRewardClaims((prev) => {
          const merged = mergeRecordsPermanently(
            prev,
            remote.rewardClaims!,
            deletedIds
          );
          saveRewardClaims(merged);
          return merged;
        });
      }
      if (remote.settings || res.spreadsheetUrl) {
        setSettings((prev) => {
          const merged = mergeSettingsSafely(prev, {
            ...(remote.settings || {}),
            spreadsheetConfig: {
              ...DEFAULT_SPREADSHEET_CONFIG,
              ...(prev.spreadsheetConfig || {}),
              ...(remote.settings?.spreadsheetConfig || {}),
              appsScriptUrl: appsScriptUrl.trim(),
              spreadsheetUrl:
                res.spreadsheetUrl ||
                remote.settings?.spreadsheetConfig?.spreadsheetUrl ||
                prev.spreadsheetConfig?.spreadsheetUrl ||
                '',
              lastSyncedAt: new Date().toISOString(),
            },
          });
          saveSettings(merged);
          return merged;
        });
      }

      return { ok: true, message: res.message };
    },
    [credentials.username]
  );

  // Tarik otomatis data Spreadsheet & Apps Script saat pertama kali diakses / deploy Netlify
  useEffect(() => {
    const url = settings.spreadsheetConfig?.appsScriptUrl?.trim() || '';
    if (!isValidAppsScriptUrl(url) || pulledSheetUrlsRef.current.has(url)) {
      return;
    }
    pulledSheetUrlsRef.current.add(url);
    void handlePullFromSpreadsheet(url);
  }, [settings.spreadsheetConfig?.appsScriptUrl, handlePullFromSpreadsheet]);

  const triggerAutoSpreadsheetSync = useCallback(
    (overrides?: Partial<typeof latestDataRef.current>) => {
      const snap = { ...latestDataRef.current, ...overrides };
      const sheetConfig = snap.settings.spreadsheetConfig;
      if (!sheetConfig?.autoSync || !isValidAppsScriptUrl(sheetConfig.appsScriptUrl)) {
        return;
      }
      void syncDataToAppsScript(sheetConfig.appsScriptUrl, {
        action: 'sync_all',
        syncedAt: new Date().toISOString(),
        storeName: snap.settings.storeName,
        products: snap.products,
        orders: snap.orders,
        customers: snap.customers,
        expenses: snap.expenses,
        rewardClaims: snap.rewardClaims,
        settings: snap.settings,
      });
    },
    []
  );

  const handleOpeningComplete = () => {
    if (isAdminLoggedIn) {
      setViewMode('admin');
    } else if (loggedInCustomer) {
      setViewMode('storefront');
    } else {
      setViewMode('auth');
    }
  };

  const handleAddToCart = (product: Product) => {
    if (!product.available) return;
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.product.id === product.id);
      if (idx === -1) return [...prev, { product, quantity: 1 }];
      const next = [...prev];
      next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
      return next;
    });
  };

  const handleUpdateCartQty = (productId: string, nextQty: number) => {
    setCart((prev) => {
      if (nextQty <= 0) return prev.filter((item) => item.product.id !== productId);
      return prev.map((item) =>
        item.product.id === productId ? { ...item, quantity: nextQty } : item
      );
    });
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleCustomerCheckout = (form: CheckoutFormValues) => {
    const { subtotal, totalHpp } = calculateCartTotals(cart);
    const now = new Date().toISOString();
    const newOrder: Order = {
      id: `ord-${Date.now()}`,
      orderNumber: generateOrderNumber(orders),
      customerId: loggedInCustomer?.id,
      customerUid: firebaseUser?.uid,
      customerName: form.customerName.trim(),
      customerWhatsapp: normalizeWhatsAppNumber(form.customerWhatsapp),
      orderType: form.orderType,
      deliveryAddress:
        form.orderType === 'Antar ke Alamat' ? form.deliveryAddress.trim() : '',
      paymentMethod: form.paymentMethod,
      notes: form.notes.trim(),
      items: toOrderItems(cart),
      totalAmount: subtotal,
      totalCost: totalHpp,
      status: 'Menunggu Konfirmasi',
      source: 'Online',
      createdAt: now,
      updatedAt: now,
    };

    const nextOrders = [newOrder, ...orders];
    setOrders(nextOrders);
    saveOrders(nextOrders);

    if (firebaseUser) {
      void saveOrderToCloud(newOrder).catch((err) =>
        console.warn('Cloud order save warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ orders: nextOrders });

    setCart([]);
    setIsCartOpen(false);
    setLatestOnlineOrder(newOrder);

    const storeWa = normalizeWhatsAppNumber(settings.whatsappNumber);
    if (storeWa) {
      const receiptText = buildWhatsAppReceiptText(newOrder, settings);
      const waUrl = buildWhatsAppUrl(storeWa, receiptText);
      const anchor = document.createElement('a');
      anchor.href = waUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    }
  };

  const handleAdminLoginSuccess = () => {
    runWithLoading('Memuat Panel Admin...', () => {
      setIsAdminLoggedIn(true);
      saveAdminSession(true);
      setCustomerSessionId(null);
      saveCustomerSessionId(null);
      setViewMode('admin');
    });
  };

  const handleCustomerLoginSuccess = (customer: CustomerAccount) => {
    runWithLoading('Masuk ke akun pelanggan...', () => {
      setCustomerSessionId(customer.id);
      saveCustomerSessionId(customer.id);
      setIsAdminLoggedIn(false);
      saveAdminSession(false);
      setViewMode('customer-account');
    });
  };

  const handleRegisterCustomer = (newCustomer: CustomerAccount) => {
    const now = new Date().toISOString();
    const customerWithUid: CustomerAccount = {
      ...newCustomer,
      ...(firebaseUser ? { uid: firebaseUser.uid } : {}),
      updatedAt: newCustomer.updatedAt || now,
    };
    const nextCustomers = [customerWithUid, ...customers];
    setCustomers(nextCustomers);
    saveCustomers(nextCustomers);

    if (firebaseUser) {
      void saveCustomerToCloud(customerWithUid).catch((err) =>
        console.warn('Cloud customer save warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ customers: nextCustomers });

    runWithLoading('Menyimpan pendaftaran akun...', () => {
      setCustomerSessionId(customerWithUid.id);
      saveCustomerSessionId(customerWithUid.id);
      setViewMode('customer-account');
    });
  };

  const handleUpdateCustomerProfile = (updated: CustomerAccount) => {
    const stamped: CustomerAccount = {
      ...updated,
      updatedAt: new Date().toISOString(),
    };
    const nextCustomers = customers.map((c) => (c.id === stamped.id ? stamped : c));
    setCustomers(nextCustomers);
    saveCustomers(nextCustomers);

    if (firebaseUser) {
      void saveCustomerToCloud(stamped).catch((err) =>
        console.warn('Cloud profile update warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ customers: nextCustomers });
  };

  const handleDeleteCustomer = (customerId: string) => {
    addDeletedId(customerId);
    const nextCustomers = customers.filter((c) => c.id !== customerId);
    setCustomers(nextCustomers);
    saveCustomers(nextCustomers);
    if (customerSessionId === customerId) {
      setCustomerSessionId(null);
      saveCustomerSessionId(null);
    }
    if (isFirebaseAdmin) {
      void deleteCustomerFromCloud(customerId).catch((err) =>
        console.warn('Cloud customer delete warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ customers: nextCustomers });
  };

  const handleClaimReward = (winner: MonthlyWinner) => {
    const check = canCustomerClaimWinnerReward({
      customer: loggedInCustomer,
      winner,
      rewardSettings: settings.rewardSettings,
      announcedMonthKey: rewardStatus.isOfficial ? rewardStatus.monthKey : '',
      claims: rewardClaims,
    });
    if (!check.allowed || !loggedInCustomer) return;

    const newClaim: RewardClaim = {
      id: `claim-${Date.now()}`,
      monthKey: winner.monthKey,
      rank: winner.rank,
      customerId: loggedInCustomer.id,
      customerUid: firebaseUser?.uid,
      customerName: loggedInCustomer.name,
      customerPhone: loggedInCustomer.phone,
      prizeTitle: winner.prizeTitle,
      voucherCode: generateRewardVoucherCode(
        winner.monthKey,
        winner.rank,
        loggedInCustomer.id
      ),
      claimedAt: new Date().toISOString(),
    };

    const nextClaims = [newClaim, ...rewardClaims];
    setRewardClaims(nextClaims);
    saveRewardClaims(nextClaims);

    if (firebaseUser) {
      void saveRewardClaimToCloud(newClaim).catch((err) =>
        console.warn('Cloud reward claim warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ rewardClaims: nextClaims });
  };

  const handleCustomerLogout = () => {
    runWithLoading('Keluar dari akun...', () => {
      setCustomerSessionId(null);
      saveCustomerSessionId(null);
      setViewMode('auth');
    });
  };

  const handleAdminLogout = () => {
    runWithLoading('Keluar dari panel admin...', () => {
      setIsAdminLoggedIn(false);
      saveAdminSession(false);
      setViewMode('auth');
    });
  };

  const handleCreateOrderFromPos = (newOrder: Order) => {
    const now = new Date().toISOString();
    const enrichedOrder: Order = {
      ...newOrder,
      ...(isFirebaseAdmin && firebaseUser
        ? { customerUid: newOrder.customerUid || firebaseUser.uid }
        : {}),
      updatedAt: newOrder.updatedAt || now,
    };
    const nextOrders = [enrichedOrder, ...orders];
    setOrders(nextOrders);
    saveOrders(nextOrders);

    if (isFirebaseAdmin) {
      void saveOrderToCloud(enrichedOrder).catch((err) =>
        console.warn('Cloud POS order warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ orders: nextOrders });
  };

  const handleUpdateOrderStatus = (orderId: string, nextStatus: OrderStatus) => {
    const now = new Date().toISOString();
    const nextOrders = orders.map((o) =>
      o.id === orderId ? { ...o, status: nextStatus, updatedAt: now } : o
    );
    setOrders(nextOrders);
    saveOrders(nextOrders);

    const updatedOrder = nextOrders.find((o) => o.id === orderId);
    if (isFirebaseAdmin && updatedOrder) {
      void saveOrderToCloud(updatedOrder).catch((err) =>
        console.warn('Cloud order status warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ orders: nextOrders });
  };

  const handleDeleteOrder = (orderId: string) => {
    addDeletedId(orderId);
    const nextOrders = orders.filter((o) => o.id !== orderId);
    setOrders(nextOrders);
    saveOrders(nextOrders);

    if (isFirebaseAdmin) {
      void deleteOrderFromCloud(orderId).catch((err) =>
        console.warn('Cloud order delete warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ orders: nextOrders });
  };

  const handleSaveProduct = (product: Product) => {
    const stamped: Product = {
      ...product,
      updatedAt: new Date().toISOString(),
    };
    const exists = products.some((p) => p.id === stamped.id);
    const nextProducts = exists
      ? products.map((p) => (p.id === stamped.id ? stamped : p))
      : [stamped, ...products];
    setProducts(nextProducts);
    saveProducts(nextProducts);

    if (isFirebaseAdmin) {
      void saveProductToCloud(stamped).catch((err) =>
        console.warn('Cloud product save warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ products: nextProducts });
  };

  const handleDeleteProduct = (productId: string) => {
    addDeletedId(productId);
    const nextProducts = products.filter((p) => p.id !== productId);
    setProducts(nextProducts);
    saveProducts(nextProducts);

    if (isFirebaseAdmin) {
      void deleteProductFromCloud(productId).catch((err) =>
        console.warn('Cloud product delete warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ products: nextProducts });
  };

  const handleAddExpense = (expense: Expense) => {
    const stamped: Expense = {
      ...expense,
      updatedAt: new Date().toISOString(),
    };
    const nextExpenses = [stamped, ...expenses];
    setExpenses(nextExpenses);
    saveExpenses(nextExpenses);

    if (isFirebaseAdmin) {
      void saveExpenseToCloud(stamped).catch((err) =>
        console.warn('Cloud expense save warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ expenses: nextExpenses });
  };

  const handleDeleteExpense = (expenseId: string) => {
    addDeletedId(expenseId);
    const nextExpenses = expenses.filter((e) => e.id !== expenseId);
    setExpenses(nextExpenses);
    saveExpenses(nextExpenses);

    if (isFirebaseAdmin) {
      void deleteExpenseFromCloud(expenseId).catch((err) =>
        console.warn('Cloud expense delete warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ expenses: nextExpenses });
  };

  const handleSaveSettings = (nextSettings: StoreSettings) => {
    const stamped: StoreSettings = {
      ...nextSettings,
      updatedAt: nextSettings.updatedAt || new Date().toISOString(),
    };
    setSettings(stamped);
    saveSettings(stamped);

    if (isFirebaseAdmin) {
      void saveSettingsToCloud(stamped).catch((err) =>
        console.warn('Cloud settings save warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ settings: stamped });
  };

  const handleSaveCredentials = (nextCreds: AdminCredentials) => {
    setCredentials(nextCreds);
    saveCredentials(nextCreds);
  };

  const handleRestoreBackup = (data: StoreBackupData) => {
    setProducts(data.products);
    setOrders(data.orders);
    setExpenses(data.expenses);
    setSettings(data.settings);
    setCredentials(data.credentials);
    if (Array.isArray(data.customers)) {
      setCustomers(data.customers);
      saveCustomers(data.customers);
    }
    if (Array.isArray(data.rewardClaims)) {
      setRewardClaims(data.rewardClaims);
      saveRewardClaims(data.rewardClaims);
    }

    saveProducts(data.products);
    saveOrders(data.orders);
    saveExpenses(data.expenses);
    saveSettings(data.settings);
    saveCredentials(data.credentials);
  };

  const handleResetDefaultData = () => {
    const reset = resetAllStoreData();
    setProducts(reset.products);
    setOrders(reset.orders);
    setExpenses(reset.expenses);
    setSettings(reset.settings);
    setCredentials(reset.credentials);
    setCustomers(reset.customers);
    setRewardClaims(reset.rewardClaims);
  };

  const handleFirebaseSignIn = async () => {
    await signInWithGoogleFirebase();
  };

  const handleFirebaseSignOut = async () => {
    await signOutFirebase();
  };

  const handlePushAllToFirebase = async () => {
    await pushAllLocalDataToCloud({
      products,
      orders,
      expenses,
      customers,
      rewardClaims,
      settings,
    });
    if (rewardStatus.monthKey && rewardStatus.winners.length > 0) {
      await syncLeaderboardToCloud(rewardStatus.winners, rewardStatus.isOfficial);
    }
  };

  const handleSyncToSpreadsheet = async (
    config: SpreadsheetSyncConfig
  ): Promise<{ ok: boolean; message: string }> => {
    const now = new Date().toISOString();
    const nextSettings: StoreSettings = {
      ...settings,
      updatedAt: now,
      spreadsheetConfig: {
        ...config,
        lastSyncedAt: now,
      },
    };
    const result = await syncDataToAppsScript(config.appsScriptUrl, {
      action: 'sync_all',
      syncedAt: now,
      storeName: nextSettings.storeName,
      products,
      orders,
      customers,
      expenses,
      rewardClaims,
      settings: nextSettings,
    });
    if (result.ok) {
      setSettings(nextSettings);
      saveSettings(nextSettings);
      if (isFirebaseAdmin) {
        void saveSettingsToCloud(nextSettings).catch((err) =>
          console.warn('Cloud settings save warning:', err)
        );
      }
    }
    return result;
  };

  const pendingOrderCount = orders.filter(
    (o) => o.status === 'Menunggu Konfirmasi'
  ).length;

  return (
    <>
      <AnimatedBackground />

      {viewMode === 'opening' && (
        <OpeningAnimation settings={settings} onComplete={handleOpeningComplete} />
      )}

      {viewMode === 'auth' && (
        <AuthScreen
          settings={settings}
          adminCredentials={credentials}
          customers={customers}
          isBusy={Boolean(loadingMessage)}
          onAdminLoginSuccess={handleAdminLoginSuccess}
          onCustomerLoginSuccess={handleCustomerLoginSuccess}
          onRegisterCustomer={handleRegisterCustomer}
        />
      )}

      {viewMode === 'customer-account' && loggedInCustomer && (
        <CustomerAccountView
          customer={loggedInCustomer}
          allCustomers={customers}
          orders={orders}
          settings={settings}
          rewardStatus={rewardStatus}
          rewardClaims={rewardClaims}
          onUpdateProfile={handleUpdateCustomerProfile}
          onClaimReward={handleClaimReward}
          onBackToStorefront={() => setViewMode('storefront')}
          onLogout={handleCustomerLogout}
        />
      )}

      {viewMode === 'admin' && isAdminLoggedIn && (
        <AdminLayout
          activeTab={activeAdminTab}
          onSelectTab={setActiveAdminTab}
          pendingOrderCount={pendingOrderCount}
          customerCount={customers.length}
          settings={settings}
          onGoToStorefront={() => setViewMode('storefront')}
          onLogout={handleAdminLogout}
        >
          {activeAdminTab === 'dashboard' && (
            <DashboardTab
              orders={orders}
              expenses={expenses}
              onNavigateTab={setActiveAdminTab}
            />
          )}
          {activeAdminTab === 'pos' && (
            <PosTab
              products={products}
              existingOrders={orders}
              customers={customers}
              settings={settings}
              onCreateOrder={handleCreateOrderFromPos}
            />
          )}
          {activeAdminTab === 'orders' && (
            <OrdersTab
              orders={orders}
              settings={settings}
              onUpdateStatus={handleUpdateOrderStatus}
              onDeleteOrder={handleDeleteOrder}
            />
          )}
          {activeAdminTab === 'customers' && (
            <CustomersTab
              customers={customers}
              orders={orders}
              settings={settings}
              onDeleteCustomer={handleDeleteCustomer}
            />
          )}
          {activeAdminTab === 'top-buyers' && (
            <TopBuyersTab orders={orders} settings={settings} />
          )}
          {activeAdminTab === 'finance' && (
            <FinanceTab
              products={products}
              orders={orders}
              expenses={expenses}
              onSaveProduct={handleSaveProduct}
              onDeleteProduct={handleDeleteProduct}
              onAddExpense={handleAddExpense}
              onDeleteExpense={handleDeleteExpense}
            />
          )}
          {activeAdminTab === 'settings' && (
            <SettingsTab
              settings={settings}
              credentials={credentials}
              products={products}
              orders={orders}
              expenses={expenses}
              customers={customers}
              rewardClaims={rewardClaims}
              firebaseUser={firebaseUser}
              isFirebaseAdmin={isFirebaseAdmin}
              onFirebaseSignIn={handleFirebaseSignIn}
              onFirebaseSignOut={handleFirebaseSignOut}
              onPushAllToFirebase={handlePushAllToFirebase}
              onSyncToSpreadsheet={handleSyncToSpreadsheet}
              onPullFromSpreadsheet={handlePullFromSpreadsheet}
              onSaveSettings={handleSaveSettings}
              onSaveCredentials={handleSaveCredentials}
              onRestoreBackup={handleRestoreBackup}
              onResetDefaultData={handleResetDefaultData}
            />
          )}
        </AdminLayout>
      )}

      {(viewMode === 'storefront' ||
        (viewMode === 'customer-account' && !loggedInCustomer) ||
        (viewMode === 'admin' && !isAdminLoggedIn)) && (
        <StorefrontView
          products={products}
          settings={settings}
          cart={cart}
          onAddToCart={handleAddToCart}
          onUpdateCartQty={handleUpdateCartQty}
          onOpenCart={() => setIsCartOpen(true)}
          onOpenLogin={() => setViewMode('auth')}
          onOpenAdmin={() => setViewMode(isAdminLoggedIn ? 'admin' : 'auth')}
          onOpenCustomerAccount={() =>
            setViewMode(loggedInCustomer ? 'customer-account' : 'auth')
          }
          isAdminLoggedIn={isAdminLoggedIn}
          loggedInCustomer={loggedInCustomer}
          rewardStatus={rewardStatus}
        />
      )}

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        loggedInCustomer={loggedInCustomer}
        storeWhatsappNumber={settings.whatsappNumber}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onCheckout={handleCustomerCheckout}
      />

      <ReceiptModal
        order={latestOnlineOrder}
        settings={settings}
        title="Pesanan Tercatat! Siap Dikirim ke WhatsApp"
        subtitle="Download struk PDF atau kirim pesanan langsung ke WhatsApp kedai."
        targetPhone="store"
        onClose={() => setLatestOnlineOrder(null)}
      />

      <LoadingOverlay
        isOpen={Boolean(loadingMessage)}
        message={loadingMessage || ''}
        settings={settings}
      />
    </>
  );
}
