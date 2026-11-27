export type UnitType = 'gram' | 'kilogram' | 'milliliter' | 'liter' | 'piece' | 'packet';

export type AccountKey = 'Cash' | 'bKash' | 'Nagad' | 'Bank' | 'Card';

export type PaymentMethod = AccountKey | 'Due';

export type ExpensePaymentMethod = AccountKey | 'Unpaid';

export type TxStatus = 'completed' | 'cancelled';

export type ExpenseStatus = 'active' | 'reversed';

export type AdjustmentType = 'wastage' | 'damaged' | 'expired' | 'correction_in' | 'correction_out';

export type DatePreset = 'today' | 'yesterday' | 'last7' | 'thisMonth' | 'lastMonth' | 'all' | 'custom';

export type NavSection =
  | 'dashboard'
  | 'sales'
  | 'products'
  | 'recipes'
  | 'inventory'
  | 'expenses'
  | 'capital'
  | 'cash'
  | 'dues'
  | 'reports'
  | 'settings';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  defaultBusinessId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  ownerName: string;
  address?: string;
  phone?: string;
  currency: string;
  openingDate: string;
  defaultPaymentMethod: PaymentMethod;
  lowStockAlertEnabled: boolean;
  taxRate?: number;
  invoiceFooter?: string;
  isDemoMode?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  businessId: string;
  ownerId: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  sellingPrice: number;
  estimatedCost: number;
  minStockAlert: number;
  imageUrl?: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Ingredient {
  id: string;
  businessId: string;
  ownerId: string;
  name: string;
  category: string;
  unit: UnitType;
  openingStock: number;
  currentStock: number;
  averageCost: number;
  lastPurchasePrice?: number;
  minStockLevel: number;
  supplierName?: string;
  expiryDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Recipe {
  id: string;
  businessId: string;
  ownerId: string;
  productId: string;
  packagingCost: number;
  otherDirectCost: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecipeItem {
  id: string;
  businessId: string;
  ownerId: string;
  recipeId: string;
  productId: string;
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unit: UnitType;
  wastagePercent: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Sale {
  id: string;
  businessId: string;
  ownerId: string;
  createdBy: string;
  invoiceNumber: string;
  saleDate: string;
  subtotal: number;
  discount: number;
  netTotal: number;
  totalCogs: number;
  grossProfit: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  dueAmount: number;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  status: TxStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SaleItem {
  id: string;
  businessId: string;
  ownerId: string;
  saleId: string;
  saleDate: string;
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  sellingPrice: number;
  lineTotal: number;
  unitCostAtSale: number;
  lineCogs: number;
  lineProfit: number;
  status: TxStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Purchase {
  id: string;
  businessId: string;
  ownerId: string;
  createdBy: string;
  invoiceNumber: string;
  purchaseDate: string;
  supplierId?: string;
  supplierName: string;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  dueAmount: number;
  notes?: string;
  status: TxStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PurchaseItem {
  id: string;
  businessId: string;
  ownerId: string;
  purchaseId: string;
  purchaseDate: string;
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unit: UnitType;
  unitPrice: number;
  totalPrice: number;
  status: TxStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Expense {
  id: string;
  businessId: string;
  ownerId: string;
  createdBy: string;
  expenseDate: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: ExpensePaymentMethod;
  isPaid: boolean;
  notes?: string;
  status: ExpenseStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CapitalTransaction {
  id: string;
  businessId: string;
  ownerId: string;
  createdBy: string;
  date: string;
  capitalType: 'initial' | 'additional';
  ownerName: string;
  amount: number;
  paymentMethod: AccountKey;
  description?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OwnerWithdrawal {
  id: string;
  businessId: string;
  ownerId: string;
  createdBy: string;
  date: string;
  amount: number;
  paymentMethod: AccountKey;
  reason: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CashAccount {
  id: string;
  businessId: string;
  ownerId: string;
  accountKey: AccountKey;
  name: string;
  openingBalance: number;
  currentBalance: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CashTransaction {
  id: string;
  businessId: string;
  ownerId: string;
  createdBy: string;
  date: string;
  accountKey: AccountKey;
  toAccountKey?: string;
  txType: string;
  direction: 'in' | 'out' | 'transfer';
  amount: number;
  referenceId?: string;
  description: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  businessId: string;
  ownerId: string;
  name: string;
  phone?: string;
  totalSale: number;
  paidAmount: number;
  dueAmount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  businessId: string;
  ownerId: string;
  name: string;
  phone?: string;
  address?: string;
  totalPurchase: number;
  paidAmount: number;
  dueAmount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DuePayment {
  id: string;
  businessId: string;
  ownerId: string;
  createdBy: string;
  partyType: 'customer' | 'supplier';
  partyId: string;
  partyName: string;
  referenceInvoice?: string;
  date: string;
  amount: number;
  paymentMethod: AccountKey;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StockAdjustment {
  id: string;
  businessId: string;
  ownerId: string;
  createdBy: string;
  date: string;
  ingredientId: string;
  ingredientName: string;
  adjustmentType: AdjustmentType;
  quantity: number;
  unit: UnitType;
  costImpact: number;
  reason: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyClosing {
  id: string;
  businessId: string;
  ownerId: string;
  createdBy: string;
  date: string;
  openingCash: number;
  cashSales: number;
  otherCashReceived: number;
  cashExpenses: number;
  supplierCashPayments: number;
  ownerCashWithdrawals: number;
  expectedClosingCash: number;
  actualPhysicalCash: number;
  cashDifference: number;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProfitLossSummary {
  grossSalesRevenue: number;
  salesDiscounts: number;
  netSales: number;
  costOfGoodsSold: number;
  grossProfit: number;
  grossProfitMargin: number;
  operatingExpenses: number;
  operatingProfit: number;
  wastageCost: number;
  netProfit: number;
  netProfitMargin: number;
}
