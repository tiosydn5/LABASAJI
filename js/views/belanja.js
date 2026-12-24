/**
 * LabaSaji Belanja View (Phase 3)
 * Daftar Belanja Otomatis (Restock List):
 * - Auto-deteksi bahan dengan stock <= minStock + toggle "Tampilkan Semua Bahan"
 * - Saran jumlah paket beli + stepper (+/-) & estimasi modal real-time
 * - Export / Kirim ke WhatsApp & Salin Teks
 * - Selesai Belanja (Restock Otomatis ke stok + catat otomatis ke Pengeluaran)
 */

import { getAll, getSettings } from '../db.js';
import { calculateIngredientCost, getStockStatus, safeNum } from '../hppEngine.js';
import { calculateSuggestedRestockPacks, executeRestockShopping } from '../opsEngine.js';
import { isPro } from '../license.js';
import { renderProFeatureLockCard } from './upgradeModal.js';
import {
  escapeHtml,
  formatRupiah,
  formatNumber,
  buildWhatsAppShoppingListText,
  buildWhatsAppUrl,
  copyTextToClipboard,
  showToast,
  refreshIcons,
} from '../utils.js';
import { applyBentoStagger, buildAnimatedCheckSvg } from '../motionEngine.js';

const belanjaState = {
  showAll: false,
  selectedMap: new Map(), // ingredientId -> boolean (included in restock)
  boughtMap: new Map(), // ingredientId -> boolean (tactile "sudah dibeli" checklist)
  packsMap: new Map(), // ingredientId -> number
};

function openBelanjaModal(modalId, contentHtml) {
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
    if (e.key === 'Escape') closeBelanjaModal(modalId);
  };
  modal.onclick = (e) => {
    if (e.target === modal) closeBelanjaModal(modalId);
  };
  document.addEventListener('keydown', handleEsc);
  modal._escHandler = handleEsc;
  return modal;
}

