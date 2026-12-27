/**
 * LabaSaji Executive Analytics Bento Row (High-End Pillar #3)
 * Pure Inline SVG — ZERO CDN, ZERO external chart libraries.
 * 1. Tren Omzet vs Profit Bersih (7 Hari / 30 Hari) + Growth % vs Previous Period
 * 2. Peta Jam Ramai (Peak Hours) across 6 culinary dayparts with actionable insight
 */

import { safeNum } from './hppEngine.js';
import { escapeHtml, formatRupiah, refreshIcons } from './utils.js';
import { animateScaleBars } from './motionEngine.js';

let activeTrendDays = 7;

const DAY_NAMES_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function toLocalDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildTrendSeries(transactions = [], days = 7) {
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const buckets = [];
  const map = new Map();

  for (let i = days - 1; i >= 0; i -= 1) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - i);
    const key = toLocalDateKey(dt);
    const label =
      days <= 7
        ? `${DAY_NAMES_ID[dt.getDay()]} ${dt.getDate()}`
        : `${dt.getDate()}/${dt.getMonth() + 1}`;
    const bucket = { key, label, shortLabel: days <= 7 ? DAY_NAMES_ID[dt.getDay()] : `${dt.getDate()}`, revenue: 0, profit: 0, count: 0 };
    buckets.push(bucket);
    map.set(key, bucket);
  }

  // Previous period window for growth comparison
  const prevEndMs = new Date(now).setDate(now.getDate() - days);
  const prevStartMs = new Date(now).setDate(now.getDate() - days * 2);
  let prevRevenue = 0;

  (transactions || []).forEach((tx) => {
    const dt = new Date(tx.date);
    if (Number.isNaN(dt.getTime())) return;
    const rev = Math.max(0, safeNum(tx.totalRevenue, 0));
    const prof = safeNum(tx.netProfit, 0);

    const key = toLocalDateKey(dt);
    const bucket = map.get(key);
    if (bucket) {
      bucket.revenue += rev;
      bucket.profit += prof;
      bucket.count += 1;
    } else {
      const ms = dt.getTime();
      if (ms >= prevStartMs && ms < prevEndMs) {
        prevRevenue += rev;
      }
    }
  });

  const totalRevenue = buckets.reduce((s, b) => s + b.revenue, 0);
  const totalProfit = buckets.reduce((s, b) => s + b.profit, 0);
  const avgDailyRevenue = Math.round(totalRevenue / Math.max(1, days));
  const growthPct =
    prevRevenue > 0 ? Math.round(((totalRevenue - prevRevenue) / prevRevenue) * 100) : null;

  return {
    buckets,
    totalRevenue,
    totalProfit,
    avgDailyRevenue,
    growthPct,
  };
}

function buildTrendSvg(series, days) {
  const buckets = series.buckets || [];
  const W = 520;
  const H = 172;
  const padL = 8;
  const padR = 8;
  const padT = 16;
  const padB = 26;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const maxVal = Math.max(1, ...buckets.map((b) => Math.max(b.revenue, Math.max(0, b.profit))));
  const slotW = chartW / Math.max(1, buckets.length);
  const barW = days <= 7 ? Math.min(28, slotW * 0.44) : Math.max(4, slotW * 0.56);

  const gridLines = [0.25, 0.5, 0.75, 1]
    .map((frac) => {
      const y = padT + chartH * (1 - frac);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#E7E5E0" stroke-width="1" stroke-dasharray="3 3" />`;
    })
    .join('');

  const profitPoints = [];
  const barsHtml = buckets
    .map((b, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const revH = Math.max(b.revenue > 0 ? 3 : 0, (b.revenue / maxVal) * chartH);
      const revY = padT + chartH - revH;
      const profVal = Math.max(0, b.profit);
      const profY = padT + chartH - (profVal / maxVal) * chartH;
      profitPoints.push(`${cx.toFixed(1)},${profY.toFixed(1)}`);

      const showXLabel = days <= 7 || idx === 0 || idx === buckets.length - 1 || idx % 5 === 0;
      const xLabel = showXLabel
        ? `<text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#64748B" font-size="10" font-weight="500">${escapeHtml(b.shortLabel)}</text>`
        : '';

      return `
        <g>
          <rect
            x="${(cx - barW / 2).toFixed(1)}"
            y="${revY.toFixed(1)}"
            width="${barW.toFixed(1)}"
            height="${revH.toFixed(1)}"
            rx="${days <= 7 ? 5 : 2}"
            fill="#A7F3D0"
          >
            <title>${escapeHtml(b.label)}: Omzet ${formatRupiah(b.revenue)} | Profit ${formatRupiah(b.profit)} (${b.count} trx)</title>
          </rect>
          ${xLabel}
        </g>
      `;
    })
    .join('');

  const polylineStr = profitPoints.join(' ');
  const areaStr =
    profitPoints.length > 0
      ? `${padL + slotW / 2},${padT + chartH} ${polylineStr} ${padL + slotW * (buckets.length - 1) + slotW / 2},${padT + chartH}`
      : '';

  const dotsHtml =
    days <= 7
      ? buckets
          .map((b, idx) => {
            const cx = padL + slotW * idx + slotW / 2;
            const profY = padT + chartH - (Math.max(0, b.profit) / maxVal) * chartH;
            return `<circle cx="${cx.toFixed(1)}" cy="${profY.toFixed(1)}" r="3.5" fill="#047857" stroke="#FFFFFF" stroke-width="1.5">
              <title>${escapeHtml(b.label)} — Profit Bersih: ${formatRupiah(b.profit)}</title>
            </circle>`;
          })
          .join('')
      : '';

  return `
    <svg viewBox="0 0 ${W} ${H}" class="w-full h-[172px] block overflow-visible" role="img" aria-label="Grafik tren omzet dan profit ${days} hari terakhir">
      ${gridLines}
      <line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="#CBD5E1" stroke-width="1" />
      ${barsHtml}
      ${areaStr ? `<polygon points="${areaStr}" fill="#047857" fill-opacity="0.09" />` : ''}
      ${polylineStr ? `<polyline points="${polylineStr}" fill="none" stroke="#047857" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />` : ''}
      ${dotsHtml}
    </svg>
  `;
}

