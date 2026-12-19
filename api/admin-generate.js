/**
 * POST /api/admin-generate
 * Protected by timing-safe x-admin-secret header matching ADMIN_API_SECRET.
 * Generates 1..100 unique LSJ-XXXX-XXXX license codes ready for Mayar.id distribution.
 */

const {
  sanitizeText,
  generateLicenseCode,
  timingSafeCompare,
  checkRateLimit,
  parseJsonBody,
  sendJson,
} = require('./_lib/crypto');
const { supabaseRequest } = require('./_lib/supabase');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, error: 'Metode tidak diizinkan.' });
  }

  const rl = checkRateLimit(req, { keyPrefix: 'admin-gen', max: 15, windowMs: 60000 });
  if (!rl.allowed) {
    return sendJson(res, 429, { ok: false, error: 'Rate limit tercapai.' });
  }

  const expectedSecret = process.env.ADMIN_API_SECRET || '';
  const providedSecret = String(req.headers?.['x-admin-secret'] || '');
  if (!expectedSecret || !timingSafeCompare(providedSecret, expectedSecret)) {
    return sendJson(res, 401, { ok: false, error: 'Akses ditolak.' });
  }

  const body = parseJsonBody(req);
  if (!body) {
    return sendJson(res, 400, { ok: false, error: 'Format JSON tidak valid.' });
  }

  const rawCount = Number(body.count ?? 1);
  const count = Number.isFinite(rawCount) ? Math.min(100, Math.max(1, Math.floor(rawCount))) : 1;
  const rawMax = Number(body.maxDevices ?? 8);
  const maxDevices = Number.isFinite(rawMax) ? Math.min(50, Math.max(1, Math.floor(rawMax))) : 8;
  const plan = sanitizeText(body.plan, 32) || 'lifetime';
  const note = sanitizeText(body.note, 120) || null;

  try {
    const generatedCodes = new Set();
    while (generatedCodes.size < count) {
      generatedCodes.add(generateLicenseCode());
    }

    const rows = Array.from(generatedCodes).map((code) => ({
      code,
      plan,
      max_devices: maxDevices,
      status: 'active',
      buyer_name: note,
    }));

    const inserted = await supabaseRequest('licenses', {
      method: 'POST',
      body: rows,
      prefer: 'return=representation',
    });

    const codes = (Array.isArray(inserted) ? inserted : rows).map((r) => r.code);

    return sendJson(res, 200, {
      ok: true,
      count: codes.length,
      plan,
      maxDevices,
      codes,
      plainList: codes.join('\n'),
    });
  } catch (err) {
    console.error('[api/admin-generate] error:', err.message);
    return sendJson(res, 500, {
      ok: false,
      error: 'Gagal menghasilkan kode lisensi.',
    });
  }
};
