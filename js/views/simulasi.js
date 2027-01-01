/**
 * LabaSaji Simulasi View Controller (Phase 4)
 * 4 Sub-Tab Segmented Pill:
 * 1. Simulator Promo & Diskon
 * 2. Kalkulator Paket Bundling
 * 3. Target Cuan & BEP Harian (syncs targetProfitDaily to Dashboard)
 * 4. Kalkulator Borongan / Katering
 * + Quick access to 2x2 Menu Engineering Matrix ("Andalan vs Beban").
 */

import { getAll, getSettings, put } from '../db.js';
import {
  simulatePromo,
  calculateStrikeThroughPrice,
  simulateBundling,
  calculateBepAndTarget,
} from '../simEngine.js';
import { renderSimBoronganTab } from './simBorongan.js';
import { openMenuMatrixModal } from './menuMatrix.js';
import { isPro } from '../license.js';
import { renderProFeatureLockCard } from './upgradeModal.js';
import { safeNum } from '../hppEngine.js';
import {
  escapeHtml,
  formatRupiah,
  formatNumber,
  formatPercent,
  getChannelLabel,
  getMarginBadgeMeta,
  calculateMenuMargin,
  copyTextToClipboard,
  showToast,
  refreshIcons,
  buildMenuThumbnailSvg,
} from '../utils.js';
import {
  initSlidingPillGroup,
  applyBentoStagger,
  animateScaleBars,
} from '../motionEngine.js';

let activeSimTab = 'promo';
const CHANNEL_ORDER = ['offline', 'gofood', 'grabfood', 'shopeefood'];

const promoState = {
  menuId: '',
  channelKey: 'gofood',
  promoType: 'percent', // 'percent' | 'rp' | 'bogo' | 'strikethrough'
  promoValue: 20,
  strikeDiscountPct: 30,
  targetProfitRp: 6000,
};

const bundlingState = {
  selectedIds: [],
  channelKey: 'offline',
  bundlePrice: 0,
  manualPrice: false,
};

const bepState = {
  customAvgProfit: '',
  customAvgPrice: '',
};

const expansionState = {
  planName: 'Tambah 1 Karyawan / Barista',
  extraMonthlyCost: 2200000,
  customAvgProfit: '',
  customAvgPrice: '',
};

export function setSimulasiSubTab(tab) {
  if (['promo', 'bundling', 'bep', 'borongan', 'ekspansi'].includes(tab)) {
    activeSimTab = tab;
  }
}

/**
 * Sub-Tab 1: Simulator Promo & Diskon (Cek Boncos)
 */
