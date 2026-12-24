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
import {
  animateNumber,
  applyBentoStagger,
  animateScaleBars,
  animateDonutCharts,
  animateRadarPolygons,
  animateLiquidTubes,
  initSlidingPillGroup,
  triggerTargetCelebration,
} from '../motionEngine.js';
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

/**
 * Crisp flat-vector culinary thumbnail SVG (zero emoji, zero external assets).
 */
function buildMenuThumbnailSvg(menu) {
  const name = `${menu?.name || ''} ${menu?.category || ''}`.toLowerCase();

  if (name.includes('matcha') || name.includes('greentea') || name.includes('green tea') || name.includes('teh')) {
    return `
      <svg viewBox="0 0 36 36" class="w-9 h-9 shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="10" fill="#ECFDF5" />
        <path d="M11 11 h14 l-1.5 16 a3 3 0 0 1 -3 2.5 h-5 a3 3 0 0 1 -3 -2.5 z" fill="#FFFFFF" stroke="#059669" stroke-width="1.3" />
        <path d="M12.2 16 h11.6 l-1 10.5 a2 2 0 0 1 -2 1.8 h-5.6 a2 2 0 0 1 -2 -1.8 z" fill="#34D399" />
        <rect x="10" y="9" width="16" height="3" rx="1.5" fill="#047857" />
        <line x1="20" y1="5" x2="18.5" y2="11" stroke="#047857" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    `;
  }

  if (name.includes('croissant') || name.includes('roti') || name.includes('bakery') || name.includes('cake') || name.includes('pastry') || name.includes('cookies') || name.includes('donat') || name.includes('brownies')) {
    return `
      <svg viewBox="0 0 36 36" class="w-9 h-9 shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="10" fill="#FFFBEB" />
        <path d="M8 22 C8 14, 15 11, 18 11 C21 11, 28 14, 28 22 C28 24.5, 25.5 25.5, 23 24.5 C21 23.5, 19.5 23, 18 23 C16.5 23, 15 23.5, 13 24.5 C10.5 25.5, 8 24.5, 8 22 Z" fill="#F59E0B" stroke="#B45309" stroke-width="1.2" />
        <path d="M14 12.5 C13.5 16, 13.5 19.5, 14.5 23" fill="none" stroke="#B45309" stroke-width="1.2" stroke-linecap="round" opacity="0.7" />
        <path d="M22 12.5 C22.5 16, 22.5 19.5, 21.5 23" fill="none" stroke="#B45309" stroke-width="1.2" stroke-linecap="round" opacity="0.7" />
      </svg>
    `;
  }

  if (name.includes('bowl') || name.includes('nasi') || name.includes('ayam') || name.includes('geprek') || name.includes('mie') || name.includes('soto') || name.includes('bakso') || name.includes('makanan')) {
    return `
      <svg viewBox="0 0 36 36" class="w-9 h-9 shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="10" fill="#FFF7ED" />
        <path d="M8 18 h20 a10 10 0 0 1 -20 0 z" fill="#EA580C" />
        <ellipse cx="18" cy="18" rx="10" ry="3.2" fill="#FED7AA" stroke="#C2410C" stroke-width="1.1" />
        <circle cx="15" cy="17" r="2.2" fill="#F59E0B" />
        <circle cx="20.5" cy="17.2" r="2" fill="#10B981" />
        <rect x="13" y="27" width="10" height="2.2" rx="1.1" fill="#9A3412" />
      </svg>
    `;
  }

  if (name.includes('kopi') || name.includes('coffee') || name.includes('espresso') || name.includes('latte') || name.includes('americano') || name.includes('cappuccino') || name.includes('aren') || name.includes('oat')) {
    return `
      <svg viewBox="0 0 36 36" class="w-9 h-9 shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="10" fill="#F5F3EF" />
        <path d="M11 12 h14 l-1.5 15 a3 3 0 0 1 -3 2.5 h-5 a3 3 0 0 1 -3 -2.5 z" fill="#FFFFFF" stroke="#78716C" stroke-width="1.2" />
        <path d="M12.2 17.5 h11.6 l-1 9 a2 2 0 0 1 -2 1.8 h-5.6 a2 2 0 0 1 -2 -1.8 z" fill="#92400E" opacity="0.88" />
        <path d="M12 15 h12 v3 h-12 z" fill="#FDE68A" opacity="0.85" />
        <rect x="10" y="9.5" width="16" height="3" rx="1.5" fill="#44403C" />
      </svg>
    `;
  }

  return `
    <svg viewBox="0 0 36 36" class="w-9 h-9 shrink-0" aria-hidden="true">
      <rect x="0" y="0" width="36" height="36" rx="10" fill="#ECFDF5" />
      <circle cx="18" cy="19" r="9.5" fill="#FFFFFF" stroke="#047857" stroke-width="1.4" />
      <circle cx="18" cy="19" r="5.5" fill="#D1FAE5" />
      <path d="M18 8 v2.5" stroke="#047857" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  `;
}

