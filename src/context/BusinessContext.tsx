import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, isFirebaseConfigured, OperationType } from '../firebase/config';
import { ensureUserAndBusiness } from '../firebase/businessService';
import {
  Business,
  CapitalTransaction,
  CashAccount,
  CashTransaction,
  Customer,
  DailyClosing,
  DuePayment,
  Expense,
  Ingredient,
  OwnerWithdrawal,
  Product,
  Purchase,
  PurchaseItem,
  Recipe,
  RecipeItem,
  Sale,
  SaleItem,
  StockAdjustment,
  Supplier,
} from '../types/accounting';

interface BusinessContextValue {
  user: User | null;
  authReady: boolean;
  loadingData: boolean;
  authError: string | null;
  business: Business | null;
  products: Product[];
  ingredients: Ingredient[];
  recipes: Recipe[];
  recipeItems: RecipeItem[];
  sales: Sale[];
  saleItems: SaleItem[];
  purchases: Purchase[];
  purchaseItems: PurchaseItem[];
  expenses: Expense[];
  capitalTransactions: CapitalTransaction[];
  ownerWithdrawals: OwnerWithdrawal[];
  cashAccounts: CashAccount[];
  cashTransactions: CashTransaction[];
  customers: Customer[];
  suppliers: Supplier[];
  duePayments: DuePayment[];
  stockAdjustments: StockAdjustment[];
  dailyClosings: DailyClosing[];
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  retryLoadBusiness: () => Promise<void>;
  clearAuthError: () => void;
}

const BusinessContext = createContext<BusinessContextValue | null>(null);

export const BusinessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [recipeItems, setRecipeItems] = useState<RecipeItem[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [capitalTransactions, setCapitalTransactions] = useState<CapitalTransaction[]>([]);
  const [ownerWithdrawals, setOwnerWithdrawals] = useState<OwnerWithdrawal[]>([]);
  const [cashAccounts, setCashAccounts] = useState<CashAccount[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [duePayments, setDuePayments] = useState<DuePayment[]>([]);
  const [stockAdjustments, setStockAdjustments] = useState<StockAdjustment[]>([]);
  const [dailyClosings, setDailyClosings] = useState<DailyClosing[]>([]);

  const loadBusinessForUser = async (currentUser: User) => {
    setLoadingData(true);
    setAuthError(null);
    try {
      const biz = await ensureUserAndBusiness(currentUser);
      setBusiness(biz);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'ব্যবসার তথ্য লোড করতে সমস্যা হয়েছে।');
    } finally {
      setLoadingData(false);
      setAuthReady(true);
    }
  };

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setBusiness(null);
        setProducts([]);
        setIngredients([]);
        setRecipes([]);
        setRecipeItems([]);
        setSales([]);
        setSaleItems([]);
        setPurchases([]);
        setPurchaseItems([]);
        setExpenses([]);
        setCapitalTransactions([]);
        setOwnerWithdrawals([]);
        setCashAccounts([]);
        setCashTransactions([]);
        setCustomers([]);
        setSuppliers([]);
        setDuePayments([]);
        setStockAdjustments([]);
        setDailyClosings([]);
        setAuthReady(true);
        return;
      }

      await loadBusinessForUser(currentUser);
    });

    return () => unsub();
  }, []);

  const retryLoadBusiness = async () => {
    if (user) {
      await loadBusinessForUser(user);
    }
  };

  useEffect(() => {
    if (!authReady || !user || !business) return;

    const uid = user.uid;
    const bizId = business.id;

    const subscribeCol = <T,>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const q = query(
        collection(db, colName),
        where('ownerId', '==', uid),
        where('businessId', '==', bizId)
      );
      return onSnapshot(
        q,
        (snapshot) => {
          const rows = snapshot.docs.map((d) => d.data() as T);
          setter(rows);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, colName);
        }
      );
    };

    const unsubs = [
      onSnapshot(
        query(collection(db, 'businesses'), where('ownerId', '==', uid)),
        (snap) => {
          const found = snap.docs.find((d) => d.id === bizId);
          if (found) setBusiness(found.data() as Business);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `businesses/${bizId}`)
      ),
      subscribeCol<Product>('products', setProducts),
      subscribeCol<Ingredient>('ingredients', setIngredients),
      subscribeCol<Recipe>('recipes', setRecipes),
      subscribeCol<RecipeItem>('recipeItems', setRecipeItems),
      subscribeCol<Sale>('sales', setSales),
      subscribeCol<SaleItem>('saleItems', setSaleItems),
      subscribeCol<Purchase>('purchases', setPurchases),
      subscribeCol<PurchaseItem>('purchaseItems', setPurchaseItems),
      subscribeCol<Expense>('expenses', setExpenses),
      subscribeCol<CapitalTransaction>('capitalTransactions', setCapitalTransactions),
      subscribeCol<OwnerWithdrawal>('ownerWithdrawals', setOwnerWithdrawals),
      subscribeCol<CashAccount>('cashAccounts', setCashAccounts),
      subscribeCol<CashTransaction>('cashTransactions', setCashTransactions),
      subscribeCol<Customer>('customers', setCustomers),
      subscribeCol<Supplier>('suppliers', setSuppliers),
      subscribeCol<DuePayment>('duePayments', setDuePayments),
      subscribeCol<StockAdjustment>('stockAdjustments', setStockAdjustments),
      subscribeCol<DailyClosing>('dailyClosings', setDailyClosings),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, business?.id]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'লগইন সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।');
    }
  };

  const logout = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  return (
    <BusinessContext.Provider
      value={{
        user,
        authReady,
        loadingData,
        authError,
        business,
        products,
        ingredients,
        recipes,
        recipeItems,
        sales,
        saleItems,
        purchases,
        purchaseItems,
        expenses,
        capitalTransactions,
        ownerWithdrawals,
        cashAccounts,
        cashTransactions,
        customers,
        suppliers,
        duePayments,
        stockAdjustments,
        dailyClosings,
        signInWithGoogle,
        logout,
        retryLoadBusiness,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </BusinessContext.Provider>
  );
};

export function useBusiness() {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error('useBusiness must be used within BusinessProvider');
  return ctx;
}
