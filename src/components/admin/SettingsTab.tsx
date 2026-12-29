import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  Bell,
  BellRing,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Gift,
  Globe,
  KeyRound,
  LogIn,
  LogOut,
  MessageSquareHeart,
  Music2,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Smartphone,
  Star,
  Store,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEFAULT_APPS_SCRIPT_URL,
  DEFAULT_ORDER_NOTIFICATION_SETTINGS,
  DEFAULT_REWARD_SETTINGS,
  DEFAULT_SPREADSHEET_CONFIG,
  DEFAULT_SPREADSHEET_URL,
  DEFAULT_SURVEY_SETTINGS,
} from '../../data/seed';
import type {
  AdminCredentials,
  CustomerAccount,
  CustomerSurvey,
  Expense,
  Order,
  OrderNotificationSettings,
  Product,
  RewardClaim,
  RewardSettings,
  SpreadsheetSyncConfig,
  StoreBackupData,
  StoreSettings,
  SurveySettings,
} from '../../types';
import {
  GOOGLE_APPS_SCRIPT_CODE,
  verifyAppsScriptConnection,
} from '../../utils/appsScriptSync';
import {
  calculateMonthlyWinners,
  formatMonthLabel,
  getActiveAnnouncedMonthKey,
  getCurrentMonthKey,
  getNextMonotonicTimestamp,
  isValidAppsScriptUrl,
  isValidSpreadsheetUrl,
  syncRewardPrizesCount,
  validateBackupPayload,
} from '../../utils/business';
import {
  clearCustomNotificationTone,
  DEFAULT_NOTIFICATION_TONE_NAME,
  formatAudioFileSize,
  getCustomNotificationToneMeta,
  getDeviceNotificationPermission,
  isDeviceNotificationEnabled,
  normalizeOrderNotificationSettings,
  requestDeviceNotificationPermission,
  saveCustomNotificationTone,
  setDeviceNotificationEnabled,
  type CustomNotificationToneMeta,
  type DeviceNotificationPermissionState,
} from '../../utils/deviceNotifications';
import { formatDateTime, formatRupiah, normalizeWhatsAppNumber, toLocalDateKey } from '../../utils/format';
import {
  MAX_QRIS_IMAGE_LENGTH,
  compressPosterImageFileToDataUrl,
  isValidQrisImageUrl,
} from '../../utils/image';
import { buildNetlifyEnvConfig } from '../../utils/syncStatus';
import {
  isNotificationSoundMuted,
  playChatNotificationSound,
  playCustomerOrderNotificationSound,
  playOrderNotificationSound,
  setNotificationSoundMuted,
} from '../../utils/voice';
import { BrandLogo } from '../BrandLogo';
import { GoogleSheetsPanel } from './GoogleSheetsPanel';

type SettingsSubTab =
  | 'store'
  | 'notifications'
  | 'reward'
  | 'survey'
  | 'cloud'
  | 'account';

interface SettingsTabProps {
  settings: StoreSettings;
  credentials: AdminCredentials;
  products: Product[];
  orders: Order[];
  expenses: Expense[];
  customers: CustomerAccount[];
  rewardClaims: RewardClaim[];
  surveys?: CustomerSurvey[];
  onDeleteSurvey?: (surveyId: string) => void;
  firebaseUser: User | null;
  isFirebaseAdmin: boolean;
  onFirebaseSignIn: () => Promise<void>;
  onFirebaseSignOut: () => Promise<void>;
  onPushAllToFirebase: () => Promise<void>;
  onSyncToSpreadsheet: (
    config: SpreadsheetSyncConfig
  ) => Promise<{ ok: boolean; message: string }>;
  onPullFromSpreadsheet: (
    appsScriptUrl: string
  ) => Promise<{ ok: boolean; message: string }>;
  onSaveSettings: (next: StoreSettings) => void;
  onSaveCredentials: (next: AdminCredentials) => void;
  onRestoreBackup: (data: StoreBackupData) => void;
  onResetDefaultData: () => void;
  onImportProductsFromSheet?: (importedProducts: Product[]) => void;
}

const SUB_TABS: Array<{
  id: SettingsSubTab;
  label: string;
  shortLabel: string;
  icon: typeof Store;
}> = [
  { id: 'store', label: 'Toko & QRIS', shortLabel: 'Toko', icon: Store },
  { id: 'notifications', label: 'Notifikasi & Nada', shortLabel: 'Nada', icon: BellRing },
  { id: 'reward', label: 'Reward Pelanggan', shortLabel: 'Reward', icon: Gift },
  { id: 'survey', label: 'Survei Pelanggan', shortLabel: 'Survei', icon: MessageSquareHeart },
  { id: 'cloud', label: 'Cloud & Spreadsheet', shortLabel: 'Cloud', icon: Database },
  { id: 'account', label: 'Akun & Backup', shortLabel: 'Akun', icon: KeyRound },
];