function closeBelanjaModal(modalId) {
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

function showShoppingWhatsAppModal(selectedRows, totalEstimate, settings) {
  const text = buildWhatsAppShoppingListText(selectedRows, totalEstimate, settings);
  const waUrl = buildWhatsAppUrl('', text);

  const modal = openBelanjaModal(
    'belanja-wa-modal',
    `
      <div class="ls-bento-tile ls-sheet-slide-up w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold text-ink">Kirim Daftar Belanja ke WhatsApp</h2>
            <p class="text-[12px] text-inkMuted">Siap kirim ke supplier atau simpan sebagai catatan belanja WA.</p>
          </div>
          <button type="button" data-close-bwa class="w-10 h-10 rounded-[10px] text-inkMuted hover:bg-subtle flex items-center justify-center" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-4">
          <pre class="p-3.5 rounded-[12px] bg-subtle border border-borderDefault text-[12px] text-ink whitespace-pre-wrap font-sans leading-relaxed tabular-nums">${escapeHtml(text)}</pre>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="ls-btn-primary text-center no-underline">
              <i data-lucide="message-circle" class="w-4 h-4" aria-hidden="true"></i>
              <span>Buka WhatsApp</span>
            </a>
            <button type="button" id="btn-copy-belanja-wa" class="ls-btn-secondary">
              <i data-lucide="copy" class="w-4 h-4" aria-hidden="true"></i>
              <span>Salin Daftar</span>
            </button>
          </div>
        </div>
      </div>
    `
  );

  modal.querySelector('[data-close-bwa]')?.addEventListener('click', () => closeBelanjaModal('belanja-wa-modal'));
  modal.querySelector('#btn-copy-belanja-wa')?.addEventListener('click', async () => {
    try {
      await copyTextToClipboard(text);
      showToast('Daftar belanja disalin ke clipboard.');
    } catch {
      showToast('Gagal menyalin daftar belanja.', 'warning');
    }
  });
}

function showRestockConfirmModal(selectedRows, totalEstimate, { onCompleted }) {
  const modal = openBelanjaModal(
    'belanja-restock-modal',
    `
      <div class="ls-bento-tile ls-sheet-slide-up w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold text-ink">Konfirmasi Selesai Belanja</h2>
            <p class="text-[12px] text-inkMuted">Stok ${selectedRows.length} bahan baku terpilih akan langsung ditambahkan.</p>
          </div>
          <button type="button" data-close-restock class="w-10 h-10 rounded-[10px] text-inkMuted hover:bg-subtle flex items-center justify-center" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-4">
          <div class="p-3.5 rounded-[12px] bg-subtle/70 border border-borderDefault space-y-2 max-h-52 overflow-y-auto">
            ${selectedRows
              .map(
                (row) => `
                  <div class="flex items-center justify-between text-[12px] gap-2">
                    <div class="min-w-0">
                      <span class="font-medium text-ink truncate block">${escapeHtml(row.name)}</span>
                      <span class="text-inkMuted tabular-nums">${row.packs} paket &rarr; +${formatNumber(row.addedEffectiveQty)} ${escapeHtml(row.usageUnit)} bersih</span>
                    </div>
                    <span class="font-semibold text-ink tabular-nums shrink-0">${formatRupiah(row.subtotal)}</span>
                  </div>
                `
              )
              .join('')}
            <div class="pt-2 border-t border-borderDefault flex items-center justify-between text-[13px]">
              <span class="font-semibold text-inkSecondary">Total Estimasi Belanja</span>
              <span class="font-semibold text-brand tabular-nums">${formatRupiah(totalEstimate)}</span>
            </div>
          </div>

          <label class="flex items-start gap-2.5 p-3.5 rounded-[12px] bg-brandSoft/50 border border-[#A7F3D0] cursor-pointer">
            <input id="chk-auto-expense" type="checkbox" checked class="mt-0.5 w-4 h-4 accent-brand" />
            <span class="text-[12px] text-inkSecondary leading-snug">
              <strong class="text-ink block">Catat otomatis ke Pengeluaran (Belanja Bahan)</strong>
              Nominal ${formatRupiah(totalEstimate)} akan langsung dicatat di tab Kasir &rarr; Pengeluaran agar arus kas sinkron.
            </span>
          </label>

          <div>
            <label for="restock-note" class="block text-[12px] font-medium text-inkSecondary mb-1">Catatan Belanja (Opsional)</label>
            <input id="restock-note" type="text" maxlength="120" class="ls-input" placeholder="Contoh: Belanja di Agen Grosir Pasar Pagi" />
          </div>

          <div class="pt-2 border-t border-borderDefault flex items-center justify-end gap-2">
            <button type="button" data-close-restock class="ls-btn-secondary">Batal</button>
            <button type="button" id="btn-confirm-restock" class="ls-btn-primary">
              <i data-lucide="check" class="w-4 h-4" aria-hidden="true"></i>
              <span>Konfirmasi &amp; Tambah Stok</span>
            </button>
          </div>
        </div>
      </div>
    `
  );

  modal.querySelectorAll('[data-close-restock]').forEach((b) => b.addEventListener('click', () => closeBelanjaModal('belanja-restock-modal')));

  modal.querySelector('#btn-confirm-restock')?.addEventListener('click', async () => {
    const recordExpense = Boolean(modal.querySelector('#chk-auto-expense')?.checked);
    const note = String(modal.querySelector('#restock-note')?.value || '').trim();

    try {
      const result = await executeRestockShopping(
        selectedRows.map((r) => ({ ingredientId: r.id, packs: r.packs })),
        { recordExpense, note }
      );
      // Clear selection state so refreshed list recalculates cleanly
      belanjaState.selectedMap.clear();
      belanjaState.boughtMap.clear();
      belanjaState.packsMap.clear();
      closeBelanjaModal('belanja-restock-modal');

      const expSuffix = result.expenseRecord ? ' & tercatat di Pengeluaran' : '';
      showToast(`Restock ${result.updatedCount} bahan berhasil (${formatRupiah(result.totalCost)})${expSuffix}.`);
      await onCompleted();
    } catch (err) {
      console.error('Restock failed:', err);
      showToast(err.message || 'Gagal melakukan restock.', 'danger');
    }
  });
}

/**
 * Render Tab Belanja (Restock List).
 */
export async function renderBelanjaView(container, { navigate, onDataChanged, onOpenUpgrade, isQuickRerender = false }) {
  if (!isPro()) {
    renderProFeatureLockCard(container, {
      title: 'Daftar Belanja Otomatis & Restock 1-Klik',
      badge: 'LabaSaji Pro',
      icon: 'shopping-basket',
      description:
        'Tarik otomatis semua bahan baku yang stoknya menyentuh batas minimum, hitung estimasi modal belanja, kirim daftar ke WhatsApp supplier, lalu tambah stok & catat pengeluaran dalam 1 klik.',
      highlights: [
        'Deteksi otomatis bahan baku kritis (stok ≤ batas minimum)',
        'Saran jumlah paket beli grosir beserta estimasi total modal belanja',
        'Export daftar belanja rapi siap kirim ke supplier via WhatsApp',
        'Restock Otomatis: tambah stok bersih & catat otomatis ke Pengeluaran (Belanja Bahan)',
      ],
      onOpenUpgrade: () =>
        onOpenUpgrade && onOpenUpgrade('Aktifkan LabaSaji Pro untuk membuka Daftar Belanja Otomatis & Restock 1-Klik.'),
    });
    return;
  }

  const [settings, ingredients] = await Promise.all([getSettings(), getAll('ingredients')]);

  const sortedAll = [...ingredients].sort((a, b) => {
    const aCrit = safeNum(a.stock, 0) <= safeNum(a.minStock, 0) ? 0 : 1;
    const bCrit = safeNum(b.stock, 0) <= safeNum(b.minStock, 0) ? 0 : 1;
    if (aCrit !== bCrit) return aCrit - bCrit;
    return a.name.localeCompare(b.name, 'id');
  });

  const criticalList = sortedAll.filter((ing) => safeNum(ing.stock, 0) <= safeNum(ing.minStock, 0));
  const visibleIngredients = belanjaState.showAll ? sortedAll : criticalList;

  // Initialize default packs & selection for visible items
  visibleIngredients.forEach((ing) => {
    const isCritical = safeNum(ing.stock, 0) <= safeNum(ing.minStock, 0);
    if (!belanjaState.packsMap.has(ing.id)) {
      belanjaState.packsMap.set(ing.id, calculateSuggestedRestockPacks(ing));
    }
    if (!belanjaState.selectedMap.has(ing.id)) {
      belanjaState.selectedMap.set(ing.id, isCritical);
    }
  });

  const rows = visibleIngredients.map((ing) => {
    const packs = Math.max(1, safeNum(belanjaState.packsMap.get(ing.id), 1));
    const isSelected = Boolean(belanjaState.selectedMap.get(ing.id));
    const isBought = Boolean(belanjaState.boughtMap.get(ing.id));
    const perPack = calculateIngredientCost({
      purchasePrice: ing.purchasePrice,
      purchaseQty: ing.purchaseQty,
      purchaseUnit: ing.purchaseUnit,
      usageUnit: ing.usageUnit,
      yieldPercent: ing.yieldPercent ?? 100,
    });
    const addedEffectiveQty = Math.round(packs * perPack.effectiveQty * 100) / 100;
    const totalPurchaseQty = Math.round(packs * safeNum(ing.purchaseQty, 1) * 100) / 100;
    const subtotal = Math.round(packs * safeNum(ing.purchasePrice, 0));
    const stockMeta = getStockStatus(ing.stock, ing.minStock);

    return {
      ...ing,
      packs,
      isSelected,
      isBought,
      addedEffectiveQty,
      totalPurchaseQty,
      subtotal,
      stockMeta,
    };
  });

  const selectedRows = rows.filter((r) => r.isSelected || r.isBought);
  const boughtRows = rows.filter((r) => r.isBought);
  const totalEstimate = selectedRows.reduce((sum, r) => sum + r.subtotal, 0);
  const boughtEstimate = boughtRows.reduce((sum, r) => sum + r.subtotal, 0);
  const remainingEstimate = Math.max(0, totalEstimate - boughtEstimate);

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="text-[20px] lg:text-[22px] font-semibold text-ink tracking-tight leading-tight">
            Daftar Belanja Otomatis
          </h1>
          <p class="text-[13px] text-inkMuted mt-0.5">
            Centang bahan saat sudah dibeli di pasar/supplier, lalu tekan Selesai Belanja untuk restock otomatis.
          </p>
        </div>

        <label class="inline-flex items-center gap-2.5 px-3.5 py-2.5 min-h-[42px] rounded-xl bg-surface border border-borderDefault cursor-pointer self-start sm:self-auto">
          <input id="toggle-show-all-bahan" type="checkbox" ${belanjaState.showAll ? 'checked' : ''} class="w-4 h-4 accent-brand" />
          <span class="text-[13px] font-medium text-inkSecondary">Tampilkan Semua Bahan (${ingredients.length})</span>
        </label>
      </div>

      <!-- Summary & Practical Action Bar (Bento Tile) -->
      <div class="ls-bento-tile p-4 lg:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div class="flex flex-wrap items-center gap-x-6 gap-y-2.5">
          <div>
            <span class="text-[12px] font-medium text-inkMuted block">
              ${boughtRows.length > 0 ? `Sisa Belum Dibeli (${selectedRows.length - boughtRows.length} bahan)` : `Estimasi Total Belanja (${selectedRows.length} bahan)`}
            </span>
            <p class="text-[26px] lg:text-[28px] font-semibold text-ink tracking-tight leading-tight tabular-nums ls-kinetic-val mt-0.5">
              ${formatRupiah(boughtRows.length > 0 ? remainingEstimate : totalEstimate)}
            </p>
            ${
              boughtRows.length > 0
                ? `<p class="text-[11px] text-brand font-medium tabular-nums mt-0.5">
                     Sudah dicentang: ${boughtRows.length}/${selectedRows.length} (${formatRupiah(boughtEstimate)}) &bull; Total rencana ${formatRupiah(totalEstimate)}
                   </p>`
                : ''
            }
          </div>
          <div class="flex items-center gap-2">
            <span class="ls-pill ${criticalList.length > 0 ? 'ls-pill-boncos' : 'ls-pill-sehat'} tabular-nums">
              ${criticalList.length > 0 ? `${criticalList.length} Stok Kritis` : 'Semua Stok Aman'}
            </span>
          </div>
        </div>

        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <button
            type="button"
            id="btn-belanja-wa"
            class="ls-btn-secondary whitespace-nowrap"
            ${selectedRows.length === 0 ? 'disabled' : ''}
          >
            <i data-lucide="message-circle" class="w-4 h-4 text-brand" aria-hidden="true"></i>
            <span>Kirim / Salin ke WA</span>
          </button>
          <button
            type="button"
            id="btn-belanja-restock"
            class="ls-btn-primary whitespace-nowrap"
            ${selectedRows.length === 0 ? 'disabled' : ''}
          >
            <i data-lucide="package-check" class="w-4 h-4" aria-hidden="true"></i>
            <span>Selesai Belanja (Restock)</span>
          </button>
        </div>
      </div>

      <!-- Shopping Items List -->
      ${
        ingredients.length === 0
          ? `
            <div class="ls-bento-tile p-8 text-center">
              <p class="text-[15px] font-semibold text-ink">Belum ada data bahan baku</p>
              <p class="text-[13px] text-inkSecondary mt-1">Tambahkan bahan baku di tab Dapur &amp; HPP agar daftar belanja otomatis dapat bekerja.</p>
              <button type="button" id="btn-belanja-go-dapur" class="ls-btn-primary mt-4">Ke Tab Dapur &amp; HPP</button>
            </div>
          `
          : rows.length === 0
            ? `
              <div class="ls-bento-tile p-8 text-center space-y-2">
                <span class="w-11 h-11 rounded-[12px] bg-brandSoft text-brand flex items-center justify-center mx-auto">
                  <i data-lucide="check-circle-2" class="w-6 h-6" aria-hidden="true"></i>
                </span>
                <p class="text-[15px] font-semibold text-ink">Semua stok bahan baku masih aman!</p>
                <p class="text-[13px] text-inkSecondary max-w-md mx-auto">
                  Tidak ada bahan yang menyentuh batas minimum. Aktifkan opsi <strong>Tampilkan Semua Bahan</strong> di atas jika ingin berbelanja lebih awal.
                </p>
              </div>
            `
            : `
              <div class="ls-bento-tile overflow-hidden">
                <!-- Desktop Header -->
                <div class="hidden md:grid md:grid-cols-12 gap-3 px-5 py-3 bg-subtle/70 border-b border-borderDefault text-[11px] font-semibold text-inkMuted uppercase tracking-wide">
                  <div class="col-span-5">Bahan Baku &amp; Sisa Stok</div>
                  <div class="col-span-3 text-center">Jumlah Beli (Paket)</div>
                  <div class="col-span-2 text-right">Tambah Stok</div>
                  <div class="col-span-2 text-right">Estimasi Biaya</div>
                </div>

                <div class="divide-y divide-borderDefault">
                  ${rows
                    .map(
                      (row) => `
                        <div class="ls-belanja-row px-4 lg:px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center ${
                          row.isBought ? 'is-checked-done bg-subtle/30' : 'bg-surface'
                        }">
                          <!-- Tactile Animated Check Button + Name + Stock -->
                          <div class="md:col-span-5 flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked="${row.isBought ? 'true' : 'false'}"
                              aria-label="Tandai ${escapeHtml(row.name)} sudah dibeli"
                              data-belanja-check="${escapeHtml(row.id)}"
                              class="w-11 h-11 -ml-2 rounded-xl flex items-center justify-center shrink-0 hover:bg-subtle/70 transition-colors"
                            >
                              <span class="w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-colors ${
                                row.isBought
                                  ? 'bg-brand border-brand text-white'
                                  : 'bg-surface border-borderStrong text-transparent'
                              }">
                                ${row.isBought ? buildAnimatedCheckSvg({ size: 15, strokeWidth: 2.8, color: '#FFFFFF' }) : ''}
                              </span>
                            </button>
                            <div class="min-w-0">
                              <div class="flex items-center gap-2 flex-wrap">
                                <p class="ls-belanja-title text-[14px] font-semibold text-ink truncate">${escapeHtml(row.name)}</p>
                                <span class="${row.stockMeta.pillClass}">${row.stockMeta.label}</span>
                              </div>
                              <p class="text-[12px] text-inkMuted tabular-nums mt-0.5">
                                Sisa <strong>${formatNumber(row.stock)} ${escapeHtml(row.usageUnit)}</strong> (min ${formatNumber(row.minStock)}) &bull; ${formatRupiah(row.purchasePrice)} / ${formatNumber(row.purchaseQty)} ${escapeHtml(row.purchaseUnit)}
                              </p>
                            </div>
                          </div>

                          <!-- Pack Stepper -->
                          <div class="md:col-span-3 flex items-center justify-between md:justify-center gap-2 pl-9 md:pl-0">
                            <span class="text-[12px] text-inkMuted md:hidden">Jumlah Beli</span>
                            <div class="flex items-center gap-2">
                              <div class="inline-flex items-center rounded-[10px] border border-borderDefault bg-surface">
                                <button type="button" data-pack-dec="${escapeHtml(row.id)}" class="w-10 h-10 flex items-center justify-center text-inkSecondary hover:bg-subtle rounded-l-[10px]" aria-label="Kurangi paket">
                                  <i data-lucide="minus" class="w-3.5 h-3.5" aria-hidden="true"></i>
                                </button>
                                <span class="w-9 text-center text-[13px] font-semibold text-ink tabular-nums">${row.packs}</span>
                                <button type="button" data-pack-inc="${escapeHtml(row.id)}" class="w-10 h-10 flex items-center justify-center text-brand hover:bg-brandSoft rounded-r-[10px]" aria-label="Tambah paket">
                                  <i data-lucide="plus" class="w-3.5 h-3.5" aria-hidden="true"></i>
                                </button>
                              </div>
                              <span class="text-[12px] text-inkMuted tabular-nums whitespace-nowrap">
                                (${formatNumber(row.totalPurchaseQty)} ${escapeHtml(row.purchaseUnit)})
                              </span>
                            </div>
                          </div>

                          <!-- Added Usable Stock -->
                          <div class="md:col-span-2 flex md:block items-center justify-between md:text-right pl-9 md:pl-0">
                            <span class="text-[12px] text-inkMuted md:hidden">Tambah Stok Bersih</span>
                            <span class="text-[13px] font-medium text-brand tabular-nums">
                              +${formatNumber(row.addedEffectiveQty)} ${escapeHtml(row.usageUnit)}
                            </span>
                          </div>

                          <!-- Estimated Cost -->
                          <div class="md:col-span-2 flex md:block items-center justify-between md:text-right pl-9 md:pl-0">
                            <span class="text-[12px] text-inkMuted md:hidden">Estimasi Biaya</span>
                            <span class="text-[14px] font-semibold text-ink tabular-nums">${formatRupiah(row.subtotal)}</span>
                          </div>
                        </div>
                      `
                    )
                    .join('')}
                </div>
              </div>
            `
      }
    </div>
  `;

  refreshIcons();
  if (!isQuickRerender) {
    applyBentoStagger(container, { selector: '.ls-bento-tile', stepMs: 45 });
  }

  const rerender = () => renderBelanjaView(container, { navigate, onDataChanged, onOpenUpgrade, isQuickRerender: true });

  container.querySelector('#toggle-show-all-bahan')?.addEventListener('change', (e) => {
    belanjaState.showAll = Boolean(e.target.checked);
    rerender();
  });

  container.querySelector('#btn-belanja-go-dapur')?.addEventListener('click', () => {
    if (navigate) navigate('dapur');
  });

  container.querySelectorAll('[data-belanja-check]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.belanjaCheck;
      const nextBought = !Boolean(belanjaState.boughtMap.get(id));
      belanjaState.boughtMap.set(id, nextBought);
      // Ensure checked item is included in restock list
      if (nextBought) belanjaState.selectedMap.set(id, true);
      rerender();
    });
  });

  container.querySelectorAll('[data-pack-inc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.packInc;
      const cur = Math.max(1, safeNum(belanjaState.packsMap.get(id), 1));
      belanjaState.packsMap.set(id, cur + 1);
      belanjaState.selectedMap.set(id, true);
      rerender();
    });
  });

  container.querySelectorAll('[data-pack-dec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.packDec;
      const cur = Math.max(1, safeNum(belanjaState.packsMap.get(id), 1));
      belanjaState.packsMap.set(id, Math.max(1, cur - 1));
      rerender();
    });
  });

  container.querySelector('#btn-belanja-wa')?.addEventListener('click', () => {
    if (selectedRows.length === 0) return;
    showShoppingWhatsAppModal(selectedRows, totalEstimate, settings);
  });

  container.querySelector('#btn-belanja-restock')?.addEventListener('click', () => {
    if (selectedRows.length === 0) return;
    showRestockConfirmModal(selectedRows, totalEstimate, {
      onCompleted: async () => {
        if (onDataChanged) await onDataChanged();
        else await rerender();
      },
    });
  });
}
