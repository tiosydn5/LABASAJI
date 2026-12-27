/**
 * LabaSaji Phase 4 Simulation & Menu Engineering Engine
 * Promo/Discount, Bundling, Daily BEP & Profit Target, Catering/Bulk Order Aggregation,
 * and 2x2 Menu Engineering Matrix ("Andalan vs Beban").
 */

import { calculateIngredientCost, safeNum } from './hppEngine.js';
import { calculateMenuMargin, getChannelConfig, getMarginStatus } from './utils.js';

/**
 * 1. Simulate Promo & Discount (Percent, Flat Rp, or Buy 1 Get 1).
 */
export function simulatePromo({ menu, channelKey = 'offline', promoType = 'percent', promoValue = 10, settings }) {
  const hpp = Math.max(0, safeNum(menu?.hpp, 0));
  const normalPrice = Math.max(0, safeNum(menu?.prices?.[channelKey], safeNum(menu?.prices?.offline, 0)));
  const channel = getChannelConfig(settings, channelKey);
  const commDecimal = Math.min(0.95, Math.max(0, safeNum(channel?.commissionPercent, 0) / 100));
  const fixedFee = Math.max(0, safeNum(channel?.fixedFee, 0));

  // Normal metrics
  const normalMetrics = calculateMenuMargin({ hpp, prices: { [channelKey]: normalPrice } }, channelKey, settings);

  let effectiveCustomerPrice = normalPrice;
  let effectiveHpp = hpp;
  let discountAmount = 0;

  if (promoType === 'percent') {
    const pct = Math.min(100, Math.max(0, safeNum(promoValue, 0)));
    discountAmount = Math.round(normalPrice * (pct / 100));
    effectiveCustomerPrice = Math.max(0, normalPrice - discountAmount);
  } else if (promoType === 'rp') {
    const flat = Math.max(0, safeNum(promoValue, 0));
    discountAmount = Math.min(normalPrice, Math.round(flat));
    effectiveCustomerPrice = Math.max(0, normalPrice - discountAmount);
  } else if (promoType === 'bogo') {
    // Buy 1 Get 1: customer pays 1x normalPrice and receives 2 portions (2x HPP)
    effectiveCustomerPrice = normalPrice;
    effectiveHpp = hpp * 2;
    discountAmount = normalPrice; // value of free 2nd portion
  }

  const promoChannelFee = effectiveCustomerPrice > 0 ? Math.round(effectiveCustomerPrice * commDecimal + fixedFee) : 0;
  const promoNetRevenue = Math.max(0, effectiveCustomerPrice - promoChannelFee);
  const promoProfit = promoNetRevenue - effectiveHpp;
  const promoMargin = effectiveCustomerPrice > 0 ? (promoProfit / effectiveCustomerPrice) * 100 : 0;
  const status = getMarginStatus(promoMargin);

  return {
    normalPrice,
    promoPrice: effectiveCustomerPrice,
    discountAmount,
    effectiveHpp,
    normalChannelFee: normalMetrics.channelFee,
    promoChannelFee,
    normalProfit: normalMetrics.netProfit,
    promoProfit,
    normalMargin: normalMetrics.marginPercent,
    promoMargin,
    status,
    statusLabel: status === 'sehat' ? 'Aman' : status === 'waspada' ? 'Tipis' : 'Boncos',
  };
}

/**
 * 1B. Generator Harga Coret / Promo Ojol Anti-Boncos:
 * Computes the safe display (strikethrough) price so that AFTER applying a promo badge
 * discount (e.g. 30% off) AND channel commission + fixed fee, the merchant still keeps
 * their exact target net profit per portion.
 */