function buildPeakHoursData(transactions = []) {
  const slots = [
    { id: 'pagi', label: '06–09', sub: 'Pagi', min: 6, max: 9, count: 0, revenue: 0 },
    { id: 'jelang', label: '09–12', sub: 'Jelang Siang', min: 9, max: 12, count: 0, revenue: 0 },
    { id: 'siang', label: '12–15', sub: 'Makan Siang', min: 12, max: 15, count: 0, revenue: 0 },
    { id: 'sore', label: '15–18', sub: 'Sore', min: 15, max: 18, count: 0, revenue: 0 },
    { id: 'malam', label: '18–21', sub: 'Makan Malam', min: 18, max: 21, count: 0, revenue: 0 },
    { id: 'larut', label: '21–06', sub: 'Larut', min: 21, max: 30, count: 0, revenue: 0 },
  ];

  let totalTx = 0;
  (transactions || []).forEach((tx) => {
    const dt = new Date(tx.date);
    if (Number.isNaN(dt.getTime())) return;
    const h = dt.getHours();
    const normH = h < 6 ? h + 24 : h;
    const slot = slots.find((s) => normH >= s.min && normH < s.max);
    if (slot) {
      slot.count += 1;
      slot.revenue += Math.max(0, safeNum(tx.totalRevenue, 0));
      totalTx += 1;
    }
  });

  const maxCount = Math.max(1, ...slots.map((s) => s.count));
  const peakSlot =
    totalTx > 0 ? slots.reduce((best, cur) => (cur.count > best.count ? cur : best), slots[0]) : null;

  return { slots, totalTx, maxCount, peakSlot };
}

/**
 * Mount the Executive Analytics Bento Row (7-col Trend Chart + 5-col Peak Hours) inside Dashboard.
 */
