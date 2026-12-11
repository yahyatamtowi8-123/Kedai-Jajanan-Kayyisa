import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { MessageCircle, Send, User, X } from 'lucide-react';
import type { ChatMessage, CustomerAccount } from '../types';
import { CHAT_MESSAGE_MAX_LENGTH, validateChatMessageText } from '../utils/chat';
import { ChatMessageList } from './ChatMessageList';

const GUEST_CHAT_NAME_KEY = 'kayyisa_guest_chat_name_v1';

function loadSavedGuestName(): string {
  try {
    return window.localStorage.getItem(GUEST_CHAT_NAME_KEY) || '';
  } catch {
    return '';
  }
}

interface CustomerChatModalProps {
  isOpen: boolean;
  storeName: string;
  customer: CustomerAccount | null;
  messages: ChatMessage[];
  onClose: () => void;
  onSendMessage: (params: { text: string; guestName?: string }) => Promise<void>;
  onEditMessage: (message: ChatMessage, nextText: string) => Promise<void>;
  onDeleteMessage: (message: ChatMessage) => Promise<void>;
}

export function CustomerChatModal({
  isOpen,
  storeName,
  customer,
  messages,
  onClose,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
}: CustomerChatModalProps) {
  const [draft, setDraft] = useState('');
  const [guestName, setGuestName] = useState(() => loadSavedGuestName());
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGuestNameChange = (value: string) => {
    setGuestName(value);
    try {
      window.localStorage.setItem(GUEST_CHAT_NAME_KEY, value);
    } catch {
      // Abaikan
    }
  };

  const sendCurrentDraft = async () => {
    const check = validateChatMessageText(draft);
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }
    setIsSending(true);
    setErrorMsg(null);
    try {
      await onSendMessage({
        text: check.text,
        guestName: customer ? undefined : guestName.trim() || 'Pembeli Tamu',
      });
      setDraft('');
    } catch {
      setErrorMsg('Pesan gagal terkirim. Pastikan koneksi internet aktif lalu coba lagi.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendCurrentDraft();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendCurrentDraft();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Chat dengan Admin ${storeName}`}
        data-testid="customer-chat-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg h-[85vh] sm:h-[600px] max-h-[92vh] rounded-t-3xl sm:rounded-3xl bg-[#FDF2F8] border border-pink-200 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-white border-b border-pink-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#FF1493] to-[#EC4899] text-white flex items-center justify-center shrink-0 shadow-xs">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm sm:text-base font-extrabold text-[#231521] truncate">
                  Chat Admin {storeName}
                </h2>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                {customer
                  ? `Terhubung sebagai ${customer.name}`
                  : 'Tanya stok, pesanan, atau kirim catatan ke admin'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela chat"
            className="w-9 h-9 rounded-xl border border-pink-100 bg-white flex items-center justify-center text-slate-500 hover:bg-pink-50 hover:text-pink-700 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nama Opsional untuk Pembeli Tamu */}
        {!customer && (
          <div className="px-4 py-2.5 bg-white/80 border-b border-pink-100 flex items-center gap-2 shrink-0">
            <User className="w-4 h-4 text-pink-500 shrink-0" />
            <label htmlFor="guest-chat-name" className="text-xs font-semibold text-slate-600 shrink-0">
              Nama:
            </label>
            <input
              id="guest-chat-name"
              type="text"
              maxLength={60}
              value={guestName}
              onChange={(e) => handleGuestNameChange(e.target.value)}
              placeholder="Pembeli Tamu (opsional)"
              className="flex-1 min-w-0 px-2.5 py-1 rounded-xl border border-pink-200 bg-white text-xs text-[#231521] focus:outline-none focus:ring-2 focus:ring-pink-400/40"
            />
          </div>
        )}

        {/* Daftar Pesan Real-Time */}
        <ChatMessageList
          messages={messages}
          actorRole="customer"
          emptyTitle={`Halo! Ada yang bisa ${storeName} bantu?`}
          emptyDescription="Tanyakan ketersediaan jajanan, status pesanan, atau permintaan khusus. Pesan Anda langsung masuk ke Admin."
          onEditMessage={onEditMessage}
          onDeleteMessage={onDeleteMessage}
        />

        {/* Form Kirim Pesan */}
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
              <label htmlFor="customer-chat-input" className="sr-only">
                Tulis pesan untuk admin
              </label>
              <textarea
                id="customer-chat-input"
                rows={2}
                maxLength={CHAT_MESSAGE_MAX_LENGTH}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isSending}
                placeholder="Tulis pesan untuk admin..."
                className="w-full rounded-2xl border border-pink-200 bg-[#FDF2F8]/50 px-3.5 py-2 text-xs sm:text-sm text-[#231521] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500 resize-none"
              />
            </div>
            <button
              type="submit"
              disabled={isSending || !draft.trim()}
              aria-label="Kirim pesan ke admin"
              className="h-11 px-4 rounded-2xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs sm:text-sm font-semibold shadow-sm shadow-pink-500/20 hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0 transition-all"
            >
              <Send className="w-4 h-4" />
              <span>{isSending ? 'Kirim...' : 'Kirim'}</span>
            </button>
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
            <span>Tekan Enter untuk kirim · Pesan terkirim bisa diedit/hapus</span>
            <span className="tabular-nums">
              {draft.length}/{CHAT_MESSAGE_MAX_LENGTH}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
