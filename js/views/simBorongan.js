/**
 * Simulasi — Sub-Tab 4: Kalkulator Borongan / Pesanan Katering (Fitur Premium)
 * Auto-agregasi kebutuhan bahan baku (termasuk pecah sub-resep & faktor susut yield %)
 * + estimasi paket beli grosir + salin daftar belanja katering ke WhatsApp.
 */

import { calculateCateringOrder } from '../simEngine.js';
import { safeNum } from '../hppEngine.js';
import {
  escapeHtml,
  formatRupiah,
  formatNumber,
  formatPercent,
  getMarginBadgeMeta,
  buildWhatsAppUrl,
  copyTextToClipboard,
  showToast,
  refreshIcons,
} from '../utils.js';

const boronganState = {
  items: [], // [{ menuId, qty }]
  discountPercent: 10,
};

function buildCateringWaText(calc, orderSummaryLines, settings) {
  const biz = settings?.businessName || 'LabaSaji';
  const ingLines = calc.ingredientRequirements.map(
    (r, idx) =>
      `${idx + 1}. ${r.name}: butuh ${formatNumber(r.usageQty)} ${r.usageUnit} → beli ${r.packsNeeded} paket (${formatNumber(r.grossBuyQty)} ${r.purchaseUnit}) ≈ ${formatRupiah(r.estimatedBuyCost)}`
  );

  return [
    `*Daftar Belanja Pesanan Borongan — ${biz}*`,
    `Pesanan: ${orderSummaryLines.join(', ')}`,
    `Total Porsi: ${calc.totalPortions} porsi`,
    '',
    '*Kebutuhan Bahan Baku:*',
    ...ingLines,
    '',
    `*Estimasi Belanja Grosir: ${formatRupiah(calc.totalEstimatedShoppingCost)}*`,
    `Total HPP Pesanan: ${formatRupiah(calc.totalHpp)}`,
    `Harga Jual Borongan: ${formatRupiah(calc.sellingTotal)}`,
  ].join('\n');
}

