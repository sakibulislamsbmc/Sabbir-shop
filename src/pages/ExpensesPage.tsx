import React, { useMemo, useState } from 'react';
import { Ban, Edit3, Info, Receipt } from 'lucide-react';
import { useBusiness } from '../context/BusinessContext';
import { Expense, ExpensePaymentMethod } from '../types/accounting';
import {
  EXPENSE_CATEGORIES,
  formatBDT,
  formatDateDisplay,
  PAYMENT_METHOD_LABELS,
  todayISO,
} from '../utils/formatters';
import { recordExpense, reverseExpense, updateExpense } from '../firebase/businessService';
import { ConfirmModal } from '../components/ConfirmModal';

export const ExpensesPage: React.FC = () => {
  const { business, expenses } = useBusiness();

  const [editing, setEditing] = useState<Expense | null>(null);
  const [expenseDate, setExpenseDate] = useState(todayISO());
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod>('Cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [filterDate, setFilterDate] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [reverseTarget, setReverseTarget] = useState<Expense | null>(null);
  const [reversing, setReversing] = useState(false);

  const resetForm = () => {
    setEditing(null);
    setExpenseDate(todayISO());
    setCategory(EXPENSE_CATEGORIES[0]);
    setDescription('');
    setAmount('');
    setPaymentMethod('Cash');
    setNotes('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !Number(amount)) return;
    setSaving(true);
    try {
      if (editing) {
        await updateExpense(editing, {
          expenseDate,
          category,
          description,
          amount: Number(amount),
          paymentMethod,
          notes,
        });
      } else {
        await recordExpense({
          businessId: business.id,
          ownerId: business.ownerId,
          expenseDate,
          category,
          description,
          amount: Number(amount),
          paymentMethod,
          notes: notes || undefined,
        });
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const filteredExpenses = useMemo(() => {
    return [...expenses]
      .filter((e) => {
        if (filterDate && e.expenseDate !== filterDate) return false;
        if (filterCat && e.category !== filterCat) return false;
        return true;
      })
      .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
  }, [expenses, filterDate, filterCat]);

  const totalActiveExpenses = useMemo(
    () =>
      filteredExpenses
        .filter((e) => e.status === 'active')
        .reduce((acc, e) => acc + e.amount, 0),
    [filteredExpenses]
  );

  const handleConfirmReverse = async () => {
    if (!reverseTarget) return;
    setReversing(true);
    try {
      await reverseExpense(reverseTarget);
      setReverseTarget(null);
    } finally {
      setReversing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Accounting Rule Callout */}
      <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4 flex items-start gap-3 text-xs sm:text-sm text-[#5B645E]">
        <Info className="w-5 h-5 text-[#14452F] shrink-0 mt-0.5" />
        <p>
          <strong className="text-[#1E2421]">হিসাববিজ্ঞানের নিয়ম:</strong> স্টকযোগ্য কাঁচামাল (যেমন ব্রেড, ওটস, দুধ, মধু) ক্রয় করলে তা{' '}
          <strong>ক্রয় ও স্টক</strong> মডিউল থেকে এন্ট্রি করুন যাতে ডাবল-কাউন্টিং না হয়। এখানে কেবল দোকানের পরিচালন খরচ (ভাড়া, গ্যাস, বিদ্যুৎ, ডেলিভারি, বেতন ইত্যাদি) এন্ট্রি করুন।
        </p>
      </div>

      {/* Add / Edit Expense Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E6E0D4] rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-3">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#D96B27]" />
            <h2 className="text-lg font-bold text-[#14452F]">
              {editing ? 'খরচ সম্পাদনা' : 'নতুন পরিচালন খরচ এন্ট্রি'}
            </h2>
          </div>
          {editing && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-red-700 hover:underline cursor-pointer"
            >
              সংশোধন বাতিল
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">খরচের তারিখ</label>
            <input
              type="date"
              required
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">খরচের খাত</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">পরিমাণ (৳)</label>
            <input
              type="number"
              required
              min="1"
              step="0.5"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">বিবরণ</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="যেমন: সকালের ডেলিভারি রিকশা ভাড়া"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">পেমেন্ট মাধ্যম</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
            >
              {(['Cash', 'bKash', 'Nagad', 'Bank', 'Card', 'Unpaid'] as ExpensePaymentMethod[]).map(
                (m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5B645E] mb-1">নোট (ঐচ্ছিক)</label>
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
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-[#14452F] text-white text-sm font-semibold hover:bg-[#0f3624] min-h-[46px] cursor-pointer disabled:opacity-60"
          >
            {saving ? 'সংরক্ষণ হচ্ছে...' : editing ? 'সংশোধন সংরক্ষণ' : 'খরচ সংরক্ষণ করুন'}
          </button>
        </div>
      </form>

      {/* Expense History */}
      <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#1E2421]">খরচের তালিকা</h3>
            <p className="text-xs text-[#5B645E]">
              সক্রিয় মোট খরচ:{' '}
              <strong className="font-mono-num text-[#D96B27]">{formatBDT(totalActiveExpenses)}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E6E0D4] text-xs bg-[#FAF8F3] min-h-[40px]"
            >
              <option value="">সব খাত</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E6E0D4] text-xs bg-[#FAF8F3] min-h-[40px]"
            />
            {(filterDate || filterCat) && (
              <button
                onClick={() => {
                  setFilterDate('');
                  setFilterCat('');
                }}
                className="text-xs text-[#D96B27] hover:underline cursor-pointer"
              >
                ফিল্টার মুছুন
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
              <tr>
                <th className="py-2.5 pr-3">তারিখ</th>
                <th className="py-2.5 px-3">খাত</th>
                <th className="py-2.5 px-3">বিবরণ</th>
                <th className="py-2.5 px-3">মাধ্যম</th>
                <th className="py-2.5 px-3 text-right">পরিমাণ</th>
                <th className="py-2.5 pl-3 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE4D8]">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#5B645E]">
                    কোনো খরচ পাওয়া যায়নি
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => (
                  <tr
                    key={exp.id}
                    className={exp.status === 'reversed' ? 'opacity-50 line-through' : ''}
                  >
                    <td className="py-3 pr-3 font-mono-num whitespace-nowrap">
                      {formatDateDisplay(exp.expenseDate)}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium">{exp.category.split(' (')[0]}</td>
                    <td className="py-3 px-3">{exp.description}</td>
                    <td className="py-3 px-3 text-xs">{PAYMENT_METHOD_LABELS[exp.paymentMethod]}</td>
                    <td className="py-3 px-3 text-right font-mono-num font-bold text-[#D96B27]">
                      {formatBDT(exp.amount)}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      {exp.status === 'active' && (
                        <>
                          <button
                            onClick={() => {
                              setEditing(exp);
                              setExpenseDate(exp.expenseDate);
                              setCategory(exp.category);
                              setDescription(exp.description);
                              setAmount(String(exp.amount));
                              setPaymentMethod(exp.paymentMethod);
                              setNotes(exp.notes || '');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="p-2 rounded-lg text-[#5B645E] hover:bg-[#FAF8F3] cursor-pointer"
                            title="সম্পাদনা"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setReverseTarget(exp)}
                            className="p-2 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer"
                            title="খরচ বাতিল"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmModal
        open={Boolean(reverseTarget)}
        title="খরচ বাতিল (রিভার্স) করবেন?"
        description={`"${reverseTarget?.description}" খরচটি বাতিল করলে পরিশোধিত টাকা সংশ্লিষ্ট অ্যাকাউন্টে ফেরত যোগ হবে।`}
        confirmLabel="হ্যাঁ, বাতিল করুন"
        danger
        loading={reversing}
        onConfirm={handleConfirmReverse}
        onCancel={() => setReverseTarget(null)}
      />
    </div>
  );
};
