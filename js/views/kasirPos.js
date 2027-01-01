/**
 * Kasir — Sub-Tab 1: Kasir Mini (POS Cepat + Auto-Potong Stok + Nota WA)
 * Desktop: 2-column layout (catalog + cart/payment panel).
 * Mobile: full-width catalog + sticky bottom cart bar opening a drawer modal.
 */

import { getAll, getSettings } from '../db.js';
import {
  PAYMENT_METHODS,
  calculateOrderFinancials,
  saveTransactionWithStockDeduct,
  deleteTransactionWithStockRestore,
} from '../opsEngine.js';
import { safeNum } from '../hppEngine.js';
import { getStoredQrisImage, openQrisPopupModal } from '../storeExtras.js';
import {
  printThermalReceipt,
  shareOrDownloadReceiptPng,
  printReceiptViaWebBluetooth,
} from '../proOps.js';
import {
  escapeHtml,
  formatRupiah,
  formatDate,
  isWithinPeriod,
  getPeriodLabel,
  getChannelLabel,
  getChannelBadgeClass,
  calculateMenuMargin,
  getMarginBadgeMeta,
  buildWhatsAppNotaText,
  buildWhatsAppTagihText,
  buildWhatsAppUrl,
  copyTextToClipboard,
  showToast,
  refreshIcons,
  buildMenuThumbnailSvg,
} from '../utils.js';
import {
  applyBentoStagger,
  buildAnimatedCheckSvg,
  initSlidingPillGroup,
} from '../motionEngine.js';

const CHANNEL_ORDER = ['offline', 'gofood', 'grabfood', 'shopeefood'];

const posState = {
  channel: 'offline',
  search: '',
  category: 'all',
  cart: [], // [{ key, menuId, variantId?, variantName?, extraPrice?, extraHpp?, qty }]
  paymentMethod: 'Tunai',
  cashReceived: '',
  customerName: '',
  customerPhone: '',
  mobileCartOpen: false,
  lastAddedMenuId: null,
  shouldBumpCart: false,
};

function openPosModal(modalId, contentHtml) {
  let modal = document.getElementById(modalId);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-4 bg-ink/40';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);
  }
  modal.innerHTML = contentHtml;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  refreshIcons();

  const handleEsc = (e) => {
    if (e.key === 'Escape') closePosModal(modalId);
  };
  modal.onclick = (e) => {
    if (e.target === modal) closePosModal(modalId);
  };
  document.addEventListener('keydown', handleEsc);
  modal._escHandler = handleEsc;
  return modal;
}