function renderPromoSubTab(container, { menus, settings }) {
  if (menus.length === 0) {
    container.innerHTML = `
      <div class="ls-bento-tile p-8 text-center">
        <p class="text-[15px] font-semibold text-ink">Belum ada menu untuk disimulasikan</p>
        <p class="text-[13px] text-inkSecondary mt-1">Tambahkan resep menu di tab Dapur &amp; HPP agar bisa menguji promo &amp; diskon.</p>
      </div>
    `;
    return;
  }

  const sortedMenus = [...menus].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  if (!promoState.menuId || !sortedMenus.some((m) => m.id === promoState.menuId)) {
    promoState.menuId = sortedMenus[0].id;
  }

  const menu = sortedMenus.find((m) => m.id === promoState.menuId);
  const sim = simulatePromo({
    menu,
    channelKey: promoState.channelKey,
    promoType: promoState.promoType,
    promoValue: promoState.promoValue,
    settings,
  });

  const isStrikeMode = promoState.promoType === 'strikethrough';
  const strikeSim = isStrikeMode
    ? calculateStrikeThroughPrice({
        menu,
        channelKey: promoState.channelKey,
        discountPercent: promoState.strikeDiscountPct,
        targetProfitRp: promoState.targetProfitRp,
        settings,
      })
    : null;

  const statusMeta = getMarginBadgeMeta(isStrikeMode ? strikeSim.status : sim.status);
  const sliderMax = promoState.promoType === 'percent' ? 80 : Math.max(1000, sim.normalPrice);
  const sliderVal = Math.min(sliderMax, Math.max(0, safeNum(promoState.promoValue, 0)));
  const activeMarginForBar = isStrikeMode ? strikeSim.marginPercent : sim.promoMargin;
  const activeStatusForBar = isStrikeMode ? strikeSim.status : sim.status;
  const initialBarRatio = activeMarginForBar <= 0 ? 0.04 : Math.max(0.06, Math.min(1, activeMarginForBar / 65));
  const initialBarColor = activeStatusForBar === 'sehat' ? 'bg-brand' : activeStatusForBar === 'waspada' ? 'bg-warn' : 'bg-danger';

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <!-- Left: Controls (Bento Split Panel) -->
      <section class="ls-bento-tile p-5 lg:col-span-5 space-y-4">
        <div>
          <h2 class="text-[15px] font-semibold text-ink">Uji Promo &amp; Generator Harga Coret Ojol</h2>
          <p class="text-[12px] text-inkMuted mt-0.5">Uji diskon sebelum tayang atau hitung harga coret agar promo Ojol tetap cuan.</p>
        </div>

        <div>
          <label for="sim-promo-menu" class="block text-[12px] font-medium text-inkSecondary mb-1">Pilih Menu</label>
          <select id="sim-promo-menu" class="ls-input">
            ${sortedMenus
              .map((m) => `<option value="${escapeHtml(m.id)}" ${m.id === menu.id ? 'selected' : ''}>${escapeHtml(m.name)} (HPP ${formatRupiah(m.hpp)})</option>`)
              .join('')}
          </select>
        </div>

        <div>
          <label class="block text-[12px] font-medium text-inkSecondary mb-1.5">Channel Penjualan</label>
          <div id="sim-promo-ch-pills" class="ls-sliding-pills w-full overflow-x-auto" role="tablist" aria-label="Pilih Channel Simulasi Promo">
            <span class="ls-sliding-pill-indicator" aria-hidden="true"></span>
            ${CHANNEL_ORDER.map(
              (key) => `
                <button
                  type="button"
                  role="tab"
                  data-promo-ch="${key}"
                  aria-selected="${promoState.channelKey === key ? 'true' : 'false'}"
                  class="ls-sliding-pill-btn flex-1 text-[12px] px-2.5 py-2 min-h-[38px] ${promoState.channelKey === key ? 'is-active' : ''}"
                >
                  ${escapeHtml(getChannelLabel(key))}
                </button>
              `
            ).join('')}
          </div>
        </div>

        <div>
          <label class="block text-[12px] font-medium text-inkSecondary mb-1.5">Skema Promo</label>
          <div class="grid grid-cols-2 gap-1.5">
            ${[
              { id: 'percent', label: 'Diskon %' },
              { id: 'rp', label: 'Potongan Rp' },
              { id: 'bogo', label: 'Buy 1 Get 1' },
              { id: 'strikethrough', label: 'Harga Coret Ojol' },
            ]
              .map(
                (t) => `
                  <button
                    type="button"
                    data-promo-type="${t.id}"
                    class="px-2.5 py-2.5 min-h-[42px] rounded-[12px] border text-[12px] font-medium transition-colors ${
                      promoState.promoType === t.id
                        ? 'border-brand bg-brandSoft text-brand font-semibold'
                        : 'border-borderDefault bg-surface text-inkSecondary hover:bg-subtle'
                    }"
                  >
                    ${t.label}
                  </button>
                `
              )
              .join('')}
          </div>
        </div>

        ${
          isStrikeMode
            ? `
              <div class="space-y-3 pt-1">
                <div class="space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <label for="sim-strike-pct" class="text-[12px] font-medium text-inkSecondary">Badge Diskon yang Dipasang (%)</label>
                    <span id="sim-strike-pct-lbl" class="text-[12px] font-semibold text-brand tabular-nums">${promoState.strikeDiscountPct}%</span>
                  </div>
                  <input
                    id="sim-strike-slider"
                    type="range"
                    min="5"
                    max="70"
                    step="5"
                    value="${promoState.strikeDiscountPct}"
                    class="w-full accent-brand cursor-pointer h-2 rounded-lg bg-subtle"
                    aria-label="Geser persentase diskon coret"
                  />
                  <input
                    id="sim-strike-pct"
                    type="number"
                    min="5"
                    max="75"
                    step="5"
                    value="${promoState.strikeDiscountPct}"
                    class="ls-input tabular-nums"
                  />
                </div>

                <div class="space-y-1.5">
                  <label for="sim-strike-profit" class="block text-[12px] font-medium text-inkSecondary">Target Profit Bersih Anda (Rp / porsi)</label>
                  <input
                    id="sim-strike-profit"
                    type="number"
                    min="0"
                    step="500"
                    value="${promoState.targetProfitRp}"
                    class="ls-input tabular-nums font-semibold"
                  />
                  <div class="flex flex-wrap gap-1.5 pt-0.5">
                    ${[5000, 8000, 10000, 12000]
                      .map(
                        (v) => `
                          <button type="button" data-strike-preset-profit="${v}" class="px-2.5 py-1 rounded-full text-[11px] font-medium border border-borderDefault bg-subtle/60 hover:bg-brandSoft hover:text-brand hover:border-brand transition-colors tabular-nums">
                            ${formatRupiah(v)}
                          </button>
                        `
                      )
                      .join('')}
                  </div>
                </div>
              </div>
            `
            : promoState.promoType !== 'bogo'
              ? `
                <div class="space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <label for="sim-promo-val" class="text-[12px] font-medium text-inkSecondary">
                      ${promoState.promoType === 'percent' ? 'Besar Diskon (%)' : 'Nominal Potongan (Rp)'}
                    </label>
                    <span id="sim-promo-slider-label" class="text-[12px] font-semibold text-brand tabular-nums">
                      ${promoState.promoType === 'percent' ? `${sliderVal}%` : formatRupiah(sliderVal)}
                    </span>
                  </div>
                  <input
                    id="sim-promo-slider"
                    type="range"
                    min="0"
                    max="${sliderMax}"
                    step="${promoState.promoType === 'percent' ? 1 : 500}"
                    value="${sliderVal}"
                    class="w-full accent-brand cursor-pointer h-2 rounded-lg bg-subtle"
                    aria-label="Geser nilai promo"
                  />
                  <input
                    id="sim-promo-val"
                    type="number"
                    min="0"
                    max="${promoState.promoType === 'percent' ? 100 : sim.normalPrice}"
                    step="${promoState.promoType === 'percent' ? 5 : 500}"
                    value="${promoState.promoValue}"
                    class="ls-input tabular-nums"
                  />
                </div>
              `
              : `
                <div class="p-3 rounded-[12px] bg-subtle border border-borderDefault text-[12px] text-inkSecondary">
                  <strong>Skema Buy 1 Get 1:</strong> Pelanggan membayar 1 porsi (${formatRupiah(sim.normalPrice)}) dan menerima 2 porsi (2&times; HPP = <strong class="tabular-nums">${formatRupiah(sim.effectiveHpp)}</strong>).
                </div>
              `
        }
      </section>

      <!-- Right: Live Comparison Result (Bento Split Panel, Zero-CLS) -->
      <section class="ls-bento-tile p-5 lg:col-span-7 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-borderDefault">
          <div class="flex items-center gap-3 min-w-0">
            ${buildMenuThumbnailSvg(menu)}
            <div class="min-w-0">
              <p class="text-[12px] font-medium text-inkMuted">
                ${isStrikeMode ? `Rekomendasi Harga Coret (${escapeHtml(getChannelLabel(promoState.channelKey))})` : `Hasil Simulasi Promo (${escapeHtml(getChannelLabel(promoState.channelKey))})`}
              </p>
              <h3 class="text-[17px] font-semibold text-ink mt-0.5 truncate">${escapeHtml(menu.name)}</h3>
            </div>
          </div>
          <span id="sim-res-badge" class="${statusMeta.pillClass} !text-[12px] !px-3 !py-1 tabular-nums ls-kinetic-val">
            Status: ${isStrikeMode ? strikeSim.statusLabel : sim.statusLabel} (${formatPercent(activeMarginForBar)})
          </span>
        </div>

        <!-- Live Margin Bar -->
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-[11px] text-inkMuted">
            <span>Indikator Kesehatan Margin ${isStrikeMode ? 'Setelah Diskon Coret' : 'Promo'}</span>
            <span id="sim-res-margin-txt" class="font-semibold text-ink tabular-nums">${formatPercent(activeMarginForBar)}</span>
          </div>
          <div class="h-2 w-full rounded-full bg-subtle overflow-hidden" aria-hidden="true">
            <div id="sim-res-bar" data-scale-bar="${initialBarRatio.toFixed(4)}" class="ls-bar-scale-fill h-full w-full rounded-full ${initialBarColor}" style="transform: scaleX(0);"></div>
          </div>
        </div>

        ${
          isStrikeMode
            ? `
              <!-- Harga Coret Anti-Boncos Highlight Box -->
              <div class="p-4 rounded-[16px] bg-brandSoft/55 border border-[#A7F3D0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p class="text-[11px] font-semibold uppercase tracking-wide text-brand">Pasang Harga Etalase (Harga Coret) di ${escapeHtml(getChannelLabel(promoState.channelKey))}</p>
                  <div class="flex items-baseline gap-2.5 mt-1 flex-wrap">
                    <span id="sim-strike-display" class="text-[28px] font-bold text-ink tracking-tight tabular-nums">${formatRupiah(strikeSim.displayPrice)}</span>
                    <span id="sim-strike-badge-off" class="ls-pill ls-pill-boncos tabular-nums">Diskon ${strikeSim.discountPercent}%</span>
                  </div>
                  <p class="text-[12px] text-inkSecondary mt-1 tabular-nums">
                    Pembeli melihat <span class="line-through text-inkMuted" id="sim-strike-old-preview">${formatRupiah(strikeSim.displayPrice)}</span> &rarr; bayar <strong class="text-brand" id="sim-strike-final-preview">${formatRupiah(strikeSim.finalCustomerPrice)}</strong>
                  </p>
                </div>
                <button type="button" id="btn-copy-strike-summary" class="ls-btn-secondary !min-h-[38px] text-[12px] px-3 shrink-0 self-start sm:self-center">
                  <i data-lucide="copy" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                  <span>Salin Hitungan</span>
                </button>
              </div>

              <div class="p-4 rounded-[14px] bg-subtle/60 border border-borderDefault space-y-2 text-[13px] tabular-nums">
                <div class="flex justify-between">
                  <span class="text-inkSecondary">Harga Etalase (Sebelum Diskon)</span>
                  <strong id="sim-strike-row-display" class="text-ink">${formatRupiah(strikeSim.displayPrice)}</strong>
                </div>
                <div class="flex justify-between">
                  <span class="text-inkSecondary">Potongan Promo ke Pembeli (<span id="sim-strike-row-pct">${strikeSim.discountPercent}</span>%)</span>
                  <span id="sim-strike-row-disc" class="text-warn font-medium">-${formatRupiah(strikeSim.discountRp)}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-inkSecondary">Harga Bayar Pembeli</span>
                  <strong id="sim-strike-row-final" class="text-ink">${formatRupiah(strikeSim.finalCustomerPrice)}</strong>
                </div>
                <div class="flex justify-between">
                  <span class="text-inkSecondary">Potongan Komisi ${escapeHtml(getChannelLabel(promoState.channelKey))}</span>
                  <span id="sim-strike-row-fee" class="text-danger">-${formatRupiah(strikeSim.channelFee)}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-inkSecondary">HPP / Porsi</span>
                  <span class="text-ink">-${formatRupiah(strikeSim.hpp)}</span>
                </div>
                <div class="pt-2 border-t border-borderDefault flex justify-between text-[15px]">
                  <span class="font-semibold text-ink">Profit Bersih Riil Anda</span>
                  <strong id="sim-strike-row-profit" class="text-brand">${formatRupiah(strikeSim.netProfit)} (${formatPercent(strikeSim.marginPercent)})</strong>
                </div>
              </div>
            `
            : `
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="p-4 rounded-[14px] bg-subtle/60 border border-borderDefault space-y-2 tabular-nums">
                  <p class="text-[11px] font-semibold uppercase tracking-wide text-inkMuted">Kondisi Normal</p>
                  <div class="flex justify-between text-[13px]">
                    <span class="text-inkSecondary">Harga Jual</span>
                    <strong class="text-ink">${formatRupiah(sim.normalPrice)}</strong>
                  </div>
                  <div class="flex justify-between text-[13px]">
                    <span class="text-inkSecondary">HPP / Porsi</span>
                    <span class="text-ink">${formatRupiah(menu.hpp)}</span>
                  </div>
                  <div class="flex justify-between text-[13px]">
                    <span class="text-inkSecondary">Potongan Aplikasi</span>
                    <span class="text-danger">-${formatRupiah(sim.normalChannelFee)}</span>
                  </div>
                  <div class="pt-2 border-t border-borderDefault flex justify-between text-[14px]">
                    <span class="font-semibold text-inkSecondary">Profit Normal</span>
                    <strong class="text-brand">${formatRupiah(sim.normalProfit)} (${formatPercent(sim.normalMargin)})</strong>
                  </div>
                </div>

                <div id="sim-res-promo-card" class="p-4 rounded-[14px] border space-y-2 tabular-nums transition-colors duration-200 ${
                  sim.status === 'boncos'
                    ? 'bg-dangerSoft/60 border-[#FECDD3]'
                    : sim.status === 'waspada'
                      ? 'bg-warnSoft/60 border-[#FDE68A]'
                      : 'bg-brandSoft/50 border-[#A7F3D0]'
                }">
                  <p class="text-[11px] font-semibold uppercase tracking-wide text-inkSecondary">Setelah Promo</p>
                  <div class="flex justify-between text-[13px]">
                    <span class="text-inkSecondary">Harga Promo</span>
                    <strong id="sim-res-price" class="text-ink ls-kinetic-val">${formatRupiah(sim.promoPrice)}</strong>
                  </div>
                  <div class="flex justify-between text-[13px]">
                    <span class="text-inkSecondary">HPP Ditanggung</span>
                    <span id="sim-res-hpp" class="text-ink">${formatRupiah(sim.effectiveHpp)}</span>
                  </div>
                  <div class="flex justify-between text-[13px]">
                    <span class="text-inkSecondary">Potongan Aplikasi</span>
                    <span id="sim-res-fee" class="text-danger ls-kinetic-val">-${formatRupiah(sim.promoChannelFee)}</span>
                  </div>
                  <div class="pt-2 border-t border-borderDefault flex justify-between text-[14px]">
                    <span class="font-semibold text-inkSecondary">Profit Promo</span>
                    <strong id="sim-res-profit" class="ls-kinetic-val ${sim.promoProfit < 0 ? 'text-danger' : sim.status === 'sehat' ? 'text-brand' : 'text-warn'}">
                      ${formatRupiah(sim.promoProfit)} (${formatPercent(sim.promoMargin)})
                    </strong>
                  </div>
                </div>
              </div>

              <p id="sim-res-verdict" class="text-[12px] text-inkSecondary leading-relaxed min-h-[36px]">
                ${
                  sim.promoProfit < 0
                    ? `<strong class="text-danger">Awas Boncos!</strong> Setiap transaksi promo ini Anda nombok <strong class="tabular-nums">${formatRupiah(Math.abs(sim.promoProfit))}</strong>. Turunkan persentase diskon atau pakai skema <strong>Harga Coret Ojol</strong>.`
                    : sim.status === 'boncos'
                      ? `<strong class="text-danger">Awas Boncos (${formatPercent(sim.promoMargin)})!</strong> Profit tinggal <strong class="tabular-nums">${formatRupiah(sim.promoProfit)}</strong>/transaksi (margin &lt; 20%). Turunkan diskon atau pakai skema <strong>Harga Coret Ojol</strong>.`
                      : sim.status === 'waspada'
                        ? `<strong class="text-warn">Margin Tipis (${formatPercent(sim.promoMargin)}).</strong> Promo masih untung ${formatRupiah(sim.promoProfit)}, tapi pastikan volume penjualan naik atau batasi kuota harian.`
                        : `<strong class="text-brand">Promo Aman!</strong> Margin tetap sehat di ${formatPercent(sim.promoMargin)} dengan profit bersih ${formatRupiah(sim.promoProfit)} per transaksi.`
                }
              </p>
            `
        }
        <p class="text-[11px] text-inkMuted leading-relaxed pt-2 border-t border-borderDefault">
          Tarif bawaan adalah estimasi awal dan dapat berbeda sesuai kontrak merchant, PPN, atau program promo masing-masing platform. Sesuaikan di Pengaturan agar hitungan akurat.
        </p>
      </section>
    </div>
  `;

  refreshIcons();
  initSlidingPillGroup(container.querySelector('#sim-promo-ch-pills'));
  animateScaleBars(container);

  const rerender = () => renderPromoSubTab(container, { menus, settings });

  // Zero-CLS kinetic in-place updater for Strike-Through Mode
  function updateStrikeInPlace() {
    const res = calculateStrikeThroughPrice({
      menu,
      channelKey: promoState.channelKey,
      discountPercent: promoState.strikeDiscountPct,
      targetProfitRp: promoState.targetProfitRp,
      settings,
    });
    const meta = getMarginBadgeMeta(res.status);
    const setTxt = (sel, txt) => {
      const el = container.querySelector(sel);
      if (el) el.textContent = txt;
    };
    setTxt('#sim-strike-pct-lbl', `${res.discountPercent}%`);
    setTxt('#sim-strike-display', formatRupiah(res.displayPrice));
    setTxt('#sim-strike-badge-off', `Diskon ${res.discountPercent}%`);
    setTxt('#sim-strike-old-preview', formatRupiah(res.displayPrice));
    setTxt('#sim-strike-final-preview', formatRupiah(res.finalCustomerPrice));
    setTxt('#sim-strike-row-display', formatRupiah(res.displayPrice));
    setTxt('#sim-strike-row-pct', String(res.discountPercent));
    setTxt('#sim-strike-row-disc', `-${formatRupiah(res.discountRp)}`);
    setTxt('#sim-strike-row-final', formatRupiah(res.finalCustomerPrice));
    setTxt('#sim-strike-row-fee', `-${formatRupiah(res.channelFee)}`);
    setTxt('#sim-strike-row-profit', `${formatRupiah(res.netProfit)} (${formatPercent(res.marginPercent)})`);
    setTxt('#sim-res-margin-txt', formatPercent(res.marginPercent));

    const badgeEl = container.querySelector('#sim-res-badge');
    if (badgeEl) {
      badgeEl.className = `${meta.pillClass} !text-[12px] !px-3 !py-1 tabular-nums ls-kinetic-val`;
      badgeEl.textContent = `Status: ${res.statusLabel} (${formatPercent(res.marginPercent)})`;
    }
    const barEl = container.querySelector('#sim-res-bar');
    if (barEl) {
      const ratio = res.marginPercent <= 0 ? 0.04 : Math.max(0.06, Math.min(1, res.marginPercent / 65));
      const barClr = res.status === 'sehat' ? 'bg-brand' : res.status === 'waspada' ? 'bg-warn' : 'bg-danger';
      barEl.className = `ls-bar-scale-fill h-full w-full rounded-full ${barClr}`;
      barEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }
  }

  // Zero-CLS kinetic in-place updater while sliding or typing
  function updatePromoResultsInPlace(nextVal) {
    promoState.promoValue = Math.max(0, safeNum(nextVal, 0));
    const latest = simulatePromo({
      menu,
      channelKey: promoState.channelKey,
      promoType: promoState.promoType,
      promoValue: promoState.promoValue,
      settings,
    });
    const meta = getMarginBadgeMeta(latest.status);

    const lblEl = container.querySelector('#sim-promo-slider-label');
    if (lblEl) {
      lblEl.textContent =
        promoState.promoType === 'percent' ? `${promoState.promoValue}%` : formatRupiah(promoState.promoValue);
    }

    const badgeEl = container.querySelector('#sim-res-badge');
    if (badgeEl) {
      badgeEl.className = `${meta.pillClass} !text-[12px] !px-3 !py-1 tabular-nums ls-kinetic-val`;
      badgeEl.textContent = `Status: ${latest.statusLabel} (${formatPercent(latest.promoMargin)})`;
    }

    const marginTxtEl = container.querySelector('#sim-res-margin-txt');
    if (marginTxtEl) marginTxtEl.textContent = formatPercent(latest.promoMargin);

    const barEl = container.querySelector('#sim-res-bar');
    if (barEl) {
      const ratio = latest.promoMargin <= 0 ? 0.04 : Math.max(0.06, Math.min(1, latest.promoMargin / 65));
      const barClr = latest.status === 'sehat' ? 'bg-brand' : latest.status === 'waspada' ? 'bg-warn' : 'bg-danger';
      barEl.className = `ls-bar-scale-fill h-full w-full rounded-full ${barClr}`;
      barEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    const cardEl = container.querySelector('#sim-res-promo-card');
    if (cardEl) {
      cardEl.className = `p-4 rounded-[14px] border space-y-2 tabular-nums transition-colors duration-200 ${
        latest.status === 'boncos'
          ? 'bg-dangerSoft/60 border-[#FECDD3]'
          : latest.status === 'waspada'
            ? 'bg-warnSoft/60 border-[#FDE68A]'
            : 'bg-brandSoft/50 border-[#A7F3D0]'
      }`;
    }

    const priceEl = container.querySelector('#sim-res-price');
    if (priceEl) priceEl.textContent = formatRupiah(latest.promoPrice);
    const feeEl = container.querySelector('#sim-res-fee');
    if (feeEl) feeEl.textContent = `-${formatRupiah(latest.promoChannelFee)}`;
    const profEl = container.querySelector('#sim-res-profit');
    if (profEl) {
      profEl.className = `ls-kinetic-val ${latest.promoProfit < 0 ? 'text-danger' : latest.status === 'sehat' ? 'text-brand' : 'text-warn'}`;
      profEl.textContent = `${formatRupiah(latest.promoProfit)} (${formatPercent(latest.promoMargin)})`;
    }

    const verdictEl = container.querySelector('#sim-res-verdict');
    if (verdictEl) {
      verdictEl.innerHTML =
        latest.promoProfit < 0
          ? `<strong class="text-danger">Awas Boncos!</strong> Setiap transaksi promo ini Anda nombok <strong class="tabular-nums">${formatRupiah(Math.abs(latest.promoProfit))}</strong>. Turunkan persentase diskon atau pakai skema <strong>Harga Coret Ojol</strong>.`
          : latest.status === 'boncos'
            ? `<strong class="text-danger">Awas Boncos (${formatPercent(latest.promoMargin)})!</strong> Profit tinggal <strong class="tabular-nums">${formatRupiah(latest.promoProfit)}</strong>/transaksi (margin &lt; 20%). Turunkan diskon atau pakai skema <strong>Harga Coret Ojol</strong>.`
            : latest.status === 'waspada'
              ? `<strong class="text-warn">Margin Tipis (${formatPercent(latest.promoMargin)}).</strong> Promo masih untung ${formatRupiah(latest.promoProfit)}, tapi pastikan volume penjualan naik atau batasi kuota harian.`
              : `<strong class="text-brand">Promo Aman!</strong> Margin tetap sehat di ${formatPercent(latest.promoMargin)} dengan profit bersih ${formatRupiah(latest.promoProfit)} per transaksi.`;
    }
  }

  container.querySelector('#sim-promo-menu')?.addEventListener('change', (e) => {
    promoState.menuId = e.target.value;
    rerender();
  });

  container.querySelectorAll('[data-promo-ch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      promoState.channelKey = btn.dataset.promoCh;
      rerender();
    });
  });

  container.querySelectorAll('[data-promo-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      promoState.promoType = btn.dataset.promoType;
      if (promoState.promoType === 'percent' && promoState.promoValue > 100) promoState.promoValue = 20;
      if (promoState.promoType === 'rp' && promoState.promoValue <= 100) promoState.promoValue = 3000;
      rerender();
    });
  });

  const sliderEl = container.querySelector('#sim-promo-slider');
  const numInputEl = container.querySelector('#sim-promo-val');

  sliderEl?.addEventListener('input', (e) => {
    const val = safeNum(e.target.value, 0);
    if (numInputEl) numInputEl.value = val;
    updatePromoResultsInPlace(val);
  });

  numInputEl?.addEventListener('input', (e) => {
    const val = Math.max(0, safeNum(e.target.value, 0));
    if (sliderEl) sliderEl.value = Math.min(sliderMax, val);
    updatePromoResultsInPlace(val);
  });

  // Strike-through mode bindings
  const strikeSlider = container.querySelector('#sim-strike-slider');
  const strikePctInput = container.querySelector('#sim-strike-pct');
  const strikeProfitInput = container.querySelector('#sim-strike-profit');

  strikeSlider?.addEventListener('input', (e) => {
    promoState.strikeDiscountPct = Math.min(75, Math.max(5, safeNum(e.target.value, 30)));
    if (strikePctInput) strikePctInput.value = promoState.strikeDiscountPct;
    updateStrikeInPlace();
  });

  strikePctInput?.addEventListener('input', (e) => {
    promoState.strikeDiscountPct = Math.min(75, Math.max(5, safeNum(e.target.value, 30)));
    if (strikeSlider) strikeSlider.value = Math.min(70, promoState.strikeDiscountPct);
    updateStrikeInPlace();
  });

  strikeProfitInput?.addEventListener('input', (e) => {
    promoState.targetProfitRp = Math.max(0, safeNum(e.target.value, 0));
    updateStrikeInPlace();
  });

  container.querySelectorAll('[data-strike-preset-profit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      promoState.targetProfitRp = safeNum(btn.dataset.strikePresetProfit, 6000);
      if (strikeProfitInput) strikeProfitInput.value = promoState.targetProfitRp;
      updateStrikeInPlace();
    });
  });

  container.querySelector('#btn-copy-strike-summary')?.addEventListener('click', async () => {
    const res = calculateStrikeThroughPrice({
      menu,
      channelKey: promoState.channelKey,
      discountPercent: promoState.strikeDiscountPct,
      targetProfitRp: promoState.targetProfitRp,
      settings,
    });
    const txt = [
      `*Harga Coret Anti-Boncos — ${menu.name}*`,
      `Channel: ${getChannelLabel(promoState.channelKey)}`,
      `Pasang Harga Etalase: ${formatRupiah(res.displayPrice)}`,
      `Badge Diskon: ${res.discountPercent}% (-${formatRupiah(res.discountRp)})`,
      `Pembeli Bayar: ${formatRupiah(res.finalCustomerPrice)}`,
      `Potongan Aplikasi: -${formatRupiah(res.channelFee)}`,
      `HPP/Porsi: -${formatRupiah(res.hpp)}`,
      `*Profit Bersih Riil: ${formatRupiah(res.netProfit)} (${formatPercent(res.marginPercent)})*`,
    ].join('\n');
    try {
      await copyTextToClipboard(txt);
      showToast('Ringkasan Harga Coret disalin ke clipboard.');
    } catch {
      showToast('Gagal menyalin ringkasan.', 'warning');
    }
  });
}

/**
 * Sub-Tab 2: Kalkulator Paket Bundling (2-4 Menu)
 */
function renderBundlingSubTab(container, { menus, settings }) {
  if (menus.length < 2) {
    container.innerHTML = `
      <div class="ls-bento-tile p-8 text-center">
        <p class="text-[15px] font-semibold text-ink">Butuh minimal 2 menu untuk paket bundling</p>
        <p class="text-[13px] text-inkSecondary mt-1">Tambahkan minimal 2 resep menu di tab Dapur &amp; HPP terlebih dahulu.</p>
      </div>
    `;
    return;
  }

  const sortedMenus = [...menus].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  bundlingState.selectedIds = bundlingState.selectedIds.filter((id) => sortedMenus.some((m) => m.id === id));
  if (bundlingState.selectedIds.length < 2) {
    bundlingState.selectedIds = sortedMenus.slice(0, 2).map((m) => m.id);
    bundlingState.manualPrice = false;
  }

  const selectedMenus = bundlingState.selectedIds
    .map((id) => sortedMenus.find((m) => m.id === id))
    .filter(Boolean);

  const normalSum = selectedMenus.reduce(
    (s, m) => s + safeNum(m.prices?.[bundlingState.channelKey], safeNum(m.prices?.offline, 0)),
    0
  );
  if (!bundlingState.manualPrice || bundlingState.bundlePrice <= 0) {
    bundlingState.bundlePrice = Math.max(0, Math.round((normalSum * 0.9) / 500) * 500);
  }

  const sim = simulateBundling({
    selectedMenus,
    channelKey: bundlingState.channelKey,
    bundlePrice: bundlingState.bundlePrice,
    settings,
  });
  const badge = getMarginBadgeMeta(sim.status);

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <!-- Left: Menu Selection (2-4 menus) -->
      <section class="ls-bento-tile p-5 lg:col-span-6 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-[15px] font-semibold text-ink">Pilih 2–4 Menu Paket Bundling</h2>
            <p class="text-[12px] text-inkMuted mt-0.5">Gabungkan menu laris + menu margin tinggi agar nilai transaksi naik.</p>
          </div>
          <span class="ls-pill ls-pill-neutral tabular-nums">${selectedMenus.length}/4 dipilih</span>
        </div>

        <div class="divide-y divide-borderDefault border border-borderDefault rounded-[12px] overflow-hidden">
          ${sortedMenus
            .map((m) => {
              const checked = bundlingState.selectedIds.includes(m.id);
              const disabled = !checked && bundlingState.selectedIds.length >= 4;
              const price = safeNum(m.prices?.[bundlingState.channelKey], safeNum(m.prices?.offline, 0));
              return `
                <label class="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer ${checked ? 'bg-brandSoft/40' : 'bg-surface hover:bg-subtle/40'} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <input type="checkbox" data-bundle-chk="${escapeHtml(m.id)}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''} class="w-4 h-4 accent-brand shrink-0" />
                    ${buildMenuThumbnailSvg(m, { sizeClass: 'w-8 h-8' })}
                    <div class="min-w-0">
                      <p class="text-[13px] font-semibold text-ink truncate">${escapeHtml(m.name)}</p>
                      <p class="text-[11px] text-inkMuted tabular-nums">HPP ${formatRupiah(m.hpp)}</p>
                    </div>
                  </div>
                  <span class="text-[13px] font-medium text-ink tabular-nums shrink-0">${formatRupiah(price)}</span>
                </label>
              `;
            })
            .join('')}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="bundle-channel" class="block text-[12px] font-medium text-inkSecondary mb-1">Channel Penjualan</label>
            <select id="bundle-channel" class="ls-input">
              ${CHANNEL_ORDER.map(
                (k) => `<option value="${k}" ${bundlingState.channelKey === k ? 'selected' : ''}>${escapeHtml(getChannelLabel(k))}</option>`
              ).join('')}
            </select>
          </div>
          <div>
            <label for="bundle-price" class="block text-[12px] font-medium text-inkSecondary mb-1">Harga Paket Diinginkan (Rp)</label>
            <input id="bundle-price" type="number" min="0" step="500" value="${bundlingState.bundlePrice}" class="ls-input tabular-nums font-semibold" />
          </div>
        </div>
      </section>

      <!-- Right: Bundling Simulation Result -->
      <section class="ls-bento-tile p-5 lg:col-span-6 space-y-4">
        <div class="flex items-center justify-between gap-2 pb-3 border-b border-borderDefault">
          <div>
            <p class="text-[12px] text-inkMuted">Analisis Profit Paket (${escapeHtml(getChannelLabel(bundlingState.channelKey))})</p>
            <h3 class="text-[16px] font-semibold text-ink mt-0.5">${selectedMenus.length} Menu Digabung</h3>
          </div>
          <span class="${badge.pillClass} !text-[12px] !px-3 !py-1 tabular-nums">${sim.statusLabel} ${formatPercent(sim.marginPercent)}</span>
        </div>

        <div class="space-y-2.5 text-[13px] tabular-nums">
          <div class="flex justify-between">
            <span class="text-inkSecondary">Total HPP Gabungan</span>
            <strong class="text-ink">${formatRupiah(sim.totalHpp)}</strong>
          </div>
          <div class="flex justify-between">
            <span class="text-inkSecondary">Harga Normal Gabungan</span>
            <span class="text-inkMuted line-through">${formatRupiah(sim.normalTotalPrice)}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-inkSecondary">Hemat Pembeli</span>
            <span class="text-info font-medium">${formatRupiah(sim.customerSavingsRp)} (${formatPercent(sim.customerSavingsPct)})</span>
          </div>
          <div class="flex justify-between">
            <span class="text-inkSecondary">Potongan ${escapeHtml(getChannelLabel(bundlingState.channelKey))}</span>
            <span class="text-danger">-${formatRupiah(sim.channelFee)}</span>
          </div>
          <div class="pt-2.5 border-t border-borderDefault flex justify-between text-[15px]">
            <span class="font-semibold text-ink">Profit Bersih Paket</span>
            <strong class="${sim.netProfit < 0 ? 'text-danger' : 'text-brand'}">${formatRupiah(sim.netProfit)}</strong>
          </div>
        </div>

        <div class="p-3.5 rounded-[14px] bg-subtle border border-borderDefault flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="text-[12px] tabular-nums">
            <span class="text-inkMuted block">Saran Harga Paket Minimum (Margin &ge; 25%)</span>
            <strong class="text-[16px] text-ink">${formatRupiah(sim.minSafeBundlePrice)}</strong>
          </div>
          <button type="button" id="btn-apply-min-bundle" class="ls-btn-secondary !min-h-[38px] text-[12px] px-3 shrink-0">
            Pakai Harga Minimum
          </button>
        </div>
        <p class="text-[11px] text-inkMuted leading-relaxed">
          Tarif bawaan adalah estimasi awal dan dapat berbeda sesuai kontrak merchant, PPN, atau program promo masing-masing platform. Sesuaikan di Pengaturan agar hitungan akurat.
        </p>
      </section>
    </div>
  `;

  const rerender = () => renderBundlingSubTab(container, { menus, settings });

  container.querySelectorAll('[data-bundle-chk]').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      const id = chk.dataset.bundleChk;
      if (e.target.checked) {
        if (bundlingState.selectedIds.length < 4 && !bundlingState.selectedIds.includes(id)) {
          bundlingState.selectedIds.push(id);
        }
      } else {
        if (bundlingState.selectedIds.length <= 2) {
          showToast('Pilih minimal 2 menu untuk paket bundling.', 'warning');
          e.target.checked = true;
          return;
        }
        bundlingState.selectedIds = bundlingState.selectedIds.filter((x) => x !== id);
      }
      bundlingState.manualPrice = false;
      rerender();
    });
  });

  container.querySelector('#bundle-channel')?.addEventListener('change', (e) => {
    bundlingState.channelKey = e.target.value;
    bundlingState.manualPrice = false;
    rerender();
  });

  container.querySelector('#bundle-price')?.addEventListener('change', (e) => {
    bundlingState.bundlePrice = Math.max(0, Math.round(safeNum(e.target.value, 0)));
    bundlingState.manualPrice = true;
    rerender();
  });

  container.querySelector('#btn-apply-min-bundle')?.addEventListener('click', () => {
    bundlingState.bundlePrice = sim.minSafeBundlePrice;
    bundlingState.manualPrice = true;
    rerender();
  });
}

