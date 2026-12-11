import { useState } from 'react';
import { MessageCircle, User, X } from 'lucide-react';
import type { ChatMessage, CustomerAccount } from '../types';
import type { VoiceNoteDraft } from '../utils/voiceNote';
import { ChatComposerBar } from './ChatComposerBar';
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
  onSendMessage: (params: {
    text?: string;
    voiceNote?: VoiceNoteDraft;
    guestName?: string;
  }) => Promise<void>;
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
  const [guestName, setGuestName] = useState(() => loadSavedGuestName());

  if (!isOpen) return null;

  const handleGuestNameChange = (value: string) => {
    setGuestName(value);
    try {
      window.localStorage.setItem(GUEST_CHAT_NAME_KEY, value);
    } catch {
      // Abaikan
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
        className="w-full sm:max-w-lg h-[86vh] sm:h-[620px] max-h-[92vh] rounded-t-3xl sm:rounded-3xl bg-[#FDF2F8] border border-pink-200 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3.5 bg-white border-b border-pink-100 flex items-center justify-between gap-3 shrink-0">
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
              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                {customer
                  ? `Terhubung sebagai ${customer.name}`
                  : 'Tanya stok, pesanan, atau kirim pesan suara ke admin'}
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
          <div className="px-4 py-2.5 bg-white/85 border-b border-pink-100 flex items-center gap-2.5 shrink-0">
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
              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-pink-200 bg-white text-xs text-[#231521] focus:outline-none focus:ring-2 focus:ring-pink-400/40"
            />
          </div>
        )}

        {/* Daftar Pesan Real-Time */}
        <ChatMessageList
          messages={messages}
          actorRole="customer"
          emptyTitle={`Halo! Ada yang bisa ${storeName} bantu?`}
          emptyDescription="Tanyakan ketersediaan jajanan, status pesanan, atau kirim voice note langsung ke Admin."
          onEditMessage={onEditMessage}
          onDeleteMessage={onDeleteMessage}
        />

        {/* Composer Teks & Voice Note dengan Tombol Kirim Ikon Saja */}
        <ChatComposerBar
          inputId="customer-chat-input"
          inputLabel="Tulis pesan untuk admin"
          placeholder="Tulis pesan untuk admin..."
          sendAriaLabel="Kirim pesan ke admin"
          sendTestId="customer-chat-send-btn"
          resetTrigger={isOpen ? 'open' : 'closed'}
          helperText="Enter untuk kirim · Klik mic 1x untuk rekam suara"
          onSend={({ text, voiceNote }) =>
            onSendMessage({
              text,
              voiceNote,
              guestName: customer ? undefined : guestName.trim() || 'Pembeli Tamu',
            })
          }
        />
      </div>
    </div>
  );
}
