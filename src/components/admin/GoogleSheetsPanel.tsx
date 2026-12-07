import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  FolderOpen,
  RefreshCw,
  Table as TableIcon,
  Upload,
} from 'lucide-react';
import {
  clearWorkspaceAccessToken,
  getWorkspaceAccessToken,
  signInWithGoogleWorkspace,
} from '../../firebase';
import type {
  CustomerAccount,
  Expense,
  Order,
  Product,
  RewardClaim,
  StoreSettings,
} from '../../types';
import {
  createGoogleSpreadsheet,
  extractSpreadsheetIdFromUrl,
  fetchSpreadsheetMetadata,
  listDriveSpreadsheets,
  parseProductsFromSheetRows,
  readSheetTabValues,
  syncStoreDataToGoogleSheet,
  type DriveSpreadsheetFile,
  type SpreadsheetMetadata,
} from '../../utils/googleSheetsApi';

interface GoogleSheetsPanelProps {
  firebaseUser: User | null;
  settings: StoreSettings;
  products: Product[];
  orders: Order[];
  customers: CustomerAccount[];
  expenses: Expense[];
  rewardClaims: RewardClaim[];
  currentSpreadsheetUrl: string;
  onSelectSpreadsheetUrl: (url: string) => void;
  onImportProducts: (importedProducts: Product[]) => void;
}

type ConfirmAction =
  | {
      kind: 'sync-write';
      spreadsheetId: string;
      spreadsheetTitle: string;
    }
  | {
      kind: 'import-products';
      sheetTitle: string;
      productsToImport: Product[];
    }
  | null;

