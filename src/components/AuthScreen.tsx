import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Phone,
  User,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AdminCredentials, CustomerAccount, StoreSettings } from '../types';
import {
  authenticateUnifiedLogin,
  generateEntityId,
  generateUniqueUsername,
  validateCustomerRegistration,
  verifyForgotPasswordIdentity,
} from '../utils/business';
import { normalizeWhatsAppNumber } from '../utils/format';
import {
  isVoiceMuted,
  playKayyisaVoice,
  setVoiceMuted,
  stopKayyisaVoice,
} from '../utils/voice';
import { BrandLogo } from './BrandLogo';

interface AuthScreenProps {
  settings: StoreSettings;
  adminCredentials: AdminCredentials;
  customers: CustomerAccount[];
  isBusy?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onAdminLoginSuccess: () => void;
  onCustomerLoginSuccess: (customer: CustomerAccount) => void;
  onRegisterCustomer: (newCustomer: CustomerAccount) => void;
  onResetCustomerPassword: (customerId: string, newPassword: string) => void;
}

export function AuthScreen({
  settings,
  adminCredentials,
  customers,
  isBusy = false,
  isFullscreen = false,
  onToggleFullscreen,
  onAdminLoginSuccess,
  onCustomerLoginSuccess,
  onRegisterCustomer,
  onResetCustomerPassword,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [voiceMuted, setVoiceMutedState] = useState<boolean>(() => isVoiceMuted());

  // State Login (seragam untuk Pelanggan dan Admin)
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginSuccess, setLoginSuccess] = useState('');

  // State Daftar Akun Baru Pelanggan
  const [regName, setRegName] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [regErrors, setRegErrors] = useState<Record<string, string>>({});

  // State Lupa Password (Verifikasi Username & Nomor HP)
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotPass, setShowForgotPass] = useState(false);
  const [forgotError, setForgotError] = useState('');

  const generatedUsernamePreview = useMemo(() => {
    if (!regName.trim()) return '';
    return generateUniqueUsername(regName, customers, undefined, [
      adminCredentials.username,
    ]);
  }, [regName, customers, adminCredentials.username]);

  const handleToggleVoice = () => {
    if (voiceMuted) {
      setVoiceMuted(false);
      setVoiceMutedState(false);
      playKayyisaVoice('welcome', { force: true });
    } else {
      setVoiceMuted(true);
      setVoiceMutedState(true);
      stopKayyisaVoice();
    }
  };

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setLoginSuccess('');
    const result = authenticateUnifiedLogin(
      identifier,
      loginPassword,
      adminCredentials,
      customers
    );

    if (!result) {
      setLoginError('Username / Nomor HP atau password salah.');
      return;
    }

    setLoginError('');
    setIdentifier('');
    setLoginPassword('');

    if (result.role === 'admin') {
      onAdminLoginSuccess();
    } else {
      onCustomerLoginSuccess(result.customer);
    }
  };

  const handleRegisterSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    const errors = validateCustomerRegistration(
      {
        name: regName,
        address: regAddress,
        phone: regPhone,
        password: regPassword,
      },
      customers
    );

    if (Object.keys(errors).length > 0) {
      setRegErrors(errors);
      return;
    }

    const uniqueUsername = generateUniqueUsername(regName, customers, undefined, [
      adminCredentials.username,
    ]);

    const now = new Date().toISOString();
    const newCustomer: CustomerAccount = {
      id: generateEntityId('cust'),
      username: uniqueUsername,
      name: regName.trim(),
      address: regAddress.trim(),
      phone: normalizeWhatsAppNumber(regPhone),
      password: regPassword,
      avatarUrl: '',
      createdAt: now,
      updatedAt: now,
    };

    setRegErrors({});
    onRegisterCustomer(newCustomer);
  };

  const handleForgotSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    if (!forgotUsername.trim() || !forgotPhone.trim()) {
      setForgotError('Username dan Nomor HP wajib diisi untuk verifikasi.');
      return;
    }

    const matchedCustomer = verifyForgotPasswordIdentity(
      forgotUsername,
      forgotPhone,
      customers
    );

    if (!matchedCustomer) {
      setForgotError(
        'Username dan Nomor HP tidak cocok dengan data akun yang terdaftar.'
      );
      return;
    }

    if (forgotNewPassword.length < 4) {
      setForgotError('Password baru minimal 4 karakter.');
      return;
    }

    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError('Konfirmasi password baru tidak sama.');
      return;
    }

    onResetCustomerPassword(matchedCustomer.id, forgotNewPassword);
    setForgotError('');
    setIdentifier(matchedCustomer.username);
    setLoginPassword('');
    setForgotUsername('');
    setForgotPhone('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setLoginError('');
    setLoginSuccess(
      `Password akun @${matchedCustomer.username} berhasil diperbarui! Silakan login dengan password baru.`
    );
    setMode('login');
  };

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-3xl bg-white/95 backdrop-blur-md border border-pink-100 shadow-xl overflow-hidden">
        {/* Header Brand */}
        <div className="px-6 py-5 border-b border-pink-100 bg-[#FDF2F8]/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <BrandLogo
              logoUrl={settings.customLogoUrl}
              storeName={settings.storeName}
              size="md"
            />
            <div className="min-w-0">
              <h1 className="font-display text-lg font-extrabold text-[#231521] truncate">
                {settings.storeName}
              </h1>
              <p className="text-xs text-pink-700 truncate">{settings.tagline}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label={isFullscreen ? 'Keluar layar penuh' : 'Masuk layar penuh'}
                title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
                className="w-9 h-9 rounded-xl border border-pink-200 bg-white flex items-center justify-center text-pink-600 hover:bg-pink-50 transition-colors shrink-0"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleVoice}
              aria-label={
                voiceMuted
                  ? 'Aktifkan dan putar suara sambutan Kayyisa'
                  : 'Bisukan suara sambutan Kayyisa'
              }
              title={voiceMuted ? 'Putar Suara Kayyisa' : 'Bisukan Suara Kayyisa'}
              className="w-9 h-9 rounded-xl border border-pink-200 bg-white flex items-center justify-center text-pink-600 hover:bg-pink-50 transition-colors shrink-0"
            >
              {voiceMuted ? (
                <VolumeX className="w-4 h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Tab Switcher: Login | Daftar Akun Baru */}
        {mode !== 'forgot' && (
          <div className="px-6 pt-5">
            <div
              role="tablist"
              aria-label="Pilihan masuk atau daftar akun"
              className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#FDF2F8] border border-pink-100"
            >
              <button
                role="tab"
                type="button"
                aria-selected={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setLoginError('');
                }}
                className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white shadow-xs'
                    : 'text-slate-600 hover:text-pink-700'
                }`}
              >
                Login
              </button>
              <button
                role="tab"
                type="button"
                aria-selected={mode === 'register'}
                onClick={() => {
                  setMode('register');
                  setRegErrors({});
                  setLoginSuccess('');
                }}
                className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white shadow-xs'
                    : 'text-slate-600 hover:text-pink-700'
                }`}
              >
                Daftar Akun Baru
              </button>
            </div>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="p-6 space-y-4">
            <p className="text-xs text-slate-600">
              Masuk menggunakan Username atau Nomor HP dan Password akun Anda.
            </p>

            {loginSuccess && (
              <div
                role="status"
                className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginSuccess}</span>
              </div>
            )}

            {loginError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {loginError}
              </div>
            )}

            <div>
              <label
                htmlFor="login-identifier"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Username / Nomor HP
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Contoh: rianhidayat atau 0812..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-pink-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/30 focus:border-pink-500"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-700"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setForgotError('');
                    setLoginError('');
                    setLoginSuccess('');
                  }}
                  className="text-xs font-semibold text-pink-700 hover:underline"
                >
                  Lupa Password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showLoginPass ? 'text' : 'password'}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-pink-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/30 focus:border-pink-500"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPass((p) => !p)}
                  aria-label={showLoginPass ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-pink-600"
                >
                  {showLoginPass ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#FF1493] to-[#EC4899] hover:brightness-105 shadow-sm shadow-pink-500/25 transition-all disabled:opacity-70"
            >
              {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Login</span>
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="p-6 space-y-3.5">
            <p className="text-xs text-slate-600">
              Buat akun pelanggan untuk memesan, pantau riwayat, dan klaim reward bulanan.
            </p>

            <div>
              <label
                htmlFor="reg-name"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Nama Lengkap <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-name"
                  type="text"
                  value={regName}
                  onChange={(e) => {
                    setRegName(e.target.value);
                    if (regErrors.name) setRegErrors({ ...regErrors, name: '' });
                  }}
                  placeholder="Contoh: Rian Hidayat"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-pink-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/30"
                />
              </div>
              {generatedUsernamePreview && (
                <p className="mt-1.5 text-[11px] text-pink-700 flex items-center gap-1 font-medium">
                  <AtSign className="w-3 h-3 shrink-0" />
                  <span>Username otomatis:</span>
                  <span
                    className="font-mono font-bold text-[#231521]"
                    data-testid="generated-username-preview"
                  >
                    {generatedUsernamePreview}
                  </span>
                </p>
              )}
              {regErrors.name && (
                <p className="text-xs text-rose-600 mt-1" role="alert">
                  {regErrors.name}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-address"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Alamat Lengkap <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                <textarea
                  id="reg-address"
                  rows={2}
                  value={regAddress}
                  onChange={(e) => {
                    setRegAddress(e.target.value);
                    if (regErrors.address) setRegErrors({ ...regErrors, address: '' });
                  }}
                  placeholder="Jalan, nomor rumah, RT/RW, atau patokan"
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-pink-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/30"
                />
              </div>
              {regErrors.address && (
                <p className="text-xs text-rose-600 mt-1" role="alert">
                  {regErrors.address}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Nomor HP / WhatsApp <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-phone"
                  type="tel"
                  value={regPhone}
                  onChange={(e) => {
                    setRegPhone(e.target.value);
                    if (regErrors.phone) setRegErrors({ ...regErrors, phone: '' });
                  }}
                  placeholder="Contoh: 081234567890"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-pink-200 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-pink-500/30"
                />
              </div>
              {regErrors.phone && (
                <p className="text-xs text-rose-600 mt-1" role="alert">
                  {regErrors.phone}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Password <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-password"
                  type={showRegPass ? 'text' : 'password'}
                  value={regPassword}
                  onChange={(e) => {
                    setRegPassword(e.target.value);
                    if (regErrors.password) setRegErrors({ ...regErrors, password: '' });
                  }}
                  placeholder="Minimal 4 karakter"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-pink-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/30"
                />
                <button
                  type="button"
                  onClick={() => setShowRegPass((p) => !p)}
                  aria-label={showRegPass ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-pink-600"
                >
                  {showRegPass ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {regErrors.password && (
                <p className="text-xs text-rose-600 mt-1" role="alert">
                  {regErrors.password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#FF1493] to-[#EC4899] hover:brightness-105 shadow-sm shadow-pink-500/25 transition-all disabled:opacity-70"
            >
              {isBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              <span>Daftar &amp; Masuk</span>
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotSubmit} className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#FDF2F8] text-pink-600 flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-bold text-[#231521]">
                    Lupa Password Akun
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Konfirmasi dengan Username &amp; Nomor HP terdaftar
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setForgotError('');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-pink-700 hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali</span>
              </button>
            </div>

            {forgotError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {forgotError}
              </div>
            )}

            <div>
              <label
                htmlFor="forgot-username"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Username Akun <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="forgot-username"
                  type="text"
                  required
                  value={forgotUsername}
                  onChange={(e) => setForgotUsername(e.target.value)}
                  placeholder="Contoh: rianhidayat"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-pink-200 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-pink-500/30"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="forgot-phone"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Nomor HP Terdaftar <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="forgot-phone"
                  type="tel"
                  required
                  value={forgotPhone}
                  onChange={(e) => setForgotPhone(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-pink-200 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-pink-500/30"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="forgot-new-password"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Password Baru <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="forgot-new-password"
                  type={showForgotPass ? 'text' : 'password'}
                  required
                  value={forgotNewPassword}
                  onChange={(e) => setForgotNewPassword(e.target.value)}
                  placeholder="Minimal 4 karakter"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-pink-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/30"
                />
                <button
                  type="button"
                  onClick={() => setShowForgotPass((p) => !p)}
                  aria-label={showForgotPass ? 'Sembunyikan password baru' : 'Lihat password baru'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-pink-600"
                >
                  {showForgotPass ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="forgot-confirm-password"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Ulangi Password Baru <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="forgot-confirm-password"
                  type={showForgotPass ? 'text' : 'password'}
                  required
                  value={forgotConfirmPassword}
                  onChange={(e) => setForgotConfirmPassword(e.target.value)}
                  placeholder="Ketik ulang password baru"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-pink-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/30"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#FF1493] to-[#EC4899] hover:brightness-105 shadow-sm shadow-pink-500/25 transition-all disabled:opacity-70"
            >
              <KeyRound className="w-4 h-4" />
              <span>Simpan Password Baru</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
