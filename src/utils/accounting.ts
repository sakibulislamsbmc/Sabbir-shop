import {
  CapitalTransaction,
  CashAccount,
  CashTransaction,
  Customer,
  DailyClosing,
  Expense,
  Ingredient,
  OwnerWithdrawal,
  Product,
  ProfitLossSummary,
  Purchase,
  Sale,
  SaleItem,
  StockAdjustment,
  Supplier,
} from '../types/accounting';
import { isDateInRange, todayISO } from './formatters';

export interface DashboardMetrics {
  // Financial summary (cumulative / balance sheet)
  totalCapital: number;
  totalWithdrawals: number;
  netOwnerEquity: number;
  totalCashInHand: number;
  totalBankAndMobile: number;
  totalAllCashAccounts: number;
  totalInventoryValue: number;
  totalAccountsReceivable: number;
  totalAccountsPayable: number;

  // Period metrics (filtered by selected date range)
  periodSalesRevenue: number;
  periodDiscounts: number;
  periodNetSales: number;
  periodCogs: number;
  periodOperatingExpenses: number;
  periodWastageCost: number;
  periodGrossProfit: number;
  periodNetProfit: number;
  periodCashReceived: number;

  // Today's live snapshot
  todaySales: number;
  todayProductsSold: number;
  todayExpenses: number;
  todayCogs: number;
  todayGrossProfit: number;
  todayNetProfit: number;
  todayCashBalance: number;
  todayOpeningCash: number;
  todayClosingCash: number;
}

export function computeProfitAndLoss(
  sales: Sale[],
  expenses: Expense[],
  stockAdjustments: StockAdjustment[],
  startDate: string,
  endDate: string
): ProfitLossSummary {
  const validSales = sales.filter(
    (s) => s.status === 'completed' && isDateInRange(s.saleDate, startDate, endDate)
  );
  const validExpenses = expenses.filter(
    (e) => e.status === 'active' && isDateInRange(e.expenseDate, startDate, endDate)
  );
  const wastageAdj = stockAdjustments.filter(
    (a) =>
      (a.adjustmentType === 'wastage' || a.adjustmentType === 'damaged' || a.adjustmentType === 'expired') &&
      isDateInRange(a.date, startDate, endDate)
  );

  const grossSalesRevenue = validSales.reduce((acc, s) => acc + s.subtotal, 0);
  const salesDiscounts = validSales.reduce((acc, s) => acc + s.discount, 0);
  const netSales = validSales.reduce((acc, s) => acc + s.netTotal, 0);
  const costOfGoodsSold = validSales.reduce((acc, s) => acc + s.totalCogs, 0);
  const grossProfit = netSales - costOfGoodsSold;
  const grossProfitMargin = netSales > 0 ? (grossProfit / netSales) * 100 : 0;

  const operatingExpenses = validExpenses.reduce((acc, e) => acc + e.amount, 0);
  const operatingProfit = grossProfit - operatingExpenses;

  const wastageCost = wastageAdj.reduce((acc, a) => acc + a.costImpact, 0);
  const netProfit = operatingProfit - wastageCost;
  const netProfitMargin = netSales > 0 ? (netProfit / netSales) * 100 : 0;

  return {
    grossSalesRevenue,
    salesDiscounts,
    netSales,
    costOfGoodsSold,
    grossProfit,
    grossProfitMargin,
    operatingExpenses,
    operatingProfit,
    wastageCost,
    netProfit,
    netProfitMargin,
  };
}

