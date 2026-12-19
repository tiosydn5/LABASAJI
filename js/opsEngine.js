/**
 * LabaSaji Operational Engine (Phase 3)
 * Handles POS transaction financial math, proportional auto-deduct stock (including sub-recipes),
 * stock restoration on cancel/delete, and automatic restock + expense logging.
 */

import { getAll, getById, getSettings, put, bulkPut, deleteById } from './db.js';
import { calculateIngredientCost, safeNum } from './hppEngine.js';
import { generateId, getChannelConfig } from './utils.js';

export const EXPENSE_CATEGORIES = [
  'Belanja Bahan',
  'Kemasan',
  'Gas/Listrik/Air',
  'Gaji',
  'Sewa',
  'Lainnya',
];

export const PAYMENT_METHODS = ['Tunai', 'QRIS', 'Transfer', 'Kasbon'];

/**
 * Compute total ingredient deductions needed for a list of cart items.
 * Resolves both direct ingredients and proportional sub-recipe ingredients safely.
 * Returns Map<ingredientId, qtyToDeduct>.
 */
export function calculateIngredientDeductions(cartItems, menusMap, subRecipesMap) {
  const deductions = new Map();

  const addDeduction = (ingredientId, amount) => {
    if (!ingredientId) return;
    const safeAmt = safeNum(amount, 0);
    if (safeAmt <= 0) return;
    const prev = deductions.get(ingredientId) || 0;
    deductions.set(ingredientId, prev + safeAmt);
  };

  (cartItems || []).forEach((cartItem) => {
    const menu = menusMap.get(cartItem.menuId);
    const soldQty = Math.max(0, safeNum(cartItem.qty, 0));
    if (!menu || soldQty <= 0) return;

    const portions = Math.max(1, safeNum(menu.portions, 1));
    const recipeItems = Array.isArray(menu.items) ? menu.items : [];

    recipeItems.forEach((recItem) => {
      const qtyPerRecipe = Math.max(0, safeNum(recItem.qty, 0));
      if (qtyPerRecipe <= 0 || !recItem.refId) return;

      const qtyUsedForOrder = (qtyPerRecipe / portions) * soldQty;

      if (recItem.type === 'subRecipe') {
        const sub = subRecipesMap.get(recItem.refId);
        if (!sub) return;
        const yieldQty = safeNum(sub.yieldQty, 0);
        if (yieldQty <= 0) return;

        const batchRatio = qtyUsedForOrder / yieldQty;
        const subItems = Array.isArray(sub.items) ? sub.items : [];
        subItems.forEach((subIng) => {
          const subQty = Math.max(0, safeNum(subIng.qty, 0));
          if (subQty > 0 && subIng.ingredientId) {
            addDeduction(subIng.ingredientId, subQty * batchRatio);
          }
        });
      } else {
        addDeduction(recItem.refId, qtyUsedForOrder);
      }
    });
  });

  // Clean rounding to 2 decimals
  deductions.forEach((val, key) => {
    deductions.set(key, Math.round(val * 100) / 100);
  });

  return deductions;
}

/**
 * Calculate channel fee & financial totals for a POS order.
 */
export function calculateOrderFinancials(cartItems, channelKey, settings) {
  const totalRevenue = Math.round(
    (cartItems || []).reduce((sum, item) => sum + safeNum(item.price, 0) * safeNum(item.qty, 0), 0)
  );
  const totalHpp = Math.round(
    (cartItems || []).reduce((sum, item) => sum + safeNum(item.hpp, 0) * safeNum(item.qty, 0), 0)
  );

  const channelCfg = getChannelConfig(settings, channelKey);
  const commissionPct = Math.min(95, Math.max(0, safeNum(channelCfg?.commissionPercent, 0)));
  const fixedFee = totalRevenue > 0 ? Math.max(0, safeNum(channelCfg?.fixedFee, 0)) : 0;
  const channelFee = totalRevenue > 0 ? Math.round(totalRevenue * (commissionPct / 100) + fixedFee) : 0;
  const netProfit = totalRevenue - totalHpp - channelFee;

  return {
    totalRevenue,
    totalHpp,
    channelFee,
    netProfit,
  };
}

/**
 * Save a POS transaction to IndexedDB and auto-deduct ingredient stocks.
 */