/**
 * Interactive SVG Donut Chart for Total Omzet & Channel (Offline vs Ojol).
 */
function buildOmzetDonutSvg({ offlineShare, ojolShare, activeChannelFilter = 'all' }) {
  const r = 38;
  const circ = +(2 * Math.PI * r).toFixed(2); // ~238.76
  const hasData = offlineShare + ojolShare > 0;
  const offLen = hasData ? (offlineShare / 100) * circ : 0;
  const ojolLen = hasData ? (ojolShare / 100) * circ : 0;

  const offOffset = +(circ - offLen).toFixed(2);
  const ojolOffset = +(circ - ojolLen).toFixed(2);
  const ojolRotate = -90 + (offlineShare / 100) * 360;

  const offOpacity = activeChannelFilter === 'ojol' ? '0.28' : '1';
  const ojolOpacity = activeChannelFilter === 'offline' ? '0.28' : '1';

  return `
    <svg viewBox="0 0 104 104" class="w-[96px] h-[96px] sm:w-[104px] sm:h-[104px] shrink-0" role="img" aria-label="Proporsi Omzet Offline ${offlineShare}% dan Ojol ${ojolShare}%">
      <defs>
        <linearGradient id="ls-donut-off" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#10B981" />
          <stop offset="100%" stop-color="#047857" />
        </linearGradient>
        <linearGradient id="ls-donut-ojol" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#60A5FA" />
          <stop offset="100%" stop-color="#2563EB" />
        </linearGradient>
      </defs>
      <!-- Base Track -->
      <circle cx="52" cy="52" r="${r}" fill="none" stroke="#EEF1EF" stroke-width="13" />
      ${
        hasData
          ? `
            <!-- Offline Segment (Emerald) -->
            <circle
              cx="52"
              cy="52"
              r="${r}"
              fill="none"
              stroke="url(#ls-donut-off)"
              stroke-width="13"
              stroke-linecap="butt"
              stroke-dasharray="${circ}"
              stroke-dashoffset="${circ}"
              data-donut-circumference="${circ}"
              data-donut-offset="${offOffset}"
              transform="rotate(-90 52 52)"
              opacity="${offOpacity}"
              class="ls-donut-seg"
            />
            <!-- Ojol Segment (Blue) -->
            <circle
              cx="52"
              cy="52"
              r="${r}"
              fill="none"
              stroke="url(#ls-donut-ojol)"
              stroke-width="13"
              stroke-linecap="butt"
              stroke-dasharray="${circ}"
              stroke-dashoffset="${circ}"
              data-donut-circumference="${circ}"
              data-donut-offset="${ojolOffset}"
              transform="rotate(${ojolRotate.toFixed(1)} 52 52)"
              opacity="${ojolOpacity}"
              class="ls-donut-seg"
            />
          `
          : ''
      }
      <circle cx="52" cy="52" r="28" fill="#FFFFFF" />
      <text x="52" y="50" text-anchor="middle" font-size="11" font-weight="700" fill="#18181B" font-family="Poppins, sans-serif">
        ${activeChannelFilter === 'offline' ? `${offlineShare}%` : activeChannelFilter === 'ojol' ? `${ojolShare}%` : hasData ? '100%' : '0%'}
      </text>
      <text x="52" y="61" text-anchor="middle" font-size="8" font-weight="500" fill="#71717A" font-family="Poppins, sans-serif">
        ${activeChannelFilter === 'offline' ? 'Offline' : activeChannelFilter === 'ojol' ? 'Ojol' : 'Total'}
      </text>
    </svg>
  `;
}

/**
 * True 3-Axis Polar Spider Radar Chart SVG (Sehat / Waspada / Boncos).
 */
