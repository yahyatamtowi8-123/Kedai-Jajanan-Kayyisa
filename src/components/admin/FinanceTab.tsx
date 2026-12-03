import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  Edit3,
  FileDown,
  Layers,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Expense,
  Order,
  PeriodFilter,
  Product,
  ProductCategory,
  ProductPriceOption,
  StoreSettings,
} from '../../types';
import {
  buildBulkProducts,
  calculateFinancialSummary,
  filterByPeriod,
  generateEntityId,
  generateFinancialCsv,
  getProductPriceOptions,
  getProductPriceSummary,
  getProductVariations,
  type BulkProductRowInput,
} from '../../utils/business';
import { formatRupiah, formatShortDate, toLocalDateKey } from '../../utils/format';
import { compressImageFileToDataUrl } from '../../utils/image';
import { downloadFinanceReportPdf } from '../../utils/pdfReceipt';
import { ProductArtwork } from '../ProductArtwork';

interface FinanceTabProps {
  products: Product[];
  orders: Order[];
  expenses: Expense[];
  settings: StoreSettings;
  onSaveProduct: (product: Product) => void;
  onSaveProductsBulk: (newProducts: Product[]) => void;
  onDeleteProduct: (productId: string) => void;
  onAddExpense: (expense: Expense) => void;
  onDeleteExpense: (expenseId: string) => void;
}

interface ProductPriceDraft {
  id: string;
  label: string;
  costPrice: string;
  price: string;
}

interface ProductFormState {
  id?: string;
  name: string;
  category: ProductCategory;
  description: string;
  priceOptions: ProductPriceDraft[];
  variations: string[];
  available: boolean;
  imageUrl: string;
}

interface BulkDraftRow extends BulkProductRowInput {
  key: string;
}

function createPriceDraft(index: number, seed?: Partial<ProductPriceDraft>): ProductPriceDraft {
  return {
    id: seed?.id || `opt-${Date.now().toString(36)}-${index + 1}`,
    label: seed?.label ?? (index === 0 ? 'Reguler' : ''),
    costPrice: seed?.costPrice ?? '',
    price: seed?.price ?? '',
  };
}

function createEmptyProductForm(): ProductFormState {
  return {
    name: '',
    category: 'Makanan',
    description: '',
    priceOptions: [createPriceDraft(0, { id: 'opt-1', label: 'Reguler' })],
    variations: [],
    available: true,
    imageUrl: '',
  };
}

function createEmptyBulkRow(): BulkDraftRow {
  return {
    key: `row-${Math.random().toString(36).slice(2, 9)}`,
    name: '',
    category: 'Makanan',
    costPrice: '',
    price: '',
    available: true,
    description: '',
  };
}

