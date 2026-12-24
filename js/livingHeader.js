/**
 * LabaSaji "Living Kitchen Header" (Strictly Additive Dashboard Component)
 * Clean flat-vector culinary bar scene that reacts live to today's revenue,
 * transaction count, daily profit target progress, and time-of-day lighting.
 * Zero external CDN dependencies, zero decorative star/sparkle icons.
 */

import { escapeHtml, formatRupiah, isWithinPeriod, refreshIcons } from './utils.js';
import { animateNumber } from './motionEngine.js';

const COLLAPSED_STORAGE_KEY = 'labasaji_living_header_collapsed_v1';
const MOOD_STORAGE_KEY = 'labasaji_living_header_mood_v1';

const VALID_MOODS = ['auto', 'pagi', 'siang', 'sore', 'malam'];

const MOOD_THEMES = {
  pagi: {
    label: 'Pagi',
    greeting: 'Selamat Pagi',
    skyTop: '#FFF8EA',
    skyBottom: '#FBE5BE',
    wallColor: '#FBF5EA',
    counterTop: '#E7D7C1',
    counterFront: '#D8C3A5',
    railColor: '#78716C',
    lampShade: '#047857',
    lampBulb: '#FDE68A',
    lampGlowOpacity: 0.08,
    windowBeamOpacity: 0.34,
    windowBeamColor: '#FEF3C7',
    kettleBody: '#1F2937',
    kettleAccent: '#047857',
    cupColor: '#FFFFFF',
    steamColor: '#A8A29E',
    glassStroke: '#78716C',
    glassFill: 'rgba(255,255,255,0.68)',
    liquidColor: '#059669',
    liquidHighlight: '#34D399',
    pillBarBg: 'rgba(255,255,255,0.86)',
    pillBarBorder: 'rgba(231,229,224,0.9)',
    pillText: '#52525B',
    pillActiveBg: '#047857',
    pillActiveText: '#FFFFFF',
    captionColor: '#57534E',
    isDark: false,
  },
  siang: {
    label: 'Siang',
    greeting: 'Selamat Siang',
    skyTop: '#F3FBF8',
    skyBottom: '#DCF1E9',
    wallColor: '#F6F8F7',
    counterTop: '#E5E7EB',
    counterFront: '#D4D4D8',
    railColor: '#71717A',
    lampShade: '#047857',
    lampBulb: '#F4F4F5',
    lampGlowOpacity: 0,
    windowBeamOpacity: 0.22,
    windowBeamColor: '#FFFFFF',
    kettleBody: '#18181B',
    kettleAccent: '#047857',
    cupColor: '#FFFFFF',
    steamColor: '#94A3B8',
    glassStroke: '#64748B',
    glassFill: 'rgba(255,255,255,0.75)',
    liquidColor: '#047857',
    liquidHighlight: '#10B981',
    pillBarBg: 'rgba(255,255,255,0.88)',
    pillBarBorder: 'rgba(231,229,224,0.95)',
    pillText: '#52525B',
    pillActiveBg: '#047857',
    pillActiveText: '#FFFFFF',
    captionColor: '#52525B',
    isDark: false,
  },
  sore: {
    label: 'Sore',
    greeting: 'Selamat Sore',
    skyTop: '#FFF1E6',
    skyBottom: '#F8CCA8',
    wallColor: '#FAF1E8',
    counterTop: '#E2CBB8',
    counterFront: '#CFAF96',
    railColor: '#78716C',
    lampShade: '#065F46',
    lampBulb: '#FDE68A',
    lampGlowOpacity: 0.14,
    windowBeamOpacity: 0.36,
    windowBeamColor: '#FED7AA',
    kettleBody: '#27272A',
    kettleAccent: '#047857',
    cupColor: '#FFFBEB',
    steamColor: '#B45309',
    glassStroke: '#78716C',
    glassFill: 'rgba(255,251,235,0.68)',
    liquidColor: '#047857',
    liquidHighlight: '#34D399',
    pillBarBg: 'rgba(255,255,255,0.86)',
    pillBarBorder: 'rgba(231,229,224,0.9)',
    pillText: '#52525B',
    pillActiveBg: '#047857',
    pillActiveText: '#FFFFFF',
    captionColor: '#57534E',
    isDark: false,
  },
  malam: {
    label: 'Malam',
    greeting: 'Selamat Malam',
    skyTop: '#1D2432',
    skyBottom: '#2B3548',
    wallColor: '#252E3F',
    counterTop: '#475569',
    counterFront: '#334155',
    railColor: '#94A3B8',
    lampShade: '#059669',
    lampBulb: '#FCD34D',
    lampGlowOpacity: 0.34,
    windowBeamOpacity: 0,
    windowBeamColor: '#FDE68A',
    kettleBody: '#0F172A',
    kettleAccent: '#10B981',
    cupColor: '#F8FAFC',
    steamColor: '#CBD5E1',
    glassStroke: '#CBD5E1',
    glassFill: 'rgba(248,250,252,0.16)',
    liquidColor: '#10B981',
    liquidHighlight: '#6EE7B7',
    pillBarBg: 'rgba(15,23,42,0.78)',
    pillBarBorder: 'rgba(148,163,184,0.28)',
    pillText: '#CBD5E1',
    pillActiveBg: '#10B981',
    pillActiveText: '#0F172A',
    captionColor: '#CBD5E1',
    isDark: true,
  },
};