export function computeDashboardMetrics(params: {
  sales: Sale[];
  saleItems: SaleItem[];
  expenses: Expense[];
  ingredients: Ingredient[];
  capitalTransactions: CapitalTransaction[];
  ownerWithdrawals: OwnerWithdrawal[];
  cashAccounts: CashAccount[];
  cashTransactions: CashTransaction[];
  customers: Customer[];
  suppliers: Supplier[];
  stockAdjustments: StockAdjustment[];
  dailyClosings?: DailyClosing[];
  startDate: string;
  endDate: string;
}): DashboardMetrics {
  const {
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
    dailyClosings = [],
    startDate,
    endDate,
  } = params;

  const today = todayISO();

  const totalCapital = capitalTransactions.reduce((acc, c) => acc + c.amount, 0);
  const totalWithdrawals = ownerWithdrawals.reduce((acc, w) => acc + w.amount, 0);

  const totalCashInHand = cashAccounts
    .filter((a) => a.accountKey === 'Cash')
    .reduce((acc, a) => acc + a.currentBalance, 0);

  const totalBankAndMobile = cashAccounts
    .filter((a) => a.accountKey !== 'Cash')
    .reduce((acc, a) => acc + a.currentBalance, 0);

  const totalAllCashAccounts = totalCashInHand + totalBankAndMobile;

  const totalInventoryValue = ingredients.reduce(
    (acc, ing) => acc + Math.max(0, ing.currentStock) * ing.averageCost,
    0
  );

  const totalAccountsReceivable = customers.reduce((acc, c) => acc + Math.max(0, c.dueAmount), 0);
  const totalAccountsPayable = suppliers.reduce((acc, s) => acc + Math.max(0, s.dueAmount), 0);

  const periodPnL = computeProfitAndLoss(sales, expenses, stockAdjustments, startDate, endDate);

  const periodCashReceived = cashTransactions
    .filter(
      (tx) =>
        tx.direction === 'in' &&
        (tx.txType === 'sale' || tx.txType === 'customer_payment') &&
        isDateInRange(tx.date, startDate, endDate)
    )
    .reduce((acc, tx) => acc + tx.amount, 0);

  const allTimePnL = computeProfitAndLoss(sales, expenses, stockAdjustments, '2000-01-01', '2099-12-31');
  const netOwnerEquity = totalCapital - totalWithdrawals + allTimePnL.netProfit;

  // Today snapshot + Today's Opening & Closing cash balance
  const todayPnL = computeProfitAndLoss(sales, expenses, stockAdjustments, today, today);
  const todayProductsSold = saleItems
    .filter((si) => si.status === 'completed' && si.saleDate === today)
    .reduce((acc, si) => acc + si.quantity, 0);

  const todaySavedClosing = dailyClosings.find((dc) => dc.date === today);
  const todayCashCalc = computeExpectedCashClosing({
    date: today,
    cashAccounts,
    cashTransactions,
    dailyClosings,
  });
  const todayOpeningCash = todaySavedClosing ? todaySavedClosing.openingCash : todayCashCalc.openingCash;
  const todayClosingCash = todaySavedClosing
    ? todaySavedClosing.actualPhysicalCash
    : todayCashCalc.expectedClosingCash;

  return {
    totalCapital,
    totalWithdrawals,
    netOwnerEquity,
    totalCashInHand,
    totalBankAndMobile,
    totalAllCashAccounts,
    totalInventoryValue,
    totalAccountsReceivable,
    totalAccountsPayable,
    periodSalesRevenue: periodPnL.grossSalesRevenue,
    periodDiscounts: periodPnL.salesDiscounts,
    periodNetSales: periodPnL.netSales,
    periodCogs: periodPnL.costOfGoodsSold,
    periodOperatingExpenses: periodPnL.operatingExpenses,
    periodWastageCost: periodPnL.wastageCost,
    periodGrossProfit: periodPnL.grossProfit,
    periodNetProfit: periodPnL.netProfit,
    periodCashReceived,
    todaySales: todayPnL.netSales,
    todayProductsSold,
    todayExpenses: todayPnL.operatingExpenses,
    todayCogs: todayPnL.costOfGoodsSold,
    todayGrossProfit: todayPnL.grossProfit,
    todayNetProfit: todayPnL.netProfit,
    todayCashBalance: totalCashInHand,
    todayOpeningCash,
    todayClosingCash,
  };
}

export function buildTrendSeries(
  sales: Sale[],
  expenses: Expense[],
  stockAdjustments: StockAdjustment[],
  startDate: string,
  endDate: string
): { date: string; label: string; sales: number; profit: number; expenses: number }[] {
  const map = new Map<string, { sales: number; cogs: number; expenses: number; wastage: number }>();

  const ensureDate = (d: string) => {
    if (!map.has(d)) {
      map.set(d, { sales: 0, cogs: 0, expenses: 0, wastage: 0 });
    }
    return map.get(d)!;
  };

  sales
    .filter((s) => s.status === 'completed' && isDateInRange(s.saleDate, startDate, endDate))
    .forEach((s) => {
      const bucket = ensureDate(s.saleDate);
      bucket.sales += s.netTotal;
      bucket.cogs += s.totalCogs;
    });

  expenses
    .filter((e) => e.status === 'active' && isDateInRange(e.expenseDate, startDate, endDate))
    .forEach((e) => {
      const bucket = ensureDate(e.expenseDate);
      bucket.expenses += e.amount;
    });

  stockAdjustments
    .filter(
      (a) =>
        (a.adjustmentType === 'wastage' || a.adjustmentType === 'damaged' || a.adjustmentType === 'expired') &&
        isDateInRange(a.date, startDate, endDate)
    )
    .forEach((a) => {
      const bucket = ensureDate(a.date);
      bucket.wastage += a.costImpact;
    });

  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, vals]) => {
      const [, m, d] = date.split('-');
      return {
        date,
        label: `${d}/${m}`,
        sales: Math.round(vals.sales),
        profit: Math.round(vals.sales - vals.cogs - vals.expenses - vals.wastage),
        expenses: Math.round(vals.expenses),
      };
    });
}

