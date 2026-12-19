/**
 * LabaSaji Production & Monetization Configuration
 * Edit nilai di file ini sebelum deploy produksi.
 */

export const APP_CONFIG = {
  // Tempel link checkout produk LabaSaji Pro dari dashboard Mayar.id Anda di sini:
  MAYAR_CHECKOUT_URL: 'https://mayar.id/',

  // Harga flat jujur tanpa harga coret / promo palsu
  PRICE_LABEL: 'Rp 20.000',
  MAX_DEVICES: 8,

  // Kontak bantuan owner (edit sebelum deploy; kosongkan SUPPORT_WHATSAPP jika ingin fallback ke email)
  // Format WhatsApp: 628xxxxxxxxxx (tanpa tanda + atau spasi)
  SUPPORT_WHATSAPP: '',
  SUPPORT_EMAIL: 'support@labasaji.my.id',

  LITE_LIMITS: {
    maxMenus: 3,
    maxIngredients: 15,
    maxSubRecipes: 1,
  },

  API_BASE: '/api',
  VERIFY_INTERVAL_MS: 3 * 24 * 60 * 60 * 1000, // 3 hari
};

/**
 * Build a safe support contact link (WhatsApp if configured, otherwise mailto fallback).
 */
export function getSupportContactMeta() {
  const waDigits = String(APP_CONFIG.SUPPORT_WHATSAPP || '').replace(/\D/g, '');
  const email = String(APP_CONFIG.SUPPORT_EMAIL || '').trim();
  if (waDigits.length >= 9) {
    const msg = encodeURIComponent('Halo Admin LabaSaji, saya butuh bantuan terkait aktivasi/penggunaan LabaSaji.');
    return {
      type: 'whatsapp',
      label: 'Hubungi Bantuan via WhatsApp',
      href: `https://wa.me/${waDigits}?text=${msg}`,
      display: `+${waDigits}`,
    };
  }
  return {
    type: 'email',
    label: `Hubungi Bantuan (${email || 'support@labasaji.my.id'})`,
    href: `mailto:${email || 'support@labasaji.my.id'}?subject=${encodeURIComponent('Bantuan LabaSaji')}`,
    display: email || 'support@labasaji.my.id',
  };
}
