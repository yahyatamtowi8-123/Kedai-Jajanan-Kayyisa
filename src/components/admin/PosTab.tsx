import { useMemo, useState, type FormEvent } from 'react';
import { Calendar, Minus, Plus, Receipt, Search, Trash2, X } from 'lucide-react';
import type {
  CartItem,
  CustomerAccount,
  Order,
  OrderStatus,
  OrderType,
  PaymentMethod,
  Product,
  ProductCategory,
  ProductPriceOption,
  StoreSettings,
} from '../../types';
import {
  buildBackdatedOrderTimestamp,
  calculateCartTotals,
  generateEntityId,
  generateOrderNumber,
  getCartItemKey,
  getProductPriceOptions,
  getProductPriceSummary,
  getProductVariations,
  resolveCartItemUnitPrice,
  toOrderItems,
  validatePosOrderInput,
} from '../../utils/business';
import { formatRupiah, normalizeWhatsAppNumber, toLocalDateKey } from '../../utils/format';
import { ProductArtwork } from '../ProductArtwork';
import { ReceiptModal } from '../ReceiptModal';

interface PosTabProps {
  products: Product[];
  existingOrders: Order[];
  customers: CustomerAccount[];
  settings: StoreSettings;
  onCreateOrder: (order: Order) => void;
}

