/**
 * Dapur & HPP — Tab 1: Master Bahan Baku
 * CRUD Bahan Baku dengan Auto-Konversi Satuan, Faktor Susut (Yield %),
 * Live Preview Kalkulasi, dan Modal Impact Alert saat harga bahan berubah.
 */

import { getAll, getById, put, deleteById } from '../db.js';
import { canAddMore, getLiteLimitFor } from '../license.js';
import { openCommonCatalogModal } from '../ingredientCatalog.js';
import {
  INGREDIENT_CATEGORIES,
  PURCHASE_UNITS,
  USAGE_UNITS,
  getDefaultUsageUnit,
  calculateIngredientCost,
  getStockStatus,
  saveIngredientWithCascade,
  safeNum,
} from '../hppEngine.js';
import {
  escapeHtml,
  formatRupiah,
  formatUnitCost,
  formatNumber,
  formatPercent,
  getMarginBadgeMeta,
  generateId,
  showToast,
  refreshIcons,
} from '../utils.js';

const bahanState = {
  search: '',
  category: 'all',
};

function openModal(modalId, contentHtml) {
  let modal = document.getElementById(modalId);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-4 bg-ink/40';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);
  }
  modal.innerHTML = contentHtml;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  refreshIcons();

  const handleBackdrop = (e) => {
    if (e.target === modal) closeModal(modalId);
  };
  const handleEsc = (e) => {
    if (e.key === 'Escape') {
      closeModal(modalId);
      document.removeEventListener('keydown', handleEsc);
    }
  };
  modal.onclick = handleBackdrop;
  document.addEventListener('keydown', handleEsc);
  modal._escHandler = handleEsc;
  return modal;
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  modal.innerHTML = '';
  document.body.style.overflow = '';
  if (modal._escHandler) {
    document.removeEventListener('keydown', modal._escHandler);
    modal._escHandler = null;
  }
}

/**
 * Show Impact Alert Modal summarizing affected menus when an ingredient's cost changes.
 */