export function buildProductSalesSummary(
  products: Product[],
  saleItems: SaleItem[],
  startDate: string,
  endDate: string
): {
  productId: string;
  name: string;
  unit: string;
  quantitySold: number;
  revenue: number;
  cogs: number;
  profit: number;
}[] {
  const map = new Map<
    string,
    { productId: string; name: string; unit: string; quantitySold: number; revenue: number; cogs: number; profit: number }
  >();

  products.forEach((p) => {
    map.set(p.id, {
      productId: p.id,
      name: p.name,
      unit: p.unit,
      quantitySold: 0,
      revenue: 0,
      cogs: 0,
      profit: 0,
    });
  });

  saleItems
    .filter((item) => item.status === 'completed' && isDateInRange(item.saleDate, startDate, endDate))
    .forEach((item) => {
      const existing = map.get(item.productId) || {
        productId: item.productId,
        name: item.productName,
        unit: item.unit,
        quantitySold: 0,
        revenue: 0,
        cogs: 0,
        profit: 0,
      };
      existing.quantitySold += item.quantity;
      existing.revenue += item.lineTotal;
      existing.cogs += item.lineCogs;
      existing.profit += item.lineProfit;
      map.set(item.productId, existing);
    });

  return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
}

export function buildExpenseCategorySummary(
  expenses: Expense[],
  startDate: string,
  endDate: string
): { category: string; amount: number }[] {
  const map = new Map<string, number>();
  expenses
    .filter((e) => e.status === 'active' && isDateInRange(e.expenseDate, startDate, endDate))
    .forEach((e) => {
      map.set(e.category, (map.get(e.category) || 0) + e.amount);
    });

  return Array.from(map.entries())
    .map(([category, amount]) => ({ category: category.split(' (')[0], amount }))
    .sort((a, b) => b.amount - a.amount);
}

export function computeExpectedCashClosing(params: {
  date: string;
  cashAccounts: CashAccount[];
  cashTransactions: CashTransaction[];
  dailyClosings: { date: string; actualPhysicalCash: number }[];
}): {
  openingCash: number;
  cashSales: number;
  otherCashReceived: number;
  cashExpenses: number;
  supplierCashPayments: number;
  ownerCashWithdrawals: number;
  expectedClosingCash: number;
} {
  const { date, cashAccounts, cashTransactions, dailyClosings } = params;
  const cashAccount = cashAccounts.find((a) => a.accountKey === 'Cash');

  // If a prior day's closing exists, use its physical cash, otherwise calculate from opening balance + prior cash txs
  const priorClosings = dailyClosings
    .filter((dc) => dc.date < date)
    .sort((a, b) => b.date.localeCompare(a.date));

  let openingCash = cashAccount?.openingBalance || 0;
  if (priorClosings.length > 0) {
    const lastClosing = priorClosings[0];
    const txsBetween = cashTransactions.filter(
      (tx) => tx.date > lastClosing.date && tx.date < date
    );
    openingCash = lastClosing.actualPhysicalCash;
    txsBetween.forEach((tx) => {
      if (tx.accountKey === 'Cash' && tx.direction === 'in') openingCash += tx.amount;
      if (tx.accountKey === 'Cash' && tx.direction === 'out') openingCash -= tx.amount;
      if (tx.direction === 'transfer') {
        if (tx.accountKey === 'Cash') openingCash -= tx.amount;
        if (tx.toAccountKey === 'Cash') openingCash += tx.amount;
      }
    });
  } else {
    const txsBefore = cashTransactions.filter((tx) => tx.date < date);
    txsBefore.forEach((tx) => {
      if (tx.accountKey === 'Cash' && tx.direction === 'in') openingCash += tx.amount;
      if (tx.accountKey === 'Cash' && tx.direction === 'out') openingCash -= tx.amount;
      if (tx.direction === 'transfer') {
        if (tx.accountKey === 'Cash') openingCash -= tx.amount;
        if (tx.toAccountKey === 'Cash') openingCash += tx.amount;
      }
    });
  }

  const todayCashTxs = cashTransactions.filter((tx) => tx.date === date);

  let cashSales = 0;
  let otherCashReceived = 0;
  let cashExpenses = 0;
  let supplierCashPayments = 0;
  let ownerCashWithdrawals = 0;

  todayCashTxs.forEach((tx) => {
    if (tx.direction === 'in' && tx.accountKey === 'Cash') {
      if (tx.txType === 'sale') cashSales += tx.amount;
      else otherCashReceived += tx.amount;
    } else if (tx.direction === 'out' && tx.accountKey === 'Cash') {
      if (tx.txType === 'expense') cashExpenses += tx.amount;
      else if (tx.txType === 'purchase' || tx.txType === 'supplier_payment') supplierCashPayments += tx.amount;
      else if (tx.txType === 'withdrawal') ownerCashWithdrawals += tx.amount;
      else cashExpenses += tx.amount;
    } else if (tx.direction === 'transfer') {
      if (tx.toAccountKey === 'Cash') otherCashReceived += tx.amount;
      if (tx.accountKey === 'Cash') ownerCashWithdrawals += tx.amount;
    }
  });

  const expectedClosingCash =
    openingCash + cashSales + otherCashReceived - cashExpenses - supplierCashPayments - ownerCashWithdrawals;

  return {
    openingCash,
    cashSales,
    otherCashReceived,
    cashExpenses,
    supplierCashPayments,
    ownerCashWithdrawals,
    expectedClosingCash,
  };
}

