/**
 * Dapur & HPP — Tab 2: Sub-Resep / Bahan Setengah Jadi
 * CRUD Sub-Resep dengan kalkulasi otomatis biaya 1 batch & biaya per satuan pakai.
 */

import { getAll, deleteById } from '../db.js';
import { canAddMore, getLiteLimitFor } from '../license.js';
import { openQuickAddIngredientModal } from '../ingredientCatalog.js';
import {
  SUBRECIPE_YIELD_UNITS,
  calculateSubRecipeCost,
  saveSubRecipeWithCascade,
  safeNum,
} from '../hppEngine.js';
import {
  escapeHtml,
  formatRupiah,
  formatUnitCost,
  formatNumber,
  generateId,
  showToast,
  refreshIcons,
} from '../utils.js';

function openSubModal(modalId, contentHtml) {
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

  const handleEsc = (e) => {
    if (e.key === 'Escape') closeSubModal(modalId);
  };
  modal.onclick = (e) => {
    if (e.target === modal) closeSubModal(modalId);
  };
  document.addEventListener('keydown', handleEsc);
  modal._escHandler = handleEsc;
  return modal;
}

function closeSubModal(modalId) {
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
 * Open Add/Edit Sub-Recipe Modal with dynamic ingredient rows & live batch cost preview.
 */
function openSubRecipeFormModal(existing, ingredients, { onSaved }) {
  const isEdit = Boolean(existing);
  const ingredientsMap = new Map(ingredients.map((i) => [i.id, i]));
  const sortedIngredients = [...ingredients].sort((a, b) => a.name.localeCompare(b.name, 'id'));

  const initial = existing
    ? {
        ...existing,
        items: Array.isArray(existing.items) && existing.items.length > 0
          ? existing.items.map((item) => ({ ...item }))
          : [{ ingredientId: sortedIngredients[0]?.id || '', qty: 0 }],
      }
    : {
        id: generateId('sub'),
        name: '',
        yieldQty: 500,
        yieldUnit: 'ml',
        items: [{ ingredientId: sortedIngredients[0]?.id || '', qty: 100 }],
      };

  let draftItems = initial.items;

  const modal = openSubModal(
    'subrecipe-form-modal',
    `
      <div class="ls-card w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold text-ink">${isEdit ? 'Edit Sub-Resep' : 'Buat Sub-Resep Baru'}</h2>
            <p class="text-[12px] text-inkMuted">Gabungkan beberapa bahan baku untuk 1 batch saus, bumbu, atau sirup.</p>
          </div>
          <button type="button" data-close-sub-modal class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle hover:text-ink flex items-center justify-center" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <form id="subrecipe-form" class="p-5 overflow-y-auto space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div class="sm:col-span-6">
              <label for="sub-name" class="block text-[12px] font-medium text-inkSecondary mb-1">Nama Sub-Resep *</label>
              <input id="sub-name" name="name" type="text" required maxlength="80" value="${escapeHtml(initial.name)}" class="ls-input" placeholder="Contoh: Saus Keju / Simple Syrup" />
            </div>
            <div class="sm:col-span-3">
              <label for="sub-yield-qty" class="block text-[12px] font-medium text-inkSecondary mb-1">Hasil Jadi *</label>
              <input id="sub-yield-qty" name="yieldQty" type="number" required min="1" step="any" value="${Number(initial.yieldQty) || 1}" class="ls-input tabular-nums" placeholder="500" />
            </div>
            <div class="sm:col-span-3">
              <label for="sub-yield-unit" class="block text-[12px] font-medium text-inkSecondary mb-1">Satuan Hasil</label>
              <select id="sub-yield-unit" name="yieldUnit" class="ls-input">
                ${SUBRECIPE_YIELD_UNITS.map(
                  (u) => `<option value="${u}" ${initial.yieldUnit === u ? 'selected' : ''}>${u}</option>`
                ).join('')}
              </select>
            </div>
          </div>

          <!-- Komposisi Bahan -->
          <div class="space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="text-[12px] font-semibold text-inkSecondary uppercase tracking-wide">Komposisi Bahan (per 1 Batch)</label>
              <div class="flex items-center gap-1.5">
                <button type="button" id="btn-quick-add-ing-sub" class="ls-btn-secondary text-[12px] !min-h-[32px] px-2.5">
                  <i data-lucide="package-plus" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                  <span>+ Bahan Baru</span>
                </button>
                <button type="button" id="btn-add-sub-item" class="ls-btn-ghost text-[12px] !min-h-[32px] px-2.5">
                  <i data-lucide="plus" class="w-3.5 h-3.5" aria-hidden="true"></i>
                  <span>Tambah Baris</span>
                </button>
              </div>
            </div>
            <div id="sub-items-list" class="space-y-2"></div>
          </div>

          <!-- Live Batch & Unit Cost Summary -->
          <div class="p-4 rounded-[12px] bg-subtle border border-borderDefault grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <p class="text-[11px] font-semibold text-inkMuted uppercase tracking-wide">Total Biaya 1 Batch</p>
              <p id="sub-preview-total" class="text-[20px] font-semibold text-ink tabular-nums mt-0.5">Rp 0</p>
            </div>
            <div class="sm:text-right">
              <p class="text-[11px] font-semibold text-inkMuted uppercase tracking-wide">Biaya Efektif per Satuan</p>
              <p id="sub-preview-unitcost" class="text-[20px] font-semibold text-brand tabular-nums mt-0.5">Rp 0 / ml</p>
            </div>
          </div>

          <div class="pt-3 border-t border-borderDefault flex items-center justify-end gap-2.5">
            <button type="button" data-close-sub-modal class="ls-btn-secondary">Batal</button>
            <button type="submit" class="ls-btn-primary">${isEdit ? 'Simpan Perubahan' : 'Simpan Sub-Resep'}</button>
          </div>
        </form>
      </div>
    `
  );

  modal.querySelectorAll('[data-close-sub-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeSubModal('subrecipe-form-modal'));
  });

  const form = modal.querySelector('#subrecipe-form');
  const listEl = form.querySelector('#sub-items-list');
  const yieldQtyEl = form.querySelector('#sub-yield-qty');
  const yieldUnitEl = form.querySelector('#sub-yield-unit');
  const totalEl = form.querySelector('#sub-preview-total');
  const unitCostEl = form.querySelector('#sub-preview-unitcost');

  function updateSummary() {
    const calc = calculateSubRecipeCost(
      {
        items: draftItems,
        yieldQty: safeNum(yieldQtyEl.value, 0),
        yieldUnit: yieldUnitEl.value,
      },
      ingredientsMap
    );

    totalEl.textContent = formatRupiah(calc.totalCost);
    unitCostEl.textContent = `${formatUnitCost(calc.unitCost)} / ${yieldUnitEl.value}`;

    // Update row subtotals without re-rendering inputs
    calc.itemBreakdown.forEach((row, idx) => {
      const subSpan = listEl.querySelector(`[data-sub-row-cost="${idx}"]`);
      if (subSpan) subSpan.textContent = formatRupiah(row.subtotal);
      const unitSpan = listEl.querySelector(`[data-sub-row-unit="${idx}"]`);
      if (unitSpan) unitSpan.textContent = row.usageUnit || '-';
    });
  }

  function renderItemRows() {
    listEl.innerHTML = draftItems
      .map((item, idx) => {
        const selectedIng = ingredientsMap.get(item.ingredientId);
        const unitLabel = selectedIng?.usageUnit || '-';
        const rowCost = Math.round(safeNum(item.qty, 0) * safeNum(selectedIng?.unitCost, 0));

        return `
          <div class="p-3 rounded-[12px] border border-borderDefault bg-surface grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
            <div class="sm:col-span-6">
              <select data-sub-ing-idx="${idx}" class="ls-input !min-h-[38px] text-[13px]" aria-label="Pilih bahan baku">
                <option value="">-- Pilih Bahan Baku --</option>
                ${sortedIngredients
                  .map(
                    (ing) =>
                      `<option value="${escapeHtml(ing.id)}" ${item.ingredientId === ing.id ? 'selected' : ''}>${escapeHtml(ing.name)} (${formatUnitCost(ing.unitCost)}/${escapeHtml(ing.usageUnit)})</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="sm:col-span-3 flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                step="any"
                data-sub-qty-idx="${idx}"
                value="${item.qty}"
                class="ls-input !min-h-[38px] text-[13px] tabular-nums"
                placeholder="Jumlah"
                aria-label="Jumlah pakai"
              />
              <span data-sub-row-unit="${idx}" class="text-[12px] font-medium text-inkMuted w-8 shrink-0">${escapeHtml(unitLabel)}</span>
            </div>
            <div class="sm:col-span-3 flex items-center justify-between sm:justify-end gap-2">
              <span data-sub-row-cost="${idx}" class="text-[13px] font-semibold text-ink tabular-nums">${formatRupiah(rowCost)}</span>
              <button
                type="button"
                data-sub-remove-idx="${idx}"
                class="w-8 h-8 rounded-[8px] text-inkMuted hover:bg-dangerSoft hover:text-danger flex items-center justify-center shrink-0"
                title="Hapus baris"
                ${draftItems.length <= 1 ? 'disabled' : ''}
              >
                <i data-lucide="x" class="w-4 h-4" aria-hidden="true"></i>
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    refreshIcons();

    listEl.querySelectorAll('[data-sub-ing-idx]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const idx = Number(sel.dataset.subIngIdx);
        draftItems[idx].ingredientId = e.target.value;
        updateSummary();
      });
    });

    listEl.querySelectorAll('[data-sub-qty-idx]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const idx = Number(inp.dataset.subQtyIdx);
        draftItems[idx].qty = Math.max(0, safeNum(e.target.value, 0));
        updateSummary();
      });
    });

    listEl.querySelectorAll('[data-sub-remove-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (draftItems.length <= 1) return;
        const idx = Number(btn.dataset.subRemoveIdx);
        draftItems.splice(idx, 1);
        renderItemRows();
      });
    });

    updateSummary();
  }

  form.querySelector('#btn-add-sub-item')?.addEventListener('click', () => {
    draftItems.push({ ingredientId: sortedIngredients[0]?.id || '', qty: 0 });
    renderItemRows();
  });

  form.querySelector('#btn-quick-add-ing-sub')?.addEventListener('click', () => {
    openQuickAddIngredientModal({
      existingCount: ingredientsMap.size,
      onCreated: (newIng) => {
        ingredientsMap.set(newIng.id, newIng);
        sortedIngredients.push(newIng);
        sortedIngredients.sort((a, b) => a.name.localeCompare(b.name, 'id'));
        const emptyIdx = draftItems.findIndex((it) => !it.ingredientId);
        if (emptyIdx >= 0) {
          draftItems[emptyIdx] = { ingredientId: newIng.id, qty: draftItems[emptyIdx].qty || 50 };
        } else {
          draftItems.push({ ingredientId: newIng.id, qty: 50 });
        }
        renderItemRows();
      },
    });
  });

  [yieldQtyEl, yieldUnitEl].forEach((el) => {
    el.addEventListener('input', updateSummary);
    el.addEventListener('change', updateSummary);
  });

  renderItemRows();
  form.querySelector('#sub-name')?.focus();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const yieldQty = safeNum(fd.get('yieldQty'), 0);
    const yieldUnit = String(fd.get('yieldUnit') || 'ml');
    const validItems = draftItems.filter((i) => i.ingredientId && safeNum(i.qty, 0) > 0);

    if (!name) {
      showToast('Nama sub-resep tidak boleh kosong.', 'warning');
      return;
    }
    if (yieldQty <= 0) {
      showToast('Hasil jadi (yield) harus lebih dari 0.', 'warning');
      return;
    }
    if (validItems.length === 0) {
      showToast('Pilih minimal 1 bahan baku dengan jumlah > 0.', 'warning');
      return;
    }

    try {
      const { updatedMenusCount } = await saveSubRecipeWithCascade({
        id: initial.id,
        name,
        items: validItems,
        yieldQty,
        yieldUnit,
      });
      closeSubModal('subrecipe-form-modal');
      const extraMsg = updatedMenusCount > 0 ? ` (${updatedMenusCount} menu diperbarui)` : '';
      showToast(isEdit ? `Sub-resep "${name}" diperbarui${extraMsg}.` : `Sub-resep "${name}" berhasil dibuat.`);
      await onSaved();
    } catch (err) {
      console.error('Failed saving sub-recipe:', err);
      showToast(err.message || 'Gagal menyimpan sub-resep.', 'danger');
    }
  });
}

