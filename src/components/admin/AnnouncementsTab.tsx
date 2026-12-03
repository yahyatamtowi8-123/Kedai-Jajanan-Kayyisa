import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Megaphone,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { AnnouncementCategory, StoreAnnouncement, StoreSettings } from '../../types';
import { generateEntityId, getNextMonotonicTimestamp } from '../../utils/business';
import { formatDateTime } from '../../utils/format';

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
  const [enabled, setEnabled] = useState(true);
  const [formError, setFormError] = useState('');
  const [feedback, setFeedback] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setCategory('Informasi');
    setTitle('');
    setMessage('');
    setEnabled(true);
    setFormError('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    if (!cleanTitle || cleanTitle.length < 3) {
      setFormError('Judul pengumuman minimal 3 karakter.');
      return;
    }
    if (!cleanMessage || cleanMessage.length < 5) {
      setFormError('Isi pengumuman minimal 5 karakter.');
      return;
    }

    const now = getNextMonotonicTimestamp(settings.updatedAt);
    let nextList: StoreAnnouncement[];

    if (editingId) {
      nextList = announcements.map((ann) =>
        ann.id === editingId
          ? {
              ...ann,
              title: cleanTitle.slice(0, 120),
              message: cleanMessage.slice(0, 1000),
              category,
              enabled,
              updatedAt: now,
            }
          : ann
      );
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
    setEnabled(ann.enabled);
    setFormError('');
    setFeedback('');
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
              Sampaikan kebijakan baru, jadwal buka-tutup, promo, atau informasi penting langsung di
              halaman Etalase Kedai Jajanan Kayyisa.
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
            disabled={!editingId && announcements.length >= 20}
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
            {announcements.map((ann) => (
              <article
                key={ann.id}
                className={`rounded-2xl border p-4 space-y-2.5 transition-colors ${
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

                <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                  {ann.message}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
