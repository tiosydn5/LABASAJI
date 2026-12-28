/**
 * LabaSaji "Living Kitchen Hero Tile"
 * Studio 2.5D isometric flat-vector café artwork (local offline-first asset)
 * layered with live interactive SVG motion (steam waves, dynamic hanging order tickets,
 * glowing pendant lamp in Malam mode, real-time IndexedDB odometer revenue & target meter).
 */

import { escapeHtml, formatRupiah, isWithinPeriod, refreshIcons } from './utils.js';
import { animateNumber, celebrateTarget } from './motionEngine.js';
import { setKasirSubTab } from './views/kasir.js';

const COLLAPSED_STORAGE_KEY = 'labasaji_living_header_collapsed_v2';
const MOOD_STORAGE_KEY = 'labasaji_living_header_mood_v1';
const VALID_MOODS = ['auto', 'pagi', 'siang', 'sore', 'malam'];

const MOOD_THEMES = {
  pagi: {
    label: 'Pagi',
    greeting: 'Selamat Pagi',
    imgFilter: 'brightness(1.03) saturate(1.08) sepia(0.11)',
    tintOverlay: 'linear-gradient(125deg, rgba(254, 243, 199, 0.28) 0%, rgba(253, 230, 138, 0.08) 55%, rgba(255, 255, 255, 0) 100%)',
    lampGlowOpacity: 0.12,
    steamColor: '#78716C',
    overlayText: '#18181B',
    isDark: false,
  },
  siang: {
    label: 'Siang',
    greeting: 'Selamat Siang',
    imgFilter: 'brightness(1.02) saturate(1.02)',
    tintOverlay: 'linear-gradient(180deg, rgba(255, 255, 255, 0.06) 0%, rgba(255, 255, 255, 0) 60%)',
    lampGlowOpacity: 0,
    steamColor: '#64748B',
    overlayText: '#18181B',
    isDark: false,
  },
  sore: {
    label: 'Sore',
    greeting: 'Selamat Sore',
    imgFilter: 'brightness(0.96) saturate(1.18) sepia(0.22) hue-rotate(-7deg)',
    tintOverlay: 'linear-gradient(130deg, rgba(251, 146, 60, 0.22) 0%, rgba(253, 186, 116, 0.14) 55%, rgba(120, 53, 15, 0.08) 100%)',
    lampGlowOpacity: 0.22,
    steamColor: '#92400E',
    overlayText: '#18181B',
    isDark: false,
  },
  malam: {
    label: 'Malam',
    greeting: 'Selamat Malam',
    imgFilter: 'brightness(0.46) contrast(1.12) saturate(0.86)',
    tintOverlay: 'radial-gradient(circle at 60.5% 27%, rgba(253, 224, 71, 0.28) 0%, rgba(15, 23, 42, 0.44) 58%, rgba(15, 23, 42, 0.68) 100%)',
    lampGlowOpacity: 0.52,
    steamColor: '#E2E8F0',
    overlayText: '#F8FAFC',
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
 * Live SVG motion overlay aligned with assets/living-kitchen-scene.jpg (1200x675):
 * - Continuous wavy steam rising from espresso machine & poured latte cup
 * - Warm pendant lamp glow cone in Sore / Malam modes
 * - Dynamic hanging order tickets (1..10 slips) + "+N order" badge on upper-right wall
 */
function buildLiveMotionOverlaySvg({ theme, txCount }) {
  const visibleTickets = Math.min(8, Math.max(0, txCount));
  const steamClass = txCount > 0 ? 'ls-wave-steam is-active' : 'ls-wave-steam';

  let ticketsSvg = '';
  if (visibleTickets > 0) {
    const startX = 770;
    const step = visibleTickets <= 4 ? 38 : Math.max(22, Math.floor(170 / visibleTickets));
    for (let i = 0; i < visibleTickets; i += 1) {
      const txX = startX + i * step;
      const tilt = i % 2 === 0 ? -2 : 2;
      const h = i % 3 === 0 ? 48 : 42;
      ticketsSvg += `
        <g class="ls-ticket-slip" style="animation-delay:${(i * 0.12).toFixed(2)}s" transform="rotate(${tilt} ${txX + 13} 56)">
          <rect x="${txX}" y="58" width="26" height="${h}" rx="3.5" fill="#FFFFFF" stroke="#B8A99A" stroke-width="1.5" />
          <rect x="${txX + 8}" y="54" width="10" height="5.5" rx="1.5" fill="#047857" />
          <line x1="${txX + 4.5}" y1="70" x2="${txX + 21.5}" y2="70" stroke="#334155" stroke-width="1.9" stroke-linecap="round" opacity="0.72" />
          <line x1="${txX + 4.5}" y1="78" x2="${txX + 18}" y2="78" stroke="#94A3B8" stroke-width="1.7" stroke-linecap="round" />
          <line x1="${txX + 4.5}" y1="86" x2="${txX + 20}" y2="86" stroke="#047857" stroke-width="1.9" stroke-linecap="round" opacity="0.88" />
        </g>
      `;
    }
  }

  return `
    <svg
      viewBox="0 0 1200 675"
      class="w-full h-full block select-none pointer-events-none"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="lk-pendant-glow" cx="50%" cy="0%" r="85%">
          <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.95" />
          <stop offset="48%" stop-color="#FCD34D" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#FCD34D" stop-opacity="0" />
        </radialGradient>
      </defs>

      <!-- Warm Pendant Lamp Glow Beam (aligned with green pendant lamp at x=726, y=184) -->
      ${
        theme.lampGlowOpacity > 0
          ? `<polygon class="ls-lamp-glow-beam" points="694,186 758,186 920,540 532,540" fill="url(#lk-pendant-glow)" opacity="${theme.lampGlowOpacity}" />`
          : ''
      }

      <!-- Animated Steam Waves #1: Espresso Machine -->
      <g class="${steamClass}" fill="none" stroke="${theme.steamColor}" stroke-width="3.2" stroke-linecap="round" opacity="0.75">
        <path class="ls-wsteam-1" d="M358 370 C352 350, 366 336, 360 314" />
        <path class="ls-wsteam-2" d="M372 366 C366 344, 380 328, 374 304" />
        <path class="ls-wsteam-3" d="M386 372 C380 352, 394 338, 388 316" />
      </g>

      <!-- Animated Steam Waves #2: Poured Latte Cup on Wooden Bar -->
      <g class="${steamClass}" fill="none" stroke="${theme.steamColor}" stroke-width="2.8" stroke-linecap="round" opacity="0.72">
        <path class="ls-wsteam-1" d="M684 378 C679 362, 691 348, 686 330" />
        <path class="ls-wsteam-2" d="M697 374 C692 356, 704 342, 699 322" />
        <path class="ls-wsteam-3" d="M710 380 C705 364, 717 350, 712 332" />
      </g>

      <!-- Dynamic Hanging Order Tickets Rail (safely centered within mobile crop zone) -->
      ${
        visibleTickets > 0
          ? `
            <g class="ls-kitchen-hotspot pointer-events-auto" data-living-go="kasir" role="button" tabindex="0">
              <title>Klik untuk buka Kasir (${txCount} transaksi hari ini)</title>
              <rect x="760" y="42" width="218" height="82" rx="14" fill="transparent" class="ls-hotspot-bg" />
              <rect x="764" y="52" width="210" height="6.5" rx="3.2" fill="#7C5332" stroke="#5A3A20" stroke-width="1" />
              ${ticketsSvg}
            </g>
          `
          : ''
      }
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
        <!-- Compact Top Header -->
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

        <!-- Full-Bleed 2.5D Isometric Illustrated Viewport (16:10 on mobile so artwork never crops!) -->
        <div class="ls-living-viewport relative rounded-[16px] overflow-hidden border border-borderDefault aspect-[16/10] sm:aspect-auto sm:min-h-[275px] sm:flex-1 flex flex-col justify-between">
          <!-- Layer 1: Local Crisp 2.5D Isometric Café Illustration -->
          <img
            src="./assets/living-kitchen-scene.jpg"
            alt="Ilustrasi suasana dapur ${escapeHtml(bizName)}"
            class="absolute inset-0 w-full h-full object-cover object-center transition-all duration-500 select-none pointer-events-none"
            style="filter: ${theme.imgFilter};"
            loading="eager"
            decoding="async"
          />

          <!-- Layer 2: Dynamic Time-of-Day Lighting Tint -->
          <div
            class="absolute inset-0 pointer-events-none transition-all duration-500"
            style="background: ${theme.tintOverlay};"
            aria-hidden="true"
          ></div>

          <!-- Layer 3: Continuous SVG Motion Overlay (Steam, Pendant Glow, Hanging Tickets) -->
          <div class="absolute inset-0">
            ${buildLiveMotionOverlaySvg({ theme, txCount: metrics.txCount })}
          </div>

          <!-- Layer 4: Top Row — Revenue Pill (Left) + Live Order Badge (Right, never clipped) -->
          <div class="relative z-10 p-2.5 sm:p-4 flex items-start justify-between gap-2 pointer-events-none">
            <div
              class="inline-flex flex-col items-start px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-[12px] sm:rounded-[14px] backdrop-blur-md border shadow-sm"
              style="background:${theme.isDark ? 'rgba(15,23,42,0.74)' : 'rgba(255,255,255,0.86)'}; border-color:${theme.isDark ? 'rgba(148,163,184,0.28)' : 'rgba(255,255,255,0.95)'};"
            >
              <p
                id="living-today-rev"
                class="text-[18px] sm:text-[26px] font-bold tracking-tight leading-none tabular-nums"
                style="color: ${theme.overlayText};"
              >
                ${formatRupiah(metrics.todayRevenue)}
              </p>
              <div class="mt-1 inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold tabular-nums" style="color:${theme.overlayText};">
                <span>${metrics.txCount} trx</span>
                <span aria-hidden="true">&bull;</span>
                <span class="${theme.isDark ? 'text-emerald-300' : metrics.statusClass}">${escapeHtml(metrics.statusLabel)}</span>
                <i data-lucide="${metrics.statusIcon}" class="w-3 h-3 sm:w-3.5 sm:h-3.5 ${theme.isDark ? 'text-amber-300' : 'text-warn'} ls-status-pulse" aria-hidden="true"></i>
              </div>
            </div>

            ${
              metrics.txCount > 0
                ? `<button
                     type="button"
                     data-living-go="kasir"
                     class="pointer-events-auto ls-spring-press inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand text-white text-[10.5px] font-semibold shadow-sm tabular-nums whitespace-nowrap"
                     title="Klik untuk buka Kasir"
                   >
                     <span>+${metrics.txCount} order</span>
                   </button>`
                : ''
            }
          </div>

          <!-- Layer 5: Bottom Edge — Compact Mood Bar (Centered on Mobile; 3-Slot Row on Desktop) -->
          <div class="relative z-10 px-2.5 sm:px-3.5 pb-2.5 sm:pb-3 flex items-end justify-center sm:justify-between gap-2">
            <!-- Desktop Shortcut 1: Gantungan Nota -> Kasir POS (Riwayat Nota) -->
            <button
              type="button"
              data-living-go="kasir-riwayat"
              class="hidden sm:inline-flex ls-spring-press relative items-center gap-2 px-2.5 py-2 rounded-[12px] backdrop-blur-md border text-left shadow-sm shrink-0"
              style="background:rgba(255,255,255,0.92); border-color:rgba(15,23,42,0.1);"
              title="Lihat Riwayat Nota Hari Ini di Kasir POS"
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

            <!-- Center Mood Pill Selector (Always 1 clean horizontal pill strip!) -->
            <div
              class="inline-flex items-center gap-0.5 p-1 rounded-full border backdrop-blur-md max-w-full shadow-sm"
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

            <!-- Desktop Indicator 2: Teko Target (Display-Only, Non-Clickable) -->
            <div
              class="hidden sm:inline-flex select-none items-center gap-2 px-2.5 py-2 rounded-[12px] backdrop-blur-md border text-left shadow-sm shrink-0"
              style="background:rgba(255,255,255,0.92); border-color:rgba(15,23,42,0.1);"
            >
              <span class="relative w-7 h-7 rounded-[8px] bg-subtle border border-borderDefault overflow-hidden flex items-end justify-center shrink-0">
                <span class="w-full bg-brand/85 transition-all duration-500" style="height:${Math.max(12, metrics.targetProgress)}%;"></span>
                <i data-lucide="target" class="w-3.5 h-3.5 text-ink absolute inset-0 m-auto" aria-hidden="true"></i>
              </span>
              <span class="leading-tight">
                <span class="block text-[11px] font-semibold text-ink">Teko Target</span>
                <span class="block text-[10px] text-brand font-semibold tabular-nums">Tercapai ${metrics.targetProgress}%</span>
              </span>
            </div>
          </div>
        </div>

        <!-- Mobile-Only Clean 2-Column Row Below Illustration (Never blocks artwork!) -->
        <div class="grid grid-cols-2 gap-2 sm:hidden">
          <button
            type="button"
            data-living-go="kasir-riwayat"
            class="ls-spring-press relative flex items-center gap-2 p-2.5 rounded-[12px] bg-subtle/60 border border-borderDefault text-left min-w-0"
            title="Lihat Riwayat Nota Hari Ini di Kasir POS"
          >
            <span class="w-8 h-8 rounded-[9px] bg-brandSoft text-brand flex items-center justify-center shrink-0">
              <i data-lucide="receipt" class="w-4 h-4" aria-hidden="true"></i>
            </span>
            <span class="min-w-0 leading-tight">
              <span class="block text-[11.5px] font-semibold text-ink truncate">Gantungan Nota</span>
              <span class="block text-[10.5px] text-inkMuted tabular-nums truncate">${metrics.txCount} nota hari ini</span>
            </span>
          </button>

          <div
            class="select-none flex items-center gap-2 p-2.5 rounded-[12px] bg-subtle/60 border border-borderDefault text-left min-w-0"
          >
            <span class="relative w-8 h-8 rounded-[9px] bg-surface border border-borderDefault overflow-hidden flex items-end justify-center shrink-0">
              <span class="w-full bg-brand/85 transition-all duration-500" style="height:${Math.max(12, metrics.targetProgress)}%;"></span>
              <i data-lucide="target" class="w-4 h-4 text-ink absolute inset-0 m-auto" aria-hidden="true"></i>
            </span>
            <span class="min-w-0 leading-tight">
              <span class="block text-[11.5px] font-semibold text-ink truncate">Teko Target</span>
              <span class="block text-[10.5px] text-brand font-semibold tabular-nums truncate">Tercapai ${metrics.targetProgress}%</span>
            </span>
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
        if (!target || typeof navigate !== 'function') return;
        if (target === 'kasir' || target === 'kasir-riwayat') {
          setKasirSubTab('pos');
          window.__labasajiScrollTarget = 'pos-riwayat-section';
          navigate('kasir');
          return;
        }
        navigate(target);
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
