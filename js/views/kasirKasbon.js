/**
 * Kasir — Sub-Tab 3: Buku Kasbon (Piutang Pelanggan)
 * Daftar transaksi dengan isPaid === false, tombol Tagih via WA (encoded), dan Tandai Lunas.
 */

import { getAll, getSettings, put } from '../db.js';
import { safeNum } from '../hppEngine.js';
import {
  escapeHtml,
  formatRupiah,
  formatDate,
  buildWhatsAppTagihText,
  buildWhatsAppUrl,
  copyTextToClipboard,
  showToast,
  refreshIcons,
} from '../utils.js';

export async function renderKasirKasbonTab(container, { onMutated, onSwitchSubTab }) {
  const [settings, transactions] = await Promise.all([getSettings(), getAll('transactions')]);

  const unpaidList = transactions
    .filter((tx) => tx.isPaid === false)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  const totalKasbon = unpaidList.reduce((sum, tx) => sum + safeNum(tx.totalRevenue, 0), 0);
  const uniqueCustomers = new Set(unpaidList.map((tx) => (tx.customerName || 'Pelanggan').trim().toLowerCase())).size;

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Summary Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:gap-4">
        <article class="ls-card p-4 lg:p-5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[12px] font-medium text-inkMuted">Total Kasbon Belum Lunas</span>
            <span class="ls-pill ${totalKasbon > 0 ? 'ls-pill-waspada' : 'ls-pill-sehat'}">
              ${totalKasbon > 0 ? 'Perlu Ditagih' : 'Bebas Piutang'}
            </span>
          </div>
          <p class="text-[28px] font-semibold text-ink tracking-tight leading-tight tabular-nums mt-2">
            ${formatRupiah(totalKasbon)}
          </p>
        </article>

        <article class="ls-card p-4 lg:p-5 flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[12px] font-medium text-inkMuted">Jumlah Pelanggan / Catatan</span>
            <span class="text-[12px] text-inkMuted tabular-nums">${unpaidList.length} transaksi</span>
          </div>
          <div class="flex items-end justify-between gap-3">
            <p class="text-[28px] font-semibold text-ink tracking-tight leading-tight tabular-nums">
              ${uniqueCustomers} <span class="text-[14px] font-medium text-inkMuted">pelanggan</span>
            </p>
            <button type="button" id="btn-kasbon-to-pos" class="ls-btn-secondary !min-h-[36px] text-[12px] px-3">
              + Catat Kasbon di POS
            </button>
          </div>
        </article>
      </div>

      <!-- Unpaid Kasbon List -->
      ${
        unpaidList.length === 0
          ? `
            <div class="ls-card p-8 text-center">
              <p class="text-[15px] font-semibold text-ink">Semua kasbon sudah lunas</p>
              <p class="text-[13px] text-inkSecondary mt-1">
                Tidak ada piutang pelanggan yang belum dibayar. Transaksi dengan metode pembayaran "Kasbon" di Kasir POS akan muncul otomatis di sini.
              </p>
            </div>
          `
          : `
            <div class="ls-card overflow-hidden">
              <div class="divide-y divide-borderDefault">
                ${unpaidList
                  .map((tx) => {
                    const itemsText = (tx.items || []).map((i) => `${i.qty}x ${i.name}`).join(', ');
                    const waText = buildWhatsAppTagihText(tx, settings);
                    const waUrl = buildWhatsAppUrl(tx.customerPhone || '', waText);

                    return `
                      <div class="px-4 lg:px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-subtle/30 transition-colors">
                        <div class="min-w-0 space-y-1">
                          <div class="flex items-center gap-2 flex-wrap">
                            <h3 class="text-[14px] font-semibold text-ink">${escapeHtml(tx.customerName || 'Pelanggan Tanpa Nama')}</h3>
                            <span class="ls-pill ls-pill-waspada">Belum Lunas</span>
                            ${
                              tx.customerPhone
                                ? `<span class="text-[11px] text-inkMuted tabular-nums">${escapeHtml(tx.customerPhone)}</span>`
                                : ''
                            }
                          </div>
                          <p class="text-[13px] text-inkSecondary truncate">${escapeHtml(itemsText)}</p>
                          <p class="text-[12px] text-inkMuted tabular-nums">${formatDate(tx.date, 'full')}</p>
                        </div>

                        <div class="flex flex-wrap items-center justify-between lg:justify-end gap-2.5 pt-2 lg:pt-0 border-t lg:border-t-0 border-borderDefault shrink-0">
                          <span class="text-[16px] font-semibold text-ink tabular-nums mr-1">${formatRupiah(tx.totalRevenue)}</span>
                          <div class="flex items-center gap-2">
                            <a
                              href="${escapeHtml(waUrl)}"
                              target="_blank"
                              rel="noopener noreferrer"
                              class="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-[10px] bg-warnSoft text-warn hover:bg-[#FEF3C7] text-[12px] font-semibold transition-colors no-underline"
                              title="Buka WhatsApp dengan template pesan tagih sopan"
                            >
                              <i data-lucide="message-circle" class="w-3.5 h-3.5" aria-hidden="true"></i>
                              <span>Tagih via WA</span>
                            </a>
                            <button
                              type="button"
                              data-copy-tagih="${escapeHtml(tx.id)}"
                              class="ls-btn-secondary !min-h-[38px] px-2.5 text-[12px]"
                              title="Salin pesan tagihan"
                              aria-label="Salin pesan tagihan"
                            >
                              <i data-lucide="copy" class="w-3.5 h-3.5" aria-hidden="true"></i>
                            </button>
                            <button
                              type="button"
                              data-mark-paid="${escapeHtml(tx.id)}"
                              class="ls-btn-primary !min-h-[38px] px-3 text-[12px]"
                            >
                              <i data-lucide="check" class="w-3.5 h-3.5" aria-hidden="true"></i>
                              <span>Tandai Lunas</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `
      }
    </div>
  `;

  refreshIcons();

  container.querySelector('#btn-kasbon-to-pos')?.addEventListener('click', () => {
    if (onSwitchSubTab) onSwitchSubTab('pos');
  });

  container.querySelectorAll('[data-copy-tagih]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tx = unpaidList.find((t) => t.id === btn.dataset.copyTagih);
      if (!tx) return;
      try {
        await copyTextToClipboard(buildWhatsAppTagihText(tx, settings));
        showToast('Pesan tagihan kasbon disalin ke clipboard.');
      } catch {
        showToast('Gagal menyalin pesan.', 'warning');
      }
    });
  });

  container.querySelectorAll('[data-mark-paid]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tx = unpaidList.find((t) => t.id === btn.dataset.markPaid);
      if (!tx) return;
      await put('transactions', {
        ...tx,
        isPaid: true,
        paidAt: new Date().toISOString(),
      });
      showToast(`Kasbon ${tx.customerName || 'pelanggan'} ditandai Lunas.`);
      await onMutated();
    });
  });
}
