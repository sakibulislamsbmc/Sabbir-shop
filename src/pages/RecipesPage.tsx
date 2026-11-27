import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChefHat, Plus, Save, Trash2 } from 'lucide-react';
import { useBusiness } from '../context/BusinessContext';
import { UnitType } from '../types/accounting';
import { formatBDT, formatNumber } from '../utils/formatters';
import {
  calculateProductCost,
  convertUnit,
  getCompatibleUnits,
  UNIT_LABELS,
} from '../utils/units';
import { saveIngredient, saveRecipeAndItems } from '../firebase/businessService';

interface DraftRecipeLine {
  id?: string;
  ingredientId: string;
  quantity: number;
  unit: UnitType;
  wastagePercent: number;
}

export const RecipesPage: React.FC = () => {
  const { business, products, ingredients, recipes, recipeItems } = useBusiness();

  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [packagingCost, setPackagingCost] = useState<number>(0);
  const [otherDirectCost, setOtherDirectCost] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');
  const [draftLines, setDraftLines] = useState<DraftRecipeLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  // Select first product automatically
  useEffect(() => {
    if (!selectedProductId && products.length > 0) {
      setSelectedProductId(products[0].id);
    }
  }, [products, selectedProductId]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0],
    [products, selectedProductId]
  );

  const currentRecipe = useMemo(
    () => (selectedProduct ? recipes.find((r) => r.productId === selectedProduct.id) : undefined),
    [recipes, selectedProduct]
  );

  const currentRecipeItems = useMemo(
    () => (currentRecipe ? recipeItems.filter((ri) => ri.recipeId === currentRecipe.id) : []),
    [recipeItems, currentRecipe]
  );

  // Sync draft state when selected product or stored recipe changes
  useEffect(() => {
    if (!selectedProduct) return;
    setPackagingCost(currentRecipe?.packagingCost || 0);
    setOtherDirectCost(currentRecipe?.otherDirectCost || 0);
    setNotes(currentRecipe?.notes || '');
    setDraftLines(
      currentRecipeItems.map((ri) => ({
        id: ri.id,
        ingredientId: ri.ingredientId,
        quantity: ri.quantity,
        unit: ri.unit,
        wastagePercent: ri.wastagePercent || 0,
      }))
    );
    setSaveMsg(null);
  }, [selectedProduct?.id, currentRecipe?.id, currentRecipeItems.length]);

  // Live cost calculation for draft
  const liveBreakdown = useMemo(() => {
    let ingredientCost = 0;
    const rows = draftLines.map((line) => {
      const ing = ingredients.find((i) => i.id === line.ingredientId);
      if (!ing) return { line, ing: undefined, lineCost: 0 };
      const wastageFactor = 1 + (Number(line.wastagePercent) || 0) / 100;
      const effQty = (Number(line.quantity) || 0) * wastageFactor;
      let lineCost = 0;
      try {
        const qtyInStockUnit = convertUnit(effQty, line.unit, ing.unit);
        lineCost = qtyInStockUnit * ing.averageCost;
      } catch {
        lineCost = 0;
      }
      ingredientCost += lineCost;
      return { line, ing, lineCost };
    });

    const totalUnitCost =
      ingredientCost + (Number(packagingCost) || 0) + (Number(otherDirectCost) || 0);
    const sellingPrice = selectedProduct?.sellingPrice || 0;
    const grossProfit = sellingPrice - totalUnitCost;
    const marginPercent = sellingPrice > 0 ? (grossProfit / sellingPrice) * 100 : 0;

    return { rows, ingredientCost, totalUnitCost, sellingPrice, grossProfit, marginPercent };
  }, [draftLines, ingredients, packagingCost, otherDirectCost, selectedProduct]);

  // Margin comparison across all products
  const allBreakdowns = useMemo(
    () => products.map((p) => calculateProductCost(p, recipes, recipeItems, ingredients)),
    [products, recipes, recipeItems, ingredients]
  );

  const addIngredientRow = () => {
    if (ingredients.length === 0) return;
    const first = ingredients[0];
    setDraftLines((prev) => [
      ...prev,
      { ingredientId: first.id, quantity: 10, unit: first.unit, wastagePercent: 0 },
    ]);
  };

  const updateRow = (idx: number, patch: Partial<DraftRecipeLine>) => {
    setDraftLines((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        if (patch.ingredientId && patch.ingredientId !== r.ingredientId) {
          const newIng = ingredients.find((x) => x.id === patch.ingredientId);
          return {
            ...r,
            ingredientId: patch.ingredientId,
            unit: newIng ? newIng.unit : r.unit,
          };
        }
        return { ...r, ...patch };
      })
    );
  };

  const handleSaveRecipe = async () => {
    if (!business || !selectedProduct) return;
    setSaving(true);
    setSaveMsg(null);
    try {
      await saveRecipeAndItems({
        businessId: business.id,
        ownerId: business.ownerId,
        productId: selectedProduct.id,
        recipeId: currentRecipe?.id,
        packagingCost: Number(packagingCost) || 0,
        otherDirectCost: Number(otherDirectCost) || 0,
        notes,
        existingItemIds: currentRecipeItems.map((i) => i.id),
        computedUnitCost: liveBreakdown.totalUnitCost,
        items: draftLines
          .filter((l) => l.quantity > 0)
          .map((l) => {
            const ing = ingredients.find((i) => i.id === l.ingredientId);
            return {
              id: l.id,
              ingredientId: l.ingredientId,
              ingredientName: ing?.name || 'Ingredient',
              quantity: Number(l.quantity),
              unit: l.unit,
              wastagePercent: Number(l.wastagePercent || 0),
            };
          }),
      });
      setSaveMsg('রেসিপি ও উৎপাদন খরচ সফলভাবে সংরক্ষিত হয়েছে! (পূর্ববর্তী বিক্রির হিসাব অপরিবর্তিত থাকবে)');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPriceUpdate = async (ingredientId: string, newPrice: number) => {
    if (!business) return;
    const ing = ingredients.find((i) => i.id === ingredientId);
    if (!ing || newPrice < 0) return;
    await saveIngredient(business.id, business.ownerId, {
      ...ing,
      averageCost: newPrice,
      lastPurchasePrice: newPrice,
      isNew: false,
    });
  };

  return (
    <div className="space-y-6">
      {/* Product Margin Overview Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {allBreakdowns.map((b) => {
          const isLow = b.grossMarginPercent < 25;
          const isSelected = selectedProduct?.id === b.product.id;
          return (
            <button
              key={b.product.id}
              onClick={() => setSelectedProductId(b.product.id)}
              className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#14452F] text-white border-[#14452F]'
                  : 'bg-white text-[#1E2421] border-[#E6E0D4] hover:border-[#14452F]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-base">{b.product.name}</span>
                <span className="font-mono-num text-sm font-bold">
                  বিক্রয়: {formatBDT(b.product.sellingPrice)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-2 text-xs opacity-90">
                <span>খরচ: {formatBDT(b.totalUnitCost, true)}</span>
                <span
                  className={`font-mono-num font-bold ${
                    isSelected
                      ? 'text-amber-200'
                      : isLow
                      ? 'text-red-700'
                      : 'text-[#14452F]'
                  }`}
                >
                  লাভ: {formatBDT(b.grossProfitPerUnit, true)} ({b.grossMarginPercent.toFixed(1)}%)
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {selectedProduct && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Recipe Ingredients Editor */}
          <div className="lg:col-span-8 bg-white border border-[#E6E0D4] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] pb-4">
              <div className="flex items-center gap-2.5">
                <ChefHat className="w-5 h-5 text-[#14452F]" />
                <div>
                  <h2 className="text-lg font-bold text-[#14452F]">
                    {selectedProduct.name} — রেসিপি ও উপাদান
                  </h2>
                  <p className="text-xs text-[#5B645E]">
                    প্রতি ১ {selectedProduct.unit} তৈরিতে প্রয়োজনীয় কাঁচামাল ও অপচয় (%)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={addIngredientRow}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#14452F] text-[#14452F] text-xs font-semibold hover:bg-[#FAF8F3] min-h-[40px] cursor-pointer"
              >
                <Plus className="w-4 h-4" /> উপাদান যোগ
              </button>
            </div>

            {saveMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                {saveMsg}
              </div>
            )}

            <div className="space-y-2.5">
              {liveBreakdown.rows.length === 0 ? (
                <p className="text-sm text-[#5B645E] py-6 text-center">
                  এই পণ্যের রেসিপিতে এখনো কোনো উপাদান যোগ করা হয়নি।
                </p>
              ) : (
                liveBreakdown.rows.map(({ line, ing, lineCost }, idx) => {
                  const compatibleUnits = ing ? getCompatibleUnits(ing.unit) : [line.unit];
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2.5 items-end p-3 rounded-xl bg-[#FAF8F3] border border-[#E6E0D4]"
                    >
                      <div className="col-span-12 sm:col-span-4">
                        <label className="block text-[11px] text-[#5B645E] mb-1">কাঁচামাল</label>
                        <select
                          value={line.ingredientId}
                          onChange={(e) => updateRow(idx, { ingredientId: e.target.value })}
                          className="w-full px-2.5 py-2 rounded-lg border border-[#E6E0D4] text-sm bg-white min-h-[40px]"
                        >
                          {ingredients.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.name} ({formatBDT(i.averageCost, true)}/{i.unit})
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
                          onChange={(e) => updateRow(idx, { quantity: Number(e.target.value) })}
                          className="w-full px-2.5 py-2 rounded-lg border border-[#E6E0D4] text-sm bg-white font-mono-num min-h-[40px]"
                        />
                      </div>

                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-[11px] text-[#5B645E] mb-1">ইউনিট</label>
                        <select
                          value={line.unit}
                          onChange={(e) => updateRow(idx, { unit: e.target.value as UnitType })}
                          className="w-full px-2 py-2 rounded-lg border border-[#E6E0D4] text-xs bg-white min-h-[40px]"
                        >
                          {compatibleUnits.map((u) => (
                            <option key={u} value={u}>
                              {UNIT_LABELS[u]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-4 sm:col-span-1">
                        <label className="block text-[11px] text-[#5B645E] mb-1">অপচয়%</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={line.wastagePercent}
                          onChange={(e) => updateRow(idx, { wastagePercent: Number(e.target.value) })}
                          className="w-full px-2 py-2 rounded-lg border border-[#E6E0D4] text-sm bg-white font-mono-num min-h-[40px]"
                        />
                      </div>

                      <div className="col-span-10 sm:col-span-2">
                        <label className="block text-[11px] text-[#5B645E] mb-1">খরচ</label>
                        <div className="px-2.5 py-2 rounded-lg bg-white border border-[#E6E0D4] text-sm font-bold font-mono-num text-[#14452F] min-h-[40px] flex items-center">
                          {formatBDT(lineCost, true)}
                        </div>
                      </div>

                      <div className="col-span-2 sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setDraftLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-2 rounded-lg text-red-700 hover:bg-red-50 min-h-[40px] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#E6E0D4]">
              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">
                  প্যাকেজিং খরচ / ইউনিট (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={packagingCost}
                  onChange={(e) => setPackagingCost(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">
                  অন্যান্য প্রত্যক্ষ খরচ (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={otherDirectCost}
                  onChange={(e) => setOtherDirectCost(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">রেসিপি নোট</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveRecipe}
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0f3624] min-h-[46px] disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'সংরক্ষণ হচ্ছে...' : 'রেসিপি ও কস্টিং সংরক্ষণ করুন'}
              </button>
            </div>
          </div>

          {/* Right: Live Profit & Margin Summary + Ingredient Quick Price Editor */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
              <h3 className="font-bold text-[#1E2421] border-b border-[#E6E0D4] pb-3">
                প্রতি {selectedProduct.unit} কস্টিং হিসাব
              </h3>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#5B645E]">রেসিপি উপাদান খরচ</span>
                  <span className="font-mono-num font-semibold">
                    {formatBDT(liveBreakdown.ingredientCost, true)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B645E]">প্যাকেজিং খরচ</span>
                  <span className="font-mono-num font-semibold">
                    {formatBDT(packagingCost, true)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B645E]">অন্যান্য প্রত্যক্ষ খরচ</span>
                  <span className="font-mono-num font-semibold">
                    {formatBDT(otherDirectCost, true)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#EAE4D8] font-bold">
                  <span>মোট উৎপাদন খরচ</span>
                  <span className="font-mono-num text-[#D96B27]">
                    {formatBDT(liveBreakdown.totalUnitCost, true)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B645E]">বিক্রয়মূল্য</span>
                  <span className="font-mono-num font-bold">
                    {formatBDT(liveBreakdown.sellingPrice, true)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#EAE4D8] text-base font-bold">
                  <span>প্রতি {selectedProduct.unit} গ্রস লাভ</span>
                  <span
                    className={`font-mono-num ${
                      liveBreakdown.grossProfit >= 0 ? 'text-[#14452F]' : 'text-red-700'
                    }`}
                  >
                    {formatBDT(liveBreakdown.grossProfit, true)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B645E]">গ্রস প্রফিট মার্জিন</span>
                  <span
                    className={`font-mono-num font-bold ${
                      liveBreakdown.marginPercent >= 25 ? 'text-[#14452F]' : 'text-red-700'
                    }`}
                  >
                    {liveBreakdown.marginPercent.toFixed(2)}%
                  </span>
                </div>
              </div>

              {liveBreakdown.marginPercent < 25 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-[#D96B27] shrink-0 mt-0.5" />
                  <span>
                    সতর্কতা: এই পণ্যের লাভের হার ২৫% এর কম বা নেগেটিভ। বিক্রয়মূল্য বা উপাদান খরচ পর্যালোচনা করুন।
                  </span>
                </div>
              )}
            </div>

            {/* Quick Ingredient Unit Cost Update */}
            <div className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-3">
              <h4 className="text-sm font-bold text-[#1E2421]">কাঁচামালের বর্তমান একক দাম আপডেট</h4>
              <p className="text-xs text-[#5B645E]">
                দাম পরিবর্তন করলে নতুন রেসিপির খরচ আপডেট হবে, পূর্ববর্তী বিক্রির খরচ নয়।
              </p>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {ingredients.map((ing) => (
                  <div key={ing.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[#1E2421]">
                      {ing.name} ({ing.unit})
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      defaultValue={formatNumber(ing.averageCost, 4).replace(/,/g, '')}
                      onBlur={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val) && val !== ing.averageCost) {
                          handleQuickPriceUpdate(ing.id, val);
                        }
                      }}
                      className="w-24 px-2 py-1.5 rounded-lg border border-[#E6E0D4] font-mono-num text-right bg-[#FAF8F3]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
