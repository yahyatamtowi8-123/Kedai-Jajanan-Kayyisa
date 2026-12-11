import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Award,
  Calculator,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Maximize2,
  Megaphone,
  MessageSquare,
  Settings,
  ShoppingBag,
  Store,
  Users,
} from 'lucide-react';
import type { StoreSettings } from '../../types';
import type { SyncConnectionStatus } from '../../utils/syncStatus';
import { BrandLogo } from '../BrandLogo';
import { DraggableFloatingDock } from '../DraggableFloatingDock';

export type AdminTabId =
  | 'dashboard'
  | 'pos'
  | 'orders'
  | 'chat'
  | 'customers'
  | 'top-buyers'
  | 'finance'
  | 'announcements'
  | 'settings';

interface AdminLayoutProps {
  activeTab: AdminTabId;
  onSelectTab: (tab: AdminTabId) => void;
  pendingOrderCount: number;
  unreadChatCount?: number;
  customerCount: number;
  settings: StoreSettings;
  syncStatus: SyncConnectionStatus;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onGoToStorefront: () => void;
  onLogout: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: AdminTabId;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'pos', label: 'Pemesanan (POS)', shortLabel: 'Kasir', icon: ShoppingBag },
  { id: 'orders', label: 'Daftar Pesanan', shortLabel: 'Pesanan', icon: ClipboardList },
  { id: 'chat', label: 'Chat Pelanggan', shortLabel: 'Chat', icon: MessageSquare },
  { id: 'customers', label: 'Daftar Akun Pelanggan', shortLabel: 'Pelanggan', icon: Users },
  { id: 'top-buyers', label: 'Peringkat Pemesan', shortLabel: 'Juara', icon: Award },
  { id: 'finance', label: 'Modal, Omzet & Laba', shortLabel: 'Keuangan', icon: Calculator },
  { id: 'announcements', label: 'Pengumuman', shortLabel: 'Info', icon: Megaphone },
  { id: 'settings', label: 'Pengaturan', shortLabel: 'Atur', icon: Settings },
];

