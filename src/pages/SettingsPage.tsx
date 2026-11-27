import React, { useEffect, useState } from 'react';
import { Database, Save, Sparkles, Trash2 } from 'lucide-react';
import { useBusiness } from '../context/BusinessContext';
import { PaymentMethod } from '../types/accounting';
import { PAYMENT_METHOD_LABELS } from '../utils/formatters';
import {
  clearAllBusinessTransactions,
  loadOptionalDemoData,
  updateBusinessSettings,
} from '../firebase/businessService';
import { ConfirmModal } from '../components/ConfirmModal';
import { PWAInstallButton } from '../components/PWAInstallButton';

export const SettingsPage: React.FC = () => {
  const { business, products, ingredients, recipes, recipeItems } = useBusiness();

  const [name, setName] = useState('Sabbir Shop: Healthy Bites');
  const [ownerName, setOwnerName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [currency, setCurrency] = useState('BDT (৳)');
  const [openingDate, setOpeningDate] = useState('');
  const [defaultPaymentMethod, setDefaultPaymentMethod] = useState<PaymentMethod>('Cash');
  const [lowStockAlertEnabled, setLowStockAlertEnabled] = useState(true);
  const [taxRate, setTaxRate] = useState('0');
  const [invoiceFooter, setInvoiceFooter] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (!business) return;
    setName(business.name);
    setOwnerName(business.ownerName);
    setAddress(business.address || '');
    setPhone(business.phone || '');
    setCurrency(business.currency);
    setOpeningDate(business.openingDate);
    setDefaultPaymentMethod(business.defaultPaymentMethod);
    setLowStockAlertEnabled(business.lowStockAlertEnabled);
    setTaxRate(String(business.taxRate ?? 0));
    setInvoiceFooter(business.invoiceFooter || '');
  }, [business]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setSaving(true);
    setSaveMsg(null);
    try {
      await updateBusinessSettings(business.id, {
        name: name.trim(),
        ownerName: ownerName.trim(),
        address: address.trim(),
        phone: phone.trim(),
        currency: currency.trim(),
        openingDate,
        defaultPaymentMethod,
        lowStockAlertEnabled,
        taxRate: Number(taxRate) || 0,
        invoiceFooter: invoiceFooter.trim(),
      });
      setSaveMsg('ব্যবসার সেটিংস সফলভাবে সংরক্ষিত হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadDemo = async () => {
    if (!business) return;
    setDemoLoading(true);
    try {
      await loadOptionalDemoData({
        business,
        products,
        ingredients,
        recipes,
        recipeItems,
      });
      setSaveMsg('নমুনা ডেটা লোড করা হয়েছে। ড্যাশবোর্ডে ফলাফল দেখুন।');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleClearTransactions = async () => {
    if (!business) return;
    setClearing(true);
    try {
      await clearAllBusinessTransactions(business.id, business.ownerId);
      setClearModalOpen(false);
      setSaveMsg('সকল লেনদেন মুছে ফেলা হয়েছে। এখন শূন্য থেকে প্রকৃত হিসাব শুরু করতে পারেন।');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <form
        onSubmit={handleSave}
        className="bg-white border border-[#E6E0D4] rounded-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="border-b border-[#E6E0D4] pb-3">
          <h2 className="text-lg font-bold text-[#14452F]">ব্যবসার সেটিংস</h2>
          <p className="text-xs text-[#5B645E]">দোকানের তথ্য, ইনভয়েস ও ডিফল্ট হিসাব সেটিংস</p>
        </div>

        {saveMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
            {saveMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">ব্যবসার নাম</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">মালিকের নাম</label>
            <input
              type="text"
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">ফোন নম্বর</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+880 1..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">ঠিকানা</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">মুদ্রা (Currency)</label>
            <input
              type="text"
              required
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">ব্যবসা শুরুর তারিখ</label>
            <input
              type="date"
              required
              value={openingDate}
              onChange={(e) => setOpeningDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">ডিফল্ট পেমেন্ট মাধ্যম</label>
            <select
              value={defaultPaymentMethod}
              onChange={(e) => setDefaultPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
            >
              {(['Cash', 'bKash', 'Nagad', 'Bank', 'Card', 'Due'] as PaymentMethod[]).map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">ভ্যাট / ট্যাক্স হার (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#5B645E] mb-1">ইনভয়েস ফুটার নোট</label>
            <input
              type="text"
              value={invoiceFooter}
              onChange={(e) => setInvoiceFooter(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
            />
          </div>

          <div className="sm:col-span-2 flex items-center gap-2.5">
            <input
              id="lowStockToggle"
              type="checkbox"
              checked={lowStockAlertEnabled}
              onChange={(e) => setLowStockAlertEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#14452F]"
            />
            <label htmlFor="lowStockToggle" className="text-sm text-[#1E2421]">
              কম স্টক সতর্কতা (Low Stock Alert) সক্রিয় রাখুন
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold min-h-[44px] cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'সেটিংস সংরক্ষণ করুন'}
          </button>
        </div>
      </form>

      {/* Mobile App Installation Section */}
      <PWAInstallButton variant="card" />

      {/* Demo Data & Reset Section */}
      <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-[#E6E0D4] pb-3">
          <Database className="w-5 h-5 text-[#14452F]" />
          <h3 className="text-base font-bold text-[#1E2421]">নমুনা ডেটা ও ডেটাবেস ব্যবস্থাপনা</h3>
        </div>
        <p className="text-sm text-[#5B645E]">
          রিপোর্ট ও হিসাব যাচাই করার জন্য চাইলে নমুনা ডেটা যোগ করতে পারেন অথবা সব লেনদেন রিসেট করে নতুনভাবে প্রকৃত ব্যবসার হিসাব শুরু করতে পারেন। পণ্য ও রেসিপি অপরিবর্তিত থাকবে।
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleLoadDemo}
            disabled={demoLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#D96B27] text-[#D96B27] text-sm font-semibold hover:bg-orange-50 min-h-[44px] cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {demoLoading ? 'লোড হচ্ছে...' : 'নমুনা ডেটা যোগ করুন (Demo Mode)'}
          </button>

          <button
            type="button"
            onClick={() => setClearModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 text-red-700 text-sm font-semibold hover:bg-red-50 min-h-[44px] cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            সকল লেনদেন রিসেট করুন
          </button>
        </div>
      </section>

      <ConfirmModal
        open={clearModalOpen}
        title="সকল লেনদেন মুছে ফেলবেন?"
        description="এটি করলে বিক্রি, ক্রয়, খরচ, মূলধন, উত্তোলন ও ক্যাশ লেনদেন স্থায়ীভাবে মুছে যাবে এবং স্টক ও ক্যাশ ব্যালেন্স ০ হয়ে যাবে।"
        confirmLabel="হ্যাঁ, রিসেট করুন"
        danger
        loading={clearing}
        onConfirm={handleClearTransactions}
        onCancel={() => setClearModalOpen(false)}
      />
    </div>
  );
};