function closePosModal(modalId) {
  const modal = document.getElementById(modalId);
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

function getMenuPriceForChannel(menu, channelKey) {
  const price = safeNum(menu?.prices?.[channelKey], 0);
  if (price > 0) return price;
  return safeNum(menu?.prices?.offline, 0);
}

function resolveCartItems(menusMap) {
  return posState.cart
    .map((entry) => {
      const menu = menusMap.get(entry.menuId);
      if (!menu || entry.qty <= 0) return null;
      const extraPrice = Math.max(0, safeNum(entry.extraPrice, 0));
      const extraHpp = Math.max(0, safeNum(entry.extraHpp, 0));
      const variantName = entry.variantName ? String(entry.variantName) : '';
      return {
        key: entry.key || entry.menuId,
        menuId: menu.id,
        name: variantName ? `${menu.name} (${variantName})` : menu.name,
        variantName,
        qty: entry.qty,
        price: getMenuPriceForChannel(menu, posState.channel) + extraPrice,
        hpp: Math.round(safeNum(menu.hpp, 0) + extraHpp),
      };
    })
    .filter(Boolean);
}

/**
 * Show Receipt / Nota WhatsApp Modal (used after checkout & from transaction history).
 */
export function showNotaModal(tx, settings, { title = 'Transaksi Berhasil Disimpan', extraMeta = null, hideProfit = false } = {}) {
  const isKasbon = !tx.isPaid;
  const notaText = isKasbon ? buildWhatsAppTagihText(tx, settings) : buildWhatsAppNotaText(tx, settings);
  const waUrl = buildWhatsAppUrl(tx.customerPhone || '', notaText);

  const changeAmount =
    tx.paymentMethod === 'Tunai' && safeNum(tx.cashReceived, 0) > safeNum(tx.totalRevenue, 0)
      ? safeNum(tx.cashReceived, 0) - safeNum(tx.totalRevenue, 0)
      : 0;

  const lowStockNotice =
    !hideProfit && extraMeta?.newlyLowStock && extraMeta.newlyLowStock.length > 0
      ? `
        <div class="p-3 rounded-[10px] bg-warnSoft border border-[#FDE68A] text-[12px] text-warn">
          <strong>Peringatan Stok:</strong>
          ${extraMeta.newlyLowStock
            .slice(0, 3)
            .map((i) => `${escapeHtml(i.name)} (sisa ${i.stock} ${escapeHtml(i.usageUnit)})`)
            .join(', ')}
          ${extraMeta.newlyLowStock.length > 3 ? ` dan ${extraMeta.newlyLowStock.length - 3} bahan lain` : ''} sudah menyentuh batas minimum.
        </div>
      `
      : '';

  const modal = openPosModal(
    'pos-nota-modal',
    `
      <div class="ls-bento-tile ls-sheet-slide-up w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3 ${isKasbon ? 'bg-warnSoft/60' : 'bg-brandSoft/60'}">
          <div class="flex items-center gap-2.5">
            <span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isKasbon ? 'bg-warnSoft text-warn border border-[#FDE68A]' : 'bg-brand text-white'}">
              ${
                isKasbon
                  ? '<i data-lucide="clock" class="w-5 h-5" aria-hidden="true"></i>'
                  : buildAnimatedCheckSvg({ size: 22, strokeWidth: 2.6, color: 'currentColor' })
              }
            </span>
            <div>
              <h2 class="text-[15px] font-semibold text-ink">${escapeHtml(title)}</h2>
              <p class="text-[12px] text-inkSecondary tabular-nums">
                Total ${formatRupiah(tx.totalRevenue)}${!hideProfit ? ` &bull; Profit bersih ${formatRupiah(tx.netProfit)}` : ''}
                ${changeAmount > 0 ? ` &bull; Kembalian ${formatRupiah(changeAmount)}` : ''}
              </p>
            </div>
          </div>
          <button type="button" data-close-nota class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-surface hover:text-ink flex items-center justify-center" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-4">
          ${
            extraMeta && extraMeta.deductedCount > 0
              ? `<p class="text-[12px] text-brand font-medium flex items-center gap-1.5">
                   <i data-lucide="package-minus" class="w-4 h-4 shrink-0" aria-hidden="true"></i>
                   <span>Stok ${extraMeta.deductedCount} bahan baku otomatis terpotong sesuai resep.</span>
                 </p>`
              : ''
          }
          ${lowStockNotice}

          <div>
            <p class="text-[11px] font-semibold text-inkMuted uppercase tracking-wide mb-1.5">
              Preview ${isKasbon ? 'Pesan Tagihan Kasbon WA' : 'Nota WhatsApp'}
            </p>
            <pre class="p-3.5 rounded-[12px] bg-subtle border border-borderDefault text-[12px] text-ink whitespace-pre-wrap font-sans leading-relaxed tabular-nums">${escapeHtml(notaText)}</pre>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href="${escapeHtml(waUrl)}"
              target="_blank"
              rel="noopener noreferrer"
              class="ls-btn-primary text-center no-underline"
            >
              <i data-lucide="message-circle" class="w-4 h-4" aria-hidden="true"></i>
              <span>Kirim ke WhatsApp</span>
            </a>
            <button type="button" id="btn-share-nota-png" class="ls-btn-secondary">
              <i data-lucide="image" class="w-4 h-4 text-brand" aria-hidden="true"></i>
              <span>Struk Gambar (Tanpa Watermark)</span>
            </button>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-borderDefault">
            <button type="button" id="btn-copy-nota-text" class="ls-btn-ghost !min-h-[34px] text-[12px] px-2.5">
              <i data-lucide="copy" class="w-3.5 h-3.5" aria-hidden="true"></i>
              <span>Salin Teks</span>
            </button>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" id="btn-print-bt-58" class="ls-btn-secondary !min-h-[34px] text-[12px] px-2.5" title="Cetak langsung ke printer thermal Bluetooth 58mm (Chrome Android/Desktop)">
                <i data-lucide="bluetooth" class="w-3.5 h-3.5 text-info" aria-hidden="true"></i>
                <span>Bluetooth 58mm</span>
              </button>
              <button type="button" data-print-thermal="58mm" class="ls-btn-secondary !min-h-[34px] text-[12px] px-2.5">
                <i data-lucide="printer" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                <span>58mm</span>
              </button>
              <button type="button" data-print-thermal="80mm" class="ls-btn-secondary !min-h-[34px] text-[12px] px-2.5">
                <i data-lucide="printer" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                <span>80mm</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `
  );

  modal.querySelector('[data-close-nota]')?.addEventListener('click', () => closePosModal('pos-nota-modal'));
  modal.querySelector('#btn-copy-nota-text')?.addEventListener('click', async () => {
    try {
      await copyTextToClipboard(notaText);
      showToast('Teks nota disalin ke clipboard.');
    } catch {
      showToast('Gagal menyalin teks nota.', 'warning');
    }
  });
  modal.querySelector('#btn-share-nota-png')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await shareOrDownloadReceiptPng(tx, settings);
      if (res?.cancelled) return;
      if (res?.method === 'share') {
        showToast('Struk gambar bersih siap dikirim ke WhatsApp pembeli.');
      } else {
        showToast('Struk gambar PNG (tanpa watermark) berhasil diunduh.');
      }
    } catch (err) {
      showToast(err?.message || 'Gagal membuat struk gambar PNG.', 'danger');
    } finally {
      btn.disabled = false;
    }
  });
  modal.querySelector('#btn-print-bt-58')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await printReceiptViaWebBluetooth(tx, settings);
      showToast(`Struk terkirim ke ${res.deviceName}.`);
    } catch (err) {
      if (err && err.name === 'NotFoundError') {
        // User cancelled Bluetooth device picker
        return;
      }
      showToast(err?.message || 'Gagal mencetak via Bluetooth.', 'warning');
    } finally {
      btn.disabled = false;
    }
  });
  modal.querySelectorAll('[data-print-thermal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const paperWidth = btn.dataset.printThermal === '80mm' ? '80mm' : '58mm';
      printThermalReceipt(tx, settings, { paperWidth });
    });
  });
}

function openCancelTxModal(tx, { onDeleted }) {
  const modal = openPosModal(
    'pos-cancel-tx-modal',
    `
      <div class="ls-card w-full max-w-md overflow-hidden">
        <div class="p-5 space-y-3.5">
          <h3 class="text-[16px] font-semibold text-ink">Batalkan &amp; Hapus Transaksi?</h3>
          <p class="text-[13px] text-inkSecondary">
            Transaksi <strong>${formatRupiah(tx.totalRevenue)}</strong> (${escapeHtml(getChannelLabel(tx.channel))}, ${formatDate(tx.date, 'time')}) akan dihapus dari riwayat.
          </p>
          <label class="flex items-start gap-2.5 p-3 rounded-[10px] bg-subtle border border-borderDefault cursor-pointer">
            <input id="chk-restore-stock" type="checkbox" checked class="mt-0.5 w-4 h-4 accent-brand" />
            <span class="text-[12px] text-inkSecondary leading-snug">
              <strong class="text-ink block">Kembalikan stok bahan baku</strong>
              Stok bahan yang terpotong oleh transaksi ini akan dikembalikan otomatis ke Dapur.
            </span>
          </label>
          <div class="pt-2 flex items-center justify-end gap-2">
            <button type="button" data-cancel-del-tx class="ls-btn-secondary">Tutup</button>
            <button type="button" data-confirm-del-tx class="ls-btn-danger-solid">Hapus Transaksi</button>
          </div>
        </div>
      </div>
    `
  );

  modal.querySelector('[data-cancel-del-tx]')?.addEventListener('click', () => closePosModal('pos-cancel-tx-modal'));
  modal.querySelector('[data-confirm-del-tx]')?.addEventListener('click', async () => {
    const restoreStock = Boolean(modal.querySelector('#chk-restore-stock')?.checked);
    const { restoredCount } = await deleteTransactionWithStockRestore(tx.id, { restoreStock });
    closePosModal('pos-cancel-tx-modal');
    showToast(
      restoreStock && restoredCount > 0
        ? `Transaksi dibatalkan & stok ${restoredCount} bahan dikembalikan.`
        : 'Transaksi berhasil dihapus.',
      'info'
    );
    await onDeleted();
  });
}