export function calculateStrikeThroughPrice({
  menu,
  channelKey = 'gofood',
  discountPercent = 30,
  targetProfitRp = 6000,
  roundingStep = 500,
  settings,
}) {
  const hpp = Math.max(0, safeNum(menu?.hpp, 0));
  const channel = getChannelConfig(settings, channelKey);
  const commDecimal = Math.min(0.95, Math.max(0, safeNum(channel?.commissionPercent, 0) / 100));
  const fixedFee = Math.max(0, safeNum(channel?.fixedFee, 0));

  const pct = Math.min(75, Math.max(5, safeNum(discountPercent, 30)));
  const discDecimal = pct / 100;
  const targetProfit = Math.max(0, Math.round(safeNum(targetProfitRp, 0)));
  const step = Math.max(0, safeNum(roundingStep, 500));

  // Step 1: Required effective selling price AFTER discount
  const rawAfterDiscount = 1 - commDecimal > 0.05 ? (hpp + targetProfit + fixedFee) / (1 - commDecimal) : 0;
  // Step 2: Required display (strikethrough) price BEFORE discount
  const rawDisplayPrice = 1 - discDecimal > 0.05 ? rawAfterDiscount / (1 - discDecimal) : 0;
  const displayPrice =
    step > 0 ? Math.ceil(rawDisplayPrice / step) * step : Math.ceil(rawDisplayPrice);

  const discountRp = Math.round(displayPrice * discDecimal);
  const finalCustomerPrice = Math.max(0, displayPrice - discountRp);
  const channelFee = finalCustomerPrice > 0 ? Math.round(finalCustomerPrice * commDecimal + fixedFee) : 0;
  const netProfit = finalCustomerPrice - channelFee - hpp;
  const marginPercent = finalCustomerPrice > 0 ? (netProfit / finalCustomerPrice) * 100 : 0;
  const status = getMarginStatus(marginPercent);

  return {
    hpp,
    discountPercent: pct,
    targetProfit,
    displayPrice,
    discountRp,
    finalCustomerPrice,
    channelFee,
    netProfit,
    marginPercent,
    status,
    statusLabel: status === 'sehat' ? 'Aman' : status === 'waspada' ? 'Tipis' : 'Boncos',
  };
}

/**
 * 2. Simulate Bundling Package (2-4 menus) on a chosen sales channel.
 */
export function simulateBundling({ selectedMenus = [], channelKey = 'offline', bundlePrice = 0, settings }) {
  const validMenus = selectedMenus.filter(Boolean);
  const totalHpp = Math.round(validMenus.reduce((s, m) => s + Math.max(0, safeNum(m.hpp, 0)), 0));
  const normalTotalPrice = Math.round(
    validMenus.reduce((s, m) => s + Math.max(0, safeNum(m?.prices?.[channelKey], safeNum(m?.prices?.offline, 0))), 0)
  );

  const safeBundlePrice = Math.max(0, Math.round(safeNum(bundlePrice, 0)));
  const channel = getChannelConfig(settings, channelKey);
  const commDecimal = Math.min(0.95, Math.max(0, safeNum(channel?.commissionPercent, 0) / 100));
  const fixedFee = Math.max(0, safeNum(channel?.fixedFee, 0));

  const channelFee = safeBundlePrice > 0 ? Math.round(safeBundlePrice * commDecimal + fixedFee) : 0;
  const netRevenue = Math.max(0, safeBundlePrice - channelFee);
  const netProfit = netRevenue - totalHpp;
  const marginPercent = safeBundlePrice > 0 ? (netProfit / safeBundlePrice) * 100 : 0;
  const status = getMarginStatus(marginPercent);

  const customerSavingsRp = Math.max(0, normalTotalPrice - safeBundlePrice);
  const customerSavingsPct = normalTotalPrice > 0 ? (customerSavingsRp / normalTotalPrice) * 100 : 0;

  // Minimum safe bundle price for >= 25% net margin: P - P*c - F - HPP = 0.25*P => P = (HPP + F) / (1 - c - 0.25)
  const targetMargin = 0.25;
  const denom = 1 - commDecimal - targetMargin;
  const rawMinSafe = denom > 0.05 ? (totalHpp + fixedFee) / denom : (totalHpp + fixedFee) * 2;
  const minSafeBundlePrice = totalHpp > 0 ? Math.ceil(rawMinSafe / 500) * 500 : 0;

  return {
    totalHpp,
    normalTotalPrice,
    bundlePrice: safeBundlePrice,
    customerSavingsRp,
    customerSavingsPct,
    channelFee,
    netProfit,
    marginPercent,
    status,
    statusLabel: status === 'sehat' ? 'Aman' : status === 'waspada' ? 'Tipis' : 'Boncos',
    minSafeBundlePrice,
  };
}

/**
 * 3. Calculate Daily BEP & Target Profit/Portions.
 */
