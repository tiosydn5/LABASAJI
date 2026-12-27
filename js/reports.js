/**
 * LabaSaji Reports, Print & CSV Export Module (Phase 4)
 * - Kartu SOP Dapur (Print-friendly, strictly NO HPP/price/margin)
 * - Rapor Bisnis Bulanan (1-Page A4 @media print)
 * - CSV Export (UTF-8 BOM for Excel / Google Sheets Indonesia)
 */

import { safeNum } from './hppEngine.js';
import { getStoredBusinessLogo } from './storeExtras.js';
import {
  escapeHtml,
  formatRupiah,
  formatNumber,
  formatDate,
  getChannelLabel,
  showToast,
  refreshIcons,
} from './utils.js';

const MONTHS_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function openReportModal(modalId, html) {
  let modal = document.getElementById(modalId);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-4 bg-ink/40 no-print';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);
  }
  modal.innerHTML = html;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  refreshIcons();

  const handleEsc = (e) => {
    if (e.key === 'Escape') closeReportModal(modalId);
  };
  modal.onclick = (e) => {
    if (e.target === modal) closeReportModal(modalId);
  };
  document.addEventListener('keydown', handleEsc);
  modal._escHandler = handleEsc;
  return modal;
}

function closeReportModal(modalId) {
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

function triggerCleanPrint(sheetHtml) {
  let root = document.getElementById('print-sheet-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'print-sheet-root';
    document.body.appendChild(root);
  }
  root.innerHTML = sheetHtml;
  window.print();
}

/**
 * 1. Kartu SOP Dapur (Strictly NO HPP, NO purchase price, NO selling price, NO margin).
 */
export function openSopDapurModal(menu, { ingredients, subRecipes, settings }) {
  const ingMap = new Map((ingredients || []).map((i) => [i.id, i]));
  const subMap = new Map((subRecipes || []).map((s) => [s.id, s]));
  const portions = Math.max(1, safeNum(menu?.portions, 1));

  const compositionRows = (menu?.items || []).map((item) => {
    if (item.type === 'subRecipe') {
      const sr = subMap.get(item.refId);
      const subDetails = (sr?.items || [])
        .map((si) => {
          const ing = ingMap.get(si.ingredientId);
          return ing ? `${ing.name} (${formatNumber(si.qty)} ${ing.usageUnit})` : null;
        })
        .filter(Boolean)
        .join(', ');
      return {
        badge: 'Sub-Resep',
        name: sr?.name || 'Sub-resep tidak ditemukan',
        qtyText: `${formatNumber(item.qty)} ${sr?.yieldUnit || ''}`,
        detail: subDetails ? `Komposisi 1 batch (${formatNumber(sr?.yieldQty)} ${sr?.yieldUnit}): ${subDetails}` : '',
      };
    }
    const ing = ingMap.get(item.refId);
    return {
      badge: 'Bahan Baku',
      name: ing?.name || 'Bahan tidak ditemukan',
      qtyText: `${formatNumber(item.qty)} ${ing?.usageUnit || ''}`,
      detail: '',
    };
  });

  const storedLogo = getStoredBusinessLogo();

  const buildSopSheetHtml = (notesText = '') => `
    <div class="sop-print-sheet bg-white text-ink p-6 rounded-[12px] border border-borderDefault space-y-5">
      <div class="flex items-start justify-between gap-4 pb-4 border-b-2 border-ink">
        <div class="flex items-start gap-3.5 min-w-0">
          ${
            storedLogo
              ? `<div class="w-14 h-14 rounded-[10px] border border-borderDefault bg-white p-1 flex items-center justify-center shrink-0">
                   <img src="${escapeHtml(storedLogo)}" alt="Logo ${escapeHtml(settings?.businessName || 'Usaha')}" class="max-w-full max-h-full object-contain" />
                 </div>`
              : ''
          }
          <div class="min-w-0">
            <p class="text-[11px] font-semibold uppercase tracking-widest text-brand">Kartu Standar Resep &amp; SOP Dapur</p>
            <h2 class="text-[22px] font-bold text-ink mt-0.5">${escapeHtml(menu.name)}</h2>
            <p class="text-[13px] text-inkSecondary mt-0.5">
              ${escapeHtml(settings?.businessName || 'LabaSaji')} &bull; Kategori: ${escapeHtml(menu.category || 'Umum')}
            </p>
          </div>
        </div>
        <div class="text-right shrink-0 p-2.5 rounded-[10px] border border-borderDefault bg-subtle/50">
          <p class="text-[11px] text-inkMuted uppercase font-semibold">Hasil Resep</p>
          <p class="text-[18px] font-bold text-ink tabular-nums">${portions} Porsi</p>
        </div>
      </div>

      <div>
        <h3 class="text-[13px] font-semibold uppercase tracking-wide text-inkSecondary mb-2.5">Takaran Bahan &amp; Sub-Resep</h3>
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-borderStrong text-[11px] uppercase text-inkMuted">
              <th class="py-2 pr-3">No</th>
              <th class="py-2 pr-3">Bahan / Sub-Resep</th>
              <th class="py-2 pr-3">Jenis</th>
              <th class="py-2 text-right">Takaran Pakai</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-borderDefault text-[13px]">
            ${compositionRows
              .map(
                (r, idx) => `
                  <tr>
                    <td class="py-2.5 pr-3 text-inkMuted tabular-nums align-top">${idx + 1}</td>
                    <td class="py-2.5 pr-3 align-top">
                      <p class="font-semibold text-ink">${escapeHtml(r.name)}</p>
                      ${r.detail ? `<p class="text-[11px] text-inkMuted mt-0.5">${escapeHtml(r.detail)}</p>` : ''}
                    </td>
                    <td class="py-2.5 pr-3 text-[12px] text-inkSecondary align-top">${escapeHtml(r.badge)}</td>
                    <td class="py-2.5 text-right font-semibold text-ink tabular-nums align-top whitespace-nowrap">${escapeHtml(r.qtyText)}</td>
                  </tr>
                `
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <div class="pt-2">
        <h3 class="text-[13px] font-semibold uppercase tracking-wide text-inkSecondary mb-2">Catatan Cara Pembuatan &amp; Penyajian</h3>
        <div class="p-3.5 rounded-[10px] border border-dashed border-borderStrong min-h-[84px] text-[13px] text-inkSecondary whitespace-pre-wrap leading-relaxed">
          ${notesText ? escapeHtml(notesText) : '1. Siapkan seluruh bahan sesuai takaran gramasi di atas.\n2. Pastikan suhu penyajian, kebersihan alat, dan kemasan sesuai standar outlet.'}
        </div>
      </div>

      <div class="pt-3 border-t border-borderDefault flex items-center justify-between text-[11px] text-inkMuted">
        <span>Dokumen internal dapur &mdash; Standar takaran &amp; penyajian</span>
        <span>Dicetak: ${formatDate(new Date().toISOString(), 'date')}</span>
      </div>
    </div>
  `;

  const modal = openReportModal(
    'sop-dapur-modal',
    `
      <div class="ls-card w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold text-ink">Cetak Kartu SOP Dapur (Tanpa HPP)</h2>
            <p class="text-[12px] text-inkMuted">Aman dibagikan ke karyawan dapur — semua angka biaya, HPP, dan harga disembunyikan.</p>
          </div>
          <button type="button" data-close-sop class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle flex items-center justify-center" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-4 bg-canvas/60">
          <div>
            <label for="sop-custom-notes" class="block text-[12px] font-medium text-inkSecondary mb-1">Catatan Penyajian / Langkah Kerja (Opsional)</label>
            <textarea id="sop-custom-notes" rows="2" class="ls-input !min-h-[68px]" placeholder="Contoh: Seduh espresso 36ml, tuang sirup aren 30ml, tambah es batu penuh, lalu susu UHT..."></textarea>
          </div>
          <div id="sop-preview-container">
            ${buildSopSheetHtml('')}
          </div>
        </div>

        <div class="px-5 py-3.5 border-t border-borderDefault bg-surface flex items-center justify-end gap-2.5">
          <button type="button" data-close-sop class="ls-btn-secondary">Tutup</button>
          <button type="button" id="btn-print-sop-now" class="ls-btn-primary">
            <i data-lucide="printer" class="w-4 h-4" aria-hidden="true"></i>
            <span>Cetak / Simpan PDF</span>
          </button>
        </div>
      </div>
    `
  );

  modal.querySelectorAll('[data-close-sop]').forEach((b) => b.addEventListener('click', () => closeReportModal('sop-dapur-modal')));

  const notesEl = modal.querySelector('#sop-custom-notes');
  const previewEl = modal.querySelector('#sop-preview-container');
  notesEl?.addEventListener('input', () => {
    if (previewEl) previewEl.innerHTML = buildSopSheetHtml(notesEl.value.trim());
  });

  modal.querySelector('#btn-print-sop-now')?.addEventListener('click', () => {
    triggerCleanPrint(buildSopSheetHtml(notesEl?.value.trim() || ''));
  });
}

/**
 * 2. Rapor Bisnis Bulanan (1-Page A4 @media print).
 */
export function openMonthlyReportModal({ settings, transactions, expenses }) {
  const now = new Date();
  let selectedYear = now.getFullYear();
  let selectedMonth = now.getMonth(); // 0..11

  const years = [now.getFullYear(), now.getFullYear() - 1, now.getFullYear() - 2];

  function buildReportHtml(year, month) {
    const periodLabel = `${MONTHS_FULL_ID[month]} ${year}`;
    const monthTx = (transactions || []).filter((tx) => {
      const d = new Date(tx.date);
      return !Number.isNaN(d.getTime()) && d.getFullYear() === year && d.getMonth() === month;
    });
    const monthExp = (expenses || []).filter((exp) => {
      const d = new Date(exp.date);
      return !Number.isNaN(d.getTime()) && d.getFullYear() === year && d.getMonth() === month;
    });

    const totalOmzet = monthTx.reduce((s, t) => s + safeNum(t.totalRevenue, 0), 0);
    const totalHpp = monthTx.reduce((s, t) => s + safeNum(t.totalHpp, 0), 0);
    const totalChannelFee = monthTx.reduce((s, t) => s + safeNum(t.channelFee, 0), 0);
    const grossProfit = totalOmzet - totalHpp - totalChannelFee;
    const totalExpenses = monthExp.reduce((s, e) => s + safeNum(e.amount, 0), 0);
    const realNetProfit = grossProfit - totalExpenses;

    const unpaidKasbonTotal = (transactions || [])
      .filter((t) => t.isPaid === false)
      .reduce((s, t) => s + safeNum(t.totalRevenue, 0), 0);

    // Channel breakdown
    const channelKeys = ['offline', 'gofood', 'grabfood', 'shopeefood'];
    const channelSummary = channelKeys.map((key) => {
      const list = monthTx.filter((t) => t.channel === key);
      const rev = list.reduce((s, t) => s + safeNum(t.totalRevenue, 0), 0);
      const fee = list.reduce((s, t) => s + safeNum(t.channelFee, 0), 0);
      const prof = list.reduce((s, t) => s + safeNum(t.netProfit, 0), 0);
      return { key, label: getChannelLabel(key), count: list.length, rev, fee, prof };
    });

    // Top 5 Menu Terlaris
    const menuStats = new Map();
    monthTx.forEach((tx) => {
      (tx.items || []).forEach((it) => {
        const prev = menuStats.get(it.name) || { name: it.name, qty: 0, revenue: 0 };
        prev.qty += safeNum(it.qty, 0);
        prev.revenue += safeNum(it.price, 0) * safeNum(it.qty, 0);
        menuStats.set(it.name, prev);
      });
    });
    const topMenus = [...menuStats.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);

    // Amplop Laba based on real positive profit
    const allocBase = Math.max(0, realNetProfit);
    const mPct = safeNum(settings?.envelopes?.modal, 50);
    const oPct = safeNum(settings?.envelopes?.owner, 30);
    const ePct = safeNum(settings?.envelopes?.emergency, 20);

    return `
      <div class="a4-report-sheet bg-white text-ink p-6 rounded-[12px] border border-borderDefault space-y-5">
        <!-- Header -->
        <div class="flex items-start justify-between gap-4 pb-4 border-b-2 border-ink">
          <div class="flex items-start gap-3.5 min-w-0">
            ${
              getStoredBusinessLogo()
                ? `<div class="w-14 h-14 rounded-[10px] border border-borderDefault bg-white p-1 flex items-center justify-center shrink-0">
                     <img src="${escapeHtml(getStoredBusinessLogo())}" alt="Logo ${escapeHtml(settings?.businessName || 'Usaha')}" class="max-w-full max-h-full object-contain" />
                   </div>`
                : ''
            }
            <div class="min-w-0">
              <p class="text-[11px] font-semibold uppercase tracking-widest text-brand">Rapor Bisnis Bulanan — LabaSaji</p>
              <h2 class="text-[22px] font-bold text-ink mt-0.5">${escapeHtml(settings?.businessName || 'Usaha Kuliner')}</h2>
              <p class="text-[12px] text-inkSecondary mt-0.5">Periode Laporan: <strong>${escapeHtml(periodLabel)}</strong> &bull; ${monthTx.length} transaksi</p>
            </div>
          </div>
          <div class="text-right text-[11px] text-inkMuted shrink-0">
            <p>Dicetak: ${formatDate(new Date().toISOString(), 'date')}</p>
            ${settings?.phone ? `<p class="tabular-nums">WA: ${escapeHtml(settings.phone)}</p>` : ''}
          </div>
        </div>

        <!-- Ringkasan Finansial -->
        <div class="space-y-1.5">
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div class="p-3 rounded-[10px] border border-borderDefault">
              <p class="text-[10px] font-semibold uppercase text-inkMuted">Total Omzet</p>
              <p class="text-[15px] font-bold text-ink tabular-nums mt-1">${formatRupiah(totalOmzet)}</p>
            </div>
            <div class="p-3 rounded-[10px] border border-borderDefault">
              <p class="text-[10px] font-semibold uppercase text-inkMuted">Total HPP</p>
              <p class="text-[15px] font-bold text-ink tabular-nums mt-1">${formatRupiah(totalHpp)}</p>
            </div>
            <div class="p-3 rounded-[10px] border border-borderDefault">
              <p class="text-[10px] font-semibold uppercase text-inkMuted">Potongan Ojol</p>
              <p class="text-[15px] font-bold text-danger tabular-nums mt-1">-${formatRupiah(totalChannelFee)}</p>
            </div>
            <div class="p-3 rounded-[10px] border border-borderDefault">
              <p class="text-[10px] font-semibold uppercase text-inkMuted">Pengeluaran</p>
              <p class="text-[15px] font-bold text-danger tabular-nums mt-1">-${formatRupiah(totalExpenses)}</p>
            </div>
            <div class="p-3 rounded-[10px] border border-brand bg-brandSoft/50 col-span-2 sm:col-span-1">
              <p class="text-[10px] font-semibold uppercase text-brand">Laba Bersih Riil</p>
              <p class="text-[15px] font-bold ${realNetProfit < 0 ? 'text-danger' : 'text-brand'} tabular-nums mt-1">${formatRupiah(realNetProfit)}</p>
            </div>
          </div>
          <p class="text-[10px] text-inkMuted">
            Rumus Laba Bersih Riil = Total Omzet &minus; Total HPP &minus; Potongan Channel/Ojol &minus; Total Pengeluaran.
          </p>
        </div>

        <!-- Amplop Laba & Kasbon -->
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div class="sm:col-span-8 p-3.5 rounded-[10px] border border-borderDefault space-y-2">
            <p class="text-[12px] font-semibold text-ink">Alokasi Amplop Laba (dari Laba Bersih Riil)</p>
            <div class="grid grid-cols-3 gap-2 text-[12px] tabular-nums">
              <div class="p-2 rounded-[8px] bg-subtle/60">
                <span class="text-[11px] text-inkMuted block">Modal Putar (${mPct}%)</span>
                <strong class="text-ink">${formatRupiah(Math.round(allocBase * (mPct / 100)))}</strong>
              </div>
              <div class="p-2 rounded-[8px] bg-subtle/60">
                <span class="text-[11px] text-inkMuted block">Gaji Owner (${oPct}%)</span>
                <strong class="text-ink">${formatRupiah(Math.round(allocBase * (oPct / 100)))}</strong>
              </div>
              <div class="p-2 rounded-[8px] bg-subtle/60">
                <span class="text-[11px] text-inkMuted block">Dana Darurat (${ePct}%)</span>
                <strong class="text-ink">${formatRupiah(Math.round(allocBase * (ePct / 100)))}</strong>
              </div>
            </div>
          </div>
          <div class="sm:col-span-4 p-3.5 rounded-[10px] border border-borderDefault flex flex-col justify-between">
            <p class="text-[12px] font-semibold text-ink">Piutang Kasbon Aktif</p>
            <p class="text-[18px] font-bold ${unpaidKasbonTotal > 0 ? 'text-warn' : 'text-brand'} tabular-nums">${formatRupiah(unpaidKasbonTotal)}</p>
            <p class="text-[11px] text-inkMuted leading-snug">
              ${
                unpaidKasbonTotal > 0
                  ? 'Sudah tercatat di omzet/laba, namun belum diterima sebagai uang tunai fisik di laci.'
                  : 'Tidak ada kasbon belum lunas saat ini.'
              }
            </p>
          </div>
        </div>

        <!-- Rincian Per Channel & Top 5 Menu -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <h3 class="text-[12px] font-semibold uppercase tracking-wide text-inkSecondary mb-2">Rincian Per Channel</h3>
            <table class="w-full text-left border-collapse text-[12px] tabular-nums">
              <thead>
                <tr class="border-b border-borderStrong text-[10px] uppercase text-inkMuted">
                  <th class="py-1.5">Channel</th>
                  <th class="py-1.5 text-right">Trx</th>
                  <th class="py-1.5 text-right">Omzet</th>
                  <th class="py-1.5 text-right">Profit</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-borderDefault">
                ${channelSummary
                  .map(
                    (c) => `
                      <tr>
                        <td class="py-2 font-medium text-ink">${escapeHtml(c.label)}</td>
                        <td class="py-2 text-right text-inkMuted">${c.count}</td>
                        <td class="py-2 text-right text-ink">${formatRupiah(c.rev)}</td>
                        <td class="py-2 text-right font-semibold text-brand">${formatRupiah(c.prof)}</td>
                      </tr>
                    `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <div>
            <h3 class="text-[12px] font-semibold uppercase tracking-wide text-inkSecondary mb-2">Top 5 Menu Terlaris</h3>
            ${
              topMenus.length === 0
                ? `<p class="text-[12px] text-inkMuted py-3">Belum ada data penjualan pada bulan ${escapeHtml(periodLabel)}.</p>`
                : `
                  <table class="w-full text-left border-collapse text-[12px] tabular-nums">
                    <thead>
                      <tr class="border-b border-borderStrong text-[10px] uppercase text-inkMuted">
                        <th class="py-1.5">Menu</th>
                        <th class="py-1.5 text-right">Terjual</th>
                        <th class="py-1.5 text-right">Omzet</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-borderDefault">
                      ${topMenus
                        .map(
                          (m) => `
                            <tr>
                              <td class="py-2 font-medium text-ink">${escapeHtml(m.name)}</td>
                              <td class="py-2 text-right text-inkMuted">${m.qty} porsi</td>
                              <td class="py-2 text-right font-semibold text-ink">${formatRupiah(m.revenue)}</td>
                            </tr>
                          `
                        )
                        .join('')}
                    </tbody>
                  </table>
                `
            }
          </div>
        </div>

        <p class="pt-3 border-t border-borderDefault text-[10px] text-inkMuted leading-relaxed">
          Catatan: Laporan ini merupakan alat bantu pencatatan operasional UMKM dari LabaSaji dan bukan pengganti laporan akuntansi atau perpajakan resmi.
        </p>
      </div>
    `;
  }

  const modal = openReportModal(
    'monthly-report-modal',
    `
      <div class="ls-card w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold text-ink">Rapor Bisnis Bulanan (PDF A4)</h2>
            <p class="text-[12px] text-inkMuted">Ringkasan 1 halaman A4 siap cetak atau simpan sebagai PDF.</p>
          </div>
          <div class="flex items-center gap-2">
            <select id="report-month-select" class="ls-input !min-h-[36px] text-[13px] w-36" aria-label="Pilih bulan">
              ${MONTHS_FULL_ID.map((m, idx) => `<option value="${idx}" ${idx === selectedMonth ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
            <select id="report-year-select" class="ls-input !min-h-[36px] text-[13px] w-24 tabular-nums" aria-label="Pilih tahun">
              ${years.map((y) => `<option value="${y}" ${y === selectedYear ? 'selected' : ''}>${y}</option>`).join('')}
            </select>
            <button type="button" data-close-report class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle flex items-center justify-center" aria-label="Tutup">
              <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        <div id="monthly-report-body" class="p-5 overflow-y-auto bg-canvas/60">
          ${buildReportHtml(selectedYear, selectedMonth)}
        </div>

        <div class="px-5 py-3.5 border-t border-borderDefault bg-surface flex items-center justify-end gap-2.5">
          <button type="button" data-close-report class="ls-btn-secondary">Tutup</button>
          <button type="button" id="btn-print-a4-report" class="ls-btn-primary">
            <i data-lucide="printer" class="w-4 h-4" aria-hidden="true"></i>
            <span>Cetak / Simpan PDF (A4)</span>
          </button>
        </div>
      </div>
    `
  );

  const bodyEl = modal.querySelector('#monthly-report-body');
  const monthSel = modal.querySelector('#report-month-select');
  const yearSel = modal.querySelector('#report-year-select');

  const refreshReport = () => {
    selectedMonth = Number(monthSel.value);
    selectedYear = Number(yearSel.value);
    if (bodyEl) bodyEl.innerHTML = buildReportHtml(selectedYear, selectedMonth);
  };

  monthSel?.addEventListener('change', refreshReport);
  yearSel?.addEventListener('change', refreshReport);

  modal.querySelectorAll('[data-close-report]').forEach((b) => b.addEventListener('click', () => closeReportModal('monthly-report-modal')));
  modal.querySelector('#btn-print-a4-report')?.addEventListener('click', () => {
    triggerCleanPrint(buildReportHtml(selectedYear, selectedMonth));
  });
}

/**
 * 3. CSV Export Utilities (UTF-8 with BOM for Excel / Google Sheets Indonesia).
 */
function csvCell(value) {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsvFile(filename, headers, rows) {
  const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportTransactionsCSV(transactions) {
  const sorted = [...(transactions || [])].sort((a, b) => new Date(b.date) - new Date(a.date));
  const headers = [
    'ID',
    'Tanggal',
    'Channel',
    'Item',
    'Omzet (Rp)',
    'HPP (Rp)',
    'Potongan Channel (Rp)',
    'Profit Bersih (Rp)',
    'Metode Bayar',
    'Status',
    'Pelanggan',
  ];
  const rows = sorted.map((tx) => [
    tx.id,
    formatDate(tx.date, 'full'),
    getChannelLabel(tx.channel),
    (tx.items || []).map((i) => `${i.qty}x ${i.name}`).join('; '),
    Math.round(safeNum(tx.totalRevenue, 0)),
    Math.round(safeNum(tx.totalHpp, 0)),
    Math.round(safeNum(tx.channelFee, 0)),
    Math.round(safeNum(tx.netProfit, 0)),
    tx.paymentMethod || 'Tunai',
    tx.isPaid ? 'Lunas' : 'Kasbon',
    tx.customerName || '',
  ]);

  const stamp = new Date().toISOString().slice(0, 10);
  downloadCsvFile(`labasaji-transaksi-${stamp}.csv`, headers, rows);
  showToast(`Export ${rows.length} transaksi ke CSV berhasil.`);
}

export function exportExpensesCSV(expenses) {
  const sorted = [...(expenses || [])].sort((a, b) => new Date(b.date) - new Date(a.date));
  const headers = ['ID', 'Tanggal', 'Kategori', 'Judul Pengeluaran', 'Nominal (Rp)', 'Catatan'];
  const rows = sorted.map((exp) => [
    exp.id,
    formatDate(exp.date, 'full'),
    exp.category || 'Lainnya',
    exp.title || '',
    Math.round(safeNum(exp.amount, 0)),
    exp.note || '',
  ]);

  const stamp = new Date().toISOString().slice(0, 10);
  downloadCsvFile(`labasaji-pengeluaran-${stamp}.csv`, headers, rows);
  showToast(`Export ${rows.length} pengeluaran ke CSV berhasil.`);
}