export function SettingsTab({
  settings,
  credentials,
  products,
  orders,
  expenses,
  customers,
  rewardClaims,
  surveys = [],
  onDeleteSurvey,
  firebaseUser,
  isFirebaseAdmin,
  onFirebaseSignIn,
  onFirebaseSignOut,
  onPushAllToFirebase,
  onSyncToSpreadsheet,
  onPullFromSpreadsheet,
  onSaveSettings,
  onSaveCredentials,
  onRestoreBackup,
  onResetDefaultData,
  onImportProductsFromSheet,
}: SettingsTabProps) {
  const [subTab, setSubTab] = useState<SettingsSubTab>('store');
  const [storeForm, setStoreForm] = useState<StoreSettings>(settings);
  const [rewardForm, setRewardForm] = useState<RewardSettings>(() => ({
    ...DEFAULT_REWARD_SETTINGS,
    ...(settings.rewardSettings || {}),
  }));
  const [surveyForm, setSurveyForm] = useState<SurveySettings>(() => ({
    ...DEFAULT_SURVEY_SETTINGS,
    ...(settings.surveySettings || {}),
  }));
  const [qrisUploading, setQrisUploading] = useState(false);
  const [sheetForm, setSheetForm] = useState<SpreadsheetSyncConfig>(() => ({
    ...DEFAULT_SPREADSHEET_CONFIG,
    ...(settings.spreadsheetConfig || {}),
  }));
  const [authForm, setAuthForm] = useState<AdminCredentials>(credentials);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [showScriptCode, setShowScriptCode] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [prizeOptionDrafts, setPrizeOptionDrafts] = useState<Record<number, string>>({});

  const [notifPermission, setNotifPermission] = useState<DeviceNotificationPermissionState>(() =>
    getDeviceNotificationPermission()
  );
  const [deviceNotifEnabled, setDeviceNotifEnabled] = useState<boolean>(() =>
    isDeviceNotificationEnabled()
  );
  const [notifSoundMuted, setNotifSoundMuted] = useState<boolean>(() =>
    isNotificationSoundMuted()
  );
  const [customToneMeta, setCustomToneMeta] = useState<CustomNotificationToneMeta | null>(() => {
    const cloudTone = settings.customNotificationTone;
    if (cloudTone?.dataUrl) {
      return {
        fileName: cloudTone.fileName || 'nada-custom',
        mimeType: cloudTone.mimeType || 'audio/mpeg',
        sizeBytes: cloudTone.sizeBytes || 0,
        updatedAt: cloudTone.updatedAt,
      };
    }
    return getCustomNotificationToneMeta();
  });
  const [notifSettingsForm, setNotifSettingsForm] = useState<OrderNotificationSettings>(() =>
    normalizeOrderNotificationSettings(settings.notificationSettings)
  );
  const [notifBusy, setNotifBusy] = useState(false);

  const isStoreDirtyRef = useRef(false);
  const isRewardDirtyRef = useRef(false);
  const isSurveyDirtyRef = useRef(false);
  const isSheetDirtyRef = useRef(false);
  const isNotifDirtyRef = useRef(false);

  // Sinkronkan hanya bagian form yang sedang tidak diedit agar ketikan admin tidak terhapus oleh sinkronisasi latar belakang
  useEffect(() => {
    if (!isStoreDirtyRef.current) {
      setStoreForm(settings);
    }
    if (!isRewardDirtyRef.current) {
      setRewardForm({
        ...DEFAULT_REWARD_SETTINGS,
        ...(settings.rewardSettings || {}),
      });
    }
    if (!isSurveyDirtyRef.current) {
      setSurveyForm({
        ...DEFAULT_SURVEY_SETTINGS,
        ...(settings.surveySettings || {}),
      });
    }
    if (!isSheetDirtyRef.current) {
      setSheetForm({
        ...DEFAULT_SPREADSHEET_CONFIG,
        ...(settings.spreadsheetConfig || {}),
      });
    }
    if (!isNotifDirtyRef.current) {
      setNotifSettingsForm(
        normalizeOrderNotificationSettings(settings.notificationSettings)
      );
    }
  }, [settings]);

  useEffect(() => {
    const cloudTone = settings.customNotificationTone;
    if (cloudTone?.dataUrl) {
      setCustomToneMeta({
        fileName: cloudTone.fileName || 'nada-custom',
        mimeType: cloudTone.mimeType || 'audio/mpeg',
        sizeBytes: cloudTone.sizeBytes || 0,
        updatedAt: cloudTone.updatedAt,
      });
    } else if (cloudTone && !cloudTone.dataUrl && cloudTone.updatedAt) {
      setCustomToneMeta(null);
    } else {
      setCustomToneMeta(getCustomNotificationToneMeta());
    }
  }, [settings.customNotificationTone]);

  useEffect(() => {
    setAuthForm(credentials);
  }, [credentials]);

  const currentMonthKey = getCurrentMonthKey();
  const activeMonthKey = useMemo(
    () => getActiveAnnouncedMonthKey(rewardForm) || currentMonthKey,
    [rewardForm, currentMonthKey]
  );
  const previewWinners = useMemo(
    () => calculateMonthlyWinners(orders, activeMonthKey, rewardForm),
    [orders, activeMonthKey, rewardForm]
  );

  const showSuccess = (text: string) => {
    setFeedback({ type: 'ok', text });
  };

  const resolveOtherSlices = () => ({
    rewardSettings: isRewardDirtyRef.current
      ? rewardForm
      : settings.rewardSettings || rewardForm,
    surveySettings: isSurveyDirtyRef.current
      ? surveyForm
      : settings.surveySettings || surveyForm,
    spreadsheetConfig: isSheetDirtyRef.current
      ? sheetForm
      : settings.spreadsheetConfig || sheetForm,
    announcements: settings.announcements || [],
    customNotificationTone: settings.customNotificationTone,
    notificationSettings: isNotifDirtyRef.current
      ? normalizeOrderNotificationSettings(notifSettingsForm)
      : normalizeOrderNotificationSettings(
          settings.notificationSettings || DEFAULT_ORDER_NOTIFICATION_SETTINGS
        ),
  });

  const handleConnectDeviceNotification = async () => {
    setNotifBusy(true);
    try {
      const res = await requestDeviceNotificationPermission();
      setNotifPermission(res.permission);
      setDeviceNotifEnabled(res.enabled);
      setFeedback({
        type: res.enabled ? 'ok' : 'err',
        text: res.message,
      });
    } finally {
      setNotifBusy(false);
    }
  };

  const handleToggleDeviceNotif = () => {
    const next = !deviceNotifEnabled;
    setDeviceNotificationEnabled(next);
    setDeviceNotifEnabled(next);
    showSuccess(
      next
        ? 'Popup notifikasi device diaktifkan.'
        : 'Popup notifikasi device dijeda sementara.'
    );
  };

  const handleToggleSoundMute = () => {
    const nextMuted = !notifSoundMuted;
    setNotificationSoundMuted(nextMuted);
    setNotifSoundMuted(nextMuted);
    showSuccess(
      nextMuted
        ? 'Suara notifikasi di perangkat ini dibisukan sementara.'
        : 'Suara notifikasi diaktifkan kembali.'
    );
  };

  const handleTestNotificationTone = () => {
    playOrderNotificationSound({
      force: true,
      orderCount: 1,
      latestOrderNumber: 'TEST-01',
      notificationSettings: notifSettingsForm,
    });
    showSuccess('Memutar pratinjau nada notifikasi pesanan...');
  };

  const handleTestChatTone = () => {
    playChatNotificationSound({
      force: true,
      threadId: 'preview-test',
      notificationSettings: notifSettingsForm,
    });
    showSuccess('Memutar pratinjau nada notifikasi chat...');
  };

  const handleTestCustomerConfirmedTone = () => {
    playCustomerOrderNotificationSound('confirmed', {
      force: true,
      orderNumber: 'TEST-01',
      notificationSettings: notifSettingsForm,
    });
    showSuccess('Memutar suara notifikasi: "Pesananmu sedang diproses, mohon menunggu ya"');
  };

  const handleTestCustomerPickupReadyTone = () => {
    playCustomerOrderNotificationSound('pickup_ready', {
      force: true,
      orderNumber: 'TEST-01',
      notificationSettings: notifSettingsForm,
    });
    showSuccess('Memutar suara notifikasi: "Pesanan kamu sudah bisa dijemput, nih. Kami tunggu ya."');
  };

  const handleTestCustomerTone = () => {
    playCustomerOrderNotificationSound('completed', {
      force: true,
      orderNumber: 'TEST-01',
      notificationSettings: notifSettingsForm,
    });
    showSuccess('Memutar pratinjau nada notifikasi pesanan selesai...');
  };

  const handleSaveNotificationSettings = () => {
    isNotifDirtyRef.current = false;
    const normalized = normalizeOrderNotificationSettings(notifSettingsForm);
    setNotifSettingsForm(normalized);
    const nextSettings: StoreSettings = {
      ...resolveStoreSlice(),
      ...resolveOtherSlices(),
      notificationSettings: normalized,
      updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
    };
    setStoreForm(nextSettings);
    onSaveSettings(nextSettings);
    showSuccess('Pengaturan nada notifikasi pesanan & chat berhasil disimpan permanen.');
  };

  const handleUploadCustomTone = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setNotifBusy(true);
    try {
      const res = await saveCustomNotificationTone(file);
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error });
        return;
      }

      setCustomToneMeta(res.meta);

      if (res.syncedTone) {
        const nextSettings: StoreSettings = {
          ...resolveStoreSlice(),
          ...resolveOtherSlices(),
          customNotificationTone: res.syncedTone,
          updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
        };
        setStoreForm(nextSettings);
        onSaveSettings(nextSettings);
        showSuccess(
          res.compactedForCloud
            ? `Nada "${res.meta.fileName}" berhasil dipasang & dioptimalkan agar otomatis tersinkron ke semua perangkat!`
            : `Nada "${res.meta.fileName}" berhasil dipasang & otomatis diterapkan di semua perangkat!`
        );
      } else {
        showSuccess(
          `Nada "${res.meta.fileName}" aktif di perangkat ini. Gunakan audio berdurasi pendek (< 5 detik / < 300 KB) agar dapat tersinkron otomatis ke perangkat lain.`
        );
      }
    } finally {
      setNotifBusy(false);
    }
  };

  const handleResetCustomTone = async () => {
    setNotifBusy(true);
    try {
      await clearCustomNotificationTone();
      setCustomToneMeta(null);
      isNotifDirtyRef.current = false;
      const nextNotif = normalizeOrderNotificationSettings({
        ...notifSettingsForm,
        defaultToneMode: 'default_mp3',
      });
      setNotifSettingsForm(nextNotif);
      const resetMarker = {
        fileName: '',
        mimeType: 'audio/mpeg',
        sizeBytes: 0,
        dataUrl: '',
        updatedAt: new Date().toISOString(),
      };
      const nextSettings: StoreSettings = {
        ...resolveStoreSlice(),
        ...resolveOtherSlices(),
        customNotificationTone: resetMarker,
        notificationSettings: nextNotif,
        updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
      };
      setStoreForm(nextSettings);
      onSaveSettings(nextSettings);
      showSuccess(
        `Nada notifikasi dikembalikan ke default aplikasi (${DEFAULT_NOTIFICATION_TONE_NAME}) di semua perangkat.`
      );
    } finally {
      setNotifBusy(false);
    }
  };

  const handleLogoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        let finalUrl = rawDataUrl;
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          finalUrl = canvas.toDataURL('image/jpeg', 0.86);
        }
        isStoreDirtyRef.current = false;
        const next: StoreSettings = {
          ...storeForm,
          customLogoUrl: finalUrl,
          ...resolveOtherSlices(),
          updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
        };
        setStoreForm(next);
        onSaveSettings(next);
        showSuccess('Logo kustom berhasil diunggah dan tersimpan permanen.');
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = () => {
    isStoreDirtyRef.current = false;
    const next: StoreSettings = {
      ...storeForm,
      customLogoUrl: '',
      ...resolveOtherSlices(),
      updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
    };
    setStoreForm(next);
    onSaveSettings(next);
    showSuccess('Logo dikembalikan ke logo default Kedai Jajanan Kayyisa.');
  };

  const handleQrisFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setQrisUploading(true);
    try {
      const compressed = await compressPosterImageFileToDataUrl(file, MAX_QRIS_IMAGE_LENGTH);
      isStoreDirtyRef.current = false;
      const next: StoreSettings = {
        ...storeForm,
        qrisImageUrl: compressed,
        ...resolveOtherSlices(),
        updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
      };
      setStoreForm(next);
      onSaveSettings(next);
      showSuccess('Kode QRIS toko berhasil diunggah dan langsung tersedia untuk pelanggan.');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses gambar kode QRIS.',
      });
    } finally {
      setQrisUploading(false);
    }
  };

  const handleClearQris = () => {
    isStoreDirtyRef.current = false;
    const next: StoreSettings = {
      ...storeForm,
      qrisImageUrl: '',
      ...resolveOtherSlices(),
      updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
    };
    setStoreForm(next);
    onSaveSettings(next);
    showSuccess('Kode QRIS toko berhasil dihapus.');
  };

  const handleSaveSurveySettings = (overrideEnabled?: boolean) => {
    isSurveyDirtyRef.current = false;
    const nextSurvey: SurveySettings = {
      enabled: overrideEnabled !== undefined ? overrideEnabled : Boolean(surveyForm.enabled),
      title: (surveyForm.title.trim() || 'Survei Kepuasan Pelanggan').slice(0, 100),
      description: surveyForm.description.trim().slice(0, 300),
      updatedAt: new Date().toISOString(),
    };
    setSurveyForm(nextSurvey);
    const nextSettings: StoreSettings = {
      ...storeForm,
      ...resolveOtherSlices(),
      surveySettings: nextSurvey,
      updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
    };
    setStoreForm(nextSettings);
    onSaveSettings(nextSettings);
    showSuccess(
      nextSurvey.enabled
        ? 'Survei kepuasan pelanggan diaktifkan dan kini tampil di halaman etalase.'
        : 'Survei kepuasan pelanggan disembunyikan dari halaman etalase.'
    );
  };

  const handleSaveStoreSubmit = (e: FormEvent) => {
    e.preventDefault();
    isStoreDirtyRef.current = false;
    const cleaned: StoreSettings = {
      ...storeForm,
      storeName: (storeForm.storeName.trim() || 'Kedai Jajanan Kayyisa').slice(0, 100),
      tagline: storeForm.tagline.trim().slice(0, 200),
      address: storeForm.address.trim().slice(0, 250),
      whatsappNumber: normalizeWhatsAppNumber(storeForm.whatsappNumber).slice(0, 20),
      customLogoUrl: storeForm.customLogoUrl.trim().slice(0, 150000),
      qrisImageUrl: (storeForm.qrisImageUrl || '').trim().slice(0, MAX_QRIS_IMAGE_LENGTH),
      waOpeningTemplate: storeForm.waOpeningTemplate.trim().slice(0, 300),
      waClosingTemplate: storeForm.waClosingTemplate.trim().slice(0, 300),
      waAdminOpeningTemplate: (storeForm.waAdminOpeningTemplate || '').trim().slice(0, 300),
      waAdminClosingTemplate: (storeForm.waAdminClosingTemplate || '').trim().slice(0, 300),
      ...resolveOtherSlices(),
      updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
    };
    setStoreForm(cleaned);
    onSaveSettings(cleaned);
    showSuccess('Identitas toko, logo, QRIS, dan template WhatsApp berhasil disimpan permanen.');
  };

  const handleWinnerCountChange = (count: number) => {
    isRewardDirtyRef.current = true;
    const safeCount = Math.max(1, Math.min(20, count));
    setRewardForm((prev) => ({
      ...prev,
      winnerCount: safeCount,
      prizes: syncRewardPrizesCount(prev.prizes, safeCount),
    }));
  };

  const handlePrizeTitleChange = (rank: number, title: string) => {
    isRewardDirtyRef.current = true;
    setRewardForm((prev) => ({
      ...prev,
      prizes: prev.prizes.map((p) => (p.rank === rank ? { ...p, title } : p)),
    }));
  };

  const handleAddPrizeOption = (rank: number) => {
    const raw = (prizeOptionDrafts[rank] || '').trim();
    if (!raw) return;
    isRewardDirtyRef.current = true;
    setRewardForm((prev) => ({
      ...prev,
      prizes: prev.prizes.map((p) => {
        if (p.rank !== rank) return p;
        const current = Array.isArray(p.options) ? p.options : [];
        if (current.some((opt) => opt.toLowerCase() === raw.toLowerCase())) {
          return p;
        }
        return { ...p, options: [...current, raw] };
      }),
    }));
    setPrizeOptionDrafts((prev) => ({ ...prev, [rank]: '' }));
  };

  const handleRemovePrizeOption = (rank: number, optIndex: number) => {
    isRewardDirtyRef.current = true;
    setRewardForm((prev) => ({
      ...prev,
      prizes: prev.prizes.map((p) => {
        if (p.rank !== rank) return p;
        const nextOptions = (p.options || []).filter((_, idx) => idx !== optIndex);
        return { ...p, options: nextOptions.length > 0 ? nextOptions : undefined };
      }),
    }));
  };

  const resolveStoreSlice = () =>
    isStoreDirtyRef.current ? storeForm : settings;

  const handleSaveRewardSubmit = (e: FormEvent) => {
    e.preventDefault();
    isRewardDirtyRef.current = false;
    const baseStore = resolveStoreSlice();
    const nextSettings: StoreSettings = {
      ...baseStore,
      ...resolveOtherSlices(),
      rewardSettings: rewardForm,
      updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
    };
    setStoreForm(nextSettings);
    onSaveSettings(nextSettings);
    showSuccess('Pengaturan Reward Pelanggan berhasil disimpan permanen.');
  };

  const handleAnnounceNow = () => {
    isRewardDirtyRef.current = false;
    const baseStore = resolveStoreSlice();
    const nextReward: RewardSettings = {
      ...rewardForm,
      enabled: true,
      announcedMonthKey: currentMonthKey,
    };
    setRewardForm(nextReward);
    const nextSettings: StoreSettings = {
      ...baseStore,
      ...resolveOtherSlices(),
      rewardSettings: nextReward,
      updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
    };
    setStoreForm(nextSettings);
    onSaveSettings(nextSettings);
    showSuccess(
      `Pemenang Reward bulan ${formatMonthLabel(currentMonthKey)} berhasil diumumkan di etalase pelanggan.`
    );
  };

  const handleUseAutoEndOfMonth = () => {
    isRewardDirtyRef.current = false;
    const baseStore = resolveStoreSlice();
    const nextReward: RewardSettings = {
      ...rewardForm,
      autoAnnounceEndOfMonth: true,
      announcedMonthKey: '',
    };
    setRewardForm(nextReward);
    const nextSettings: StoreSettings = {
      ...baseStore,
      ...resolveOtherSlices(),
      rewardSettings: nextReward,
      updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
    };
    setStoreForm(nextSettings);
    onSaveSettings(nextSettings);
    showSuccess('Pengumuman pemenang diatur otomatis setiap akhir bulan.');
  };

  const handleSaveSpreadsheetSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (sheetForm.appsScriptUrl.trim() && !isValidAppsScriptUrl(sheetForm.appsScriptUrl)) {
      setFeedback({
        type: 'err',
        text: 'URL Web App Google Apps Script harus valid (https://script.google.com/macros/...).',
      });
      return;
    }
    if (sheetForm.spreadsheetUrl.trim() && !isValidSpreadsheetUrl(sheetForm.spreadsheetUrl)) {
      setFeedback({
        type: 'err',
        text: 'URL Google Spreadsheet harus diawali https://docs.google.com/...',
      });
      return;
    }

    isSheetDirtyRef.current = false;
    const cleanedSheet: SpreadsheetSyncConfig = {
      ...sheetForm,
      appsScriptUrl: sheetForm.appsScriptUrl.trim(),
      spreadsheetUrl: sheetForm.spreadsheetUrl.trim(),
    };
    setSheetForm(cleanedSheet);
    const baseStore = resolveStoreSlice();
    const nextSettings: StoreSettings = {
      ...baseStore,
      ...resolveOtherSlices(),
      spreadsheetConfig: cleanedSheet,
      updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
    };
    setStoreForm(nextSettings);
    onSaveSettings(nextSettings);
    showSuccess('Konfigurasi Google Spreadsheet & Apps Script berhasil disimpan.');
  };

  const handleTestAppsScript = async () => {
    setCloudBusy(true);
    try {
      const res = await verifyAppsScriptConnection(sheetForm.appsScriptUrl);
      if (res.ok) {
        if (res.spreadsheetUrl && !sheetForm.spreadsheetUrl.trim()) {
          isSheetDirtyRef.current = false;
          const nextSheet = { ...sheetForm, spreadsheetUrl: res.spreadsheetUrl };
          setSheetForm(nextSheet);
          onSaveSettings({
            ...resolveStoreSlice(),
            ...resolveOtherSlices(),
            spreadsheetConfig: nextSheet,
            updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
          });
        }
        showSuccess(res.message);
      } else {
        setFeedback({ type: 'err', text: res.message });
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleManualSyncSpreadsheet = async () => {
    setCloudBusy(true);
    try {
      const res = await onSyncToSpreadsheet(sheetForm);
      if (res.ok) {
        const nextSheet: SpreadsheetSyncConfig = {
          ...sheetForm,
          lastSyncedAt: new Date().toISOString(),
        };
        setSheetForm(nextSheet);
        showSuccess(res.message);
      } else {
        setFeedback({ type: 'err', text: res.message });
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleManualPullSpreadsheet = async () => {
    setCloudBusy(true);
    try {
      const res = await onPullFromSpreadsheet(sheetForm.appsScriptUrl);
      if (res.ok) {
        showSuccess(res.message);
      } else {
        setFeedback({ type: 'err', text: res.message });
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCopyText = async (text: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showSuccess(successMessage);
    } catch {
      setFeedback({
        type: 'err',
        text: 'Clipboard dibatasi browser. Silakan salin teks secara manual dari kotak di bawah.',
      });
    }
  };

  const handleCopyAppsScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      showSuccess('Kode Google Apps Script (Code.gs) berhasil disalin ke clipboard.');
    } catch {
      setShowScriptCode(true);
      setFeedback({
        type: 'err',
        text: 'Silakan salin kode Apps Script secara manual dari kotak di bawah.',
      });
    }
  };

  const netlifyPreview = useMemo(
    () =>
      buildNetlifyEnvConfig({
        appsScriptUrl: sheetForm.appsScriptUrl,
        spreadsheetUrl: sheetForm.spreadsheetUrl,
        embeddedAppsScriptUrl: DEFAULT_APPS_SCRIPT_URL,
        embeddedSpreadsheetUrl: DEFAULT_SPREADSHEET_URL,
      }),
    [sheetForm.appsScriptUrl, sheetForm.spreadsheetUrl]
  );

  const handleDownloadEnvFile = () => {
    const blob = new Blob([`${netlifyPreview.envSnippet}\n`], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '.env.production';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showSuccess('File .env.production berisi VITE_APPS_SCRIPT_URL berhasil diunduh.');
  };

  const handlePushFirebaseClick = async () => {
    setCloudBusy(true);
    try {
      await onPushAllToFirebase();
      showSuccess('Seluruh data toko berhasil disinkronkan ke database Firebase Firestore.');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal sinkronisasi ke Firebase.',
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSaveAuthSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!authForm.username.trim() || authForm.password.length < 4) {
      setFeedback({
        type: 'err',
        text: 'Username wajib diisi dan password minimal 4 karakter.',
      });
      return;
    }
    onSaveCredentials({
      username: authForm.username.trim(),
      password: authForm.password,
    });
    showSuccess('Username dan password admin berhasil diperbarui secara permanen.');
  };

  const handleExportJson = () => {
    const payload: StoreBackupData = {
      version: 2,
      exportedAt: new Date().toISOString(),
      products,
      orders,
      expenses,
      settings: { ...storeForm, rewardSettings: rewardForm },
      credentials,
      customers,
      rewardClaims,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `backup-kayyisa-${toLocalDateKey(new Date())}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showSuccess('File backup JSON berhasil diunduh.');
  };

  const handleRestoreJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!validateBackupPayload(parsed)) {
          setFeedback({
            type: 'err',
            text: 'Format file backup JSON tidak valid.',
          });
          return;
        }
        onRestoreBackup(parsed);
        setStoreForm(parsed.settings);
        setRewardForm({
          ...DEFAULT_REWARD_SETTINGS,
          ...(parsed.settings.rewardSettings || {}),
        });
        setAuthForm(parsed.credentials);
        showSuccess('Data toko berhasil di-restore dari file backup JSON.');
      } catch {
        setFeedback({
          type: 'err',
          text: 'Gagal membaca file JSON. Pastikan file tidak rusak.',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const announcedAtStorefront = getActiveAnnouncedMonthKey(rewardForm);

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Sub-Menu Navigasi Pengaturan */}
      <div
        role="tablist"
        aria-label="Sub menu pengaturan"
        className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1.5 rounded-2xl bg-white/95 border border-pink-100 shadow-xs"
      >
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => {
                setSubTab(tab.id);
                setFeedback(null);
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-2 sm:px-3.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-[#FDF2F8] hover:text-pink-700'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">{tab.label}</span>
              <span className="md:hidden">{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* SUB-MENU 1: Identitas, Logo Dinamis & WhatsApp */}
      {subTab === 'store' && (
        <form
          onSubmit={handleSaveStoreSubmit}
          className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-6"
        >
          <div>
            <h2 className="font-display text-base font-bold text-[#231521]">
              Identitas Toko &amp; Logo Dinamis
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Perubahan nama dan logo akan langsung tampil secara permanen di seluruh halaman.
            </p>
          </div>

          <div className="rounded-2xl border border-pink-100 bg-[#FDF2F8]/60 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
            <BrandLogo
              logoUrl={storeForm.customLogoUrl}
              storeName={storeForm.storeName}
              size="lg"
              className="w-16 h-16"
            />
            <div className="flex-1 space-y-2">
              <p className="text-xs font-semibold text-slate-800">
                Ganti Logo Aplikasi (Upload Gambar atau URL)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-pink-700 cursor-pointer hover:bg-pink-50 transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileChange}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleResetLogo}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Default</span>
                </button>
              </div>
              <div>
                <label htmlFor="logo-url-input" className="sr-only">
                  Atau masukkan URL logo gambar
                </label>
                <input
                  id="logo-url-input"
                  type="text"
                  value={storeForm.customLogoUrl}
                  onChange={(e) => {
                    isStoreDirtyRef.current = true;
                    setStoreForm({ ...storeForm, customLogoUrl: e.target.value });
                  }}
                  placeholder="Atau tempel URL logo gambar (https://...)"
                  className="w-full px-3 py-2 rounded-xl border border-pink-200 bg-white text-xs"
                />
              </div>
            </div>
          </div>

          {/* Upload Kode QRIS Toko */}
          <div
            data-testid="settings-qris-card"
            className="rounded-2xl border border-pink-200/80 bg-[#FDF2F8]/60 p-4 flex flex-col sm:flex-row sm:items-center gap-4"
          >
            <div className="w-20 h-20 rounded-2xl border border-pink-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
              {isValidQrisImageUrl(storeForm.qrisImageUrl) && storeForm.qrisImageUrl ? (
                <img
                  src={storeForm.qrisImageUrl}
                  alt="Preview Kode QRIS Toko"
                  className="w-full h-full object-contain p-1"
                />
              ) : (
                <QrCode className="w-9 h-9 text-pink-300" />
              )}
            </div>
            <div className="flex-1 space-y-2">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Kode QRIS Pembayaran Toko
                </p>
                <p className="text-[11px] text-slate-500">
                  Pelanggan yang memilih metode pembayaran QRIS dapat mengunduh kode ini saat checkout maupun di menu Pesanan Saya.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold cursor-pointer hover:brightness-105 transition-all">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{qrisUploading ? 'Memproses...' : storeForm.qrisImageUrl ? 'Ganti Kode QRIS' : 'Upload Kode QRIS'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleQrisFileChange}
                    disabled={qrisUploading}
                    data-testid="settings-qris-upload-input"
                    className="sr-only"
                  />
                </label>
                {storeForm.qrisImageUrl && (
                  <button
                    type="button"
                    onClick={handleClearQris}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-white text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus QRIS</span>
                  </button>
                )}
              </div>
              <div>
                <label htmlFor="qris-url-input" className="sr-only">
                  Atau masukkan URL gambar kode QRIS
                </label>
                <input
                  id="qris-url-input"
                  type="text"
                  value={storeForm.qrisImageUrl || ''}
                  onChange={(e) => {
                    isStoreDirtyRef.current = true;
                    setStoreForm({ ...storeForm, qrisImageUrl: e.target.value });
                  }}
                  placeholder="Atau tempel URL gambar kode QRIS (https://...)"
                  className="w-full px-3 py-2 rounded-xl border border-pink-200 bg-white text-xs"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-store-name" className="block text-xs font-medium text-slate-700 mb-1">
                Nama Toko
              </label>
              <input
                id="set-store-name"
                type="text"
                required
                maxLength={100}
                value={storeForm.storeName}
                onChange={(e) => {
                  isStoreDirtyRef.current = true;
                  setStoreForm({ ...storeForm, storeName: e.target.value });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm"
              />
            </div>

            <div>
              <label htmlFor="set-tagline" className="block text-xs font-medium text-slate-700 mb-1">
                Tagline Singkat
              </label>
              <input
                id="set-tagline"
                type="text"
                maxLength={200}
                value={storeForm.tagline}
                onChange={(e) => {
                  isStoreDirtyRef.current = true;
                  setStoreForm({ ...storeForm, tagline: e.target.value });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-address" className="block text-xs font-medium text-slate-700 mb-1">
                Alamat Kedai
              </label>
              <input
                id="set-address"
                type="text"
                maxLength={250}
                value={storeForm.address}
                onChange={(e) => {
                  isStoreDirtyRef.current = true;
                  setStoreForm({ ...storeForm, address: e.target.value });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm"
              />
            </div>

            <div>
              <label htmlFor="set-wa" className="block text-xs font-medium text-slate-700 mb-1">
                Nomor WhatsApp Toko (Format 628...)
              </label>
              <input
                id="set-wa"
                type="tel"
                maxLength={20}
                value={storeForm.whatsappNumber}
                onChange={(e) => {
                  isStoreDirtyRef.current = true;
                  setStoreForm({ ...storeForm, whatsappNumber: e.target.value });
                }}
                placeholder="6281234567890"
                className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm font-mono"
              />
            </div>
          </div>

          <div className="space-y-5 pt-3 border-t border-pink-100">
            <div className="rounded-2xl border border-pink-100 bg-[#FDF2F8]/40 p-4 space-y-3">
              <div>
                <h3 className="text-xs font-bold text-[#231521]">
                  Template WhatsApp Pembeli (Saat Checkout)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Digunakan oleh pelanggan ketika mengirim rincian pesanannya ke WhatsApp toko.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="set-wa-open" className="block text-xs font-medium text-slate-700 mb-1">
                    Pembuka WhatsApp Pembeli
                  </label>
                  <textarea
                    id="set-wa-open"
                    rows={2}
                    maxLength={300}
                    value={storeForm.waOpeningTemplate}
                    onChange={(e) => {
                      isStoreDirtyRef.current = true;
                      setStoreForm({ ...storeForm, waOpeningTemplate: e.target.value });
                    }}
                    className="w-full px-3.5 py-2 rounded-xl border border-pink-200 bg-white text-xs"
                  />
                </div>

                <div>
                  <label htmlFor="set-wa-close" className="block text-xs font-medium text-slate-700 mb-1">
                    Penutup WhatsApp Pembeli
                  </label>
                  <textarea
                    id="set-wa-close"
                    rows={2}
                    maxLength={300}
                    value={storeForm.waClosingTemplate}
                    onChange={(e) => {
                      isStoreDirtyRef.current = true;
                      setStoreForm({ ...storeForm, waClosingTemplate: e.target.value });
                    }}
                    className="w-full px-3.5 py-2 rounded-xl border border-pink-200 bg-white text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
              <div>
                <h3 className="text-xs font-bold text-[#231521]">
                  Template WhatsApp Admin (Pesanan Selesai / Siap Diantar &amp; Dijemput)
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Dipakai saat admin mengirim pesan ke pelanggan bahwa pesanan selesai &amp; siap diantar atau sudah bisa dijemput. Variabel tersedia:{' '}
                  <code className="font-mono text-pink-700">{'{customerName}'}</code>,{' '}
                  <code className="font-mono text-pink-700">{'{storeName}'}</code>,{' '}
                  <code className="font-mono text-pink-700">{'{orderNumber}'}</code>,{' '}
                  <code className="font-mono text-pink-700">{'{deliveryStatusText}'}</code>.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="set-wa-admin-open" className="block text-xs font-medium text-slate-700 mb-1">
                    Pembuka WhatsApp Admin
                  </label>
                  <textarea
                    id="set-wa-admin-open"
                    data-testid="settings-wa-admin-open"
                    rows={3}
                    maxLength={300}
                    value={storeForm.waAdminOpeningTemplate || ''}
                    onChange={(e) => {
                      isStoreDirtyRef.current = true;
                      setStoreForm({ ...storeForm, waAdminOpeningTemplate: e.target.value });
                    }}
                    placeholder="Halo Kak *{customerName}*, pesanan *{orderNumber}* sudah selesai dan *{deliveryStatusText}*."
                    className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white text-xs"
                  />
                </div>

                <div>
                  <label htmlFor="set-wa-admin-close" className="block text-xs font-medium text-slate-700 mb-1">
                    Penutup WhatsApp Admin
                  </label>
                  <textarea
                    id="set-wa-admin-close"
                    data-testid="settings-wa-admin-close"
                    rows={3}
                    maxLength={300}
                    value={storeForm.waAdminClosingTemplate || ''}
                    onChange={(e) => {
                      isStoreDirtyRef.current = true;
                      setStoreForm({ ...storeForm, waAdminClosingTemplate: e.target.value });
                    }}
                    placeholder="Terima kasih sudah berbelanja di *{storeName}*!"
                    className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-sm font-semibold hover:brightness-105 transition-all"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Pengaturan Toko</span>
            </button>
          </div>
        </form>
      )}

      {/* SUB-MENU 2: Pengaturan Notifikasi Device & Nada Pesanan (Tersinkron Lintas Perangkat) */}
      {subTab === 'notifications' && (
        <section
          data-testid="settings-notifications-panel"
          className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-5"
        >
          <div>
            <h2 className="font-display text-base font-bold text-[#231521] flex items-center gap-2">
              <BellRing className="w-4 h-4 text-pink-600" />
              <span>Notifikasi Device &amp; Nada Pesanan Masuk</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hubungkan notifikasi sistem perangkat dan atur nada dering pesanan masuk. Nada custom yang diunggah otomatis tersinkron ke seluruh perangkat admin lainnya.
            </p>
          </div>

          {/* Kartu Izin Notifikasi Device */}
          <div className="rounded-2xl border border-pink-100 bg-[#FDF2F8]/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-[#231521] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-pink-600" />
                <span>Status Izin Notifikasi Device</span>
              </p>
              <p className="text-xs text-slate-600">
                {notifPermission === 'granted'
                  ? deviceNotifEnabled
                    ? 'Terhubung — popup notifikasi pesanan baru tampil di perangkat ini.'
                    : 'Izin tersedia, namun popup notifikasi sedang dijeda sementara.'
                  : notifPermission === 'denied'
                  ? 'Izin notifikasi diblokir browser. Buka pengaturan situs browser untuk mengizinkan.'
                  : notifPermission === 'unsupported'
                  ? 'Browser ini tidak mendukung Web Notification API.'
                  : 'Belum terhubung. Klik Hubungkan Device untuk menerima popup notifikasi pesanan masuk.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {notifPermission !== 'granted' ? (
                <button
                  type="button"
                  disabled={notifBusy || notifPermission === 'unsupported'}
                  onClick={() => void handleConnectDeviceNotification()}
                  data-testid="settings-connect-device-notif"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold hover:brightness-105 disabled:opacity-50"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Hubungkan Device</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleDeviceNotif}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    deviceNotifEnabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{deviceNotifEnabled ? 'Popup Device Aktif' : 'Popup Device Dijeda'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleSoundMute}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  notifSoundMuted
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-pink-200 bg-white text-pink-700 hover:bg-pink-50'
                }`}
              >
                {notifSoundMuted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Suara Bisukan</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Suara Aktif</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleTestNotificationTone}
                data-testid="settings-test-tone-btn"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-pink-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Tes Nada</span>
              </button>
            </div>
          </div>

          {/* Pengaturan Nada Custom Lintas Perangkat */}
          <div className="rounded-2xl border border-pink-200 bg-white p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#231521] flex items-center gap-1.5">
                  <Music2 className="w-4 h-4 text-pink-600" />
                  <span>Nada Notifikasi Aktif</span>
                </p>
                {customToneMeta ? (
                  <p className="text-xs text-emerald-700 font-semibold">
                    Audio Custom: {customToneMeta.fileName} (
                    {formatAudioFileSize(customToneMeta.sizeBytes)})
                    {settings.customNotificationTone?.dataUrl
                      ? ' · Tersinkron ke semua perangkat'
                      : ' · Tersimpan lokal'}
                  </p>
                ) : notifSettingsForm.defaultToneMode === 'gojek_synth' ? (
                  <p className="text-xs text-slate-600">
                    Memakai <strong>Nada Bawaan Keras (Gaya Gojek Synth)</strong> — fanfare ganda lantang otomatis saat pesanan baru masuk.
                  </p>
                ) : (
                  <p className="text-xs text-pink-700 font-semibold" data-testid="settings-default-tone-label">
                    Default Aplikasi: {DEFAULT_NOTIFICATION_TONE_NAME} — musik notifikasi utama Kedai Jajanan Kayyisa.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold cursor-pointer hover:brightness-105 transition-all">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{notifBusy ? 'Memproses...' : 'Upload Nada'}</span>
                  <input
                    type="file"
                    accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
                    disabled={notifBusy}
                    onChange={(e) => void handleUploadCustomTone(e)}
                    data-testid="settings-upload-tone-input"
                    className="sr-only"
                  />
                </label>

                {customToneMeta && (
                  <button
                    type="button"
                    disabled={notifBusy}
                    onClick={() => void handleResetCustomTone()}
                    data-testid="settings-reset-tone-btn"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset ke Default (Pesan Masuk Kayyisa)</span>
                  </button>
                )}
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              Format yang didukung: MP3, WAV, OGG, M4A, AAC (maks. 5 MB). Nada pendek (&le; 5,5 detik) otomatis dikompresi ringan &amp; disinkronkan via cloud ke semua tablet/HP admin yang membuka aplikasi.
            </p>
          </div>

          {/* Pengaturan Nada Notifikasi Pesanan & Chat */}
          <div
            data-testid="settings-order-notif-card"
            className="rounded-2xl border border-pink-200 bg-[#FDF2F8]/40 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-[#231521]">
                  Pengaturan Nada Notifikasi Pesanan &amp; Chat
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Atur aktif/nonaktif nada pesanan admin, status pesanan pelanggan, chat realtime, mode nada default, serta volume suara.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveNotificationSettings}
                data-testid="settings-save-notif-btn"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold hover:brightness-105 shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Pengaturan Nada</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-pink-100 bg-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifSettingsForm.orderToneEnabled}
                  onChange={(e) => {
                    isNotifDirtyRef.current = true;
                    setNotifSettingsForm((prev) => ({
                      ...prev,
                      orderToneEnabled: e.target.checked,
                    }));
                  }}
                  data-testid="toggle-order-tone"
                  className="mt-0.5 w-4 h-4 accent-pink-600 rounded"
                />
                <span className="text-xs text-slate-800 font-medium leading-snug">
                  Nada Pesanan Baru Masuk (Admin)
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-pink-100 bg-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifSettingsForm.customerOrderToneEnabled}
                  onChange={(e) => {
                    isNotifDirtyRef.current = true;
                    setNotifSettingsForm((prev) => ({
                      ...prev,
                      customerOrderToneEnabled: e.target.checked,
                    }));
                  }}
                  data-testid="toggle-customer-order-tone"
                  className="mt-0.5 w-4 h-4 accent-pink-600 rounded"
                />
                <span className="text-xs text-slate-800 font-medium leading-snug">
                  Nada Update Status Pesanan (Pelanggan)
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-pink-100 bg-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifSettingsForm.chatToneEnabled}
                  onChange={(e) => {
                    isNotifDirtyRef.current = true;
                    setNotifSettingsForm((prev) => ({
                      ...prev,
                      chatToneEnabled: e.target.checked,
                    }));
                  }}
                  data-testid="toggle-chat-tone"
                  className="mt-0.5 w-4 h-4 accent-pink-600 rounded"
                />
                <span className="text-xs text-slate-800 font-medium leading-snug">
                  Nada Chat Masuk Realtime (Admin &amp; Pembeli)
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-pink-100 bg-white p-3.5 space-y-2">
                <p className="text-xs font-bold text-[#231521]">Mode Nada Default Aplikasi</p>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      isNotifDirtyRef.current = true;
                      setNotifSettingsForm((prev) => ({
                        ...prev,
                        defaultToneMode: 'default_mp3',
                      }));
                    }}
                    data-testid="tone-mode-default-mp3"
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors text-left ${
                      notifSettingsForm.defaultToneMode === 'default_mp3'
                        ? 'border-pink-500 bg-[#FDF2F8] text-pink-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>{DEFAULT_NOTIFICATION_TONE_NAME} (Default)</span>
                    <span className="text-[10px] font-bold">
                      {notifSettingsForm.defaultToneMode === 'default_mp3' ? 'Aktif' : 'Pilih'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      isNotifDirtyRef.current = true;
                      setNotifSettingsForm((prev) => ({
                        ...prev,
                        defaultToneMode: 'gojek_synth',
                      }));
                    }}
                    data-testid="tone-mode-gojek-synth"
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors text-left ${
                      notifSettingsForm.defaultToneMode === 'gojek_synth'
                        ? 'border-pink-500 bg-[#FDF2F8] text-pink-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>Nada Keras Gojek Synth</span>
                    <span className="text-[10px] font-bold">
                      {notifSettingsForm.defaultToneMode === 'gojek_synth' ? 'Aktif' : 'Pilih'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-pink-100 bg-white p-3.5 space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="notif-volume-range" className="text-xs font-bold text-[#231521]">
                      Volume Nada Notifikasi
                    </label>
                    <span className="text-xs font-mono font-bold text-pink-700">
                      {Math.round(notifSettingsForm.toneVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="notif-volume-range"
                    type="range"
                    min={25}
                    max={100}
                    step={5}
                    value={Math.round(notifSettingsForm.toneVolume * 100)}
                    onChange={(e) => {
                      isNotifDirtyRef.current = true;
                      setNotifSettingsForm((prev) => ({
                        ...prev,
                        toneVolume: Math.max(0.25, Math.min(1, Number(e.target.value) / 100)),
                      }));
                    }}
                    data-testid="notif-volume-slider"
                    className="w-full accent-pink-600 cursor-pointer"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTestNotificationTone}
                    data-testid="settings-test-order-tone-btn"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-pink-200 bg-[#FDF2F8] text-[11px] font-semibold text-pink-700 hover:bg-pink-100"
                  >
                    <Play className="w-3 h-3" />
                    <span>Tes Nada Pesanan</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTestChatTone}
                    data-testid="settings-test-chat-tone-btn"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-pink-200 bg-white text-[11px] font-semibold text-pink-700 hover:bg-pink-50"
                  >
                    <Play className="w-3 h-3" />
                    <span>Tes Nada Chat</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTestCustomerConfirmedTone}
                    data-testid="settings-test-customer-confirmed-btn"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-pink-200 bg-white text-[11px] font-semibold text-pink-700 hover:bg-pink-50"
                  >
                    <Play className="w-3 h-3" />
                    <span>Tes Suara Diproses</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTestCustomerPickupReadyTone}
                    data-testid="settings-test-customer-pickup-btn"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <Play className="w-3 h-3" />
                    <span>Tes Suara Jemput</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTestCustomerTone}
                    data-testid="settings-test-customer-tone-btn"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-pink-200 bg-white text-[11px] font-semibold text-pink-700 hover:bg-pink-50"
                  >
                    <Play className="w-3 h-3" />
                    <span>Tes Nada Selesai</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SUB-MENU SURVEI: Pengaturan & Hasil Survei Kepuasan Pelanggan */}
      {subTab === 'survey' && (() => {
        const avgRating =
          surveys.length > 0
            ? surveys.reduce((sum, s) => sum + (Number(s.rating) || 0), 0) / surveys.length
            : 0;
        return (
          <div className="space-y-5">
            <section className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#231521] flex items-center gap-2">
                    <MessageSquareHeart className="w-4 h-4 text-pink-600" />
                    <span>Survei Kepuasan Pelanggan</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Aktifkan bilah survei agar tampil di halaman etalase dan kumpulkan masukan langsung dari pelanggan.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={surveyForm.enabled}
                  data-testid="settings-survey-toggle"
                  onClick={() => handleSaveSurveySettings(!surveyForm.enabled)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-bold transition-all shrink-0 ${
                    surveyForm.enabled
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      surveyForm.enabled ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                  />
                  <span>{surveyForm.enabled ? 'Aktif di Etalase' : 'Nonaktif'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="survey-title-input" className="block text-xs font-medium text-slate-700 mb-1">
                    Judul Survei
                  </label>
                  <input
                    id="survey-title-input"
                    type="text"
                    maxLength={100}
                    value={surveyForm.title}
                    onChange={(e) => {
                      isSurveyDirtyRef.current = true;
                      setSurveyForm({ ...surveyForm, title: e.target.value });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => handleSaveSurveySettings()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-sm font-semibold hover:brightness-105"
                  >
                    <Save className="w-4 h-4" />
                    <span>Simpan Pengaturan Survei</span>
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="survey-desc-input" className="block text-xs font-medium text-slate-700 mb-1">
                  Deskripsi Singkat
                </label>
                <textarea
                  id="survey-desc-input"
                  rows={2}
                  maxLength={300}
                  value={surveyForm.description}
                  onChange={(e) => {
                    isSurveyDirtyRef.current = true;
                    setSurveyForm({ ...surveyForm, description: e.target.value });
                  }}
                  className="w-full px-3.5 py-2 rounded-xl border border-pink-200 text-sm"
                />
              </div>
            </section>

            <section className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#231521]">
                    Hasil Tanggapan Pelanggan
                  </h3>
                  <p className="text-xs text-slate-500">
                    {surveys.length} tanggapan masuk tersinkronisasi realtime.
                  </p>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                  <span className="font-mono text-sm font-extrabold text-amber-900 tabular-nums">
                    {surveys.length > 0 ? avgRating.toFixed(1) : '-'} / 5
                  </span>
                </div>
              </div>

              {surveys.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center rounded-2xl border border-dashed border-pink-200 bg-[#FDF2F8]/40">
                  Belum ada tanggapan survei dari pelanggan.
                </p>
              ) : (
                <ul className="divide-y divide-pink-100">
                  {surveys.map((sv) => (
                    <li key={sv.id} className="py-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#231521]">
                            {sv.customerName}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-amber-500">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`w-3.5 h-3.5 ${
                                  i < sv.rating ? 'fill-amber-400' : 'text-slate-200'
                                }`}
                              />
                            ))}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(sv.createdAt)}
                          </span>
                        </div>
                        {sv.comment ? (
                          <p className="text-xs text-slate-700 leading-relaxed">{sv.comment}</p>
                        ) : (
                          <p className="text-[11px] italic text-slate-400">Tanpa komentar tambahan</p>
                        )}
                      </div>
                      {onDeleteSurvey && (
                        <button
                          type="button"
                          onClick={() => onDeleteSurvey(sv.id)}
                          aria-label={`Hapus survei dari ${sv.customerName}`}
                          className="w-8 h-8 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        );
      })()}

      {/* SUB-MENU 2: Pengaturan Reward Pelanggan */}
      {subTab === 'reward' && (
        <form
          onSubmit={handleSaveRewardSubmit}
          className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#231521] flex items-center gap-2">
                <Gift className="w-4 h-4 text-pink-600" />
                <span>Pengaturan Reward untuk Pelanggan</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur kuota juara (1 s.d. 3, 1 s.d. 5, dst.) dan hadiah bulanan yang hanya dapat
                diklaim oleh pemenang resmi di akhir bulan.
              </p>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={rewardForm.enabled}
                onChange={(e) => {
                  isRewardDirtyRef.current = true;
                  setRewardForm((prev) => ({ ...prev, enabled: e.target.checked }));
                }}
                className="w-4 h-4 accent-pink-600 rounded"
              />
              <span>Aktifkan Program Reward</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Jumlah Peringkat Pemenang
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {[3, 5, 10].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleWinnerCountChange(preset)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                      rewardForm.winnerCount === preset
                        ? 'bg-[#FDF2F8] border-pink-500 text-pink-700'
                        : 'bg-white border-pink-200 text-slate-600 hover:bg-pink-50'
                    }`}
                  >
                    Juara 1 s.d. {preset}
                  </button>
                ))}
                <div className="flex items-center gap-1.5">
                  <label htmlFor="reward-count-input" className="text-xs text-slate-500">
                    Lainnya:
                  </label>
                  <input
                    id="reward-count-input"
                    type="number"
                    min={1}
                    max={20}
                    value={rewardForm.winnerCount}
                    onChange={(e) => handleWinnerCountChange(Number(e.target.value))}
                    className="w-16 px-2.5 py-1.5 rounded-xl border border-pink-200 text-xs font-mono text-center"
                  />
                </div>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Jadwal Pengumuman Pemenang
              </span>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer mb-2">
                <input
                  type="checkbox"
                  checked={rewardForm.autoAnnounceEndOfMonth}
                  onChange={(e) => {
                    isRewardDirtyRef.current = true;
                    setRewardForm((prev) => ({
                      ...prev,
                      autoAnnounceEndOfMonth: e.target.checked,
                    }));
                  }}
                  className="w-4 h-4 accent-pink-600 rounded"
                />
                <span>Otomatis diumumkan setiap akhir bulan</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAnnounceNow}
                  className="px-3 py-1.5 rounded-xl bg-[#FDF2F8] border border-pink-200 text-xs font-semibold text-pink-700 hover:bg-pink-100 transition-colors"
                >
                  Umumkan Bulan Ini Sekarang
                </button>
                {rewardForm.announcedMonthKey && (
                  <button
                    type="button"
                    onClick={handleUseAutoEndOfMonth}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Kembali ke Jadwal Akhir Bulan
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <p className="text-xs font-semibold text-slate-800">
                Hadiah untuk Juara 1 s.d. {rewardForm.winnerCount}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Tambahkan 2 atau lebih pilihan hadiah pada juara tertentu jika ingin pemenang langsung diarahkan ke halaman pilih reward saat klaim.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {rewardForm.prizes.map((prize) => {
                const options = Array.isArray(prize.options) ? prize.options : [];
                return (
                  <div
                    key={prize.rank}
                    className="rounded-2xl border border-pink-100 bg-[#FDF2F8]/40 p-3 space-y-2.5"
                  >
                    <div>
                      <label
                        htmlFor={`prize-rank-${prize.rank}`}
                        className="block text-[11px] font-semibold text-pink-700 mb-1"
                      >
                        Judul Hadiah Juara {prize.rank}
                      </label>
                      <input
                        id={`prize-rank-${prize.rank}`}
                        type="text"
                        required
                        value={prize.title}
                        onChange={(e) => handlePrizeTitleChange(prize.rank, e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-pink-200 bg-white text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={`prize-opt-input-${prize.rank}`}
                        className="block text-[11px] font-medium text-slate-600"
                      >
                        Pilihan Hadiah Juara {prize.rank} (Opsional)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          id={`prize-opt-input-${prize.rank}`}
                          type="text"
                          value={prizeOptionDrafts[prize.rank] || ''}
                          onChange={(e) =>
                            setPrizeOptionDrafts((prev) => ({
                              ...prev,
                              [prize.rank]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddPrizeOption(prize.rank);
                            }
                          }}
                          placeholder="Contoh: Paket Cireng Spesial"
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-pink-200 bg-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddPrizeOption(prize.rank)}
                          aria-label={`Tambah pilihan reward juara ${prize.rank}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-pink-700 hover:bg-pink-50 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah</span>
                        </button>
                      </div>

                      {options.length > 0 && (
                        <ul className="space-y-1 pt-1">
                          {options.map((opt, optIdx) => (
                            <li
                              key={`${opt}-${optIdx}`}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-pink-100 text-xs"
                            >
                              <span className="truncate font-medium text-slate-800">
                                {optIdx + 1}. {opt}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemovePrizeOption(prize.rank, optIdx)}
                                aria-label={`Hapus pilihan ${opt}`}
                                className="text-slate-400 hover:text-rose-600 shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-pink-100 bg-[#FDF2F8]/60 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#231521] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-pink-600" />
                <span>Preview Pemenang {formatMonthLabel(activeMonthKey)}</span>
              </span>
              <span className="font-medium text-pink-700">
                {announcedAtStorefront
                  ? `Sedang tampil di Etalase (${formatMonthLabel(announcedAtStorefront)})`
                  : 'Belum diumumkan (menunggu akhir bulan)'}
              </span>
            </div>

            {previewWinners.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada pesanan berstatus Selesai pada bulan {formatMonthLabel(activeMonthKey)}.
              </p>
            ) : (
              <ul className="divide-y divide-pink-100 bg-white rounded-xl border border-pink-100 px-3">
                {previewWinners.map((w) => {
                  const claimed = rewardClaims.find(
                    (c) => c.monthKey === w.monthKey && c.rank === w.rank
                  );
                  return (
                    <li
                      key={w.rank}
                      className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-pink-700 mr-2">Juara {w.rank}</span>
                        <span className="font-semibold text-slate-900">{w.name}</span>
                        <span className="text-slate-500 ml-2">
                          ({formatRupiah(w.totalSpent)}) · {w.prizeTitle}
                        </span>
                      </div>
                      <span
                        className={`font-semibold ${
                          claimed ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {claimed ? `Diklaim (${claimed.voucherCode})` : 'Belum diklaim'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-sm font-semibold hover:brightness-105 transition-all"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Pengaturan Reward</span>
            </button>
          </div>
        </form>
      )}

      {/* SUB-MENU 3: Database Firebase & Spreadsheet + Netlify Sync */}
      {subTab === 'cloud' && (
        <section className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-6">
          <div>
            <h2 className="font-display text-base font-bold text-[#231521] flex items-center gap-2">
              <Database className="w-4 h-4 text-pink-600" />
              <span>Firebase, Google Spreadsheet &amp; Sinkronisasi Netlify</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Aplikasi otomatis menarik &amp; menyinkronkan data dari Firebase Firestore dan Google
              Apps Script sejak dibuka—termasuk setelah dideploy ke Netlify tanpa perlu login ulang.
            </p>
          </div>

          {/* Kartu Firebase Cloud */}
          <div className="rounded-2xl border border-pink-100 bg-[#FDF2F8]/60 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[#231521] flex items-center gap-1.5">
                  <Cloud className="w-4 h-4 text-pink-600" />
                  <span>Firebase Firestore Cloud (Auto-Sync Tanpa Login Google)</span>
                </p>
                <p className="text-xs text-slate-600">
                  Seluruh produk, pesanan, akun pelanggan, keuangan, dan klaim reward tersinkron
                  otomatis &amp; realtime lintas perangkat maupun Netlify tanpa perlu login akun Google.
                  {firebaseUser && (
                    <>
                      {' '}
                      <span className="text-emerald-700 font-semibold">
                        (Terhubung juga ke Google: {firebaseUser.email}
                        {isFirebaseAdmin ? ' · Admin' : ''})
                      </span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void handlePushFirebaseClick()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold hover:brightness-105 disabled:opacity-60"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sinkronkan Semua ke Firebase</span>
                </button>
                {firebaseUser ? (
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => void onFirebaseSignOut()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Keluar Google</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => void onFirebaseSignIn()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-pink-50"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Tautkan Akun Google (Opsional)</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Integrasi Resmi Google Sheets & Drive API */}
          <GoogleSheetsPanel
            firebaseUser={firebaseUser}
            settings={settings}
            products={products}
            orders={orders}
            customers={customers}
            expenses={expenses}
            rewardClaims={rewardClaims}
            currentSpreadsheetUrl={sheetForm.spreadsheetUrl}
            onSelectSpreadsheetUrl={(url) => {
              if (!url || url === sheetForm.spreadsheetUrl) return;
              isSheetDirtyRef.current = false;
              const nextSheet = { ...sheetForm, spreadsheetUrl: url };
              setSheetForm(nextSheet);
              onSaveSettings({
                ...resolveStoreSlice(),
                ...resolveOtherSlices(),
                spreadsheetConfig: nextSheet,
                updatedAt: getNextMonotonicTimestamp(settings.updatedAt),
              });
            }}
            onImportProducts={(imported) => {
              onImportProductsFromSheet?.(imported);
              showSuccess(`${imported.length} produk berhasil diimpor dari Google Sheets.`);
            }}
          />

          {/* Form Google Spreadsheet & Google Apps Script */}
          <form onSubmit={handleSaveSpreadsheetSubmit} className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#231521] flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Google Spreadsheet &amp; Apps Script (Auto-Pull &amp; Auto-Push)</span>
              </p>
              {sheetForm.lastSyncedAt && (
                <span className="text-[11px] text-slate-500">
                  Terakhir sinkron: {formatDateTime(sheetForm.lastSyncedAt)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="gas-url" className="block text-xs font-medium text-slate-700 mb-1">
                  URL Web App Google Apps Script (/exec)
                </label>
                <input
                  id="gas-url"
                  type="url"
                  value={sheetForm.appsScriptUrl}
                  onChange={(e) => {
                    isSheetDirtyRef.current = true;
                    setSheetForm({ ...sheetForm, appsScriptUrl: e.target.value });
                  }}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3.5 py-2 rounded-xl border border-pink-200 text-xs font-mono"
                />
              </div>

              <div>
                <label htmlFor="gsheet-url" className="block text-xs font-medium text-slate-700 mb-1">
                  Link Google Spreadsheet (Opsional)
                </label>
                <div className="flex gap-2">
                  <input
                    id="gsheet-url"
                    type="url"
                    value={sheetForm.spreadsheetUrl}
                    onChange={(e) => {
                      isSheetDirtyRef.current = true;
                      setSheetForm({ ...sheetForm, spreadsheetUrl: e.target.value });
                    }}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full px-3.5 py-2 rounded-xl border border-pink-200 text-xs font-mono"
                  />
                  {isValidSpreadsheetUrl(sheetForm.spreadsheetUrl) && (
                    <a
                      href={sheetForm.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Buka Google Spreadsheet"
                      className="px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 inline-flex items-center justify-center shrink-0 hover:bg-emerald-100"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={sheetForm.autoSync}
                onChange={(e) => {
                  isSheetDirtyRef.current = true;
                  setSheetForm({ ...sheetForm, autoSync: e.target.checked });
                }}
                className="w-4 h-4 accent-pink-600 rounded"
              />
              <span>Sinkronkan otomatis setiap ada perubahan data &amp; saat aplikasi dibuka</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan URL</span>
              </button>

              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => void handleTestAppsScript()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-pink-200 bg-[#FDF2F8] text-xs font-semibold text-pink-700 hover:bg-pink-100 disabled:opacity-60"
              >
                <span>Test Koneksi</span>
              </button>

              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => void handleManualPullSpreadsheet()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-pink-50 disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tarik dari Sheet</span>
              </button>

              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => void handleManualSyncSpreadsheet()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Kirim ke Sheet</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyAppsScript()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Salin Code.gs</span>
              </button>

              <button
                type="button"
                onClick={() => setShowScriptCode((prev) => !prev)}
                className="text-xs font-semibold text-pink-700 hover:underline px-2"
              >
                {showScriptCode ? 'Sembunyikan' : 'Lihat Code.gs'}
              </button>
            </div>

            {/* Bagian Khusus Menyematkan Variabel VITE_APPS_SCRIPT_URL untuk Deploy Netlify */}
            <div
              data-testid="netlify-env-section"
              className="rounded-2xl border border-pink-200 bg-gradient-to-br from-[#FDF2F8] via-white to-pink-50/60 p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold text-[#231521] flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-pink-600 shrink-0" />
                    <span>Menyematkan Variabel VITE_APPS_SCRIPT_URL di Netlify</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    Agar aplikasi di Netlify langsung terhubung ke Google Spreadsheet untuk semua
                    perangkat tanpa pengaturan ulang, sematkan variabel berikut di Netlify.
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 self-start sm:self-auto ${
                    netlifyPreview.hasEmbeddedAppsScriptUrl
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      netlifyPreview.hasEmbeddedAppsScriptUrl ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  {netlifyPreview.hasEmbeddedAppsScriptUrl
                    ? 'Tersemat pada Build Saat Ini'
                    : 'Belum Disematkan di Build'}
                </span>
              </div>

              {/* Kartu Key & Value Siap Salin */}
              <div className="grid grid-cols-1 gap-2.5">
                <div className="rounded-xl border border-pink-100 bg-white p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500">Key:</span>
                      <code className="px-2 py-0.5 rounded-md bg-[#FDF2F8] text-pink-700 font-mono text-xs font-bold">
                        VITE_APPS_SCRIPT_URL
                      </code>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(
                            'VITE_APPS_SCRIPT_URL',
                            'Nama variabel VITE_APPS_SCRIPT_URL berhasil disalin.'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-pink-200 bg-white text-[11px] font-semibold text-pink-700 hover:bg-[#FDF2F8]"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Salin Key</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(
                            netlifyPreview.effectiveAppsScriptUrl ||
                              'https://script.google.com/macros/s/PASTE_DEPLOYMENT_ID/exec',
                            'Value URL Google Apps Script berhasil disalin.'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-[11px] font-semibold hover:brightness-105"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Salin Value</span>
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 break-all">
                    {netlifyPreview.effectiveAppsScriptUrl ||
                      'Isi URL Web App (/exec) pada kolom di atas terlebih dahulu, lalu salin ke Value di Netlify.'}
                  </p>
                </div>

                <div className="rounded-xl border border-pink-100 bg-white p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500">
                        Key (Opsional):
                      </span>
                      <code className="px-2 py-0.5 rounded-md bg-[#FDF2F8] text-pink-700 font-mono text-xs font-bold">
                        VITE_SPREADSHEET_URL
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(
                          netlifyPreview.effectiveSpreadsheetUrl ||
                            'https://docs.google.com/spreadsheets/d/PASTE_SHEET_ID/edit',
                          'Value URL Google Spreadsheet berhasil disalin.'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-pink-200 bg-white text-[11px] font-semibold text-pink-700 hover:bg-[#FDF2F8]"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Salin Value</span>
                    </button>
                  </div>
                  <p className="text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 break-all">
                    {netlifyPreview.effectiveSpreadsheetUrl ||
                      'https://docs.google.com/spreadsheets/d/PASTE_SHEET_ID/edit'}
                  </p>
                </div>
              </div>

              {/* Pratinjau Format .env & Tombol Salin / Unduh */}
              <div className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-pink-300">
                    Format Import .env / Netlify Environment Variables
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(
                          netlifyPreview.envSnippet,
                          'Format variabel .env Netlify berhasil disalin.'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-pink-600 text-white text-[11px] font-semibold hover:bg-pink-500"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Salin Format .env</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadEnvFile}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-900 text-slate-100 text-[11px] font-semibold hover:bg-slate-800"
                    >
                      <Download className="w-3 h-3" />
                      <span>Unduh .env.production</span>
                    </button>
                  </div>
                </div>
                <pre className="text-[11px] font-mono text-emerald-300 overflow-x-auto leading-relaxed">
                  {netlifyPreview.envSnippet}
                </pre>
              </div>

              {/* Langkah Memasang di Dashboard Netlify */}
              <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 bg-white/80 rounded-xl border border-pink-100 p-3">
                <li>
                  Buka <strong>Netlify Dashboard</strong> &rarr; pilih situs Anda &rarr;{' '}
                  <strong>Site configuration</strong> &rarr; <strong>Environment variables</strong>.
                </li>
                <li>
                  Klik <strong>Add a variable</strong> (atau <strong>Import from a .env file</strong>)
                  lalu tempel Key <code className="font-mono text-pink-700">VITE_APPS_SCRIPT_URL</code>{' '}
                  beserta URL Web App (<code className="font-mono">/exec</code>) dari kolom di atas.
                </li>
                <li>
                  Sinkronisasi <strong>Firebase Firestore</strong> langsung aktif otomatis di domain Netlify tanpa perlu login akun Google ulang pada setiap perangkat.
                </li>
                <li>
                  Buka menu <strong>Deploys &rarr; Trigger deploy &rarr; Clear cache and deploy site</strong>{' '}
                  agar variabel <code className="font-mono text-pink-700">VITE_APPS_SCRIPT_URL</code> ikut
                  tersemat di hasil build Netlify.
                </li>
              </ol>
            </div>

            {showScriptCode && (
              <div className="rounded-xl border border-slate-200 bg-slate-950 text-slate-100 p-3.5 space-y-2">
                <p className="text-[11px] text-pink-300">
                  Langkah pasang: Buka Google Spreadsheet -&gt; Extensions -&gt; Apps Script -&gt; Tempel kode ini -&gt; Deploy as Web App (Access: Anyone).
                </p>
                <pre className="text-[11px] font-mono overflow-x-auto max-h-60 leading-relaxed">
                  {GOOGLE_APPS_SCRIPT_CODE}
                </pre>
              </div>
            )}
          </form>
        </section>
      )}

      {/* SUB-MENU 4: Akun Admin & Backup/Restore */}
      {subTab === 'account' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveAuthSubmit}
            className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-bold text-[#231521]">
                Akun Login Admin
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ubah username dan password untuk masuk ke panel admin.
              </p>
            </div>

            <div>
              <label htmlFor="auth-user" className="block text-xs font-medium text-slate-700 mb-1">
                Username Baru
              </label>
              <input
                id="auth-user"
                type="text"
                required
                value={authForm.username}
                onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm"
              />
            </div>

            <div>
              <label htmlFor="auth-pass" className="block text-xs font-medium text-slate-700 mb-1">
                Password Baru
              </label>
              <input
                id="auth-pass"
                type="text"
                required
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm font-mono"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Perbarui Akun Admin</span>
            </button>
          </form>

          <div className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#231521]">
                  Backup &amp; Restore Data (JSON)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unduh cadangan seluruh produk, pesanan, pelanggan, klaim reward, dan pengaturan.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-pink-200 bg-[#FDF2F8] text-xs font-semibold text-pink-700 hover:bg-pink-100 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Ekspor Backup (JSON)</span>
                </button>

                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-50 transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Restore Data (JSON)</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleRestoreJson}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <div className="pt-4 border-t border-pink-100">
              {confirmResetAll ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-rose-700 font-medium">
                    Yakin kosongkan semua menu, pesanan, pelanggan, dan pengeluaran?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDefaultData();
                      setConfirmResetAll(false);
                      showSuccess('Seluruh data toko berhasil dikosongkan.');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                  >
                    Ya, Kosongkan
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetAll(false)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-medium"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Kosongkan Semua Data Toko</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
