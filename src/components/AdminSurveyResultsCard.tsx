import { useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  MessageSquareHeart,
  Star,
  Trash2,
} from 'lucide-react';
import type { CustomerSurvey, SurveySettings } from '../types';
import { formatDateTime } from '../utils/format';
import { computeSurveyStats } from '../utils/survey';

interface AdminSurveyResultsCardProps {
  surveySettings: SurveySettings;
  surveys: CustomerSurvey[];
  onDeleteSurvey?: (surveyId: string) => void;
}

const DEFAULT_VISIBLE_COUNT = 4;

export function AdminSurveyResultsCard({
  surveySettings,
  surveys,
  onDeleteSurvey,
}: AdminSurveyResultsCardProps) {
  const [showAll, setShowAll] = useState(false);

  const stats = useMemo(() => computeSurveyStats(surveys), [surveys]);
  const visibleSurveys = showAll ? surveys : surveys.slice(0, DEFAULT_VISIBLE_COUNT);
  const hasMore = surveys.length > DEFAULT_VISIBLE_COUNT;

  return (
    <section
      id="storefront-survey"
      data-testid="admin-survey-results-card"
      className="rounded-3xl border border-pink-200/80 bg-gradient-to-br from-white via-[#FFFBFD] to-[#FDF2F8] p-5 sm:p-6 shadow-xs space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#BE185D]">
            <BarChart3 className="w-4 h-4 text-[#FF1493] shrink-0" />
            <span>Hasil Penilaian Pelanggan · Tampilan Admin</span>
          </p>
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#231521]">
            {surveySettings.title || 'Survei Kepuasan Pelanggan'}
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Ringkasan rating dan masukan terbaru yang masuk dari pelanggan secara realtime.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 self-start sm:self-center">
          <div className="flex items-center gap-1">
            <Star className="w-5 h-5 text-amber-500 fill-amber-400" />
            <span
              data-testid="admin-survey-avg-rating"
              className="font-mono text-xl font-extrabold text-amber-900 tabular-nums"
            >
              {stats.total > 0 ? stats.average.toFixed(1) : '-'}
            </span>
            <span className="text-xs font-semibold text-amber-800/75">/ 5</span>
          </div>
          <div className="h-7 w-px bg-amber-200" aria-hidden="true" />
          <div className="text-left leading-tight">
            <p
              data-testid="admin-survey-total-count"
              className="font-mono text-sm font-extrabold text-[#231521] tabular-nums"
            >
              {stats.total}
            </p>
            <p className="text-[11px] text-slate-600">tanggapan</p>
          </div>
        </div>
      </div>

      {stats.total === 0 ? (
        <div className="rounded-2xl border border-dashed border-pink-200 bg-white/80 py-8 px-4 text-center space-y-1.5">
          <MessageSquareHeart className="w-7 h-7 text-pink-400 mx-auto" />
          <p className="text-sm font-bold text-[#231521]">
            Belum ada penilaian pelanggan yang masuk
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Saat pelanggan mengisi survei di halaman etalase, ringkasan bintang dan komentar mereka akan langsung muncul di sini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Distribusi Bintang */}
          <div className="lg:col-span-4 rounded-2xl border border-pink-100 bg-white p-4 space-y-2.5">
            <p className="text-xs font-bold text-[#231521]">Distribusi Bintang</p>
            <div className="space-y-2">
              {stats.breakdown.map((row) => (
                <div key={row.rating} className="flex items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-0.5 w-9 shrink-0 font-mono font-semibold text-slate-700 tabular-nums">
                    {row.rating}
                    <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-pink-50 overflow-hidden border border-pink-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-[#FF1493] transition-all duration-300"
                      style={{ width: `${row.percent}%` }}
                    />
                  </div>
                  <span className="w-8 text-right font-mono text-[11px] font-semibold text-slate-600 tabular-nums shrink-0">
                    {row.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Daftar Tanggapan Terbaru */}
          <div className="lg:col-span-8 rounded-2xl border border-pink-100 bg-white divide-y divide-pink-100 overflow-hidden">
            {visibleSurveys.map((sv) => (
              <article
                key={sv.id}
                data-testid={`admin-survey-item-${sv.id}`}
                className="p-3.5 sm:p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#231521]">{sv.customerName}</span>
                    <span
                      className="inline-flex items-center gap-0.5 text-amber-500"
                      aria-label={`${sv.rating} dari 5 bintang`}
                    >
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < sv.rating ? 'fill-amber-400 text-amber-500' : 'text-slate-200'
                          }`}
                        />
                      ))}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatDateTime(sv.createdAt)}
                    </span>
                  </div>
                  {sv.comment ? (
                    <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed whitespace-pre-line">
                      {sv.comment}
                    </p>
                  ) : (
                    <p className="text-[11px] italic text-slate-400">Tanpa komentar tambahan</p>
                  )}
                </div>

                {onDeleteSurvey && (
                  <button
                    type="button"
                    onClick={() => onDeleteSurvey(sv.id)}
                    aria-label={`Hapus survei dari ${sv.customerName}`}
                    title="Hapus tanggapan ini"
                    className="w-8 h-8 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </article>
            ))}

            {hasMore && (
              <div className="p-2.5 bg-[#FFFBFD] flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-pink-700 hover:bg-pink-50 transition-colors"
                >
                  {showAll ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Tampilkan Ringkas</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Lihat Semua ({surveys.length} tanggapan)</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
