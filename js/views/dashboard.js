/**
 * LabaSaji Dashboard View
 * Onboarding Empty State + 12-Column Crisp Culinary Bento Grid.
 */

import { getAll, getSettings, put, shareOrDownloadBackupJSON } from '../db.js';
import { PRESET_META, getPresetData, loadPresetIntoDB } from '../presets.js';
import { showNotaModal } from './kasirPos.js';
import { computeMenuEngineeringMatrix } from '../simEngine.js';
import { openMenuMatrixModal } from './menuMatrix.js';
import { openMonthlyReportModal } from '../reports.js';
import { openDailyClosingModal } from '../storeExtras.js';
import { mountLivingKitchenHeader } from '../livingHeader.js';
import { isPro } from '../license.js';
import {
  isStandaloneMode,
  isDashboardInstallBannerDismissed,
  dismissDashboardInstallBanner,
  triggerInstallApp,
} from '../pwaInstall.js';
import { isCashierModeActive } from '../pinAuth.js';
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
  const presetCards = PRESET_META.map((preset) => {
    const presetData = getPresetData(preset.id);
    const menuCount = Array.isArray(presetData?.menus) ? presetData.menus.length : 0;
    const ingCount = Array.isArray(presetData?.ingredients) ? presetData.ingredients.length : 0;
    const bullets = Array.isArray(preset.bullets) && preset.bullets.length > 0
      ? preset.bullets
      : [preset.subtitle];

    return `
      <article class="relative overflow-hidden rounded-[16px] border border-borderDefault bg-surface flex flex-col justify-between transition-colors hover:border-borderStrong">
        <!-- Subtle warm top accent bar -->
        <div class="h-1 w-full shrink-0" style="background-color: ${escapeHtml(preset.accentBarColor || '#E7E5E0')};" aria-hidden="true"></div>

        <div class="p-5 flex-1 flex flex-col">
          <!-- Card top row: Category icon + 1-Klik Demo badge -->
          <div class="flex items-center justify-between gap-2">
            <span
              class="w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0"
              style="background-color: ${escapeHtml(preset.iconBoxBg || '#ECFDF5')}; color: ${escapeHtml(preset.iconBoxColor || '#047857')};"
            >
              <i data-lucide="${escapeHtml(preset.icon)}" class="w-5 h-5" aria-hidden="true"></i>
            </span>
            <span class="px-2.5 py-1 rounded-full border border-borderDefault bg-surface text-[11px] font-medium text-inkSecondary whitespace-nowrap">
              1-Klik Demo
            </span>
          </div>

          <!-- Title & Business Name -->
          <div class="mt-4 pb-3 border-b border-borderDefault">
            <h2 class="text-[15.5px] font-semibold text-ink leading-snug">${escapeHtml(preset.title)}</h2>
            <p class="text-[12.5px] font-medium text-inkMuted mt-0.5">${escapeHtml(preset.businessName)}</p>
          </div>

          <!-- Sample Menu Bullets -->
          <ul class="my-3.5 space-y-1.5 text-[12.5px] text-inkSecondary flex-1">
            ${bullets
              .map(
                (item) => `
                  <li class="flex items-start gap-2 leading-snug">
                    <span class="w-1.5 h-1.5 rounded-full bg-inkMuted/60 shrink-0 mt-1.5" aria-hidden="true"></span>
                    <span>${escapeHtml(item)}</span>
                  </li>
                `
              )
              .join('')}
          </ul>

          <!-- Real Preset Summary Chips (Single Line) -->
          <div class="flex items-center flex-nowrap gap-1.5 mb-4 pt-1 overflow-hidden">
            <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] bg-subtle border border-borderDefault text-[10px] font-medium text-inkSecondary tabular-nums whitespace-nowrap shrink-0">
              <i data-lucide="utensils-crossed" class="w-2.5 h-2.5 text-inkMuted shrink-0" aria-hidden="true"></i>
              <span>${menuCount} Menu</span>
            </span>
            <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] bg-subtle border border-borderDefault text-[10px] font-medium text-inkSecondary tabular-nums whitespace-nowrap shrink-0">
              <i data-lucide="package" class="w-2.5 h-2.5 text-inkMuted shrink-0" aria-hidden="true"></i>
              <span>${ingCount} Bahan</span>
            </span>
            <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] bg-brandSoft/70 border border-[#A7F3D0] text-[10px] font-medium text-brand whitespace-nowrap shrink-0">
              <i data-lucide="bar-chart-2" class="w-2.5 h-2.5 text-brand shrink-0" aria-hidden="true"></i>
              <span>HPP Terhitung</span>
            </span>
          </div>

          <!-- Primary CTA Button -->
          <button
            type="button"
            data-load-preset="${escapeHtml(preset.id)}"
            class="ls-btn-primary w-full !min-h-[40px] text-[13px] font-semibold"
          >
            <span>Muat Data Contoh</span>
            <i data-lucide="arrow-right" class="w-4 h-4" aria-hidden="true"></i>
          </button>
        </div>
      </article>
    `;
  }).join('');

  return `
    <section class="max-w-5xl mx-auto py-3 lg:py-8">
      <div class="ls-card p-5 sm:p-8 lg:p-10">
        <!-- Welcome Header + Standalone Local/Privacy Card -->
        <div class="flex flex-col lg:flex-row lg:items-start justify-between gap-4 lg:gap-6">
          <div class="min-w-0">
            <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-borderDefault bg-surface text-[12px] font-medium text-inkSecondary">
              <span class="w-2 h-2 rounded-full bg-brand shrink-0" aria-hidden="true"></span>
              <span>Offline-First PWA &bull; Data Tersimpan di Perangkat</span>
            </span>
            <h1 class="text-[24px] lg:text-[28px] font-semibold text-ink tracking-tight leading-snug mt-3.5">
              Selamat datang di LabaSaji
            </h1>
            <p class="text-[14px] text-inkSecondary mt-2 leading-relaxed max-w-2xl">
              Pantau HPP resep, cek keamanan margin GoFood/GrabFood/ShopeeFood, dan kontrol kas harian langsung dari perangkat Anda. Pilih contoh usaha kuliner di bawah ini untuk melihat cara kerjanya dalam 1 klik.
            </p>
          </div>

          <!-- Standalone Compact Privacy/Offline Info Box -->
          <div class="inline-flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-borderDefault bg-subtle/40 shrink-0 self-start">
            <span class="w-8 h-8 rounded-[8px] bg-brandSoft text-brand flex items-center justify-center shrink-0">
              <i data-lucide="lock" class="w-4 h-4" aria-hidden="true"></i>
            </span>
            <div class="leading-tight">
              <p class="text-[12.5px] font-semibold text-ink">100% Lokal &amp; Privat</p>
              <p class="text-[11px] text-inkMuted mt-0.5">Tidak Perlu Internet</p>
            </div>
          </div>
        </div>

        <!-- 3 Preset Demo Cards -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mt-7">
          ${presetCards}
        </div>

        <!-- Welcome Card Footer -->
        <div class="mt-7 pt-5 border-t border-borderDefault flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-start sm:items-center gap-2 text-[12px] text-inkMuted">
            <i data-lucide="info" class="w-4 h-4 text-inkMuted shrink-0 mt-0.5 sm:mt-0" aria-hidden="true"></i>
            <span>Data preset bisa direset atau diganti kapan saja melalui menu Pengaturan.</span>
          </div>
          <button type="button" id="btn-start-empty" class="ls-btn-secondary !min-h-[38px] text-[13px] px-4 shrink-0 self-start sm:self-auto">
            <i data-lucide="plus" class="w-4 h-4 text-inkSecondary" aria-hidden="true"></i>
            <span>Mulai dari Kosong</span>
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

function computeDashboardData({ settings, ingredients, menus, transactions, expenses = [], period }) {
  const periodTx = transactions
    .filter((tx) => isWithinPeriod(tx.date, period))
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  const periodExpenses = expenses
    .filter((exp) => isWithinPeriod(exp.date, period))
    .reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);

  const totalRevenue = periodTx.reduce((sum, tx) => sum + (Number(tx.totalRevenue) || 0), 0);
  const totalNetProfit = periodTx.reduce((sum, tx) => sum + (Number(tx.netProfit) || 0), 0);
  const realNetProfit = totalNetProfit - periodExpenses;
  const avgMargin = totalRevenue > 0 ? (totalNetProfit / totalRevenue) * 100 : 0;

  const offlineRevenue = periodTx
    .filter((tx) => tx.channel === 'offline')
    .reduce((sum, tx) => sum + (Number(tx.totalRevenue) || 0), 0);
  const ojolRevenue = totalRevenue - offlineRevenue;
  const offlineShare = totalRevenue > 0 ? Math.round((offlineRevenue / totalRevenue) * 100) : 0;
  const ojolShare = totalRevenue > 0 ? 100 - offlineShare : 0;

  // Target Cuan (syncs with targetProfitDaily set from Simulasi -> Target & BEP)
  const openDays = Math.max(1, Number(settings.openDaysMonthly) || 25);
  const dailyTarget =
    Number(settings.targetProfitDaily) > 0
      ? Math.round(Number(settings.targetProfitDaily))
      : Math.round((Number(settings.targetProfitMonthly) || 7500000) / openDays);
  let periodTarget = dailyTarget;
  if (period === 'week') periodTarget = dailyTarget * 7;
  if (period === 'month') periodTarget = Number(settings.targetProfitMonthly) || dailyTarget * openDays;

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
  const unpaidKasbonList = transactions.filter((tx) => !tx.isPaid);
  const unpaidKasbonCount = unpaidKasbonList.length;
  const unpaidKasbonTotal = unpaidKasbonList.reduce((sum, tx) => sum + (Number(tx.totalRevenue) || 0), 0);

  return {
    periodTx,
    periodExpenses,
    totalRevenue,
    totalNetProfit,
    realNetProfit,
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
    unpaidKasbonTotal,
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

export async function renderDashboardView(container, { period, navigate, onDataChanged, onOpenUpgrade }) {
  const [settings, ingredients, menus, transactions, expenses] = await Promise.all([
    getSettings(),
    getAll('ingredients'),
    getAll('menus'),
    getAll('transactions'),
    getAll('expenses'),
  ]);

  const isBrandNewEmpty = menus.length === 0 && ingredients.length === 0 && !settings.startedEmpty;
  document.body.classList.toggle('ls-onboarding-mode', isBrandNewEmpty);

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
  const d = computeDashboardData({ settings, ingredients, menus, transactions, expenses, period });
  const matrix = computeMenuEngineeringMatrix({ menus, transactions, settings, channelKey: selectedMenuChannel });
  const isEmptyWorkspace = menus.length === 0 && ingredients.length === 0;

  // Backup reminder: show subtly if user has data and hasn't backed up in > 7 days
  const hasUserData = menus.length > 0 || transactions.length > 0 || ingredients.length > 0;
  const lastBackupMs = settings.lastBackupAt ? new Date(settings.lastBackupAt).getTime() : 0;
  const needsBackupReminder = hasUserData && (!lastBackupMs || Date.now() - lastBackupMs > 7 * 24 * 60 * 60 * 1000);

  // Smart Install Banner: show thin dismissible strip only when NOT standalone, NOT dismissed, NOT locked
  const showInstallBanner = !isStandaloneMode() && !isDashboardInstallBannerDismissed() && !isCashierModeActive();

  const channelTabs = [
    { key: 'offline', label: 'Offline' },
    { key: 'gofood', label: 'GoFood' },
    { key: 'grabfood', label: 'GrabFood' },
    { key: 'shopeefood', label: 'ShopeeFood' },
  ];

  container.innerHTML = `
    <div class="space-y-4">
      ${
        showInstallBanner
          ? `
            <div id="dash-install-banner" class="ls-card px-4 py-2.5 flex items-center justify-between gap-2.5 bg-brandSoft/50 border-[#A7F3D0]">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-7 h-7 rounded-[8px] bg-brand text-white flex items-center justify-center shrink-0">
                  <i data-lucide="smartphone" class="w-3.5 h-3.5" aria-hidden="true"></i>
                </span>
                <p class="text-[12px] text-ink truncate sm:whitespace-normal">
                  <strong>Pasang LabaSaji ke Layar Utama HP</strong> &mdash; akses 1 ketukan &amp; tetap jalan offline.
                </p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" id="btn-dash-install-app" class="ls-btn-primary !min-h-[32px] text-[12px] px-3">
                  Pasang
                </button>
                <button type="button" id="btn-dash-dismiss-install" class="w-8 h-8 rounded-[8px] text-inkMuted hover:bg-surface hover:text-ink flex items-center justify-center" aria-label="Tutup banner pasang aplikasi" title="Tutup">
                  <i data-lucide="x" class="w-4 h-4" aria-hidden="true"></i>
                </button>
              </div>
            </div>
          `
          : ''
      }

      <!-- Living Kitchen Header (Strictly Additive Interactive Scene) -->
      <div id="living-kitchen-header-mount"></div>

      <!-- Page Header (Desktop concise context) -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
        <div>
          <h1 class="text-[20px] lg:text-[22px] font-semibold text-ink tracking-tight leading-tight">
            Radar Anti-Boncos
          </h1>
          <p class="text-[13px] text-inkMuted mt-0.5">
            Ringkasan profit, margin menu, dan stok dapur ${escapeHtml(settings.businessName)} (${escapeHtml(periodLabel)}).
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          ${
            d.unpaidKasbonCount > 0
              ? `<button type="button" data-go-route="kasir" class="ls-pill ls-pill-waspada tabular-nums">${d.unpaidKasbonCount} Kasbon Belum Lunas</button>`
              : ''
          }
          <button type="button" id="btn-dash-daily-closing" class="ls-btn-secondary !min-h-[36px] text-[12px] px-3" title="Kirim ringkasan tutup toko hari ini ke WhatsApp">
            <i data-lucide="message-circle" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
            <span>Tutup Toko (WA)</span>
          </button>
          <button type="button" id="btn-dash-monthly-report" class="ls-btn-secondary !min-h-[36px] text-[12px] px-3">
            <i data-lucide="file-text" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
            <span>Rapor Bulanan (PDF)</span>
          </button>
        </div>
      </div>

      ${
        needsBackupReminder
          ? `
            <div class="ls-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-subtle/60">
              <div class="flex items-center gap-2.5 text-[12px] text-inkSecondary">
                <i data-lucide="shield-check" class="w-4 h-4 text-brand shrink-0" aria-hidden="true"></i>
                <span>
                  Data tersimpan lokal di browser ini. ${
                    settings.lastBackupAt
                      ? `Backup terakhir lebih dari 7 hari lalu.`
                      : `Anda belum pernah membuat cadangan JSON.`
                  }
                </span>
              </div>
              <button type="button" id="btn-dash-backup-now" class="ls-btn-secondary !min-h-[34px] text-[12px] px-3 shrink-0 self-start sm:self-auto">
                <i data-lucide="share-2" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                <span>Backup Sekarang</span>
              </button>
            </div>
          `
          : ''
      }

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
            <p class="text-[11px] text-inkMuted mt-1 leading-snug">
              Omzet &minus; HPP &minus; Potongan Channel${d.periodExpenses > 0 ? ` &bull; Pengeluaran ${formatRupiah(d.periodExpenses)} (Riil ${formatRupiah(d.realNetProfit)})` : ''}
            </p>
            ${
              d.unpaidKasbonTotal > 0
                ? `<p class="text-[11px] text-warn mt-1 tabular-nums leading-snug">Termasuk kasbon belum lunas ${formatRupiah(d.unpaidKasbonTotal)} (belum jadi uang tunai di laci).</p>`
                : ''
            }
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
          <div class="flex flex-col gap-3 pb-3 border-b border-borderDefault">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 class="text-[15px] font-semibold text-ink">Performa Menu &amp; Margin</h2>
                <p class="text-[12px] text-inkMuted mt-0.5">Diurutkan dari margin paling tipis agar risiko boncos langsung terlihat.</p>
              </div>
              <div class="ls-segmented self-start sm:self-auto shrink-0 overflow-x-auto max-w-full" role="tablist" aria-label="Pilih Channel Penjualan">
                ${channelTabs
                  .map(
                    (tab) => `
                      <button
                        type="button"
                        role="tab"
                        data-channel-tab="${tab.key}"
                        aria-selected="${selectedMenuChannel === tab.key ? 'true' : 'false'}"
                        class="ls-segmented-btn !text-[11px] !px-2.5 !py-1 ${selectedMenuChannel === tab.key ? 'is-active' : ''}"
                      >
                        ${tab.label}
                      </button>
                    `
                  )
                  .join('')}
              </div>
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
                                  Sisa ${Number(ing.stock) || 0} ${escapeHtml(ing.usageUnit)} (min ${Number(ing.minStock) || 0})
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

        <!-- ROW 4: Matriks Menu 2x2 ("Andalan vs Beban") -->
        <section class="ls-card p-4 lg:p-5 lg:col-span-12">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-borderDefault">
            <div>
              <h2 class="text-[15px] font-semibold text-ink">Matriks Menu 2x2: Andalan vs Beban</h2>
              <p class="text-[12px] text-inkMuted mt-0.5">
                ${
                  matrix.hasEnoughTx
                    ? 'Pengelompokan menu berdasarkan margin profit dan volume penjualan.'
                    : 'Analisis awal berbasis margin — klasifikasi laris/sepi makin akurat setelah minimal 3 transaksi.'
                }
              </p>
            </div>
            <button type="button" id="btn-open-menu-matrix" class="ls-btn-ghost self-start sm:self-auto shrink-0">
              <span>Lihat Detail Matriks</span>
              <i data-lucide="arrow-right" class="w-4 h-4" aria-hidden="true"></i>
            </button>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3 mt-3">
            ${['andalan', 'harta', 'kuda', 'beban']
              .map((key) => {
                const q = matrix.quadrants[key];
                return `
                  <button
                    type="button"
                    data-open-matrix-card
                    class="p-3.5 rounded-[12px] border border-borderDefault bg-surface hover:border-borderStrong text-left transition-colors flex flex-col justify-between gap-2"
                  >
                    <div class="flex items-center justify-between gap-1.5 w-full">
                      <span class="text-[13px] font-semibold text-ink">${escapeHtml(q.title)}</span>
                      <span class="${q.pillClass} tabular-nums">${q.items.length}</span>
                    </div>
                    <p class="text-[11px] text-inkMuted leading-snug">${escapeHtml(q.subtitle)}</p>
                  </button>
                `;
              })
              .join('')}
          </div>
        </section>

      </div>
    </div>
  `;

  refreshIcons();

  // Mount Living Kitchen Header (strictly additive, read-only today metrics)
  mountLivingKitchenHeader(container.querySelector('#living-kitchen-header-mount'), {
    settings,
    transactions,
    navigate,
  });

  // Smart Install Banner actions
  container.querySelector('#btn-dash-install-app')?.addEventListener('click', () => {
    triggerInstallApp();
  });
  container.querySelector('#btn-dash-dismiss-install')?.addEventListener('click', () => {
    dismissDashboardInstallBanner();
    container.querySelector('#dash-install-banner')?.remove();
  });

  // 1-Click Laporan Tutup Toko (WA)
  container.querySelector('#btn-dash-daily-closing')?.addEventListener('click', () => {
    openDailyClosingModal({ settings, transactions, expenses, ingredients });
  });

  // Rapor Bulanan (PDF A4) — Pro Feature
  container.querySelector('#btn-dash-monthly-report')?.addEventListener('click', () => {
    if (!isPro()) {
      if (onOpenUpgrade) {
        onOpenUpgrade('Rapor Bisnis Bulanan (Cetak PDF 1 Halaman A4) tersedia di LabaSaji Pro.');
      }
      return;
    }
    openMonthlyReportModal({ settings, transactions, expenses });
  });

  // 1-Click Backup JSON from Reminder Banner (Web Share -> WA/Drive, fallback download)
  container.querySelector('#btn-dash-backup-now')?.addEventListener('click', async () => {
    try {
      const res = await shareOrDownloadBackupJSON({ preferShare: true });
      if (res.cancelled) return;
      if (res.method === 'share') {
        showToast('File backup siap dikirim ke WA sendiri atau Google Drive.');
      } else {
        showToast('File backup tersimpan. Simpan salinannya ke WA sendiri atau Google Drive agar aman.');
      }
      await onDataChanged();
    } catch (err) {
      showToast(err.message || 'Gagal membuat backup.', 'danger');
    }
  });

  // Open Full 2x2 Menu Matrix Modal — Pro Feature
  const openMatrix = () => {
    if (!isPro()) {
      if (onOpenUpgrade) {
        onOpenUpgrade('Matriks Menu 2x2 (Andalan vs Beban) tersedia di LabaSaji Pro.');
      }
      return;
    }
    openMenuMatrixModal({ menus, transactions, settings, initialChannel: selectedMenuChannel });
  };
  container.querySelector('#btn-open-menu-matrix')?.addEventListener('click', openMatrix);
  container.querySelectorAll('[data-open-matrix-card]').forEach((btn) => btn.addEventListener('click', openMatrix));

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

  // Quick WA action for Nota / Tagih Kasbon
  container.querySelectorAll('[data-wa-tx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const txId = btn.dataset.waTx;
      const tx = d.recentTx.find((t) => t.id === txId);
      if (!tx) return;
      showNotaModal(tx, settings, {
        title: tx.isPaid ? 'Nota WhatsApp' : 'Tagih Kasbon via WhatsApp',
      });
    });
  });
}
