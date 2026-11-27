import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  ChefHat,
  Landmark,
  Package,
  Plus,
  Receipt,
  ShoppingBag,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useBusiness } from '../context/BusinessContext';
import { DatePreset, NavSection } from '../types/accounting';
import {
  buildExpenseCategorySummary,
  buildProductSalesSummary,
  buildTrendSeries,
  computeDashboardMetrics,
} from '../utils/accounting';
import {
  formatBDT,
  formatDateDisplay,
  formatNumber,
  getPresetRange,
  PAYMENT_METHOD_LABELS,
  todayISO,
} from '../utils/formatters';
import { loadOptionalDemoData } from '../firebase/businessService';

interface DashboardPageProps {
  onNavigate: (sec: NavSection) => void;
}

const CHART_COLORS = ['#14452F', '#D96B27', '#2D6A4F', '#E99658', '#40916C', '#6C757D'];

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const {
    business,
    products,
    ingredients,
    recipes,
    recipeItems,
    sales,
    saleItems,
    expenses,
    capitalTransactions,
    ownerWithdrawals,
    cashAccounts,
    cashTransactions,
    customers,
    suppliers,
    stockAdjustments,
    dailyClosings,
  } = useBusiness();

  const [preset, setPreset] = useState<DatePreset>('thisMonth');
  const [customStart, setCustomStart] = useState(todayISO());
  const [customEnd, setCustomEnd] = useState(todayISO());
  const [loadingDemo, setLoadingDemo] = useState(false);

  const { start, end } = useMemo(
    () => getPresetRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const metrics = useMemo(
    () =>
      computeDashboardMetrics({
        sales,
        saleItems,
        expenses,
        ingredients,
        capitalTransactions,
        ownerWithdrawals,
        cashAccounts,
        cashTransactions,
        customers,
        suppliers,
        stockAdjustments,
        dailyClosings,
        startDate: start,
        endDate: end,
      }),
    [
      sales,
      saleItems,
      expenses,
      ingredients,
      capitalTransactions,
      ownerWithdrawals,
      cashAccounts,
      cashTransactions,
      customers,
      suppliers,
      stockAdjustments,
      dailyClosings,
      start,
      end,
    ]
  );

  const trendData = useMemo(
    () => buildTrendSeries(sales, expenses, stockAdjustments, start, end),
    [sales, expenses, stockAdjustments, start, end]
  );

  const productSalesData = useMemo(
    () => buildProductSalesSummary(products, saleItems, start, end),
    [products, saleItems, start, end]
  );

  const expenseCatData = useMemo(
    () => buildExpenseCategorySummary(expenses, start, end),
    [expenses, start, end]
  );

  const lowStockIngredients = useMemo(
    () => ingredients.filter((i) => i.currentStock <= i.minStockLevel),
    [ingredients]
  );

  const pendingCustomers = useMemo(
    () => customers.filter((c) => c.dueAmount > 0).sort((a, b) => b.dueAmount - a.dueAmount),
    [customers]
  );

  const pendingSuppliers = useMemo(
    () => suppliers.filter((s) => s.dueAmount > 0).sort((a, b) => b.dueAmount - a.dueAmount),
    [suppliers]
  );

  const recentCashTxs = useMemo(
    () => [...cashTransactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7),
    [cashTransactions]
  );

  const isFreshAccount =
    sales.length === 0 && capitalTransactions.length === 0 && expenses.length === 0;

  const handleLoadDemo = async () => {
    if (!business) return;
    setLoadingDemo(true);
    try {
      await loadOptionalDemoData({
        business,
        products,
        ingredients,
        recipes,
        recipeItems,
      });
    } finally {
      setLoadingDemo(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Optional Demo Banner for brand new empty accounts */}
      {isFreshAccount && (
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#14452F]">
              স্বাগতম, {business?.ownerName || 'মালিক'}! আপনার ব্যবসার হিসাব শুরু করুন
            </h2>
            <p className="text-sm text-[#5B645E]">
              মূলধন যোগ করে অথবা প্রথম বিক্রি এন্ট্রি করে শুরু করুন। চাইলে নমুনা ডেটা লোড করেও চার্ট ও রিপোর্ট দেখতে পারেন।
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={handleLoadDemo}
              disabled={loadingDemo}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#D96B27] text-[#D96B27] text-sm font-semibold hover:bg-orange-50 transition-colors min-h-[44px] cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              {loadingDemo ? 'লোড হচ্ছে...' : 'নমুনা ডেটা লোড করুন'}
            </button>
          </div>
        </div>
      )}

      {/* Quick Actions Bar */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'বিক্রি যোগ', icon: ShoppingBag, target: 'sales' as NavSection, accent: true },
          { label: 'খরচ যোগ', icon: Receipt, target: 'expenses' as NavSection },
          { label: 'ক্রয় যোগ', icon: Package, target: 'inventory' as NavSection },
          { label: 'মূলধন যোগ', icon: Landmark, target: 'capital' as NavSection },
          { label: 'পেমেন্ট গ্রহণ', icon: Users, target: 'dues' as NavSection },
          { label: 'দিন শেষের হিসাব', icon: Wallet, target: 'cash' as NavSection },
        ].map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              onClick={() => onNavigate(action.target)}
              className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-sm font-semibold transition-colors min-h-[46px] cursor-pointer ${
                action.accent
                  ? 'bg-[#14452F] text-white border-[#14452F] hover:bg-[#0f3624]'
                  : 'bg-white text-[#1E2421] border-[#E6E0D4] hover:border-[#14452F] hover:text-[#14452F]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{action.label}</span>
            </button>
          );
        })}
      </section>

      {/* Today's Live Snapshot Strip */}
      <section className="bg-white border border-[#E6E0D4] rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E6E0D4]">
          <div>
            <h2 className="text-base font-bold text-[#14452F]">আজকের সারসংক্ষেপ</h2>
            <p className="text-xs text-[#5B645E]">তারিখ: {formatDateDisplay(todayISO())}</p>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => onNavigate('cash')}
              className="text-xs font-semibold text-[#14452F] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              ওপেনিং ও ক্লোজিং হিসাব <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onNavigate('sales')}
              className="text-xs font-semibold text-[#D96B27] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              দৈনিক বিক্রি <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
          <div className="bg-[#FAF8F3] rounded-xl p-3 border border-[#EAE4D8]">
            <p className="text-xs text-[#5B645E]">আজকের ওপেনিং ব্যালেন্স</p>
            <p className="text-lg sm:text-xl font-bold font-mono-num text-[#1E2421] mt-1">
              {formatBDT(metrics.todayOpeningCash)}
            </p>
          </div>
          <div className="bg-[#FAF8F3] rounded-xl p-3 border border-[#EAE4D8]">
            <p className="text-xs text-[#5B645E]">আজকের বিক্রি (আয়)</p>
            <p className="text-lg sm:text-xl font-bold font-mono-num text-[#14452F] mt-1">
              {formatBDT(metrics.todaySales)}
            </p>
          </div>
          <div className="bg-[#FAF8F3] rounded-xl p-3 border border-[#EAE4D8]">
            <p className="text-xs text-[#5B645E]">বিক্রিত পণ্য</p>
            <p className="text-lg sm:text-xl font-bold font-mono-num text-[#1E2421] mt-1">
              {formatNumber(metrics.todayProductsSold, 0)} টি
            </p>
          </div>
          <div className="bg-[#FAF8F3] rounded-xl p-3 border border-[#EAE4D8]">
            <p className="text-xs text-[#5B645E]">আজকের খরচ (ব্যয়)</p>
            <p className="text-lg sm:text-xl font-bold font-mono-num text-[#D96B27] mt-1">
              {formatBDT(metrics.todayExpenses)}
            </p>
          </div>
          <div className="bg-[#FAF8F3] rounded-xl p-3 border border-[#EAE4D8]">
            <p className="text-xs text-[#5B645E]">আজকের গ্রস লাভ</p>
            <p className="text-lg sm:text-xl font-bold font-mono-num text-[#1E2421] mt-1">
              {formatBDT(metrics.todayGrossProfit)}
            </p>
          </div>
          <div className="bg-[#FAF8F3] rounded-xl p-3 border border-[#EAE4D8]">
            <p className="text-xs text-[#5B645E]">আজকের নিট লাভ</p>
            <p
              className={`text-lg sm:text-xl font-bold font-mono-num mt-1 ${
                metrics.todayNetProfit >= 0 ? 'text-[#14452F]' : 'text-red-700'
              }`}
            >
              {formatBDT(metrics.todayNetProfit)}
            </p>
          </div>
          <div className="bg-[#FAF8F3] rounded-xl p-3 border border-[#EAE4D8]">
            <p className="text-xs text-[#5B645E]">হাতে নগদ টাকা</p>
            <p className="text-lg sm:text-xl font-bold font-mono-num text-[#14452F] mt-1">
              {formatBDT(metrics.todayCashBalance)}
            </p>
          </div>
          <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-200">
            <p className="text-xs text-[#14452F] font-medium">আজকের ক্লোজিং ব্যালেন্স</p>
            <p className="text-lg sm:text-xl font-bold font-mono-num text-[#14452F] mt-1">
              {formatBDT(metrics.todayClosingCash)}
            </p>
          </div>
        </div>
      </section>

      {/* Date Filter Bar for Financial Summary & Charts */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#E6E0D4] rounded-2xl p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1E2421]">
          <Calendar className="w-4 h-4 text-[#14452F]" />
          <span>সময়সীমা ফিল্টার:</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'today', label: 'আজ' },
              { id: 'yesterday', label: 'গতকাল' },
              { id: 'last7', label: 'শেষ ৭ দিন' },
              { id: 'thisMonth', label: 'এই মাস' },
              { id: 'lastMonth', label: 'গত মাস' },
              { id: 'all', label: 'সব সময়' },
              { id: 'custom', label: 'কাস্টম' },
            ] as { id: DatePreset; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setPreset(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap min-h-[36px] cursor-pointer ${
                preset === item.id
                  ? 'bg-[#14452F] text-white'
                  : 'bg-[#FAF8F3] text-[#5B645E] hover:text-[#1E2421]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[#E6E0D4] text-xs bg-[#FAF8F3]"
            />
            <span className="text-xs text-[#5B645E]">থেকে</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[#E6E0D4] text-xs bg-[#FAF8F3]"
            />
          </div>
        )}
      </section>

      {/* 12 Comprehensive Financial Summary Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
        {[
          { label: 'মোট মূলধন', value: formatBDT(metrics.totalCapital), sub: 'মালিকের মোট বিনিয়োগ' },
          { label: 'মোট বিক্রয় (নিট)', value: formatBDT(metrics.periodNetSales), sub: `ছাড়: ${formatBDT(metrics.periodDiscounts)}`, highlight: 'green' },
          { label: 'পণ্যের খরচ (COGS)', value: formatBDT(metrics.periodCogs), sub: 'বিক্রিত পণ্যের উপাদান খরচ' },
          { label: 'মোট পরিচালন খরচ', value: formatBDT(metrics.periodOperatingExpenses), sub: 'দৈনন্দিন দোকান খরচ', highlight: 'orange' },
          { label: 'গ্রস লাভ (Gross Profit)', value: formatBDT(metrics.periodGrossProfit), sub: 'নিট বিক্রি - COGS' },
          {
            label: 'নিট লাভ (Net Profit)',
            value: formatBDT(metrics.periodNetProfit),
            sub: 'গ্রস লাভ - পরিচালন খরচ - অপচয়',
            highlight: metrics.periodNetProfit >= 0 ? 'green' : 'red',
          },
          { label: 'মোট নগদ প্রাপ্তি', value: formatBDT(metrics.periodCashReceived), sub: 'বিক্রি ও বাকি আদায়' },
          { label: 'হাতে নগদ টাকা', value: formatBDT(metrics.totalCashInHand), sub: 'ক্যাশ ড্রয়ার ব্যালেন্স' },
          { label: 'ব্যাংক / মোবাইল ব্যাংকিং', value: formatBDT(metrics.totalBankAndMobile), sub: 'bKash, Nagad, Bank, Card' },
          { label: 'স্টক ইনভেন্টরি মূল্য', value: formatBDT(metrics.totalInventoryValue), sub: `${ingredients.length} টি উপাদান` },
          { label: 'বাকি টাকা (গ্রাহক পাওনা)', value: formatBDT(metrics.totalAccountsReceivable), sub: `${pendingCustomers.length} জন গ্রাহক` },
          { label: 'সরবরাহকারীর দেনা', value: formatBDT(metrics.totalAccountsPayable), sub: `${pendingSuppliers.length} জন সরবরাহকারী` },
        ].map((card) => (
          <div key={card.label} className="bg-white border border-[#E6E0D4] rounded-2xl p-4 space-y-1">
            <p className="text-xs font-medium text-[#5B645E]">{card.label}</p>
            <p
              className={`text-xl sm:text-2xl font-bold font-mono-num ${
                card.highlight === 'green'
                  ? 'text-[#14452F]'
                  : card.highlight === 'orange'
                  ? 'text-[#D96B27]'
                  : card.highlight === 'red'
                  ? 'text-red-700'
                  : 'text-[#1E2421]'
              }`}
            >
              {card.value}
            </p>
            <p className="text-[11px] text-[#5B645E] truncate">{card.sub}</p>
          </div>
        ))}
      </section>

      {/* Charts Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sales Trend Chart */}
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#1E2421]">বিক্রয় প্রবণতা (Sales Trend)</h3>
            <span className="text-xs text-[#5B645E]">টাকা (৳)</span>
          </div>
          <div className="h-64 min-w-0">
            {trendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-[#5B645E]">
                নির্বাচিত সময়ে কোনো বিক্রয় ডেটা নেই
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <defs>
                    <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#14452F" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#14452F" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE4D8" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5B645E' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#5B645E' }} />
                  <Tooltip formatter={(v) => formatBDT(Number(v ?? 0))} />
                  <Area
                    type="monotone"
                    dataKey="sales"
                    name="বিক্রি"
                    stroke="#14452F"
                    strokeWidth={2}
                    fill="url(#salesGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Profit Trend Chart */}
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#1E2421]">লাভ ও খরচের তুলনা (Profit Trend)</h3>
            <span className="text-xs text-[#5B645E]">নিট লাভ বনাম খরচ</span>
          </div>
          <div className="h-64 min-w-0">
            {trendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-[#5B645E]">
                নির্বাচিত সময়ে কোনো লাভ-ক্ষতি ডেটা নেই
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE4D8" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5B645E' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#5B645E' }} />
                  <Tooltip formatter={(v) => formatBDT(Number(v ?? 0))} />
                  <Bar dataKey="profit" name="নিট লাভ" fill="#14452F" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="পরিচালন খরচ" fill="#D96B27" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Product-wise Sales Chart */}
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#1E2421]">পণ্যভিত্তিক বিক্রি ও লাভ</h3>
            <button
              onClick={() => onNavigate('recipes')}
              className="text-xs font-medium text-[#14452F] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <ChefHat className="w-3.5 h-3.5" /> রেসিপি কস্টিং
            </button>
          </div>
          <div className="h-64 min-w-0">
            {productSalesData.every((p) => p.revenue === 0) ? (
              <div className="h-full flex items-center justify-center text-sm text-[#5B645E]">
                এখনো কোনো পণ্য বিক্রি হয়নি
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={productSalesData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE4D8" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#5B645E' }} />
                  <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 11, fill: '#1E2421' }} />
                  <Tooltip formatter={(v) => formatBDT(Number(v ?? 0))} />
                  <Bar dataKey="revenue" name="বিক্রয় রাজস্ব" fill="#14452F" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="profit" name="গ্রস লাভ" fill="#D96B27" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Expense Category Chart */}
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#1E2421]">খাতভিত্তিক খরচ</h3>
            <button
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-[#D96B27] hover:underline cursor-pointer"
            >
              সব খরচ দেখুন
            </button>
          </div>
          <div className="h-64 min-w-0">
            {expenseCatData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-[#5B645E]">
                নির্বাচিত সময়ে কোনো পরিচালন খরচ নেই
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expenseCatData}
                    dataKey="amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {expenseCatData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatBDT(Number(v ?? 0))} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      {/* Operational Lists: Recent Transactions, Low Stock, Customer Dues, Supplier Payables */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Cash Transactions */}
        <div className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#1E2421]">সাম্প্রতিক আর্থিক লেনদেন</h3>
            <button
              onClick={() => onNavigate('cash')}
              className="text-xs font-medium text-[#14452F] hover:underline cursor-pointer"
            >
              ক্যাশ লেজার
            </button>
          </div>
          {recentCashTxs.length === 0 ? (
            <p className="text-sm text-[#5B645E] py-6 text-center">কোনো লেনদেন রেকর্ড করা হয়নি</p>
          ) : (
            <div className="divide-y divide-[#EAE4D8]">
              {recentCashTxs.map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1E2421] truncate">{tx.description}</p>
                    <p className="text-xs text-[#5B645E]">
                      {formatDateDisplay(tx.date)} · {PAYMENT_METHOD_LABELS[tx.accountKey] || tx.accountKey}
                    </p>
                  </div>
                  <span
                    className={`font-mono-num text-sm font-semibold shrink-0 ${
                      tx.direction === 'in'
                        ? 'text-[#14452F]'
                        : tx.direction === 'out'
                        ? 'text-[#D96B27]'
                        : 'text-[#1E2421]'
                    }`}
                  >
                    {tx.direction === 'in' ? '+' : tx.direction === 'out' ? '-' : ''}
                    {formatBDT(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low Stock & Pending Dues */}
        <div className="space-y-6">
          <div className="bg-white border border-[#E6E0D4] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#1E2421] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#D96B27]" />
                কম স্টক সতর্কতা ({lowStockIngredients.length})
              </h3>
              <button
                onClick={() => onNavigate('inventory')}
                className="text-xs font-medium text-[#14452F] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> ক্রয় করুন
              </button>
            </div>
            {lowStockIngredients.length === 0 ? (
              <p className="text-sm text-[#5B645E]">সব কাঁচামালের স্টক পর্যাপ্ত রয়েছে।</p>
            ) : (
              <div className="divide-y divide-[#EAE4D8]">
                {lowStockIngredients.slice(0, 5).map((ing) => (
                  <div key={ing.id} className="py-2 flex items-center justify-between text-sm">
                    <span className="font-medium text-[#1E2421]">{ing.name}</span>
                    <span className="font-mono-num text-xs text-red-700 font-semibold">
                      বর্তমান: {formatNumber(ing.currentStock)} {ing.unit} (সর্বনিম্ন: {ing.minStockLevel})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#1E2421]">গ্রাহকের বাকি</h4>
                <button
                  onClick={() => onNavigate('dues')}
                  className="text-xs text-[#14452F] hover:underline cursor-pointer"
                >
                  আদায় করুন
                </button>
              </div>
              {pendingCustomers.length === 0 ? (
                <p className="text-xs text-[#5B645E] py-2">কোনো বাকি পাওনা নেই</p>
              ) : (
                pendingCustomers.slice(0, 3).map((c) => (
                  <div key={c.id} className="flex justify-between text-xs py-1 border-b border-[#FAF8F3]">
                    <span className="truncate">{c.name}</span>
                    <span className="font-mono-num font-semibold text-[#D96B27]">{formatBDT(c.dueAmount)}</span>
                  </div>
                ))
              )}
            </div>

            <div className="bg-white border border-[#E6E0D4] rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#1E2421]">সরবরাহকারীর দেনা</h4>
                <button
                  onClick={() => onNavigate('dues')}
                  className="text-xs text-[#14452F] hover:underline cursor-pointer"
                >
                  পরিশোধ
                </button>
              </div>
              {pendingSuppliers.length === 0 ? (
                <p className="text-xs text-[#5B645E] py-2">কোনো বকেয়া দেনা নেই</p>
              ) : (
                pendingSuppliers.slice(0, 3).map((s) => (
                  <div key={s.id} className="flex justify-between text-xs py-1 border-b border-[#FAF8F3]">
                    <span className="truncate">{s.name}</span>
                    <span className="font-mono-num font-semibold text-red-700">{formatBDT(s.dueAmount)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
