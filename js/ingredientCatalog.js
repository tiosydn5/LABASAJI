/**
 * LabaSaji Ingredient Catalog & Inline Quick-Add Modal
 * 1. COMMON_INGREDIENT_CATALOG: 44+ common Indonesian F&B ingredients with editable initial estimates.
 * 2. openCommonCatalogModal(): Multi-select picker with inline price editing & duplicate detection.
 * 3. openQuickAddIngredientModal(): Fast z-[60] modal callable directly from Menu / Sub-Recipe forms
 *    without losing unsaved recipe progress.
 */

import { put } from './db.js';
import {
  INGREDIENT_CATEGORIES,
  PURCHASE_UNITS,
  USAGE_UNITS,
  getDefaultUsageUnit,
  calculateIngredientCost,
  safeNum,
} from './hppEngine.js';
import { canAddMore, getLiteLimitFor, isPro } from './license.js';
import {
  escapeHtml,
  formatRupiah,
  formatUnitCost,
  formatNumber,
  generateId,
  showToast,
  refreshIcons,
} from './utils.js';

export const CATALOG_GROUPS = [
  'Semua',
  'Ayam, Daging & Telur',
  'Sembako & Bumbu',
  'Kopi, Teh & Minuman',
  'Bakery & Cemilan',
  'Kemasan',
];

