import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowLeft,
  MessageSquare,
  Phone,
  Search,
  Send,
  User,
} from 'lucide-react';
import type { ChatMessage, ChatThread } from '../../types';
import {
  CHAT_MESSAGE_MAX_LENGTH,
  countTotalUnreadForAdmin,
  validateChatMessageText,
} from '../../utils/chat';
import { formatDateTime } from '../../utils/format';
import { ChatMessageList } from '../ChatMessageList';

interface ChatTabProps {
  threads: ChatThread[];
  selectedThreadId: string | null;
  messages: ChatMessage[];
  storeName: string;
  onSelectThread: (threadId: string | null) => void;
  onSendMessage: (thread: ChatThread, text: string) => Promise<void>;
  onEditMessage: (
    thread: ChatThread,
    message: ChatMessage,
    nextText: string
  ) => Promise<void>;
  onDeleteMessage: (thread: ChatThread, message: ChatMessage) => Promise<void>;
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
}: ChatTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalUnread = useMemo(() => countTotalUnreadForAdmin(threads), [threads]);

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

  const sendReply = async () => {
    if (!activeThread) return;
    const check = validateChatMessageText(replyDraft);
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }
    setIsSending(true);
    setErrorMsg(null);
    try {
      await onSendMessage(activeThread, check.text);
      setReplyDraft('');
    } catch {
      setErrorMsg('Balasan gagal dikirim. Periksa koneksi internet lalu coba lagi.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendReply();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendReply();
    }
  };

  return (
    <div
      data-testid="admin-chat-tab"
      className="grid grid-cols-1 md:grid-cols-[310px_1fr] lg:grid-cols-[340px_1fr] gap-4 min-h-[540px] md:h-[calc(100vh-140px)]"
    >
      {/* Daftar Utas Pelanggan & Pembeli */}
      <section
        aria-label="Daftar percakapan pembeli"
        className={`rounded-3xl border border-pink-100 bg-white/95 shadow-xs flex flex-col overflow-hidden ${
          activeThread ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-pink-100 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#FF1493]" />
              <h2 className="font-display text-sm font-extrabold text-[#231521]">
                Chat Pelanggan
              </h2>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold tabular-nums">
              <span className="px-2 py-0.5 rounded-lg bg-[#FDF2F8] text-pink-700 border border-pink-200">
                {threads.length} obrolan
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
              placeholder="Cari nama pembeli atau isi pesan..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-pink-200 bg-[#FDF2F8]/50 text-xs focus:outline-none focus:bg-white focus:ring-2 focus:ring-pink-400/30"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-pink-50">
          {filteredThreads.length === 0 ? (
            <div className="py-12 px-5 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-pink-300 mx-auto" />
              <p className="text-xs font-bold text-[#231521]">
                {threads.length === 0
                  ? 'Belum ada pesan dari pembeli'
                  : 'Obrolan tidak ditemukan'}
              </p>
              <p className="text-[11px] text-slate-500">
                {threads.length === 0
                  ? 'Saat pelanggan mengirim chat dari etalase, daftar percakapan muncul di sini secara real-time.'
                  : 'Coba kata kunci pencarian lain.'}
              </p>
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const selected = thread.id === activeThread?.id;
              const unread = Math.max(0, Number(thread.unreadForAdmin) || 0);
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => onSelectThread(thread.id)}
                  data-testid={`chat-thread-${thread.id}`}
                  aria-label={`Buka obrolan ${thread.customerName}${
                    unread > 0 ? `, ${unread} pesan belum dibaca` : ''
                  }`}
                  className={`w-full px-4 py-3 text-left transition-colors flex items-start gap-3 ${
                    selected
                      ? 'bg-[#FDF2F8] border-l-4 border-[#FF1493]'
                      : 'hover:bg-pink-50/60'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      selected
                        ? 'bg-gradient-to-br from-[#FF1493] to-[#EC4899] text-white'
                        : 'bg-pink-100 text-pink-700'
                    }`}
                  >
                    <User className="w-4 h-4" />
                  </div>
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
                      {unread > 0 && (
                        <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#FF1493] text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {unread}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400">
                      <span className="font-semibold text-pink-700">
                        {thread.participantType === 'customer' ? 'Akun Terdaftar' : 'Pembeli Tamu'}
                      </span>
                      {thread.customerPhone && (
                        <span className="truncate">· {thread.customerPhone}</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Panel Isi Percakapan Aktif */}
      <section
        aria-label="Ruang percakapan aktif"
        className={`rounded-3xl border border-pink-100 bg-[#FDF2F8]/60 shadow-xs flex flex-col overflow-hidden ${
          activeThread ? 'flex' : 'hidden md:flex'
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
            <p className="text-xs text-slate-600 max-w-sm">
              Pilih salah satu pembeli di sebelah kiri untuk membalas pertanyaan secara real-time,
              termasuk mengedit atau menghapus pesan yang sudah terkirim.
            </p>
          </div>
        ) : (
          <>
            {/* Header Obrolan Terpilih */}
            <div className="px-4 py-3 bg-white border-b border-pink-100 flex items-center justify-between gap-3 shrink-0">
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
                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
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

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700 shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Real-time</span>
              </span>
            </div>

            <ChatMessageList
              messages={messages}
              actorRole="admin"
              emptyTitle="Belum ada isi pesan di utas ini"
              emptyDescription="Kirim sapaan atau info pesanan untuk pelanggan ini."
              onEditMessage={(msg, nextText) =>
                onEditMessage(activeThread, msg, nextText)
              }
              onDeleteMessage={(msg) => onDeleteMessage(activeThread, msg)}
            />

            <form
              onSubmit={handleSubmit}
              className="p-3 sm:p-4 bg-white border-t border-pink-100 space-y-2 shrink-0"
            >
              {errorMsg && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {errorMsg}
                </p>
              )}
              <div className="flex items-end gap-2">
                <div className="flex-1 min-w-0">
                  <label htmlFor="admin-chat-reply-input" className="sr-only">
                    Balas pesan ke {activeThread.customerName}
                  </label>
                  <textarea
                    id="admin-chat-reply-input"
                    rows={2}
                    maxLength={CHAT_MESSAGE_MAX_LENGTH}
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={isSending}
                    placeholder={`Balas ke ${activeThread.customerName}...`}
                    className="w-full rounded-2xl border border-pink-200 bg-[#FDF2F8]/50 px-3.5 py-2 text-xs sm:text-sm text-[#231521] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500 resize-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSending || !replyDraft.trim()}
                  aria-label="Kirim balasan ke pembeli"
                  className="h-11 px-4 rounded-2xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs sm:text-sm font-semibold shadow-sm shadow-pink-500/20 hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0 transition-all"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSending ? 'Mengirim...' : 'Kirim Balasan'}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
