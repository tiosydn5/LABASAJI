/**
 * POST /api/activate
 * Activates a LabaSaji Pro license code on a device (up to max_devices, default 8).
 */

const {
  sanitizeText,
  normalizeLicenseCode,
  isValidLicenseCode,
  maskLicenseCode,
  signLicenseToken,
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

  const rl = checkRateLimit(req, { keyPrefix: 'activate', max: 20, windowMs: 60000 });
  if (!rl.allowed) {
    return sendJson(res, 429, {
      ok: false,
      error: `Terlalu banyak percobaan aktivasi. Silakan coba lagi dalam ${rl.retryAfterSec} detik.`,
    });
  }

  const body = parseJsonBody(req);
  if (!body) {
    return sendJson(res, 400, { ok: false, error: 'Format data tidak valid.' });
  }

  const code = normalizeLicenseCode(body.code);
  const deviceId = sanitizeText(body.deviceId, 80);
  const deviceName = sanitizeText(body.deviceName, 80) || 'Perangkat Tidak Dikenal';

  if (!isValidLicenseCode(code)) {
    return sendJson(res, 400, {
      ok: false,
      error: 'Format kode lisensi tidak valid. Gunakan format LSJ-XXXX-XXXX.',
    });
  }

  if (!deviceId || deviceId.length < 8) {
    return sendJson(res, 400, { ok: false, error: 'ID perangkat tidak valid.' });
  }

  try {
    const license = await findLicenseByCode(code);
    if (!license) {
      return sendJson(res, 404, {
        ok: false,
        error: 'Kode lisensi tidak ditemukan. Periksa kembali penulisan kode Anda.',
      });
    }

    if (license.status !== 'active') {
      return sendJson(res, 403, {
        ok: false,
        error: 'Kode lisensi ini sudah dinonaktifkan (revoked). Hubungi admin jika ini kesalahan.',
      });
    }

    if (license.expires_at && new Date(license.expires_at).getTime() < Date.now()) {
      return sendJson(res, 403, {
        ok: false,
        error: 'Masa berlaku kode lisensi ini telah habis.',
      });
    }

    const maxDevices = Number(license.max_devices) || 8;
    const devices = await getLicenseDevices(license.id);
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
        error: `Kode lisensi sudah mencapai batas maksimal perangkat (${devices.length}/${maxDevices}). Cabut perangkat lama di menu Pengaturan untuk masuk di perangkat ini.`,
        maxDevices,
        devices: devices.map(formatDevicePublic),
      });
    } else {
      await supabaseRequest('license_devices', {
        method: 'POST',
        body: {
          license_id: license.id,
          device_id: deviceId,
          device_name: deviceName,
          last_seen_at: nowIso,
        },
        prefer: 'return=representation',
      });
    }

    const updatedDevices = await getLicenseDevices(license.id);
    const tokenPayload = {
      code: license.code,
      deviceId,
      plan: license.plan || 'lifetime',
      maxDevices,
      expiresAt: license.expires_at || null,
      issuedAt: nowIso,
    };
    const token = signLicenseToken(tokenPayload);

    return sendJson(res, 200, {
      ok: true,
      token,
      license: {
        codeMasked: maskLicenseCode(license.code),
        plan: tokenPayload.plan,
        maxDevices,
        expiresAt: tokenPayload.expiresAt,
      },
      devices: updatedDevices.map(formatDevicePublic),
    });
  } catch (err) {
    console.error('[api/activate] error:', err.message);
    return sendJson(res, 500, {
      ok: false,
      error: 'Terjadi gangguan pada server lisensi. Silakan coba beberapa saat lagi.',
    });
  }
};
