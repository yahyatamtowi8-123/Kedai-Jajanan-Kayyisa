import type {
  AdminCredentials,
  CustomerAccount,
  Expense,
  Order,
  OrderNotificationSettings,
  Product,
  RewardSettings,
  SpreadsheetSyncConfig,
  StoreSettings,
  SurveySettings,
} from '../types';

export const DEFAULT_SURVEY_SETTINGS: SurveySettings = {
  enabled: false,
  title: 'Survei Kepuasan Pelanggan',
  description:
    'Bantu kami menjadi lebih baik dengan membagikan penilaian dan masukan pengalaman belanjamu di Kedai Jajanan Kayyisa.',
};

export const DEFAULT_REWARD_SETTINGS: RewardSettings = {
  enabled: true,
  winnerCount: 3,
  prizes: [
    { rank: 1, title: 'Hadiah Juara 1' },
    { rank: 2, title: 'Hadiah Juara 2' },
    { rank: 3, title: 'Hadiah Juara 3' },
  ],
  autoAnnounceEndOfMonth: true,
  announcedMonthKey: '',
};

export const DEFAULT_ORDER_NOTIFICATION_SETTINGS: OrderNotificationSettings = {
  orderToneEnabled: true,
  customerOrderToneEnabled: true,
  chatToneEnabled: true,
  toneVolume: 1,
  defaultToneMode: 'default_mp3',
};

function readViteEnvVar(key: string): string {
  try {
    const metaEnv = (
      import.meta as unknown as { env?: Record<string, string | undefined> }
    ).env;
    return String(metaEnv?.[key] ?? '').trim();
  } catch {
    return '';
  }
}

export const DEFAULT_APPS_SCRIPT_URL = readViteEnvVar('VITE_APPS_SCRIPT_URL');
export const DEFAULT_SPREADSHEET_URL = readViteEnvVar('VITE_SPREADSHEET_URL');

export const DEFAULT_SPREADSHEET_CONFIG: SpreadsheetSyncConfig = {
  appsScriptUrl: DEFAULT_APPS_SCRIPT_URL,
  spreadsheetUrl: DEFAULT_SPREADSHEET_URL,
  autoSync: true,
  lastSyncedAt: '',
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'Kedai Jajanan Kayyisa',
  tagline: 'Jajanan Kekinian, Gurih, Manis & Bikin Happy Setiap Hari!',
  address: '',
  whatsappNumber: '',
  customLogoUrl: '',
  qrisImageUrl: '',
  waOpeningTemplate: 'Halo *Kedai Jajanan Kayyisa*! Saya ingin pesan jajanan berikut:',
  waClosingTemplate: 'Terima kasih banyak! Mohon konfirmasi total dan estimasi siapnya ya.',
  waAdminOpeningTemplate:
    'Halo Kak *{customerName}*, kabar baik dari *{storeName}*! Pesanan Anda *{orderNumber}* sudah selesai disiapkan dan *{deliveryStatusText}*.',
  waAdminClosingTemplate:
    'Terima kasih sudah berbelanja di *Kedai Jajanan Kayyisa*! Kabari kami jika ada catatan tambahan ya.',
  notificationSettings: DEFAULT_ORDER_NOTIFICATION_SETTINGS,
  rewardSettings: DEFAULT_REWARD_SETTINGS,
  surveySettings: DEFAULT_SURVEY_SETTINGS,
  spreadsheetConfig: DEFAULT_SPREADSHEET_CONFIG,
  announcements: [],
};

export const DEFAULT_ADMIN_CREDENTIALS: AdminCredentials = {
  username: 'admin',
  password: 'kayyisa123',
};

// Semua data default aplikasi dikosongkan agar siap diisi manual oleh admin & pelanggan
export const INITIAL_CUSTOMERS: CustomerAccount[] = [];

export const INITIAL_PRODUCTS: Product[] = [];

export function createInitialOrders(): Order[] {
  return [];
}

export function createInitialExpenses(): Expense[] {
  return [];
}
