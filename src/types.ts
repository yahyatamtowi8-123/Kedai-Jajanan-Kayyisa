export type ProductCategory = 'Makanan' | 'Minuman';

export type OrderStatus =
  | 'Menunggu Konfirmasi'
  | 'Diproses'
  | 'Selesai'
  | 'Dibatalkan';

export type OrderType = 'Ambil di Tempat' | 'Antar ke Alamat';

export type PaymentMethod = 'Tunai' | 'Transfer' | 'QRIS';

export type OrderSource = 'Online' | 'Kasir';

export type PeriodFilter = 'today' | 'month' | 'all' | 'custom';

export type ArtworkId =
  | 'cireng'
  | 'pisang_nugget'
  | 'kopi_susu'
  | 'strawberry_fizz'
  | 'default_snack';

export interface ProductPriceOption {
  id: string;
  label: string; // Contoh: Reguler, Jumbo, Porsi Kecil, Paket Hemat
  costPrice: number; // Modal / HPP (Rp)
  price: number; // Harga Jual (Rp)
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  description: string;
  price: number; // Harga Jual utama / terendah (Rp)
  costPrice: number; // Harga Modal / HPP utama (Rp)
  priceOptions?: ProductPriceOption[];
  variations?: string[];
  available: boolean;
  imageUrl?: string;
  artworkId?: ArtworkId;
  createdAt: string;
  updatedAt?: string;
}

export interface CartItem {
  cartKey?: string;
  product: Product;
  quantity: number;
  selectedPriceOption?: ProductPriceOption;
  selectedVariation?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  category: ProductCategory;
  quantity: number;
  price: number; // Harga Jual per item saat transaksi
  costPrice: number; // HPP per item saat transaksi
  priceOptionLabel?: string;
  variation?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId?: string;
  customerUid?: string;
  customerName: string;
  customerWhatsapp: string;
  orderType: OrderType;
  deliveryAddress: string;
  paymentMethod: PaymentMethod;
  paymentProofUrl?: string;
  paymentProofUploadedAt?: string;
  notes: string;
  items: OrderItem[];
  totalAmount: number;
  totalCost: number;
  status: OrderStatus;
  readyForPickupAt?: string;
  source: OrderSource;
  createdAt: string;
  updatedAt?: string;
}

export interface Expense {
  id: string;
  title: string;
  category: string;
  amount: number;
  date: string; // YYYY-MM-DD
  notes?: string;
  updatedAt?: string;
}

export interface RewardPrize {
  rank: number;
  title: string;
  options?: string[];
}

export interface RewardSettings {
  enabled: boolean;
  winnerCount: number; // Misalnya 3, 5, dst.
  prizes: RewardPrize[];
  autoAnnounceEndOfMonth: boolean;
  announcedMonthKey: string; // YYYY-MM yang sedang diumumkan di etalase
}

export interface RewardClaim {
  id: string;
  monthKey: string;
  rank: number;
  customerId: string;
  customerUid?: string;
  customerName: string;
  customerPhone: string;
  prizeTitle: string;
  voucherCode: string;
  claimedAt: string;
}

export interface MonthlyWinner {
  rank: number;
  customerKey: string;
  name: string;
  whatsapp: string;
  orderCount: number;
  totalSpent: number;
  prizeTitle: string;
  monthKey: string;
}

export interface CustomerAccount {
  id: string;
  uid?: string;
  username: string;
  name: string;
  address: string;
  phone: string;
  password: string;
  avatarUrl?: string;
  createdAt: string;
  updatedAt?: string;
}

export type AnnouncementCategory =
  | 'Informasi'
  | 'Kebijakan Baru'
  | 'Promo & Jadwal'
  | 'Penting';

export interface StoreAnnouncement {
  id: string;
  title: string;
  message: string;
  category: AnnouncementCategory;
  imageUrl?: string;
  enabled: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface OrderGuideState {
  firstSeenAt: string;
  dismissedAt?: string;
}

export interface SpreadsheetSyncConfig {
  appsScriptUrl: string;
  spreadsheetUrl: string;
  autoSync: boolean;
  lastSyncedAt?: string;
}

export interface SyncedNotificationTone {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  updatedAt: string;
}

export type NotificationDefaultToneMode = 'default_mp3' | 'gojek_synth';

export interface OrderNotificationSettings {
  orderToneEnabled: boolean;
  customerOrderToneEnabled: boolean;
  chatToneEnabled: boolean;
  toneVolume: number; // 0.25 - 1.0
  defaultToneMode: NotificationDefaultToneMode;
}

export type ChatSenderRole = 'customer' | 'admin';
export type ChatMessageType = 'text' | 'voice';

export interface ChatThread {
  id: string;
  participantType: 'customer' | 'guest';
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  lastMessageText: string;
  lastMessageSender?: ChatSenderRole;
  lastMessageAt: string;
  unreadForAdmin: number;
  unreadForCustomer: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  senderRole: ChatSenderRole;
  senderName: string;
  senderId?: string;
  messageType?: ChatMessageType;
  text: string;
  audioDataUrl?: string;
  audioMimeType?: string;
  audioDurationSec?: number;
  createdAt: string;
  updatedAt?: string;
  isEdited?: boolean;
  editedAt?: string;
}

export interface SurveySettings {
  enabled: boolean;
  title: string;
  description: string;
  updatedAt?: string;
}

export interface CustomerSurvey {
  id: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  rating: number; // 1 - 5
  comment: string;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  address: string;
  whatsappNumber: string; // Format 628...
  customLogoUrl: string; // base64 data URL atau URL eksternal, kosong = logo default
  qrisImageUrl?: string; // base64 data URL atau URL eksternal kode QRIS toko
  waOpeningTemplate: string;
  waClosingTemplate: string;
  waAdminOpeningTemplate?: string;
  waAdminClosingTemplate?: string;
  customNotificationTone?: SyncedNotificationTone;
  notificationSettings?: OrderNotificationSettings;
  rewardSettings?: RewardSettings;
  surveySettings?: SurveySettings;
  spreadsheetConfig?: SpreadsheetSyncConfig;
  announcements?: StoreAnnouncement[];
  updatedAt?: string;
}

export interface AdminCredentials {
  username: string;
  password: string;
}

export interface StoreBackupData {
  version: number;
  exportedAt: string;
  products: Product[];
  orders: Order[];
  expenses: Expense[];
  settings: StoreSettings;
  credentials: AdminCredentials;
  customers?: CustomerAccount[];
  rewardClaims?: RewardClaim[];
}

export interface CheckoutFormValues {
  customerName: string;
  customerWhatsapp: string;
  orderType: OrderType;
  deliveryAddress: string;
  paymentMethod: PaymentMethod;
  paymentProofUrl?: string;
  paymentProofUploadedAt?: string;
  notes: string;
}
