/**
 * POST /api/revoke-device
 * Removes 1 device record from `license_devices` so a slot frees up when user switches phones.
 * Accepts either a valid HMAC `token` OR an active license `code`.
 */

const {
  sanitizeText,
  normalizeLicenseCode,
  isValidLicenseCode,
  verifyLicenseToken,
  checkRateLimit,
  parseJsonBody,
  sendJson,
} = require('./_lib/crypto');
const {
  supabaseRequest,
  findLicenseByCode,
  getLicenseDevices,
  formatDevicePublic,
} = require('./_lib/supabase');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, error: 'Metode tidak diizinkan.' });
  }

  const rl = checkRateLimit(req, { keyPrefix: 'revoke', max: 20, windowMs: 60000 });
  if (!rl.allowed) {
    return sendJson(res, 429, {
      ok: false,
      error: `Terlalu banyak permintaan. Coba lagi dalam ${rl.retryAfterSec} detik.`,
    });
  }

  const body = parseJsonBody(req);
  if (!body) {
    return sendJson(res, 400, { ok: false, error: 'Format data tidak valid.' });
  }

  const targetDeviceRecordId = sanitizeText(body.targetDeviceRecordId, 64);
  const currentDeviceId = sanitizeText(body.currentDeviceId, 80);
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const rawCode = normalizeLicenseCode(body.code);
  const email = sanitizeText(body.email, 120).toLowerCase();
  const buyerName = sanitizeText(body.buyerName, 100).toLowerCase();
  const phoneLast4 = sanitizeText(body.phone_last4 ?? body.phoneLast4, 16).replace(/\s+/g, '');

  if (!UUID_REGEX.test(targetDeviceRecordId)) {
    return sendJson(res, 400, { ok: false, error: 'ID perangkat target tidak valid.' });
  }

  try {
    let license = null;

    if (token) {
      const check = verifyLicenseToken(token);
      if (!check.valid) {
        return sendJson(res, 403, { ok: false, error: 'Sesi lisensi tidak valid.' });
      }
      license = await findLicenseByCode(check.payload.code);
    } else if (isValidLicenseCode(rawCode)) {
      license = await findLicenseByCode(rawCode);
    } else if (email && /^\d{4}$/.test(phoneLast4)) {
      const rows = await supabaseRequest('licenses', {
        method: 'GET',
        query: `buyer_email=ilike.${encodeURIComponent(email)}&status=eq.active&select=*&order=created_at.desc&limit=10`,
      });
      license = (Array.isArray(rows) ? rows : []).find((lic) => {
        const storedEmail = sanitizeText(lic.buyer_email, 120).toLowerCase();
        const storedLast4 = sanitizeText(lic.buyer_phone_last4, 16).replace(/\D/g, '').slice(-4);
        return storedEmail === email && storedLast4 === phoneLast4;
      }) || null;
    } else if (email && buyerName.length >= 2) {
      const rows = await supabaseRequest('licenses', {
        method: 'GET',
        query: `buyer_email=ilike.${encodeURIComponent(email)}&status=eq.active&select=*&order=created_at.desc&limit=10`,
      });
      license = (Array.isArray(rows) ? rows : []).find((lic) => {
        const storedEmail = sanitizeText(lic.buyer_email, 120).toLowerCase();
        const storedName = sanitizeText(lic.buyer_name, 120).toLowerCase();
        if (storedEmail !== email || !storedName) return false;
        const firstWord = buyerName.split(/\s+/)[0] || '';
        return storedName.includes(buyerName) || buyerName.includes(storedName) || (firstWord.length >= 2 && storedName.includes(firstWord));
      }) || null;
    } else {
      return sendJson(res, 400, {
        ok: false,
        error: 'Diperlukan token lisensi, kode lisensi, atau data email pembelian yang sah.',
      });
    }

    if (!license || license.status !== 'active') {
      return sendJson(res, 403, { ok: false, error: 'Lisensi tidak aktif atau tidak ditemukan.' });
    }

    const devices = await getLicenseDevices(license.id);
    const targetRow = devices.find((d) => d.id === targetDeviceRecordId);
    if (!targetRow) {
      return sendJson(res, 404, { ok: false, error: 'Perangkat tidak ditemukan pada lisensi ini.' });
    }

    await supabaseRequest('license_devices', {
      method: 'DELETE',
      query: `id=eq.${encodeURIComponent(targetRow.id)}&license_id=eq.${encodeURIComponent(license.id)}`,
    });

    const updatedDevices = await getLicenseDevices(license.id);
    const revokedSelf = Boolean(currentDeviceId && targetRow.device_id === currentDeviceId);

    return sendJson(res, 200, {
      ok: true,
      revokedSelf,
      devices: updatedDevices.map(formatDevicePublic),
    });
  } catch (err) {
    console.error('[api/revoke-device] error:', err.message);
    return sendJson(res, 500, {
      ok: false,
      error: 'Gagal mencabut perangkat. Silakan coba lagi.',
    });
  }
};
