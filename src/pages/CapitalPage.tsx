import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, Landmark } from 'lucide-react';
import { useBusiness } from '../context/BusinessContext';
import { AccountKey } from '../types/accounting';
import { ACCOUNT_LABELS, formatBDT, formatDateDisplay, todayISO } from '../utils/formatters';
import { recordCapitalTransaction, recordOwnerWithdrawal } from '../firebase/businessService';

export const CapitalPage: React.FC = () => {
  const { business, capitalTransactions, ownerWithdrawals } = useBusiness();
  const [tab, setTab] = useState<'capital' | 'withdrawal'>('capital');

  // Capital Form
  const [capDate, setCapDate] = useState(todayISO());
  const [capType, setCapType] = useState<'initial' | 'additional'>('initial');
  const [ownerName, setOwnerName] = useState(business?.ownerName || 'Sabbir');
  const [capAmount, setCapAmount] = useState('');
  const [capAccount, setCapAccount] = useState<AccountKey>('Cash');
  const [capDesc, setCapDesc] = useState('');
  const [savingCap, setSavingCap] = useState(false);

  // Withdrawal Form
  const [wdDate, setWdDate] = useState(todayISO());
  const [wdAmount, setWdAmount] = useState('');
  const [wdAccount, setWdAccount] = useState<AccountKey>('Cash');
  const [wdReason, setWdReason] = useState('');
  const [savingWd, setSavingWd] = useState(false);

  const initialCapital = useMemo(
    () =>
      capitalTransactions
        .filter((c) => c.capitalType === 'initial')
        .reduce((acc, c) => acc + c.amount, 0),
    [capitalTransactions]
  );

  const additionalCapital = useMemo(
    () =>
      capitalTransactions
        .filter((c) => c.capitalType === 'additional')
        .reduce((acc, c) => acc + c.amount, 0),
    [capitalTransactions]
  );

  const totalCapital = initialCapital + additionalCapital;
  const totalWithdrawals = useMemo(
    () => ownerWithdrawals.reduce((acc, w) => acc + w.amount, 0),
    [ownerWithdrawals]
  );

  const handleAddCapital = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !Number(capAmount)) return;
    setSavingCap(true);
    try {
      await recordCapitalTransaction({
        businessId: business.id,
        ownerId: business.ownerId,
        date: capDate,
        capitalType: capType,
        ownerName: ownerName || business.ownerName,
        amount: Number(capAmount),
        paymentMethod: capAccount,
        description: capDesc || undefined,
      });
      setCapAmount('');
      setCapDesc('');
    } finally {
      setSavingCap(false);
    }
  };

  const handleAddWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !Number(wdAmount) || !wdReason.trim()) return;
    setSavingWd(true);
    try {
      await recordOwnerWithdrawal({
        businessId: business.id,
        ownerId: business.ownerId,
        date: wdDate,
        amount: Number(wdAmount),
        paymentMethod: wdAccount,
        reason: wdReason,
      });
      setWdAmount('');
      setWdReason('');
    } finally {
      setSavingWd(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Equity Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4">
          <p className="text-xs text-[#5B645E]">প্রারম্ভিক মূলধন</p>
          <p className="text-xl font-bold font-mono-num text-[#14452F] mt-1">
            {formatBDT(initialCapital)}
          </p>
        </div>
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4">
          <p className="text-xs text-[#5B645E]">অতিরিক্ত মূলধন</p>
          <p className="text-xl font-bold font-mono-num text-[#1E2421] mt-1">
            {formatBDT(additionalCapital)}
          </p>
        </div>
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4">
          <p className="text-xs text-[#5B645E]">মোট বিনিয়োগ (Capital)</p>
          <p className="text-xl font-bold font-mono-num text-[#14452F] mt-1">
            {formatBDT(totalCapital)}
          </p>
        </div>
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4">
          <p className="text-xs text-[#5B645E]">মালিকের উত্তোলন (Drawings)</p>
          <p className="text-xl font-bold font-mono-num text-[#D96B27] mt-1">
            {formatBDT(totalWithdrawals)}
          </p>
        </div>
      </section>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1 p-1 bg-white border border-[#E6E0D4] rounded-xl w-fit">
        <button
          onClick={() => setTab('capital')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold min-h-[40px] cursor-pointer ${
            tab === 'capital' ? 'bg-[#14452F] text-white' : 'text-[#5B645E]'
          }`}
        >
          মূলধন বিনিয়োগ
        </button>
        <button
          onClick={() => setTab('withdrawal')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold min-h-[40px] cursor-pointer ${
            tab === 'withdrawal' ? 'bg-[#D96B27] text-white' : 'text-[#5B645E]'
          }`}
        >
          মালিকের ব্যক্তিগত উত্তোলন
        </button>
      </div>

      {tab === 'capital' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleAddCapital}
            className="bg-white border border-[#E6E0D4] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-3">
              <div className="flex items-center gap-2">
                <Landmark className="w-5 h-5 text-[#14452F]" />
                <h2 className="text-lg font-bold text-[#14452F]">নতুন মূলধন বিনিয়োগ এন্ট্রি</h2>
              </div>
              <span className="text-xs text-[#5B645E]">মূলধন কখনোই বিক্রয় বা লাভ হিসেবে গণ্য হয় না</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">তারিখ</label>
                <input
                  type="date"
                  required
                  value={capDate}
                  onChange={(e) => setCapDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">ধরণ</label>
                <select
                  value={capType}
                  onChange={(e) => setCapType(e.target.value as 'initial' | 'additional')}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                >
                  <option value="initial">প্রারম্ভিক মূলধন (Initial)</option>
                  <option value="additional">অতিরিক্ত মূলধন (Additional)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">মালিকের নাম</label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">পরিমাণ (৳)</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={capAmount}
                  onChange={(e) => setCapAmount(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">জমা অ্যাকাউন্ট</label>
                <select
                  value={capAccount}
                  onChange={(e) => setCapAccount(e.target.value as AccountKey)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                >
                  {(['Cash', 'bKash', 'Nagad', 'Bank', 'Card'] as AccountKey[]).map((k) => (
                    <option key={k} value={k}>
                      {ACCOUNT_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block text-xs font-medium text-[#5B645E] mb-1">বিবরণ (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={capDesc}
                  onChange={(e) => setCapDesc(e.target.value)}
                  placeholder="যেমন: নতুন সরঞ্জাম কেনার জন্য বিনিয়োগ"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={savingCap}
                  className="w-full px-5 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold min-h-[44px] cursor-pointer"
                >
                  {savingCap ? 'সংরক্ষণ...' : 'মূলধন যোগ করুন'}
                </button>
              </div>
            </div>
          </form>

          <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#1E2421]">মূলধন বিনিয়োগের ইতিহাস</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
                  <tr>
                    <th className="py-2.5 pr-3">তারিখ</th>
                    <th className="py-2.5 px-3">ধরণ</th>
                    <th className="py-2.5 px-3">মালিক</th>
                    <th className="py-2.5 px-3">অ্যাকাউন্ট</th>
                    <th className="py-2.5 px-3">বিবরণ</th>
                    <th className="py-2.5 pl-3 text-right">পরিমাণ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4D8]">
                  {capitalTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#5B645E]">
                        কোনো মূলধন বিনিয়োগ রেকর্ড নেই
                      </td>
                    </tr>
                  ) : (
                    [...capitalTransactions]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((c) => (
                        <tr key={c.id}>
                          <td className="py-3 pr-3 font-mono-num">{formatDateDisplay(c.date)}</td>
                          <td className="py-3 px-3 text-xs font-medium">
                            {c.capitalType === 'initial' ? 'প্রারম্ভিক' : 'অতিরিক্ত'}
                          </td>
                          <td className="py-3 px-3">{c.ownerName}</td>
                          <td className="py-3 px-3 text-xs">{ACCOUNT_LABELS[c.paymentMethod]}</td>
                          <td className="py-3 px-3 text-xs text-[#5B645E]">{c.description || '-'}</td>
                          <td className="py-3 pl-3 text-right font-mono-num font-bold text-[#14452F]">
                            {formatBDT(c.amount)}
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={handleAddWithdrawal}
            className="bg-white border border-[#E6E0D4] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-3">
              <div className="flex items-center gap-2">
                <ArrowDownLeft className="w-5 h-5 text-[#D96B27]" />
                <h2 className="text-lg font-bold text-[#1E2421]">মালিকের উত্তোলন (Drawings)</h2>
              </div>
              <span className="text-xs text-[#5B645E]">উত্তোলন ইকুইটি কমায়, ব্যবসার নিট লাভ কমায় না</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">তারিখ</label>
                <input
                  type="date"
                  required
                  value={wdDate}
                  onChange={(e) => setWdDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">পরিমাণ (৳)</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">অ্যাকাউন্ট</label>
                <select
                  value={wdAccount}
                  onChange={(e) => setWdAccount(e.target.value as AccountKey)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                >
                  {(['Cash', 'bKash', 'Nagad', 'Bank', 'Card'] as AccountKey[]).map((k) => (
                    <option key={k} value={k}>
                      {ACCOUNT_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5B645E] mb-1">উত্তোলনের কারণ</label>
                <input
                  type="text"
                  required
                  value={wdReason}
                  onChange={(e) => setWdReason(e.target.value)}
                  placeholder="যেমন: ব্যক্তিগত প্রয়োজন"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingWd}
                className="px-6 py-2.5 rounded-xl bg-[#D96B27] text-white text-sm font-semibold min-h-[44px] cursor-pointer"
              >
                {savingWd ? 'সংরক্ষণ...' : 'উত্তোলন সংরক্ষণ করুন'}
              </button>
            </div>
          </form>

          <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#1E2421]">উত্তোলনের ইতিহাস</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
                  <tr>
                    <th className="py-2.5 pr-3">তারিখ</th>
                    <th className="py-2.5 px-3">অ্যাকাউন্ট</th>
                    <th className="py-2.5 px-3">কারণ</th>
                    <th className="py-2.5 pl-3 text-right">পরিমাণ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4D8]">
                  {ownerWithdrawals.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-[#5B645E]">
                        কোনো উত্তোলন রেকর্ড নেই
                      </td>
                    </tr>
                  ) : (
                    [...ownerWithdrawals]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((w) => (
                        <tr key={w.id}>
                          <td className="py-3 pr-3 font-mono-num">{formatDateDisplay(w.date)}</td>
                          <td className="py-3 px-3 text-xs">{ACCOUNT_LABELS[w.paymentMethod]}</td>
                          <td className="py-3 px-3">{w.reason}</td>
                          <td className="py-3 pl-3 text-right font-mono-num font-bold text-[#D96B27]">
                            {formatBDT(w.amount)}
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
    </div>
  );
};