export function mountExecutiveAnalyticsRow(mountEl, { transactions = [] } = {}) {
  if (!mountEl) return;

  const render = () => {
    const trend = buildTrendSeries(transactions, activeTrendDays);
    const peak = buildPeakHoursData(transactions);

    const growthBadge =
      trend.growthPct === null
        ? `<span class="ls-pill ls-pill-neutral text-[11px]">Periode Awal</span>`
        : trend.growthPct >= 0
          ? `<span class="ls-pill ls-pill-sehat text-[11px] tabular-nums">+${trend.growthPct}% vs ${activeTrendDays} hr lalu</span>`
          : `<span class="ls-pill ls-pill-boncos text-[11px] tabular-nums">${trend.growthPct}% vs ${activeTrendDays} hr lalu</span>`;

    mountEl.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4">
        <!-- LEFT (7 col): Grafik Tren Omzet vs Profit Bersih -->
        <article class="ls-bento-tile p-5 lg:col-span-7 flex flex-col justify-between gap-3.5">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-[14.5px] font-semibold text-ink">Tren Omzet &amp; Profit Bersih</h2>
                ${growthBadge}
              </div>
              <p class="text-[11.5px] text-inkMuted mt-0.5">
                Batang hijau muda = Omzet &bull; Garis hijau tua = Profit Bersih
              </p>
            </div>
            <div class="ls-segmented shrink-0" role="tablist" aria-label="Rentang Tren Analitik">
              <button type="button" data-trend-days="7" class="ls-segmented-btn !text-[11px] !px-2.5 !py-1 ${activeTrendDays === 7 ? 'is-active' : ''}">7 Hari</button>
              <button type="button" data-trend-days="30" class="ls-segmented-btn !text-[11px] !px-2.5 !py-1 ${activeTrendDays === 30 ? 'is-active' : ''}">30 Hari</button>
            </div>
          </div>

          <div class="w-full overflow-hidden">
            ${buildTrendSvg(trend, activeTrendDays)}
          </div>

          <div class="pt-3 border-t border-borderDefault grid grid-cols-3 gap-2.5 tabular-nums text-[12px]">
            <div>
              <span class="text-[11px] text-inkMuted block">Omzet ${activeTrendDays} Hr</span>
              <strong class="text-ink font-semibold">${formatRupiah(trend.totalRevenue)}</strong>
            </div>
            <div>
              <span class="text-[11px] text-inkMuted block">Profit ${activeTrendDays} Hr</span>
              <strong class="text-brand font-semibold">${formatRupiah(trend.totalProfit)}</strong>
            </div>
            <div>
              <span class="text-[11px] text-inkMuted block">Rata-rata / Hari</span>
              <strong class="text-ink font-semibold">${formatRupiah(trend.avgDailyRevenue)}</strong>
            </div>
          </div>
        </article>

        <!-- RIGHT (5 col): Peta Jam Ramai (Peak Hours) -->
        <article class="ls-bento-tile p-5 lg:col-span-5 flex flex-col justify-between gap-3.5">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="text-[14.5px] font-semibold text-ink">Peta Jam Ramai (Peak Hours)</h2>
              <p class="text-[11.5px] text-inkMuted mt-0.5">
                Distribusi transaksi berdasarkan jam untuk atur stok &amp; jadwal staf.
              </p>
            </div>
            <span class="ls-pill ls-pill-neutral tabular-nums shrink-0">${peak.totalTx} trx</span>
          </div>

          <div class="space-y-2.5">
            ${peak.slots
              .map((slot) => {
                const ratio = peak.totalTx > 0 ? slot.count / peak.maxCount : 0;
                const isPeak = peak.peakSlot && peak.peakSlot.id === slot.id && slot.count > 0;
                return `
                  <div class="space-y-1">
                    <div class="flex items-center justify-between text-[11.5px] tabular-nums">
                      <span class="${isPeak ? 'font-semibold text-brand' : 'text-inkSecondary'}">
                        ${slot.label} <span class="text-inkMuted font-normal">(${slot.sub})</span>
                      </span>
                      <span class="${isPeak ? 'font-bold text-brand' : 'font-medium text-ink'}">${slot.count} trx</span>
                    </div>
                    <div class="w-full h-2 rounded-full bg-subtle overflow-hidden">
                      <div
                        class="ls-bar-scale-fill h-full w-full rounded-full ${isPeak ? 'bg-brand' : 'bg-[#94A3B8]/60'}"
                        data-scale-bar="${ratio.toFixed(3)}"
                        style="transform: scaleX(0);"
                      ></div>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="p-3 rounded-[10px] border border-borderDefault bg-subtle/50 text-[11.5px] text-inkSecondary leading-relaxed flex items-start gap-2">
            <i data-lucide="clock" class="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" aria-hidden="true"></i>
            <span>
              ${
                peak.peakSlot
                  ? `Jam tersibuk: <strong class="text-ink">${peak.peakSlot.label} (${peak.peakSlot.sub})</strong> dengan ${peak.peakSlot.count} transaksi. Siapkan stok bahan &amp; prep dapur 30 menit sebelumnya.`
                  : 'Catat transaksi di tab Kasir agar peta jam ramai otomatis terisi.'
              }
            </span>
          </div>
        </article>
      </div>
    `;

    refreshIcons();
    animateScaleBars(mountEl);

    mountEl.querySelectorAll('[data-trend-days]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextDays = Number(btn.dataset.trendDays) === 30 ? 30 : 7;
        if (nextDays === activeTrendDays) return;
        activeTrendDays = nextDays;
        render();
      });
    });
  };

  render();
}
