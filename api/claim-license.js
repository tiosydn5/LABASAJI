/**
 * POST /api/claim-license
 * Auto-claims & activates a LabaSaji Pro license for a recent Mayar.id buyer
 * using `{ email, phone_last4, device_id, device_name }`.
 * Reuses the exact same 8-device registration & HMAC token signing flow as /api/activate.
 */

const {
  sanitizeText,
  maskLicenseCode,
  timingSafeCompare,
  signLicenseToken,
  checkRateLimit,
  parseJsonBody,
  sendJson,
} = require('./_lib/crypto');
const {
  supabaseRequest,
  getLicenseDevices,
  formatDevicePublic,
} = require('./_lib/supabase');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_LAST4_REGEX = /^\d{4}$/;

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, error: 'Metode tidak diizinkan.' });
  }

  const rl = checkRateLimit(req, { keyPrefix: 'claim-license', max: 12, windowMs: 60000 });
  if (!rl.allowed) {
    return sendJson(res, 429, {
      ok: false,
      error: `Terlalu banyak percobaan klaim. Silakan coba lagi dalam ${rl.retryAfterSec} detik.`,
    });
  }

  const body = parseJsonBody(req);
  if (!body) {
    return sendJson(res, 400, { ok: false, error: 'Format data tidak valid.' });
  }

  const email = sanitizeText(body.email, 120).toLowerCase();
  const phoneLast4 = sanitizeText(body.phone_last4 ?? body.phoneLast4, 16).replace(/\s+/g, '');
  const deviceId = sanitizeText(body.device_id ?? body.deviceId, 80);
  const deviceName = sanitizeText(body.device_name ?? body.deviceName, 80) || 'Perangkat Tidak Dikenal';

  if (!email || !EMAIL_REGEX.test(email)) {
    return sendJson(res, 400, {
      ok: false,
      error: 'Masukkan alamat email pembelian yang valid.',
    });
  }

  if (!PHONE_LAST4_REGEX.test(phoneLast4)) {
    return sendJson(res, 400, {
      ok: false,
      error: 'Masukkan tepat 4 digit angka terakhir nomor WhatsApp Anda.',
    });
  }

  if (!deviceId || deviceId.length < 8) {
    return sendJson(res, 400, { ok: false, error: 'ID perangkat tidak valid.' });
  }

  const notFoundMsg =
    'Pembayaran belum ditemukan. Jika Anda baru saja menyelesaikan pembayaran, tunggu 5–10 detik lalu klik Coba Lagi, atau pastikan email & 4 digit terakhir WA sesuai data checkout Mayar.';

  try {
    const encodedEmail = encodeURIComponent(email);
    const rows = await supabaseRequest('licenses', {
      method: 'GET',
      query: `buyer_email=ilike.${encodedEmail}&status=eq.active&select=*&order=created_at.desc&limit=10`,
    });

    const candidates = Array.isArray(rows) ? rows : [];
    const nowMs = Date.now();

    const matched = candidates.find((lic) => {
      if (lic.status !== 'active') return false;
      if (lic.expires_at && new Date(lic.expires_at).getTime() < nowMs) return false;
      const storedEmail = sanitizeText(lic.buyer_email, 120).toLowerCase();
      const storedLast4 = sanitizeText(lic.buyer_phone_last4, 16).replace(/\D/g, '').slice(-4);
      if (storedEmail !== email || !storedLast4) return false;
      return timingSafeCompare(storedLast4, phoneLast4);
    });

    if (!matched) {
      return sendJson(res, 404, {
        ok: false,
        error: notFoundMsg,
      });
    }

    const maxDevices = Number(matched.max_devices) || 8;
    const devices = await getLicenseDevices(matched.id);
    const existingDevice = devices.find((d) => d.device_id === deviceId);
    const nowIso = new Date().toISOString();

    if (existingDevice) {
      await supabaseRequest('license_devices', {
        method: 'PATCH',
        query: `id=eq.${encodeURIComponent(existingDevice.id)}`,
        body: {
          device_name: deviceName,
          last_seen_at: nowIso,
        },
      });
    } else if (devices.length >= maxDevices) {
      return sendJson(res, 403, {
        ok: false,
        errorCode: 'MAX_DEVICES_REACHED',
        error: `Lisensi Anda sudah mencapai batas maksimal perangkat (${devices.length}/${maxDevices}). Cabut salah satu perangkat lama untuk masuk di perangkat ini.`,
        maxDevices,
        devices: devices.map(formatDevicePublic),
      });
    } else {
      await supabaseRequest('license_devices', {
        method: 'POST',
        body: {
          license_id: matched.id,
          device_id: deviceId,
          device_name: deviceName,
          last_seen_at: nowIso,
        },
        prefer: 'return=representation',
      });
    }

    const updatedDevices = await getLicenseDevices(matched.id);
    const tokenPayload = {
      code: matched.code,
      deviceId,
      plan: matched.plan || 'lifetime',
      maxDevices,
      expiresAt: matched.expires_at || null,
      issuedAt: nowIso,
    };
    const token = signLicenseToken(tokenPayload);

    return sendJson(res, 200, {
      ok: true,
      token,
      license_key: matched.code,
      activationCode: matched.code,
      license: {
        codeMasked: maskLicenseCode(matched.code),
        plan: tokenPayload.plan,
        maxDevices,
        expiresAt: tokenPayload.expiresAt,
      },
      devices: updatedDevices.map(formatDevicePublic),
    });
  } catch (err) {
    console.error('[api/claim-license] error:', err.message);
    return sendJson(res, 500, {
      ok: false,
      error: 'Terjadi gangguan pada server lisensi. Silakan coba beberapa saat lagi.',
    });
  }
};
