import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatedBackground } from './components/AnimatedBackground';
import { AuthScreen } from './components/AuthScreen';
import { CartDrawer } from './components/CartDrawer';
import { CustomerAccountView } from './components/CustomerAccountView';
import { CustomerChatModal } from './components/CustomerChatModal';
import { CustomerOrdersModal } from './components/CustomerOrdersModal';
import { LoadingOverlay } from './components/LoadingOverlay';
import { MandatoryFullscreenGate } from './components/MandatoryFullscreenGate';
import { OpeningAnimation } from './components/OpeningAnimation';
import { ReceiptModal } from './components/ReceiptModal';
import { RewardSelectionView } from './components/RewardSelectionView';
import { StorefrontView } from './components/StorefrontView';
import { AdminLayout, type AdminTabId } from './components/admin/AdminLayout';
import { DEFAULT_REWARD_SETTINGS, DEFAULT_SPREADSHEET_CONFIG } from './data/seed';
import { AnnouncementsTab } from './components/admin/AnnouncementsTab';
import { ChatTab } from './components/admin/ChatTab';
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
  ChatMessage,
  ChatThread,
  CheckoutFormValues,
  CustomerAccount,
  CustomerSurvey,
  Expense,
  MonthlyWinner,
  Order,
  OrderGuideState,
  OrderStatus,
  Product,
  ProductPriceOption,
  RewardClaim,
  SpreadsheetSyncConfig,
  StoreAnnouncement,
  StoreBackupData,
  StoreSettings,
} from './types';
import {
  pullDataFromAppsScript,
  syncDataToAppsScript,
} from './utils/appsScriptSync';
import {
  calculateCartTotals,
  canCustomerClaimWinnerReward,
  canCustomerEditOrder,
  doesCustomerMatchWinner,
  findRewardClaimForWinner,
  generateEntityId,
  generateOrderNumber,
  generateRewardVoucherCode,
  getCartItemKey,
  getNextMonotonicTimestamp,
  getProductPriceOptions,
  getProductVariations,
  getRewardOptionsForWinner,
  getStorefrontRewardStatus,
  hasStoreSettingsChanged,
  isValidAppsScriptUrl,
  mergeRecordsPermanently,
  mergeStoreSettingsSafely,
  normalizeCustomerUsernames,
  resolveOrderGuideVisibility,
  toOrderItems,
} from './utils/business';
import {
  countTotalUnreadForAdmin,
  countUnreadForCustomer,
  loadOrCreateGuestChatThreadId,
  resolveCustomerChatThreadId,
} from './utils/chat';
import {
  deleteChatMessageFromCloud,
  deleteChatThreadFromCloud,
  deleteChatThreadsBulkFromCloud,
  deleteCustomerFromCloud,
  deleteExpenseFromCloud,
  deleteOrderFromCloud,
  deleteProductFromCloud,
  deleteSurveyFromCloud,
  editChatMessageInCloud,
  markChatThreadReadInCloud,
  pushAllLocalDataToCloud,
  resetCloudStoreCollections,
  saveCustomerToCloud,
  saveExpenseToCloud,
  saveOrderToCloud,
  saveProductToCloud,
  saveRewardClaimToCloud,
  saveSettingsToCloud,
  saveSurveyToCloud,
  sendChatMessageToCloud,
  subscribeAllChatThreads,
  subscribeAllStoreCollections,
  subscribeChatMessages,
  subscribeCustomerChatThread,
  subscribeSurveys,
  syncLeaderboardToCloud,
} from './utils/firebaseSync';
import type { VoiceNoteDraft } from './utils/voiceNote';
import { normalizeWhatsAppNumber } from './utils/format';
import {
  ORDERS_STORAGE_KEY,
  addDeletedId,
  dismissOrderGuideState,
  loadAdminSession,
  loadCredentials,
  loadCustomerSessionId,
  loadCustomers,
  loadDeletedIds,
  loadExpenses,
  loadOrInitOrderGuideState,
  loadOrders,
  loadProducts,
  loadRewardClaims,
  loadSettings,
  mergeDeletedIds,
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
import {
  computeSyncConnectionStatus,
  detectNewIncomingOrders,
} from './utils/syncStatus';
import {
  playChatNotificationSound,
  playCustomerOrderNotificationSound,
  playKayyisaVoice,
  playOrderNotificationSound,
  warmUpKayyisaVoice,
} from './utils/voice';
import {
  getDeviceNotificationPermission,
  preloadCustomNotificationToneUrl,
  registerNotificationServiceWorker,
  sendDeviceOrderNotification,
  syncCustomToneFromCloudSettings,
} from './utils/deviceNotifications';
import { formatRupiah } from './utils/format';
import {
  enforceFullscreenSafe,
  enterFullscreenWithStatus,
  isCurrentlyFullscreen,
  isFullscreenSupported,
  markFirstAccessFullscreenAttempted,
  resolveMandatoryFullscreenGate,
  updateFullscreenDebugState,
} from './utils/fullscreen';

type ViewMode =
  | 'opening'
  | 'auth'
  | 'storefront'
  | 'customer-account'
  | 'reward-selection'
  | 'admin';

function shouldAutostart(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

const GUEST_ORDER_IDS_STORAGE_KEY = 'kayyisa_guest_order_ids_v1';

function loadGuestOrderIds(): string[] {
  try {
    const raw = window.sessionStorage.getItem(GUEST_ORDER_IDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((id) => String(id)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function saveGuestOrderIds(ids: string[]): void {
  try {
    window.sessionStorage.setItem(GUEST_ORDER_IDS_STORAGE_KEY, JSON.stringify(ids.slice(0, 40)));
  } catch {
    // Abaikan jika sessionStorage penuh
  }
}

const SETTINGS_DEFAULTS = {
  rewardSettings: DEFAULT_REWARD_SETTINGS,
  spreadsheetConfig: DEFAULT_SPREADSHEET_CONFIG,
};

function hasIncomingUpdates<T extends { id: string; updatedAt?: string }>(
  localItems: T[],
  remoteItems: T[],
  deletedSet: Set<string>
): boolean {
  const localMap = new Map(localItems.map((item) => [item.id, item]));
  return remoteItems.some((rem) => {
    if (!rem?.id || deletedSet.has(rem.id)) return false;
    const loc = localMap.get(rem.id);
    if (!loc) return true;
    if (!loc.updatedAt && rem.updatedAt) return true;
    return Boolean(rem.updatedAt && loc.updatedAt && rem.updatedAt > loc.updatedAt);
  });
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
  const [isMyOrdersOpen, setIsMyOrdersOpen] = useState(false);
  const [guestChatThreadId] = useState<string>(() => loadOrCreateGuestChatThreadId());
  const [isCustomerChatOpen, setIsCustomerChatOpen] = useState(false);
  const [customerChatThread, setCustomerChatThread] = useState<ChatThread | null>(null);
  const [customerChatMessages, setCustomerChatMessages] = useState<ChatMessage[]>([]);
  const [adminChatThreads, setAdminChatThreads] = useState<ChatThread[]>([]);
  const [selectedAdminThreadId, setSelectedAdminThreadId] = useState<string | null>(null);
  const [adminChatMessages, setAdminChatMessages] = useState<ChatMessage[]>([]);
  const [guestOrderIds, setGuestOrderIds] = useState<string[]>(() => loadGuestOrderIds());
  const [surveys, setSurveys] = useState<CustomerSurvey[]>([]);
  const [customerAlert, setCustomerAlert] = useState<{
    id: string;
    stage: 'confirmed' | 'pickup_ready' | 'completed';
    orderNumber: string;
    message: string;
  } | null>(null);
  const [latestOnlineOrder, setLatestOnlineOrder] = useState<Order | null>(null);
  const [loadingMessage, setLoadingMessage] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isCurrentlyFullscreen());
  const [fullscreenPolicyBlocked, setFullscreenPolicyBlocked] = useState<boolean>(
    () => !isFullscreenSupported()
  );
  const [hasEnteredFullscreenOnce, setHasEnteredFullscreenOnce] = useState<boolean>(() =>
    isCurrentlyFullscreen()
  );
  const fullscreenSupported = useMemo(() => isFullscreenSupported(), []);
  const [orderGuideState, setOrderGuideState] = useState<OrderGuideState>(() =>
    loadOrInitOrderGuideState()
  );
  const [orderGuideNowMs, setOrderGuideNowMs] = useState<number>(() => Date.now());

  const [browserOnline, setBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [firebaseSyncMeta, setFirebaseSyncMeta] = useState<{
    hasSnapshot: boolean;
    fromCache: boolean;
    error: string | null;
  }>({
    hasSnapshot: false,
    fromCache: true,
    error: null,
  });
  const [spreadsheetSyncMeta, setSpreadsheetSyncMeta] = useState<{
    syncing: boolean;
    lastOk: boolean | null;
    lastError: string | null;
    lastPulledAt: string | null;
  }>({
    syncing: false,
    lastOk: null,
    lastError: null,
    lastPulledAt: null,
  });

  const loadingTimerRef = useRef<number | null>(null);
  const activePullPromiseRef = useRef<Promise<{ ok: boolean; message: string }> | null>(null);
  const lastLocalSettingsSaveMsRef = useRef<number>(0);
  const firebaseBootSyncedRef = useRef(false);
  const welcomeVoiceSpokenRef = useRef(false);
  const welcomePendingGestureRef = useRef(false);
  const knownOrderIdsRef = useRef<Set<string> | null>(null);
  const prevCustomerOrderStatusRef = useRef<Map<string, OrderStatus> | null>(null);
  const prevCustomerPickupReadyRef = useRef<Map<string, string> | null>(null);
  const mountTimestampRef = useRef<number>(Date.now());
  const hasTriedInitialAutoFsRef = useRef<boolean>(false);
  const pendingFullscreenPromiseRef = useRef<Promise<boolean> | null>(null);

  const isFirebaseAdmin = Boolean(
    firebaseUser?.email &&
      firebaseUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
      firebaseUser.emailVerified
  );

  const loggedInCustomer = useMemo(
    () => customers.find((c) => c.id === customerSessionId) || null,
    [customers, customerSessionId]
  );

  const customerChatThreadId = useMemo(
    () => resolveCustomerChatThreadId(loggedInCustomer, guestChatThreadId),
    [loggedInCustomer, guestChatThreadId]
  );

  const prevCustomerChatUnreadRef = useRef<number | null>(null);
  const prevAdminChatUnreadMapRef = useRef<Map<string, number> | null>(null);

  const myOrders = useMemo(() => {
    const guestSet = new Set(guestOrderIds);
    const custPhone = loggedInCustomer
      ? normalizeWhatsAppNumber(loggedInCustomer.phone)
      : '';
    return [...orders]
      .filter((o) => {
        if (loggedInCustomer) {
          if (o.customerId && o.customerId === loggedInCustomer.id) return true;
          const ordPhone = normalizeWhatsAppNumber(o.customerWhatsapp);
          if (custPhone && ordPhone && custPhone === ordPhone) return true;
          if (
            !ordPhone &&
            o.customerName.trim().toLowerCase() === loggedInCustomer.name.trim().toLowerCase()
          ) {
            return true;
          }
        }
        return guestSet.has(o.id);
      })
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  }, [orders, loggedInCustomer, guestOrderIds]);

  const unconfirmedMyOrdersCount = useMemo(
    () => myOrders.filter((o) => o.status === 'Menunggu Konfirmasi').length,
    [myOrders]
  );

  const rewardStatus = useMemo(
    () => getStorefrontRewardStatus(orders, settings.rewardSettings),
    [orders, settings.rewardSettings]
  );

  const loggedInWinner = useMemo(() => {
    if (!loggedInCustomer || !rewardStatus.isOfficial) return null;
    return (
      rewardStatus.winners.find((w) => doesCustomerMatchWinner(loggedInCustomer, w)) || null
    );
  }, [loggedInCustomer, rewardStatus]);

  const loggedInWinnerOptions = useMemo(
    () =>
      loggedInWinner
        ? getRewardOptionsForWinner(loggedInWinner, settings.rewardSettings)
        : [],
    [loggedInWinner, settings.rewardSettings]
  );

  const loggedInWinnerClaim = useMemo(
    () =>
      loggedInWinner
        ? findRewardClaimForWinner(
            rewardClaims,
            loggedInWinner.monthKey,
            loggedInWinner.rank
          )
        : undefined,
    [loggedInWinner, rewardClaims]
  );

  // Ref snapshot terbaru untuk keperluan auto-sync Spreadsheet & Firestore
  const latestDataRef = useRef({
    products,
    orders,
    customers,
    expenses,
    rewardClaims,
    settings,
    credentials,
  });
  latestDataRef.current = {
    products,
    orders,
    customers,
    expenses,
    rewardClaims,
    settings,
    credentials,
  };

  useEffect(() => {
    warmUpKayyisaVoice();
  }, []);

  useEffect(() => {
    const refreshTimer = window.setInterval(() => {
      setOrderGuideNowMs(Date.now());
    }, 60_000);
    const handleFocus = () => setOrderGuideNowMs(Date.now());
    window.addEventListener('focus', handleFocus);
    return () => {
      window.clearInterval(refreshTimer);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const showOrderGuide = useMemo(
    () =>
      resolveOrderGuideVisibility(orderGuideState, orderGuideNowMs, {
        customerCreatedAt: loggedInCustomer?.createdAt,
      }).visible,
    [orderGuideState, orderGuideNowMs, loggedInCustomer?.createdAt]
  );

  const handleDismissOrderGuide = () => {
    setOrderGuideState(dismissOrderGuideState());
  };

  const requestMandatoryFullscreen = useCallback(async (fromGesture = false) => {
    if (isCurrentlyFullscreen()) {
      setIsFullscreen(true);
      setHasEnteredFullscreenOnce(true);
      updateFullscreenDebugState({ isFullscreen: true, mandatoryLocked: false });
      return true;
    }

    if (pendingFullscreenPromiseRef.current) {
      return pendingFullscreenPromiseRef.current;
    }

    const promise = (async () => {
      const result = await enterFullscreenWithStatus();
      if (fromGesture && result.policyBlocked) {
        setFullscreenPolicyBlocked(true);
      }

      const activeNow = isCurrentlyFullscreen();
      setIsFullscreen(activeNow);
      if (activeNow) {
        setHasEnteredFullscreenOnce(true);
        markFirstAccessFullscreenAttempted();
      }
      updateFullscreenDebugState({
        isFullscreen: activeNow,
        mandatoryLocked: !activeNow && !result.policyBlocked,
      });
      return activeNow;
    })();

    pendingFullscreenPromiseRef.current = promise;
    try {
      return await promise;
    } finally {
      if (pendingFullscreenPromiseRef.current === promise) {
        pendingFullscreenPromiseRef.current = null;
      }
    }
  }, []);

  // Pantau mode layar penuh wajib: cegah keluar layar penuh & kunci kembali saat keluar
  useEffect(() => {
    let active = true;

    const syncFsState = () => {
      const current = isCurrentlyFullscreen();
      setIsFullscreen(current);
      if (current) {
        setHasEnteredFullscreenOnce(true);
        markFirstAccessFullscreenAttempted();
        updateFullscreenDebugState({ isFullscreen: true, mandatoryLocked: false });
      } else {
        const prevReenter = window.__kayyisaFullscreenState?.reenterCount ?? 0;
        updateFullscreenDebugState({
          isFullscreen: false,
          mandatoryLocked: fullscreenSupported && !fullscreenPolicyBlocked,
          reenterCount: prevReenter + 1,
        });
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncFsState();
      }
    };

    document.addEventListener('fullscreenchange', syncFsState);
    document.addEventListener('webkitfullscreenchange', syncFsState);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    if (!hasTriedInitialAutoFsRef.current && !isCurrentlyFullscreen()) {
      hasTriedInitialAutoFsRef.current = true;
      const userAct = (
        navigator as Navigator & { userActivation?: { isActive?: boolean } }
      ).userActivation;
      const canTryWithoutGesture = !userAct || Boolean(userAct.isActive);
      if (canTryWithoutGesture) {
        void requestMandatoryFullscreen(false).then((ok) => {
          if (!active) return;
          const prevCount = window.__kayyisaFullscreenState?.autoTriedCount ?? 0;
          updateFullscreenDebugState({
            autoTriedCount: prevCount + 1,
            lastAutoResult: ok,
            isFullscreen: isCurrentlyFullscreen(),
          });
        });
      }
    }

    const onAnyClick = () => {
      if (!active || fullscreenPolicyBlocked || isCurrentlyFullscreen()) return;
      void requestMandatoryFullscreen(true);
    };

    const onKeyDownCapture = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'F11') {
        e.preventDefault();
        e.stopPropagation();
      }
      if (!active || fullscreenPolicyBlocked || isCurrentlyFullscreen()) return;
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        void requestMandatoryFullscreen(true);
      }
    };

    window.addEventListener('click', onAnyClick, true);
    window.addEventListener('keydown', onKeyDownCapture, true);

    return () => {
      active = false;
      window.removeEventListener('click', onAnyClick, true);
      window.removeEventListener('keydown', onKeyDownCapture, true);
      document.removeEventListener('fullscreenchange', syncFsState);
      document.removeEventListener('webkitfullscreenchange', syncFsState);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [fullscreenPolicyBlocked, fullscreenSupported, requestMandatoryFullscreen]);

  const showMandatoryFullscreenGate = resolveMandatoryFullscreenGate({
    supported: fullscreenSupported,
    policyBlocked: fullscreenPolicyBlocked,
    isFullscreen,
    isOpeningView: viewMode === 'opening',
  });

  useEffect(() => {
    updateFullscreenDebugState({
      isFullscreen,
      mandatoryLocked: showMandatoryFullscreenGate,
    });
  }, [isFullscreen, showMandatoryFullscreenGate]);

  const handleToggleFullscreen = useCallback(() => {
    void enforceFullscreenSafe().then((nextActive) => {
      setIsFullscreen(nextActive);
      if (nextActive) {
        setHasEnteredFullscreenOnce(true);
        markFirstAccessFullscreenAttempted();
      }
    });
  }, []);

  // Pantau status koneksi internet browser secara realtime (Online/Offline)
  useEffect(() => {
    const handleOnline = () => setBrowserOnline(true);
    const handleOffline = () => setBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Sinkronkan perubahan pesanan antar tab browser secara realtime
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === ORDERS_STORAGE_KEY) {
        const refreshed = loadOrders();
        setOrders(refreshed);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Preload nada notifikasi custom & service worker saat admin masuk, serta sinkronkan nada dari cloud lintas perangkat
  useEffect(() => {
    void syncCustomToneFromCloudSettings(settings.customNotificationTone);
  }, [settings.customNotificationTone]);

  useEffect(() => {
    if (!isAdminLoggedIn) return;
    void preloadCustomNotificationToneUrl();
    if (getDeviceNotificationPermission() === 'granted') {
      void registerNotificationServiceWorker();
    }
  }, [isAdminLoggedIn]);

  // Deteksi pesanan baru masuk / belum dikonfirmasi dan bunyikan nada notifikasi + kirim notifikasi device admin secara realtime
  useEffect(() => {
    if (knownOrderIdsRef.current === null) {
      knownOrderIdsRef.current = new Set(orders.map((o) => o.id));
      return;
    }

    const { newUnconfirmedOrders, nextKnownIds } = detectNewIncomingOrders(
      knownOrderIdsRef.current,
      orders
    );
    knownOrderIdsRef.current = nextKnownIds;

    if (!isAdminLoggedIn || newUnconfirmedOrders.length === 0) {
      return;
    }

    const elapsedSinceMount = Date.now() - mountTimestampRef.current;
    const hasFreshOrder = newUnconfirmedOrders.some((order) => {
      if (elapsedSinceMount >= 2500) return true;
      const createdMs = Date.parse(order.createdAt);
      return Number.isFinite(createdMs) && Date.now() - createdMs <= 120000;
    });

    if (hasFreshOrder) {
      const latestOrder = newUnconfirmedOrders[0];
      playOrderNotificationSound({
        orderCount: newUnconfirmedOrders.length,
        latestOrderNumber: latestOrder?.orderNumber,
        notificationSettings: settings.notificationSettings,
      });
      if (latestOrder) {
        void sendDeviceOrderNotification({
          title:
            newUnconfirmedOrders.length > 1
              ? `${newUnconfirmedOrders.length} Pesanan Baru Masuk — ${settings.storeName}`
              : `Pesanan Baru Masuk — ${settings.storeName}`,
          body: `${latestOrder.orderNumber} · ${latestOrder.customerName} (${formatRupiah(latestOrder.totalAmount)})`,
          orderNumber: latestOrder.orderNumber,
        });
      }
    }
  }, [orders, isAdminLoggedIn, settings.storeName, settings.notificationSettings]);

  // Deteksi perubahan status pesanan pelanggan (Diproses = dikonfirmasi, Selesai = selesai) & bunyikan nada notifikasi di aplikasi pelanggan
  useEffect(() => {
    if (prevCustomerOrderStatusRef.current === null) {
      prevCustomerOrderStatusRef.current = new Map(myOrders.map((o) => [o.id, o.status]));
      return;
    }

    const prevMap = prevCustomerOrderStatusRef.current;
    const nextMap = new Map<string, OrderStatus>();

    for (const ord of myOrders) {
      nextMap.set(ord.id, ord.status);
      const prevStatus = prevMap.get(ord.id);
      if (!prevStatus || prevStatus === ord.status) continue;

      if (isAdminLoggedIn && viewMode === 'admin') {
        continue;
      }

      if (ord.status === 'Diproses' && prevStatus === 'Menunggu Konfirmasi') {
        playCustomerOrderNotificationSound('confirmed', {
          orderNumber: ord.orderNumber,
          notificationSettings: settings.notificationSettings,
        });
        const msg = `Pesanan ${ord.orderNumber} dikonfirmasi — Pesananmu sedang diproses, mohon menunggu ya.`;
        setCustomerAlert({
          id: `${ord.id}-confirmed-${Date.now()}`,
          stage: 'confirmed',
          orderNumber: ord.orderNumber,
          message: msg,
        });
        void sendDeviceOrderNotification({
          title: `Pesanan Dikonfirmasi — ${settings.storeName}`,
          body: msg,
          orderNumber: ord.orderNumber,
          tag: `cust-confirmed-${ord.orderNumber}`,
        });
      } else if (
        ord.status === 'Selesai' &&
        (prevStatus === 'Menunggu Konfirmasi' || prevStatus === 'Diproses')
      ) {
        playCustomerOrderNotificationSound('completed', {
          orderNumber: ord.orderNumber,
          notificationSettings: settings.notificationSettings,
        });
        const readyLabel =
          ord.orderType === 'Antar ke Alamat'
            ? 'siap diantar ke alamat Anda!'
            : 'sudah bisa dijemput di kedai!';
        const msg = `Pesanan ${ord.orderNumber} sudah selesai & ${readyLabel}`;
        setCustomerAlert({
          id: `${ord.id}-completed-${Date.now()}`,
          stage: 'completed',
          orderNumber: ord.orderNumber,
          message: msg,
        });
        void sendDeviceOrderNotification({
          title: `Pesanan Selesai — ${settings.storeName}`,
          body: msg,
          orderNumber: ord.orderNumber,
          tag: `cust-completed-${ord.orderNumber}`,
        });
      }
    }

    prevCustomerOrderStatusRef.current = nextMap;
  }, [myOrders, isAdminLoggedIn, viewMode, settings.storeName, settings.notificationSettings]);

  // Deteksi konfirmasi "Siap Dijemput" untuk pesanan Ambil di Tempat & bunyikan suara perempuan studio
  useEffect(() => {
    if (prevCustomerPickupReadyRef.current === null) {
      prevCustomerPickupReadyRef.current = new Map(
        myOrders.map((o) => [o.id, o.readyForPickupAt || ''])
      );
      return;
    }

    const prevMap = prevCustomerPickupReadyRef.current;
    const nextMap = new Map<string, string>();

    for (const ord of myOrders) {
      const currentStamp = ord.readyForPickupAt || '';
      nextMap.set(ord.id, currentStamp);
      const prevStamp = prevMap.get(ord.id) || '';

      if (!currentStamp || currentStamp === prevStamp) continue;
      if (ord.orderType !== 'Ambil di Tempat') continue;
      if (isAdminLoggedIn && viewMode === 'admin') continue;

      playCustomerOrderNotificationSound('pickup_ready', {
        orderNumber: ord.orderNumber,
        notificationSettings: settings.notificationSettings,
      });
      const msg = `Pesanan ${ord.orderNumber}: Pesanan kamu sudah bisa dijemput, nih. Kami tunggu ya.`;
      setCustomerAlert({
        id: `${ord.id}-pickup-${currentStamp}`,
        stage: 'pickup_ready',
        orderNumber: ord.orderNumber,
        message: msg,
      });
      void sendDeviceOrderNotification({
        title: `Pesanan Siap Dijemput — ${settings.storeName}`,
        body: msg,
        orderNumber: ord.orderNumber,
        tag: `cust-pickup-${ord.orderNumber}-${currentStamp}`,
      });
    }

    prevCustomerPickupReadyRef.current = nextMap;
  }, [myOrders, isAdminLoggedIn, viewMode, settings.storeName, settings.notificationSettings]);

  // Langganan hasil survei kepuasan pelanggan khusus di Panel Admin (hemat kuota Firestore)
  useEffect(() => {
    if (!isAdminLoggedIn) {
      setSurveys([]);
      return;
    }
    const unsub = subscribeSurveys({
      onSurveys: (items) => setSurveys(items),
      onError: (err) => console.warn('Survey subscription warning:', err),
    });
    return () => unsub();
  }, [isAdminLoggedIn]);

  // Langganan utas chat pelanggan / pembeli tamu (untuk lencana pesan baru & suara masuk)
  useEffect(() => {
    prevCustomerChatUnreadRef.current = null;
    const unsub = subscribeCustomerChatThread(customerChatThreadId, {
      onThread: (thread) => {
        setCustomerChatThread(thread);
        const unread = countUnreadForCustomer(thread);
        const prev = prevCustomerChatUnreadRef.current;
        prevCustomerChatUnreadRef.current = unread;
        if (prev !== null && unread > prev && !isAdminLoggedIn) {
          playChatNotificationSound({
            threadId: customerChatThreadId,
            notificationSettings: latestDataRef.current.settings.notificationSettings,
          });
        }
      },
      onError: (err) => {
        console.warn('Customer chat thread listener warning:', err.message);
      },
    });
    return () => unsub();
  }, [customerChatThreadId, isAdminLoggedIn]);

  // Langganan isi pesan real-time saat modal chat pembeli dibuka
  useEffect(() => {
    if (!isCustomerChatOpen) return;
    const unsub = subscribeChatMessages(customerChatThreadId, {
      onMessages: (msgs) => {
        setCustomerChatMessages(msgs);
      },
      onError: (err) => {
        console.warn('Customer chat messages listener warning:', err.message);
      },
    });
    return () => unsub();
  }, [isCustomerChatOpen, customerChatThreadId]);

  useEffect(() => {
    if (!isCustomerChatOpen || countUnreadForCustomer(customerChatThread) <= 0) return;
    void markChatThreadReadInCloud(customerChatThreadId, 'customer').catch(() => {});
  }, [isCustomerChatOpen, customerChatThreadId, customerChatThread]);

  // Langganan seluruh daftar chat pembeli untuk Admin secara real-time
  useEffect(() => {
    if (!isAdminLoggedIn) {
      setAdminChatThreads([]);
      prevAdminChatUnreadMapRef.current = null;
      return;
    }

    const unsub = subscribeAllChatThreads({
      onThreads: (threads) => {
        setAdminChatThreads(threads);
        setSelectedAdminThreadId((curr) => {
          if (curr && threads.some((t) => t.id === curr)) return curr;
          if (typeof window !== 'undefined' && window.innerWidth >= 768 && threads.length > 0) {
            return threads[0].id;
          }
          return null;
        });

        const prevMap = prevAdminChatUnreadMapRef.current;
        const nextMap = new Map<string, number>();
        let increasedThread: ChatThread | null = null;
        for (const t of threads) {
          const unread = Math.max(0, Number(t.unreadForAdmin) || 0);
          nextMap.set(t.id, unread);
          if (prevMap !== null) {
            const oldUnread = prevMap.get(t.id) ?? 0;
            if (unread > oldUnread && t.lastMessageSender === 'customer') {
              increasedThread = t;
            }
          }
        }
        prevAdminChatUnreadMapRef.current = nextMap;

        if (increasedThread) {
          playChatNotificationSound({
            threadId: increasedThread.id,
            notificationSettings: latestDataRef.current.settings.notificationSettings,
          });
          void sendDeviceOrderNotification({
            title: `Chat Baru dari ${increasedThread.customerName}`,
            body: increasedThread.lastMessageText,
            tag: `chat-${increasedThread.id}`,
          });
        }
      },
      onError: (err) => {
        console.warn('Admin chat threads listener warning:', err.message);
      },
    });
    return () => unsub();
  }, [isAdminLoggedIn]);

  // Langganan pesan real-time untuk thread chat aktif di Admin
  useEffect(() => {
    if (!isAdminLoggedIn || viewMode !== 'admin' || activeAdminTab !== 'chat' || !selectedAdminThreadId) {
      if (!selectedAdminThreadId) {
        setAdminChatMessages([]);
      }
      return;
    }
    const unsub = subscribeChatMessages(selectedAdminThreadId, {
      onMessages: (msgs) => {
        setAdminChatMessages(msgs);
      },
      onError: (err) => {
        console.warn('Admin chat messages listener warning:', err.message);
      },
    });
    return () => unsub();
  }, [isAdminLoggedIn, viewMode, activeAdminTab, selectedAdminThreadId]);

  useEffect(() => {
    if (!isAdminLoggedIn || viewMode !== 'admin' || activeAdminTab !== 'chat' || !selectedAdminThreadId) {
      return;
    }
    const activeThread = adminChatThreads.find((t) => t.id === selectedAdminThreadId);
    if (!activeThread || (Number(activeThread.unreadForAdmin) || 0) <= 0) {
      return;
    }
    void markChatThreadReadInCloud(selectedAdminThreadId, 'admin').catch(() => {});
  }, [isAdminLoggedIn, viewMode, activeAdminTab, selectedAdminThreadId, adminChatThreads]);

  useEffect(() => {
    document.title = `${settings.storeName} — Jajanan Kekinian & Pemesanan Online`;
  }, [settings.storeName]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [viewMode, activeAdminTab]);

  // Jika autoplay suara sambutan diblokir browser setelah opening animation,
  // putar otomatis pada sentuhan/klik pertama di halaman login.
  useEffect(() => {
    if (viewMode !== 'auth') {
      welcomePendingGestureRef.current = false;
      return;
    }
    if (!welcomePendingGestureRef.current || welcomeVoiceSpokenRef.current) {
      return;
    }
    const triggerWelcomeOnGesture = () => {
      welcomePendingGestureRef.current = false;
      if (welcomeVoiceSpokenRef.current) return;
      welcomeVoiceSpokenRef.current = true;
      playKayyisaVoice('welcome');
    };
    window.addEventListener('pointerdown', triggerWelcomeOnGesture, { once: true });
    window.addEventListener('keydown', triggerWelcomeOnGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', triggerWelcomeOnGesture);
      window.removeEventListener('keydown', triggerWelcomeOnGesture);
    };
  }, [viewMode]);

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
      if (!user) {
        firebaseBootSyncedRef.current = false;
      }
    });
    return () => unsub();
  }, []);

  // Langganan realtime seluruh koleksi Firestore otomatis sejak aplikasi dibuka
  // (berjalan di Netlify & seluruh perangkat tanpa mewajibkan login Google ulang)
  useEffect(() => {
    const reconciledCollections = new Set<string>();

    const findNewerOrMissingWithPreservedCreatedAt = <
      T extends { id: string; updatedAt?: string; createdAt?: string },
    >(
      localList: T[],
      cloudList: T[]
    ): T[] => {
      const deletedSet = new Set(loadDeletedIds());
      const cloudMap = new Map(cloudList.map((item) => [item.id, item]));
      const out: T[] = [];
      for (const loc of localList) {
        if (!loc?.id || deletedSet.has(loc.id)) continue;
        const rem = cloudMap.get(loc.id);
        if (!rem) {
          out.push(loc);
          continue;
        }
        if (loc.updatedAt && (!rem.updatedAt || loc.updatedAt > rem.updatedAt)) {
          out.push(
            rem.createdAt ? { ...loc, createdAt: rem.createdAt } : loc
          );
        }
      }
      return out;
    };

    const unsub = subscribeAllStoreCollections({
      onProducts: (cloudProducts, removedIds, fromCache) => {
        const deletedIds = mergeDeletedIds(removedIds);
        setProducts((prev) => {
          const merged = mergeRecordsPermanently(prev, cloudProducts, deletedIds);
          saveProducts(merged);
          return merged;
        });
        if (!fromCache && !reconciledCollections.has('products')) {
          reconciledCollections.add('products');
          firebaseBootSyncedRef.current = true;
          const pending = findNewerOrMissingWithPreservedCreatedAt(
            latestDataRef.current.products,
            cloudProducts
          );
          pending.forEach((p) => {
            void saveProductToCloud(p).catch((err) =>
              console.warn('Boot product cloud sync warning:', err)
            );
          });
        }
      },
      onSettings: (cloudSettings, fromCache) => {
        if (cloudSettings) {
          const forcePreferLocal = Date.now() - lastLocalSettingsSaveMsRef.current < 15000;
          setSettings((prev) => {
            const merged = mergeStoreSettingsSafely(prev, cloudSettings, SETTINGS_DEFAULTS, {
              forcePreferLocal,
            });
            if (!hasStoreSettingsChanged(prev, merged)) {
              return prev;
            }
            saveSettings(merged);
            return merged;
          });
        }
        if (!fromCache && !reconciledCollections.has('settings')) {
          reconciledCollections.add('settings');
          firebaseBootSyncedRef.current = true;
          const snapSettings = latestDataRef.current.settings;
          const savedRecently = Date.now() - lastLocalSettingsSaveMsRef.current < 15000;
          const shouldPushSettings =
            cloudSettings === null ||
            savedRecently ||
            Boolean(
              snapSettings.updatedAt &&
                (!cloudSettings?.updatedAt || snapSettings.updatedAt > cloudSettings.updatedAt)
            );
          if (shouldPushSettings) {
            void saveSettingsToCloud(snapSettings).catch((err) =>
              console.warn('Boot settings cloud sync warning:', err)
            );
          }
        }
      },
      onOrders: (cloudOrders, removedIds, fromCache) => {
        const deletedIds = mergeDeletedIds(removedIds);
        setOrders((prev) => {
          const merged = mergeRecordsPermanently(prev, cloudOrders, deletedIds).sort((a, b) =>
            b.createdAt > a.createdAt ? 1 : -1
          );
          saveOrders(merged);
          return merged;
        });
        if (!fromCache && !reconciledCollections.has('orders')) {
          reconciledCollections.add('orders');
          const pending = findNewerOrMissingWithPreservedCreatedAt(
            latestDataRef.current.orders,
            cloudOrders
          );
          pending.forEach((o) => {
            void saveOrderToCloud(o).catch((err) =>
              console.warn('Boot order cloud sync warning:', err)
            );
          });
        }
      },
      onCustomers: (cloudCustomers, removedIds, fromCache) => {
        const deletedIds = mergeDeletedIds(removedIds);
        setCustomers((prev) => {
          const merged = normalizeCustomerUsernames(
            mergeRecordsPermanently(prev, cloudCustomers, deletedIds),
            [latestDataRef.current.credentials.username || 'admin']
          );
          saveCustomers(merged);
          return merged;
        });
        if (!fromCache && !reconciledCollections.has('customers')) {
          reconciledCollections.add('customers');
          const pending = findNewerOrMissingWithPreservedCreatedAt(
            latestDataRef.current.customers,
            cloudCustomers
          );
          pending.forEach((c) => {
            void saveCustomerToCloud(c).catch((err) =>
              console.warn('Boot customer cloud sync warning:', err)
            );
          });
        }
      },
      onExpenses: (cloudExpenses, removedIds, fromCache) => {
        const deletedIds = mergeDeletedIds(removedIds);
        setExpenses((prev) => {
          const merged = mergeRecordsPermanently(prev, cloudExpenses, deletedIds);
          saveExpenses(merged);
          return merged;
        });
        if (!fromCache && !reconciledCollections.has('expenses')) {
          reconciledCollections.add('expenses');
          const pending = findNewerOrMissingWithPreservedCreatedAt(
            latestDataRef.current.expenses,
            cloudExpenses
          );
          pending.forEach((e) => {
            void saveExpenseToCloud(e).catch((err) =>
              console.warn('Boot expense cloud sync warning:', err)
            );
          });
        }
      },
      onRewardClaims: (cloudClaims, removedIds, fromCache) => {
        const deletedIds = mergeDeletedIds(removedIds);
        setRewardClaims((prev) => {
          const merged = mergeRecordsPermanently(prev, cloudClaims, deletedIds);
          saveRewardClaims(merged);
          return merged;
        });
        if (!fromCache && !reconciledCollections.has('reward_claims')) {
          reconciledCollections.add('reward_claims');
          const pending = findNewerOrMissingWithPreservedCreatedAt(
            latestDataRef.current.rewardClaims.map((c) => ({ ...c, updatedAt: c.claimedAt })),
            cloudClaims.map((c) => ({ ...c, updatedAt: c.claimedAt }))
          );
          pending.forEach((r) => {
            void saveRewardClaimToCloud(r).catch((err) =>
              console.warn('Boot reward claim cloud sync warning:', err)
            );
          });
        }
      },
      onTombstones: (tombstoneIds) => {
        const deletedIds = mergeDeletedIds(tombstoneIds);
        const deletedSet = new Set(deletedIds);
        setProducts((prev) => {
          const next = prev.filter((item) => !deletedSet.has(item.id));
          if (next.length !== prev.length) saveProducts(next);
          return next.length !== prev.length ? next : prev;
        });
        setOrders((prev) => {
          const next = prev.filter((item) => !deletedSet.has(item.id));
          if (next.length !== prev.length) saveOrders(next);
          return next.length !== prev.length ? next : prev;
        });
        setCustomers((prev) => {
          const next = prev.filter((item) => !deletedSet.has(item.id));
          if (next.length !== prev.length) saveCustomers(next);
          return next.length !== prev.length ? next : prev;
        });
        setExpenses((prev) => {
          const next = prev.filter((item) => !deletedSet.has(item.id));
          if (next.length !== prev.length) saveExpenses(next);
          return next.length !== prev.length ? next : prev;
        });
        setRewardClaims((prev) => {
          const next = prev.filter((item) => !deletedSet.has(item.id));
          if (next.length !== prev.length) saveRewardClaims(next);
          return next.length !== prev.length ? next : prev;
        });
      },
      onSyncSignal: ({ lastUpdatedIso }) => {
        setFirebaseSyncMeta((prev) => ({
          ...prev,
          hasSnapshot: true,
          fromCache: false,
          error: null,
        }));
        const gasUrl =
          latestDataRef.current.settings.spreadsheetConfig?.appsScriptUrl?.trim() || '';
        if (gasUrl && isValidAppsScriptUrl(gasUrl)) {
          setSpreadsheetSyncMeta((prev) => ({
            ...prev,
            lastPulledAt: prev.lastPulledAt || lastUpdatedIso,
          }));
        }
      },
      onSyncState: ({ hasSnapshot, fromCache }) => {
        setFirebaseSyncMeta({
          hasSnapshot,
          fromCache,
          error: null,
        });
      },
      onError: (err) => {
        console.warn('Firestore realtime listener warning:', err.message);
        setFirebaseSyncMeta((prev) => ({
          ...prev,
          error: err.message || 'Gagal terhubung ke Firebase',
        }));
      },
    });
    return () => unsub();
  }, []);

  // Sinkronkan papan peringkat publik ke Firebase secara otomatis
  useEffect(() => {
    if (!rewardStatus.monthKey || rewardStatus.winners.length === 0) {
      return;
    }
    void syncLeaderboardToCloud(rewardStatus.winners, rewardStatus.isOfficial).catch((err) => {
      console.warn('Leaderboard sync warning:', err);
    });
  }, [rewardStatus]);

  const handlePullFromSpreadsheet = useCallback(
    async (appsScriptUrl: string): Promise<{ ok: boolean; message: string }> => {
      if (activePullPromiseRef.current) {
        return activePullPromiseRef.current;
      }

      const promise = (async (): Promise<{ ok: boolean; message: string }> => {
        setSpreadsheetSyncMeta((prev) => ({ ...prev, syncing: true }));
        const res = await pullDataFromAppsScript(appsScriptUrl);
        if (!res.ok || !res.data) {
          setSpreadsheetSyncMeta((prev) => ({
            syncing: false,
            lastOk: false,
            lastError: res.message,
            lastPulledAt: prev.lastPulledAt,
          }));
          return { ok: false, message: res.message };
        }

        const remote = res.data;
        const deletedIds = mergeDeletedIds(remote.deletedIds || []);
        const deletedSet = new Set(deletedIds);
        const snap = latestDataRef.current;

        const hasRemoteProducts = Array.isArray(remote.products);
        const hasRemoteOrders = Array.isArray(remote.orders);
        const hasRemoteCustomers = Array.isArray(remote.customers);
        const hasRemoteExpenses = Array.isArray(remote.expenses);
        const hasRemoteClaims = Array.isArray(remote.rewardClaims);

        const nextProducts = hasRemoteProducts
          ? mergeRecordsPermanently(snap.products, remote.products!, deletedIds)
          : snap.products;
        const nextOrders = hasRemoteOrders
          ? mergeRecordsPermanently(snap.orders, remote.orders!, deletedIds).sort((a, b) =>
              b.createdAt > a.createdAt ? 1 : -1
            )
          : snap.orders;
        const nextCustomers = hasRemoteCustomers
          ? normalizeCustomerUsernames(
              mergeRecordsPermanently(snap.customers, remote.customers!, deletedIds),
              [snap.credentials.username || 'admin']
            )
          : snap.customers;
        const nextExpenses = hasRemoteExpenses
          ? mergeRecordsPermanently(snap.expenses, remote.expenses!, deletedIds)
          : snap.expenses;
        const nextClaims = hasRemoteClaims
          ? mergeRecordsPermanently(snap.rewardClaims, remote.rewardClaims!, deletedIds)
          : snap.rewardClaims;

        const forcePreferLocalSettings = Date.now() - lastLocalSettingsSaveMsRef.current < 15000;
        const remoteSheetUrl =
          res.spreadsheetUrl || remote.settings?.spreadsheetConfig?.spreadsheetUrl || '';
        const shouldMergeRemoteSettings = Boolean(
          remote.settings ||
            (remoteSheetUrl && remoteSheetUrl !== (snap.settings.spreadsheetConfig?.spreadsheetUrl || ''))
        );

        let nextSettings = snap.settings;
        if (shouldMergeRemoteSettings) {
          const remoteCandidate: Partial<StoreSettings> = {
            ...(remote.settings || {}),
            ...(remoteSheetUrl
              ? {
                  spreadsheetConfig: {
                    ...DEFAULT_SPREADSHEET_CONFIG,
                    ...(remote.settings?.spreadsheetConfig || {}),
                    appsScriptUrl: appsScriptUrl.trim(),
                    spreadsheetUrl: remoteSheetUrl,
                  },
                }
              : {}),
          };
          setSettings((prev) => {
            const merged = mergeStoreSettingsSafely(prev, remoteCandidate, SETTINGS_DEFAULTS, {
              forcePreferLocal: forcePreferLocalSettings,
            });
            nextSettings = merged;
            if (!hasStoreSettingsChanged(prev, merged)) {
              return prev;
            }
            saveSettings(merged);
            return merged;
          });
        }

        if (hasRemoteProducts) {
          saveProducts(nextProducts);
          setProducts(nextProducts);
        }
        if (hasRemoteOrders) {
          saveOrders(nextOrders);
          setOrders(nextOrders);
        }
        if (hasRemoteCustomers) {
          saveCustomers(nextCustomers);
          setCustomers(nextCustomers);
        }
        if (hasRemoteExpenses) {
          saveExpenses(nextExpenses);
          setExpenses(nextExpenses);
        }
        if (hasRemoteClaims) {
          saveRewardClaims(nextClaims);
          setRewardClaims(nextClaims);
        }

        // Jika ada pembaruan baru dari perangkat lain via Spreadsheet,
        // langsung cerminkan otomatis ke Firebase Firestore tanpa perlu login Google.
        const remoteHadFreshData =
          (hasRemoteProducts && hasIncomingUpdates(snap.products, remote.products!, deletedSet)) ||
          (hasRemoteOrders && hasIncomingUpdates(snap.orders, remote.orders!, deletedSet)) ||
          (hasRemoteCustomers && hasIncomingUpdates(snap.customers, remote.customers!, deletedSet)) ||
          (hasRemoteExpenses && hasIncomingUpdates(snap.expenses, remote.expenses!, deletedSet)) ||
          (hasRemoteClaims && hasIncomingUpdates(snap.rewardClaims, remote.rewardClaims!, deletedSet));

        if (remoteHadFreshData) {
          void pushAllLocalDataToCloud({
            products: nextProducts,
            orders: nextOrders,
            expenses: nextExpenses,
            customers: nextCustomers,
            rewardClaims: nextClaims,
            settings: nextSettings,
          }).catch((err) => console.warn('Cloud mirror from sheet warning:', err));
        }

        setSpreadsheetSyncMeta({
          syncing: false,
          lastOk: true,
          lastError: null,
          lastPulledAt: new Date().toISOString(),
        });
        return { ok: true, message: res.message };
      })();

      activePullPromiseRef.current = promise;
      try {
        return await promise;
      } finally {
        if (activePullPromiseRef.current === promise) {
          activePullPromiseRef.current = null;
        }
      }
    },
    []
  );

  const activeAppsScriptUrl = settings.spreadsheetConfig?.appsScriptUrl?.trim() || '';

  // Sinkronisasi otomatis & realtime dari Spreadsheet / Google Apps Script
  // saat pertama kali dibuka (termasuk di Netlify), fokus tab, pindah halaman, dan polling berkala
  useEffect(() => {
    if (!isValidAppsScriptUrl(activeAppsScriptUrl)) return;

    void handlePullFromSpreadsheet(activeAppsScriptUrl);

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void handlePullFromSpreadsheet(activeAppsScriptUrl);
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void handlePullFromSpreadsheet(activeAppsScriptUrl);
      }
    }, 8000);

    return () => {
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
      window.clearInterval(intervalId);
    };
  }, [activeAppsScriptUrl, handlePullFromSpreadsheet]);

  // Tarik pembaruan cepat saat membuka Login, Admin Panel, atau berpindah tab Admin
  useEffect(() => {
    if (!isValidAppsScriptUrl(activeAppsScriptUrl)) return;
    if (viewMode === 'auth' || viewMode === 'admin' || viewMode === 'customer-account') {
      void handlePullFromSpreadsheet(activeAppsScriptUrl);
    }
  }, [activeAppsScriptUrl, viewMode, activeAdminTab, handlePullFromSpreadsheet]);

  const triggerAutoSpreadsheetSync = useCallback(
    (overrides?: Partial<typeof latestDataRef.current>) => {
      const initialSnap = { ...latestDataRef.current, ...overrides };
      const sheetConfig = initialSnap.settings.spreadsheetConfig;
      if (!sheetConfig?.autoSync || !isValidAppsScriptUrl(sheetConfig.appsScriptUrl)) {
        return;
      }

      const targetUrl = sheetConfig.appsScriptUrl.trim();
      void (async () => {
        // Tarik & gabung data terbaru terlebih dahulu agar pendaftaran/pesanan dari device lain tidak tertimpa
        const pullRes = await pullDataFromAppsScript(targetUrl, 4500);
        const snap = { ...latestDataRef.current, ...overrides };
        let mergedProducts = snap.products;
        let mergedOrders = snap.orders;
        let mergedCustomers = snap.customers;
        let mergedExpenses = snap.expenses;
        let mergedClaims = snap.rewardClaims;
        let mergedSettings = snap.settings;

        if (pullRes.ok && pullRes.data) {
          const remote = pullRes.data;
          const deletedIds = mergeDeletedIds(remote.deletedIds || []);

          if (Array.isArray(remote.products)) {
            mergedProducts = mergeRecordsPermanently(
              remote.products,
              snap.products,
              deletedIds
            );
            if (!overrides?.products) {
              saveProducts(mergedProducts);
              setProducts(mergedProducts);
            }
          }
          if (Array.isArray(remote.orders)) {
            mergedOrders = mergeRecordsPermanently(
              remote.orders,
              snap.orders,
              deletedIds
            ).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
            if (!overrides?.orders) {
              saveOrders(mergedOrders);
              setOrders(mergedOrders);
            }
          }
          if (Array.isArray(remote.customers)) {
            mergedCustomers = normalizeCustomerUsernames(
              mergeRecordsPermanently(remote.customers, snap.customers, deletedIds),
              [snap.credentials.username || 'admin']
            );
            if (!overrides?.customers) {
              saveCustomers(mergedCustomers);
              setCustomers(mergedCustomers);
            }
          }
          if (Array.isArray(remote.expenses)) {
            mergedExpenses = mergeRecordsPermanently(
              remote.expenses,
              snap.expenses,
              deletedIds
            );
            if (!overrides?.expenses) {
              saveExpenses(mergedExpenses);
              setExpenses(mergedExpenses);
            }
          }
          if (Array.isArray(remote.rewardClaims)) {
            mergedClaims = mergeRecordsPermanently(
              remote.rewardClaims,
              snap.rewardClaims,
              deletedIds
            );
            if (!overrides?.rewardClaims) {
              saveRewardClaims(mergedClaims);
              setRewardClaims(mergedClaims);
            }
          }
          if (remote.settings) {
            mergedSettings = mergeStoreSettingsSafely(
              snap.settings,
              remote.settings,
              SETTINGS_DEFAULTS,
              {
                forcePreferLocal:
                  Boolean(overrides?.settings) ||
                  Date.now() - lastLocalSettingsSaveMsRef.current < 15000,
              }
            );
          }
        }

        setSpreadsheetSyncMeta((prev) => ({ ...prev, syncing: true }));
        const pushRes = await syncDataToAppsScript(targetUrl, {
          action: 'sync_all',
          syncedAt: new Date().toISOString(),
          storeName: mergedSettings.storeName,
          products: mergedProducts,
          orders: mergedOrders,
          customers: mergedCustomers,
          expenses: mergedExpenses,
          rewardClaims: mergedClaims,
          deletedIds: loadDeletedIds(),
          settings: mergedSettings,
        });
        setSpreadsheetSyncMeta((prev) => ({
          syncing: false,
          lastOk: pushRes.ok,
          lastError: pushRes.ok ? null : pushRes.message,
          lastPulledAt: pushRes.ok ? new Date().toISOString() : prev.lastPulledAt,
        }));
      })();
    },
    []
  );

  const handleOpeningComplete = () => {
    if (isAdminLoggedIn) {
      setViewMode('admin');
    } else if (loggedInCustomer) {
      setViewMode('storefront');
    } else {
      welcomeVoiceSpokenRef.current = false;
      welcomePendingGestureRef.current = true;
      setViewMode('auth');
      playKayyisaVoice('welcome', {
        onStarted: () => {
          welcomeVoiceSpokenRef.current = true;
          welcomePendingGestureRef.current = false;
        },
      });
    }
  };

  const handleAddToCart = (
    product: Product,
    selection?: { priceOption?: ProductPriceOption; variation?: string }
  ) => {
    if (!product.available) return;
    const options = getProductPriceOptions(product);
    const chosenOption = selection?.priceOption || options[0];
    const variations = getProductVariations(product);
    const chosenVariation = selection?.variation?.trim() || variations[0] || undefined;
    const cartKey = getCartItemKey(product.id, chosenOption?.id, chosenVariation);

    setCart((prev) => {
      const idx = prev.findIndex(
        (item) =>
          (item.cartKey ||
            getCartItemKey(
              item.product.id,
              item.selectedPriceOption?.id,
              item.selectedVariation
            )) === cartKey
      );
      if (idx === -1) {
        return [
          ...prev,
          {
            cartKey,
            product,
            quantity: 1,
            selectedPriceOption: chosenOption,
            selectedVariation: chosenVariation,
          },
        ];
      }
      const next = [...prev];
      next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
      return next;
    });
  };

  const handleUpdateCartQty = (cartKeyOrProductId: string, nextQty: number) => {
    const matchesTarget = (item: CartItem) => {
      const itemKey =
        item.cartKey ||
        getCartItemKey(
          item.product.id,
          item.selectedPriceOption?.id,
          item.selectedVariation
        );
      return itemKey === cartKeyOrProductId || item.product.id === cartKeyOrProductId;
    };

    setCart((prev) => {
      if (nextQty <= 0) return prev.filter((item) => !matchesTarget(item));
      return prev.map((item) =>
        matchesTarget(item) ? { ...item, quantity: nextQty } : item
      );
    });
  };

  const handleRemoveCartItem = (cartKeyOrProductId: string) => {
    setCart((prev) =>
      prev.filter((item) => {
        const itemKey =
          item.cartKey ||
          getCartItemKey(
            item.product.id,
            item.selectedPriceOption?.id,
            item.selectedVariation
          );
        return itemKey !== cartKeyOrProductId && item.product.id !== cartKeyOrProductId;
      })
    );
  };

  const handleCustomerCheckout = (form: CheckoutFormValues) => {
    const { subtotal, totalHpp } = calculateCartTotals(cart);
    const now = new Date().toISOString();
    const newOrder: Order = {
      id: generateEntityId('ord'),
      orderNumber: generateOrderNumber(orders),
      customerId: loggedInCustomer?.id,
      customerUid: firebaseUser?.uid,
      customerName: form.customerName.trim(),
      customerWhatsapp: normalizeWhatsAppNumber(form.customerWhatsapp),
      orderType: form.orderType,
      deliveryAddress:
        form.orderType === 'Antar ke Alamat' ? form.deliveryAddress.trim() : '',
      paymentMethod: form.paymentMethod,
      ...(form.paymentMethod === 'QRIS' && form.paymentProofUrl
        ? {
            paymentProofUrl: form.paymentProofUrl,
            paymentProofUploadedAt: form.paymentProofUploadedAt || now,
          }
        : {}),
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
    latestDataRef.current = { ...latestDataRef.current, orders: nextOrders };
    setOrders(nextOrders);
    saveOrders(nextOrders);
    setGuestOrderIds((prev) => {
      const next = prev.includes(newOrder.id) ? prev : [newOrder.id, ...prev];
      saveGuestOrderIds(next);
      return next;
    });

    void saveOrderToCloud(newOrder).catch((err) =>
      console.warn('Cloud order save warning:', err)
    );
    triggerAutoSpreadsheetSync({ orders: nextOrders });

    setCart([]);
    setIsCartOpen(false);
    setLatestOnlineOrder(newOrder);
    playKayyisaVoice('order_confirmed');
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
    runWithLoading('Membuka etalase kedai...', () => {
      setCustomerSessionId(customer.id);
      saveCustomerSessionId(customer.id);
      setIsAdminLoggedIn(false);
      saveAdminSession(false);
      setViewMode('storefront');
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
    latestDataRef.current = { ...latestDataRef.current, customers: nextCustomers };
    setCustomers(nextCustomers);
    saveCustomers(nextCustomers);

    void saveCustomerToCloud(customerWithUid).catch((err) =>
      console.warn('Cloud customer save warning:', err)
    );
    triggerAutoSpreadsheetSync({ customers: nextCustomers });

    runWithLoading('Menyimpan pendaftaran akun...', () => {
      setCustomerSessionId(customerWithUid.id);
      saveCustomerSessionId(customerWithUid.id);
      setViewMode('storefront');
    });
  };

  const handleUpdateCustomerProfile = (updated: CustomerAccount) => {
    const existing = customers.find((c) => c.id === updated.id);
    const stamped: CustomerAccount = {
      ...updated,
      createdAt: existing?.createdAt || updated.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const nextCustomers = customers.map((c) => (c.id === stamped.id ? stamped : c));
    latestDataRef.current = { ...latestDataRef.current, customers: nextCustomers };
    setCustomers(nextCustomers);
    saveCustomers(nextCustomers);

    void saveCustomerToCloud(stamped).catch((err) =>
      console.warn('Cloud profile update warning:', err)
    );
    triggerAutoSpreadsheetSync({ customers: nextCustomers });
  };

  const handleResetCustomerPassword = (customerId: string, newPassword: string) => {
    const now = new Date().toISOString();
    const nextCustomers = customers.map((c) =>
      c.id === customerId ? { ...c, password: newPassword, updatedAt: now } : c
    );
    latestDataRef.current = { ...latestDataRef.current, customers: nextCustomers };
    setCustomers(nextCustomers);
    saveCustomers(nextCustomers);

    const updatedCustomer = nextCustomers.find((c) => c.id === customerId);
    if (updatedCustomer) {
      void saveCustomerToCloud(updatedCustomer).catch((err) =>
        console.warn('Cloud password reset warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ customers: nextCustomers });
  };

  const handleDeleteCustomer = (customerId: string) => {
    addDeletedId(customerId);
    const nextCustomers = customers.filter((c) => c.id !== customerId);
    latestDataRef.current = { ...latestDataRef.current, customers: nextCustomers };
    setCustomers(nextCustomers);
    saveCustomers(nextCustomers);
    if (customerSessionId === customerId) {
      setCustomerSessionId(null);
      saveCustomerSessionId(null);
    }
    void deleteCustomerFromCloud(customerId).catch((err) =>
      console.warn('Cloud customer delete warning:', err)
    );
    triggerAutoSpreadsheetSync({ customers: nextCustomers });
  };

  const handleClaimReward = (winner: MonthlyWinner, chosenPrizeTitle?: string) => {
    const check = canCustomerClaimWinnerReward({
      customer: loggedInCustomer,
      winner,
      rewardSettings: settings.rewardSettings,
      announcedMonthKey: rewardStatus.isOfficial ? rewardStatus.monthKey : '',
      claims: rewardClaims,
    });
    if (!check.allowed || !loggedInCustomer) return;

    const options = getRewardOptionsForWinner(winner, settings.rewardSettings);
    const resolvedPrizeTitle =
      options.length >= 2
        ? options.includes((chosenPrizeTitle || '').trim())
          ? chosenPrizeTitle!.trim()
          : options[0]
        : (chosenPrizeTitle || '').trim() || winner.prizeTitle;

    const newClaim: RewardClaim = {
      id: generateEntityId('claim'),
      monthKey: winner.monthKey,
      rank: winner.rank,
      customerId: loggedInCustomer.id,
      customerUid: firebaseUser?.uid,
      customerName: loggedInCustomer.name,
      customerPhone: loggedInCustomer.phone,
      prizeTitle: resolvedPrizeTitle,
      voucherCode: generateRewardVoucherCode(
        winner.monthKey,
        winner.rank,
        loggedInCustomer.id
      ),
      claimedAt: new Date().toISOString(),
    };

    const nextClaims = [newClaim, ...rewardClaims];
    latestDataRef.current = { ...latestDataRef.current, rewardClaims: nextClaims };
    setRewardClaims(nextClaims);
    saveRewardClaims(nextClaims);

    void saveRewardClaimToCloud(newClaim).catch((err) =>
      console.warn('Cloud reward claim warning:', err)
    );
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
      ...(firebaseUser
        ? { customerUid: newOrder.customerUid || firebaseUser.uid }
        : {}),
      updatedAt: newOrder.updatedAt || now,
    };
    const nextOrders = [enrichedOrder, ...orders];
    latestDataRef.current = { ...latestDataRef.current, orders: nextOrders };
    setOrders(nextOrders);
    saveOrders(nextOrders);

    void saveOrderToCloud(enrichedOrder).catch((err) =>
      console.warn('Cloud POS order warning:', err)
    );
    triggerAutoSpreadsheetSync({ orders: nextOrders });
  };

  const handleUpdateOrderStatus = (orderId: string, nextStatus: OrderStatus) => {
    const existing = orders.find((o) => o.id === orderId);
    const now = getNextMonotonicTimestamp(existing?.updatedAt);
    const nextOrders = orders.map((o) =>
      o.id === orderId ? { ...o, status: nextStatus, updatedAt: now } : o
    );
    latestDataRef.current = { ...latestDataRef.current, orders: nextOrders };
    setOrders(nextOrders);
    saveOrders(nextOrders);

    const updatedOrder = nextOrders.find((o) => o.id === orderId);
    if (updatedOrder) {
      void saveOrderToCloud(updatedOrder).catch((err) =>
        console.warn('Cloud order status warning:', err)
      );
    }
    triggerAutoSpreadsheetSync({ orders: nextOrders });
  };

  const handleMarkReadyForPickup = (orderId: string) => {
    const existing = orders.find((o) => o.id === orderId);
    if (!existing || existing.orderType !== 'Ambil di Tempat') return;
    const now = getNextMonotonicTimestamp(existing.updatedAt);
    const nextStatus: OrderStatus =
      existing.status === 'Menunggu Konfirmasi' ? 'Diproses' : existing.status;
    const stamped: Order = {
      ...existing,
      status: nextStatus,
      readyForPickupAt: now,
      updatedAt: now,
    };
    const nextOrders = orders.map((o) => (o.id === orderId ? stamped : o));
    latestDataRef.current = { ...latestDataRef.current, orders: nextOrders };
    setOrders(nextOrders);
    saveOrders(nextOrders);

    void saveOrderToCloud(stamped).catch((err) =>
      console.warn('Cloud ready-for-pickup warning:', err)
    );
    triggerAutoSpreadsheetSync({ orders: nextOrders });
  };

  const handleUpdateOrderPaymentProof = (
    orderId: string,
    proofUrl: string,
    uploadedAt?: string
  ) => {
    const existing = orders.find((o) => o.id === orderId);
    if (!existing) return;
    const now = getNextMonotonicTimestamp(existing.updatedAt);
    const stamped: Order = {
      ...existing,
      updatedAt: now,
    };
    if (proofUrl) {
      stamped.paymentProofUrl = proofUrl;
      stamped.paymentProofUploadedAt = uploadedAt || now;
    } else {
      delete stamped.paymentProofUrl;
      delete stamped.paymentProofUploadedAt;
    }
    const nextOrders = orders.map((o) => (o.id === orderId ? stamped : o));
    latestDataRef.current = { ...latestDataRef.current, orders: nextOrders };
    setOrders(nextOrders);
    saveOrders(nextOrders);

    void saveOrderToCloud(stamped).catch((err) =>
      console.warn('Cloud payment proof update warning:', err)
    );
    triggerAutoSpreadsheetSync({ orders: nextOrders });
  };

  const handleSubmitSurvey = async (survey: CustomerSurvey) => {
    await saveSurveyToCloud(survey);
    setSurveys((prev) => [survey, ...prev.filter((s) => s.id !== survey.id)]);
  };

  const handleDeleteSurvey = (surveyId: string) => {
    setSurveys((prev) => prev.filter((s) => s.id !== surveyId));
    void deleteSurveyFromCloud(surveyId).catch((err) =>
      console.warn('Cloud survey delete warning:', err)
    );
  };

  const handleUpdateCustomerOrder = (orderId: string, updatedOrder: Order) => {
    const existing = orders.find((o) => o.id === orderId);
    if (!existing || !canCustomerEditOrder(existing)) return;
    const stamped: Order = {
      ...updatedOrder,
      createdAt: existing.createdAt,
      updatedAt: getNextMonotonicTimestamp(existing.updatedAt),
    };
    const nextOrders = orders.map((o) => (o.id === orderId ? stamped : o));
    latestDataRef.current = { ...latestDataRef.current, orders: nextOrders };
    setOrders(nextOrders);
    saveOrders(nextOrders);

    void saveOrderToCloud(stamped).catch((err) =>
      console.warn('Cloud customer order edit warning:', err)
    );
    triggerAutoSpreadsheetSync({ orders: nextOrders });
  };

  const handleDeleteOrder = (orderId: string) => {
    addDeletedId(orderId);
    const nextOrders = orders.filter((o) => o.id !== orderId);
    latestDataRef.current = { ...latestDataRef.current, orders: nextOrders };
    setOrders(nextOrders);
    saveOrders(nextOrders);

    void deleteOrderFromCloud(orderId).catch((err) =>
      console.warn('Cloud order delete warning:', err)
    );
    triggerAutoSpreadsheetSync({ orders: nextOrders });
  };

  const handleSaveProduct = (product: Product) => {
    const existing = products.find((p) => p.id === product.id);
    const stamped: Product = {
      ...product,
      createdAt: existing?.createdAt || product.createdAt || new Date().toISOString(),
      updatedAt: getNextMonotonicTimestamp(existing?.updatedAt),
    };
    const exists = Boolean(existing);
    const nextProducts = exists
      ? products.map((p) => (p.id === stamped.id ? stamped : p))
      : [stamped, ...products];
    latestDataRef.current = { ...latestDataRef.current, products: nextProducts };
    setProducts(nextProducts);
    saveProducts(nextProducts);

    void saveProductToCloud(stamped).catch((err) =>
      console.warn('Cloud product save warning:', err)
    );
    triggerAutoSpreadsheetSync({ products: nextProducts });
  };

  const handleSaveProductsBulk = (newProducts: Product[]) => {
    if (newProducts.length === 0) return;
    const now = new Date().toISOString();
    const stampedList = newProducts.map((p) => ({
      ...p,
      createdAt: p.createdAt || now,
      updatedAt: p.updatedAt || now,
    }));
    const nextProducts = [...stampedList, ...products];
    latestDataRef.current = { ...latestDataRef.current, products: nextProducts };
    setProducts(nextProducts);
    saveProducts(nextProducts);

    void Promise.all(stampedList.map((p) => saveProductToCloud(p))).catch((err) =>
      console.warn('Cloud bulk product save warning:', err)
    );
    triggerAutoSpreadsheetSync({ products: nextProducts });
  };

  const handleDeleteProduct = (productId: string) => {
    addDeletedId(productId);
    const nextProducts = products.filter((p) => p.id !== productId);
    latestDataRef.current = { ...latestDataRef.current, products: nextProducts };
    setProducts(nextProducts);
    saveProducts(nextProducts);

    void deleteProductFromCloud(productId).catch((err) =>
      console.warn('Cloud product delete warning:', err)
    );
    triggerAutoSpreadsheetSync({ products: nextProducts });
  };

  const handleAddExpense = (expense: Expense) => {
    const stamped: Expense = {
      ...expense,
      updatedAt: getNextMonotonicTimestamp(expense.updatedAt),
    };
    const nextExpenses = [stamped, ...expenses];
    latestDataRef.current = { ...latestDataRef.current, expenses: nextExpenses };
    setExpenses(nextExpenses);
    saveExpenses(nextExpenses);

    void saveExpenseToCloud(stamped).catch((err) =>
      console.warn('Cloud expense save warning:', err)
    );
    triggerAutoSpreadsheetSync({ expenses: nextExpenses });
  };

  const handleDeleteExpense = (expenseId: string) => {
    addDeletedId(expenseId);
    const nextExpenses = expenses.filter((e) => e.id !== expenseId);
    latestDataRef.current = { ...latestDataRef.current, expenses: nextExpenses };
    setExpenses(nextExpenses);
    saveExpenses(nextExpenses);

    void deleteExpenseFromCloud(expenseId).catch((err) =>
      console.warn('Cloud expense delete warning:', err)
    );
    triggerAutoSpreadsheetSync({ expenses: nextExpenses });
  };

  const handleSaveSettings = (nextSettings: StoreSettings) => {
    lastLocalSettingsSaveMsRef.current = Date.now();
    const stamped: StoreSettings = {
      ...nextSettings,
      updatedAt: getNextMonotonicTimestamp(latestDataRef.current.settings.updatedAt),
    };
    latestDataRef.current = { ...latestDataRef.current, settings: stamped };
    setSettings(stamped);
    saveSettings(stamped);

    void saveSettingsToCloud(stamped).catch((err) =>
      console.warn('Cloud settings save warning:', err)
    );
    triggerAutoSpreadsheetSync({ settings: stamped });
  };

  const handleSaveAnnouncements = (nextAnnouncements: StoreAnnouncement[]) => {
    const currentSettings = latestDataRef.current.settings;
    handleSaveSettings({
      ...currentSettings,
      announcements: nextAnnouncements,
      updatedAt: getNextMonotonicTimestamp(currentSettings.updatedAt),
    });
  };

  const handleSaveCredentials = (nextCreds: AdminCredentials) => {
    setCredentials(nextCreds);
    saveCredentials(nextCreds);
  };

  const handleRestoreBackup = (data: StoreBackupData) => {
    const currentSnap = latestDataRef.current;
    const preserveCreatedAt = <T extends { id: string; createdAt: string }>(
      incomingList: T[],
      existingList: T[]
    ): T[] => {
      const existingMap = new Map(existingList.map((item) => [item.id, item]));
      return incomingList.map((item) => {
        const match = existingMap.get(item.id);
        return match?.createdAt ? { ...item, createdAt: match.createdAt } : item;
      });
    };

    const nextProducts = preserveCreatedAt(data.products, currentSnap.products);
    const nextOrders = preserveCreatedAt(data.orders, currentSnap.orders);
    const nextCustomers = Array.isArray(data.customers)
      ? preserveCreatedAt(data.customers, currentSnap.customers)
      : currentSnap.customers;
    const nextClaims = Array.isArray(data.rewardClaims) ? data.rewardClaims : rewardClaims;

    setProducts(nextProducts);
    setOrders(nextOrders);
    setExpenses(data.expenses);
    setSettings(data.settings);
    setCredentials(data.credentials);
    if (Array.isArray(data.customers)) {
      setCustomers(nextCustomers);
      saveCustomers(nextCustomers);
    }
    if (Array.isArray(data.rewardClaims)) {
      setRewardClaims(nextClaims);
      saveRewardClaims(nextClaims);
    }

    saveProducts(nextProducts);
    saveOrders(nextOrders);
    saveExpenses(data.expenses);
    saveSettings(data.settings);
    saveCredentials(data.credentials);

    void pushAllLocalDataToCloud({
      products: nextProducts,
      orders: nextOrders,
      expenses: data.expenses,
      customers: nextCustomers,
      rewardClaims: nextClaims,
      settings: data.settings,
    }).catch((err) => console.warn('Cloud backup restore sync warning:', err));
    triggerAutoSpreadsheetSync({
      products: nextProducts,
      orders: nextOrders,
      expenses: data.expenses,
      customers: nextCustomers,
      rewardClaims: nextClaims,
      settings: data.settings,
    });
  };

  const handleResetDefaultData = () => {
    const prevProductIds = products.map((p) => p.id);
    const prevOrderIds = orders.map((o) => o.id);
    const prevExpenseIds = expenses.map((e) => e.id);
    const prevCustomerIds = customers.map((c) => c.id);
    const prevClaimIds = rewardClaims.map((c) => c.id);

    const reset = resetAllStoreData();
    setProducts(reset.products);
    setOrders(reset.orders);
    setExpenses(reset.expenses);
    setSettings(reset.settings);
    setCredentials(reset.credentials);
    setCustomers(reset.customers);
    setRewardClaims(reset.rewardClaims);

    void resetCloudStoreCollections({
      productIds: prevProductIds,
      orderIds: prevOrderIds,
      expenseIds: prevExpenseIds,
      customerIds: prevCustomerIds,
      rewardClaimIds: prevClaimIds,
      defaultSettings: reset.settings,
    }).catch((err) => console.warn('Cloud reset warning:', err));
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
    const pullRes = await pullDataFromAppsScript(config.appsScriptUrl, 5000);
    const deletedIds = mergeDeletedIds(pullRes.data?.deletedIds || []);

    const mergedProducts = Array.isArray(pullRes.data?.products)
      ? mergeRecordsPermanently(pullRes.data!.products!, products, deletedIds)
      : products;
    const mergedOrders = Array.isArray(pullRes.data?.orders)
      ? mergeRecordsPermanently(pullRes.data!.orders!, orders, deletedIds).sort((a, b) =>
          b.createdAt > a.createdAt ? 1 : -1
        )
      : orders;
    const mergedCustomers = Array.isArray(pullRes.data?.customers)
      ? normalizeCustomerUsernames(
          mergeRecordsPermanently(pullRes.data!.customers!, customers, deletedIds),
          [credentials.username || 'admin']
        )
      : customers;
    const mergedExpenses = Array.isArray(pullRes.data?.expenses)
      ? mergeRecordsPermanently(pullRes.data!.expenses!, expenses, deletedIds)
      : expenses;
    const mergedClaims = Array.isArray(pullRes.data?.rewardClaims)
      ? mergeRecordsPermanently(pullRes.data!.rewardClaims!, rewardClaims, deletedIds)
      : rewardClaims;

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
      products: mergedProducts,
      orders: mergedOrders,
      customers: mergedCustomers,
      expenses: mergedExpenses,
      rewardClaims: mergedClaims,
      deletedIds,
      settings: nextSettings,
    });
    if (result.ok) {
      setProducts(mergedProducts);
      saveProducts(mergedProducts);
      setOrders(mergedOrders);
      saveOrders(mergedOrders);
      setCustomers(mergedCustomers);
      saveCustomers(mergedCustomers);
      setExpenses(mergedExpenses);
      saveExpenses(mergedExpenses);
      setRewardClaims(mergedClaims);
      saveRewardClaims(mergedClaims);
      setSettings(nextSettings);
      saveSettings(nextSettings);
      void pushAllLocalDataToCloud({
        products: mergedProducts,
        orders: mergedOrders,
        expenses: mergedExpenses,
        customers: mergedCustomers,
        rewardClaims: mergedClaims,
        settings: nextSettings,
      }).catch((err) => console.warn('Cloud settings save warning:', err));
    }
    setSpreadsheetSyncMeta({
      syncing: false,
      lastOk: result.ok,
      lastError: result.ok ? null : result.message,
      lastPulledAt: result.ok ? now : spreadsheetSyncMeta.lastPulledAt,
    });
    return result;
  };

  const syncStatus = useMemo(
    () =>
      computeSyncConnectionStatus({
        browserOnline,
        firebaseHasSnapshot: firebaseSyncMeta.hasSnapshot,
        firebaseFromCache: firebaseSyncMeta.fromCache,
        firebaseError: firebaseSyncMeta.error,
        hasValidAppsScriptUrl: isValidAppsScriptUrl(activeAppsScriptUrl),
        spreadsheetSyncing: spreadsheetSyncMeta.syncing,
        spreadsheetLastOk: spreadsheetSyncMeta.lastOk,
        spreadsheetLastError: spreadsheetSyncMeta.lastError,
        lastSyncedAt:
          settings.spreadsheetConfig?.lastSyncedAt || spreadsheetSyncMeta.lastPulledAt || undefined,
      }),
    [
      browserOnline,
      firebaseSyncMeta,
      activeAppsScriptUrl,
      spreadsheetSyncMeta,
      settings.spreadsheetConfig?.lastSyncedAt,
    ]
  );

  const pendingOrderCount = orders.filter(
    (o) => o.status === 'Menunggu Konfirmasi'
  ).length;
  const totalAdminUnreadChat = useMemo(
    () => countTotalUnreadForAdmin(adminChatThreads),
    [adminChatThreads]
  );
  const customerUnreadChatCount = useMemo(
    () => countUnreadForCustomer(customerChatThread),
    [customerChatThread]
  );

  const handleCustomerSendChat = async (params: {
    text?: string;
    voiceNote?: VoiceNoteDraft;
    guestName?: string;
  }) => {
    await sendChatMessageToCloud({
      threadId: customerChatThreadId,
      participantType: loggedInCustomer ? 'customer' : 'guest',
      customerId: loggedInCustomer?.id,
      customerName: loggedInCustomer?.name || params.guestName || 'Pembeli Tamu',
      customerPhone: loggedInCustomer?.phone,
      senderRole: 'customer',
      senderName: loggedInCustomer?.name || params.guestName || 'Pembeli Tamu',
      senderId: loggedInCustomer?.id || guestChatThreadId,
      text: params.text,
      messageType: params.voiceNote ? 'voice' : 'text',
      audioDataUrl: params.voiceNote?.dataUrl,
      audioMimeType: params.voiceNote?.mimeType,
      audioDurationSec: params.voiceNote?.durationSec,
    });
  };

  const handleCustomerEditChat = async (message: ChatMessage, nextText: string) => {
    await editChatMessageInCloud({
      threadId: customerChatThreadId,
      messageId: message.id,
      newText: nextText,
      allMessages: customerChatMessages,
    });
  };

  const handleCustomerDeleteChat = async (message: ChatMessage) => {
    await deleteChatMessageFromCloud({
      threadId: customerChatThreadId,
      messageId: message.id,
      allMessages: customerChatMessages,
    });
  };

  const handleAdminSendChat = async (
    thread: ChatThread,
    payload: { text?: string; voiceNote?: VoiceNoteDraft }
  ) => {
    await sendChatMessageToCloud({
      threadId: thread.id,
      participantType: thread.participantType,
      customerId: thread.customerId,
      customerName: thread.customerName,
      customerPhone: thread.customerPhone,
      senderRole: 'admin',
      senderName: `Admin ${settings.storeName}`,
      senderId: credentials.username || 'admin',
      text: payload.text,
      messageType: payload.voiceNote ? 'voice' : 'text',
      audioDataUrl: payload.voiceNote?.dataUrl,
      audioMimeType: payload.voiceNote?.mimeType,
      audioDurationSec: payload.voiceNote?.durationSec,
    });
  };

  const handleAdminEditChat = async (
    thread: ChatThread,
    message: ChatMessage,
    nextText: string
  ) => {
    await editChatMessageInCloud({
      threadId: thread.id,
      messageId: message.id,
      newText: nextText,
      allMessages: adminChatMessages,
    });
  };

  const handleAdminDeleteChat = async (thread: ChatThread, message: ChatMessage) => {
    await deleteChatMessageFromCloud({
      threadId: thread.id,
      messageId: message.id,
      allMessages: adminChatMessages,
    });
  };

  const handleAdminDeleteChatThread = async (threadId: string) => {
    await deleteChatThreadFromCloud(threadId);
    if (selectedAdminThreadId === threadId) {
      setSelectedAdminThreadId(null);
      setAdminChatMessages([]);
    }
  };

  const handleAdminDeleteChatThreadsBulk = async (threadIds: string[]) => {
    await deleteChatThreadsBulkFromCloud(threadIds);
    if (selectedAdminThreadId && threadIds.includes(selectedAdminThreadId)) {
      setSelectedAdminThreadId(null);
      setAdminChatMessages([]);
    }
  };

  return (
    <>
      <AnimatedBackground />

      {viewMode === 'opening' && (
        <OpeningAnimation
          settings={settings}
          isFullscreen={isFullscreen}
          onInteract={() => {
            void requestMandatoryFullscreen(true);
          }}
          onComplete={handleOpeningComplete}
        />
      )}

      {viewMode === 'auth' && (
        <AuthScreen
          settings={settings}
          adminCredentials={credentials}
          customers={customers}
          isBusy={Boolean(loadingMessage)}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onAdminLoginSuccess={handleAdminLoginSuccess}
          onCustomerLoginSuccess={handleCustomerLoginSuccess}
          onRegisterCustomer={handleRegisterCustomer}
          onResetCustomerPassword={handleResetCustomerPassword}
        />
      )}

      {viewMode === 'customer-account' && loggedInCustomer && (
        <CustomerAccountView
          key={loggedInCustomer.id}
          customer={loggedInCustomer}
          allCustomers={customers}
          orders={orders}
          products={products}
          settings={settings}
          rewardStatus={rewardStatus}
          rewardClaims={rewardClaims}
          onUpdateProfile={handleUpdateCustomerProfile}
          onUpdateCustomerOrder={handleUpdateCustomerOrder}
          onUpdatePaymentProof={handleUpdateOrderPaymentProof}
          onSelectOrderReceipt={(ord) => setLatestOnlineOrder(ord)}
          onClaimReward={(winner) => handleClaimReward(winner)}
          onOpenRewardSelection={() => setViewMode('reward-selection')}
          onBackToStorefront={() => setViewMode('storefront')}
          onLogout={handleCustomerLogout}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}

      {viewMode === 'reward-selection' &&
        loggedInCustomer &&
        loggedInWinner &&
        loggedInWinnerOptions.length >= 2 && (
          <RewardSelectionView
            customer={loggedInCustomer}
            winner={loggedInWinner}
            options={loggedInWinnerOptions}
            existingClaim={loggedInWinnerClaim}
            settings={settings}
            onConfirmClaim={(winner, selectedPrizeTitle) =>
              handleClaimReward(winner, selectedPrizeTitle)
            }
            onBackToAccount={() => setViewMode('customer-account')}
            onBackToStorefront={() => setViewMode('storefront')}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
          />
        )}

      {viewMode === 'admin' && isAdminLoggedIn && (
        <AdminLayout
          activeTab={activeAdminTab}
          onSelectTab={setActiveAdminTab}
          pendingOrderCount={pendingOrderCount}
          unreadChatCount={totalAdminUnreadChat}
          customerCount={customers.length}
          settings={settings}
          syncStatus={syncStatus}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onGoToStorefront={() => setViewMode('storefront')}
          onLogout={handleAdminLogout}
        >
          {activeAdminTab === 'dashboard' && (
            <DashboardTab
              orders={orders}
              expenses={expenses}
              onNavigateTab={setActiveAdminTab}
              onUpdateOrderStatus={handleUpdateOrderStatus}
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
              onMarkReadyForPickup={handleMarkReadyForPickup}
              onDeleteOrder={handleDeleteOrder}
            />
          )}
          {activeAdminTab === 'chat' && (
            <ChatTab
              threads={adminChatThreads}
              selectedThreadId={selectedAdminThreadId}
              messages={adminChatMessages}
              storeName={settings.storeName}
              onSelectThread={setSelectedAdminThreadId}
              onSendMessage={handleAdminSendChat}
              onEditMessage={handleAdminEditChat}
              onDeleteMessage={handleAdminDeleteChat}
              onDeleteThread={handleAdminDeleteChatThread}
              onDeleteThreadsBulk={handleAdminDeleteChatThreadsBulk}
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
              settings={settings}
              onSaveProduct={handleSaveProduct}
              onSaveProductsBulk={handleSaveProductsBulk}
              onDeleteProduct={handleDeleteProduct}
              onAddExpense={handleAddExpense}
              onDeleteExpense={handleDeleteExpense}
            />
          )}
          {activeAdminTab === 'announcements' && (
            <AnnouncementsTab
              settings={settings}
              onSaveAnnouncements={handleSaveAnnouncements}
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
              surveys={surveys}
              onDeleteSurvey={handleDeleteSurvey}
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
              onImportProductsFromSheet={handleSaveProductsBulk}
            />
          )}
        </AdminLayout>
      )}

      {(viewMode === 'storefront' ||
        (viewMode === 'customer-account' && !loggedInCustomer) ||
        (viewMode === 'reward-selection' &&
          (!loggedInCustomer || !loggedInWinner || loggedInWinnerOptions.length < 2)) ||
        (viewMode === 'admin' && !isAdminLoggedIn)) && (
        <StorefrontView
          products={products}
          settings={settings}
          cart={cart}
          syncStatus={syncStatus}
          onAddToCart={handleAddToCart}
          onUpdateCartQty={handleUpdateCartQty}
          onOpenCart={() => setIsCartOpen(true)}
          onOpenMyOrders={() => setIsMyOrdersOpen(true)}
          onOpenChat={() => setIsCustomerChatOpen(true)}
          unreadChatCount={customerUnreadChatCount}
          myOrdersCount={myOrders.length}
          unconfirmedMyOrdersCount={unconfirmedMyOrdersCount}
          customerAlert={customerAlert}
          onDismissCustomerAlert={() => setCustomerAlert(null)}
          onOpenLogin={() => setViewMode('auth')}
          onOpenAdmin={() => setViewMode(isAdminLoggedIn ? 'admin' : 'auth')}
          onOpenCustomerAccount={() =>
            setViewMode(loggedInCustomer ? 'customer-account' : 'auth')
          }
          isAdminLoggedIn={isAdminLoggedIn}
          loggedInCustomer={loggedInCustomer}
          rewardStatus={rewardStatus}
          rewardClaims={rewardClaims}
          onOpenRewardSelection={() => setViewMode('reward-selection')}
          surveys={surveys}
          onSubmitSurvey={handleSubmitSurvey}
          onDeleteSurvey={handleDeleteSurvey}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          showOrderGuide={showOrderGuide}
          onDismissOrderGuide={handleDismissOrderGuide}
        />
      )}

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        loggedInCustomer={loggedInCustomer}
        storeWhatsappNumber={settings.whatsappNumber}
        storeName={settings.storeName}
        qrisImageUrl={settings.qrisImageUrl}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onCheckout={handleCustomerCheckout}
      />

      <CustomerChatModal
        isOpen={isCustomerChatOpen}
        storeName={settings.storeName}
        customer={loggedInCustomer}
        messages={customerChatMessages}
        onClose={() => setIsCustomerChatOpen(false)}
        onSendMessage={handleCustomerSendChat}
        onEditMessage={handleCustomerEditChat}
        onDeleteMessage={handleCustomerDeleteChat}
      />

      <CustomerOrdersModal
        isOpen={isMyOrdersOpen}
        orders={myOrders}
        products={products}
        settings={settings}
        loggedInCustomer={loggedInCustomer}
        onClose={() => setIsMyOrdersOpen(false)}
        onUpdateOrder={handleUpdateCustomerOrder}
        onUpdatePaymentProof={handleUpdateOrderPaymentProof}
        onSelectReceipt={(ord) => setLatestOnlineOrder(ord)}
      />

      <ReceiptModal
        order={latestOnlineOrder}
        settings={settings}
        title="Detail Struk Pesanan"
        subtitle="Simpan struk PDF atau pilih kirim ke WhatsApp jika diperlukan."
        targetPhone="store"
        onClose={() => setLatestOnlineOrder(null)}
      />

      <LoadingOverlay
        isOpen={Boolean(loadingMessage)}
        message={loadingMessage || ''}
        settings={settings}
      />

      <MandatoryFullscreenGate
        isOpen={showMandatoryFullscreenGate}
        hasPreviouslyEntered={hasEnteredFullscreenOnce}
        settings={settings}
        onEnterFullscreen={() => {
          void requestMandatoryFullscreen(true);
        }}
      />
    </>
  );
}