/**
 * Build HTML for the Cart + Payment panel (shared between Desktop sidebar & Mobile drawer).
 */
function renderCartPanelHtml(resolvedCart, financials, settings, { prefix = 'desk', isLocked = false } = {}) {
  const totalQty = resolvedCart.reduce((s, i) => s + i.qty, 0);
  const cashVal = safeNum(posState.cashReceived, 0);
  const changeVal = posState.paymentMethod === 'Tunai' && cashVal > 0 ? cashVal - financials.totalRevenue : 0;

  if (resolvedCart.length === 0) {
    return `
      <div class="py-10 text-center space-y-2">
        <div class="w-10 h-10 rounded-[12px] bg-subtle text-inkMuted flex items-center justify-center mx-auto">
          <i data-lucide="shopping-bag" class="w-5 h-5" aria-hidden="true"></i>
        </div>
        <p class="text-[14px] font-medium text-inkSecondary">Keranjang masih kosong</p>
        <p class="text-[12px] text-inkMuted">Tap menu di katalog untuk menambahkan ke pesanan.</p>
      </div>
    `;
  }

  return `
    <div class="space-y-4">
      <!-- Cart Items -->
      <div class="divide-y divide-borderDefault max-h-[260px] overflow-y-auto pr-1">
        ${resolvedCart
          .map(
            (item) => `
              <div class="py-2.5 flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-[13px] font-semibold text-ink truncate">${escapeHtml(item.name)}</p>
                  <p class="text-[11px] text-inkMuted tabular-nums">${formatRupiah(item.price)} / porsi</p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <div class="inline-flex items-center rounded-[10px] border border-borderDefault bg-surface">
                    <button type="button" data-cart-dec="${escapeHtml(item.key)}" class="w-8 h-8 flex items-center justify-center text-inkSecondary hover:bg-subtle rounded-l-[10px]" aria-label="Kurangi jumlah">
                      <i data-lucide="minus" class="w-3.5 h-3.5" aria-hidden="true"></i>
                    </button>
                    <span class="w-7 text-center text-[13px] font-semibold text-ink tabular-nums">${item.qty}</span>
                    <button type="button" data-cart-inc="${escapeHtml(item.key)}" class="w-8 h-8 flex items-center justify-center text-brand hover:bg-brandSoft rounded-r-[10px]" aria-label="Tambah jumlah">
                      <i data-lucide="plus" class="w-3.5 h-3.5" aria-hidden="true"></i>
                    </button>
                  </div>
                  <span class="text-[13px] font-semibold text-ink tabular-nums w-[76px] text-right">${formatRupiah(item.price * item.qty)}</span>
                </div>
              </div>
            `
          )
          .join('')}
      </div>

      <!-- Financial Breakdown -->
      <div class="p-3 rounded-[12px] bg-subtle/70 border border-borderDefault space-y-1.5 text-[12px] tabular-nums">
        <div class="flex items-center justify-between">
          <span class="text-inkSecondary">Subtotal (${totalQty} item)</span>
          <span class="font-semibold text-ink">${formatRupiah(financials.totalRevenue)}</span>
        </div>
        ${
          !isLocked && financials.channelFee > 0
            ? `<div class="flex items-center justify-between">
                 <span class="text-inkMuted">Potongan ${escapeHtml(getChannelLabel(posState.channel))}</span>
                 <span class="text-danger">-${formatRupiah(financials.channelFee)}</span>
               </div>`
            : ''
        }
        ${
          !isLocked
            ? `<div class="flex items-center justify-between pt-1.5 border-t border-borderDefault">
                 <span class="font-medium text-inkSecondary">Estimasi Profit Bersih</span>
                 <span class="font-semibold ${financials.netProfit < 0 ? 'text-danger' : 'text-brand'}">${formatRupiah(financials.netProfit)}</span>
               </div>`
            : ''
        }
      </div>

      <!-- Payment Method -->
      <div class="space-y-2">
        <label class="block text-[12px] font-medium text-inkSecondary">Metode Pembayaran</label>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          ${PAYMENT_METHODS.map(
            (method) => `
              <button
                type="button"
                data-pay-method="${method}"
                class="px-2.5 py-2 rounded-[10px] border text-[12px] font-medium transition-colors ${
                  posState.paymentMethod === method
                    ? method === 'Kasbon'
                      ? 'border-warn bg-warnSoft text-warn font-semibold'
                      : 'border-brand bg-brandSoft text-brand font-semibold'
                    : 'border-borderDefault bg-surface text-inkSecondary hover:bg-subtle'
                }"
              >
                ${method}
              </button>
            `
          ).join('')}
        </div>
      </div>

      <!-- Conditional Payment Inputs -->
      ${
        posState.paymentMethod === 'Tunai'
          ? `
            <div class="space-y-1.5">
              <label for="${prefix}-cash-received" class="block text-[12px] font-medium text-inkSecondary">Uang Diterima (Opsional)</label>
              <input
                id="${prefix}-cash-received"
                data-cash-input
                type="number"
                min="0"
                step="500"
                value="${escapeHtml(posState.cashReceived)}"
                class="ls-input tabular-nums"
                placeholder="Contoh: ${financials.totalRevenue}"
              />
              ${
                cashVal > 0
                  ? `<p class="text-[12px] tabular-nums ${changeVal < 0 ? 'text-danger font-medium' : 'text-brand font-semibold'}">
                       ${changeVal < 0 ? `Kurang ${formatRupiah(Math.abs(changeVal))}` : `Kembalian: ${formatRupiah(changeVal)}`}
                     </p>`
                  : ''
              }
            </div>
          `
          : ''
      }

      ${
        posState.paymentMethod === 'QRIS'
          ? (() => {
              const hasQris = Boolean(getStoredQrisImage());
              return hasQris
                ? `
                  <div class="p-3 rounded-[12px] bg-brandSoft/50 border border-[#A7F3D0] flex items-center justify-between gap-2.5">
                    <div class="min-w-0">
                      <p class="text-[12px] font-semibold text-brand">QRIS Toko Siap Di-scan</p>
                      <p class="text-[11px] text-inkSecondary">Tunjukkan layar ke pembeli untuk scan pembayaran.</p>
                    </div>
                    <button type="button" data-show-qris-popup class="ls-btn-primary !min-h-[36px] px-3 text-[12px] shrink-0 whitespace-nowrap">
                      <i data-lucide="qr-code" class="w-4 h-4" aria-hidden="true"></i>
                      <span>Tampilkan QRIS</span>
                    </button>
                  </div>
                `
                : `
                  <div class="p-3 rounded-[12px] bg-subtle/70 border border-borderDefault flex items-start gap-2 text-[11.5px] text-inkSecondary leading-relaxed">
                    <i data-lucide="qr-code" class="w-4 h-4 text-inkMuted shrink-0 mt-0.5" aria-hidden="true"></i>
                    <span>
                      Belum pasang foto QRIS?
                      <button type="button" data-open-settings class="font-semibold text-brand hover:underline">Upload di Pengaturan</button>
                      agar bisa langsung di-scan pembeli.
                    </span>
                  </div>
                `;
            })()
          : ''
      }

      ${
        posState.paymentMethod === 'Kasbon'
          ? `
            <div class="p-3 rounded-[12px] bg-warnSoft/60 border border-[#FDE68A] space-y-2.5">
              <p class="text-[11px] font-semibold text-warn uppercase tracking-wide">Data Pelanggan Kasbon</p>
              <div>
                <label for="${prefix}-cust-name" class="block text-[12px] font-medium text-inkSecondary mb-1">Nama Pelanggan *</label>
                <input
                  id="${prefix}-cust-name"
                  data-cust-name-input
                  type="text"
                  required
                  maxlength="60"
                  value="${escapeHtml(posState.customerName)}"
                  class="ls-input"
                  placeholder="Contoh: Mas Bima (Kantor Sebelah)"
                />
              </div>
              <div>
                <label for="${prefix}-cust-phone" class="block text-[12px] font-medium text-inkSecondary mb-1">No. WhatsApp (Opsional)</label>
                <input
                  id="${prefix}-cust-phone"
                  data-cust-phone-input
                  type="tel"
                  maxlength="20"
                  value="${escapeHtml(posState.customerPhone)}"
                  class="ls-input tabular-nums"
                  placeholder="0812xxxxxxxx"
                />
              </div>
            </div>
          `
          : ''
      }

      <!-- Submit CTA -->
      <div class="pt-1 flex items-center gap-2">
        <button type="button" data-clear-cart class="ls-btn-secondary px-3 shrink-0" title="Kosongkan keranjang">
          <i data-lucide="trash-2" class="w-4 h-4 text-inkMuted" aria-hidden="true"></i>
        </button>
        <button type="button" data-submit-pos class="ls-btn-primary flex-1 tabular-nums">
          <span>${posState.paymentMethod === 'Kasbon' ? 'Catat Kasbon' : 'Simpan Transaksi'} &bull; ${formatRupiah(financials.totalRevenue)}</span>
        </button>
      </div>
    </div>
  `;
}

