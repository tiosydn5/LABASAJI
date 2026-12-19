/**
 * LabaSaji Serverless Security & Crypto Helpers
 * Uses Node.js built-in `crypto` (zero external dependencies).
 */

const crypto = require('crypto');

// Uppercase & digits excluding ambiguous 0, O, 1, I
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_REGEX = /^LSJ-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

// Simple in-memory sliding-window rate limiter per warm serverless instance
const rateBuckets = new Map();

function sanitizeText(value, maxLen = 120) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function normalizeLicenseCode(raw) {
  const cleaned = sanitizeText(raw, 32).toUpperCase().replace(/\s+/g, '');
  return cleaned;
}

function isValidLicenseCode(code) {
  return CODE_REGEX.test(code);
}

function maskLicenseCode(code) {
  const clean = normalizeLicenseCode(code);
  if (!isValidLicenseCode(clean)) return 'LSJ-••••-••••';
  const parts = clean.split('-');
  return `${parts[0]}-••••-${parts[2]}`;
}

function generateRandomSegment(length) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function generateLicenseCode() {
  return `LSJ-${generateRandomSegment(4)}-${generateRandomSegment(4)}`;
}

function timingSafeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getSigningSecret() {
  const secret = process.env.LICENSE_SIGNING_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('SERVER_CONFIG_MISSING: LICENSE_SIGNING_SECRET');
  }
  return secret;
}

function base64UrlEncode(input) {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input) {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function signLicenseToken(payload) {
  const secret = getSigningSecret();
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${body}.${sig}`;
}

function verifyLicenseToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, reason: 'FORMAT_INVALID' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'FORMAT_INVALID' };
  }

  const [body, sig] = parts;
  const secret = getSigningSecret();
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  if (!timingSafeCompare(sig, expectedSig)) {
    return { valid: false, reason: 'SIGNATURE_INVALID' };
  }

  try {
    const payload = JSON.parse(base64UrlDecode(body));
    if (!payload || typeof payload !== 'object' || !payload.code || !payload.deviceId) {
      return { valid: false, reason: 'PAYLOAD_INVALID' };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: 'PAYLOAD_CORRUPT' };
  }
}

function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.headers?.['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(req, { keyPrefix = 'api', max = 30, windowMs = 60000 } = {}) {
  const ip = getClientIp(req);
  const key = `${keyPrefix}:${ip}`;
  const now = Date.now();
  const entry = rateBuckets.get(key);

  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (entry.count >= max) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }

  entry.count += 1;
  return { allowed: true };
}

function parseJsonBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'object') return req.body;
  try {
    return JSON.parse(req.body);
  } catch {
    return null;
  }
}

function sendJson(res, status, data) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(data);
}

module.exports = {
  sanitizeText,
  normalizeLicenseCode,
  isValidLicenseCode,
  maskLicenseCode,
  generateLicenseCode,
  timingSafeCompare,
  signLicenseToken,
  verifyLicenseToken,
  checkRateLimit,
  parseJsonBody,
  sendJson,
};