export function calculateBepAndTarget({
  fixedCostsMonthly = 0,
  targetProfitMonthly = 0,
  openDaysMonthly = 25,
  avgProfitPerPortion = 0,
  avgPricePerPortion = 0,
}) {
  const fixed = Math.max(0, safeNum(fixedCostsMonthly, 0));
  const target = Math.max(0, safeNum(targetProfitMonthly, 0));
  const days = Math.min(31, Math.max(1, Math.round(safeNum(openDaysMonthly, 25))));
  const profitPerPortion = Math.max(0, safeNum(avgProfitPerPortion, 0));
  const pricePerPortion = Math.max(0, safeNum(avgPricePerPortion, 0));

  const dailyFixedCost = Math.round(fixed / days);
  const dailyTargetProfit = Math.round(target / days);
  const dailyTotalNeed = dailyFixedCost + dailyTargetProfit;

  const bepPortionsDaily = profitPerPortion > 0 ? Math.ceil(dailyFixedCost / profitPerPortion) : 0;
  const targetPortionsDaily = profitPerPortion > 0 ? Math.ceil(dailyTotalNeed / profitPerPortion) : 0;

  const bepRevenueDaily = Math.round(bepPortionsDaily * pricePerPortion);
  const targetRevenueDaily = Math.round(targetPortionsDaily * pricePerPortion);

  return {
    openDaysMonthly: days,
    dailyFixedCost,
    dailyTargetProfit,
    dailyTotalNeed,
    bepPortionsDaily,
    targetPortionsDaily,
    bepRevenueDaily,
    targetRevenueDaily,
  };
}

/**
 * 4. Calculate Catering / Bulk Order (Borongan) with full recursive ingredient & gross pack aggregation.
 */
export function calculateCateringOrder({
  orderItems = [], // [{ menuId, qty }]
  discountPercent = 0,
  menusMap,
  ingredientsMap,
  subRecipesMap,
}) {
  let totalHpp = 0;
  let normalTotal = 0;
  let totalPortions = 0;
  const usageTotals = new Map(); // ingredientId -> usageQty

  const addUsage = (ingId, qty) => {
    if (!ingId) return;
    const v = safeNum(qty, 0);
    if (v <= 0) return;
    usageTotals.set(ingId, (usageTotals.get(ingId) || 0) + v);
  };

  orderItems.forEach((entry) => {
    const qty = Math.max(0, Math.round(safeNum(entry.qty, 0)));
    if (qty <= 0) return;
    const menu = menusMap.get(entry.menuId);
    if (!menu) return;

    totalPortions += qty;
    totalHpp += Math.max(0, safeNum(menu.hpp, 0)) * qty;
    normalTotal += Math.max(0, safeNum(menu.prices?.offline, 0)) * qty;

    const portionsPerRecipe = Math.max(1, safeNum(menu.portions, 1));
    (menu.items || []).forEach((recItem) => {
      const recQty = Math.max(0, safeNum(recItem.qty, 0));
      if (recQty <= 0 || !recItem.refId) return;
      const needed = (recQty / portionsPerRecipe) * qty;

      if (recItem.type === 'subRecipe') {
        const sub = subRecipesMap.get(recItem.refId);
        const yQty = safeNum(sub?.yieldQty, 0);
        if (!sub || yQty <= 0) return;
        const ratio = needed / yQty;
        (sub.items || []).forEach((si) => {
          addUsage(si.ingredientId, safeNum(si.qty, 0) * ratio);
        });
      } else {
        addUsage(recItem.refId, needed);
      }
    });
  });

  const discPct = Math.min(90, Math.max(0, safeNum(discountPercent, 0)));
  totalHpp = Math.round(totalHpp);
  normalTotal = Math.round(normalTotal);
  const discountAmount = Math.round(normalTotal * (discPct / 100));
  const sellingTotal = Math.max(0, normalTotal - discountAmount);
  const netProfit = sellingTotal - totalHpp;
  const marginPercent = sellingTotal > 0 ? (netProfit / sellingTotal) * 100 : 0;

  // Suggest bulk price with at least 30% net margin if current margin < 30%
  const suggestedBulkPrice = totalHpp > 0 ? Math.ceil((totalHpp / 0.7) / 1000) * 1000 : 0;

  // Build gross purchase requirements accounting for yieldPercent & conversionFactor
  const ingredientRequirements = [];
  usageTotals.forEach((usageQty, ingId) => {
    const ing = ingredientsMap.get(ingId);
    if (!ing) return;

    const cleanUsage = Math.round(usageQty * 100) / 100;
    const perPack = calculateIngredientCost({
      purchasePrice: ing.purchasePrice,
      purchaseQty: ing.purchaseQty,
      purchaseUnit: ing.purchaseUnit,
      usageUnit: ing.usageUnit,
      yieldPercent: ing.yieldPercent ?? 100,
    });
    const effectivePerPack = perPack.effectiveQty;
    const packsNeeded = effectivePerPack > 0 ? Math.max(1, Math.ceil(cleanUsage / effectivePerPack)) : 1;
    const grossBuyQty = Math.round(packsNeeded * safeNum(ing.purchaseQty, 1) * 100) / 100;
    const estimatedBuyCost = Math.round(packsNeeded * safeNum(ing.purchasePrice, 0));

    ingredientRequirements.push({
      id: ing.id,
      name: ing.name,
      category: ing.category || 'Lainnya',
      usageQty: cleanUsage,
      usageUnit: ing.usageUnit,
      yieldPercent: safeNum(ing.yieldPercent, 100),
      packsNeeded,
      grossBuyQty,
      purchaseUnit: ing.purchaseUnit,
      estimatedBuyCost,
    });
  });

  ingredientRequirements.sort((a, b) => b.estimatedBuyCost - a.estimatedBuyCost);
  const totalEstimatedShoppingCost = ingredientRequirements.reduce((s, r) => s + r.estimatedBuyCost, 0);

  return {
    totalPortions,
    totalHpp,
    normalTotal,
    discountAmount,
    sellingTotal,
    netProfit,
    marginPercent,
    status: getMarginStatus(marginPercent),
    suggestedBulkPrice,
    ingredientRequirements,
    totalEstimatedShoppingCost,
  };
}

