/**
 * LabaSaji Realistic Indonesian F&B Demo Presets
 * 3 presets: Kedai Kopi, Rice Bowl / Ayam Geprek, Bakery & Cemilan.
 */

import { DEFAULT_SETTINGS, clearAllData, put, bulkPut } from './db.js';
import { calculateIngredientCost, calculateSubRecipeCost, calculateMenuHpp } from './hppEngine.js';

export const PRESET_META = [
  {
    id: 'kopi',
    title: 'Kedai Kopi',
    businessName: 'Kopi Loka Seduh',
    subtitle: 'Kopi Susu Gula Aren, Americano, Matcha Latte, Croissant',
    bullets: [
      'Kopi Susu Gula Aren & Oat Latte',
      'Iced Americano, Matcha Latte',
      'Butter Croissant',
    ],
    accentBarColor: '#F3D19C',
    iconBoxBg: '#FEF7E8',
    iconBoxColor: '#B45309',
    icon: 'coffee',
  },
  {
    id: 'ricebowl',
    title: 'Rice Bowl / Ayam Geprek',
    businessName: 'Dapur Geprek & Bowl',
    subtitle: 'Ayam Geprek Sambal Matah, Chicken Teriyaki, Es Teh Manis',
    bullets: [
      'Ayam Geprek Sambal Matah',
      'Rice Bowl Chicken Teriyaki',
      'Ayam Geprek Keju & Es Teh',
    ],
    accentBarColor: '#F5B895',
    iconBoxBg: '#FFF2EA',
    iconBoxColor: '#C2410C',
    icon: 'utensils',
  },
  {
    id: 'bakery',
    title: 'Bakery & Cemilan',
    businessName: 'Loyang Hangat Kitchen',
    subtitle: 'Brownies Fudge, Dimsum Mentai, Risoles Mayo, Soft Cookie',
    bullets: [
      'Brownies Fudge 20x10',
      'Dimsum Mentai (6 pcs)',
      'Risoles Mayo & Soft Cookie',
    ],
    accentBarColor: '#E3CFAF',
    iconBoxBg: '#F7F2E8',
    iconBoxColor: '#92400E',
    icon: 'croissant',
  },
];

function hoursAgo(hours, minutes = 0) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.max(7, now.getHours() - hours), Math.max(0, Math.min(59, now.getMinutes() - minutes)));
  if (d > now) {
    return new Date(now.getTime() - (hours * 60 + minutes) * 60000).toISOString();
  }
  return d.toISOString();
}

function daysAgo(days, hour = 13) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour, 20);
  return d.toISOString();
}

function makeIngredient({ id, name, category, purchasePrice, purchaseQty, purchaseUnit, usageUnit, yieldPercent = 100, stock, minStock }) {
  const { unitCost } = calculateIngredientCost({
    purchasePrice,
    purchaseQty,
    purchaseUnit,
    usageUnit,
    yieldPercent,
  });
  return {
    id,
    name,
    category,
    purchasePrice,
    purchaseQty,
    purchaseUnit,
    usageUnit,
    yieldPercent,
    unitCost,
    stock,
    minStock,
    updatedAt: new Date().toISOString(),
  };
}

function syncPresetCosts(ingredients, subRecipes, menus) {
  const ingMap = new Map(ingredients.map((i) => [i.id, i]));
  const syncedSubRecipes = subRecipes.map((sr) => {
    const calc = calculateSubRecipeCost(sr, ingMap);
    return { ...sr, totalCost: calc.totalCost, unitCost: calc.unitCost };
  });
  const srMap = new Map(syncedSubRecipes.map((sr) => [sr.id, sr]));
  const syncedMenus = menus.map((menu) => {
    const withPortions = { portions: 1, ...menu };
    const calc = calculateMenuHpp(withPortions, ingMap, srMap);
    return { ...withPortions, hpp: calc.hpp };
  });
  return { subRecipes: syncedSubRecipes, menus: syncedMenus };
}

