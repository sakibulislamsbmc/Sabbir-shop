import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Calculator, Edit3, FileSpreadsheet, FileText, Wallet } from 'lucide-react';
import { useBusiness } from '../context/BusinessContext';
import { AccountKey, CashAccount } from '../types/accounting';
import { buildDailyOpeningClosingSeries, computeExpectedCashClosing } from '../utils/accounting';
import { ACCOUNT_LABELS, formatBDT, formatDateDisplay, offsetDateISO, todayISO } from '../utils/formatters';
import { exportReportToPDF, exportToExcel } from '../utils/exportUtils';
import {
  recordAccountTransfer,
  saveDailyClosing,
  updateAccountOpeningBalance,
} from '../firebase/businessService';

export const CashBankPage: React.FC = () => {
  const {
    business,
    sales,
    expenses,
    stockAdjustments,
    cashAccounts,
    cashTransactions,
    dailyClosings,
  } = useBusiness();

  // Transfer State
  const [trDate, setTrDate] = useState(todayISO());
  const [fromAcc, setFromAcc] = useState<AccountKey>('Cash');
  const [toAcc, setToAcc] = useState<AccountKey>('bKash');
  const [trAmount, setTrAmount] = useState('');
  const [trDesc, setTrDesc] = useState('');
  const [savingTr, setSavingTr] = useState(false);

  // Opening Balance inline edit
  const [editAcc, setEditAcc] = useState<CashAccount | null>(null);
  const [newOpening, setNewOpening] = useState('');

  // Daily Cash Opening & Closing State
  const [closingDate, setClosingDate] = useState(todayISO());
  const [openingCashInput, setOpeningCashInput] = useState('');
  const [actualPhysicalCash, setActualPhysicalCash] = useState('');
  const [closingNotes, setClosingNotes] = useState('');
  const [savingClosing, setSavingClosing] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [closingMsg, setClosingMsg] = useState<string | null>(null);

  const expectedClosing = useMemo(
    () =>
      computeExpectedCashClosing({
        date: closingDate,
        cashAccounts,
        cashTransactions,
        dailyClosings,
      }),
    [closingDate, cashAccounts, cashTransactions, dailyClosings]
  );

  const existingDayClosing = useMemo(
    () => dailyClosings.find((dc) => dc.date === closingDate),
    [dailyClosings, closingDate]
  );

  useEffect(() => {
    if (existingDayClosing) {
      setOpeningCashInput(String(existingDayClosing.openingCash));
      setActualPhysicalCash(String(existingDayClosing.actualPhysicalCash));
      setClosingNotes(existingDayClosing.notes || '');
    } else {
      setOpeningCashInput(String(Number(expectedClosing.openingCash.toFixed(2))));
      setActualPhysicalCash('');
      setClosingNotes('');
    }
    setClosingMsg(null);
  }, [closingDate, existingDayClosing, expectedClosing.openingCash]);

  const effectiveOpeningCash =
    openingCashInput === '' ? expectedClosing.openingCash : Number(openingCashInput) || 0;

  const computedExpectedClosing = Number(
    (
      effectiveOpeningCash +
      expectedClosing.cashSales +
      expectedClosing.otherCashReceived -
      expectedClosing.cashExpenses -
      expectedClosing.supplierCashPayments -
      expectedClosing.ownerCashWithdrawals
    ).toFixed(2)
  );

  const dailyBalanceRows = useMemo(
    () =>
      buildDailyOpeningClosingSeries({
        startDate: offsetDateISO(-29),
        endDate: todayISO(),
        cashAccounts,
        cashTransactions,
        sales,
        expenses,
        stockAdjustments,
        dailyClosings,
      }).sort((a, b) => b.date.localeCompare(a.date)),
    [cashAccounts, cashTransactions, sales, expenses, stockAdjustments, dailyClosings]
  );

  const totalAllAccounts = useMemo(
    () => cashAccounts.reduce((acc, a) => acc + a.currentBalance, 0),
    [cashAccounts]
  );

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !Number(trAmount) || fromAcc === toAcc) return;
    setSavingTr(true);
    try {
      await recordAccountTransfer({
        businessId: business.id,
        ownerId: business.ownerId,
        date: trDate,
        fromAccount: fromAcc,
        toAccount: toAcc,
        amount: Number(trAmount),
        description: trDesc || undefined,
      });
      setTrAmount('');
      setTrDesc('');
    } finally {
      setSavingTr(false);
    }
  };

  const handleSaveOpening = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAcc) return;
    await updateAccountOpeningBalance(editAcc, Number(newOpening) || 0);
    setEditAcc(null);
  };

  const handleSaveDailyClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    const actualVal =
      actualPhysicalCash === '' ? computedExpectedClosing : Number(actualPhysicalCash);
    setSavingClosing(true);
    setClosingMsg(null);
    try {
      await saveDailyClosing({
        businessId: business.id,
        ownerId: business.ownerId,
        date: closingDate,
        openingCash: effectiveOpeningCash,
        cashSales: expectedClosing.cashSales,
        otherCashReceived: expectedClosing.otherCashReceived,
        cashExpenses: expectedClosing.cashExpenses,
        supplierCashPayments: expectedClosing.supplierCashPayments,
        ownerCashWithdrawals: expectedClosing.ownerCashWithdrawals,
        expectedClosingCash: computedExpectedClosing,
        actualPhysicalCash: actualVal,
        notes: closingNotes || undefined,
      });
      setClosingMsg(`${formatDateDisplay(closingDate)} তারিখের ওপেনিং ও ক্লোজিং ব্যালেন্স সফলভাবে সংরক্ষণ করা হয়েছে।`);
    } finally {
      setSavingClosing(false);
    }
  };

  const handleExportDailyRegisterExcel = () => {
    const headers = [
      'তারিখ',
      'ওপেনিং ব্যালেন্স',
      'নগদ আয়/জমা',
      'নগদ ব্যয়/খরচ',
      'প্রত্যাশিত ক্লোজিং',
      'বাস্তব ক্লোজিং',
      'পার্থক্য',
      'দৈনিক নিট লাভ',
    ];
    const rows = dailyBalanceRows.map((r) => [
      r.date,
      r.openingBalance,
      r.cashIn,
      r.cashOut,
      r.expectedClosing,
      r.actualClosing ?? r.expectedClosing,
      r.difference ?? 0,
      r.netProfit,
    ]);
    exportToExcel({
      filename: `sabbir_shop_daily_opening_closing_${todayISO()}`,
      businessName: business?.name || 'Sabbir Shop: Healthy Bites',
      reportTitle: 'দৈনিক ওপেনিং ও ক্লোজিং ব্যালেন্স বিবরণী (শেষ ৩০ দিন)',
      dateRangeLabel: `${formatDateDisplay(offsetDateISO(-29))} — ${formatDateDisplay(todayISO())}`,
      mainSheetName: 'Daily Opening Closing',
      headers,
      rows,
    });
  };

  const handleExportDailyRegisterPDF = async () => {
    setExportingPdf(true);
    try {
      const headers = [
        'তারিখ',
        'ওপেনিং ব্যালেন্স',
        'নগদ আয়',
        'নগদ ব্যয়',
        'প্রত্যাশিত ক্লোজিং',
        'বাস্তব ক্লোজিং',
        'নিট লাভ',
      ];
      const rows = dailyBalanceRows.map((r) => [
        formatDateDisplay(r.date),
        r.openingBalance,
        r.cashIn,
        r.cashOut,
        r.expectedClosing,
        r.actualClosing ?? r.expectedClosing,
        r.netProfit,
      ]);
      await exportReportToPDF({
        filename: `sabbir_shop_daily_opening_closing_${todayISO()}`,
        businessName: business?.name || 'Sabbir Shop: Healthy Bites',
        businessAddress: business?.address,
        businessPhone: business?.phone,
        reportTitle: 'দৈনিক ওপেনিং ও ক্লোজিং ব্যালেন্স বিবরণী (শেষ ৩০ দিন)',
        dateRangeLabel: `${formatDateDisplay(offsetDateISO(-29))} — ${formatDateDisplay(todayISO())}`,
        footerNote: business?.invoiceFooter,
        summaryItems: [
          {
            label: 'আজকের ওপেনিং ব্যালেন্স',
            value: dailyBalanceRows[0]?.openingBalance || 0,
            isCurrency: true,
          },
          {
            label: 'আজকের ক্লোজিং ব্যালেন্স',
            value: dailyBalanceRows[0]?.closingBalance || 0,
            isCurrency: true,
            highlight: 'green',
          },
          {
            label: 'মোট সব অ্যাকাউন্ট ব্যালেন্স',
            value: totalAllAccounts,
            isCurrency: true,
            highlight: 'green',
          },
        ],
        headers,
        rows,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const physicalNum = Number(actualPhysicalCash || 0);
  const diffPreview = actualPhysicalCash === '' ? 0 : physicalNum - computedExpectedClosing;

  return (
    <div className="space-y-6">
      {/* 5 Account Balances */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#14452F] flex items-center gap-2">
            <Wallet className="w-5 h-5" /> অ্যাকাউন্ট ব্যালেন্স (মোট: {formatBDT(totalAllAccounts)})
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {(['Cash', 'bKash', 'Nagad', 'Bank', 'Card'] as AccountKey[]).map((key) => {
            const acc = cashAccounts.find((a) => a.accountKey === key);
            return (
              <div key={key} className="bg-white border border-[#E6E0D4] rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#5B645E]">{ACCOUNT_LABELS[key]}</span>
                  {acc && (
                    <button
                      onClick={() => {
                        setEditAcc(acc);
                        setNewOpening(String(acc.openingBalance));
                      }}
                      title="প্রারম্ভিক ব্যালেন্স পরিবর্তন"
                      className="p-1 rounded text-[#5B645E] hover:text-[#14452F] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-xl font-bold font-mono-num text-[#14452F]">
                  {formatBDT(acc?.currentBalance || 0)}
                </p>
                <p className="text-[11px] text-[#5B645E] font-mono-num">
                  প্রারম্ভিক: {formatBDT(acc?.openingBalance || 0)}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Edit Opening Balance Modal */}
      {editAcc && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveOpening}
            className="bg-white border border-[#E6E0D4] rounded-2xl max-w-sm w-full p-5 space-y-4"
          >
            <h3 className="font-bold text-[#14452F]">
              {ACCOUNT_LABELS[editAcc.accountKey]} — প্রারম্ভিক ব্যালেন্স
            </h3>
            <input
              type="number"
              step="0.01"
              value={newOpening}
              onChange={(e) => setNewOpening(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] font-mono-num bg-[#FAF8F3]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditAcc(null)}
                className="px-4 py-2 rounded-xl border border-[#E6E0D4] text-sm"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#14452F] text-white text-sm font-semibold cursor-pointer"
              >
                সংরক্ষণ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Account Transfer & Daily Cash Closing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Account Transfer */}
        <form
          onSubmit={handleTransfer}
          className="lg:col-span-5 bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-[#E6E0D4] pb-3">
            <ArrowLeftRight className="w-5 h-5 text-[#14452F]" />
            <div>
              <h3 className="font-bold text-[#1E2421]">অ্যাকাউন্ট ট্রান্সফার / ব্যাংক জমা</h3>
              <p className="text-xs text-[#5B645E]">ট্রান্সফারে ব্যবসার লাভ-ক্ষতিতে কোনো প্রভাব পড়ে না</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5B645E] mb-1">তারিখ</label>
              <input
                type="date"
                required
                value={trDate}
                onChange={(e) => setTrDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5B645E] mb-1">টাকা (৳)</label>
              <input
                type="number"
                required
                min="1"
                value={trAmount}
                onChange={(e) => setTrAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5B645E] mb-1">কোন অ্যাকাউন্ট থেকে</label>
              <select
                value={fromAcc}
                onChange={(e) => setFromAcc(e.target.value as AccountKey)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
              >
                {(['Cash', 'bKash', 'Nagad', 'Bank', 'Card'] as AccountKey[]).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5B645E] mb-1">কোন অ্যাকাউন্টে</label>
              <select
                value={toAcc}
                onChange={(e) => setToAcc(e.target.value as AccountKey)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
              >
                {(['Cash', 'bKash', 'Nagad', 'Bank', 'Card'] as AccountKey[]).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-[#5B645E] mb-1">বিবরণ</label>
              <input
                type="text"
                value={trDesc}
                onChange={(e) => setTrDesc(e.target.value)}
                placeholder="যেমন: ক্যাশ থেকে ব্যাংকে জমা"
                className="w-full px-3 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingTr || fromAcc === toAcc}
            className="w-full py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold min-h-[44px] cursor-pointer disabled:opacity-50"
          >
            {savingTr ? 'ট্রান্সফার হচ্ছে...' : 'ট্রান্সফার সম্পন্ন করুন'}
          </button>
        </form>

        {/* Daily Cash Opening & Closing Report */}
        <form
          onSubmit={handleSaveDailyClosing}
          className="lg:col-span-7 bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D4] pb-3">
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-[#D96B27]" />
              <div>
                <h3 className="font-bold text-[#14452F]">দৈনিক ওপেনিং ও ক্লোজিং ব্যালেন্স হিসাব</h3>
                <p className="text-[11px] text-[#5B645E]">প্রতিদিনের ওপেনিং ও ক্লোজিং ব্যালেন্স যুক্ত বা সংশোধন করুন</p>
              </div>
            </div>
            <input
              type="date"
              value={closingDate}
              onChange={(e) => setClosingDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#E6E0D4] text-xs bg-[#FAF8F3]"
            />
          </div>

          {closingMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              {closingMsg}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-[#FAF8F3] p-4 rounded-xl border border-[#E6E0D4]">
            <div>
              <label className="block text-[#5B645E] mb-1 font-medium">দিনের ওপেনিং ব্যালেন্স (৳)</label>
              <input
                type="number"
                step="0.01"
                required
                value={openingCashInput}
                onChange={(e) => setOpeningCashInput(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E0D4] bg-white font-mono-num font-bold text-sm text-[#1E2421]"
              />
            </div>
            <div>
              <span className="text-[#5B645E]">নগদ বিক্রি (+)</span>
              <p className="font-mono-num font-bold text-sm text-[#14452F] mt-1">
                {formatBDT(expectedClosing.cashSales)}
              </p>
            </div>
            <div>
              <span className="text-[#5B645E]">অন্যান্য নগদ প্রাপ্তি (+)</span>
              <p className="font-mono-num font-bold text-sm text-[#14452F] mt-1">
                {formatBDT(expectedClosing.otherCashReceived)}
              </p>
            </div>
            <div>
              <span className="text-[#5B645E]">নগদ খরচ (-)</span>
              <p className="font-mono-num font-bold text-sm text-[#D96B27] mt-1">
                {formatBDT(expectedClosing.cashExpenses)}
              </p>
            </div>
            <div>
              <span className="text-[#5B645E]">সরবরাহকারী পরিশোধ (-)</span>
              <p className="font-mono-num font-bold text-sm text-[#D96B27] mt-1">
                {formatBDT(expectedClosing.supplierCashPayments)}
              </p>
            </div>
            <div>
              <span className="text-[#5B645E]">মালিকের উত্তোলন (-)</span>
              <p className="font-mono-num font-bold text-sm text-[#D96B27] mt-1">
                {formatBDT(expectedClosing.ownerCashWithdrawals)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <span className="block text-xs text-[#5B645E] mb-1">প্রত্যাশিত ক্লোজিং ব্যালেন্স</span>
              <div className="px-3.5 py-2.5 rounded-xl bg-[#FAF8F3] border border-[#E6E0D4] font-mono-num font-bold text-[#14452F] min-h-[44px] flex items-center justify-between">
                <span>{formatBDT(computedExpectedClosing)}</span>
                <button
                  type="button"
                  onClick={() => setActualPhysicalCash(String(computedExpectedClosing))}
                  className="text-[11px] text-[#D96B27] hover:underline font-medium cursor-pointer"
                >
                  বসাও
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5B645E] mb-1">
                বাস্তব ক্লোজিং ব্যালেন্স (৳)
              </label>
              <input
                type="number"
                required
                step="0.01"
                value={actualPhysicalCash}
                onChange={(e) => setActualPhysicalCash(e.target.value)}
                placeholder="হাতে গণনা করা ক্লোজিং টাকা"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-white font-mono-num min-h-[44px]"
              />
            </div>
            <div>
              <span className="block text-xs text-[#5B645E] mb-1">ক্যাশ পার্থক্য (Difference)</span>
              <div
                className={`px-3.5 py-2.5 rounded-xl border font-mono-num font-bold min-h-[44px] flex items-center ${
                  diffPreview === 0
                    ? 'bg-emerald-50 border-emerald-200 text-[#14452F]'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {formatBDT(diffPreview)}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
              placeholder="মন্তব্য বা পার্থক্যের কারণ লিখুন..."
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E6E0D4] text-sm bg-[#FAF8F3] min-h-[44px]"
            />
            <button
              type="submit"
              disabled={savingClosing}
              className="px-5 py-2.5 rounded-xl bg-[#14452F] text-white text-sm font-semibold min-h-[44px] cursor-pointer disabled:opacity-60"
            >
              {savingClosing ? 'সংরক্ষণ...' : existingDayClosing ? 'আপডেট করুন' : 'ওপেনিং ও ক্লোজিং সংরক্ষণ'}
            </button>
          </div>
        </form>
      </div>

      {/* Daily Opening & Closing Balance History Table */}
      <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#14452F]">প্রত্যেকদিনের ওপেনিং ও ক্লোজিং ব্যালেন্স তালিকা</h3>
            <p className="text-xs text-[#5B645E]">কোনো দিনের হিসাব পরিবর্তন করতে চাইলে &ldquo;সম্পাদনা&rdquo; বাটনে ক্লিক করুন</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportDailyRegisterExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#14452F] text-[#14452F] text-xs font-semibold min-h-[38px] cursor-pointer hover:bg-emerald-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleExportDailyRegisterPDF}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#14452F] text-white text-xs font-semibold min-h-[38px] cursor-pointer disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5" /> {exportingPdf ? 'তৈরি হচ্ছে...' : 'PDF ডাউনলোড'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
              <tr>
                <th className="py-2.5 pr-3">তারিখ</th>
                <th className="py-2.5 px-3 text-right">ওপেনিং ব্যালেন্স</th>
                <th className="py-2.5 px-3 text-right">নগদ আয় (+)</th>
                <th className="py-2.5 px-3 text-right">নগদ ব্যয় (-)</th>
                <th className="py-2.5 px-3 text-right">প্রত্যাশিত ক্লোজিং</th>
                <th className="py-2.5 px-3 text-right">বাস্তব ক্লোজিং</th>
                <th className="py-2.5 px-3 text-right">নিট লাভ</th>
                <th className="py-2.5 pl-3 text-right">কার্যক্রম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE4D8]">
              {dailyBalanceRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#5B645E]">
                    কোনো দৈনিক হিসাব নেই
                  </td>
                </tr>
              ) : (
                dailyBalanceRows.map((row) => (
                  <tr key={row.date} className="hover:bg-[#FAF8F3]/60">
                    <td className="py-2.5 pr-3 font-mono-num">
                      <span className="font-medium">{formatDateDisplay(row.date)}</span>
                      {row.isSaved && (
                        <span className="ml-2 inline-block px-1.5 py-0.5 text-[10px] rounded bg-emerald-50 text-[#14452F] font-semibold">
                          সংরক্ষিত
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{formatBDT(row.openingBalance)}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-[#14452F]">+{formatBDT(row.cashIn)}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-[#D96B27]">-{formatBDT(row.cashOut)}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{formatBDT(row.expectedClosing)}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-bold text-[#14452F]">
                      {row.actualClosing !== null ? formatBDT(row.actualClosing) : '—'}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono-num font-semibold ${
                        row.netProfit >= 0 ? 'text-[#14452F]' : 'text-red-700'
                      }`}
                    >
                      {formatBDT(row.netProfit)}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => setClosingDate(row.date)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E6E0D4] text-xs font-medium text-[#14452F] hover:bg-[#FAF8F3] cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" /> {row.isSaved ? 'সম্পাদনা' : 'সেট করুন'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Cash Flow Ledger */}
      <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-[#1E2421]">নগদ ও ব্যাংক লেনদেনের খাতা</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
              <tr>
                <th className="py-2.5 pr-3">তারিখ</th>
                <th className="py-2.5 px-3">অ্যাকাউন্ট</th>
                <th className="py-2.5 px-3">বিবরণ</th>
                <th className="py-2.5 px-3">ধরণ</th>
                <th className="py-2.5 pl-3 text-right">পরিমাণ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE4D8]">
              {cashTransactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#5B645E]">
                    কোনো ক্যাশ লেনদেন নেই
                  </td>
                </tr>
              ) : (
                [...cashTransactions]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .slice(0, 50)
                  .map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 pr-3 font-mono-num">{formatDateDisplay(tx.date)}</td>
                      <td className="py-2.5 px-3 text-xs font-medium">
                        {tx.accountKey}
                        {tx.toAccountKey ? ` → ${tx.toAccountKey}` : ''}
                      </td>
                      <td className="py-2.5 px-3">{tx.description}</td>
                      <td className="py-2.5 px-3 text-xs text-[#5B645E]">{tx.txType}</td>
                      <td
                        className={`py-2.5 pl-3 text-right font-mono-num font-bold ${
                          tx.direction === 'in'
                            ? 'text-[#14452F]'
                            : tx.direction === 'out'
                            ? 'text-[#D96B27]'
                            : 'text-[#1E2421]'
                        }`}
                      >
                        {tx.direction === 'in' ? '+' : tx.direction === 'out' ? '-' : ''}
                        {formatBDT(tx.amount)}
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
