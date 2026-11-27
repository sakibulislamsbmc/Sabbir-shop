import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Search,
} from 'lucide-react';
import { useBusiness } from '../context/BusinessContext';
import { DatePreset } from '../types/accounting';
import {
  buildDailyOpeningClosingSeries,
  buildExpenseCategorySummary,
  buildProductSalesSummary,
  buildTrendSeries,
  computePeriodCashSummary,
  computeProfitAndLoss,
} from '../utils/accounting';
import {
  exportReportToPDF,
  exportToExcel,
  ExportSectionTable,
  ExportSummaryItem,
} from '../utils/exportUtils';
import {
  exportToCSV,
  formatBDT,
  formatDateDisplay,
  formatNumber,
  getPresetRange,
  isDateInRange,
  todayISO,
} from '../utils/formatters';

type ReportId =
  | 'pnl'
  | 'daily_opening_closing'
  | 'daily_sales'
  | 'monthly_sales'
  | 'product_sales'
  | 'daily_profit'
  | 'monthly_pnl'
  | 'expense'
  | 'inventory'
  | 'purchase'
  | 'capital'
  | 'cash_flow'
  | 'customer_due'
  | 'supplier_payable'
  | 'wastage'
  | 'cash_closing';

const REPORT_LIST: { id: ReportId; label: string }[] = [
  { id: 'pnl', label: 'আয়-ব্যয় ও লাভ-ক্ষতি (P&L)' },
  { id: 'daily_opening_closing', label: 'দৈনিক ওপেনিং ও ক্লোজিং (আয়-ব্যয়)' },
  { id: 'daily_sales', label: '১. দৈনিক বিক্রি রিপোর্ট' },
  { id: 'monthly_sales', label: '২. মাসিক বিক্রি রিপোর্ট' },
  { id: 'product_sales', label: '৩. পণ্যভিত্তিক বিক্রি' },
  { id: 'daily_profit', label: '৪. দৈনিক লাভ রিপোর্ট' },
  { id: 'monthly_pnl', label: '৫. মাসিক লাভ-ক্ষতি' },
  { id: 'expense', label: '৬. খরচ রিপোর্ট' },
  { id: 'inventory', label: '৭. ইনভেন্টরি রিপোর্ট' },
  { id: 'purchase', label: '৮. ক্রয় রিপোর্ট' },
  { id: 'capital', label: '৯. মূলধন রিপোর্ট' },
  { id: 'cash_flow', label: '১০. নগদ প্রবাহ (Cash Flow)' },
  { id: 'customer_due', label: '১১. গ্রাহক বাকি রিপোর্ট' },
  { id: 'supplier_payable', label: '১২. সরবরাহকারী দেনা' },
  { id: 'wastage', label: '১৩. স্টক অপচয় রিপোর্ট' },
  { id: 'cash_closing', label: '১৪. ক্যাশ ক্লোজিং রিপোর্ট' },
];

