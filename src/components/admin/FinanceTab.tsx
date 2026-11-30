import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Expense, Order, PeriodFilter, Product, ProductCategory } from '../../types';
import {
  calculateFinancialSummary,
  filterByPeriod,
  generateFinancialCsv,
} from '../../utils/business';
import { formatRupiah, formatShortDate, toLocalDateKey } from '../../utils/format';
import { compressImageFileToDataUrl } from '../../utils/image';
import { ProductArtwork } from '../ProductArtwork';

interface FinanceTabProps {
  products: Product[];
  orders: Order[];
  expenses: Expense[];
  onSaveProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onAddExpense: (expense: Expense) => void;
  onDeleteExpense: (expenseId: string) => void;
}

interface ProductFormState {
  id?: string;
  name: string;
  category: ProductCategory;
  description: string;
  costPrice: string;
  price: string;
  available: boolean;
  imageUrl: string;
}

const EMPTY_PRODUCT_FORM: ProductFormState = {
  name: '',
  category: 'Makanan',
  description: '',
  costPrice: '',
  price: '',
  available: true,
  imageUrl: '',
};

export function FinanceTab({
  products,
  orders,
  expenses,
  onSaveProduct,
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
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM);
  const [productError, setProductError] = useState('');
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);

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

  const handleAddExpenseSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;

    onAddExpense({
      id: `exp-${Date.now()}`,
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
    setProductForm(EMPTY_PRODUCT_FORM);
    setProductError('');
    setIsProductModalOpen(true);
  };

  const openEditProductModal = (product: Product) => {
    setProductForm({
      id: product.id,
      name: product.name,
      category: product.category,
      description: product.description,
      costPrice: String(product.costPrice),
      price: String(product.price),
      available: product.available,
      imageUrl: product.imageUrl || '',
    });
    setProductError('');
    setIsProductModalOpen(true);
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
    const cost = Number(productForm.costPrice);
    const sell = Number(productForm.price);

    if (!productForm.name.trim()) {
      setProductError('Nama produk wajib diisi.');
      return;
    }
    if (!Number.isFinite(cost) || cost < 0 || !Number.isFinite(sell) || sell <= 0) {
      setProductError('Harga modal dan harga jual harus angka yang valid.');
      return;
    }

    const existing = productForm.id
      ? products.find((p) => p.id === productForm.id)
      : undefined;

    onSaveProduct({
      id: productForm.id || `prod-${Date.now()}`,
      name: productForm.name.trim(),
      category: productForm.category,
      description:
        productForm.description.trim() ||
        'Jajanan spesial Kedai Jajanan Kayyisa yang dibuat segar setiap hari.',
      costPrice: Math.round(cost),
      price: Math.round(sell),
      available: productForm.available,
      imageUrl: productForm.imageUrl.trim() || undefined,
      artworkId: productForm.imageUrl.trim()
        ? undefined
        : existing?.artworkId || 'default_snack',
      createdAt: existing?.createdAt || new Date().toISOString(),
    });
    setIsProductModalOpen(false);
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
          <button
            type="button"
            onClick={handleExportCsv}
            aria-label="Ekspor Laporan CSV atau Excel"
            className="inline-flex items-center justify-center gap-2 w-10 h-10 sm:w-auto sm:h-auto sm:px-4 sm:py-2.5 rounded-xl border border-pink-200 bg-white text-xs sm:text-sm font-semibold text-pink-700 hover:bg-[#FDF2F8] transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Ekspor Laporan (CSV / Excel)</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={openNewProductModal}
            aria-label="Tambah Produk Baru"
            className="inline-flex items-center justify-center gap-2 w-10 h-10 sm:w-auto sm:h-auto sm:px-4 sm:py-2.5 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs sm:text-sm font-semibold hover:brightness-105 transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Tambah Produk Baru</span>
          </button>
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
                    const unitProfit = product.price - product.costPrice;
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
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-pink-700">
                          {product.category}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600">
                          {formatRupiah(product.costPrice)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#231521]">
                          {formatRupiah(product.price)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-emerald-700">
                          {formatRupiah(unitProfit)}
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

      {/* Modal Tambah / Edit Produk */}
      {isProductModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-pink-100 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-cost" className="block text-xs font-medium text-slate-700 mb-1">
                    Harga Modal / HPP (Rp)
                  </label>
                  <input
                    id="prod-cost"
                    type="number"
                    min={0}
                    required
                    value={productForm.costPrice}
                    onChange={(e) => setProductForm({ ...productForm, costPrice: e.target.value })}
                    placeholder="8000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="prod-price" className="block text-xs font-medium text-slate-700 mb-1">
                    Harga Jual (Rp)
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    min={100}
                    required
                    value={productForm.price}
                    onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                    placeholder="15000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm font-mono"
                  />
                </div>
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
    </div>
  );
}
