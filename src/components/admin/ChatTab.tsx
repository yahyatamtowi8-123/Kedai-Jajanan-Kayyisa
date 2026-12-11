import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowLeft,
  CheckSquare,
  MessageSquare,
  Phone,
  Search,
  Square,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatThread } from '../../types';
import {
  LONG_PRESS_SELECT_MS,
  countTotalUnreadForAdmin,
  selectUniqueThreadIds,
  toggleThreadSelection,
} from '../../utils/chat';
import { formatDateTime } from '../../utils/format';
import type { VoiceNoteDraft } from '../../utils/voiceNote';
import { ChatComposerBar } from '../ChatComposerBar';
import { ChatMessageList } from '../ChatMessageList';

interface ChatTabProps {
  threads: ChatThread[];
  selectedThreadId: string | null;
  messages: ChatMessage[];
  storeName: string;
  onSelectThread: (threadId: string | null) => void;
  onSendMessage: (
    thread: ChatThread,
    payload: { text?: string; voiceNote?: VoiceNoteDraft }
  ) => Promise<void>;
  onEditMessage: (
    thread: ChatThread,
    message: ChatMessage,
    nextText: string
  ) => Promise<void>;
  onDeleteMessage: (thread: ChatThread, message: ChatMessage) => Promise<void>;
  onDeleteThread: (threadId: string) => Promise<void>;
  onDeleteThreadsBulk: (threadIds: string[]) => Promise<void>;
}

