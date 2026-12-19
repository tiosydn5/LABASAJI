/**
 * LabaSaji HPP & Multi-Channel Auto-Pricing Engine
 * Handles unit conversions, yield factor math, sub-recipe batch costing,
 * menu HPP calculation, reverse-markup Ojol pricing, and cascading price-change impact detection.
 */

import { getAll, getSettings, put, bulkPut } from './db.js';
import { calculateMenuMargin } from './utils.js';

export const INGREDIENT_CATEGORIES = ['Bahan Utama', 'Bumbu', 'Kemasan', 'Lainnya'];
export const PURCHASE_UNITS = ['kg', 'gr', 'liter', 'ml', 'pcs', 'pack'];
export const USAGE_UNITS = ['gr', 'ml', 'pcs'];
export const SUBRECIPE_YIELD_UNITS = ['gr', 'ml', 'porsi'];

/**
 * Safely parse a finite number with fallback.
 */
export function safeNum(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Return conversion factor from purchase unit to usage unit.
 */
export function getConversionFactor(purchaseUnit, usageUnit) {
  if (purchaseUnit === 'kg' && usageUnit === 'gr') return 1000;
  if (purchaseUnit === 'liter' && usageUnit === 'ml') return 1000;
  return 1;
}

/**
 * Suggest the default usage unit for a given purchase unit.
 */
export function getDefaultUsageUnit(purchaseUnit) {
  if (purchaseUnit === 'kg' || purchaseUnit === 'gr') return 'gr';
  if (purchaseUnit === 'liter' || purchaseUnit === 'ml') return 'ml';
  return 'pcs';
}

/**
 * Calculate effective usable quantity and unit cost for an ingredient.
 * Formula:
 *   effectiveQty = purchaseQty * conversionFactor * (yieldPercent / 100)
 *   unitCost = purchasePrice / effectiveQty
 */
export function calculateIngredientCost({
  purchasePrice,
  purchaseQty,
  purchaseUnit = 'kg',
  usageUnit = 'gr',
  yieldPercent = 100,
}) {
  const price = Math.max(0, safeNum(purchasePrice, 0));
  const qty = Math.max(0, safeNum(purchaseQty, 0));
  const yieldPct = Math.min(100, Math.max(0, safeNum(yieldPercent, 100)));
  const conversionFactor = getConversionFactor(purchaseUnit, usageUnit);

  const rawQty = qty * conversionFactor;
  const effectiveQty = rawQty * (yieldPct / 100);
  const unitCost = effectiveQty > 0 ? Math.round((price / effectiveQty) * 100) / 100 : 0;

  return {
    conversionFactor,
    rawQty: Math.round(rawQty * 100) / 100,
    effectiveQty: Math.round(effectiveQty * 100) / 100,
    unitCost,
  };
}

/**
 * Determine stock badge status for an ingredient.
 */
export function getStockStatus(stock, minStock) {
  const s = safeNum(stock, 0);
  const m = safeNum(minStock, 0);
  if (s <= 0) return { key: 'habis', label: 'Habis', pillClass: 'ls-pill ls-pill-boncos' };
  if (s <= m) return { key: 'tipis', label: 'Tipis', pillClass: 'ls-pill ls-pill-waspada' };
  return { key: 'aman', label: 'Aman', pillClass: 'ls-pill ls-pill-sehat' };
}

/**
 * Calculate batch total cost and per-unit cost for a sub-recipe.
 */
export function calculateSubRecipeCost(subRecipe, ingredientsMap) {
  const items = Array.isArray(subRecipe?.items) ? subRecipe.items : [];
  let rawTotal = 0;
  const itemBreakdown = items.map((item) => {
    const ing = ingredientsMap.get(item.ingredientId);
    const qty = Math.max(0, safeNum(item.qty, 0));
    const unitCost = ing ? safeNum(ing.unitCost, 0) : 0;
    const subtotal = qty * unitCost;
    rawTotal += subtotal;
    return {
      ingredientId: item.ingredientId,
      name: ing?.name || 'Bahan terhapus',
      usageUnit: ing?.usageUnit || '',
      qty,
      unitCost,
      subtotal: Math.round(subtotal),
    };
  });

  const totalCost = Math.round(rawTotal);
  const yieldQty = Math.max(0, safeNum(subRecipe?.yieldQty, 0));
  const unitCost = yieldQty > 0 ? Math.round((rawTotal / yieldQty) * 100) / 100 : 0;

  return {
    totalCost,
    unitCost,
    itemBreakdown,
  };
}

/**
 * Calculate menu HPP per portion from ingredients, sub-recipes, packaging, and overhead.
 */
export function calculateMenuHpp(menu, ingredientsMap, subRecipesMap) {
  const items = Array.isArray(menu?.items) ? menu.items : [];
  const portions = Math.max(1, safeNum(menu?.portions, 1));
  let recipeBatchRaw = 0;

  const itemBreakdown = items.map((item) => {
    const qty = Math.max(0, safeNum(item.qty, 0));
    let ref = null;
    let unit = '';
    if (item.type === 'subRecipe') {
      ref = subRecipesMap.get(item.refId);
      unit = ref?.yieldUnit || '';
    } else {
      ref = ingredientsMap.get(item.refId);
      unit = ref?.usageUnit || '';
    }
    const unitCost = ref ? safeNum(ref.unitCost, 0) : 0;
    const subtotal = qty * unitCost;
    recipeBatchRaw += subtotal;
    return {
      type: item.type || 'ingredient',
      refId: item.refId,
      name: ref?.name || 'Item terhapus',
      unit,
      qty,
      unitCost,
      subtotal: Math.round(subtotal),
    };
  });

  const recipeBatchCost = Math.round(recipeBatchRaw);
  const recipeCostPerPortion = recipeBatchRaw / portions;
  const packagingCost = Math.max(0, safeNum(menu?.packagingCost, 0));
  const overheadCost = Math.max(0, safeNum(menu?.overheadCost, 0));
  const hpp = Math.round(recipeCostPerPortion + packagingCost + overheadCost);

  return {
    portions,
    recipeBatchCost,
    recipeCostPerPortion: Math.round(recipeCostPerPortion),
    packagingCost,
    overheadCost,
    hpp,
    itemBreakdown,
  };
}

/**
 * Reverse-markup Auto-Pricing for a specific sales channel.
 * Formula:
 *   Harga Jual = (HPP_Total + Target_Profit + Biaya_Tetap) / (1 - Komisi_Desimal)
 */
export function calculateSuggestedChannelPrice({
  hpp,
  targetMode = 'percent',
  targetValue = 60,
  channel,
  roundingStep = 500,
}) {
  const safeHpp = Math.max(0, safeNum(hpp, 0));
  const val = Math.max(0, safeNum(targetValue, 0));
  const targetProfit = targetMode === 'rp' ? val : safeHpp * (val / 100);

  const commissionPct = Math.min(95, Math.max(0, safeNum(channel?.commissionPercent, 0)));
  const commissionDecimal = commissionPct / 100;
  const fixedFee = Math.max(0, safeNum(channel?.fixedFee, 0));
  const denominator = 1 - commissionDecimal;

  if (safeHpp <= 0 && targetProfit <= 0) {
    return 0;
  }

  const rawPrice = denominator > 0 ? (safeHpp + targetProfit + fixedFee) / denominator : safeHpp + targetProfit + fixedFee;
  const step = safeNum(roundingStep, 500);
  if (step > 0) {
    return Math.ceil(rawPrice / step) * step;
  }
  return Math.round(rawPrice);
}

/**
 * Save an ingredient and cascade-recalculate all dependent sub-recipes and menus.
 * Returns impact summary for menus whose HPP changed (for Modal Impact Alert).
 */
export async function saveIngredientWithCascade(ingredientData, { isEdit = false } = {}) {
  const now = new Date().toISOString();
  const [existingIngredients, subRecipes, menus, settings] = await Promise.all([
    getAll('ingredients'),
    getAll('subRecipes'),
    getAll('menus'),
    getSettings(),
  ]);

  const prevIngredient = existingIngredients.find((i) => i.id === ingredientData.id) || null;
  const calc = calculateIngredientCost(ingredientData);

  const savedIngredient = {
    ...ingredientData,
    purchasePrice: Math.max(0, safeNum(ingredientData.purchasePrice, 0)),
    purchaseQty: Math.max(0, safeNum(ingredientData.purchaseQty, 0)),
    yieldPercent: Math.min(100, Math.max(1, safeNum(ingredientData.yieldPercent, 100))),
    unitCost: calc.unitCost,
    stock: Math.max(0, safeNum(ingredientData.stock, 0)),
    minStock: Math.max(0, safeNum(ingredientData.minStock, 0)),
    updatedAt: now,
  };

  await put('ingredients', savedIngredient);

  if (!isEdit || !prevIngredient) {
    return {
      savedIngredient,
      impactedMenus: [],
      updatedSubRecipesCount: 0,
      unitCostChanged: false,
    };
  }

  const unitCostChanged = Math.abs(safeNum(prevIngredient.unitCost, 0) - savedIngredient.unitCost) > 0.001;

  // Build updated ingredients map
  const ingredientsMap = new Map();
  existingIngredients.forEach((ing) => ingredientsMap.set(ing.id, ing));
  ingredientsMap.set(savedIngredient.id, savedIngredient);

  // Recalculate affected sub-recipes
  const updatedSubRecipes = [];
  const subRecipesMap = new Map();

  subRecipes.forEach((sr) => {
    const usesIngredient = (sr.items || []).some((item) => item.ingredientId === savedIngredient.id);
    if (usesIngredient) {
      const srCalc = calculateSubRecipeCost(sr, ingredientsMap);
      const updatedSr = {
        ...sr,
        totalCost: srCalc.totalCost,
        unitCost: srCalc.unitCost,
        updatedAt: now,
      };
      updatedSubRecipes.push(updatedSr);
      subRecipesMap.set(updatedSr.id, updatedSr);
    } else {
      subRecipesMap.set(sr.id, sr);
    }
  });

  if (updatedSubRecipes.length > 0) {
    await bulkPut('subRecipes', updatedSubRecipes);
  }

  const affectedSubIds = new Set(updatedSubRecipes.map((sr) => sr.id));

  // Recalculate affected menus & collect Impact Alert data
  const updatedMenus = [];
  const impactedMenus = [];
  const gofoodChannel = (settings.channels || []).find((c) => c.key === 'gofood') || {
    key: 'gofood',
    commissionPercent: 20,
    fixedFee: 1000,
  };
  const offlineChannel = (settings.channels || []).find((c) => c.key === 'offline') || {
    key: 'offline',
    commissionPercent: 0,
    fixedFee: 0,
  };

  menus.forEach((menu) => {
    const usesDirectly = (menu.items || []).some(
      (item) => item.type !== 'subRecipe' && item.refId === savedIngredient.id
    );
    const usesViaSub = (menu.items || []).some(
      (item) => item.type === 'subRecipe' && affectedSubIds.has(item.refId)
    );

    if (!usesDirectly && !usesViaSub) return;

    const oldHpp = Math.round(safeNum(menu.hpp, 0));
    const oldOffline = calculateMenuMargin(menu, 'offline', settings);
    const oldGofood = calculateMenuMargin(menu, 'gofood', settings);

    const hppCalc = calculateMenuHpp(menu, ingredientsMap, subRecipesMap);
    const newHpp = hppCalc.hpp;

    const updatedMenu = {
      ...menu,
      hpp: newHpp,
      updatedAt: now,
    };

    updatedMenus.push(updatedMenu);

    if (newHpp !== oldHpp) {
      const newOffline = calculateMenuMargin(updatedMenu, 'offline', settings);
      const newGofood = calculateMenuMargin(updatedMenu, 'gofood', settings);

      // Suggest price adjustment to preserve at least previous net profit (or 35% healthy margin)
      const targetNetProfit = Math.max(oldOffline.netProfit, Math.round(newHpp * 0.55));
      const suggestedOffline = calculateSuggestedChannelPrice({
        hpp: newHpp,
        targetMode: 'rp',
        targetValue: targetNetProfit,
        channel: offlineChannel,
        roundingStep: 500,
      });
      const suggestedGofood = calculateSuggestedChannelPrice({
        hpp: newHpp,
        targetMode: 'rp',
        targetValue: targetNetProfit,
        channel: gofoodChannel,
        roundingStep: 500,
      });

      impactedMenus.push({
        menuId: menu.id,
        menuName: menu.name,
        oldHpp,
        newHpp,
        hppDiff: newHpp - oldHpp,
        oldOffline,
        newOffline,
        oldGofood,
        newGofood,
        suggestedOffline,
        suggestedGofood,
      });
    }
  });

  if (updatedMenus.length > 0) {
    await bulkPut('menus', updatedMenus);
  }

  return {
    savedIngredient,
    prevIngredient,
    impactedMenus,
    updatedSubRecipesCount: updatedSubRecipes.length,
    unitCostChanged,
  };
}

/**
 * Save a sub-recipe and cascade-recalculate dependent menus.
 */
export async function saveSubRecipeWithCascade(subRecipeData) {
  const now = new Date().toISOString();
  const [ingredients, subRecipes, menus] = await Promise.all([
    getAll('ingredients'),
    getAll('subRecipes'),
    getAll('menus'),
  ]);

  const ingredientsMap = new Map(ingredients.map((i) => [i.id, i]));
  const calc = calculateSubRecipeCost(subRecipeData, ingredientsMap);

  const savedSubRecipe = {
    ...subRecipeData,
    yieldQty: Math.max(1, safeNum(subRecipeData.yieldQty, 1)),
    totalCost: calc.totalCost,
    unitCost: calc.unitCost,
    updatedAt: now,
  };

  await put('subRecipes', savedSubRecipe);

  const subRecipesMap = new Map(subRecipes.map((sr) => [sr.id, sr]));
  subRecipesMap.set(savedSubRecipe.id, savedSubRecipe);

  const updatedMenus = [];
  menus.forEach((menu) => {
    const usesSub = (menu.items || []).some(
      (item) => item.type === 'subRecipe' && item.refId === savedSubRecipe.id
    );
    if (!usesSub) return;

    const hppCalc = calculateMenuHpp(menu, ingredientsMap, subRecipesMap);
    if (hppCalc.hpp !== Math.round(safeNum(menu.hpp, 0))) {
      updatedMenus.push({
        ...menu,
        hpp: hppCalc.hpp,
        updatedAt: now,
      });
    }
  });

  if (updatedMenus.length > 0) {
    await bulkPut('menus', updatedMenus);
  }

  return {
    savedSubRecipe,
    updatedMenusCount: updatedMenus.length,
  };
}
