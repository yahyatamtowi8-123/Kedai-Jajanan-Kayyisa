import { useState, type FormEvent } from 'react';
import { CheckCircle2, MessageSquareHeart, Send, Star } from 'lucide-react';
import type { CustomerAccount, CustomerSurvey, SurveySettings } from '../types';

interface CustomerSurveyCardProps {
  surveySettings: SurveySettings;
  loggedInCustomer: CustomerAccount | null;
  onSubmitSurvey: (survey: CustomerSurvey) => Promise<void>;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Sangat Kurang',
  2: 'Kurang',
  3: 'Cukup',
  4: 'Puas',
  5: 'Sangat Puas',
};

export function CustomerSurveyCard({
  surveySettings,
  loggedInCustomer,
  onSubmitSurvey,
}: CustomerSurveyCardProps) {
  const [name, setName] = useState(loggedInCustomer?.name || '');
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const finalName = (loggedInCustomer?.name || name).trim();
    if (!finalName) {
      setError('Mohon isi nama kamu terlebih dahulu.');
      return;
    }
    if (rating < 1 || rating > 5) {
      setError('Pilih penilaian bintang 1 sampai 5.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const survey: CustomerSurvey = {
        id: `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        customerId: loggedInCustomer?.id,
        customerName: finalName,
        customerPhone: loggedInCustomer?.phone,
        rating,
        comment: comment.trim(),
        createdAt: new Date().toISOString(),
      };
      await onSubmitSurvey(survey);
      setSubmitted(true);
      setComment('');
    } catch {
      setError('Gagal mengirim survei. Silakan coba lagi sebentar.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="storefront-survey"
      data-testid="storefront-survey-card"
      className="rounded-3xl border border-pink-200/80 bg-gradient-to-br from-white via-[#FFFBFD] to-[#FDF2F8] p-5 sm:p-6 shadow-xs"
    >
      <div className="flex flex-col lg:flex-row lg:items-start gap-6">
        <div className="lg:w-5/12 space-y-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#BE185D]">
            <MessageSquareHeart className="w-4 h-4 text-[#FF1493]" />
            <span>Masukan Pelanggan</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#231521]">
            {surveySettings.title || 'Survei Kepuasan Pelanggan'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {surveySettings.description ||
              'Bantu kami menjadi lebih baik dengan membagikan penilaian dan masukan pengalaman belanjamu di Kedai Jajanan Kayyisa.'}
          </p>
        </div>

        <div className="lg:w-7/12">
          {submitted ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-5 text-center space-y-2.5">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="font-display text-sm sm:text-base font-bold text-emerald-900">
                Terima kasih atas penilaian dan masukannya!
              </p>
              <p className="text-xs text-emerald-800/85">
                Tanggapan kamu sangat berarti untuk meningkatkan kualitas jajanan dan pelayanan kami.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-300 bg-white text-xs font-semibold text-emerald-800 hover:bg-emerald-50 transition-colors"
              >
                Isi Survei Lagi
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="rounded-2xl border border-pink-100 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-700">
                  Seberapa puas kamu?
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= rating;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`Beri ${star} bintang`}
                        aria-pressed={active}
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all ${
                          active
                            ? 'bg-amber-50 border-amber-300 text-amber-500 scale-105'
                            : 'bg-slate-50 border-slate-200 text-slate-300 hover:border-amber-200 hover:text-amber-400'
                        }`}
                      >
                        <Star className={`w-4 h-4 ${active ? 'fill-amber-400' : ''}`} />
                      </button>
                    );
                  })}
                  <span className="ml-1 text-xs font-bold text-pink-700 whitespace-nowrap">
                    {RATING_LABELS[rating]}
                  </span>
                </div>
              </div>

              {!loggedInCustomer && (
                <div>
                  <label
                    htmlFor="survey-customer-name"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Nama Kamu <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="survey-customer-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Dinda"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="survey-comment"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Komentar atau Saran (Opsional)
                </label>
                <textarea
                  id="survey-comment"
                  rows={2}
                  maxLength={600}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Ceritakan pengalaman belanja, rasa jajanan, atau saran untuk kami..."
                  className="w-full px-3.5 py-2 rounded-xl border border-pink-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500"
                />
              </div>

              {error && (
                <p className="text-xs text-rose-600 font-medium" role="alert">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between gap-3">
                {loggedInCustomer ? (
                  <p className="text-[11px] text-slate-500 truncate">
                    Mengirim sebagai <strong className="text-slate-700">{loggedInCustomer.name}</strong>
                  </p>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs sm:text-sm font-semibold shadow-sm shadow-pink-500/25 hover:brightness-105 disabled:opacity-60 transition-all shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Mengirim...' : 'Kirim Survei'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
