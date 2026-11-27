import React, { useMemo, useState } from 'react';
import { CreditCard, Users, X } from 'lucide-react';
import { useBusiness } from '../context/BusinessContext';
import { AccountKey, Customer, Supplier } from '../types/accounting';
import { ACCOUNT_LABELS, formatBDT, formatDateDisplay, todayISO } from '../utils/formatters';
import { recordDuePayment } from '../firebase/businessService';

export const DuesPage: React.FC = () => {
  const { business, customers, suppliers, duePayments } = useBusiness();
  const [tab, setTab] = useState<'customers' | 'suppliers'>('customers');

  const [payModal, setPayModal] = useState<{
    partyType: 'customer' | 'supplier';
    party: Customer | Supplier;
    maxDue: number;
  } | null>(null);

  const [payDate, setPayDate] = useState(todayISO());
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<AccountKey>('Cash');
  const [payNotes, setPayNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const totalReceivable = useMemo(
    () => customers.reduce((acc, c) => acc + Math.max(0, c.dueAmount), 0),
    [customers]
  );

  const totalPayable = useMemo(
    () => suppliers.reduce((acc, s) => acc + Math.max(0, s.dueAmount), 0),
    [suppliers]
  );

  const openPayment = (partyType: 'customer' | 'supplier', party: Customer | Supplier) => {
    setPayModal({ partyType, party, maxDue: party.dueAmount });
    setPayDate(todayISO());
    setPayAmount(String(party.dueAmount));
    setPayMethod('Cash');
    setPayNotes('');
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !payModal || !Number(payAmount)) return;
    setSaving(true);
    try {
      await recordDuePayment({
        businessId: business.id,
        ownerId: business.ownerId,
        partyType: payModal.partyType,
        partyId: payModal.party.id,
        date: payDate,
        amount: Number(payAmount),
        paymentMethod: payMethod,
        notes: payNotes || undefined,
      });
      setPayModal(null);
    } finally {
      setSaving(false);
    }
  };

  const filteredPayments = useMemo(
    () =>
      duePayments
        .filter((p) => (tab === 'customers' ? p.partyType === 'customer' : p.partyType === 'supplier'))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [duePayments, tab]
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-5">
          <p className="text-xs text-[#5B645E]">মোট গ্রাহক পাওনা (Accounts Receivable)</p>
          <p className="text-2xl font-bold font-mono-num text-[#14452F] mt-1">
            {formatBDT(totalReceivable)}
          </p>
        </div>
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-5">
          <p className="text-xs text-[#5B645E]">মোট সরবরাহকারী দেনা (Accounts Payable)</p>
          <p className="text-2xl font-bold font-mono-num text-[#D96B27] mt-1">
            {formatBDT(totalPayable)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 bg-white border border-[#E6E0D4] rounded-xl w-fit">
        <button
          onClick={() => setTab('customers')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold min-h-[40px] cursor-pointer ${
            tab === 'customers' ? 'bg-[#14452F] text-white' : 'text-[#5B645E]'
          }`}
        >
          গ্রাহকের বাকি ({customers.length})
        </button>
        <button
          onClick={() => setTab('suppliers')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold min-h-[40px] cursor-pointer ${
            tab === 'suppliers' ? 'bg-[#D96B27] text-white' : 'text-[#5B645E]'
          }`}
        >
          সরবরাহকারীর দেনা ({suppliers.length})
        </button>
      </div>

      {tab === 'customers' ? (
        <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#14452F]" />
            <h2 className="text-lg font-bold text-[#14452F]">গ্রাহক বাকি তালিকা</h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
                <tr>
                  <th className="py-2.5 pr-3">গ্রাহকের নাম</th>
                  <th className="py-2.5 px-3">ফোন</th>
                  <th className="py-2.5 px-3 text-right">মোট বিক্রি</th>
                  <th className="py-2.5 px-3 text-right">পরিশোধিত</th>
                  <th className="py-2.5 px-3 text-right">বাকি পাওনা</th>
                  <th className="py-2.5 pl-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D8]">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#5B645E]">
                      কোনো বাকি গ্রাহকের রেকর্ড নেই
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 pr-3 font-semibold">{c.name}</td>
                      <td className="py-3 px-3 text-xs font-mono-num">{c.phone || '-'}</td>
                      <td className="py-3 px-3 text-right font-mono-num">{formatBDT(c.totalSale)}</td>
                      <td className="py-3 px-3 text-right font-mono-num text-[#14452F]">
                        {formatBDT(c.paidAmount)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-bold text-[#D96B27]">
                        {formatBDT(c.dueAmount)}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        {c.dueAmount > 0 && (
                          <button
                            onClick={() => openPayment('customer', c)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14452F] text-white text-xs font-medium cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" /> আদায় করুন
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
      ) : (
        <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#D96B27]" />
            <h2 className="text-lg font-bold text-[#1E2421]">সরবরাহকারী দেনা তালিকা</h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
                <tr>
                  <th className="py-2.5 pr-3">সরবরাহকারীর নাম</th>
                  <th className="py-2.5 px-3">ফোন</th>
                  <th className="py-2.5 px-3 text-right">মোট ক্রয়</th>
                  <th className="py-2.5 px-3 text-right">পরিশোধিত</th>
                  <th className="py-2.5 px-3 text-right">বকেয়া দেনা</th>
                  <th className="py-2.5 pl-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D8]">
                {suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#5B645E]">
                      কোনো সরবরাহকারীর রেকর্ড নেই
                    </td>
                  </tr>
                ) : (
                  suppliers.map((s) => (
                    <tr key={s.id}>
                      <td className="py-3 pr-3 font-semibold">{s.name}</td>
                      <td className="py-3 px-3 text-xs font-mono-num">{s.phone || '-'}</td>
                      <td className="py-3 px-3 text-right font-mono-num">{formatBDT(s.totalPurchase)}</td>
                      <td className="py-3 px-3 text-right font-mono-num text-[#14452F]">
                        {formatBDT(s.paidAmount)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-bold text-red-700">
                        {formatBDT(s.dueAmount)}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        {s.dueAmount > 0 && (
                          <button
                            onClick={() => openPayment('supplier', s)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D96B27] text-white text-xs font-medium cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" /> পরিশোধ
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
      )}

      {/* Payment History */}
      <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-[#1E2421]">
          {tab === 'customers' ? 'গ্রাহক বাকি আদায়ের ইতিহাস' : 'সরবরাহকারী দেনা পরিশোধের ইতিহাস'}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
              <tr>
                <th className="py-2.5 pr-3">তারিখ</th>
                <th className="py-2.5 px-3">নাম</th>
                <th className="py-2.5 px-3">মাধ্যম</th>
                <th className="py-2.5 px-3">নোট</th>
                <th className="py-2.5 pl-3 text-right">পরিমাণ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE4D8]">
              {filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#5B645E]">
                    কোনো পেমেন্ট ইতিহাস নেই
                  </td>
                </tr>
              ) : (
                filteredPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono-num">{formatDateDisplay(p.date)}</td>
                    <td className="py-2.5 px-3 font-medium">{p.partyName}</td>
                    <td className="py-2.5 px-3 text-xs">{ACCOUNT_LABELS[p.paymentMethod]}</td>
                    <td className="py-2.5 px-3 text-xs text-[#5B645E]">{p.notes || '-'}</td>
                    <td className="py-2.5 pl-3 text-right font-mono-num font-bold text-[#14452F]">
                      {formatBDT(p.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Partial / Full Payment Modal */}
      {payModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handlePaySubmit}
            className="bg-white border border-[#E6E0D4] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-3">
              <h3 className="text-lg font-bold text-[#14452F]">
                {payModal.partyType === 'customer' ? 'বাকি আদায়' : 'দেনা পরিশোধ'}: {payModal.party.name}
              </h3>
              <button type="button" onClick={() => setPayModal(null)} className="p-2">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-[#5B645E]">
                বর্তমান বাকি: <strong className="font-mono-num">{formatBDT(payModal.maxDue)}</strong>
              </p>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">তারিখ</label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">পরিমাণ (৳)</label>
                <input
                  type="number"
                  required
                  min="1"
                  max={payModal.maxDue}
                  step="0.5"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">অ্যাকাউন্ট</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as AccountKey)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                >
                  {(['Cash', 'bKash', 'Nagad', 'Bank', 'Card'] as AccountKey[]).map((k) => (
                    <option key={k} value={k}>
                      {ACCOUNT_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">নোট (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPayModal(null)}
                className="px-4 py-2.5 rounded-xl border border-[#E6E0D4] text-sm"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold cursor-pointer"
              >
                {saving ? 'সংরক্ষণ...' : 'পেমেন্ট নিশ্চিত করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
