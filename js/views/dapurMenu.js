/**
 * Dapur & HPP — Tab 3: Resep Menu & Auto-Pricing Multi-Channel (Ojol)
 * CRUD Menu dengan komposisi Bahan Baku + Sub-Resep, kemasan & overhead,
 * serta kalkulator Reverse Markup 4 channel (Offline, GoFood, GrabFood, ShopeeFood).
 */

import { getAll, getSettings, put, deleteById } from '../db.js';
import { isPro, canAddMore, getLiteLimitFor } from '../license.js';
import {
  calculateMenuHpp,
  calculateSuggestedChannelPrice,
  safeNum,
} from '../hppEngine.js';
import { openSopDapurModal } from '../reports.js';
import {
  escapeHtml,
  formatRupiah,
  formatUnitCost,
  formatPercent,
  calculateMenuMargin,
  getMarginBadgeMeta,
  getChannelLabel,
  generateId,
  showToast,
  refreshIcons,
  buildMenuThumbnailSvg,
} from '../utils.js';
import { animateScaleBars, initSlidingPillGroup } from '../motionEngine.js';
import { openQuickAddIngredientModal } from '../ingredientCatalog.js';
import { compressMenuPhotoFile } from '../storeExtras.js';
import { openMenuCatalogModal } from '../menuCatalogPoster.js';

const menuViewState = {
  selectedChannel: 'gofood',
  search: '',
};

const CHANNEL_ORDER = ['offline', 'gofood', 'grabfood', 'shopeefood'];

function openMenuModal(modalId, contentHtml) {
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
    if (e.key === 'Escape') closeMenuModal(modalId);
  };
  modal.onclick = (e) => {
    if (e.target === modal) closeMenuModal(modalId);
  };
  document.addEventListener('keydown', handleEsc);
  modal._escHandler = handleEsc;
  return modal;
}

