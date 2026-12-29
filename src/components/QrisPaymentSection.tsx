import { useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  Download,
  ImagePlus,
  QrCode,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  MAX_PAYMENT_PROOF_LENGTH,
  compressPosterImageFileToDataUrl,
  downloadDataOrRemoteImage,
  isValidPaymentProofUrl,
  isValidQrisImageUrl,
} from '../utils/image';

interface QrisPaymentSectionProps {
  qrisImageUrl?: string;
  paymentProofUrl?: string;
  paymentProofUploadedAt?: string;
  storeName?: string;
  orderNumber?: string;
  allowUploadProof?: boolean;
  compact?: boolean;
  onChangeProof?: (nextUrl: string, uploadedAt?: string) => void;
}

export function QrisPaymentSection({
  qrisImageUrl,
  paymentProofUrl,
  paymentProofUploadedAt,
  storeName = 'Kedai Jajanan Kayyisa',
  orderNumber,
  allowUploadProof = false,
  compact = false,
  onChangeProof,
}: QrisPaymentSectionProps) {
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewImg, setPreviewImg] = useState<{ src: string; title: string } | null>(null);

  const hasQris = isValidQrisImageUrl(qrisImageUrl);
  const hasProof = isValidPaymentProofUrl(paymentProofUrl);

  const handleDownloadQris = async () => {
    if (!hasQris || !qrisImageUrl) return;
    setDownloading(true);
    setError('');
    try {
      const slug = storeName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const ok = await downloadDataOrRemoteImage(
        qrisImageUrl,
        `QRIS-${slug || 'kedai'}.jpg`
      );
      if (ok) {
        setNotice('Kode QRIS berhasil diunduh.');
        window.setTimeout(() => setNotice(''), 2500);
      } else {
        setError('Gagal mengunduh kode QRIS. Coba tekan gambar untuk memperbesar.');
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleUploadProof = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onChangeProof) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const compressed = await compressPosterImageFileToDataUrl(file, MAX_PAYMENT_PROOF_LENGTH);
      onChangeProof(compressed, new Date().toISOString());
      setNotice('Bukti pembayaran QRIS berhasil dilampirkan.');
      window.setTimeout(() => setNotice(''), 2500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memproses bukti pembayaran QRIS.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div
        className={`rounded-2xl border border-pink-200/80 bg-[#FDF2F8]/70 ${
          compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#FF1493] to-[#EC4899] text-white flex items-center justify-center shrink-0">
              <QrCode className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#231521] truncate">
                Pembayaran QRIS {orderNumber ? `· ${orderNumber}` : ''}
              </p>
              <p className="text-[11px] text-slate-600">
                {hasQris
                  ? 'Download atau scan kode QRIS, lalu lampirkan bukti bayar.'
                  : 'Kode QRIS belum diunggah oleh admin.'}
              </p>
            </div>
          </div>
        </div>

        {/* Bilah Download Kode QRIS */}
        {hasQris && qrisImageUrl && (
          <div className="rounded-xl bg-white border border-pink-100 p-2.5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() =>
                setPreviewImg({
                  src: qrisImageUrl,
                  title: `Kode QRIS — ${storeName}`,
                })
              }
              className="flex items-center gap-2.5 min-w-0 text-left group"
              aria-label="Perbesar kode QRIS"
            >
              <div className="w-12 h-12 rounded-xl overflow-hidden border border-pink-100 bg-white shrink-0 relative">
                <img
                  src={qrisImageUrl}
                  alt={`Kode QRIS ${storeName}`}
                  className="w-full h-full object-contain"
                />
                <span className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <ZoomIn className="w-3.5 h-3.5 text-white" />
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  Kode QRIS Resmi
                </p>
                <p className="text-[11px] text-pink-700">Ketuk gambar untuk perbesar</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadQris()}
              disabled={downloading}
              data-testid="download-qris-btn"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold hover:brightness-105 disabled:opacity-60 transition-all shrink-0 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Mengunduh...' : 'Download QRIS'}</span>
            </button>
          </div>
        )}

        {/* Bilah Bukti Pembayaran QRIS */}
        {(allowUploadProof || hasProof) && (
          <div
            data-testid="qris-payment-proof-bar"
            className="rounded-xl bg-white border border-pink-100 p-2.5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  {hasProof && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  )}
                  <span>Bukti Pembayaran QRIS</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  {hasProof
                    ? paymentProofUploadedAt
                      ? 'Bukti bayar telah diunggah.'
                      : 'Bukti pembayaran terlampir.'
                    : 'Unggah screenshot atau foto struk transfer QRIS.'}
                </p>
              </div>

              {allowUploadProof && onChangeProof && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-pink-200 bg-[#FDF2F8] text-xs font-semibold text-pink-700 hover:bg-pink-100 cursor-pointer transition-colors">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{busy ? 'Memproses...' : hasProof ? 'Ganti Bukti' : 'Upload Bukti'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadProof}
                      disabled={busy}
                      className="sr-only"
                    />
                  </label>
                  {hasProof && (
                    <button
                      type="button"
                      onClick={() => onChangeProof('', undefined)}
                      aria-label="Hapus bukti pembayaran QRIS"
                      className="w-8 h-8 rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {hasProof && paymentProofUrl && (
              <button
                type="button"
                onClick={() =>
                  setPreviewImg({
                    src: paymentProofUrl,
                    title: orderNumber
                      ? `Bukti Pembayaran QRIS — ${orderNumber}`
                      : 'Bukti Pembayaran QRIS',
                  })
                }
                className="w-full rounded-xl overflow-hidden border border-emerald-200 bg-emerald-50/40 p-1.5 flex items-center gap-2.5 text-left hover:bg-emerald-50 transition-colors"
              >
                <img
                  src={paymentProofUrl}
                  alt="Bukti pembayaran QRIS"
                  className="w-12 h-12 rounded-lg object-cover border border-emerald-200 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-emerald-800 truncate">
                    Lihat Bukti Pembayaran
                  </p>
                  <p className="text-[11px] text-emerald-700/80">
                    Ketuk untuk membuka ukuran penuh
                  </p>
                </div>
                <ZoomIn className="w-4 h-4 text-emerald-700 shrink-0 mr-1" />
              </button>
            )}
          </div>
        )}

        {error && (
          <p className="text-[11px] text-rose-600 font-medium" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="text-[11px] text-emerald-700 font-medium" role="status">
            {notice}
          </p>
        )}
      </div>

      {/* Modal Pratinjau Gambar Penuh */}
      {previewImg && (
        <div
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={previewImg.title}
          onClick={() => setPreviewImg(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white overflow-hidden shadow-2xl border border-pink-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#FDF2F8] border-b border-pink-100 flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#231521] truncate">{previewImg.title}</p>
              <button
                type="button"
                onClick={() => setPreviewImg(null)}
                aria-label="Tutup pratinjau gambar"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-600 hover:bg-pink-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={previewImg.src}
                alt={previewImg.title}
                className="max-w-full max-h-[65vh] object-contain rounded-xl bg-white"
              />
            </div>
            {previewImg.src === qrisImageUrl && (
              <div className="px-4 py-3 border-t border-pink-100 bg-white flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleDownloadQris()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold hover:brightness-105"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Kode QRIS</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