export const ReportsPage: React.FC = () => {
  const {
    business,
    products,
    ingredients,
    sales,
    saleItems,
    purchases,
    expenses,
    capitalTransactions,
    cashAccounts,
    cashTransactions,
    customers,
    suppliers,
    stockAdjustments,
    dailyClosings,
  } = useBusiness();

  const [reportId, setReportId] = useState<ReportId>('pnl');
  const [preset, setPreset] = useState<DatePreset>('thisMonth');
  const [customStart, setCustomStart] = useState(todayISO());
  const [customEnd, setCustomEnd] = useState(todayISO());
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [exportingPdf, setExportingPdf] = useState(false);
  const pageSize = 15;

  const { start, end } = useMemo(
    () => getPresetRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const dateRangeLabel = useMemo(
    () => (preset === 'all' ? 'সর্বমোট' : `${formatDateDisplay(start)} — ${formatDateDisplay(end)}`),
    [preset, start, end]
  );

  const pnl = useMemo(
    () => computeProfitAndLoss(sales, expenses, stockAdjustments, start, end),
    [sales, expenses, stockAdjustments, start, end]
  );

  const periodCash = useMemo(
    () =>
      computePeriodCashSummary({
        startDate: start,
        endDate: end,
        cashAccounts,
        cashTransactions,
        dailyClosings,
      }),
    [start, end, cashAccounts, cashTransactions, dailyClosings]
  );

  const dailyOpeningClosingRows = useMemo(
    () =>
      buildDailyOpeningClosingSeries({
        startDate: start,
        endDate: end,
        cashAccounts,
        cashTransactions,
        sales,
        expenses,
        stockAdjustments,
        dailyClosings,
      }),
    [start, end, cashAccounts, cashTransactions, sales, expenses, stockAdjustments, dailyClosings]
  );

  const productProfitRows = useMemo(
    () => buildProductSalesSummary(products, saleItems, start, end),
    [products, saleItems, start, end]
  );

  const expenseCategoryRows = useMemo(
    () => buildExpenseCategorySummary(expenses, start, end),
    [expenses, start, end]
  );

  const trendRows = useMemo(
    () => buildTrendSeries(sales, expenses, stockAdjustments, start, end),
    [sales, expenses, stockAdjustments, start, end]
  );

  // Build tabular dataset for the selected report
  const tableData = useMemo((): {
    headers: string[];
    rows: (string | number)[][];
  } => {
    switch (reportId) {
      case 'daily_opening_closing':
        return {
          headers: [
            'তারিখ',
            'ওপেনিং ব্যালেন্স',
            'মোট বিক্রি (আয়)',
            'নগদ প্রাপ্তি (+)',
            'পরিচালন ব্যয় (-)',
            'নগদ ব্যয় (-)',
            'নিট লাভ',
            'ক্লোজিং ব্যালেন্স',
          ],
          rows: dailyOpeningClosingRows.map((r) => [
            r.date,
            r.openingBalance,
            r.netSales,
            r.cashIn,
            r.operatingExpenses,
            r.cashOut,
            r.netProfit,
            r.closingBalance,
          ]),
        };

      case 'daily_sales':
        return {
          headers: ['তারিখ', 'ইনভয়েস', 'গ্রাহক', 'মাধ্যম', 'ছাড়', 'নিট বিক্রি', 'COGS', 'গ্রস লাভ'],
          rows: sales
            .filter((s) => s.status === 'completed' && isDateInRange(s.saleDate, start, end))
            .map((s) => [
              s.saleDate,
              s.invoiceNumber,
              s.customerName || 'নগদ',
              s.paymentMethod,
              s.discount,
              s.netTotal,
              s.totalCogs,
              s.grossProfit,
            ]),
        };

      case 'monthly_sales': {
        const mMap = new Map<string, { count: number; subtotal: number; discount: number; net: number }>();
        sales
          .filter((s) => s.status === 'completed' && isDateInRange(s.saleDate, start, end))
          .forEach((s) => {
            const ym = s.saleDate.slice(0, 7);
            const cur = mMap.get(ym) || { count: 0, subtotal: 0, discount: 0, net: 0 };
            cur.count += 1;
            cur.subtotal += s.subtotal;
            cur.discount += s.discount;
            cur.net += s.netTotal;
            mMap.set(ym, cur);
          });
        return {
          headers: ['মাস', 'ইনভয়েস সংখ্যা', 'মোট বিক্রি', 'ছাড়', 'নিট বিক্রি'],
          rows: Array.from(mMap.entries()).map(([ym, v]) => [
            ym,
            v.count,
            v.subtotal,
            v.discount,
            v.net,
          ]),
        };
      }

      case 'product_sales':
        return {
          headers: ['পণ্য', 'ইউনিট', 'বিক্রিত পরিমাণ', 'বিক্রয় রাজস্ব', 'COGS', 'গ্রস লাভ'],
          rows: productProfitRows.map((r) => [
            r.name,
            r.unit,
            r.quantitySold,
            r.revenue,
            r.cogs,
            r.profit,
          ]),
        };

      case 'daily_profit':
        return {
          headers: ['তারিখ', 'নিট বিক্রি', 'পরিচালন খরচ', 'নিট লাভ'],
          rows: trendRows.map((r) => [r.date, r.sales, r.expenses, r.profit]),
        };

      case 'monthly_pnl': {
        const months = new Set<string>();
        sales.forEach((s) => months.add(s.saleDate.slice(0, 7)));
        expenses.forEach((e) => months.add(e.expenseDate.slice(0, 7)));
        return {
          headers: ['মাস', 'নিট বিক্রি', 'COGS', 'গ্রস লাভ', 'পরিচালন খরচ', 'অপচয়', 'নিট লাভ'],
          rows: Array.from(months).map((ym) => {
            const mp = computeProfitAndLoss(sales, expenses, stockAdjustments, `${ym}-01`, `${ym}-31`);
            return [
              ym,
              mp.netSales,
              mp.costOfGoodsSold,
              mp.grossProfit,
              mp.operatingExpenses,
              mp.wastageCost,
              mp.netProfit,
            ];
          }),
        };
      }

      case 'expense':
        return {
          headers: ['তারিখ', 'খাত', 'বিবরণ', 'মাধ্যম', 'পরিমাণ'],
          rows: expenses
            .filter((e) => e.status === 'active' && isDateInRange(e.expenseDate, start, end))
            .map((e) => [e.expenseDate, e.category, e.description, e.paymentMethod, e.amount]),
        };

      case 'inventory':
        return {
          headers: ['উপাদান', 'ক্যাটাগরি', 'ইউনিট', 'বর্তমান স্টক', 'গড় দাম', 'মোট মূল্য'],
          rows: ingredients.map((i) => [
            i.name,
            i.category,
            i.unit,
            Number(i.currentStock.toFixed(2)),
            Number(i.averageCost.toFixed(2)),
            Number((Math.max(0, i.currentStock) * i.averageCost).toFixed(2)),
          ]),
        };

      case 'purchase':
        return {
          headers: ['তারিখ', 'ইনভয়েস', 'সরবরাহকারী', 'মাধ্যম', 'মোট বিল', 'পরিশোধিত', 'বাকি'],
          rows: purchases
            .filter((p) => p.status === 'completed' && isDateInRange(p.purchaseDate, start, end))
            .map((p) => [
              p.purchaseDate,
              p.invoiceNumber,
              p.supplierName,
              p.paymentMethod,
              p.totalAmount,
              p.paidAmount,
              p.dueAmount,
            ]),
        };

      case 'capital':
        return {
          headers: ['তারিখ', 'ধরণ', 'মালিক', 'অ্যাকাউন্ট', 'বিবরণ', 'পরিমাণ'],
          rows: capitalTransactions
            .filter((c) => isDateInRange(c.date, start, end))
            .map((c) => [
              c.date,
              c.capitalType,
              c.ownerName,
              c.paymentMethod,
              c.description || '-',
              c.amount,
            ]),
        };

      case 'cash_flow':
        return {
          headers: ['তারিখ', 'অ্যাকাউন্ট', 'ধরণ', 'দিক', 'বিবরণ', 'পরিমাণ'],
          rows: cashTransactions
            .filter((t) => isDateInRange(t.date, start, end))
            .map((t) => [t.date, t.accountKey, t.txType, t.direction, t.description, t.amount]),
        };

      case 'customer_due':
        return {
          headers: ['গ্রাহক', 'ফোন', 'মোট বিক্রি', 'পরিশোধিত', 'বাকি'],
          rows: customers.map((c) => [c.name, c.phone || '-', c.totalSale, c.paidAmount, c.dueAmount]),
        };

      case 'supplier_payable':
        return {
          headers: ['সরবরাহকারী', 'ফোন', 'মোট ক্রয়', 'পরিশোধিত', 'বকেয়া দেনা'],
          rows: suppliers.map((s) => [s.name, s.phone || '-', s.totalPurchase, s.paidAmount, s.dueAmount]),
        };

      case 'wastage':
        return {
          headers: ['তারিখ', 'উপাদান', 'ধরণ', 'পরিমাণ', 'ইউনিট', 'আর্থিক ক্ষতি', 'কারণ'],
          rows: stockAdjustments
            .filter((a) => isDateInRange(a.date, start, end))
            .map((a) => [
              a.date,
              a.ingredientName,
              a.adjustmentType,
              a.quantity,
              a.unit,
              a.costImpact,
              a.reason,
            ]),
        };

      case 'cash_closing':
        return {
          headers: ['তারিখ', 'ওপেনিং ব্যালেন্স', 'নগদ বিক্রি', 'অন্যান্য প্রাপ্তি', 'নগদ খরচ', 'প্রত্যাশিত ক্লোজিং', 'বাস্তব ক্লোজিং', 'পার্থক্য'],
          rows: dailyClosings
            .filter((d) => isDateInRange(d.date, start, end))
            .map((d) => [
              d.date,
              d.openingCash,
              d.cashSales,
              d.otherCashReceived,
              d.cashExpenses,
              d.expectedClosingCash,
              d.actualPhysicalCash,
              d.cashDifference,
            ]),
        };

      case 'pnl':
      default:
        return {
          headers: ['বিবরণ (আয়-ব্যয় ও লাভ-ক্ষতি)', 'পরিমাণ (৳)'],
          rows: [
            ['প্রারম্ভিক ব্যালেন্স (Period Opening Balance)', periodCash.periodOpeningBalance],
            ['মোট বিক্রয় রাজস্ব (Gross Sales Revenue)', pnl.grossSalesRevenue],
            ['বিক্রয় ছাড় (Sales Discounts)', -pnl.salesDiscounts],
            ['নিট বিক্রি / মোট আয় (Net Sales)', pnl.netSales],
            ['পণ্যের উৎপাদন খরচ (COGS)', -pnl.costOfGoodsSold],
            ['গ্রস লাভ (Gross Profit)', pnl.grossProfit],
            ['পরিচালন ব্যয় / খরচ (Operating Expenses)', -pnl.operatingExpenses],
            ['পরিচালন লাভ (Operating Profit)', pnl.operatingProfit],
            ['স্টক অপচয় / ক্ষতি (Wastage)', -pnl.wastageCost],
            ['নিট লাভ / লাভ-অংশ (Net Profit)', pnl.netProfit],
            ['সময়কালে মোট নগদ প্রাপ্তি (Cash In)', periodCash.totalCashIn],
            ['সময়কালে মোট নগদ ব্যয় (Cash Out)', periodCash.totalCashOut],
            ['সমাপনী ব্যালেন্স (Period Closing Balance)', periodCash.periodClosingBalance],
          ],
        };
    }
  }, [
    reportId,
    dailyOpeningClosingRows,
    sales,
    expenses,
    stockAdjustments,
    productProfitRows,
    trendRows,
    ingredients,
    purchases,
    capitalTransactions,
    cashTransactions,
    customers,
    suppliers,
    dailyClosings,
    pnl,
    periodCash,
    start,
    end,
  ]);

  const filteredSortedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? tableData.rows.filter((r) => r.some((cell) => String(cell).toLowerCase().includes(q)))
      : tableData.rows;

    if (reportId === 'pnl') {
      return filtered;
    }

    return [...filtered].sort((a, b) => {
      const av = String(a[0] ?? '');
      const bv = String(b[0] ?? '');
      return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [tableData.rows, search, sortAsc, reportId]);

  const totalPages = Math.max(1, Math.ceil(filteredSortedRows.length / pageSize));
  const pagedRows = filteredSortedRows.slice((page - 1) * pageSize, page * pageSize);

  const reportTitle = REPORT_LIST.find((r) => r.id === reportId)?.label || 'আর্থিক রিপোর্ট';

  const summaryForExport: ExportSummaryItem[] = useMemo(() => {
    if (reportId === 'pnl' || reportId === 'daily_opening_closing') {
      return [
        { label: 'প্রারম্ভিক ব্যালেন্স (Opening)', value: periodCash.periodOpeningBalance, isCurrency: true },
        { label: 'মোট আয় / নিট বিক্রি', value: pnl.netSales, isCurrency: true, highlight: 'green' },
        {
          label: 'মোট ব্যয় (COGS + খরচ + অপচয়)',
          value: pnl.costOfGoodsSold + pnl.operatingExpenses + pnl.wastageCost,
          isCurrency: true,
          highlight: 'orange',
        },
        {
          label: 'নিট লাভ / ক্ষতি (Net Profit)',
          value: pnl.netProfit,
          isCurrency: true,
          highlight: pnl.netProfit >= 0 ? 'green' : 'red',
        },
        { label: 'গ্রস লাভ (Gross Profit)', value: pnl.grossProfit, isCurrency: true },
        { label: 'সমাপনী ব্যালেন্স (Closing)', value: periodCash.periodClosingBalance, isCurrency: true, highlight: 'green' },
      ];
    }
    return [
      { label: 'মোট বিক্রি (নিট)', value: pnl.netSales, isCurrency: true, highlight: 'green' },
      { label: 'পরিচালন খরচ', value: pnl.operatingExpenses, isCurrency: true, highlight: 'orange' },
      { label: 'নিট লাভ', value: pnl.netProfit, isCurrency: true, highlight: pnl.netProfit >= 0 ? 'green' : 'red' },
    ];
  }, [reportId, periodCash, pnl]);

  const extraExportSections: ExportSectionTable[] = useMemo(() => {
    if (reportId !== 'pnl') return [];
    const sections: ExportSectionTable[] = [
      {
        title: 'পণ্যভিত্তিক লাভ বিবরণী',
        headers: ['পণ্য', 'ইউনিট', 'বিক্রিত', 'রাজস্ব (৳)', 'COGS (৳)', 'গ্রস লাভ (৳)'],
        rows: productProfitRows.map((p) => [p.name, p.unit, p.quantitySold, p.revenue, p.cogs, p.profit]),
      },
    ];
    if (expenseCategoryRows.length > 0) {
      sections.push({
        title: 'খাতভিত্তিক ব্যয়ের হিসাব',
        headers: ['খরচের খাত', 'মোট পরিমাণ (৳)'],
        rows: expenseCategoryRows.map((c) => [c.category, c.amount]),
      });
    }
    if (dailyOpeningClosingRows.length > 0) {
      sections.push({
        title: 'দৈনিক ওপেনিং ও ক্লোজিং ব্যালেন্স',
        headers: ['তারিখ', 'ওপেনিং ব্যালেন্স', 'বিক্রি (আয়)', 'খরচ (ব্যয়)', 'নিট লাভ', 'ক্লোজিং ব্যালেন্স'],
        rows: dailyOpeningClosingRows.map((d) => [
          formatDateDisplay(d.date),
          d.openingBalance,
          d.netSales,
          d.operatingExpenses,
          d.netProfit,
          d.closingBalance,
        ]),
      });
    }
    return sections;
  }, [reportId, productProfitRows, expenseCategoryRows, dailyOpeningClosingRows]);

  const handleExportCSV = () => {
    exportToCSV(`sabbir_shop_${reportId}_${todayISO()}`, tableData.headers, filteredSortedRows);
  };

  const handleExportExcel = () => {
    exportToExcel({
      filename: `sabbir_shop_${reportId}_${todayISO()}`,
      businessName: business?.name || 'Sabbir Shop: Healthy Bites',
      reportTitle,
      dateRangeLabel,
      summaryItems: summaryForExport,
      mainSheetName: reportTitle,
      headers: tableData.headers,
      rows: filteredSortedRows,
      extraSheets: extraExportSections,
    });
  };

  const handleExportPDF = async () => {
    setExportingPdf(true);
    try {
      await exportReportToPDF({
        filename: `sabbir_shop_${reportId}_${todayISO()}`,
        businessName: business?.name || 'Sabbir Shop: Healthy Bites',
        businessAddress: business?.address,
        businessPhone: business?.phone,
        reportTitle,
        dateRangeLabel,
        footerNote: business?.invoiceFooter,
        summaryItems: summaryForExport,
        headers: tableData.headers,
        rows: filteredSortedRows,
        extraSections: extraExportSections,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Report Selector */}
      <section className="bg-white border border-[#E6E0D4] rounded-2xl p-4 space-y-4 no-print">
        <div className="flex flex-wrap gap-1.5">
          {REPORT_LIST.map((r) => (
            <button
              key={r.id}
              onClick={() => {
                setReportId(r.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[36px] cursor-pointer ${
                reportId === r.id
                  ? 'bg-[#14452F] text-white'
                  : 'bg-[#FAF8F3] text-[#5B645E] hover:text-[#1E2421]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Date Filter & Actions */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-3 border-t border-[#EAE4D8]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'today', label: 'আজ' },
                { id: 'yesterday', label: 'গতকাল' },
                { id: 'last7', label: '৭ দিন' },
                { id: 'thisMonth', label: 'এই মাস' },
                { id: 'lastMonth', label: 'গত মাস' },
                { id: 'all', label: 'সব' },
                { id: 'custom', label: 'কাস্টম' },
              ] as { id: DatePreset; label: string }[]
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => setPreset(p.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  preset === p.id ? 'bg-[#D96B27] text-white' : 'bg-[#FAF8F3] text-[#5B645E]'
                }`}
              >
                {p.label}
              </button>
            ))}

            {preset === 'custom' && (
              <div className="flex items-center gap-1.5 ml-2">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-[#E6E0D4] text-xs"
                />
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-[#E6E0D4] text-xs"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#5B645E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="খুঁজুন..."
                className="pl-9 pr-3 py-1.5 rounded-xl border border-[#E6E0D4] text-xs bg-[#FAF8F3] min-h-[38px]"
              />
            </div>

            <button
              onClick={() => setSortAsc(!sortAsc)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E6E0D4] text-xs font-medium min-h-[38px] cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" /> সাজান
            </button>

            <button
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#14452F] text-[#14452F] text-xs font-semibold min-h-[38px] cursor-pointer hover:bg-emerald-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
            </button>

            <button
              onClick={handleExportPDF}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#14452F] text-white text-xs font-semibold min-h-[38px] cursor-pointer disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5" /> {exportingPdf ? 'PDF তৈরি হচ্ছে...' : 'PDF ডাউনলোড'}
            </button>

            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E6E0D4] text-[#5B645E] text-xs font-medium min-h-[38px] cursor-pointer hover:text-[#1E2421]"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>

            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D96B27] text-[#D96B27] text-xs font-semibold min-h-[38px] cursor-pointer hover:bg-orange-50"
            >
              <Printer className="w-3.5 h-3.5" /> প্রিন্ট
            </button>
          </div>
        </div>
      </section>

      {/* Main Print-Friendly Report Container */}
      <section className="bg-white border border-[#E6E0D4] rounded-2xl p-6 space-y-6 print-container">
        <div className="flex items-start justify-between border-b border-[#E6E0D4] pb-4">
          <div>
            <h2 className="text-xl font-extrabold text-[#14452F]">
              {business?.name || 'Sabbir Shop: Healthy Bites'}
            </h2>
            <p className="text-sm font-semibold text-[#1E2421] mt-0.5">{reportTitle}</p>
          </div>
          <div className="text-right text-xs text-[#5B645E]">
            <p>সময়কাল: {dateRangeLabel}</p>
            <p>প্রিন্ট তারিখ: {formatDateDisplay(todayISO())}</p>
          </div>
        </div>

        {/* Dedicated Comprehensive Income, Expense, Profit & Opening/Closing Statement View */}
        {reportId === 'pnl' ? (
          <div className="space-y-6">
            {/* Opening, Income, Expense, Profit & Closing Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-[#FAF8F3] border border-[#E6E0D4] rounded-xl p-3">
                <p className="text-[11px] text-[#5B645E]">প্রারম্ভিক ব্যালেন্স (Opening)</p>
                <p className="text-base font-bold font-mono-num text-[#1E2421] mt-1">
                  {formatBDT(periodCash.periodOpeningBalance)}
                </p>
              </div>
              <div className="bg-[#FAF8F3] border border-[#E6E0D4] rounded-xl p-3">
                <p className="text-[11px] text-[#5B645E]">মোট আয় (নিট বিক্রি)</p>
                <p className="text-base font-bold font-mono-num text-[#14452F] mt-1">
                  {formatBDT(pnl.netSales)}
                </p>
              </div>
              <div className="bg-[#FAF8F3] border border-[#E6E0D4] rounded-xl p-3">
                <p className="text-[11px] text-[#5B645E]">পণ্য খরচ (COGS)</p>
                <p className="text-base font-bold font-mono-num text-[#5B645E] mt-1">
                  {formatBDT(pnl.costOfGoodsSold)}
                </p>
              </div>
              <div className="bg-[#FAF8F3] border border-[#E6E0D4] rounded-xl p-3">
                <p className="text-[11px] text-[#5B645E]">পরিচালন ব্যয় ও অপচয়</p>
                <p className="text-base font-bold font-mono-num text-[#D96B27] mt-1">
                  {formatBDT(pnl.operatingExpenses + pnl.wastageCost)}
                </p>
              </div>
              <div
                className={`border rounded-xl p-3 ${
                  pnl.netProfit >= 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'
                }`}
              >
                <p className="text-[11px] text-[#5B645E]">নিট লাভ / ক্ষতি</p>
                <p
                  className={`text-base font-bold font-mono-num mt-1 ${
                    pnl.netProfit >= 0 ? 'text-[#14452F]' : 'text-red-700'
                  }`}
                >
                  {formatBDT(pnl.netProfit)}
                </p>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
                <p className="text-[11px] text-[#14452F] font-medium">সমাপনী ব্যালেন্স (Closing)</p>
                <p className="text-base font-bold font-mono-num text-[#14452F] mt-1">
                  {formatBDT(periodCash.periodClosingBalance)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* P&L Statement */}
              <div className="lg:col-span-7 space-y-2.5 text-sm">
                <h3 className="font-bold text-[#14452F] pb-1">বিস্তারিত আয়-ব্যয় ও লাভ-ক্ষতি বিবরণী</h3>
                <div className="flex justify-between py-2 border-b border-[#EAE4D8]">
                  <span>মোট বিক্রয় রাজস্ব (Total Sales Revenue)</span>
                  <span className="font-mono-num font-semibold">{formatBDT(pnl.grossSalesRevenue)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#EAE4D8] text-[#D96B27]">
                  <span>(-) বিক্রয় ছাড় (Sales Discounts)</span>
                  <span className="font-mono-num">-{formatBDT(pnl.salesDiscounts)}</span>
                </div>
                <div className="flex justify-between py-2.5 border-b border-[#14452F]/30 font-bold text-[#1E2421]">
                  <span>= নিট বিক্রি / মোট আয় (Net Sales)</span>
                  <span className="font-mono-num">{formatBDT(pnl.netSales)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#EAE4D8] text-[#5B645E]">
                  <span>(-) পণ্যের উৎপাদন খরচ (Cost of Goods Sold)</span>
                  <span className="font-mono-num">-{formatBDT(pnl.costOfGoodsSold)}</span>
                </div>
                <div className="flex justify-between py-2.5 border-b border-[#14452F]/30 font-bold text-[#14452F]">
                  <span>
                    = গ্রস লাভ (Gross Profit) — মার্জিন: {pnl.grossProfitMargin.toFixed(2)}%
                  </span>
                  <span className="font-mono-num">{formatBDT(pnl.grossProfit)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#EAE4D8] text-[#D96B27]">
                  <span>(-) পরিচালন খরচ (Operating Expenses)</span>
                  <span className="font-mono-num">-{formatBDT(pnl.operatingExpenses)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#EAE4D8] font-semibold">
                  <span>= পরিচালন লাভ (Operating Profit)</span>
                  <span className="font-mono-num">{formatBDT(pnl.operatingProfit)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-[#EAE4D8] text-[#5B645E]">
                  <span>(-) স্টক অপচয় ও ক্ষতি (Wastage &amp; Spoilage)</span>
                  <span className="font-mono-num">-{formatBDT(pnl.wastageCost)}</span>
                </div>
                <div
                  className={`flex justify-between py-3 rounded-xl px-4 font-extrabold text-base ${
                    pnl.netProfit >= 0 ? 'bg-emerald-50 text-[#14452F]' : 'bg-red-50 text-red-700'
                  }`}
                >
                  <span>
                    = নিট লাভ (Net Profit) — মার্জিন: {pnl.netProfitMargin.toFixed(2)}%
                  </span>
                  <span className="font-mono-num">{formatBDT(pnl.netProfit)}</span>
                </div>
              </div>

              {/* Cash Opening/Closing + Expense Breakdown */}
              <div className="lg:col-span-5 space-y-5">
                <div className="bg-[#FAF8F3] border border-[#E6E0D4] rounded-xl p-4 space-y-2.5 text-sm">
                  <h3 className="font-bold text-[#14452F]">ক্যাশ ও ব্যাংক ব্যালেন্স সারসংক্ষেপ</h3>
                  <div className="flex justify-between py-1.5 border-b border-[#EAE4D8]">
                    <span>শুরুতে প্রারম্ভিক ব্যালেন্স (Opening)</span>
                    <span className="font-mono-num font-semibold">{formatBDT(periodCash.periodOpeningBalance)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#EAE4D8] text-[#14452F]">
                    <span>(+) সময়কালে নগদ জমা / প্রাপ্তি</span>
                    <span className="font-mono-num font-semibold">+{formatBDT(periodCash.totalCashIn)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#EAE4D8] text-[#D96B27]">
                    <span>(-) সময়কালে নগদ খরচ / পরিশোধ</span>
                    <span className="font-mono-num font-semibold">-{formatBDT(periodCash.totalCashOut)}</span>
                  </div>
                  <div className="flex justify-between py-2 font-bold text-[#14452F]">
                    <span>= সময় শেষে ক্লোজিং ব্যালেন্স (Closing)</span>
                    <span className="font-mono-num">{formatBDT(periodCash.periodClosingBalance)}</span>
                  </div>
                </div>

                <div className="bg-[#FAF8F3] border border-[#E6E0D4] rounded-xl p-4 space-y-2 text-sm">
                  <h3 className="font-bold text-[#1E2421]">খাতভিত্তিক পরিচালন ব্যয়</h3>
                  {expenseCategoryRows.length === 0 ? (
                    <p className="text-xs text-[#5B645E] py-2">এই সময়কালে কোনো পরিচালন খরচ নেই</p>
                  ) : (
                    expenseCategoryRows.map((c) => (
                      <div key={c.category} className="flex justify-between py-1 border-b border-[#EAE4D8] text-xs">
                        <span>{c.category}</span>
                        <span className="font-mono-num font-semibold text-[#D96B27]">{formatBDT(c.amount)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E6E0D4] space-y-3">
              <h3 className="font-bold text-[#1E2421] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#14452F]" /> পণ্যভিত্তিক লাভ বিবরণী
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
                    <tr>
                      <th className="py-2 pr-3">পণ্য</th>
                      <th className="py-2 px-3 text-right">বিক্রিত</th>
                      <th className="py-2 px-3 text-right">রাজস্ব</th>
                      <th className="py-2 px-3 text-right">COGS</th>
                      <th className="py-2 pl-3 text-right">গ্রস লাভ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE4D8]">
                    {productProfitRows.map((p) => (
                      <tr key={p.productId}>
                        <td className="py-2.5 pr-3 font-medium">{p.name}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {formatNumber(p.quantitySold, 0)} {p.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{formatBDT(p.revenue)}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-[#5B645E]">
                          {formatBDT(p.cogs)}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono-num font-bold text-[#14452F]">
                          {formatBDT(p.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          /* Standard Tabular Report View for all reports */
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#E6E0D4] text-xs text-[#5B645E]">
                  <tr>
                    {tableData.headers.map((h) => (
                      <th key={h} className="py-2.5 px-3 first:pl-0 last:pr-0">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4D8]">
                  {pagedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={tableData.headers.length}
                        className="py-8 text-center text-[#5B645E]"
                      >
                        নির্বাচিত সময়সীমায় কোনো তথ্য পাওয়া যায়নি
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-[#FAF8F3]/60">
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`py-2.5 px-3 first:pl-0 last:pr-0 ${
                              typeof cell === 'number' ? 'font-mono-num font-medium' : ''
                            }`}
                          >
                            {typeof cell === 'number' ? formatNumber(cell) : cell}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-3 border-t border-[#EAE4D8] text-xs no-print">
                <span className="text-[#5B645E]">
                  পৃষ্ঠা {page} / {totalPages} (মোট {filteredSortedRows.length} টি সারি)
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="px-3 py-1.5 rounded-lg border border-[#E6E0D4] disabled:opacity-40 cursor-pointer"
                  >
                    পূর্ববর্তী
                  </button>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="px-3 py-1.5 rounded-lg border border-[#E6E0D4] disabled:opacity-40 cursor-pointer"
                  >
                    পরবর্তী
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
