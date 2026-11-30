import { useMemo, useState, type FormEvent } from 'react';
import {
  AtSign,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MapPin,
  Phone,
  User,
  UserPlus,
} from 'lucide-react';
import type { AdminCredentials, CustomerAccount, StoreSettings } from '../types';
import {
  authenticateUnifiedLogin,
  generateUniqueUsername,
  validateCustomerRegistration,
} from '../utils/business';
import { normalizeWhatsAppNumber } from '../utils/format';
import { BrandLogo } from './BrandLogo';

interface AuthScreenProps {
  settings: StoreSettings;
  adminCredentials: AdminCredentials;
  customers: CustomerAccount[];
  isBusy?: boolean;
  onAdminLoginSuccess: () => void;
  onCustomerLoginSuccess: (customer: CustomerAccount) => void;
  onRegisterCustomer: (newCustomer: CustomerAccount) => void;
}

export function AuthScreen({
  settings,
  adminCredentials,
  customers,
  isBusy = false,
  onAdminLoginSuccess,
  onCustomerLoginSuccess,
  onRegisterCustomer,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // State Login (seragam untuk Pelanggan dan Admin)
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginError, setLoginError] = useState('');

  // State Daftar Akun Baru Pelanggan
  const [regName, setRegName] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [regErrors, setRegErrors] = useState<Record<string, string>>({});

  const generatedUsernamePreview = useMemo(() => {
    if (!regName.trim()) return '';
    return generateUniqueUsername(regName, customers, undefined, [
      adminCredentials.username,
    ]);
  }, [regName, customers, adminCredentials.username]);

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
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
      id: `cust-${Date.now()}`,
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

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-3xl bg-white/95 backdrop-blur-md border border-pink-100 shadow-xl overflow-hidden">
        {/* Header Brand */}
        <div className="px-6 py-5 border-b border-pink-100 bg-[#FDF2F8]/90 flex items-center gap-3.5">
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

        {/* Tab Switcher: Login | Daftar Akun Baru */}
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

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="p-6 space-y-4">
            <p className="text-xs text-slate-600">
              Masuk menggunakan Username atau Nomor HP dan Password akun Anda.
            </p>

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
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Password
              </label>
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
        ) : (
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
                  <span className="font-mono font-bold text-[#231521]" data-testid="generated-username-preview">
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
      </div>
    </div>
  );
}
