/**
 * POST /api/verify
 * Silently re-verifies a stored HMAC license token against Supabase,
 * updates last_seen_at, and returns a refreshed token + active device list.
 */

const {
  sanitizeText,
  maskLicenseCode,
  signLicenseToken,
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

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, error: 'Metode tidak diizinkan.' });
  }

  const rl = checkRateLimit(req, { keyPrefix: 'verify', max: 40, windowMs: 60000 });
  if (!rl.allowed) {
    return sendJson(res, 429, { ok: false, error: 'Terlalu banyak permintaan verifikasi.' });
  }

  const body = parseJsonBody(req);
  if (!body) {
    return sendJson(res, 400, { ok: false, error: 'Format data tidak valid.' });
  }

  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const deviceId = sanitizeText(body.deviceId, 80);

  if (!token || !deviceId) {
    return sendJson(res, 400, { ok: false, error: 'Token atau ID perangkat tidak lengkap.' });
  }

  try {
    const check = verifyLicenseToken(token);
    if (!check.valid || check.payload.deviceId !== deviceId) {
      return sendJson(res, 403, {
        ok: false,
        revoked: true,
        reason: 'invalid_token',
        error: 'Token lisensi tidak valid untuk perangkat ini.',
      });
    }

    const license = await findLicenseByCode(check.payload.code);
    if (!license || license.status !== 'active') {
      return sendJson(res, 403, {
        ok: false,
        revoked: true,
        reason: 'revoked',
        error: 'Lisensi Anda sudah dinonaktifkan.',
      });
    }

    if (license.expires_at && new Date(license.expires_at).getTime() < Date.now()) {
      return sendJson(res, 403, {
        ok: false,
        revoked: true,
        reason: 'expired',
        error: 'Masa berlaku lisensi Anda telah berakhir.',
      });
    }

    const devices = await getLicenseDevices(license.id);
    const currentDevice = devices.find((d) => d.device_id === deviceId);
    if (!currentDevice) {
      return sendJson(res, 403, {
        ok: false,
        revoked: true,
        reason: 'device_removed',
        error: 'Perangkat ini telah dicabut dari lisensi Anda.',
      });
    }

    const nowIso = new Date().toISOString();
    await supabaseRequest('license_devices', {
      method: 'PATCH',
      query: `id=eq.${encodeURIComponent(currentDevice.id)}`,
      body: { last_seen_at: nowIso },
    });

    const maxDevices = Number(license.max_devices) || 8;
    const freshPayload = {
      code: license.code,
      deviceId,
      plan: license.plan || 'lifetime',
      maxDevices,
      expiresAt: license.expires_at || null,
      issuedAt: nowIso,
    };
    const freshToken = signLicenseToken(freshPayload);
    const updatedDevices = await getLicenseDevices(license.id);

    return sendJson(res, 200, {
      ok: true,
      token: freshToken,
      license: {
        codeMasked: maskLicenseCode(license.code),
        plan: freshPayload.plan,
        maxDevices,
        expiresAt: freshPayload.expiresAt,
      },
      devices: updatedDevices.map(formatDevicePublic),
    });
  } catch (err) {
    console.error('[api/verify] error:', err.message);
    return sendJson(res, 500, {
      ok: false,
      error: 'Gagal memverifikasi lisensi saat ini.',
    });
  }
};