function closeMenuModal(modalId) {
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
 * Open Add/Edit Menu Modal with Recipe Composition + Real-Time Multi-Channel Reverse Markup.
 */
function openMenuFormModal(existing, { ingredients, subRecipes, settings, onSaved }) {
  const isEdit = Boolean(existing);
  const ingredientsMap = new Map(ingredients.map((i) => [i.id, i]));
  const subRecipesMap = new Map(subRecipes.map((sr) => [sr.id, sr]));
  const sortedIngredients = [...ingredients].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  const sortedSubs = [...subRecipes].sort((a, b) => a.name.localeCompare(b.name, 'id'));

  const defaultFirstItem = sortedIngredients[0]
    ? { type: 'ingredient', refId: sortedIngredients[0].id, qty: 0 }
    : sortedSubs[0]
      ? { type: 'subRecipe', refId: sortedSubs[0].id, qty: 0 }
      : { type: 'ingredient', refId: '', qty: 0 };

  const initial = existing
    ? {
        ...existing,
        portions: Math.max(1, safeNum(existing.portions, 1)),
        packagingCost: Math.max(0, safeNum(existing.packagingCost, 0)),
        overheadCost: Math.max(0, safeNum(existing.overheadCost, 0)),
        items:
          Array.isArray(existing.items) && existing.items.length > 0
            ? existing.items.map((it) => ({ type: it.type || 'ingredient', refId: it.refId, qty: it.qty }))
            : [{ ...defaultFirstItem }],
        prices: {
          offline: safeNum(existing.prices?.offline, 0),
          gofood: safeNum(existing.prices?.gofood, 0),
          grabfood: safeNum(existing.prices?.grabfood, 0),
          shopeefood: safeNum(existing.prices?.shopeefood, 0),
        },
      }
    : {
        id: generateId('menu'),
        name: '',
        category: '',
        portions: 1,
        packagingCost: 1000,
        overheadCost: 1000,
        items: [{ ...defaultFirstItem }],
        prices: { offline: 0, gofood: 0, grabfood: 0, shopeefood: 0 },
      };

  let draftItems = initial.items;
  let draftPrices = { ...initial.prices };
  let draftVariants = Array.isArray(existing?.variants)
    ? existing.variants.map((v) => ({
        id: v.id || generateId('var'),
        name: String(v.name || ''),
        extraPrice: Math.max(0, safeNum(v.extraPrice, 0)),
        extraHpp: Math.max(0, safeNum(v.extraHpp, 0)),
      }))
    : [];
  let draftPhotoDataUrl =
    typeof existing?.photoDataUrl === 'string' && existing.photoDataUrl.startsWith('data:image/')
      ? existing.photoDataUrl
      : null;
  // For brand new menus, auto-apply suggested prices until user manually edits a price field
  const manuallyOverridden = new Set(isEdit ? CHANNEL_ORDER : []);
  let targetMode = 'percent'; // 'percent' (% of HPP) or 'rp' (flat Rp/portion)
  let targetValue = 80; // default 80% of HPP (~44% margin offline)
  let roundingStep = 500;

  const channels = CHANNEL_ORDER.map((key) => {
    const found = (settings.channels || []).find((c) => c.key === key);
    if (found) return found;
    return {
      key,
      label: getChannelLabel(key),
      commissionPercent: key === 'offline' ? 0 : 20,
      fixedFee: key === 'gofood' ? 1000 : 0,
    };
  });

  const modal = openMenuModal(
    'menu-form-modal',
    `
      <div class="ls-bento-tile ls-sheet-slide-up w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold text-ink">${isEdit ? 'Edit Menu & Harga Ojol' : 'Tambah Menu & Kalkulator Harga Ojol'}</h2>
            <p class="text-[12px] text-inkMuted">Hitung HPP resep per porsi dan harga jual aman untuk Offline &amp; Ojol.</p>
          </div>
          <button type="button" data-close-menu-modal class="w-10 h-10 rounded-[10px] text-inkMuted hover:bg-subtle hover:text-ink flex items-center justify-center" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <form id="menu-form" class="p-5 overflow-y-auto space-y-5">
          <!-- 1. Identitas Menu -->
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div class="sm:col-span-6">
              <label for="menu-name" class="block text-[12px] font-medium text-inkSecondary mb-1">Nama Menu *</label>
              <input id="menu-name" name="name" type="text" required maxlength="80" value="${escapeHtml(initial.name)}" class="ls-input" placeholder="Contoh: Kopi Susu Gula Aren" />
            </div>
            <div class="sm:col-span-4">
              <label for="menu-category" class="block text-[12px] font-medium text-inkSecondary mb-1">Kategori</label>
              <input id="menu-category" name="category" type="text" maxlength="40" value="${escapeHtml(initial.category)}" class="ls-input" placeholder="Contoh: Signature / Rice Bowl" />
            </div>
            <div class="sm:col-span-2">
              <label for="menu-portions" class="block text-[12px] font-medium text-inkSecondary mb-1">Hasil Porsi</label>
              <input id="menu-portions" name="portions" type="number" required min="1" step="1" value="${initial.portions}" class="ls-input tabular-nums" />
            </div>
          </div>

          <!-- 2. Komposisi Resep -->
          <div class="space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-[13px] font-semibold text-ink">Komposisi Resep (Bahan Baku &amp; Sub-Resep)</h3>
                <p class="text-[11px] text-inkMuted">Bahan belum ada di daftar? Klik <strong>+ Bahan Baru</strong> tanpa keluar dari form ini.</p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" id="btn-quick-add-ing-menu" class="ls-btn-secondary text-[12px] !min-h-[32px] px-2.5">
                  <i data-lucide="package-plus" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                  <span>+ Bahan Baru</span>
                </button>
                <button type="button" id="btn-add-menu-item" class="ls-btn-ghost text-[12px] !min-h-[32px] px-2.5">
                  <i data-lucide="plus" class="w-3.5 h-3.5" aria-hidden="true"></i>
                  <span>Tambah Baris</span>
                </button>
              </div>
            </div>
            <div id="menu-items-list" class="space-y-2"></div>
          </div>

          <!-- 3. Biaya Tambahan & Ringkasan HPP -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="menu-packaging" class="block text-[12px] font-medium text-inkSecondary mb-1">Biaya Kemasan per Porsi (Rp)</label>
              <input id="menu-packaging" name="packagingCost" type="number" min="0" step="100" value="${initial.packagingCost}" class="ls-input tabular-nums" placeholder="1000" />
              <p class="text-[10.5px] text-inkMuted mt-0.5">Isi 0 jika khusus dine-in tanpa kemasan.</p>
            </div>
            <div>
              <label for="menu-overhead" class="block text-[12px] font-medium text-inkSecondary mb-1">Overhead / Gas / Listrik per Porsi (Rp)</label>
              <input id="menu-overhead" name="overheadCost" type="number" min="0" step="100" value="${initial.overheadCost}" class="ls-input tabular-nums" placeholder="1000" />
            </div>
          </div>

          <div class="p-4 rounded-[14px] bg-subtle border border-borderDefault flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="text-[12px] text-inkSecondary tabular-nums space-y-0.5">
              <p>Bahan/Porsi: <strong id="menu-hpp-recipe" class="text-ink">Rp 0</strong> &bull; Kemasan: <strong id="menu-hpp-pack" class="text-ink">Rp 0</strong> &bull; Overhead: <strong id="menu-hpp-over" class="text-ink">Rp 0</strong></p>
              <p class="text-[11px] text-inkMuted">HPP Total per porsi menjadi dasar perhitungan Auto-Pricing Ojol di bawah.</p>
            </div>
            <div class="sm:text-right shrink-0">
              <span class="text-[11px] font-semibold text-inkMuted uppercase tracking-wide block">HPP Total / Porsi</span>
              <span id="menu-hpp-total" class="text-[22px] font-semibold text-ink tabular-nums">Rp 0</span>
            </div>
          </div>

          <!-- 4. Auto-Pricing Multi-Channel (Reverse Markup) -->
          <div class="space-y-3 pt-1">
            <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h3 class="text-[14px] font-semibold text-ink">Auto-Pricing Multi-Channel (Ojol)</h3>
                <p class="text-[12px] text-inkMuted mt-0.5">
                  Rumus: <code class="text-[11px] bg-subtle px-1.5 py-0.5 rounded">(HPP + Target Profit + Biaya Tetap) / (1 - Komisi)</code>
                </p>
              </div>
              <button type="button" id="btn-apply-all-suggested" class="ls-btn-secondary !min-h-[36px] text-[12px] px-3 shrink-0">
                Terapkan Semua Saran Harga
              </button>
            </div>

            <!-- Target Profit & Rounding Controls -->
            <div class="p-3.5 rounded-[14px] bg-surface border border-borderDefault grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div class="sm:col-span-4">
                <label class="block text-[12px] font-medium text-inkSecondary mb-1">Mode Target Profit</label>
                <div class="ls-segmented w-full grid grid-cols-2" role="tablist">
                  <button type="button" role="tab" data-target-mode="percent" aria-selected="true" class="ls-segmented-btn is-active text-[12px] py-1.5">% dari HPP</button>
                  <button type="button" role="tab" data-target-mode="rp" aria-selected="false" class="ls-segmented-btn text-[12px] py-1.5">Nominal Rp</button>
                </div>
              </div>
              <div class="sm:col-span-4">
                <label for="menu-target-val" id="menu-target-label" class="block text-[12px] font-medium text-inkSecondary mb-1">Target Profit (% dari HPP)</label>
                <input id="menu-target-val" type="number" min="0" step="any" value="${targetValue}" class="ls-input tabular-nums" />
              </div>
              <div class="sm:col-span-4">
                <label for="menu-rounding-step" class="block text-[12px] font-medium text-inkSecondary mb-1">Pembulatan Harga</label>
                <select id="menu-rounding-step" class="ls-input">
                  <option value="500" selected>Kelipatan Rp 500</option>
                  <option value="1000">Kelipatan Rp 1.000</option>
                  <option value="0">Tanpa Pembulatan</option>
                </select>
              </div>
              <div class="sm:col-span-12">
                <p id="menu-target-hint" class="text-[11px] text-inkMuted tabular-nums"></p>
              </div>
            </div>

            <!-- 4-Channel Simulation Grid -->
            <div id="menu-channels-sim" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              ${channels
                .map(
                  (ch) => `
                    <div class="p-3.5 rounded-[14px] border border-borderDefault bg-surface space-y-2.5" data-sim-card="${escapeHtml(ch.key)}">
                      <div class="flex items-center justify-between gap-2">
                        <div>
                          <span class="text-[13px] font-semibold text-ink">${escapeHtml(ch.label)}</span>
                          <span class="text-[11px] text-inkMuted tabular-nums ml-1">
                            (${Number(ch.commissionPercent) || 0}%${Number(ch.fixedFee) > 0 ? ` + ${formatRupiah(ch.fixedFee)}` : ''})
                          </span>
                        </div>
                        <span data-sim-badge="${escapeHtml(ch.key)}" class="ls-pill ls-pill-neutral tabular-nums">-</span>
                      </div>

                      <div class="flex items-center justify-between gap-2 text-[12px] bg-subtle/60 px-2.5 py-1.5 rounded-[8px]">
                        <span class="text-inkMuted">Harga Saran:</span>
                        <button
                          type="button"
                          data-apply-one="${escapeHtml(ch.key)}"
                          class="font-semibold text-brand hover:underline tabular-nums"
                          title="Klik untuk pakai harga saran"
                        >
                          <span data-sim-suggested="${escapeHtml(ch.key)}">Rp 0</span>
                        </button>
                      </div>

                      <div>
                        <label for="price-${escapeHtml(ch.key)}" class="block text-[11px] font-medium text-inkSecondary mb-1">Harga Jual Anda (Rp)</label>
                        <input
                          id="price-${escapeHtml(ch.key)}"
                          data-price-input="${escapeHtml(ch.key)}"
                          type="number"
                          min="0"
                          step="100"
                          value="${draftPrices[ch.key] || 0}"
                          class="ls-input !min-h-[38px] text-[13px] font-semibold tabular-nums"
                        />
                      </div>

                      <div class="pt-1 border-t border-borderDefault space-y-1.5">
                        <div class="flex items-center justify-between text-[12px] tabular-nums">
                          <span class="text-inkMuted">Potongan: <strong data-sim-fee="${escapeHtml(ch.key)}" class="text-inkSecondary">Rp 0</strong></span>
                          <span class="text-inkMuted">Profit: <strong data-sim-profit="${escapeHtml(ch.key)}" class="text-ink ls-kinetic-val">Rp 0</strong></span>
                        </div>
                        <div class="h-1.5 w-full rounded-full bg-subtle overflow-hidden" aria-hidden="true">
                          <div data-sim-bar="${escapeHtml(ch.key)}" class="ls-bar-scale-fill h-full w-full rounded-full bg-brand" style="transform: scaleX(0);"></div>
                        </div>
                      </div>
                    </div>
                  `
                )
                .join('')}
            </div>
            <p class="text-[11px] text-inkMuted leading-relaxed">
              Tarif bawaan adalah estimasi awal dan dapat berbeda sesuai kontrak merchant, PPN, atau program promo masing-masing platform. Sesuaikan di Pengaturan agar hitungan akurat.
            </p>
          </div>

          <!-- 4. Varian / Topping / Add-on (Opsional untuk Kasir POS) -->
          <div class="p-4 rounded-[14px] border border-borderDefault bg-subtle/40 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-[13.5px] font-semibold text-ink">Varian / Topping / Add-on (Opsional)</h3>
                <p class="text-[11.5px] text-inkMuted">Contoh: Large (+Rp 4.000), Extra Keju (+Rp 3.000), atau Level Pedas (+Rp 0). Muncul otomatis di Kasir POS.</p>
              </div>
              <button type="button" id="btn-add-menu-variant" class="ls-btn-secondary !min-h-[34px] text-[12px] px-3 shrink-0">
                <i data-lucide="plus" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                <span>Tambah Varian</span>
              </button>
            </div>
            <div id="menu-variants-list" class="space-y-2"></div>
          </div>

          <!-- 5. Foto Produk Asli (Opsional — untuk Kasir & Poster Daftar Menu) -->
          <div class="p-4 rounded-[14px] border border-borderDefault bg-subtle/40 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-[13.5px] font-semibold text-ink">Foto Produk Asli (Opsional)</h3>
                <p class="text-[11.5px] text-inkMuted">Upload foto asli masakan/minuman Anda untuk ditampilkan di Kasir &amp; Poster Daftar Menu (PNG). Tersimpan 100% lokal.</p>
              </div>
              <label for="input-menu-photo" class="ls-btn-secondary !min-h-[34px] text-[12px] px-3 shrink-0 cursor-pointer">
                <i data-lucide="camera" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                <span id="menu-photo-upload-label">${draftPhotoDataUrl ? 'Ganti Foto' : 'Upload Foto'}</span>
                <input id="input-menu-photo" type="file" accept="image/*" class="sr-only" />
              </label>
            </div>
            <div id="menu-photo-preview-wrap" class="${draftPhotoDataUrl ? 'flex' : 'hidden'} items-center gap-3 pt-1">
              <img id="menu-photo-preview-img" src="${draftPhotoDataUrl ? escapeHtml(draftPhotoDataUrl) : ''}" alt="Preview foto produk" class="w-16 h-16 rounded-[10px] object-cover border border-borderDefault bg-white shrink-0" />
              <div class="space-y-1">
                <p class="text-[12px] font-medium text-ink">Foto produk asli terpasang.</p>
                <button type="button" id="btn-remove-menu-photo" class="text-[11.5px] font-medium text-danger hover:underline">Hapus Foto</button>
              </div>
            </div>
          </div>

          <div class="pt-3 border-t border-borderDefault flex items-center justify-end gap-2.5">
            <button type="button" data-close-menu-modal class="ls-btn-secondary">Batal</button>
            <button type="submit" class="ls-btn-primary">${isEdit ? 'Simpan Perubahan Menu' : 'Simpan Menu'}</button>
          </div>
        </form>
      </div>
    `
  );

  modal.querySelectorAll('[data-close-menu-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeMenuModal('menu-form-modal'));
  });

  const form = modal.querySelector('#menu-form');
  const listEl = form.querySelector('#menu-items-list');
  const portionsEl = form.querySelector('#menu-portions');
  const packEl = form.querySelector('#menu-packaging');
  const overEl = form.querySelector('#menu-overhead');
  const targetValEl = form.querySelector('#menu-target-val');
  const targetLabelEl = form.querySelector('#menu-target-label');
  const targetHintEl = form.querySelector('#menu-target-hint');
  const roundingEl = form.querySelector('#menu-rounding-step');

  let currentHpp = 0;

  function updateAllCalculations({ forceApplySuggested = false } = {}) {
    const hppCalc = calculateMenuHpp(
      {
        items: draftItems,
        portions: safeNum(portionsEl.value, 1),
        packagingCost: safeNum(packEl.value, 0),
        overheadCost: safeNum(overEl.value, 0),
      },
      ingredientsMap,
      subRecipesMap
    );

    currentHpp = hppCalc.hpp;

    form.querySelector('#menu-hpp-recipe').textContent = formatRupiah(hppCalc.recipeCostPerPortion);
    form.querySelector('#menu-hpp-pack').textContent = formatRupiah(hppCalc.packagingCost);
    form.querySelector('#menu-hpp-over').textContent = formatRupiah(hppCalc.overheadCost);
    form.querySelector('#menu-hpp-total').textContent = formatRupiah(hppCalc.hpp);

    // Update row subtotals & units
    hppCalc.itemBreakdown.forEach((row, idx) => {
      const costSpan = listEl.querySelector(`[data-menu-row-cost="${idx}"]`);
      if (costSpan) costSpan.textContent = formatRupiah(row.subtotal);
      const unitSpan = listEl.querySelector(`[data-menu-row-unit="${idx}"]`);
      if (unitSpan) unitSpan.textContent = row.unit || '-';
    });

    // Target profit hint
    const tVal = Math.max(0, safeNum(targetValEl.value, 0));
    const targetProfitRp = targetMode === 'rp' ? tVal : Math.round(currentHpp * (tVal / 100));
    targetHintEl.textContent =
      targetMode === 'rp'
        ? `Target profit bersih per porsi: ${formatRupiah(targetProfitRp)} (komisi aplikasi otomatis ditambahkan ke harga jual Ojol).`
        : `Target profit bersih: ${formatRupiah(targetProfitRp)}/porsi (${tVal}% dari HPP ${formatRupiah(currentHpp)}).`;

    // Update 4-channel cards
    channels.forEach((ch) => {
      const suggested = calculateSuggestedChannelPrice({
        hpp: currentHpp,
        targetMode,
        targetValue: tVal,
        channel: ch,
        roundingStep,
      });

      const sugEl = form.querySelector(`[data-sim-suggested="${ch.key}"]`);
      if (sugEl) sugEl.textContent = formatRupiah(suggested);

      const priceInput = form.querySelector(`[data-price-input="${ch.key}"]`);
      if (forceApplySuggested || !manuallyOverridden.has(ch.key)) {
        draftPrices[ch.key] = suggested;
        if (priceInput) priceInput.value = suggested;
      }

      const simMenu = { hpp: currentHpp, prices: draftPrices };
      const metrics = calculateMenuMargin(simMenu, ch.key, settings);
      const badge = getMarginBadgeMeta(metrics.status);

      const badgeEl = form.querySelector(`[data-sim-badge="${ch.key}"]`);
      if (badgeEl) {
        badgeEl.className = `${badge.pillClass} tabular-nums`;
        badgeEl.textContent = `${badge.label} ${formatPercent(metrics.marginPercent)}`;
      }
      const feeEl = form.querySelector(`[data-sim-fee="${ch.key}"]`);
      if (feeEl) feeEl.textContent = formatRupiah(metrics.channelFee);

      const profEl = form.querySelector(`[data-sim-profit="${ch.key}"]`);
      if (profEl) {
        profEl.textContent = formatRupiah(metrics.netProfit);
        profEl.className =
          metrics.netProfit < 0
            ? 'text-danger font-semibold ls-kinetic-val'
            : metrics.status === 'sehat'
              ? 'text-brand font-semibold ls-kinetic-val'
              : 'text-ink font-semibold ls-kinetic-val';
      }

      const barEl = form.querySelector(`[data-sim-bar="${ch.key}"]`);
      if (barEl) {
        const ratio = metrics.marginPercent <= 0 ? 0.04 : Math.max(0.06, Math.min(1, metrics.marginPercent / 65));
        const barColor =
          metrics.status === 'sehat'
            ? 'bg-brand'
            : metrics.status === 'waspada'
              ? 'bg-warn'
              : 'bg-danger';
        barEl.className = `ls-bar-scale-fill h-full w-full rounded-full ${barColor}`;
        barEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
    });
  }

  function buildItemSelectOptions(selectedType, selectedRefId) {
    const selectedVal = selectedRefId ? `${selectedType}:${selectedRefId}` : '';
    const ingOpts = sortedIngredients
      .map((ing) => {
        const val = `ingredient:${ing.id}`;
        return `<option value="${escapeHtml(val)}" ${selectedVal === val ? 'selected' : ''}>${escapeHtml(ing.name)} (${formatUnitCost(ing.unitCost)}/${escapeHtml(ing.usageUnit)})</option>`;
      })
      .join('');
    const subOpts = sortedSubs
      .map((sr) => {
        const val = `subRecipe:${sr.id}`;
        return `<option value="${escapeHtml(val)}" ${selectedVal === val ? 'selected' : ''}>[Sub-Resep] ${escapeHtml(sr.name)} (${formatUnitCost(sr.unitCost)}/${escapeHtml(sr.yieldUnit)})</option>`;
      })
      .join('');

    return `
      <option value="">-- Pilih Bahan / Sub-Resep --</option>
      ${sortedSubs.length > 0 ? `<optgroup label="Sub-Resep">${subOpts}</optgroup>` : ''}
      ${sortedIngredients.length > 0 ? `<optgroup label="Bahan Baku">${ingOpts}</optgroup>` : ''}
    `;
  }

  function renderRecipeRows() {
    listEl.innerHTML = draftItems
      .map((item, idx) => {
        const ref = item.type === 'subRecipe' ? subRecipesMap.get(item.refId) : ingredientsMap.get(item.refId);
        const unitLabel = item.type === 'subRecipe' ? ref?.yieldUnit || '-' : ref?.usageUnit || '-';
        const rowCost = Math.round(safeNum(item.qty, 0) * safeNum(ref?.unitCost, 0));

        return `
          <div class="p-2.5 rounded-[12px] border border-borderDefault bg-surface grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div class="sm:col-span-6">
              <select data-menu-ref-idx="${idx}" class="ls-input !min-h-[38px] text-[13px]" aria-label="Pilih bahan atau sub-resep">
                ${buildItemSelectOptions(item.type || 'ingredient', item.refId)}
              </select>
            </div>
            <div class="sm:col-span-3 flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                step="any"
                data-menu-qty-idx="${idx}"
                value="${item.qty}"
                class="ls-input !min-h-[38px] text-[13px] tabular-nums"
                placeholder="Qty"
                aria-label="Jumlah pakai"
              />
              <span data-menu-row-unit="${idx}" class="text-[12px] font-medium text-inkMuted w-10 shrink-0">${escapeHtml(unitLabel)}</span>
            </div>
            <div class="sm:col-span-3 flex items-center justify-between sm:justify-end gap-2">
              <span data-menu-row-cost="${idx}" class="text-[13px] font-semibold text-ink tabular-nums">${formatRupiah(rowCost)}</span>
              <button
                type="button"
                data-menu-remove-idx="${idx}"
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

    listEl.querySelectorAll('[data-menu-ref-idx]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const idx = Number(sel.dataset.menuRefIdx);
        const val = e.target.value;
        if (!val) {
          draftItems[idx].refId = '';
        } else {
          const [type, refId] = val.split(':');
          draftItems[idx].type = type;
          draftItems[idx].refId = refId;
        }
        updateAllCalculations();
      });
    });

    listEl.querySelectorAll('[data-menu-qty-idx]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const idx = Number(inp.dataset.menuQtyIdx);
        draftItems[idx].qty = Math.max(0, safeNum(e.target.value, 0));
        updateAllCalculations();
      });
    });

    listEl.querySelectorAll('[data-menu-remove-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (draftItems.length <= 1) return;
        const idx = Number(btn.dataset.menuRemoveIdx);
        draftItems.splice(idx, 1);
        renderRecipeRows();
      });
    });

    updateAllCalculations();
  }

  form.querySelector('#btn-add-menu-item')?.addEventListener('click', () => {
    draftItems.push({ ...defaultFirstItem });
    renderRecipeRows();
  });

  form.querySelector('#btn-quick-add-ing-menu')?.addEventListener('click', () => {
    openQuickAddIngredientModal({
      existingCount: ingredientsMap.size,
      onCreated: (newIng) => {
        ingredientsMap.set(newIng.id, newIng);
        sortedIngredients.push(newIng);
        sortedIngredients.sort((a, b) => a.name.localeCompare(b.name, 'id'));
        const emptyIdx = draftItems.findIndex((it) => !it.refId);
        if (emptyIdx >= 0) {
          draftItems[emptyIdx] = { type: 'ingredient', refId: newIng.id, qty: draftItems[emptyIdx].qty || 10 };
        } else {
          draftItems.push({ type: 'ingredient', refId: newIng.id, qty: 10 });
        }
        renderRecipeRows();
      },
    });
  });

  // Target mode tabs
  form.querySelectorAll('[data-target-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      targetMode = btn.dataset.targetMode;
      form.querySelectorAll('[data-target-mode]').forEach((b) => {
        const active = b.dataset.targetMode === targetMode;
        b.setAttribute('aria-selected', active ? 'true' : 'false');
        b.classList.toggle('is-active', active);
      });
      if (targetMode === 'rp') {
        targetLabelEl.textContent = 'Target Profit Bersih (Rp/porsi)';
        targetValEl.value = Math.max(3000, Math.round(currentHpp * 0.6 / 500) * 500 || 5000);
      } else {
        targetLabelEl.textContent = 'Target Profit (% dari HPP)';
        targetValEl.value = 80;
      }
      updateAllCalculations();
    });
  });

  [portionsEl, packEl, overEl, targetValEl].forEach((el) => {
    el.addEventListener('input', () => updateAllCalculations());
  });

  roundingEl.addEventListener('change', (e) => {
    roundingStep = safeNum(e.target.value, 500);
    updateAllCalculations();
  });

  // Manual price override inputs
  form.querySelectorAll('[data-price-input]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const key = inp.dataset.priceInput;
      manuallyOverridden.add(key);
      draftPrices[key] = Math.max(0, safeNum(e.target.value, 0));
      updateAllCalculations();
    });
  });

  // Click single channel suggested price to apply
  form.querySelectorAll('[data-apply-one]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.applyOne;
      const ch = channels.find((c) => c.key === key);
      const suggested = calculateSuggestedChannelPrice({
        hpp: currentHpp,
        targetMode,
        targetValue: safeNum(targetValEl.value, 0),
        channel: ch,
        roundingStep,
      });
      draftPrices[key] = suggested;
      manuallyOverridden.add(key);
      const inp = form.querySelector(`[data-price-input="${key}"]`);
      if (inp) inp.value = suggested;
      updateAllCalculations();
    });
  });

  // Apply all suggested prices
  form.querySelector('#btn-apply-all-suggested')?.addEventListener('click', () => {
    manuallyOverridden.clear();
    updateAllCalculations({ forceApplySuggested: true });
    CHANNEL_ORDER.forEach((k) => manuallyOverridden.add(k));
    showToast('Harga saran diterapkan ke semua channel.');
  });

  const variantsListEl = form.querySelector('#menu-variants-list');
  function renderVariantRows() {
    if (!variantsListEl) return;
    if (draftVariants.length === 0) {
      variantsListEl.innerHTML = `<p class="text-[12px] text-inkMuted">Belum ada varian. Klik <strong>Tambah Varian</strong> jika menu ini punya pilihan ukuran, level pedas, atau topping.</p>`;
      return;
    }
    variantsListEl.innerHTML = draftVariants
      .map(
        (v, idx) => `
          <div class="p-2.5 rounded-[10px] border border-borderDefault bg-surface grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div class="sm:col-span-5">
              <input
                type="text"
                data-var-name="${idx}"
                value="${escapeHtml(v.name)}"
                maxlength="40"
                placeholder="Nama varian (cth: Large / Extra Keju)"
                class="ls-input !min-h-[36px] text-[12.5px]"
              />
            </div>
            <div class="sm:col-span-3">
              <input
                type="number"
                min="0"
                step="500"
                data-var-price="${idx}"
                value="${v.extraPrice}"
                placeholder="+Harga (Rp)"
                title="Tambahan Harga Jual (Rp)"
                class="ls-input !min-h-[36px] text-[12.5px] tabular-nums"
              />
            </div>
            <div class="sm:col-span-3">
              <input
                type="number"
                min="0"
                step="100"
                data-var-hpp="${idx}"
                value="${v.extraHpp}"
                placeholder="+HPP (Rp)"
                title="Tambahan HPP Bahan (Rp)"
                class="ls-input !min-h-[36px] text-[12.5px] tabular-nums"
              />
            </div>
            <div class="sm:col-span-1 flex justify-end">
              <button
                type="button"
                data-var-del="${idx}"
                class="w-8 h-8 rounded-[8px] text-inkMuted hover:bg-dangerSoft hover:text-danger flex items-center justify-center"
                title="Hapus varian"
                aria-label="Hapus varian"
              >
                <i data-lucide="trash-2" class="w-3.5 h-3.5" aria-hidden="true"></i>
              </button>
            </div>
          </div>
        `
      )
      .join('');

    refreshIcons();

    variantsListEl.querySelectorAll('[data-var-name]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        draftVariants[Number(inp.dataset.varName)].name = e.target.value;
      });
    });
    variantsListEl.querySelectorAll('[data-var-price]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        draftVariants[Number(inp.dataset.varPrice)].extraPrice = Math.max(0, safeNum(e.target.value, 0));
      });
    });
    variantsListEl.querySelectorAll('[data-var-hpp]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        draftVariants[Number(inp.dataset.varHpp)].extraHpp = Math.max(0, safeNum(e.target.value, 0));
      });
    });
    variantsListEl.querySelectorAll('[data-var-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftVariants.splice(Number(btn.dataset.varDel), 1);
        renderVariantRows();
      });
    });
  }

  form.querySelector('#btn-add-menu-variant')?.addEventListener('click', () => {
    draftVariants.push({ id: generateId('var'), name: '', extraPrice: 0, extraHpp: 0 });
    renderVariantRows();
  });

  // Optional Real Product Photo Upload/Remove
  const photoInput = form.querySelector('#input-menu-photo');
  const photoPreviewWrap = form.querySelector('#menu-photo-preview-wrap');
  const photoPreviewImg = form.querySelector('#menu-photo-preview-img');
  const photoUploadLabel = form.querySelector('#menu-photo-upload-label');

  photoInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressMenuPhotoFile(file, { maxSize: 360, quality: 0.82 });
      draftPhotoDataUrl = compressed;
      if (photoPreviewImg) photoPreviewImg.src = compressed;
      photoPreviewWrap?.classList.remove('hidden');
      photoPreviewWrap?.classList.add('flex');
      if (photoUploadLabel) photoUploadLabel.textContent = 'Ganti Foto';
      showToast('Foto produk asli siap disimpan.');
    } catch (err) {
      showToast(err?.message || 'Gagal memproses foto produk.', 'danger');
    } finally {
      photoInput.value = '';
    }
  });

  form.querySelector('#btn-remove-menu-photo')?.addEventListener('click', () => {
    draftPhotoDataUrl = null;
    if (photoPreviewImg) photoPreviewImg.src = '';
    photoPreviewWrap?.classList.add('hidden');
    photoPreviewWrap?.classList.remove('flex');
    if (photoUploadLabel) photoUploadLabel.textContent = 'Upload Foto';
  });

  renderVariantRows();
  renderRecipeRows();
  form.querySelector('#menu-name')?.focus();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const category = String(fd.get('category') || '').trim() || 'Umum';
    const portions = Math.max(1, Math.round(safeNum(fd.get('portions'), 1)));
    const packagingCost = Math.max(0, safeNum(fd.get('packagingCost'), 0));
    const overheadCost = Math.max(0, safeNum(fd.get('overheadCost'), 0));
    const validItems = draftItems.filter((i) => i.refId && safeNum(i.qty, 0) > 0);
    const validVariants = draftVariants
      .map((v) => ({
        id: v.id || generateId('var'),
        name: String(v.name || '').trim(),
        extraPrice: Math.max(0, Math.round(safeNum(v.extraPrice, 0))),
        extraHpp: Math.max(0, Math.round(safeNum(v.extraHpp, 0))),
      }))
      .filter((v) => v.name.length > 0);

    if (!name) {
      showToast('Nama menu tidak boleh kosong.', 'warning');
      return;
    }
    if (validItems.length === 0) {
      showToast('Tambahkan minimal 1 bahan baku atau sub-resep dengan jumlah > 0.', 'warning');
      return;
    }

    const hppCalc = calculateMenuHpp(
      { items: validItems, portions, packagingCost, overheadCost },
      ingredientsMap,
      subRecipesMap
    );

    const payload = {
      id: initial.id,
      name,
      category,
      portions,
      items: validItems,
      variants: validVariants,
      photoDataUrl: draftPhotoDataUrl || null,
      packagingCost,
      overheadCost,
      hpp: hppCalc.hpp,
      prices: {
        offline: Math.max(0, safeNum(draftPrices.offline, 0)),
        gofood: Math.max(0, safeNum(draftPrices.gofood, 0)),
        grabfood: Math.max(0, safeNum(draftPrices.grabfood, 0)),
        shopeefood: Math.max(0, safeNum(draftPrices.shopeefood, 0)),
      },
      updatedAt: new Date().toISOString(),
    };

    try {
      await put('menus', payload);
      closeMenuModal('menu-form-modal');
      showToast(isEdit ? `Menu "${name}" berhasil diperbarui.` : `Menu "${name}" berhasil ditambahkan.`);
      await onSaved();
    } catch (err) {
      console.error('Failed saving menu:', err);
      showToast(err.message || 'Gagal menyimpan menu.', 'danger');
    }
  });
}

function openDeleteMenuModal(menu, { onDeleted }) {
  const modal = openMenuModal(
    'menu-delete-modal',
    `
      <div class="ls-card w-full max-w-md overflow-hidden">
        <div class="p-5 space-y-3">
          <h3 class="text-[16px] font-semibold text-ink">Hapus Menu?</h3>
          <p class="text-[13px] text-inkSecondary">
            Anda akan menghapus menu <strong>${escapeHtml(menu.name)}</strong> beserta resep dan konfigurasi harganya.
          </p>
          <div class="pt-3 flex items-center justify-end gap-2">
            <button type="button" data-cancel-menu-del class="ls-btn-secondary">Batal</button>
            <button type="button" data-confirm-menu-del class="ls-btn-danger-solid">Hapus Menu</button>
          </div>
        </div>
      </div>
    `
  );

  modal.querySelector('[data-cancel-menu-del]')?.addEventListener('click', () => closeMenuModal('menu-delete-modal'));
  modal.querySelector('[data-confirm-menu-del]')?.addEventListener('click', async () => {
    await deleteById('menus', menu.id);
    closeMenuModal('menu-delete-modal');
    showToast(`Menu "${menu.name}" dihapus.`, 'info');
    await onDeleted();
  });
}

/**
 * Render Tab 3: Menu & Harga Ojol.
 */
export async function renderMenuTab(container, { onMutated, onSwitchSubTab, onOpenUpgrade }) {
  const [settings, ingredients, subRecipes, menus] = await Promise.all([
    getSettings(),
    getAll('ingredients'),
    getAll('subRecipes'),
    getAll('menus'),
  ]);

  const sortedMenus = [...menus].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  const q = menuViewState.search.trim().toLowerCase();
  const filteredMenus = sortedMenus.filter(
    (m) => !q || m.name.toLowerCase().includes(q) || (m.category || '').toLowerCase().includes(q)
  );

  const hasMaterials = ingredients.length > 0 || subRecipes.length > 0;
  const activeChannel = menuViewState.selectedChannel;

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Toolbar: Search, Channel Toggle & Add Button -->
      <div class="ls-bento-tile p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div class="relative flex-1 max-w-xs">
            <i data-lucide="search" class="w-4 h-4 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true"></i>
            <input
              id="menu-search-input"
              type="search"
              value="${escapeHtml(menuViewState.search)}"
              placeholder="Cari nama menu..."
              class="ls-input !pl-9"
              aria-label="Cari menu"
            />
          </div>

          <div id="menu-channel-pills" class="ls-sliding-pills overflow-x-auto max-w-full" role="tablist" aria-label="Pilih channel harga jual">
            <span class="ls-sliding-pill-indicator" aria-hidden="true"></span>
            ${CHANNEL_ORDER.map(
              (key) => `
                <button
                  type="button"
                  role="tab"
                  data-menu-channel="${key}"
                  aria-selected="${activeChannel === key ? 'true' : 'false'}"
                  class="ls-sliding-pill-btn text-[12px] px-3 py-2 min-h-[38px] ${activeChannel === key ? 'is-active' : ''}"
                >
                  ${escapeHtml(getChannelLabel(key))}
                </button>
              `
            ).join('')}
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between lg:justify-end gap-2">
          ${
            sortedMenus.length > 0
              ? `
                <button
                  type="button"
                  id="btn-open-menu-catalog"
                  class="ls-btn-secondary shrink-0 text-[12.5px] px-3"
                  title="Buat katalog teks WA & poster gambar daftar menu (PNG)"
                >
                  <i data-lucide="layout-list" class="w-4 h-4 text-brand" aria-hidden="true"></i>
                  <span>Poster Menu (WA)</span>
                </button>
              `
              : ''
          }
          <button
            type="button"
            id="btn-add-menu"
            class="ls-btn-primary shrink-0"
            ${!hasMaterials ? 'disabled' : ''}
          >
            <i data-lucide="plus" class="w-4 h-4" aria-hidden="true"></i>
            <span>Tambah Menu</span>
          </button>
        </div>
      </div>

      ${
        !hasMaterials
          ? `
            <div class="ls-bento-tile p-8 text-center">
              <p class="text-[15px] font-semibold text-ink">Tambahkan Bahan Baku terlebih dahulu</p>
              <p class="text-[13px] text-inkSecondary mt-1 max-w-md mx-auto">
                Untuk menyusun resep menu dan menghitung harga jual Ojol yang aman, tambahkan minimal 1 bahan baku.
              </p>
              <button type="button" id="btn-go-bahan-from-menu" class="ls-btn-primary mt-4">Ke Tab Bahan Baku</button>
            </div>
          `
          : sortedMenus.length === 0
            ? `
              <div class="ls-bento-tile p-8 text-center">
                <p class="text-[15px] font-semibold text-ink">Belum ada resep menu</p>
                <p class="text-[13px] text-inkSecondary mt-1 max-w-md mx-auto">
                  Buat menu pertama Anda untuk melihat HPP per porsi dan simulasi harga jual GoFood, GrabFood, dan ShopeeFood.
                </p>
                <button type="button" id="btn-add-menu-empty" class="ls-btn-primary mt-4">
                  <i data-lucide="plus" class="w-4 h-4" aria-hidden="true"></i>
                  <span>Tambah Menu Pertama</span>
                </button>
              </div>
            `
            : filteredMenus.length === 0
              ? `
                <div class="ls-bento-tile p-8 text-center">
                  <p class="text-[14px] font-medium text-inkSecondary">Tidak ada menu yang cocok dengan pencarian Anda.</p>
                </div>
              `
              : `
                <div class="ls-bento-tile overflow-hidden">
                  <!-- Desktop Header Row -->
                  <div class="hidden md:grid md:grid-cols-12 gap-3 px-5 py-3 bg-subtle/70 border-b border-borderDefault text-[11px] font-semibold text-inkMuted uppercase tracking-wide">
                    <div class="col-span-3">Menu &amp; Kategori</div>
                    <div class="col-span-2 text-right">HPP / Porsi</div>
                    <div class="col-span-2 text-right">Harga ${escapeHtml(getChannelLabel(activeChannel))}</div>
                    <div class="col-span-2 text-right">Profit &amp; Margin</div>
                    <div class="col-span-3 text-right">Aksi</div>
                  </div>

                  <div class="divide-y divide-borderDefault">
                    ${filteredMenus
                      .map((menu) => {
                        const metrics = calculateMenuMargin(menu, activeChannel, settings);
                        const badge = getMarginBadgeMeta(metrics.status);
                        const itemCount = (menu.items || []).length;
                        const marginRatio =
                          metrics.marginPercent <= 0
                            ? 0.04
                            : Math.max(0.06, Math.min(1, metrics.marginPercent / 65));
                        const barColor =
                          metrics.status === 'sehat'
                            ? 'bg-brand'
                            : metrics.status === 'waspada'
                              ? 'bg-warn'
                              : 'bg-danger';
                        return `
                          <div class="px-4 lg:px-5 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center hover:bg-subtle/30 transition-colors">
                            <div class="md:col-span-3 flex items-center gap-3 min-w-0">
                              ${buildMenuThumbnailSvg(menu)}
                              <div class="min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                  <p class="text-[14px] font-semibold text-ink truncate">${escapeHtml(menu.name)}</p>
                                  <span class="ls-pill ls-pill-neutral">${escapeHtml(menu.category || 'Umum')}</span>
                                </div>
                                <p class="text-[12px] text-inkMuted tabular-nums mt-0.5">
                                  ${itemCount} komponen resep &bull; ${Math.max(1, safeNum(menu.portions, 1))} porsi/resep
                                </p>
                              </div>
                            </div>

                            <div class="md:col-span-2 flex md:block items-center justify-between md:text-right">
                              <span class="text-[12px] text-inkMuted md:hidden">HPP / Porsi</span>
                              <span class="text-[13px] font-medium text-ink tabular-nums">${formatRupiah(metrics.hpp)}</span>
                            </div>

                            <div class="md:col-span-2 flex md:flex-col items-center md:items-end justify-between">
                              <span class="text-[12px] text-inkMuted md:hidden">Harga ${escapeHtml(getChannelLabel(activeChannel))}</span>
                              <div class="text-right">
                                <span class="text-[14px] font-semibold text-ink tabular-nums block">${formatRupiah(metrics.price)}</span>
                                ${
                                  metrics.channelFee > 0
                                    ? `<span class="text-[11px] text-inkMuted tabular-nums">Pot. ${formatRupiah(metrics.channelFee)}</span>`
                                    : ''
                                }
                              </div>
                            </div>

                            <div class="md:col-span-2 flex md:flex-col items-center md:items-end justify-between gap-1.5">
                              <div class="flex items-center md:flex-col md:items-end gap-1.5">
                                <span class="text-[13px] font-semibold tabular-nums ${metrics.netProfit < 0 ? 'text-danger' : 'text-ink'}">
                                  ${formatRupiah(metrics.netProfit)}
                                </span>
                                <span class="${badge.pillClass} tabular-nums">
                                  ${badge.label} ${formatPercent(metrics.marginPercent)}
                                </span>
                              </div>
                              <div class="w-24 h-1.5 rounded-full bg-subtle overflow-hidden hidden sm:block" aria-hidden="true">
                                <div data-scale-bar="${marginRatio.toFixed(4)}" class="ls-bar-scale-fill h-full w-full rounded-full ${barColor}" style="transform: scaleX(0);"></div>
                              </div>
                            </div>

                            <div class="md:col-span-3 flex items-center justify-end gap-1.5 pt-2 md:pt-0 border-t md:border-t-0 border-borderDefault">
                              <button
                                type="button"
                                data-sop-menu="${escapeHtml(menu.id)}"
                                class="ls-btn-secondary !min-h-[38px] px-2.5 text-[12px]"
                                title="Cetak Kartu SOP Dapur (Tanpa HPP)"
                              >
                                <i data-lucide="printer" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                                <span class="hidden xl:inline">SOP</span>
                              </button>
                              <button
                                type="button"
                                data-edit-menu="${escapeHtml(menu.id)}"
                                class="ls-btn-secondary !min-h-[38px] px-2.5 text-[12px]"
                                title="Edit menu"
                              >
                                <i data-lucide="pencil" class="w-3.5 h-3.5" aria-hidden="true"></i>
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                data-del-menu="${escapeHtml(menu.id)}"
                                class="ls-btn-danger !min-h-[38px] px-2.5 text-[12px]"
                                aria-label="Hapus ${escapeHtml(menu.name)}"
                                title="Hapus menu"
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
  initSlidingPillGroup(container.querySelector('#menu-channel-pills'));
  animateScaleBars(container);

  // Channel toggle
  container.querySelectorAll('[data-menu-channel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      menuViewState.selectedChannel = btn.dataset.menuChannel;
      renderMenuTab(container, { onMutated, onSwitchSubTab, onOpenUpgrade });
    });
  });

  // Search
  const searchEl = container.querySelector('#menu-search-input');
  searchEl?.addEventListener('input', (e) => {
    menuViewState.search = e.target.value;
    const pos = e.target.selectionStart;
    renderMenuTab(container, { onMutated, onSwitchSubTab, onOpenUpgrade }).then(() => {
      const next = container.querySelector('#menu-search-input');
      if (next) {
        next.focus();
        if (typeof pos === 'number') next.setSelectionRange(pos, pos);
      }
    });
  });

  container.querySelector('#btn-go-bahan-from-menu')?.addEventListener('click', () => {
    if (onSwitchSubTab) onSwitchSubTab('bahan');
  });

  const handleAdd = () => {
    if (!canAddMore('menus', menus.length)) {
      if (onOpenUpgrade) {
        onOpenUpgrade(
          `Batas Mode Lite (maksimal ${getLiteLimitFor('menus')} Menu) tercapai. Upgrade ke LabaSaji Pro untuk menu & harga Ojol tanpa batas.`
        );
      }
      return;
    }
    openMenuFormModal(null, { ingredients, subRecipes, settings, onSaved: onMutated });
  };
  container.querySelector('#btn-add-menu')?.addEventListener('click', handleAdd);
  container.querySelector('#btn-add-menu-empty')?.addEventListener('click', handleAdd);
  container.querySelector('#btn-open-menu-catalog')?.addEventListener('click', () => {
    openMenuCatalogModal({ menus, settings });
  });

  container.querySelectorAll('[data-sop-menu]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!isPro()) {
        if (onOpenUpgrade) {
          onOpenUpgrade('Kartu SOP Dapur (Cetak Tanpa HPP) tersedia di LabaSaji Pro.');
        }
        return;
      }
      const menu = menus.find((m) => m.id === btn.dataset.sopMenu);
      if (menu) openSopDapurModal(menu, { ingredients, subRecipes, settings });
    });
  });

  container.querySelectorAll('[data-edit-menu]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const menu = menus.find((m) => m.id === btn.dataset.editMenu);
      if (menu) openMenuFormModal(menu, { ingredients, subRecipes, settings, onSaved: onMutated });
    });
  });

  container.querySelectorAll('[data-del-menu]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const menu = menus.find((m) => m.id === btn.dataset.delMenu);
      if (menu) openDeleteMenuModal(menu, { onDeleted: onMutated });
    });
  });
}