function showImpactAlertModal(result, { onAfterAction }) {
  const { savedIngredient, prevIngredient, impactedMenus } = result;
  const oldUnitCost = safeNum(prevIngredient?.unitCost, 0);
  const newUnitCost = safeNum(savedIngredient?.unitCost, 0);
  const isIncrease = newUnitCost > oldUnitCost;

  const rowsHtml = impactedMenus
    .map((m) => {
      const offOldBadge = getMarginBadgeMeta(m.oldOffline.status);
      const offNewBadge = getMarginBadgeMeta(m.newOffline.status);
      const gfOldBadge = getMarginBadgeMeta(m.oldGofood.status);
      const gfNewBadge = getMarginBadgeMeta(m.newGofood.status);
      const needsAttention = m.newOffline.status !== 'sehat' || m.newGofood.status !== 'sehat';
      const diffSign = m.hppDiff > 0 ? '+' : '';
      const diffClass = m.hppDiff > 0 ? 'text-danger' : 'text-brand';

      return `
        <div class="p-4 rounded-[12px] border border-borderDefault bg-surface space-y-3" data-impact-card="${escapeHtml(m.menuId)}">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 class="text-[14px] font-semibold text-ink">${escapeHtml(m.menuName)}</h4>
              <p class="text-[12px] text-inkSecondary tabular-nums mt-0.5">
                HPP: <span class="text-inkMuted line-through">${formatRupiah(m.oldHpp)}</span>
                &rarr; <strong class="text-ink">${formatRupiah(m.newHpp)}</strong>
                <span class="font-semibold ${diffClass}">(${diffSign}${formatRupiah(m.hppDiff)})</span>
              </p>
            </div>
            ${
              needsAttention
                ? `<span class="ls-pill ${m.newGofood.status === 'boncos' || m.newOffline.status === 'boncos' ? 'ls-pill-boncos' : 'ls-pill-waspada'}">Perlu Cek Harga</span>`
                : `<span class="ls-pill ls-pill-sehat">Masih Sehat</span>`
            }
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[12px]">
            <div class="p-2.5 rounded-[10px] bg-subtle/60 border border-borderDefault">
              <div class="flex items-center justify-between">
                <span class="font-medium text-inkSecondary">Margin Offline</span>
                <span class="${offNewBadge.pillClass} tabular-nums">${offNewBadge.label} ${formatPercent(m.newOffline.marginPercent)}</span>
              </div>
              <p class="text-inkMuted tabular-nums mt-1">
                Sebelumnya: ${formatPercent(m.oldOffline.marginPercent)} (${offOldBadge.label})
              </p>
            </div>

            <div class="p-2.5 rounded-[10px] bg-subtle/60 border border-borderDefault">
              <div class="flex items-center justify-between">
                <span class="font-medium text-inkSecondary">Margin GoFood</span>
                <span class="${gfNewBadge.pillClass} tabular-nums">${gfNewBadge.label} ${formatPercent(m.newGofood.marginPercent)}</span>
              </div>
              <p class="text-inkMuted tabular-nums mt-1">
                Sebelumnya: ${formatPercent(m.oldGofood.marginPercent)} (${gfOldBadge.label})
              </p>
            </div>
          </div>

          ${
            m.hppDiff > 0 && needsAttention
              ? `
                <div class="p-3 rounded-[10px] bg-warnSoft border border-[#FDE68A] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div class="text-[12px] text-warn tabular-nums">
                    <span class="font-semibold">Saran penyesuaian harga:</span>
                    Offline <strong>${formatRupiah(m.suggestedOffline)}</strong> &bull;
                    GoFood <strong>${formatRupiah(m.suggestedGofood)}</strong>
                  </div>
                  <button
                    type="button"
                    data-apply-suggestion="${escapeHtml(m.menuId)}"
                    data-sug-offline="${m.suggestedOffline}"
                    data-sug-gofood="${m.suggestedGofood}"
                    class="ls-btn-secondary !min-h-[34px] text-[12px] px-3 shrink-0"
                  >
                    Terapkan Harga
                  </button>
                </div>
              `
              : ''
          }
        </div>
      `;
    })
    .join('');

  const modal = openModal(
    'impact-alert-modal',
    `
      <div class="ls-bento-tile ls-alert-slide-down w-[95vw] sm:w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-start justify-between gap-3 ${isIncrease ? 'bg-dangerSoft/70' : 'bg-brandSoft/70'}">
          <div class="flex items-start gap-3">
            <span class="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${isIncrease ? 'bg-dangerSoft text-danger border border-[#FECDD3]' : 'bg-brandSoft text-brand border border-[#A7F3D0]'}">
              <i data-lucide="${isIncrease ? 'alert-triangle' : 'trending-down'}" class="w-5 h-5" aria-hidden="true"></i>
            </span>
            <div>
              <h2 class="text-[16px] font-semibold text-ink">Impact Alert: Harga Bahan Berubah</h2>
              <p class="text-[12px] text-inkSecondary mt-0.5 tabular-nums">
                <strong>${escapeHtml(savedIngredient.name)}</strong>:
                ${formatUnitCost(oldUnitCost)}/${escapeHtml(savedIngredient.usageUnit)}
                &rarr; <strong>${formatUnitCost(newUnitCost)}/${escapeHtml(savedIngredient.usageUnit)}</strong>.
                ${impactedMenus.length} menu otomatis dihitung ulang.
              </p>
            </div>
          </div>
          <button type="button" data-close-impact class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-surface hover:text-ink flex items-center justify-center shrink-0" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-3 bg-canvas/60">
          ${rowsHtml}
        </div>

        <div class="px-5 py-3.5 border-t border-borderDefault bg-surface flex items-center justify-end gap-2.5">
          <button type="button" data-close-impact class="ls-btn-primary">
            Mengerti, Lanjutkan
          </button>
        </div>
      </div>
    `
  );

  modal.querySelectorAll('[data-close-impact]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal('impact-alert-modal'));
  });

  modal.querySelectorAll('[data-apply-suggestion]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const menuId = btn.dataset.applySuggestion;
      const sugOffline = Number(btn.dataset.sugOffline) || 0;
      const sugGofood = Number(btn.dataset.sugGofood) || 0;
      const menu = await getById('menus', menuId);
      if (!menu) return;

      const updatedMenu = {
        ...menu,
        prices: {
          ...(menu.prices || {}),
          offline: sugOffline,
          gofood: sugGofood,
          grabfood: Math.max(Number(menu.prices?.grabfood) || 0, sugGofood - 500 > 0 ? sugGofood - 500 : sugGofood),
          shopeefood: Math.max(Number(menu.prices?.shopeefood) || 0, sugGofood - 500 > 0 ? sugGofood - 500 : sugGofood),
        },
        updatedAt: new Date().toISOString(),
      };
      await put('menus', updatedMenu);
      btn.disabled = true;
      btn.textContent = 'Harga Diterapkan';
      showToast(`Harga jual "${menu.name}" berhasil diperbarui.`);
      if (onAfterAction) await onAfterAction();
    });
  });
}

