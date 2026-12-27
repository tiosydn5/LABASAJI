/**
 * LabaSaji Shift Kasir & Rekonsiliasi Laci Uang UI (High-End Pillar #1)
 * - Compact shift status bar mounted in Kasir POS (safe in Cashier Locked Mode: zero HPP/profit shown)
 * - Buka Shift modal (Nama Kasir + Modal Awal Laci)
 * - Tutup Shift & Rekonsiliasi Laci modal (Expected vs Actual Cash + live Selisih + WA Owner)
 * - Riwayat Shift modal for owner audit
 */

import { getAll, getSettings } from '../db.js';
import {
  getShiftState,
  openCashierShift,
  computeShiftSummary,
  closeCashierShift,
  buildShiftClosingWaText,
} from '../proOps.js';
import { safeNum } from '../hppEngine.js';
import {
  escapeHtml,
  formatRupiah,
  formatDate,
  copyTextToClipboard,
  showToast,
  refreshIcons,
} from '../utils.js';

const SHIFT_MODAL_ID = 'kasir-shift-modal';

function openShiftModal(html) {
  let modal = document.getElementById(SHIFT_MODAL_ID);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = SHIFT_MODAL_ID;
    modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-3 sm:p-4 bg-ink/45';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);
  }
  modal.innerHTML = html;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  refreshIcons();

  const close = () => closeShiftModal();
  modal.onclick = (e) => {
    if (e.target === modal) close();
  };
  const esc = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', esc);
  modal._escHandler = esc;
  return modal;
}

function closeShiftModal() {
  const modal = document.getElementById(SHIFT_MODAL_ID);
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

function showOpenShiftModal(onUpdated) {
  const modal = openShiftModal(`
    <div class="ls-card w-[95vw] sm:w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
      <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <span class="w-9 h-9 rounded-[10px] bg-brandSoft text-brand flex items-center justify-center shrink-0">
            <i data-lucide="wallet" class="w-4 h-4" aria-hidden="true"></i>
          </span>
          <div>
            <h2 class="text-[16px] font-semibold text-ink">Buka Shift Kasir</h2>
            <p class="text-[12px] text-inkMuted">Catat modal awal laci sebelum mulai berjualan.</p>
          </div>
        </div>
        <button type="button" data-close-shift class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle hover:text-ink flex items-center justify-center" aria-label="Tutup">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>

      <form id="form-open-shift" class="p-5 space-y-4">
        <div>
          <label for="input-shift-cashier" class="block text-[12px] font-medium text-inkSecondary mb-1">Nama Kasir / Petugas</label>
          <input id="input-shift-cashier" type="text" required placeholder="Contoh: Rina (Shift Pagi)" class="ls-input" />
        </div>
        <div>
          <label for="input-shift-opening" class="block text-[12px] font-medium text-inkSecondary mb-1">Modal Awal Laci / Uang Kembalian (Rp)</label>
          <input id="input-shift-opening" type="number" min="0" step="1000" value="200000" required class="ls-input tabular-nums" />
          <p class="text-[11px] text-inkMuted mt-1">Uang tunai fisik yang disiapkan di laci saat mulai shift.</p>
        </div>
        <div class="flex items-center justify-end gap-2 pt-2 border-t border-borderDefault">
          <button type="button" data-close-shift class="ls-btn-secondary">Batal</button>
          <button type="submit" class="ls-btn-primary">
            <i data-lucide="play" class="w-4 h-4" aria-hidden="true"></i>
            <span>Mulai Shift</span>
          </button>
        </div>
      </form>
    </div>
  `);

  modal.querySelectorAll('[data-close-shift]').forEach((b) => b.addEventListener('click', closeShiftModal));
  modal.querySelector('#form-open-shift')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const cashierName = modal.querySelector('#input-shift-cashier')?.value || 'Kasir';
    const openingCash = safeNum(modal.querySelector('#input-shift-opening')?.value, 0);
    openCashierShift({ cashierName, openingCash });
    closeShiftModal();
    showToast(`Shift "${cashierName.trim()}" dibuka dengan modal laci ${formatRupiah(openingCash)}.`);
    if (onUpdated) onUpdated();
  });
}

