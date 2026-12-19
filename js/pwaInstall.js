/**
 * LabaSaji Smart PWA Install Helper
 * Handles Android/Desktop Chromium beforeinstallprompt, iOS Safari 2-step guide modal,
 * fallback instructions for other browsers, standalone detection, and dismissible Dashboard banner state.
 */

import { showToast, refreshIcons } from './utils.js';

const BANNER_DISMISSED_KEY = 'labasaji_install_banner_dismissed';

let deferredPrompt = null;
const listeners = new Set();

function notifyListeners() {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

export function onInstallStateChange(callback) {
  if (typeof callback === 'function') {
    listeners.add(callback);
  }
  return () => listeners.delete(callback);
}

/**
 * Detect whether LabaSaji is already running as an installed PWA (standalone mode).
 */
export function isStandaloneMode() {
  try {
    const mqStandalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
    const iosStandalone = window.navigator && window.navigator.standalone === true;
    return Boolean(mqStandalone || iosStandalone);
  } catch {
    return false;
  }
}

/**
 * Detect iOS / iPadOS Safari (including iPadOS reporting MacIntel + maxTouchPoints > 1).
 */
export function isIosSafari() {
  const ua = navigator.userAgent || '';
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && Number(navigator.maxTouchPoints) > 1);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|Chrome/i.test(ua);
  return isIosDevice && isSafari;
}

export function hasNativeInstallPrompt() {
  return Boolean(deferredPrompt);
}

export function isDashboardInstallBannerDismissed() {
  try {
    return window.localStorage.getItem(BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissDashboardInstallBanner() {
  try {
    window.localStorage.setItem(BANNER_DISMISSED_KEY, '1');
  } catch {
    // ignore
  }
  notifyListeners();
}

/**
 * Initialize global PWA install listeners once on app startup.
 */
export function initPwaInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    showToast('LabaSaji berhasil dipasang ke layar utama perangkat Anda.');
    notifyListeners();
  });
}

/**
 * Open a clean 2-step installation guide modal (for iOS Safari or fallback browsers).
 */
export function openInstallGuideModal({ forceIos = false } = {}) {
  const ios = forceIos || isIosSafari();

  let modal = document.getElementById('pwa-install-guide-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'pwa-install-guide-modal';
    modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-4 bg-ink/45';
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

  modal.innerHTML = `
    <div class="ls-card w-full max-w-md overflow-hidden">
      <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3 bg-brandSoft/40">
        <div class="flex items-center gap-2.5">
          <span class="w-9 h-9 rounded-[10px] bg-brand text-white flex items-center justify-center shrink-0">
            <i data-lucide="smartphone" class="w-4 h-4" aria-hidden="true"></i>
          </span>
          <div>
            <h2 class="text-[15px] font-semibold text-ink">
              ${ios ? 'Pasang LabaSaji di iPhone / iPad' : 'Pasang LabaSaji ke Layar Utama'}
            </h2>
            <p class="text-[11px] text-inkSecondary">Buka lebih cepat &amp; tetap jalan tanpa internet.</p>
          </div>
        </div>
        <button type="button" data-close-install-guide class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-surface flex items-center justify-center" aria-label="Tutup">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>

      <div class="p-5 space-y-3.5">
        ${
          ios
            ? `
              <div class="p-3.5 rounded-[12px] bg-subtle border border-borderDefault flex items-start gap-3">
                <span class="w-7 h-7 rounded-full bg-brand text-white text-[12px] font-semibold flex items-center justify-center shrink-0">1</span>
                <div class="text-[13px] text-ink leading-snug">
                  <p class="font-semibold">Ketuk ikon Bagikan (Share)</p>
                  <p class="text-[12px] text-inkSecondary mt-0.5 inline-flex items-center gap-1 flex-wrap">
                    Ikon kotak dengan panah ke atas
                    <i data-lucide="share" class="w-3.5 h-3.5 text-brand inline" aria-hidden="true"></i>
                    di bagian bawah layar Safari.
                  </p>
                </div>
              </div>

              <div class="p-3.5 rounded-[12px] bg-subtle border border-borderDefault flex items-start gap-3">
                <span class="w-7 h-7 rounded-full bg-brand text-white text-[12px] font-semibold flex items-center justify-center shrink-0">2</span>
                <div class="text-[13px] text-ink leading-snug">
                  <p class="font-semibold">Pilih "Tambah ke Layar Utama"</p>
                  <p class="text-[12px] text-inkSecondary mt-0.5">
                    Gulir sedikit ke bawah, ketuk <strong>Tambah ke Layar Utama</strong> (<em>Add to Home Screen</em>), lalu ketuk <strong>Tambah</strong>.
                  </p>
                </div>
              </div>
            `
            : `
              <div class="p-3.5 rounded-[12px] bg-subtle border border-borderDefault flex items-start gap-3">
                <span class="w-7 h-7 rounded-full bg-brand text-white text-[12px] font-semibold flex items-center justify-center shrink-0">1</span>
                <div class="text-[13px] text-ink leading-snug">
                  <p class="font-semibold">Buka menu browser Anda</p>
                  <p class="text-[12px] text-inkSecondary mt-0.5">
                    Ketuk ikon titik tiga (<strong>&#8942;</strong>) di pojok kanan atas Chrome/Edge, atau ikon Share di Safari.
                  </p>
                </div>
              </div>

              <div class="p-3.5 rounded-[12px] bg-subtle border border-borderDefault flex items-start gap-3">
                <span class="w-7 h-7 rounded-full bg-brand text-white text-[12px] font-semibold flex items-center justify-center shrink-0">2</span>
                <div class="text-[13px] text-ink leading-snug">
                  <p class="font-semibold">Pilih "Install Aplikasi" / "Tambahkan ke Layar Utama"</p>
                  <p class="text-[12px] text-inkSecondary mt-0.5">
                    Ikon LabaSaji akan muncul di layar utama HP atau desktop dan siap dipakai offline.
                  </p>
                </div>
              </div>
            `
        }

        <div class="pt-1 flex justify-end">
          <button type="button" data-close-install-guide class="ls-btn-primary w-full sm:w-auto">Mengerti</button>
        </div>
      </div>
    </div>
  `;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  refreshIcons();

  modal.querySelectorAll('[data-close-install-guide]').forEach((b) => b.addEventListener('click', close));
  modal.onclick = (e) => {
    if (e.target === modal) close();
  };
  modal._esc = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', modal._esc);
}

/**
 * Trigger Smart PWA Installation across Android/Desktop Chromium, iOS Safari, and fallback browsers.
 */
export async function triggerInstallApp() {
  if (isStandaloneMode()) {
    showToast('LabaSaji sudah terpasang di perangkat ini.');
    return { status: 'already_installed' };
  }

  if (deferredPrompt) {
    try {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      notifyListeners();
      if (choice?.outcome === 'accepted') {
        showToast('LabaSaji mulai dipasang ke perangkat Anda.');
        return { status: 'accepted' };
      }
      return { status: 'dismissed' };
    } catch {
      openInstallGuideModal();
      return { status: 'guide' };
    }
  }

  openInstallGuideModal({ forceIos: isIosSafari() });
  return { status: 'guide' };
}