function buildTransaction({ id, date, channel, items, paymentMethod, customerName = '', customerPhone = '', isPaid = true }) {
  const totalRevenue = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const totalHpp = items.reduce((sum, item) => sum + item.hpp * item.qty, 0);
  let channelFee = 0;
  if (channel === 'gofood') channelFee = Math.round(totalRevenue * 0.20 + 1000);
  if (channel === 'grabfood') channelFee = Math.round(totalRevenue * 0.20);
  if (channel === 'shopeefood') channelFee = Math.round(totalRevenue * 0.20);
  const netProfit = totalRevenue - totalHpp - channelFee;

  return {
    id,
    date,
    channel,
    items,
    totalRevenue,
    totalHpp,
    channelFee,
    netProfit,
    paymentMethod,
    customerName,
    customerPhone,
    isPaid,
  };
}

function createKopiPreset() {
  const now = new Date().toISOString();
  const settings = {
    ...DEFAULT_SETTINGS,
    businessName: 'Kopi Loka Seduh',
    phone: '6281290001122',
    presetId: 'kopi',
    startedEmpty: false,
    fixedCostsMonthly: 4200000,
    targetProfitMonthly: 8500000,
    openDaysMonthly: 26,
    updatedAt: now,
  };

  const ingredients = [
    makeIngredient({ id: 'ing_kopi_beans', name: 'Biji Kopi House Blend', category: 'Bahan Utama', purchasePrice: 185000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', conversionFactor: 1000, yieldPercent: 98, stock: 350, minStock: 500 }),
    makeIngredient({ id: 'ing_susu_uht', name: 'Susu UHT Full Cream', category: 'Bahan Utama', purchasePrice: 21000, purchaseQty: 1, purchaseUnit: 'liter', usageUnit: 'ml', conversionFactor: 1000, yieldPercent: 100, stock: 1200, minStock: 2000 }),
    makeIngredient({ id: 'ing_gula_aren', name: 'Gula Aren Batok Organik', category: 'Bumbu', purchasePrice: 36000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', conversionFactor: 1000, yieldPercent: 95, stock: 1800, minStock: 500 }),
    makeIngredient({ id: 'ing_matcha', name: 'Bubuk Matcha Ceremonial', category: 'Bahan Utama', purchasePrice: 95000, purchaseQty: 100, purchaseUnit: 'gr', usageUnit: 'gr', conversionFactor: 1, yieldPercent: 100, stock: 45, minStock: 50 }),
    makeIngredient({ id: 'ing_oatmilk', name: 'Oat Milk Barista', category: 'Bahan Utama', purchasePrice: 44000, purchaseQty: 1, purchaseUnit: 'liter', usageUnit: 'ml', conversionFactor: 1000, yieldPercent: 100, stock: 2400, minStock: 1000 }),
    makeIngredient({ id: 'ing_croissant', name: 'Croissant Butter Frozen', category: 'Bahan Utama', purchasePrice: 96000, purchaseQty: 12, purchaseUnit: 'pcs', usageUnit: 'pcs', conversionFactor: 1, yieldPercent: 100, stock: 14, minStock: 6 }),
    makeIngredient({ id: 'ing_cup16', name: 'Cup 16oz + Tutup + Sedotan', category: 'Kemasan', purchasePrice: 45000, purchaseQty: 50, purchaseUnit: 'pcs', usageUnit: 'pcs', conversionFactor: 1, yieldPercent: 100, stock: 110, minStock: 40 }),
  ];

  const subRecipes = [
    {
      id: 'sub_sirup_aren',
      name: 'Sirup Gula Aren House Blend',
      items: [{ ingredientId: 'ing_gula_aren', qty: 400 }],
      yieldQty: 500,
      yieldUnit: 'ml',
      totalCost: 15158,
      unitCost: 30.32,
      updatedAt: now,
    },
  ];

  const menus = [
    {
      id: 'menu_ksga',
      name: 'Kopi Susu Gula Aren',
      category: 'Signature Coffee',
      items: [
        { type: 'ingredient', refId: 'ing_kopi_beans', qty: 18 },
        { type: 'ingredient', refId: 'ing_susu_uht', qty: 130 },
        { type: 'subRecipe', refId: 'sub_sirup_aren', qty: 30 },
        { type: 'ingredient', refId: 'ing_cup16', qty: 1 },
      ],
      packagingCost: 900,
      overheadCost: 850,
      hpp: 8800,
      prices: { offline: 20000, gofood: 26000, grabfood: 25000, shopeefood: 25000 },
      updatedAt: now,
    },
    {
      id: 'menu_americano',
      name: 'Iced Americano',
      category: 'Coffee',
      items: [
        { type: 'ingredient', refId: 'ing_kopi_beans', qty: 18 },
        { type: 'ingredient', refId: 'ing_cup16', qty: 1 },
      ],
      packagingCost: 900,
      overheadCost: 700,
      hpp: 5100,
      prices: { offline: 18000, gofood: 23000, grabfood: 22000, shopeefood: 22000 },
      updatedAt: now,
    },
    {
      id: 'menu_matcha',
      name: 'Matcha Latte',
      category: 'Non-Coffee',
      items: [
        { type: 'ingredient', refId: 'ing_matcha', qty: 7 },
        { type: 'ingredient', refId: 'ing_susu_uht', qty: 150 },
        { type: 'ingredient', refId: 'ing_cup16', qty: 1 },
      ],
      packagingCost: 900,
      overheadCost: 850,
      hpp: 11800,
      prices: { offline: 24000, gofood: 27000, grabfood: 27000, shopeefood: 26000 },
      updatedAt: now,
    },
    {
      id: 'menu_croissant',
      name: 'Butter Croissant',
      category: 'Pastry',
      items: [{ type: 'ingredient', refId: 'ing_croissant', qty: 1 }],
      packagingCost: 1100,
      overheadCost: 1200,
      hpp: 10300,
      prices: { offline: 22000, gofood: 24000, grabfood: 24000, shopeefood: 23000 },
      updatedAt: now,
    },
    {
      id: 'menu_oat_latte',
      name: 'Es Kopi Susu Oat',
      category: 'Signature Coffee',
      items: [
        { type: 'ingredient', refId: 'ing_kopi_beans', qty: 18 },
        { type: 'ingredient', refId: 'ing_oatmilk', qty: 150 },
        { type: 'ingredient', refId: 'ing_cup16', qty: 1 },
      ],
      packagingCost: 900,
      overheadCost: 900,
      hpp: 12900,
      prices: { offline: 25000, gofood: 26000, grabfood: 25000, shopeefood: 25000 },
      updatedAt: now,
    },
  ];

  const transactions = [
    buildTransaction({
      id: 'tx_kopi_1',
      date: hoursAgo(0, 20),
      channel: 'offline',
      items: [
        { menuId: 'menu_ksga', name: 'Kopi Susu Gula Aren', qty: 3, price: 20000, hpp: 8800 },
        { menuId: 'menu_croissant', name: 'Butter Croissant', qty: 2, price: 22000, hpp: 10300 },
      ],
      paymentMethod: 'QRIS',
      isPaid: true,
    }),
    buildTransaction({
      id: 'tx_kopi_2',
      date: hoursAgo(1, 5),
      channel: 'gofood',
      items: [
        { menuId: 'menu_ksga', name: 'Kopi Susu Gula Aren', qty: 2, price: 26000, hpp: 8800 },
        { menuId: 'menu_matcha', name: 'Matcha Latte', qty: 2, price: 27000, hpp: 11800 },
      ],
      paymentMethod: 'GoPay',
      isPaid: true,
    }),
    buildTransaction({
      id: 'tx_kopi_3',
      date: hoursAgo(1, 40),
      channel: 'offline',
      items: [
        { menuId: 'menu_americano', name: 'Iced Americano', qty: 2, price: 18000, hpp: 5100 },
        { menuId: 'menu_ksga', name: 'Kopi Susu Gula Aren', qty: 1, price: 20000, hpp: 8800 },
      ],
      paymentMethod: 'Kasbon',
      customerName: 'Mas Bima (Kantor Sebelah)',
      customerPhone: '6281311223344',
      isPaid: false,
    }),
    buildTransaction({
      id: 'tx_kopi_4',
      date: hoursAgo(2, 15),
      channel: 'grabfood',
      items: [
        { menuId: 'menu_oat_latte', name: 'Es Kopi Susu Oat', qty: 2, price: 25000, hpp: 12900 },
        { menuId: 'menu_croissant', name: 'Butter Croissant', qty: 1, price: 24000, hpp: 10300 },
      ],
      paymentMethod: 'OVO',
      isPaid: true,
    }),
    buildTransaction({
      id: 'tx_kopi_5',
      date: hoursAgo(3, 0),
      channel: 'shopeefood',
      items: [
        { menuId: 'menu_americano', name: 'Iced Americano', qty: 3, price: 22000, hpp: 5100 },
        { menuId: 'menu_ksga', name: 'Kopi Susu Gula Aren', qty: 2, price: 25000, hpp: 8800 },
      ],
      paymentMethod: 'ShopeePay',
      isPaid: true,
    }),
    buildTransaction({
      id: 'tx_kopi_6',
      date: hoursAgo(3, 35),
      channel: 'offline',
      items: [
        { menuId: 'menu_matcha', name: 'Matcha Latte', qty: 2, price: 24000, hpp: 11800 },
      ],
      paymentMethod: 'Kasbon',
      customerName: 'Mba Nadia Studio',
      customerPhone: '6285677889900',
      isPaid: false,
    }),
    buildTransaction({
      id: 'tx_kopi_7',
      date: daysAgo(2, 14),
      channel: 'offline',
      items: [
        { menuId: 'menu_ksga', name: 'Kopi Susu Gula Aren', qty: 6, price: 20000, hpp: 8800 },
        { menuId: 'menu_americano', name: 'Iced Americano', qty: 4, price: 18000, hpp: 5100 },
      ],
      paymentMethod: 'QRIS',
      isPaid: true,
    }),
  ];

  const expenses = [
    { id: 'exp_kopi_1', date: hoursAgo(2, 45), category: 'Bahan Baku', title: 'Es Batu Kristal 2 Pack', amount: 24000, note: 'Agen es dekat gang' },
    { id: 'exp_kopi_2', date: hoursAgo(4, 10), category: 'Operasional', title: 'Air Galon Isi Ulang (2x)', amount: 14000, note: 'Untuk seduh espresso' },
    { id: 'exp_kopi_3', date: daysAgo(1, 16), category: 'Bahan Baku', title: 'Restock Susu UHT 6 Liter', amount: 126000, note: 'Grosir bahan kue' },
  ];

  return { settings, ingredients, subRecipes, menus, transactions, expenses };
}

function createRiceBowlPreset() {
  const now = new Date().toISOString();
  const settings = {
    ...DEFAULT_SETTINGS,
    businessName: 'Dapur Geprek & Bowl',
    phone: '6281388002211',
    presetId: 'ricebowl',
    startedEmpty: false,
    fixedCostsMonthly: 3800000,
    targetProfitMonthly: 9000000,
    openDaysMonthly: 26,
    updatedAt: now,
  };

  const ingredients = [
    makeIngredient({ id: 'ing_ayam', name: 'Dada Ayam Fillet Segar', category: 'Bahan Utama', purchasePrice: 54000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', conversionFactor: 1000, yieldPercent: 85, stock: 900, minStock: 1500 }),
    makeIngredient({ id: 'ing_beras', name: 'Beras Pulen Premium', category: 'Bahan Utama', purchasePrice: 75000, purchaseQty: 5, purchaseUnit: 'kg', usageUnit: 'gr', conversionFactor: 1000, yieldPercent: 100, stock: 4200, minStock: 2000 }),
    makeIngredient({ id: 'ing_cabai', name: 'Cabai Rawit Merah', category: 'Bumbu', purchasePrice: 68000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', conversionFactor: 1000, yieldPercent: 90, stock: 180, minStock: 300 }),
    makeIngredient({ id: 'ing_bawang', name: 'Bawang Merah Kupas', category: 'Bumbu', purchasePrice: 44000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', conversionFactor: 1000, yieldPercent: 85, stock: 650, minStock: 400 }),
    makeIngredient({ id: 'ing_teriyaki', name: 'Saus Teriyaki Botol', category: 'Bumbu', purchasePrice: 32000, purchaseQty: 500, purchaseUnit: 'ml', usageUnit: 'ml', conversionFactor: 1, yieldPercent: 100, stock: 120, minStock: 200 }),
    makeIngredient({ id: 'ing_teh', name: 'Teh Celup Melati', category: 'Bahan Utama', purchasePrice: 12000, purchaseQty: 25, purchaseUnit: 'pcs', usageUnit: 'pcs', conversionFactor: 1, yieldPercent: 100, stock: 40, minStock: 15 }),
    makeIngredient({ id: 'ing_bowl', name: 'Paper Bowl 650ml + Tutup', category: 'Kemasan', purchasePrice: 55000, purchaseQty: 50, purchaseUnit: 'pcs', usageUnit: 'pcs', conversionFactor: 1, yieldPercent: 100, stock: 85, minStock: 40 }),
  ];

  const subRecipes = [
    {
      id: 'sub_sambal_matah',
      name: 'Sambal Matah Bali',
      items: [
        { ingredientId: 'ing_cabai', qty: 120 },
        { ingredientId: 'ing_bawang', qty: 200 },
      ],
      yieldQty: 400,
      yieldUnit: 'gr',
      totalCost: 23500,
      unitCost: 58.75,
      updatedAt: now,
    },
  ];

  const menus = [
    {
      id: 'menu_geprek_matah',
      name: 'Ayam Geprek Sambal Matah',
      category: 'Ayam Geprek',
      items: [
        { type: 'ingredient', refId: 'ing_ayam', qty: 110 },
        { type: 'ingredient', refId: 'ing_beras', qty: 100 },
        { type: 'subRecipe', refId: 'sub_sambal_matah', qty: 35 },
        { type: 'ingredient', refId: 'ing_bowl', qty: 1 },
      ],
      packagingCost: 1200,
      overheadCost: 1400,
      hpp: 12400,
      prices: { offline: 22000, gofood: 28000, grabfood: 27000, shopeefood: 27000 },
      updatedAt: now,
    },
    {
      id: 'menu_teriyaki',
      name: 'Rice Bowl Chicken Teriyaki',
      category: 'Rice Bowl',
      items: [
        { type: 'ingredient', refId: 'ing_ayam', qty: 120 },
        { type: 'ingredient', refId: 'ing_beras', qty: 100 },
        { type: 'ingredient', refId: 'ing_teriyaki', qty: 30 },
        { type: 'ingredient', refId: 'ing_bowl', qty: 1 },
      ],
      packagingCost: 1200,
      overheadCost: 1400,
      hpp: 13600,
      prices: { offline: 24000, gofood: 28000, grabfood: 27500, shopeefood: 27000 },
      updatedAt: now,
    },
    {
      id: 'menu_geprek_keju',
      name: 'Ayam Geprek Saus Keju',
      category: 'Ayam Geprek',
      items: [
        { type: 'ingredient', refId: 'ing_ayam', qty: 110 },
        { type: 'ingredient', refId: 'ing_beras', qty: 100 },
        { type: 'ingredient', refId: 'ing_bowl', qty: 1 },
      ],
      packagingCost: 1200,
      overheadCost: 1600,
      hpp: 14800,
      prices: { offline: 24000, gofood: 26000, grabfood: 26000, shopeefood: 25000 },
      updatedAt: now,
    },
    {
      id: 'menu_esteh',
      name: 'Es Teh Manis Jumbo',
      category: 'Minuman',
      items: [{ type: 'ingredient', refId: 'ing_teh', qty: 1 }],
      packagingCost: 700,
      overheadCost: 400,
      hpp: 2100,
      prices: { offline: 6000, gofood: 9000, grabfood: 8500, shopeefood: 8500 },
      updatedAt: now,
    },
  ];

  const transactions = [
    buildTransaction({
      id: 'tx_rb_1',
      date: hoursAgo(0, 15),
      channel: 'offline',
      items: [
        { menuId: 'menu_geprek_matah', name: 'Ayam Geprek Sambal Matah', qty: 3, price: 22000, hpp: 12400 },
        { menuId: 'menu_esteh', name: 'Es Teh Manis Jumbo', qty: 3, price: 6000, hpp: 2100 },
      ],
      paymentMethod: 'Tunai',
      isPaid: true,
    }),
    buildTransaction({
      id: 'tx_rb_2',
      date: hoursAgo(0, 55),
      channel: 'gofood',
      items: [
        { menuId: 'menu_teriyaki', name: 'Rice Bowl Chicken Teriyaki', qty: 2, price: 28000, hpp: 13600 },
        { menuId: 'menu_geprek_keju', name: 'Ayam Geprek Saus Keju', qty: 2, price: 26000, hpp: 14800 },
      ],
      paymentMethod: 'GoPay',
      isPaid: true,
    }),
    buildTransaction({
      id: 'tx_rb_3',
      date: hoursAgo(1, 30),
      channel: 'offline',
      items: [
        { menuId: 'menu_geprek_matah', name: 'Ayam Geprek Sambal Matah', qty: 4, price: 22000, hpp: 12400 },
      ],
      paymentMethod: 'Kasbon',
      customerName: 'Pak Hendra Bengkel',
      customerPhone: '6281233445566',
      isPaid: false,
    }),
    buildTransaction({
      id: 'tx_rb_4',
      date: hoursAgo(2, 10),
      channel: 'shopeefood',
      items: [
        { menuId: 'menu_teriyaki', name: 'Rice Bowl Chicken Teriyaki', qty: 3, price: 27000, hpp: 13600 },
        { menuId: 'menu_esteh', name: 'Es Teh Manis Jumbo', qty: 2, price: 8500, hpp: 2100 },
      ],
      paymentMethod: 'ShopeePay',
      isPaid: true,
    }),
    buildTransaction({
      id: 'tx_rb_5',
      date: hoursAgo(3, 5),
      channel: 'grabfood',
      items: [
        { menuId: 'menu_geprek_matah', name: 'Ayam Geprek Sambal Matah', qty: 2, price: 27000, hpp: 12400 },
      ],
      paymentMethod: 'OVO',
      isPaid: true,
    }),
    buildTransaction({
      id: 'tx_rb_6',
      date: daysAgo(2, 12),
      channel: 'offline',
      items: [
        { menuId: 'menu_teriyaki', name: 'Rice Bowl Chicken Teriyaki', qty: 5, price: 24000, hpp: 13600 },
        { menuId: 'menu_esteh', name: 'Es Teh Manis Jumbo', qty: 5, price: 6000, hpp: 2100 },
      ],
      paymentMethod: 'QRIS',
      isPaid: true,
    }),
  ];

  const expenses = [
    { id: 'exp_rb_1', date: hoursAgo(3, 0), category: 'Bahan Baku', title: 'Minyak Goreng 2 Liter', amount: 36000, note: 'Belanja pagi' },
    { id: 'exp_rb_2', date: hoursAgo(4, 20), category: 'Operasional', title: 'Tabung Gas LPG 3kg', amount: 22000, note: 'Warung depan' },
    { id: 'exp_rb_3', date: daysAgo(1, 10), category: 'Bahan Baku', title: 'Timun, Selada & Jeruk Limau', amount: 28000, note: 'Pasar pagi' },
  ];

  return { settings, ingredients, subRecipes, menus, transactions, expenses };
}

function createBakeryPreset() {
  const now = new Date().toISOString();
  const settings = {
    ...DEFAULT_SETTINGS,
    businessName: 'Loyang Hangat Kitchen',
    phone: '6281577008899',
    presetId: 'bakery',
    startedEmpty: false,
    fixedCostsMonthly: 2900000,
    targetProfitMonthly: 7000000,
    openDaysMonthly: 24,
    updatedAt: now,
  };

  const ingredients = [
    makeIngredient({ id: 'ing_dcc', name: 'Dark Cooking Chocolate', category: 'Bahan Utama', purchasePrice: 78000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', conversionFactor: 1000, yieldPercent: 100, stock: 300, minStock: 500 }),
    makeIngredient({ id: 'ing_butter', name: 'Butter Unsalted Anchor', category: 'Bahan Utama', purchasePrice: 68000, purchaseQty: 227, purchaseUnit: 'gr', usageUnit: 'gr', conversionFactor: 1, yieldPercent: 100, stock: 150, minStock: 250 }),
    makeIngredient({ id: 'ing_telur', name: 'Telur Ayam Negeri', category: 'Bahan Utama', purchasePrice: 30000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', conversionFactor: 1000, yieldPercent: 88, stock: 1800, minStock: 1000 }),
    makeIngredient({ id: 'ing_dimsum', name: 'Dimsum Ayam Frozen (Isi 50)', category: 'Bahan Utama', purchasePrice: 95000, purchaseQty: 50, purchaseUnit: 'pcs', usageUnit: 'pcs', conversionFactor: 1, yieldPercent: 100, stock: 24, minStock: 30 }),
    makeIngredient({ id: 'ing_mayo', name: 'Mayonaise Maestro', category: 'Bumbu', purchasePrice: 34000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', conversionFactor: 1000, yieldPercent: 98, stock: 750, minStock: 400 }),
    makeIngredient({ id: 'ing_saustomat', name: 'Saus Sambal & Tobiko Mix', category: 'Bumbu', purchasePrice: 48000, purchaseQty: 500, purchaseUnit: 'gr', usageUnit: 'gr', conversionFactor: 1, yieldPercent: 100, stock: 420, minStock: 200 }),
    makeIngredient({ id: 'ing_boxkue', name: 'Box Kraft Window + Kertas Roti', category: 'Kemasan', purchasePrice: 65000, purchaseQty: 25, purchaseUnit: 'pcs', usageUnit: 'pcs', conversionFactor: 1, yieldPercent: 100, stock: 34, minStock: 15 }),
  ];

  const subRecipes = [
    {
      id: 'sub_mentai',
      name: 'Saus Mentai Torch',
      items: [
        { ingredientId: 'ing_mayo', qty: 350 },
        { ingredientId: 'ing_saustomat', qty: 150 },
      ],
      yieldQty: 500,
      yieldUnit: 'gr',
      totalCost: 26540,
      unitCost: 53.08,
      updatedAt: now,
    },
  ];

  const menus = [
    {
      id: 'menu_brownies',
      name: 'Brownies Fudge 20x10',
      category: 'Baked Goods',
      items: [
        { type: 'ingredient', refId: 'ing_dcc', qty: 180 },
        { type: 'ingredient', refId: 'ing_butter', qty: 80 },
        { type: 'ingredient', refId: 'ing_telur', qty: 150 },
        { type: 'ingredient', refId: 'ing_boxkue', qty: 1 },
      ],
      packagingCost: 2600,
      overheadCost: 3500,
      hpp: 49200,
      prices: { offline: 85000, gofood: 105000, grabfood: 102000, shopeefood: 102000 },
      updatedAt: now,
    },
    {
      id: 'menu_dimsum_mentai',
      name: 'Dimsum Mentai (6 pcs)',
      category: 'Cemilan Gurih',
      items: [
        { type: 'ingredient', refId: 'ing_dimsum', qty: 6 },
        { type: 'subRecipe', refId: 'sub_mentai', qty: 60 },
      ],
      packagingCost: 1500,
      overheadCost: 1200,
      hpp: 17300,
      prices: { offline: 30000, gofood: 36000, grabfood: 35000, shopeefood: 35000 },
      updatedAt: now,
    },
    {
      id: 'menu_risol',
      name: 'Risoles Mayo Smoked Beef (4 pcs)',
      category: 'Cemilan Gurih',
      items: [
        { type: 'ingredient', refId: 'ing_mayo', qty: 70 },
        { type: 'ingredient', refId: 'ing_telur', qty: 80 },
      ],
      packagingCost: 1200,
      overheadCost: 1500,
      hpp: 12800,
      prices: { offline: 24000, gofood: 27000, grabfood: 26000, shopeefood: 26000 },
      updatedAt: now,
    },
    {
      id: 'menu_cookie',
      name: 'Choco Chip Soft Cookie',
      category: 'Baked Goods',
      items: [
        { type: 'ingredient', refId: 'ing_dcc', qty: 35 },
        { type: 'ingredient', refId: 'ing_butter', qty: 25 },
      ],
      packagingCost: 800,
      overheadCost: 1100,
      hpp: 12100,
      prices: { offline: 19000, gofood: 20000, grabfood: 19500, shopeefood: 19500 },
      updatedAt: now,
    },
  ];

  const transactions = [
    buildTransaction({
      id: 'tx_bk_1',
      date: hoursAgo(0, 30),
      channel: 'offline',
      items: [
        { menuId: 'menu_brownies', name: 'Brownies Fudge 20x10', qty: 2, price: 85000, hpp: 49200 },
        { menuId: 'menu_risol', name: 'Risoles Mayo Smoked Beef (4 pcs)', qty: 2, price: 24000, hpp: 12800 },
      ],
      paymentMethod: 'Transfer',
      isPaid: true,
    }),
    buildTransaction({
      id: 'tx_bk_2',
      date: hoursAgo(1, 20),
      channel: 'gofood',
      items: [
        { menuId: 'menu_dimsum_mentai', name: 'Dimsum Mentai (6 pcs)', qty: 3, price: 36000, hpp: 17300 },
      ],
      paymentMethod: 'GoPay',
      isPaid: true,
    }),
    buildTransaction({
      id: 'tx_bk_3',
      date: hoursAgo(2, 0),
      channel: 'offline',
      items: [
        { menuId: 'menu_brownies', name: 'Brownies Fudge 20x10', qty: 1, price: 85000, hpp: 49200 },
        { menuId: 'menu_cookie', name: 'Choco Chip Soft Cookie', qty: 2, price: 19000, hpp: 12100 },
      ],
      paymentMethod: 'Kasbon',
      customerName: 'Ibu Rina Arisan',
      customerPhone: '6281299887766',
      isPaid: false,
    }),
    buildTransaction({
      id: 'tx_bk_4',
      date: hoursAgo(2, 50),
      channel: 'grabfood',
      items: [
        { menuId: 'menu_risol', name: 'Risoles Mayo Smoked Beef (4 pcs)', qty: 2, price: 26000, hpp: 12800 },
        { menuId: 'menu_cookie', name: 'Choco Chip Soft Cookie', qty: 2, price: 19500, hpp: 12100 },
      ],
      paymentMethod: 'OVO',
      isPaid: true,
    }),
    buildTransaction({
      id: 'tx_bk_5',
      date: daysAgo(3, 15),
      channel: 'offline',
      items: [
        { menuId: 'menu_dimsum_mentai', name: 'Dimsum Mentai (6 pcs)', qty: 4, price: 30000, hpp: 17300 },
      ],
      paymentMethod: 'QRIS',
      isPaid: true,
    }),
  ];

  const expenses = [
    { id: 'exp_bk_1', date: hoursAgo(3, 15), category: 'Operasional', title: 'Listrik Oven & Mixer', amount: 45000, note: 'Token listrik dapur' },
    { id: 'exp_bk_2', date: hoursAgo(4, 0), category: 'Kemasan', title: 'Stiker Logo & Pita Box', amount: 30000, note: 'Percetakan lokal' },
  ];

  return { settings, ingredients, subRecipes, menus, transactions, expenses };
}

export function getPresetData(presetId) {
  let preset;
  if (presetId === 'ricebowl') preset = createRiceBowlPreset();
  else if (presetId === 'bakery') preset = createBakeryPreset();
  else preset = createKopiPreset();

  const synced = syncPresetCosts(preset.ingredients, preset.subRecipes, preset.menus);
  return {
    ...preset,
    subRecipes: synced.subRecipes,
    menus: synced.menus,
  };
}

/**
 * Load a chosen preset into IndexedDB, replacing existing data cleanly.
 */
export async function loadPresetIntoDB(presetId) {
  const preset = getPresetData(presetId);
  await clearAllData();
  await put('settings', preset.settings);
  await bulkPut('ingredients', preset.ingredients);
  await bulkPut('subRecipes', preset.subRecipes);
  await bulkPut('menus', preset.menus);
  await bulkPut('transactions', preset.transactions);
  await bulkPut('expenses', preset.expenses);
  return preset;
}