export async function saveTransactionWithStockDeduct({
  channel = 'offline',
  cartItems = [],
  paymentMethod = 'Tunai',
  customerName = '',
  customerPhone = '',
  cashReceived = 0,
}) {
  const now = new Date().toISOString();
  const [settings, ingredients, subRecipes, menus] = await Promise.all([
    getSettings(),
    getAll('ingredients'),
    getAll('subRecipes'),
    getAll('menus'),
  ]);

  const ingredientsMap = new Map(ingredients.map((i) => [i.id, i]));
  const subRecipesMap = new Map(subRecipes.map((s) => [s.id, s]));
  const menusMap = new Map(menus.map((m) => [m.id, m]));

  const normalizedItems = cartItems
    .filter((item) => safeNum(item.qty, 0) > 0)
    .map((item) => ({
      menuId: item.menuId,
      name: item.name,
      qty: Math.round(safeNum(item.qty, 0)),
      price: Math.round(safeNum(item.price, 0)),
      hpp: Math.round(safeNum(item.hpp, 0)),
    }));

  if (normalizedItems.length === 0) {
    throw new Error('Keranjang masih kosong.');
  }

  const financials = calculateOrderFinancials(normalizedItems, channel, settings);
  const deductionsMap = calculateIngredientDeductions(normalizedItems, menusMap, subRecipesMap);

  const updatedIngredients = [];
  const stockDeductions = [];
  const newlyLowStock = [];

  deductionsMap.forEach((deductQty, ingId) => {
    const ing = ingredientsMap.get(ingId);
    if (!ing) return;

    const prevStock = safeNum(ing.stock, 0);
    const nextStock = Math.max(0, Math.round((prevStock - deductQty) * 100) / 100);
    const actualDeducted = Math.round((prevStock - nextStock) * 100) / 100;

    stockDeductions.push({
      ingredientId: ingId,
      name: ing.name,
      qty: deductQty,
      actualDeducted,
      usageUnit: ing.usageUnit,
    });

    updatedIngredients.push({
      ...ing,
      stock: nextStock,
      updatedAt: now,
    });

    const minStock = safeNum(ing.minStock, 0);
    if (nextStock <= minStock) {
      newlyLowStock.push({
        id: ing.id,
        name: ing.name,
        stock: nextStock,
        minStock,
        usageUnit: ing.usageUnit,
      });
    }
  });

  const isPaid = paymentMethod !== 'Kasbon';
  const transaction = {
    id: generateId('tx'),
    date: now,
    channel,
    items: normalizedItems,
    totalRevenue: financials.totalRevenue,
    totalHpp: financials.totalHpp,
    channelFee: financials.channelFee,
    netProfit: financials.netProfit,
    paymentMethod,
    customerName: String(customerName || '').trim(),
    customerPhone: String(customerPhone || '').trim(),
    cashReceived: paymentMethod === 'Tunai' ? Math.max(0, safeNum(cashReceived, 0)) : 0,
    isPaid,
    stockDeductions,
  };

  await put('transactions', transaction);
  if (updatedIngredients.length > 0) {
    await bulkPut('ingredients', updatedIngredients);
  }

  return {
    transaction,
    deductedCount: updatedIngredients.length,
    newlyLowStock,
  };
}

/**
 * Delete/cancel a transaction and optionally restore deducted ingredient stocks.
 */
export async function deleteTransactionWithStockRestore(txId, { restoreStock = true } = {}) {
  const tx = await getById('transactions', txId);
  if (!tx) return { restoredCount: 0 };

  let restoredCount = 0;

  if (restoreStock) {
    const [ingredients, subRecipes, menus] = await Promise.all([
      getAll('ingredients'),
      getAll('subRecipes'),
      getAll('menus'),
    ]);

    const ingredientsMap = new Map(ingredients.map((i) => [i.id, i]));
    const now = new Date().toISOString();
    const toUpdate = [];

    if (Array.isArray(tx.stockDeductions) && tx.stockDeductions.length > 0) {
      tx.stockDeductions.forEach((d) => {
        const ing = ingredientsMap.get(d.ingredientId);
        if (!ing) return;
        const restoreAmt = safeNum(d.actualDeducted ?? d.qty, 0);
        if (restoreAmt <= 0) return;
        toUpdate.push({
          ...ing,
          stock: Math.round((safeNum(ing.stock, 0) + restoreAmt) * 100) / 100,
          updatedAt: now,
        });
      });
    } else if (Array.isArray(tx.items) && tx.items.length > 0) {
      const subRecipesMap = new Map(subRecipes.map((s) => [s.id, s]));
      const menusMap = new Map(menus.map((m) => [m.id, m]));
      const deductionsMap = calculateIngredientDeductions(tx.items, menusMap, subRecipesMap);
      deductionsMap.forEach((qty, ingId) => {
        const ing = ingredientsMap.get(ingId);
        if (!ing || qty <= 0) return;
        toUpdate.push({
          ...ing,
          stock: Math.round((safeNum(ing.stock, 0) + qty) * 100) / 100,
          updatedAt: now,
        });
      });
    }

    if (toUpdate.length > 0) {
      await bulkPut('ingredients', toUpdate);
      restoredCount = toUpdate.length;
    }
  }

  await deleteById('transactions', txId);
  return { restoredCount };
}