/**
 * Sub-Tab 3: Target Cuan & BEP Harian (syncs targetProfitDaily to settings & Dashboard)
 */
function renderBepSubTab(container, { menus, transactions, settings, onDataChanged }) {
  // Estimate average profit & price per portion from transactions or menus
  let autoAvgProfit = 0;
  let autoAvgPrice = 0;
  let sourceNote = 'Estimasi manual';

  let totalSoldQty = 0;
  let totalSoldProfit = 0;
  let totalSoldRev = 0;
  (transactions || []).forEach((tx) => {
    const qty = (tx.items || []).reduce((s, i) => s + safeNum(i.qty, 0), 0);
    if (qty > 0) {
      totalSoldQty += qty;
      totalSoldProfit += safeNum(tx.netProfit, 0);
      totalSoldRev += safeNum(tx.totalRevenue, 0);
    }
  });

  if (totalSoldQty > 0) {
    autoAvgProfit = Math.max(1000, Math.round(totalSoldProfit / totalSoldQty));
    autoAvgPrice = Math.max(1000, Math.round(totalSoldRev / totalSoldQty));
    sourceNote = `Otomatis dari rata-rata ${totalSoldQty} porsi terjual di Kasir`;
  } else if (menus.length > 0) {
    const margins = menus.map((m) => calculateMenuMargin(m, 'offline', settings));
    autoAvgProfit = Math.max(1000, Math.round(margins.reduce((s, x) => s + x.netProfit, 0) / margins.length));
    autoAvgPrice = Math.max(1000, Math.round(margins.reduce((s, x) => s + x.price, 0) / margins.length));
    sourceNote = `Otomatis dari rata-rata ${menus.length} menu aktif (Offline)`;
  } else {
    autoAvgProfit = 10000;
    autoAvgPrice = 22000;
  }

  const avgProfitVal = bepState.customAvgProfit !== '' ? Math.max(0, safeNum(bepState.customAvgProfit, 0)) : autoAvgProfit;
  const avgPriceVal = bepState.customAvgPrice !== '' ? Math.max(0, safeNum(bepState.customAvgPrice, 0)) : autoAvgPrice;

  const bep = calculateBepAndTarget({
    fixedCostsMonthly: settings.fixedCostsMonthly,
    targetProfitMonthly: settings.targetProfitMonthly,
    openDaysMonthly: settings.openDaysMonthly,
    avgProfitPerPortion: avgProfitVal,
    avgPricePerPortion: avgPriceVal,
  });

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <!-- Left: Form Target & Biaya Tetap -->
      <form id="bep-settings-form" class="ls-bento-tile p-5 lg:col-span-5 space-y-4">
        <div>
          <h2 class="text-[15px] font-semibold text-ink">Target Cuan &amp; Biaya Tetap Bulanan</h2>
          <p class="text-[12px] text-inkMuted mt-0.5">Hasil target harian otomatis disinkronkan ke progress bar Dashboard.</p>
        </div>

        <div>
          <label for="bep-fixed" class="block text-[12px] font-medium text-inkSecondary mb-1">Biaya Tetap Bulanan (Sewa, Gaji, Listrik/WiFi)</label>
          <input id="bep-fixed" name="fixedCostsMonthly" type="number" required min="0" step="any" value="${Number(settings.fixedCostsMonthly) || 0}" class="ls-input tabular-nums" />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="bep-target" class="block text-[12px] font-medium text-inkSecondary mb-1">Target Profit Owner / Bulan (Rp)</label>
            <input id="bep-target" name="targetProfitMonthly" type="number" required min="0" step="any" value="${Number(settings.targetProfitMonthly) || 0}" class="ls-input tabular-nums" />
          </div>
          <div>
            <label for="bep-days" class="block text-[12px] font-medium text-inkSecondary mb-1">Hari Buka / Bulan</label>
            <input id="bep-days" name="openDaysMonthly" type="number" required min="1" max="31" step="1" value="${Number(settings.openDaysMonthly) || 25}" class="ls-input tabular-nums" />
          </div>
        </div>

        <div class="pt-2 border-t border-borderDefault space-y-2.5">
          <p class="text-[11px] font-medium text-inkMuted">${escapeHtml(sourceNote)}:</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="bep-avg-profit" class="block text-[12px] font-medium text-inkSecondary mb-1">Rata-rata Profit / Porsi (Rp)</label>
              <input id="bep-avg-profit" type="number" min="0" step="any" value="${avgProfitVal}" class="ls-input tabular-nums" />
            </div>
            <div>
              <label for="bep-avg-price" class="block text-[12px] font-medium text-inkSecondary mb-1">Rata-rata Harga Jual / Porsi (Rp)</label>
              <input id="bep-avg-price" type="number" min="0" step="any" value="${avgPriceVal}" class="ls-input tabular-nums" />
            </div>
          </div>
        </div>

        <button type="submit" class="ls-btn-primary w-full">Simpan &amp; Sinkronkan ke Dashboard</button>
      </form>

      <!-- Right: Concrete Daily Targets -->
      <section class="lg:col-span-7 space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <article class="ls-bento-tile p-5 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[12px] font-medium text-inkMuted">Titik Impas (BEP Harian)</span>
              <span class="ls-pill ls-pill-waspada">Balik Modal</span>
            </div>
            <p class="text-[28px] font-semibold text-ink tabular-nums leading-tight">
              <span id="bep-res-portions" class="ls-kinetic-val">${formatNumber(bep.bepPortionsDaily)}</span> <span class="text-[14px] font-medium text-inkMuted">porsi / hari</span>
            </p>
            <p class="text-[12px] text-inkSecondary tabular-nums">
              Tutup biaya tetap <strong id="bep-res-fixed-daily">${formatRupiah(bep.dailyFixedCost)}</strong>/hari (Omzet min. <strong id="bep-res-bep-rev">${formatRupiah(bep.bepRevenueDaily)}</strong>).
            </p>
          </article>

          <article class="ls-bento-tile p-5 space-y-2 border-brand/40 bg-brandSoft/25">
            <div class="flex items-center justify-between">
              <span class="text-[12px] font-medium text-brand">Target Cuan Harian</span>
              <span class="ls-pill ls-pill-sehat">Target Owner</span>
            </div>
            <p class="text-[28px] font-semibold text-ink tabular-nums leading-tight">
              <span id="bep-res-target-portions" class="ls-kinetic-val">${formatNumber(bep.targetPortionsDaily)}</span> <span class="text-[14px] font-medium text-inkMuted">porsi / hari</span>
            </p>
            <p class="text-[12px] text-inkSecondary tabular-nums">
              Target Profit <strong id="bep-res-target-daily" class="text-brand">${formatRupiah(bep.dailyTargetProfit)}</strong>/hari &bull; Target Omzet <strong id="bep-res-target-rev">${formatRupiah(bep.targetRevenueDaily)}</strong>/hari.
            </p>
          </article>
        </div>

        <div class="ls-bento-tile p-5 space-y-2 text-[13px] text-inkSecondary leading-relaxed tabular-nums">
          <h3 class="text-[14px] font-semibold text-ink">Ringkasan Strategi Harian</h3>
          <p>
            Dengan <strong id="bep-sum-days">${bep.openDaysMonthly}</strong> hari operasional per bulan, Anda perlu menjual minimal
            <strong id="bep-sum-bep">${formatNumber(bep.bepPortionsDaily)} porsi/hari</strong> agar tidak nombok biaya tetap, dan
            <strong id="bep-sum-target" class="text-brand">${formatNumber(bep.targetPortionsDaily)} porsi/hari</strong> untuk mengantongi profit bersih
            <strong id="bep-sum-monthly">${formatRupiah(settings.targetProfitMonthly)}</strong> per bulan.
          </p>
        </div>
      </section>
    </div>
  `;

  const form = container.querySelector('#bep-settings-form');
  const fixedInp = form.querySelector('#bep-fixed');
  const targetInp = form.querySelector('#bep-target');
  const daysInp = form.querySelector('#bep-days');
  const profInp = form.querySelector('#bep-avg-profit');
  const priceInp = form.querySelector('#bep-avg-price');

  const updateLive = () => {
    const res = calculateBepAndTarget({
      fixedCostsMonthly: safeNum(fixedInp.value, 0),
      targetProfitMonthly: safeNum(targetInp.value, 0),
      openDaysMonthly: safeNum(daysInp.value, 25),
      avgProfitPerPortion: safeNum(profInp.value, 0),
      avgPricePerPortion: safeNum(priceInp.value, 0),
    });
    container.querySelector('#bep-res-portions').textContent = formatNumber(res.bepPortionsDaily);
    container.querySelector('#bep-res-fixed-daily').textContent = formatRupiah(res.dailyFixedCost);
    container.querySelector('#bep-res-bep-rev').textContent = formatRupiah(res.bepRevenueDaily);
    container.querySelector('#bep-res-target-portions').textContent = formatNumber(res.targetPortionsDaily);
    container.querySelector('#bep-res-target-daily').textContent = formatRupiah(res.dailyTargetProfit);
    container.querySelector('#bep-res-target-rev').textContent = formatRupiah(res.targetRevenueDaily);
    container.querySelector('#bep-sum-days').textContent = res.openDaysMonthly;
    container.querySelector('#bep-sum-bep').textContent = `${formatNumber(res.bepPortionsDaily)} porsi/hari`;
    container.querySelector('#bep-sum-target').textContent = `${formatNumber(res.targetPortionsDaily)} porsi/hari`;
    container.querySelector('#bep-sum-monthly').textContent = formatRupiah(safeNum(targetInp.value, 0));
  };

  [fixedInp, targetInp, daysInp, profInp, priceInp].forEach((inp) => {
    inp?.addEventListener('input', () => {
      if (inp === profInp) bepState.customAvgProfit = inp.value;
      if (inp === priceInp) bepState.customAvgPrice = inp.value;
      updateLive();
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fixedCostsMonthly = Math.max(0, Math.round(safeNum(fixedInp.value, 0)));
    const targetProfitMonthly = Math.max(0, Math.round(safeNum(targetInp.value, 0)));
    const openDaysMonthly = Math.min(31, Math.max(1, Math.round(safeNum(daysInp.value, 25))));
    const targetProfitDaily = Math.round(targetProfitMonthly / openDaysMonthly);

    await put('settings', {
      ...settings,
      fixedCostsMonthly,
      targetProfitMonthly,
      openDaysMonthly,
      targetProfitDaily,
      updatedAt: new Date().toISOString(),
    });
    showToast(`Target Cuan Harian (${formatRupiah(targetProfitDaily)}) disinkronkan ke Dashboard.`);
    if (onDataChanged) await onDataChanged();
  });
}

/**
 * Sub-Tab 5: Simulator Ekspansi ("Kuat Nambah Karyawan / Sewa Ruko?")
 */
function renderExpansionSubTab(container, { menus, transactions, settings }) {
  const openDays = Math.max(1, Math.min(31, Math.round(safeNum(settings?.openDaysMonthly, 25))));
  const currentFixed = Math.max(0, Math.round(safeNum(settings?.fixedCostsMonthly, 3500000)));

  // Auto-estimate average profit & selling price from existing menus
  let autoProfit = 8000;
  let autoPrice = 20000;
  if (menus.length > 0) {
    const metrics = menus.map((m) => calculateMenuMargin(m, 'offline', settings));
    const valid = metrics.filter((x) => x.price > 0);
    if (valid.length > 0) {
      autoProfit = Math.max(1000, Math.round(valid.reduce((s, x) => s + Math.max(0, x.netProfit), 0) / valid.length));
      autoPrice = Math.max(1000, Math.round(valid.reduce((s, x) => s + x.price, 0) / valid.length));
    }
  }

  // Estimate actual average daily portions sold from recorded transactions (last 30 days)
  const nowMs = Date.now();
  const recent30 = (transactions || []).filter((tx) => {
    const ms = new Date(tx.date).getTime();
    return Number.isFinite(ms) && nowMs - ms <= 30 * 24 * 60 * 60 * 1000;
  });
  const activeDayKeys = new Set(recent30.map((tx) => new Date(tx.date).toISOString().slice(0, 10)));
  const totalRecentPortions = recent30.reduce(
    (sum, tx) => sum + (tx.items || []).reduce((s, i) => s + Math.max(0, safeNum(i.qty, 0)), 0),
    0
  );
  const avgActualDailyPortions =
    activeDayKeys.size > 0 ? Math.round(totalRecentPortions / activeDayKeys.size) : 0;

  const avgProfitVal = expansionState.customAvgProfit !== '' ? safeNum(expansionState.customAvgProfit, autoProfit) : autoProfit;
  const avgPriceVal = expansionState.customAvgPrice !== '' ? safeNum(expansionState.customAvgPrice, autoPrice) : autoPrice;

  const computeExp = ({ extraMonthly, profitPerPortion, pricePerPortion, days }) => {
    const cleanExtra = Math.max(0, Math.round(safeNum(extraMonthly, 0)));
    const cleanDays = Math.max(1, Math.min(31, Math.round(safeNum(days, 25))));
    const cleanProfit = Math.max(100, Math.round(safeNum(profitPerPortion, 1000)));
    const cleanPrice = Math.max(100, Math.round(safeNum(pricePerPortion, 5000)));

    const extraDailyCost = Math.round(cleanExtra / cleanDays);
    const extraPortionsDaily = Math.ceil(extraDailyCost / cleanProfit);
    const extraRevenueDaily = extraPortionsDaily * cleanPrice;

    const currentBepDaily = Math.ceil((currentFixed / cleanDays) / cleanProfit);
    const newTotalBepDaily = Math.ceil(((currentFixed + cleanExtra) / cleanDays) / cleanProfit);

    return {
      cleanExtra,
      cleanDays,
      extraDailyCost,
      extraPortionsDaily,
      extraRevenueDaily,
      currentBepDaily,
      newTotalBepDaily,
    };
  };

  const res = computeExp({
    extraMonthly: expansionState.extraMonthlyCost,
    profitPerPortion: avgProfitVal,
    pricePerPortion: avgPriceVal,
    days: openDays,
  });

  const presets = [
    { label: '+1 Karyawan / Barista', cost: 2200000 },
    { label: 'Sewa Ruko / Booth', cost: 3000000 },
    { label: 'Karyawan + Sewa', cost: 5200000 },
  ];

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <!-- LEFT (5 col): Input Rencana Ekspansi -->
      <section class="ls-bento-tile p-5 lg:col-span-5 space-y-4">
        <div>
          <h2 class="text-[15.5px] font-semibold text-ink">Uji Kuat Nambah Karyawan / Sewa Tempat</h2>
          <p class="text-[12px] text-inkMuted mt-0.5">
            Hitung berapa tambahan porsi/cup per hari yang wajib terjual agar rencana ekspansi tidak bikin boncos.
          </p>
        </div>

        <div class="space-y-1.5">
          <span class="block text-[11.5px] font-semibold text-inkSecondary">Pilih Skenario Cepat:</span>
          <div class="flex flex-wrap gap-1.5">
            ${presets
              .map(
                (p) => `
                  <button
                    type="button"
                    data-exp-preset-name="${escapeHtml(p.label)}"
                    data-exp-preset-cost="${p.cost}"
                    class="px-2.5 py-1.5 rounded-[9px] border border-borderDefault bg-subtle/60 hover:border-brand hover:bg-brandSoft/50 text-[11.5px] font-medium text-ink transition-colors tabular-nums"
                  >
                    ${escapeHtml(p.label)} (${formatRupiah(p.cost)})
                  </button>
                `
              )
              .join('')}
          </div>
        </div>

        <div class="space-y-3">
          <div>
            <label for="exp-plan-name" class="block text-[12px] font-medium text-inkSecondary mb-1">Nama Rencana</label>
            <input id="exp-plan-name" type="text" value="${escapeHtml(expansionState.planName)}" class="ls-input" placeholder="Contoh: Tambah 1 Kasir / Sewa Booth" />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="exp-extra-cost" class="block text-[12px] font-medium text-inkSecondary mb-1">Tambahan Biaya / Bulan (Rp)</label>
              <input id="exp-extra-cost" type="number" min="0" step="100000" value="${expansionState.extraMonthlyCost}" class="ls-input tabular-nums font-semibold" />
            </div>
            <div>
              <label for="exp-open-days" class="block text-[12px] font-medium text-inkSecondary mb-1">Hari Buka / Bulan</label>
              <input id="exp-open-days" type="number" min="1" max="31" value="${openDays}" class="ls-input tabular-nums" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="exp-avg-profit" class="block text-[12px] font-medium text-inkSecondary mb-1">Rata-rata Profit / Porsi (Rp)</label>
              <input id="exp-avg-profit" type="number" min="500" step="500" value="${avgProfitVal}" class="ls-input tabular-nums" />
            </div>
            <div>
              <label for="exp-avg-price" class="block text-[12px] font-medium text-inkSecondary mb-1">Rata-rata Harga Jual (Rp)</label>
              <input id="exp-avg-price" type="number" min="1000" step="500" value="${avgPriceVal}" class="ls-input tabular-nums" />
            </div>
          </div>
        </div>
      </section>

      <!-- RIGHT (7 col): Hasil Analisis Kelayakan Ekspansi -->
      <section class="ls-bento-tile p-5 lg:col-span-7 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-borderDefault">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-wide text-brand">Hasil Simulasi Ekspansi</p>
            <h3 id="exp-res-title" class="text-[16px] font-bold text-ink mt-0.5">${escapeHtml(expansionState.planName || 'Rencana Ekspansi')}</h3>
          </div>
          <span class="ls-pill ls-pill-neutral tabular-nums">Biaya tetap lama: ${formatRupiah(currentFixed)}/bln</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
          <div class="p-3.5 rounded-[12px] border border-[#A7F3D0] bg-brandSoft/45">
            <p class="text-[11px] font-semibold uppercase text-brand">Wajib Tambah Jual</p>
            <p id="exp-res-portions" class="text-[24px] font-bold text-brand leading-tight mt-1">+${formatNumber(res.extraPortionsDaily)} <span class="text-[12px] font-medium">porsi/hr</span></p>
            <p class="text-[11px] text-inkSecondary mt-0.5">Minimal agar balik modal biaya baru</p>
          </div>
          <div class="p-3.5 rounded-[12px] border border-borderDefault bg-subtle/50">
            <p class="text-[11px] font-semibold uppercase text-inkMuted">Beban Harian Baru</p>
            <p id="exp-res-daily-cost" class="text-[20px] font-bold text-ink leading-tight mt-1">+${formatRupiah(res.extraDailyCost)}</p>
            <p class="text-[11px] text-inkMuted mt-0.5">Tambahan biaya per hari buka</p>
          </div>
          <div class="p-3.5 rounded-[12px] border border-borderDefault bg-subtle/50">
            <p class="text-[11px] font-semibold uppercase text-inkMuted">Tambahan Omzet / Hari</p>
            <p id="exp-res-daily-rev" class="text-[20px] font-bold text-ink leading-tight mt-1">+${formatRupiah(res.extraRevenueDaily)}</p>
            <p class="text-[11px] text-inkMuted mt-0.5">Target omzet harian tambahan</p>
          </div>
        </div>

        <div class="p-4 rounded-[12px] border border-borderDefault bg-surface space-y-2 text-[12.5px] tabular-nums">
          <div class="flex items-center justify-between">
            <span class="text-inkSecondary">BEP Harian Saat Ini (Biaya Lama)</span>
            <strong id="exp-res-old-bep" class="text-ink">${formatNumber(res.currentBepDaily)} porsi / hari</strong>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-inkSecondary">BEP Harian Baru (Setelah Ekspansi)</span>
            <strong id="exp-res-new-bep" class="text-brand">${formatNumber(res.newTotalBepDaily)} porsi / hari</strong>
          </div>
          ${
            avgActualDailyPortions > 0
              ? `
                <div class="pt-2 border-t border-borderDefault flex items-center justify-between">
                  <span class="text-inkSecondary">Rata-rata Penjualan Aktual Anda</span>
                  <strong class="text-ink">${formatNumber(avgActualDailyPortions)} porsi / hari</strong>
                </div>
              `
              : ''
          }
        </div>

        <div id="exp-verdict-box" class="p-3.5 rounded-[12px] border border-borderDefault bg-subtle/50 text-[12px] text-inkSecondary leading-relaxed">
          ${
            avgActualDailyPortions >= res.newTotalBepDaily && avgActualDailyPortions > 0
              ? `<strong class="text-brand">Kuat untuk Ekspansi:</strong> Rata-rata penjualan aktual Anda (${formatNumber(avgActualDailyPortions)} porsi/hari) sudah melampaui BEP baru (${formatNumber(res.newTotalBepDaily)} porsi/hari).`
              : `Pastikan lokasi/staf baru minimal bisa mendatangkan tambahan <strong class="text-ink">+${formatNumber(res.extraPortionsDaily)} porsi/hari</strong> (total <strong class="text-ink">${formatNumber(res.newTotalBepDaily)} porsi/hari</strong>) agar profit bersih owner tidak berkurang.`
          }
        </div>
      </section>
    </div>
  `;

  const nameInp = container.querySelector('#exp-plan-name');
  const costInp = container.querySelector('#exp-extra-cost');
  const daysInp = container.querySelector('#exp-open-days');
  const profInp = container.querySelector('#exp-avg-profit');
  const priceInp = container.querySelector('#exp-avg-price');

  const updateLive = () => {
    expansionState.planName = nameInp?.value || '';
    expansionState.extraMonthlyCost = Math.max(0, Math.round(safeNum(costInp?.value, 0)));
    const next = computeExp({
      extraMonthly: expansionState.extraMonthlyCost,
      profitPerPortion: profInp?.value,
      pricePerPortion: priceInp?.value,
      days: daysInp?.value,
    });
    container.querySelector('#exp-res-title').textContent = expansionState.planName || 'Rencana Ekspansi';
    container.querySelector('#exp-res-portions').innerHTML = `+${formatNumber(next.extraPortionsDaily)} <span class="text-[12px] font-medium">porsi/hr</span>`;
    container.querySelector('#exp-res-daily-cost').textContent = `+${formatRupiah(next.extraDailyCost)}`;
    container.querySelector('#exp-res-daily-rev').textContent = `+${formatRupiah(next.extraRevenueDaily)}`;
    container.querySelector('#exp-res-old-bep').textContent = `${formatNumber(next.currentBepDaily)} porsi / hari`;
    container.querySelector('#exp-res-new-bep').textContent = `${formatNumber(next.newTotalBepDaily)} porsi / hari`;

    const verdictEl = container.querySelector('#exp-verdict-box');
    if (verdictEl) {
      verdictEl.innerHTML =
        avgActualDailyPortions >= next.newTotalBepDaily && avgActualDailyPortions > 0
          ? `<strong class="text-brand">Kuat untuk Ekspansi:</strong> Rata-rata penjualan aktual Anda (${formatNumber(avgActualDailyPortions)} porsi/hari) sudah melampaui BEP baru (${formatNumber(next.newTotalBepDaily)} porsi/hari).`
          : `Pastikan lokasi/staf baru minimal bisa mendatangkan tambahan <strong class="text-ink">+${formatNumber(next.extraPortionsDaily)} porsi/hari</strong> (total <strong class="text-ink">${formatNumber(next.newTotalBepDaily)} porsi/hari</strong>) agar profit bersih owner tidak berkurang.`;
    }
  };

  [nameInp, costInp, daysInp, profInp, priceInp].forEach((inp) => {
    inp?.addEventListener('input', () => {
      if (inp === profInp) expansionState.customAvgProfit = inp.value;
      if (inp === priceInp) expansionState.customAvgPrice = inp.value;
      updateLive();
    });
  });

  container.querySelectorAll('[data-exp-preset-cost]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (nameInp) nameInp.value = btn.dataset.expPresetName || '';
      if (costInp) costInp.value = btn.dataset.expPresetCost || '0';
      updateLive();
    });
  });
}