function buildHealthRadarSvg({ sehatPct, waspadaPct, boncosPct }) {
  const cx = 105;
  const cy = 90;
  const maxR = 52;
  // Angles: Top (-90deg), Bottom-Right (30deg), Bottom-Left (150deg)
  const angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
  const ptAt = (angle, radius) => [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];

  const rings = [0.25, 0.5, 0.75, 1].map((scale) => {
    const pts = angles.map((a) => ptAt(a, maxR * scale).map((n) => n.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="#E2E8F0" stroke-width="1" />`;
  });

  const spokes = angles.map((a) => {
    const [x2, y2] = ptAt(a, maxR);
    return `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#E2E8F0" stroke-width="1" />`;
  });

  // Plot actual percentages (clamp min radius 10% so triangle stays legible)
  const vals = [sehatPct, waspadaPct, boncosPct].map((pct) => {
    const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    return clamped === 0 ? 0.1 : Math.max(0.22, clamped / 100);
  });

  const targetCoords = angles.map((a, idx) => ptAt(a, maxR * vals[idx]));
  const targetPointsStr = targetCoords.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const centerPointsStr = `${cx},${cy} ${cx},${cy} ${cx},${cy}`;

  const dotColors = ['#047857', '#D97706', '#BE123C'];

  return `
    <svg viewBox="0 0 210 166" class="w-full max-w-[210px] h-auto mx-auto block select-none" role="img" aria-label="Radar Spider Kesehatan Menu: Sehat ${sehatPct}%, Waspada ${waspadaPct}%, Boncos ${boncosPct}%">
      <defs>
        <linearGradient id="ls-radar-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#10B981" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#F59E0B" stop-opacity="0.22" />
        </linearGradient>
      </defs>

      <!-- Concentric Triangular Grid -->
      ${rings.join('')}
      ${spokes.join('')}

      <!-- Animated Data Polygon -->
      <polygon
        points="${centerPointsStr}"
        data-radar-points="${targetPointsStr}"
        data-radar-cx="${cx}"
        data-radar-cy="${cy}"
        fill="url(#ls-radar-fill)"
        stroke="#047857"
        stroke-width="2"
        stroke-linejoin="round"
      />

      <!-- Vertex Dots -->
      ${targetCoords
        .map(
          ([vx, vy], idx) =>
            `<circle cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="3.4" fill="${dotColors[idx]}" stroke="#FFFFFF" stroke-width="1.3" />`
        )
        .join('')}

      <!-- Axis Labels -->
      <text x="${cx}" y="22" text-anchor="middle" font-size="9.5" font-weight="600" fill="#18181B" font-family="Poppins, sans-serif">Sehat (&ge;35%)</text>
      <text x="166" y="132" text-anchor="middle" font-size="9" font-weight="600" fill="#52525B" font-family="Poppins, sans-serif">Waspada</text>
      <text x="166" y="143" text-anchor="middle" font-size="8" font-weight="500" fill="#71717A" font-family="Poppins, sans-serif">(20–34%)</text>
      <text x="44" y="132" text-anchor="middle" font-size="9" font-weight="600" fill="#52525B" font-family="Poppins, sans-serif">Boncos</text>
      <text x="44" y="143" text-anchor="middle" font-size="8" font-weight="500" fill="#71717A" font-family="Poppins, sans-serif">(&lt;20%)</text>
    </svg>
  `;
}

/**
 * 3D Glassmorphic Liquid Tubes for Amplop Laba.
 */
function buildAmplopLiquidTubes(envelopes) {
  const palette = {
    modal: {
      cardBg: 'linear-gradient(180deg, #F0FDF4 0%, #FFFFFF 100%)',
      cardBorder: '#BBF7D0',
      bodyGrad: 'linear-gradient(180deg, #34D399 0%, #059669 100%)',
      topColor: '#6EE7B7',
      barColor: '#059669',
    },
    owner: {
      cardBg: 'linear-gradient(180deg, #EFF6FF 0%, #FFFFFF 100%)',
      cardBorder: '#BFDBFE',
      bodyGrad: 'linear-gradient(180deg, #60A5FA 0%, #2563EB 100%)',
      topColor: '#93C5FD',
      barColor: '#2563EB',
    },
    emergency: {
      cardBg: 'linear-gradient(180deg, #FFFBEB 0%, #FFFFFF 100%)',
      cardBorder: '#FDE68A',
      bodyGrad: 'linear-gradient(180deg, #FBBF24 0%, #D97706 100%)',
      topColor: '#FDE68A',
      barColor: '#D97706',
    },
  };

  return `
    <div class="grid grid-cols-3 gap-2">
      ${envelopes
        .map((env) => {
          const p = palette[env.key] || palette.modal;
          const levelScale = Math.max(0.18, Math.min(1, (Number(env.pct) || 0) / 72));
          return `
            <div
              class="rounded-[14px] p-2 sm:p-2.5 border flex flex-col justify-between gap-2 min-w-0"
              style="background:${p.cardBg}; border-color:${p.cardBorder};"
            >
              <div class="min-w-0">
                <p class="text-[10.5px] sm:text-[11px] font-semibold text-ink leading-tight truncate">${escapeHtml(env.label)}</p>
                <p class="text-[10px] text-inkMuted tabular-nums mt-0.5">${env.pct}%</p>
              </div>

              <!-- 3D Glassmorphic Cylinder Container -->
              <div class="relative h-[54px] sm:h-[58px] w-full rounded-[10px] bg-white/75 border border-white/90 overflow-hidden flex items-end shadow-inner" aria-hidden="true">
                <div
                  data-liquid-scale="${levelScale.toFixed(3)}"
                  class="ls-liquid-fill relative w-full h-full rounded-b-[9px]"
                  style="background:${p.bodyGrad}; transform: scaleY(0.05);"
                >
                  <div class="ls-liquid-wave absolute -top-1.5 inset-x-0 h-3 rounded-[100%]" style="background:${p.topColor}; opacity:0.9;"></div>
                </div>
              </div>

              <div class="min-w-0">
                <p
                  data-odometer="${Math.round(env.amount)}"
                  class="text-[10.5px] sm:text-[12px] font-bold text-ink tabular-nums tracking-tight whitespace-nowrap"
                >
                  ${formatRupiah(env.amount)}
                </p>
                <div class="w-full h-1 rounded-full bg-black/5 overflow-hidden mt-1" aria-hidden="true">
                  <div class="h-full rounded-full" style="width:${Math.max(15, env.pct)}%; background:${p.barColor};"></div>
                </div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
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
          const barRatio =
            metrics.marginPercent <= 0 ? 0.05 : Math.max(0.08, Math.min(1, metrics.marginPercent / 75));
          const barColor =
            metrics.status === 'sehat'
              ? 'bg-brand'
              : metrics.status === 'waspada'
                ? 'bg-warn'
                : 'bg-danger';
          return `
            <div class="py-3 flex items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                ${buildMenuThumbnailSvg(menu)}
                <div class="min-w-0">
                  <p class="text-[13.5px] font-semibold text-ink truncate">${escapeHtml(menu.name)}</p>
                  <p class="text-[11.5px] text-inkMuted tabular-nums mt-0.5 truncate">
                    HPP ${formatRupiah(metrics.hpp)} &bull; Net ${formatRupiah(metrics.netProfit)}/porsi
                  </p>
                </div>
              </div>
              <div class="flex flex-col items-end gap-1.5 shrink-0">
                <div class="flex items-center gap-2">
                  <span class="text-[13.5px] font-semibold text-ink tabular-nums">${formatRupiah(metrics.price)}</span>
                  <span class="${badge.pillClass} tabular-nums min-w-[50px] justify-center">
                    ${formatPercent(metrics.marginPercent, { showSign: true })}
                  </span>
                </div>
                <div class="w-24 sm:w-28 h-1.5 rounded-full bg-subtle overflow-hidden" aria-hidden="true">
                  <div class="ls-bar-scale-fill h-full w-full rounded-full ${barColor}" data-scale-bar="${barRatio.toFixed(4)}" style="transform: scaleX(0);"></div>
                </div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

export async function renderDashboardView(container, { period, navigate, onDataChanged, onPeriodChange, onOpenUpgrade }) {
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

  const periodTabs = [
    { key: 'today', label: 'Hari Ini' },
    { key: 'week', label: 'Minggu Ini' },
    { key: 'month', label: 'Bulan Ini' },
  ];

  const totalMenusForRadar = Math.max(1, menus.length);
  const sehatPct = Math.round((d.sehatCount / totalMenusForRadar) * 100);
  const waspadaPct = Math.round((d.waspadaCount / totalMenusForRadar) * 100);
  const boncosPct = menus.length > 0 ? Math.max(0, 100 - sehatPct - waspadaPct) : 0;
  const healthScore =
    menus.length > 0
      ? Math.round((d.sehatCount * 100 + d.waspadaCount * 65 + d.boncosCount * 15) / menus.length)
      : 0;
  const healthGrade =
    menus.length === 0 ? 'Belum ada menu' : healthScore >= 80 ? 'Baik' : healthScore >= 60 ? 'Cukup' : 'Perlu Evaluasi';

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
                <button type="button" id="btn-dash-install-app" class="ls-btn-primary ls-spring-press !min-h-[34px] text-[12px] px-3">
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

      <!-- Compact Header Bar: Title + Single Sliding Period Pill + Quick Actions -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 min-w-0">
          <div class="min-w-0">
            <h1 class="text-[20px] lg:text-[22px] font-semibold text-ink tracking-tight leading-tight">
              Radar Anti-Boncos
            </h1>
            <p class="text-[12.5px] text-inkMuted mt-0.5 truncate">
              ${escapeHtml(settings.businessName)} &bull; Periode ${escapeHtml(periodLabel)}
            </p>
          </div>

          <!-- Single Sliding Segmented Pill Period Filter -->
          <div
            id="dash-period-pills"
            class="ls-sliding-pills self-start sm:self-auto shrink-0"
            role="tablist"
            aria-label="Filter Periode Dashboard"
          >
            <span class="ls-sliding-pill-thumb" aria-hidden="true"></span>
            ${periodTabs
              .map(
                (pt) => `
                  <button
                    type="button"
                    role="tab"
                    data-dash-period="${pt.key}"
                    aria-selected="${period === pt.key ? 'true' : 'false'}"
                    class="ls-sliding-pill-btn ${period === pt.key ? 'is-active' : ''}"
                  >
                    ${pt.label}
                  </button>
                `
              )
              .join('')}
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          ${
            d.unpaidKasbonCount > 0
              ? `<button type="button" data-go-route="kasir" class="ls-pill ls-pill-waspada ls-spring-press tabular-nums !min-h-[36px] px-3">${d.unpaidKasbonCount} Kasbon Belum Lunas</button>`
              : ''
          }
          <button type="button" id="btn-dash-daily-closing" class="ls-btn-secondary ls-spring-press !min-h-[38px] text-[12px] px-3.5" title="Kirim ringkasan tutup toko hari ini ke WhatsApp">
            <i data-lucide="message-circle" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
            <span>Tutup Toko (WA)</span>
          </button>
          <button type="button" id="btn-dash-monthly-report" class="ls-btn-secondary ls-spring-press !min-h-[38px] text-[12px] px-3.5">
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
              <button type="button" id="btn-dash-backup-now" class="ls-btn-secondary ls-spring-press !min-h-[36px] text-[12px] px-3 shrink-0 self-start sm:self-auto">
                <i data-lucide="share-2" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                <span>Backup Sekarang</span>
              </button>
            </div>
          `
          : ''
      }

      ${isEmptyWorkspace ? renderEmptyDashboardBanner() : ''}

      <!-- 12-Column Asymmetric Interactive Bento Grid -->
      <div id="dash-bento-grid" class="grid grid-cols-2 lg:grid-cols-12 gap-3.5 sm:gap-4">

        <!-- ROW 1 (HERO ROW): 8 col Living Kitchen Hero + 4 col Estimasi Profit Bersih -->
        <div id="living-kitchen-header-mount" data-bento-tile class="col-span-2 lg:col-span-8"></div>

        <!-- Estimasi Profit Bersih (Apple/Linear Style, 4 col) -->
        <article id="dash-profit-target-tile" data-bento-tile class="ls-bento-tile relative p-5 col-span-2 lg:col-span-4 flex flex-col justify-between gap-4">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[13px] font-semibold text-ink">Estimasi Profit Bersih</span>
            <span class="ls-pill ${d.avgMargin >= 35 ? 'ls-pill-sehat' : d.avgMargin >= 20 ? 'ls-pill-waspada' : 'ls-pill-neutral'} tabular-nums">
              ${d.avgMargin > 0 ? '+' : ''}${Math.round(d.avgMargin)}% Margin
            </span>
          </div>

          <div class="space-y-1.5">
            <p
              data-odometer="${Math.round(d.totalNetProfit)}"
              class="text-[30px] lg:text-[32px] font-bold text-ink tracking-tight leading-none tabular-nums"
            >
              ${formatRupiah(d.totalNetProfit)}
            </p>
            <p class="text-[12px] text-inkSecondary tabular-nums">
              Target <strong class="font-semibold text-ink">${formatRupiah(d.periodTarget)}</strong> &middot; Tercapai <strong class="font-semibold text-brand">${d.targetProgress}%</strong>
            </p>
            ${
              d.periodExpenses > 0
                ? `<p class="text-[11px] text-inkMuted tabular-nums leading-snug">Pengeluaran ${formatRupiah(d.periodExpenses)} &bull; Riil ${formatRupiah(d.realNetProfit)}</p>`
                : ''
            }
            ${
              d.unpaidKasbonTotal > 0
                ? `<p class="text-[11px] text-warn tabular-nums leading-snug">Termasuk kasbon belum lunas ${formatRupiah(d.unpaidKasbonTotal)}.</p>`
                : ''
            }
          </div>

          <div class="space-y-4">
            <div class="w-full h-2.5 rounded-full bg-subtle overflow-hidden" role="progressbar" aria-valuenow="${d.targetProgress}" aria-valuemin="0" aria-valuemax="100" aria-label="Progress Target Cuan">
              <div class="ls-bar-scale-fill rounded-full bg-[#10B981]" data-scale-bar="${(d.targetProgress / 100).toFixed(3)}"></div>
            </div>

            <div class="pt-3 border-t border-borderDefault grid grid-cols-2 gap-3 tabular-nums">
              <div>
                <span class="text-[11px] font-medium text-inkMuted block">Offline</span>
                <strong class="text-[14px] font-semibold text-ink">${formatRupiah(d.offlineRevenue)}</strong>
              </div>
              <div>
                <span class="text-[11px] font-medium text-inkMuted block">Ojol</span>
                <strong class="text-[14px] font-semibold text-ink">${formatRupiah(d.ojolRevenue)}</strong>
              </div>
            </div>
          </div>
        </article>

        <!-- ROW 2 (INTERACTIVE ANALYTICS BENTO ROW): 4 : 4 : 4 -->
        <!-- Tile A: Total Omzet & Channel (Interactive SVG Donut Chart) -->
        <article id="dash-omzet-tile" data-bento-tile class="ls-bento-tile p-5 col-span-2 lg:col-span-4 flex flex-col justify-between gap-4">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[13.5px] font-semibold text-ink">Total Omzet &amp; Channel</span>
            <span class="ls-pill ls-pill-neutral tabular-nums">${d.periodTx.length} trx</span>
          </div>

          <div class="flex items-center justify-between gap-4">
            <div id="dash-omzet-donut-wrap">
              ${buildOmzetDonutSvg({ offlineShare: d.offlineShare, ojolShare: d.ojolShare, activeChannelFilter: 'all' })}
            </div>
            <div class="flex-1 min-w-0 space-y-2.5 text-[12px] tabular-nums">
              <div class="space-y-0.5">
                <div class="flex items-center gap-1.5 font-semibold text-ink">
                  <span class="w-2.5 h-2.5 rounded-full bg-[#10B981] shrink-0" aria-hidden="true"></span>
                  <span>Offline</span>
                </div>
                <p class="text-inkMuted pl-4">${formatRupiah(d.offlineRevenue)} &middot; <strong class="text-ink">${d.offlineShare}%</strong></p>
              </div>
              <div class="space-y-0.5">
                <div class="flex items-center gap-1.5 font-semibold text-ink">
                  <span class="w-2.5 h-2.5 rounded-full bg-[#3B82F6] shrink-0" aria-hidden="true"></span>
                  <span>Ojol</span>
                </div>
                <p class="text-inkMuted pl-4">${formatRupiah(d.ojolRevenue)} &middot; <strong class="text-ink">${d.ojolShare}%</strong></p>
              </div>
            </div>
          </div>

          <div class="pt-3 border-t border-borderDefault flex flex-wrap items-center justify-between gap-2">
            <p
              id="dash-omzet-value"
              data-odometer="${Math.round(d.totalRevenue)}"
              class="text-[20px] font-bold text-ink tracking-tight tabular-nums"
            >
              ${formatRupiah(d.totalRevenue)}
            </p>
            <div class="inline-flex items-center gap-1.5" role="group" aria-label="Sorot channel omzet">
              <button
                type="button"
                data-omzet-filter="ojol"
                class="ls-spring-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-borderDefault bg-surface text-[11px] font-semibold text-inkSecondary hover:border-borderStrong transition-colors"
              >
                <i data-lucide="bike" class="w-3.5 h-3.5 text-info" aria-hidden="true"></i>
                <span>Ojol</span>
              </button>
              <button
                type="button"
                data-omzet-filter="offline"
                class="ls-spring-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-borderDefault bg-surface text-[11px] font-semibold text-inkSecondary hover:border-borderStrong transition-colors"
              >
                <i data-lucide="store" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                <span>Dine-in</span>
              </button>
            </div>
          </div>
        </article>

        <!-- Tile B: Radar Kesehatan Menu (True 3-Axis Polar Spider Chart) -->
        <article data-bento-tile class="ls-bento-tile p-5 col-span-2 lg:col-span-4 flex flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="text-[13.5px] font-semibold text-ink">Radar Kesehatan Menu</h2>
              <p class="text-[11.5px] text-inkMuted tabular-nums mt-0.5">
                ${menus.length > 0 ? `Kesehatan Menu: ${healthGrade} &bull; Skor ${healthScore}/100` : 'Belum ada data menu'}
              </p>
            </div>
            <span class="ls-pill ls-pill-neutral tabular-nums shrink-0">${menus.length} menu</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-12 items-center gap-2">
            <div class="sm:col-span-7">
              ${buildHealthRadarSvg({ sehatPct, waspadaPct, boncosPct })}
            </div>
            <div class="sm:col-span-5 flex sm:flex-col flex-wrap justify-between gap-2 text-[11.5px] tabular-nums">
              <div class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full bg-brand shrink-0" aria-hidden="true"></span>
                <span class="font-semibold text-brand">${d.sehatCount} Sehat</span>
                <span class="text-inkMuted">(${sehatPct}%)</span>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full bg-warn shrink-0" aria-hidden="true"></span>
                <span class="font-semibold text-warn">${d.waspadaCount} Waspada</span>
                <span class="text-inkMuted">(${waspadaPct}%)</span>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full bg-danger shrink-0" aria-hidden="true"></span>
                <span class="font-semibold text-inkSecondary">${d.boncosCount} Boncos</span>
                <span class="text-inkMuted">(${boncosPct}%)</span>
              </div>
            </div>
          </div>

          <div class="pt-2 border-t border-borderDefault flex items-center justify-end">
            <button type="button" data-go-route="dapur" class="ls-btn-secondary ls-spring-press !min-h-[36px] px-3 text-[12px]">
              <span>Cek Menu Rawan</span>
              <i data-lucide="arrow-right" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
            </button>
          </div>
        </article>

        <!-- Tile C: Amplop Laba (3D Glassmorphic Liquid Tubes) -->
        <article data-bento-tile class="ls-bento-tile p-5 col-span-2 lg:col-span-4 flex flex-col justify-between gap-3">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-[13.5px] font-semibold text-ink">Amplop Laba ${escapeHtml(periodLabel)}</h2>
            <span class="text-[12px] font-semibold text-brand tabular-nums">${formatRupiah(Math.max(0, d.totalNetProfit))}</span>
          </div>

          ${buildAmplopLiquidTubes(d.envelopes)}
        </article>

        <!-- ROW 3 (FULL 12-COL BENTO): Performa Menu & Margin -->
        <section data-bento-tile class="ls-bento-tile p-5 col-span-2 lg:col-span-12 flex flex-col">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-borderDefault">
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

          <div id="dashboard-menu-performance" class="flex-1 mt-1">
            ${renderMenuPerformanceRows(d.menuPerformance)}
          </div>
        </section>

        <!-- ROW 4 (OPERATIONAL BENTO ROW): 5 col Peringatan Dapur + 7 col Transaksi & Kasbon Terbaru -->
        <section data-bento-tile class="ls-bento-tile p-5 col-span-2 lg:col-span-5 flex flex-col justify-between gap-3.5">
          <div>
            <div class="flex items-center justify-between gap-2 mb-2.5">
              <h2 class="text-[15px] font-semibold text-ink">Peringatan Dapur</h2>
              ${
                d.lowStockAll.length > 0
                  ? `<span class="ls-pill ls-pill-boncos tabular-nums">${d.lowStockAll.length} Stok Kritis</span>`
                  : `<span class="ls-pill ls-pill-sehat">Stok Aman</span>`
              }
            </div>

            ${
              d.lowStockTop.length === 0
                ? `<p class="text-[13px] text-inkSecondary py-1.5">Semua stok bahan baku masih di atas batas minimum.</p>`
                : `<div class="divide-y divide-borderDefault">
                    ${d.lowStockTop
                      .map((ing) => {
                        const isOut = Number(ing.stock) <= 0;
                        return `
                          <div class="py-2 flex items-center justify-between gap-2">
                            <div class="min-w-0">
                              <p class="text-[13px] font-medium text-ink truncate">${escapeHtml(ing.name)}</p>
                              <p class="text-[11.5px] text-inkMuted tabular-nums">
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

          <button type="button" data-go-route="belanja" class="ls-btn-secondary ls-spring-press w-full !min-h-[38px] text-[12.5px]">
            <span>Buka Daftar Belanja</span>
            <i data-lucide="arrow-right" class="w-4 h-4" aria-hidden="true"></i>
          </button>
        </section>

        <!-- Transaksi & Kasbon Terbaru (7 col) -->
        <section data-bento-tile class="ls-bento-tile p-5 col-span-2 lg:col-span-7 flex flex-col">
          <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-borderDefault">
            <div>
              <h2 class="text-[15px] font-semibold text-ink">Transaksi &amp; Kasbon Terbaru</h2>
              <p class="text-[11.5px] text-inkMuted">Periode ${escapeHtml(periodLabel)}</p>
            </div>
            <button type="button" data-go-route="kasir" class="ls-btn-ghost !px-2 text-[12px] shrink-0">
              <span>Lihat Semua</span>
              <i data-lucide="arrow-right" class="w-3.5 h-3.5" aria-hidden="true"></i>
            </button>
          </div>

          ${
            d.recentTx.length === 0
              ? `<div class="py-6 text-center">
                  <p class="text-[13px] font-medium text-inkSecondary">Belum ada transaksi (${escapeHtml(periodLabel)}).</p>
                  <p class="text-[11.5px] text-inkMuted mt-1">Catat penjualan di tab Kasir atau ganti periode.</p>
                </div>`
              : `<div class="divide-y divide-borderDefault mt-1">
                  ${d.recentTx
                    .slice(0, 4)
                    .map((tx) => {
                      const itemSummary = (tx.items || [])
                        .map((i) => `${i.qty}x ${i.name}`)
                        .join(', ');
                      const customerSuffix = !tx.isPaid && tx.customerName ? ` (${tx.customerName})` : '';
                      return `
                        <div class="py-2.5 flex items-center justify-between gap-2.5">
                          <div class="min-w-0">
                            <p class="text-[13px] font-medium text-ink truncate">
                              ${escapeHtml(itemSummary)}${escapeHtml(customerSuffix)}
                            </p>
                            <div class="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-inkMuted tabular-nums">
                              <span>${formatDate(tx.date, 'time')}</span>
                              <span aria-hidden="true">&bull;</span>
                              <span class="${getChannelBadgeClass(tx.channel)} !text-[10px] !py-0 !px-1.5">${escapeHtml(getChannelLabel(tx.channel))}</span>
                              <span class="font-semibold text-ink">${formatRupiah(tx.totalRevenue)}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            data-wa-tx="${escapeHtml(tx.id)}"
                            class="ls-spring-press inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-[10px] text-[11px] font-semibold shrink-0 transition-colors ${
                              tx.isPaid
                                ? 'bg-brandSoft text-brand hover:bg-[#D1FAE5]'
                                : 'bg-warnSoft text-warn hover:bg-[#FEF3C7]'
                            }"
                            title="${tx.isPaid ? 'Buka Nota WhatsApp' : 'Tagih Kasbon via WA'}"
                          >
                            <i data-lucide="message-circle" class="w-3.5 h-3.5" aria-hidden="true"></i>
                            <span>${tx.isPaid ? 'Nota' : 'Tagih'}</span>
                          </button>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </section>

        <!-- ROW 5 (STRATEGY BENTO ROW): 12 col Matriks Menu 2x2 -->
        <section data-bento-tile class="ls-bento-tile p-5 col-span-2 lg:col-span-12">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3.5 border-b border-borderDefault">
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

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-3.5">
            ${['andalan', 'harta', 'kuda', 'beban']
              .map((key) => {
                const q = matrix.quadrants[key];
                return `
                  <button
                    type="button"
                    data-open-matrix-card
                    class="ls-bento-interactive ls-spring-press p-4 text-left flex flex-col justify-between gap-2"
                  >
                    <div class="flex items-center justify-between gap-1.5 w-full">
                      <span class="text-[13.5px] font-semibold text-ink">${escapeHtml(q.title)}</span>
                      <span class="${q.pillClass} tabular-nums">${q.items.length}</span>
                    </div>
                    <p class="text-[11.5px] text-inkMuted leading-snug">${escapeHtml(q.subtitle)}</p>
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

  // Mount Living Kitchen Hero Tile (strictly additive, read-only today metrics)
  mountLivingKitchenHeader(container.querySelector('#living-kitchen-header-mount'), {
    settings,
    transactions,
    navigate,
  });

  // Global Motion Engine: Staggered Bento Entrance, Odometer, ScaleX Bars, Donut, Radar Spider, Liquid Tubes
  const bentoGrid = container.querySelector('#dash-bento-grid');
  applyBentoStagger(bentoGrid, { stepMs: 40 });
  animateScaleBars(bentoGrid);
  animateDonutCharts(bentoGrid);
  animateRadarPolygons(bentoGrid, { duration: 750 });
  animateLiquidTubes(bentoGrid);

  container.querySelectorAll('[data-odometer]').forEach((el) => {
    const val = Number(el.dataset.odometer) || 0;
    if (val !== 0) {
      animateNumber(el, val, { duration: 650 });
    }
  });

  if (d.targetProgress >= 100 && d.periodTarget > 0) {
    triggerTargetCelebration(container.querySelector('#dash-profit-target-tile'));
  }

  // Interactive Omzet Donut Channel Filter Toggle (Ojol / Dine-in)
  let omzetChannelFilter = 'all';
  const omzetDonutWrap = container.querySelector('#dash-omzet-donut-wrap');
  const omzetValueEl = container.querySelector('#dash-omzet-value');
  container.querySelectorAll('[data-omzet-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const clicked = btn.dataset.omzetFilter;
      omzetChannelFilter = omzetChannelFilter === clicked ? 'all' : clicked;
      container.querySelectorAll('[data-omzet-filter]').forEach((b) => {
        const isActive = b.dataset.omzetFilter === omzetChannelFilter;
        b.classList.toggle('border-brand', isActive);
        b.classList.toggle('bg-brandSoft', isActive);
        b.classList.toggle('text-brand', isActive);
      });
      if (omzetDonutWrap) {
        omzetDonutWrap.innerHTML = buildOmzetDonutSvg({
          offlineShare: d.offlineShare,
          ojolShare: d.ojolShare,
          activeChannelFilter: omzetChannelFilter,
        });
        animateDonutCharts(omzetDonutWrap);
      }
      if (omzetValueEl) {
        const targetAmount =
          omzetChannelFilter === 'offline'
            ? d.offlineRevenue
            : omzetChannelFilter === 'ojol'
              ? d.ojolRevenue
              : d.totalRevenue;
        animateNumber(omzetValueEl, targetAmount, { duration: 420 });
      }
    });
  });

  // Sliding Period Pill interaction
  const periodPillGroup = container.querySelector('#dash-period-pills');
  const repositionPeriodThumb = initSlidingPillGroup(periodPillGroup);
  periodPillGroup?.querySelectorAll('[data-dash-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextPeriod = btn.dataset.dashPeriod;
      if (!nextPeriod || nextPeriod === period) return;
      periodPillGroup.querySelectorAll('[data-dash-period]').forEach((b) => {
        const active = b.dataset.dashPeriod === nextPeriod;
        b.setAttribute('aria-selected', active ? 'true' : 'false');
        b.classList.toggle('is-active', active);
      });
      repositionPeriodThumb();
      if (typeof onPeriodChange === 'function') {
        window.setTimeout(() => onPeriodChange(nextPeriod), 140);
      }
    });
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
        animateScaleBars(perfContainer);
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
