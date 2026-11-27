import React, { useMemo, useState } from 'react';
import {
  Ban,
  Edit3,
  Eye,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useBusiness } from '../context/BusinessContext';
import { PaymentMethod, Sale, SaleItem } from '../types/accounting';
import {
  formatBDT,
  formatDateDisplay,
  formatNumber,
  PAYMENT_METHOD_LABELS,
  todayISO,
} from '../utils/formatters';
import { calculateProductCost } from '../utils/units';
import {
  cancelSaleTransaction,
  editSaleTransaction,
  recordSaleTransaction,
  SaleLineInput,
} from '../firebase/businessService';
import { ConfirmModal } from '../components/ConfirmModal';

interface LineDraft {
  productId: string;
  quantity: number;
  sellingPrice: number;
}

export const SalesPage: React.FC = () => {
  const {
    business,
    products,
    ingredients,
    recipes,
    recipeItems,
    sales,
    saleItems,
    customers,
  } = useBusiness();

  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);

  const productCostsMap = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      const breakdown = calculateProductCost(p, recipes, recipeItems, ingredients);
      map.set(p.id, breakdown.totalUnitCost);
    });
    return map;
  }, [products, recipes, recipeItems, ingredients]);

  // Form state (handles both new sale & edit sale)
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [saleDate, setSaleDate] = useState(todayISO());
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    business?.defaultPaymentMethod || 'Cash'
  );
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // History Filters & Modals
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [viewInvoiceSale, setViewInvoiceSale] = useState<Sale | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Sale | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // Initialize a quick line if empty and products exist
  React.useEffect(() => {
    if (lines.length === 0 && activeProducts.length > 0 && !editingSale) {
      setLines([
        {
          productId: activeProducts[0].id,
          quantity: 1,
          sellingPrice: activeProducts[0].sellingPrice,
        },
      ]);
    }
  }, [activeProducts, lines.length, editingSale]);

  const subtotal = useMemo(
    () => lines.reduce((acc, l) => acc + (Number(l.quantity) || 0) * (Number(l.sellingPrice) || 0), 0),
    [lines]
  );
  const netTotal = Math.max(0, subtotal - (Number(discount) || 0));
  const effectivePaid =
    paymentMethod === 'Due'
      ? 0
      : paidAmount === ''
      ? netTotal
      : Math.min(netTotal, Math.max(0, Number(paidAmount) || 0));
  const duePreview = Math.max(0, netTotal - effectivePaid);

  const addLine = () => {
    if (activeProducts.length === 0) return;
    const p = activeProducts[0];
    setLines([...lines, { productId: p.id, quantity: 1, sellingPrice: p.sellingPrice }]);
  };

  const updateLine = (idx: number, patch: Partial<LineDraft>) => {
    setLines((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (patch.productId && patch.productId !== item.productId) {
          const prod = products.find((p) => p.id === patch.productId);
          return {
            ...item,
            productId: patch.productId,
            sellingPrice: prod ? prod.sellingPrice : item.sellingPrice,
          };
        }
        return { ...item, ...patch };
      })
    );
  };

  const removeLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const resetForm = () => {
    setEditingSale(null);
    setSaleDate(todayISO());
    setLines(
      activeProducts[0]
        ? [{ productId: activeProducts[0].id, quantity: 1, sellingPrice: activeProducts[0].sellingPrice }]
        : []
    );
    setDiscount(0);
    setPaymentMethod(business?.defaultPaymentMethod || 'Cash');
    setPaidAmount('');
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setNotes('');
    setFormError(null);
  };

  const startEditSale = (sale: Sale) => {
    const items = saleItems.filter((si) => si.saleId === sale.id);
    setEditingSale(sale);
    setSaleDate(sale.saleDate);
    setLines(
      items.map((si) => ({
        productId: si.productId,
        quantity: si.quantity,
        sellingPrice: si.sellingPrice,
      }))
    );
    setDiscount(sale.discount);
    setPaymentMethod(sale.paymentMethod);
    setPaidAmount(String(sale.paidAmount));
    setSelectedCustomerId(sale.customerId || '');
    setCustomerName(sale.customerName || '');
    setCustomerPhone(sale.customerPhone || '');
    setNotes(sale.notes || '');
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setFormError(null);
    setSuccessMsg(null);

    const validLines = lines.filter((l) => l.productId && l.quantity > 0);
    if (validLines.length === 0) {
      setFormError('অন্তত একটি পণ্য ও পরিমাণ যোগ করুন।');
      return;
    }

    if (duePreview > 0 && !selectedCustomerId && !customerName.trim()) {
      setFormError('বাকি (Due) বিক্রির জন্য অনুগ্রহ করে গ্রাহকের নাম লিখুন অথবা তালিকা থেকে বাছাই করুন।');
      return;
    }

    const lineInputs: SaleLineInput[] = validLines.map((l) => {
      const prod = products.find((p) => p.id === l.productId)!;
      const existingItem = editingSale
        ? saleItems.find((si) => si.saleId === editingSale.id && si.productId === l.productId)
        : undefined;
      return {
        productId: prod.id,
        productName: prod.name,
        unit: prod.unit,
        quantity: Number(l.quantity),
        sellingPrice: Number(l.sellingPrice),
        unitCostAtSale: existingItem ? existingItem.unitCostAtSale : productCostsMap.get(prod.id) ?? prod.estimatedCost,
      };
    });

    setSaving(true);
    try {
      if (editingSale) {
        const oldItems = saleItems.filter((si) => si.saleId === editingSale.id);
        await editSaleTransaction({
          oldSale: editingSale,
          oldSaleItems: oldItems,
          newSaleDate: saleDate,
          newItems: lineInputs,
          newDiscount: Number(discount) || 0,
          newPaymentMethod: paymentMethod,
          newPaidAmount: effectivePaid,
          newCustomerId: selectedCustomerId || undefined,
          newCustomerName: customerName || undefined,
          newCustomerPhone: customerPhone || undefined,
          newNotes: notes || undefined,
          recipes,
          recipeItems,
        });
        setSuccessMsg(`ইনভয়েস ${editingSale.invoiceNumber} সফলভাবে সংশোধন করা হয়েছে।`);
      } else {
        await recordSaleTransaction({
          businessId: business.id,
          ownerId: business.ownerId,
          saleDate,
          items: lineInputs,
          discount: Number(discount) || 0,
          paymentMethod,
          paidAmount: effectivePaid,
          customerId: selectedCustomerId || undefined,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
          notes: notes || undefined,
          recipes,
          recipeItems,
        });
        setSuccessMsg('বিক্রি সফলভাবে সংরক্ষণ করা হয়েছে ও ইনভেন্টরি আপডেট হয়েছে।');
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'বিক্রি সংরক্ষণে সমস্যা হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const items = saleItems.filter((si) => si.saleId === cancelTarget.id);
      await cancelSaleTransaction({
        sale: cancelTarget,
        saleItems: items,
        recipes,
        recipeItems,
      });
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  const filteredSales = useMemo(() => {
    return [...sales]
      .filter((s) => {
        if (filterDate && s.saleDate !== filterDate) return false;
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          return (
            s.invoiceNumber.toLowerCase().includes(q) ||
            (s.customerName || '').toLowerCase().includes(q) ||
            s.paymentMethod.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.saleDate.localeCompare(a.saleDate));
  }, [sales, filterDate, searchTerm]);

  const productQtySoldSummary = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; total: number }>();
    saleItems
      .filter((si) => si.status === 'completed' && (!filterDate || si.saleDate === filterDate))
      .forEach((si) => {
        const cur = map.get(si.productId) || { name: si.productName, qty: 0, total: 0 };
        cur.qty += si.quantity;
        cur.total += si.lineTotal;
        map.set(si.productId, cur);
      });
    return Array.from(map.values());
  }, [saleItems, filterDate]);

  const invoiceItems: SaleItem[] = useMemo(() => {
    if (!viewInvoiceSale) return [];
    return saleItems.filter((si) => si.saleId === viewInvoiceSale.id);
  }, [viewInvoiceSale, saleItems]);

  return (
    <div className="space-y-6">
      {/* Daily Sales Entry Card */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E6E0D4] rounded-2xl p-5 sm:p-6 space-y-5 no-print"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] pb-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#14452F]" />
            <h2 className="text-lg font-bold text-[#14452F]">
              {editingSale ? `বিক্রি সংশোধন: ${editingSale.invoiceNumber}` : 'নতুন দৈনিক বিক্রি এন্ট্রি'}
            </h2>
          </div>
          {editingSale && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
            >
              সংশোধন বাতিল করুন
            </button>
          )}
        </div>

        {formError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            {formError}
          </div>
        )}
        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
            {successMsg}
          </div>
        )}

        {/* Sale Date & Payment Method */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">বিক্রির তারিখ</label>
            <input
              type="date"
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">পেমেন্ট মাধ্যম</label>
            <select
              value={paymentMethod}
              onChange={(e) => {
                const pm = e.target.value as PaymentMethod;
                setPaymentMethod(pm);
                if (pm === 'Due') setPaidAmount('0');
                else setPaidAmount('');
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
            >
              {(['Cash', 'bKash', 'Nagad', 'Bank', 'Card', 'Due'] as PaymentMethod[]).map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">
              গ্রাহক বাছাই (ঐচ্ছিক)
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => {
                const cId = e.target.value;
                setSelectedCustomerId(cId);
                const c = customers.find((x) => x.id === cId);
                if (c) {
                  setCustomerName(c.name);
                  setCustomerPhone(c.phone || '');
                }
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
            >
              <option value="">নগদ / নতুন গ্রাহক</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.dueAmount > 0 ? `(বাকি: ${formatBDT(c.dueAmount)})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">গ্রাহকের নাম</label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="যেমন: করিম সাহেব"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
            />
          </div>
        </div>

        {/* Multi-Product Line Items */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1E2421]">বিক্রিত পণ্যের তালিকা</h3>
            <button
              type="button"
              onClick={addLine}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#14452F] text-[#14452F] text-xs font-semibold hover:bg-[#FAF8F3] min-h-[36px] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              আরও পণ্য যোগ
            </button>
          </div>

          <div className="space-y-2.5">
            {lines.map((line, idx) => {
              const prod = products.find((p) => p.id === line.productId);
              const lineTotal = (Number(line.quantity) || 0) * (Number(line.sellingPrice) || 0);
              return (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2.5 items-end p-3 rounded-xl bg-[#FAF8F3] border border-[#E6E0D4]"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <label className="block text-[11px] text-[#5B645E] mb-1">পণ্য</label>
                    <select
                      value={line.productId}
                      onChange={(e) => updateLine(idx, { productId: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[#E6E0D4] text-sm bg-white min-h-[42px]"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.unit}) - {formatBDT(p.sellingPrice)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-4 sm:col-span-2">
                    <label className="block text-[11px] text-[#5B645E] mb-1">
                      পরিমাণ ({prod?.unit || 'টি'})
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={line.quantity}
                      onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-[#E6E0D4] text-sm bg-white font-mono-num min-h-[42px]"
                    />
                  </div>

                  <div className="col-span-4 sm:col-span-2">
                    <label className="block text-[11px] text-[#5B645E] mb-1">একক মূল্য (৳)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={line.sellingPrice}
                      onChange={(e) => updateLine(idx, { sellingPrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-[#E6E0D4] text-sm bg-white font-mono-num min-h-[42px]"
                    />
                  </div>

                  <div className="col-span-3 sm:col-span-2">
                    <label className="block text-[11px] text-[#5B645E] mb-1">মোট</label>
                    <div className="px-3 py-2 rounded-lg bg-white border border-[#E6E0D4] text-sm font-bold font-mono-num text-[#14452F] min-h-[42px] flex items-center">
                      {formatBDT(lineTotal)}
                    </div>
                  </div>

                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      disabled={lines.length === 1}
                      className="min-h-[42px] min-w-[40px] flex items-center justify-center rounded-lg text-red-700 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
                      aria-label="লাইন মুছুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Totals, Discount, Paid Amount & Notes */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-[#E6E0D4]">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5B645E] mb-1">ছাড় / ডিসকাউন্ট (৳)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5B645E] mb-1">
                পরিশোধিত টাকা (৳)
              </label>
              <input
                type="number"
                min="0"
                max={netTotal}
                value={paymentMethod === 'Due' ? 0 : paidAmount === '' ? netTotal : paidAmount}
                disabled={paymentMethod === 'Due'}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num min-h-[44px] disabled:opacity-50"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5B645E] mb-1">নোট (ঐচ্ছিক)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="মন্তব্য..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
              />
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FAF8F3] border border-[#E6E0D4] rounded-xl p-4">
            <div className="space-y-0.5">
              <p className="text-xs text-[#5B645E]">
                মোট: <span className="font-mono-num">{formatBDT(subtotal)}</span> · ছাড়:{' '}
                <span className="font-mono-num">{formatBDT(discount)}</span>
              </p>
              <p className="text-lg font-bold text-[#14452F] font-mono-num">
                নিট বিল: {formatBDT(netTotal)}
              </p>
              {duePreview > 0 && (
                <p className="text-xs font-semibold text-[#D96B27] font-mono-num">
                  বাকি থাকবে: {formatBDT(duePreview)}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0f3624] transition-colors min-h-[46px] disabled:opacity-60 cursor-pointer shrink-0"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : editingSale ? 'সংশোধন সংরক্ষণ' : 'বিক্রি সংরক্ষণ করুন'}
            </button>
          </div>
        </div>
      </form>

      {/* Product-wise Quantity Sold Strip */}
      {productQtySoldSummary.length > 0 && (
        <section className="bg-white border border-[#E6E0D4] rounded-2xl p-4 no-print">
          <p className="text-xs font-semibold text-[#5B645E] mb-2">
            পণ্যভিত্তিক বিক্রিত সংখ্যা {filterDate ? `(${formatDateDisplay(filterDate)})` : '(মোট)'}
          </p>
          <div className="flex flex-wrap gap-6">
            {productQtySoldSummary.map((item) => (
              <div key={item.name} className="flex items-baseline gap-2">
                <span className="text-sm font-semibold text-[#1E2421]">{item.name}:</span>
                <span className="text-sm font-bold font-mono-num text-[#14452F]">
                  {formatNumber(item.qty, 0)} টি
                </span>
                <span className="text-xs font-mono-num text-[#5B645E]">
                  ({formatBDT(item.total)})
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sales History Table */}
      <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#1E2421]">বিক্রির ইতিহাস ({filteredSales.length})</h3>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#5B645E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ইনভয়েস বা গ্রাহক খুঁজুন..."
                className="pl-9 pr-3 py-2 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[40px]"
              />
            </div>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[40px]"
            />
            {filterDate && (
              <button
                onClick={() => setFilterDate('')}
                className="text-xs text-[#D96B27] hover:underline cursor-pointer"
              >
                সব তারিখ
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
              <tr>
                <th className="py-2.5 pr-3">তারিখ</th>
                <th className="py-2.5 px-3">ইনভয়েস</th>
                <th className="py-2.5 px-3">গ্রাহক</th>
                <th className="py-2.5 px-3">মাধ্যম</th>
                <th className="py-2.5 px-3 text-right">নিট বিক্রি</th>
                <th className="py-2.5 px-3 text-right">COGS</th>
                <th className="py-2.5 px-3 text-right">গ্রস লাভ</th>
                <th className="py-2.5 px-3 text-right">বাকি</th>
                <th className="py-2.5 pl-3 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE4D8]">
              {filteredSales.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[#5B645E]">
                    কোনো বিক্রির তথ্য পাওয়া যায়নি
                  </td>
                </tr>
              ) : (
                filteredSales.map((s) => (
                  <tr
                    key={s.id}
                    className={`hover:bg-[#FAF8F3]/60 ${s.status === 'cancelled' ? 'opacity-50 line-through' : ''}`}
                  >
                    <td className="py-3 pr-3 font-mono-num whitespace-nowrap">
                      {formatDateDisplay(s.saleDate)}
                    </td>
                    <td className="py-3 px-3 font-mono-num font-medium whitespace-nowrap">
                      {s.invoiceNumber}
                    </td>
                    <td className="py-3 px-3">{s.customerName || 'নগদ গ্রাহক'}</td>
                    <td className="py-3 px-3 text-xs">{PAYMENT_METHOD_LABELS[s.paymentMethod]}</td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-[#14452F]">
                      {formatBDT(s.netTotal)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-[#5B645E]">
                      {formatBDT(s.totalCogs)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold">
                      {formatBDT(s.grossProfit)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-[#D96B27]">
                      {s.dueAmount > 0 ? formatBDT(s.dueAmount) : '-'}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setViewInvoiceSale(s)}
                          title="ইনভয়েস দেখুন"
                          className="p-2 rounded-lg text-[#14452F] hover:bg-[#FAF8F3] cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {s.status === 'completed' && (
                          <>
                            <button
                              onClick={() => startEditSale(s)}
                              title="সম্পাদনা"
                              className="p-2 rounded-lg text-[#5B645E] hover:bg-[#FAF8F3] cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setCancelTarget(s)}
                              title="বিক্রি বাতিল"
                              className="p-2 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Invoice View & Print Modal */}
      {viewInvoiceSale && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E0D4] rounded-2xl max-w-lg w-full p-6 space-y-5 print-container">
            <div className="flex items-start justify-between border-b border-[#E6E0D4] pb-4">
              <div>
                <h3 className="text-xl font-extrabold text-[#14452F]">
                  {business?.name || 'Sabbir Shop: Healthy Bites'}
                </h3>
                <p className="text-xs text-[#5B645E]">{business?.address}</p>
                {business?.phone && <p className="text-xs text-[#5B645E]">ফোন: {business.phone}</p>}
              </div>
              <button
                onClick={() => setViewInvoiceSale(null)}
                className="p-2 rounded-lg text-[#5B645E] hover:bg-[#FAF8F3] no-print cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex justify-between text-xs text-[#5B645E]">
              <div>
                <p>
                  ইনভয়েস: <strong className="text-[#1E2421] font-mono-num">{viewInvoiceSale.invoiceNumber}</strong>
                </p>
                <p>গ্রাহক: {viewInvoiceSale.customerName || 'নগদ গ্রাহক'}</p>
              </div>
              <div className="text-right">
                <p>তারিখ: {formatDateDisplay(viewInvoiceSale.saleDate)}</p>
                <p>মাধ্যম: {PAYMENT_METHOD_LABELS[viewInvoiceSale.paymentMethod]}</p>
              </div>
            </div>

            <table className="w-full text-sm border-y border-[#E6E0D4]">
              <thead className="text-xs text-[#5B645E] border-b border-[#EAE4D8]">
                <tr>
                  <th className="py-2 text-left">পণ্য</th>
                  <th className="py-2 text-right">পরিমাণ</th>
                  <th className="py-2 text-right">দর</th>
                  <th className="py-2 text-right">মোট</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D8]">
                {invoiceItems.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2 font-medium">{it.productName}</td>
                    <td className="py-2 text-right font-mono-num">
                      {it.quantity} {it.unit}
                    </td>
                    <td className="py-2 text-right font-mono-num">{formatBDT(it.sellingPrice)}</td>
                    <td className="py-2 text-right font-mono-num font-semibold">
                      {formatBDT(it.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="space-y-1 text-sm text-right">
              <p className="text-[#5B645E]">
                মোট: <span className="font-mono-num">{formatBDT(viewInvoiceSale.subtotal)}</span>
              </p>
              {viewInvoiceSale.discount > 0 && (
                <p className="text-[#5B645E]">
                  ছাড়: <span className="font-mono-num">-{formatBDT(viewInvoiceSale.discount)}</span>
                </p>
              )}
              <p className="text-base font-bold text-[#14452F] font-mono-num">
                সর্বমোট বিল: {formatBDT(viewInvoiceSale.netTotal)}
              </p>
              <p className="text-xs text-[#5B645E] font-mono-num">
                পরিশোধিত: {formatBDT(viewInvoiceSale.paidAmount)} · বাকি: {formatBDT(viewInvoiceSale.dueAmount)}
              </p>
            </div>

            <p className="text-center text-xs text-[#5B645E] border-t border-[#EAE4D8] pt-3">
              {business?.invoiceFooter || 'স্বাস্থ্যকর সকালের নাশতার জন্য ধন্যবাদ!'}
            </p>

            <div className="flex justify-end gap-3 no-print">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-medium cursor-pointer"
              >
                <Printer className="w-4 h-4" /> প্রিন্ট / PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Sale Confirmation Modal */}
      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="বিক্রি বাতিল করবেন?"
        description={`ইনভয়েস ${cancelTarget?.invoiceNumber} বাতিল করলে ব্যবহৃত কাঁচামাল স্টকে ফেরত যাবে এবং ক্যাশ/বাকি হিসাব সমন্বয় হবে।`}
        confirmLabel="হ্যাঁ, বাতিল করুন"
        danger
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
};
