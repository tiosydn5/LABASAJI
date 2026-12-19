/**
 * POST /api/claim-by-email
 * Allows a recent Mayar.id buyer to auto-activate LabaSaji Pro using their checkout email & name.
 * Validates exact email (case-insensitive) + first-word/substring match on buyer_name,
 * registers the device (enforcing max_devices = 8), and returns a signed HMAC token + activationCode.
 */

const {
  sanitizeText,
  maskLicenseCode,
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

function doesBuyerNameMatch(storedName, inputName) {
  const stored = sanitizeText(storedName, 120).toLowerCase();
  const input = sanitizeText(inputName, 120).toLowerCase();
  if (!stored || !input || input.length < 2) return false;

  // Match either full substring OR first word (at least 2 chars) in either direction
  if (stored.includes(input) || input.includes(stored)) return true;

  const storedFirst = stored.split(/\s+/)[0] || '';
  const inputFirst = input.split(/\s+/)[0] || '';
  if (storedFirst.length >= 2 && inputFirst.length >= 2) {
    if (storedFirst === inputFirst || stored.includes(inputFirst) || input.includes(storedFirst)) {
      return true;
    }
  }
  return false;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, error: 'Metode tidak diizinkan.' });
  }

  const rl = checkRateLimit(req, { keyPrefix: 'claim-email', max: 12, windowMs: 60000 });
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
  const buyerName = sanitizeText(body.buyerName, 100);
  const deviceId = sanitizeText(body.deviceId, 80);
  const deviceName = sanitizeText(body.deviceName, 80) || 'Perangkat Tidak Dikenal';

  if (!email || !EMAIL_REGEX.test(email)) {
    return sendJson(res, 400, {
      ok: false,
      error: 'Masukkan alamat email pembelian yang valid.',
    });
  }

  if (!buyerName || buyerName.length < 2) {
    return sendJson(res, 400, {
      ok: false,
      error: 'Masukkan nama saat checkout (minimal 2 huruf).',
    });
  }

  if (!deviceId || deviceId.length < 8) {
    return sendJson(res, 400, { ok: false, error: 'ID perangkat tidak valid.' });
  }

  const notFoundMsg =
    'Data pembelian belum ditemukan. Pastikan email & nama sesuai saat checkout Mayar, atau tunggu 1–2 menit setelah pembayaran berhasil.';

  try {
    // Query active licenses matching buyer_email (case-insensitive via ilike exact match), newest first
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
      if (storedEmail !== email) return false;
      return doesBuyerNameMatch(lic.buyer_name, buyerName);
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
    console.error('[api/claim-by-email] error:', err.message);
    return sendJson(res, 500, {
      ok: false,
      error: 'Terjadi gangguan pada server lisensi. Silakan coba beberapa saat lagi.',
    });
  }
};
