import React, { useMemo, useState } from 'react';
import { BookOpen, Edit3, Plus, Power, X } from 'lucide-react';
import { useBusiness } from '../context/BusinessContext';
import { Product } from '../types/accounting';
import { formatBDT, formatNumber, generateId } from '../utils/formatters';
import { calculateProductCost } from '../utils/units';
import { saveProduct } from '../firebase/businessService';

export const ProductsPage: React.FC = () => {
  const { business, products, ingredients, recipes, recipeItems, saleItems } = useBusiness();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('Breakfast');
  const [unit, setUnit] = useState('Piece');
  const [sellingPrice, setSellingPrice] = useState('59');
  const [estimatedCost, setEstimatedCost] = useState('35');
  const [minStockAlert, setMinStockAlert] = useState('10');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const productStats = useMemo(() => {
    return products.map((p) => {
      const breakdown = calculateProductCost(p, recipes, recipeItems, ingredients);
      const items = saleItems.filter((si) => si.status === 'completed' && si.productId === p.id);
      const totalSold = items.reduce((acc, i) => acc + i.quantity, 0);
      const totalRevenue = items.reduce((acc, i) => acc + i.lineTotal, 0);
      const totalProfit = items.reduce((acc, i) => acc + i.lineProfit, 0);
      return {
        product: p,
        breakdown,
        totalSold,
        totalRevenue,
        totalProfit,
      };
    });
  }, [products, recipes, recipeItems, ingredients, saleItems]);

  const openNewModal = () => {
    setEditing(null);
    setName('');
    setSku(`HB-${Math.floor(100 + Math.random() * 900)}`);
    setCategory('Breakfast Bowl');
    setUnit('Bowl');
    setSellingPrice('79');
    setEstimatedCost('45');
    setMinStockAlert('10');
    setImageUrl('');
    setModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setSku(p.sku);
    setCategory(p.category);
    setUnit(p.unit);
    setSellingPrice(String(p.sellingPrice));
    setEstimatedCost(String(p.estimatedCost));
    setMinStockAlert(String(p.minStockAlert));
    setImageUrl(p.imageUrl || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setSaving(true);
    try {
      await saveProduct(business.id, business.ownerId, {
        id: editing ? editing.id : generateId('prod'),
        name,
        sku,
        category,
        unit,
        sellingPrice: Number(sellingPrice) || 0,
        estimatedCost: Number(estimatedCost) || 0,
        minStockAlert: Number(minStockAlert) || 0,
        imageUrl: imageUrl || undefined,
        isActive: editing ? editing.isActive : true,
        isNew: !editing,
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (p: Product) => {
    if (!business) return;
    await saveProduct(business.id, business.ownerId, {
      ...p,
      isActive: !p.isActive,
      isNew: false,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#14452F]">পণ্য তালিকা ও মূল্য নির্ধারণ</h2>
          <p className="text-sm text-[#5B645E]">
            বিক্রয়মূল্য পরিবর্তন, নতুন পণ্য যোগ বা নিষ্ক্রিয় করুন (বিক্রিত পণ্য স্থায়ীভাবে মুছা হয় না)
          </p>
        </div>
        <button
          onClick={openNewModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0f3624] min-h-[44px] cursor-pointer"
        >
          <Plus className="w-4 h-4" /> নতুন পণ্য যোগ করুন
        </button>
      </div>

      {/* Product Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {productStats.map(({ product, breakdown, totalSold, totalRevenue, totalProfit }) => (
          <div
            key={product.id}
            className={`bg-white border border-[#E6E0D4] rounded-2xl overflow-hidden flex flex-col ${
              !product.isActive ? 'opacity-65' : ''
            }`}
          >
            <div className="h-44 bg-[#FAF8F3] relative overflow-hidden">
              {product.imageUrl ? (
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-[#5B645E] gap-2">
                  <BookOpen className="w-8 h-8 opacity-40" />
                  <span className="text-xs font-medium">{product.name}</span>
                </div>
              )}
            </div>

            <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-[#1E2421]">{product.name}</h3>
                    <p className="text-xs text-[#5B645E]">
                      {product.sku} · {product.category} · {product.unit} ·{' '}
                      <span className={product.isActive ? 'text-[#14452F] font-semibold' : 'text-red-700'}>
                        {product.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                      </span>
                    </p>
                  </div>
                  <span className="text-xl font-bold font-mono-num text-[#14452F]">
                    {formatBDT(product.sellingPrice)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#EAE4D8] text-xs">
                <div>
                  <p className="text-[#5B645E]">উৎপাদন খরচ (রেসিপি)</p>
                  <p className="text-sm font-bold font-mono-num text-[#1E2421]">
                    {formatBDT(breakdown.totalUnitCost, true)}
                  </p>
                </div>
                <div>
                  <p className="text-[#5B645E]">প্রতি ইউনিট লাভ</p>
                  <p
                    className={`text-sm font-bold font-mono-num ${
                      breakdown.grossProfitPerUnit >= 0 ? 'text-[#14452F]' : 'text-red-700'
                    }`}
                  >
                    {formatBDT(breakdown.grossProfitPerUnit, true)} ({breakdown.grossMarginPercent.toFixed(1)}%)
                  </p>
                </div>
                <div>
                  <p className="text-[#5B645E]">মোট বিক্রিত</p>
                  <p className="text-sm font-semibold font-mono-num">
                    {formatNumber(totalSold, 0)} {product.unit} ({formatBDT(totalRevenue)})
                  </p>
                </div>
                <div>
                  <p className="text-[#5B645E]">মোট লাভ / সম্ভাব্য স্টক</p>
                  <p className="text-sm font-semibold font-mono-num text-[#D96B27]">
                    {formatBDT(totalProfit)} ·{' '}
                    {breakdown.makeableUnits !== null ? `${breakdown.makeableUnits} তৈরিযোগ্য` : '-'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EAE4D8]">
                <button
                  onClick={() => openEditModal(product)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E0D4] text-xs font-medium hover:bg-[#FAF8F3] min-h-[40px] cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" /> সম্পাদনা / দাম
                </button>
                <button
                  onClick={() => handleToggleActive(product)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium min-h-[40px] cursor-pointer ${
                    product.isActive
                      ? 'border-amber-200 text-[#D96B27] hover:bg-amber-50'
                      : 'border-emerald-200 text-[#14452F] hover:bg-emerald-50'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  {product.isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-[#E6E0D4] rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-3">
              <h3 className="text-lg font-bold text-[#14452F]">
                {editing ? 'পণ্য সম্পাদনা' : 'নতুন পণ্য যোগ'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-[#5B645E] hover:bg-[#FAF8F3]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#5B645E] mb-1">পণ্যের নাম</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">SKU / কোড</label>
                <input
                  type="text"
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">ক্যাটাগরি</label>
                <input
                  type="text"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">ইউনিট (Unit)</label>
                <input
                  type="text"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Piece / Bowl"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">বিক্রয়মূল্য (৳)</label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.5"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">আনুমানিক উৎপাদন খরচ (৳)</label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.5"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">সর্বনিম্ন স্টক অ্যালার্ট</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={minStockAlert}
                  onChange={(e) => setMinStockAlert(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#5B645E] mb-1">ছবির লিংক (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="/src/assets/images/..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-[#E6E0D4] text-sm font-medium min-h-[44px]"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold min-h-[44px] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
