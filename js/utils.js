/**
 * LabaSaji Core Utilities
 * Formatting, XSS sanitization, date filtering, margin math, WA templates, and toasts.
 */

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/**
 * Format integer/float as Indonesian Rupiah without ",00".
 * Example: 15000 -> "Rp 15.000", -5000 -> "-Rp 5.000"
 */
export function formatRupiah(value, { compact = false } = {}) {
  const num = Math.round(Number(value) || 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';

  if (compact && abs >= 1000000) {
    const jt = (abs / 1000000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${sign}Rp ${jt} jt`;
  }

  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}Rp ${formatted}`;
}

/**
 * Format unit cost with up to 2 decimals only when needed (e.g. Rp 50 or Rp 37,89).
 */
export function formatUnitCost(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num === 0) return 'Rp 0';
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 100 || Number.isInteger(abs)) {
    const rounded = Math.round(abs);
    return `${sign}Rp ${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
  }
  const fixed = (Math.round(abs * 100) / 100).toString();
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decPart ? `${sign}Rp ${formattedInt},${decPart}` : `${sign}Rp ${formattedInt}`;
}

/**
 * Format plain quantity numbers with Indonesian thousand separator (e.g. 1.250 or 800,5).
 */
export function formatNumber(value, maxDecimals = 2) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(num * factor) / factor;
  const [intPart, decPart] = String(rounded).split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decPart ? `${formattedInt},${decPart}` : formattedInt;
}

/**
 * Format percentage cleanly.
 */
export function formatPercent(value, { showSign = false, decimals = 0 } = {}) {
  const num = Number(value) || 0;
  const rounded = decimals > 0 ? Number(num.toFixed(decimals)) : Math.round(num);
  const prefix = showSign && rounded > 0 ? '+' : '';
  return `${prefix}${rounded}%`;
}

/**
 * Escape HTML special characters to prevent XSS on all user-generated strings.
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generate a collision-resistant local ID.
 */
export function generateId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

/**
 * Format ISO date string into readable Indonesian formats.
 */
export function formatDate(isoString, mode = 'short') {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '-';

  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  const day = d.getDate();
  const month = MONTHS_ID[d.getMonth()];
  const year = d.getFullYear();

  if (mode === 'time') return `${hours}:${mins}`;
  if (mode === 'short') return `${day} ${month}`;
  if (mode === 'date') return `${day} ${month} ${year}`;
  return `${day} ${month} ${year}, ${hours}:${mins}`;
}

/**
 * Check if an ISO date falls within the selected reporting period.
 */
export function isWithinPeriod(isoString, period = 'today') {
  if (!isoString) return false;
  const target = new Date(isoString);
  if (Number.isNaN(target.getTime())) return false;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (period === 'today') {
    return target >= startOfToday;
  }

  if (period === 'week') {
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfWeek.getDate() - 6);
    return target >= startOfWeek;
  }

  if (period === 'month') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    return target >= startOfMonth;
  }

  return true;
}

export function getPeriodLabel(period = 'today') {
  if (period === 'week') return 'Minggu Ini';
  if (period === 'month') return 'Bulan Ini';
  return 'Hari Ini';
}

export function getChannelConfig(settings, channelKey) {
  const channels = settings?.channels || [];
  const found = channels.find((c) => c.key === channelKey);
  if (found) return found;

  const fallback = {
    offline: { key: 'offline', label: 'Offline', commissionPercent: 0, fixedFee: 0 },
    gofood: { key: 'gofood', label: 'GoFood', commissionPercent: 20, fixedFee: 1000 },
    grabfood: { key: 'grabfood', label: 'GrabFood', commissionPercent: 20, fixedFee: 0 },
    shopeefood: { key: 'shopeefood', label: 'ShopeeFood', commissionPercent: 20, fixedFee: 0 },
  };
  return fallback[channelKey] || fallback.offline;
}

export function getChannelLabel(channelKey) {
  const map = {
    offline: 'Offline',
    gofood: 'GoFood',
    grabfood: 'GrabFood',
    shopeefood: 'ShopeeFood',
  };
  return map[channelKey] || channelKey || 'Offline';
}

export function getChannelBadgeClass(channelKey) {
  if (channelKey === 'offline') return 'ls-pill ls-pill-neutral';
  return 'ls-pill ls-pill-info';
}

/**
 * Determine margin health status:
 * Sehat >= 35%, Waspada 20-34.99%, Boncos < 20%
 */
export function getMarginStatus(marginPercent) {
  if (marginPercent >= 35) return 'sehat';
  if (marginPercent >= 20) return 'waspada';
  return 'boncos';
}

export function getMarginBadgeMeta(status) {
  if (status === 'sehat') {
    return { label: 'Sehat', pillClass: 'ls-pill ls-pill-sehat' };
  }
  if (status === 'waspada') {
    return { label: 'Waspada', pillClass: 'ls-pill ls-pill-waspada' };
  }
  return { label: 'Boncos', pillClass: 'ls-pill ls-pill-boncos' };
}

/**
 * Calculate real net profit & margin for a menu on a specific sales channel.
 */
export function calculateMenuMargin(menu, channelKey, settings) {
  const hpp = Math.max(0, Number(menu?.hpp) || 0);
  const price = Math.max(0, Number(menu?.prices?.[channelKey]) || 0);
  const channel = getChannelConfig(settings, channelKey);
  const commPct = Math.min(95, Math.max(0, Number(channel.commissionPercent) || 0));
  const commissionFee = price * (commPct / 100);
  const fixedFee = price > 0 ? Math.max(0, Number(channel.fixedFee) || 0) : 0;
  const channelFee = Math.round(commissionFee + fixedFee);
  const netRevenue = Math.max(0, price - channelFee);
  const netProfit = netRevenue - hpp;
  const marginPercent = price > 0 ? (netProfit / price) * 100 : 0;
  const status = getMarginStatus(marginPercent);

  return {
    price,
    hpp,
    channelFee,
    netRevenue,
    netProfit,
    marginPercent,
    status,
  };
}

/**
 * Build a clean WhatsApp receipt text for a paid transaction.
 */
export function buildWhatsAppNotaText(tx, settings) {
  const business = settings?.businessName || 'LabaSaji';
  const itemsText = (tx.items || [])
    .map((item) => `- ${item.name} x${item.qty}: ${formatRupiah(item.price * item.qty)}`)
    .join('\n');

  return [
    `*Nota ${business}*`,
    `Tanggal: ${formatDate(tx.date, 'full')}`,
    `Channel: ${getChannelLabel(tx.channel)}`,
    '',
    itemsText,
    '',
    `*Total: ${formatRupiah(tx.totalRevenue)}*`,
    `Status: ${tx.isPaid ? 'Lunas' : 'Kasbon'} (${tx.paymentMethod || 'Tunai'})`,
    '',
    'Terima kasih sudah berbelanja.',
  ].join('\n');
}

/**
 * Build a polite WhatsApp reminder text for an unpaid Kasbon.
 */
export function buildWhatsAppTagihText(tx, settings) {
  const business = settings?.businessName || 'LabaSaji';
  const name = tx.customerName || 'Kak';
  const itemSummary = (tx.items || []).map((i) => `${i.name} (${i.qty})`).join(', ');

  return [
    `Halo ${name},`,
    `Izin mengingatkan catatan kasbon di *${business}* pada ${formatDate(tx.date, 'short')}:`,
    `Pesanan: ${itemSummary}`,
    `Total: *${formatRupiah(tx.totalRevenue)}*`,
    '',
    'Terima kasih banyak atas kerja samanya.',
  ].join('\n');
}

/**
 * Normalize Indonesian phone number to wa.me international format (628...).
 * Examples: "0812-3456-7890" -> "6281234567890", "+62 812..." -> "62812..."
 */
export function normalizeIndonesianPhone(phone) {
  if (!phone) return '';
  let digits = String(phone).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8')) {
    digits = `62${digits}`;
  }
  return digits;
}

/**
 * Build a safe wa.me link with normalized phone and URL-encoded message.
 */
export function buildWhatsAppUrl(phone, text) {
  const normalized = normalizeIndonesianPhone(phone);
  const encoded = encodeURIComponent(text || '');
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Build a clean WhatsApp shopping/restock list text.
 */
export function buildWhatsAppShoppingListText(items, totalEstimate, settings) {
  const business = settings?.businessName || 'LabaSaji';
  const today = formatDate(new Date().toISOString(), 'date');
  const lines = (items || []).map((item, idx) => {
    const qtyText = `${formatNumber(item.totalPurchaseQty)} ${item.purchaseUnit}`;
    return `${idx + 1}. ${item.name} — ${qtyText} (${item.packs} paket) ≈ ${formatRupiah(item.subtotal)}`;
  });

  return [
    `*Daftar Belanja ${business}*`,
    `Tanggal: ${today}`,
    '',
    ...lines,
    '',
    `*Estimasi Total: ${formatRupiah(totalEstimate)}*`,
  ].join('\n');
}

/**
 * Copy text to clipboard with fallback.
 */
export async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  return ok;
}

/**
 * Display a crisp non-intrusive toast notification.
 */
export function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const styleMap = {
    success: 'bg-surface border-borderDefault text-ink',
    warning: 'bg-warnSoft border-[#FDE68A] text-warn',
    danger: 'bg-dangerSoft border-[#FECDD3] text-danger',
    info: 'bg-infoSoft border-[#BFDBFE] text-info',
  };

  const dotMap = {
    success: 'bg-brand',
    warning: 'bg-warn',
    danger: 'bg-danger',
    info: 'bg-info',
  };

  const toast = document.createElement('div');
  toast.className = `ls-toast pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-[12px] border text-[13px] font-medium ${styleMap[type] || styleMap.success}`;
  toast.innerHTML = `
    <span class="w-2 h-2 rounded-full shrink-0 ${dotMap[type] || dotMap.success}" aria-hidden="true"></span>
    <span>${escapeHtml(message)}</span>
  `;

  container.appendChild(toast);

  window.setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 180ms ease';
    window.setTimeout(() => toast.remove(), 200);
  }, 3000);
}

/**
 * Re-render Lucide icons safely after DOM updates.
 */
export function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

/**
 * Shared crisp flat-vector culinary thumbnail SVG for menus across Dashboard, Dapur, Kasir & Simulasi.
 * Zero emoji, zero external CDN assets.
 */
export function buildMenuThumbnailSvg(menu, { sizeClass = 'w-9 h-9' } = {}) {
  if (typeof menu?.photoDataUrl === 'string' && menu.photoDataUrl.startsWith('data:image/')) {
    return `<img src="${escapeHtml(menu.photoDataUrl)}" alt="${escapeHtml(menu?.name || 'Menu')}" class="${sizeClass} rounded-[10px] object-cover border border-borderDefault bg-surface shrink-0 block" loading="lazy" />`;
  }
  const name = `${menu?.name || ''} ${menu?.category || ''}`.toLowerCase();

  // Matcha / Tea / Es Teh
  if (name.includes('matcha') || name.includes('greentea') || name.includes('green tea') || name.includes('teh') || name.includes('tea')) {
    return `
      <svg viewBox="0 0 36 36" class="${sizeClass} shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="10" fill="#ECFDF5" />
        <path d="M11 11 h14 l-1.5 16 a3 3 0 0 1 -3 2.5 h-5 a3 3 0 0 1 -3 -2.5 z" fill="#FFFFFF" stroke="#059669" stroke-width="1.3" />
        <path d="M12.2 16 h11.6 l-1 10.5 a2 2 0 0 1 -2 1.8 h-5.6 a2 2 0 0 1 -2 -1.8 z" fill="#34D399" />
        <rect x="10" y="9" width="16" height="3" rx="1.5" fill="#047857" />
        <line x1="20" y1="5" x2="18.5" y2="11" stroke="#047857" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    `;
  }

  // Bakery / Croissant / Roti / Kue / Donat / Brownies
  if (
    name.includes('croissant') ||
    name.includes('roti') ||
    name.includes('bakery') ||
    name.includes('cake') ||
    name.includes('kue') ||
    name.includes('pastry') ||
    name.includes('cookies') ||
    name.includes('donat') ||
    name.includes('brownies') ||
    name.includes('muffin')
  ) {
    return `
      <svg viewBox="0 0 36 36" class="${sizeClass} shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="10" fill="#FFFBEB" />
        <path d="M8 22 C8 14, 15 11, 18 11 C21 11, 28 14, 28 22 C28 24.5, 25.5 25.5, 23 24.5 C21 23.5, 19.5 23, 18 23 C16.5 23, 15 23.5, 13 24.5 C10.5 25.5, 8 24.5, 8 22 Z" fill="#F59E0B" stroke="#B45309" stroke-width="1.2" />
        <path d="M14 12.5 C13.5 16, 13.5 19.5, 14.5 23" fill="none" stroke="#B45309" stroke-width="1.2" stroke-linecap="round" opacity="0.7" />
        <path d="M22 12.5 C22.5 16, 22.5 19.5, 21.5 23" fill="none" stroke="#B45309" stroke-width="1.2" stroke-linecap="round" opacity="0.7" />
      </svg>
    `;
  }

  // Rice Bowl / Ayam / Geprek / Nasi / Mie / Soto / Bakso / Makanan Utama
  if (
    name.includes('bowl') ||
    name.includes('nasi') ||
    name.includes('ayam') ||
    name.includes('geprek') ||
    name.includes('sambal') ||
    name.includes('beef') ||
    name.includes('sapi') ||
    name.includes('mie') ||
    name.includes('soto') ||
    name.includes('bakso') ||
    name.includes('sate') ||
    name.includes('makanan')
  ) {
    return `
      <svg viewBox="0 0 36 36" class="${sizeClass} shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="10" fill="#FFF7ED" />
        <path d="M8 18 h20 a10 10 0 0 1 -20 0 z" fill="#EA580C" />
        <ellipse cx="18" cy="18" rx="10" ry="3.2" fill="#FED7AA" stroke="#C2410C" stroke-width="1.1" />
        <circle cx="15" cy="17" r="2.2" fill="#F59E0B" />
        <circle cx="20.5" cy="17.2" r="2" fill="#10B981" />
        <rect x="13" y="27" width="10" height="2.2" rx="1.1" fill="#9A3412" />
      </svg>
    `;
  }

  // Coffee / Kopi / Espresso / Latte / Americano
  if (
    name.includes('kopi') ||
    name.includes('coffee') ||
    name.includes('espresso') ||
    name.includes('latte') ||
    name.includes('americano') ||
    name.includes('cappuccino') ||
    name.includes('aren') ||
    name.includes('oat') ||
    name.includes('mocha')
  ) {
    return `
      <svg viewBox="0 0 36 36" class="${sizeClass} shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="10" fill="#F5F3EF" />
        <path d="M11 12 h14 l-1.5 15 a3 3 0 0 1 -3 2.5 h-5 a3 3 0 0 1 -3 -2.5 z" fill="#FFFFFF" stroke="#78716C" stroke-width="1.2" />
        <path d="M12.2 17.5 h11.6 l-1 9 a2 2 0 0 1 -2 1.8 h-5.6 a2 2 0 0 1 -2 -1.8 z" fill="#92400E" opacity="0.88" />
        <path d="M12 15 h12 v3 h-12 z" fill="#FDE68A" opacity="0.85" />
        <rect x="10" y="9.5" width="16" height="3" rx="1.5" fill="#44403C" />
      </svg>
    `;
  }

  // Chocolate / Boba / Jus / Minuman
  if (
    name.includes('cokelat') ||
    name.includes('choco') ||
    name.includes('boba') ||
    name.includes('jus') ||
    name.includes('juice') ||
    name.includes('minuman') ||
    name.includes('drink') ||
    name.includes('es ')
  ) {
    return `
      <svg viewBox="0 0 36 36" class="${sizeClass} shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="10" fill="#EFF6FF" />
        <path d="M11 11 h14 l-1.5 16 a3 3 0 0 1 -3 2.5 h-5 a3 3 0 0 1 -3 -2.5 z" fill="#FFFFFF" stroke="#2563EB" stroke-width="1.2" />
        <path d="M12.2 16.5 h11.6 l-1 10 a2 2 0 0 1 -2 1.8 h-5.6 a2 2 0 0 1 -2 -1.8 z" fill="#60A5FA" opacity="0.88" />
        <line x1="20.5" y1="5.5" x2="18.5" y2="12" stroke="#2563EB" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    `;
  }

  // Snack / Cemilan / Dimsum / Kentang
  if (name.includes('snack') || name.includes('cemilan') || name.includes('kentang') || name.includes('fries') || name.includes('dimsum') || name.includes('pisang')) {
    return `
      <svg viewBox="0 0 36 36" class="${sizeClass} shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="10" fill="#FEFCE8" />
        <rect x="10" y="16" width="16" height="12" rx="3" fill="#CA8A04" />
        <rect x="12" y="10" width="3" height="8" rx="1.2" fill="#FACC15" />
        <rect x="16.5" y="8.5" width="3" height="9.5" rx="1.2" fill="#FDE047" />
        <rect x="21" y="10.5" width="3" height="7.5" rx="1.2" fill="#FACC15" />
      </svg>
    `;
  }

  // Default Culinary Dish
  return `
    <svg viewBox="0 0 36 36" class="${sizeClass} shrink-0" aria-hidden="true">
      <rect x="0" y="0" width="36" height="36" rx="10" fill="#ECFDF5" />
      <circle cx="18" cy="19" r="9.5" fill="#FFFFFF" stroke="#047857" stroke-width="1.4" />
      <circle cx="18" cy="19" r="5.5" fill="#D1FAE5" />
      <path d="M18 8 v2.5" stroke="#047857" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  `;
}

