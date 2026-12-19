/**
 * LabaSaji Upgrade & License Activation Modal + Pro Feature Lock Preview Card
 * Features:
 * - Code Activation (LSJ-XXXX-XXXX)
 * - Auto-Claim by Mayar Checkout Email & Name (with 5x / 30s brute-force cooldown)
 * - 8/8 Device Limit inline revocation
 * - Golden Moment Post-Activation Pro screen with Smart Install as App CTA
 * Crisp Culinary Workspace design — zero decorative star/sparkle icons.
 */

import { APP_CONFIG, getSupportContactMeta } from '../config.js';
import {
  activateLicense,
  claimLicenseByEmail,
  getClaimLockoutRemainingMs,
  revokeDevice,
} from '../license.js';
import { isStandaloneMode, triggerInstallApp } from '../pwaInstall.js';
import { escapeHtml, formatDate, copyTextToClipboard, showToast, refreshIcons } from '../utils.js';

let modalEscHandler = null;
let claimCountdownTimer = null;

export function closeUpgradeModal() {
  if (claimCountdownTimer) {
    window.clearInterval(claimCountdownTimer);
    claimCountdownTimer = null;
  }
  const modal = document.getElementById('upgrade-pro-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  modal.innerHTML = '';
  document.body.style.overflow = '';
  if (modalEscHandler) {
    document.removeEventListener('keydown', modalEscHandler);
    modalEscHandler = null;
  }
}

/**
 * Render the Golden Moment Post-Activation Pro screen inside the modal.
 */
function renderPostActivationSuccess(modal, { activationCode = null, license = null, onDone } = {}) {
  const standalone = isStandaloneMode();

  modal.innerHTML = `
    <div class="ls-card w-full max-w-lg overflow-hidden">
      <div class="px-5 py-4 border-b border-borderDefault bg-brandSoft/50 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="w-9 h-9 rounded-[10px] bg-brand text-white flex items-center justify-center shrink-0">
            <i data-lucide="check-circle-2" class="w-5 h-5" aria-hidden="true"></i>
          </span>
          <div>
            <h2 class="text-[16px] font-semibold text-ink">LabaSaji Pro Resmi Aktif!</h2>
            <p class="text-[12px] text-inkSecondary">
              Seluruh fitur Pro terbuka untuk hingga ${Number(license?.maxDevices) || APP_CONFIG.MAX_DEVICES} perangkat.
            </p>
          </div>
        </div>
        <button type="button" data-close-upgrade-done class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-surface flex items-center justify-center" aria-label="Tutup">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>

      <div class="p-5 space-y-4">
        ${
          activationCode
            ? `
              <div class="p-3.5 rounded-[12px] bg-subtle border border-borderDefault space-y-1.5">
                <p class="text-[11px] font-semibold text-inkMuted uppercase tracking-wide">Kode Lisensi Anda (Simpan untuk HP/Laptop Tim Lain)</p>
                <div class="flex items-center justify-between gap-2">
                  <code class="text-[16px] font-bold text-ink tracking-wider tabular-nums">${escapeHtml(activationCode)}</code>
                  <button type="button" id="btn-copy-claimed-code" class="ls-btn-secondary !min-h-[34px] px-3 text-[12px] shrink-0">
                    <i data-lucide="copy" class="w-3.5 h-3.5" aria-hidden="true"></i>
                    <span>Salin Kode</span>
                  </button>
                </div>
              </div>
            `
            : ''
        }

        <!-- Momen Emas: Smart Install as App -->
        <div class="p-4 rounded-[14px] border border-brand/30 bg-brandSoft/30 space-y-3">
          ${
            standalone
              ? `
                <div class="flex items-center gap-2.5 text-[13px] font-medium text-brand">
                  <i data-lucide="check-circle-2" class="w-5 h-5 shrink-0" aria-hidden="true"></i>
                  <span>LabaSaji sudah terpasang sebagai aplikasi di perangkat ini dan siap jalan offline.</span>
                </div>
              `
              : `
                <div>
                  <h3 class="text-[14px] font-semibold text-ink">Langkah Terakhir: Pasang ke Layar Utama</h3>
                  <p class="text-[12px] text-inkSecondary mt-0.5 leading-relaxed">
                    Pasang LabaSaji ke layar utama HP/desktop agar bisa dibuka 1 ketukan layaknya aplikasi kasir dan tetap jalan penuh walau tanpa sinyal.
                  </p>
                </div>
                <button type="button" id="btn-golden-install-app" class="ls-btn-primary w-full">
                  <i data-lucide="smartphone" class="w-4 h-4" aria-hidden="true"></i>
                  <span>Pasang ke Layar Utama HP (Biar Jalan Offline)</span>
                </button>
              `
          }
        </div>

        <div class="flex justify-end">
          <button type="button" data-close-upgrade-done class="ls-btn-secondary w-full sm:w-auto">
            Mulai Pakai LabaSaji Pro
          </button>
        </div>
      </div>
    </div>
  `;

  refreshIcons();

  modal.querySelector('#btn-copy-claimed-code')?.addEventListener('click', async () => {
    try {
      await copyTextToClipboard(activationCode);
      showToast('Kode lisensi disalin ke clipboard.');
    } catch {
      showToast('Gagal menyalin kode.', 'warning');
    }
  });

  modal.querySelector('#btn-golden-install-app')?.addEventListener('click', async () => {
    await triggerInstallApp();
  });

  modal.querySelectorAll('[data-close-upgrade-done]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeUpgradeModal();
      if (onDone) onDone();
    });
  });
}