function showShiftClosedReceiptModal(closedRecord, settings) {
  const waText = buildShiftClosingWaText(closedRecord, settings);
  const variance = Number(closedRecord.variance) || 0;
  const statusMeta =
    variance === 0
      ? { label: 'Laci Pas (Rp 0)', pill: 'ls-pill-sehat' }
      : variance > 0
        ? { label: `Lebih +${formatRupiah(variance)}`, pill: 'ls-pill-waspada' }
        : { label: `Minus -${formatRupiah(Math.abs(variance))}`, pill: 'ls-pill-boncos' };

  const modal = openShiftModal(`
    <div class="ls-card w-[95vw] sm:w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
      <div class="px-5 py-4 border-b border-borderDefault bg-brandSoft/40 flex items-center justify-between gap-2 shrink-0">
        <div>
          <div class="flex items-center gap-2">
            <h2 class="text-[16px] font-semibold text-ink">Shift Ditutup &amp; Direkonsiliasi</h2>
            <span class="ls-pill ${statusMeta.pill} tabular-nums">${escapeHtml(statusMeta.label)}</span>
          </div>
          <p class="text-[12px] text-inkSecondary mt-0.5">Kirim laporan rekonsiliasi laci ini ke WhatsApp Owner.</p>
        </div>
        <button type="button" data-close-shift class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-surface hover:text-ink flex items-center justify-center shrink-0" aria-label="Tutup">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>

      <div class="p-5 overflow-y-auto space-y-4">
        <textarea id="shift-wa-textarea" rows="12" class="ls-input !min-h-[240px] text-[12px] leading-relaxed font-sans tabular-nums">${escapeHtml(waText)}</textarea>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a id="btn-shift-send-wa" href="https://wa.me/?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener noreferrer" class="ls-btn-primary text-center no-underline">
            <i data-lucide="message-circle" class="w-4 h-4" aria-hidden="true"></i>
            <span>Kirim ke WA Owner</span>
          </a>
          <button type="button" id="btn-shift-copy-wa" class="ls-btn-secondary">
            <i data-lucide="copy" class="w-4 h-4" aria-hidden="true"></i>
            <span>Salin Rekap Shift</span>
          </button>
        </div>
      </div>
    </div>
  `);

  const ta = modal.querySelector('#shift-wa-textarea');
  const waBtn = modal.querySelector('#btn-shift-send-wa');
  ta?.addEventListener('input', () => {
    if (waBtn) waBtn.href = `https://wa.me/?text=${encodeURIComponent(ta.value)}`;
  });
  modal.querySelector('#btn-shift-copy-wa')?.addEventListener('click', async () => {
    try {
      await copyTextToClipboard(ta?.value || waText);
      showToast('Rekap tutup shift disalin ke clipboard.');
    } catch {
      showToast('Gagal menyalin rekap shift.', 'warning');
    }
  });
  modal.querySelectorAll('[data-close-shift]').forEach((b) => b.addEventListener('click', closeShiftModal));
}