/**
 * Open Add/Edit Ingredient Modal with Live Conversion & Yield % Preview.
 */
function openIngredientFormModal(existing, { onSaved }) {
  const isEdit = Boolean(existing);
  const initial = existing || {
    id: generateId('ing'),
    name: '',
    category: 'Bahan Utama',
    purchasePrice: '',
    purchaseQty: 1,
    purchaseUnit: 'kg',
    usageUnit: 'gr',
    yieldPercent: 100,
    stock: 0,
    minStock: 100,
  };

  const modal = openModal(
    'ingredient-form-modal',
    `
      <div class="ls-card w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold text-ink">${isEdit ? 'Edit Bahan Baku' : 'Tambah Bahan Baku'}</h2>
            <p class="text-[12px] text-inkMuted">Harga per satuan pakai dihitung otomatis termasuk faktor susut.</p>
          </div>
          <button type="button" data-close-ing-modal class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle hover:text-ink flex items-center justify-center" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <form id="ingredient-form" class="p-5 overflow-y-auto space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="ing-name" class="block text-[12px] font-medium text-inkSecondary mb-1">Nama Bahan *</label>
              <input id="ing-name" name="name" type="text" required maxlength="80" value="${escapeHtml(initial.name)}" class="ls-input" placeholder="Contoh: Dada Ayam Fillet" />
            </div>
            <div>
              <label for="ing-category" class="block text-[12px] font-medium text-inkSecondary mb-1">Kategori</label>
              <select id="ing-category" name="category" class="ls-input">
                ${INGREDIENT_CATEGORIES.map(
                  (cat) => `<option value="${escapeHtml(cat)}" ${initial.category === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>`
                ).join('')}
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label for="ing-price" class="block text-[12px] font-medium text-inkSecondary mb-1">Harga Beli (Rp) *</label>
              <input id="ing-price" name="purchasePrice" type="number" required min="0" step="100" value="${initial.purchasePrice === '' ? '' : Number(initial.purchasePrice)}" class="ls-input tabular-nums" placeholder="54000" />
            </div>
            <div>
              <label for="ing-qty" class="block text-[12px] font-medium text-inkSecondary mb-1">Jumlah Beli *</label>
              <input id="ing-qty" name="purchaseQty" type="number" required min="0.01" step="any" value="${Number(initial.purchaseQty) || 1}" class="ls-input tabular-nums" placeholder="1" />
            </div>
            <div>
              <label for="ing-punit" class="block text-[12px] font-medium text-inkSecondary mb-1">Satuan Beli</label>
              <select id="ing-punit" name="purchaseUnit" class="ls-input">
                ${PURCHASE_UNITS.map(
                  (u) => `<option value="${u}" ${initial.purchaseUnit === u ? 'selected' : ''}>${u}</option>`
                ).join('')}
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="ing-uunit" class="block text-[12px] font-medium text-inkSecondary mb-1">Satuan Pakai (di Resep)</label>
              <select id="ing-uunit" name="usageUnit" class="ls-input">
                ${USAGE_UNITS.map(
                  (u) => `<option value="${u}" ${initial.usageUnit === u ? 'selected' : ''}>${u}</option>`
                ).join('')}
              </select>
            </div>
            <div>
              <label for="ing-yield" class="block text-[12px] font-medium text-inkSecondary mb-1">Faktor Susut / Yield (%)</label>
              <input id="ing-yield" name="yieldPercent" type="number" required min="1" max="100" step="1" value="${Number(initial.yieldPercent) || 100}" class="ls-input tabular-nums" />
              <p class="text-[11px] text-inkMuted mt-1 leading-snug">
                Misal: ayam 1 kg setelah dibersihkan sisa 800 gr = <strong>80%</strong>.
              </p>
            </div>
          </div>

          <!-- Live Calculation Preview -->
          <div id="ing-live-preview" class="p-3.5 rounded-[12px] bg-subtle border border-borderDefault flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p class="text-[11px] font-semibold text-inkMuted uppercase tracking-wide">Simulasi Harga Efektif</p>
              <p id="ing-preview-formula" class="text-[12px] text-inkSecondary tabular-nums mt-0.5">-</p>
            </div>
            <div class="sm:text-right">
              <p id="ing-preview-unitcost" class="text-[18px] font-semibold text-brand tabular-nums">Rp 0 / gr</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="ing-stock" class="block text-[12px] font-medium text-inkSecondary mb-1">
                Stok Saat Ini (<span data-usage-unit-label>${escapeHtml(initial.usageUnit)}</span>)
              </label>
              <input id="ing-stock" name="stock" type="number" min="0" step="any" value="${Number(initial.stock) || 0}" class="ls-input tabular-nums" />
            </div>
            <div>
              <label for="ing-minstock" class="block text-[12px] font-medium text-inkSecondary mb-1">
                Batas Minimum Stok (<span data-usage-unit-label>${escapeHtml(initial.usageUnit)}</span>)
              </label>
              <input id="ing-minstock" name="minStock" type="number" min="0" step="any" value="${Number(initial.minStock) || 0}" class="ls-input tabular-nums" />
            </div>
          </div>

          <div class="pt-3 border-t border-borderDefault flex items-center justify-end gap-2.5">
            <button type="button" data-close-ing-modal class="ls-btn-secondary">Batal</button>
            <button type="submit" class="ls-btn-primary">${isEdit ? 'Simpan Perubahan' : 'Simpan Bahan Baku'}</button>
          </div>
        </form>
      </div>
    `
  );

  modal.querySelectorAll('[data-close-ing-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal('ingredient-form-modal'));
  });

  const form = modal.querySelector('#ingredient-form');
  const pUnitEl = form.querySelector('#ing-punit');
  const uUnitEl = form.querySelector('#ing-uunit');
  const priceEl = form.querySelector('#ing-price');
  const qtyEl = form.querySelector('#ing-qty');
  const yieldEl = form.querySelector('#ing-yield');
  const formulaEl = form.querySelector('#ing-preview-formula');
  const unitCostEl = form.querySelector('#ing-preview-unitcost');

  const updatePreview = () => {
    const purchasePrice = safeNum(priceEl.value, 0);
    const purchaseQty = safeNum(qtyEl.value, 0);
    const purchaseUnit = pUnitEl.value;
    const usageUnit = uUnitEl.value;
    const yieldPercent = safeNum(yieldEl.value, 100);

    const calc = calculateIngredientCost({
      purchasePrice,
      purchaseQty,
      purchaseUnit,
      usageUnit,
      yieldPercent,
    });

    form.querySelectorAll('[data-usage-unit-label]').forEach((el) => {
      el.textContent = usageUnit;
    });

    if (calc.effectiveQty > 0) {
      const convText = calc.conversionFactor > 1 ? ` × ${formatNumber(calc.conversionFactor)}` : '';
      formulaEl.textContent = `${formatNumber(purchaseQty)} ${purchaseUnit}${convText} × ${Math.min(100, Math.max(0, yieldPercent))}% = ${formatNumber(calc.effectiveQty)} ${usageUnit} bersih`;
      unitCostEl.textContent = `${formatUnitCost(calc.unitCost)} / ${usageUnit}`;
    } else {
      formulaEl.textContent = 'Masukkan harga beli, jumlah, dan yield % (> 0).';
      unitCostEl.textContent = `Rp 0 / ${usageUnit}`;
    }
  };

  pUnitEl.addEventListener('change', () => {
    uUnitEl.value = getDefaultUsageUnit(pUnitEl.value);
    updatePreview();
  });

  [priceEl, qtyEl, uUnitEl, yieldEl].forEach((el) => {
    el.addEventListener('input', updatePreview);
    el.addEventListener('change', updatePreview);
  });

  updatePreview();
  form.querySelector('#ing-name')?.focus();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const purchasePrice = safeNum(fd.get('purchasePrice'), -1);
    const purchaseQty = safeNum(fd.get('purchaseQty'), 0);
    const yieldPercent = safeNum(fd.get('yieldPercent'), 100);

    if (!name) {
      showToast('Nama bahan tidak boleh kosong.', 'warning');
      return;
    }
    if (purchasePrice < 0 || purchaseQty <= 0) {
      showToast('Harga beli dan jumlah beli harus valid (> 0).', 'warning');
      return;
    }
    if (yieldPercent < 1 || yieldPercent > 100) {
      showToast('Faktor susut (Yield %) harus antara 1% hingga 100%.', 'warning');
      return;
    }

    const payload = {
      id: initial.id,
      name,
      category: String(fd.get('category') || 'Bahan Utama'),
      purchasePrice,
      purchaseQty,
      purchaseUnit: String(fd.get('purchaseUnit') || 'kg'),
      usageUnit: String(fd.get('usageUnit') || 'gr'),
      yieldPercent,
      stock: Math.max(0, safeNum(fd.get('stock'), 0)),
      minStock: Math.max(0, safeNum(fd.get('minStock'), 0)),
    };

    try {
      const result = await saveIngredientWithCascade(payload, { isEdit });
      closeModal('ingredient-form-modal');

      if (isEdit && result.impactedMenus.length > 0) {
        showToast(`"${name}" diperbarui. ${result.impactedMenus.length} menu terdampak!`, 'warning');
        await onSaved();
        showImpactAlertModal(result, { onAfterAction: onSaved });
      } else {
        showToast(isEdit ? `Bahan "${name}" berhasil diperbarui.` : `Bahan "${name}" berhasil ditambahkan.`);
        await onSaved();
      }
    } catch (err) {
      console.error('Failed saving ingredient:', err);
      showToast(err.message || 'Gagal menyimpan bahan baku.', 'danger');
    }
  });
}