/**
 * Open the Upgrade & License Activation Modal.
 */
export function openUpgradeModal({ reason = '', onActivated } = {}) {
  let modal = document.getElementById('upgrade-pro-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'upgrade-pro-modal';
    modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-4 bg-ink/45';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'upgrade-modal-title');
    document.body.appendChild(modal);
  }

  let limitDevices = [];
  let lastAttemptCtx = { mode: 'code', code: '', email: '', buyerName: '' };
  let activeMethod = 'code'; // 'code' | 'email'

  const renderLimitDevicesBox = () => {
    const box = modal.querySelector('#upgrade-device-limit-box');
    if (!box) return;
    if (limitDevices.length === 0) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }

    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="p-3.5 rounded-[12px] bg-warnSoft border border-[#FDE68A] space-y-2.5">
        <div>
          <p class="text-[12px] font-semibold text-warn">Slot Perangkat Penuh (${limitDevices.length}/${APP_CONFIG.MAX_DEVICES})</p>
          <p class="text-[11px] text-inkSecondary mt-0.5">Cabut salah satu perangkat lama di bawah, lalu klik aktivasi lagi.</p>
        </div>
        <div class="divide-y divide-[#FDE68A]/70 max-h-40 overflow-y-auto">
          ${limitDevices
            .map(
              (dev) => `
                <div class="py-2 flex items-center justify-between gap-2 text-[12px]">
                  <div class="min-w-0">
                    <p class="font-medium text-ink truncate">${escapeHtml(dev.deviceName)}</p>
                    <p class="text-[11px] text-inkMuted tabular-nums">Aktif: ${formatDate(dev.lastSeenAt, 'full')}</p>
                  </div>
                  <button
                    type="button"
                    data-upgrade-revoke="${escapeHtml(dev.id)}"
                    class="ls-btn-danger !min-h-[30px] px-2.5 text-[11px] shrink-0"
                  >
                    Cabut
                  </button>
                </div>
              `
            )
            .join('')}
        </div>
      </div>
    `;

    box.querySelectorAll('[data-upgrade-revoke]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetId = btn.dataset.upgradeRevoke;
        btn.disabled = true;
        btn.textContent = 'Mencabut...';
        const res = await revokeDevice(
          targetId,
          lastAttemptCtx.mode === 'email'
            ? { emailOverride: lastAttemptCtx.email, buyerNameOverride: lastAttemptCtx.buyerName }
            : { codeOverride: lastAttemptCtx.code }
        );
        if (res.ok) {
          limitDevices = res.devices || [];
          showToast('Perangkat lama berhasil dicabut. Silakan klik tombol aktivasi kembali.');
          renderLimitDevicesBox();
        } else {
          showToast(res.error || 'Gagal mencabut perangkat.', 'danger');
          btn.disabled = false;
          btn.textContent = 'Cabut';
        }
      });
    });
  };

  modal.innerHTML = `
    <div class="ls-card w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
      <!-- Header -->
      <div class="px-5 py-4 border-b border-borderDefault flex items-start justify-between gap-3 bg-brandSoft/40">
        <div>
          <span class="ls-pill ls-pill-sehat mb-1.5">LabaSaji Pro &bull; Sekali Bayar</span>
          <h2 id="upgrade-modal-title" class="text-[18px] font-semibold text-ink leading-snug">
            Buka LabaSaji Pro &mdash; Bayar Sekali, Pakai Selamanya
          </h2>
        </div>
        <button type="button" data-close-upgrade class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-surface hover:text-ink flex items-center justify-center shrink-0" aria-label="Tutup">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>

      <!-- Body -->
      <div class="p-5 overflow-y-auto space-y-4">
        ${
          reason
            ? `
              <div class="p-3 rounded-[10px] bg-warnSoft border border-[#FDE68A] text-[12px] text-warn font-medium">
                ${escapeHtml(reason)}
              </div>
            `
            : ''
        }

        <!-- Pricing Box (Flat & Transparan) -->
        <div class="p-4 rounded-[14px] border border-brand/30 bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div class="flex items-baseline gap-2 tabular-nums">
              <span class="text-[28px] font-bold text-brand tracking-tight leading-none">${escapeHtml(APP_CONFIG.PRICE_LABEL)}</span>
            </div>
            <p class="text-[12px] text-inkSecondary mt-1">
              Sekali Bayar &bull; Tanpa Langganan Bulanan &bull; Hingga <strong>${APP_CONFIG.MAX_DEVICES} Perangkat</strong>
            </p>
          </div>
          <a
            href="${escapeHtml(APP_CONFIG.MAYAR_CHECKOUT_URL)}"
            target="_blank"
            rel="noopener noreferrer"
            class="ls-btn-primary shrink-0 no-underline text-center"
          >
            <span>Beli Lisensi via Mayar (QRIS / E-Wallet)</span>
            <i data-lucide="external-link" class="w-4 h-4" aria-hidden="true"></i>
          </a>
        </div>

        <!-- Compact Lite vs Pro Comparison -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
          <div class="p-3.5 rounded-[12px] bg-subtle/60 border border-borderDefault space-y-1.5">
            <p class="font-semibold text-inkSecondary uppercase tracking-wide text-[11px]">Mode Lite (Gratis)</p>
            <ul class="space-y-1 text-inkSecondary">
              <li class="flex items-start gap-1.5"><i data-lucide="check" class="w-3.5 h-3.5 text-inkMuted shrink-0 mt-0.5"></i><span>Maks. ${APP_CONFIG.LITE_LIMITS.maxMenus} Menu, ${APP_CONFIG.LITE_LIMITS.maxIngredients} Bahan, ${APP_CONFIG.LITE_LIMITS.maxSubRecipes} Sub-Resep</span></li>
              <li class="flex items-start gap-1.5"><i data-lucide="check" class="w-3.5 h-3.5 text-inkMuted shrink-0 mt-0.5"></i><span>Kalkulator HPP + Auto-Harga Ojol</span></li>
              <li class="flex items-start gap-1.5"><i data-lucide="check" class="w-3.5 h-3.5 text-inkMuted shrink-0 mt-0.5"></i><span>Simulator Promo &amp; Target BEP Harian</span></li>
            </ul>
          </div>

          <div class="p-3.5 rounded-[12px] bg-brandSoft/40 border border-[#A7F3D0] space-y-1.5">
            <p class="font-semibold text-brand uppercase tracking-wide text-[11px]">LabaSaji Pro (Lifetime)</p>
            <ul class="space-y-1 text-ink">
              <li class="flex items-start gap-1.5"><i data-lucide="check" class="w-3.5 h-3.5 text-brand shrink-0 mt-0.5"></i><span><strong>Unlimited</strong> Bahan, Sub-Resep, Menu &amp; Impact Alert</span></li>
              <li class="flex items-start gap-1.5"><i data-lucide="check" class="w-3.5 h-3.5 text-brand shrink-0 mt-0.5"></i><span>Kasir POS, Auto-Potong Stok, Nota WA, Kasbon, Amplop Laba</span></li>
              <li class="flex items-start gap-1.5"><i data-lucide="check" class="w-3.5 h-3.5 text-brand shrink-0 mt-0.5"></i><span>Belanja Restock, Bundling, Borongan, Matriks 2x2, SOP Dapur, PDF A4, CSV &amp; PIN Kasir</span></li>
            </ul>
          </div>
        </div>

        <!-- Transparansi Penyimpanan Lokal & 8 Perangkat -->
        <div class="p-3.5 rounded-[12px] bg-subtle/70 border border-borderDefault space-y-1.5 text-[11.5px] text-inkSecondary leading-relaxed">
          <p>
            <strong class="text-ink">Kenapa bisa ${escapeHtml(APP_CONFIG.PRICE_LABEL)} sekali bayar tanpa biaya bulanan?</strong>
            Seluruh resep rahasia dan catatan transaksi disimpan <strong>100% lokal di perangkat masing-masing</strong> (tetap jalan tanpa kuota internet, privasi terjaga, dan tanpa biaya sewa server bulanan).
          </p>
          <p>
            <strong class="text-ink">Cara kerja kuota ${APP_CONFIG.MAX_DEVICES} perangkat:</strong>
            Data tersimpan mandiri di tiap perangkat (bukan sinkronisasi cloud otomatis). Kuota ${APP_CONFIG.MAX_DEVICES} perangkat berguna saat ganti HP, memakai laptop untuk hitung HPP &amp; HP khusus kasir, atau mengelola lebih dari satu usaha. Gunakan tombol <strong>Backup &amp; Restore JSON</strong> 1-klik untuk memindahkan atau menyamakan data antar perangkat.
          </p>
        </div>

        <hr class="border-borderDefault" />

        <!-- Activation Method Switcher -->
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-[13px] font-semibold text-ink">Sudah beli? Aktifkan LabaSaji Pro</p>
            <div class="ls-segmented" role="tablist" aria-label="Pilih metode aktivasi">
              <button type="button" role="tab" data-act-tab="code" aria-selected="true" class="ls-segmented-btn is-active !text-[11px] !px-2.5 !py-1">
                Pakai Kode
              </button>
              <button type="button" role="tab" data-act-tab="email" aria-selected="false" class="ls-segmented-btn !text-[11px] !px-2.5 !py-1">
                Baru bayar di Mayar? Pakai Email
              </button>
            </div>
          </div>

          <!-- Method A: Code Activation Form -->
          <form id="upgrade-activate-form" class="space-y-2.5">
            <p class="text-[11px] text-inkMuted">Masukkan kode dari email/invoice Mayar Anda (format: LSJ-XXXX-XXXX).</p>
            <div class="flex flex-col sm:flex-row gap-2">
              <input
                id="input-license-code"
                name="code"
                type="text"
                required
                maxlength="16"
                autocomplete="off"
                spellcheck="false"
                placeholder="LSJ-XXXX-XXXX"
                class="ls-input uppercase tracking-wider font-semibold tabular-nums flex-1"
              />
              <button type="submit" id="btn-submit-activate" class="ls-btn-primary shrink-0">
                Aktifkan Pro
              </button>
            </div>
          </form>

          <!-- Method B: Claim by Mayar Email Form -->
          <form id="upgrade-claim-email-form" class="hidden space-y-2.5">
            <p class="text-[11px] text-inkMuted">
              Masukkan <strong>Email</strong> dan <strong>Nama</strong> yang Anda isi saat checkout di Mayar.id untuk aktivasi otomatis.
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label for="input-claim-email" class="block text-[11px] font-medium text-inkSecondary mb-1">Email Pembelian *</label>
                <input
                  id="input-claim-email"
                  name="email"
                  type="email"
                  required
                  maxlength="120"
                  placeholder="nama@email.com"
                  class="ls-input"
                />
              </div>
              <div>
                <label for="input-claim-name" class="block text-[11px] font-medium text-inkSecondary mb-1">Nama Saat Checkout *</label>
                <input
                  id="input-claim-name"
                  name="buyerName"
                  type="text"
                  required
                  minlength="2"
                  maxlength="100"
                  placeholder="Contoh: Budi Santoso"
                  class="ls-input"
                />
              </div>
            </div>
            <button type="submit" id="btn-submit-claim-email" class="ls-btn-primary w-full">
              Cari &amp; Aktifkan Pro
            </button>
          </form>

          <p id="upgrade-activate-feedback" class="text-[12px] hidden tabular-nums"></p>
        </div>

        <!-- Dynamic 8/8 Device Limit Recovery Box -->
        <div id="upgrade-device-limit-box" class="hidden"></div>

        <!-- Kontak Bantuan Owner -->
        <div class="pt-2 border-t border-borderDefault flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-inkMuted">
          <span>Butuh bantuan atau kendala aktivasi?</span>
          <a
            href="${escapeHtml(getSupportContactMeta().href)}"
            ${getSupportContactMeta().type === 'whatsapp' ? 'target="_blank" rel="noopener noreferrer"' : ''}
            class="font-semibold text-brand hover:underline"
          >
            ${escapeHtml(getSupportContactMeta().label)}
          </a>
        </div>
      </div>
    </div>
  `;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  refreshIcons();

  modal.querySelector('[data-close-upgrade]')?.addEventListener('click', closeUpgradeModal);
  modal.onclick = (e) => {
    if (e.target === modal) closeUpgradeModal();
  };
  modalEscHandler = (e) => {
    if (e.key === 'Escape') closeUpgradeModal();
  };
  document.addEventListener('keydown', modalEscHandler);

  const codeForm = modal.querySelector('#upgrade-activate-form');
  const emailForm = modal.querySelector('#upgrade-claim-email-form');
  const codeInp = modal.querySelector('#input-license-code');
  const submitCodeBtn = modal.querySelector('#btn-submit-activate');
  const emailInp = modal.querySelector('#input-claim-email');
  const nameInp = modal.querySelector('#input-claim-name');
  const submitEmailBtn = modal.querySelector('#btn-submit-claim-email');
  const feedbackEl = modal.querySelector('#upgrade-activate-feedback');

  const syncClaimCooldownUI = () => {
    const remMs = getClaimLockoutRemainingMs();
    if (remMs > 0) {
      if (submitEmailBtn) submitEmailBtn.disabled = true;
      feedbackEl.textContent = `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(remMs / 1000)} detik.`;
      feedbackEl.className = 'text-[12px] text-danger font-medium tabular-nums';
      feedbackEl.classList.remove('hidden');

      if (!claimCountdownTimer) {
        claimCountdownTimer = window.setInterval(() => {
          const nextRem = getClaimLockoutRemainingMs();
          if (nextRem <= 0) {
            window.clearInterval(claimCountdownTimer);
            claimCountdownTimer = null;
            if (submitEmailBtn) submitEmailBtn.disabled = false;
            feedbackEl.textContent = 'Cooldown selesai. Silakan coba klaim kembali.';
            feedbackEl.className = 'text-[12px] text-inkMuted';
          } else {
            feedbackEl.textContent = `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(nextRem / 1000)} detik.`;
          }
        }, 500);
      }
    } else if (submitEmailBtn) {
      submitEmailBtn.disabled = false;
    }
  };

  // Switch between Code and Claim-by-Email tabs
  modal.querySelectorAll('[data-act-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      activeMethod = tabBtn.dataset.actTab;
      modal.querySelectorAll('[data-act-tab]').forEach((b) => {
        const isAct = b.dataset.actTab === activeMethod;
        b.setAttribute('aria-selected', isAct ? 'true' : 'false');
        b.classList.toggle('is-active', isAct);
      });
      codeForm.classList.toggle('hidden', activeMethod !== 'code');
      emailForm.classList.toggle('hidden', activeMethod !== 'email');
      feedbackEl.classList.add('hidden');
      limitDevices = [];
      renderLimitDevicesBox();
      if (activeMethod === 'email') {
        syncClaimCooldownUI();
      }
    });
  });

  codeInp?.addEventListener('input', () => {
    codeInp.value = codeInp.value.toUpperCase();
  });

  codeForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const codeVal = String(codeInp?.value || '').trim().toUpperCase();
    lastAttemptCtx = { mode: 'code', code: codeVal, email: '', buyerName: '' };

    submitCodeBtn.disabled = true;
    submitCodeBtn.textContent = 'Memverifikasi...';
    feedbackEl.classList.add('hidden');
    limitDevices = [];
    renderLimitDevicesBox();

    const res = await activateLicense(codeVal);
    submitCodeBtn.disabled = false;
    submitCodeBtn.textContent = 'Aktifkan Pro';

    if (res.ok) {
      showToast('Selamat! LabaSaji Pro Lifetime aktif di perangkat ini.');
      if (onActivated) await onActivated();
      renderPostActivationSuccess(modal, { license: res.license });
    } else {
      feedbackEl.textContent = res.error || 'Aktivasi gagal.';
      feedbackEl.className = 'text-[12px] text-danger font-medium';
      feedbackEl.classList.remove('hidden');

      if (res.errorCode === 'MAX_DEVICES_REACHED' && Array.isArray(res.devices) && res.devices.length > 0) {
        limitDevices = res.devices;
        renderLimitDevicesBox();
      }
    }
  });

  emailForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (getClaimLockoutRemainingMs() > 0) {
      syncClaimCooldownUI();
      return;
    }

    const emailVal = String(emailInp?.value || '').trim().toLowerCase();
    const nameVal = String(nameInp?.value || '').trim();
    lastAttemptCtx = { mode: 'email', code: '', email: emailVal, buyerName: nameVal };

    submitEmailBtn.disabled = true;
    submitEmailBtn.textContent = 'Mencari Pembelian...';
    feedbackEl.classList.add('hidden');
    limitDevices = [];
    renderLimitDevicesBox();

    const res = await claimLicenseByEmail(emailVal, nameVal);
    submitEmailBtn.disabled = false;
    submitEmailBtn.textContent = 'Cari & Aktifkan Pro';

    if (res.ok) {
      showToast('Pembelian ditemukan! LabaSaji Pro aktif di perangkat ini.');
      if (onActivated) await onActivated();
      renderPostActivationSuccess(modal, {
        activationCode: res.activationCode,
        license: res.license,
      });
    } else {
      feedbackEl.textContent = res.error || 'Klaim lisensi gagal.';
      feedbackEl.className = 'text-[12px] text-danger font-medium tabular-nums';
      feedbackEl.classList.remove('hidden');

      if (res.locked) {
        syncClaimCooldownUI();
      } else if (res.errorCode === 'MAX_DEVICES_REACHED' && Array.isArray(res.devices) && res.devices.length > 0) {
        limitDevices = res.devices;
        renderLimitDevicesBox();
      }
    }
  });
}

/**
 * Render a clean, appetizing Pro Feature Lock Preview Card inside locked tabs/sub-tabs in Lite Mode.
 */
export function renderProFeatureLockCard(container, { title, badge = 'Fitur Pro', description, highlights = [], icon = 'lock', onOpenUpgrade }) {
  container.innerHTML = `
    <section class="max-w-3xl mx-auto">
      <div class="ls-card p-6 lg:p-8 space-y-5">
        <div class="flex items-start justify-between gap-3">
          <div class="w-11 h-11 rounded-[12px] bg-brandSoft text-brand flex items-center justify-center shrink-0">
            <i data-lucide="${escapeHtml(icon)}" class="w-5 h-5" aria-hidden="true"></i>
          </div>
          <span class="ls-pill ls-pill-sehat">${escapeHtml(badge)}</span>
        </div>

        <div>
          <h2 class="text-[20px] font-semibold text-ink tracking-tight">${escapeHtml(title)}</h2>
          <p class="text-[14px] text-inkSecondary mt-1.5 leading-relaxed">${escapeHtml(description)}</p>
        </div>

        ${
          highlights.length > 0
            ? `
              <ul class="space-y-2 p-4 rounded-[12px] bg-subtle/60 border border-borderDefault">
                ${highlights
                  .map(
                    (h) => `
                      <li class="flex items-start gap-2.5 text-[13px] text-ink">
                        <i data-lucide="check" class="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true"></i>
                        <span>${escapeHtml(h)}</span>
                      </li>
                    `
                  )
                  .join('')}
              </ul>
            `
            : ''
        }

        <div class="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-borderDefault">
          <p class="text-[12px] text-inkMuted tabular-nums">
            <strong class="text-brand text-[14px]">${escapeHtml(APP_CONFIG.PRICE_LABEL)}</strong> &mdash; Sekali Bayar &bull; Hingga ${APP_CONFIG.MAX_DEVICES} Perangkat
          </p>
          <button type="button" id="btn-pro-lock-cta" class="ls-btn-primary shrink-0">
            <i data-lucide="lock-open" class="w-4 h-4" aria-hidden="true"></i>
            <span>Buka dengan LabaSaji Pro</span>
          </button>
        </div>
      </div>
    </section>
  `;

  refreshIcons();

  container.querySelector('#btn-pro-lock-cta')?.addEventListener('click', () => {
    if (onOpenUpgrade) onOpenUpgrade();
  });
}