export function getRecentPurchasesTotal(purchases: Purchase[], startDate: string, endDate: string): number {
  return purchases
    .filter((p) => p.status === 'completed' && isDateInRange(p.purchaseDate, startDate, endDate))
    .reduce((acc, p) => acc + p.totalAmount, 0);
}

export interface DailyOpeningClosingRow {
  date: string;
  openingBalance: number;
  cashIn: number;
  cashOut: number;
  expectedClosing: number;
  actualClosing: number | null;
  difference: number | null;
  closingBalance: number;
  netSales: number;
  cogs: number;
  operatingExpenses: number;
  wastageCost: number;
  netProfit: number;
  isSaved: boolean;
}

export function buildDailyOpeningClosingSeries(params: {
  startDate: string;
  endDate: string;
  cashAccounts: CashAccount[];
  cashTransactions: CashTransaction[];
  sales: Sale[];
  expenses: Expense[];
  stockAdjustments: StockAdjustment[];
  dailyClosings: DailyClosing[];
}): DailyOpeningClosingRow[] {
  const {
    startDate,
    endDate,
    cashAccounts,
    cashTransactions,
    sales,
    expenses,
    stockAdjustments,
    dailyClosings,
  } = params;

  const dateSet = new Set<string>();
  const today = todayISO();
  if (isDateInRange(today, startDate, endDate)) dateSet.add(today);

  sales
    .filter((s) => s.status === 'completed' && isDateInRange(s.saleDate, startDate, endDate))
    .forEach((s) => dateSet.add(s.saleDate));
  expenses
    .filter((e) => e.status === 'active' && isDateInRange(e.expenseDate, startDate, endDate))
    .forEach((e) => dateSet.add(e.expenseDate));
  cashTransactions
    .filter((tx) => isDateInRange(tx.date, startDate, endDate))
    .forEach((tx) => dateSet.add(tx.date));
  stockAdjustments
    .filter((a) => isDateInRange(a.date, startDate, endDate))
    .forEach((a) => dateSet.add(a.date));
  dailyClosings
    .filter((dc) => isDateInRange(dc.date, startDate, endDate))
    .forEach((dc) => dateSet.add(dc.date));

  const sortedDates = Array.from(dateSet).sort((a, b) => a.localeCompare(b));
  if (sortedDates.length === 0) return [];

  const firstDate = sortedDates[0];
  let runningCash = computeExpectedCashClosing({
    date: firstDate,
    cashAccounts,
    cashTransactions,
    dailyClosings,
  }).openingCash;

  const closingByDate = new Map<string, DailyClosing>();
  dailyClosings.forEach((dc) => closingByDate.set(dc.date, dc));

  return sortedDates.map((d) => {
    const saved = closingByDate.get(d);
    const openingBalance = saved ? saved.openingCash : runningCash;

    let cashIn = 0;
    let cashOut = 0;
    cashTransactions
      .filter((tx) => tx.date === d)
      .forEach((tx) => {
        if (tx.direction === 'in' && tx.accountKey === 'Cash') cashIn += tx.amount;
        else if (tx.direction === 'out' && tx.accountKey === 'Cash') cashOut += tx.amount;
        else if (tx.direction === 'transfer') {
          if (tx.toAccountKey === 'Cash') cashIn += tx.amount;
          if (tx.accountKey === 'Cash') cashOut += tx.amount;
        }
      });

    const expectedClosing = Number((openingBalance + cashIn - cashOut).toFixed(2));
    const actualClosing = saved ? saved.actualPhysicalCash : null;
    const difference = saved ? Number((saved.actualPhysicalCash - expectedClosing).toFixed(2)) : null;
    const closingBalance = actualClosing !== null ? actualClosing : expectedClosing;

    const daySales = sales.filter((s) => s.status === 'completed' && s.saleDate === d);
    const dayExpenses = expenses.filter((e) => e.status === 'active' && e.expenseDate === d);
    const dayWastage = stockAdjustments.filter(
      (a) =>
        (a.adjustmentType === 'wastage' || a.adjustmentType === 'damaged' || a.adjustmentType === 'expired') &&
        a.date === d
    );

    const netSales = daySales.reduce((acc, s) => acc + s.netTotal, 0);
    const cogs = daySales.reduce((acc, s) => acc + s.totalCogs, 0);
    const operatingExpenses = dayExpenses.reduce((acc, e) => acc + e.amount, 0);
    const wastageCost = dayWastage.reduce((acc, a) => acc + a.costImpact, 0);
    const netProfit = netSales - cogs - operatingExpenses - wastageCost;

    // Chain next day's opening from closing balance (respecting physical closing when saved)
    runningCash = closingBalance;

    return {
      date: d,
      openingBalance: Number(openingBalance.toFixed(2)),
      cashIn: Number(cashIn.toFixed(2)),
      cashOut: Number(cashOut.toFixed(2)),
      expectedClosing,
      actualClosing,
      difference,
      closingBalance,
      netSales: Number(netSales.toFixed(2)),
      cogs: Number(cogs.toFixed(2)),
      operatingExpenses: Number(operatingExpenses.toFixed(2)),
      wastageCost: Number(wastageCost.toFixed(2)),
      netProfit: Number(netProfit.toFixed(2)),
      isSaved: Boolean(saved),
    };
  });
}