export function AdminLayout({
  activeTab,
  onSelectTab,
  pendingOrderCount,
  unreadChatCount = 0,
  customerCount,
  settings,
  syncStatus,
  isFullscreen = false,
  onToggleFullscreen,
  onGoToStorefront,
  onLogout,
  children,
}: AdminLayoutProps) {
  const [floatingMenuOpen, setFloatingMenuOpen] = useState(false);
  const contentScrollRef = useRef<HTMLDivElement>(null);
  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  useEffect(() => {
    if (contentScrollRef.current) {
      contentScrollRef.current.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    setFloatingMenuOpen(false);
  }, [activeTab]);

  const isPosTab = activeTab === 'pos';

  return (
    <div
      className={`relative z-10 min-h-screen text-[#231521] flex flex-col lg:flex-row ${
        isPosTab ? 'md:h-screen md:overflow-hidden' : 'lg:h-screen lg:overflow-hidden'
      }`}
    >
      {/* Desktop Sidebar Stationary (Tidak bergerak saat halaman digulir) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-68 lg:shrink-0 lg:h-screen border-r border-pink-100 bg-white/95 backdrop-blur-md">
        <div className="p-5 border-b border-pink-100 flex items-center gap-3 shrink-0">
          <BrandLogo
            logoUrl={settings.customLogoUrl}
            storeName={settings.storeName}
            size="md"
          />
          <div className="min-w-0">
            <p className="font-display font-bold text-sm text-[#231521] truncate">
              {settings.storeName}
            </p>
            <p className="text-xs text-pink-700 font-medium truncate">Panel Kasir &amp; Admin</p>
          </div>
        </div>

        <nav aria-label="Menu Admin" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white shadow-sm shadow-pink-500/20'
                    : 'text-slate-600 hover:bg-[#FDF2F8] hover:text-pink-700'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'orders' && pendingOrderCount > 0 && (
                  <span
                    className={`text-xs font-mono font-bold tabular-nums px-2 py-0.5 rounded-lg ${
                      active ? 'bg-white/20 text-white' : 'bg-pink-100 text-pink-800'
                    }`}
                  >
                    {pendingOrderCount}
                  </span>
                )}
                {item.id === 'chat' && unreadChatCount > 0 && (
                  <span
                    className={`text-xs font-mono font-bold tabular-nums px-2 py-0.5 rounded-lg ${
                      active ? 'bg-white/20 text-white' : 'bg-[#FF1493] text-white'
                    }`}
                  >
                    {unreadChatCount}
                  </span>
                )}
                {item.id === 'customers' && customerCount > 0 && (
                  <span
                    className={`text-xs font-mono font-bold tabular-nums px-2 py-0.5 rounded-lg ${
                      active ? 'bg-white/20 text-white' : 'bg-pink-100 text-pink-800'
                    }`}
                  >
                    {customerCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-pink-100 space-y-1.5 shrink-0">
          <button
            type="button"
            onClick={onGoToStorefront}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-pink-700 bg-[#FDF2F8] hover:bg-pink-100 transition-colors"
          >
            <Store className="w-4 h-4 shrink-0" />
            <span>Lihat Etalase</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar Admin</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area (Hanya bagian isi halaman yang bergulir di desktop; di POS hanya daftar menu yang bergulir) */}
      <div
        ref={contentScrollRef}
        data-testid="admin-scroll-container"
        className={`flex-1 flex flex-col min-w-0 ${
          isPosTab
            ? 'min-h-0 md:h-screen md:overflow-hidden'
            : 'lg:h-screen lg:overflow-y-auto pb-24 lg:pb-0'
        }`}
      >
        <header className="sticky top-0 z-20 shrink-0 bg-white/85 backdrop-blur-md border-b border-pink-100 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <BrandLogo
                logoUrl={settings.customLogoUrl}
                storeName={settings.storeName}
                size="sm"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-pink-700 font-medium truncate">
                {settings.storeName} / Admin
              </p>
              <h1 className="font-display text-base sm:text-xl font-bold text-[#231521] truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleFullscreen && !isFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label="Masuk layar penuh"
                title="Layar Penuh"
                className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-[#FDF2F8] transition-colors whitespace-nowrap"
              >
                <Maximize2 className="w-4 h-4" />
                <span className="hidden sm:inline">Layar Penuh</span>
              </button>
            )}
            <button
              type="button"
              onClick={onGoToStorefront}
              aria-label="Lihat Etalase Toko"
              className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-3.5 sm:py-2 rounded-xl border border-pink-200 bg-[#FDF2F8] text-xs font-semibold text-pink-700 hover:bg-pink-100 transition-colors whitespace-nowrap"
            >
              <Store className="w-4 h-4" />
              <span className="hidden sm:inline">Lihat Etalase</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Keluar dari panel admin"
              className="lg:hidden inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        <main
          className={
            isPosTab
              ? 'flex-1 min-h-0 flex flex-col p-3 sm:p-5 max-w-6xl w-full mx-auto md:overflow-hidden'
              : 'flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto'
          }
        >
          {children}
        </main>
      </div>

      {/* Tombol Menu Bulat Mengambang untuk HP & Tablet (Diam Saat Gulir & Bisa Digeser ke Mana Pun) */}
      <DraggableFloatingDock
        ariaLabel="Menu mengambang admin"
        menuTitle="Menu Admin Kayyisa"
        storageKey="kayyisa_float_pos_admin_v1"
        syncStatus={syncStatus}
        badgeCount={pendingOrderCount + unreadChatCount}
        isOpen={floatingMenuOpen}
        onToggleOpen={() => setFloatingMenuOpen((prev) => !prev)}
        onCloseMenu={() => setFloatingMenuOpen(false)}
        popoverHeight={390}
      >
        <div className="grid grid-cols-2 gap-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFloatingMenuOpen(false);
                  onSelectTab(item.id);
                }}
                aria-label={item.label}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold transition-all text-left ${
                  active
                    ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white shadow-sm'
                    : 'bg-[#FDF2F8]/70 text-slate-700 hover:bg-pink-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.shortLabel}</span>
                {item.id === 'orders' && pendingOrderCount > 0 && (
                  <span
                    className={`ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      active ? 'bg-white/25 text-white' : 'bg-pink-200 text-pink-800'
                    }`}
                  >
                    {pendingOrderCount}
                  </span>
                )}
                {item.id === 'chat' && unreadChatCount > 0 && (
                  <span
                    className={`ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      active ? 'bg-white/25 text-white' : 'bg-[#FF1493] text-white'
                    }`}
                  >
                    {unreadChatCount}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setFloatingMenuOpen(false);
              onGoToStorefront();
            }}
            aria-label="Lihat Etalase"
            className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold bg-[#FDF2F8] text-pink-700 hover:bg-pink-100 transition-colors text-left"
          >
            <Store className="w-4 h-4 shrink-0" />
            <span className="truncate">Etalase</span>
          </button>

          {onToggleFullscreen && !isFullscreen && (
            <button
              type="button"
              onClick={() => {
                setFloatingMenuOpen(false);
                onToggleFullscreen();
              }}
              aria-label="Masuk layar penuh"
              className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold bg-white border border-pink-200 text-pink-700 hover:bg-[#FDF2F8] transition-colors text-left"
            >
              <Maximize2 className="w-4 h-4 shrink-0" />
              <span className="truncate">Layar Penuh</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setFloatingMenuOpen(false);
              onLogout();
            }}
            aria-label="Keluar Admin"
            className="col-span-2 flex items-center justify-center gap-2 px-3 py-2 rounded-2xl text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar Admin</span>
          </button>
        </div>
      </DraggableFloatingDock>
    </div>
  );
}
