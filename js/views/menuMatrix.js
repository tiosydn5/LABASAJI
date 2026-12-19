/**
 * Matriks Menu 2x2: "Andalan vs Beban" (Menu Engineering)
 * Reusable component for both Dashboard summary card and full interactive 2x2 modal/view.
 */

import { computeMenuEngineeringMatrix } from '../simEngine.js';
import { escapeHtml, formatRupiah, formatPercent, refreshIcons } from '../utils.js';

export function buildMenuMatrixGridHtml(matrix) {
  const order = ['andalan', 'harta', 'kuda', 'beban'];

  return `
    <div class="space-y-3">
      ${
        !matrix.hasEnoughTx
          ? `
            <div class="p-3 rounded-[10px] bg-infoSoft border border-[#BFDBFE] text-[12px] text-info">
              Transaksi Kasir masih ${matrix.txCount} catatan (&lt; 3). Klasifikasi saat ini berbasis analisis margin dan akan semakin akurat seiring transaksi masuk.
            </div>
          `
          : `
            <p class="text-[12px] text-inkMuted tabular-nums">
              Acuan rata-rata: Margin <strong>${matrix.avgMargin}%</strong> &bull; Volume <strong>${matrix.avgVolume} porsi/menu</strong> (dari ${matrix.txCount} transaksi).
            </p>
          `
      }

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        ${order
          .map((key) => {
            const q = matrix.quadrants[key];
            return `
              <div class="p-4 rounded-[14px] border border-borderDefault bg-surface flex flex-col justify-between gap-3">
                <div>
                  <div class="flex items-center justify-between gap-2">
                    <div>
                      <h4 class="text-[14px] font-semibold text-ink">${escapeHtml(q.title)}</h4>
                      <p class="text-[11px] text-inkMuted">${escapeHtml(q.subtitle)}</p>
                    </div>
                    <span class="${q.pillClass} tabular-nums">${q.items.length} menu</span>
                  </div>

                  ${
                    q.items.length === 0
                      ? `<p class="text-[12px] text-inkMuted italic py-3">Belum ada menu di kuadran ini.</p>`
                      : `
                        <div class="divide-y divide-borderDefault mt-2.5">
                          ${q.items
                            .map(
                              (m) => `
                                <div class="py-2 flex items-center justify-between gap-2 text-[12px]">
                                  <div class="min-w-0">
                                    <p class="font-medium text-ink truncate">${escapeHtml(m.name)}</p>
                                    <p class="text-[11px] text-inkMuted tabular-nums">Terjual ${m.qtySold} porsi &bull; Profit ${formatRupiah(m.netProfit)}</p>
                                  </div>
                                  <span class="font-semibold text-ink tabular-nums shrink-0">${formatPercent(m.marginPercent)}</span>
                                </div>
                              `
                            )
                            .join('')}
                        </div>
                      `
                  }
                </div>

                <p class="text-[11px] text-inkSecondary pt-2 border-t border-borderDefault leading-relaxed">
                  <strong>Saran:</strong> ${escapeHtml(q.advice)}
                </p>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

/**
 * Open a clean modal displaying the full 2x2 Menu Engineering Matrix with channel selector.
 */
export function openMenuMatrixModal({ menus, transactions, settings, initialChannel = 'offline' }) {
  let channelKey = initialChannel;
  const channels = [
    { key: 'offline', label: 'Offline' },
    { key: 'gofood', label: 'GoFood' },
    { key: 'grabfood', label: 'GrabFood' },
    { key: 'shopeefood', label: 'ShopeeFood' },
  ];

  let modal = document.getElementById('menu-matrix-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'menu-matrix-modal';
    modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-4 bg-ink/40 no-print';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);
  }

  const close = () => {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    modal.innerHTML = '';
    document.body.style.overflow = '';
    if (modal._esc) {
      document.removeEventListener('keydown', modal._esc);
      modal._esc = null;
    }
  };

  const renderModal = () => {
    const matrix = computeMenuEngineeringMatrix({ menus, transactions, settings, channelKey });
    modal.innerHTML = `
      <div class="ls-card w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold text-ink">Matriks Menu 2x2: Andalan vs Beban</h2>
            <p class="text-[12px] text-inkMuted">Analisis kombinasi margin profit dan volume penjualan untuk keputusan menu.</p>
          </div>
          <div class="flex items-center gap-2">
            <div class="ls-segmented" role="tablist">
              ${channels
                .map(
                  (c) => `
                    <button type="button" role="tab" data-mm-ch="${c.key}" aria-selected="${channelKey === c.key ? 'true' : 'false'}" class="ls-segmented-btn !text-[11px] !px-2.5 !py-1 ${channelKey === c.key ? 'is-active' : ''}">
                      ${c.label}
                    </button>
                  `
                )
                .join('')}
            </div>
            <button type="button" data-close-mm class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle flex items-center justify-center" aria-label="Tutup">
              <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        <div class="p-5 overflow-y-auto bg-canvas/60">
          ${buildMenuMatrixGridHtml(matrix)}
        </div>
      </div>
    `;
    refreshIcons();

    modal.querySelector('[data-close-mm]')?.addEventListener('click', close);
    modal.querySelectorAll('[data-mm-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        channelKey = btn.dataset.mmCh;
        renderModal();
      });
    });
  };

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  modal.onclick = (e) => {
    if (e.target === modal) close();
  };
  modal._esc = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', modal._esc);

  renderModal();
}
