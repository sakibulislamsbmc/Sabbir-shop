import { Ingredient, Product, Recipe, RecipeItem, UnitType } from '../types/accounting';

export const UNIT_LABELS: Record<UnitType, string> = {
  gram: 'গ্রাম (g)',
  kilogram: 'কেজি (kg)',
  milliliter: 'মিলিলিটার (ml)',
  liter: 'লিটার (L)',
  piece: 'পিস (Piece)',
  packet: 'প্যাকেট (Packet)',
};

export const UNIT_SHORT: Record<UnitType, string> = {
  gram: 'g',
  kilogram: 'kg',
  milliliter: 'ml',
  liter: 'L',
  piece: 'pcs',
  packet: 'pkt',
};

export const ALL_UNITS: UnitType[] = ['gram', 'kilogram', 'milliliter', 'liter', 'piece', 'packet'];

const UNIT_GROUPS: Record<UnitType, 'mass' | 'volume' | 'piece' | 'packet'> = {
  gram: 'mass',
  kilogram: 'mass',
  milliliter: 'volume',
  liter: 'volume',
  piece: 'piece',
  packet: 'packet',
};

export function canConvertUnit(from: UnitType, to: UnitType): boolean {
  return UNIT_GROUPS[from] === UNIT_GROUPS[to];
}

export function getCompatibleUnits(baseUnit: UnitType): UnitType[] {
  const grp = UNIT_GROUPS[baseUnit];
  return ALL_UNITS.filter((u) => UNIT_GROUPS[u] === grp);
}

export function convertUnit(quantity: number, from: UnitType, to: UnitType): number {
  if (!canConvertUnit(from, to)) {
    throw new Error(`অসামঞ্জস্যপূর্ণ ইউনিট রূপান্তর: ${UNIT_LABELS[from]} থেকে ${UNIT_LABELS[to]} রূপান্তর করা সম্ভব নয়।`);
  }
  if (from === to) return quantity;

  // Mass conversions
  if (from === 'gram' && to === 'kilogram') return quantity / 1000;
  if (from === 'kilogram' && to === 'gram') return quantity * 1000;

  // Volume conversions
  if (from === 'milliliter' && to === 'liter') return quantity / 1000;
  if (from === 'liter' && to === 'milliliter') return quantity * 1000;

  return quantity;
}

export interface RecipeLineCostBreakdown {
  item: RecipeItem;
  ingredient: Ingredient | undefined;
  effectiveQtyInRecipeUnit: number;
  qtyInStockUnit: number;
  lineCost: number;
  unitError: string | null;
}

export interface ProductCostBreakdown {
  product: Product;
  recipe: Recipe | undefined;
  lines: RecipeLineCostBreakdown[];
  recipeIngredientCost: number;
  packagingCost: number;
  otherDirectCost: number;
  totalUnitCost: number;
  grossProfitPerUnit: number;
  grossMarginPercent: number;
  makeableUnits: number | null;
}

export function calculateProductCost(
  product: Product,
  recipes: Recipe[],
  recipeItems: RecipeItem[],
  ingredients: Ingredient[]
): ProductCostBreakdown {
  const recipe = recipes.find((r) => r.productId === product.id);
  const items = recipe ? recipeItems.filter((ri) => ri.recipeId === recipe.id) : [];

  let recipeIngredientCost = 0;
  let makeableUnits: number | null = null;

  const lines: RecipeLineCostBreakdown[] = items.map((item) => {
    const ing = ingredients.find((i) => i.id === item.ingredientId);
    const wastageFactor = 1 + (Number(item.wastagePercent) || 0) / 100;
    const effectiveQty = item.quantity * wastageFactor;

    if (!ing) {
      return {
        item,
        ingredient: undefined,
        effectiveQtyInRecipeUnit: effectiveQty,
        qtyInStockUnit: 0,
        lineCost: 0,
        unitError: 'উপাদানটি ইনভেন্টরিতে পাওয়া যায়নি',
      };
    }

    if (!canConvertUnit(item.unit, ing.unit)) {
      return {
        item,
        ingredient: ing,
        effectiveQtyInRecipeUnit: effectiveQty,
        qtyInStockUnit: 0,
        lineCost: 0,
        unitError: `${item.unit} ও ${ing.unit} ইউনিট মিলছে না`,
      };
    }

    const qtyInStockUnit = convertUnit(effectiveQty, item.unit, ing.unit);
    const lineCost = qtyInStockUnit * ing.averageCost;
    recipeIngredientCost += lineCost;

    if (qtyInStockUnit > 0) {
      const possible = Math.max(0, Math.floor(ing.currentStock / qtyInStockUnit));
      makeableUnits = makeableUnits === null ? possible : Math.min(makeableUnits, possible);
    }

    return {
      item,
      ingredient: ing,
      effectiveQtyInRecipeUnit: effectiveQty,
      qtyInStockUnit,
      lineCost,
      unitError: null,
    };
  });

  const packagingCost = recipe ? recipe.packagingCost : 0;
  const otherDirectCost = recipe ? recipe.otherDirectCost : 0;

  // If no recipe items exist yet, fall back to product.estimatedCost
  const totalUnitCost =
    items.length > 0 || recipe
      ? recipeIngredientCost + packagingCost + otherDirectCost
      : product.estimatedCost;

  const grossProfitPerUnit = product.sellingPrice - totalUnitCost;
  const grossMarginPercent = product.sellingPrice > 0 ? (grossProfitPerUnit / product.sellingPrice) * 100 : 0;

  return {
    product,
    recipe,
    lines,
    recipeIngredientCost,
    packagingCost,
    otherDirectCost,
    totalUnitCost,
    grossProfitPerUnit,
    grossMarginPercent,
    makeableUnits,
  };
}
