/**
 * LabaSaji "Living Kitchen Hero Tile" (2.5D Clean Flat-Vector SVG + Continuous Motion)
 * Reacts live to today's real IndexedDB revenue, transaction count, daily profit target progress,
 * and local time-of-day lighting (Pagi / Siang / Sore / Malam).
 * Zero external CDN dependencies, zero emoji icons, zero hardcoded business metrics.
 */

import { escapeHtml, formatRupiah, isWithinPeriod, refreshIcons } from './utils.js';
import { animateNumber, celebrateTarget } from './motionEngine.js';

const COLLAPSED_STORAGE_KEY = 'labasaji_living_header_collapsed_v2';
const MOOD_STORAGE_KEY = 'labasaji_living_header_mood_v1';
const VALID_MOODS = ['auto', 'pagi', 'siang', 'sore', 'malam'];

const MOOD_THEMES = {
  pagi: {
    label: 'Pagi',
    greeting: 'Selamat Pagi',
    wallTop: '#FFF8EB',
    wallBottom: '#F8E7C9',
    floorColor: '#EFE4D2',
    woodTop: '#D9A773',
    woodSide: '#BA8551',
    woodDark: '#8D5F33',
    steelLight: '#E7E5E4',
    steelMid: '#CBD5E1',
    steelDark: '#64748B',
    doorGlow: '#FEF3C7',
    sunBeamOpacity: 0.36,
    sunBeamColor: '#FDE68A',
    lampShade: '#047857',
    lampBulb: '#FEF08A',
    lampGlowOpacity: 0.14,
    steamColor: '#A8A29E',
    overlayText: '#18181B',
    overlaySub: '#52525B',
    isDark: false,
  },
  siang: {
    label: 'Siang',
    greeting: 'Selamat Siang',
    wallTop: '#F9F7F2',
    wallBottom: '#EFECE3',
    floorColor: '#E8E4DA',
    woodTop: '#D7A36E',
    woodSide: '#B8824D',
    woodDark: '#8C5E31',
    steelLight: '#EEF2F6',
    steelMid: '#CBD5E1',
    steelDark: '#64748B',
    doorGlow: '#FFFBEB',
    sunBeamOpacity: 0.24,
    sunBeamColor: '#FFFFFF',
    lampShade: '#047857',
    lampBulb: '#F4F4F5',
    lampGlowOpacity: 0,
    steamColor: '#94A3B8',
    overlayText: '#18181B',
    overlaySub: '#52525B',
    isDark: false,
  },
  sore: {
    label: 'Sore',
    greeting: 'Selamat Sore',
    wallTop: '#FFF0E2',
    wallBottom: '#F5CCA8',
    floorColor: '#EBD3BC',
    woodTop: '#CF935D',
    woodSide: '#AD723E',
    woodDark: '#7C4D25',
    steelLight: '#EDE7E1',
    steelMid: '#D1C4B8',
    steelDark: '#78716C',
    doorGlow: '#FED7AA',
    sunBeamOpacity: 0.4,
    sunBeamColor: '#FDBA74',
    lampShade: '#065F46',
    lampBulb: '#FDE68A',
    lampGlowOpacity: 0.2,
    steamColor: '#B45309',
    overlayText: '#18181B',
    overlaySub: '#57534E',
    isDark: false,
  },
  malam: {
    label: 'Malam',
    greeting: 'Selamat Malam',
    wallTop: '#1E293B',
    wallBottom: '#293548',
    floorColor: '#1E2534',
    woodTop: '#8C6239',
    woodSide: '#6B4726',
    woodDark: '#4A2F18',
    steelLight: '#475569',
    steelMid: '#334155',
    steelDark: '#1E293B',
    doorGlow: '#334155',
    sunBeamOpacity: 0,
    sunBeamColor: '#FDE68A',
    lampShade: '#059669',
    lampBulb: '#FCD34D',
    lampGlowOpacity: 0.42,
    steamColor: '#CBD5E1',
    overlayText: '#F8FAFC',
    overlaySub: '#CBD5E1',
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
 * Compute strictly read-only TODAY metrics from IndexedDB data.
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
  let statusIcon = 'coffee';
  let statusClass = 'text-inkSecondary';
  if (txCount === 0) {
    statusLabel = 'Baru Buka';
    statusIcon = 'coffee';
    statusClass = 'text-inkSecondary';
  } else if (targetProgress >= 100 || txCount >= 10) {
    statusLabel = 'Target Tembus';
    statusIcon = 'award';
    statusClass = 'text-brand';
  } else if (txCount >= 5 || targetProgress >= 50) {
    statusLabel = 'Lagi Gacor';
    statusIcon = 'flame';
    statusClass = 'text-brand';
  } else {
    statusLabel = 'Mulai Ramai';
    statusIcon = 'trending-up';
    statusClass = 'text-info';
  }

  return {
    txCount,
    todayRevenue,
    todayProfit,
    dailyTarget,
    targetProgress,
    statusLabel,
    statusIcon,
    statusClass,
  };
}

/**
 * Build the 2.5D flat-vector café / culinary bar SVG scene with continuous motion.
 */
function buildLivingKitchenSvg({ theme, txCount, targetProgress }) {
  const visibleTickets = Math.min(10, Math.max(0, txCount));
  const steamClass = txCount > 0 ? 'ls-wave-steam is-active' : 'ls-wave-steam';

  // Dynamic hanging order tickets along the wooden wall rail (x: 382..498)
  let ticketsSvg = '';
  if (visibleTickets === 0) {
    ticketsSvg = `
      <rect x="424" y="42" width="24" height="32" rx="3" fill="none" stroke="${theme.woodDark}" stroke-width="1.2" stroke-dasharray="3 2" opacity="0.55" />
    `;
  } else {
    const startX = 382;
    const step = visibleTickets <= 5 ? 23 : Math.max(11, Math.floor(108 / visibleTickets));
    for (let i = 0; i < visibleTickets; i += 1) {
      const txX = startX + i * step;
      const tilt = i % 2 === 0 ? -2 : 2;
      const h = i % 3 === 0 ? 34 : 29;
      ticketsSvg += `
        <g class="ls-ticket-slip" style="animation-delay:${(i * 0.12).toFixed(2)}s" transform="rotate(${tilt} ${txX + 9} 36)">
          <rect x="${txX}" y="38" width="19" height="${h}" rx="2.5" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
          <rect x="${txX + 6}" y="35.5" width="7" height="4" rx="1" fill="#047857" />
          <line x1="${txX + 3.5}" y1="46" x2="${txX + 15.5}" y2="46" stroke="#334155" stroke-width="1.4" stroke-linecap="round" opacity="0.7" />
          <line x1="${txX + 3.5}" y1="51.5" x2="${txX + 13}" y2="51.5" stroke="#94A3B8" stroke-width="1.2" stroke-linecap="round" />
          <line x1="${txX + 3.5}" y1="57" x2="${txX + 14.5}" y2="57" stroke="#047857" stroke-width="1.4" stroke-linecap="round" opacity="0.85" />
        </g>
      `;
    }
  }

  // Target Vessel liquid height inside glass (y: 162..196, maxH: 34)
  const vesselH = 32;
  const fillH = Math.round((Math.min(100, Math.max(6, targetProgress)) / 100) * vesselH);
  const fillY = 194 - fillH;

  return `
    <svg
      viewBox="0 0 640 270"
      class="w-full h-full block select-none"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Ilustrasi suasana dapur interaktif LabaSaji"
    >
      <defs>
        <linearGradient id="lk-wall-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${theme.wallTop}" />
          <stop offset="100%" stop-color="${theme.wallBottom}" />
        </linearGradient>
        <radialGradient id="lk-lamp-glow" cx="50%" cy="0%" r="85%">
          <stop offset="0%" stop-color="#FDE68A" stop-opacity="0.92" />
          <stop offset="55%" stop-color="#FCD34D" stop-opacity="0.28" />
          <stop offset="100%" stop-color="#FCD34D" stop-opacity="0" />
        </radialGradient>
        <clipPath id="lk-teko-clip">
          <rect x="524" y="162" width="24" height="32" rx="4" />
        </clipPath>
      </defs>

      <!-- Wall & Floor Backdrop -->
      <rect x="0" y="0" width="640" height="270" fill="url(#lk-wall-grad)" />
      <polygon points="0,192 640,192 640,270 0,270" fill="${theme.floorColor}" />
      <line x1="0" y1="192" x2="640" y2="192" stroke="${theme.woodDark}" stroke-opacity="0.14" stroke-width="1.2" />

      <!-- Right Patio Glass Door -->
      <g>
        <polygon points="528,12 630,36 630,224 528,196" fill="${theme.doorGlow}" stroke="${theme.woodSide}" stroke-width="5" />
        <line x1="578" y1="24" x2="578" y2="210" stroke="${theme.woodSide}" stroke-width="3.5" />
        <line x1="528" y1="106" x2="630" y2="128" stroke="${theme.woodSide}" stroke-width="3" />
        ${
          theme.sunBeamOpacity > 0
            ? `<polygon points="528,16 626,40 468,256 354,232" fill="${theme.sunBeamColor}" opacity="${theme.sunBeamOpacity}" />`
            : ''
        }
      </g>

      <!-- Chalkboard Menu & Wooden Shelves (Back Left-Center Wall) -->
      <g>
        <rect x="172" y="12" width="110" height="58" rx="5" fill="#27313D" stroke="${theme.woodSide}" stroke-width="4" />
        <line x1="184" y1="26" x2="226" y2="26" stroke="#E2E8F0" stroke-width="2.2" stroke-linecap="round" opacity="0.65" />
        <line x1="184" y1="36" x2="254" y2="36" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round" opacity="0.55" />
        <line x1="184" y1="45" x2="244" y2="45" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round" opacity="0.55" />
        <line x1="184" y1="54" x2="236" y2="54" stroke="#6EE7B7" stroke-width="1.8" stroke-linecap="round" opacity="0.7" />

        <!-- Floating Wooden Shelf with Jars -->
        <rect x="296" y="48" width="70" height="7" rx="2.5" fill="${theme.woodSide}" />
        <rect x="303" y="30" width="12" height="18" rx="3" fill="#FDE68A" stroke="${theme.woodDark}" stroke-width="1" />
        <rect x="319" y="33" width="11" height="15" rx="3" fill="#D1FAE5" stroke="${theme.woodDark}" stroke-width="1" />
        <rect x="334" y="28" width="13" height="20" rx="3" fill="#FED7AA" stroke="${theme.woodDark}" stroke-width="1" />
        <rect x="350" y="34" width="11" height="14" rx="2.5" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
      </g>

      <!-- Hanging Kitchen Pendant Lamp -->
      <g>
        <line x1="348" y1="0" x2="348" y2="24" stroke="#475569" stroke-width="2" />
        ${
          theme.lampGlowOpacity > 0
            ? `<polygon class="ls-lamp-glow-beam" points="330,40 366,40 434,196 262,196" fill="url(#lk-lamp-glow)" opacity="${theme.lampGlowOpacity}" />`
            : ''
        }
        <path d="M326 39 C326 24, 370 24, 370 39 Z" fill="${theme.lampShade}" />
        <ellipse cx="348" cy="40" rx="17" ry="3.6" fill="${theme.lampBulb}" />
      </g>

      <!-- Back Prep Counter & Commercial Espresso Machine (Left) -->
      <g>
        <!-- Back Stainless Counter -->
        <polygon points="74,148 278,108 326,124 128,176" fill="${theme.steelLight}" stroke="${theme.steelDark}" stroke-opacity="0.3" stroke-width="1.2" />
        <polygon points="74,148 128,176 128,232 74,200" fill="${theme.steelMid}" />
        <polygon points="128,176 326,124 326,184 128,232" fill="${theme.steelLight}" />

        <!-- Coffee Grinder -->
        <rect x="116" y="122" width="22" height="32" rx="4" fill="#334155" />
        <polygon points="118,122 136,122 132,106 122,106" fill="#64748B" opacity="0.85" />
        <ellipse cx="127" cy="106" rx="7" ry="2.5" fill="#1E293B" />

        <!-- Commercial Espresso Machine -->
        <rect x="158" y="90" width="76" height="54" rx="6" fill="#475569" stroke="#334155" stroke-width="1.2" />
        <rect x="164" y="96" width="64" height="16" rx="3" fill="#CBD5E1" />
        <rect x="166" y="116" width="60" height="22" rx="3" fill="#1E293B" />
        <!-- Cups stacked on top of espresso machine -->
        <rect x="170" y="81" width="12" height="9" rx="2" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="0.9" />
        <rect x="185" y="81" width="12" height="9" rx="2" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="0.9" />
        <rect x="200" y="81" width="12" height="9" rx="2" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="0.9" />
        <!-- Espresso group head & cup -->
        <rect x="188" y="116" width="16" height="6" rx="1.5" fill="#94A3B8" />
        <rect x="190" y="126" width="12" height="10" rx="2" fill="#FFFFFF" />

        <!-- Continuous Animated Steam Waves from Espresso Machine -->
        <g class="${steamClass}" fill="none" stroke="${theme.steamColor}" stroke-width="2" stroke-linecap="round">
          <path class="ls-wsteam-1" d="M194 114 C191 106, 198 100, 195 92" />
          <path class="ls-wsteam-2" d="M201 112 C198 104, 205 97, 202 88" />
          <path class="ls-wsteam-3" d="M208 115 C205 107, 212 101, 209 93" />
        </g>
      </g>

      <!-- Staff 1 (at Espresso Machine) -->
      <g>
        <circle cx="250" cy="88" r="11" fill="#F3C6A5" />
        <path d="M240 86 C241 75, 260 75, 261 88 C258 83, 245 83, 240 86 Z" fill="#5C3A21" />
        <path d="M236 104 C236 98, 264 98, 264 104 L268 144 L232 144 Z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
        <rect x="240" y="110" width="20" height="34" rx="3" fill="#047857" opacity="0.9" />
      </g>

      <!-- Staff 2 (Barista Pouring Latte behind Front Counter) -->
      <g>
        <circle cx="328" cy="96" r="12" fill="#F3C6A5" />
        <path d="M316 94 C317 82, 340 82, 340 94 C336 89, 321 89, 316 94 Z" fill="#3F2A1D" />
        <path d="M312 112 C312 106, 344 106, 344 112 L348 158 L308 158 Z" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1" />
        <rect x="317" y="118" width="22" height="40" rx="3" fill="#8D5F33" />
        <!-- Animated pouring arm -->
        <g class="ls-barista-arm">
          <path d="M336 122 L354 134 L349 140 L332 129 Z" fill="#F3C6A5" />
          <path d="M352 132 L363 130 L361 141 L350 140 Z" fill="#CBD5E1" stroke="#64748B" stroke-width="0.8" />
        </g>
        <!-- Latte Cup on Counter + Gentle Steam -->
        <ellipse cx="354" cy="160" rx="11" ry="3.5" fill="#E2E8F0" />
        <path d="M346 150 h16 v7 a5 5 0 0 1 -5 5 h-6 a5 5 0 0 1 -5 -5 z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
        <g class="${steamClass}" fill="none" stroke="${theme.steamColor}" stroke-width="1.6" stroke-linecap="round">
          <path class="ls-wsteam-1" d="M351 146 C349 141, 353 137, 351 132" />
          <path class="ls-wsteam-2" d="M356 145 C354 139, 358 135, 356 130" />
        </g>
      </g>

      <!-- Front Wooden Bar Counter (2.5D Isometric Angle) -->
      <g>
        <polygon points="222,190 462,130 510,148 278,220" fill="${theme.woodTop}" stroke="${theme.woodDark}" stroke-opacity="0.35" stroke-width="1.2" />
        <polygon points="222,190 278,220 278,270 222,248" fill="${theme.woodDark}" />
        <polygon points="278,220 510,148 510,214 278,270" fill="${theme.woodSide}" />
        <!-- POS Tablet on Counter -->
        <polygon points="276,178 302,171 306,188 280,196" fill="#1E293B" stroke="#0F172A" stroke-width="1.2" />
        <polygon points="280,180 299,175 302,186 283,191" fill="#10B981" opacity="0.82" />
      </g>

      <!-- Seated Customer at Bar Counter -->
      <g>
        <!-- Bar Stool -->
        <line x1="422" y1="214" x2="416" y2="254" stroke="${theme.woodDark}" stroke-width="3.5" stroke-linecap="round" />
        <line x1="444" y1="214" x2="450" y2="254" stroke="${theme.woodDark}" stroke-width="3.5" stroke-linecap="round" />
        <ellipse cx="433" cy="212" rx="19" ry="6" fill="${theme.woodTop}" stroke="${theme.woodDark}" stroke-width="1.2" />
        <!-- Customer Figure -->
        <circle cx="426" cy="112" r="12" fill="#F3C6A5" />
        <path d="M416 109 C418 98, 439 98, 439 113 C434 107, 422 106, 416 109 Z" fill="#27272A" />
        <path d="M412 128 C416 122, 444 122, 448 134 L452 174 L412 176 Z" fill="#D97706" />
        <path d="M412 174 L452 174 L446 212 L416 206 Z" fill="#334155" />
        <!-- Animated Customer Hand + Cup -->
        <g class="ls-customer-hand">
          <path d="M416 144 L394 150 L396 157 L418 152 Z" fill="#F3C6A5" />
          <rect x="384" y="142" width="12" height="12" rx="2.5" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1" />
        </g>
      </g>

      <!-- Left & Right Potted Greenery -->
      <g>
        <ellipse cx="46" cy="204" rx="18" ry="6" fill="#9A6B46" />
        <path d="M30 204 L34 236 L58 236 L62 204 Z" fill="#B58158" />
        <path d="M46 202 C30 184, 20 166, 26 150 C38 160, 44 176, 46 202 Z" fill="#059669" />
        <path d="M46 202 C44 174, 48 148, 56 138 C60 156, 56 178, 46 202 Z" fill="#10B981" />
        <path d="M46 202 C60 182, 74 168, 70 154 C58 164, 52 180, 46 202 Z" fill="#047857" />

        <path d="M598 196 C588 176, 582 158, 590 144 C600 156, 602 174, 598 196 Z" fill="#10B981" />
        <path d="M602 196 C610 174, 622 158, 624 148 C616 164, 610 180, 602 196 Z" fill="#059669" />
      </g>

      <!-- INTERACTIVE HOTSPOT 1: Hanging Order Ticket Rail -> Kasir -->
      <g
        data-living-go="kasir"
        role="button"
        tabindex="0"
        class="ls-kitchen-hotspot"
        aria-label="Gantungan Nota — ${txCount} transaksi hari ini"
      >
        <title>Klik untuk buka Kasir (${txCount} transaksi hari ini)</title>
        <rect x="374" y="24" width="136" height="62" rx="10" fill="transparent" class="ls-hotspot-bg" />
        <rect x="378" y="34" width="126" height="5" rx="2.5" fill="${theme.woodDark}" />
        ${ticketsSvg}
        ${
          txCount > 0
            ? `
              <g transform="translate(454, 78)">
                <rect x="0" y="0" width="58" height="19" rx="9.5" fill="#047857" />
                <text x="29" y="13" text-anchor="middle" font-size="9.5" font-weight="600" fill="#FFFFFF" font-family="Poppins, sans-serif">
                  +${txCount} order
                </text>
              </g>
            `
            : ''
        }
      </g>

      <!-- INTERACTIVE HOTSPOT 2: Mini Target Glass Vessel on Right Counter -> Simulasi -->
      <g
        data-living-go="simulasi"
        role="button"
        tabindex="0"
        class="ls-kitchen-hotspot"
        aria-label="Teko Target — Tercapai ${targetProgress}%"
      >
        <title>Target Cuan Harian ${targetProgress}% — Klik untuk buka Simulasi</title>
        <rect x="516" y="152" width="40" height="50" rx="8" fill="transparent" class="ls-hotspot-bg" />
        <rect x="524" y="162" width="24" height="32" rx="4" fill="rgba(255,255,255,0.75)" stroke="#64748B" stroke-width="1.4" />
        <g clip-path="url(#lk-teko-clip)">
          <rect x="524" y="${fillY}" width="24" height="${fillH}" fill="#10B981" class="ls-target-liquid" />
          <rect x="524" y="${fillY}" width="24" height="3" fill="#6EE7B7" opacity="0.9" />
        </g>
      </g>
    </svg>
  `;
}

/**
 * Mount the Living Kitchen Hero Tile cleanly into the Dashboard hero slot.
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
            <span class="ls-pill ls-pill-sehat">${escapeHtml(metrics.statusLabel)}</span>
          </div>
          <button
            type="button"
            id="btn-living-expand"
            class="ls-btn-secondary ls-spring-press !min-h-[36px] px-3.5 text-[12px] shrink-0"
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
      { id: 'auto', label: 'Auto', icon: 'clock' },
      { id: 'pagi', label: 'Pagi', icon: 'sunrise' },
      { id: 'siang', label: 'Siang', icon: 'sun' },
      { id: 'sore', label: 'Sore', icon: 'sunset' },
      { id: 'malam', label: 'Malam', icon: 'moon' },
    ];

    mountEl.innerHTML = `
      <section
        id="living-kitchen-hero-card"
        class="ls-bento-tile h-full p-3.5 sm:p-4 flex flex-col gap-3 bg-surface"
        aria-label="Living Kitchen — Dapur LabaSaji"
      >
        <!-- Compact Top Header (No duplicate period filter) -->
        <div class="flex items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-2 h-2 rounded-full bg-brand shrink-0 ls-status-pulse" aria-hidden="true"></span>
            <h2 class="text-[13.5px] sm:text-[14px] font-semibold text-ink truncate">
              Living Kitchen &ndash; ${escapeHtml(bizName)}
            </h2>
            <span class="hidden sm:inline-block text-[11px] font-medium text-inkMuted">&bull; ${escapeHtml(theme.greeting)}</span>
          </div>
          <button
            type="button"
            id="btn-living-collapse"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-[10px] text-[11px] font-medium text-inkMuted hover:bg-subtle hover:text-ink transition-colors shrink-0"
            title="Lipat tampilan Living Kitchen"
            aria-label="Lipat Living Kitchen"
          >
            <span class="hidden sm:inline">Lipat</span>
            <i data-lucide="chevron-up" class="w-3.5 h-3.5" aria-hidden="true"></i>
          </button>
        </div>

        <!-- Full-Bleed 2.5D Flat-Vector Viewport -->
        <div class="ls-living-viewport relative rounded-[16px] overflow-hidden border border-borderDefault min-h-[225px] sm:min-h-[250px] flex-1">
          <div class="absolute inset-0">
            ${buildLivingKitchenSvg({
              theme,
              txCount: metrics.txCount,
              targetProgress: metrics.targetProgress,
            })}
          </div>

          <!-- Top-Left Real-Time Today Revenue Overlay (High-Contrast Glass Backdrop) -->
          <div class="relative z-10 p-3 sm:p-4 pointer-events-none">
            <div
              class="inline-flex flex-col items-start px-3 py-2 rounded-[14px] backdrop-blur-md border"
              style="background:${theme.isDark ? 'rgba(15,23,42,0.72)' : 'rgba(255,255,255,0.82)'}; border-color:${theme.isDark ? 'rgba(148,163,184,0.28)' : 'rgba(255,255,255,0.9)'};"
            >
              <p
                id="living-today-rev"
                class="text-[22px] sm:text-[28px] font-bold tracking-tight leading-none tabular-nums"
                style="color: ${theme.overlayText};"
              >
                ${formatRupiah(metrics.todayRevenue)}
              </p>
              <div class="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold tabular-nums" style="color:${theme.overlayText};">
                <span>${metrics.txCount} trx</span>
                <span aria-hidden="true">&bull;</span>
                <span class="${theme.isDark ? 'text-emerald-300' : metrics.statusClass}">${escapeHtml(metrics.statusLabel)}</span>
                <i data-lucide="${metrics.statusIcon}" class="w-3.5 h-3.5 ${theme.isDark ? 'text-amber-300' : 'text-warn'} ls-status-pulse" aria-hidden="true"></i>
              </div>
            </div>
          </div>

          <!-- Bottom Floating Interactive Shortcuts & Mood Selector -->
          <div class="relative z-10 mt-10 sm:mt-14 px-2.5 sm:px-3.5 pb-2.5 sm:pb-3 flex flex-wrap items-end justify-between gap-2">
            <!-- Shortcut 1: Gantungan Nota -> Kasir -->
            <button
              type="button"
              data-living-go="kasir"
              class="ls-spring-press relative inline-flex items-center gap-2 px-2.5 py-2 rounded-[12px] backdrop-blur-md border text-left shadow-sm"
              style="background:rgba(255,255,255,0.92); border-color:rgba(15,23,42,0.1);"
              title="Klik untuk buka Kasir POS"
            >
              <span class="w-7 h-7 rounded-[8px] bg-brandSoft text-brand flex items-center justify-center shrink-0">
                <i data-lucide="receipt" class="w-3.5 h-3.5" aria-hidden="true"></i>
              </span>
              <span class="leading-tight">
                <span class="block text-[11px] font-semibold text-ink">Gantungan Nota</span>
                <span class="block text-[10px] text-inkMuted tabular-nums">${metrics.txCount} nota hari ini</span>
              </span>
              ${
                metrics.txCount > 0
                  ? `<span class="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-brand text-white text-[10px] font-bold flex items-center justify-center tabular-nums">${metrics.txCount}</span>`
                  : ''
              }
            </button>

            <!-- Center Mood Pill Selector (Auto / Pagi / Siang / Sore / Malam) -->
            <div
              class="inline-flex items-center gap-0.5 p-1 rounded-full border backdrop-blur-md max-w-full"
              style="background:${theme.isDark ? 'rgba(15,23,42,0.84)' : 'rgba(255,255,255,0.92)'}; border-color:${theme.isDark ? 'rgba(148,163,184,0.28)' : 'rgba(15,23,42,0.1)'};"
              role="group"
              aria-label="Pilih suasana pencahayaan dapur"
            >
              ${moodButtons
                .map((m) => {
                  const active = moodPref === m.id;
                  return `
                    <button
                      type="button"
                      data-living-mood="${m.id}"
                      aria-pressed="${active ? 'true' : 'false'}"
                      class="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full text-[10px] sm:text-[10.5px] font-semibold transition-colors whitespace-nowrap"
                      style="background:${active ? '#047857' : 'transparent'}; color:${active ? '#FFFFFF' : theme.isDark ? '#CBD5E1' : '#52525B'};"
                    >
                      <i data-lucide="${m.icon}" class="hidden sm:inline-block w-3 h-3" aria-hidden="true"></i>
                      <span>${m.label}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>

            <!-- Shortcut 2: Teko Target -> Simulasi -->
            <button
              type="button"
              data-living-go="simulasi"
              class="ls-spring-press inline-flex items-center gap-2 px-2.5 py-2 rounded-[12px] backdrop-blur-md border text-left shadow-sm"
              style="background:rgba(255,255,255,0.9); border-color:rgba(15,23,42,0.1);"
              title="Klik untuk buka Target Cuan & BEP"
            >
              <span class="relative w-7 h-7 rounded-[8px] bg-subtle border border-borderDefault overflow-hidden flex items-end justify-center shrink-0">
                <span class="w-full bg-brand/85 transition-all duration-500" style="height:${Math.max(12, metrics.targetProgress)}%;"></span>
                <i data-lucide="target" class="w-3.5 h-3.5 text-ink absolute inset-0 m-auto" aria-hidden="true"></i>
              </span>
              <span class="leading-tight">
                <span class="block text-[11px] font-semibold text-ink">Teko Target</span>
                <span class="block text-[10px] text-brand font-semibold tabular-nums">Tercapai ${metrics.targetProgress}%</span>
              </span>
            </button>
          </div>
        </div>
      </section>
    `;

    refreshIcons();

    if (!hasAnimatedInitial) {
      hasAnimatedInitial = true;
      const revEl = mountEl.querySelector('#living-today-rev');
      if (revEl && metrics.todayRevenue > 0) {
        animateNumber(revEl, metrics.todayRevenue, { duration: 650 });
      }
      if (metrics.targetProgress >= 100 && metrics.dailyTarget > 0) {
        celebrateTarget(mountEl.querySelector('#living-kitchen-hero-card'), {
          sessionKey: 'labasaji_living_target_celebrated_v1',
        });
      }
    }

    mountEl.querySelector('#btn-living-collapse')?.addEventListener('click', () => {
      setCollapsed(true);
      render();
    });

    mountEl.querySelectorAll('[data-living-mood]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMood = btn.dataset.livingMood;
        if (!nextMood || nextMood === moodPref) return;
        setSelectedMoodPref(nextMood);
        render();
      });
    });

    mountEl.querySelectorAll('[data-living-go]').forEach((el) => {
      const go = () => {
        const target = el.dataset.livingGo;
        if (target && typeof navigate === 'function') {
          navigate(target);
        }
      };
      el.addEventListener('click', go);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go();
        }
      });
    });
  }

  render();
}