/**
 * Open Delete Confirmation Modal for an ingredient.
 */
async function openDeleteIngredientModal(ingredient, { onDeleted }) {
  const [subRecipes, menus] = await Promise.all([getAll('subRecipes'), getAll('menus')]);
  const usedInSubs = subRecipes.filter((sr) => (sr.items || []).some((i) => i.ingredientId === ingredient.id));
  const usedInMenus = menus.filter((m) => (m.items || []).some((i) => i.type !== 'subRecipe' && i.refId === ingredient.id));
  const usageWarning =
    usedInSubs.length > 0 || usedInMenus.length > 0
      ? `<div class="p-3 rounded-[10px] bg-warnSoft border border-[#FDE68A] text-[12px] text-warn">
           Bahan ini sedang dipakai di <strong>${usedInSubs.length} sub-resep</strong> dan <strong>${usedInMenus.length} menu</strong>. Pastikan Anda memperbarui resep terkait setelah menghapus.
         </div>`
      : '';

  const modal = openModal(
    'ingredient-delete-modal',
    `
      <div class="ls-card w-full max-w-md overflow-hidden">
        <div class="p-5 space-y-3">
          <h3 class="text-[16px] font-semibold text-ink">Hapus Bahan Baku?</h3>
          <p class="text-[13px] text-inkSecondary">
            Anda akan menghapus <strong>${escapeHtml(ingredient.name)}</strong> dari daftar master bahan baku.
          </p>
          ${usageWarning}
          <div class="pt-3 flex items-center justify-end gap-2">
            <button type="button" data-cancel-del class="ls-btn-secondary">Batal</button>
            <button type="button" data-confirm-del class="ls-btn-danger-solid">Hapus Bahan</button>
          </div>
        </div>
      </div>
    `
  );

  modal.querySelector('[data-cancel-del]')?.addEventListener('click', () => closeModal('ingredient-delete-modal'));
  modal.querySelector('[data-confirm-del]')?.addEventListener('click', async () => {
    await deleteById('ingredients', ingredient.id);
    closeModal('ingredient-delete-modal');
    showToast(`Bahan "${ingredient.name}" dihapus.`, 'info');
    await onDeleted();
  });
}