function detectAutoMood(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour <= 10) return 'pagi';
  if (hour >= 11 && hour <= 14) return 'siang';
  if (hour >= 15 && hour <= 17) return 'sore';
  return 'malam';
}

function isCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function setCollapsed(val) {
  try {
    window.localStorage.setItem(COLLAPSED_STORAGE_KEY, val ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function getSelectedMoodPref() {
  try {
    const saved = window.localStorage.getItem(MOOD_STORAGE_KEY);
    if (saved && VALID_MOODS.includes(saved)) return saved;
  } catch {
    // ignore
  }
  return 'auto';
}

function setSelectedMoodPref(mood) {
  if (!VALID_MOODS.includes(mood)) return;
  try {
    window.localStorage.setItem(MOOD_STORAGE_KEY, mood);
  } catch {
    // ignore
  }
}

/**
 * Compute strictly read-only TODAY metrics for the Living Kitchen Header.
 */
function computeTodayKitchenMetrics(settings, transactions = []) {
  const todayTx = transactions.filter((tx) => isWithinPeriod(tx.date, 'today'));
  const txCount = todayTx.length;
  const todayRevenue = todayTx.reduce((sum, tx) => sum + (Number(tx.totalRevenue) || 0), 0);
  const todayProfit = todayTx.reduce((sum, tx) => sum + (Number(tx.netProfit) || 0), 0);

  const openDays = Math.max(1, Number(settings?.openDaysMonthly) || 25);
  const dailyTarget =
    Number(settings?.targetProfitDaily) > 0
      ? Math.round(Number(settings.targetProfitDaily))
      : Math.round((Number(settings?.targetProfitMonthly) || 7500000) / openDays);

  const targetProgress =
    dailyTarget > 0
      ? Math.min(100, Math.max(0, Math.round((todayProfit / dailyTarget) * 100)))
      : 0;

  let statusLabel = 'Baru Buka';
  let statusPillClass = 'ls-pill ls-pill-neutral';
  if (txCount === 0) {
    statusLabel = 'Baru Buka';
    statusPillClass = 'ls-pill ls-pill-neutral';
  } else if (targetProgress >= 100) {
    statusLabel = 'Target Tembus';
    statusPillClass = 'ls-pill ls-pill-sehat';
  } else if (targetProgress >= 50) {
    statusLabel = 'Lagi Gacor';
    statusPillClass = 'ls-pill ls-pill-sehat';
  } else {
    statusLabel = 'Mulai Ramai';
    statusPillClass = 'ls-pill ls-pill-info';
  }

  return {
    txCount,
    todayRevenue,
    todayProfit,
    dailyTarget,
    targetProgress,
    statusLabel,
    statusPillClass,
  };
}

/**
 * Build the clean flat-vector SVG scene of the culinary bar/kitchen counter.
 */
function buildKitchenSceneSvg({ theme, txCount, targetProgress }) {
  const visibleTickets = Math.min(9, Math.max(0, txCount));
  const steamActiveClass = txCount > 0 ? 'ls-kitchen-steam is-active' : 'ls-kitchen-steam is-idle';

  // Build dynamic order tickets hanging on the rail (x: 158..296)
  let ticketsSvg = '';
  if (visibleTickets === 0) {
    ticketsSvg = `
      <rect x="206" y="47" width="38" height="24" rx="3" fill="none" stroke="${theme.railColor}" stroke-width="1" stroke-dasharray="3 2" opacity="0.55" />
      <line x1="213" y1="56" x2="237" y2="56" stroke="${theme.railColor}" stroke-width="1.5" stroke-linecap="round" opacity="0.4" />
      <line x1="216" y1="62" x2="234" y2="62" stroke="${theme.railColor}" stroke-width="1.5" stroke-linecap="round" opacity="0.3" />
    `;
  } else {
    const startX = 160;
    const step = visibleTickets <= 5 ? 25 : 15;
    for (let i = 0; i < visibleTickets; i += 1) {
      const txX = startX + i * step;
      const tilt = i % 2 === 0 ? -1.5 : 1.5;
      const h = i % 3 === 0 ? 27 : 23;
      ticketsSvg += `
        <g transform="rotate(${tilt} ${txX + 9} 45)">
          <rect x="${txX}" y="45" width="19" height="${h}" rx="2.5" fill="#FFFFFF" stroke="#D6D3CD" stroke-width="0.9" />
          <rect x="${txX + 6}" y="42.5" width="7" height="4" rx="1" fill="#047857" />
          <line x1="${txX + 3.5}" y1="52" x2="${txX + 15.5}" y2="52" stroke="#52525B" stroke-width="1.4" stroke-linecap="round" opacity="0.7" />
          <line x1="${txX + 3.5}" y1="57" x2="${txX + 13}" y2="57" stroke="#A1A1AA" stroke-width="1.2" stroke-linecap="round" />
          <line x1="${txX + 3.5}" y1="62" x2="${txX + 14.5}" y2="62" stroke="#047857" stroke-width="1.3" stroke-linecap="round" opacity="0.85" />
        </g>
      `;
    }
  }

  // Daily Target Vessel liquid level (inner glass y: 54..116, height: 62)
  const vesselInnerTop = 54;
  const vesselInnerH = 62;
  const fillH = Math.round((Math.min(100, Math.max(0, targetProgress)) / 100) * vesselInnerH);
  const fillY = vesselInnerTop + (vesselInnerH - fillH);

  return `
    <svg
      viewBox="0 0 420 156"
      class="w-full h-full block select-none"
      role="img"
      aria-label="Ilustrasi suasana dapur LabaSaji"
    >
      <defs>
        <linearGradient id="ls-sky-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${theme.skyTop}" />
          <stop offset="100%" stop-color="${theme.skyBottom}" />
        </linearGradient>
        <radialGradient id="ls-lamp-glow" cx="50%" cy="0%" r="85%">
          <stop offset="0%" stop-color="#FDE68A" stop-opacity="0.95" />
          <stop offset="55%" stop-color="#FCD34D" stop-opacity="0.28" />
          <stop offset="100%" stop-color="#FCD34D" stop-opacity="0" />
        </radialGradient>
        <clipPath id="ls-target-glass-clip">
          <rect x="342" y="54" width="38" height="62" rx="6" />
        </clipPath>
      </defs>

      <!-- Back Wall / Sky Backdrop -->
      <rect x="0" y="0" width="420" height="156" fill="url(#ls-sky-grad)" />

      <!-- Subtle Architectural Window Frame (left-back) -->
      <rect x="18" y="14" width="92" height="72" rx="6" fill="${theme.wallColor}" opacity="${theme.isDark ? '0.28' : '0.55'}" stroke="${theme.railColor}" stroke-opacity="0.22" stroke-width="1" />
      <line x1="64" y1="14" x2="64" y2="86" stroke="${theme.railColor}" stroke-opacity="0.18" stroke-width="1" />
      <line x1="18" y1="50" x2="110" y2="50" stroke="${theme.railColor}" stroke-opacity="0.18" stroke-width="1" />

      <!-- Morning / Afternoon Sunlight Beam -->
      ${
        theme.windowBeamOpacity > 0
          ? `<polygon points="18,14 110,14 176,120 56,120" fill="${theme.windowBeamColor}" opacity="${theme.windowBeamOpacity}" />`
          : ''
      }

      <!-- Hanging Kitchen Pendant Lamp -->
      <g>
        <line x1="210" y1="0" x2="210" y2="16" stroke="${theme.railColor}" stroke-width="1.8" />
        ${
          theme.lampGlowOpacity > 0
            ? `<polygon points="196,28 224,28 278,124 142,124" fill="url(#ls-lamp-glow)" opacity="${theme.lampGlowOpacity}" />`
            : ''
        }
        <path d="M192 27 C192 17, 228 17, 228 27 Z" fill="${theme.lampShade}" />
        <ellipse cx="210" cy="27.5" rx="14" ry="3" fill="${theme.lampBulb}" />
      </g>

      <!-- Countertop Surface -->
      <rect x="0" y="116" width="420" height="10" fill="${theme.counterTop}" />
      <rect x="0" y="126" width="420" height="30" fill="${theme.counterFront}" />
      <line x1="0" y1="116" x2="420" y2="116" stroke="${theme.railColor}" stroke-opacity="0.22" stroke-width="1" />

      <!-- Culinary Brewer / Kettle + Steaming Cup (Left of Counter) -->
      <g>
        <!-- Compact Espresso / Kettle Unit -->
        <rect x="28" y="64" width="54" height="52" rx="7" fill="${theme.kettleBody}" />
        <rect x="28" y="64" width="54" height="12" rx="7" fill="${theme.kettleAccent}" />
        <rect x="35" y="82" width="40" height="24" rx="4" fill="${theme.wallColor}" opacity="0.92" />
        <circle cx="42" cy="70" r="2.2" fill="#FFFFFF" opacity="0.9" />
        <circle cx="50" cy="70" r="2.2" fill="#A7F3D0" opacity="0.9" />
        <rect x="49" y="82" width="12" height="5" rx="1.5" fill="${theme.kettleBody}" />

        <!-- Cup under spout -->
        <path d="M46 95 h18 v10 a5 5 0 0 1 -5 5 h-8 a5 5 0 0 1 -5 -5 z" fill="${theme.cupColor}" stroke="#D6D3CD" stroke-width="0.9" />
        <path d="M64 98 h3 a3 3 0 0 1 0 6 h-3" fill="none" stroke="#D6D3CD" stroke-width="1.3" />

        <!-- Serving Cup Beside Brewer -->
        <path d="M94 97 h22 v13 a6 6 0 0 1 -6 6 h-10 a6 6 0 0 1 -6 -6 z" fill="${theme.cupColor}" stroke="#D6D3CD" stroke-width="1" />
        <path d="M116 101 h4 a3.5 3.5 0 0 1 0 7 h-4" fill="none" stroke="#D6D3CD" stroke-width="1.4" />
        <rect x="92" y="114" width="26" height="2.5" rx="1.2" fill="${theme.kettleAccent}" opacity="0.7" />

        <!-- Animated Steam Curves -->
        <g class="${steamActiveClass}" fill="none" stroke="${theme.steamColor}" stroke-width="1.8" stroke-linecap="round">
          <path class="ls-steam-1" d="M99 91 C97 85, 102 81, 100 74" />
          <path class="ls-steam-2" d="M105 90 C103 83, 108 78, 106 70" />
          <path class="ls-steam-3" d="M111 91 C109 86, 114 82, 112 75" />
        </g>
      </g>

      <!-- INTERACTIVE SHORTCUT 1: Order Ticket Rail -> Tab Kasir -->
      <g
        data-living-go="kasir"
        role="button"
        tabindex="0"
        class="ls-kitchen-hotspot"
        aria-label="Buka Kasir — ${txCount} transaksi hari ini"
      >
        <title>Klik untuk buka Kasir (${txCount} transaksi hari ini)</title>
        <rect x="148" y="34" width="160" height="56" rx="10" fill="transparent" class="ls-hotspot-bg" />
        <!-- Steel Rail -->
        <rect x="152" y="41" width="152" height="5" rx="2.5" fill="${theme.railColor}" />
        <circle cx="157" cy="43.5" r="1.5" fill="#FFFFFF" opacity="0.6" />
        <circle cx="299" cy="43.5" r="1.5" fill="#FFFFFF" opacity="0.6" />
        ${ticketsSvg}
        <text x="228" y="84" text-anchor="middle" font-size="9" font-weight="600" fill="${theme.captionColor}" opacity="0.88" font-family="Poppins, sans-serif">
          Nota Hari Ini (${txCount}) &rarr;
        </text>
      </g>

      <!-- INTERACTIVE SHORTCUT 2: Daily Target Vessel -> Tab Simulasi -->
      <g
        data-living-go="simulasi"
        role="button"
        tabindex="0"
        class="ls-kitchen-hotspot"
        aria-label="Target Cuan Harian ${targetProgress}% — Klik untuk buka Simulasi"
      >
        <title>Target Cuan Harian ${targetProgress}% — Klik untuk buka Simulasi &amp; BEP</title>
        <rect x="328" y="42" width="66" height="82" rx="10" fill="transparent" class="ls-hotspot-bg" />
        <!-- Glass Body -->
        <rect x="342" y="54" width="38" height="62" rx="6" fill="${theme.glassFill}" stroke="${theme.glassStroke}" stroke-width="1.6" />
        <!-- Dynamic Liquid Fill -->
        <g clip-path="url(#ls-target-glass-clip)">
          <rect
            x="342"
            y="${fillY}"
            width="38"
            height="${fillH}"
            fill="${theme.liquidColor}"
            class="ls-target-liquid"
          />
          ${
            fillH > 4
              ? `<rect x="342" y="${fillY}" width="38" height="3.5" fill="${theme.liquidHighlight}" opacity="0.85" />`
              : ''
          }
        </g>
        <!-- Measurement Graduation Marks -->
        <line x1="346" y1="70" x2="353" y2="70" stroke="${theme.glassStroke}" stroke-width="1.1" opacity="0.6" />
        <line x1="346" y1="85" x2="356" y2="85" stroke="${theme.glassStroke}" stroke-width="1.1" opacity="0.6" />
        <line x1="346" y1="100" x2="353" y2="100" stroke="${theme.glassStroke}" stroke-width="1.1" opacity="0.6" />
        <!-- Target % Label -->
        <text x="361" y="49" text-anchor="middle" font-size="9.5" font-weight="700" fill="${theme.captionColor}" font-family="Poppins, sans-serif">
          ${targetProgress}%
        </text>
      </g>
    </svg>
  `;
}

/**
 * Mount the Living Kitchen Header cleanly into a Dashboard container element.
 */
export function mountLivingKitchenHeader(mountEl, { settings, transactions = [], navigate }) {
  if (!mountEl) return;

  const metrics = computeTodayKitchenMetrics(settings, transactions);
  const bizName = settings?.businessName || 'Usaha Kuliner Anda';

  let hasAnimatedInitial = false;

  function render() {
    const collapsed = isCollapsed();
    const moodPref = getSelectedMoodPref();
    const resolvedMood = moodPref === 'auto' ? detectAutoMood() : moodPref;
    const theme = MOOD_THEMES[resolvedMood] || MOOD_THEMES.siang;

    if (collapsed) {
      mountEl.innerHTML = `
        <section class="ls-bento-tile h-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 bg-surface" aria-label="Ringkasan Dapur Hari Ini">
          <div class="flex flex-wrap items-center gap-2.5 min-w-0 text-[13px]">
            <span class="font-semibold text-ink truncate">${escapeHtml(bizName)}</span>
            <span class="text-inkMuted" aria-hidden="true">&bull;</span>
            <span class="text-inkSecondary tabular-nums">
              Omzet hari ini: <strong class="text-ink">${formatRupiah(metrics.todayRevenue)}</strong> (${metrics.txCount} trx)
            </span>
            <span class="${metrics.statusPillClass}">${escapeHtml(metrics.statusLabel)}</span>
          </div>
          <button
            type="button"
            id="btn-living-expand"
            class="ls-btn-secondary !min-h-[36px] px-3.5 text-[12px] shrink-0"
          >
            <i data-lucide="chevron-down" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
            <span>Tampilkan Dapur</span>
          </button>
        </section>
      `;

      refreshIcons();
      mountEl.querySelector('#btn-living-expand')?.addEventListener('click', () => {
        setCollapsed(false);
        render();
      });
      return;
    }

    const moodButtons = [
      { key: 'auto', label: 'Auto' },
      { key: 'pagi', label: 'Pagi' },
      { key: 'siang', label: 'Siang' },
      { key: 'sore', label: 'Sore' },
      { key: 'malam', label: 'Malam' },
    ];

    mountEl.innerHTML = `
      <section class="ls-bento-tile h-full p-5 bg-surface relative overflow-hidden flex flex-col justify-center" aria-label="Living Kitchen Header">
        <!-- Top-Right Collapse Button -->
        <button
          type="button"
          id="btn-living-collapse"
          class="absolute top-3.5 right-3.5 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-[10px] border border-borderDefault bg-surface/95 text-[11px] font-medium text-inkMuted hover:text-ink hover:bg-subtle transition-colors"
          title="Lipat tampilan dapur"
        >
          <span>Lipat</span>
          <i data-lucide="chevron-up" class="w-3.5 h-3.5" aria-hidden="true"></i>
        </button>

        <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <!-- Left Side: Live Today Business Summary -->
          <div class="md:col-span-5 space-y-2.5 pr-14 md:pr-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-[12px] font-medium text-inkMuted">${escapeHtml(theme.greeting)},</span>
              <span class="${metrics.statusPillClass}">${escapeHtml(metrics.statusLabel)}</span>
            </div>

            <h2 class="text-[18px] lg:text-[20px] font-semibold text-ink tracking-tight leading-snug truncate">
              ${escapeHtml(bizName)}
            </h2>

            <div class="pt-0.5">
              <p class="text-[11px] font-medium text-inkMuted uppercase tracking-wide">Omzet Hari Ini</p>
              <div class="flex flex-wrap items-baseline gap-2 mt-0.5 tabular-nums">
                <span id="living-omzet-value" class="text-[24px] lg:text-[26px] font-bold text-ink tracking-tight leading-none">
                  ${formatRupiah(metrics.todayRevenue)}
                </span>
                <span class="text-[12px] font-medium text-inkSecondary">
                  ${metrics.txCount} transaksi
                </span>
              </div>
            </div>

            <p class="text-[11.5px] text-inkMuted tabular-nums">
              Target harian: <strong class="text-brand font-semibold">${metrics.targetProgress}%</strong> dari ${formatRupiah(metrics.dailyTarget)}
            </p>
          </div>

          <!-- Right Side: Clean Vector Kitchen Viewport -->
          <div class="md:col-span-7 relative rounded-[14px] border border-borderDefault overflow-hidden h-[156px] sm:h-[172px]">
            ${buildKitchenSceneSvg({
              theme,
              txCount: metrics.txCount,
              targetProgress: metrics.targetProgress,
            })}

            <!-- Mood Lighting Switcher Pills (Bottom-Right inside viewport) -->
            <div
              class="absolute bottom-2 right-2 inline-flex items-center gap-0.5 p-0.5 rounded-full border backdrop-blur-sm"
              style="background-color: ${theme.pillBarBg}; border-color: ${theme.pillBarBorder};"
              role="group"
              aria-label="Pilih pencahayaan waktu dapur"
            >
              ${moodButtons
                .map((m) => {
                  const active = moodPref === m.key;
                  return `
                    <button
                      type="button"
                      data-living-mood="${m.key}"
                      aria-pressed="${active ? 'true' : 'false'}"
                      class="px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors whitespace-nowrap"
                      style="${
                        active
                          ? `background-color: ${theme.pillActiveBg}; color: ${theme.pillActiveText};`
                          : `color: ${theme.pillText};`
                      }"
                    >
                      ${m.label}
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      </section>
    `;

    refreshIcons();

    if (!hasAnimatedInitial) {
      hasAnimatedInitial = true;
      const omzetEl = mountEl.querySelector('#living-omzet-value');
      if (omzetEl && metrics.todayRevenue > 0) {
        animateNumber(omzetEl, metrics.todayRevenue, { duration: 550 });
      }
    }

    mountEl.querySelector('#btn-living-collapse')?.addEventListener('click', () => {
      setCollapsed(true);
      render();
    });

    mountEl.querySelectorAll('[data-living-mood]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMood = btn.dataset.livingMood;
        if (nextMood) {
          setSelectedMoodPref(nextMood);
          render();
        }
      });
    });

    mountEl.querySelectorAll('[data-living-go]').forEach((el) => {
      const goTarget = () => {
        const target = el.getAttribute('data-living-go');
        if (target && typeof navigate === 'function') {
          navigate(target);
        }
      };
      el.addEventListener('click', goTarget);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          goTarget();
        }
      });
    });
  }

  render();
}
