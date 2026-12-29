import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Cloud, Database, Menu, X } from 'lucide-react';
import {
  clampFloatingPosition,
  computePopoverAnchor,
  getDefaultFloatingPosition,
  loadSavedFloatingPosition,
  saveFloatingPosition,
  type FloatingPosition,
} from '../utils/floatingPosition';
import type { ServiceSyncState, SyncConnectionStatus } from '../utils/syncStatus';

interface DraggableFloatingDockProps {
  ariaLabel: string;
  menuTitle: string;
  storageKey: string;
  syncStatus: SyncConnectionStatus;
  showSyncStatus?: boolean;
  badgeCount?: number;
  isOpen: boolean;
  onToggleOpen: () => void;
  onCloseMenu: () => void;
  popoverWidth?: number;
  popoverHeight?: number;
  children: ReactNode;
}

const DRAG_THRESHOLD_PX = 5;
const BUTTON_SIZE_PX = 56;

function getDotColorClass(state: ServiceSyncState): string {
  if (state === 'online') return 'bg-emerald-500';
  if (state === 'syncing') return 'bg-amber-400 animate-pulse';
  return 'bg-rose-500';
}

function getBadgeStyleClass(state: ServiceSyncState): string {
  if (state === 'online') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (state === 'syncing') return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-rose-50 text-rose-700 border-rose-200';
}

