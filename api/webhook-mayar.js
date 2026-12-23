/**
 * POST /api/webhook-mayar
 * Receives Mayar.id payment webhooks and idempotently issues 1 Lifetime license (8 devices)
 * keyed by `mayar_tx_id` so duplicate webhook retries never create duplicate licenses.
 */

const {
  sanitizeText,
  generateLicenseCode,
  timingSafeCompare,
  parseJsonBody,
  sendJson,
} = require('./_lib/crypto');
const { supabaseRequest, findLicenseByMayarTxId } = require('./_lib/supabase');

function isPaidEvent(payload) {
  const eventName = String(payload?.event || payload?.type || '').toLowerCase();
  const status = String(payload?.data?.status || payload?.status || '').toLowerCase();
  return (
    eventName === 'payment.received' ||
    eventName === 'payment.success' ||
    status === 'paid' ||
    status === 'success' ||
    status === 'settled'
  );
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, error: 'Metode tidak diizinkan.' });
  }

  // Optional webhook token verification via MAYAR_WEBHOOK_TOKEN
  const expectedToken = process.env.MAYAR_WEBHOOK_TOKEN || '';
  if (expectedToken) {
    const provided =
      String(req.headers?.['x-callback-token'] || '') ||
      String(req.headers?.['x-mayar-token'] || '') ||
      String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '') ||
      String(req.query?.token || '');

    if (!timingSafeCompare(provided, expectedToken)) {
      return sendJson(res, 401, { ok: false, error: 'Token webhook tidak valid.' });
    }
  }

  const body = parseJsonBody(req);
  if (!body) {
    return sendJson(res, 400, { ok: false, error: 'Payload webhook tidak valid.' });
  }

  // Acknowledge non-paid events gracefully so Mayar does not retry endlessly
  if (!isPaidEvent(body)) {
    return sendJson(res, 200, { ok: true, ignored: true, message: 'Event bukan pembayaran lunas.' });
  }

  const data = body.data && typeof body.data === 'object' ? body.data : body;
  const mayarTxId = sanitizeText(data.id || data.transactionId || data.transaction_id || body.id, 100);
  const rawBuyerName =
    data.customerName ||
    data.customer_name ||
    data.customer?.name ||
    data.buyerName ||
    data.name ||
    body.customerName ||
    body.customer?.name ||
    '';
  const rawBuyerEmail =
    data.customerEmail ||
    data.customer_email ||
    data.customer?.email ||
    data.buyerEmail ||
    data.email ||
    body.customerEmail ||
    body.customer?.email ||
    '';
  const rawBuyerPhone =
    data.customerMobile ||
    data.customer_mobile ||
    data.customerPhone ||
    data.customer_phone ||
    data.customer?.mobile ||
    data.customer?.phone ||
    data.buyerPhone ||
    data.mobile ||
    data.phone ||
    body.customerMobile ||
    body.customerPhone ||
    body.customer?.mobile ||
    body.customer?.phone ||
    '';
  const phoneDigits = String(rawBuyerPhone || '').replace(/\D/g, '');
  const buyerPhoneLast4 = phoneDigits.length >= 4 ? phoneDigits.slice(-4) : null;
  const buyerName = sanitizeText(rawBuyerName, 100) || null;
  const buyerEmail = sanitizeText(rawBuyerEmail, 120).toLowerCase() || null;

  if (!mayarTxId) {
    return sendJson(res, 400, { ok: false, error: 'ID transaksi Mayar tidak ditemukan di payload.' });
  }

  try {
    // Idempotency check: return existing license if this transaction was already processed
    const existing = await findLicenseByMayarTxId(mayarTxId);
    if (existing) {
      return sendJson(res, 200, {
        ok: true,
        duplicate: true,
        code: existing.code,
        mayarTxId,
      });
    }

    const code = generateLicenseCode();
    const inserted = await supabaseRequest('licenses', {
      method: 'POST',
      body: {
        code,
        plan: 'lifetime',
        max_devices: 8,
        status: 'active',
        buyer_name: buyerName,
        buyer_email: buyerEmail,
        buyer_phone_last4: buyerPhoneLast4,
        mayar_tx_id: mayarTxId,
      },
      prefer: 'return=representation',
    });

    const created = Array.isArray(inserted) && inserted[0] ? inserted[0] : { code };
    return sendJson(res, 200, {
      ok: true,
      duplicate: false,
      code: created.code,
      mayarTxId,
    });
  } catch (err) {
    console.error('[api/webhook-mayar] error:', err.message);
    return sendJson(res, 500, { ok: false, error: 'Gagal memproses webhook pembayaran.' });
  }
};