export const COMMON_INGREDIENT_CATALOG = [
  // Ayam, Daging & Telur
  { group: 'Ayam, Daging & Telur', name: 'Dada Ayam Fillet', category: 'Bahan Utama', purchasePrice: 52000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 95 },
  { group: 'Ayam, Daging & Telur', name: 'Ayam Potong Segar', category: 'Bahan Utama', purchasePrice: 38000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 80 },
  { group: 'Ayam, Daging & Telur', name: 'Daging Sapi Slice', category: 'Bahan Utama', purchasePrice: 135000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 95 },
  { group: 'Ayam, Daging & Telur', name: 'Telur Ayam Negeri', category: 'Bahan Utama', purchasePrice: 28000, purchaseQty: 16, purchaseUnit: 'pcs', usageUnit: 'pcs', yieldPercent: 100 },
  { group: 'Ayam, Daging & Telur', name: 'Bakso Sapi', category: 'Bahan Utama', purchasePrice: 45000, purchaseQty: 50, purchaseUnit: 'pcs', usageUnit: 'pcs', yieldPercent: 100 },
  { group: 'Ayam, Daging & Telur', name: 'Sosis Ayam / Sapi', category: 'Bahan Utama', purchasePrice: 32000, purchaseQty: 15, purchaseUnit: 'pcs', usageUnit: 'pcs', yieldPercent: 100 },
  { group: 'Ayam, Daging & Telur', name: 'Ikan Dori / Patin Fillet', category: 'Bahan Utama', purchasePrice: 48000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 90 },
  { group: 'Ayam, Daging & Telur', name: 'Udang Kupas', category: 'Bahan Utama', purchasePrice: 85000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 85 },

  // Sembako & Bumbu
  { group: 'Sembako & Bumbu', name: 'Beras Pulen', category: 'Bahan Utama', purchasePrice: 75000, purchaseQty: 5, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Sembako & Bumbu', name: 'Minyak Goreng', category: 'Bumbu', purchasePrice: 36000, purchaseQty: 2, purchaseUnit: 'liter', usageUnit: 'ml', yieldPercent: 100 },
  { group: 'Sembako & Bumbu', name: 'Tepung Terigu Serbaguna', category: 'Bahan Utama', purchasePrice: 14000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Sembako & Bumbu', name: 'Tepung Tapioka / Maizena', category: 'Bahan Utama', purchasePrice: 16000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Sembako & Bumbu', name: 'Gula Pasir', category: 'Bumbu', purchasePrice: 17500, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Sembako & Bumbu', name: 'Garam Halus', category: 'Bumbu', purchasePrice: 6000, purchaseQty: 500, purchaseUnit: 'gr', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Sembako & Bumbu', name: 'Bawang Putih', category: 'Bumbu', purchasePrice: 42000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 85 },
  { group: 'Sembako & Bumbu', name: 'Bawang Merah', category: 'Bumbu', purchasePrice: 38000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 85 },
  { group: 'Sembako & Bumbu', name: 'Cabai Rawit Merah', category: 'Bumbu', purchasePrice: 55000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 90 },
  { group: 'Sembako & Bumbu', name: 'Kecap Manis', category: 'Bumbu', purchasePrice: 22000, purchaseQty: 550, purchaseUnit: 'ml', usageUnit: 'ml', yieldPercent: 100 },
  { group: 'Sembako & Bumbu', name: 'Saus Sambal / Tomat', category: 'Bumbu', purchasePrice: 18000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Sembako & Bumbu', name: 'Saus Tiram', category: 'Bumbu', purchasePrice: 24000, purchaseQty: 500, purchaseUnit: 'ml', usageUnit: 'ml', yieldPercent: 100 },
  { group: 'Sembako & Bumbu', name: 'Kaldu Bubuk Ayam/Sapi', category: 'Bumbu', purchasePrice: 18000, purchaseQty: 250, purchaseUnit: 'gr', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Sembako & Bumbu', name: 'Mie Telur / Mie Basah', category: 'Bahan Utama', purchasePrice: 22000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 100 },

  // Kopi, Teh & Minuman
  { group: 'Kopi, Teh & Minuman', name: 'Biji Kopi Espresso Blend', category: 'Bahan Utama', purchasePrice: 180000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 98 },
  { group: 'Kopi, Teh & Minuman', name: 'Susu UHT Full Cream', category: 'Bahan Utama', purchasePrice: 19500, purchaseQty: 1, purchaseUnit: 'liter', usageUnit: 'ml', yieldPercent: 100 },
  { group: 'Kopi, Teh & Minuman', name: 'Susu Oat (Oat Milk)', category: 'Bahan Utama', purchasePrice: 36000, purchaseQty: 1, purchaseUnit: 'liter', usageUnit: 'ml', yieldPercent: 100 },
  { group: 'Kopi, Teh & Minuman', name: 'Susu Kental Manis / Evaporasi', category: 'Bahan Utama', purchasePrice: 16000, purchaseQty: 500, purchaseUnit: 'ml', usageUnit: 'ml', yieldPercent: 100 },
  { group: 'Kopi, Teh & Minuman', name: 'Gula Aren Cair', category: 'Bumbu', purchasePrice: 32000, purchaseQty: 1, purchaseUnit: 'liter', usageUnit: 'ml', yieldPercent: 100 },
  { group: 'Kopi, Teh & Minuman', name: 'Bubuk Matcha', category: 'Bahan Utama', purchasePrice: 95000, purchaseQty: 500, purchaseUnit: 'gr', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Kopi, Teh & Minuman', name: 'Bubuk Cokelat Premium', category: 'Bahan Utama', purchasePrice: 75000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Kopi, Teh & Minuman', name: 'Daun Teh Hitam / Melati', category: 'Bahan Utama', purchasePrice: 28000, purchaseQty: 500, purchaseUnit: 'gr', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Kopi, Teh & Minuman', name: 'Sirup Vanilla / Caramel', category: 'Bumbu', purchasePrice: 85000, purchaseQty: 750, purchaseUnit: 'ml', usageUnit: 'ml', yieldPercent: 100 },
  { group: 'Kopi, Teh & Minuman', name: 'Es Batu Kristal', category: 'Lainnya', purchasePrice: 12000, purchaseQty: 10, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 90 },

  // Bakery & Cemilan
  { group: 'Bakery & Cemilan', name: 'Tepung Protein Tinggi', category: 'Bahan Utama', purchasePrice: 16500, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Bakery & Cemilan', name: 'Butter / Mentega Tawar', category: 'Bahan Utama', purchasePrice: 52000, purchaseQty: 250, purchaseUnit: 'gr', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Bakery & Cemilan', name: 'Margarin Serbaguna', category: 'Bahan Utama', purchasePrice: 18000, purchaseQty: 500, purchaseUnit: 'gr', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Bakery & Cemilan', name: 'Cokelat Batang (DCC)', category: 'Bahan Utama', purchasePrice: 68000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Bakery & Cemilan', name: 'Keju Cheddar Parut', category: 'Bahan Utama', purchasePrice: 24000, purchaseQty: 165, purchaseUnit: 'gr', usageUnit: 'gr', yieldPercent: 100 },
  { group: 'Bakery & Cemilan', name: 'Kentang Goreng Beku', category: 'Bahan Utama', purchasePrice: 36000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 95 },
  { group: 'Bakery & Cemilan', name: 'Pisang Kepok / Uli', category: 'Bahan Utama', purchasePrice: 22000, purchaseQty: 1, purchaseUnit: 'kg', usageUnit: 'gr', yieldPercent: 70 },

  // Kemasan
  { group: 'Kemasan', name: 'Cup Plastik 16oz + Tutup', category: 'Kemasan', purchasePrice: 32500, purchaseQty: 50, purchaseUnit: 'pcs', usageUnit: 'pcs', yieldPercent: 100 },
  { group: 'Kemasan', name: 'Paper Bowl / Rice Box', category: 'Kemasan', purchasePrice: 55000, purchaseQty: 50, purchaseUnit: 'pcs', usageUnit: 'pcs', yieldPercent: 100 },
  { group: 'Kemasan', name: 'Sedotan + Plastik Tenteng', category: 'Kemasan', purchasePrice: 18000, purchaseQty: 100, purchaseUnit: 'pcs', usageUnit: 'pcs', yieldPercent: 100 },
  { group: 'Kemasan', name: 'Sendok & Garpu Plastik', category: 'Kemasan', purchasePrice: 16000, purchaseQty: 100, purchaseUnit: 'pcs', usageUnit: 'pcs', yieldPercent: 100 },
  { group: 'Kemasan', name: 'Paper Bag / Dus Kue', category: 'Kemasan', purchasePrice: 45000, purchaseQty: 50, purchaseUnit: 'pcs', usageUnit: 'pcs', yieldPercent: 100 },
];

function closeDynamicModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  modal.innerHTML = '';
  if (modal._escHandler) {
    document.removeEventListener('keydown', modal._escHandler);
    modal._escHandler = null;
  }
  // Only restore body scroll if no other modal is open
  const otherOpen = document.querySelector('[role="dialog"].flex');
  if (!otherOpen) {
    document.body.style.overflow = '';
  }
}

function openDynamicModal(modalId, contentHtml, { zClass = 'z-50' } = {}) {
  let modal = document.getElementById(modalId);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = modalId;
    modal.className = `fixed inset-0 ${zClass} hidden items-center justify-center p-4 bg-ink/45`;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);
  }
  modal.innerHTML = contentHtml;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  refreshIcons();

  const handleEsc = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeDynamicModal(modalId);
    }
  };
  modal.onclick = (e) => {
    if (e.target === modal) closeDynamicModal(modalId);
  };
  document.addEventListener('keydown', handleEsc);
  modal._escHandler = handleEsc;
  return modal;
}

