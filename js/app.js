/**
 * LabaSaji Application Entry Point
 * Initializes IndexedDB, period state, router, header business identity,
 * Owner PIN 4-Digit Cashier Lock Mode, Settings modal, and PWA Service Worker.
 */

import { initDB, getSettings, ensurePersistentStorage } from './db.js';
import { createRouter } from './router.js';
import { renderDashboardView } from './views/dashboard.js';
import { renderDapurView } from './views/dapur.js';
import { renderKasirView } from './views/kasir.js';
import { renderBelanjaView } from './views/belanja.js';
import { renderSimulasiView } from './views/simulasi.js';
import { renderPlaceholderView, renderSettingsModalContent } from './views/placeholders.js';
import {
  isCashierModeActive,
  setCashierModeActive,
  verifyOwnerPin,
  getPinLockoutRemainingMs,
} from './pinAuth.js';
import { isPro, silentVerifyIfNeeded } from './license.js';
import { initPwaInstall } from './pwaInstall.js';
import { openUpgradeModal, openClaimLicenseModal } from './views/upgradeModal.js';
import { triggerViewEnterTransition } from './motionEngine.js';
import { escapeHtml, refreshIcons, showToast } from './utils.js';

const appState = {
  period: 'today',
  route: 'dashboard',
};

let router = null;

function syncPlanBadgeUI() {
  const pro = isPro();
  const desktopBadge = document.getElementById('desktop-plan-badge');
  const mobileBadge = document.getElementById('mobile-plan-badge');

  if (desktopBadge) {
    desktopBadge.textContent = pro ? 'Pro' : 'Lite';
    desktopBadge.className = pro
      ? 'ls-pill ls-pill-sehat border border-[#A7F3D0] transition-colors shrink-0'
      : 'ls-pill ls-pill-neutral hover:border-borderStrong border border-borderDefault transition-colors shrink-0';
    desktopBadge.title = pro ? 'LabaSaji Pro Aktif — Kelola Lisensi' : 'Mode Lite Gratis — Upgrade ke Pro';
  }

  if (mobileBadge) {
    mobileBadge.textContent = pro ? 'Pro' : 'Lite';
    mobileBadge.className = pro
      ? 'ls-pill ls-pill-sehat !py-0.5 !px-2 !text-[10px] shrink-0'
      : 'ls-pill ls-pill-neutral !py-0.5 !px-2 !text-[10px] shrink-0';
  }
}

function handleOpenUpgrade(reason = '') {
  openUpgradeModal({
    reason,
    onActivated: async () => {
      syncPlanBadgeUI();
      await renderCurrentView();
    },
  });
}

async function syncBusinessNameUI() {
  const settings = await getSettings();
  const desktopEl = document.getElementById('desktop-business-name');
  const mobileEl = document.getElementById('mobile-business-name');
  if (desktopEl) desktopEl.textContent = settings.businessName;
  if (mobileEl) mobileEl.textContent = settings.businessName;
  syncPlanBadgeUI();
}

/**
 * Sync top navigation bar & mobile bottom bar visibility when Cashier Mode (PIN Lock) is active.
 */
function syncCashierLockChrome() {
  const locked = isCashierModeActive();

  // Desktop nav tabs: hide all except Kasir when locked
  document.querySelectorAll('header [role="tab"][data-route]').forEach((btn) => {
    const isKasir = btn.dataset.route === 'kasir';
    btn.classList.toggle('hidden', locked && !isKasir);
  });

  // Mobile bottom nav: hide entire bar when locked so employees stay inside Kasir POS cleanly
  const mobileNav = document.querySelector('nav[aria-label="Navigasi Mobile"]');
  if (mobileNav) {
    mobileNav.classList.toggle('hidden', locked);
  }

  // Hide Period selectors & Settings buttons when locked
  document.querySelectorAll('[data-period-select], [data-open-settings], #desktop-business-trigger').forEach((el) => {
    el.classList.toggle('hidden', locked);
  });
}

/**
 * Open 4-Digit PIN Keypad Modal to unlock Owner Mode (with 5-attempt / 30s brute-force cooldown).
 */
