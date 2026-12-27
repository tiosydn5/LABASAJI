/**
 * LabaSaji Phase 1 Placeholders (Dapur & HPP, Kasir, Simulasi, Belanja)
 * + Functional Settings Modal (Business Profile, Preset Switcher, Export/Import JSON, Reset Data).
 */

import {
  getAll,
  getSettings,
  put,
  clearAllData,
  importAllJSON,
  getStoragePersistenceStatus,
  shareOrDownloadBackupJSON,
} from '../db.js';
import { PRESET_META, loadPresetIntoDB } from '../presets.js';
import { hashOwnerPin, isValidPinFormat } from '../pinAuth.js';
import { openMonthlyReportModal, exportTransactionsCSV, exportExpensesCSV } from '../reports.js';
import { isPro, getLicenseInfo, revokeDevice, deactivateThisDevice } from '../license.js';
import { isStandaloneMode, triggerInstallApp } from '../pwaInstall.js';
import { APP_CONFIG, getSupportContactMeta } from '../config.js';
import {
  getStoredQrisImage,
  saveStoredQrisImage,
  removeStoredQrisImage,
  compressQrisImageFile,
  getStoredBusinessLogo,
  saveStoredBusinessLogo,
  removeStoredBusinessLogo,
  compressBusinessLogoFile,
} from '../storeExtras.js';
import { escapeHtml, formatRupiah, formatDate, showToast, refreshIcons } from '../utils.js';

const PLACEHOLDER_CONFIG = {
  dapur: {
    title: 'Dapur & Kalkulator HPP',
    phase: 'Tahap 2',
    icon: 'chef-hat',
    description:
      'Kelola bahan baku dengan konversi satuan grosir, faktor susut (yield %), sub-resep batch, kalkulator HPP resep, dan penetapan harga jual aman untuk GoFood, GrabFood, dan ShopeeFood.',
    highlights: [
      'Konversi satuan otomatis (kg ke gr, liter ke ml) + faktor susut bahan',
      'Sub-resep saus, sirup, dan adonan dengan biaya per satuan pakai',
      'Reverse markup otomatis untuk harga jual Ojol agar tidak boncos',
    ],
  },
  kasir: {
    title: 'Kasir Mini, Pengeluaran & Kasbon',
    phase: 'Tahap 3',
    icon: 'receipt-text',
    description:
      'Catat transaksi cepat per channel (Offline dan Ojol), potong stok bahan otomatis sesuai resep, kirim nota WhatsApp, serta pantau buku kasbon dan pengeluaran harian.',
    highlights: [
      'POS ringan dengan auto-potong stok bahan baku saat terjual',
      'Nota WhatsApp instan & tombol Tagih Kasbon via WA',
      'Pencatatan pengeluaran harian & alokasi Amplop Laba otomatis',
    ],
  },
  simulasi: {
    title: 'Simulator Promo, Bundling & BEP',
    phase: 'Tahap 4',
    icon: 'calculator',
    description:
      'Uji keamanan diskon persen, potongan Rupiah, Buy 1 Get 1, paket bundling 2-4 menu, serta hitung target omzet dan jumlah porsi BEP harian sebelum promo dijalankan.',
    highlights: [
      'Cek profit normal vs profit setelah promo per channel Ojol',
      'Kalkulator paket bundling dengan saran harga jual minimum',
      'Perhitungan BEP & target porsi harian dari biaya tetap bulanan',
    ],
  },
  belanja: {
    title: 'Daftar Belanja Otomatis',
    phase: 'Tahap 3',
    icon: 'shopping-basket',
    description:
      'Tarik otomatis semua bahan baku yang stoknya menyentuh batas minimum, lengkap dengan estimasi total biaya belanja dan tombol salin daftar ke WhatsApp.',
    highlights: [
      'Filter otomatis bahan baku dengan stok <= batas minimum',
      'Estimasi kebutuhan modal belanja berdasarkan harga beli terakhir',
      'Format daftar belanja rapi siap kirim ke supplier via WhatsApp',
    ],
  },
};

export async function renderPlaceholderView(container, routeId, { navigate }) {
  const cfg = PLACEHOLDER_CONFIG[routeId] || PLACEHOLDER_CONFIG.dapur;
  const [ingredients, subRecipes, menus, transactions, expenses] = await Promise.all([
    getAll('ingredients'),
    getAll('subRecipes'),
    getAll('menus'),
    getAll('transactions'),
    getAll('expenses'),
  ]);

  const lowStockCount = ingredients.filter((i) => Number(i.stock) <= Number(i.minStock)).length;
  const kasbonCount = transactions.filter((t) => !t.isPaid).length;

  let liveMetricLine = '';
  if (routeId === 'dapur') {
    liveMetricLine = `${ingredients.length} bahan baku, ${subRecipes.length} sub-resep, dan ${menus.length} menu tersimpan di database lokal.`;
  } else if (routeId === 'kasir') {
    liveMetricLine = `${transactions.length} transaksi, ${kasbonCount} kasbon aktif, dan ${expenses.length} catatan pengeluaran tersimpan di database lokal.`;
  } else if (routeId === 'belanja') {
    liveMetricLine = `${lowStockCount} dari ${ingredients.length} bahan baku saat ini berada di bawah atau sama dengan batas stok minimum.`;
  } else {
    liveMetricLine = `${menus.length} menu siap digunakan untuk simulasi promo dan target BEP harian.`;
  }

  container.innerHTML = `
    <section class="max-w-3xl mx-auto">
      <div class="ls-card p-6 lg:p-8">
        <div class="flex items-start justify-between gap-4">
          <div class="w-11 h-11 rounded-[12px] bg-brandSoft text-brand flex items-center justify-center shrink-0">
            <i data-lucide="${cfg.icon}" class="w-5 h-5" aria-hidden="true"></i>
          </div>
          <span class="ls-pill ls-pill-neutral">Segera Hadir (${cfg.phase})</span>
        </div>

        <h1 class="text-[20px] lg:text-[22px] font-semibold text-ink tracking-tight mt-4">
          ${escapeHtml(cfg.title)}
        </h1>
        <p class="text-[14px] text-inkSecondary mt-2 leading-relaxed">
          ${escapeHtml(cfg.description)}
        </p>

        <div class="mt-5 p-4 rounded-[12px] bg-subtle border border-borderDefault">
          <p class="text-[12px] font-semibold text-inkMuted uppercase tracking-wide">Status Data Lokal Saat Ini</p>
          <p class="text-[13px] font-medium text-ink mt-1 tabular-nums">${escapeHtml(liveMetricLine)}</p>
        </div>

        <ul class="mt-5 space-y-2.5">
          ${cfg.highlights
            .map(
              (item) => `
                <li class="flex items-start gap-2.5 text-[13px] text-inkSecondary">
                  <i data-lucide="check" class="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true"></i>
                  <span>${escapeHtml(item)}</span>
                </li>
              `
            )
            .join('')}
        </ul>

        <div class="mt-6 pt-5 border-t border-borderDefault flex flex-wrap items-center gap-3">
          <button type="button" id="placeholder-back-dashboard" class="ls-btn-primary">
            Kembali ke Dashboard
          </button>
          <button type="button" data-open-settings class="ls-btn-secondary">
            Buka Pengaturan &amp; Preset
          </button>
        </div>
      </div>
    </section>
  `;

  refreshIcons();

  const backBtn = container.querySelector('#placeholder-back-dashboard');
  if (backBtn) {
    backBtn.addEventListener('click', () => navigate('dashboard'));
  }
}

