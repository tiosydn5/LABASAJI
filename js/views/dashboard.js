/**
 * LabaSaji Dashboard View
 * Onboarding Empty State + 12-Column Crisp Culinary Bento Grid.
 */

import { getAll, getSettings, put } from '../db.js';
import { PRESET_META, loadPresetIntoDB } from '../presets.js';
import {
  formatRupiah,
  formatPercent,
  escapeHtml,
  formatDate,
  isWithinPeriod,
  getPeriodLabel,
  getChannelLabel,
  getChannelBadgeClass,
  calculateMenuMargin,
  getMarginBadgeMeta,
  buildWhatsAppNotaText,
  buildWhatsAppTagihText,
  copyTextToClipboard,
  showToast,
  refreshIcons,
} from '../utils.js';

let selectedMenuChannel = 'offline';

function renderOnboardingState() {
  const presetCards = PRESET_META.map(
    (preset) => `
      <button
        type="button"
        data-load-preset="${escapeHtml(preset.id)}"
        class="ls-card-interactive p-5 text-left flex flex-col justify-between gap-4 hover:bg-subtle/40"
      >
        <div class="flex items-start justify-between gap-3">
          <span class="w-10 h-10 rounded-[10px] bg-brandSoft text-brand flex items-center justify-center shrink-0">
            <i data-lucide="${escapeHtml(preset.icon)}" class="w-5 h-5" aria-hidden="true"></i>
          </span>
          <span class="ls-pill ls-pill-sehat">1-Klik Demo</span>
        </div>
        <div>
          <h3 class="text-[15px] font-semibold text-ink">${escapeHtml(preset.title)}</h3>
          <p class="text-[12px] font-medium text-inkMuted mt-0.5">${escapeHtml(preset.businessName)}</p>
          <p class="text-[13px] text-inkSecondary mt-2 leading-relaxed">${escapeHtml(preset.subtitle)}</p>
        </div>
        <div class="pt-3 border-t border-borderDefault flex items-center justify-between text-[13px] font-medium text-brand">
          <span>Muat Data Contoh</span>
          <i data-lucide="arrow-right" class="w-4 h-4" aria-hidden="true"></i>
        </div>
      </button>
    `
  ).join('');

  return `
    <section class="max-w-4xl mx-auto py-4 lg:py-8">
      <div class="ls-card p-6 lg:p-8">
        <div class="max-w-2xl">
          <span class="ls-pill ls-pill-sehat mb-3">Local-First PWA</span>
          <h1 class="text-[22px] lg:text-[26px] font-semibold text-ink tracking-tight leading-snug">
            Selamat datang di LabaSaji
          </h1>
          <p class="text-[14px] text-inkSecondary mt-2 leading-relaxed">
            Pantau HPP resep, cek keamanan margin GoFood/GrabFood/ShopeeFood, dan kontrol kas harian langsung dari perangkat Anda. Pilih contoh usaha kuliner di bawah ini untuk melihat cara kerjanya dalam 1 klik.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          ${presetCards}
        </div>

        <div class="mt-6 pt-5 border-t border-borderDefault flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p class="text-[12px] text-inkMuted">
            Data preset bisa direset atau diganti kapan saja melalui menu Pengaturan.
          </p>
          <button type="button" id="btn-start-empty" class="ls-btn-secondary shrink-0">
            Mulai dari Kosong
          </button>
        </div>
      </div>
    </section>
  `;
}

function renderEmptyDashboardBanner() {
  return `
    <div class="ls-card p-4 lg:p-5 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface">
      <div>
        <h2 class="text-[15px] font-semibold text-ink">Workspace masih kosong</h2>
        <p class="text-[13px] text-inkSecondary mt-0.5">
          Muat salah satu preset usaha kuliner di Pengaturan agar bisa langsung mencoba Dashboard Radar Anti-Boncos.
        </p>
      </div>
      <button type="button" data-open-settings class="ls-btn-primary shrink-0">
        Buka Pengaturan &amp; Preset
      </button>
    </div>
  `;
}