export function renderSimBoronganTab(container, { menus, ingredients, subRecipes, settings }) {
  if (menus.length === 0) {
    container.innerHTML = `
      <div class="ls-card p-8 text-center">
        <p class="text-[15px] font-semibold text-ink">Belum ada data menu</p>
        <p class="text-[13px] text-inkSecondary mt-1">Tambahkan resep menu di tab Dapur &amp; HPP terlebih dahulu untuk menghitung pesanan borongan/katering.</p>
      </div>
    `;
    return;
  }

  const menusMap = new Map(menus.map((m) => [m.id, m]));
  const ingredientsMap = new Map(ingredients.map((i) => [i.id, i]));
  const subRecipesMap = new Map(subRecipes.map((s) => [s.id, s]));
  const sortedMenus = [...menus].sort((a, b) => a.name.localeCompare(b.name, 'id'));

  // Seed default 1 row if empty or menu was deleted
  boronganState.items = boronganState.items.filter((it) => menusMap.has(it.menuId));
  if (boronganState.items.length === 0) {
    boronganState.items.push({ menuId: sortedMenus[0].id, qty: 60 });
  }

  const calc = calculateCateringOrder({
    orderItems: boronganState.items,
    discountPercent: boronganState.discountPercent,
    menusMap,
    ingredientsMap,
    subRecipesMap,
  });

  const badge = getMarginBadgeMeta(calc.status);
  const orderSummaryLines = boronganState.items
    .filter((i) => i.qty > 0 && menusMap.has(i.menuId))
    .map((i) => `${i.qty}x ${menusMap.get(i.menuId).name}`);
  const waText = buildCateringWaText(calc, orderSummaryLines, settings);
  const waUrl = buildWhatsAppUrl('', waText);

  container.innerHTML = `
    <div class="space-y-4">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <!-- Left (5 cols): Form Pesanan Borongan -->
        <section class="ls-card p-5 lg:col-span-5 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h2 class="text-[15px] font-semibold text-ink">Detail Pesanan Borongan</h2>
              <p class="text-[12px] text-inkMuted mt-0.5">Pilih menu &amp; jumlah porsi besar (katering, arisan, kantor).</p>
            </div>
            <button type="button" id="btn-add-catering-row" class="ls-btn-ghost text-[12px] !min-h-[32px] px-2.5 shrink-0">
              <i data-lucide="plus" class="w-3.5 h-3.5" aria-hidden="true"></i>
              <span>Tambah Menu</span>
            </button>
          </div>

          <div class="space-y-2.5">
            ${boronganState.items
              .map(
                (row, idx) => `
                  <div class="p-2.5 rounded-[12px] border border-borderDefault bg-subtle/40 flex items-center gap-2">
                    <select data-cat-menu="${idx}" class="ls-input !min-h-[38px] text-[13px] flex-1" aria-label="Pilih menu borongan">
                      ${sortedMenus
                        .map(
                          (m) =>
                            `<option value="${escapeHtml(m.id)}" ${row.menuId === m.id ? 'selected' : ''}>${escapeHtml(m.name)} (${formatRupiah(m.prices?.offline || 0)})</option>`
                        )
                        .join('')}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      data-cat-qty="${idx}"
                      value="${row.qty}"
                      class="ls-input !min-h-[38px] text-[13px] w-20 tabular-nums text-center"
                      aria-label="Jumlah porsi"
                    />
                    <button
                      type="button"
                      data-cat-del="${idx}"
                      class="w-8 h-8 rounded-[8px] text-inkMuted hover:bg-dangerSoft hover:text-danger flex items-center justify-center shrink-0"
                      ${boronganState.items.length <= 1 ? 'disabled' : ''}
                      aria-label="Hapus baris"
                    >
                      <i data-lucide="x" class="w-4 h-4" aria-hidden="true"></i>
                    </button>
                  </div>
                `
              )
              .join('')}
          </div>

          <div>
            <label for="catering-discount" class="block text-[12px] font-medium text-inkSecondary mb-1">Diskon Borongan (%)</label>
            <input
              id="catering-discount"
              type="number"
              min="0"
              max="90"
              step="1"
              value="${boronganState.discountPercent}"
              class="ls-input tabular-nums"
            />
            <p class="text-[11px] text-inkMuted mt-1">Opsional potongan harga khusus pesanan jumlah besar.</p>
          </div>

          <!-- Financial Summary -->
          <div class="p-4 rounded-[12px] bg-subtle border border-borderDefault space-y-2 text-[13px] tabular-nums">
            <div class="flex items-center justify-between">
              <span class="text-inkSecondary">Total Porsi</span>
              <strong class="text-ink">${formatNumber(calc.totalPortions)} porsi</strong>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-inkSecondary">Total Modal / HPP</span>
              <strong class="text-ink">${formatRupiah(calc.totalHpp)}</strong>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-inkSecondary">Harga Normal</span>
              <span class="text-inkMuted line-through">${formatRupiah(calc.normalTotal)}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-inkSecondary">Harga Jual Borongan</span>
              <strong class="text-[16px] text-ink">${formatRupiah(calc.sellingTotal)}</strong>
            </div>
            <div class="pt-2 border-t border-borderDefault flex items-center justify-between">
              <span class="font-semibold text-inkSecondary">Estimasi Profit Bersih</span>
              <div class="flex items-center gap-2">
                <strong class="${calc.netProfit < 0 ? 'text-danger' : 'text-brand'}">${formatRupiah(calc.netProfit)}</strong>
                <span class="${badge.pillClass}">${badge.label} ${formatPercent(calc.marginPercent)}</span>
              </div>
            </div>
            <p class="text-[11px] text-inkMuted pt-1">
              Saran harga jual borongan aman (margin &ge; 30%): <strong class="text-ink">${formatRupiah(calc.suggestedBulkPrice)}</strong>
            </p>
          </div>
        </section>

        <!-- Right (7 cols): Auto-Agregasi Daftar Belanja Bahan -->
        <section class="ls-card p-5 lg:col-span-7 space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-borderDefault">
            <div>
              <h2 class="text-[15px] font-semibold text-ink">Auto-Agregasi Belanja Bahan Katering</h2>
              <p class="text-[12px] text-inkMuted mt-0.5">
                Sudah memecah sub-resep &amp; memperhitungkan faktor susut (yield %) tiap bahan baku.
              </p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button type="button" id="btn-copy-catering-wa" class="ls-btn-primary !min-h-[38px] text-[12px] px-3">
                <i data-lucide="copy" class="w-3.5 h-3.5" aria-hidden="true"></i>
                <span>Salin Daftar Belanja ke WA</span>
              </button>
              <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="ls-btn-secondary !min-h-[38px] px-2.5 text-[12px] no-underline" title="Buka langsung di WhatsApp">
                <i data-lucide="message-circle" class="w-4 h-4 text-brand" aria-hidden="true"></i>
              </a>
            </div>
          </div>

          ${
            calc.ingredientRequirements.length === 0
              ? `<p class="text-[13px] text-inkSecondary py-6 text-center">Belum ada komponen bahan pada menu terpilih.</p>`
              : `
                <div class="divide-y divide-borderDefault">
                  ${calc.ingredientRequirements
                    .map(
                      (r) => `
                        <div class="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div class="min-w-0">
                            <p class="text-[14px] font-semibold text-ink truncate">${escapeHtml(r.name)}</p>
                            <p class="text-[12px] text-inkMuted tabular-nums">
                              Kebutuhan bersih: <strong class="text-inkSecondary">${formatNumber(r.usageQty)} ${escapeHtml(r.usageUnit)}</strong>
                              ${r.yieldPercent < 100 ? ` (Yield ${r.yieldPercent}%)` : ''}
                            </p>
                          </div>
                          <div class="flex items-center justify-between sm:justify-end gap-4 shrink-0 tabular-nums">
                            <div class="sm:text-right">
                              <span class="ls-pill ls-pill-info">Beli ${r.packsNeeded} paket (${formatNumber(r.grossBuyQty)} ${escapeHtml(r.purchaseUnit)})</span>
                            </div>
                            <span class="text-[14px] font-semibold text-ink w-24 text-right">${formatRupiah(r.estimatedBuyCost)}</span>
                          </div>
                        </div>
                      `
                    )
                    .join('')}
                </div>

                <div class="p-3.5 rounded-[12px] bg-subtle border border-borderDefault flex items-center justify-between text-[13px] tabular-nums">
                  <span class="font-semibold text-inkSecondary">Estimasi Total Belanja Grosir (${calc.ingredientRequirements.length} bahan)</span>
                  <strong class="text-[16px] text-brand">${formatRupiah(calc.totalEstimatedShoppingCost)}</strong>
                </div>
              `
          }
        </section>
      </div>
    </div>
  `;

  refreshIcons();

  const rerender = () => renderSimBoronganTab(container, { menus, ingredients, subRecipes, settings });

  container.querySelector('#btn-add-catering-row')?.addEventListener('click', () => {
    boronganState.items.push({ menuId: sortedMenus[0].id, qty: 20 });
    rerender();
  });

  container.querySelectorAll('[data-cat-menu]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      boronganState.items[Number(sel.dataset.catMenu)].menuId = e.target.value;
      rerender();
    });
  });

  container.querySelectorAll('[data-cat-qty]').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      boronganState.items[Number(inp.dataset.catQty)].qty = Math.max(1, Math.round(safeNum(e.target.value, 1)));
      rerender();
    });
  });

  container.querySelectorAll('[data-cat-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (boronganState.items.length <= 1) return;
      boronganState.items.splice(Number(btn.dataset.catDel), 1);
      rerender();
    });
  });

  container.querySelector('#catering-discount')?.addEventListener('change', (e) => {
    boronganState.discountPercent = Math.min(90, Math.max(0, safeNum(e.target.value, 0)));
    rerender();
  });

  container.querySelector('#btn-copy-catering-wa')?.addEventListener('click', async () => {
    try {
      await copyTextToClipboard(waText);
      showToast('Daftar belanja katering disalin ke clipboard (siap tempel ke WA).');
    } catch {
      showToast('Gagal menyalin daftar belanja.', 'warning');
    }
  });
}