/**
 * Render Sub-Tab 1: Kasir POS inside container.
 */
export async function renderKasirPosTab(container, { period, navigate, onMutated, isLocked = false, isQuickRerender = false }) {
  const [settings, menus, transactions] = await Promise.all([
    getSettings(),
    getAll('menus'),
    getAll('transactions'),
  ]);

  const menusMap = new Map(menus.map((m) => [m.id, m]));
  const categories = [...new Set(menus.map((m) => m.category || 'Umum'))].sort((a, b) => a.localeCompare(b, 'id'));

  const q = posState.search.trim().toLowerCase();
  const filteredMenus = [...menus]
    .sort((a, b) => a.name.localeCompare(b.name, 'id'))
    .filter((m) => {
      const matchCat = posState.category === 'all' || (m.category || 'Umum') === posState.category;
      const matchQ = !q || m.name.toLowerCase().includes(q) || (m.category || '').toLowerCase().includes(q);
      return matchCat && matchQ;
    });

  const resolvedCart = resolveCartItems(menusMap);
  const financials = calculateOrderFinancials(resolvedCart, posState.channel, settings);
  const totalQty = resolvedCart.reduce((s, i) => s + i.qty, 0);

  const recentTx = transactions
    .filter((tx) => isWithinPeriod(tx.date, period))
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 10);

  const cartQtyMap = new Map();
  resolvedCart.forEach((c) => {
    cartQtyMap.set(c.menuId, (cartQtyMap.get(c.menuId) || 0) + c.qty);
  });
  const popMenuId = posState.lastAddedMenuId;
  const bumpCart = posState.shouldBumpCart;
  posState.lastAddedMenuId = null;
  posState.shouldBumpCart = false;

  container.innerHTML = `
    <div class="space-y-4 ${totalQty > 0 ? 'pb-20 lg:pb-0' : ''}">
      <!-- Channel Selector Bar -->
      <div class="ls-bento-tile p-3.5 lg:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p class="text-[12px] font-semibold text-inkMuted uppercase tracking-wide">Channel Transaksi Aktif</p>
          <p class="text-[12px] text-inkSecondary mt-0.5">
            ${isLocked ? 'Harga menu otomatis menyesuaikan channel terpilih.' : 'Harga menu &amp; potongan komisi otomatis menyesuaikan channel terpilih.'}
          </p>
        </div>
        <div id="pos-channel-pills" class="ls-sliding-pills overflow-x-auto max-w-full shrink-0" role="tablist" aria-label="Pilih Channel Transaksi">
          <span class="ls-sliding-pill-indicator" aria-hidden="true"></span>
          ${CHANNEL_ORDER.map(
            (key) => `
              <button
                type="button"
                role="tab"
                data-pos-channel="${key}"
                aria-selected="${posState.channel === key ? 'true' : 'false'}"
                class="ls-sliding-pill-btn text-[12px] px-3 py-2 min-h-[38px] ${posState.channel === key ? 'is-active' : ''}"
              >
                ${escapeHtml(getChannelLabel(key))}
              </button>
            `
          ).join('')}
        </div>
      </div>

      ${
        menus.length === 0
          ? `
            <div class="ls-bento-tile p-8 text-center">
              <p class="text-[15px] font-semibold text-ink">Belum ada menu untuk dijual</p>
              <p class="text-[13px] text-inkSecondary mt-1 max-w-md mx-auto">
                Tambahkan resep menu di tab Dapur &amp; HPP terlebih dahulu agar Kasir Mini bisa menghitung profit dan memotong stok otomatis.
              </p>
              <button type="button" id="btn-pos-go-dapur" class="ls-btn-primary mt-4">Ke Tab Dapur &amp; HPP</button>
            </div>
          `
          : `
            <!-- 2-Column POS Workspace -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <!-- Left (7 cols): Menu Catalog -->
              <section class="lg:col-span-7 space-y-3">
                <div class="flex flex-col sm:flex-row gap-2.5">
                  <div class="relative flex-1">
                    <i data-lucide="search" class="w-4 h-4 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true"></i>
                    <input
                      id="pos-search-input"
                      type="search"
                      value="${escapeHtml(posState.search)}"
                      placeholder="Cari menu cepat..."
                      class="ls-input !pl-9"
                      aria-label="Cari menu"
                    />
                  </div>
                  <select id="pos-cat-filter" class="ls-input sm:w-44" aria-label="Filter kategori menu">
                    <option value="all" ${posState.category === 'all' ? 'selected' : ''}>Semua Kategori</option>
                    ${categories
                      .map((c) => `<option value="${escapeHtml(c)}" ${posState.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`)
                      .join('')}
                  </select>
                </div>

                ${
                  filteredMenus.length === 0
                    ? `<div class="ls-bento-tile p-8 text-center text-[13px] text-inkSecondary">Tidak ada menu yang cocok dengan pencarian Anda.</div>`
                    : `
                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        ${filteredMenus
                          .map((menu) => {
                            const price = getMenuPriceForChannel(menu, posState.channel);
                            const metrics = calculateMenuMargin(menu, posState.channel, settings);
                            const badge = getMarginBadgeMeta(metrics.status);
                            const inCartQty = cartQtyMap.get(menu.id) || 0;
                            const shouldPop = popMenuId === menu.id;

                            return `
                              <button
                                type="button"
                                data-pos-add="${escapeHtml(menu.id)}"
                                class="ls-pos-tile p-4 text-left flex flex-col justify-between gap-3 rounded-2xl min-h-[112px] ${
                                  inCartQty > 0 ? '!border-brand bg-brandSoft/25' : ''
                                }"
                              >
                                <div class="flex items-start justify-between gap-2.5 w-full">
                                  <div class="flex items-start gap-2.5 min-w-0">
                                    ${buildMenuThumbnailSvg(menu)}
                                    <div class="min-w-0">
                                      <p class="text-[14px] font-semibold text-ink leading-snug line-clamp-2">${escapeHtml(menu.name)}</p>
                                      <p class="text-[11px] text-inkMuted mt-0.5">${escapeHtml(menu.category || 'Umum')}</p>
                                    </div>
                                  </div>
                                  ${
                                    inCartQty > 0
                                      ? `<span class="w-7 h-7 rounded-full bg-brand text-white text-[12px] font-semibold flex items-center justify-center shrink-0 tabular-nums ${shouldPop ? 'ls-badge-pop' : ''}">${inCartQty}</span>`
                                      : `<span class="w-8 h-8 rounded-[10px] bg-subtle text-brand flex items-center justify-center shrink-0"><i data-lucide="plus" class="w-4 h-4" aria-hidden="true"></i></span>`
                                  }
                                </div>

                                <div class="flex items-center justify-between gap-2 w-full pt-2 border-t border-borderDefault">
                                  <span class="text-[15px] font-semibold text-ink tabular-nums">${formatRupiah(price)}</span>
                                  ${!isLocked ? `<span class="${badge.pillClass} tabular-nums">${badge.label} ${Math.round(metrics.marginPercent)}%</span>` : ''}
                                </div>
                              </button>
                            `;
                          })
                          .join('')}
                      </div>
                    `
                }
              </section>

              <!-- Right (5 cols): Desktop Sticky Cart & Payment -->
              <aside class="hidden lg:block lg:col-span-5 sticky top-20">
                <div class="ls-bento-tile p-5 space-y-4">
                  <div class="flex items-center justify-between gap-2 pb-3 border-b border-borderDefault">
                    <div>
                      <h2 class="text-[15px] font-semibold text-ink">Keranjang Pesanan</h2>
                      <p class="text-[11px] text-inkMuted">Channel: <strong class="text-inkSecondary">${escapeHtml(getChannelLabel(posState.channel))}</strong></p>
                    </div>
                    <span class="ls-pill ls-pill-neutral tabular-nums ${bumpCart ? 'ls-badge-pop' : ''}">${totalQty} item</span>
                  </div>
                  <div id="desktop-cart-panel">
                    ${renderCartPanelHtml(resolvedCart, financials, settings, { prefix: 'desk', isLocked })}
                  </div>
                </div>
              </aside>
            </div>
          `
      }

      <!-- Riwayat Transaksi Periode Aktif -->
      <section id="pos-riwayat-section" class="ls-bento-tile p-4 lg:p-5 scroll-mt-20">
        <div class="flex items-center justify-between gap-2 pb-3 border-b border-borderDefault">
          <div>
            <h2 class="text-[15px] font-semibold text-ink">Riwayat Transaksi (${escapeHtml(getPeriodLabel(period))})</h2>
            <p class="text-[12px] text-inkMuted mt-0.5">Menampilkan hingga 10 transaksi terakhir. Buka ulang Nota WA${!isLocked ? ' atau batalkan transaksi' : ''}.</p>
          </div>
          <span class="ls-pill ls-pill-neutral tabular-nums">${recentTx.length} transaksi</span>
        </div>

        ${
          recentTx.length === 0
            ? `<p class="text-[13px] text-inkSecondary py-6 text-center">Belum ada transaksi tercatat pada periode ${escapeHtml(getPeriodLabel(period))}.</p>`
            : `
              <div class="divide-y divide-borderDefault mt-1">
                ${recentTx
                  .map((tx) => {
                    const summary = (tx.items || []).map((i) => `${i.qty}x ${i.name}`).join(', ');
                    const cust = !tx.isPaid && tx.customerName ? ` (${tx.customerName})` : '';
                    return `
                      <div class="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div class="flex items-start sm:items-center gap-3 min-w-0">
                          <span class="text-[12px] font-medium text-inkMuted tabular-nums shrink-0 w-11">${formatDate(tx.date, 'time')}</span>
                          <div class="min-w-0">
                            <p class="text-[13px] font-semibold text-ink truncate">${escapeHtml(summary)}${escapeHtml(cust)}</p>
                            <div class="flex flex-wrap items-center gap-1.5 mt-1">
                              <span class="${getChannelBadgeClass(tx.channel)}">${escapeHtml(getChannelLabel(tx.channel))}</span>
                              <span class="text-[11px] text-inkMuted">${escapeHtml(tx.paymentMethod || 'Tunai')}</span>
                              ${!isLocked ? `<span class="text-[11px] text-brand font-medium tabular-nums">&bull; Net ${formatRupiah(tx.netProfit)}</span>` : ''}
                            </div>
                          </div>
                        </div>
                        <div class="flex items-center justify-between sm:justify-end gap-2 pl-14 sm:pl-0 shrink-0">
                          <div class="flex items-center gap-2">
                            <span class="text-[13px] font-semibold text-ink tabular-nums">${formatRupiah(tx.totalRevenue)}</span>
                            <span class="ls-pill ${tx.isPaid ? 'ls-pill-sehat' : 'ls-pill-waspada'}">${tx.isPaid ? 'Lunas' : 'Kasbon'}</span>
                          </div>
                          <button type="button" data-open-nota="${escapeHtml(tx.id)}" class="ls-btn-secondary !min-h-[34px] px-2.5 text-[12px]" title="Buka Nota WhatsApp">
                            <i data-lucide="message-circle" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                            <span class="hidden sm:inline">Nota</span>
                          </button>
                          ${
                            !isLocked
                              ? `<button type="button" data-del-tx="${escapeHtml(tx.id)}" class="ls-btn-danger !min-h-[34px] px-2 text-[12px]" aria-label="Batalkan transaksi" title="Batalkan transaksi">
                                   <i data-lucide="trash-2" class="w-3.5 h-3.5" aria-hidden="true"></i>
                                 </button>`
                              : ''
                          }
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            `
        }
      </section>
    </div>

    <!-- Mobile Sticky Cart Bar (< 1024px) -->
    ${
      totalQty > 0
        ? `
          <div class="lg:hidden fixed ${isLocked ? 'bottom-4' : 'bottom-[70px]'} inset-x-3 z-30">
            <button
              type="button"
              id="btn-open-mobile-cart"
              class="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-brand text-white flex items-center justify-between gap-3 border border-brandHover ${bumpCart ? 'ls-cart-bump' : ''}"
            >
              <div class="flex items-center gap-2.5">
                <span class="w-7 h-7 rounded-full bg-white/20 text-[12px] font-semibold flex items-center justify-center tabular-nums ${bumpCart ? 'ls-badge-pop' : ''}">${totalQty}</span>
                <div class="text-left">
                  <p class="text-[13px] font-semibold leading-tight">Lihat Keranjang</p>
                  <p class="text-[11px] text-white/85 leading-tight">${escapeHtml(getChannelLabel(posState.channel))} &bull; ${escapeHtml(posState.paymentMethod)}</p>
                </div>
              </div>
              <span class="text-[15px] font-semibold tabular-nums">${formatRupiah(financials.totalRevenue)}</span>
            </button>
          </div>
        `
        : ''
    }
  `;

  refreshIcons();
  initSlidingPillGroup(container.querySelector('#pos-channel-pills'));
  if (!isQuickRerender) {
    applyBentoStagger(container, { selector: '.ls-bento-tile', stepMs: 40 });
  }

  const rerender = () => renderKasirPosTab(container, { period, navigate, onMutated, isLocked, isQuickRerender: true });

  // Bind cart interactions inside a root element (used for both Desktop panel & Mobile drawer)
  function bindCartControls(rootEl, { isMobileDrawer = false } = {}) {
    if (!rootEl) return;

    rootEl.querySelectorAll('[data-cart-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.cartInc;
        const found = posState.cart.find((c) => (c.key || c.menuId) === key);
        if (found) {
          found.qty += 1;
          posState.lastAddedMenuId = found.menuId;
        }
        posState.shouldBumpCart = true;
        if (isMobileDrawer) {
          renderMobileDrawer();
        }
        rerender();
      });
    });

    rootEl.querySelectorAll('[data-cart-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.cartDec;
        const idx = posState.cart.findIndex((c) => (c.key || c.menuId) === key);
        if (idx >= 0) {
          posState.cart[idx].qty -= 1;
          if (posState.cart[idx].qty <= 0) posState.cart.splice(idx, 1);
        }
        if (isMobileDrawer) {
          if (posState.cart.length === 0) {
            posState.mobileCartOpen = false;
            closePosModal('pos-mobile-cart-modal');
          } else {
            renderMobileDrawer();
          }
        }
        rerender();
      });
    });

    rootEl.querySelectorAll('[data-pay-method]').forEach((btn) => {
      btn.addEventListener('click', () => {
        posState.paymentMethod = btn.dataset.payMethod;
        if (isMobileDrawer) renderMobileDrawer();
        rerender();
      });
    });

    rootEl.querySelector('[data-cash-input]')?.addEventListener('input', (e) => {
      posState.cashReceived = e.target.value;
      // Update change hint in-place without losing focus
      const parent = e.target.parentElement;
      const existingHint = parent?.querySelector('p');
      const val = safeNum(posState.cashReceived, 0);
      const diff = val - financials.totalRevenue;
      if (val > 0) {
        const msg = diff < 0 ? `Kurang ${formatRupiah(Math.abs(diff))}` : `Kembalian: ${formatRupiah(diff)}`;
        const cls = `text-[12px] tabular-nums ${diff < 0 ? 'text-danger font-medium' : 'text-brand font-semibold'}`;
        if (existingHint) {
          existingHint.textContent = msg;
          existingHint.className = cls;
        } else if (parent) {
          const p = document.createElement('p');
          p.className = cls;
          p.textContent = msg;
          parent.appendChild(p);
        }
      } else if (existingHint) {
        existingHint.remove();
      }
    });

    rootEl.querySelector('[data-cust-name-input]')?.addEventListener('input', (e) => {
      posState.customerName = e.target.value;
    });

    rootEl.querySelector('[data-cust-phone-input]')?.addEventListener('input', (e) => {
      posState.customerPhone = e.target.value;
    });

    rootEl.querySelector('[data-show-qris-popup]')?.addEventListener('click', () => {
      const latestResolved = resolveCartItems(menusMap);
      const latestFin = calculateOrderFinancials(latestResolved, posState.channel, settings);
      openQrisPopupModal({
        businessName: settings.businessName,
        totalAmount: latestFin.totalRevenue,
      });
    });

    rootEl.querySelector('[data-clear-cart]')?.addEventListener('click', () => {
      posState.cart = [];
      posState.cashReceived = '';
      if (isMobileDrawer) {
        posState.mobileCartOpen = false;
        closePosModal('pos-mobile-cart-modal');
      }
      rerender();
    });

    rootEl.querySelector('[data-submit-pos]')?.addEventListener('click', async () => {
      const currentResolved = resolveCartItems(menusMap);
      if (currentResolved.length === 0) {
        showToast('Keranjang masih kosong.', 'warning');
        return;
      }
      if (posState.paymentMethod === 'Kasbon' && !posState.customerName.trim()) {
        showToast('Masukkan nama pelanggan untuk transaksi Kasbon.', 'warning');
        rootEl.querySelector('[data-cust-name-input]')?.focus();
        return;
      }

      try {
        const result = await saveTransactionWithStockDeduct({
          channel: posState.channel,
          cartItems: currentResolved,
          paymentMethod: posState.paymentMethod,
          customerName: posState.customerName,
          customerPhone: posState.customerPhone,
          cashReceived: safeNum(posState.cashReceived, 0),
        });

        // Reset cart & transient inputs
        posState.cart = [];
        posState.cashReceived = '';
        posState.customerName = '';
        posState.customerPhone = '';
        posState.mobileCartOpen = false;
        closePosModal('pos-mobile-cart-modal');

        showToast(
          result.transaction.isPaid
            ? `Transaksi ${formatRupiah(result.transaction.totalRevenue)} disimpan.`
            : `Kasbon ${result.transaction.customerName} berhasil dicatat.`,
          result.transaction.isPaid ? 'success' : 'warning'
        );

        await onMutated();
        showNotaModal(result.transaction, settings, {
          title: result.transaction.isPaid ? 'Transaksi Berhasil Disimpan' : 'Kasbon Berhasil Dicatat',
          extraMeta: {
            deductedCount: result.deductedCount,
            newlyLowStock: result.newlyLowStock,
          },
          hideProfit: isLocked,
        });
      } catch (err) {
        console.error('POS save error:', err);
        showToast(err.message || 'Gagal menyimpan transaksi.', 'danger');
      }
    });
  }

  function renderMobileDrawer() {
    const latestResolved = resolveCartItems(menusMap);
    const latestFin = calculateOrderFinancials(latestResolved, posState.channel, settings);
    const modal = openPosModal(
      'pos-mobile-cart-modal',
      `
        <div class="ls-bento-tile ls-sheet-slide-up w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden">
          <div class="px-5 py-3.5 border-b border-borderDefault flex items-center justify-between gap-2">
            <div>
              <h2 class="text-[15px] font-semibold text-ink">Keranjang &amp; Pembayaran</h2>
              <p class="text-[11px] text-inkMuted">Channel: ${escapeHtml(getChannelLabel(posState.channel))}</p>
            </div>
            <button type="button" data-close-mob-cart class="w-10 h-10 rounded-[10px] text-inkMuted hover:bg-subtle flex items-center justify-center" aria-label="Tutup">
              <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
            </button>
          </div>
          <div id="mobile-cart-body" class="p-4 overflow-y-auto">
            ${renderCartPanelHtml(latestResolved, latestFin, settings, { prefix: 'mob', isLocked })}
          </div>
        </div>
      `
    );
    modal.querySelector('[data-close-mob-cart]')?.addEventListener('click', () => {
      posState.mobileCartOpen = false;
      closePosModal('pos-mobile-cart-modal');
    });
    bindCartControls(modal.querySelector('#mobile-cart-body'), { isMobileDrawer: true });
  }

  // Bind desktop cart controls
  bindCartControls(container.querySelector('#desktop-cart-panel'));

  // Mobile cart bar trigger
  container.querySelector('#btn-open-mobile-cart')?.addEventListener('click', () => {
    posState.mobileCartOpen = true;
    renderMobileDrawer();
  });

  // Channel switch
  container.querySelectorAll('[data-pos-channel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      posState.channel = btn.dataset.posChannel;
      rerender();
    });
  });

  // Search & category
  const searchEl = container.querySelector('#pos-search-input');
  searchEl?.addEventListener('input', (e) => {
    posState.search = e.target.value;
    const pos = e.target.selectionStart;
    rerender().then(() => {
      const next = container.querySelector('#pos-search-input');
      if (next) {
        next.focus();
        if (typeof pos === 'number') next.setSelectionRange(pos, pos);
      }
    });
  });

  container.querySelector('#pos-cat-filter')?.addEventListener('change', (e) => {
    posState.category = e.target.value;
    rerender();
  });

  container.querySelector('#btn-pos-go-dapur')?.addEventListener('click', () => {
    if (navigate) navigate('dapur');
  });

  const addCartItem = (menuId, variant = null) => {
    const key = variant ? `${menuId}::${variant.id}` : menuId;
    const found = posState.cart.find((c) => (c.key || c.menuId) === key);
    if (found) {
      found.qty += 1;
    } else {
      posState.cart.push({
        key,
        menuId,
        variantId: variant?.id || null,
        variantName: variant?.name || '',
        extraPrice: variant ? Math.max(0, safeNum(variant.extraPrice, 0)) : 0,
        extraHpp: variant ? Math.max(0, safeNum(variant.extraHpp, 0)) : 0,
        qty: 1,
      });
    }
    posState.lastAddedMenuId = menuId;
    posState.shouldBumpCart = true;
    rerender();
  };

  // Add menu to cart (opens quick variant picker if menu has variants)
  container.querySelectorAll('[data-pos-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const menuId = btn.dataset.posAdd;
      const menu = menusMap.get(menuId);
      const variants = Array.isArray(menu?.variants) ? menu.variants.filter((v) => v?.name) : [];

      if (variants.length === 0) {
        addCartItem(menuId, null);
        return;
      }

      const basePrice = getMenuPriceForChannel(menu, posState.channel);
      const pickerModal = openPosModal(
        'pos-variant-picker-modal',
        `
          <div class="ls-bento-tile ls-sheet-slide-up w-[94vw] sm:w-full max-w-sm overflow-hidden">
            <div class="px-5 py-3.5 border-b border-borderDefault flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="text-[11px] font-semibold uppercase tracking-wide text-brand">Pilih Varian / Topping</p>
                <h3 class="text-[15px] font-semibold text-ink truncate">${escapeHtml(menu.name)}</h3>
              </div>
              <button type="button" data-close-var-picker class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle flex items-center justify-center shrink-0" aria-label="Tutup">
                <i data-lucide="x" class="w-4 h-4" aria-hidden="true"></i>
              </button>
            </div>
            <div class="p-4 space-y-2 max-h-[65vh] overflow-y-auto">
              <button
                type="button"
                data-pick-variant="base"
                class="w-full p-3 rounded-[12px] border border-borderDefault bg-surface hover:border-brand hover:bg-brandSoft/40 flex items-center justify-between gap-2 text-left transition-colors"
              >
                <span class="text-[13px] font-semibold text-ink">Standar (Tanpa Tambahan)</span>
                <span class="text-[13px] font-bold text-brand tabular-nums">${formatRupiah(basePrice)}</span>
              </button>
              ${variants
                .map(
                  (v) => `
                    <button
                      type="button"
                      data-pick-variant="${escapeHtml(v.id)}"
                      class="w-full p-3 rounded-[12px] border border-borderDefault bg-surface hover:border-brand hover:bg-brandSoft/40 flex items-center justify-between gap-2 text-left transition-colors"
                    >
                      <div class="min-w-0">
                        <p class="text-[13px] font-semibold text-ink truncate">${escapeHtml(v.name)}</p>
                        ${v.extraPrice > 0 ? `<p class="text-[11px] text-inkMuted tabular-nums">+${formatRupiah(v.extraPrice)}</p>` : ''}
                      </div>
                      <span class="text-[13px] font-bold text-brand tabular-nums shrink-0">${formatRupiah(basePrice + safeNum(v.extraPrice, 0))}</span>
                    </button>
                  `
                )
                .join('')}
            </div>
          </div>
        `
      );

      pickerModal.querySelector('[data-close-var-picker]')?.addEventListener('click', () => {
        closePosModal('pos-variant-picker-modal');
      });
      pickerModal.querySelectorAll('[data-pick-variant]').forEach((vBtn) => {
        vBtn.addEventListener('click', () => {
          const vId = vBtn.dataset.pickVariant;
          const chosen = vId === 'base' ? null : variants.find((v) => v.id === vId) || null;
          closePosModal('pos-variant-picker-modal');
          addCartItem(menuId, chosen);
        });
      });
    });
  });

  // History Nota & Delete
  container.querySelectorAll('[data-open-nota]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tx = recentTx.find((t) => t.id === btn.dataset.openNota);
      if (tx) showNotaModal(tx, settings, { title: tx.isPaid ? 'Nota Transaksi' : 'Detail Kasbon', hideProfit: isLocked });
    });
  });

  container.querySelectorAll('[data-del-tx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tx = recentTx.find((t) => t.id === btn.dataset.delTx);
      if (tx) openCancelTxModal(tx, { onDeleted: onMutated });
    });
  });

  if (window.__labasajiScrollTarget === 'pos-riwayat-section') {
    window.__labasajiScrollTarget = null;
    const riwayatEl = container.querySelector('#pos-riwayat-section');
    if (riwayatEl) {
      window.requestAnimationFrame(() => {
        riwayatEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }
}
