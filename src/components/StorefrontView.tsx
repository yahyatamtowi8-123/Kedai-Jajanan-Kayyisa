import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BellRing,
  BookOpen,
  ClipboardList,
  Crown,
  Gift,
  Heart,
  Lock,
  MapPin,
  Maximize2,
  Megaphone,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  User,
  UtensilsCrossed,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  AnnouncementCategory,
  CartItem,
  CustomerAccount,
  Product,
  ProductCategory,
  ProductPriceOption,
  RewardClaim,
  StoreAnnouncement,
  StoreSettings,
} from '../types';
import {
  calculateCartTotals,
  doesCustomerMatchWinner,
  findRewardClaimForWinner,
  formatMonthLabel,
  getActiveStorefrontAnnouncements,
  getCartItemKey,
  getProductPriceOptions,
  getProductVariations,
  hasRewardChoicesForWinner,
  type StorefrontRewardStatus,
} from '../utils/business';
import { formatDateTime, formatRupiah } from '../utils/format';
import { isValidAnnouncementImageUrl } from '../utils/image';
import type { SyncConnectionStatus } from '../utils/syncStatus';
import { AdminSurveyResultsCard } from './AdminSurveyResultsCard';
import { BrandLogo } from './BrandLogo';
import { CustomerSurveyCard } from './CustomerSurveyCard';
import { DraggableFloatingDock } from './DraggableFloatingDock';
import { OrderTutorialContent } from './OrderTutorialContent';
import { ProductArtwork } from './ProductArtwork';
import type { CustomerSurvey } from '../types';

interface StorefrontViewProps {
  products: Product[];
  settings: StoreSettings;
  cart: CartItem[];
  syncStatus: SyncConnectionStatus;
  onAddToCart: (
    product: Product,
    selection?: { priceOption?: ProductPriceOption; variation?: string }
  ) => void;
  onUpdateCartQty: (cartKeyOrProductId: string, nextQty: number) => void;
  onOpenCart: () => void;
  onOpenMyOrders: () => void;
  onOpenChat: () => void;
  unreadChatCount?: number;
  myOrdersCount?: number;
  unconfirmedMyOrdersCount?: number;
  customerAlert?: {
    id: string;
    stage: 'confirmed' | 'pickup_ready' | 'completed';
    orderNumber: string;
    message: string;
  } | null;
  onDismissCustomerAlert?: () => void;
  onOpenLogin: () => void;
  onOpenAdmin: () => void;
  onOpenCustomerAccount: () => void;
  isAdminLoggedIn: boolean;
  loggedInCustomer: CustomerAccount | null;
  rewardStatus: StorefrontRewardStatus;
  rewardClaims: RewardClaim[];
  onOpenRewardSelection: () => void;
  surveys?: CustomerSurvey[];
  onSubmitSurvey?: (survey: CustomerSurvey) => Promise<void>;
  onDeleteSurvey?: (surveyId: string) => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  showOrderGuide?: boolean;
  onDismissOrderGuide?: () => void;
}

type CategoryFilter = 'Semua' | ProductCategory;