/**
 * Render and bind the Settings Modal (Business Info, Preset Switcher, Backup/Restore JSON, Reset Data).
 */
export async function renderSettingsModalContent(
  bodyEl,
  { onDataChanged, onClose, onActivateCashierMode, onOpenUpgrade, deferredInstallPrompt, onInstallTriggered }
) {
  const [settings, storageStatus] = await Promise.all([
    getSettings(),
    getStoragePersistenceStatus(),
  ]);
  const hasPin = Boolean(settings.pinHash);
  const lic = getLicenseInfo();
  const proActive = isPro();
  const support = getSupportContactMeta();
  const storedQris = getStoredQrisImage();
  const storedLogo = getStoredBusinessLogo();

  bodyEl.innerHTML = `
    <!-- Section 0: Status Lisensi & Perangkat -->
    <div class="p-4 rounded-[14px] border ${proActive ? 'border-[#A7F3D0] bg-brandSoft/40' : 'border-borderDefault bg-subtle/60'} space-y-3">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div class="flex items-center gap-2">
            <h3 class="text-[14px] font-semibold text-ink">Status Lisensi LabaSaji</h3>
            <span class="ls-pill ${proActive ? 'ls-pill-sehat' : 'ls-pill-neutral'}">
              ${proActive ? 'Pro Aktif — Lifetime' : 'Lite Gratis'}
            </span>
          </div>
          ${
            proActive
              ? `<p class="text-[12px] text-inkSecondary mt-1 tabular-nums">
                   Kode: <strong>${escapeHtml(lic.codeMasked || 'LSJ-••••-••••')}</strong> &bull;
                   Kuota: <strong>${lic.devices.length} / ${lic.maxDevices} Perangkat</strong>
                 </p>`
              : `<p class="text-[12px] text-inkSecondary mt-1">
                   Upgrade <strong>${escapeHtml(APP_CONFIG.PRICE_LABEL)}</strong> (sekali bayar) untuk membuka seluruh fitur Pro hingga ${APP_CONFIG.MAX_DEVICES} perangkat.
                 </p>`
          }
        </div>
        ${
          !proActive
            ? `<button type="button" id="btn-settings-open-upgrade" class="ls-btn-primary !min-h-[38px] text-[12px] px-3.5 shrink-0">
                 Upgrade / Aktivasi Pro
               </button>`
            : ''
        }
      </div>

      ${
        proActive && lic.devices.length > 0
          ? `
            <div class="pt-2 border-t border-[#A7F3D0]/70 space-y-1.5">
              <p class="text-[11px] font-semibold text-inkMuted uppercase tracking-wide">Perangkat Terdaftar</p>
              <div class="divide-y divide-borderDefault bg-surface rounded-[10px] border border-borderDefault px-3 max-h-40 overflow-y-auto">
                ${lic.devices
                  .map((dev) => {
                    const isSelf = dev.deviceId === lic.deviceId;
                    return `
                      <div class="py-2 flex items-center justify-between gap-2 text-[12px]">
                        <div class="min-w-0">
                          <p class="font-medium text-ink truncate">
                            ${escapeHtml(dev.deviceName)}
                            ${isSelf ? '<span class="text-[10px] font-semibold text-brand ml-1">(Perangkat Ini)</span>' : ''}
                          </p>
                          <p class="text-[11px] text-inkMuted tabular-nums">Aktif: ${formatDate(dev.lastSeenAt, 'full')}</p>
                        </div>
                        <button
                          type="button"
                          data-settings-revoke-dev="${escapeHtml(dev.id)}"
                          class="ls-btn-danger !min-h-[30px] px-2.5 text-[11px] shrink-0"
                        >
                          Cabut
                        </button>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `
          : ''
      }

      ${
        proActive
          ? `
            <div class="pt-1 flex items-center justify-end">
              <button type="button" id="btn-deactivate-this-device" class="ls-btn-ghost text-danger text-[12px] !min-h-[32px]">
                Keluar Lisensi di Perangkat Ini
              </button>
            </div>
          `
          : ''
      }
    </div>

    <hr class="border-borderDefault" />

    <!-- Section 1: Profil Usaha -->
    <form id="settings-profile-form" class="space-y-4">
      <div>
        <h3 class="text-[14px] font-semibold text-ink">Profil Usaha &amp; Target</h3>
        <p class="text-[12px] text-inkMuted mt-0.5">Digunakan pada header aplikasi, nota WhatsApp, dan target cuan harian.</p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label for="input-business-name" class="block text-[12px] font-medium text-inkSecondary mb-1">Nama Usaha</label>
          <input
            id="input-business-name"
            name="businessName"
            type="text"
            required
            maxlength="60"
            value="${escapeHtml(settings.businessName)}"
            class="ls-input"
            placeholder="Contoh: Kopi Loka Seduh"
          />
        </div>
        <div>
          <label for="input-business-phone" class="block text-[12px] font-medium text-inkSecondary mb-1">Nomor WhatsApp</label>
          <input
            id="input-business-phone"
            name="phone"
            type="tel"
            maxlength="20"
            value="${escapeHtml(settings.phone || '')}"
            class="ls-input tabular-nums"
            placeholder="62812xxxxxxx"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label for="input-target-profit" class="block text-[12px] font-medium text-inkSecondary mb-1">Target Profit Bulanan (Rp)</label>
          <input
            id="input-target-profit"
            name="targetProfitMonthly"
            type="number"
            min="0"
            step="100000"
            value="${Number(settings.targetProfitMonthly) || 7500000}"
            class="ls-input tabular-nums"
          />
        </div>
        <div>
          <label for="input-open-days" class="block text-[12px] font-medium text-inkSecondary mb-1">Hari Buka per Bulan</label>
          <input
            id="input-open-days"
            name="openDaysMonthly"
            type="number"
            min="1"
            max="31"
            value="${Number(settings.openDaysMonthly) || 25}"
            class="ls-input tabular-nums"
          />
        </div>
      </div>

      <!-- Tarif Komisi & Biaya Tetap Channel Ojol -->
      <div class="pt-2 space-y-2.5">
        <div>
          <h4 class="text-[13px] font-semibold text-ink">Tarif Komisi &amp; Biaya Tetap Channel</h4>
          <p class="text-[12px] text-inkMuted mt-0.5">Dipakai otomatis oleh Kalkulator Auto-Pricing Multi-Channel &amp; Radar Margin.</p>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${(settings.channels || [])
            .map(
              (ch) => `
                <div class="p-3 rounded-[12px] border border-borderDefault bg-subtle/40 space-y-2">
                  <div class="flex items-center justify-between">
                    <span class="text-[12px] font-semibold text-ink">${escapeHtml(ch.label)}</span>
                    <span class="text-[11px] text-inkMuted tabular-nums">${Number(ch.commissionPercent) || 0}% + ${formatRupiah(ch.fixedFee || 0)}</span>
                  </div>
                  <div class="grid grid-cols-2 gap-2">
                    <div>
                      <label for="ch-comm-${escapeHtml(ch.key)}" class="block text-[11px] font-medium text-inkMuted mb-1">Komisi (%)</label>
                      <input
                        id="ch-comm-${escapeHtml(ch.key)}"
                        name="comm_${escapeHtml(ch.key)}"
                        type="number"
                        min="0"
                        max="95"
                        step="0.5"
                        value="${Number(ch.commissionPercent) || 0}"
                        class="ls-input tabular-nums !min-h-[36px] text-[13px]"
                      />
                    </div>
                    <div>
                      <label for="ch-fee-${escapeHtml(ch.key)}" class="block text-[11px] font-medium text-inkMuted mb-1">Biaya Tetap (Rp)</label>
                      <input
                        id="ch-fee-${escapeHtml(ch.key)}"
                        name="fee_${escapeHtml(ch.key)}"
                        type="number"
                        min="0"
                        step="100"
                        value="${Number(ch.fixedFee) || 0}"
                        class="ls-input tabular-nums !min-h-[36px] text-[13px]"
                      />
                    </div>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
        <p class="text-[11px] text-inkMuted leading-relaxed">
          Tarif bawaan adalah estimasi awal dan dapat berbeda sesuai kontrak merchant, PPN, atau program promo masing-masing platform. Sesuaikan di Pengaturan agar hitungan akurat.
        </p>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span class="text-[12px] text-inkMuted tabular-nums">
          Target harian: <strong id="settings-daily-target-preview" class="text-ink">${formatRupiah(Math.round((Number(settings.targetProfitMonthly) || 7500000) / Math.max(1, Number(settings.openDaysMonthly) || 25)))}</strong>
        </span>
        <button type="submit" class="ls-btn-primary">Simpan Perubahan</button>
      </div>
    </form>

    <hr class="border-borderDefault" />

    <!-- Section 1B: QRIS Toko (Opsional, 100% Lokal) -->
    <div class="space-y-3">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="text-[14px] font-semibold text-ink">QRIS Toko (Opsional)</h3>
          <p class="text-[12px] text-inkMuted mt-0.5">
            ${
              proActive
                ? 'Foto QRIS disimpan 100% lokal di perangkat Anda untuk ditampilkan cepat saat pembayaran di Kasir.'
                : 'Foto QRIS disimpan 100% lokal di perangkat Anda untuk ditampilkan cepat saat pembayaran di layar Kasir POS (LabaSaji Pro).'
            }
          </p>
        </div>
        <span class="ls-pill ${!proActive ? 'ls-pill-sehat' : storedQris ? 'ls-pill-sehat' : 'ls-pill-neutral'} shrink-0">
          ${!proActive ? 'Fitur Pro' : storedQris ? 'Terpasang' : 'Belum Ada'}
        </span>
      </div>

      ${
        !proActive
          ? `
            <div class="flex flex-wrap items-center gap-2.5">
              <button type="button" id="btn-qris-pro-gate" class="ls-btn-secondary text-[13px]">
                <i data-lucide="qr-code" class="w-4 h-4 text-brand" aria-hidden="true"></i>
                <span>Upload Foto QRIS Toko</span>
              </button>
            </div>
          `
          : storedQris
            ? `
              <div class="p-3.5 rounded-[12px] border border-borderDefault bg-subtle/40 flex flex-col sm:flex-row sm:items-center gap-3.5">
                <div class="w-24 h-24 rounded-[10px] bg-white border border-borderDefault p-1.5 flex items-center justify-center shrink-0">
                  <img src="${escapeHtml(storedQris)}" alt="Preview QRIS Toko" class="max-w-full max-h-full object-contain rounded-[6px]" />
                </div>
                <div class="flex-1 space-y-2">
                  <p class="text-[12px] text-inkSecondary leading-relaxed">
                    QRIS siap ditampilkan di layar Kasir saat metode pembayaran <strong>QRIS</strong> dipilih.
                  </p>
                  <div class="flex flex-wrap items-center gap-2">
                    <label for="input-qris-upload" class="ls-btn-secondary !min-h-[36px] text-[12px] px-3">
                      <i data-lucide="image" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                      <span>Ganti QRIS</span>
                      <input id="input-qris-upload" type="file" accept="image/*" class="sr-only" />
                    </label>
                    <button type="button" id="btn-delete-qris" class="ls-btn-danger !min-h-[36px] text-[12px] px-3">
                      <i data-lucide="trash-2" class="w-3.5 h-3.5" aria-hidden="true"></i>
                      <span>Hapus QRIS</span>
                    </button>
                  </div>
                </div>
              </div>
            `
            : `
              <div class="flex flex-wrap items-center gap-2.5">
                <label for="input-qris-upload" class="ls-btn-secondary text-[13px]">
                  <i data-lucide="qr-code" class="w-4 h-4 text-brand" aria-hidden="true"></i>
                  <span>Upload Foto QRIS Toko</span>
                  <input id="input-qris-upload" type="file" accept="image/*" class="sr-only" />
                </label>
              </div>
            `
      }
    </div>

    <hr class="border-borderDefault" />

    <!-- Section 1C: Logo Usaha untuk Rapor PDF & SOP Dapur (Opsional, 100% Lokal) -->
    <div class="space-y-3">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="text-[14px] font-semibold text-ink">Logo Usaha (Rapor PDF &amp; SOP Dapur)</h3>
          <p class="text-[12px] text-inkMuted mt-0.5">
            ${
              proActive
                ? 'Logo tersimpan 100% lokal di perangkat dan otomatis tampil di kop Rapor Bulanan PDF serta Kartu SOP Dapur.'
                : 'Pasang logo usaha Anda di kop Rapor Bisnis Bulanan PDF &amp; Kartu SOP Dapur agar dokumen tampil profesional (LabaSaji Pro).'
            }
          </p>
        </div>
        <span class="ls-pill ${!proActive ? 'ls-pill-sehat' : storedLogo ? 'ls-pill-sehat' : 'ls-pill-neutral'} shrink-0">
          ${!proActive ? 'Fitur Pro' : storedLogo ? 'Terpasang' : 'Opsional'}
        </span>
      </div>

      ${
        !proActive
          ? `
            <div class="flex flex-wrap items-center gap-2.5">
              <button type="button" id="btn-logo-pro-gate" class="ls-btn-secondary text-[13px]">
                <i data-lucide="image" class="w-4 h-4 text-brand" aria-hidden="true"></i>
                <span>Upload Logo Usaha</span>
              </button>
            </div>
          `
          : storedLogo
            ? `
              <div class="p-3.5 rounded-[12px] border border-borderDefault bg-subtle/40 flex flex-col sm:flex-row sm:items-center gap-3.5">
                <div class="w-20 h-20 rounded-[10px] bg-white border border-borderDefault p-1.5 flex items-center justify-center shrink-0">
                  <img src="${escapeHtml(storedLogo)}" alt="Preview Logo Usaha" class="max-w-full max-h-full object-contain rounded-[6px]" />
                </div>
                <div class="flex-1 space-y-2">
                  <p class="text-[12px] text-inkSecondary leading-relaxed">
                    Logo usaha aktif. Otomatis muncul saat Anda mencetak <strong>Rapor Bulanan PDF</strong> dan <strong>Kartu SOP Dapur</strong>.
                  </p>
                  <div class="flex flex-wrap items-center gap-2">
                    <label for="input-logo-upload" class="ls-btn-secondary !min-h-[36px] text-[12px] px-3">
                      <i data-lucide="image" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                      <span>Ganti Logo</span>
                      <input id="input-logo-upload" type="file" accept="image/*" class="sr-only" />
                    </label>
                    <button type="button" id="btn-delete-logo" class="ls-btn-danger !min-h-[36px] text-[12px] px-3">
                      <i data-lucide="trash-2" class="w-3.5 h-3.5" aria-hidden="true"></i>
                      <span>Hapus Logo</span>
                    </button>
                  </div>
                </div>
              </div>
            `
            : `
              <div class="flex flex-wrap items-center gap-2.5">
                <label for="input-logo-upload" class="ls-btn-secondary text-[13px]">
                  <i data-lucide="image" class="w-4 h-4 text-brand" aria-hidden="true"></i>
                  <span>Upload Logo Usaha (PNG/JPG)</span>
                  <input id="input-logo-upload" type="file" accept="image/*" class="sr-only" />
                </label>
              </div>
            `
      }
    </div>

    <hr class="border-borderDefault" />

    <!-- Section 2: Mode Kasir & PIN Owner 4-Digit -->
    <div class="space-y-3">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="text-[14px] font-semibold text-ink">Mode Kasir Terkunci (PIN Owner 4-Digit)</h3>
          <p class="text-[12px] text-inkMuted mt-0.5">
            Lindungi data HPP, profit, dan pengeluaran dari karyawan. PIN disimpan terenkripsi (SHA-256).
          </p>
        </div>
        <span class="ls-pill ${hasPin ? 'ls-pill-sehat' : 'ls-pill-neutral'} shrink-0">
          ${hasPin ? 'PIN Aktif' : 'Belum Diatur'}
        </span>
      </div>

      <form id="settings-pin-form" class="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
        <div class="flex-1">
          <label for="input-owner-pin" class="block text-[12px] font-medium text-inkSecondary mb-1">
            ${hasPin ? 'Ganti PIN Baru (4 Digit Angka)' : 'Buat PIN Owner (4 Digit Angka)'}
          </label>
          <input
            id="input-owner-pin"
            name="pin"
            type="password"
            inputmode="numeric"
            pattern="[0-9]{4}"
            maxlength="4"
            placeholder="Contoh: 1234"
            class="ls-input tabular-nums tracking-widest"
          />
        </div>
        <button type="submit" class="ls-btn-secondary shrink-0">${hasPin ? 'Ganti PIN' : 'Simpan PIN'}</button>
        ${
          hasPin
            ? `<button type="button" id="btn-disable-pin" class="ls-btn-danger shrink-0">Nonaktifkan</button>`
            : ''
        }
      </form>

      ${
        hasPin
          ? `
            <button type="button" id="btn-settings-activate-cashier" class="ls-btn-primary w-full">
              <i data-lucide="lock" class="w-4 h-4" aria-hidden="true"></i>
              <span>Aktifkan Mode Kasir Sekarang</span>
            </button>
          `
          : ''
      }
    </div>

    <hr class="border-borderDefault" />

    <!-- Section 3: Rapor Bulanan (PDF A4) & Export CSV -->
    <div class="space-y-3">
      <div>
        <h3 class="text-[14px] font-semibold text-ink">Rapor Bisnis &amp; Export CSV</h3>
        <p class="text-[12px] text-inkMuted mt-0.5">Cetak rapor 1 halaman A4 atau unduh data CSV (UTF-8 BOM, rapi di Excel/Google Sheets).</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button type="button" id="btn-settings-monthly-report" class="ls-btn-secondary text-[13px]">
          <i data-lucide="file-text" class="w-4 h-4 text-brand" aria-hidden="true"></i>
          <span>Rapor A4 (PDF)</span>
        </button>
        <button type="button" id="btn-export-csv-tx" class="ls-btn-secondary text-[13px]">
          <i data-lucide="table" class="w-4 h-4 text-brand" aria-hidden="true"></i>
          <span>CSV Transaksi</span>
        </button>
        <button type="button" id="btn-export-csv-exp" class="ls-btn-secondary text-[13px]">
          <i data-lucide="table" class="w-4 h-4 text-brand" aria-hidden="true"></i>
          <span>CSV Pengeluaran</span>
        </button>
      </div>
    </div>

    <hr class="border-borderDefault" />

    <!-- Section 3B: Aplikasi di Perangkat (Permanen) -->
    <div class="p-4 rounded-[12px] border ${isStandaloneMode() ? 'border-[#A7F3D0] bg-brandSoft/40' : 'border-borderDefault bg-subtle/50'} flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h3 class="text-[14px] font-semibold text-ink">Aplikasi di Perangkat</h3>
        <p class="text-[12px] text-inkSecondary mt-0.5">
          ${
            isStandaloneMode()
              ? 'LabaSaji berjalan dalam mode aplikasi layar utama dan siap digunakan offline.'
              : 'Pasang ke layar utama HP/desktop agar lebih cepat dibuka dan tetap jalan tanpa sinyal.'
          }
        </p>
      </div>
      ${
        isStandaloneMode()
          ? `<span class="ls-pill ls-pill-sehat shrink-0 self-start sm:self-auto">
               <i data-lucide="check" class="w-3.5 h-3.5" aria-hidden="true"></i>
               <span>Aplikasi Sudah Terpasang</span>
             </span>`
          : `<button type="button" id="btn-pwa-install" class="ls-btn-primary shrink-0">
               <i data-lucide="smartphone" class="w-4 h-4" aria-hidden="true"></i>
               <span>Install Aplikasi ke HP</span>
             </button>`
      }
    </div>

    <hr class="border-borderDefault" />

    <!-- Section 4: Ganti Preset Demo -->
    <div class="space-y-3">
      <div>
        <h3 class="text-[14px] font-semibold text-ink">Muat Preset Demo UMKM F&amp;B</h3>
        <p class="text-[12px] text-inkMuted mt-0.5">Mengganti seluruh data saat ini dengan contoh realistis lengkap (bahan, resep, menu, transaksi).</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        ${PRESET_META.map(
          (p) => `
            <button
              type="button"
              data-settings-preset="${escapeHtml(p.id)}"
              class="p-3 rounded-[12px] border text-left transition-colors ${
                settings.presetId === p.id
                  ? 'border-brand bg-brandSoft/50'
                  : 'border-borderDefault bg-surface hover:bg-subtle'
              }"
            >
              <div class="flex items-center justify-between gap-2">
                <i data-lucide="${escapeHtml(p.icon)}" class="w-4 h-4 text-brand" aria-hidden="true"></i>
                ${settings.presetId === p.id ? '<span class="text-[10px] font-semibold text-brand">Aktif</span>' : ''}
              </div>
              <p class="text-[13px] font-semibold text-ink mt-2">${escapeHtml(p.title)}</p>
              <p class="text-[11px] text-inkMuted truncate">${escapeHtml(p.businessName)}</p>
            </button>
          `
        ).join('')}
      </div>
    </div>

    <hr class="border-borderDefault" />

    <!-- Section 5: Backup & Restore JSON -->
    <div class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-[14px] font-semibold text-ink">Backup &amp; Restore Data (JSON)</h3>
          <p class="text-[12px] text-inkMuted mt-0.5">Simpan cadangan database lokal ke WA sendiri/Google Drive atau pulihkan dari perangkat lain.</p>
        </div>
        <span class="text-[11px] text-inkMuted tabular-nums">
          ${settings.lastBackupAt ? `Backup terakhir: ${formatDate(settings.lastBackupAt, 'full')}` : 'Belum pernah backup'}
        </span>
      </div>

      <!-- Status Penyimpanan Perangkat -->
      <div class="p-3 rounded-[10px] border ${storageStatus.persisted ? 'border-[#A7F3D0] bg-brandSoft/40' : 'border-borderDefault bg-subtle/50'} flex items-start gap-2.5">
        <i data-lucide="${storageStatus.persisted ? 'shield-check' : 'hard-drive'}" class="w-4 h-4 ${storageStatus.persisted ? 'text-brand' : 'text-inkMuted'} shrink-0 mt-0.5" aria-hidden="true"></i>
        <div class="text-[11px] leading-relaxed">
          ${
            storageStatus.persisted
              ? `<p class="font-semibold text-brand">Penyimpanan Perangkat: Terlindungi dari pembersihan otomatis</p>
                 <p class="text-inkSecondary mt-0.5">Tetap lakukan backup rutin agar data aman jika ganti HP atau aplikasi browser dihapus.</p>`
              : `<p class="font-semibold text-ink">Penyimpanan Perangkat: Lokal Browser</p>
                 <p class="text-inkMuted mt-0.5">Lakukan backup rutin agar data aman jika ganti HP atau bersihkan cache browser.</p>`
          }
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button type="button" id="btn-share-backup-json" class="ls-btn-primary text-[12px]">
          <i data-lucide="share-2" class="w-4 h-4" aria-hidden="true"></i>
          <span>Kirim Backup (WA / Drive)</span>
        </button>
        <button type="button" id="btn-export-json" class="ls-btn-secondary text-[12px]">
          <i data-lucide="download" class="w-4 h-4" aria-hidden="true"></i>
          <span>Download JSON</span>
        </button>
        <label for="input-import-json" class="ls-btn-secondary text-[12px]">
          <i data-lucide="upload" class="w-4 h-4" aria-hidden="true"></i>
          <span>Import JSON</span>
          <input id="input-import-json" type="file" accept="application/json,.json" class="sr-only" />
        </label>
      </div>
    </div>

    <hr class="border-borderDefault" />

    <!-- Section 6: Danger Zone / Reset -->
    <div class="space-y-3">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 class="text-[14px] font-semibold text-danger">Reset Semua Data</h3>
          <p class="text-[12px] text-inkMuted mt-0.5">Hapus seluruh isi IndexedDB dan kembali ke layar onboarding awal.</p>
        </div>
        <button type="button" id="btn-reset-prompt" class="ls-btn-danger shrink-0">
          Reset Data
        </button>
      </div>

      <div id="reset-confirm-box" class="hidden p-3.5 rounded-[12px] bg-dangerSoft border border-[#FECDD3] space-y-2.5">
        <p class="text-[13px] font-medium text-danger">
          Yakin ingin menghapus seluruh bahan, resep, menu, transaksi, dan pengeluaran? Tindakan ini tidak bisa dibatalkan.
        </p>
        <div class="flex items-center gap-2">
          <button type="button" id="btn-reset-confirm" class="ls-btn-danger-solid">
            Ya, Hapus Semua
          </button>
          <button type="button" id="btn-reset-cancel" class="ls-btn-secondary">
            Batal
          </button>
        </div>
      </div>
    </div>

    <hr class="border-borderDefault" />

    <!-- Section 7: Bantuan & Catatan Independen -->
    <div class="space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-[12px] font-medium text-inkSecondary">Butuh Bantuan / Kendala Aktivasi?</span>
        <a
          href="${escapeHtml(support.href)}"
          ${support.isExternal ? 'target="_blank" rel="noopener noreferrer"' : ''}
          class="text-[12px] font-semibold text-brand hover:underline inline-flex items-center gap-1"
        >
          <i data-lucide="${support.channel === 'whatsapp' ? 'message-circle' : 'mail'}" class="w-3.5 h-3.5" aria-hidden="true"></i>
          <span>${escapeHtml(support.label)}</span>
        </a>
      </div>
      <p class="text-[11px] text-inkMuted leading-relaxed">
        LabaSaji adalah alat bantu operasional &amp; estimasi hitung mandiri untuk UMKM. Tidak berafiliasi dengan Gojek/GoFood, Grab/GrabFood, maupun Shopee/ShopeeFood. Hasil perhitungan bersifat alat bantu pencatatan harian dan bukan pengganti laporan akuntansi atau perpajakan resmi.
      </p>
    </div>
  `;

  refreshIcons();

  // Live daily target preview
  const targetInput = bodyEl.querySelector('#input-target-profit');
  const daysInput = bodyEl.querySelector('#input-open-days');
  const previewEl = bodyEl.querySelector('#settings-daily-target-preview');
  const updateDailyPreview = () => {
    if (!previewEl) return;
    const t = Math.max(0, Number(targetInput?.value) || 0);
    const d = Math.min(31, Math.max(1, Number(daysInput?.value) || 1));
    previewEl.textContent = formatRupiah(Math.round(t / d));
  };
  targetInput?.addEventListener('input', updateDailyPreview);
  daysInput?.addEventListener('input', updateDailyPreview);

  // Save profile & channel settings form
  const form = bodyEl.querySelector('#settings-profile-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(form);
    const businessName = String(formData.get('businessName') || '').trim();
    if (!businessName) {
      showToast('Nama usaha tidak boleh kosong.', 'warning');
      return;
    }

    const updatedChannels = (settings.channels || []).map((ch) => ({
      ...ch,
      commissionPercent: Math.min(95, Math.max(0, Number(formData.get(`comm_${ch.key}`)) || 0)),
      fixedFee: Math.max(0, Number(formData.get(`fee_${ch.key}`)) || 0),
    }));

    const targetProfitMonthly = Math.max(0, Number(formData.get('targetProfitMonthly')) || 0);
    const openDaysMonthly = Math.min(31, Math.max(1, Number(formData.get('openDaysMonthly')) || 25));

    const updated = {
      ...settings,
      businessName,
      phone: String(formData.get('phone') || '').trim(),
      targetProfitMonthly,
      openDaysMonthly,
      targetProfitDaily: Math.round(targetProfitMonthly / openDaysMonthly),
      channels: updatedChannels,
      updatedAt: new Date().toISOString(),
    };
    await put('settings', updated);
    showToast('Pengaturan usaha & tarif channel berhasil disimpan.');
    await onDataChanged();
    onClose();
  });

  // QRIS Toko Pro Gate (Lite Mode) + upload/delete (Pro Mode)
  bodyEl.querySelector('#btn-qris-pro-gate')?.addEventListener('click', () => {
    if (onOpenUpgrade) {
      onOpenUpgrade('Pop-up QRIS Toko di layar Kasir POS tersedia di LabaSaji Pro.');
    }
  });

  const qrisInput = bodyEl.querySelector('#input-qris-upload');
  qrisInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressedDataUrl = await compressQrisImageFile(file, { maxWidth: 800, quality: 0.85 });
      saveStoredQrisImage(compressedDataUrl);
      showToast('Foto QRIS toko berhasil disimpan secara lokal.');
      await renderSettingsModalContent(bodyEl, {
        onDataChanged,
        onClose,
        onActivateCashierMode,
        onOpenUpgrade,
        deferredInstallPrompt,
        onInstallTriggered,
      });
      await onDataChanged();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan foto QRIS.', 'danger');
    } finally {
      qrisInput.value = '';
    }
  });

  bodyEl.querySelector('#btn-delete-qris')?.addEventListener('click', async () => {
    removeStoredQrisImage();
    showToast('Foto QRIS toko dihapus dari perangkat.', 'info');
    await renderSettingsModalContent(bodyEl, {
      onDataChanged,
      onClose,
      onActivateCashierMode,
      onOpenUpgrade,
      deferredInstallPrompt,
      onInstallTriggered,
    });
    await onDataChanged();
  });

  // Logo Usaha (Rapor PDF & SOP Dapur) Pro Gate + upload/delete
  bodyEl.querySelector('#btn-logo-pro-gate')?.addEventListener('click', () => {
    if (onOpenUpgrade) {
      onOpenUpgrade('Pasang Logo Usaha sendiri di Rapor Bulanan PDF & Kartu SOP Dapur tersedia di LabaSaji Pro.');
    }
  });

  const logoInput = bodyEl.querySelector('#input-logo-upload');
  logoInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressedLogo = await compressBusinessLogoFile(file, { maxSize: 320, quality: 0.88 });
      saveStoredBusinessLogo(compressedLogo);
      showToast('Logo usaha disimpan secara lokal. Siap tampil di Rapor PDF & SOP Dapur.');
      await renderSettingsModalContent(bodyEl, {
        onDataChanged,
        onClose,
        onActivateCashierMode,
        onOpenUpgrade,
        deferredInstallPrompt,
        onInstallTriggered,
      });
      await onDataChanged();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan logo usaha.', 'danger');
    } finally {
      logoInput.value = '';
    }
  });

  bodyEl.querySelector('#btn-delete-logo')?.addEventListener('click', async () => {
    removeStoredBusinessLogo();
    showToast('Logo usaha dihapus dari perangkat.', 'info');
    await renderSettingsModalContent(bodyEl, {
      onDataChanged,
      onClose,
      onActivateCashierMode,
      onOpenUpgrade,
      deferredInstallPrompt,
      onInstallTriggered,
    });
    await onDataChanged();
  });

  // License & Device Management handlers
  bodyEl.querySelector('#btn-settings-open-upgrade')?.addEventListener('click', () => {
    if (onOpenUpgrade) onOpenUpgrade('');
  });

  bodyEl.querySelectorAll('[data-settings-revoke-dev]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const targetId = btn.dataset.settingsRevokeDev;
      btn.disabled = true;
      btn.textContent = 'Mencabut...';
      const res = await revokeDevice(targetId);
      if (res.ok) {
        showToast(res.revokedSelf ? 'Perangkat ini dicabut dari lisensi Pro.' : 'Perangkat berhasil dicabut.');
        await renderSettingsModalContent(bodyEl, {
          onDataChanged,
          onClose,
          onActivateCashierMode,
          onOpenUpgrade,
          deferredInstallPrompt,
          onInstallTriggered,
        });
        await onDataChanged();
      } else {
        showToast(res.error || 'Gagal mencabut perangkat.', 'danger');
        btn.disabled = false;
        btn.textContent = 'Cabut';
      }
    });
  });

  bodyEl.querySelector('#btn-deactivate-this-device')?.addEventListener('click', async () => {
    await deactivateThisDevice();
    showToast('Lisensi Pro di perangkat ini telah dinonaktifkan.', 'info');
    await renderSettingsModalContent(bodyEl, {
      onDataChanged,
      onClose,
      onActivateCashierMode,
      onOpenUpgrade,
      deferredInstallPrompt,
      onInstallTriggered,
    });
    await onDataChanged();
  });

  // Owner 4-Digit PIN Setup / Change / Disable (Pro Feature)
  const pinForm = bodyEl.querySelector('#settings-pin-form');
  pinForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!proActive) {
      if (onOpenUpgrade) onOpenUpgrade('Mode Kasir Terkunci (PIN Owner 4-Digit) tersedia di LabaSaji Pro.');
      return;
    }
    const pinVal = String(bodyEl.querySelector('#input-owner-pin')?.value || '').trim();
    if (!isValidPinFormat(pinVal)) {
      showToast('PIN harus terdiri dari tepat 4 digit angka.', 'warning');
      return;
    }
    const pinHash = await hashOwnerPin(pinVal);
    await put('settings', {
      ...settings,
      pinHash,
      updatedAt: new Date().toISOString(),
    });
    showToast(hasPin ? 'PIN Owner berhasil diperbarui.' : 'PIN Owner 4-digit berhasil diaktifkan.');
    await renderSettingsModalContent(bodyEl, {
      onDataChanged,
      onClose,
      onActivateCashierMode,
      onOpenUpgrade,
      deferredInstallPrompt,
      onInstallTriggered,
    });
    await onDataChanged();
  });

  bodyEl.querySelector('#btn-disable-pin')?.addEventListener('click', async () => {
    await put('settings', {
      ...settings,
      pinHash: null,
      updatedAt: new Date().toISOString(),
    });
    showToast('PIN Owner dinonaktifkan.', 'info');
    await renderSettingsModalContent(bodyEl, {
      onDataChanged,
      onClose,
      onActivateCashierMode,
      onOpenUpgrade,
      deferredInstallPrompt,
      onInstallTriggered,
    });
    await onDataChanged();
  });

  bodyEl.querySelector('#btn-settings-activate-cashier')?.addEventListener('click', () => {
    if (!proActive) {
      if (onOpenUpgrade) onOpenUpgrade('Mode Kasir Terkunci (PIN Owner 4-Digit) tersedia di LabaSaji Pro.');
      return;
    }
    if (onActivateCashierMode) onActivateCashierMode();
  });

  // Rapor Bulanan PDF A4 & CSV Exports (Pro Features)
  bodyEl.querySelector('#btn-settings-monthly-report')?.addEventListener('click', async () => {
    if (!proActive) {
      if (onOpenUpgrade) onOpenUpgrade('Rapor Bisnis Bulanan (PDF A4) tersedia di LabaSaji Pro.');
      return;
    }
    const [transactions, expenses] = await Promise.all([getAll('transactions'), getAll('expenses')]);
    onClose();
    openMonthlyReportModal({ settings, transactions, expenses });
  });

  bodyEl.querySelector('#btn-export-csv-tx')?.addEventListener('click', async () => {
    if (!proActive) {
      if (onOpenUpgrade) onOpenUpgrade('Export CSV Transaksi tersedia di LabaSaji Pro.');
      return;
    }
    const transactions = await getAll('transactions');
    exportTransactionsCSV(transactions);
  });

  bodyEl.querySelector('#btn-export-csv-exp')?.addEventListener('click', async () => {
    if (!proActive) {
      if (onOpenUpgrade) onOpenUpgrade('Export CSV Pengeluaran tersedia di LabaSaji Pro.');
      return;
    }
    const expenses = await getAll('expenses');
    exportExpensesCSV(expenses);
  });

  // Smart PWA Install (Android/Chromium native prompt or iOS Safari 2-step guide)
  bodyEl.querySelector('#btn-pwa-install')?.addEventListener('click', async () => {
    await triggerInstallApp();
  });

  // Switch Preset
  bodyEl.querySelectorAll('[data-settings-preset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const presetId = btn.dataset.settingsPreset;
      btn.disabled = true;
      try {
        const loaded = await loadPresetIntoDB(presetId);
        showToast(`Preset "${loaded.settings.businessName}" dimuat.`);
        await onDataChanged();
        onClose();
      } catch (err) {
        showToast(err.message || 'Gagal memuat preset.', 'danger');
        btn.disabled = false;
      }
    });
  });

  // Backup JSON via Web Share API (WA / Drive) or Standard Download
  const handleBackupAction = async (preferShare) => {
    try {
      const res = await shareOrDownloadBackupJSON({ preferShare });
      if (res.cancelled) return;
      if (res.method === 'share') {
        showToast('File backup siap dikirim ke WA sendiri atau Google Drive.');
      } else {
        showToast('File backup tersimpan. Simpan salinannya ke WA sendiri atau Google Drive agar aman.');
      }
      await onDataChanged();
    } catch (err) {
      showToast(err.message || 'Gagal mengekspor data.', 'danger');
    }
  };

  bodyEl.querySelector('#btn-share-backup-json')?.addEventListener('click', () => handleBackupAction(true));
  bodyEl.querySelector('#btn-export-json')?.addEventListener('click', () => handleBackupAction(false));

  // Import JSON
  const importInput = bodyEl.querySelector('#input-import-json');
  importInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await importAllJSON(parsed);
      showToast('Backup JSON berhasil dipulihkan.');
      await onDataChanged();
      onClose();
    } catch (err) {
      showToast(err.message || 'File JSON tidak valid.', 'danger');
    } finally {
      importInput.value = '';
    }
  });

  // Reset Data with inline confirmation
  const resetPromptBtn = bodyEl.querySelector('#btn-reset-prompt');
  const resetBox = bodyEl.querySelector('#reset-confirm-box');
  const resetConfirmBtn = bodyEl.querySelector('#btn-reset-confirm');
  const resetCancelBtn = bodyEl.querySelector('#btn-reset-cancel');

  resetPromptBtn.addEventListener('click', () => {
    resetBox.classList.remove('hidden');
  });

  resetCancelBtn.addEventListener('click', () => {
    resetBox.classList.add('hidden');
  });

  resetConfirmBtn.addEventListener('click', async () => {
    await clearAllData();
    showToast('Semua data berhasil direset.', 'info');
    onClose();
    if (window.location.hash !== '#dashboard') {
      window.location.hash = '#dashboard';
    } else {
      await onDataChanged();
    }
  });
}