export function computePeriodCashSummary(params: {
  startDate: string;
  endDate: string;
  cashAccounts: CashAccount[];
  cashTransactions: CashTransaction[];
  dailyClosings: DailyClosing[];
}): {
  periodOpeningBalance: number;
  totalCashIn: number;
  totalCashOut: number;
  periodClosingBalance: number;
} {
  const { startDate, endDate, cashAccounts, cashTransactions, dailyClosings } = params;
  const totalOpeningAll = cashAccounts.reduce((acc, a) => acc + a.openingBalance, 0);

  // Starting all-account balance prior to startDate
  let beforeNet = 0;
  let totalCashIn = 0;
  let totalCashOut = 0;

  cashTransactions.forEach((tx) => {
    if (tx.date < startDate) {
      if (tx.direction === 'in') beforeNet += tx.amount;
      else if (tx.direction === 'out') beforeNet -= tx.amount;
    } else if (isDateInRange(tx.date, startDate, endDate)) {
      if (tx.direction === 'in') totalCashIn += tx.amount;
      else if (tx.direction === 'out') totalCashOut += tx.amount;
    }
  });

  // Also check if startDate has a saved dailyClosing cash adjustment if all-account opening is 0
  const savedOnStart = dailyClosings.find((dc) => dc.date === startDate);
  const periodOpeningBalance =
    totalOpeningAll + beforeNet === 0 && savedOnStart ? savedOnStart.openingCash : totalOpeningAll + beforeNet;
  const periodClosingBalance = periodOpeningBalance + totalCashIn - totalCashOut;

  return {
    periodOpeningBalance: Number(periodOpeningBalance.toFixed(2)),
    totalCashIn: Number(totalCashIn.toFixed(2)),
    totalCashOut: Number(totalCashOut.toFixed(2)),
    periodClosingBalance: Number(periodClosingBalance.toFixed(2)),
  };
}
