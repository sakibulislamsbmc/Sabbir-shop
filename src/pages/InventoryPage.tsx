import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Edit3,
  Package,
  Plus,
  ShoppingCart,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useBusiness } from '../context/BusinessContext';
import {
  AdjustmentType,
  Ingredient,
  PaymentMethod,
  Purchase,
  UnitType,
} from '../types/accounting';
import {
  formatBDT,
  formatDateDisplay,
  formatNumber,
  generateId,
  generateInvoiceNo,
  PAYMENT_METHOD_LABELS,
  todayISO,
} from '../utils/formatters';
import { ALL_UNITS, getCompatibleUnits, UNIT_LABELS } from '../utils/units';
import {
  cancelPurchaseTransaction,
  recordPurchaseTransaction,
  recordStockAdjustment,
  saveIngredient,
} from '../firebase/businessService';
import { ConfirmModal } from '../components/ConfirmModal';

interface PurchaseLineDraft {
  ingredientId: string;
  quantity: number;
  unit: UnitType;
  unitPrice: number;
}

const ADJUSTMENT_LABELS: Record<AdjustmentType, string> = {
  wastage: 'অপচয় (Wastage)',
  damaged: 'নষ্ট/ক্ষতিগ্রস্ত (Damaged)',
  expired: 'মেয়াদ উত্তীর্ণ (Expired)',
  correction_in: 'স্টক সমন্বয় (+ যোগ)',
  correction_out: 'স্টক সমন্বয় (- বাদ)',
};

