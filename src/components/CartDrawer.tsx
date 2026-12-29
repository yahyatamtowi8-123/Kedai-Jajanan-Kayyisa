import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  CartItem,
  CheckoutFormValues,
  CustomerAccount,
  OrderType,
  PaymentMethod,
} from '../types';
import {
  calculateCartTotals,
  getCartItemKey,
  getProductPriceOptions,
  resolveCartItemUnitPrice,
  validateCheckoutForm,
} from '../utils/business';
import { formatRupiah } from '../utils/format';
import { QrisPaymentSection } from './QrisPaymentSection';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  loggedInCustomer?: CustomerAccount | null;
  storeWhatsappNumber?: string;
  storeName?: string;
  qrisImageUrl?: string;
  onUpdateQty: (productId: string, nextQty: number) => void;
  onRemoveItem: (productId: string) => void;
  onCheckout: (form: CheckoutFormValues) => void;
}

const INITIAL_FORM: CheckoutFormValues = {
  customerName: '',
  customerWhatsapp: '',
  orderType: 'Ambil di Tempat',
  deliveryAddress: '',
  paymentMethod: 'QRIS',
  notes: '',
};

export function CartDrawer({
  isOpen,
  onClose,
  items,
  loggedInCustomer,
  storeName,
  qrisImageUrl,
  onUpdateQty,
  onRemoveItem,
  onCheckout,
}: CartDrawerProps) {
  const [form, setForm] = useState<CheckoutFormValues>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    if (loggedInCustomer) {
      setForm((prev) => ({
        ...prev,
        customerName: loggedInCustomer.name,
        customerWhatsapp: loggedInCustomer.phone,
        deliveryAddress: loggedInCustomer.address,
      }));
    } else {
      setForm({ ...INITIAL_FORM });
    }
  }, [isOpen, loggedInCustomer?.id, loggedInCustomer?.name, loggedInCustomer?.phone, loggedInCustomer?.address]);

  if (!isOpen) return null;

  const { subtotal, totalQty } = calculateCartTotals(items);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;

    const validationErrors = validateCheckoutForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    onCheckout(form);
    setForm(INITIAL_FORM);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
    >
      <div className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-pink-100 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-pink-100 bg-[#FDF2F8]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-pink-600" />
            <div>
              <h2 id="cart-drawer-title" className="text-base font-bold text-[#231521]">
                Keranjang Belanja
              </h2>
              <p className="text-xs text-pink-700 tabular-nums">
                {totalQty} item dipilih
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup keranjang belanja"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-pink-700 hover:bg-pink-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FDF2F8] flex items-center justify-center text-pink-500">
                <ShoppingBag className="w-8 h-8" />
              </div>
              <p className="font-semibold text-slate-800">Keranjang masih kosong</p>
              <p className="text-sm text-slate-500 max-w-xs mx-auto">
                Pilih makanan atau minuman favoritmu dari katalog untuk mulai memesan.
              </p>
            </div>
          ) : (
            <>
              {/* Daftar Item */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-800">Daftar Jajanan</h3>
                <ul className="divide-y divide-pink-100 border border-pink-100 rounded-2xl bg-white overflow-hidden">
                  {items.map((item) => {
                    const itemKey =
                      item.cartKey ||
                      getCartItemKey(
                        item.product.id,
                        item.selectedPriceOption?.id,
                        item.selectedVariation
                      );
                    const unitPrice = resolveCartItemUnitPrice(item);
                    const hasMultiplePrices = getProductPriceOptions(item.product).length > 1;
                    const optLabel =
                      item.selectedPriceOption?.label &&
                      (hasMultiplePrices ||
                        item.selectedPriceOption.label.toLowerCase() !== 'standar')
                        ? item.selectedPriceOption.label
                        : '';
                    const detailTags = [item.selectedVariation, optLabel].filter(Boolean);

                    return (
                      <li
                        key={itemKey}
                        className="p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {item.product.name}
                          </p>
                          {detailTags.length > 0 && (
                            <p className="text-[11px] font-medium text-pink-700 truncate mt-0.5">
                              {detailTags.join(' · ')}
                            </p>
                          )}
                          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                            {formatRupiah(unitPrice)} · Subtotal{' '}
                            <span className="font-semibold text-pink-700">
                              {formatRupiah(unitPrice * item.quantity)}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center rounded-xl border border-pink-200 bg-[#FDF2F8]">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(itemKey, item.quantity - 1)}
                              aria-label={`Kurangi jumlah ${item.product.name}`}
                              className="w-8 h-8 flex items-center justify-center text-pink-700 hover:bg-pink-100 rounded-l-xl transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center text-xs font-mono font-bold text-slate-900 tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(itemKey, item.quantity + 1)}
                              aria-label={`Tambah jumlah ${item.product.name}`}
                              className="w-8 h-8 flex items-center justify-center text-pink-700 hover:bg-pink-100 rounded-r-xl transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(itemKey)}
                            aria-label={`Hapus ${item.product.name} dari keranjang`}
                            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Form Data Pemesan */}
              <form id="checkout-form" onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-800">Data Pemesan</h3>
                  {loggedInCustomer && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Terhubung Akun {loggedInCustomer.name}</span>
                    </span>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-name"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Nama Pelanggan <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    value={form.customerName}
                    onChange={(e) => {
                      setForm({ ...form, customerName: e.target.value });
                      if (errors.customerName) setErrors({ ...errors, customerName: '' });
                    }}
                    placeholder="Contoh: Nadia Putri"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/30 focus:border-pink-500"
                  />
                  {errors.customerName && (
                    <p className="text-xs text-rose-600 mt-1" role="alert">
                      {errors.customerName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-wa"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Nomor WhatsApp Pelanggan <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="checkout-wa"
                    type="tel"
                    value={form.customerWhatsapp}
                    onChange={(e) => {
                      setForm({ ...form, customerWhatsapp: e.target.value });
                      if (errors.customerWhatsapp) setErrors({ ...errors, customerWhatsapp: '' });
                    }}
                    placeholder="Contoh: 081234567890"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-pink-500/30 focus:border-pink-500"
                  />
                  {errors.customerWhatsapp && (
                    <p className="text-xs text-rose-600 mt-1" role="alert">
                      {errors.customerWhatsapp}
                    </p>
                  )}
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">
                    Tipe Pesanan
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['Ambil di Tempat', 'Antar ke Alamat'] as OrderType[]).map((type) => {
                      const active = form.orderType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setForm({ ...form, orderType: type })}
                          className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all whitespace-nowrap ${
                            active
                              ? 'bg-[#FDF2F8] border-pink-500 text-pink-700'
                              : 'bg-white border-slate-200 text-slate-600 hover:border-pink-200'
                          }`}
                        >
                          {type === 'Ambil di Tempat' ? (
                            <Store className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{type}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {form.orderType === 'Antar ke Alamat' && (
                  <div>
                    <label
                      htmlFor="checkout-address"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Alamat Pengiriman <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      id="checkout-address"
                      rows={2}
                      value={form.deliveryAddress}
                      onChange={(e) => {
                        setForm({ ...form, deliveryAddress: e.target.value });
                        if (errors.deliveryAddress) setErrors({ ...errors, deliveryAddress: '' });
                      }}
                      placeholder="Tuliskan nama jalan, nomor rumah, atau patokan..."
                      className="w-full px-3.5 py-2 rounded-xl border border-pink-200 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/30 focus:border-pink-500"
                    />
                    {errors.deliveryAddress && (
                      <p className="text-xs text-rose-600 mt-1" role="alert">
                        {errors.deliveryAddress}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="checkout-payment"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Metode Pembayaran
                  </label>
                  <select
                    id="checkout-payment"
                    value={form.paymentMethod}
                    onChange={(e) =>
                      setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-pink-500/30 focus:border-pink-500"
                  >
                    <option value="QRIS">QRIS</option>
                    <option value="Transfer">Transfer Bank</option>
                    <option value="Tunai">Tunai (Cash / COD)</option>
                  </select>
                </div>

                {form.paymentMethod === 'QRIS' && (
                  <QrisPaymentSection
                    qrisImageUrl={qrisImageUrl}
                    paymentProofUrl={form.paymentProofUrl}
                    paymentProofUploadedAt={form.paymentProofUploadedAt}
                    storeName={storeName}
                    allowUploadProof
                    compact
                    onChangeProof={(nextUrl, uploadedAt) =>
                      setForm((prev) => ({
                        ...prev,
                        paymentProofUrl: nextUrl || undefined,
                        paymentProofUploadedAt: uploadedAt,
                      }))
                    }
                  />
                )}

                <div>
                  <label
                    htmlFor="checkout-notes"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Catatan Tambahan (Opsional)
                  </label>
                  <input
                    id="checkout-notes"
                    type="text"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Contoh: Level pedas, tanpa bawang goreng, dll."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/30 focus:border-pink-500"
                  />
                </div>

                {/* Ringkasan Konfirmasi Data Pemesan agar tidak salah */}
                <div className="rounded-2xl border border-pink-100 bg-[#FDF2F8]/80 p-3.5 space-y-1 text-xs text-slate-700">
                  <p className="font-bold text-[#231521] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-pink-600" />
                    <span>Pastikan Data Pemesan Benar</span>
                  </p>
                  <p>
                    Nama: <strong className="text-[#231521]">{form.customerName.trim() || '-'}</strong>{' '}
                    · WA: <strong className="font-mono text-[#231521]">{form.customerWhatsapp.trim() || '-'}</strong>
                  </p>
                  <p>
                    Metode: <strong>{form.orderType}</strong> ({form.paymentMethod})
                    {form.orderType === 'Antar ke Alamat' && form.deliveryAddress.trim()
                      ? ` · Alamat: ${form.deliveryAddress.trim()}`
                      : ''}
                  </p>
                </div>
              </form>
            </>
          )}
        </div>

        {/* Footer Total & Checkout Button */}
        {items.length > 0 && (
          <div className="px-6 py-4 border-t border-pink-100 bg-[#FDF2F8] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Total Pembayaran</span>
              <span className="text-lg font-mono font-bold text-pink-700 tabular-nums">
                {formatRupiah(subtotal)}
              </span>
            </div>
            <button
              type="submit"
              form="checkout-form"
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] hover:brightness-105 text-white font-semibold text-sm shadow-md shadow-pink-500/25 transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Konfirmasi Pesanan</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