async function showCloseShiftModal(activeShift, onUpdated) {
  const [settings, transactions, expenses] = await Promise.all([
    getSettings(),
    getAll('transactions'),
    getAll('expenses'),
  ]);
  const summary = computeShiftSummary(activeShift, transactions, expenses);

  const modal = openShiftModal(`
    <div class="ls-card w-[95vw] sm:w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
      <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-2 shrink-0">
        <div>
          <h2 class="text-[16px] font-semibold text-ink">Tutup Shift &amp; Rekonsiliasi Laci</h2>
          <p class="text-[12px] text-inkMuted">
            Kasir: <strong>${escapeHtml(activeShift.cashierName)}</strong> &bull; Mulai ${formatDate(activeShift.openedAt, 'time')}
          </p>
        </div>
        <button type="button" data-close-shift class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle hover:text-ink flex items-center justify-center shrink-0" aria-label="Tutup">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>

      <form id="form-close-shift" class="p-5 overflow-y-auto space-y-4">
        <div class="p-3.5 rounded-[12px] border border-borderDefault bg-subtle/50 space-y-2 text-[12.5px] tabular-nums">
          <div class="flex justify-between">
            <span class="text-inkSecondary">Transaksi selama shift</span>
            <strong class="text-ink">${summary.txCount} trx (${formatRupiah(summary.totalSales)})</strong>
          </div>
          <div class="flex justify-between">
            <span class="text-inkSecondary">Modal Awal Laci</span>
            <span class="text-ink font-medium">${formatRupiah(summary.openingCash)}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-inkSecondary">Penjualan Tunai (Cash)</span>
            <span class="text-brand font-medium">+${formatRupiah(summary.cashSales)}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-inkSecondary">Non-Tunai (QRIS &amp; Transfer)</span>
            <span class="text-inkMuted">${formatRupiah(summary.nonCashSales)} (tidak di laci)</span>
          </div>
          <div class="flex justify-between">
            <span class="text-inkSecondary">Pengeluaran selama shift</span>
            <span class="text-danger font-medium">-${formatRupiah(summary.totalShiftExpenses)}</span>
          </div>
          <div class="pt-2 border-t border-borderDefault flex justify-between text-[13.5px]">
            <span class="font-semibold text-ink">Uang Tunai Seharusnya di Laci</span>
            <strong class="text-ink">${formatRupiah(summary.expectedCash)}</strong>
          </div>
        </div>

        <div>
          <label for="input-shift-actual-cash" class="block text-[12px] font-semibold text-ink mb-1">
            Uang Tunai Fisik yang Dihitung di Laci (Rp)
          </label>
          <input
            id="input-shift-actual-cash"
            type="number"
            min="0"
            step="500"
            value="${Math.max(0, summary.expectedCash)}"
            required
            class="ls-input text-[16px] font-bold tabular-nums"
          />
        </div>

        <div id="shift-variance-box" class="p-3 rounded-[10px] border border-[#A7F3D0] bg-brandSoft/50 flex items-center justify-between gap-2 text-[13px] tabular-nums">
          <span class="font-medium text-inkSecondary">Selisih Laci</span>
          <strong id="shift-variance-val" class="text-brand">PAS (Rp 0)</strong>
        </div>

        <div>
          <label for="input-shift-note" class="block text-[12px] font-medium text-inkSecondary mb-1">Catatan Shift (Opsional)</label>
          <input id="input-shift-note" type="text" placeholder="Contoh: Setor ke owner, tukar uang receh, dll." class="ls-input" />
        </div>

        <div class="flex items-center justify-end gap-2 pt-2 border-t border-borderDefault">
          <button type="button" data-close-shift class="ls-btn-secondary">Batal</button>
          <button type="submit" class="ls-btn-primary">
            <i data-lucide="check-circle-2" class="w-4 h-4" aria-hidden="true"></i>
            <span>Tutup Shift &amp; Buat Laporan</span>
          </button>
        </div>
      </form>
    </div>
  `);

  const actualInput = modal.querySelector('#input-shift-actual-cash');
  const varBox = modal.querySelector('#shift-variance-box');
  const varVal = modal.querySelector('#shift-variance-val');

  const updateVariancePreview = () => {
    const actual = Math.max(0, Math.round(safeNum(actualInput?.value, 0)));
    const diff = actual - summary.expectedCash;
    if (!varBox || !varVal) return;
    if (diff === 0) {
      varBox.className = 'p-3 rounded-[10px] border border-[#A7F3D0] bg-brandSoft/50 flex items-center justify-between gap-2 text-[13px] tabular-nums';
      varVal.className = 'text-brand';
      varVal.textContent = 'PAS (Rp 0)';
    } else if (diff > 0) {
      varBox.className = 'p-3 rounded-[10px] border border-[#FDE68A] bg-warnSoft/60 flex items-center justify-between gap-2 text-[13px] tabular-nums';
      varVal.className = 'text-warn';
      varVal.textContent = `LEBIH +${formatRupiah(diff)}`;
    } else {
      varBox.className = 'p-3 rounded-[10px] border border-[#FECACA] bg-dangerSoft/60 flex items-center justify-between gap-2 text-[13px] tabular-nums';
      varVal.className = 'text-danger';
      varVal.textContent = `MINUS -${formatRupiah(Math.abs(diff))}`;
    }
  };

  actualInput?.addEventListener('input', updateVariancePreview);
  updateVariancePreview();

  modal.querySelectorAll('[data-close-shift]').forEach((b) => b.addEventListener('click', closeShiftModal));
  modal.querySelector('#form-close-shift')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const actualCash = Math.max(0, Math.round(safeNum(actualInput?.value, 0)));
    const note = modal.querySelector('#input-shift-note')?.value || '';
    const closedRecord = closeCashierShift({ actualCash, note, transactions, expenses });
    if (onUpdated) onUpdated();
    showShiftClosedReceiptModal(closedRecord, settings);
  });
}

