import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Loader2, Mic, Send, Square, Trash2 } from 'lucide-react';
import { useVoiceNoteRecorder } from '../hooks/useVoiceNoteRecorder';
import { CHAT_MESSAGE_MAX_LENGTH, validateChatMessageText } from '../utils/chat';
import {
  MAX_VOICE_NOTE_DURATION_SEC,
  formatVoiceNoteDuration,
  type VoiceNoteDraft,
} from '../utils/voiceNote';

interface ChatComposerBarProps {
  inputId: string;
  inputLabel: string;
  placeholder: string;
  sendAriaLabel: string;
  sendTestId: string;
  resetTrigger?: string | null;
  helperText?: string;
  onSend: (payload: { text?: string; voiceNote?: VoiceNoteDraft }) => Promise<void>;
}

export function ChatComposerBar({
  inputId,
  inputLabel,
  placeholder,
  sendAriaLabel,
  sendTestId,
  resetTrigger,
  helperText,
  onSend,
}: ChatComposerBarProps) {
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    isRecording,
    isProcessing,
    recordingSeconds,
    voiceDraft,
    voiceError,
    setVoiceError,
    toggleRecording,
    discardVoiceDraft,
    resetVoiceRecorder,
  } = useVoiceNoteRecorder();

  useEffect(() => {
    setDraft('');
    setSubmitError(null);
    resetVoiceRecorder();
  }, [resetTrigger, resetVoiceRecorder]);

  const activeError = submitError || voiceError;
  const canSubmit = !isSending && !isRecording && !isProcessing && (Boolean(voiceDraft) || Boolean(draft.trim()));

  const executeSend = async () => {
    if (isSending || isRecording || isProcessing) return;

    if (voiceDraft) {
      setIsSending(true);
      setSubmitError(null);
      setVoiceError(null);
      try {
        await onSend({ voiceNote: voiceDraft });
        discardVoiceDraft();
      } catch {
        setSubmitError('Voice note gagal dikirim. Periksa koneksi internet lalu coba lagi.');
      } finally {
        setIsSending(false);
      }
      return;
    }

    const check = validateChatMessageText(draft);
    if (!check.ok) {
      setSubmitError(check.error);
      return;
    }

    setIsSending(true);
    setSubmitError(null);
    try {
      await onSend({ text: check.text });
      setDraft('');
    } catch {
      setSubmitError('Pesan gagal terkirim. Pastikan koneksi internet aktif lalu coba lagi.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void executeSend();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void executeSend();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="px-3.5 sm:px-4 py-3 bg-white border-t border-pink-100 space-y-2 shrink-0"
    >
      {activeError && (
        <p
          role="alert"
          className="text-[11px] font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5"
        >
          {activeError}
        </p>
      )}

      <div className="flex items-end gap-2">
        {/* Tombol Rekam Voice Note: tekan 1x untuk mulai, 1x untuk berhenti */}
        <button
          type="button"
          onClick={() => {
            setSubmitError(null);
            toggleRecording();
          }}
          disabled={isSending || isProcessing}
          data-testid="chat-mic-btn"
          aria-pressed={isRecording}
          aria-label={isRecording ? 'Stop rekam voice note' : 'Rekam voice note'}
          title={
            isRecording
              ? 'Tekan 1x untuk berhenti merekam'
              : 'Tekan 1x untuk merekam voice note'
          }
          className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-all border ${
            isRecording
              ? 'bg-rose-600 border-rose-600 text-white shadow-sm shadow-rose-500/30 animate-pulse'
              : 'bg-[#FDF2F8] border-pink-200 text-pink-700 hover:bg-pink-100 disabled:opacity-50'
          }`}
        >
          {isProcessing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isRecording ? (
            <Square className="w-4 h-4 fill-current" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
        </button>

        {/* Area Tengah: Indikator Merekam / Pratinjau Audio Sebelum Kirim / Input Teks */}
        <div className="flex-1 min-w-0">
          {isRecording ? (
            <div
              data-testid="voice-note-recording-bar"
              className="min-h-[44px] rounded-2xl border border-rose-200 bg-rose-50/90 px-3.5 py-2 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse shrink-0" />
                <span className="text-xs font-semibold text-rose-800 truncate">
                  Sedang merekam... tekan lagi untuk stop
                </span>
              </div>
              <span className="text-xs font-mono font-bold text-rose-700 tabular-nums shrink-0">
                {formatVoiceNoteDuration(recordingSeconds)} /{' '}
                {formatVoiceNoteDuration(MAX_VOICE_NOTE_DURATION_SEC)}
              </span>
            </div>
          ) : isProcessing ? (
            <div className="min-h-[44px] rounded-2xl border border-pink-200 bg-[#FDF2F8]/80 px-3.5 py-2 flex items-center gap-2 text-xs font-medium text-pink-700">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Menyiapkan pratinjau rekaman suara...</span>
            </div>
          ) : voiceDraft ? (
            <div
              data-testid="voice-note-preview"
              className="min-h-[44px] rounded-2xl border border-pink-300 bg-[#FDF2F8]/90 px-2.5 py-1.5 flex items-center gap-2"
            >
              <audio
                controls
                preload="metadata"
                src={voiceDraft.dataUrl}
                data-testid="voice-note-preview-audio"
                aria-label="Putar pratinjau rekaman voice note sebelum dikirim"
                className="h-8 flex-1 min-w-0"
              />
              <span className="text-[11px] font-mono font-bold text-pink-700 tabular-nums shrink-0">
                {formatVoiceNoteDuration(voiceDraft.durationSec)}
              </span>
              <button
                type="button"
                onClick={discardVoiceDraft}
                disabled={isSending}
                data-testid="discard-voice-note-btn"
                aria-label="Hapus rekaman voice note"
                title="Buang rekaman"
                className="w-8 h-8 rounded-xl bg-white border border-pink-200 text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <>
              <label htmlFor={inputId} className="sr-only">
                {inputLabel}
              </label>
              <textarea
                id={inputId}
                rows={1}
                maxLength={CHAT_MESSAGE_MAX_LENGTH}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (submitError) setSubmitError(null);
                }}
                onKeyDown={handleKeyDown}
                disabled={isSending}
                placeholder={placeholder}
                className="w-full min-h-[44px] max-h-28 rounded-2xl border border-pink-200 bg-[#FDF2F8]/55 px-3.5 py-2.5 text-xs sm:text-sm leading-snug text-[#231521] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500 resize-none block"
              />
            </>
          )}
        </div>

        {/* Tombol Kirim Ikon Saja (Tanpa Teks) */}
        <button
          type="submit"
          disabled={!canSubmit}
          data-testid={sendTestId}
          aria-label={sendAriaLabel}
          title={sendAriaLabel}
          className="w-11 h-11 rounded-2xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white shadow-sm shadow-pink-500/25 hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center shrink-0 transition-all"
        >
          {isSending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 px-0.5">
        <span className="truncate">
          {voiceDraft
            ? 'Putar hasil rekaman di atas sebelum menekan tombol kirim'
            : isRecording
              ? 'Klik tombol kotak merah untuk menghentikan rekaman'
              : helperText || 'Enter untuk kirim · Klik mic 1x untuk rekam suara'}
        </span>
        {!voiceDraft && !isRecording && (
          <span className="tabular-nums shrink-0">
            {draft.length}/{CHAT_MESSAGE_MAX_LENGTH}
          </span>
        )}
      </div>
    </form>
  );
}