export function DraggableFloatingDock({
  ariaLabel,
  menuTitle,
  storageKey,
  syncStatus,
  showSyncStatus = true,
  badgeCount = 0,
  isOpen,
  onToggleOpen,
  onCloseMenu,
  popoverWidth = 310,
  popoverHeight = 310,
  children,
}: DraggableFloatingDockProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<FloatingPosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const positionRef = useRef<FloatingPosition | null>(null);
  positionRef.current = position;

  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const syncClampedPosition = useCallback(
    (candidate?: FloatingPosition | null) => {
      if (typeof window === 'undefined') return;
      const el = buttonRef.current;
      const rect = el?.getBoundingClientRect();
      const width = rect && rect.width > 0 ? rect.width : BUTTON_SIZE_PX;
      const height = rect && rect.height > 0 ? rect.height : BUTTON_SIZE_PX;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const base =
        candidate ??
        positionRef.current ??
        loadSavedFloatingPosition(storageKey) ??
        getDefaultFloatingPosition({
          width,
          height,
          viewportWidth: vw,
          viewportHeight: vh,
          bottomMargin: 16,
        });

      const clamped = clampFloatingPosition({
        x: base.x,
        y: base.y,
        width,
        height,
        viewportWidth: vw,
        viewportHeight: vh,
        margin: 10,
      });

      positionRef.current = clamped;
      setPosition((prev) =>
        prev && prev.x === clamped.x && prev.y === clamped.y ? prev : clamped
      );
    },
    [storageKey]
  );

  useLayoutEffect(() => {
    syncClampedPosition();
  }, [syncClampedPosition]);

  useEffect(() => {
    const handleResize = () => syncClampedPosition();
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [syncClampedPosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMenu();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onCloseMenu]);

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const el = buttonRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const width = rect.width || BUTTON_SIZE_PX;
    const height = rect.height || BUTTON_SIZE_PX;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const originX = positionRef.current ? positionRef.current.x : rect.left;
    const originY = positionRef.current ? positionRef.current.y : rect.top;
    const pointerId = e.pointerId;
    let moved = false;
    let latestPos: FloatingPosition = { x: originX, y: originY };
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    try {
      el.setPointerCapture(pointerId);
    } catch {
      // Abaikan jika browser tidak mendukung setPointerCapture
    }

    const applyTransform = () => {
      rafRef.current = null;
      const target = buttonRef.current;
      if (!target) return;
      target.style.left = '0px';
      target.style.top = '0px';
      target.style.bottom = 'auto';
      target.style.transform = `translate3d(${latestPos.x}px, ${latestPos.y}px, 0) scale(1.06)`;
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - startClientX;
      const dy = moveEvent.clientY - startClientY;

      if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
        return;
      }

      if (!moved) {
        moved = true;
        suppressClickRef.current = true;
        setIsDragging(true);
        el.style.transition = 'none';
      }

      moveEvent.preventDefault();
      const next = clampFloatingPosition({
        x: originX + dx,
        y: originY + dy,
        width,
        height,
        viewportWidth,
        viewportHeight,
        margin: 10,
      });

      latestPos = next;
      positionRef.current = next;

      // Update posisi langsung pada GPU compositor agar 100% responsif tanpa delay re-render React
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(applyTransform);
      }
    };

    const handlePointerEnd = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);

      try {
        if (el.hasPointerCapture(pointerId)) {
          el.releasePointerCapture(pointerId);
        }
      } catch {
        // Abaikan
      }

      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      if (moved) {
        el.style.transition = '';
        el.style.left = '0px';
        el.style.top = '0px';
        el.style.bottom = 'auto';
        el.style.transform = `translate3d(${latestPos.x}px, ${latestPos.y}px, 0)`;
        setPosition(latestPos);
        setIsDragging(false);
        saveFloatingPosition(storageKey, latestPos);
        if (suppressTimerRef.current !== null) {
          window.clearTimeout(suppressTimerRef.current);
        }
        suppressTimerRef.current = window.setTimeout(() => {
          suppressClickRef.current = false;
          suppressTimerRef.current = null;
        }, 90);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
  };

  const handleClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    onToggleOpen();
  };

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const clampedPopoverW = Math.min(Math.round(vw * 0.92), popoverWidth);
  const dockRect = position
    ? { left: position.x, top: position.y, width: BUTTON_SIZE_PX, height: BUTTON_SIZE_PX }
    : null;
  const anchor = computePopoverAnchor({
    dockRect,
    popoverWidth: clampedPopoverW,
    popoverHeight,
    viewportWidth: vw,
    viewportHeight: vh,
    gap: 12,
    margin: 12,
  });

  const syncTitle = `Firebase: ${syncStatus.firebaseLabel} · Spreadsheet: ${syncStatus.spreadsheetLabel}`;

  const content = (
    <>
      {isOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px]"
          onClick={onCloseMenu}
        >
          <div
            role="dialog"
            aria-label={menuTitle}
            onClick={(e) => e.stopPropagation()}
            style={{ left: `${anchor.x}px`, top: `${anchor.y}px`, width: `${clampedPopoverW}px` }}
            className="fixed rounded-3xl bg-white/95 backdrop-blur-md border border-pink-200 shadow-2xl p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="font-display text-xs font-bold text-pink-700 truncate">
                {menuTitle}
              </span>
              <button
                type="button"
                onClick={onCloseMenu}
                aria-label="Tutup daftar menu"
                className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-500 hover:bg-pink-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Indikator Status Sinkronisasi Firebase & Google Spreadsheet (Khusus Admin) */}
            {showSyncStatus && (
              <div
                data-testid="floating-sync-details"
                className="grid grid-cols-2 gap-1.5"
              >
                <div
                  title={syncStatus.firebaseDetail}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold ${getBadgeStyleClass(
                    syncStatus.firebaseState
                  )}`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${getDotColorClass(
                      syncStatus.firebaseState
                    )}`}
                  />
                  <Cloud className="w-3 h-3 shrink-0" />
                  <span className="truncate">Firebase: {syncStatus.firebaseLabel}</span>
                </div>

                <div
                  title={syncStatus.spreadsheetDetail}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold ${getBadgeStyleClass(
                    syncStatus.spreadsheetState
                  )}`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${getDotColorClass(
                      syncStatus.spreadsheetState
                    )}`}
                  />
                  <Database className="w-3 h-3 shrink-0" />
                  <span className="truncate">Sheet: {syncStatus.spreadsheetLabel}</span>
                </div>
              </div>
            )}

            {children}
          </div>
        </div>
      )}

      {/* Tombol Menu Bulat Mengambang (Agak Transparan Saat Tidak Diklik agar Tidak Menutupi Objek) */}
      <button
        ref={buttonRef}
        type="button"
        aria-label={showSyncStatus ? `${ariaLabel} (${syncTitle})` : ariaLabel}
        aria-expanded={isOpen}
        title={
          showSyncStatus
            ? `${ariaLabel} · Geser ke mana saja · ${syncTitle}`
            : `${ariaLabel} · Geser ke mana saja`
        }
        onPointerDown={handlePointerDown}
        onClick={handleClick}
        style={
          position
            ? {
                left: '0px',
                top: '0px',
                transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
              }
            : { left: '50%', bottom: '16px', transform: 'translateX(-50%)' }
        }
        className={`lg:hidden fixed z-40 w-14 h-14 rounded-full text-white flex items-center justify-center touch-none select-none will-change-transform ${
          isDragging
            ? 'transition-none opacity-100 bg-gradient-to-br from-[#FF1493] to-[#EC4899] border-2 border-white cursor-grabbing ring-4 ring-[#FF1493]/30 shadow-2xl'
            : isOpen
            ? 'transition-opacity transition-shadow duration-150 opacity-100 bg-gradient-to-br from-[#FF1493] to-[#EC4899] border-2 border-white cursor-pointer shadow-xl shadow-pink-500/35'
            : 'transition-opacity transition-shadow duration-150 opacity-60 hover:opacity-95 bg-[#FF1493]/65 backdrop-blur-sm border border-white/75 cursor-grab shadow-lg shadow-pink-500/20'
        }`}
      >
        {isOpen ? (
          <X className="w-6 h-6 shrink-0" />
        ) : (
          <Menu className="w-6 h-6 shrink-0" />
        )}

        {/* Badge jumlah item keranjang / pesanan pending */}
        {badgeCount > 0 && !isOpen && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-slate-900/90 text-white text-[10px] font-mono font-bold flex items-center justify-center border border-white/90 tabular-nums">
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}

        {/* Indikator kecil Status Sinkronisasi Firebase & Spreadsheet (Khusus Admin) */}
        {showSyncStatus && (
          <span
            data-testid="floating-sync-indicator"
            aria-hidden="true"
            className={`absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full border shadow-xs flex items-center gap-1 transition-colors ${
              isOpen || isDragging
                ? 'bg-white/95 border-pink-200'
                : 'bg-white/75 border-pink-200/75'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${getDotColorClass(
                syncStatus.firebaseState
              )}`}
            />
            <span
              className={`w-2 h-2 rounded-full ${getDotColorClass(
                syncStatus.spreadsheetState
              )}`}
            />
          </span>
        )}
      </button>
    </>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
}