/**
 * Calculate suggested number of purchase packs for an ingredient so stock becomes safely above minStock.
 */
export function calculateSuggestedRestockPacks(ing) {
  const stock = safeNum(ing?.stock, 0);
  const minStock = safeNum(ing?.minStock, 0);
  const calc = calculateIngredientCost({
    purchasePrice: ing?.purchasePrice,
    purchaseQty: ing?.purchaseQty,
    purchaseUnit: ing?.purchaseUnit,
    usageUnit: ing?.usageUnit,
    yieldPercent: ing?.yieldPercent ?? 100,
  });

  const effectivePerPack = calc.effectiveQty;
  if (effectivePerPack <= 0) return 1;

  // Target stock: at least minStock * 1.5 (or minStock + effectivePerPack if minStock is 0)
  const targetStock = minStock > 0 ? Math.max(minStock + 1, minStock * 1.5) : effectivePerPack;
  const deficit = Math.max(0, targetStock - stock);
  if (deficit <= 0) return 1;

  return Math.max(1, Math.ceil(deficit / effectivePerPack));
}

/**
 * Execute automatic restock for checked shopping list items and optionally log an Expense.
 */
export async function executeRestockShopping(selectedItems, { recordExpense = true, note = '' } = {}) {
  const now = new Date().toISOString();
  const ingredients = await getAll('ingredients');
  const ingredientsMap = new Map(ingredients.map((i) => [i.id, i]));

  const updatedIngredients = [];
  const boughtNames = [];
  let totalCost = 0;

  (selectedItems || []).forEach((item) => {
    const packs = Math.max(0, Math.round(safeNum(item.packs, 0)));
    if (packs <= 0) return;

    const ing = ingredientsMap.get(item.ingredientId);
    if (!ing) return;

    const perPackCalc = calculateIngredientCost({
      purchasePrice: ing.purchasePrice,
      purchaseQty: ing.purchaseQty,
      purchaseUnit: ing.purchaseUnit,
      usageUnit: ing.usageUnit,
      yieldPercent: ing.yieldPercent ?? 100,
    });

    const addedStock = Math.round(packs * perPackCalc.effectiveQty * 100) / 100;
    const itemCost = Math.round(packs * safeNum(ing.purchasePrice, 0));

    totalCost += itemCost;
    boughtNames.push(`${ing.name} (${packs}x)`);

    updatedIngredients.push({
      ...ing,
      stock: Math.round((safeNum(ing.stock, 0) + addedStock) * 100) / 100,
      updatedAt: now,
    });
  });

  if (updatedIngredients.length === 0) {
    throw new Error('Pilih minimal 1 bahan baku untuk direstock.');
  }

  await bulkPut('ingredients', updatedIngredients);

  let expenseRecord = null;
  if (recordExpense && totalCost > 0) {
    const summaryTitle =
      boughtNames.length <= 2
        ? `Restock ${boughtNames.join(', ')}`
        : `Restock ${boughtNames.slice(0, 2).join(', ')} +${boughtNames.length - 2} bahan`;

    expenseRecord = {
      id: generateId('exp'),
      date: now,
      category: 'Belanja Bahan',
      title: summaryTitle,
      amount: totalCost,
      note: String(note || '').trim() || `Restock otomatis: ${boughtNames.join(', ')}`,
    };
    await put('expenses', expenseRecord);
  }

  return {
    updatedCount: updatedIngredients.length,
    totalCost,
    expenseRecord,
  };
}