export function FinanceTab({
  products,
  orders,
  expenses,
  settings,
  onSaveProduct,
  onSaveProductsBulk,
  onDeleteProduct,
  onAddExpense,
  onDeleteExpense,
}: FinanceTabProps) {
  const [subTab, setSubTab] = useState<'report' | 'products'>('report');

  // State Laporan Keuangan
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [customStart, setCustomStart] = useState(() => toLocalDateKey(new Date()));
  const [customEnd, setCustomEnd] = useState(() => toLocalDateKey(new Date()));

  // Form Pengeluaran Operasional
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('Dapur & Bahan');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => toLocalDateKey(new Date()));
  const [expNotes, setExpNotes] = useState('');

  // State Manajemen Produk & HPP
  const [productSearch, setProductSearch] = useState('');
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormState>(() =>
    createEmptyProductForm()
  );
  const [variationDraft, setVariationDraft] = useState('');
  const [productError, setProductError] = useState('');
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);

  // State Input Produk Kolektif (Banyak Sekaligus)
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkRows, setBulkRows] = useState<BulkDraftRow[]>(() => [
    createEmptyBulkRow(),
    createEmptyBulkRow(),
    createEmptyBulkRow(),
  ]);
  const [bulkPasteText, setBulkPasteText] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);

  const filteredOrders = useMemo(
    () =>
      filterByPeriod(
        orders,
        (o) => o.createdAt,
        period,
        { start: customStart, end: customEnd }
      ),
    [orders, period, customStart, customEnd]
  );

  const filteredExpenses = useMemo(
    () =>
      filterByPeriod(
        expenses,
        (e) => e.date,
        period,
        { start: customStart, end: customEnd }
      ),
    [expenses, period, customStart, customEnd]
  );

  const summary = useMemo(
    () => calculateFinancialSummary(filteredOrders, filteredExpenses),
    [filteredOrders, filteredExpenses]
  );

  const periodLabel = useMemo(() => {
    if (period === 'today') return `Hari Ini (${formatShortDate(toLocalDateKey(new Date()))})`;
    if (period === 'month') return 'Bulan Ini';
    if (period === 'custom') {
      return `${formatShortDate(customStart)} s.d. ${formatShortDate(customEnd)}`;
    }
    return 'Semua Waktu';
  }, [period, customStart, customEnd]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) =>
      !q ? true : p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const handleExportCsv = () => {
    const csvContent = '\uFEFF' + generateFinancialCsv(filteredOrders, filteredExpenses);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-keuangan-kayyisa-${toLocalDateKey(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    downloadFinanceReportPdf(
      filteredOrders,
      filteredExpenses,
      summary,
      settings,
      periodLabel
    );
  };

  const handleAddExpenseSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;

    onAddExpense({
      id: generateEntityId('exp'),
      title: expTitle.trim(),
      category: expCategory,
      amount: Math.round(numericAmount),
      date: expDate || toLocalDateKey(new Date()),
      notes: expNotes.trim(),
    });
    setExpTitle('');
    setExpAmount('');
    setExpNotes('');
  };

  const openNewProductModal = () => {
    setProductForm(createEmptyProductForm());
    setVariationDraft('');
    setProductError('');
    setIsProductModalOpen(true);
  };

  const openEditProductModal = (product: Product) => {
    const opts = getProductPriceOptions(product);
    const vars = getProductVariations(product);
    setProductForm({
      id: product.id,
      name: product.name,
      category: product.category,
      description: product.description,
      priceOptions: opts.map((opt, idx) =>
        createPriceDraft(idx, {
          id: opt.id,
          label: opt.label,
          costPrice: String(opt.costPrice),
          price: String(opt.price),
        })
      ),
      variations: vars,
      available: product.available,
      imageUrl: product.imageUrl || '',
    });
    setVariationDraft('');
    setProductError('');
    setIsProductModalOpen(true);
  };

  const handleAddPriceOptionRow = () => {
    setProductForm((prev) => {
      if (prev.priceOptions.length >= 20) return prev;
      const nextIdx = prev.priceOptions.length;
      const defaultLabels = ['Reguler', 'Jumbo', 'Paket Hemat', 'Spesial'];
      return {
        ...prev,
        priceOptions: [
          ...prev.priceOptions,
          createPriceDraft(nextIdx, {
            id: `opt-${Date.now().toString(36)}-${nextIdx + 1}`,
            label: defaultLabels[nextIdx] || `Pilihan ${nextIdx + 1}`,
          }),
        ],
      };
    });
  };

  const handleUpdatePriceOptionRow = (
    rowId: string,
    field: 'label' | 'costPrice' | 'price',
    value: string
  ) => {
    setProductForm((prev) => ({
      ...prev,
      priceOptions: prev.priceOptions.map((row) =>
        row.id === rowId ? { ...row, [field]: value } : row
      ),
    }));
  };

  const handleRemovePriceOptionRow = (rowId: string) => {
    setProductForm((prev) => {
      if (prev.priceOptions.length <= 1) return prev;
      return {
        ...prev,
        priceOptions: prev.priceOptions.filter((row) => row.id !== rowId),
      };
    });
  };

  const handleAddVariation = () => {
    const rawParts = variationDraft
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawParts.length === 0) return;

    setProductForm((prev) => {
      const seen = new Set(prev.variations.map((v) => v.toLowerCase()));
      const next = [...prev.variations];
      for (const part of rawParts) {
        if (next.length >= 30) break;
        const clean = part.slice(0, 60);
        if (!seen.has(clean.toLowerCase())) {
          seen.add(clean.toLowerCase());
          next.push(clean);
        }
      }
      return { ...prev, variations: next };
    });
    setVariationDraft('');
  };

  const handleRemoveVariation = (index: number) => {
    setProductForm((prev) => ({
      ...prev,
      variations: prev.variations.filter((_, i) => i !== index),
    }));
  };

  const handleProductImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressedUrl = await compressImageFileToDataUrl(file, 480, 0.85);
      setProductForm((prev) => ({ ...prev, imageUrl: compressedUrl }));
    } catch {
      // Abaikan jika gagal membaca file gambar
    }
  };

  const handleSaveProductSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) {
      setProductError('Nama produk wajib diisi.');
      return;
    }
    if (productForm.priceOptions.length === 0) {
      setProductError('Minimal harus ada 1 daftar HPP & harga jual.');
      return;
    }

    const normalizedOptions: ProductPriceOption[] = [];
    for (let i = 0; i < productForm.priceOptions.length; i += 1) {
      const row = productForm.priceOptions[i];
      const cost = row.costPrice.trim() === '' ? 0 : Number(row.costPrice);
      const sell = Number(row.price);
      const label = row.label.trim() || `Harga ${i + 1}`;

      if (!Number.isFinite(cost) || cost < 0 || !Number.isFinite(sell) || sell <= 0) {
        setProductError(
          `Baris harga "${label}" harus memiliki HPP >= 0 dan Harga Jual lebih dari 0.`
        );
        return;
      }

      normalizedOptions.push({
        id: row.id || `opt-${i + 1}`,
        label: label.slice(0, 60),
        costPrice: Math.round(cost),
        price: Math.round(sell),
      });
    }

    // Jika ada ketikan variasi yang belum sempat diklik Tambah, ikutkan otomatis
    const pendingVars = variationDraft
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const seenVars = new Set<string>();
    const normalizedVariations: string[] = [];
    for (const raw of [...productForm.variations, ...pendingVars]) {
      const clean = raw.trim().slice(0, 60);
      if (!clean || seenVars.has(clean.toLowerCase())) continue;
      seenVars.add(clean.toLowerCase());
      normalizedVariations.push(clean);
      if (normalizedVariations.length >= 30) break;
    }

    const primaryOption = normalizedOptions[0];
    const existing = productForm.id
      ? products.find((p) => p.id === productForm.id)
      : undefined;

    onSaveProduct({
      id: productForm.id || generateEntityId('prod'),
      name: productForm.name.trim(),
      category: productForm.category,
      description:
        productForm.description.trim() ||
        'Jajanan spesial Kedai Jajanan Kayyisa yang dibuat segar setiap hari.',
      costPrice: primaryOption.costPrice,
      price: primaryOption.price,
      priceOptions: normalizedOptions,
      ...(normalizedVariations.length > 0 ? { variations: normalizedVariations } : {}),
      available: productForm.available,
      imageUrl: productForm.imageUrl.trim() || undefined,
      artworkId: productForm.imageUrl.trim()
        ? undefined
        : existing?.artworkId || 'default_snack',
      createdAt: existing?.createdAt || new Date().toISOString(),
    });
    setVariationDraft('');
    setIsProductModalOpen(false);
  };

  const openBulkModal = () => {
    setBulkRows([createEmptyBulkRow(), createEmptyBulkRow(), createEmptyBulkRow()]);
    setBulkPasteText('');
    setShowBulkPaste(false);
    setBulkErrors([]);
    setIsBulkModalOpen(true);
  };

  const handleApplyBulkPaste = () => {
    const lines = bulkPasteText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const parsed: BulkDraftRow[] = lines.map((line) => {
      const parts = line.split(/[;|,\t]/).map((p) => p.trim());
      const rawCat = (parts[1] || '').toLowerCase();
      const cat: ProductCategory = rawCat.includes('minum') ? 'Minuman' : 'Makanan';
      return {
        key: `row-${Math.random().toString(36).slice(2, 9)}`,
        name: parts[0] || '',
        category: cat,
        costPrice: parts[2] || '0',
        price: parts[3] || '',
        available: true,
        description: parts[4] || '',
      };
    });

    setBulkRows(parsed);
    setShowBulkPaste(false);
    setBulkErrors([]);
  };

  const handleSaveBulkSubmit = (e: FormEvent) => {
    e.preventDefault();
    const { validProducts, errors } = buildBulkProducts(bulkRows);
    if (errors.length > 0) {
      setBulkErrors(errors);
      return;
    }
    onSaveProductsBulk(validProducts);
    setIsBulkModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Sub-Navigasi Tab */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Bagian Modal, Omzet & Laba"
          className="inline-flex items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-pink-100"
        >
          <button
            role="tab"
            type="button"
            aria-selected={subTab === 'report'}
            onClick={() => setSubTab('report')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
              subTab === 'report'
                ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white'
                : 'text-slate-600 hover:bg-[#FDF2F8] hover:text-pink-700'
            }`}
          >
            <span className="hidden sm:inline">Laporan Keuangan &amp; Pengeluaran</span>
            <span className="sm:hidden">Laporan</span>
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={subTab === 'products'}
            onClick={() => setSubTab('products')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
              subTab === 'products'
                ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white'
                : 'text-slate-600 hover:bg-[#FDF2F8] hover:text-pink-700'
            }`}
          >
            <span className="hidden sm:inline">Manajemen Produk &amp; HPP ({products.length})</span>
            <span className="sm:hidden">Produk ({products.length})</span>
          </button>
        </div>

        {subTab === 'report' ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportPdf}
              aria-label="Download Laporan Keuangan PDF"
              className="inline-flex items-center justify-center gap-2 w-10 h-10 sm:w-auto sm:h-auto sm:px-4 sm:py-2.5 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs sm:text-sm font-semibold hover:brightness-105 transition-all whitespace-nowrap"
            >
              <FileDown className="w-4 h-4" />
              <span className="hidden sm:inline">Download PDF</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              aria-label="Ekspor Laporan CSV atau Excel"
              className="inline-flex items-center justify-center gap-2 w-10 h-10 sm:w-auto sm:h-auto sm:px-4 sm:py-2.5 rounded-xl border border-pink-200 bg-white text-xs sm:text-sm font-semibold text-pink-700 hover:bg-[#FDF2F8] transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">CSV / Excel</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openBulkModal}
              aria-label="Input Produk Kolektif Banyak Sekaligus"
              className="inline-flex items-center justify-center gap-2 w-10 h-10 sm:w-auto sm:h-auto sm:px-4 sm:py-2.5 rounded-xl border border-pink-200 bg-white text-xs sm:text-sm font-semibold text-pink-700 hover:bg-[#FDF2F8] transition-colors whitespace-nowrap"
            >
              <Layers className="w-4 h-4" />
              <span className="hidden sm:inline">Tambah Banyak Produk</span>
            </button>
            <button
              type="button"
              onClick={openNewProductModal}
              aria-label="Tambah Produk Baru"
              className="inline-flex items-center justify-center gap-2 w-10 h-10 sm:w-auto sm:h-auto sm:px-4 sm:py-2.5 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs sm:text-sm font-semibold hover:brightness-105 transition-all whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Tambah Produk</span>
            </button>
          </div>
        )}
      </div>

      {subTab === 'report' ? (
        <div className="space-y-6">
          {/* Filter Periode */}
          <div className="rounded-2xl border border-pink-100 bg-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'today', label: 'Hari Ini' },
                  { id: 'month', label: 'Bulan Ini' },
                  { id: 'all', label: 'Semua Waktu' },
                  { id: 'custom', label: 'Rentang Tanggal' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPeriod(item.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    period === item.id
                      ? 'bg-[#FDF2F8] text-pink-700 border border-pink-300'
                      : 'text-slate-600 hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {period === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label htmlFor="date-start" className="text-slate-500">
                  Dari
                </label>
                <input
                  id="date-start"
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-pink-200 font-mono"
                />
                <label htmlFor="date-end" className="text-slate-500">
                  Sampai
                </label>
                <input
                  id="date-end"
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-pink-200 font-mono"
                />
              </div>
            )}
          </div>

          {/* 4 Kartu Keuangan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-pink-100 bg-white p-5 space-y-1.5">
              <p className="text-xs font-medium text-slate-500">
                Total Omzet (Pendapatan Kotor)
              </p>
              <p className="font-mono text-2xl font-bold text-pink-700 tabular-nums">
                {formatRupiah(summary.totalOmzet)}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                Dari {summary.completedOrderCount} pesanan selesai
              </p>
            </div>

            <div className="rounded-2xl border border-pink-100 bg-white p-5 space-y-1.5">
              <p className="text-xs font-medium text-slate-500">Total HPP Produk Terjual</p>
              <p className="font-mono text-2xl font-bold text-[#231521] tabular-nums">
                {formatRupiah(summary.totalHpp)}
              </p>
              <p className="text-xs text-slate-500">Akumulasi harga modal menu</p>
            </div>

            <div className="rounded-2xl border border-pink-100 bg-white p-5 space-y-1.5">
              <p className="text-xs font-medium text-slate-500">
                Pengeluaran Operasional
              </p>
              <p className="font-mono text-2xl font-bold text-amber-700 tabular-nums">
                {formatRupiah(summary.totalOperationalExpense)}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                Total Modal (HPP + Ops): {formatRupiah(summary.totalModal)}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-1.5">
              <p className="text-xs font-semibold text-emerald-800">
                Laba Bersih (Omzet - Total Modal)
              </p>
              <p
                className={`font-mono text-2xl font-bold tabular-nums ${
                  summary.labaBersih >= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {formatRupiah(summary.labaBersih)}
              </p>
              <p className="text-xs text-emerald-800 tabular-nums">
                Margin bersih: {summary.grossMarginPct}%
              </p>
            </div>
          </div>

          {/* Pengeluaran Operasional */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleAddExpenseSubmit}
              className="lg:col-span-5 rounded-2xl border border-pink-100 bg-white p-5 space-y-3.5"
            >
              <h3 className="font-display text-base font-bold text-[#231521]">
                Catat Pengeluaran Operasional
              </h3>
              <p className="text-xs text-slate-500">
                Masukkan biaya gas, kemasan, listrik, atau bahan tambahan lainnya.
              </p>

              <div>
                <label htmlFor="exp-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Pengeluaran
                </label>
                <input
                  id="exp-title"
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="Contoh: Beli Cup & Sedotan Pink"
                  className="w-full px-3 py-2 rounded-xl border border-pink-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="exp-category" className="block text-xs font-medium text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    id="exp-category"
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-pink-200 text-sm bg-white"
                  >
                    <option value="Dapur & Bahan">Dapur &amp; Bahan</option>
                    <option value="Kemasan">Kemasan</option>
                    <option value="Listrik & Air">Listrik &amp; Air</option>
                    <option value="Promosi">Promosi</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="exp-date" className="block text-xs font-medium text-slate-700 mb-1">
                    Tanggal
                  </label>
                  <input
                    id="exp-date"
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-pink-200 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="exp-amount" className="block text-xs font-medium text-slate-700 mb-1">
                  Nominal (Rp)
                </label>
                <input
                  id="exp-amount"
                  type="number"
                  min={100}
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="35000"
                  className="w-full px-3 py-2 rounded-xl border border-pink-200 text-sm font-mono"
                />
              </div>

              <div>
                <label htmlFor="exp-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  id="exp-notes"
                  type="text"
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                  placeholder="Keterangan singkat"
                  className="w-full px-3 py-2 rounded-xl border border-pink-200 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-sm font-semibold hover:brightness-105 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan Pengeluaran</span>
              </button>
            </form>

            <div className="lg:col-span-7 rounded-2xl border border-pink-100 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-pink-100 flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#231521]">
                  Riwayat Pengeluaran Operasional
                </h3>
                <span className="text-xs font-mono text-pink-700 tabular-nums">
                  {filteredExpenses.length} catatan
                </span>
              </div>

              {filteredExpenses.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">
                  Belum ada pengeluaran operasional pada periode ini.
                </p>
              ) : (
                <ul className="divide-y divide-pink-100">
                  {filteredExpenses.map((exp) => (
                    <li
                      key={exp.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {exp.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {exp.category} · {formatShortDate(exp.date)}
                          {exp.notes ? ` · ${exp.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-sm font-bold text-amber-700 tabular-nums">
                          {formatRupiah(exp.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(exp.id)}
                          aria-label={`Hapus pengeluaran ${exp.title}`}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Sub-tab Manajemen Produk & HPP */
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="admin-product-search" className="sr-only">
              Cari produk atau kategori
            </label>
            <input
              id="admin-product-search"
              type="search"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Cari produk atau kategori..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-pink-200 bg-white text-sm"
            />
          </div>

          <div className="rounded-2xl border border-pink-100 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-pink-100 bg-[#FDF2F8]/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Menu Jajanan</th>
                    <th className="py-3 px-4">Kategori</th>
                    <th className="py-3 px-4 text-right">Harga Modal (HPP)</th>
                    <th className="py-3 px-4 text-right">Harga Jual</th>
                    <th className="py-3 px-4 text-right">Laba / Porsi</th>
                    <th className="py-3 px-4">Stok</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pink-100 text-sm">
                  {filteredProducts.map((product) => {
                    const options = getProductPriceOptions(product);
                    const variations = getProductVariations(product);
                    const priceSummary = getProductPriceSummary(product);
                    const unitProfit = options[0].price - options[0].costPrice;
                    return (
                      <tr key={product.id} className="hover:bg-[#FDF2F8]/40 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-10 rounded-xl overflow-hidden shrink-0">
                              <ProductArtwork
                                imageUrl={product.imageUrl}
                                artworkId={product.artworkId}
                                name={product.name}
                                category={product.category}
                              />
                            </div>
                            <div className="min-w-0 max-w-xs">
                              <p className="font-semibold text-[#231521] truncate">
                                {product.name}
                              </p>
                              <p className="text-xs text-slate-500 truncate">
                                {product.description}
                              </p>
                              {variations.length > 0 && (
                                <p className="text-[11px] font-medium text-pink-700 truncate mt-0.5">
                                  Variasi: {variations.join(', ')}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-pink-700">
                          {product.category}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600">
                          {priceSummary.hasMultiplePrices && priceSummary.minCost !== priceSummary.maxCost
                            ? `${formatRupiah(priceSummary.minCost)} – ${formatRupiah(priceSummary.maxCost)}`
                            : formatRupiah(options[0].costPrice)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#231521]">
                          {priceSummary.hasMultiplePrices && priceSummary.minPrice !== priceSummary.maxPrice
                            ? `${formatRupiah(priceSummary.minPrice)} – ${formatRupiah(priceSummary.maxPrice)}`
                            : formatRupiah(options[0].price)}
                          {priceSummary.hasMultiplePrices && (
                            <span className="block text-[11px] font-sans font-normal text-pink-700">
                              {options.length} pilihan harga
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-emerald-700">
                          {priceSummary.hasMultiplePrices
                            ? `${formatRupiah(
                                Math.min(...options.map((o) => o.price - o.costPrice))
                              )} – ${formatRupiah(
                                Math.max(...options.map((o) => o.price - o.costPrice))
                              )}`
                            : formatRupiah(unitProfit)}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() =>
                              onSaveProduct({ ...product, available: !product.available })
                            }
                            className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                              product.available
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                            }`}
                          >
                            {product.available ? 'Tersedia' : 'Habis'}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditProductModal(product)}
                              aria-label={`Edit produk ${product.name}`}
                              className="w-8 h-8 rounded-xl border border-pink-200 flex items-center justify-center text-pink-700 hover:bg-[#FDF2F8]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteProdId === product.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteProduct(product.id);
                                  setConfirmDeleteProdId(null);
                                }}
                                className="px-2.5 py-1 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                              >
                                Hapus?
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProdId(product.id)}
                                aria-label={`Hapus produk ${product.name}`}
                                className="w-8 h-8 rounded-xl border border-slate-200 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:border-rose-200"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Produk Tunggal */}
      {isProductModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-pink-100 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-pink-100 bg-[#FDF2F8]">
              <h3 id="product-modal-title" className="font-display text-base font-bold text-[#231521]">
                {productForm.id ? 'Edit Produk & HPP' : 'Tambah Produk Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                aria-label="Tutup modal produk"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-pink-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProductSubmit} className="p-6 space-y-4 overflow-y-auto">
              {productError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-medium text-rose-700"
                >
                  {productError}
                </div>
              )}

              <div>
                <label htmlFor="prod-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Jajanan / Minuman
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  placeholder="Contoh: Cireng Bumbu Rujak"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-category" className="block text-xs font-medium text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    id="prod-category"
                    value={productForm.category}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        category: e.target.value as ProductCategory,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm bg-white"
                  >
                    <option value="Makanan">Makanan</option>
                    <option value="Minuman">Minuman</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="prod-avail" className="block text-xs font-medium text-slate-700 mb-1">
                    Status Stok
                  </label>
                  <select
                    id="prod-avail"
                    value={productForm.available ? 'tersedia' : 'habis'}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        available: e.target.value === 'tersedia',
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm bg-white"
                  >
                    <option value="tersedia">Tersedia</option>
                    <option value="habis">Habis</option>
                  </select>
                </div>
              </div>

              {/* Pengaturan Multi HPP & Harga Jual */}
              <div className="rounded-2xl border border-pink-200 bg-[#FDF2F8]/55 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#231521]">
                      Daftar Harga Jual &amp; HPP (Bisa Lebih dari 1)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Tambahkan paket ukuran/porsi (misal: Reguler, Jumbo, Box) agar pelanggan bebas memilih harga.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddPriceOptionRow}
                    disabled={productForm.priceOptions.length >= 20}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-pink-300 text-xs font-semibold text-pink-700 hover:bg-pink-50 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Harga &amp; HPP</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {productForm.priceOptions.map((opt, idx) => {
                    const rowCost = Number(opt.costPrice || 0);
                    const rowPrice = Number(opt.price || 0);
                    const rowProfit =
                      Number.isFinite(rowPrice) && Number.isFinite(rowCost) && rowPrice > 0
                        ? rowPrice - rowCost
                        : null;
                    return (
                      <div
                        key={opt.id}
                        className="rounded-xl border border-pink-100 bg-white p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                      >
                        <div className="sm:col-span-4">
                          <label
                            htmlFor={`prod-opt-label-${idx}`}
                            className="block text-[11px] font-medium text-slate-600 mb-1"
                          >
                            Label Harga #{idx + 1}
                          </label>
                          <input
                            id={`prod-opt-label-${idx}`}
                            type="text"
                            required
                            maxLength={60}
                            value={opt.label}
                            onChange={(e) =>
                              handleUpdatePriceOptionRow(opt.id, 'label', e.target.value)
                            }
                            placeholder="Reguler / Jumbo"
                            className="w-full px-3 py-2 rounded-xl border border-pink-200 text-xs font-medium"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label
                            htmlFor={`prod-opt-cost-${idx}`}
                            className="block text-[11px] font-medium text-slate-600 mb-1"
                          >
                            HPP (Rp)
                          </label>
                          <input
                            id={`prod-opt-cost-${idx}`}
                            type="number"
                            min={0}
                            required
                            value={opt.costPrice}
                            onChange={(e) =>
                              handleUpdatePriceOptionRow(opt.id, 'costPrice', e.target.value)
                            }
                            placeholder="8000"
                            className="w-full px-3 py-2 rounded-xl border border-pink-200 text-xs font-mono"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label
                            htmlFor={`prod-opt-price-${idx}`}
                            className="block text-[11px] font-medium text-slate-600 mb-1"
                          >
                            Harga Jual (Rp)
                            {rowProfit !== null && (
                              <span className="ml-1.5 text-[10px] font-semibold text-emerald-700">
                                (Laba {formatRupiah(rowProfit)})
                              </span>
                            )}
                          </label>
                          <input
                            id={`prod-opt-price-${idx}`}
                            type="number"
                            min={100}
                            required
                            value={opt.price}
                            onChange={(e) =>
                              handleUpdatePriceOptionRow(opt.id, 'price', e.target.value)
                            }
                            placeholder="15000"
                            className="w-full px-3 py-2 rounded-xl border border-pink-200 text-xs font-mono"
                          />
                        </div>

                        <div className="sm:col-span-1 flex justify-end">
                          {productForm.priceOptions.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemovePriceOptionRow(opt.id)}
                              aria-label={`Hapus opsi harga ${opt.label || idx + 1}`}
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bilah Variasi Menu untuk Produk yang Sama */}
              <div className="rounded-2xl border border-pink-200 bg-[#FFFBFD] p-3.5 space-y-2.5">
                <div>
                  <label
                    htmlFor="prod-variation-input"
                    className="block text-xs font-bold text-[#231521]"
                  >
                    Variasi Menu (Opsional)
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Tambahkan varian rasa, topping, atau level (misal: Original, Pedas, Keju) agar tidak perlu input produk berulang.
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    id="prod-variation-input"
                    type="text"
                    value={variationDraft}
                    onChange={(e) => setVariationDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddVariation();
                      }
                    }}
                    placeholder="Ketik variasi lalu Tambah (atau pisahkan koma: Original, Pedas, Keju)"
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-pink-200 bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddVariation}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-pink-700 hover:bg-[#FDF2F8] shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Variasi</span>
                  </button>
                </div>

                {productForm.variations.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {productForm.variations.map((v, vIdx) => (
                      <span
                        key={`${v}-${vIdx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#FDF2F8] border border-pink-200 text-xs font-medium text-pink-800"
                      >
                        <span>{v}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveVariation(vIdx)}
                          aria-label={`Hapus variasi ${v}`}
                          className="text-pink-500 hover:text-rose-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="prod-desc" className="block text-xs font-medium text-slate-700 mb-1">
                  Deskripsi Singkat
                </label>
                <textarea
                  id="prod-desc"
                  rows={2}
                  value={productForm.description}
                  onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                  placeholder="Jelaskan rasa, porsi, atau topping jajanan..."
                  className="w-full px-3.5 py-2 rounded-xl border border-pink-200 text-sm"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="prod-img-url" className="block text-xs font-medium text-slate-700">
                  Foto Produk (URL atau Upload File)
                </label>
                <div className="flex gap-2">
                  <input
                    id="prod-img-url"
                    type="text"
                    value={productForm.imageUrl}
                    onChange={(e) => setProductForm({ ...productForm, imageUrl: e.target.value })}
                    placeholder="Tempel URL foto atau unggah file..."
                    className="flex-1 px-3.5 py-2 rounded-xl border border-pink-200 text-xs"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-pink-200 bg-[#FDF2F8] text-xs font-semibold text-pink-700 cursor-pointer hover:bg-pink-100 transition-colors shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleProductImageUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-sm font-semibold hover:brightness-105"
                >
                  Simpan Produk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Input Produk Baru Secara Kolektif (Banyak Sekaligus) */}
      {isBulkModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-product-modal-title"
        >
          <div className="w-full max-w-4xl rounded-2xl bg-white border border-pink-100 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-pink-100 bg-[#FDF2F8]">
              <div>
                <h3
                  id="bulk-product-modal-title"
                  className="font-display text-base font-bold text-[#231521]"
                >
                  Input Produk Baru Kolektif
                </h3>
                <p className="text-xs text-pink-700">
                  Tambahkan banyak jajanan sekaligus dalam satu kali simpan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(false)}
                aria-label="Tutup modal input produk kolektif"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-pink-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBulkSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkPaste((p) => !p)}
                  className="px-3 py-1.5 rounded-xl border border-pink-200 bg-[#FDF2F8] text-xs font-semibold text-pink-700 hover:bg-pink-100"
                >
                  {showBulkPaste ? 'Tutup Tempel Cepat' : 'Tempel Daftar Teks (Cepat)'}
                </button>

                <button
                  type="button"
                  onClick={() => setBulkRows((prev) => [...prev, createEmptyBulkRow()])}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-[#FDF2F8]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Baris</span>
                </button>
              </div>

              {showBulkPaste && (
                <div className="rounded-2xl border border-pink-200 bg-[#FDF2F8]/60 p-3.5 space-y-2">
                  <label htmlFor="bulk-paste-input" className="block text-xs font-semibold text-[#231521]">
                    Tempel 1 produk per baris (Format: Nama;Kategori;HPP;HargaJual;Deskripsi)
                  </label>
                  <textarea
                    id="bulk-paste-input"
                    rows={4}
                    value={bulkPasteText}
                    onChange={(e) => setBulkPasteText(e.target.value)}
                    placeholder={`Contoh:\nCireng Isi Keju;Makanan;6000;12000;Renya gurih lumer\nEs Matcha Boba;Minuman;5000;13000;Segar creamy`}
                    className="w-full px-3 py-2 rounded-xl border border-pink-200 bg-white text-xs font-mono"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleApplyBulkPaste}
                      className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                    >
                      Terapkan ke Tabel
                    </button>
                  </div>
                </div>
              )}

              {bulkErrors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 space-y-1"
                >
                  {bulkErrors.map((err, i) => (
                    <p key={i}>{err}</p>
                  ))}
                </div>
              )}

              <div className="space-y-2.5">
                {bulkRows.map((row, idx) => (
                  <div
                    key={row.key}
                    className="rounded-2xl border border-pink-100 bg-[#FFFBFD] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                  >
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Nama Produk #{idx + 1}
                      </label>
                      <input
                        type="text"
                        aria-label={`Nama produk baris ${idx + 1}`}
                        value={row.name}
                        onChange={(e) =>
                          setBulkRows((prev) =>
                            prev.map((r) =>
                              r.key === row.key ? { ...r, name: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Nama jajanan..."
                        className="w-full px-3 py-2 rounded-xl border border-pink-200 bg-white text-xs"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Kategori
                      </label>
                      <select
                        aria-label={`Kategori baris ${idx + 1}`}
                        value={row.category}
                        onChange={(e) =>
                          setBulkRows((prev) =>
                            prev.map((r) =>
                              r.key === row.key
                                ? { ...r, category: e.target.value as ProductCategory }
                                : r
                            )
                          )
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-pink-200 bg-white text-xs"
                      >
                        <option value="Makanan">Makanan</option>
                        <option value="Minuman">Minuman</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        HPP (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        aria-label={`HPP baris ${idx + 1}`}
                        value={row.costPrice}
                        onChange={(e) =>
                          setBulkRows((prev) =>
                            prev.map((r) =>
                              r.key === row.key ? { ...r, costPrice: e.target.value } : r
                            )
                          )
                        }
                        placeholder="6000"
                        className="w-full px-2.5 py-2 rounded-xl border border-pink-200 bg-white text-xs font-mono"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Harga Jual (Rp)
                      </label>
                      <input
                        type="number"
                        min={100}
                        aria-label={`Harga jual baris ${idx + 1}`}
                        value={row.price}
                        onChange={(e) =>
                          setBulkRows((prev) =>
                            prev.map((r) =>
                              r.key === row.key ? { ...r, price: e.target.value } : r
                            )
                          )
                        }
                        placeholder="12000"
                        className="w-full px-2.5 py-2 rounded-xl border border-pink-200 bg-white text-xs font-mono"
                      />
                    </div>

                    <div className="sm:col-span-2 flex items-center gap-1.5">
                      <input
                        type="text"
                        aria-label={`Deskripsi baris ${idx + 1}`}
                        value={row.description || ''}
                        onChange={(e) =>
                          setBulkRows((prev) =>
                            prev.map((r) =>
                              r.key === row.key ? { ...r, description: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Deskripsi..."
                        className="w-full px-2.5 py-2 rounded-xl border border-pink-200 bg-white text-xs"
                      />
                      {bulkRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setBulkRows((prev) => prev.filter((r) => r.key !== row.key))
                          }
                          aria-label={`Hapus baris ${idx + 1}`}
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-pink-100">
                <button
                  type="button"
                  onClick={() => setIsBulkModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-sm font-semibold hover:brightness-105"
                >
                  <Layers className="w-4 h-4" />
                  <span>Simpan Semua Produk</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
