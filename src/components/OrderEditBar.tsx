import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Lock,
  Minus,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Order,
  OrderItem,
  OrderType,
  PaymentMethod,
  Product,
} from '../types';
import {
  applyCustomerOrderEdits,
  canCustomerEditOrder,
  formatOrderItemDisplayName,
  getProductPriceOptions,
  getProductVariations,
} from '../utils/business';
import { formatRupiah } from '../utils/format';

interface OrderEditBarProps {
  order: Order;
  products: Product[];
  onSaveEditedOrder: (orderId: string, updatedOrder: Order) => void;
}

const PAYMENT_OPTIONS: PaymentMethod[] = ['Tunai', 'QRIS', 'Transfer'];

export function OrderEditBar({
  order,
  products,
  onSaveEditedOrder,
}: OrderEditBarProps) {
  const editable = canCustomerEditOrder(order);
  const [isEditing, setIsEditing] = useState(false);
  const [draftItems, setDraftItems] = useState<OrderItem[]>(order.items);
  const [orderType, setOrderType] = useState<OrderType>(order.orderType);
  const [deliveryAddress, setDeliveryAddress] = useState(order.deliveryAddress);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(order.paymentMethod);
  const [notes, setNotes] = useState(order.notes);
  const [selectedAddProductId, setSelectedAddProductId] = useState('');
  const [selectedAddOptionId, setSelectedAddOptionId] = useState('');
  const [selectedAddVariation, setSelectedAddVariation] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const availableProducts = useMemo(
    () => products.filter((p) => p.available),
    [products]
  );

  useEffect(() => {
    if (!isEditing) {
      setDraftItems(order.items);
      setOrderType(order.orderType);
      setDeliveryAddress(order.deliveryAddress);
      setPaymentMethod(order.paymentMethod);
      setNotes(order.notes);
    }
  }, [order, isEditing]);

  useEffect(() => {
    if (!editable && isEditing) {
      setIsEditing(false);
    }
  }, [editable, isEditing]);

  useEffect(() => {
    if (!selectedAddProductId && availableProducts.length > 0) {
      const first = availableProducts[0];
      setSelectedAddProductId(first.id);
      const opts = getProductPriceOptions(first);
      setSelectedAddOptionId(opts[0]?.id || 'default');
      const vars = getProductVariations(first);
      setSelectedAddVariation(vars[0] || '');
    }
  }, [availableProducts, selectedAddProductId]);

  const activeAddProduct = useMemo(
    () => availableProducts.find((p) => p.id === selectedAddProductId) || null,
    [availableProducts, selectedAddProductId]
  );

  const activeAddPriceOptions = useMemo(
    () => (activeAddProduct ? getProductPriceOptions(activeAddProduct) : []),
    [activeAddProduct]
  );

  const activeAddVariations = useMemo(
    () => (activeAddProduct ? getProductVariations(activeAddProduct) : []),
    [activeAddProduct]
  );

  const draftTotal = useMemo(
    () => draftItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [draftItems]
  );

  if (!editable) {
    if (order.status === 'Dibatalkan') return null;
    return (
      <div
        data-testid={`order-edit-locked-${order.id}`}
        className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center gap-2 text-[11px] font-medium text-slate-600"
      >
        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span>
          Pesanan sudah dikonfirmasi admin — fitur Ubah Pesanan otomatis dikunci.
        </span>
      </div>
    );
  }

  const handleOpenEditor = () => {
    setDraftItems(order.items);
    setOrderType(order.orderType);
    setDeliveryAddress(order.deliveryAddress);
    setPaymentMethod(order.paymentMethod);
    setNotes(order.notes);
    setErrorMsg('');
    setSavedNotice('');
    setIsEditing(true);
  };

  const handleQtyChange = (index: number, delta: number) => {
    setErrorMsg('');
    setDraftItems((prev) => {
      const target = prev[index];
      if (!target) return prev;
      const nextQty = target.quantity + delta;
      if (nextQty <= 0) {
        if (prev.length <= 1) {
          setErrorMsg('Minimal harus ada 1 item pada pesanan.');
          return prev;
        }
        return prev.filter((_, idx) => idx !== index);
      }
      return prev.map((item, idx) =>
        idx === index ? { ...item, quantity: nextQty } : item
      );
    });
  };

  const handleRemoveItem = (index: number) => {
    setErrorMsg('');
    if (draftItems.length <= 1) {
      setErrorMsg('Minimal harus ada 1 item pada pesanan.');
      return;
    }
    setDraftItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSelectAddProduct = (prodId: string) => {
    setSelectedAddProductId(prodId);
    const prod = availableProducts.find((p) => p.id === prodId);
    if (prod) {
      const opts = getProductPriceOptions(prod);
      setSelectedAddOptionId(opts[0]?.id || 'default');
      const vars = getProductVariations(prod);
      setSelectedAddVariation(vars[0] || '');
    }
  };

  const handleAddProductToOrder = () => {
    if (!activeAddProduct) return;
    setErrorMsg('');
    const chosenOpt =
      activeAddPriceOptions.find((o) => o.id === selectedAddOptionId) ||
      activeAddPriceOptions[0];
    const chosenVar = selectedAddVariation.trim() || undefined;
    const priceLabel = chosenOpt?.label?.trim() || undefined;
    const displayName = formatOrderItemDisplayName(
      activeAddProduct.name,
      priceLabel,
      chosenVar,
      activeAddPriceOptions.length > 1
    );

    setDraftItems((prev) => {
      const existingIdx = prev.findIndex(
        (item) =>
          item.productId === activeAddProduct.id &&
          item.name === displayName &&
          item.price === (chosenOpt?.price ?? activeAddProduct.price)
      );
      if (existingIdx >= 0) {
        return prev.map((item, idx) =>
          idx === existingIdx ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      const nextItem: OrderItem = {
        productId: activeAddProduct.id,
        name: displayName,
        category: activeAddProduct.category,
        quantity: 1,
        price: chosenOpt?.price ?? activeAddProduct.price,
        costPrice: chosenOpt?.costPrice ?? activeAddProduct.costPrice,
        ...(priceLabel &&
        (activeAddPriceOptions.length > 1 || priceLabel.toLowerCase() !== 'standar')
          ? { priceOptionLabel: priceLabel }
          : {}),
        ...(chosenVar ? { variation: chosenVar } : {}),
      };
      return [...prev, nextItem];
    });
  };

  const handleSave = () => {
    if (draftItems.length === 0) {
      setErrorMsg('Minimal pilih 1 item pesanan.');
      return;
    }
    if (orderType === 'Antar ke Alamat' && deliveryAddress.trim().length < 8) {
      setErrorMsg('Tuliskan alamat pengantaran lengkap (minimal 8 karakter).');
      return;
    }

    const updatedOrder = applyCustomerOrderEdits(order, draftItems, {
      orderType,
      deliveryAddress,
      paymentMethod,
      notes,
    });
    onSaveEditedOrder(order.id, updatedOrder);
    setIsEditing(false);
    setErrorMsg('');
    setSavedNotice('Perubahan pesanan berhasil disimpan.');
    window.setTimeout(() => setSavedNotice(''), 3000);
  };

  return (
    <div
      data-testid={`order-edit-bar-${order.id}`}
      className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50/70 overflow-hidden"
    >
      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-900">
          {savedNotice ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="text-emerald-800 font-semibold">{savedNotice}</span>
            </>
          ) : (
            <span>Belum dikonfirmasi admin — pesanan masih dapat diubah.</span>
          )}
        </div>

        {!isEditing ? (
          <button
            type="button"
            onClick={handleOpenEditor}
            data-testid={`order-edit-toggle-${order.id}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold shadow-xs hover:brightness-105 transition-all"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Ubah Pesanan</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setIsEditing(false);
              setErrorMsg('');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-white text-[11px] font-semibold text-slate-700 hover:bg-amber-50"
          >
            <X className="w-3.5 h-3.5" />
            <span>Tutup</span>
          </button>
        )}
      </div>

      {isEditing && (
        <div className="border-t border-amber-200 bg-white p-3 space-y-3">
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-[#231521]">Daftar Menu Dipesan</p>
            <ul className="divide-y divide-pink-100 rounded-xl border border-pink-100 bg-[#FFFBFD]">
              {draftItems.map((item, idx) => (
                <li
                  key={`${item.productId}-${item.name}-${idx}`}
                  className="px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 truncate">{item.name}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {formatRupiah(item.price)} × {item.quantity} ={' '}
                      <strong className="text-pink-700">
                        {formatRupiah(item.price * item.quantity)}
                      </strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="flex items-center rounded-lg border border-pink-200 bg-white">
                      <button
                        type="button"
                        onClick={() => handleQtyChange(idx, -1)}
                        aria-label={`Kurangi ${item.name}`}
                        data-testid={`order-edit-minus-${order.id}-${idx}`}
                        className="w-7 h-7 flex items-center justify-center text-pink-700 hover:bg-pink-50 rounded-l-lg"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span
                        data-testid={`order-edit-qty-${order.id}-${idx}`}
                        className="w-6 text-center text-xs font-mono font-bold tabular-nums"
                      >
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleQtyChange(idx, 1)}
                        aria-label={`Tambah ${item.name}`}
                        data-testid={`order-edit-plus-${order.id}-${idx}`}
                        className="w-7 h-7 flex items-center justify-center text-pink-700 hover:bg-pink-50 rounded-r-lg"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      aria-label={`Hapus ${item.name}`}
                      className="w-7 h-7 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Tambah Menu ke Pesanan */}
          {availableProducts.length > 0 && (
            <div className="rounded-xl border border-pink-100 bg-[#FDF2F8]/60 p-2.5 space-y-2">
              <p className="text-[11px] font-semibold text-pink-800">Tambah Menu Lain</p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Pilih menu tambahan"
                  value={selectedAddProductId}
                  onChange={(e) => handleSelectAddProduct(e.target.value)}
                  className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-pink-200 bg-white text-xs"
                >
                  {availableProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatRupiah(getProductPriceOptions(p)[0]?.price || p.price)})
                    </option>
                  ))}
                </select>

                {activeAddPriceOptions.length > 1 && (
                  <select
                    aria-label="Pilih harga menu tambahan"
                    value={selectedAddOptionId}
                    onChange={(e) => setSelectedAddOptionId(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-pink-200 bg-white text-xs"
                  >
                    {activeAddPriceOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} ({formatRupiah(opt.price)})
                      </option>
                    ))}
                  </select>
                )}

                {activeAddVariations.length > 0 && (
                  <select
                    aria-label="Pilih varian menu tambahan"
                    value={selectedAddVariation}
                    onChange={(e) => setSelectedAddVariation(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-pink-200 bg-white text-xs"
                  >
                    {activeAddVariations.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={handleAddProductToOrder}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-pink-300 text-xs font-semibold text-pink-700 hover:bg-pink-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah</span>
                </button>
              </div>
            </div>
          )}

          {/* Tipe Pesanan, Pembayaran & Catatan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <span className="block text-[11px] font-medium text-slate-600 mb-1">
                Pengambilan
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['Ambil di Tempat', 'Antar ke Alamat'] as OrderType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setOrderType(type)}
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition-colors ${
                      orderType === type
                        ? 'bg-[#FDF2F8] border-pink-500 text-pink-700'
                        : 'bg-white border-pink-100 text-slate-600'
                    }`}
                  >
                    {type === 'Ambil di Tempat' ? 'Ambil' : 'Antar'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor={`edit-pay-${order.id}`}
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Pembayaran
              </label>
              <select
                id={`edit-pay-${order.id}`}
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-pink-200 bg-white text-xs"
              >
                {PAYMENT_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {orderType === 'Antar ke Alamat' && (
            <div>
              <label
                htmlFor={`edit-addr-${order.id}`}
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Alamat Pengantaran
              </label>
              <input
                id={`edit-addr-${order.id}`}
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Masukkan alamat lengkap pengantaran"
                className="w-full px-2.5 py-1.5 rounded-lg border border-pink-200 text-xs"
              />
            </div>
          )}

          <div>
            <label
              htmlFor={`edit-notes-${order.id}`}
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Catatan Pesanan
            </label>
            <input
              id={`edit-notes-${order.id}`}
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Level pedas sedang, saus dipisah"
              className="w-full px-2.5 py-1.5 rounded-lg border border-pink-200 text-xs"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-pink-100">
            <div className="text-xs">
              <span className="text-slate-500">Total Baru: </span>
              <strong className="font-mono text-sm text-[#231521] tabular-nums">
                {formatRupiah(draftTotal)}
              </strong>
            </div>

            <button
              type="button"
              onClick={handleSave}
              data-testid={`order-edit-save-${order.id}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold hover:brightness-105 transition-all"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Perubahan</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