/**
 * Fast z-[60] Quick-Add Ingredient modal callable directly inside Menu or Sub-Recipe forms
 * without closing the parent form.
 */
export function openQuickAddIngredientModal({ existingCount = 0, onCreated, onOpenUpgrade } = {}) {
  if (!canAddMore('ingredients', existingCount)) {
    if (typeof onOpenUpgrade === 'function') {
      onOpenUpgrade(
        `Batas Mode Lite (maksimal ${getLiteLimitFor('ingredients')} Bahan Baku) tercapai. Upgrade ke LabaSaji Pro untuk bahan baku tanpa batas.`
      );
    } else {
      showToast(`Batas Mode Lite (${getLiteLimitFor('ingredients')} Bahan Baku) tercapai.`, 'warning');
    }
    return;
  }

  const modalId = 'quick-add-ingredient-modal';
  const modal = openDynamicModal(
    modalId,
    `
      <div class="ls-bento-tile ls-sheet-slide-up w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3 bg-brandSoft/40">
          <div>
            <h2 class="text-[15.5px] font-semibold text-ink">Tambah Bahan Baku Cepat</h2>
            <p class="text-[11.5px] text-inkMuted">Langsung tersimpan ke Master Bahan &amp; terpilih di resep ini.</p>
          </div>
          <button type="button" data-close-quick-ing class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-surface flex items-center justify-center" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <form id="quick-ing-form" class="p-5 overflow-y-auto space-y-3.5">
          <div>
            <label for="qing-name" class="block text-[12px] font-medium text-inkSecondary mb-1">Nama Bahan *</label>
            <input id="qing-name" name="name" type="text" required maxlength="80" class="ls-input" placeholder="Contoh: Sirup Hazelnut / Daun Jeruk" />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="qing-cat" class="block text-[12px] font-medium text-inkSecondary mb-1">Kategori</label>
              <select id="qing-cat" name="category" class="ls-input">
                ${INGREDIENT_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label for="qing-price" class="block text-[12px] font-medium text-inkSecondary mb-1">Harga Beli (Rp) *</label>
              <input id="qing-price" name="purchasePrice" type="number" required min="1" step="any" class="ls-input tabular-nums" placeholder="25000" />
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            <div>
              <label for="qing-qty" class="block text-[12px] font-medium text-inkSecondary mb-1">Jml Beli *</label>
              <input id="qing-qty" name="purchaseQty" type="number" required min="0.01" step="any" value="1" class="ls-input tabular-nums" />
            </div>
            <div>
              <label for="qing-punit" class="block text-[12px] font-medium text-inkSecondary mb-1">Satuan Beli</label>
              <select id="qing-punit" name="purchaseUnit" class="ls-input">
                ${PURCHASE_UNITS.map((u) => `<option value="${u}">${u}</option>`).join('')}
              </select>
            </div>
            <div>
              <label for="qing-uunit" class="block text-[12px] font-medium text-inkSecondary mb-1">Satuan Pakai</label>
              <select id="qing-uunit" name="usageUnit" class="ls-input">
                ${USAGE_UNITS.map((u) => `<option value="${u}">${u}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="p-3 rounded-[12px] bg-subtle border border-borderDefault flex items-center justify-between gap-2 text-[12px]">
            <span class="text-inkSecondary">Harga Efektif:</span>
            <strong id="qing-preview" class="text-[14px] text-brand tabular-nums">Rp 0 / gr</strong>
          </div>

          <div class="pt-2 border-t border-borderDefault flex items-center justify-end gap-2">
            <button type="button" data-close-quick-ing class="ls-btn-secondary">Batal</button>
            <button type="submit" class="ls-btn-primary">Simpan &amp; Pakai</button>
          </div>
        </form>
      </div>
    `,
    { zClass: 'z-[60]' }
  );

  modal.querySelectorAll('[data-close-quick-ing]').forEach((b) => {
    b.addEventListener('click', () => closeDynamicModal(modalId));
  });

  const form = modal.querySelector('#quick-ing-form');
  const priceEl = form.querySelector('#qing-price');
  const qtyEl = form.querySelector('#qing-qty');
  const pUnitEl = form.querySelector('#qing-punit');
  const uUnitEl = form.querySelector('#qing-uunit');
  const prevEl = form.querySelector('#qing-preview');

  const updatePreview = () => {
    const calc = calculateIngredientCost({
      purchasePrice: safeNum(priceEl.value, 0),
      purchaseQty: safeNum(qtyEl.value, 0),
      purchaseUnit: pUnitEl.value,
      usageUnit: uUnitEl.value,
      yieldPercent: 100,
    });
    prevEl.textContent =
      calc.effectiveQty > 0
        ? `${formatUnitCost(calc.unitCost)} / ${uUnitEl.value}`
        : `Rp 0 / ${uUnitEl.value}`;
  };

  pUnitEl.addEventListener('change', () => {
    uUnitEl.value = getDefaultUsageUnit(pUnitEl.value);
    updatePreview();
  });
  [priceEl, qtyEl, uUnitEl].forEach((el) => el.addEventListener('input', updatePreview));
  updatePreview();
  form.querySelector('#qing-name')?.focus();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const purchasePrice = safeNum(fd.get('purchasePrice'), 0);
    const purchaseQty = safeNum(fd.get('purchaseQty'), 0);
    const purchaseUnit = String(fd.get('purchaseUnit') || 'kg');
    const usageUnit = String(fd.get('usageUnit') || 'gr');
    const category = String(fd.get('category') || 'Bahan Utama');

    if (!name || purchasePrice <= 0 || purchaseQty <= 0) {
      showToast('Lengkapi nama, harga beli (> 0), dan jumlah beli (> 0).', 'warning');
      return;
    }

    const calc = calculateIngredientCost({
      purchasePrice,
      purchaseQty,
      purchaseUnit,
      usageUnit,
      yieldPercent: 100,
    });

    const record = {
      id: generateId('ing'),
      name,
      category,
      purchasePrice,
      purchaseQty,
      purchaseUnit,
      usageUnit,
      yieldPercent: 100,
      effectiveQty: calc.effectiveQty,
      unitCost: calc.unitCost,
      stock: calc.effectiveQty,
      minStock: Math.round(calc.effectiveQty * 0.2),
      updatedAt: new Date().toISOString(),
    };

    try {
      await put('ingredients', record);
      closeDynamicModal(modalId);
      showToast(`Bahan "${name}" ditambahkan & siap dipakai di resep.`);
      if (typeof onCreated === 'function') onCreated(record);
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan bahan baru.', 'danger');
    }
  });
}

/**
 * Interactive Common Ingredient Catalog Picker Modal (44+ Indonesian F&B ingredients).
 */
export function openCommonCatalogModal({ existingIngredients = [], onImported, onOpenUpgrade } = {}) {
  const modalId = 'common-ingredient-catalog-modal';
  const existingNames = new Set(existingIngredients.map((i) => String(i.name || '').trim().toLowerCase()));
  const selectedIndexes = new Set();
  const customPrices = new Map();
  let activeGroup = 'Semua';
  let searchQuery = '';

  const maxLite = getLiteLimitFor('ingredients');
  const proActive = isPro();
  const remainingSlots = proActive ? Infinity : Math.max(0, maxLite - existingIngredients.length);

  const modal = openDynamicModal(
    modalId,
    `<div id="catalog-modal-inner" class="w-full max-w-2xl"></div>`
  );

  function renderModalBody() {
    const inner = modal.querySelector('#catalog-modal-inner');
    if (!inner) return;

    const q = searchQuery.trim().toLowerCase();
    const visibleItems = COMMON_INGREDIENT_CATALOG.map((item, idx) => ({ ...item, idx })).filter((item) => {
      const matchGroup = activeGroup === 'Semua' || item.group === activeGroup;
      const matchQ = !q || item.name.toLowerCase().includes(q) || item.group.toLowerCase().includes(q);
      return matchGroup && matchQ;
    });

    inner.innerHTML = `
      <div class="ls-bento-tile ls-sheet-slide-up w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold text-ink">Katalog Bahan Umum UMKM</h2>
            <p class="text-[12px] text-inkMuted">Centang bahan yang Anda pakai &amp; sesuaikan harga belinya dalam 1 langkah.</p>
          </div>
          <button type="button" data-close-catalog class="w-10 h-10 rounded-[10px] text-inkMuted hover:bg-subtle flex items-center justify-center shrink-0" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <div class="px-5 pt-3.5 pb-2 space-y-2.5 border-b border-borderDefault bg-subtle/40">
          <p class="text-[11.5px] text-inkSecondary leading-snug">
            <strong>Catatan:</strong> Harga di bawah adalah <em>estimasi awal</em>. Ubah harga beli sesuai nota belanja/supplier Anda agar HPP 100% akurat.
            ${!proActive ? ` (Sisa kuota Mode Lite: <strong class="tabular-nums">${remainingSlots}</strong> bahan)` : ''}
          </p>

          <div class="relative">
            <i data-lucide="search" class="w-4 h-4 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true"></i>
            <input
              id="catalog-search"
              type="search"
              value="${escapeHtml(searchQuery)}"
              placeholder="Cari bahan umum (ayam, kopi, susu, cup, beras...)"
              class="ls-input !pl-9 !min-h-[38px] text-[13px]"
            />
          </div>

          <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
            ${CATALOG_GROUPS.map(
              (g) => `
                <button
                  type="button"
                  data-cat-group="${escapeHtml(g)}"
                  class="px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                    activeGroup === g
                      ? 'bg-brand text-white border-brand'
                      : 'bg-surface text-inkSecondary border-borderDefault hover:bg-subtle'
                  }"
                >
                  ${escapeHtml(g)}
                </button>
              `
            ).join('')}
          </div>
        </div>

        <div class="p-4 overflow-y-auto flex-1 divide-y divide-borderDefault">
          ${
            visibleItems.length === 0
              ? `<p class="text-[13px] text-inkMuted text-center py-8">Tidak ada bahan yang cocok dengan pencarian.</p>`
              : visibleItems
                  .map((item) => {
                    const alreadyExists = existingNames.has(item.name.toLowerCase());
                    const isChecked = selectedIndexes.has(item.idx);
                    const priceVal = customPrices.has(item.idx) ? customPrices.get(item.idx) : item.purchasePrice;
                    return `
                      <div class="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${alreadyExists ? 'opacity-55' : ''}">
                        <label class="flex items-start gap-2.5 min-w-0 flex-1 ${alreadyExists ? 'cursor-not-allowed' : 'cursor-pointer'}">
                          <input
                            type="checkbox"
                            data-cat-chk="${item.idx}"
                            ${isChecked ? 'checked' : ''}
                            ${alreadyExists ? 'disabled' : ''}
                            class="mt-1 w-4 h-4 accent-brand shrink-0"
                          />
                          <div class="min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                              <span class="text-[13.5px] font-semibold text-ink">${escapeHtml(item.name)}</span>
                              ${alreadyExists ? '<span class="ls-pill ls-pill-sehat !text-[10px] !py-0">Sudah ada</span>' : ''}
                            </div>
                            <p class="text-[11px] text-inkMuted tabular-nums">
                              ${formatNumber(item.purchaseQty)} ${escapeHtml(item.purchaseUnit)} &rarr; ${escapeHtml(item.usageUnit)} (Yield ${item.yieldPercent}%) &bull; ${escapeHtml(item.category)}
                            </p>
                          </div>
                        </label>
                        <div class="flex items-center gap-1.5 pl-6 sm:pl-0 shrink-0">
                          <span class="text-[11px] text-inkMuted">Rp</span>
                          <input
                            type="number"
                            min="1"
                            step="500"
                            data-cat-price="${item.idx}"
                            value="${priceVal}"
                            ${alreadyExists ? 'disabled' : ''}
                            class="ls-input !min-h-[34px] w-28 text-[12.5px] font-semibold tabular-nums text-right"
                            aria-label="Harga beli ${escapeHtml(item.name)}"
                          />
                        </div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>

        <div class="px-5 py-3.5 border-t border-borderDefault flex flex-wrap items-center justify-between gap-2.5 bg-surface">
          <span class="text-[12px] text-inkSecondary tabular-nums">
            <strong class="text-ink">${selectedIndexes.size}</strong> bahan dipilih
          </span>
          <div class="flex items-center gap-2">
            <button type="button" data-close-catalog class="ls-btn-secondary !min-h-[38px] text-[12.5px]">Batal</button>
            <button
              type="button"
              id="btn-import-selected-catalog"
              class="ls-btn-primary !min-h-[38px] text-[12.5px]"
              ${selectedIndexes.size === 0 ? 'disabled' : ''}
            >
              Tambahkan ${selectedIndexes.size > 0 ? `(${selectedIndexes.size})` : ''} Bahan
            </button>
          </div>
        </div>
      </div>
    `;

    refreshIcons();

    inner.querySelectorAll('[data-close-catalog]').forEach((b) => {
      b.addEventListener('click', () => closeDynamicModal(modalId));
    });

    const searchInput = inner.querySelector('#catalog-search');
    searchInput?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderModalBody();
      const next = modal.querySelector('#catalog-search');
      if (next) {
        next.focus();
        if (typeof pos === 'number') next.setSelectionRange(pos, pos);
      }
    });

    inner.querySelectorAll('[data-cat-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGroup = btn.dataset.catGroup;
        renderModalBody();
      });
    });

    inner.querySelectorAll('[data-cat-chk]').forEach((chk) => {
      chk.addEventListener('change', (e) => {
        const idx = Number(chk.dataset.catChk);
        if (e.target.checked) {
          if (!proActive && selectedIndexes.size >= remainingSlots) {
            e.target.checked = false;
            if (typeof onOpenUpgrade === 'function') {
              closeDynamicModal(modalId);
              onOpenUpgrade(
                `Sisa kuota Mode Lite tinggal ${remainingSlots} bahan (maks. ${maxLite} bahan). Upgrade ke LabaSaji Pro untuk impor bahan tanpa batas.`
              );
            } else {
              showToast(`Maksimal ${remainingSlots} bahan lagi di Mode Lite.`, 'warning');
            }
            return;
          }
          selectedIndexes.add(idx);
        } else {
          selectedIndexes.delete(idx);
        }
        renderModalBody();
      });
    });

    inner.querySelectorAll('[data-cat-price]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const idx = Number(inp.dataset.catPrice);
        customPrices.set(idx, Math.max(1, safeNum(e.target.value, 1)));
      });
    });

    inner.querySelector('#btn-import-selected-catalog')?.addEventListener('click', async () => {
      if (selectedIndexes.size === 0) return;
      let addedCount = 0;
      for (const idx of selectedIndexes) {
        const item = COMMON_INGREDIENT_CATALOG[idx];
        if (!item || existingNames.has(item.name.toLowerCase())) continue;
        const purchasePrice = Math.max(1, safeNum(customPrices.get(idx) ?? item.purchasePrice, item.purchasePrice));
        const calc = calculateIngredientCost({
          purchasePrice,
          purchaseQty: item.purchaseQty,
          purchaseUnit: item.purchaseUnit,
          usageUnit: item.usageUnit,
          yieldPercent: item.yieldPercent,
        });
        await put('ingredients', {
          id: generateId('ing'),
          name: item.name,
          category: item.category,
          purchasePrice,
          purchaseQty: item.purchaseQty,
          purchaseUnit: item.purchaseUnit,
          usageUnit: item.usageUnit,
          yieldPercent: item.yieldPercent,
          effectiveQty: calc.effectiveQty,
          unitCost: calc.unitCost,
          stock: calc.effectiveQty,
          minStock: Math.round(calc.effectiveQty * 0.2),
          updatedAt: new Date().toISOString(),
        });
        addedCount += 1;
      }
      closeDynamicModal(modalId);
      if (addedCount > 0) {
        showToast(`${addedCount} bahan baku berhasil ditambahkan. Sesuaikan harga beli kapan saja.`);
        if (typeof onImported === 'function') await onImported();
      }
    });
  }

  renderModalBody();
}
