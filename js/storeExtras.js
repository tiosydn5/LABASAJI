/**
 * LabaSaji Additive Store Extras:
 * 1. Static Store QRIS Image (100% local in isolated localStorage key, client-side canvas compression)
 * 2. 1-Click Daily Closing Summary to WhatsApp (Tutup Toko WA)
 * Strictly additive — does not modify IndexedDB schema, license storage, or core POS flows.
 */

import { shareOrDownloadBackupJSON } from './db.js';
import {
  escapeHtml,
  formatRupiah,
  isWithinPeriod,
  copyTextToClipboard,
  showToast,
  refreshIcons,
} from './utils.js';

const QRIS_STORAGE_KEY = 'labasaji_qris_image_v1';

/**
 * Safely read stored QRIS data URL from isolated localStorage key.
 */
export function getStoredQrisImage() {
  try {
    const val = window.localStorage.getItem(QRIS_STORAGE_KEY);
    if (typeof val === 'string' && val.startsWith('data:image/')) {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Save compressed QRIS data URL into isolated localStorage key.
 */
export function saveStoredQrisImage(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    throw new Error('Format gambar QRIS tidak valid.');
  }
  try {
    window.localStorage.setItem(QRIS_STORAGE_KEY, dataUrl);
    return true;
  } catch {
    throw new Error('Penyimpanan lokal penuh. Coba gunakan gambar QRIS dengan ukuran file lebih kecil.');
  }
}

/**
 * Remove stored QRIS image cleanly.
 */
export function removeStoredQrisImage() {
  try {
    window.localStorage.removeItem(QRIS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Client-side resize & compress QRIS image using HTML5 Canvas.
 * Max width ~800px, quality ~0.85, pure white background for maximum QR scannability.
 */
export function compressQrisImageFile(file, { maxWidth = 800, quality = 0.85 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error('Pilih file gambar yang valid (JPG, PNG, atau WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak dapat diproses.'));
      img.onload = () => {
        try {
          const origW = img.naturalWidth || img.width;
          const origH = img.naturalHeight || img.height;
          if (!origW || !origH) {
            reject(new Error('Dimensi gambar tidak valid.'));
            return;
          }

          let targetW = origW;
          let targetH = origH;
          if (origW > maxWidth) {
            targetW = maxWidth;
            targetH = Math.round((origH * maxWidth) / origW);
          }

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
            return;
          }

          // White background guarantees transparent PNG QRIS remains crisp & scannable
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        } catch {
          reject(new Error('Gagal mengompresi gambar QRIS.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const LOGO_STORAGE_KEY = 'labasaji_business_logo_v1';

/**
 * Safely read stored custom business logo data URL from isolated localStorage key.
 */
export function getStoredBusinessLogo() {
  try {
    const val = window.localStorage.getItem(LOGO_STORAGE_KEY);
    if (typeof val === 'string' && val.startsWith('data:image/')) {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Save compressed custom business logo data URL into isolated localStorage key.
 */
export function saveStoredBusinessLogo(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    throw new Error('Format gambar logo tidak valid.');
  }
  try {
    window.localStorage.setItem(LOGO_STORAGE_KEY, dataUrl);
    return true;
  } catch {
    throw new Error('Penyimpanan lokal penuh. Gunakan gambar logo dengan ukuran file lebih kecil.');
  }
}

/**
 * Remove stored custom business logo cleanly.
 */
export function removeStoredBusinessLogo() {
  try {
    window.localStorage.removeItem(LOGO_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Client-side resize & compress business logo for crisp PDF & SOP Dapur print headers.
 * Preserves PNG transparency when lightweight; falls back to JPEG on white if oversized.
 */
export function compressBusinessLogoFile(file, { maxSize = 320, quality = 0.88 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error('Pilih file gambar logo yang valid (PNG, JPG, atau WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar logo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar logo tidak dapat diproses.'));
      img.onload = () => {
        try {
          const origW = img.naturalWidth || img.width;
          const origH = img.naturalHeight || img.height;
          if (!origW || !origH) {
            reject(new Error('Dimensi gambar logo tidak valid.'));
            return;
          }

          const ratio = Math.min(1, maxSize / Math.max(origW, origH));
          const targetW = Math.max(1, Math.round(origW * ratio));
          const targetH = Math.max(1, Math.round(origH * ratio));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
            return;
          }

          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          // Try PNG first to preserve transparent brand logos
          let dataUrl = canvas.toDataURL('image/png');
          if (dataUrl.length > 180000) {
            // Fallback to white-background JPEG if PNG is too heavy for localStorage
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, targetW, targetH);
            ctx.drawImage(img, 0, 0, targetW, targetH);
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }

          resolve(dataUrl);
        } catch {
          reject(new Error('Gagal mengompresi gambar logo.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Open a bright, clean, high-contrast QRIS Pop-up Modal for customer scanning at Kasir POS.
 * Uses z-[60] so it cleanly overlays both Desktop POS and Mobile Cart Drawer (z-50).
 */
export function openQrisPopupModal({ businessName = 'Usaha Kuliner', totalAmount = 0, qrisDataUrl = null } = {}) {
  const imgSrc = qrisDataUrl || getStoredQrisImage();
  if (!imgSrc) {
    showToast('Foto QRIS belum diunggah. Upload dulu di Pengaturan.', 'warning');
    return;
  }

  const modalId = 'pos-qris-popup-modal';
  let modal = document.getElementById(modalId);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'fixed inset-0 z-[60] hidden items-center justify-center p-4 bg-ink/55';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'qris-popup-title');
    document.body.appendChild(modal);
  }

  const closeQrisModal = () => {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    modal.innerHTML = '';
    if (modal._escHandler) {
      document.removeEventListener('keydown', modal._escHandler);
      modal._escHandler = null;
    }
  };

  modal.innerHTML = `
    <div class="ls-sheet-slide-up w-[95vw] sm:w-full max-w-md max-h-[92vh] rounded-[22px] bg-white border border-borderDefault flex flex-col overflow-hidden">
      <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3 bg-white shrink-0">
        <div class="min-w-0">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-brand">Scan QRIS Pembayaran</p>
          <h2 id="qris-popup-title" class="text-[16px] font-semibold text-ink truncate">${escapeHtml(businessName)}</h2>
        </div>
        <button type="button" data-close-qris class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle hover:text-ink flex items-center justify-center shrink-0" aria-label="Tutup">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>

      <div class="p-5 overflow-y-auto bg-white space-y-4 text-center">
        <div class="py-2.5 px-4 rounded-[12px] bg-brandSoft/60 border border-[#A7F3D0]">
          <p class="text-[11px] font-medium text-inkSecondary uppercase tracking-wide">Total Bayar</p>
          <p class="text-[28px] font-bold text-brand tracking-tight leading-tight tabular-nums mt-0.5">
            ${formatRupiah(totalAmount)}
          </p>
        </div>

        <div class="p-3 rounded-[14px] bg-white border border-borderDefault flex items-center justify-center">
          <img
            src="${escapeHtml(imgSrc)}"
            alt="QRIS ${escapeHtml(businessName)}"
            class="w-full max-w-[300px] max-h-[50vh] object-contain mx-auto rounded-[8px] block"
          />
        </div>

        <p class="text-[11.5px] text-inkMuted">
          Arahkan kamera aplikasi pembayaran pembeli ke kode QRIS di atas.
        </p>

        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <button type="button" data-close-qris class="ls-btn-secondary">
            Tutup
          </button>
          <button type="button" data-qris-done class="ls-btn-primary">
            <i data-lucide="check" class="w-4 h-4" aria-hidden="true"></i>
            <span>Pembayaran Diterima</span>
          </button>
        </div>
      </div>
    </div>
  `;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  refreshIcons();

  modal.querySelectorAll('[data-close-qris]').forEach((btn) => {
    btn.addEventListener('click', closeQrisModal);
  });
  modal.querySelector('[data-qris-done]')?.addEventListener('click', () => {
    closeQrisModal();
    showToast('QRIS ditutup. Klik Simpan Transaksi untuk mencatat pesanan.');
  });
  modal.onclick = (e) => {
    if (e.target === modal) closeQrisModal();
  };
  const escHandler = (e) => {
    if (e.key === 'Escape') closeQrisModal();
  };
  document.addEventListener('keydown', escHandler);
  modal._escHandler = escHandler;
}

/**
 * Format today's date in crisp Indonesian format (e.g., "Kamis, 24 Des 2026").
 */
function formatTodayIndo(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Build the formatted 1-Click Daily Closing Summary text for WhatsApp.
 * Matches Dashboard's exact today filter & financial calculations.
 */
export function buildDailyClosingSummaryText({ settings, transactions = [], expenses = [], ingredients = [] }) {
  const bizName = settings?.businessName || 'Usaha Kuliner';
  const todayLabel = formatTodayIndo(new Date());

  const todayTx = transactions.filter((tx) => isWithinPeriod(tx.date, 'today'));
  const todayExpenses = expenses.filter((exp) => isWithinPeriod(exp.date, 'today'));

  const totalOmzet = todayTx.reduce((sum, tx) => sum + (Number(tx.totalRevenue) || 0), 0);
  const totalTxProfit = todayTx.reduce((sum, tx) => sum + (Number(tx.netProfit) || 0), 0);
  const totalExpenseAmt = todayExpenses.reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);
  const realNetProfit = totalTxProfit - totalExpenseAmt;

  // Group revenue by payment method (preserve standard order: Tunai, QRIS, Transfer, Kasbon, then others)
  const standardMethods = ['Tunai', 'QRIS', 'Transfer', 'Kasbon'];
  const byMethod = new Map(standardMethods.map((m) => [m, { count: 0, amount: 0 }]));

  todayTx.forEach((tx) => {
    const method = String(tx.paymentMethod || 'Tunai').trim() || 'Tunai';
    const prev = byMethod.get(method) || { count: 0, amount: 0 };
    prev.count += 1;
    prev.amount += Number(tx.totalRevenue) || 0;
    byMethod.set(method, prev);
  });

  const paymentLines = [];
  byMethod.forEach((val, method) => {
    // Always show the 4 standard methods; show extra methods (e.g. GoPay/OVO) if > 0
    if (standardMethods.includes(method) || val.count > 0) {
      paymentLines.push(`- ${method}: ${formatRupiah(val.amount)} (${val.count} trx)`);
    }
  });

  // Low stock ingredients (stock <= minStock)
  const lowStock = ingredients
    .filter((ing) => Number(ing.stock) <= Number(ing.minStock))
    .sort((a, b) => (Number(a.stock) || 0) / Math.max(1, Number(a.minStock) || 1) - (Number(b.stock) || 0) / Math.max(1, Number(b.minStock) || 1));

  const stockLines =
    lowStock.length === 0
      ? ['- Semua stok aman']
      : lowStock.map((ing) => {
          const sisa = Number(ing.stock) || 0;
          const unit = ing.usageUnit || '';
          const status = sisa <= 0 ? 'HABIS' : 'menipis';
          return `- ${ing.name}: sisa ${sisa} ${unit} (${status})`;
        });

  const lines = [
    `*LAPORAN TUTUP TOKO — ${bizName}*`,
    `Tanggal: ${todayLabel}`,
    `--------------------------------`,
    `Total Omzet: ${formatRupiah(totalOmzet)}`,
    `Jumlah Transaksi: ${todayTx.length} transaksi`,
    ``,
    `*Rincian Metode Bayar:*`,
    ...paymentLines,
    ``,
    `*Ringkasan Laba & Pengeluaran:*`,
    `- Profit Transaksi (Omzet - HPP - Ojol): ${formatRupiah(totalTxProfit)}`,
    `- Pengeluaran / Belanja Hari Ini: ${formatRupiah(totalExpenseAmt)}`,
    `- Estimasi Laba Bersih Riil: ${formatRupiah(realNetProfit)}`,
    ``,
    `*Status Stok Bahan Dapur:*`,
    ...stockLines,
    `--------------------------------`,
    `Dicatat dengan LabaSaji`,
  ];

  return lines.join('\n');
}

/**
 * Open the Daily Closing Summary preview modal with editable text, WhatsApp send, and Copy buttons.
 */
export function openDailyClosingModal({ settings, transactions = [], expenses = [], ingredients = [] }) {
  const initialText = buildDailyClosingSummaryText({ settings, transactions, expenses, ingredients });
  const modalId = 'daily-closing-wa-modal';

  let modal = document.getElementById(modalId);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-3 sm:p-4 bg-ink/45';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'daily-closing-title');
    document.body.appendChild(modal);
  }

  const closeModal = () => {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    modal.innerHTML = '';
    document.body.style.overflow = '';
    if (modal._escHandler) {
      document.removeEventListener('keydown', modal._escHandler);
      modal._escHandler = null;
    }
  };

  modal.innerHTML = `
    <div class="ls-card w-[95vw] sm:w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
      <div class="px-5 py-4 border-b border-borderDefault bg-brandSoft/40 flex items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-9 h-9 rounded-[10px] bg-brandSoft text-brand border border-[#A7F3D0] flex items-center justify-center shrink-0">
            <i data-lucide="message-circle" class="w-5 h-5" aria-hidden="true"></i>
          </span>
          <div class="min-w-0">
            <h2 id="daily-closing-title" class="text-[16px] font-semibold text-ink truncate">Laporan Tutup Toko (WA)</h2>
            <p class="text-[12px] text-inkSecondary truncate">Rekap otomatis hari ini &mdash; siap kirim ke WhatsApp.</p>
          </div>
        </div>
        <button type="button" data-close-closing class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-surface hover:text-ink flex items-center justify-center shrink-0" aria-label="Tutup">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>

      <div class="p-5 overflow-y-auto space-y-4">
        <div>
          <label for="daily-closing-textarea" class="block text-[11.5px] font-semibold uppercase tracking-wide text-inkMuted mb-1.5">
            Preview Pesan (Bisa Diedit Sebelum Dikirim)
          </label>
          <textarea
            id="daily-closing-textarea"
            rows="13"
            class="ls-input !min-h-[260px] text-[12.5px] leading-relaxed font-sans tabular-nums"
          >${escapeHtml(initialText)}</textarea>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            id="btn-send-closing-wa"
            href="https://wa.me/?text=${encodeURIComponent(initialText)}"
            target="_blank"
            rel="noopener noreferrer"
            class="ls-btn-primary text-center no-underline"
          >
            <i data-lucide="message-circle" class="w-4 h-4" aria-hidden="true"></i>
            <span>Kirim ke WhatsApp</span>
          </a>
          <button type="button" id="btn-copy-closing-text" class="ls-btn-secondary">
            <i data-lucide="copy" class="w-4 h-4" aria-hidden="true"></i>
            <span>Salin Teks</span>
          </button>
        </div>

        <!-- 1-Click Local Data Safety Reminder on Closing -->
        <div class="p-3.5 rounded-[12px] border border-borderDefault bg-subtle/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="flex items-start gap-2.5 min-w-0">
            <span class="w-8 h-8 rounded-[9px] bg-brandSoft text-brand flex items-center justify-center shrink-0 mt-0.5">
              <i data-lucide="shield-check" class="w-4 h-4" aria-hidden="true"></i>
            </span>
            <div class="min-w-0">
              <p class="text-[12.5px] font-semibold text-ink">Sekalian Amankan Data Hari Ini?</p>
              <p class="text-[11px] text-inkMuted leading-snug mt-0.5">
                Kirim file backup <code class="text-inkSecondary">.json</code> ke chat WA sendiri atau Google Drive agar aman meski HP ganti.
              </p>
            </div>
          </div>
          <button type="button" id="btn-closing-backup-now" class="ls-btn-secondary !min-h-[36px] text-[12px] px-3 shrink-0 whitespace-nowrap">
            <i data-lucide="share-2" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
            <span>Backup ke WA / Drive</span>
          </button>
        </div>
      </div>
    </div>
  `;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  refreshIcons();

  const textarea = modal.querySelector('#daily-closing-textarea');
  const waLink = modal.querySelector('#btn-send-closing-wa');

  textarea?.addEventListener('input', () => {
    if (waLink) {
      waLink.href = `https://wa.me/?text=${encodeURIComponent(textarea.value)}`;
    }
  });

  modal.querySelector('#btn-copy-closing-text')?.addEventListener('click', async () => {
    try {
      await copyTextToClipboard(textarea?.value || initialText);
      showToast('Rekap tutup toko disalin ke clipboard.');
    } catch {
      showToast('Gagal menyalin teks rekap.', 'warning');
    }
  });

  modal.querySelector('#btn-closing-backup-now')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await shareOrDownloadBackupJSON({ preferShare: true });
      if (res?.cancelled) {
        btn.disabled = false;
        return;
      }
      if (res?.method === 'share') {
        showToast('File backup siap dikirim ke chat WA sendiri atau Google Drive.');
      } else {
        showToast('File backup .json tersimpan! Kirim salinannya ke WA sendiri atau Google Drive agar aman.');
      }
    } catch (err) {
      showToast(err?.message || 'Gagal membuat file backup.', 'danger');
    } finally {
      btn.disabled = false;
    }
  });

  modal.querySelector('[data-close-closing]')?.addEventListener('click', closeModal);
  modal.onclick = (e) => {
    if (e.target === modal) closeModal();
  };
  const escHandler = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', escHandler);
  modal._escHandler = escHandler;
}

/**
 * Client-side square-cropped JPEG compression for real owner-uploaded Menu product photos.
 * Lightweight (~25-45 KB) so IndexedDB & JSON backups stay fast and offline-first.
 */
export function compressMenuPhotoFile(file, { maxSize = 360, quality = 0.82 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error('Pilih file foto produk yang valid (JPG, PNG, atau WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file foto produk.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File foto produk tidak dapat diproses.'));
      img.onload = () => {
        try {
          const origW = img.naturalWidth || img.width;
          const origH = img.naturalHeight || img.height;
          if (!origW || !origH) {
            reject(new Error('Dimensi foto produk tidak valid.'));
            return;
          }

          // Center-crop square for uniform clean product cards & menu posters
          const side = Math.min(origW, origH);
          const sx = Math.round((origW - side) / 2);
          const sy = Math.round((origH - side) / 2);
          const target = Math.min(maxSize, side);

          const canvas = document.createElement('canvas');
          canvas.width = target;
          canvas.height = target;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
            return;
          }

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, target, target);
          ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);

          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          reject(new Error('Gagal mengompresi foto produk.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