/**
 * 5. Compute 2x2 Menu Engineering Matrix ("Andalan vs Beban").
 */
export function computeMenuEngineeringMatrix({ menus = [], transactions = [], settings, channelKey = 'offline' }) {
  const soldMap = new Map();
  (transactions || []).forEach((tx) => {
    (tx.items || []).forEach((item) => {
      if (!item.menuId) return;
      soldMap.set(item.menuId, (soldMap.get(item.menuId) || 0) + Math.max(0, safeNum(item.qty, 0)));
    });
  });

  const rows = (menus || []).map((menu) => {
    const metrics = calculateMenuMargin(menu, channelKey, settings);
    const qtySold = soldMap.get(menu.id) || 0;
    return {
      menuId: menu.id,
      name: menu.name,
      category: menu.category || 'Umum',
      hpp: metrics.hpp,
      price: metrics.price,
      netProfit: metrics.netProfit,
      marginPercent: metrics.marginPercent,
      qtySold,
    };
  });

  const hasEnoughTx = (transactions || []).length >= 3;
  const avgMargin = rows.length > 0 ? rows.reduce((s, r) => s + r.marginPercent, 0) / rows.length : 35;
  const avgVolume = rows.length > 0 ? rows.reduce((s, r) => s + r.qtySold, 0) / rows.length : 0;

  // Threshold: use at least 35% if avgMargin is very low, or actual avgMargin when balanced
  const marginThreshold = rows.length > 1 ? avgMargin : 35;

  const quadrants = {
    andalan: {
      key: 'andalan',
      title: 'Andalan',
      subtitle: 'Laris & Cuan Tinggi',
      advice: 'Pertahankan kualitas rasa & jadikan menu utama di etalase.',
      pillClass: 'ls-pill ls-pill-sehat',
      items: [],
    },
    harta: {
      key: 'harta',
      title: 'Harta Karun',
      subtitle: 'Sepi & Cuan Tinggi',
      advice: 'Dorong penjualan lewat promo bundling atau foto menu yang menarik.',
      pillClass: 'ls-pill ls-pill-info',
      items: [],
    },
    kuda: {
      key: 'kuda',
      title: 'Kuda Beban',
      subtitle: 'Laris & Margin Tipis',
      advice: 'Evaluasi naikkan harga Rp 1.000–2.000 atau efisiensi gramasi bahan.',
      pillClass: 'ls-pill ls-pill-waspada',
      items: [],
    },
    beban: {
      key: 'beban',
      title: 'Beban Dapur',
      subtitle: 'Sepi & Margin Tipis',
      advice: 'Pertimbangkan hapus dari menu agar stok bahan tidak terbuang.',
      pillClass: 'ls-pill ls-pill-boncos',
      items: [],
    },
  };

  rows.forEach((row) => {
    const highMargin = row.marginPercent >= marginThreshold;
    const highVolume = hasEnoughTx ? row.qtySold >= avgVolume && row.qtySold > 0 : row.qtySold > 0;

    if (highMargin && highVolume) quadrants.andalan.items.push(row);
    else if (highMargin && !highVolume) quadrants.harta.items.push(row);
    else if (!highMargin && highVolume) quadrants.kuda.items.push(row);
    else quadrants.beban.items.push(row);
  });

  return {
    hasEnoughTx,
    txCount: (transactions || []).length,
    avgMargin: Math.round(avgMargin),
    avgVolume: Math.round(avgVolume * 10) / 10,
    quadrants,
    totalMenus: rows.length,
  };
}