export function ChatTab({
  threads,
  selectedThreadId,
  messages,
  storeName,
  onSelectThread,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onDeleteThread,
  onDeleteThreadsBulk,
}: ChatTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedThreadIds, setSelectedThreadIds] = useState<string[]>([]);
  const [confirmDeleteThreadId, setConfirmDeleteThreadId] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickThreadIdRef = useRef<string | null>(null);

  const isSelectionMode = selectedThreadIds.length > 0;
  const totalUnread = useMemo(() => countTotalUnreadForAdmin(threads), [threads]);

  // Sinkronkan ID terpilih jika ada thread yang sudah terhapus dari snapshot real-time
  useEffect(() => {
    const validIds = new Set(threads.map((t) => t.id));
    setSelectedThreadIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
    if (confirmDeleteThreadId && !validIds.has(confirmDeleteThreadId)) {
      setConfirmDeleteThreadId(null);
    }
  }, [threads, confirmDeleteThreadId]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.customerName.toLowerCase().includes(q) ||
        t.lastMessageText.toLowerCase().includes(q) ||
        (t.customerPhone || '').toLowerCase().includes(q)
    );
  }, [threads, searchQuery]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) || null,
    [threads, selectedThreadId]
  );

  const allFilteredSelected =
    filteredThreads.length > 0 &&
    filteredThreads.every((t) => selectedThreadIds.includes(t.id));

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pointerStartRef.current = null;
  };

  const handleThreadPointerDown = (
    threadId: string,
    e: ReactPointerEvent<HTMLButtonElement>
  ) => {
    if (e.button && e.button !== 0) return;
    clearLongPressTimer();
    pointerStartRef.current = { x: e.clientX, y: e.clientY };

    longPressTimerRef.current = setTimeout(() => {
      longPressTimerRef.current = null;
      suppressClickThreadIdRef.current = threadId;
      setConfirmDeleteThreadId(null);
      setConfirmBulkDelete(false);
      setDeleteError(null);
      setSelectedThreadIds((prev) =>
        prev.includes(threadId) ? prev : [...prev, threadId]
      );
    }, LONG_PRESS_SELECT_MS);
  };

  const handleThreadPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!pointerStartRef.current || longPressTimerRef.current === null) return;
    const dx = Math.abs(e.clientX - pointerStartRef.current.x);
    const dy = Math.abs(e.clientY - pointerStartRef.current.y);
    if (dx > 8 || dy > 8) {
      clearLongPressTimer();
    }
  };

  const handleThreadClick = (threadId: string) => {
    if (suppressClickThreadIdRef.current === threadId) {
      suppressClickThreadIdRef.current = null;
      return;
    }

    if (isSelectionMode) {
      setConfirmBulkDelete(false);
      setSelectedThreadIds((prev) => toggleThreadSelection(prev, threadId));
      return;
    }

    setConfirmDeleteThreadId(null);
    setDeleteError(null);
    onSelectThread(threadId);
  };

  const handleExitSelectionMode = () => {
    setSelectedThreadIds([]);
    setConfirmBulkDelete(false);
    setDeleteError(null);
  };

  const handleToggleSelectAll = () => {
    setConfirmBulkDelete(false);
    if (allFilteredSelected) {
      setSelectedThreadIds([]);
    } else {
      setSelectedThreadIds(selectUniqueThreadIds(filteredThreads));
    }
  };

  const handleConfirmSingleThreadDelete = async (threadId: string) => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteThread(threadId);
      setConfirmDeleteThreadId(null);
    } catch {
      setDeleteError('Gagal menghapus chat pelanggan. Periksa koneksi lalu coba lagi.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmBulkThreadDelete = async () => {
    if (selectedThreadIds.length === 0) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteThreadsBulk(selectedThreadIds);
      setSelectedThreadIds([]);
      setConfirmBulkDelete(false);
    } catch {
      setDeleteError('Sebagian chat gagal dihapus. Periksa koneksi lalu coba lagi.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      data-testid="admin-chat-tab"
      className="grid grid-cols-1 md:grid-cols-[320px_1fr] lg:grid-cols-[350px_1fr] gap-4 min-h-[540px] md:h-[calc(100vh-148px)] md:max-h-[780px]"
    >
      {/* Panel Kiri: Daftar Chat Pelanggan */}
      <section
        aria-label="Daftar percakapan pembeli"
        className={`rounded-3xl border border-pink-100 bg-white/95 shadow-xs flex flex-col overflow-hidden ${
          activeThread && !isSelectionMode ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Header Daftar Chat / Bar Mode Pilih Banyak */}
        {isSelectionMode ? (
          <div
            data-testid="chat-selection-bar"
            className="px-4 py-3 border-b border-pink-200 bg-[#FDF2F8] space-y-2.5 shrink-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs sm:text-sm font-extrabold text-[#231521] tabular-nums">
                {selectedThreadIds.length} chat ditandai
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  disabled={isDeleting}
                  className="px-2.5 py-1 rounded-lg bg-white border border-pink-200 text-[11px] font-semibold text-pink-700 hover:bg-pink-50 transition-colors"
                >
                  {allFilteredSelected ? 'Lepas Semua' : 'Pilih Semua'}
                </button>
                <button
                  type="button"
                  onClick={handleExitSelectionMode}
                  disabled={isDeleting}
                  data-testid="cancel-selection-btn"
                  aria-label="Batal mode pilih chat"
                  className="w-7 h-7 rounded-lg bg-white border border-pink-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {confirmBulkDelete ? (
              <div className="rounded-xl bg-white border border-rose-200 px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-rose-700">
                  Hapus {selectedThreadIds.length} chat?
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void handleConfirmBulkThreadDelete();
                    }}
                    disabled={isDeleting}
                    data-testid="confirm-bulk-delete-btn"
                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 disabled:opacity-60"
                  >
                    {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmBulkDelete(false)}
                    disabled={isDeleting}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold hover:bg-slate-200"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] text-slate-600">
                  Klik chat lain untuk menambah tanda pilihan
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(true)}
                  disabled={isDeleting}
                  data-testid="bulk-delete-threads-btn"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus ({selectedThreadIds.length})</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="px-4 py-3.5 border-b border-pink-100 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2 min-h-[28px]">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="w-4 h-4 text-[#FF1493] shrink-0" />
                <h2 className="font-display text-sm font-extrabold text-[#231521] truncate">
                  Chat Pelanggan
                </h2>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold tabular-nums shrink-0">
                <span className="px-2 py-0.5 rounded-lg bg-[#FDF2F8] text-pink-700 border border-pink-200">
                  {threads.length}
                </span>
                {totalUnread > 0 && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#FF1493] text-white">
                    {totalUnread} baru
                  </span>
                )}
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-pink-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="admin-chat-search" className="sr-only">
                Cari obrolan pembeli
              </label>
              <input
                id="admin-chat-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau isi pesan..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-pink-200 bg-[#FDF2F8]/55 text-xs focus:outline-none focus:bg-white focus:ring-2 focus:ring-pink-400/30"
              />
            </div>

            {threads.length > 0 && (
              <p className="text-[10px] text-slate-400 leading-tight">
                Klik tahan lama pada chat untuk menandai &amp; hapus banyak sekaligus
              </p>
            )}
          </div>
        )}

        {deleteError && (
          <div
            role="alert"
            className="mx-3 mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700 shrink-0"
          >
            {deleteError}
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-pink-50">
          {filteredThreads.length === 0 ? (
            <div className="py-12 px-5 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-pink-300 mx-auto" />
              <p className="text-xs font-bold text-[#231521]">
                {threads.length === 0
                  ? 'Belum ada pesan dari pembeli'
                  : 'Obrolan tidak ditemukan'}
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {threads.length === 0
                  ? 'Saat pelanggan mengirim chat dari etalase, daftar percakapan muncul di sini secara real-time.'
                  : 'Coba kata kunci pencarian lain.'}
              </p>
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const isOpened = thread.id === activeThread?.id;
              const isChecked = selectedThreadIds.includes(thread.id);
              const isConfirmingThisDelete = confirmDeleteThreadId === thread.id;
              const unread = Math.max(0, Number(thread.unreadForAdmin) || 0);

              return (
                <div
                  key={thread.id}
                  data-testid={`chat-thread-row-${thread.id}`}
                  className={`transition-colors ${
                    isChecked
                      ? 'bg-pink-100/80 border-l-4 border-[#FF1493]'
                      : isOpened
                        ? 'bg-[#FDF2F8] border-l-4 border-[#FF1493]'
                        : 'hover:bg-pink-50/55'
                  }`}
                >
                  <div className="flex items-center gap-1.5 pr-2.5">
                    <button
                      type="button"
                      onPointerDown={(e) => handleThreadPointerDown(thread.id, e)}
                      onPointerMove={handleThreadPointerMove}
                      onPointerUp={clearLongPressTimer}
                      onPointerLeave={clearLongPressTimer}
                      onPointerCancel={clearLongPressTimer}
                      onContextMenu={(e) => e.preventDefault()}
                      onClick={() => handleThreadClick(thread.id)}
                      data-testid={`chat-thread-${thread.id}`}
                      aria-pressed={isSelectionMode ? isChecked : undefined}
                      aria-label={
                        isSelectionMode
                          ? `${isChecked ? 'Batalkan tanda' : 'Tandai'} obrolan ${thread.customerName}`
                          : `Buka obrolan ${thread.customerName}${
                              unread > 0 ? `, ${unread} pesan belum dibaca` : ''
                            }`
                      }
                      className="flex-1 min-w-0 px-3.5 py-3 text-left flex items-start gap-2.5 select-none"
                    >
                      {isSelectionMode ? (
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isChecked
                              ? 'bg-[#FF1493] text-white'
                              : 'bg-white border border-pink-200 text-pink-400'
                          }`}
                        >
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </div>
                      ) : (
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isOpened
                              ? 'bg-gradient-to-br from-[#FF1493] to-[#EC4899] text-white'
                              : 'bg-pink-100 text-pink-700'
                          }`}
                        >
                          <User className="w-4 h-4" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xs font-bold text-[#231521] truncate">
                            {thread.customerName}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                            {formatDateTime(thread.lastMessageAt)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] text-slate-600 truncate">
                            {thread.lastMessageSender === 'admin' ? 'Anda: ' : ''}
                            {thread.lastMessageText}
                          </p>
                          {unread > 0 && !isSelectionMode && (
                            <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#FF1493] text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0 tabular-nums">
                              {unread}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                          <span className="font-semibold text-pink-700">
                            {thread.participantType === 'customer' ? 'Akun Terdaftar' : 'Tamu'}
                          </span>
                          {thread.customerPhone && (
                            <span className="truncate">· {thread.customerPhone}</span>
                          )}
                        </div>
                      </div>
                    </button>

                    {!isSelectionMode && !isConfirmingThisDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setConfirmDeleteThreadId(thread.id);
                        }}
                        data-testid={`delete-thread-btn-${thread.id}`}
                        aria-label={`Hapus chat ${thread.customerName}`}
                        title={`Hapus chat ${thread.customerName}`}
                        className="w-8 h-8 rounded-xl border border-pink-100 bg-white text-rose-500 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 flex items-center justify-center shrink-0 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {isConfirmingThisDelete && (
                    <div className="mx-3 mb-2.5 rounded-xl border border-rose-200 bg-rose-50/90 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-rose-800 truncate">
                        Hapus chat {thread.customerName}?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            void handleConfirmSingleThreadDelete(thread.id);
                          }}
                          disabled={isDeleting}
                          data-testid={`confirm-delete-thread-${thread.id}`}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 disabled:opacity-60"
                        >
                          {isDeleting ? '...' : 'Ya'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteThreadId(null)}
                          disabled={isDeleting}
                          className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-slate-700 text-[11px] font-semibold hover:bg-slate-50"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Panel Kanan: Ruang Percakapan Aktif */}
      <section
        aria-label="Ruang percakapan aktif"
        className={`rounded-3xl border border-pink-100 bg-[#FDF2F8]/65 shadow-xs flex flex-col overflow-hidden ${
          activeThread && !isSelectionMode ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!activeThread ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-2.5 bg-white/70">
            <div className="w-14 h-14 rounded-2xl bg-[#FDF2F8] border border-pink-200 flex items-center justify-center text-[#FF1493]">
              <MessageSquare className="w-7 h-7" />
            </div>
            <h3 className="font-display text-base font-bold text-[#231521]">
              Pilih Obrolan Pembeli
            </h3>
            <p className="text-xs text-slate-600 max-w-sm leading-relaxed">
              Pilih salah satu pembeli di sebelah kiri untuk membalas teks atau pesan suara secara
              real-time, maupun menghapus riwayat obrolan.
            </p>
          </div>
        ) : (
          <>
            {/* Header Obrolan Terpilih */}
            <div className="px-4 py-3.5 bg-white border-b border-pink-100 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectThread(null)}
                  aria-label="Kembali ke daftar chat"
                  className="md:hidden w-8 h-8 rounded-xl border border-pink-200 bg-white flex items-center justify-center text-pink-700 hover:bg-pink-50 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF1493] to-[#EC4899] text-white flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-sm font-extrabold text-[#231521] truncate">
                      {activeThread.customerName}
                    </h3>
                    <span className="px-1.5 py-0.5 rounded-md bg-[#FDF2F8] border border-pink-200 text-[10px] font-bold text-pink-700 shrink-0">
                      {activeThread.participantType === 'customer' ? 'Member' : 'Tamu'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate mt-0.5">
                    {activeThread.customerPhone ? (
                      <>
                        <Phone className="w-3 h-3 text-pink-500 shrink-0" />
                        <span>{activeThread.customerPhone}</span>
                      </>
                    ) : (
                      <span>Obrolan langsung · {storeName}</span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Real-time</span>
                </span>

                {confirmDeleteThreadId === activeThread.id ? (
                  <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-xl px-2 py-1">
                    <span className="text-[10px] font-bold text-rose-700">Hapus?</span>
                    <button
                      type="button"
                      onClick={() => {
                        void handleConfirmSingleThreadDelete(activeThread.id);
                      }}
                      disabled={isDeleting}
                      className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-bold hover:bg-rose-700"
                    >
                      Ya
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteThreadId(null)}
                      disabled={isDeleting}
                      className="px-2 py-0.5 rounded-lg bg-white text-slate-700 text-[10px] font-semibold border border-rose-200"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError(null);
                      setConfirmDeleteThreadId(activeThread.id);
                    }}
                    data-testid="active-thread-delete-btn"
                    aria-label={`Hapus chat ${activeThread.customerName}`}
                    title={`Hapus chat ${activeThread.customerName}`}
                    className="w-9 h-9 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-600 hover:bg-rose-100 flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <ChatMessageList
              messages={messages}
              actorRole="admin"
              emptyTitle="Belum ada isi pesan di utas ini"
              emptyDescription="Kirim sapaan teks atau voice note untuk pelanggan ini."
              onEditMessage={(msg, nextText) =>
                onEditMessage(activeThread, msg, nextText)
              }
              onDeleteMessage={(msg) => onDeleteMessage(activeThread, msg)}
            />

            <ChatComposerBar
              inputId="admin-chat-reply-input"
              inputLabel={`Balas pesan ke ${activeThread.customerName}`}
              placeholder={`Balas ke ${activeThread.customerName}...`}
              sendAriaLabel="Kirim balasan ke pembeli"
              sendTestId="admin-chat-send-btn"
              resetTrigger={activeThread.id}
              helperText="Enter untuk kirim · Klik mic 1x untuk rekam suara"
              onSend={(payload) => onSendMessage(activeThread, payload)}
            />
          </>
        )}
      </section>
    </div>
  );
}
