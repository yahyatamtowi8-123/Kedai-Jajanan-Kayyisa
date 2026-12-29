import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import type { AnnouncementCategory, StoreAnnouncement, StoreSettings } from '../../types';
import { generateEntityId, getNextMonotonicTimestamp } from '../../utils/business';
import { formatDateTime } from '../../utils/format';
import {
  compressPosterImageFileToDataUrl,
  getAnnouncementPosterTargetMaxLength,
  isValidAnnouncementImageUrl,
} from '../../utils/image';

interface AnnouncementsTabProps {
  settings: StoreSettings;
  onSaveAnnouncements: (nextAnnouncements: StoreAnnouncement[]) => void;
}

const CATEGORIES: AnnouncementCategory[] = [
  'Informasi',
  'Kebijakan Baru',
  'Promo & Jadwal',
  'Penting',
];

function getCategoryStyle(category: AnnouncementCategory): string {
  switch (category) {
    case 'Kebijakan Baru':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'Penting':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'Promo & Jadwal':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-[#FDF2F8] text-pink-700 border-pink-200';
  }
}

export function AnnouncementsTab({
  settings,
  onSaveAnnouncements,
}: AnnouncementsTabProps) {
  const announcements = Array.isArray(settings.announcements)
    ? settings.announcements
    : [];

  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<AnnouncementCategory>('Informasi');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isUploadingPoster, setIsUploadingPoster] = useState(false);
  const [posterError, setPosterError] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [formError, setFormError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [previewPoster, setPreviewPoster] = useState<StoreAnnouncement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!previewPoster) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewPoster(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [previewPoster]);

  const remainingBudget = getAnnouncementPosterTargetMaxLength(settings, editingId);
  const remainingKb = Math.max(0, Math.round(remainingBudget / 1024));

  const resetForm = () => {
    setEditingId(null);
    setCategory('Informasi');
    setTitle('');
    setMessage('');
    setImageUrl('');
    setPosterError('');
    setIsUploadingPoster(false);
    setEnabled(true);
    setFormError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handlePosterFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPosterError('');
    setFormError('');
    setIsUploadingPoster(true);

    try {
      const budget = getAnnouncementPosterTargetMaxLength(settings, editingId);
      const compressedDataUrl = await compressPosterImageFileToDataUrl(file, budget);
      setImageUrl(compressedDataUrl);
    } catch (err) {
      setPosterError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses gambar poster. Silakan coba file JPG atau PNG lain.'
      );
    } finally {
      setIsUploadingPoster(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemovePoster = () => {
    setImageUrl('');
    setPosterError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isUploadingPoster) {
      setFormError('Tunggu proses kompresi gambar poster selesai terlebih dahulu.');
      return;
    }

    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    const cleanImageUrl = imageUrl.trim();

    if (!cleanTitle || cleanTitle.length < 3) {
      setFormError('Judul pengumuman minimal 3 karakter.');
      return;
    }
    if (!cleanMessage || cleanMessage.length < 5) {
      setFormError('Isi pengumuman minimal 5 karakter.');
      return;
    }
    if (cleanImageUrl && !isValidAnnouncementImageUrl(cleanImageUrl)) {
      setFormError('Gambar poster tidak valid atau melebihi batas ukuran.');
      return;
    }

    const now = getNextMonotonicTimestamp(settings.updatedAt);
    let nextList: StoreAnnouncement[];

    if (editingId) {
      nextList = announcements.map((ann) => {
        if (ann.id !== editingId) return ann;
        const updated: StoreAnnouncement = {
          ...ann,
          title: cleanTitle.slice(0, 120),
          message: cleanMessage.slice(0, 1000),
          category,
          enabled,
          updatedAt: now,
        };
        if (cleanImageUrl) {
          updated.imageUrl = cleanImageUrl;
        } else {
          delete updated.imageUrl;
        }
        return updated;
      });
      setFeedback('Pengumuman berhasil diperbarui dan tersinkron ke Etalase.');
    } else {
      const created: StoreAnnouncement = {
        id: generateEntityId('ann'),
        title: cleanTitle.slice(0, 120),
        message: cleanMessage.slice(0, 1000),
        category,
        enabled,
        createdAt: now,
        updatedAt: now,
        ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
      };
      nextList = [created, ...announcements].slice(0, 20);
      setFeedback(
        enabled
          ? 'Pengumuman berhasil dipublikasikan di halaman Etalase.'
          : 'Pengumuman tersimpan sebagai draf tersembunyi.'
      );
    }

    onSaveAnnouncements(nextList);
    resetForm();
  };

  const handleEdit = (ann: StoreAnnouncement) => {
    setEditingId(ann.id);
    setCategory(ann.category);
    setTitle(ann.title);
    setMessage(ann.message);
    setImageUrl(ann.imageUrl || '');
    setPosterError('');
    setEnabled(ann.enabled);
    setFormError('');
    setFeedback('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleToggleEnabled = (annId: string) => {
    const now = getNextMonotonicTimestamp(settings.updatedAt);
    const nextList = announcements.map((ann) =>
      ann.id === annId
        ? { ...ann, enabled: !ann.enabled, updatedAt: now }
        : ann
    );
    onSaveAnnouncements(nextList);
    setFeedback('Status tayang pengumuman di Etalase berhasil diperbarui.');
  };

  const handleDelete = (annId: string) => {
    const nextList = announcements.filter((ann) => ann.id !== annId);
    if (editingId === annId) {
      resetForm();
    }
    if (previewPoster?.id === annId) {
      setPreviewPoster(null);
    }
    onSaveAnnouncements(nextList);
    setFeedback('Pengumuman berhasil dihapus.');
  };

  const activeCount = announcements.filter((a) => a.enabled).length;

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Form Buat / Edit Pengumuman */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-4 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#231521] flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#FF1493]" />
              <span>
                {editingId ? 'Edit Pengumuman Etalase' : 'Buat Pengumuman Baru untuk Etalase'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sampaikan kebijakan baru, jadwal buka-tutup, promo, atau informasi penting lengkap
              dengan poster gambar di halaman Etalase Kedai Jajanan Kayyisa.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <X className="w-3.5 h-3.5" />
              <span>Batal Edit</span>
            </button>
          )}
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {formError}
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
          <div className="sm:col-span-4">
            <label htmlFor="ann-category" className="block text-xs font-medium text-slate-700 mb-1">
              Kategori Pengumuman
            </label>
            <select
              id="ann-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 bg-white text-sm"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-8">
            <label htmlFor="ann-title" className="block text-xs font-medium text-slate-700 mb-1">
              Judul Pengumuman <span className="text-rose-600">*</span>
            </label>
            <input
              id="ann-title"
              type="text"
              maxLength={120}
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="Contoh: Kebijakan Baru Pengantaran & Jam Operasional"
              className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm"
            />
          </div>
        </div>

        <div>
          <label htmlFor="ann-message" className="block text-xs font-medium text-slate-700 mb-1">
            Isi Pengumuman <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="ann-message"
            rows={4}
            maxLength={1000}
            required
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="Tuliskan kebijakan baru, informasi pengiriman, jadwal libur, atau pesan penting untuk pelanggan..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm"
          />
          <p className="text-[11px] text-slate-400 mt-1 text-right tabular-nums">
            {message.length}/1000 karakter
          </p>
        </div>

        {/* Upload Gambar Poster (Opsional) */}
        <div className="rounded-2xl border border-pink-100 bg-[#FDF2F8]/50 p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label
                htmlFor="ann-poster-upload"
                className="text-xs font-semibold text-[#231521] flex items-center gap-1.5"
              >
                <ImageIcon className="w-4 h-4 text-[#FF1493]" />
                <span>Upload Gambar Poster (Opsional)</span>
              </label>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Format JPG, PNG, atau WebP. Gambar otomatis dikompresi agar cepat dimuat di Etalase
                (sisa kapasitas poster ±{remainingKb} KB).
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="ann-poster-upload"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-pink-50 transition-colors shrink-0 ${
                  isUploadingPoster || remainingBudget < 12000
                    ? 'opacity-50 pointer-events-none'
                    : 'cursor-pointer'
                }`}
              >
                {isUploadingPoster ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{imageUrl ? 'Ganti Gambar' : 'Upload Gambar'}</span>
              </label>
              <input
                ref={fileInputRef}
                id="ann-poster-upload"
                data-testid="announcement-poster-input"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                disabled={isUploadingPoster || remainingBudget < 12000}
                onChange={handlePosterFileChange}
                className="sr-only"
              />

              {imageUrl && (
                <button
                  type="button"
                  onClick={handleRemovePoster}
                  data-testid="remove-announcement-poster-btn"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-200 bg-white text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              )}
            </div>
          </div>

          {posterError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-medium text-rose-700"
            >
              {posterError}
            </div>
          )}

          {imageUrl && isValidAnnouncementImageUrl(imageUrl) && (
            <div
              data-testid="announcement-poster-form-preview"
              className="rounded-xl border border-pink-200 bg-white p-2.5 flex flex-col sm:flex-row items-center gap-3"
            >
              <div className="w-full sm:w-44 h-36 rounded-lg overflow-hidden bg-slate-50 border border-pink-100 flex items-center justify-center shrink-0">
                <img
                  src={imageUrl}
                  alt="Pratinjau poster pengumuman"
                  className="max-w-full max-h-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1 text-center sm:text-left">
                <p className="text-xs font-semibold text-[#231521]">Poster siap ditayangkan</p>
                <p className="text-[11px] text-slate-500">
                  Ukuran terkompresi: ±{Math.max(1, Math.round(imageUrl.length / 1024))} KB. Poster
                  akan tampil bersama teks pengumuman dan bisa diperbesar pelanggan di Etalase.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-4 h-4 rounded accent-[#FF1493]"
            />
            <span>Tayangkan langsung di halaman Etalase</span>
          </label>

          <button
            type="submit"
            disabled={isUploadingPoster || (!editingId && announcements.length >= 20)}
            data-testid="announcement-submit-btn"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-sm font-semibold hover:brightness-105 transition-all disabled:opacity-50"
          >
            {editingId ? <Send className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{editingId ? 'Simpan Pengumuman' : 'Publikasikan Pengumuman'}</span>
          </button>
        </div>
      </form>

      {/* Daftar Pengumuman */}
      <section className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#231521]">
              Daftar Pengumuman ({announcements.length})
            </h3>
            <p className="text-xs text-slate-500">
              {activeCount} pengumuman sedang tampil aktif di Etalase pelanggan.
            </p>
          </div>
        </div>

        {announcements.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-pink-200 bg-[#FDF2F8]/50 py-10 px-4 text-center space-y-1.5">
            <Megaphone className="w-8 h-8 text-pink-400 mx-auto" />
            <p className="text-sm font-semibold text-[#231521]">Belum ada pengumuman</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Buat pengumuman pertama Anda melalui formulir di atas untuk menyampaikan informasi
              terbaru kepada pelanggan di Etalase.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {announcements.map((ann) => {
              const hasPoster = Boolean(ann.imageUrl && isValidAnnouncementImageUrl(ann.imageUrl));
              return (
                <article
                  key={ann.id}
                  data-testid={`admin-announcement-card-${ann.id}`}
                  className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                    ann.enabled
                      ? 'border-pink-200 bg-[#FDF2F8]/40'
                      : 'border-slate-200 bg-slate-50/70 opacity-80'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold ${getCategoryStyle(
                            ann.category
                          )}`}
                        >
                          {ann.category}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold ${
                            ann.enabled
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-200/70 text-slate-600'
                          }`}
                        >
                          {ann.enabled ? 'Aktif di Etalase' : 'Disembunyikan'}
                        </span>
                        {hasPoster && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-pink-200 text-[11px] font-semibold text-pink-700">
                            <ImageIcon className="w-3 h-3" />
                            <span>Berposter</span>
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(ann.updatedAt || ann.createdAt)}
                        </span>
                      </div>
                      <h4 className="font-display text-sm sm:text-base font-bold text-[#231521]">
                        {ann.title}
                      </h4>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleEnabled(ann.id)}
                        aria-label={
                          ann.enabled
                            ? `Sembunyikan pengumuman ${ann.title}`
                            : `Tampilkan pengumuman ${ann.title}`
                        }
                        title={ann.enabled ? 'Sembunyikan dari Etalase' : 'Tampilkan di Etalase'}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-pink-200 bg-white text-xs font-medium text-pink-700 hover:bg-pink-50"
                      >
                        {ann.enabled ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">
                          {ann.enabled ? 'Sembunyikan' : 'Tayangkan'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(ann)}
                        aria-label={`Edit pengumuman ${ann.title}`}
                        className="w-8 h-8 rounded-xl border border-pink-200 bg-white flex items-center justify-center text-slate-600 hover:text-pink-700 hover:bg-pink-50"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ann.id)}
                        aria-label={`Hapus pengumuman ${ann.title}`}
                        className="w-8 h-8 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 items-start">
                    {hasPoster && (
                      <button
                        type="button"
                        onClick={() => setPreviewPoster(ann)}
                        aria-label={`Lihat poster penuh ${ann.title}`}
                        className="group relative w-full sm:w-44 h-36 rounded-xl overflow-hidden border border-pink-200 bg-white flex items-center justify-center shrink-0 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1493]"
                      >
                        <img
                          src={ann.imageUrl}
                          alt={`Poster ${ann.title}`}
                          referrerPolicy="no-referrer"
                          className="max-w-full max-h-full object-contain"
                        />
                        <span className="absolute bottom-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/55 text-white flex items-center justify-center opacity-85 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    )}

                    <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed flex-1 min-w-0">
                      {ann.message}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Pratinjau Poster Penuh (Admin) */}
      {previewPoster && previewPoster.imageUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-6"
          onClick={() => setPreviewPoster(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Pratinjau poster ${previewPoster.title}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl bg-white border border-pink-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            <div className="px-4 sm:px-5 py-3 border-b border-pink-100 flex items-center justify-between gap-3 bg-[#FDF2F8]/80 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-pink-700">{previewPoster.category}</p>
                <h3 className="font-display text-sm sm:text-base font-extrabold text-[#231521] truncate">
                  {previewPoster.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPoster(null)}
                aria-label="Tutup pratinjau poster"
                className="w-9 h-9 rounded-xl border border-pink-200 bg-white flex items-center justify-center text-slate-600 hover:bg-pink-50 hover:text-pink-700 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950/95 flex items-center justify-center p-3 sm:p-5 overflow-hidden flex-1 min-h-[220px]">
              <img
                src={previewPoster.imageUrl}
                alt={`Poster ${previewPoster.title}`}
                referrerPolicy="no-referrer"
                className="max-h-[68vh] w-auto max-w-full object-contain rounded-2xl shadow-lg"
              />
            </div>
            <div className="px-4 sm:px-5 py-3.5 bg-white border-t border-pink-100 shrink-0">
              <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed max-h-28 overflow-y-auto">
                {previewPoster.message}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