/**
 * Main Simulasi View Controller
 */
export async function renderSimulasiView(container, { onDataChanged, onOpenUpgrade }) {
  const [settings, ingredients, subRecipes, menus, transactions] = await Promise.all([
    getSettings(),
    getAll('ingredients'),
    getAll('subRecipes'),
    getAll('menus'),
    getAll('transactions'),
  ]);

  const proActive = isPro();
  const tabs = [
    { id: 'promo', label: 'Promo & Diskon', proOnly: false },
    { id: 'bundling', label: 'Bundling', proOnly: true },
    { id: 'bep', label: 'Target & BEP', proOnly: false },
    { id: 'ekspansi', label: 'Ekspansi / Staf', proOnly: false },
    { id: 'borongan', label: 'Borongan / Katering', proOnly: true },
  ];

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Header + Sub-Nav + Quick Matrix Button -->
      <div class="flex flex-col xl:flex-row xl:items-end justify-between gap-3">
        <div>
          <h1 class="text-[20px] lg:text-[22px] font-semibold text-ink tracking-tight leading-tight">
            Simulasi Bisnis &amp; Keputusan Harga
          </h1>
          <p class="text-[13px] text-inkMuted mt-0.5">
            Uji promo, paket bundling, target BEP harian, simulasi tambah staf/sewa, hingga katering sebelum jalan.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div id="sim-subtab-pills" class="ls-sliding-pills overflow-x-auto max-w-full" role="tablist" aria-label="Sub-menu Simulasi">
            <span class="ls-sliding-pill-indicator" aria-hidden="true"></span>
            ${tabs
              .map(
                (t) => `
                  <button
                    type="button"
                    role="tab"
                    data-sim-tab="${t.id}"
                    aria-selected="${activeSimTab === t.id ? 'true' : 'false'}"
                    class="ls-sliding-pill-btn min-h-[38px] ${activeSimTab === t.id ? 'is-active' : ''}"
                  >
                    <span>${t.label}</span>
                    ${t.proOnly && !proActive ? '<span class="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-brandSoft text-brand">Pro</span>' : ''}
                  </button>
                `
              )
              .join('')}
          </div>

          <button type="button" id="btn-open-matrix-from-sim" class="ls-btn-secondary !min-h-[40px] text-[12px] px-3 shrink-0">
            <i data-lucide="layout-grid" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
            <span>Matriks 2x2${!proActive ? ' (Pro)' : ''}</span>
          </button>
        </div>
      </div>

      <div id="sim-subtab-content"></div>
    </div>
  `;

  refreshIcons();
  initSlidingPillGroup(container.querySelector('#sim-subtab-pills'));

  container.querySelectorAll('[data-sim-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.simTab;
      if (next && next !== activeSimTab) {
        activeSimTab = next;
        renderSimulasiView(container, { onDataChanged, onOpenUpgrade });
      }
    });
  });

  container.querySelector('#btn-open-matrix-from-sim')?.addEventListener('click', () => {
    if (!proActive) {
      if (onOpenUpgrade) {
        onOpenUpgrade('Matriks Menu 2x2 (Andalan vs Beban) tersedia di LabaSaji Pro.');
      }
      return;
    }
    openMenuMatrixModal({ menus, transactions, settings });
  });

  const subEl = container.querySelector('#sim-subtab-content');
  if (activeSimTab === 'promo') {
    renderPromoSubTab(subEl, { menus, settings });
  } else if (activeSimTab === 'bundling') {
    if (!proActive) {
      renderProFeatureLockCard(subEl, {
        title: 'Kalkulator Paket Bundling Anti-Boncos',
        badge: 'LabaSaji Pro',
        icon: 'package',
        description:
          'Gabungkan 2–4 menu jadi paket hemat untuk Offline maupun Ojol, hitung hemat pembeli otomatis, dan dapatkan saran harga paket minimum agar margin tetap aman.',
        highlights: [
          'Hitung total HPP gabungan dan potongan komisi Ojol secara instan',
          'Lihat besaran hemat pembeli (Rp & %) sambil menjaga margin tetap sehat',
          'Saran harga paket minimum otomatis (margin bersih ≥ 25%)',
        ],
        onOpenUpgrade: () =>
          onOpenUpgrade && onOpenUpgrade('Aktifkan LabaSaji Pro untuk membuka Kalkulator Paket Bundling.'),
      });
    } else {
      renderBundlingSubTab(subEl, { menus, settings });
    }
  } else if (activeSimTab === 'bep') {
    renderBepSubTab(subEl, { menus, transactions, settings, onDataChanged });
  } else if (activeSimTab === 'ekspansi') {
    renderExpansionSubTab(subEl, { menus, transactions, settings });
  } else {
    if (!proActive) {
      renderProFeatureLockCard(subEl, {
        title: 'Kalkulator Borongan & Pesanan Katering',
        badge: 'LabaSaji Pro',
        icon: 'clipboard-list',
        description:
          'Terima pesanan besar (50–500 porsi) dengan percaya diri. LabaSaji Pro otomatis memecah seluruh resep & sub-resep, memperhitungkan faktor susut bahan, dan menyusun daftar belanja grosir siap kirim ke WA.',
        highlights: [
          'Auto-agregasi total kebutuhan bahan baku dalam satuan pakai & paket beli grosir',
          'Otomatis memecah sub-resep dan faktor susut (yield %)',
          'Hitung diskon borongan, estimasi profit bersih, dan salin daftar belanja ke WhatsApp',
        ],
        onOpenUpgrade: () =>
          onOpenUpgrade && onOpenUpgrade('Aktifkan LabaSaji Pro untuk membuka Kalkulator Borongan / Katering.'),
      });
    } else {
      renderSimBoronganTab(subEl, { menus, ingredients, subRecipes, settings });
    }
  }

  applyBentoStagger(subEl, { selector: '.ls-bento-tile', stepMs: 45 });
}