async function openDeleteSubRecipeModal(subRecipe, { onDeleted }) {
  const menus = await getAll('menus');
  const usedInMenus = menus.filter((m) => (m.items || []).some((i) => i.type === 'subRecipe' && i.refId === subRecipe.id));

  const modal = openSubModal(
    'subrecipe-delete-modal',
    `
      <div class="ls-card w-full max-w-md overflow-hidden">
        <div class="p-5 space-y-3">
          <h3 class="text-[16px] font-semibold text-ink">Hapus Sub-Resep?</h3>
          <p class="text-[13px] text-inkSecondary">
            Anda akan menghapus <strong>${escapeHtml(subRecipe.name)}</strong> dari daftar sub-resep.
          </p>
          ${
            usedInMenus.length > 0
              ? `<div class="p-3 rounded-[10px] bg-warnSoft border border-[#FDE68A] text-[12px] text-warn">
                   Sub-resep ini dipakai di <strong>${usedInMenus.length} menu</strong>. Pastikan resep menu terkait diperbarui.
                 </div>`
              : ''
          }
          <div class="pt-3 flex items-center justify-end gap-2">
            <button type="button" data-cancel-sub-del class="ls-btn-secondary">Batal</button>
            <button type="button" data-confirm-sub-del class="ls-btn-danger-solid">Hapus Sub-Resep</button>
          </div>
        </div>
      </div>
    `
  );

  modal.querySelector('[data-cancel-sub-del]')?.addEventListener('click', () => closeSubModal('subrecipe-delete-modal'));
  modal.querySelector('[data-confirm-sub-del]')?.addEventListener('click', async () => {
    await deleteById('subRecipes', subRecipe.id);
    closeSubModal('subrecipe-delete-modal');
    showToast(`Sub-resep "${subRecipe.name}" dihapus.`, 'info');
    await onDeleted();
  });
}