function computeDashboardData({ settings, ingredients, menus, transactions, period }) {
  const periodTx = transactions
    .filter((tx) => isWithinPeriod(tx.date, period))
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  const totalRevenue = periodTx.reduce((sum, tx) => sum + (Number(tx.totalRevenue) || 0), 0);
  const totalNetProfit = periodTx.reduce((sum, tx) => sum + (Number(tx.netProfit) || 0), 0);
  const avgMargin = totalRevenue > 0 ? (totalNetProfit / totalRevenue) * 100 : 0;

  const offlineRevenue = periodTx
    .filter((tx) => tx.channel === 'offline')
    .reduce((sum, tx) => sum + (Number(tx.totalRevenue) || 0), 0);
  const ojolRevenue = totalRevenue - offlineRevenue;
  const offlineShare = totalRevenue > 0 ? Math.round((offlineRevenue / totalRevenue) * 100) : 0;
  const ojolShare = totalRevenue > 0 ? 100 - offlineShare : 0;

  // Target Cuan
  const openDays = Math.max(1, Number(settings.openDaysMonthly) || 25);
  const dailyTarget = Math.round((Number(settings.targetProfitMonthly) || 7500000) / openDays);
  let periodTarget = dailyTarget;
  if (period === 'week') periodTarget = dailyTarget * 7;
  if (period === 'month') periodTarget = Number(settings.targetProfitMonthly) || 7500000;

  const targetProgress = periodTarget > 0 ? Math.min(100, Math.max(0, Math.round((totalNetProfit / periodTarget) * 100))) : 0;

  // Radar Margin across all menus (check worst status between Offline & GoFood so Ojol risk is surfaced)
  let sehatCount = 0;
  let waspadaCount = 0;
  let boncosCount = 0;

  const channelKeys = ['offline', 'gofood', 'grabfood', 'shopeefood'];
  menus.forEach((menu) => {
    const margins = channelKeys
      .filter((key) => Number(menu?.prices?.[key]) > 0)
      .map((key) => calculateMenuMargin(menu, key, settings).marginPercent);

    const worstMargin = margins.length > 0 ? Math.min(...margins) : 0;
    if (worstMargin >= 35) sehatCount += 1;
    else if (worstMargin >= 20) waspadaCount += 1;
    else boncosCount += 1;
  });

  // Performa Menu for selected channel (sorted lowest margin first to highlight risks)
  const menuPerformance = menus
    .map((menu) => ({
      menu,
      metrics: calculateMenuMargin(menu, selectedMenuChannel, settings),
    }))
    .sort((a, b) => a.metrics.marginPercent - b.metrics.marginPercent)
    .slice(0, 5);

  // Amplop Laba
  const allocBase = Math.max(0, totalNetProfit);
  const envModalPct = Number(settings.envelopes?.modal ?? 50);
  const envOwnerPct = Number(settings.envelopes?.owner ?? 30);
  const envEmergencyPct = Number(settings.envelopes?.emergency ?? 20);
  const envelopes = [
    { key: 'modal', label: 'Modal Putar', pct: envModalPct, amount: Math.round(allocBase * (envModalPct / 100)), colorClass: 'bg-brand', dotClass: 'bg-brand' },
    { key: 'owner', label: 'Gaji Owner', pct: envOwnerPct, amount: Math.round(allocBase * (envOwnerPct / 100)), colorClass: 'bg-info', dotClass: 'bg-info' },
    { key: 'emergency', label: 'Dana Darurat', pct: envEmergencyPct, amount: Math.round(allocBase * (envEmergencyPct / 100)), colorClass: 'bg-warn', dotClass: 'bg-warn' },
  ];

  // Low stock ingredients
  const lowStockAll = ingredients
    .filter((ing) => Number(ing.stock) <= Number(ing.minStock))
    .sort((a, b) => (a.stock / Math.max(1, a.minStock)) - (b.stock / Math.max(1, b.minStock)));
  const lowStockTop = lowStockAll.slice(0, 3);

  // Recent transactions (up to 5)
  const recentTx = periodTx.slice(0, 5);
  const unpaidKasbonCount = transactions.filter((tx) => !tx.isPaid).length;

  return {
    periodTx,
    totalRevenue,
    totalNetProfit,
    avgMargin,
    offlineRevenue,
    ojolRevenue,
    offlineShare,
    ojolShare,
    periodTarget,
    targetProgress,
    sehatCount,
    waspadaCount,
    boncosCount,
    menuPerformance,
    envelopes,
    lowStockAll,
    lowStockTop,
    recentTx,
    unpaidKasbonCount,
  };
}