export function PosTab({
  products,
  existingOrders,
  customers,
  settings,
  onCreateOrder,
}: PosTabProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'Semua' | ProductCategory>('Semua');
  const [cart, setCart] = useState<CartItem[]>([]);

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [orderType, setOrderType] = useState<OrderType>('Ambil di Tempat');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Tunai');
  const todayKey = toLocalDateKey(new Date());
  const [transactionDate, setTransactionDate] = useState(todayKey);
  const [status, setStatus] = useState<OrderStatus>('Selesai');
  const [notes, setNotes] = useState('');
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [formError, setFormError] = useState('');
  const [pickerProduct, setPickerProduct] = useState<Product | null>(null);
  const [pickerPriceOptionId, setPickerPriceOptionId] = useState<string>('');
  const [pickerVariation, setPickerVariation] = useState<string>('');

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'Semua' && p.category !== category) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q);
    });
  }, [products, category, search]);

  const { subtotal, totalQty, totalHpp } = useMemo(
    () => calculateCartTotals(cart),
    [cart]
  );

  const commitProductToPosCart = (
    product: Product,
    chosenOption: ProductPriceOption,
    chosenVariation?: string
  ) => {
    const cartKey = getCartItemKey(product.id, chosenOption.id, chosenVariation);
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) =>
          (i.cartKey ||
            getCartItemKey(
              i.product.id,
              i.selectedPriceOption?.id,
              i.selectedVariation
            )) === cartKey
      );
      if (idx === -1) {
        return [
          ...prev,
          {
            cartKey,
            product,
            quantity: 1,
            selectedPriceOption: chosenOption,
            selectedVariation: chosenVariation,
          },
        ];
      }
      const next = [...prev];
      next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
      return next;
    });
  };

  const addProduct = (product: Product) => {
    if (!product.available) return;
    const options = getProductPriceOptions(product);
    const variations = getProductVariations(product);

    if (options.length > 1 || variations.length > 0) {
      setPickerProduct(product);
      setPickerPriceOptionId(options[0].id);
      setPickerVariation(variations[0] || '');
      return;
    }

    commitProductToPosCart(product, options[0], undefined);
  };

  const updateQty = (cartKey: string, nextQty: number) => {
    setCart((prev) => {
      if (nextQty <= 0) {
        return prev.filter(
          (i) =>
            (i.cartKey ||
              getCartItemKey(
                i.product.id,
                i.selectedPriceOption?.id,
                i.selectedVariation
              )) !== cartKey
        );
      }
      return prev.map((i) => {
        const key =
          i.cartKey ||
          getCartItemKey(
            i.product.id,
            i.selectedPriceOption?.id,
            i.selectedVariation
          );
        return key === cartKey ? { ...i, quantity: nextQty } : i;
      });
    });
  };

  const handleSelectCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    setFormError('');
    if (!custId) {
      setCustomerName('');
      setCustomerWhatsapp('');
      setDeliveryAddress('');
      return;
    }
    const found = customers.find((c) => c.id === custId);
    if (found) {
      setCustomerName(found.name);
      setCustomerWhatsapp(found.phone);
      setDeliveryAddress(found.address);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      setFormError('Pilih minimal 1 menu sebelum menyimpan transaksi kasir.');
      return;
    }
    const inputErr = validatePosOrderInput({
      customerName,
      customerWhatsapp,
      orderType,
      deliveryAddress,
    });
    if (inputErr) {
      setFormError(inputErr);
      return;
    }

    setFormError('');
    const { createdAt, orderNumberDate } = buildBackdatedOrderTimestamp(transactionDate);
    const updatedAt = new Date().toISOString();
    const newOrder: Order = {
      id: generateEntityId('ord'),
      orderNumber: generateOrderNumber(existingOrders, orderNumberDate),
      customerId: selectedCustomerId || undefined,
      customerName: customerName.trim(),
      customerWhatsapp: normalizeWhatsAppNumber(customerWhatsapp),
      orderType,
      deliveryAddress: orderType === 'Antar ke Alamat' ? deliveryAddress.trim() : '',
      paymentMethod,
      notes: notes.trim(),
      items: toOrderItems(cart),
      totalAmount: subtotal,
      totalCost: totalHpp,
      status,
      source: 'Kasir',
      createdAt,
      updatedAt,
    };

    onCreateOrder(newOrder);
    setCreatedOrder(newOrder);
    setCart([]);
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerWhatsapp('');
    setDeliveryAddress('');
    setNotes('');
  };

  const isBackdated = Boolean(transactionDate && transactionDate !== todayKey);

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 md:flex-1 md:min-h-0 md:overflow-hidden items-stretch">
      {/* Kiri: Pencarian + Kategori (Diam) & Daftar Menu (Bergulir Sendiri) */}
      <section className="md:col-span-7 flex flex-col min-h-0 md:h-full gap-3">
        <div className="shrink-0 rounded-2xl border border-pink-100 bg-white p-3.5 sm:p-4 flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="pos-search" className="sr-only">
              Cari menu di kasir
            </label>
            <input
              id="pos-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari menu untuk kasir..."
              className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-pink-200 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#FDF2F8] border border-pink-100 self-start shrink-0">
            {(['Semua', 'Makanan', 'Minuman'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  category === cat
                    ? 'bg-pink-600 text-white'
                    : 'text-slate-600 hover:text-pink-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div
          data-testid="pos-menu-scroll"
          className="max-h-[44dvh] md:max-h-none md:flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 pb-2"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredProducts.length === 0 ? (
            <div className="sm:col-span-2 rounded-2xl border border-dashed border-pink-200 bg-white py-10 px-4 text-center text-xs text-slate-500">
              {products.length === 0
                ? 'Belum ada produk. Tambahkan menu terlebih dahulu di tab Modal, Omzet & Laba.'
                : 'Menu tidak ditemukan untuk filter pencarian ini.'}
            </div>
          ) : (
            filteredProducts.map((product) => {
              const summary = getProductPriceSummary(product);
              const variations = getProductVariations(product);
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={!product.available}
                  onClick={() => addProduct(product)}
                  className={`text-left rounded-2xl border p-3 flex items-center gap-3 transition-all ${
                    product.available
                      ? 'border-pink-100 bg-white hover:border-pink-300 hover:shadow-xs'
                      : 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0">
                    <ProductArtwork
                      imageUrl={product.imageUrl}
                      artworkId={product.artworkId}
                      name={product.name}
                      category={product.category}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#231521] truncate">{product.name}</p>
                    <p className="text-xs text-slate-500">
                      {product.category} · {product.available ? 'Tersedia' : 'Habis'}
                    </p>
                    <p className="font-mono text-sm font-bold text-pink-700 tabular-nums mt-1">
                      {summary.hasMultiplePrices && summary.minPrice !== summary.maxPrice
                        ? `${formatRupiah(summary.minPrice)} – ${formatRupiah(summary.maxPrice)}`
                        : formatRupiah(summary.minPrice)}
                    </p>
                    {(summary.hasMultiplePrices || variations.length > 0) && (
                      <p className="text-[10px] font-semibold text-pink-600 truncate">
                        {[
                          variations.length > 0 ? `${variations.length} variasi` : '',
                          summary.hasMultiplePrices ? 'Pilih harga' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                  {product.available && (
                    <span className="w-8 h-8 rounded-xl bg-[#FDF2F8] text-pink-700 flex items-center justify-center shrink-0">
                      <Plus className="w-4 h-4" />
                    </span>
                  )}
                </button>
              );
            })
          )}
          </div>
        </div>
      </section>

      {/* Kanan: Struk & Form Transaksi Kasir (Diam Saat Menu Digulir) */}
      <section
        data-testid="pos-checkout-panel"
        className="md:col-span-5 rounded-2xl border border-pink-100 bg-white p-4 flex flex-col gap-2.5 md:h-full md:min-h-0 md:overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-pink-100 pb-2.5 shrink-0">
          <h2 className="font-display text-base font-bold text-[#231521]">
            Transaksi Kasir Langsung
          </h2>
          <span className="text-xs font-mono font-semibold text-pink-700 tabular-nums">
            {totalQty} item
          </span>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-h-0 gap-2.5"
        >
          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2.5">
            {cart.length === 0 ? (
              <p className="text-xs text-slate-500 py-3.5 px-3 text-center border border-dashed border-pink-200 rounded-xl">
                Klik menu di sebelah kiri untuk menambahkan ke pesanan kasir.
              </p>
            ) : (
              <ul className="divide-y divide-pink-100 max-h-40 overflow-y-auto border border-pink-100 rounded-xl px-2.5">
                {cart.map((item) => {
                  const itemKey =
                    item.cartKey ||
                    getCartItemKey(
                      item.product.id,
                      item.selectedPriceOption?.id,
                      item.selectedVariation
                    );
                  const unitPrice = resolveCartItemUnitPrice(item);
                  const hasMultiPrice = getProductPriceOptions(item.product).length > 1;
                  const optLabel =
                    item.selectedPriceOption?.label &&
                    (hasMultiPrice ||
                      item.selectedPriceOption.label.toLowerCase() !== 'standar')
                      ? item.selectedPriceOption.label
                      : '';
                  const detailTags = [item.selectedVariation, optLabel].filter(Boolean);

                  return (
                    <li key={itemKey} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {item.product.name}
                        </p>
                        {detailTags.length > 0 && (
                          <p className="text-[10px] font-medium text-pink-700 truncate">
                            {detailTags.join(' · ')}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {formatRupiah(unitPrice * item.quantity)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateQty(itemKey, item.quantity - 1)}
                          aria-label={`Kurangi ${item.product.name}`}
                          className="w-7 h-7 rounded-lg border border-pink-200 flex items-center justify-center text-pink-700 hover:bg-pink-50"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-xs font-mono font-bold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(itemKey, item.quantity + 1)}
                          aria-label={`Tambah ${item.product.name}`}
                          className="w-7 h-7 rounded-lg border border-pink-200 flex items-center justify-center text-pink-700 hover:bg-pink-50"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQty(itemKey, 0)}
                          aria-label={`Hapus ${item.product.name}`}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {formError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {formError}
              </div>
            )}

            {customers.length > 0 && (
              <div>
                <label htmlFor="pos-select-customer" className="block text-xs font-medium text-slate-700 mb-1">
                  Akun Pelanggan Terdaftar (Opsional)
                </label>
                <select
                  id="pos-select-customer"
                  value={selectedCustomerId}
                  onChange={(e) => handleSelectCustomer(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-pink-200 text-xs bg-[#FDF2F8]/60 font-medium text-[#231521]"
                >
                  <option value="">-- Input Manual / Pelanggan Baru --</option>
                  {customers.map((cust) => (
                    <option key={cust.id} value={cust.id}>
                      {cust.name} ({cust.phone})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
              <div>
                <label htmlFor="pos-customer" className="block text-xs font-medium text-slate-700 mb-1 whitespace-nowrap">
                  Nama Pelanggan <span className="text-rose-600">*</span>
                </label>
                <input
                  id="pos-customer"
                  type="text"
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    if (selectedCustomerId) setSelectedCustomerId('');
                  }}
                  placeholder="Ketik nama asli pelanggan"
                  className="w-full px-3 py-2 rounded-xl border border-pink-200 text-xs focus:outline-none focus:ring-2 focus:ring-pink-500/25"
                />
              </div>

              <div>
                <label htmlFor="pos-wa" className="block text-xs font-medium text-slate-700 mb-1 whitespace-nowrap">
                  No. WhatsApp (Opsional)
                </label>
                <input
                  id="pos-wa"
                  type="tel"
                  value={customerWhatsapp}
                  onChange={(e) => {
                    setCustomerWhatsapp(e.target.value);
                    if (selectedCustomerId) setSelectedCustomerId('');
                  }}
                  placeholder="0812..."
                  className="w-full px-3 py-2 rounded-xl border border-pink-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-pink-500/25"
                />
              </div>
            </div>

            <div className="rounded-xl border border-pink-100 bg-[#FDF2F8]/60 p-2.5 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="pos-transaction-date"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <Calendar className="w-3.5 h-3.5 text-pink-600 shrink-0" />
                <span>Tanggal Transaksi</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="pos-transaction-date"
                  data-testid="pos-transaction-date"
                  type="date"
                  max={todayKey}
                  value={transactionDate}
                  onChange={(e) => setTransactionDate(e.target.value || todayKey)}
                  className="px-2.5 py-1.5 rounded-xl border border-pink-200 bg-white font-mono text-xs text-[#231521]"
                />
                {isBackdated && (
                  <button
                    type="button"
                    onClick={() => setTransactionDate(todayKey)}
                    className="px-2 py-1 rounded-lg border border-pink-200 bg-white text-[11px] font-semibold text-pink-700 hover:bg-pink-50"
                  >
                    Hari Ini
                  </button>
                )}
              </div>
            </div>
            {isBackdated && (
              <p className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                Mode transaksi susulan: pesanan akan dicatat pada tanggal{' '}
                <span className="font-mono font-semibold">{transactionDate}</span>.
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label htmlFor="pos-type" className="block text-xs font-medium text-slate-700 mb-1">
                  Tipe
                </label>
                <select
                  id="pos-type"
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as OrderType)}
                  className="w-full px-2 py-2 rounded-xl border border-pink-200 text-xs bg-white"
                >
                  <option value="Ambil di Tempat">Ambil</option>
                  <option value="Antar ke Alamat">Antar</option>
                </select>
              </div>

              <div>
                <label htmlFor="pos-payment" className="block text-xs font-medium text-slate-700 mb-1">
                  Pembayaran
                </label>
                <select
                  id="pos-payment"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-2 py-2 rounded-xl border border-pink-200 text-xs bg-white"
                >
                  <option value="Tunai">Tunai</option>
                  <option value="QRIS">QRIS</option>
                  <option value="Transfer">Transfer</option>
                </select>
              </div>

              <div>
                <label htmlFor="pos-status" className="block text-xs font-medium text-slate-700 mb-1">
                  Status Awal
                </label>
                <select
                  id="pos-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as OrderStatus)}
                  className="w-full px-2 py-2 rounded-xl border border-pink-200 text-xs bg-white"
                >
                  <option value="Selesai">Selesai</option>
                  <option value="Diproses">Diproses</option>
                  <option value="Menunggu Konfirmasi">Menunggu</option>
                </select>
              </div>
            </div>

            {orderType === 'Antar ke Alamat' && (
              <div>
                <label htmlFor="pos-address" className="block text-xs font-medium text-slate-700 mb-1">
                  Alamat Pengiriman
                </label>
                <input
                  id="pos-address"
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Alamat lengkap pelanggan"
                  className="w-full px-3 py-2 rounded-xl border border-pink-200 text-xs"
                />
              </div>
            )}

            <div>
              <label htmlFor="pos-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Catatan
              </label>
              <input
                id="pos-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan tambahan (opsional)"
                className="w-full px-3 py-2 rounded-xl border border-pink-200 text-xs"
              />
            </div>
          </div>

          <div className="shrink-0 pt-2.5 border-t border-pink-100 space-y-2 bg-white">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Total Tagihan</span>
              <span className="font-mono text-lg font-bold text-pink-700 tabular-nums">
                {formatRupiah(subtotal)}
              </span>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] hover:brightness-105 text-white text-sm font-semibold shadow-sm shadow-pink-500/20 transition-all"
            >
              <Receipt className="w-4 h-4" />
              <span>Simpan Transaksi &amp; Buat Struk</span>
            </button>
          </div>
        </form>
      </section>

      {pickerProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pos-picker-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-pink-100 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-pink-100 bg-[#FDF2F8]">
              <div>
                <h3 id="pos-picker-title" className="font-display text-sm font-bold text-[#231521]">
                  {pickerProduct.name}
                </h3>
                <p className="text-[11px] text-pink-700">Pilih variasi &amp; harga jual kasir</p>
              </div>
              <button
                type="button"
                onClick={() => setPickerProduct(null)}
                aria-label="Tutup pemilih varian kasir"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-pink-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {getProductVariations(pickerProduct).length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700">Variasi Menu</p>
                  <div className="flex flex-wrap gap-1.5">
                    {getProductVariations(pickerProduct).map((v) => {
                      const active = pickerVariation === v;
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setPickerVariation(v)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#FDF2F8] border-pink-500 text-pink-700'
                              : 'bg-white border-pink-200 text-slate-700 hover:bg-pink-50'
                          }`}
                        >
                          {v}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">Pilih Harga</p>
                <div className="space-y-1.5">
                  {getProductPriceOptions(pickerProduct).map((opt) => {
                    const active = pickerPriceOptionId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPickerPriceOptionId(opt.id)}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] border-transparent text-white'
                            : 'bg-white border-pink-200 text-slate-800 hover:bg-[#FDF2F8]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="font-mono font-bold tabular-nums">
                          {formatRupiah(opt.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-pink-100">
                <button
                  type="button"
                  onClick={() => setPickerProduct(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const options = getProductPriceOptions(pickerProduct);
                    const chosenOption =
                      options.find((o) => o.id === pickerPriceOptionId) || options[0];
                    commitProductToPosCart(
                      pickerProduct,
                      chosenOption,
                      pickerVariation || undefined
                    );
                    setPickerProduct(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold hover:brightness-105"
                >
                  Tambah ke Kasir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ReceiptModal
        order={createdOrder}
        settings={settings}
        title="Transaksi Kasir Berhasil Disimpan"
        subtitle="Download struk dalam bentuk PDF atau kirim nota langsung ke WhatsApp pelanggan"
        targetPhone="customer"
        onClose={() => setCreatedOrder(null)}
      />
    </div>
  );
}