/**
 * Render Tab 2: Sub-Resep / Bahan Setengah Jadi.
 */
export async function renderSubResepTab(container, { onMutated, onSwitchSubTab, onOpenUpgrade }) {
  const [ingredients, subRecipes] = await Promise.all([getAll('ingredients'), getAll('subRecipes')]);
  const ingredientsMap = new Map(ingredients.map((i) => [i.id, i]));
  const sortedSubs = [...subRecipes].sort((a, b) => a.name.localeCompare(b.name, 'id'));

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Top Action Bar -->
      <div class="ls-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 class="text-[15px] font-semibold text-ink">Sub-Resep / Bahan Setengah Jadi</h2>
          <p class="text-[12px] text-inkMuted mt-0.5">
            Buat 1 kali untuk saus, sirup, atau bumbu dasar, lalu pakai berulang di berbagai resep menu.
          </p>
        </div>
        <button
          type="button"
          id="btn-add-subresep"
          class="ls-btn-primary shrink-0"
          ${ingredients.length === 0 ? 'disabled' : ''}
        >
          <i data-lucide="plus" class="w-4 h-4" aria-hidden="true"></i>
          <span>Buat Sub-Resep</span>
        </button>
      </div>

      ${
        ingredients.length === 0
          ? `
            <div class="ls-card p-8 text-center">
              <p class="text-[15px] font-semibold text-ink">Tambahkan Bahan Baku terlebih dahulu</p>
              <p class="text-[13px] text-inkSecondary mt-1 max-w-md mx-auto">
                Sub-resep membutuhkan minimal 1 bahan baku dari Master Bahan Baku agar biaya batch dapat dihitung otomatis.
              </p>
              <button type="button" id="btn-go-bahan-from-sub" class="ls-btn-primary mt-4">Ke Tab Bahan Baku</button>
            </div>
          `
          : sortedSubs.length === 0
            ? `
              <div class="ls-card p-8 text-center">
                <p class="text-[15px] font-semibold text-ink">Belum ada sub-resep</p>
                <p class="text-[13px] text-inkSecondary mt-1 max-w-md mx-auto">
                  Contoh sub-resep: Sirup Gula Aren, Sambal Matah, Saus Keju, atau Bumbu Dasar Merah.
                </p>
                <button type="button" id="btn-add-subresep-empty" class="ls-btn-primary mt-4">
                  <i data-lucide="plus" class="w-4 h-4" aria-hidden="true"></i>
                  <span>Buat Sub-Resep Pertama</span>
                </button>
              </div>
            `
            : `
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3 lg:gap-4">
                ${sortedSubs
                  .map((sr) => {
                    const calc = calculateSubRecipeCost(sr, ingredientsMap);
                    return `
                      <article class="ls-card p-4 lg:p-5 flex flex-col justify-between gap-4">
                        <div class="space-y-3">
                          <div class="flex items-start justify-between gap-3">
                            <div class="min-w-0">
                              <h3 class="text-[15px] font-semibold text-ink truncate">${escapeHtml(sr.name)}</h3>
                              <p class="text-[12px] text-inkMuted tabular-nums mt-0.5">
                                Hasil 1 batch: <strong class="text-inkSecondary">${formatNumber(sr.yieldQty)} ${escapeHtml(sr.yieldUnit)}</strong>
                              </p>
                            </div>
                            <span class="ls-pill ls-pill-sehat tabular-nums shrink-0">
                              ${formatUnitCost(calc.unitCost)} / ${escapeHtml(sr.yieldUnit)}
                            </span>
                          </div>

                          <div class="p-3 rounded-[12px] bg-subtle/60 border border-borderDefault space-y-1.5">
                            ${calc.itemBreakdown
                              .map(
                                (item) => `
                                  <div class="flex items-center justify-between text-[12px] gap-2">
                                    <span class="text-inkSecondary truncate">
                                      ${escapeHtml(item.name)} <span class="text-inkMuted tabular-nums">(${formatNumber(item.qty)} ${escapeHtml(item.usageUnit)})</span>
                                    </span>
                                    <span class="font-medium text-ink tabular-nums shrink-0">${formatRupiah(item.subtotal)}</span>
                                  </div>
                                `
                              )
                              .join('')}
                            <div class="pt-1.5 mt-1.5 border-t border-borderDefault flex items-center justify-between text-[12px]">
                              <span class="font-semibold text-inkSecondary">Total Biaya 1 Batch</span>
                              <span class="font-semibold text-ink tabular-nums">${formatRupiah(calc.totalCost)}</span>
                            </div>
                          </div>
                        </div>

                        <div class="flex items-center justify-end gap-2 pt-2 border-t border-borderDefault">
                          <button type="button" data-edit-sub="${escapeHtml(sr.id)}" class="ls-btn-secondary !min-h-[36px] px-3 text-[12px]">
                            <i data-lucide="pencil" class="w-3.5 h-3.5" aria-hidden="true"></i>
                            <span>Edit</span>
                          </button>
                          <button type="button" data-del-sub="${escapeHtml(sr.id)}" class="ls-btn-danger !min-h-[36px] px-2.5 text-[12px]" aria-label="Hapus ${escapeHtml(sr.name)}">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5" aria-hidden="true"></i>
                          </button>
                        </div>
                      </article>
                    `;
                  })
                  .join('')}
              </div>
            `
      }
    </div>
  `;

  refreshIcons();

  container.querySelector('#btn-go-bahan-from-sub')?.addEventListener('click', () => {
    if (onSwitchSubTab) onSwitchSubTab('bahan');
  });

  const handleAdd = () => {
    if (!canAddMore('subRecipes', subRecipes.length)) {
      if (onOpenUpgrade) {
        onOpenUpgrade(
          `Batas Mode Lite (maksimal ${getLiteLimitFor('subRecipes')} Sub-Resep) tercapai. Upgrade ke LabaSaji Pro untuk sub-resep tanpa batas.`
        );
      }
      return;
    }
    openSubRecipeFormModal(null, ingredients, { onSaved: onMutated });
  };
  container.querySelector('#btn-add-subresep')?.addEventListener('click', handleAdd);
  container.querySelector('#btn-add-subresep-empty')?.addEventListener('click', handleAdd);

  container.querySelectorAll('[data-edit-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sr = subRecipes.find((s) => s.id === btn.dataset.editSub);
      if (sr) openSubRecipeFormModal(sr, ingredients, { onSaved: onMutated });
    });
  });

  container.querySelectorAll('[data-del-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sr = subRecipes.find((s) => s.id === btn.dataset.delSub);
      if (sr) openDeleteSubRecipeModal(sr, { onDeleted: onMutated });
    });
  });
}
