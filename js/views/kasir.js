/**
 * LabaSaji Kasir View Controller (Phase 3)
 * 4 Sub-Tab Segmented Pill: Kasir POS, Pengeluaran, Buku Kasbon, Amplop Laba.
 */

import { getAll, getSettings } from '../db.js';
import { isCashierModeActive } from '../pinAuth.js';
import { isPro } from '../license.js';
import { renderProFeatureLockCard } from './upgradeModal.js';
import { renderKasirPosTab } from './kasirPos.js';
import { renderKasirPengeluaranTab } from './kasirPengeluaran.js';
import { renderKasirKasbonTab } from './kasirKasbon.js';
import { renderKasirAmplopTab } from './kasirAmplop.js';
import { mountKasirShiftBar } from './kasirShift.js';
import { openDailyClosingModal } from '../storeExtras.js';
import { refreshIcons } from '../utils.js';

let activeKasirSubTab = 'pos';

export function setKasirSubTab(subTab) {
  if (['pos', 'pengeluaran', 'kasbon', 'amplop'].includes(subTab)) {
    activeKasirSubTab = subTab;
  }
}

export async function renderKasirView(container, { period, navigate, onDataChanged, onToggleCashierLock, onOpenUnlockPin, onOpenUpgrade }) {
  if (!isPro()) {
    renderProFeatureLockCard(container, {
      title: 'Kasir Mini, Auto-Potong Stok & Buku Kasbon',
      badge: 'LabaSaji Pro',
      icon: 'receipt-text',
      description:
        'Catat penjualan Offline maupun Ojol dalam 2 ketukan, potong stok bahan baku otomatis sesuai resep, kirim Nota WhatsApp, kelola pengeluaran, tagih kasbon via WA, dan bagi laba ke Amplop Laba.',
      highlights: [
        'Kasir POS cepat dengan harga otomatis per channel (Offline, GoFood, GrabFood, ShopeeFood)',
        'Auto-potong stok bahan baku (termasuk memecah sub-resep secara proporsional)',
        'Nota WhatsApp instan, Buku Kasbon + tombol Tagih WA, Pengeluaran, & Amplop Laba',
        'Mode Kasir Karyawan terkunci PIN Owner 4-digit agar HPP & profit tetap rahasia',
      ],
      onOpenUpgrade: () =>
        onOpenUpgrade && onOpenUpgrade('Aktifkan LabaSaji Pro untuk membuka Kasir Mini, Buku Kasbon, Pengeluaran, dan Amplop Laba.'),
    });
    return;
  }

  const [settings, transactions] = await Promise.all([getSettings(), getAll('transactions')]);
  const locked = isCashierModeActive();
  const hasPin = Boolean(settings.pinHash);

  // In Cashier Locked Mode, force POS sub-tab only (no Pengeluaran, Kasbon, or Amplop Laba)
  if (locked && activeKasirSubTab !== 'pos') {
    activeKasirSubTab = 'pos';
  }

  const unpaidKasbonCount = transactions.filter((t) => t.isPaid === false).length;

  const allTabs = [
    { id: 'pos', label: 'Kasir POS', badge: null },
    { id: 'pengeluaran', label: 'Pengeluaran', badge: null },
    { id: 'kasbon', label: 'Buku Kasbon', badge: unpaidKasbonCount > 0 ? unpaidKasbonCount : null },
    { id: 'amplop', label: 'Amplop Laba', badge: null },
  ];
  const tabs = locked ? allTabs.filter((t) => t.id === 'pos') : allTabs;

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Page Header + Sub-Tabs + Cashier Lock Control -->
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <h1 class="text-[20px] lg:text-[22px] font-semibold text-ink tracking-tight leading-tight">
              ${locked ? 'Mode Kasir Karyawan' : 'Kasir Mini &amp; Arus Kas'}
            </h1>
            ${locked ? '<span class="ls-pill ls-pill-waspada">Terkunci PIN Owner</span>' : ''}
          </div>
          <p class="text-[13px] text-inkMuted mt-0.5">
            ${
              locked
                ? 'Hanya menampilkan Kasir POS, Nota WhatsApp, dan Riwayat Hari Ini (tanpa data HPP &amp; profit).'
                : 'Catat penjualan cepat dengan auto-potong stok, kelola pengeluaran, kasbon, dan alokasi laba.'
            }
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          ${
            !locked
              ? `
                <div class="ls-segmented overflow-x-auto max-w-full" role="tablist" aria-label="Sub-menu Kasir">
                  ${tabs
                    .map(
                      (t) => `
                        <button
                          type="button"
                          role="tab"
                          data-kasir-tab="${t.id}"
                          aria-selected="${activeKasirSubTab === t.id ? 'true' : 'false'}"
                          class="ls-segmented-btn ${activeKasirSubTab === t.id ? 'is-active' : ''}"
                        >
                          <span>${t.label}</span>
                          ${
                            t.badge !== null
                              ? `<span class="px-1.5 py-0.5 rounded-full text-[11px] tabular-nums bg-warnSoft text-warn font-semibold">${t.badge}</span>`
                              : ''
                          }
                        </button>
                      `
                    )
                    .join('')}
                </div>
                <button type="button" id="btn-kasir-daily-closing" class="ls-btn-secondary !min-h-[38px] text-[12px] px-3 shrink-0" title="Kirim ringkasan tutup toko hari ini ke WhatsApp">
                  <i data-lucide="message-circle" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                  <span>Tutup Toko (WA)</span>
                </button>
              `
              : ''
          }

          ${
            locked
              ? `
                <button type="button" id="btn-kasir-unlock-owner" class="ls-btn-primary !min-h-[38px] text-[12px] px-3.5 shrink-0">
                  <i data-lucide="lock-open" class="w-4 h-4" aria-hidden="true"></i>
                  <span>Buka Kunci Owner</span>
                </button>
              `
              : hasPin
                ? `
                  <button type="button" id="btn-kasir-activate-lock" class="ls-btn-secondary !min-h-[38px] text-[12px] px-3 shrink-0" title="Kunci tampilan hanya ke Kasir POS untuk karyawan">
                    <i data-lucide="lock" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                    <span>Aktifkan Mode Kasir</span>
                  </button>
                `
                : ''
          }
        </div>
      </div>

      <!-- Shift Kasir Bar (visible in POS & Cashier Locked Mode, zero HPP/profit exposed) -->
      ${activeKasirSubTab === 'pos' || locked ? '<div id="kasir-shift-bar-mount"></div>' : ''}

      <!-- Active Sub-Tab Content -->
      <div id="kasir-subtab-content"></div>
    </div>
  `;

  refreshIcons();

  if (activeKasirSubTab === 'pos' || locked) {
    mountKasirShiftBar(container.querySelector('#kasir-shift-bar-mount'), {
      isLocked: locked,
    });
  }

  const subContentEl = container.querySelector('#kasir-subtab-content');

  const handleMutated = async () => {
    await renderKasirView(container, { period, navigate, onDataChanged, onToggleCashierLock, onOpenUnlockPin });
  };

  const handleSwitchSubTab = async (nextTab) => {
    setKasirSubTab(nextTab);
    await renderKasirView(container, { period, navigate, onDataChanged, onToggleCashierLock, onOpenUnlockPin });
  };

  container.querySelectorAll('[data-kasir-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.kasirTab;
      if (next && next !== activeKasirSubTab) {
        handleSwitchSubTab(next);
      }
    });
  });

  container.querySelector('#btn-kasir-daily-closing')?.addEventListener('click', async () => {
    const [latestSettings, latestTx, latestExp, latestIng] = await Promise.all([
      getSettings(),
      getAll('transactions'),
      getAll('expenses'),
      getAll('ingredients'),
    ]);
    openDailyClosingModal({
      settings: latestSettings,
      transactions: latestTx,
      expenses: latestExp,
      ingredients: latestIng,
    });
  });

  container.querySelector('#btn-kasir-activate-lock')?.addEventListener('click', () => {
    if (onToggleCashierLock) onToggleCashierLock(true);
  });

  container.querySelector('#btn-kasir-unlock-owner')?.addEventListener('click', () => {
    if (onOpenUnlockPin) onOpenUnlockPin();
  });

  if (activeKasirSubTab === 'pos' || locked) {
    await renderKasirPosTab(subContentEl, { period: locked ? 'today' : period, navigate, onMutated: handleMutated, isLocked: locked });
  } else if (activeKasirSubTab === 'pengeluaran') {
    await renderKasirPengeluaranTab(subContentEl, { period, onMutated: handleMutated });
  } else if (activeKasirSubTab === 'kasbon') {
    await renderKasirKasbonTab(subContentEl, {
      onMutated: handleMutated,
      onSwitchSubTab: handleSwitchSubTab,
    });
  } else {
    await renderKasirAmplopTab(subContentEl, { period, onMutated: handleMutated });
  }
}