/**
 * Render Tab 1: Master Bahan Baku inside container.
 */
export async function renderBahanTab(container, { onMutated, onOpenUpgrade }) {
  const ingredients = (await getAll('ingredients')).sort((a, b) => a.name.localeCompare(b.name, 'id'));

  const filtered = ingredients.filter((ing) => {
    const matchCat = bahanState.category === 'all' || ing.category === bahanState.category;
    const q = bahanState.search.trim().toLowerCase();
    const matchSearch = !q || ing.name.toLowerCase().includes(q) || (ing.category || '').toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const lowStockCount = ingredients.filter((i) => safeNum(i.stock, 0) <= safeNum(i.minStock, 0)).length;

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Toolbar: Search, Category Filter & Add Button -->
      <div class="ls-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div class="relative flex-1 max-w-md">
            <i data-lucide="search" class="w-4 h-4 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true"></i>
            <input
              id="bahan-search-input"
              type="search"
              value="${escapeHtml(bahanState.search)}"
              placeholder="Cari nama bahan baku..."
              class="ls-input !pl-9"
              aria-label="Cari bahan baku"
            />
          </div>
          <select id="bahan-category-filter" class="ls-input sm:w-44" aria-label="Filter kategori bahan">
            <option value="all" ${bahanState.category === 'all' ? 'selected' : ''}>Semua Kategori</option>
            ${INGREDIENT_CATEGORIES.map(
              (cat) => `<option value="${escapeHtml(cat)}" ${bahanState.category === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>`
            ).join('')}
          </select>
        </div>

        <div class="flex flex-wrap items-center justify-between lg:justify-end gap-2">
          <span class="text-[12px] text-inkMuted tabular-nums mr-1">
            ${ingredients.length} bahan${lowStockCount > 0 ? ` &bull; <strong class="text-warn">${lowStockCount} stok kritis</strong>` : ''}
          </span>
          <button type="button" id="btn-open-catalog-bahan" class="ls-btn-secondary shrink-0 text-[12.5px]">
            <i data-lucide="book-open" class="w-4 h-4 text-brand" aria-hidden="true"></i>
            <span>Katalog Bahan</span>
          </button>
          <button type="button" id="btn-add-bahan" class="ls-btn-primary shrink-0">
            <i data-lucide="plus" class="w-4 h-4" aria-hidden="true"></i>
            <span>Tambah Bahan</span>
          </button>
        </div>
      </div>

      <!-- Ingredient List -->
      ${
        ingredients.length === 0
          ? `
            <div class="ls-card p-8 text-center">
              <p class="text-[15px] font-semibold text-ink">Belum ada data bahan baku</p>
              <p class="text-[13px] text-inkSecondary mt-1 max-w-md mx-auto">
                Tambahkan bahan baku Anda sendiri atau pilih cepat dari 44+ Katalog Bahan Umum UMKM lalu sesuaikan harganya.
              </p>
              <div class="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button type="button" id="btn-open-catalog-empty" class="ls-btn-secondary">
                  <i data-lucide="book-open" class="w-4 h-4 text-brand" aria-hidden="true"></i>
                  <span>Pilih dari Katalog Bahan Umum</span>
                </button>
                <button type="button" id="btn-add-bahan-empty" class="ls-btn-primary">
                  <i data-lucide="plus" class="w-4 h-4" aria-hidden="true"></i>
                  <span>Tambah Manual</span>
                </button>
              </div>
            </div>
          `
          : filtered.length === 0
            ? `
              <div class="ls-card p-8 text-center">
                <p class="text-[14px] font-medium text-inkSecondary">Tidak ada bahan yang cocok dengan pencarian Anda.</p>
                <button type="button" id="btn-reset-bahan-filter" class="ls-btn-secondary mt-3">Reset Filter</button>
              </div>
            `
            : `
              <div class="ls-card overflow-hidden">
                <!-- Desktop Header Row -->
                <div class="hidden md:grid md:grid-cols-12 gap-3 px-5 py-3 bg-subtle/70 border-b border-borderDefault text-[11px] font-semibold text-inkMuted uppercase tracking-wide">
                  <div class="col-span-4">Bahan Baku</div>
                  <div class="col-span-2 text-right">Harga Beli</div>
                  <div class="col-span-2 text-right">Harga Efektif</div>
                  <div class="col-span-2 text-right">Stok</div>
                  <div class="col-span-2 text-right">Aksi</div>
                </div>

                <div class="divide-y divide-borderDefault">
                  ${filtered
                    .map((ing) => {
                      const stockMeta = getStockStatus(ing.stock, ing.minStock);
                      const yieldPct = safeNum(ing.yieldPercent, 100);
                      return `
                        <div class="px-4 lg:px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center hover:bg-subtle/30 transition-colors">
                          <!-- Name & Category -->
                          <div class="md:col-span-4 min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                              <p class="text-[14px] font-semibold text-ink truncate">${escapeHtml(ing.name)}</p>
                              <span class="ls-pill ls-pill-neutral">${escapeHtml(ing.category || 'Lainnya')}</span>
                            </div>
                            <p class="text-[12px] text-inkMuted tabular-nums mt-0.5">
                              Beli ${formatNumber(ing.purchaseQty)} ${escapeHtml(ing.purchaseUnit)} &rarr; Pakai ${escapeHtml(ing.usageUnit)}
                              ${yieldPct < 100 ? ` &bull; <span class="text-warn font-medium">Yield ${yieldPct}%</span>` : ' &bull; Yield 100%'}
                            </p>
                          </div>

                          <!-- Purchase Price -->
                          <div class="md:col-span-2 flex md:block items-center justify-between md:text-right">
                            <span class="text-[12px] text-inkMuted md:hidden">Harga Beli</span>
                            <span class="text-[13px] font-medium text-ink tabular-nums">${formatRupiah(ing.purchasePrice)}</span>
                          </div>

                          <!-- Effective Unit Cost -->
                          <div class="md:col-span-2 flex md:block items-center justify-between md:text-right">
                            <span class="text-[12px] text-inkMuted md:hidden">Harga Efektif</span>
                            <span class="text-[13px] font-semibold text-brand tabular-nums">
                              ${formatUnitCost(ing.unitCost)} <span class="text-[11px] font-normal text-inkMuted">/ ${escapeHtml(ing.usageUnit)}</span>
                            </span>
                          </div>

                          <!-- Stock -->
                          <div class="md:col-span-2 flex md:flex-col items-center md:items-end justify-between gap-1">
                            <span class="text-[12px] text-inkSecondary tabular-nums">
                              ${formatNumber(ing.stock)} ${escapeHtml(ing.usageUnit)}
                            </span>
                            <span class="${stockMeta.pillClass}">${stockMeta.label}</span>
                          </div>

                          <!-- Actions -->
                          <div class="md:col-span-2 flex items-center justify-end gap-1.5 pt-2 md:pt-0 border-t md:border-t-0 border-borderDefault">
                            <button
                              type="button"
                              data-edit-bahan="${escapeHtml(ing.id)}"
                              class="ls-btn-secondary !min-h-[36px] px-3 text-[12px]"
                              title="Edit bahan baku"
                            >
                              <i data-lucide="pencil" class="w-3.5 h-3.5" aria-hidden="true"></i>
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              data-del-bahan="${escapeHtml(ing.id)}"
                              class="ls-btn-danger !min-h-[36px] px-2.5 text-[12px]"
                              aria-label="Hapus ${escapeHtml(ing.name)}"
                              title="Hapus bahan baku"
                            >
                              <i data-lucide="trash-2" class="w-3.5 h-3.5" aria-hidden="true"></i>
                            </button>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `
      }
    </div>
  `;

  refreshIcons();

  // Bind search & filter
  const searchEl = container.querySelector('#bahan-search-input');
  searchEl?.addEventListener('input', (e) => {
    bahanState.search = e.target.value;
    const pos = e.target.selectionStart;
    renderBahanTab(container, { onMutated }).then(() => {
      const nextInput = container.querySelector('#bahan-search-input');
      if (nextInput) {
        nextInput.focus();
        if (typeof pos === 'number') nextInput.setSelectionRange(pos, pos);
      }
    });
  });

  const catEl = container.querySelector('#bahan-category-filter');
  catEl?.addEventListener('change', (e) => {
    bahanState.category = e.target.value;
    renderBahanTab(container, { onMutated });
  });

  container.querySelector('#btn-reset-bahan-filter')?.addEventListener('click', () => {
    bahanState.search = '';
    bahanState.category = 'all';
    renderBahanTab(container, { onMutated });
  });

  // Add buttons (enforce Lite limit of 15 ingredients)
  const handleAdd = () => {
    if (!canAddMore('ingredients', ingredients.length)) {
      if (onOpenUpgrade) {
        onOpenUpgrade(
          `Batas Mode Lite (maksimal ${getLiteLimitFor('ingredients')} Bahan Baku) tercapai. Upgrade ke LabaSaji Pro untuk bahan baku tanpa batas.`
        );
      }
      return;
    }
    openIngredientFormModal(null, { onSaved: onMutated });
  };
  container.querySelector('#btn-add-bahan')?.addEventListener('click', handleAdd);
  container.querySelector('#btn-add-bahan-empty')?.addEventListener('click', handleAdd);

  const handleOpenCatalog = () => {
    openCommonCatalogModal({
      existingIngredients: ingredients,
      onImported: onMutated,
      onOpenUpgrade,
    });
  };
  container.querySelector('#btn-open-catalog-bahan')?.addEventListener('click', handleOpenCatalog);
  container.querySelector('#btn-open-catalog-empty')?.addEventListener('click', handleOpenCatalog);

  // Edit & Delete
  container.querySelectorAll('[data-edit-bahan]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ing = ingredients.find((i) => i.id === btn.dataset.editBahan);
      if (ing) openIngredientFormModal(ing, { onSaved: onMutated });
    });
  });

  container.querySelectorAll('[data-del-bahan]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ing = ingredients.find((i) => i.id === btn.dataset.delBahan);
      if (ing) openDeleteIngredientModal(ing, { onDeleted: onMutated });
    });
  });
}
