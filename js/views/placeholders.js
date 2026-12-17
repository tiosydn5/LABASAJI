/**
 * LabaSaji Phase 1 Placeholders (Dapur & HPP, Kasir, Simulasi, Belanja)
 * + Functional Settings Modal (Business Profile, Preset Switcher, Export/Import JSON, Reset Data).
 */

import {
  getAll,
  getSettings,
  put,
  clearAllData,
  exportAllJSON,
  importAllJSON,
} from '../db.js';
import { PRESET_META, loadPresetIntoDB } from '../presets.js';
import { escapeHtml, formatRupiah, showToast, refreshIcons } from '../utils.js';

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
export async function renderSettingsModalContent(bodyEl, { onDataChanged, onClose }) {
  const settings = await getSettings();

  bodyEl.innerHTML = `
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

      <div class="flex items-center justify-between pt-1">
        <span class="text-[12px] text-inkMuted tabular-nums">
          Target harian: <strong class="text-ink">${formatRupiah(Math.round((Number(settings.targetProfitMonthly) || 7500000) / Math.max(1, Number(settings.openDaysMonthly) || 25)))}</strong>
        </span>
        <button type="submit" class="ls-btn-primary">Simpan Perubahan</button>
      </div>
    </form>

    <hr class="border-borderDefault" />

    <!-- Section 2: Ganti Preset Demo -->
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

    <!-- Section 3: Backup & Restore JSON -->
    <div class="space-y-3">
      <div>
        <h3 class="text-[14px] font-semibold text-ink">Backup &amp; Restore Data (JSON)</h3>
        <p class="text-[12px] text-inkMuted mt-0.5">Simpan cadangan database lokal ke file JSON atau pulihkan dari perangkat lain.</p>
      </div>
      <div class="flex flex-wrap gap-2.5">
        <button type="button" id="btn-export-json" class="ls-btn-secondary flex-1">
          <i data-lucide="download" class="w-4 h-4" aria-hidden="true"></i>
          <span>Export Backup JSON</span>
        </button>
        <label for="input-import-json" class="ls-btn-secondary flex-1">
          <i data-lucide="upload" class="w-4 h-4" aria-hidden="true"></i>
          <span>Import Backup JSON</span>
          <input id="input-import-json" type="file" accept="application/json,.json" class="sr-only" />
        </label>
      </div>
    </div>

    <hr class="border-borderDefault" />

    <!-- Section 4: Danger Zone / Reset -->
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
          <button type="button" id="btn-reset-confirm" class="ls-btn-danger bg-danger text-white hover:bg-[#9F1239]">
            Ya, Hapus Semua
          </button>
          <button type="button" id="btn-reset-cancel" class="ls-btn-secondary">
            Batal
          </button>
        </div>
      </div>
    </div>
  `;

  refreshIcons();

  // Save profile form
  const form = bodyEl.querySelector('#settings-profile-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(form);
    const businessName = String(formData.get('businessName') || '').trim();
    if (!businessName) {
      showToast('Nama usaha tidak boleh kosong.', 'warning');
      return;
    }
    const updated = {
      ...settings,
      businessName,
      phone: String(formData.get('phone') || '').trim(),
      targetProfitMonthly: Math.max(0, Number(formData.get('targetProfitMonthly')) || 0),
      openDaysMonthly: Math.min(31, Math.max(1, Number(formData.get('openDaysMonthly')) || 25)),
      updatedAt: new Date().toISOString(),
    };
    await put('settings', updated);
    showToast('Pengaturan usaha berhasil disimpan.');
    await onDataChanged();
    onClose();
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

  // Export JSON
  const exportBtn = bodyEl.querySelector('#btn-export-json');
  exportBtn.addEventListener('click', async () => {
    try {
      const payload = await exportAllJSON();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `labasaji-backup-${dateStamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('File backup JSON berhasil diunduh.');
    } catch (err) {
      showToast(err.message || 'Gagal mengekspor data.', 'danger');
    }
  });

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
    await onDataChanged();
    onClose();
  });
}