function renderMenuPerformanceRows(menuPerformance) {
  if (menuPerformance.length === 0) {
    return `
      <div class="py-10 text-center">
        <p class="text-[14px] font-medium text-inkSecondary">Belum ada data resep menu.</p>
        <p class="text-[12px] text-inkMuted mt-1">Tambahkan bahan dan resep di tab Dapur &amp; HPP atau muat preset demo.</p>
      </div>
    `;
  }

  return `
    <div class="divide-y divide-borderDefault">
      ${menuPerformance
        .map(({ menu, metrics }) => {
          const badge = getMarginBadgeMeta(metrics.status);
          return `
            <div class="py-3.5 flex items-center justify-between gap-3">
              <div class="min-w-0">
                <p class="text-[14px] font-medium text-ink truncate">${escapeHtml(menu.name)}</p>
                <p class="text-[12px] text-inkMuted tabular-nums mt-0.5">
                  HPP ${formatRupiah(metrics.hpp)} &bull; Net ${formatRupiah(metrics.netProfit)}/porsi
                </p>
              </div>
              <div class="flex items-center gap-2.5 shrink-0">
                <span class="text-[14px] font-semibold text-ink tabular-nums">${formatRupiah(metrics.price)}</span>
                <span class="${badge.pillClass} tabular-nums min-w-[54px] justify-center">
                  ${formatPercent(metrics.marginPercent, { showSign: true })}
                </span>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

export async function renderDashboardView(container, { period, navigate, onDataChanged }) {
  const [settings, ingredients, menus, transactions] = await Promise.all([
    getSettings(),
    getAll('ingredients'),
    getAll('menus'),
    getAll('transactions'),
  ]);

  const isBrandNewEmpty = menus.length === 0 && ingredients.length === 0 && !settings.startedEmpty;

  if (isBrandNewEmpty) {
    container.innerHTML = renderOnboardingState();
    refreshIcons();

    container.querySelectorAll('[data-load-preset]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const presetId = btn.dataset.loadPreset;
        btn.disabled = true;
        try {
          const loaded = await loadPresetIntoDB(presetId);
          showToast(`Preset "${loaded.settings.businessName}" berhasil dimuat.`);
          await onDataChanged();
        } catch (err) {
          showToast(err.message || 'Gagal memuat preset.', 'danger');
          btn.disabled = false;
        }
      });
    });

    const startEmptyBtn = container.querySelector('#btn-start-empty');
    if (startEmptyBtn) {
      startEmptyBtn.addEventListener('click', async () => {
        await put('settings', { ...settings, startedEmpty: true, updatedAt: new Date().toISOString() });
        showToast('Workspace kosong siap digunakan.');
        await onDataChanged();
      });
    }
    return;
  }

  const periodLabel = getPeriodLabel(period);
  const d = computeDashboardData({ settings, ingredients, menus, transactions, period });
  const isEmptyWorkspace = menus.length === 0 && ingredients.length === 0;

  const channelTabs = [
    { key: 'offline', label: 'Offline' },
    { key: 'gofood', label: 'GoFood' },
    { key: 'grabfood', label: 'GrabFood' },
    { key: 'shopeefood', label: 'ShopeeFood' },
  ];

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Page Header (Desktop concise context) -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 class="text-[20px] lg:text-[22px] font-semibold text-ink tracking-tight leading-tight">
            Radar Anti-Boncos
          </h1>
          <p class="text-[13px] text-inkMuted mt-0.5">
            Ringkasan profit, margin menu, dan stok dapur ${escapeHtml(settings.businessName)} (${escapeHtml(periodLabel)}).
          </p>
        </div>
        ${
          d.unpaidKasbonCount > 0
            ? `<span class="ls-pill ls-pill-waspada self-start sm:self-auto tabular-nums">${d.unpaidKasbonCount} Kasbon Belum Lunas</span>`
            : ''
        }
      </div>

      ${isEmptyWorkspace ? renderEmptyDashboardBanner() : ''}

      <!-- Bento Grid (12 Columns) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4">

        <!-- ROW 1: 3 KPI Cards (4 : 4 : 4) -->
        <!-- Card 1: Profit Bersih -->
        <article class="ls-card p-4 lg:p-5 lg:col-span-4 flex flex-col justify-between gap-4">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[12px] font-medium text-inkMuted">Estimasi Profit Bersih</span>
            <span class="ls-pill ${d.avgMargin >= 35 ? 'ls-pill-sehat' : d.avgMargin >= 20 ? 'ls-pill-waspada' : 'ls-pill-neutral'} tabular-nums">
              Margin ${formatPercent(d.avgMargin)}
            </span>
          </div>
          <div>
            <p class="text-[28px] lg:text-[30px] font-semibold text-ink tracking-tight leading-tight tabular-nums">
              ${formatRupiah(d.totalNetProfit)}
            </p>
            <div class="mt-3">
              <div class="w-full h-1.5 rounded-full bg-subtle overflow-hidden" role="progressbar" aria-valuenow="${d.targetProgress}" aria-valuemin="0" aria-valuemax="100" aria-label="Progress Target Cuan">
                <div class="h-full rounded-full bg-brand transition-all duration-300" style="width: ${d.targetProgress}%"></div>
              </div>
              <p class="text-[12px] text-inkMuted mt-1.5 tabular-nums">
                <strong class="font-semibold text-inkSecondary">${d.targetProgress}%</strong> dari target ${formatRupiah(d.periodTarget)}
              </p>
            </div>
          </div>
        </article>

        <!-- Card 2: Omzet & Channel -->
        <article class="ls-card p-4 lg:p-5 lg:col-span-4 flex flex-col justify-between gap-4">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[12px] font-medium text-inkMuted">Total Omzet</span>
            <span class="text-[12px] font-medium text-inkMuted tabular-nums">${d.periodTx.length} transaksi</span>
          </div>
          <div>
            <p class="text-[28px] lg:text-[30px] font-semibold text-ink tracking-tight leading-tight tabular-nums">
              ${formatRupiah(d.totalRevenue)}
            </p>
            <div class="mt-3">
              <div class="w-full h-1.5 rounded-full bg-subtle overflow-hidden flex">
                <div class="h-full bg-brand" style="width: ${d.offlineShare}%"></div>
                <div class="h-full bg-info" style="width: ${d.ojolShare}%"></div>
              </div>
              <div class="flex items-center justify-between text-[12px] text-inkMuted mt-1.5 tabular-nums">
                <span class="inline-flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full bg-brand" aria-hidden="true"></span>
                  Offline ${d.offlineShare}%
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full bg-info" aria-hidden="true"></span>
                  Ojol ${d.ojolShare}%
                </span>
              </div>
            </div>
          </div>
        </article>

        <!-- Card 3: Radar Margin -->
        <article class="ls-card p-4 lg:p-5 lg:col-span-4 flex flex-col justify-between gap-4">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[12px] font-medium text-inkMuted">Kesehatan Menu</span>
            <span class="text-[12px] font-medium text-inkMuted tabular-nums">${menus.length} menu aktif</span>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="ls-pill ls-pill-sehat tabular-nums">${d.sehatCount} Sehat</span>
            <span class="ls-pill ls-pill-waspada tabular-nums">${d.waspadaCount} Waspada</span>
            <span class="ls-pill ls-pill-boncos tabular-nums">${d.boncosCount} Boncos</span>
          </div>
          <div class="pt-1 flex items-center justify-between gap-2">
            <span class="text-[11px] text-inkMuted">Evaluasi Offline &amp; Ojol</span>
            <button type="button" data-go-route="dapur" class="text-[12px] font-semibold text-brand hover:text-brandHover inline-flex items-center gap-1">
              <span>Cek menu rawan boncos</span>
              <i data-lucide="arrow-right" class="w-3.5 h-3.5" aria-hidden="true"></i>
            </button>
          </div>
        </article>

        <!-- ROW 2: Split 7 : 5 -->
        <!-- Left (7 col): Performa Menu & Margin -->
        <section class="ls-card p-4 lg:p-5 lg:col-span-7 flex flex-col">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-borderDefault">
            <div>
              <h2 class="text-[15px] font-semibold text-ink">Performa Menu &amp; Margin</h2>
              <p class="text-[12px] text-inkMuted mt-0.5">Diurutkan dari margin paling tipis agar risiko boncos langsung terlihat.</p>
            </div>
            <div class="ls-segmented self-start sm:self-auto overflow-x-auto max-w-full" role="tablist" aria-label="Pilih Channel Penjualan">
              ${channelTabs
                .map(
                  (tab) => `
                    <button
                      type="button"
                      role="tab"
                      data-channel-tab="${tab.key}"
                      aria-selected="${selectedMenuChannel === tab.key ? 'true' : 'false'}"
                      class="ls-segmented-btn text-[12px] px-2.5 py-1 ${selectedMenuChannel === tab.key ? 'is-active' : ''}"
                    >
                      ${tab.label}
                    </button>
                  `
                )
                .join('')}
            </div>
          </div>

          <div id="dashboard-menu-performance" class="flex-1 mt-1">
            ${renderMenuPerformanceRows(d.menuPerformance)}
          </div>
        </section>

        <!-- Right (5 col): Stack of 2 Cards -->
        <div class="lg:col-span-5 flex flex-col gap-3 lg:gap-4">
          <!-- Card A: Amplop Laba -->
          <section class="ls-card p-4 lg:p-5">
            <div class="flex items-center justify-between gap-2 mb-3">
              <h2 class="text-[15px] font-semibold text-ink">Amplop Laba ${escapeHtml(periodLabel)}</h2>
              <span class="text-[12px] font-medium text-inkMuted tabular-nums">${formatRupiah(Math.max(0, d.totalNetProfit))}</span>
            </div>

            <div class="w-full h-2.5 rounded-full bg-subtle overflow-hidden flex gap-0.5 mb-4">
              ${d.envelopes
                .map(
                  (env) => `<div class="h-full ${env.colorClass}" style="width: ${env.pct}%" title="${escapeHtml(env.label)} ${env.pct}%"></div>`
                )
                .join('')}
            </div>

            <div class="space-y-2.5">
              ${d.envelopes
                .map(
                  (env) => `
                    <div class="flex items-center justify-between text-[13px]">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="w-2.5 h-2.5 rounded-full shrink-0 ${env.dotClass}" aria-hidden="true"></span>
                        <span class="text-inkSecondary truncate">${escapeHtml(env.label)}</span>
                        <span class="text-[12px] text-inkMuted tabular-nums">(${env.pct}%)</span>
                      </div>
                      <span class="font-semibold text-ink tabular-nums shrink-0">${formatRupiah(env.amount)}</span>
                    </div>
                  `
                )
                .join('')}
            </div>
          </section>

          <!-- Card B: Peringatan Dapur (Stok Kritis) -->
          <section class="ls-card p-4 lg:p-5 flex-1 flex flex-col justify-between gap-4">
            <div>
              <div class="flex items-center justify-between gap-2 mb-3">
                <h2 class="text-[15px] font-semibold text-ink">Peringatan Dapur</h2>
                ${
                  d.lowStockAll.length > 0
                    ? `<span class="ls-pill ls-pill-boncos tabular-nums">${d.lowStockAll.length} Stok Kritis</span>`
                    : `<span class="ls-pill ls-pill-sehat">Stok Aman</span>`
                }
              </div>

              ${
                d.lowStockTop.length === 0
                  ? `<p class="text-[13px] text-inkSecondary py-2">Semua stok bahan baku masih di atas batas minimum.</p>`
                  : `<div class="divide-y divide-borderDefault">
                      ${d.lowStockTop
                        .map((ing) => {
                          const isOut = Number(ing.stock) <= 0;
                          return `
                            <div class="py-2.5 flex items-center justify-between gap-2">
                              <div class="min-w-0">
                                <p class="text-[13px] font-medium text-ink truncate">${escapeHtml(ing.name)}</p>
                                <p class="text-[12px] text-inkMuted tabular-nums">
                                  Sisa ${ing.stock} ${escapeHtml(ing.usageUnit)} (min ${ing.minStock})
                                </p>
                              </div>
                              <span class="ls-pill ${isOut ? 'ls-pill-boncos' : 'ls-pill-waspada'} shrink-0">
                                ${isOut ? 'Habis' : 'Menipis'}
                              </span>
                            </div>
                          `;
                        })
                        .join('')}
                    </div>`
              }
            </div>

            <button type="button" data-go-route="belanja" class="ls-btn-secondary w-full text-[13px]">
              <span>Buka Daftar Belanja</span>
              <i data-lucide="arrow-right" class="w-4 h-4" aria-hidden="true"></i>
            </button>
          </section>
        </div>

        <!-- ROW 3: Full Width (12 col) - Aktivitas Kasir & Kasbon -->
        <section class="ls-card p-4 lg:p-5 lg:col-span-12">
          <div class="flex items-center justify-between gap-3 pb-3 border-b border-borderDefault">
            <div>
              <h2 class="text-[15px] font-semibold text-ink">Transaksi &amp; Kasbon Terbaru</h2>
              <p class="text-[12px] text-inkMuted mt-0.5">Menampilkan hingga 5 transaksi terakhir pada periode ${escapeHtml(periodLabel)}.</p>
            </div>
            <button type="button" data-go-route="kasir" class="ls-btn-ghost shrink-0">
              <span>Lihat Semua</span>
              <i data-lucide="arrow-right" class="w-4 h-4" aria-hidden="true"></i>
            </button>
          </div>

          ${
            d.recentTx.length === 0
              ? `<div class="py-10 text-center">
                  <p class="text-[14px] font-medium text-inkSecondary">Belum ada transaksi pada periode ${escapeHtml(periodLabel)}.</p>
                  <p class="text-[12px] text-inkMuted mt-1">Catat penjualan di tab Kasir atau ubah filter periode di kanan atas.</p>
                </div>`
              : `<div class="divide-y divide-borderDefault mt-1">
                  ${d.recentTx
                    .map((tx) => {
                      const itemSummary = (tx.items || [])
                        .map((i) => `${i.qty}x ${i.name}`)
                        .join(', ');
                      const customerSuffix = !tx.isPaid && tx.customerName ? ` (${tx.customerName})` : '';
                      return `
                        <div class="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div class="flex items-start sm:items-center gap-3 min-w-0">
                            <span class="text-[12px] font-medium text-inkMuted tabular-nums shrink-0 pt-0.5 sm:pt-0 w-11">
                              ${formatDate(tx.date, 'time')}
                            </span>
                            <div class="min-w-0">
                              <p class="text-[14px] font-medium text-ink truncate">
                                ${escapeHtml(itemSummary)}${escapeHtml(customerSuffix)}
                              </p>
                              <div class="flex flex-wrap items-center gap-2 mt-1">
                                <span class="${getChannelBadgeClass(tx.channel)}">${escapeHtml(getChannelLabel(tx.channel))}</span>
                                <span class="text-[12px] text-inkMuted">${escapeHtml(tx.paymentMethod || 'Tunai')}</span>
                              </div>
                            </div>
                          </div>

                          <div class="flex items-center justify-between sm:justify-end gap-3 pl-14 sm:pl-0 shrink-0">
                            <div class="flex items-center gap-2.5">
                              <span class="text-[14px] font-semibold text-ink tabular-nums">${formatRupiah(tx.totalRevenue)}</span>
                              <span class="ls-pill ${tx.isPaid ? 'ls-pill-sehat' : 'ls-pill-waspada'}">
                                ${tx.isPaid ? 'Lunas' : 'Kasbon'}
                              </span>
                            </div>
                            <button
                              type="button"
                              data-wa-tx="${escapeHtml(tx.id)}"
                              class="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-[10px] text-[12px] font-medium transition-colors ${
                                tx.isPaid
                                  ? 'bg-brandSoft text-brand hover:bg-[#D1FAE5]'
                                  : 'bg-warnSoft text-warn hover:bg-[#FEF3C7]'
                              }"
                              title="${tx.isPaid ? 'Salin Nota WhatsApp' : 'Salin Pesan Tagih Kasbon WA'}"
                            >
                              <i data-lucide="message-circle" class="w-3.5 h-3.5" aria-hidden="true"></i>
                              <span>${tx.isPaid ? 'Nota WA' : 'Tagih WA'}</span>
                            </button>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </section>

      </div>
    </div>
  `;

  refreshIcons();

  // Channel toggle inside Performa Menu card
  container.querySelectorAll('[data-channel-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMenuChannel = btn.dataset.channelTab;
      container.querySelectorAll('[data-channel-tab]').forEach((b) => {
        const active = b.dataset.channelTab === selectedMenuChannel;
        b.setAttribute('aria-selected', active ? 'true' : 'false');
        b.classList.toggle('is-active', active);
      });
      const updatedList = menus
        .map((menu) => ({
          menu,
          metrics: calculateMenuMargin(menu, selectedMenuChannel, settings),
        }))
        .sort((a, b) => a.metrics.marginPercent - b.metrics.marginPercent)
        .slice(0, 5);
      const perfContainer = container.querySelector('#dashboard-menu-performance');
      if (perfContainer) {
        perfContainer.innerHTML = renderMenuPerformanceRows(updatedList);
      }
    });
  });

  // Internal navigation shortcuts
  container.querySelectorAll('[data-go-route]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.goRoute;
      if (target) navigate(target);
    });
  });

  // Quick WA Copy action for Nota / Tagih Kasbon
  container.querySelectorAll('[data-wa-tx]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const txId = btn.dataset.waTx;
      const tx = d.recentTx.find((t) => t.id === txId);
      if (!tx) return;
      const text = tx.isPaid ? buildWhatsAppNotaText(tx, settings) : buildWhatsAppTagihText(tx, settings);
      try {
        await copyTextToClipboard(text);
        showToast(tx.isPaid ? 'Nota WhatsApp disalin ke clipboard.' : 'Pesan tagih kasbon WA disalin ke clipboard.');
      } catch {
        showToast('Gagal menyalin teks ke clipboard.', 'warning');
      }
    });
  });
}