async function showShiftHistoryModal() {
  const [settings, state] = await Promise.all([getSettings(), Promise.resolve(getShiftState())]);
  const history = state.history || [];

  const modal = openShiftModal(`
    <div class="ls-card w-[95vw] sm:w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden">
      <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-2 shrink-0">
        <div>
          <h2 class="text-[16px] font-semibold text-ink">Riwayat Shift &amp; Rekonsiliasi Laci</h2>
          <p class="text-[12px] text-inkMuted">${history.length} shift terakhir tersimpan lokal di perangkat ini.</p>
        </div>
        <button type="button" data-close-shift class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle hover:text-ink flex items-center justify-center shrink-0" aria-label="Tutup">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>

      <div class="p-5 overflow-y-auto space-y-2.5">
        ${
          history.length === 0
            ? `<p class="text-[13px] text-inkMuted text-center py-6">Belum ada riwayat shift yang ditutup.</p>`
            : history
                .map((rec) => {
                  const v = Number(rec.variance) || 0;
                  const vPill =
                    v === 0
                      ? `<span class="ls-pill ls-pill-sehat tabular-nums">Pas</span>`
                      : v > 0
                        ? `<span class="ls-pill ls-pill-waspada tabular-nums">+${formatRupiah(v)}</span>`
                        : `<span class="ls-pill ls-pill-boncos tabular-nums">-${formatRupiah(Math.abs(v))}</span>`;
                  return `
                    <div class="p-3.5 rounded-[12px] border border-borderDefault bg-subtle/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div class="min-w-0 space-y-0.5">
                        <div class="flex flex-wrap items-center gap-2">
                          <p class="text-[13.5px] font-semibold text-ink">${escapeHtml(rec.cashierName)}</p>
                          ${vPill}
                        </div>
                        <p class="text-[11.5px] text-inkMuted tabular-nums">
                          ${formatDate(rec.openedAt, 'full')} &rarr; ${formatDate(rec.closedAt, 'time')}
                        </p>
                        <p class="text-[12px] text-inkSecondary tabular-nums">
                          Seharusnya ${formatRupiah(rec.expectedCash)} &bull; Fisik <strong>${formatRupiah(rec.actualCash)}</strong> &bull; ${rec.summary?.txCount || 0} trx
                        </p>
                      </div>
                      <button type="button" data-view-shift-wa="${escapeHtml(rec.id)}" class="ls-btn-secondary !min-h-[34px] text-[12px] px-3 shrink-0 self-start sm:self-center">
                        <i data-lucide="message-circle" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                        <span>Rekap WA</span>
                      </button>
                    </div>
                  `;
                })
                .join('')
        }
      </div>
    </div>
  `);

  modal.querySelectorAll('[data-close-shift]').forEach((b) => b.addEventListener('click', closeShiftModal));
  modal.querySelectorAll('[data-view-shift-wa]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rec = history.find((h) => h.id === btn.dataset.viewShiftWa);
      if (rec) showShiftClosedReceiptModal(rec, settings);
    });
  });
}

/**
 * Mount the compact Shift Kasir bar inside Kasir POS.
 */
export function mountKasirShiftBar(mountEl, { isLocked = false, onShiftChanged } = {}) {
  if (!mountEl) return;

  const render = () => {
    const state = getShiftState();
    const active = state.activeShift;

    mountEl.innerHTML = active
      ? `
        <div class="ls-card px-4 py-2.5 bg-brandSoft/45 border-[#A7F3D0] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full bg-brand shrink-0" aria-hidden="true"></span>
            <p class="text-[12.5px] text-ink truncate sm:whitespace-normal tabular-nums">
              <strong>Shift Aktif:</strong> ${escapeHtml(active.cashierName)}
              <span class="text-inkSecondary">&bull; Mulai ${formatDate(active.openedAt, 'time')} &bull; Modal Laci ${formatRupiah(active.openingCash)}</span>
            </p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            ${
              !isLocked && state.history.length > 0
                ? `<button type="button" id="btn-shift-history" class="ls-btn-secondary !min-h-[34px] text-[11.5px] px-2.5">
                     Riwayat (${state.history.length})
                   </button>`
                : ''
            }
            <button type="button" id="btn-close-active-shift" class="ls-btn-primary !min-h-[34px] text-[12px] px-3 whitespace-nowrap">
              <i data-lucide="calculator" class="w-3.5 h-3.5" aria-hidden="true"></i>
              <span>Tutup Shift &amp; Hitung Laci</span>
            </button>
          </div>
        </div>
      `
      : `
        <div class="ls-card px-4 py-2.5 bg-subtle/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-7 h-7 rounded-[8px] bg-surface border border-borderDefault text-brand flex items-center justify-center shrink-0">
              <i data-lucide="wallet" class="w-3.5 h-3.5" aria-hidden="true"></i>
            </span>
            <p class="text-[12px] text-inkSecondary">
              <strong class="text-ink">Shift Kasir &amp; Laci Uang:</strong> Buka shift untuk catat modal awal &amp; cek selisih uang fisik saat tutup toko.
            </p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            ${
              !isLocked && state.history.length > 0
                ? `<button type="button" id="btn-shift-history" class="ls-btn-secondary !min-h-[34px] text-[11.5px] px-2.5">
                     Riwayat (${state.history.length})
                   </button>`
                : ''
            }
            <button type="button" id="btn-open-new-shift" class="ls-btn-secondary !min-h-[34px] text-[12px] px-3 whitespace-nowrap">
              <i data-lucide="play" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
              <span>Buka Shift</span>
            </button>
          </div>
        </div>
      `;

    refreshIcons();

    mountEl.querySelector('#btn-open-new-shift')?.addEventListener('click', () => {
      showOpenShiftModal(() => {
        render();
        if (onShiftChanged) onShiftChanged();
      });
    });

    mountEl.querySelector('#btn-close-active-shift')?.addEventListener('click', () => {
      showCloseShiftModal(active, () => {
        render();
        if (onShiftChanged) onShiftChanged();
      });
    });

    mountEl.querySelector('#btn-shift-history')?.addEventListener('click', () => {
      showShiftHistoryModal();
    });
  };

  render();
}
