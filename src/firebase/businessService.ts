import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AccountKey,
  AdjustmentType,
  Business,
  CashAccount,
  Customer,
  Expense,
  ExpensePaymentMethod,
  Ingredient,
  PaymentMethod,
  Product,
  Purchase,
  PurchaseItem,
  Recipe,
  RecipeItem,
  Sale,
  SaleItem,
  Supplier,
  UnitType,
} from '../types/accounting';
import {
  ACCOUNT_LABELS,
  generateId,
  generateInvoiceNo,
  offsetDateISO,
  todayISO,
} from '../utils/formatters';
import { convertUnit } from '../utils/units';
import { db, handleFirestoreError, OperationType } from './config';

export const DEFAULT_PRODUCT_IMAGES = {
  sandwich: '/src/assets/images/product_brown_sandwich_1795793970579.jpg',
  chia: '/src/assets/images/product_chia_bowl_1795793972218.jpg',
  oats: '/src/assets/images/product_oats_bowl_1795793970889.jpg',
};

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) {
      out[k] = v;
    }
  });
  return out as T;
}

export async function ensureUserAndBusiness(user: User): Promise<Business> {
  const userRef = doc(db, 'users', user.uid);
  const businessId = `biz_${user.uid}`;
  const bizRef = doc(db, 'businesses', businessId);

  let currentOp: OperationType = OperationType.GET;
  let currentPath = `users/${user.uid}`;

  try {
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      currentOp = OperationType.CREATE;
      currentPath = `users/${user.uid}`;
      await setDoc(
        userRef,
        stripUndefined({
          uid: user.uid,
          displayName: (user.displayName?.trim() || 'Sabbir Owner').slice(0, 120),
          email: (user.email?.trim() || 'owner@sabbirshop.com').slice(0, 200),
          photoURL: user.photoURL ? user.photoURL.slice(0, 500) : undefined,
          defaultBusinessId: businessId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    currentOp = OperationType.GET;
    currentPath = `businesses/${businessId}`;
    const bizSnap = await getDoc(bizRef);
    if (bizSnap.exists()) {
      return bizSnap.data() as Business;
    }

    const newBiz: Business = {
      id: businessId,
      ownerId: user.uid,
      name: 'Sabbir Shop: Healthy Bites',
      ownerName: (user.displayName?.trim() || 'Sabbir').slice(0, 120),
      address: 'ঢাকা, বাংলাদেশ',
      phone: '',
      currency: 'BDT (৳)',
      openingDate: todayISO(),
      defaultPaymentMethod: 'Cash',
      lowStockAlertEnabled: true,
      taxRate: 0,
      invoiceFooter: 'স্বাস্থ্যকর সকালের নাশতার জন্য ধন্যবাদ!',
      isDemoMode: false,
    };

    // Create business first so security rules can verify isBusinessOwner() for subsequent writes
    currentOp = OperationType.CREATE;
    currentPath = `businesses/${businessId}`;
    await setDoc(bizRef, {
      ...newBiz,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Seed 5 default Cash/Bank accounts + 3 default Healthy Bites products + starter ingredients & recipes
    currentOp = OperationType.WRITE;
    currentPath = `businesses/${businessId}/seed`;
    const batch = writeBatch(db);
    const accountKeys: AccountKey[] = ['Cash', 'bKash', 'Nagad', 'Bank', 'Card'];
    accountKeys.forEach((key) => {
      const accId = `acc_${businessId}_${key}`;
      batch.set(doc(db, 'cashAccounts', accId), {
        id: accId,
        businessId,
        ownerId: user.uid,
        accountKey: key,
        name: ACCOUNT_LABELS[key],
        openingBalance: 0,
        currentBalance: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // 3 Default Products
    const prodSandwichId = `prod_${businessId}_sandwich`;
    const prodChiaId = `prod_${businessId}_chia`;
    const prodOatsId = `prod_${businessId}_oats`;

    const starterProducts: Product[] = [
      {
        id: prodSandwichId,
        businessId,
        ownerId: user.uid,
        name: 'Brown Sandwich',
        sku: 'HB-BS-01',
        category: 'Sandwich',
        unit: 'Piece',
        sellingPrice: 59,
        estimatedCost: 35,
        minStockAlert: 10,
        imageUrl: DEFAULT_PRODUCT_IMAGES.sandwich,
        isActive: true,
      },
      {
        id: prodChiaId,
        businessId,
        ownerId: user.uid,
        name: 'Chia Bowl',
        sku: 'HB-CB-02',
        category: 'Breakfast Bowl',
        unit: 'Bowl',
        sellingPrice: 79,
        estimatedCost: 46,
        minStockAlert: 10,
        imageUrl: DEFAULT_PRODUCT_IMAGES.chia,
        isActive: true,
      },
      {
        id: prodOatsId,
        businessId,
        ownerId: user.uid,
        name: 'Oats Bowl',
        sku: 'HB-OB-03',
        category: 'Breakfast Bowl',
        unit: 'Bowl',
        sellingPrice: 99,
        estimatedCost: 56,
        minStockAlert: 10,
        imageUrl: DEFAULT_PRODUCT_IMAGES.oats,
        isActive: true,
      },
    ];

    starterProducts.forEach((p) => {
      batch.set(doc(db, 'products', p.id), {
        ...p,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // Starter Raw Materials (with 0 opening stock until owner enters purchases/opening stock)
    const ingDefs: { id: string; name: string; cat: string; unit: UnitType; avgCost: number; min: number }[] = [
      { id: `ing_${businessId}_bread`, name: 'Brown bread', cat: 'Bakery', unit: 'piece', avgCost: 7, min: 20 },
      { id: `ing_${businessId}_pb`, name: 'Peanut butter', cat: 'Spread', unit: 'gram', avgCost: 0.9, min: 500 },
      { id: `ing_${businessId}_banana`, name: 'Banana', cat: 'Fruits', unit: 'piece', avgCost: 8, min: 20 },
      { id: `ing_${businessId}_chia`, name: 'Chia seeds', cat: 'Seeds', unit: 'gram', avgCost: 1.1, min: 300 },
      { id: `ing_${businessId}_oats`, name: 'Oats', cat: 'Grains', unit: 'gram', avgCost: 0.45, min: 500 },
      { id: `ing_${businessId}_milk`, name: 'Milk', cat: 'Dairy', unit: 'milliliter', avgCost: 0.095, min: 2000 },
      { id: `ing_${businessId}_honey`, name: 'Honey', cat: 'Sweetener', unit: 'gram', avgCost: 0.85, min: 300 },
      { id: `ing_${businessId}_fruits`, name: 'Fresh fruits', cat: 'Fruits', unit: 'gram', avgCost: 0.35, min: 500 },
      { id: `ing_${businessId}_seeds`, name: 'Mixed seeds', cat: 'Seeds', unit: 'gram', avgCost: 1.2, min: 250 },
      { id: `ing_${businessId}_box`, name: 'Packaging box', cat: 'Packaging', unit: 'piece', avgCost: 5, min: 30 },
    ];

    ingDefs.forEach((ing) => {
      batch.set(doc(db, 'ingredients', ing.id), {
        id: ing.id,
        businessId,
        ownerId: user.uid,
        name: ing.name,
        category: ing.cat,
        unit: ing.unit,
        openingStock: 0,
        currentStock: 0,
        averageCost: ing.avgCost,
        lastPurchasePrice: ing.avgCost,
        minStockLevel: ing.min,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // Starter Recipes for the 3 default products
    const recSandwichId = `rec_${businessId}_sandwich`;
    const recChiaId = `rec_${businessId}_chia`;
    const recOatsId = `rec_${businessId}_oats`;

    const starterRecipes: Recipe[] = [
      { id: recSandwichId, businessId, ownerId: user.uid, productId: prodSandwichId, packagingCost: 4, otherDirectCost: 0, notes: '২ পিস ব্রাউন ব্রেড ও পিনাট বাটার স্যান্ডউইচ' },
      { id: recChiaId, businessId, ownerId: user.uid, productId: prodChiaId, packagingCost: 5, otherDirectCost: 0, notes: 'চিয়া সিডস, দুধ ও তাজা ফল' },
      { id: recOatsId, businessId, ownerId: user.uid, productId: prodOatsId, packagingCost: 5, otherDirectCost: 0, notes: 'ওটস, দুধ, ফল, বাদাম ও মধু' },
    ];

    starterRecipes.forEach((r) => {
      batch.set(doc(db, 'recipes', r.id), {
        ...r,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const starterRecipeItems: Omit<RecipeItem, 'createdAt' | 'updatedAt'>[] = [
      // Brown Sandwich
      { id: `ri_${businessId}_1`, businessId, ownerId: user.uid, recipeId: recSandwichId, productId: prodSandwichId, ingredientId: `ing_${businessId}_bread`, ingredientName: 'Brown bread', quantity: 2, unit: 'piece', wastagePercent: 0 },
      { id: `ri_${businessId}_2`, businessId, ownerId: user.uid, recipeId: recSandwichId, productId: prodSandwichId, ingredientId: `ing_${businessId}_pb`, ingredientName: 'Peanut butter', quantity: 10, unit: 'gram', wastagePercent: 0 },
      { id: `ri_${businessId}_3`, businessId, ownerId: user.uid, recipeId: recSandwichId, productId: prodSandwichId, ingredientId: `ing_${businessId}_banana`, ingredientName: 'Banana', quantity: 0.5, unit: 'piece', wastagePercent: 0 },
      { id: `ri_${businessId}_4`, businessId, ownerId: user.uid, recipeId: recSandwichId, productId: prodSandwichId, ingredientId: `ing_${businessId}_seeds`, ingredientName: 'Mixed seeds', quantity: 3, unit: 'gram', wastagePercent: 0 },
      { id: `ri_${businessId}_5`, businessId, ownerId: user.uid, recipeId: recSandwichId, productId: prodSandwichId, ingredientId: `ing_${businessId}_honey`, ingredientName: 'Honey', quantity: 4, unit: 'gram', wastagePercent: 0 },
      // Chia Bowl
      { id: `ri_${businessId}_6`, businessId, ownerId: user.uid, recipeId: recChiaId, productId: prodChiaId, ingredientId: `ing_${businessId}_chia`, ingredientName: 'Chia seeds', quantity: 15, unit: 'gram', wastagePercent: 0 },
      { id: `ri_${businessId}_7`, businessId, ownerId: user.uid, recipeId: recChiaId, productId: prodChiaId, ingredientId: `ing_${businessId}_milk`, ingredientName: 'Milk', quantity: 120, unit: 'milliliter', wastagePercent: 0 },
      { id: `ri_${businessId}_8`, businessId, ownerId: user.uid, recipeId: recChiaId, productId: prodChiaId, ingredientId: `ing_${businessId}_fruits`, ingredientName: 'Fresh fruits', quantity: 25, unit: 'gram', wastagePercent: 2 },
      { id: `ri_${businessId}_9`, businessId, ownerId: user.uid, recipeId: recChiaId, productId: prodChiaId, ingredientId: `ing_${businessId}_banana`, ingredientName: 'Banana', quantity: 0.5, unit: 'piece', wastagePercent: 0 },
      { id: `ri_${businessId}_10`, businessId, ownerId: user.uid, recipeId: recChiaId, productId: prodChiaId, ingredientId: `ing_${businessId}_honey`, ingredientName: 'Honey', quantity: 5, unit: 'gram', wastagePercent: 0 },
      // Oats Bowl
      { id: `ri_${businessId}_11`, businessId, ownerId: user.uid, recipeId: recOatsId, productId: prodOatsId, ingredientId: `ing_${businessId}_oats`, ingredientName: 'Oats', quantity: 45, unit: 'gram', wastagePercent: 0 },
      { id: `ri_${businessId}_12`, businessId, ownerId: user.uid, recipeId: recOatsId, productId: prodOatsId, ingredientId: `ing_${businessId}_milk`, ingredientName: 'Milk', quantity: 150, unit: 'milliliter', wastagePercent: 0 },
      { id: `ri_${businessId}_13`, businessId, ownerId: user.uid, recipeId: recOatsId, productId: prodOatsId, ingredientId: `ing_${businessId}_fruits`, ingredientName: 'Fresh fruits', quantity: 30, unit: 'gram', wastagePercent: 2 },
      { id: `ri_${businessId}_14`, businessId, ownerId: user.uid, recipeId: recOatsId, productId: prodOatsId, ingredientId: `ing_${businessId}_pb`, ingredientName: 'Peanut butter', quantity: 10, unit: 'gram', wastagePercent: 0 },
      { id: `ri_${businessId}_15`, businessId, ownerId: user.uid, recipeId: recOatsId, productId: prodOatsId, ingredientId: `ing_${businessId}_honey`, ingredientName: 'Honey', quantity: 5, unit: 'gram', wastagePercent: 0 },
    ];

    starterRecipeItems.forEach((ri) => {
      batch.set(doc(db, 'recipeItems', ri.id), {
        ...ri,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return newBiz;
  } catch (error) {
    handleFirestoreError(error, currentOp, currentPath);
  }
}

// =========================================================================
// Products & Recipes CRUD
// =========================================================================

export async function saveProduct(
  businessId: string,
  ownerId: string,
  payload: Omit<Product, 'businessId' | 'ownerId' | 'createdAt' | 'updatedAt'> & { isNew?: boolean }
): Promise<void> {
  const path = `products/${payload.id}`;
  try {
    const ref = doc(db, 'products', payload.id);
    if (payload.isNew) {
      await setDoc(
        ref,
        stripUndefined({
          id: payload.id,
          businessId,
          ownerId,
          name: payload.name.trim().slice(0, 150),
          sku: payload.sku.trim().slice(0, 64),
          category: payload.category.trim().slice(0, 80),
          unit: payload.unit.trim().slice(0, 40),
          sellingPrice: Number(payload.sellingPrice),
          estimatedCost: Number(payload.estimatedCost),
          minStockAlert: Number(payload.minStockAlert),
          imageUrl: payload.imageUrl ? payload.imageUrl.trim().slice(0, 500) : undefined,
          isActive: payload.isActive,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await updateDoc(
        ref,
        stripUndefined({
          name: payload.name.trim().slice(0, 150),
          sku: payload.sku.trim().slice(0, 64),
          category: payload.category.trim().slice(0, 80),
          unit: payload.unit.trim().slice(0, 40),
          sellingPrice: Number(payload.sellingPrice),
          estimatedCost: Number(payload.estimatedCost),
          minStockAlert: Number(payload.minStockAlert),
          imageUrl: payload.imageUrl ? payload.imageUrl.trim().slice(0, 500) : undefined,
          isActive: payload.isActive,
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveRecipeAndItems(params: {
  businessId: string;
  ownerId: string;
  productId: string;
  recipeId?: string;
  packagingCost: number;
  otherDirectCost: number;
  notes?: string;
  items: {
    id?: string;
    ingredientId: string;
    ingredientName: string;
    quantity: number;
    unit: UnitType;
    wastagePercent: number;
  }[];
  existingItemIds: string[];
  computedUnitCost: number;
}): Promise<void> {
  const {
    businessId,
    ownerId,
    productId,
    recipeId,
    packagingCost,
    otherDirectCost,
    notes,
    items,
    existingItemIds,
    computedUnitCost,
  } = params;
  const targetRecipeId = recipeId || generateId('rec');

  try {
    const batch = writeBatch(db);
    const recipeRef = doc(db, 'recipes', targetRecipeId);
    if (recipeId) {
      batch.update(
        recipeRef,
        stripUndefined({
          packagingCost: Number(packagingCost),
          otherDirectCost: Number(otherDirectCost),
          notes: (notes || '').slice(0, 300),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      batch.set(
        recipeRef,
        stripUndefined({
          id: targetRecipeId,
          businessId,
          ownerId,
          productId,
          packagingCost: Number(packagingCost),
          otherDirectCost: Number(otherDirectCost),
          notes: (notes || '').slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    const incomingIds = new Set(items.map((i) => i.id).filter(Boolean));
    existingItemIds.forEach((oldId) => {
      if (!incomingIds.has(oldId)) {
        batch.delete(doc(db, 'recipeItems', oldId));
      }
    });

    items.forEach((item) => {
      const itemId = item.id || generateId('ri');
      const itemRef = doc(db, 'recipeItems', itemId);
      if (item.id && existingItemIds.includes(item.id)) {
        batch.update(itemRef, {
          ingredientId: item.ingredientId,
          ingredientName: item.ingredientName.slice(0, 150),
          quantity: Number(item.quantity),
          unit: item.unit,
          wastagePercent: Number(item.wastagePercent || 0),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(itemRef, {
          id: itemId,
          businessId,
          ownerId,
          recipeId: targetRecipeId,
          productId,
          ingredientId: item.ingredientId,
          ingredientName: item.ingredientName.slice(0, 150),
          quantity: Number(item.quantity),
          unit: item.unit,
          wastagePercent: Number(item.wastagePercent || 0),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    // Update product estimatedCost to reflect latest recipe cost (does NOT mutate historical sales!)
    batch.update(doc(db, 'products', productId), {
      estimatedCost: Number(computedUnitCost.toFixed(2)),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `recipes/${targetRecipeId}`);
  }
}

// =========================================================================
// Ingredients & Stock Adjustments
// =========================================================================

export async function saveIngredient(
  businessId: string,
  ownerId: string,
  payload: Omit<Ingredient, 'businessId' | 'ownerId' | 'createdAt' | 'updatedAt'> & { isNew?: boolean }
): Promise<void> {
  const path = `ingredients/${payload.id}`;
  try {
    const ref = doc(db, 'ingredients', payload.id);
    if (payload.isNew) {
      await setDoc(
        ref,
        stripUndefined({
          id: payload.id,
          businessId,
          ownerId,
          name: payload.name.trim().slice(0, 150),
          category: payload.category.trim().slice(0, 80),
          unit: payload.unit,
          openingStock: Number(payload.openingStock),
          currentStock: Number(payload.currentStock),
          averageCost: Number(payload.averageCost),
          lastPurchasePrice: Number(payload.lastPurchasePrice ?? payload.averageCost),
          minStockLevel: Number(payload.minStockLevel),
          supplierName: payload.supplierName ? payload.supplierName.trim().slice(0, 150) : undefined,
          expiryDate: payload.expiryDate ? payload.expiryDate.trim().slice(0, 20) : undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await updateDoc(
        ref,
        stripUndefined({
          name: payload.name.trim().slice(0, 150),
          category: payload.category.trim().slice(0, 80),
          unit: payload.unit,
          openingStock: Number(payload.openingStock),
          currentStock: Number(payload.currentStock),
          averageCost: Number(payload.averageCost),
          lastPurchasePrice: Number(payload.lastPurchasePrice ?? payload.averageCost),
          minStockLevel: Number(payload.minStockLevel),
          supplierName: payload.supplierName ? payload.supplierName.trim().slice(0, 150) : '',
          expiryDate: payload.expiryDate ? payload.expiryDate.trim().slice(0, 20) : '',
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordStockAdjustment(params: {
  businessId: string;
  ownerId: string;
  date: string;
  ingredientId: string;
  adjustmentType: AdjustmentType;
  quantity: number;
  unit: UnitType;
  reason: string;
}): Promise<void> {
  const { businessId, ownerId, date, ingredientId, adjustmentType, quantity, unit, reason } = params;
  const adjId = generateId('adj');
  const ingRef = doc(db, 'ingredients', ingredientId);

  try {
    await runTransaction(db, async (tx) => {
      const ingSnap = await tx.get(ingRef);
      if (!ingSnap.exists()) throw new Error('উপাদানটি খুঁজে পাওয়া যায়নি।');
      const ing = ingSnap.data() as Ingredient;

      const qtyInIngUnit = convertUnit(quantity, unit, ing.unit);
      const isIncrease = adjustmentType === 'correction_in';
      const newStock = isIncrease ? ing.currentStock + qtyInIngUnit : ing.currentStock - qtyInIngUnit;
      const costImpact = Number((qtyInIngUnit * ing.averageCost).toFixed(2));

      tx.update(ingRef, {
        currentStock: Number(newStock.toFixed(4)),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'stockAdjustments', adjId), {
        id: adjId,
        businessId,
        ownerId,
        createdBy: ownerId,
        date,
        ingredientId,
        ingredientName: ing.name,
        adjustmentType,
        quantity: Number(quantity),
        unit,
        costImpact,
        reason: reason.trim().slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('ইউনিট')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `stockAdjustments/${adjId}`);
  }
}

// =========================================================================
// Sales Transactions (Atomic Create, Edit with Reversal, Cancel with Reversal)
// =========================================================================

export interface SaleLineInput {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  sellingPrice: number;
  unitCostAtSale: number;
}

export async function recordSaleTransaction(params: {
  businessId: string;
  ownerId: string;
  saleDate: string;
  items: SaleLineInput[];
  discount: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  recipes: Recipe[];
  recipeItems: RecipeItem[];
}): Promise<string> {
  const {
    businessId,
    ownerId,
    saleDate,
    items,
    discount,
    paymentMethod,
    paidAmount,
    customerId,
    customerName,
    customerPhone,
    notes,
    recipes,
    recipeItems,
  } = params;

  const saleId = generateId('sale');
  const invoiceNumber = generateInvoiceNo('INV');
  const subtotal = items.reduce((acc, i) => acc + i.quantity * i.sellingPrice, 0);
  const netTotal = Math.max(0, subtotal - discount);
  const totalCogs = items.reduce((acc, i) => acc + i.quantity * i.unitCostAtSale, 0);
  const grossProfit = netTotal - totalCogs;
  const effectivePaid = paymentMethod === 'Due' ? 0 : Math.min(netTotal, Math.max(0, paidAmount));
  const dueAmount = Math.max(0, netTotal - effectivePaid);

  try {
    await runTransaction(db, async (tx) => {
      // 1. Collect all ingredient consumption needed across all line items
      const ingredientDeductions = new Map<string, { qty: number; unit: UnitType }[]>();

      items.forEach((line) => {
        const recipe = recipes.find((r) => r.productId === line.productId);
        if (!recipe) return;
        const rItems = recipeItems.filter((ri) => ri.recipeId === recipe.id);
        rItems.forEach((ri) => {
          const wastageFactor = 1 + (ri.wastagePercent || 0) / 100;
          const requiredQty = ri.quantity * wastageFactor * line.quantity;
          const arr = ingredientDeductions.get(ri.ingredientId) || [];
          arr.push({ qty: requiredQty, unit: ri.unit });
          ingredientDeductions.set(ri.ingredientId, arr);
        });
      });

      // READ PHASE
      const ingSnapshots = new Map<string, Ingredient>();
      for (const ingId of ingredientDeductions.keys()) {
        const snap = await tx.get(doc(db, 'ingredients', ingId));
        if (snap.exists()) {
          ingSnapshots.set(ingId, snap.data() as Ingredient);
        }
      }

      const accKey: AccountKey | null = paymentMethod === 'Due' ? null : paymentMethod;
      const accId = accKey ? `acc_${businessId}_${accKey}` : null;
      const accSnap = accId ? await tx.get(doc(db, 'cashAccounts', accId)) : null;

      let targetCustomerId = customerId;
      let existingCustomer: Customer | null = null;
      if (dueAmount > 0 || targetCustomerId) {
        if (targetCustomerId) {
          const cSnap = await tx.get(doc(db, 'customers', targetCustomerId));
          if (cSnap.exists()) existingCustomer = cSnap.data() as Customer;
        } else if (dueAmount > 0) {
          targetCustomerId = generateId('cust');
        }
      }

      // WRITE PHASE
      // Deduct ingredients
      for (const [ingId, usages] of ingredientDeductions.entries()) {
        const ing = ingSnapshots.get(ingId);
        if (!ing) continue;
        let totalDeduct = 0;
        for (const u of usages) {
          totalDeduct += convertUnit(u.qty, u.unit, ing.unit);
        }
        tx.update(doc(db, 'ingredients', ingId), {
          currentStock: Number((ing.currentStock - totalDeduct).toFixed(4)),
          updatedAt: serverTimestamp(),
        });
      }

      // Update cash account if paidAmount > 0
      if (accSnap && accSnap.exists() && effectivePaid > 0 && accKey) {
        const acc = accSnap.data() as CashAccount;
        tx.update(doc(db, 'cashAccounts', acc.id), {
          currentBalance: Number((acc.currentBalance + effectivePaid).toFixed(2)),
          updatedAt: serverTimestamp(),
        });

        const cashTxId = generateId('ctx');
        tx.set(doc(db, 'cashTransactions', cashTxId), {
          id: cashTxId,
          businessId,
          ownerId,
          createdBy: ownerId,
          date: saleDate,
          accountKey: accKey,
          txType: 'sale',
          direction: 'in',
          amount: Number(effectivePaid.toFixed(2)),
          referenceId: saleId,
          description: `বিক্রি (${invoiceNumber})${customerName ? ` - ${customerName}` : ''}`.slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Update or create Customer due if dueAmount > 0
      if (targetCustomerId && (dueAmount > 0 || existingCustomer)) {
        const custRef = doc(db, 'customers', targetCustomerId);
        if (existingCustomer) {
          tx.update(custRef, {
            totalSale: Number((existingCustomer.totalSale + netTotal).toFixed(2)),
            paidAmount: Number((existingCustomer.paidAmount + effectivePaid).toFixed(2)),
            dueAmount: Number((existingCustomer.dueAmount + dueAmount).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        } else if (dueAmount > 0) {
          tx.set(
            custRef,
            stripUndefined({
              id: targetCustomerId,
              businessId,
              ownerId,
              name: (customerName || 'বাকি গ্রাহক').trim().slice(0, 150),
              phone: customerPhone ? customerPhone.trim().slice(0, 40) : undefined,
              totalSale: Number(netTotal.toFixed(2)),
              paidAmount: Number(effectivePaid.toFixed(2)),
              dueAmount: Number(dueAmount.toFixed(2)),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }
      }

      // Write Sale document
      tx.set(
        doc(db, 'sales', saleId),
        stripUndefined({
          id: saleId,
          businessId,
          ownerId,
          createdBy: ownerId,
          invoiceNumber,
          saleDate,
          subtotal: Number(subtotal.toFixed(2)),
          discount: Number(discount.toFixed(2)),
          netTotal: Number(netTotal.toFixed(2)),
          totalCogs: Number(totalCogs.toFixed(2)),
          grossProfit: Number(grossProfit.toFixed(2)),
          paymentMethod,
          paidAmount: Number(effectivePaid.toFixed(2)),
          dueAmount: Number(dueAmount.toFixed(2)),
          customerId: targetCustomerId || undefined,
          customerName: customerName ? customerName.trim().slice(0, 150) : undefined,
          customerPhone: customerPhone ? customerPhone.trim().slice(0, 40) : undefined,
          notes: notes ? notes.trim().slice(0, 400) : undefined,
          status: 'completed',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Write SaleItem documents (preserving historical unitCostAtSale!)
      items.forEach((line) => {
        const itemId = generateId('si');
        const lineTotal = line.quantity * line.sellingPrice;
        const lineCogs = line.quantity * line.unitCostAtSale;
        const lineProfit = lineTotal - lineCogs;
        tx.set(doc(db, 'saleItems', itemId), {
          id: itemId,
          businessId,
          ownerId,
          saleId,
          saleDate,
          productId: line.productId,
          productName: line.productName.slice(0, 150),
          unit: line.unit.slice(0, 40),
          quantity: Number(line.quantity),
          sellingPrice: Number(line.sellingPrice),
          lineTotal: Number(lineTotal.toFixed(2)),
          unitCostAtSale: Number(line.unitCostAtSale.toFixed(2)),
          lineCogs: Number(lineCogs.toFixed(2)),
          lineProfit: Number(lineProfit.toFixed(2)),
          status: 'completed',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    });

    return saleId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sales/${saleId}`);
  }
}

export async function cancelSaleTransaction(params: {
  sale: Sale;
  saleItems: SaleItem[];
  recipes: Recipe[];
  recipeItems: RecipeItem[];
}): Promise<void> {
  const { sale, saleItems, recipes, recipeItems } = params;
  if (sale.status === 'cancelled') return;

  try {
    await runTransaction(db, async (tx) => {
      // Compute ingredients to restore
      const ingredientRestores = new Map<string, { qty: number; unit: UnitType }[]>();
      saleItems.forEach((line) => {
        const recipe = recipes.find((r) => r.productId === line.productId);
        if (!recipe) return;
        const rItems = recipeItems.filter((ri) => ri.recipeId === recipe.id);
        rItems.forEach((ri) => {
          const wastageFactor = 1 + (ri.wastagePercent || 0) / 100;
          const restoreQty = ri.quantity * wastageFactor * line.quantity;
          const arr = ingredientRestores.get(ri.ingredientId) || [];
          arr.push({ qty: restoreQty, unit: ri.unit });
          ingredientRestores.set(ri.ingredientId, arr);
        });
      });

      // READ PHASE
      const ingSnaps = new Map<string, Ingredient>();
      for (const ingId of ingredientRestores.keys()) {
        const snap = await tx.get(doc(db, 'ingredients', ingId));
        if (snap.exists()) ingSnaps.set(ingId, snap.data() as Ingredient);
      }

      const accKey: AccountKey | null = sale.paymentMethod === 'Due' ? null : sale.paymentMethod;
      const accSnap =
        accKey && sale.paidAmount > 0
          ? await tx.get(doc(db, 'cashAccounts', `acc_${sale.businessId}_${accKey}`))
          : null;

      const custSnap = sale.customerId ? await tx.get(doc(db, 'customers', sale.customerId)) : null;

      // WRITE PHASE
      for (const [ingId, usages] of ingredientRestores.entries()) {
        const ing = ingSnaps.get(ingId);
        if (!ing) continue;
        let totalRestore = 0;
        for (const u of usages) {
          totalRestore += convertUnit(u.qty, u.unit, ing.unit);
        }
        tx.update(doc(db, 'ingredients', ingId), {
          currentStock: Number((ing.currentStock + totalRestore).toFixed(4)),
          updatedAt: serverTimestamp(),
        });
      }

      if (accSnap && accSnap.exists() && accKey && sale.paidAmount > 0) {
        const acc = accSnap.data() as CashAccount;
        tx.update(doc(db, 'cashAccounts', acc.id), {
          currentBalance: Number((acc.currentBalance - sale.paidAmount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });

        const cashTxId = generateId('ctx');
        tx.set(doc(db, 'cashTransactions', cashTxId), {
          id: cashTxId,
          businessId: sale.businessId,
          ownerId: sale.ownerId,
          createdBy: sale.ownerId,
          date: todayISO(),
          accountKey: accKey,
          txType: 'sale_reversal',
          direction: 'out',
          amount: Number(sale.paidAmount.toFixed(2)),
          referenceId: sale.id,
          description: `বিক্রি বাতিল ফেরত (${sale.invoiceNumber})`.slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (custSnap && custSnap.exists()) {
        const cust = custSnap.data() as Customer;
        tx.update(doc(db, 'customers', cust.id), {
          totalSale: Math.max(0, Number((cust.totalSale - sale.netTotal).toFixed(2))),
          paidAmount: Math.max(0, Number((cust.paidAmount - sale.paidAmount).toFixed(2))),
          dueAmount: Math.max(0, Number((cust.dueAmount - sale.dueAmount).toFixed(2))),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(doc(db, 'sales', sale.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });

      saleItems.forEach((si) => {
        tx.update(doc(db, 'saleItems', si.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sales/${sale.id}`);
  }
}

export async function editSaleTransaction(params: {
  oldSale: Sale;
  oldSaleItems: SaleItem[];
  newSaleDate: string;
  newItems: SaleLineInput[];
  newDiscount: number;
  newPaymentMethod: PaymentMethod;
  newPaidAmount: number;
  newCustomerId?: string;
  newCustomerName?: string;
  newCustomerPhone?: string;
  newNotes?: string;
  recipes: Recipe[];
  recipeItems: RecipeItem[];
}): Promise<void> {
  const {
    oldSale,
    oldSaleItems,
    newSaleDate,
    newItems,
    newDiscount,
    newPaymentMethod,
    newPaidAmount,
    newCustomerId,
    newCustomerName,
    newCustomerPhone,
    newNotes,
    recipes,
    recipeItems,
  } = params;

  if (oldSale.status === 'cancelled') {
    throw new Error('বাতিলকৃত বিক্রি সম্পাদনা করা যাবে না।');
  }

  const subtotal = newItems.reduce((acc, i) => acc + i.quantity * i.sellingPrice, 0);
  const netTotal = Math.max(0, subtotal - newDiscount);
  const totalCogs = newItems.reduce((acc, i) => acc + i.quantity * i.unitCostAtSale, 0);
  const grossProfit = netTotal - totalCogs;
  const effectivePaid = newPaymentMethod === 'Due' ? 0 : Math.min(netTotal, Math.max(0, newPaidAmount));
  const dueAmount = Math.max(0, netTotal - effectivePaid);

  try {
    await runTransaction(db, async (tx) => {
      // Compute net ingredient deltas (restore old, deduct new)
      const ingIds = new Set<string>();
      const oldUsages = new Map<string, { qty: number; unit: UnitType }[]>();
      const newUsages = new Map<string, { qty: number; unit: UnitType }[]>();

      oldSaleItems.forEach((line) => {
        const recipe = recipes.find((r) => r.productId === line.productId);
        if (!recipe) return;
        recipeItems
          .filter((ri) => ri.recipeId === recipe.id)
          .forEach((ri) => {
            ingIds.add(ri.ingredientId);
            const arr = oldUsages.get(ri.ingredientId) || [];
            arr.push({ qty: ri.quantity * (1 + (ri.wastagePercent || 0) / 100) * line.quantity, unit: ri.unit });
            oldUsages.set(ri.ingredientId, arr);
          });
      });

      newItems.forEach((line) => {
        const recipe = recipes.find((r) => r.productId === line.productId);
        if (!recipe) return;
        recipeItems
          .filter((ri) => ri.recipeId === recipe.id)
          .forEach((ri) => {
            ingIds.add(ri.ingredientId);
            const arr = newUsages.get(ri.ingredientId) || [];
            arr.push({ qty: ri.quantity * (1 + (ri.wastagePercent || 0) / 100) * line.quantity, unit: ri.unit });
            newUsages.set(ri.ingredientId, arr);
          });
      });

      // READ PHASE
      const ingSnaps = new Map<string, Ingredient>();
      for (const ingId of ingIds) {
        const snap = await tx.get(doc(db, 'ingredients', ingId));
        if (snap.exists()) ingSnaps.set(ingId, snap.data() as Ingredient);
      }

      const oldAccKey: AccountKey | null = oldSale.paymentMethod === 'Due' ? null : oldSale.paymentMethod;
      const newAccKey: AccountKey | null = newPaymentMethod === 'Due' ? null : newPaymentMethod;

      const accIdsToRead = new Set<string>();
      if (oldAccKey) accIdsToRead.add(`acc_${oldSale.businessId}_${oldAccKey}`);
      if (newAccKey) accIdsToRead.add(`acc_${oldSale.businessId}_${newAccKey}`);

      const accSnaps = new Map<string, CashAccount>();
      for (const aId of accIdsToRead) {
        const snap = await tx.get(doc(db, 'cashAccounts', aId));
        if (snap.exists()) accSnaps.set(aId, snap.data() as CashAccount);
      }

      const custIdsToRead = new Set<string>();
      if (oldSale.customerId) custIdsToRead.add(oldSale.customerId);
      if (newCustomerId) custIdsToRead.add(newCustomerId);
      const custSnaps = new Map<string, Customer>();
      for (const cId of custIdsToRead) {
        const snap = await tx.get(doc(db, 'customers', cId));
        if (snap.exists()) custSnaps.set(cId, snap.data() as Customer);
      }

      // WRITE PHASE
      // 1. Update ingredients with net delta (current + restored - new)
      for (const ingId of ingIds) {
        const ing = ingSnaps.get(ingId);
        if (!ing) continue;
        let restore = 0;
        for (const u of oldUsages.get(ingId) || []) {
          restore += convertUnit(u.qty, u.unit, ing.unit);
        }
        let deduct = 0;
        for (const u of newUsages.get(ingId) || []) {
          deduct += convertUnit(u.qty, u.unit, ing.unit);
        }
        tx.update(doc(db, 'ingredients', ingId), {
          currentStock: Number((ing.currentStock + restore - deduct).toFixed(4)),
          updatedAt: serverTimestamp(),
        });
      }

      // 2. Adjust Cash Accounts (reverse old, apply new)
      const runningAccBalances = new Map<string, number>();
      accSnaps.forEach((a, id) => runningAccBalances.set(id, a.currentBalance));

      if (oldAccKey && oldSale.paidAmount > 0) {
        const oldAccId = `acc_${oldSale.businessId}_${oldAccKey}`;
        runningAccBalances.set(oldAccId, (runningAccBalances.get(oldAccId) || 0) - oldSale.paidAmount);
        const revCtx = generateId('ctx');
        tx.set(doc(db, 'cashTransactions', revCtx), {
          id: revCtx,
          businessId: oldSale.businessId,
          ownerId: oldSale.ownerId,
          createdBy: oldSale.ownerId,
          date: newSaleDate,
          accountKey: oldAccKey,
          txType: 'sale_reversal',
          direction: 'out',
          amount: Number(oldSale.paidAmount.toFixed(2)),
          referenceId: oldSale.id,
          description: `সংশোধনের পূর্বে বাতিল (${oldSale.invoiceNumber})`.slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (newAccKey && effectivePaid > 0) {
        const newAccId = `acc_${oldSale.businessId}_${newAccKey}`;
        runningAccBalances.set(newAccId, (runningAccBalances.get(newAccId) || 0) + effectivePaid);
        const newCtx = generateId('ctx');
        tx.set(doc(db, 'cashTransactions', newCtx), {
          id: newCtx,
          businessId: oldSale.businessId,
          ownerId: oldSale.ownerId,
          createdBy: oldSale.ownerId,
          date: newSaleDate,
          accountKey: newAccKey,
          txType: 'sale',
          direction: 'in',
          amount: Number(effectivePaid.toFixed(2)),
          referenceId: oldSale.id,
          description: `সংশোধিত বিক্রি (${oldSale.invoiceNumber})`.slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      runningAccBalances.forEach((bal, aId) => {
        tx.update(doc(db, 'cashAccounts', aId), {
          currentBalance: Number(bal.toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      });

      // 3. Adjust Customers
      let finalCustomerId = newCustomerId;
      const runningCustomers = new Map<string, { totalSale: number; paidAmount: number; dueAmount: number }>();
      custSnaps.forEach((c, id) =>
        runningCustomers.set(id, { totalSale: c.totalSale, paidAmount: c.paidAmount, dueAmount: c.dueAmount })
      );

      if (oldSale.customerId && runningCustomers.has(oldSale.customerId)) {
        const c = runningCustomers.get(oldSale.customerId)!;
        c.totalSale = Math.max(0, c.totalSale - oldSale.netTotal);
        c.paidAmount = Math.max(0, c.paidAmount - oldSale.paidAmount);
        c.dueAmount = Math.max(0, c.dueAmount - oldSale.dueAmount);
      }

      if (dueAmount > 0 && !finalCustomerId) {
        finalCustomerId = generateId('cust');
        tx.set(
          doc(db, 'customers', finalCustomerId),
          stripUndefined({
            id: finalCustomerId,
            businessId: oldSale.businessId,
            ownerId: oldSale.ownerId,
            name: (newCustomerName || 'বাকি গ্রাহক').trim().slice(0, 150),
            phone: newCustomerPhone ? newCustomerPhone.trim().slice(0, 40) : undefined,
            totalSale: Number(netTotal.toFixed(2)),
            paidAmount: Number(effectivePaid.toFixed(2)),
            dueAmount: Number(dueAmount.toFixed(2)),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      } else if (finalCustomerId && runningCustomers.has(finalCustomerId)) {
        const c = runningCustomers.get(finalCustomerId)!;
        c.totalSale += netTotal;
        c.paidAmount += effectivePaid;
        c.dueAmount += dueAmount;
      }

      runningCustomers.forEach((c, id) => {
        tx.update(doc(db, 'customers', id), {
          totalSale: Number(c.totalSale.toFixed(2)),
          paidAmount: Number(c.paidAmount.toFixed(2)),
          dueAmount: Number(c.dueAmount.toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      });

      // 4. Update Sale header & replace SaleItems
      tx.update(doc(db, 'sales', oldSale.id), {
        saleDate: newSaleDate,
        subtotal: Number(subtotal.toFixed(2)),
        discount: Number(newDiscount.toFixed(2)),
        netTotal: Number(netTotal.toFixed(2)),
        totalCogs: Number(totalCogs.toFixed(2)),
        grossProfit: Number(grossProfit.toFixed(2)),
        paymentMethod: newPaymentMethod,
        paidAmount: Number(effectivePaid.toFixed(2)),
        dueAmount: Number(dueAmount.toFixed(2)),
        customerId: finalCustomerId || '',
        customerName: (newCustomerName || '').trim().slice(0, 150),
        customerPhone: (newCustomerPhone || '').trim().slice(0, 40),
        notes: (newNotes || '').trim().slice(0, 400),
        updatedAt: serverTimestamp(),
      });

      oldSaleItems.forEach((oldItem) => {
        tx.delete(doc(db, 'saleItems', oldItem.id));
      });

      newItems.forEach((line) => {
        const itemId = generateId('si');
        const lineTotal = line.quantity * line.sellingPrice;
        const lineCogs = line.quantity * line.unitCostAtSale;
        tx.set(doc(db, 'saleItems', itemId), {
          id: itemId,
          businessId: oldSale.businessId,
          ownerId: oldSale.ownerId,
          saleId: oldSale.id,
          saleDate: newSaleDate,
          productId: line.productId,
          productName: line.productName.slice(0, 150),
          unit: line.unit.slice(0, 40),
          quantity: Number(line.quantity),
          sellingPrice: Number(line.sellingPrice),
          lineTotal: Number(lineTotal.toFixed(2)),
          unitCostAtSale: Number(line.unitCostAtSale.toFixed(2)),
          lineCogs: Number(lineCogs.toFixed(2)),
          lineProfit: Number((lineTotal - lineCogs).toFixed(2)),
          status: 'completed',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sales/${oldSale.id}`);
  }
}

// =========================================================================
// Purchases (Increases Inventory, Weighted Avg Cost, Cash Out, Supplier Payable)
// =========================================================================

export async function recordPurchaseTransaction(params: {
  businessId: string;
  ownerId: string;
  purchaseDate: string;
  supplierId?: string;
  supplierName: string;
  invoiceNumber: string;
  items: {
    ingredientId: string;
    ingredientName: string;
    quantity: number;
    unit: UnitType;
    unitPrice: number;
  }[];
  paymentMethod: PaymentMethod;
  paidAmount: number;
  notes?: string;
}): Promise<void> {
  const {
    businessId,
    ownerId,
    purchaseDate,
    supplierId,
    supplierName,
    invoiceNumber,
    items,
    paymentMethod,
    paidAmount,
    notes,
  } = params;

  const purchaseId = generateId('pur');
  const totalAmount = items.reduce((acc, i) => acc + i.quantity * i.unitPrice, 0);
  const effectivePaid = paymentMethod === 'Due' ? 0 : Math.min(totalAmount, Math.max(0, paidAmount));
  const dueAmount = Math.max(0, totalAmount - effectivePaid);
  const finalInvoice = invoiceNumber.trim() || generateInvoiceNo('PUR');

  try {
    await runTransaction(db, async (tx) => {
      // READ PHASE
      const ingSnaps = new Map<string, Ingredient>();
      for (const item of items) {
        const snap = await tx.get(doc(db, 'ingredients', item.ingredientId));
        if (snap.exists()) ingSnaps.set(item.ingredientId, snap.data() as Ingredient);
      }

      const accKey: AccountKey | null = paymentMethod === 'Due' ? null : paymentMethod;
      const accSnap =
        accKey && effectivePaid > 0
          ? await tx.get(doc(db, 'cashAccounts', `acc_${businessId}_${accKey}`))
          : null;

      let targetSupplierId = supplierId;
      let existingSupplier: Supplier | null = null;
      if (targetSupplierId) {
        const sSnap = await tx.get(doc(db, 'suppliers', targetSupplierId));
        if (sSnap.exists()) existingSupplier = sSnap.data() as Supplier;
      } else if (dueAmount > 0 || supplierName.trim()) {
        targetSupplierId = generateId('sup');
      }

      // WRITE PHASE
      for (const item of items) {
        const ing = ingSnaps.get(item.ingredientId);
        if (!ing) continue;
        const addedInIngUnit = convertUnit(item.quantity, item.unit, ing.unit);
        const itemTotal = item.quantity * item.unitPrice;
        const unitCostInIngUnit = addedInIngUnit > 0 ? itemTotal / addedInIngUnit : ing.averageCost;

        const existingStockVal = Math.max(0, ing.currentStock) * ing.averageCost;
        const newStock = ing.currentStock + addedInIngUnit;
        const denom = Math.max(0, ing.currentStock) + addedInIngUnit;
        const newAvgCost = denom > 0 ? (existingStockVal + itemTotal) / denom : unitCostInIngUnit;

        tx.update(doc(db, 'ingredients', ing.id), {
          currentStock: Number(newStock.toFixed(4)),
          averageCost: Number(newAvgCost.toFixed(4)),
          lastPurchasePrice: Number(unitCostInIngUnit.toFixed(4)),
          updatedAt: serverTimestamp(),
        });
      }

      if (accSnap && accSnap.exists() && accKey && effectivePaid > 0) {
        const acc = accSnap.data() as CashAccount;
        tx.update(doc(db, 'cashAccounts', acc.id), {
          currentBalance: Number((acc.currentBalance - effectivePaid).toFixed(2)),
          updatedAt: serverTimestamp(),
        });

        const cashTxId = generateId('ctx');
        tx.set(doc(db, 'cashTransactions', cashTxId), {
          id: cashTxId,
          businessId,
          ownerId,
          createdBy: ownerId,
          date: purchaseDate,
          accountKey: accKey,
          txType: 'purchase',
          direction: 'out',
          amount: Number(effectivePaid.toFixed(2)),
          referenceId: purchaseId,
          description: `কাঁচামাল ক্রয় (${finalInvoice}) - ${supplierName}`.slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (targetSupplierId) {
        const supRef = doc(db, 'suppliers', targetSupplierId);
        if (existingSupplier) {
          tx.update(supRef, {
            totalPurchase: Number((existingSupplier.totalPurchase + totalAmount).toFixed(2)),
            paidAmount: Number((existingSupplier.paidAmount + effectivePaid).toFixed(2)),
            dueAmount: Number((existingSupplier.dueAmount + dueAmount).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(supRef, {
            id: targetSupplierId,
            businessId,
            ownerId,
            name: supplierName.trim().slice(0, 150),
            totalPurchase: Number(totalAmount.toFixed(2)),
            paidAmount: Number(effectivePaid.toFixed(2)),
            dueAmount: Number(dueAmount.toFixed(2)),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.set(
        doc(db, 'purchases', purchaseId),
        stripUndefined({
          id: purchaseId,
          businessId,
          ownerId,
          createdBy: ownerId,
          invoiceNumber: finalInvoice.slice(0, 64),
          purchaseDate,
          supplierId: targetSupplierId || undefined,
          supplierName: supplierName.trim().slice(0, 150),
          totalAmount: Number(totalAmount.toFixed(2)),
          paymentMethod,
          paidAmount: Number(effectivePaid.toFixed(2)),
          dueAmount: Number(dueAmount.toFixed(2)),
          notes: notes ? notes.trim().slice(0, 400) : undefined,
          status: 'completed',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      items.forEach((item) => {
        const piId = generateId('pi');
        const totalPrice = item.quantity * item.unitPrice;
        tx.set(doc(db, 'purchaseItems', piId), {
          id: piId,
          businessId,
          ownerId,
          purchaseId,
          purchaseDate,
          ingredientId: item.ingredientId,
          ingredientName: item.ingredientName.slice(0, 150),
          quantity: Number(item.quantity),
          unit: item.unit,
          unitPrice: Number(item.unitPrice),
          totalPrice: Number(totalPrice.toFixed(2)),
          status: 'completed',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `purchases/${purchaseId}`);
  }
}

export async function cancelPurchaseTransaction(
  purchase: Purchase,
  purchaseItems: PurchaseItem[]
): Promise<void> {
  if (purchase.status === 'cancelled') return;

  try {
    await runTransaction(db, async (tx) => {
      const ingSnaps = new Map<string, Ingredient>();
      for (const item of purchaseItems) {
        const snap = await tx.get(doc(db, 'ingredients', item.ingredientId));
        if (snap.exists()) ingSnaps.set(item.ingredientId, snap.data() as Ingredient);
      }

      const accKey: AccountKey | null = purchase.paymentMethod === 'Due' ? null : purchase.paymentMethod;
      const accSnap =
        accKey && purchase.paidAmount > 0
          ? await tx.get(doc(db, 'cashAccounts', `acc_${purchase.businessId}_${accKey}`))
          : null;

      const supSnap = purchase.supplierId ? await tx.get(doc(db, 'suppliers', purchase.supplierId)) : null;

      for (const item of purchaseItems) {
        const ing = ingSnaps.get(item.ingredientId);
        if (!ing) continue;
        const deduct = convertUnit(item.quantity, item.unit, ing.unit);
        tx.update(doc(db, 'ingredients', ing.id), {
          currentStock: Number((ing.currentStock - deduct).toFixed(4)),
          updatedAt: serverTimestamp(),
        });
      }

      if (accSnap && accSnap.exists() && accKey && purchase.paidAmount > 0) {
        const acc = accSnap.data() as CashAccount;
        tx.update(doc(db, 'cashAccounts', acc.id), {
          currentBalance: Number((acc.currentBalance + purchase.paidAmount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
        const cashTxId = generateId('ctx');
        tx.set(doc(db, 'cashTransactions', cashTxId), {
          id: cashTxId,
          businessId: purchase.businessId,
          ownerId: purchase.ownerId,
          createdBy: purchase.ownerId,
          date: todayISO(),
          accountKey: accKey,
          txType: 'purchase_reversal',
          direction: 'in',
          amount: Number(purchase.paidAmount.toFixed(2)),
          referenceId: purchase.id,
          description: `ক্রয় বাতিল রিফান্ড (${purchase.invoiceNumber})`.slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (supSnap && supSnap.exists()) {
        const sup = supSnap.data() as Supplier;
        tx.update(doc(db, 'suppliers', sup.id), {
          totalPurchase: Math.max(0, Number((sup.totalPurchase - purchase.totalAmount).toFixed(2))),
          paidAmount: Math.max(0, Number((sup.paidAmount - purchase.paidAmount).toFixed(2))),
          dueAmount: Math.max(0, Number((sup.dueAmount - purchase.dueAmount).toFixed(2))),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(doc(db, 'purchases', purchase.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });

      purchaseItems.forEach((pi) => {
        tx.update(doc(db, 'purchaseItems', pi.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchases/${purchase.id}`);
  }
}

// =========================================================================
// Expenses (Record, Edit, Reverse)
// =========================================================================

export async function recordExpense(params: {
  businessId: string;
  ownerId: string;
  expenseDate: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: ExpensePaymentMethod;
  notes?: string;
}): Promise<void> {
  const { businessId, ownerId, expenseDate, category, description, amount, paymentMethod, notes } = params;
  const expId = generateId('exp');
  const isPaid = paymentMethod !== 'Unpaid';

  try {
    await runTransaction(db, async (tx) => {
      const accSnap = isPaid
        ? await tx.get(doc(db, 'cashAccounts', `acc_${businessId}_${paymentMethod}`))
        : null;

      if (accSnap && accSnap.exists() && isPaid) {
        const acc = accSnap.data() as CashAccount;
        tx.update(doc(db, 'cashAccounts', acc.id), {
          currentBalance: Number((acc.currentBalance - amount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });

        const cashTxId = generateId('ctx');
        tx.set(doc(db, 'cashTransactions', cashTxId), {
          id: cashTxId,
          businessId,
          ownerId,
          createdBy: ownerId,
          date: expenseDate,
          accountKey: paymentMethod as AccountKey,
          txType: 'expense',
          direction: 'out',
          amount: Number(amount.toFixed(2)),
          referenceId: expId,
          description: `খরচ (${category.split(' (')[0]}): ${description}`.slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(
        doc(db, 'expenses', expId),
        stripUndefined({
          id: expId,
          businessId,
          ownerId,
          createdBy: ownerId,
          expenseDate,
          category: category.slice(0, 80),
          description: description.trim().slice(0, 250),
          amount: Number(amount.toFixed(2)),
          paymentMethod,
          isPaid,
          notes: notes ? notes.trim().slice(0, 400) : undefined,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `expenses/${expId}`);
  }
}

export async function reverseExpense(expense: Expense): Promise<void> {
  if (expense.status === 'reversed') return;

  try {
    await runTransaction(db, async (tx) => {
      const isPaid = expense.isPaid && expense.paymentMethod !== 'Unpaid';
      const accSnap = isPaid
        ? await tx.get(doc(db, 'cashAccounts', `acc_${expense.businessId}_${expense.paymentMethod}`))
        : null;

      if (accSnap && accSnap.exists() && isPaid) {
        const acc = accSnap.data() as CashAccount;
        tx.update(doc(db, 'cashAccounts', acc.id), {
          currentBalance: Number((acc.currentBalance + expense.amount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
        const cashTxId = generateId('ctx');
        tx.set(doc(db, 'cashTransactions', cashTxId), {
          id: cashTxId,
          businessId: expense.businessId,
          ownerId: expense.ownerId,
          createdBy: expense.ownerId,
          date: todayISO(),
          accountKey: expense.paymentMethod as AccountKey,
          txType: 'expense_reversal',
          direction: 'in',
          amount: Number(expense.amount.toFixed(2)),
          referenceId: expense.id,
          description: `খরচ বাতিল ফেরত: ${expense.description}`.slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(doc(db, 'expenses', expense.id), {
        status: 'reversed',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `expenses/${expense.id}`);
  }
}

export async function updateExpense(
  oldExpense: Expense,
  updated: {
    expenseDate: string;
    category: string;
    description: string;
    amount: number;
    paymentMethod: ExpensePaymentMethod;
    notes?: string;
  }
): Promise<void> {
  if (oldExpense.status === 'reversed') return;

  try {
    await runTransaction(db, async (tx) => {
      const oldPaid = oldExpense.isPaid && oldExpense.paymentMethod !== 'Unpaid';
      const newPaid = updated.paymentMethod !== 'Unpaid';

      const accIds = new Set<string>();
      if (oldPaid) accIds.add(`acc_${oldExpense.businessId}_${oldExpense.paymentMethod}`);
      if (newPaid) accIds.add(`acc_${oldExpense.businessId}_${updated.paymentMethod}`);

      const accMap = new Map<string, number>();
      for (const aId of accIds) {
        const snap = await tx.get(doc(db, 'cashAccounts', aId));
        if (snap.exists()) accMap.set(aId, (snap.data() as CashAccount).currentBalance);
      }

      if (oldPaid) {
        const id = `acc_${oldExpense.businessId}_${oldExpense.paymentMethod}`;
        accMap.set(id, (accMap.get(id) || 0) + oldExpense.amount);
        const revId = generateId('ctx');
        tx.set(doc(db, 'cashTransactions', revId), {
          id: revId,
          businessId: oldExpense.businessId,
          ownerId: oldExpense.ownerId,
          createdBy: oldExpense.ownerId,
          date: updated.expenseDate,
          accountKey: oldExpense.paymentMethod as AccountKey,
          txType: 'expense_reversal',
          direction: 'in',
          amount: Number(oldExpense.amount.toFixed(2)),
          referenceId: oldExpense.id,
          description: `খরচ সংশোধন (পূর্ববর্তী ফেরত): ${oldExpense.description}`.slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (newPaid) {
        const id = `acc_${oldExpense.businessId}_${updated.paymentMethod}`;
        accMap.set(id, (accMap.get(id) || 0) - updated.amount);
        const newCtxId = generateId('ctx');
        tx.set(doc(db, 'cashTransactions', newCtxId), {
          id: newCtxId,
          businessId: oldExpense.businessId,
          ownerId: oldExpense.ownerId,
          createdBy: oldExpense.ownerId,
          date: updated.expenseDate,
          accountKey: updated.paymentMethod as AccountKey,
          txType: 'expense',
          direction: 'out',
          amount: Number(updated.amount.toFixed(2)),
          referenceId: oldExpense.id,
          description: `সংশোধিত খরচ (${updated.category.split(' (')[0]}): ${updated.description}`.slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      accMap.forEach((bal, aId) => {
        tx.update(doc(db, 'cashAccounts', aId), {
          currentBalance: Number(bal.toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      });

      tx.update(doc(db, 'expenses', oldExpense.id), {
        expenseDate: updated.expenseDate,
        category: updated.category.slice(0, 80),
        description: updated.description.trim().slice(0, 250),
        amount: Number(updated.amount.toFixed(2)),
        paymentMethod: updated.paymentMethod,
        isPaid: newPaid,
        notes: (updated.notes || '').trim().slice(0, 400),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `expenses/${oldExpense.id}`);
  }
}

// =========================================================================
// Capital, Withdrawals, Cash Transfers & Opening Balances
// =========================================================================

export async function recordCapitalTransaction(params: {
  businessId: string;
  ownerId: string;
  date: string;
  capitalType: 'initial' | 'additional';
  ownerName: string;
  amount: number;
  paymentMethod: AccountKey;
  description?: string;
}): Promise<void> {
  const { businessId, ownerId, date, capitalType, ownerName, amount, paymentMethod, description } = params;
  const capId = generateId('cap');

  try {
    await runTransaction(db, async (tx) => {
      const accRef = doc(db, 'cashAccounts', `acc_${businessId}_${paymentMethod}`);
      const accSnap = await tx.get(accRef);
      if (accSnap.exists()) {
        const acc = accSnap.data() as CashAccount;
        tx.update(accRef, {
          currentBalance: Number((acc.currentBalance + amount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(
        doc(db, 'capitalTransactions', capId),
        stripUndefined({
          id: capId,
          businessId,
          ownerId,
          createdBy: ownerId,
          date,
          capitalType,
          ownerName: ownerName.trim().slice(0, 120),
          amount: Number(amount.toFixed(2)),
          paymentMethod,
          description: description ? description.trim().slice(0, 300) : undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      const cashTxId = generateId('ctx');
      tx.set(doc(db, 'cashTransactions', cashTxId), {
        id: cashTxId,
        businessId,
        ownerId,
        createdBy: ownerId,
        date,
        accountKey: paymentMethod,
        txType: 'capital',
        direction: 'in',
        amount: Number(amount.toFixed(2)),
        referenceId: capId,
        description: `মূলধন বিনিয়োগ (${capitalType === 'initial' ? 'প্রারম্ভিক' : 'অতিরিক্ত'}): ${ownerName}`.slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `capitalTransactions/${capId}`);
  }
}

export async function recordOwnerWithdrawal(params: {
  businessId: string;
  ownerId: string;
  date: string;
  amount: number;
  paymentMethod: AccountKey;
  reason: string;
}): Promise<void> {
  const { businessId, ownerId, date, amount, paymentMethod, reason } = params;
  const wdId = generateId('wd');

  try {
    await runTransaction(db, async (tx) => {
      const accRef = doc(db, 'cashAccounts', `acc_${businessId}_${paymentMethod}`);
      const accSnap = await tx.get(accRef);
      if (accSnap.exists()) {
        const acc = accSnap.data() as CashAccount;
        tx.update(accRef, {
          currentBalance: Number((acc.currentBalance - amount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'ownerWithdrawals', wdId), {
        id: wdId,
        businessId,
        ownerId,
        createdBy: ownerId,
        date,
        amount: Number(amount.toFixed(2)),
        paymentMethod,
        reason: reason.trim().slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const cashTxId = generateId('ctx');
      tx.set(doc(db, 'cashTransactions', cashTxId), {
        id: cashTxId,
        businessId,
        ownerId,
        createdBy: ownerId,
        date,
        accountKey: paymentMethod,
        txType: 'withdrawal',
        direction: 'out',
        amount: Number(amount.toFixed(2)),
        referenceId: wdId,
        description: `মালিকের উত্তোলন: ${reason}`.slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ownerWithdrawals/${wdId}`);
  }
}

export async function recordAccountTransfer(params: {
  businessId: string;
  ownerId: string;
  date: string;
  fromAccount: AccountKey;
  toAccount: AccountKey;
  amount: number;
  description?: string;
}): Promise<void> {
  const { businessId, ownerId, date, fromAccount, toAccount, amount, description } = params;
  if (fromAccount === toAccount) throw new Error('একই অ্যাকাউন্টে ট্রান্সফার করা যাবে না।');

  const cashTxId = generateId('ctx');
  try {
    await runTransaction(db, async (tx) => {
      const fromRef = doc(db, 'cashAccounts', `acc_${businessId}_${fromAccount}`);
      const toRef = doc(db, 'cashAccounts', `acc_${businessId}_${toAccount}`);
      const [fromSnap, toSnap] = await Promise.all([tx.get(fromRef), tx.get(toRef)]);

      if (fromSnap.exists()) {
        const f = fromSnap.data() as CashAccount;
        tx.update(fromRef, {
          currentBalance: Number((f.currentBalance - amount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }
      if (toSnap.exists()) {
        const t = toSnap.data() as CashAccount;
        tx.update(toRef, {
          currentBalance: Number((t.currentBalance + amount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'cashTransactions', cashTxId), {
        id: cashTxId,
        businessId,
        ownerId,
        createdBy: ownerId,
        date,
        accountKey: fromAccount,
        toAccountKey: toAccount,
        txType: 'transfer',
        direction: 'transfer',
        amount: Number(amount.toFixed(2)),
        description: (description || `${fromAccount} থেকে ${toAccount} ট্রান্সফার`).slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cashTransactions/${cashTxId}`);
  }
}

export async function updateAccountOpeningBalance(
  account: CashAccount,
  newOpeningBalance: number
): Promise<void> {
  try {
    const delta = newOpeningBalance - account.openingBalance;
    await updateDoc(doc(db, 'cashAccounts', account.id), {
      openingBalance: Number(newOpeningBalance.toFixed(2)),
      currentBalance: Number((account.currentBalance + delta).toFixed(2)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `cashAccounts/${account.id}`);
  }
}

// =========================================================================
// Customer & Supplier Due Settlements
// =========================================================================

export async function recordDuePayment(params: {
  businessId: string;
  ownerId: string;
  partyType: 'customer' | 'supplier';
  partyId: string;
  date: string;
  amount: number;
  paymentMethod: AccountKey;
  referenceInvoice?: string;
  notes?: string;
}): Promise<void> {
  const { businessId, ownerId, partyType, partyId, date, amount, paymentMethod, referenceInvoice, notes } = params;
  const payId = generateId('pay');

  try {
    await runTransaction(db, async (tx) => {
      const partyRef = doc(db, partyType === 'customer' ? 'customers' : 'suppliers', partyId);
      const accRef = doc(db, 'cashAccounts', `acc_${businessId}_${paymentMethod}`);
      const [partySnap, accSnap] = await Promise.all([tx.get(partyRef), tx.get(accRef)]);

      if (!partySnap.exists()) throw new Error('সদস্য খুঁজে পাওয়া যায়নি।');

      let partyName = '';
      if (partyType === 'customer') {
        const cust = partySnap.data() as Customer;
        partyName = cust.name;
        const applied = Math.min(amount, cust.dueAmount);
        tx.update(partyRef, {
          paidAmount: Number((cust.paidAmount + applied).toFixed(2)),
          dueAmount: Math.max(0, Number((cust.dueAmount - applied).toFixed(2))),
          updatedAt: serverTimestamp(),
        });
      } else {
        const sup = partySnap.data() as Supplier;
        partyName = sup.name;
        const applied = Math.min(amount, sup.dueAmount);
        tx.update(partyRef, {
          paidAmount: Number((sup.paidAmount + applied).toFixed(2)),
          dueAmount: Math.max(0, Number((sup.dueAmount - applied).toFixed(2))),
          updatedAt: serverTimestamp(),
        });
      }

      if (accSnap.exists()) {
        const acc = accSnap.data() as CashAccount;
        const nextBalance = partyType === 'customer' ? acc.currentBalance + amount : acc.currentBalance - amount;
        tx.update(accRef, {
          currentBalance: Number(nextBalance.toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(
        doc(db, 'duePayments', payId),
        stripUndefined({
          id: payId,
          businessId,
          ownerId,
          createdBy: ownerId,
          partyType,
          partyId,
          partyName: partyName.slice(0, 150),
          referenceInvoice: referenceInvoice ? referenceInvoice.slice(0, 64) : undefined,
          date,
          amount: Number(amount.toFixed(2)),
          paymentMethod,
          notes: notes ? notes.trim().slice(0, 300) : undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      const cashTxId = generateId('ctx');
      tx.set(doc(db, 'cashTransactions', cashTxId), {
        id: cashTxId,
        businessId,
        ownerId,
        createdBy: ownerId,
        date,
        accountKey: paymentMethod,
        txType: partyType === 'customer' ? 'customer_payment' : 'supplier_payment',
        direction: partyType === 'customer' ? 'in' : 'out',
        amount: Number(amount.toFixed(2)),
        referenceId: payId,
        description:
          partyType === 'customer'
            ? `গ্রাহক বাকি আদায়: ${partyName}`.slice(0, 300)
            : `সরবরাহকারী দেনা পরিশোধ: ${partyName}`.slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `duePayments/${payId}`);
  }
}

// =========================================================================
// Daily Closing & Settings
// =========================================================================

export async function saveDailyClosing(params: {
  businessId: string;
  ownerId: string;
  date: string;
  openingCash: number;
  cashSales: number;
  otherCashReceived: number;
  cashExpenses: number;
  supplierCashPayments: number;
  ownerCashWithdrawals: number;
  expectedClosingCash: number;
  actualPhysicalCash: number;
  notes?: string;
}): Promise<void> {
  const {
    businessId,
    ownerId,
    date,
    openingCash,
    cashSales,
    otherCashReceived,
    cashExpenses,
    supplierCashPayments,
    ownerCashWithdrawals,
    expectedClosingCash,
    actualPhysicalCash,
    notes,
  } = params;
  const closingId = `dc_${businessId}_${date}`;
  const cashDifference = Number((actualPhysicalCash - expectedClosingCash).toFixed(2));

  try {
    const ref = doc(db, 'dailyClosings', closingId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        openingCash: Number(openingCash.toFixed(2)),
        cashSales: Number(cashSales.toFixed(2)),
        otherCashReceived: Number(otherCashReceived.toFixed(2)),
        cashExpenses: Number(cashExpenses.toFixed(2)),
        supplierCashPayments: Number(supplierCashPayments.toFixed(2)),
        ownerCashWithdrawals: Number(ownerCashWithdrawals.toFixed(2)),
        expectedClosingCash: Number(expectedClosingCash.toFixed(2)),
        actualPhysicalCash: Number(actualPhysicalCash.toFixed(2)),
        cashDifference,
        notes: (notes || '').trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        stripUndefined({
          id: closingId,
          businessId,
          ownerId,
          createdBy: ownerId,
          date,
          openingCash: Number(openingCash.toFixed(2)),
          cashSales: Number(cashSales.toFixed(2)),
          otherCashReceived: Number(otherCashReceived.toFixed(2)),
          cashExpenses: Number(cashExpenses.toFixed(2)),
          supplierCashPayments: Number(supplierCashPayments.toFixed(2)),
          ownerCashWithdrawals: Number(ownerCashWithdrawals.toFixed(2)),
          expectedClosingCash: Number(expectedClosingCash.toFixed(2)),
          actualPhysicalCash: Number(actualPhysicalCash.toFixed(2)),
          cashDifference,
          notes: notes ? notes.trim().slice(0, 300) : undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `dailyClosings/${closingId}`);
  }
}

export async function updateBusinessSettings(
  businessId: string,
  updates: Partial<
    Pick<
      Business,
      | 'name'
      | 'ownerName'
      | 'address'
      | 'phone'
      | 'currency'
      | 'openingDate'
      | 'defaultPaymentMethod'
      | 'lowStockAlertEnabled'
      | 'taxRate'
      | 'invoiceFooter'
    >
  >
): Promise<void> {
  try {
    await updateDoc(
      doc(db, 'businesses', businessId),
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `businesses/${businessId}`);
  }
}

// =========================================================================
// Optional Demo Mode Seeder & Reset (Strictly user-triggered)
// =========================================================================

export async function loadOptionalDemoData(params: {
  business: Business;
  products: Product[];
  ingredients: Ingredient[];
  recipes: Recipe[];
  recipeItems: RecipeItem[];
}): Promise<void> {
  const { business, products, ingredients, recipes, recipeItems } = params;
  const businessId = business.id;
  const ownerId = business.ownerId;

  try {
    // 1. Record Initial Capital (৳25,000 Cash + ৳15,000 bKash)
    await recordCapitalTransaction({
      businessId,
      ownerId,
      date: offsetDateISO(-6),
      capitalType: 'initial',
      ownerName: business.ownerName,
      amount: 25000,
      paymentMethod: 'Cash',
      description: 'ব্যবসা শুরুর প্রারম্ভিক মূলধন (নগদ)',
    });
    await recordCapitalTransaction({
      businessId,
      ownerId,
      date: offsetDateISO(-6),
      capitalType: 'additional',
      ownerName: business.ownerName,
      amount: 15000,
      paymentMethod: 'bKash',
      description: 'মোবাইল ব্যাংকিং ফান্ড',
    });

    // 2. Record Starter Ingredient Purchases
    const purchaseItems = ingredients.slice(0, 9).map((ing) => {
      const qty = ing.unit === 'gram' ? 2000 : ing.unit === 'milliliter' ? 5000 : 100;
      return {
        ingredientId: ing.id,
        ingredientName: ing.name,
        quantity: qty,
        unit: ing.unit,
        unitPrice: ing.averageCost,
      };
    });

    if (purchaseItems.length > 0) {
      await recordPurchaseTransaction({
        businessId,
        ownerId,
        purchaseDate: offsetDateISO(-5),
        supplierName: 'সবুজ অর্গানিক মার্কেট',
        invoiceNumber: 'PUR-DEMO-101',
        items: purchaseItems,
        paymentMethod: 'Cash',
        paidAmount: 4500,
        notes: 'নমুনা কাঁচামাল ক্রয়',
      });
    }

    // 3. Record Realistic Daily Sales across last 5 days
    const p1 = products[0];
    const p2 = products[1];
    const p3 = products[2];
    if (p1 && p2 && p3) {
      const demoDays = [
        { delta: -4, q1: 12, q2: 6, q3: 4, method: 'Cash' as PaymentMethod },
        { delta: -3, q1: 15, q2: 8, q3: 5, method: 'bKash' as PaymentMethod },
        { delta: -2, q1: 14, q2: 7, q3: 6, method: 'Cash' as PaymentMethod },
        { delta: -1, q1: 18, q2: 9, q3: 7, method: 'Nagad' as PaymentMethod },
        { delta: 0, q1: 10, q2: 5, q3: 3, method: 'Cash' as PaymentMethod },
      ];

      for (const day of demoDays) {
        await recordSaleTransaction({
          businessId,
          ownerId,
          saleDate: offsetDateISO(day.delta),
          items: [
            { productId: p1.id, productName: p1.name, unit: p1.unit, quantity: day.q1, sellingPrice: p1.sellingPrice, unitCostAtSale: p1.estimatedCost },
            { productId: p2.id, productName: p2.name, unit: p2.unit, quantity: day.q2, sellingPrice: p2.sellingPrice, unitCostAtSale: p2.estimatedCost },
            { productId: p3.id, productName: p3.name, unit: p3.unit, quantity: day.q3, sellingPrice: p3.sellingPrice, unitCostAtSale: p3.estimatedCost },
          ],
          discount: 0,
          paymentMethod: day.method,
          paidAmount: day.q1 * p1.sellingPrice + day.q2 * p2.sellingPrice + day.q3 * p3.sellingPrice,
          notes: 'নমুনা দৈনিক বিক্রি',
          recipes,
          recipeItems,
        });
      }
    }

    // 4. Record Sample Operating Expenses
    await recordExpense({
      businessId,
      ownerId,
      expenseDate: offsetDateISO(-3),
      category: 'প্যাকেজিং (Packaging)',
      description: 'ব্রেকফাস্ট বক্স ও পেপার ব্যাগ',
      amount: 450,
      paymentMethod: 'Cash',
    });
    await recordExpense({
      businessId,
      ownerId,
      expenseDate: offsetDateISO(-1),
      category: 'ডেলিভারি (Delivery)',
      description: 'সকালের হোম ডেলিভারি খরচ',
      amount: 320,
      paymentMethod: 'bKash',
    });
    await recordExpense({
      businessId,
      ownerId,
      expenseDate: todayISO(),
      category: 'বিদ্যুৎ বিল (Electricity)',
      description: 'দোকানের দৈনিক বিদ্যুৎ ও গ্যাস',
      amount: 180,
      paymentMethod: 'Cash',
    });

    await updateDoc(doc(db, 'businesses', businessId), {
      isDemoMode: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${businessId}`);
  }
}

export async function clearAllBusinessTransactions(businessId: string, ownerId: string): Promise<void> {
  const collectionsToClear = [
    'sales',
    'saleItems',
    'purchases',
    'purchaseItems',
    'expenses',
    'capitalTransactions',
    'ownerWithdrawals',
    'cashTransactions',
    'customers',
    'suppliers',
    'duePayments',
    'stockAdjustments',
    'dailyClosings',
  ];

  try {
    for (const colName of collectionsToClear) {
      const q = query(
        collection(db, colName),
        where('ownerId', '==', ownerId),
        where('businessId', '==', businessId)
      );
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        await deleteDoc(d.ref);
      }
    }

    // Reset cashAccounts & ingredients stock to 0
    const accSnap = await getDocs(
      query(collection(db, 'cashAccounts'), where('ownerId', '==', ownerId), where('businessId', '==', businessId))
    );
    for (const d of accSnap.docs) {
      await updateDoc(d.ref, {
        openingBalance: 0,
        currentBalance: 0,
        updatedAt: serverTimestamp(),
      });
    }

    const ingSnap = await getDocs(
      query(collection(db, 'ingredients'), where('ownerId', '==', ownerId), where('businessId', '==', businessId))
    );
    for (const d of ingSnap.docs) {
      await updateDoc(d.ref, {
        openingStock: 0,
        currentStock: 0,
        updatedAt: serverTimestamp(),
      });
    }

    await updateDoc(doc(db, 'businesses', businessId), {
      isDemoMode: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${businessId}`);
  }
}