function getAnnouncementBadgeClasses(category: AnnouncementCategory): string {
  switch (category) {
    case 'Kebijakan Baru':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'Penting':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'Promo & Jadwal':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-[#FDF2F8] text-pink-700 border-pink-200';
  }
}

export function StorefrontView({
  products,
  settings,
  cart,
  syncStatus,
  onAddToCart,
  onUpdateCartQty,
  onOpenCart,
  onOpenMyOrders,
  onOpenChat,
  unreadChatCount = 0,
  myOrdersCount = 0,
  unconfirmedMyOrdersCount = 0,
  customerAlert = null,
  onDismissCustomerAlert,
  onOpenLogin,
  onOpenAdmin,
  onOpenCustomerAccount,
  isAdminLoggedIn,
  loggedInCustomer,
  rewardStatus,
  rewardClaims,
  onOpenRewardSelection,
  surveys = [],
  onSubmitSurvey,
  onDeleteSurvey,
  isFullscreen = false,
  onToggleFullscreen,
  showOrderGuide = false,
  onDismissOrderGuide,
}: StorefrontViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('Semua');
  const [floatingMenuOpen, setFloatingMenuOpen] = useState(false);
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [previewAnnouncement, setPreviewAnnouncement] = useState<StoreAnnouncement | null>(null);
  const [selectedChoices, setSelectedChoices] = useState<
    Record<string, { priceOptionId?: string; variation?: string }>
  >({});

  useEffect(() => {
    if (!previewProduct && !previewAnnouncement) return;
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewProduct(null);
        setPreviewAnnouncement(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewProduct, previewAnnouncement]);

  const { cartKeyMap, productTotalQtyMap } = useMemo(() => {
    const keyMap = new Map<string, number>();
    const prodMap = new Map<string, number>();
    for (const item of cart) {
      const key =
        item.cartKey ||
        getCartItemKey(
          item.product.id,
          item.selectedPriceOption?.id,
          item.selectedVariation
        );
      keyMap.set(key, (keyMap.get(key) ?? 0) + item.quantity);
      prodMap.set(item.product.id, (prodMap.get(item.product.id) ?? 0) + item.quantity);
    }
    return { cartKeyMap: keyMap, productTotalQtyMap: prodMap };
  }, [cart]);

  const { subtotal, totalQty } = useMemo(() => calculateCartTotals(cart), [cart]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCategory !== 'Semua' && p.category !== activeCategory) return false;
      if (!q) return true;
      const vars = getProductVariations(p);
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        vars.some((v) => v.toLowerCase().includes(q))
      );
    });
  }, [products, activeCategory, searchQuery]);

  const availableCount = useMemo(
    () => products.filter((p) => p.available).length,
    [products]
  );

  const activeAnnouncements = useMemo(
    () => getActiveStorefrontAnnouncements(settings),
    [settings]
  );

  const loggedInWinner = useMemo(() => {
    if (!loggedInCustomer || !rewardStatus.isOfficial) return null;
    return (
      rewardStatus.winners.find((w) => doesCustomerMatchWinner(loggedInCustomer, w)) || null
    );
  }, [loggedInCustomer, rewardStatus]);

  const isLoggedInWinner = Boolean(loggedInWinner);
  const winnerHasChoices = useMemo(
    () =>
      Boolean(
        loggedInWinner &&
          hasRewardChoicesForWinner(loggedInWinner, settings.rewardSettings)
      ),
    [loggedInWinner, settings.rewardSettings]
  );
  const winnerAlreadyClaimed = useMemo(
    () =>
      Boolean(
        loggedInWinner &&
          findRewardClaimForWinner(
            rewardClaims,
            loggedInWinner.monthKey,
            loggedInWinner.rank
          )
      ),
    [loggedInWinner, rewardClaims]
  );

  const winnerQuota = settings.rewardSettings?.winnerCount || 3;

  const handleAccountAction = () => {
    if (loggedInCustomer) {
      onOpenCustomerAccount();
    } else if (isAdminLoggedIn) {
      onOpenAdmin();
    } else {
      onOpenLogin();
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="relative z-10 min-h-screen flex flex-col text-[#231521]">
      {/* Header Utama */}
      <header className="sticky top-0 z-30 border-b border-pink-100 bg-white/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3 md:gap-4">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <BrandLogo
                logoUrl={settings.customLogoUrl}
                storeName={settings.storeName}
                size="md"
              />
              <div className="min-w-0">
                <h1 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#231521] truncate leading-tight">
                  {settings.storeName}
                </h1>
                <p className="text-xs text-pink-700 truncate mt-0.5">{settings.tagline}</p>
              </div>
            </div>

            {/* Tombol ikon minimalis khusus HP */}
            <div className="flex items-center gap-2 md:hidden shrink-0">
              {onToggleFullscreen && !isFullscreen && (
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  aria-label="Masuk layar penuh"
                  title="Layar Penuh"
                  className="w-10 h-10 rounded-xl border border-pink-200 bg-white flex items-center justify-center text-pink-700 hover:bg-pink-50 transition-colors"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onOpenChat}
                data-testid="mobile-chat-btn"
                aria-label={`Chat Admin (${unreadChatCount} belum dibaca)`}
                className="relative w-10 h-10 rounded-xl bg-white border border-pink-200 flex items-center justify-center text-pink-700 hover:bg-[#FDF2F8] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-[#FF1493] text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {unreadChatCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={onOpenMyOrders}
                data-testid="mobile-my-orders-btn"
                aria-label={`Pesanan Saya (${myOrdersCount} pesanan)`}
                className="relative w-10 h-10 rounded-xl bg-white border border-pink-200 flex items-center justify-center text-pink-700 hover:bg-[#FDF2F8] transition-colors"
              >
                <ClipboardList className="w-4 h-4" />
                {myOrdersCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-amber-500 text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {myOrdersCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={onOpenCart}
                aria-label={`Buka keranjang belanja (${totalQty} item)`}
                className="relative w-10 h-10 rounded-xl bg-[#FDF2F8] border border-pink-200 flex items-center justify-center text-pink-700"
              >
                <ShoppingBag className="w-4 h-4" />
                {totalQty > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-[#FF1493] text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {totalQty}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleAccountAction}
                aria-label={
                  loggedInCustomer
                    ? 'Buka akun pelanggan'
                    : isAdminLoggedIn
                    ? 'Buka panel admin'
                    : 'Login akun'
                }
                className="w-10 h-10 rounded-xl border border-pink-200 bg-[#FDF2F8] flex items-center justify-center text-pink-700 hover:bg-pink-100 transition-colors"
              >
                {loggedInCustomer?.avatarUrl ? (
                  <img
                    src={loggedInCustomer.avatarUrl}
                    alt={loggedInCustomer.name}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : isAdminLoggedIn ? (
                  <Lock className="w-4 h-4" />
                ) : (
                  <User className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full md:w-auto shrink-0">
            <div className="relative flex-1 md:w-60 lg:w-64">
              <Search className="w-4 h-4 text-pink-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="storefront-search" className="sr-only">
                Cari menu jajanan
              </label>
              <input
                id="storefront-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari jajanan favorit..."
                className="w-full h-10 pl-10 pr-8 rounded-2xl border border-pink-200 bg-white/95 text-sm placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-pink-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenChat}
              data-testid="storefront-chat-btn"
              aria-label={`Chat Admin (${unreadChatCount} pesan baru)`}
              className="hidden md:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-2xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-[#FDF2F8] transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>Chat Admin</span>
              {unreadChatCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold tabular-nums bg-[#FF1493] text-white">
                  {unreadChatCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenMyOrders}
              data-testid="storefront-my-orders-btn"
              aria-label={`Buka Pesanan Saya (${myOrdersCount} pesanan)`}
              className="hidden md:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-2xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-[#FDF2F8] transition-colors whitespace-nowrap shrink-0"
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>Pesanan Saya</span>
              {myOrdersCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold tabular-nums ${
                    unconfirmedMyOrdersCount > 0
                      ? 'bg-amber-500 text-white'
                      : 'bg-pink-100 text-pink-800'
                  }`}
                >
                  {myOrdersCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Buka keranjang belanja (${totalQty} item)`}
              className="hidden md:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-2xl bg-[#FDF2F8] border border-pink-200 text-xs font-semibold text-pink-700 hover:bg-pink-100 transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>Keranjang</span>
              <span className="font-mono tabular-nums font-bold">({totalQty})</span>
            </button>

            <button
              type="button"
              onClick={handleAccountAction}
              className="hidden md:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-2xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-[#FDF2F8] transition-colors whitespace-nowrap shrink-0"
            >
              {loggedInCustomer ? (
                <>
                  {loggedInCustomer.avatarUrl ? (
                    <img
                      src={loggedInCustomer.avatarUrl}
                      alt={loggedInCustomer.name}
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-cover"
                    />
                  ) : (
                    <User className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="max-w-[100px] truncate">{loggedInCustomer.name}</span>
                </>
              ) : isAdminLoggedIn ? (
                <>
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Panel Admin</span>
                </>
              ) : (
                <>
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span>Login</span>
                </>
              )}
            </button>

            {onToggleFullscreen && !isFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label="Masuk layar penuh"
                title="Layar Penuh"
                className="hidden md:inline-flex items-center justify-center w-10 h-10 rounded-2xl border border-pink-200 bg-white text-pink-700 hover:bg-[#FDF2F8] transition-colors shrink-0"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Banner Notifikasi Realtime Status Pesanan Pelanggan */}
        {customerAlert && (
          <div
            data-testid="customer-order-alert-banner"
            role="status"
            className="max-w-6xl mx-auto px-4 sm:px-6 pt-3"
          >
            <div
              className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm ${
                customerAlert.stage === 'completed' || customerAlert.stage === 'pickup_ready'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-[#FDF2F8] border-pink-300 text-[#231521]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white ${
                    customerAlert.stage === 'completed' || customerAlert.stage === 'pickup_ready'
                      ? 'bg-emerald-600'
                      : 'bg-gradient-to-br from-[#FF1493] to-[#EC4899]'
                  }`}
                >
                  <BellRing className="w-4 h-4" />
                </span>
                <p className="text-xs sm:text-sm font-semibold">{customerAlert.message}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenMyOrders}
                  className="px-3 py-1.5 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-pink-700 hover:bg-pink-50"
                >
                  Lihat Pesanan Saya
                </button>
                {onDismissCustomerAlert && (
                  <button
                    type="button"
                    onClick={onDismissCustomerAlert}
                    aria-label="Tutup notifikasi pesanan"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-white/80"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Hero Banner (Proporsional Kiri-Kanan Desktop) */}
        <section className="bg-gradient-to-br from-[#FDF2F8]/90 via-white/85 to-[#FCE7F3]/75 backdrop-blur-[2px] border-b border-pink-100">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 lg:items-center">
            <div className="lg:col-span-7 space-y-3">
              <p className="text-xs font-semibold tracking-wide text-pink-700 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#FF1493] shrink-0" />
                <span>Pesan Langsung · Kirim Struk Otomatis ke WhatsApp</span>
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#231521] leading-[1.15] [text-wrap:balance]">
                Jajanan Favorit Keluarga &amp; Anak Muda, Selalu Segar Setiap Hari
              </h2>
              <p className="text-xs sm:text-[15px] text-slate-600 leading-relaxed max-w-xl">
                Pilih makanan gurih, camilan manis, dan minuman segar favoritmu. Tinggal tambah ke
                keranjang dan konfirmasi langsung ke WhatsApp kedai.
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-xs text-slate-600">
                {settings.address.trim() && (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-pink-600 shrink-0" />
                      <span>{settings.address}</span>
                    </span>
                    <span aria-hidden="true" className="text-pink-300">·</span>
                  </>
                )}
                <span className="tabular-nums font-semibold text-pink-700">
                  {availableCount} menu siap dipesan hari ini
                </span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-pink-200/80 bg-white/85 p-3 sm:p-3.5 shadow-xs grid grid-cols-2 gap-2.5 sm:gap-3">
                <div className="rounded-2xl bg-[#FFFBFD] border border-pink-100 p-3.5 flex flex-col justify-between">
                  <p className="text-[11px] font-medium text-slate-500">Pengambilan</p>
                  <p className="font-display font-bold text-sm text-[#231521] mt-1">
                    Ambil &amp; Antar
                  </p>
                  <p className="text-[11px] font-semibold text-pink-700 mt-0.5">Fleksibel</p>
                </div>
                <div className="rounded-2xl bg-[#FFFBFD] border border-pink-100 p-3.5 flex flex-col justify-between">
                  <p className="text-[11px] font-medium text-slate-500">Pembayaran</p>
                  <p className="font-display font-bold text-[13px] text-[#231521] mt-1 leading-snug">
                    QRIS · Transfer · Tunai
                  </p>
                  <p className="text-[11px] font-semibold text-pink-700 mt-0.5">Praktis</p>
                </div>
                <div className="rounded-2xl bg-[#FFFBFD] border border-pink-100 p-3.5 flex flex-col justify-between">
                  <p className="text-[11px] font-medium text-slate-500">Menu Tersedia</p>
                  <p className="font-display font-bold text-sm text-[#231521] mt-1 tabular-nums">
                    {availableCount} Pilihan Segar
                  </p>
                  <p className="text-[11px] font-semibold text-pink-700 mt-0.5">Siap Dipesan</p>
                </div>
                <div className="rounded-2xl bg-[#FFFBFD] border border-pink-100 p-3.5 flex flex-col justify-between">
                  <p className="text-[11px] font-medium text-slate-500">Layanan Cepat</p>
                  <p className="font-display font-bold text-sm text-[#231521] mt-1">
                    Notif Realtime
                  </p>
                  <p className="text-[11px] font-semibold text-pink-700 mt-0.5">Pantau Pesanan</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pengumuman Resmi Kedai dari Admin */}
        {activeAnnouncements.length > 0 && (
          <section
            id="storefront-announcements"
            aria-labelledby="storefront-announcements-heading"
            className="max-w-6xl mx-auto px-4 sm:px-6 pt-6"
          >
            <div className="rounded-2xl border border-pink-200 bg-white/95 p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="storefront-announcements-heading"
                  className="font-display text-base sm:text-lg font-extrabold text-[#231521] flex items-center gap-2"
                >
                  <Megaphone className="w-4 h-4 text-[#FF1493]" />
                  <span>Pengumuman {settings.storeName}</span>
                </h2>
                <span className="text-xs font-mono font-bold text-pink-700 tabular-nums">
                  {activeAnnouncements.length} info
                </span>
              </div>

              <div
                className={
                  activeAnnouncements.length === 1
                    ? 'grid grid-cols-1 gap-3'
                    : 'grid grid-cols-1 md:grid-cols-2 gap-3'
                }
              >
                {activeAnnouncements.map((ann) => {
                  const hasPoster = Boolean(
                    ann.imageUrl && isValidAnnouncementImageUrl(ann.imageUrl)
                  );
                  const isSingleWithPoster = activeAnnouncements.length === 1 && hasPoster;
                  return (
                    <article
                      key={ann.id}
                      data-testid={`storefront-announcement-${ann.id}`}
                      className={`rounded-xl border border-pink-100 bg-[#FDF2F8]/60 p-3.5 sm:p-4 gap-3.5 flex flex-col ${
                        isSingleWithPoster ? 'md:flex-row md:items-start' : ''
                      }`}
                    >
                      {hasPoster && (
                        <button
                          type="button"
                          onClick={() => setPreviewAnnouncement(ann)}
                          data-testid={`announcement-poster-btn-${ann.id}`}
                          aria-label={`Lihat poster penuh ${ann.title}`}
                          title={`Klik untuk melihat poster penuh ${ann.title}`}
                          className={`group relative rounded-xl overflow-hidden border border-pink-200/80 bg-white flex items-center justify-center max-h-72 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1493] shrink-0 ${
                            isSingleWithPoster ? 'w-full md:w-80 order-2 md:order-1' : 'w-full order-2'
                          }`}
                        >
                          <img
                            src={ann.imageUrl}
                            alt={`Poster ${ann.title}`}
                            referrerPolicy="no-referrer"
                            className="w-full max-h-72 object-contain"
                          />
                          <span className="absolute bottom-2 right-2 w-8 h-8 rounded-lg bg-black/55 text-white flex items-center justify-center opacity-85 group-hover:opacity-100 transition-opacity">
                            <ZoomIn className="w-4 h-4" />
                          </span>
                        </button>
                      )}

                      <div
                        className={`space-y-2 flex-1 min-w-0 ${
                          isSingleWithPoster ? 'order-1 md:order-2' : 'order-1'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${getAnnouncementBadgeClasses(
                              ann.category
                            )}`}
                          >
                            {ann.category}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(ann.updatedAt || ann.createdAt)}
                          </span>
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-[#231521]">
                          {ann.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                          {ann.message}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Bilah Survei Kepuasan Pelanggan (Di atas daftar menu, di bawah Pengumuman jika ada) */}
        {settings.surveySettings?.enabled && (isAdminLoggedIn || onSubmitSurvey) && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
            {isAdminLoggedIn ? (
              <AdminSurveyResultsCard
                surveySettings={settings.surveySettings}
                surveys={surveys}
                onDeleteSurvey={onDeleteSurvey}
              />
            ) : (
              onSubmitSurvey && (
                <CustomerSurveyCard
                  surveySettings={settings.surveySettings}
                  loggedInCustomer={loggedInCustomer}
                  onSubmitSurvey={onSubmitSurvey}
                />
              )
            )}
          </div>
        )}

        {/* Bilah Tata Cara Melakukan Pemesanan (Otomatis untuk Pengguna Baru, Hilang Permanen setelah Ditutup / 24 Jam) */}
        {showOrderGuide && (
          <section
            id="storefront-order-guide"
            aria-labelledby="storefront-order-guide-heading"
            className="max-w-6xl mx-auto px-4 sm:px-6 pt-6"
          >
            <div className="rounded-2xl border border-pink-200 bg-gradient-to-br from-[#FDF2F8]/95 via-white/95 to-[#FCE7F3]/95 p-4 sm:p-5 space-y-4 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[11px] sm:text-xs font-bold text-pink-700 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-[#FF1493]" />
                    <span>Panduan Pengguna Baru · Otomatis hilang dalam 24 jam</span>
                  </p>
                  <h2
                    id="storefront-order-guide-heading"
                    className="font-display text-base sm:text-lg font-extrabold text-[#231521]"
                  >
                    Tata Cara Melakukan Pemesanan
                  </h2>
                </div>
                {onDismissOrderGuide && (
                  <button
                    type="button"
                    onClick={onDismissOrderGuide}
                    aria-label="Tutup tata cara pemesanan"
                    title="Tutup permanen"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-pink-50 shrink-0 transition-colors"
                  >
                    <X className="w-4 h-4" />
                    <span className="hidden sm:inline">Tutup</span>
                  </button>
                )}
              </div>

              <OrderTutorialContent />
            </div>
          </section>
        )}

        {/* Pemenang Reward Bulanan / Hasil Sementara Top-N */}
        {rewardStatus.monthKey && rewardStatus.winners.length > 0 && (
          <section
            id="monthly-winners-section"
            aria-labelledby="monthly-winners-heading"
            className="max-w-6xl mx-auto px-4 sm:px-6 pt-8"
          >
            <div
              className={`rounded-3xl border border-pink-200 bg-gradient-to-br from-[#FDF2F8]/95 via-white/95 to-[#FCE7F3]/90 p-5 sm:p-6 shadow-xs ${
                rewardStatus.winners.length === 1
                  ? 'grid grid-cols-1 lg:grid-cols-12 lg:items-center gap-5'
                  : 'space-y-4'
              }`}
            >
              <div
                className={`flex flex-col gap-3 ${
                  rewardStatus.winners.length === 1
                    ? 'lg:col-span-6'
                    : 'sm:flex-row sm:items-center justify-between'
                }`}
              >
                <div>
                  <p className="text-xs font-bold text-pink-700 flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-[#FF1493] shrink-0" />
                    <span>
                      {rewardStatus.isOfficial
                        ? `Pengumuman Resmi Akhir Bulan · ${formatMonthLabel(rewardStatus.monthKey)}`
                        : `Hasil Sementara (Top ${winnerQuota} Pemenang) · ${formatMonthLabel(rewardStatus.monthKey)}`}
                    </span>
                  </p>
                  <h2
                    id="monthly-winners-heading"
                    className="font-display text-lg sm:text-xl font-extrabold text-[#231521] mt-1"
                  >
                    {rewardStatus.isOfficial
                      ? 'Pemenang Reward Pelanggan Setia'
                      : 'Klasemen Sementara Reward Pelanggan'}
                  </h2>
                  {!rewardStatus.isOfficial && (
                    <p className="text-xs text-slate-600 mt-1 max-w-lg leading-relaxed">
                      Penentuan pemenang resmi diumumkan pada akhir bulan. Klaim reward khusus bagi pemenang Juara 1 s.d. {winnerQuota}.
                    </p>
                  )}
                </div>

                {rewardStatus.isOfficial && (isLoggedInWinner || !loggedInCustomer) && (
                  <button
                    type="button"
                    onClick={
                      isLoggedInWinner
                        ? winnerHasChoices && !winnerAlreadyClaimed
                          ? onOpenRewardSelection
                          : onOpenCustomerAccount
                        : onOpenLogin
                    }
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs sm:text-sm font-semibold hover:brightness-105 transition-all self-start whitespace-nowrap"
                  >
                    <Gift className="w-4 h-4" />
                    <span>
                      {isLoggedInWinner
                        ? winnerHasChoices && !winnerAlreadyClaimed
                          ? 'Pilih & Klaim Reward'
                          : 'Klaim Reward di Akun Saya'
                        : 'Login Pemenang untuk Klaim'}
                    </span>
                  </button>
                )}
              </div>

              <div
                className={
                  rewardStatus.winners.length === 1
                    ? 'lg:col-span-6 grid grid-cols-1'
                    : rewardStatus.winners.length === 2
                    ? 'grid grid-cols-1 sm:grid-cols-2 gap-3.5'
                    : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5'
                }
              >
                {rewardStatus.winners.map((winner) => {
                  const RankIcon =
                    winner.rank === 1 ? Crown : winner.rank === 2 ? Star : Heart;
                  const rankHasChoices = hasRewardChoicesForWinner(
                    winner,
                    settings.rewardSettings
                  );
                  return (
                    <article
                      key={`${winner.monthKey}-${winner.rank}`}
                      className="rounded-2xl border border-pink-100 bg-white p-4 sm:p-5 flex flex-col justify-between gap-2.5 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-pink-700 flex items-center gap-1">
                            <RankIcon className="w-3.5 h-3.5" />
                            <span>
                              {rewardStatus.isOfficial
                                ? `Juara ${winner.rank}`
                                : `Sementara #${winner.rank}`}
                            </span>
                          </p>
                          <h3 className="font-display text-base font-bold text-[#231521] mt-0.5">
                            {winner.name}
                          </h3>
                        </div>
                        <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
                          {winner.orderCount}x order
                        </span>
                      </div>

                      <div className="pt-2 border-t border-pink-50 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] text-slate-500">
                            {rankHasChoices ? 'Pilihan Hadiah Reward' : 'Hadiah Reward'}
                          </p>
                          <p className="text-xs font-semibold text-[#231521] truncate">
                            {winner.prizeTitle}
                          </p>
                        </div>
                        <span className="text-sm font-mono font-bold text-pink-700 tabular-nums shrink-0">
                          {formatRupiah(winner.totalSpent)}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Filter Kategori & Katalog Produk */}
        <section
          id="katalog-menu"
          className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 space-y-4 sm:space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
            <div
              role="tablist"
              aria-label="Filter kategori menu"
              className="inline-flex items-center gap-1.5 p-1.5 rounded-2xl bg-white/90 border border-pink-100 self-start shadow-xs"
            >
              {(['Semua', 'Makanan', 'Minuman'] as CategoryFilter[]).map((cat) => {
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white shadow-sm shadow-pink-500/20'
                        : 'text-slate-600 hover:text-pink-700'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <p className="text-xs sm:text-sm text-slate-500 tabular-nums">
              Menampilkan <strong className="text-slate-900">{filteredProducts.length}</strong> menu
              {searchQuery ? ` untuk "${searchQuery}"` : ''}
            </p>
          </div>

          {products.length === 0 ? (
            <div className="rounded-2xl border border-pink-100 bg-white/90 backdrop-blur-xs py-14 px-6 text-center space-y-2.5">
              <ShoppingBag className="w-10 h-10 text-pink-400 mx-auto" />
              <p className="font-display font-bold text-lg text-[#231521]">
                Belum ada menu jajanan yang ditambahkan
              </p>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Etalase saat ini masih kosong. Admin dapat menambahkan menu makanan dan minuman
                melalui Panel Admin.
              </p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-pink-100 bg-white/90 backdrop-blur-xs py-14 px-6 text-center space-y-3">
              <p className="font-display font-bold text-lg text-[#231521]">
                Menu tidak ditemukan
              </p>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Coba ganti kata kunci pencarian atau pilih kategori Semua untuk melihat seluruh
                jajanan.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('Semua');
                }}
                className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-pink-600 text-white text-sm font-semibold hover:bg-pink-700 transition-colors"
              >
                Tampilkan Semua Menu
              </button>
            </div>
          ) : (
            <div
              data-testid="product-catalog-grid"
              className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 items-stretch"
            >
              {filteredProducts.map((product) => {
                const priceOptions = getProductPriceOptions(product);
                const variations = getProductVariations(product);
                const choice = selectedChoices[product.id];
                const activeOption =
                  priceOptions.find((o) => o.id === choice?.priceOptionId) || priceOptions[0];
                const activeVariation =
                  choice?.variation && variations.includes(choice.variation)
                    ? choice.variation
                    : variations[0] || undefined;

                const activeCartKey = getCartItemKey(
                  product.id,
                  activeOption?.id,
                  activeVariation
                );
                const qtyInCart = cartKeyMap.get(activeCartKey) ?? 0;
                const totalProductQty = productTotalQtyMap.get(product.id) ?? 0;

                return (
                  <article
                    key={product.id}
                    data-testid={`product-card-${product.id}`}
                    className="group h-full rounded-2xl border border-pink-100 bg-white/95 overflow-hidden shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-row items-stretch"
                  >
                    {/* Gambar Produk di Sebelah Kiri (HP, Tablet & Desktop) - Klik untuk Pratinjau Penuh */}
                    <div
                      data-testid="product-card-image"
                      className="w-24 sm:w-32 lg:w-36 xl:w-40 min-h-[112px] sm:min-h-[128px] shrink-0 relative overflow-hidden bg-pink-50 border-r border-pink-50"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewProduct(product)}
                        data-testid={`product-image-btn-${product.id}`}
                        aria-label={`Lihat gambar penuh ${product.name}`}
                        title={`Lihat gambar penuh ${product.name}`}
                        className="relative w-full h-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF1493] cursor-zoom-in"
                      >
                        <ProductArtwork
                          imageUrl={product.imageUrl}
                          artworkId={product.artworkId}
                          name={product.name}
                          category={product.category}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-lg bg-black/45 text-white flex items-center justify-center opacity-75 group-hover:opacity-100 transition-opacity shadow-xs"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </span>
                      </button>
                      {!product.available && (
                        <div className="pointer-events-none absolute inset-0 bg-white/75 backdrop-blur-[1px] flex items-center justify-center p-1.5 text-center">
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold tracking-wide">
                            Habis
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Keterangan Produk, Variasi, Pilihan Harga & Tambah di Sebelah Kanan */}
                    <div
                      data-testid="product-card-details"
                      className="flex-1 min-w-0 p-2.5 sm:p-3.5 flex flex-col justify-between gap-1.5 sm:gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-slate-500 leading-tight">
                          <div className="flex items-center gap-1 min-w-0 truncate">
                            <span className="font-medium text-pink-700">{product.category}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                product.available
                                  ? 'text-emerald-700 font-medium'
                                  : 'text-rose-600 font-medium'
                              }
                            >
                              {product.available ? 'Tersedia' : 'Habis'}
                            </span>
                          </div>
                          {totalProductQty > qtyInCart && (
                            <span className="text-[10px] sm:text-[11px] font-medium text-pink-700 shrink-0 tabular-nums">
                              {totalProductQty} di keranjang
                            </span>
                          )}
                        </div>

                        <h3 className="font-display text-[13px] sm:text-base font-bold text-[#231521] leading-snug line-clamp-1 sm:line-clamp-2">
                          {product.name}
                        </h3>

                        {product.description && (
                          <p className="text-[11px] sm:text-xs text-slate-600 leading-snug line-clamp-1 sm:line-clamp-2">
                            {product.description}
                          </p>
                        )}

                        {/* Pemilih Variasi Menu (Ringkas Inline) */}
                        {variations.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            <span className="text-[10px] font-medium text-slate-500 mr-0.5">
                              Varian:
                            </span>
                            {variations.map((v) => {
                              const selected = activeVariation === v;
                              return (
                                <button
                                  key={v}
                                  type="button"
                                  disabled={!product.available}
                                  onClick={() =>
                                    setSelectedChoices((prev) => ({
                                      ...prev,
                                      [product.id]: {
                                        ...prev[product.id],
                                        variation: v,
                                      },
                                    }))
                                  }
                                  aria-pressed={selected}
                                  className={`px-1.5 py-0.5 rounded-md border text-[10px] sm:text-[11px] font-semibold text-left leading-tight max-w-full transition-colors ${
                                    selected
                                      ? 'bg-[#FDF2F8] border-pink-500 text-pink-700'
                                      : 'bg-white border-pink-100 text-slate-600 hover:border-pink-300'
                                  }`}
                                >
                                  {v}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Pemilih Pilihan Harga Jual (Ringkas Inline) */}
                        {priceOptions.length > 1 && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            <span className="text-[10px] font-medium text-slate-500 mr-0.5">
                              Harga:
                            </span>
                            {priceOptions.map((opt) => {
                              const selected = activeOption?.id === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  disabled={!product.available}
                                  onClick={() =>
                                    setSelectedChoices((prev) => ({
                                      ...prev,
                                      [product.id]: {
                                        ...prev[product.id],
                                        priceOptionId: opt.id,
                                      },
                                    }))
                                  }
                                  aria-pressed={selected}
                                  className={`px-1.5 py-0.5 rounded-md border text-[10px] sm:text-[11px] font-semibold text-left leading-tight max-w-full transition-colors ${
                                    selected
                                      ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] border-transparent text-white shadow-xs'
                                      : 'bg-white border-pink-200 text-slate-700 hover:bg-[#FDF2F8]'
                                  }`}
                                >
                                  {opt.label} · {formatRupiah(opt.price)}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="mt-auto flex items-center justify-between gap-2 pt-2 border-t border-pink-50">
                        <div className="min-w-0 flex items-baseline gap-1 flex-nowrap">
                          <span className="font-mono text-sm sm:text-base font-bold text-[#231521] tabular-nums whitespace-nowrap shrink-0">
                            {formatRupiah(activeOption.price)}
                          </span>
                          {priceOptions.length > 1 && (
                            <span className="text-[10px] sm:text-[11px] font-medium text-pink-700 truncate">
                              · {activeOption.label}
                            </span>
                          )}
                        </div>

                        {!product.available ? (
                          <button
                            type="button"
                            disabled
                            className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-400 text-[11px] font-semibold cursor-not-allowed whitespace-nowrap shrink-0"
                          >
                            Habis
                          </button>
                        ) : qtyInCart > 0 ? (
                          <div className="flex items-center rounded-lg border border-pink-300 bg-[#FDF2F8] shrink-0">
                            <button
                              type="button"
                              onClick={() => onUpdateCartQty(activeCartKey, qtyInCart - 1)}
                              aria-label={`Kurangi ${product.name}`}
                              className="w-7 h-7 flex items-center justify-center text-pink-700 hover:bg-pink-100 rounded-l-lg transition-colors"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-6 text-center text-xs font-mono font-bold text-pink-900 tabular-nums">
                              {qtyInCart}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateCartQty(activeCartKey, qtyInCart + 1)}
                              aria-label={`Tambah ${product.name}`}
                              className="w-7 h-7 flex items-center justify-center text-pink-700 hover:bg-pink-100 rounded-r-lg transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onAddToCart(product, {
                                priceOption: activeOption,
                                variation: activeVariation,
                              })
                            }
                            aria-label={`Tambah ${product.name} ke keranjang`}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 sm:px-3 rounded-lg bg-gradient-to-r from-[#FF1493] to-[#EC4899] hover:brightness-105 text-white text-[11px] sm:text-xs font-semibold shadow-xs shadow-pink-500/20 transition-all whitespace-nowrap shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Tambah</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-pink-100 bg-white/85 backdrop-blur-xs py-6 pb-24 lg:pb-6 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <p className="font-medium text-slate-700">
            © {new Date().getFullYear()} {settings.storeName}
            {settings.address.trim() ? ` · ${settings.address}` : ''}
          </p>
          <p className="text-pink-700 font-medium">{settings.tagline}</p>
        </div>
      </footer>

      {/* Tombol Menu Bulat Mengambang untuk HP & Tablet (Status Firebase/Sheet disembunyikan untuk Pelanggan) */}
      <DraggableFloatingDock
        ariaLabel="Menu mengambang etalase"
        menuTitle="Menu Etalase Kayyisa"
        storageKey="kayyisa_float_pos_storefront_v1"
        syncStatus={syncStatus}
        showSyncStatus={false}
        badgeCount={totalQty + unreadChatCount}
        isOpen={floatingMenuOpen}
        onToggleOpen={() => setFloatingMenuOpen((prev) => !prev)}
        onCloseMenu={() => setFloatingMenuOpen(false)}
        popoverHeight={350}
      >
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setFloatingMenuOpen(false);
              scrollToSection('katalog-menu');
            }}
            aria-label="Lihat katalog menu"
            className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold bg-[#FDF2F8]/80 text-slate-700 hover:bg-pink-100 hover:text-pink-700 transition-colors text-left"
          >
            <UtensilsCrossed className="w-4 h-4 text-pink-600 shrink-0" />
            <span className="truncate">Katalog Menu</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFloatingMenuOpen(false);
              onOpenChat();
            }}
            data-testid="dock-chat-btn"
            aria-label={`Chat Admin (${unreadChatCount} belum dibaca)`}
            className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold bg-[#FDF2F8]/80 text-pink-700 hover:bg-pink-100 transition-colors text-left"
          >
            <MessageCircle className="w-4 h-4 text-pink-600 shrink-0" />
            <span className="truncate">Chat Admin</span>
            {unreadChatCount > 0 && (
              <span className="ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#FF1493] text-white tabular-nums">
                {unreadChatCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setFloatingMenuOpen(false);
              onOpenMyOrders();
            }}
            data-testid="dock-my-orders-btn"
            aria-label={`Buka Pesanan Saya (${myOrdersCount})`}
            className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold bg-[#FDF2F8]/80 text-pink-700 hover:bg-pink-100 transition-colors text-left"
          >
            <ClipboardList className="w-4 h-4 text-pink-600 shrink-0" />
            <span className="truncate">
              Pesanan Saya{myOrdersCount > 0 ? ` (${myOrdersCount})` : ''}
            </span>
          </button>

          {rewardStatus.monthKey && rewardStatus.winners.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setFloatingMenuOpen(false);
                scrollToSection('monthly-winners-section');
              }}
              aria-label="Lihat peringkat pemenang reward"
              className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold bg-[#FDF2F8]/80 text-slate-700 hover:bg-pink-100 hover:text-pink-700 transition-colors text-left"
            >
              <Award className="w-4 h-4 text-pink-600 shrink-0" />
              <span className="truncate">Juara Reward</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setFloatingMenuOpen(false);
              onOpenCart();
            }}
            aria-label={`Keranjang belanja ${totalQty} item`}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-bold transition-all text-left ${
              totalQty > 0
                ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white shadow-xs shadow-pink-500/25'
                : 'bg-[#FDF2F8] text-pink-700 hover:bg-pink-100'
            }`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span className="truncate font-mono tabular-nums">
              {totalQty > 0 ? `${totalQty} · ${formatRupiah(subtotal)}` : 'Keranjang (0)'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFloatingMenuOpen(false);
              handleAccountAction();
            }}
            aria-label={
              loggedInCustomer
                ? 'Akun saya'
                : isAdminLoggedIn
                ? 'Panel Admin'
                : 'Login'
            }
            className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold bg-[#FDF2F8] text-pink-700 hover:bg-pink-100 transition-colors text-left"
          >
            {isAdminLoggedIn ? (
              <Lock className="w-4 h-4 shrink-0" />
            ) : (
              <User className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">
              {loggedInCustomer ? 'Akun Saya' : isAdminLoggedIn ? 'Panel Admin' : 'Login'}
            </span>
          </button>

          {onToggleFullscreen && !isFullscreen && (
            <button
              type="button"
              onClick={() => {
                setFloatingMenuOpen(false);
                onToggleFullscreen();
              }}
              aria-label="Masuk layar penuh"
              className="col-span-2 flex items-center justify-center gap-2 px-3 py-2 rounded-2xl text-xs font-semibold bg-white border border-pink-200 text-pink-700 hover:bg-[#FDF2F8] transition-colors"
            >
              <Maximize2 className="w-4 h-4 shrink-0" />
              <span>Masuk Layar Penuh</span>
            </button>
          )}
        </div>
      </DraggableFloatingDock>

      {/* Floating Cart Bar Khusus Desktop */}
      {totalQty > 0 && (
        <div className="hidden lg:flex fixed bottom-5 right-6 z-40 justify-end pointer-events-none">
          <button
            type="button"
            onClick={onOpenCart}
            className="pointer-events-auto flex items-center gap-4 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white shadow-xl shadow-pink-500/30 hover:brightness-105 transition-all"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="w-5 h-5" />
              <span className="text-sm font-semibold tabular-nums">
                {totalQty} Item di Keranjang
              </span>
            </div>
            <div className="flex items-center gap-2 border-l border-white/30 pl-4">
              <span className="font-mono font-bold text-sm tabular-nums">
                {formatRupiah(subtotal)}
              </span>
              <span className="text-xs font-semibold underline underline-offset-2">
                Checkout
              </span>
            </div>
          </button>
        </div>
      )}

      {/* Modal Pratinjau Gambar Penuh Produk */}
      {previewProduct && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-6"
          onClick={() => setPreviewProduct(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Pratinjau gambar ${previewProduct.name}`}
            data-testid="product-image-preview-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl bg-white border border-pink-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            <div className="px-4 sm:px-5 py-3 border-b border-pink-100 flex items-center justify-between gap-3 bg-[#FDF2F8]/80 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-pink-700">
                  {previewProduct.category} · {previewProduct.available ? 'Tersedia' : 'Habis'}
                </p>
                <h3 className="font-display text-sm sm:text-base font-extrabold text-[#231521] truncate">
                  {previewProduct.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                aria-label="Tutup pratinjau gambar produk"
                data-testid="close-product-image-preview"
                className="w-9 h-9 rounded-xl border border-pink-200 bg-white flex items-center justify-center text-slate-600 hover:bg-pink-50 hover:text-pink-700 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-950/95 flex items-center justify-center p-3 sm:p-5 overflow-hidden flex-1 min-h-[240px]">
              {previewProduct.imageUrl ? (
                <img
                  src={previewProduct.imageUrl}
                  alt={previewProduct.name}
                  referrerPolicy="no-referrer"
                  className="max-h-[68vh] w-auto max-w-full object-contain rounded-2xl shadow-lg"
                />
              ) : (
                <div className="w-full max-w-sm aspect-[4/3] rounded-2xl overflow-hidden bg-white shadow-lg">
                  <ProductArtwork
                    artworkId={previewProduct.artworkId}
                    name={previewProduct.name}
                    category={previewProduct.category}
                  />
                </div>
              )}
            </div>

            <div className="px-4 sm:px-5 py-3.5 bg-white border-t border-pink-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
              <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                {previewProduct.description || 'Menu pilihan Kedai Jajanan Kayyisa'}
              </p>
              <span className="font-mono text-sm sm:text-base font-bold text-[#FF1493] tabular-nums shrink-0">
                {formatRupiah(getProductPriceOptions(previewProduct)[0].price)}
              </span>
            </div>
          </div>
        </div>
      )}
      {/* Modal Pratinjau Poster Pengumuman Penuh */}
      {previewAnnouncement && previewAnnouncement.imageUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-6"
          onClick={() => setPreviewAnnouncement(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Pratinjau poster ${previewAnnouncement.title}`}
            data-testid="announcement-poster-preview-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl bg-white border border-pink-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            <div className="px-4 sm:px-5 py-3 border-b border-pink-100 flex items-center justify-between gap-3 bg-[#FDF2F8]/80 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-pink-700">
                  {previewAnnouncement.category} · {formatDateTime(previewAnnouncement.updatedAt || previewAnnouncement.createdAt)}
                </p>
                <h3 className="font-display text-sm sm:text-base font-extrabold text-[#231521] truncate">
                  {previewAnnouncement.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAnnouncement(null)}
                aria-label="Tutup pratinjau poster pengumuman"
                data-testid="close-announcement-poster-preview"
                className="w-9 h-9 rounded-xl border border-pink-200 bg-white flex items-center justify-center text-slate-600 hover:bg-pink-50 hover:text-pink-700 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-950/95 flex items-center justify-center p-3 sm:p-5 overflow-hidden flex-1 min-h-[240px]">
              <img
                src={previewAnnouncement.imageUrl}
                alt={`Poster ${previewAnnouncement.title}`}
                referrerPolicy="no-referrer"
                className="max-h-[68vh] w-auto max-w-full object-contain rounded-2xl shadow-lg"
              />
            </div>

            <div className="px-4 sm:px-5 py-3.5 bg-white border-t border-pink-100 shrink-0">
              <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed max-h-28 overflow-y-auto">
                {previewAnnouncement.message}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