export function GoogleSheetsPanel({
  firebaseUser,
  settings,
  products,
  orders,
  customers,
  expenses,
  rewardClaims,
  currentSpreadsheetUrl,
  onSelectSpreadsheetUrl,
  onImportProducts,
}: GoogleSheetsPanelProps) {
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    getWorkspaceAccessToken()
  );
  const [googleEmail, setGoogleEmail] = useState<string>(firebaseUser?.email || '');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [selectedId, setSelectedId] = useState<string>(() =>
    extractSpreadsheetIdFromUrl(currentSpreadsheetUrl)
  );
  const [metadata, setMetadata] = useState<SpreadsheetMetadata | null>(null);
  const [selectedTab, setSelectedTab] = useState<string>('');
  const [newSheetTitle, setNewSheetTitle] = useState<string>(
    `${settings.storeName || 'Kedai Jajanan Kayyisa'} - Laporan Toko`
  );
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  useEffect(() => {
    if (!firebaseUser) {
      setAccessToken(null);
      setGoogleEmail('');
      setDriveFiles([]);
      setMetadata(null);
      setPreviewRows([]);
    } else if (firebaseUser.email) {
      setGoogleEmail(firebaseUser.email);
    }
  }, [firebaseUser]);

  useEffect(() => {
    const parsed = extractSpreadsheetIdFromUrl(currentSpreadsheetUrl);
    if (parsed && !selectedId) {
      setSelectedId(parsed);
    }
  }, [currentSpreadsheetUrl, selectedId]);

  const handleLoadMetadata = async (token: string, spreadsheetId: string) => {
    if (!spreadsheetId) return;
    const meta = await fetchSpreadsheetMetadata(token, spreadsheetId);
    setMetadata(meta);
    if (meta.sheetTitles.length > 0) {
      setSelectedTab((prev) =>
        prev && meta.sheetTitles.includes(prev) ? prev : meta.sheetTitles[0]
      );
    } else {
      setSelectedTab('');
    }
    if (meta.spreadsheetUrl) {
      onSelectSpreadsheetUrl(meta.spreadsheetUrl);
    }
  };

  const handleConnectGoogleSheets = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const result = await signInWithGoogleWorkspace();
      setAccessToken(result.accessToken);
      setGoogleEmail(result.user.email || 'Akun Google Terhubung');
      const files = await listDriveSpreadsheets(result.accessToken);
      setDriveFiles(files);

      const initialId =
        extractSpreadsheetIdFromUrl(currentSpreadsheetUrl) || files[0]?.id || '';
      if (initialId) {
        setSelectedId(initialId);
        await handleLoadMetadata(result.accessToken, initialId);
      }

      setStatusMsg({
        type: 'ok',
        text: `Berhasil terhubung ke Google Sheets & Drive (${result.user.email || 'Google'}). Ditemukan ${files.length} spreadsheet.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menghubungkan akun Google Sheets.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshDriveList = async () => {
    if (!accessToken) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const files = await listDriveSpreadsheets(accessToken);
      setDriveFiles(files);
      setStatusMsg({
        type: 'ok',
        text: `Daftar Google Spreadsheet diperbarui (${files.length} file ditemukan).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat Drive.';
      if (msg.toLowerCase().includes('auth') || msg.includes('401')) {
        clearWorkspaceAccessToken();
        setAccessToken(null);
      }
      setStatusMsg({ type: 'err', text: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleSelectSpreadsheet = async (nextId: string) => {
    setSelectedId(nextId);
    setPreviewRows([]);
    if (!accessToken || !nextId) {
      setMetadata(null);
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      await handleLoadMetadata(accessToken, nextId);
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuka spreadsheet.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateNewSpreadsheet = async () => {
    if (!accessToken) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const created = await createGoogleSpreadsheet(accessToken, newSheetTitle);
      setSelectedId(created.spreadsheetId);
      setMetadata(created);
      setSelectedTab(created.sheetTitles[0] || '');
      onSelectSpreadsheetUrl(created.spreadsheetUrl);
      setDriveFiles((prev) => [
        {
          id: created.spreadsheetId,
          name: created.title,
          webViewLink: created.spreadsheetUrl,
        },
        ...prev,
      ]);
      setStatusMsg({
        type: 'ok',
        text: `Spreadsheet baru "${created.title}" berhasil dibuat di Google Drive.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat spreadsheet baru.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReadSelectedTab = async () => {
    if (!accessToken || !selectedId || !selectedTab) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const rows = await readSheetTabValues(accessToken, selectedId, selectedTab);
      setPreviewRows(rows);
      setStatusMsg({
        type: 'ok',
        text: `Berhasil membaca ${rows.length} baris dari tab "${selectedTab}".`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membaca isi tab Google Sheet.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRequestSyncConfirm = () => {
    if (!accessToken || !selectedId) return;
    setConfirmAction({
      kind: 'sync-write',
      spreadsheetId: selectedId,
      spreadsheetTitle: metadata?.title || selectedId,
    });
  };

  const handleRequestImportConfirm = () => {
    if (!selectedTab || previewRows.length === 0) return;
    const parsedProducts = parseProductsFromSheetRows(previewRows);
    if (parsedProducts.length === 0) {
      setStatusMsg({
        type: 'err',
        text: `Tidak ditemukan baris produk valid pada tab "${selectedTab}". Pastikan kolom berisi Nama Produk, Kategori, HPP, dan Harga Jual (> 0).`,
      });
      return;
    }
    setConfirmAction({
      kind: 'import-products',
      sheetTitle: selectedTab,
      productsToImport: parsedProducts,
    });
  };

  const handleExecuteConfirmedAction = async () => {
    const action = confirmAction;
    if (!action) return;
    setConfirmAction(null);

    if (action.kind === 'sync-write') {
      if (!accessToken) return;
      setBusy(true);
      setStatusMsg(null);
      try {
        const res = await syncStoreDataToGoogleSheet(accessToken, action.spreadsheetId, {
          settings,
          products,
          orders,
          customers,
          expenses,
          rewardClaims,
        });
        await handleLoadMetadata(accessToken, action.spreadsheetId);
        setStatusMsg({
          type: 'ok',
          text: `Sinkronisasi Google Sheets selesai (${res.totalRowsWritten} baris ditulis ke ${res.updatedTabs.length} tab).`,
        });
      } catch (err) {
        setStatusMsg({
          type: 'err',
          text:
            err instanceof Error
              ? err.message
              : 'Gagal menulis data ke Google Sheets.',
        });
      } finally {
        setBusy(false);
      }
      return;
    }

    if (action.kind === 'import-products') {
      onImportProducts(action.productsToImport);
      setStatusMsg({
        type: 'ok',
        text: `${action.productsToImport.length} produk dari tab "${action.sheetTitle}" berhasil diimpor ke katalog toko.`,
      });
    }
  };

  return (
    <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/60 via-white to-pink-50/40 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs sm:text-sm font-bold text-[#231521] flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Integrasi Langsung Google Sheets &amp; Google Drive</span>
          </p>
          <p className="text-xs text-slate-600">
            Masuk dengan akun Google Anda untuk membuat, memilih, membaca, dan menyinkronkan data
            toko langsung ke Google Sheets.
          </p>
        </div>

        {!accessToken ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConnectGoogleSheets()}
            aria-label="Sign in with Google untuk menghubungkan Google Sheets"
            className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 shadow-2xs hover:bg-slate-50 transition-colors shrink-0 disabled:opacity-60"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 48 48"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <span>Sign in with Google</span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span className="truncate max-w-[200px]">{googleEmail || 'Terhubung'}</span>
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRefreshDriveList()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>Muat Drive</span>
            </button>
          </div>
        )}
      </div>

      {statusMsg && (
        <div
          role={statusMsg.type === 'err' ? 'alert' : 'status'}
          className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-700'
          }`}
        >
          <span>{statusMsg.text}</span>
        </div>
      )}

      {accessToken && (
        <div className="space-y-4 pt-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Pilih Spreadsheet dari Google Drive */}
            <div className="space-y-1.5">
              <label
                htmlFor="google-drive-sheet-select"
                className="block text-xs font-medium text-slate-700"
              >
                Pilih Google Spreadsheet dari Drive
              </label>
              <div className="flex gap-2">
                <select
                  id="google-drive-sheet-select"
                  value={selectedId}
                  onChange={(e) => void handleSelectSpreadsheet(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs"
                >
                  <option value="">-- Pilih Spreadsheet --</option>
                  {driveFiles.map((file) => (
                    <option key={file.id} value={file.id}>
                      {file.name}
                    </option>
                  ))}
                  {selectedId &&
                    !driveFiles.some((f) => f.id === selectedId) && (
                      <option value={selectedId}>
                        {metadata?.title || `Spreadsheet (${selectedId.slice(0, 12)}...)`}
                      </option>
                    )}
                </select>
                {metadata?.spreadsheetUrl && (
                  <a
                    href={metadata.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Buka Google Spreadsheet terpilih"
                    className="px-3 py-2 rounded-xl border border-emerald-200 bg-white text-emerald-700 inline-flex items-center justify-center shrink-0 hover:bg-emerald-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            {/* Atau Buat Spreadsheet Baru */}
            <div className="space-y-1.5">
              <label
                htmlFor="new-google-sheet-title"
                className="block text-xs font-medium text-slate-700"
              >
                Atau Buat Spreadsheet Baru di Google Drive
              </label>
              <div className="flex gap-2">
                <input
                  id="new-google-sheet-title"
                  type="text"
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                  placeholder="Nama spreadsheet baru..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-pink-200 bg-white text-xs"
                />
                <button
                  type="button"
                  disabled={busy || !newSheetTitle.trim()}
                  onClick={() => void handleCreateNewSpreadsheet()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 shrink-0"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Buat Baru</span>
                </button>
              </div>
            </div>
          </div>

          {/* Aksi Baca & Sinkronisasi ke Google Sheets */}
          {selectedId && (
            <div className="rounded-xl border border-emerald-100 bg-white p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="google-sheet-tab-select"
                    className="text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Tab Sheet:</span>
                  </label>
                  <select
                    id="google-sheet-tab-select"
                    value={selectedTab}
                    onChange={(e) => setSelectedTab(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    {metadata?.sheetTitles.length ? (
                      metadata.sheetTitles.map((tab) => (
                        <option key={tab} value={tab}>
                          {tab}
                        </option>
                      ))
                    ) : (
                      <option value="">Memuat daftar tab...</option>
                    )}
                  </select>

                  <button
                    type="button"
                    disabled={busy || !selectedTab}
                    onClick={() => void handleReadSelectedTab()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-pink-200 bg-[#FDF2F8] text-xs font-semibold text-pink-700 hover:bg-pink-100 disabled:opacity-60"
                  >
                    <TableIcon className="w-3.5 h-3.5" />
                    <span>Baca Tab Sheet</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {previewRows.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleRequestImportConfirm}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Impor Produk dari Tab</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRequestSyncConfirm}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 text-white text-xs font-semibold hover:brightness-105 disabled:opacity-60"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sinkronkan Data Toko ke Google Sheets</span>
                  </button>
                </div>
              </div>

              {previewRows.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="min-w-full text-left text-[11px] divide-y divide-slate-200">
                    <thead className="bg-slate-50 font-semibold text-slate-700">
                      <tr>
                        {previewRows[0].map((cell, idx) => (
                          <th key={idx} className="px-2.5 py-1.5 whitespace-nowrap">
                            {cell || `Kolom ${idx + 1}`}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {previewRows.slice(1, 12).map((row, rIdx) => (
                        <tr key={rIdx}>
                          {previewRows[0].map((_, cIdx) => (
                            <td
                              key={cIdx}
                              className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap max-w-[200px] truncate"
                            >
                              {row[cIdx] ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal Konfirmasi Eksplisit Sebelum Mengubah Data Google Sheet atau Katalog */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gsheet-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-pink-100 p-5 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="gsheet-confirm-title"
                  className="font-display text-base font-bold text-[#231521]"
                >
                  {confirmAction.kind === 'sync-write'
                    ? 'Konfirmasi Perbarui Google Sheets'
                    : 'Konfirmasi Impor Produk dari Sheet'}
                </h3>
                {confirmAction.kind === 'sync-write' ? (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Anda akan memperbarui isi spreadsheet{' '}
                    <strong>{confirmAction.spreadsheetTitle}</strong> pada 6 tab (
                    <em>Ringkasan, Produk, Pesanan, Pelanggan, Pengeluaran, Klaim Reward</em>)
                    dengan total <strong>{products.length} produk</strong>,{' '}
                    <strong>{orders.length} pesanan</strong>,{' '}
                    <strong>{customers.length} pelanggan</strong>,{' '}
                    <strong>{expenses.length} pengeluaran</strong>, dan{' '}
                    <strong>{rewardClaims.length} klaim reward</strong>. Isi lama di 6 tab
                    tersebut akan digantikan oleh data toko terbaru.
                  </p>
                ) : (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Ditemukan <strong>{confirmAction.productsToImport.length} produk</strong>{' '}
                    valid di tab <strong>{confirmAction.sheetTitle}</strong>. Lanjutkan
                    menambahkan produk tersebut ke katalog Kedai Jajanan Kayyisa?
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleExecuteConfirmedAction()}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold hover:brightness-105"
              >
                {confirmAction.kind === 'sync-write'
                  ? 'Ya, Perbarui Google Sheets'
                  : 'Ya, Impor Produk'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