async function openOwnerUnlockModal() {
  const settings = await getSettings();
  if (!settings.pinHash) {
    setCashierModeActive(false);
    syncCashierLockChrome();
    await renderCurrentView();
    return;
  }

  let entered = '';
  let countdownTimer = null;

  let modal = document.getElementById('owner-pin-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'owner-pin-modal';
    modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-4 bg-ink/50';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);
  }

  const cleanup = () => {
    if (countdownTimer) {
      window.clearInterval(countdownTimer);
      countdownTimer = null;
    }
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    modal.innerHTML = '';
    document.body.style.overflow = '';
  };

  const renderKeypad = (feedbackMsg = '', feedbackType = 'muted') => {
    const remainingMs = getPinLockoutRemainingMs();
    const isLockedOut = remainingMs > 0;
    const secs = Math.ceil(remainingMs / 1000);

    const dotsHtml = [0, 1, 2, 3]
      .map(
        (idx) =>
          `<span class="w-4 h-4 rounded-full border-2 transition-colors ${
            idx < entered.length ? 'bg-brand border-brand' : 'bg-surface border-borderStrong'
          }"></span>`
      )
      .join('');

    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];

    modal.innerHTML = `
      <div class="ls-card w-full max-w-xs overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-2">
          <div>
            <h2 class="text-[15px] font-semibold text-ink">Buka Kunci Owner</h2>
            <p class="text-[12px] text-inkMuted">Masukkan PIN 4 digit Anda.</p>
          </div>
          <button type="button" id="btn-close-pin-modal" class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle flex items-center justify-center" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <div class="p-5 space-y-4">
          <div class="flex items-center justify-center gap-4 py-2" aria-label="PIN dimasukkan: ${entered.length} dari 4 digit">
            ${dotsHtml}
          </div>

          <p id="pin-feedback" class="text-center text-[12px] min-h-[18px] tabular-nums ${
            isLockedOut || feedbackType === 'danger' ? 'text-danger font-medium' : 'text-inkMuted'
          }">
            ${
              isLockedOut
                ? `Terlalu banyak percobaan. Coba lagi dalam ${secs} detik.`
                : escapeHtml(feedbackMsg || 'Ketuk angka untuk memasukkan PIN')
            }
          </p>

          <div class="grid grid-cols-3 gap-2">
            ${keys
              .map((k) => {
                if (k === 'clear') {
                  return `<button type="button" data-pin-key="clear" ${isLockedOut ? 'disabled' : ''} class="h-12 rounded-[10px] border border-borderDefault bg-subtle text-[12px] font-semibold text-inkSecondary hover:bg-borderDefault">Hapus</button>`;
                }
                if (k === 'back') {
                  return `<button type="button" data-pin-key="back" ${isLockedOut ? 'disabled' : ''} class="h-12 rounded-[10px] border border-borderDefault bg-subtle text-inkSecondary hover:bg-borderDefault flex items-center justify-center" aria-label="Hapus 1 digit"><i data-lucide="delete" class="w-4 h-4" aria-hidden="true"></i></button>`;
                }
                return `<button type="button" data-pin-key="${k}" ${isLockedOut ? 'disabled' : ''} class="h-12 rounded-[10px] border border-borderDefault bg-surface text-[18px] font-semibold text-ink tabular-nums hover:bg-subtle active:bg-brandSoft">${k}</button>`;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;

    refreshIcons();

    modal.querySelector('#btn-close-pin-modal')?.addEventListener('click', cleanup);

    if (isLockedOut) {
      if (!countdownTimer) {
        countdownTimer = window.setInterval(() => {
          const rem = getPinLockoutRemainingMs();
          if (rem <= 0) {
            window.clearInterval(countdownTimer);
            countdownTimer = null;
            entered = '';
            renderKeypad('Silakan masukkan PIN kembali.');
          } else {
            const el = modal.querySelector('#pin-feedback');
            if (el) el.textContent = `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(rem / 1000)} detik.`;
          }
        }, 500);
      }
      return;
    }

    modal.querySelectorAll('[data-pin-key]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.pinKey;
        if (key === 'clear') {
          entered = '';
          renderKeypad();
          return;
        }
        if (key === 'back') {
          entered = entered.slice(0, -1);
          renderKeypad();
          return;
        }
        if (entered.length < 4) {
          entered += key;
          if (entered.length === 4) {
            const res = await verifyOwnerPin(entered, settings.pinHash);
            if (res.ok) {
              cleanup();
              setCashierModeActive(false);
              syncCashierLockChrome();
              showToast('Mode Owner terbuka kembali.');
              await renderCurrentView();
            } else {
              entered = '';
              if (res.locked) {
                renderKeypad('', 'danger');
              } else {
                renderKeypad(`PIN salah. Sisa percobaan: ${res.attemptsLeft}x.`, 'danger');
              }
            }
          } else {
            renderKeypad();
          }
        }
      });
    });
  };

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  modal.onclick = (e) => {
    if (e.target === modal) cleanup();
  };
  renderKeypad();
}

async function handleToggleCashierLock(enable) {
  if (enable) {
    const settings = await getSettings();
    if (!settings.pinHash) {
      showToast('Atur PIN Owner 4-digit di Pengaturan terlebih dahulu.', 'warning');
      return;
    }
    setCashierModeActive(true);
    syncCashierLockChrome();
    showToast('Mode Kasir Karyawan diaktifkan.', 'info');
    router.navigate('kasir');
  } else {
    await openOwnerUnlockModal();
  }
}

async function handlePeriodChange(nextPeriod) {
  if (!['today', 'week', 'month'].includes(nextPeriod) || nextPeriod === appState.period) return;
  appState.period = nextPeriod;
  document.querySelectorAll('[data-period-select]').forEach((s) => {
    s.value = appState.period;
  });
  await renderCurrentView();
}

async function renderCurrentView() {
  const viewEl = document.getElementById('app-view');
  if (!viewEl) return;

  syncCashierLockChrome();

  // Enforce Cashier Lock Mode: force route to 'kasir' if locked
  if (isCashierModeActive() && appState.route !== 'kasir') {
    appState.route = 'kasir';
    if (window.location.hash !== '#kasir') {
      window.location.hash = '#kasir';
    }
  }

  try {
    triggerViewEnterTransition(viewEl);

    if (appState.route === 'dashboard') {
      await renderDashboardView(viewEl, {
        period: appState.period,
        navigate: (r) => router.navigate(r),
        onDataChanged: handleDataChanged,
        onPeriodChange: handlePeriodChange,
        onOpenUpgrade: handleOpenUpgrade,
      });
    } else if (appState.route === 'dapur') {
      await renderDapurView(viewEl, {
        navigate: (r) => router.navigate(r),
        onDataChanged: handleDataChanged,
        onOpenUpgrade: handleOpenUpgrade,
      });
    } else if (appState.route === 'kasir') {
      await renderKasirView(viewEl, {
        period: appState.period,
        navigate: (r) => router.navigate(r),
        onDataChanged: handleDataChanged,
        onToggleCashierLock: handleToggleCashierLock,
        onOpenUnlockPin: openOwnerUnlockModal,
        onOpenUpgrade: handleOpenUpgrade,
      });
    } else if (appState.route === 'belanja') {
      await renderBelanjaView(viewEl, {
        navigate: (r) => router.navigate(r),
        onDataChanged: handleDataChanged,
        onOpenUpgrade: handleOpenUpgrade,
      });
    } else if (appState.route === 'simulasi') {
      await renderSimulasiView(viewEl, {
        navigate: (r) => router.navigate(r),
        onDataChanged: handleDataChanged,
        onOpenUpgrade: handleOpenUpgrade,
      });
    } else {
      await renderPlaceholderView(viewEl, appState.route, {
        navigate: (r) => router.navigate(r),
      });
    }

    // Bind any dynamic [data-open-settings] triggers rendered inside views
    viewEl.querySelectorAll('[data-open-settings]').forEach((btn) => {
      btn.addEventListener('click', openSettingsModal);
    });
  } catch (err) {
    console.error('Error rendering view:', err);
    viewEl.innerHTML = `
      <div class="ls-card p-6 border-danger/30 bg-dangerSoft/50 text-center max-w-lg mx-auto">
        <h2 class="text-[16px] font-semibold text-danger">Terjadi kesalahan saat memuat tampilan</h2>
        <p class="text-[13px] text-inkSecondary mt-1">${escapeHtml(err.message || 'Kesalahan tidak diketahui')}</p>
        <button type="button" id="btn-retry-view" class="ls-btn-primary mt-4">Muat Ulang Tampilan</button>
      </div>
    `;
    const retryBtn = document.getElementById('btn-retry-view');
    if (retryBtn) retryBtn.addEventListener('click', renderCurrentView);
  }
}

async function handleDataChanged() {
  await syncBusinessNameUI();
  await renderCurrentView();
}

async function openSettingsModal() {
  if (isCashierModeActive()) {
    await openOwnerUnlockModal();
    return;
  }

  const modal = document.getElementById('settings-modal');
  const bodyEl = document.getElementById('settings-modal-body');
  if (!modal || !bodyEl) return;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';

  await renderSettingsModalContent(bodyEl, {
    onDataChanged: handleDataChanged,
    onClose: closeSettingsModal,
    onActivateCashierMode: () => {
      closeSettingsModal();
      handleToggleCashierLock(true);
    },
    onOpenUpgrade: (reason) => {
      closeSettingsModal();
      handleOpenUpgrade(reason);
    },
  });

  const closeBtn = document.getElementById('close-settings-btn');
  if (closeBtn) closeBtn.focus();
}

function closeSettingsModal() {
  const modal = document.getElementById('settings-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  document.body.style.overflow = '';
}

function bindGlobalControls() {
  // Period selectors (sync desktop & mobile)
  const periodSelects = document.querySelectorAll('[data-period-select]');
  periodSelects.forEach((select) => {
    select.value = appState.period;
    select.addEventListener('change', async (e) => {
      appState.period = e.target.value;
      periodSelects.forEach((s) => {
        s.value = appState.period;
      });
      await renderCurrentView();
    });
  });

  // Settings modal triggers
  document.querySelectorAll('[data-open-settings]').forEach((btn) => {
    btn.addEventListener('click', openSettingsModal);
  });

  // Header Lite/Pro plan badge triggers
  document.querySelectorAll('[data-open-upgrade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isCashierModeActive()) return;
      if (isPro()) {
        openSettingsModal();
      } else {
        handleOpenUpgrade();
      }
    });
  });

  const businessTrigger = document.getElementById('desktop-business-trigger');
  if (businessTrigger) {
    businessTrigger.addEventListener('click', openSettingsModal);
  }

  const closeBtn = document.getElementById('close-settings-btn');
  if (closeBtn) {
    closeBtn.addEventListener('click', closeSettingsModal);
  }

  const modal = document.getElementById('settings-modal');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeSettingsModal();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const m = document.getElementById('settings-modal');
      if (m && !m.classList.contains('hidden')) {
        closeSettingsModal();
      }
    }
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const doRegister = () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch((err) => {
      console.warn('Service worker registration skipped:', err);
    });
  };
  if (document.readyState === 'complete') {
    doRegister();
  } else {
    window.addEventListener('load', doRegister, { once: true });
  }
}

async function bootstrap() {
  try {
    await initDB();
    ensurePersistentStorage();
    await syncBusinessNameUI();
    initPwaInstall();
    bindGlobalControls();
    registerServiceWorker();

    router = createRouter({
      onRouteChange: async (routeId) => {
        if (isCashierModeActive() && routeId !== 'kasir') {
          appState.route = 'kasir';
          router.navigate('kasir');
          return;
        }
        appState.route = routeId;
        if (routeId !== 'dashboard') {
          document.body.classList.remove('ls-onboarding-mode');
        }
        await renderCurrentView();
      },
    });
    router.init();
    refreshIcons();

    // Auto-open Claim License Modal when redirected from Mayar checkout (?klaim=1)
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('klaim') === '1') {
        if (!isPro()) {
          openClaimLicenseModal({
            onActivated: async () => {
              syncPlanBadgeUI();
              await renderCurrentView();
            },
          });
        } else {
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete('klaim');
          window.history.replaceState({}, document.title, `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
          showToast('LabaSaji Pro sudah aktif di perangkat ini.');
        }
      }
    } catch {
      // ignore URL parsing issues
    }

    // Silent background license verification if online and > 3 days since last check
    silentVerifyIfNeeded({
      onRevoked: async (msg) => {
        syncPlanBadgeUI();
        showToast(msg || 'Status LabaSaji Pro di perangkat ini telah dicabut.', 'warning');
        await renderCurrentView();
      },
      onRefreshed: () => {
        syncPlanBadgeUI();
      },
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    showToast('Gagal menginisialisasi database lokal.', 'danger');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