export const InventoryPage: React.FC = () => {
  const { business, ingredients, purchases, purchaseItems, suppliers, stockAdjustments } =
    useBusiness();

  const [tab, setTab] = useState<'stock' | 'purchase' | 'adjustments'>('stock');

  // Add/Edit Ingredient Modal
  const [ingModalOpen, setIngModalOpen] = useState(false);
  const [editingIng, setEditingIng] = useState<Ingredient | null>(null);
  const [ingName, setIngName] = useState('');
  const [ingCat, setIngCat] = useState('Grains');
  const [ingUnit, setIngUnit] = useState<UnitType>('gram');
  const [ingOpening, setIngOpening] = useState('0');
  const [ingCurrent, setIngCurrent] = useState('0');
  const [ingAvgCost, setIngAvgCost] = useState('0');
  const [ingMin, setIngMin] = useState('100');
  const [ingSupplier, setIngSupplier] = useState('');
  const [ingExpiry, setIngExpiry] = useState('');
  const [savingIng, setSavingIng] = useState(false);

  // Stock Adjustment Modal
  const [adjModalOpen, setAdjModalOpen] = useState(false);
  const [adjIngId, setAdjIngId] = useState('');
  const [adjDate, setAdjDate] = useState(todayISO());
  const [adjType, setAdjType] = useState<AdjustmentType>('wastage');
  const [adjQty, setAdjQty] = useState('1');
  const [adjUnit, setAdjUnit] = useState<UnitType>('gram');
  const [adjReason, setAdjReason] = useState('');
  const [savingAdj, setSavingAdj] = useState(false);

  // Purchase Form State
  const [purDate, setPurDate] = useState(todayISO());
  const [purInvoice, setPurInvoice] = useState(generateInvoiceNo('PUR'));
  const [purSupplierId, setPurSupplierId] = useState('');
  const [purSupplierName, setPurSupplierName] = useState('');
  const [purPaymentMethod, setPurPaymentMethod] = useState<PaymentMethod>('Cash');
  const [purPaidAmount, setPurPaidAmount] = useState('');
  const [purNotes, setPurNotes] = useState('');
  const [purLines, setPurLines] = useState<PurchaseLineDraft[]>([]);
  const [savingPur, setSavingPur] = useState(false);
  const [purError, setPurError] = useState<string | null>(null);
  const [purSuccess, setPurSuccess] = useState<string | null>(null);

  const [cancelPurTarget, setCancelPurTarget] = useState<Purchase | null>(null);
  const [cancellingPur, setCancellingPur] = useState(false);

  React.useEffect(() => {
    if (purLines.length === 0 && ingredients.length > 0) {
      const first = ingredients[0];
      setPurLines([
        {
          ingredientId: first.id,
          quantity: 1,
          unit: first.unit,
          unitPrice: first.lastPurchasePrice || first.averageCost || 0,
        },
      ]);
    }
  }, [ingredients, purLines.length]);

  const totalInventoryValuation = useMemo(
    () =>
      ingredients.reduce(
        (acc, i) => acc + Math.max(0, i.currentStock) * i.averageCost,
        0
      ),
    [ingredients]
  );

  const lowStockCount = useMemo(
    () => ingredients.filter((i) => i.currentStock <= i.minStockLevel).length,
    [ingredients]
  );

  const openNewIngredient = () => {
    setEditingIng(null);
    setIngName('');
    setIngCat('Ingredients');
    setIngUnit('gram');
    setIngOpening('0');
    setIngCurrent('0');
    setIngAvgCost('0');
    setIngMin('200');
    setIngSupplier('');
    setIngExpiry('');
    setIngModalOpen(true);
  };

  const openEditIngredient = (ing: Ingredient) => {
    setEditingIng(ing);
    setIngName(ing.name);
    setIngCat(ing.category);
    setIngUnit(ing.unit);
    setIngOpening(String(ing.openingStock));
    setIngCurrent(String(ing.currentStock));
    setIngAvgCost(String(ing.averageCost));
    setIngMin(String(ing.minStockLevel));
    setIngSupplier(ing.supplierName || '');
    setIngExpiry(ing.expiryDate || '');
    setIngModalOpen(true);
  };

  const handleSaveIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setSavingIng(true);
    try {
      await saveIngredient(business.id, business.ownerId, {
        id: editingIng ? editingIng.id : generateId('ing'),
        name: ingName,
        category: ingCat,
        unit: ingUnit,
        openingStock: Number(ingOpening) || 0,
        currentStock: Number(ingCurrent) || 0,
        averageCost: Number(ingAvgCost) || 0,
        lastPurchasePrice: Number(ingAvgCost) || 0,
        minStockLevel: Number(ingMin) || 0,
        supplierName: ingSupplier || undefined,
        expiryDate: ingExpiry || undefined,
        isNew: !editingIng,
      });
      setIngModalOpen(false);
    } finally {
      setSavingIng(false);
    }
  };

  const openAdjModal = (ing?: Ingredient) => {
    const target = ing || ingredients[0];
    if (!target) return;
    setAdjIngId(target.id);
    setAdjUnit(target.unit);
    setAdjDate(todayISO());
    setAdjType('wastage');
    setAdjQty('1');
    setAdjReason('');
    setAdjModalOpen(true);
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !adjIngId || !adjReason.trim()) return;
    setSavingAdj(true);
    try {
      await recordStockAdjustment({
        businessId: business.id,
        ownerId: business.ownerId,
        date: adjDate,
        ingredientId: adjIngId,
        adjustmentType: adjType,
        quantity: Number(adjQty) || 0,
        unit: adjUnit,
        reason: adjReason,
      });
      setAdjModalOpen(false);
    } finally {
      setSavingAdj(false);
    }
  };

  // Purchase total calculation
  const purTotal = useMemo(
    () =>
      purLines.reduce(
        (acc, l) => acc + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0),
        0
      ),
    [purLines]
  );
  const purPaid =
    purPaymentMethod === 'Due'
      ? 0
      : purPaidAmount === ''
      ? purTotal
      : Math.min(purTotal, Math.max(0, Number(purPaidAmount) || 0));

  const handlePurchaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setPurError(null);
    setPurSuccess(null);

    const validLines = purLines.filter((l) => l.ingredientId && l.quantity > 0);
    if (validLines.length === 0) {
      setPurError('অন্তত একটি উপাদান ও পরিমাণ যোগ করুন।');
      return;
    }
    if (!purSupplierName.trim()) {
      setPurError('সরবরাহকারীর নাম লিখুন।');
      return;
    }

    setSavingPur(true);
    try {
      await recordPurchaseTransaction({
        businessId: business.id,
        ownerId: business.ownerId,
        purchaseDate: purDate,
        supplierId: purSupplierId || undefined,
        supplierName: purSupplierName,
        invoiceNumber: purInvoice,
        items: validLines.map((l) => {
          const ing = ingredients.find((i) => i.id === l.ingredientId)!;
          return {
            ingredientId: ing.id,
            ingredientName: ing.name,
            quantity: Number(l.quantity),
            unit: l.unit,
            unitPrice: Number(l.unitPrice),
          };
        }),
        paymentMethod: purPaymentMethod,
        paidAmount: purPaid,
        notes: purNotes || undefined,
      });
      setPurSuccess('ক্রয় সংরক্ষিত হয়েছে ও ইনভেন্টরি স্টক আপডেট হয়েছে।');
      setPurInvoice(generateInvoiceNo('PUR'));
      setPurPaidAmount('');
      setPurNotes('');
    } catch (err) {
      setPurError(err instanceof Error ? err.message : 'ক্রয় সংরক্ষণে সমস্যা হয়েছে।');
    } finally {
      setSavingPur(false);
    }
  };

  const handleCancelPurchase = async () => {
    if (!cancelPurTarget) return;
    setCancellingPur(true);
    try {
      const items = purchaseItems.filter((pi) => pi.purchaseId === cancelPurTarget.id);
      await cancelPurchaseTransaction(cancelPurTarget, items);
      setCancelPurTarget(null);
    } finally {
      setCancellingPur(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI + Segmented Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#E6E0D4] rounded-2xl p-4">
        <div className="flex items-center gap-1 p-1 bg-[#FAF8F3] rounded-xl">
          <button
            onClick={() => setTab('stock')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors min-h-[40px] cursor-pointer ${
              tab === 'stock' ? 'bg-[#14452F] text-white' : 'text-[#5B645E] hover:text-[#1E2421]'
            }`}
          >
            কাঁচামাল ও স্টক
          </button>
          <button
            onClick={() => setTab('purchase')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors min-h-[40px] cursor-pointer ${
              tab === 'purchase' ? 'bg-[#14452F] text-white' : 'text-[#5B645E] hover:text-[#1E2421]'
            }`}
          >
            ক্রয় এন্ট্রি ও ইতিহাস
          </button>
          <button
            onClick={() => setTab('adjustments')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors min-h-[40px] cursor-pointer ${
              tab === 'adjustments' ? 'bg-[#14452F] text-white' : 'text-[#5B645E] hover:text-[#1E2421]'
            }`}
          >
            অপচয় ও সমন্বয়
          </button>
        </div>

        <div className="flex items-center gap-5 text-xs sm:text-sm">
          <div>
            <span className="text-[#5B645E]">মোট স্টক মূল্য: </span>
            <strong className="font-mono-num text-[#14452F]">{formatBDT(totalInventoryValuation)}</strong>
          </div>
          {lowStockCount > 0 && (
            <div className="text-[#D96B27] font-semibold flex items-center gap-1">
              <AlertTriangle className="w-4 h-4" />
              <span>{lowStockCount}টি কম স্টক</span>
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: Stock & Raw Materials */}
      {tab === 'stock' && (
        <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Package className="w-5 h-5 text-[#14452F]" />
              <h2 className="text-lg font-bold text-[#14452F]">কাঁচামাল ও প্যাকেজিং ইনভেন্টরি</h2>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => openAdjModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#D96B27] text-[#D96B27] text-xs sm:text-sm font-semibold hover:bg-orange-50 min-h-[42px] cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" /> স্টক সমন্বয় / অপচয়
              </button>
              <button
                onClick={openNewIngredient}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#14452F] text-white text-xs sm:text-sm font-semibold hover:bg-[#0f3624] min-h-[42px] cursor-pointer"
              >
                <Plus className="w-4 h-4" /> নতুন উপাদান
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
                <tr>
                  <th className="py-2.5 pr-3">উপাদানের নাম</th>
                  <th className="py-2.5 px-3">ক্যাটাগরি</th>
                  <th className="py-2.5 px-3 text-right">বর্তমান স্টক</th>
                  <th className="py-2.5 px-3 text-right">সর্বনিম্ন সীমা</th>
                  <th className="py-2.5 px-3 text-right">গড় ক্রয়মূল্য</th>
                  <th className="py-2.5 px-3 text-right">স্টক মূল্য</th>
                  <th className="py-2.5 px-3">মেয়াদ / সরবরাহকারী</th>
                  <th className="py-2.5 pl-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D8]">
                {ingredients.map((ing) => {
                  const isLow = ing.currentStock <= ing.minStockLevel;
                  const val = Math.max(0, ing.currentStock) * ing.averageCost;
                  return (
                    <tr key={ing.id} className="hover:bg-[#FAF8F3]/60">
                      <td className="py-3 pr-3 font-semibold text-[#1E2421]">{ing.name}</td>
                      <td className="py-3 px-3 text-xs text-[#5B645E]">{ing.category}</td>
                      <td
                        className={`py-3 px-3 text-right font-mono-num font-bold ${
                          isLow ? 'text-red-700' : 'text-[#14452F]'
                        }`}
                      >
                        {formatNumber(ing.currentStock)} {ing.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num text-[#5B645E]">
                        {formatNumber(ing.minStockLevel)} {ing.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num">
                        {formatBDT(ing.averageCost, true)} / {ing.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-semibold">
                        {formatBDT(val)}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#5B645E]">
                        {ing.expiryDate ? formatDateDisplay(ing.expiryDate) : '-'}{' '}
                        {ing.supplierName ? `· ${ing.supplierName}` : ''}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => openAdjModal(ing)}
                          title="স্টক সমন্বয়"
                          className="p-2 rounded-lg text-[#D96B27] hover:bg-orange-50 cursor-pointer"
                        >
                          <SlidersHorizontal className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEditIngredient(ing)}
                          title="সম্পাদনা"
                          className="p-2 rounded-lg text-[#5B645E] hover:bg-[#FAF8F3] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: Purchases */}
      {tab === 'purchase' && (
        <div className="space-y-6">
          <form
            onSubmit={handlePurchaseSubmit}
            className="bg-white border border-[#E6E0D4] rounded-2xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center gap-2.5 border-b border-[#E6E0D4] pb-4">
              <ShoppingCart className="w-5 h-5 text-[#14452F]" />
              <h2 className="text-lg font-bold text-[#14452F]">নতুন কাঁচামাল ও প্যাকেজিং ক্রয়</h2>
            </div>

            {purError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
                {purError}
              </div>
            )}
            {purSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                {purSuccess}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">ক্রয়ের তারিখ</label>
                <input
                  type="date"
                  value={purDate}
                  onChange={(e) => setPurDate(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">ইনভয়েস নম্বর</label>
                <input
                  type="text"
                  value={purInvoice}
                  onChange={(e) => setPurInvoice(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">
                  বিদ্যমান সরবরাহকারী
                </label>
                <select
                  value={purSupplierId}
                  onChange={(e) => {
                    setPurSupplierId(e.target.value);
                    const s = suppliers.find((x) => x.id === e.target.value);
                    if (s) setPurSupplierName(s.name);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                >
                  <option value="">নতুন সরবরাহকারী</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">সরবরাহকারীর নাম</label>
                <input
                  type="text"
                  required
                  value={purSupplierName}
                  onChange={(e) => setPurSupplierName(e.target.value)}
                  placeholder="যেমন: কারওয়ান বাজার অর্গানিক"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#1E2421]">ক্রয়কৃত উপাদানসমূহ</h3>
                <button
                  type="button"
                  onClick={() => {
                    if (ingredients[0]) {
                      setPurLines((prev) => [
                        ...prev,
                        {
                          ingredientId: ingredients[0].id,
                          quantity: 1,
                          unit: ingredients[0].unit,
                          unitPrice: ingredients[0].averageCost,
                        },
                      ]);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#14452F] text-[#14452F] text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> লাইন যোগ
                </button>
              </div>

              {purLines.map((line, idx) => {
                const ing = ingredients.find((i) => i.id === line.ingredientId);
                const compatible = ing ? getCompatibleUnits(ing.unit) : ALL_UNITS;
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2.5 items-end p-3 rounded-xl bg-[#FAF8F3] border border-[#E6E0D4]"
                  >
                    <div className="col-span-12 sm:col-span-4">
                      <label className="block text-[11px] text-[#5B645E] mb-1">উপাদান</label>
                      <select
                        value={line.ingredientId}
                        onChange={(e) => {
                          const newIng = ingredients.find((i) => i.id === e.target.value);
                          setPurLines((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    ingredientId: e.target.value,
                                    unit: newIng ? newIng.unit : r.unit,
                                    unitPrice: newIng ? newIng.averageCost : r.unitPrice,
                                  }
                                : r
                            )
                          );
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-[#E6E0D4] text-sm bg-white min-h-[40px]"
                      >
                        {ingredients.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name} (বর্তমান: {formatNumber(i.currentStock)} {i.unit})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[11px] text-[#5B645E] mb-1">পরিমাণ</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={line.quantity}
                        onChange={(e) =>
                          setPurLines((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, quantity: Number(e.target.value) } : r))
                          )
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-[#E6E0D4] text-sm bg-white font-mono-num min-h-[40px]"
                      />
                    </div>

                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[11px] text-[#5B645E] mb-1">ইউনিট</label>
                      <select
                        value={line.unit}
                        onChange={(e) =>
                          setPurLines((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, unit: e.target.value as UnitType } : r
                            )
                          )
                        }
                        className="w-full px-2 py-2 rounded-lg border border-[#E6E0D4] text-xs bg-white min-h-[40px]"
                      >
                        {compatible.map((u) => (
                          <option key={u} value={u}>
                            {UNIT_LABELS[u]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[11px] text-[#5B645E] mb-1">দর / ইউনিট (৳)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.unitPrice}
                        onChange={(e) =>
                          setPurLines((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, unitPrice: Number(e.target.value) } : r))
                          )
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-[#E6E0D4] text-sm bg-white font-mono-num min-h-[40px]"
                      />
                    </div>

                    <div className="col-span-10 sm:col-span-1 text-right">
                      <span className="text-xs font-mono-num font-bold text-[#14452F]">
                        {formatBDT(line.quantity * line.unitPrice)}
                      </span>
                    </div>

                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={purLines.length === 1}
                        onClick={() => setPurLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 rounded-lg text-red-700 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 border-t border-[#E6E0D4]">
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B645E] mb-1">পেমেন্ট মাধ্যম</label>
                  <select
                    value={purPaymentMethod}
                    onChange={(e) => {
                      const pm = e.target.value as PaymentMethod;
                      setPurPaymentMethod(pm);
                      if (pm === 'Due') setPurPaidAmount('0');
                      else setPurPaidAmount('');
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                  >
                    {(['Cash', 'bKash', 'Nagad', 'Bank', 'Card', 'Due'] as PaymentMethod[]).map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_METHOD_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B645E] mb-1">পরিশোধিত টাকা (৳)</label>
                  <input
                    type="number"
                    min="0"
                    max={purTotal}
                    disabled={purPaymentMethod === 'Due'}
                    value={purPaymentMethod === 'Due' ? 0 : purPaidAmount === '' ? purTotal : purPaidAmount}
                    onChange={(e) => setPurPaidAmount(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B645E] mb-1">নোট</label>
                  <input
                    type="text"
                    value={purNotes}
                    onChange={(e) => setPurNotes(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                  />
                </div>
              </div>

              <div className="lg:col-span-5 flex items-center justify-between gap-4 bg-[#FAF8F3] border border-[#E6E0D4] rounded-xl p-4">
                <div>
                  <p className="text-xs text-[#5B645E]">মোট ক্রয় বিল</p>
                  <p className="text-lg font-bold font-mono-num text-[#14452F]">{formatBDT(purTotal)}</p>
                  {purTotal - purPaid > 0 && (
                    <p className="text-xs text-[#D96B27] font-mono-num">
                      বাকি দেনা: {formatBDT(purTotal - purPaid)}
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={savingPur}
                  className="px-5 py-3 rounded-xl bg-[#14452F] text-white text-sm font-semibold min-h-[46px] cursor-pointer disabled:opacity-60"
                >
                  {savingPur ? 'সংরক্ষণ...' : 'ক্রয় সংরক্ষণ করুন'}
                </button>
              </div>
            </div>
          </form>

          {/* Purchase History */}
          <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#1E2421]">ক্রয়ের ইতিহাস ({purchases.length})</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
                  <tr>
                    <th className="py-2.5 pr-3">তারিখ</th>
                    <th className="py-2.5 px-3">ইনভয়েস</th>
                    <th className="py-2.5 px-3">সরবরাহকারী</th>
                    <th className="py-2.5 px-3">মাধ্যম</th>
                    <th className="py-2.5 px-3 text-right">মোট বিল</th>
                    <th className="py-2.5 px-3 text-right">পরিশোধিত</th>
                    <th className="py-2.5 px-3 text-right">বাকি</th>
                    <th className="py-2.5 pl-3 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4D8]">
                  {purchases.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-[#5B645E]">
                        এখনো কোনো ক্রয় রেকর্ড করা হয়নি
                      </td>
                    </tr>
                  ) : (
                    [...purchases]
                      .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate))
                      .map((p) => (
                        <tr
                          key={p.id}
                          className={p.status === 'cancelled' ? 'opacity-50 line-through' : ''}
                        >
                          <td className="py-3 pr-3 font-mono-num">{formatDateDisplay(p.purchaseDate)}</td>
                          <td className="py-3 px-3 font-mono-num">{p.invoiceNumber}</td>
                          <td className="py-3 px-3 font-medium">{p.supplierName}</td>
                          <td className="py-3 px-3 text-xs">{PAYMENT_METHOD_LABELS[p.paymentMethod]}</td>
                          <td className="py-3 px-3 text-right font-mono-num font-bold">
                            {formatBDT(p.totalAmount)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num text-[#14452F]">
                            {formatBDT(p.paidAmount)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-num text-[#D96B27]">
                            {p.dueAmount > 0 ? formatBDT(p.dueAmount) : '-'}
                          </td>
                          <td className="py-3 pl-3 text-right">
                            {p.status === 'completed' && (
                              <button
                                onClick={() => setCancelPurTarget(p)}
                                className="p-2 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer"
                                title="ক্রয় বাতিল"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: Stock Adjustments / Wastage History */}
      {tab === 'adjustments' && (
        <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#1E2421]">
              স্টক সমন্বয়, অপচয় ও মেয়াদোত্তীর্ণ পণ্যের ইতিহাস
            </h3>
            <button
              onClick={() => openAdjModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D96B27] text-white text-xs font-semibold cursor-pointer min-h-[40px]"
            >
              <Plus className="w-4 h-4" /> নতুন সমন্বয়
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
                <tr>
                  <th className="py-2.5 pr-3">তারিখ</th>
                  <th className="py-2.5 px-3">উপাদান</th>
                  <th className="py-2.5 px-3">ধরণ</th>
                  <th className="py-2.5 px-3 text-right">পরিমাণ</th>
                  <th className="py-2.5 px-3 text-right">ক্ষতির পরিমাণ</th>
                  <th className="py-2.5 pl-3">কারণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D8]">
                {stockAdjustments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#5B645E]">
                      কোনো স্টক সমন্বয় রেকর্ড নেই
                    </td>
                  </tr>
                ) : (
                  [...stockAdjustments]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((adj) => (
                      <tr key={adj.id}>
                        <td className="py-3 pr-3 font-mono-num">{formatDateDisplay(adj.date)}</td>
                        <td className="py-3 px-3 font-medium">{adj.ingredientName}</td>
                        <td className="py-3 px-3 text-xs">{ADJUSTMENT_LABELS[adj.adjustmentType]}</td>
                        <td className="py-3 px-3 text-right font-mono-num">
                          {formatNumber(adj.quantity)} {adj.unit}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-red-700 font-semibold">
                          {formatBDT(adj.costImpact)}
                        </td>
                        <td className="py-3 pl-3 text-xs text-[#5B645E]">{adj.reason}</td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Ingredient Modal */}
      {ingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveIngredient}
            className="bg-white border border-[#E6E0D4] rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-3">
              <h3 className="text-lg font-bold text-[#14452F]">
                {editingIng ? 'উপাদান সম্পাদনা' : 'নতুন কাঁচামাল যোগ'}
              </h3>
              <button type="button" onClick={() => setIngModalOpen(false)} className="p-2">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#5B645E] mb-1">উপাদানের নাম</label>
                <input
                  type="text"
                  required
                  value={ingName}
                  onChange={(e) => setIngName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">ক্যাটাগরি</label>
                <input
                  type="text"
                  required
                  value={ingCat}
                  onChange={(e) => setIngCat(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">স্টক ইউনিট</label>
                <select
                  value={ingUnit}
                  onChange={(e) => setIngUnit(e.target.value as UnitType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                >
                  {ALL_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {UNIT_LABELS[u]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">প্রারম্ভিক স্টক</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={ingOpening}
                  onChange={(e) => setIngOpening(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">বর্তমান স্টক</label>
                <input
                  type="number"
                  step="0.01"
                  value={ingCurrent}
                  onChange={(e) => setIngCurrent(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">গড় ক্রয়মূল্য / ইউনিট (৳)</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={ingAvgCost}
                  onChange={(e) => setIngAvgCost(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">সর্বনিম্ন স্টক সীমা</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={ingMin}
                  onChange={(e) => setIngMin(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">সরবরাহকারী (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={ingSupplier}
                  onChange={(e) => setIngSupplier(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">মেয়াদ উত্তীর্ণ তারিখ</label>
                <input
                  type="date"
                  value={ingExpiry}
                  onChange={(e) => setIngExpiry(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIngModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-[#E6E0D4] text-sm"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingIng}
                className="px-5 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold cursor-pointer"
              >
                {savingIng ? 'সংরক্ষণ...' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAdjustment}
            className="bg-white border border-[#E6E0D4] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-3">
              <h3 className="text-lg font-bold text-[#14452F]">স্টক সমন্বয় ও অপচয় এন্ট্রি</h3>
              <button type="button" onClick={() => setAdjModalOpen(false)} className="p-2">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">তারিখ</label>
                <input
                  type="date"
                  value={adjDate}
                  onChange={(e) => setAdjDate(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">উপাদান</label>
                <select
                  value={adjIngId}
                  onChange={(e) => {
                    setAdjIngId(e.target.value);
                    const ing = ingredients.find((i) => i.id === e.target.value);
                    if (ing) setAdjUnit(ing.unit);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                >
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} (বর্তমান: {formatNumber(i.currentStock)} {i.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">সমন্বয়ের ধরণ</label>
                <select
                  value={adjType}
                  onChange={(e) => setAdjType(e.target.value as AdjustmentType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                >
                  {(Object.keys(ADJUSTMENT_LABELS) as AdjustmentType[]).map((t) => (
                    <option key={t} value={t}>
                      {ADJUSTMENT_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B645E] mb-1">পরিমাণ</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={adjQty}
                    onChange={(e) => setAdjQty(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B645E] mb-1">ইউনিট</label>
                  <select
                    value={adjUnit}
                    onChange={(e) => setAdjUnit(e.target.value as UnitType)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                  >
                    {(ingredients.find((i) => i.id === adjIngId)
                      ? getCompatibleUnits(ingredients.find((i) => i.id === adjIngId)!.unit)
                      : ALL_UNITS
                    ).map((u) => (
                      <option key={u} value={u}>
                        {UNIT_LABELS[u]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">কারণ (বাধ্যতামূলক)</label>
                <input
                  type="text"
                  required
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="যেমন: কলা পচে গেছে বা গণনায় কম"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAdjModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-[#E6E0D4] text-sm"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingAdj}
                className="px-5 py-2.5 rounded-xl bg-[#D96B27] text-white text-sm font-semibold cursor-pointer"
              >
                {savingAdj ? 'সমন্বয় হচ্ছে...' : 'সমন্বয় সংরক্ষণ'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(cancelPurTarget)}
        title="ক্রয় ইনভয়েস বাতিল করবেন?"
        description={`ইনভয়েস ${cancelPurTarget?.invoiceNumber} বাতিল করলে ইনভেন্টরি থেকে ক্রয়কৃত স্টক বাদ যাবে এবং পরিশোধিত টাকা ফেরত যোগ হবে।`}
        confirmLabel="হ্যাঁ, বাতিল করুন"
        danger
        loading={cancellingPur}
        onConfirm={handleCancelPurchase}
        onCancel={() => setCancelPurTarget(null)}
      />
    </div>
  );
};
