import { useEffect, useRef, useState } from 'react';
import { Check, MessageCircle, Mic, Pencil, Trash2, X } from 'lucide-react';
import type { ChatMessage, ChatSenderRole } from '../types';
import {
  CHAT_MESSAGE_MAX_LENGTH,
  canDeleteChatMessage,
  canEditChatMessage,
  isVoiceNoteMessage,
  validateChatMessageText,
} from '../utils/chat';
import { formatVoiceNoteDuration } from '../utils/voiceNote';
import { formatDateTime } from '../utils/format';

interface ChatMessageListProps {
  messages: ChatMessage[];
  actorRole: ChatSenderRole;
  emptyTitle?: string;
  emptyDescription?: string;
  onEditMessage: (message: ChatMessage, nextText: string) => Promise<void>;
  onDeleteMessage: (message: ChatMessage) => Promise<void>;
}

export function ChatMessageList({
  messages,
  actorRole,
  emptyTitle = 'Belum ada pesan di obrolan ini',
  emptyDescription = 'Tulis pesan pertama Anda di bawah untuk memulai percakapan real-time.',
  onEditMessage,
  onDeleteMessage,
}: ChatMessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [editingError, setEditingError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyMessageId, setBusyMessageId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const startEditing = (msg: ChatMessage) => {
    if (!canEditChatMessage(msg, actorRole)) return;
    setConfirmDeleteId(null);
    setActionError(null);
    setEditingError(null);
    setEditingMessageId(msg.id);
    setEditingText(msg.text);
  };

  const cancelEditing = () => {
    setEditingMessageId(null);
    setEditingText('');
    setEditingError(null);
  };

  const handleSaveEdit = async (msg: ChatMessage) => {
    const check = validateChatMessageText(editingText);
    if (!check.ok) {
      setEditingError(check.error);
      return;
    }
    if (check.text === msg.text) {
      cancelEditing();
      return;
    }
    setBusyMessageId(msg.id);
    setEditingError(null);
    setActionError(null);
    try {
      await onEditMessage(msg, check.text);
      cancelEditing();
    } catch {
      setEditingError('Gagal menyimpan perubahan pesan. Coba lagi.');
    } finally {
      setBusyMessageId(null);
    }
  };

  const handleConfirmDelete = async (msg: ChatMessage) => {
    setBusyMessageId(msg.id);
    setActionError(null);
    try {
      await onDeleteMessage(msg);
      setConfirmDeleteId(null);
    } catch {
      setActionError('Gagal menghapus pesan. Periksa koneksi lalu coba lagi.');
    } finally {
      setBusyMessageId(null);
    }
  };

  if (messages.length === 0) {
    return (
      <div
        data-testid="chat-empty-state"
        className="flex-1 flex flex-col items-center justify-center text-center px-5 py-10 space-y-2.5"
      >
        <div className="w-12 h-12 rounded-2xl bg-white border border-pink-200 flex items-center justify-center text-[#FF1493] shadow-xs">
          <MessageCircle className="w-6 h-6" />
        </div>
        <p className="font-display text-sm sm:text-base font-bold text-[#231521]">
          {emptyTitle}
        </p>
        <p className="text-xs text-slate-600 max-w-xs leading-relaxed">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="chat-message-list"
      className="flex-1 overflow-y-auto px-3.5 sm:px-4 py-3.5 space-y-3"
    >
      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          {actionError}
        </div>
      )}

      {messages.map((msg) => {
        const isMine = msg.senderRole === actorRole;
        const isVoice = isVoiceNoteMessage(msg);
        const canEdit = canEditChatMessage(msg, actorRole);
        const canDelete = canDeleteChatMessage(msg, actorRole);
        const isEditing = editingMessageId === msg.id;
        const isConfirmingDelete = confirmDeleteId === msg.id;
        const isBusy = busyMessageId === msg.id;
        const snippet = msg.text.slice(0, 28);

        return (
          <div
            key={msg.id}
            data-testid={`chat-message-${msg.id}`}
            className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[86%] sm:max-w-[76%] rounded-2xl px-3.5 py-2.5 space-y-1.5 shadow-xs ${
                isMine
                  ? 'bg-gradient-to-br from-[#FF1493] to-[#EC4899] text-white rounded-br-sm'
                  : 'bg-white border border-pink-100 text-[#231521] rounded-bl-sm'
              }`}
            >
              <div className="flex items-center justify-between gap-3 text-[10px] leading-tight">
                <span
                  className={`font-bold truncate ${
                    isMine ? 'text-pink-100' : 'text-pink-700'
                  }`}
                >
                  {isMine
                    ? actorRole === 'admin'
                      ? 'Anda (Admin)'
                      : 'Anda'
                    : msg.senderRole === 'admin'
                      ? `${msg.senderName} · Admin`
                      : msg.senderName}
                </span>
                <span
                  className={`shrink-0 tabular-nums ${
                    isMine ? 'text-pink-100/90' : 'text-slate-400'
                  }`}
                >
                  {formatDateTime(msg.createdAt)}
                </span>
              </div>

              {isEditing ? (
                <div className="space-y-2 pt-0.5">
                  <label htmlFor={`edit-chat-${msg.id}`} className="sr-only">
                    Edit teks pesan
                  </label>
                  <textarea
                    id={`edit-chat-${msg.id}`}
                    rows={2}
                    maxLength={CHAT_MESSAGE_MAX_LENGTH}
                    value={editingText}
                    onChange={(e) => setEditingText(e.target.value)}
                    disabled={isBusy}
                    className="w-full rounded-xl border border-pink-200 bg-white px-2.5 py-1.5 text-xs sm:text-sm text-[#231521] focus:outline-none focus:ring-2 focus:ring-pink-400 resize-none"
                  />
                  {editingError && (
                    <p
                      role="alert"
                      className={`text-[11px] font-medium ${
                        isMine ? 'text-amber-100' : 'text-rose-600'
                      }`}
                    >
                      {editingError}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={cancelEditing}
                      disabled={isBusy}
                      aria-label={`Batal edit pesan ${snippet}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 text-slate-700 text-[11px] font-semibold hover:bg-white transition-colors"
                    >
                      <X className="w-3 h-3" />
                      <span>Batal</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleSaveEdit(msg);
                      }}
                      disabled={isBusy}
                      aria-label={`Simpan edit pesan ${snippet}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 transition-colors disabled:opacity-60"
                    >
                      <Check className="w-3 h-3" />
                      <span>{isBusy ? 'Menyimpan...' : 'Simpan'}</span>
                    </button>
                  </div>
                </div>
              ) : isVoice && msg.audioDataUrl ? (
                <div
                  data-testid={`chat-voice-bubble-${msg.id}`}
                  className={`rounded-xl px-2.5 py-2 space-y-1.5 ${
                    isMine
                      ? 'bg-white/15 border border-white/25'
                      : 'bg-[#FDF2F8]/80 border border-pink-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Mic className="w-3.5 h-3.5 shrink-0" />
                      <span>Voice Note</span>
                    </span>
                    <span className="font-mono tabular-nums opacity-90">
                      {formatVoiceNoteDuration(msg.audioDurationSec || 1)}
                    </span>
                  </div>
                  <audio
                    controls
                    preload="metadata"
                    src={msg.audioDataUrl}
                    aria-label={`Putar pesan suara ${formatVoiceNoteDuration(
                      msg.audioDurationSec || 1
                    )}`}
                    className="w-full min-w-[210px] sm:min-w-[240px] max-w-full h-8"
                  />
                </div>
              ) : (
                <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
                  {msg.text}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 min-h-[20px]">
                {msg.isEdited ? (
                  <span
                    className={`text-[10px] italic ${
                      isMine ? 'text-pink-100/90' : 'text-slate-400'
                    }`}
                  >
                    Diedit
                  </span>
                ) : (
                  <span />
                )}

                {!isEditing && (canEdit || canDelete) && (
                  <div className="flex items-center gap-1.5">
                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1 bg-white/95 text-[#231521] rounded-lg px-2 py-0.5 border border-pink-200">
                        <span className="text-[10px] font-semibold text-rose-700">
                          Hapus?
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void handleConfirmDelete(msg);
                          }}
                          disabled={isBusy}
                          aria-label={`Konfirmasi hapus pesan ${snippet}`}
                          className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold hover:bg-rose-700 disabled:opacity-60"
                        >
                          {isBusy ? '...' : 'Ya'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={isBusy}
                          aria-label={`Batal hapus pesan ${snippet}`}
                          className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold hover:bg-slate-200"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => startEditing(msg)}
                            aria-label={`Edit pesan ${snippet}`}
                            title="Edit pesan"
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition-colors ${
                              isMine
                                ? 'bg-white/20 text-white hover:bg-white/30'
                                : 'bg-pink-50 text-pink-700 hover:bg-pink-100'
                            }`}
                          >
                            <Pencil className="w-2.5 h-2.5" />
                            <span>Edit</span>
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              cancelEditing();
                              setConfirmDeleteId(msg.id);
                            }}
                            aria-label={`Hapus pesan ${snippet}`}
                            title="Hapus pesan"
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition-colors ${
                              isMine
                                ? 'bg-white/20 text-white hover:bg-rose-600/80'
                                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            }`}
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
