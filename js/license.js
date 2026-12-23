/**
 * LabaSaji Frontend License Manager (Offline-First, Up to 8 Devices)
 * Manages permanent deviceId, friendly deviceName, local signed Pro token,
 * silent online re-verification every 3 days, and Lite vs Pro feature limits.
 */

import { APP_CONFIG } from './config.js';

const DEVICE_ID_KEY = 'labasaji_device_id';
const LICENSE_STORAGE_KEY = 'labasaji_license_v1';

function generateLocalUuid() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Get or create permanent deviceId stored in localStorage.
 */
export function getDeviceId() {
  try {
    let id = window.localStorage.getItem(DEVICE_ID_KEY);
    if (!id || id.length < 8) {
      id = generateLocalUuid();
      window.localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return generateLocalUuid();
  }
}

/**
 * Detect a friendly human-readable device name (e.g. "Chrome di Android").
 */
export function getDeviceName() {
  const ua = navigator.userAgent || '';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  let os = 'Perangkat';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} di ${os}`;
}

function readStoredLicense() {
  try {
    const raw = window.localStorage.getItem(LICENSE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.token !== 'string' || !parsed.token.includes('.')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredLicense(data) {
  try {
    if (!data) {
      window.localStorage.removeItem(LICENSE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(data));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Check if this device currently holds a valid local Pro license.
 * 100% offline-first: works seamlessly even without internet connection.
 */
export function isPro() {
  const stored = readStoredLicense();
  if (!stored || !stored.token) return false;
  if (stored.license?.expiresAt) {
    const expMs = new Date(stored.license.expiresAt).getTime();
    if (!Number.isNaN(expMs) && expMs < Date.now()) {
      return false;
    }
  }
  return true;
}

/**
 * Return current license info & registered devices metadata.
 */
export function getLicenseInfo() {
  const stored = readStoredLicense();
  const active = isPro();
  return {
    isPro: active,
    deviceId: getDeviceId(),
    deviceName: getDeviceName(),
    codeMasked: stored?.license?.codeMasked || null,
    plan: stored?.license?.plan || (active ? 'lifetime' : 'lite'),
    maxDevices: Number(stored?.license?.maxDevices) || APP_CONFIG.MAX_DEVICES,
    expiresAt: stored?.license?.expiresAt || null,
    devices: Array.isArray(stored?.devices) ? stored.devices : [],
    lastVerifiedAt: stored?.lastVerifiedAt || null,
  };
}

/**
 * Return Lite limit for a given resource type ('menus' | 'ingredients' | 'subRecipes').
 */
export function getLiteLimitFor(resourceType) {
  if (resourceType === 'menus') return APP_CONFIG.LITE_LIMITS.maxMenus;
  if (resourceType === 'ingredients') return APP_CONFIG.LITE_LIMITS.maxIngredients;
  if (resourceType === 'subRecipes') return APP_CONFIG.LITE_LIMITS.maxSubRecipes;
  return Infinity;
}

/**
 * Check whether the user is allowed to add another item of `resourceType`.
 */
export function canAddMore(resourceType, currentCount) {
  if (isPro()) return true;
  const limit = getLiteLimitFor(resourceType);
  return Number(currentCount) < limit;
}

/**
 * Activate a license code via POST /api/activate.
 */
export async function activateLicense(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) {
    return { ok: false, error: 'Masukkan kode lisensi Anda (contoh: LSJ-XXXX-XXXX).' };
  }

  try {
    const response = await fetch(`${APP_CONFIG.API_BASE}/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        deviceId: getDeviceId(),
        deviceName: getDeviceName(),
      }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Aktivasi gagal. Periksa kode lisensi atau koneksi internet Anda.',
        errorCode: data?.errorCode || null,
        maxDevices: data?.maxDevices || APP_CONFIG.MAX_DEVICES,
        devices: Array.isArray(data?.devices) ? data.devices : [],
      };
    }

    writeStoredLicense({
      token: data.token,
      license: data.license,
      devices: Array.isArray(data.devices) ? data.devices : [],
      lastVerifiedAt: new Date().toISOString(),
    });

    return {
      ok: true,
      license: data.license,
      devices: data.devices || [],
    };
  } catch {
    return {
      ok: false,
      error: 'Tidak dapat terhubung ke server lisensi. Pastikan internet aktif saat aktivasi pertama.',
    };
  }
}

const CLAIM_ATTEMPT_KEY = 'labasaji_claim_attempts_v1';
const MAX_CLAIM_ATTEMPTS = 5;
const CLAIM_LOCKOUT_MS = 30000;

function readClaimAttempts() {
  try {
    const raw = window.localStorage.getItem(CLAIM_ATTEMPT_KEY);
    if (!raw) return { failCount: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw);
    return {
      failCount: Number(parsed.failCount) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    };
  } catch {
    return { failCount: 0, lockedUntil: 0 };
  }
}

function writeClaimAttempts(state) {
  try {
    window.localStorage.setItem(CLAIM_ATTEMPT_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function getClaimLockoutRemainingMs() {
  const { lockedUntil } = readClaimAttempts();
  const rem = lockedUntil - Date.now();
  return rem > 0 ? rem : 0;
}

function recordClaimFailure() {
  const st = readClaimAttempts();
  const next = st.failCount + 1;
  if (next >= MAX_CLAIM_ATTEMPTS) {
    const lockedUntil = Date.now() + CLAIM_LOCKOUT_MS;
    writeClaimAttempts({ failCount: 0, lockedUntil });
    return { locked: true, remainingMs: CLAIM_LOCKOUT_MS, attemptsLeft: 0 };
  }
  writeClaimAttempts({ failCount: next, lockedUntil: 0 });
  return { locked: false, remainingMs: 0, attemptsLeft: MAX_CLAIM_ATTEMPTS - next };
}

function resetClaimAttempts() {
  writeClaimAttempts({ failCount: 0, lockedUntil: 0 });
}

/**
 * Claim & activate a LabaSaji Pro license via Mayar checkout email & buyer name.
 * Includes persistent 5-attempt / 30-second client-side brute-force cooldown.
 */
export async function claimLicenseByEmail(rawEmail, rawBuyerName) {
  const remMs = getClaimLockoutRemainingMs();
  if (remMs > 0) {
    return {
      ok: false,
      locked: true,
      remainingMs: remMs,
      error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(remMs / 1000)} detik.`,
    };
  }

  const email = String(rawEmail || '').trim().toLowerCase();
  const buyerName = String(rawBuyerName || '').trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, error: 'Masukkan alamat email pembelian yang valid.' };
  }
  if (buyerName.length < 2) {
    return { ok: false, error: 'Masukkan nama saat checkout Mayar (minimal 2 huruf).' };
  }

  try {
    const response = await fetch(`${APP_CONFIG.API_BASE}/claim-by-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        buyerName,
        deviceId: getDeviceId(),
        deviceName: getDeviceName(),
      }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) {
      // Do not penalize brute-force counter on MAX_DEVICES_REACHED (that means email+name actually matched!)
      if (data?.errorCode !== 'MAX_DEVICES_REACHED') {
        const failInfo = recordClaimFailure();
        if (failInfo.locked) {
          return {
            ok: false,
            locked: true,
            remainingMs: failInfo.remainingMs,
            error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(failInfo.remainingMs / 1000)} detik.`,
          };
        }
        return {
          ok: false,
          attemptsLeft: failInfo.attemptsLeft,
          error: `${data?.error || 'Data pembelian belum ditemukan.'} (Sisa percobaan: ${failInfo.attemptsLeft}x)`,
        };
      }

      return {
        ok: false,
        error: data?.error || 'Klaim lisensi gagal.',
        errorCode: data?.errorCode || null,
        maxDevices: data?.maxDevices || APP_CONFIG.MAX_DEVICES,
        devices: Array.isArray(data?.devices) ? data.devices : [],
      };
    }

    resetClaimAttempts();
    writeStoredLicense({
      token: data.token,
      license: data.license,
      devices: Array.isArray(data.devices) ? data.devices : [],
      lastVerifiedAt: new Date().toISOString(),
    });

    return {
      ok: true,
      activationCode: data.activationCode || null,
      license: data.license,
      devices: data.devices || [],
    };
  } catch {
    const failInfo = recordClaimFailure();
    if (failInfo.locked) {
      return {
        ok: false,
        locked: true,
        remainingMs: failInfo.remainingMs,
        error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(failInfo.remainingMs / 1000)} detik.`,
      };
    }
    return {
      ok: false,
      attemptsLeft: failInfo.attemptsLeft,
      error: `Tidak dapat terhubung ke server lisensi. Pastikan internet aktif saat klaim email. (Sisa percobaan: ${failInfo.attemptsLeft}x)`,
    };
  }
}

/**
 * Claim & activate a LabaSaji Pro license via Mayar checkout email & last 4 WA digits (?klaim=1).
 * Calls POST /api/claim-license with persistent 5-attempt / 30-second client-side brute-force cooldown.
 */
export async function claimLicenseByPhoneLast4(rawEmail, rawPhoneLast4) {
  const remMs = getClaimLockoutRemainingMs();
  if (remMs > 0) {
    return {
      ok: false,
      locked: true,
      remainingMs: remMs,
      error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(remMs / 1000)} detik.`,
    };
  }

  const email = String(rawEmail || '').trim().toLowerCase();
  const phoneLast4 = String(rawPhoneLast4 || '').replace(/\D/g, '').slice(0, 4);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, error: 'Masukkan alamat email pembelian yang valid.' };
  }
  if (!/^\d{4}$/.test(phoneLast4)) {
    return { ok: false, error: 'Masukkan tepat 4 digit angka terakhir nomor WA Anda.' };
  }

  try {
    const response = await fetch(`${APP_CONFIG.API_BASE}/claim-license`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        phone_last4: phoneLast4,
        device_id: getDeviceId(),
        device_name: getDeviceName(),
      }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) {
      if (data?.errorCode !== 'MAX_DEVICES_REACHED') {
        const failInfo = recordClaimFailure();
        if (failInfo.locked) {
          return {
            ok: false,
            locked: true,
            remainingMs: failInfo.remainingMs,
            error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(failInfo.remainingMs / 1000)} detik.`,
          };
        }
        return {
          ok: false,
          attemptsLeft: failInfo.attemptsLeft,
          error: `${data?.error || 'Pembayaran belum ditemukan.'} (Sisa percobaan: ${failInfo.attemptsLeft}x)`,
        };
      }

      return {
        ok: false,
        error: data?.error || 'Klaim lisensi gagal.',
        errorCode: data?.errorCode || null,
        maxDevices: data?.maxDevices || APP_CONFIG.MAX_DEVICES,
        devices: Array.isArray(data?.devices) ? data.devices : [],
      };
    }

    resetClaimAttempts();
    writeStoredLicense({
      token: data.token,
      license: data.license,
      devices: Array.isArray(data.devices) ? data.devices : [],
      lastVerifiedAt: new Date().toISOString(),
    });

    const licenseKey = data.license_key || data.activationCode || null;
    return {
      ok: true,
      licenseKey,
      activationCode: licenseKey,
      license: data.license,
      devices: data.devices || [],
    };
  } catch {
    return {
      ok: false,
      error: 'Tidak dapat terhubung ke server lisensi. Pastikan internet aktif lalu klik Coba Lagi.',
    };
  }
}

/**
 * Revoke a registered device via POST /api/revoke-device.
 * Supports revoking via stored token, `codeOverride`, `emailOverride` + `phoneLast4Override`,
 * or `emailOverride` + `buyerNameOverride`.
 */
export async function revokeDevice(
  targetDeviceRecordId,
  { codeOverride = '', emailOverride = '', buyerNameOverride = '', phoneLast4Override = '' } = {}
) {
  const stored = readStoredLicense();
  const payload = {
    targetDeviceRecordId,
    currentDeviceId: getDeviceId(),
  };

  if (codeOverride) {
    payload.code = String(codeOverride).trim().toUpperCase();
  } else if (emailOverride && phoneLast4Override) {
    payload.email = String(emailOverride).trim().toLowerCase();
    payload.phone_last4 = String(phoneLast4Override).replace(/\D/g, '').slice(0, 4);
  } else if (emailOverride && buyerNameOverride) {
    payload.email = String(emailOverride).trim().toLowerCase();
    payload.buyerName = String(buyerNameOverride).trim();
  } else if (stored?.token) {
    payload.token = stored.token;
  } else {
    return { ok: false, error: 'Sesi lisensi tidak ditemukan.' };
  }

  try {
    const response = await fetch(`${APP_CONFIG.API_BASE}/revoke-device`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Gagal mencabut perangkat.',
      };
    }

    if (!codeOverride && stored) {
      if (data.revokedSelf) {
        writeStoredLicense(null);
      } else {
        writeStoredLicense({
          ...stored,
          devices: Array.isArray(data.devices) ? data.devices : [],
          lastVerifiedAt: new Date().toISOString(),
        });
      }
    }

    return {
      ok: true,
      revokedSelf: Boolean(data.revokedSelf),
      devices: Array.isArray(data.devices) ? data.devices : [],
    };
  } catch {
    return {
      ok: false,
      error: 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.',
    };
  }
}

/**
 * Sign out / deactivate license on THIS device (also attempts to free slot on server if online).
 */
export async function deactivateThisDevice() {
  const stored = readStoredLicense();
  const currentId = getDeviceId();
  const selfRecord = stored?.devices?.find((d) => d.deviceId === currentId);

  if (selfRecord && navigator.onLine) {
    await revokeDevice(selfRecord.id).catch(() => null);
  }
  writeStoredLicense(null);
  return { ok: true };
}

/**
 * Silent background verification when online and lastVerifiedAt > 3 days.
 * NEVER locks user on network/server failure; only revokes if server explicitly returns 403 revoked.
 */
export async function silentVerifyIfNeeded({ onRevoked, onRefreshed } = {}) {
  const stored = readStoredLicense();
  if (!stored || !stored.token) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const lastMs = stored.lastVerifiedAt ? new Date(stored.lastVerifiedAt).getTime() : 0;
  if (lastMs > 0 && Date.now() - lastMs < APP_CONFIG.VERIFY_INTERVAL_MS) {
    return;
  }

  try {
    const response = await fetch(`${APP_CONFIG.API_BASE}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: stored.token,
        deviceId: getDeviceId(),
      }),
    });

    const data = await response.json().catch(() => null);

    const ALLOWED_REVOKE_REASONS = new Set(['revoked', 'expired', 'device_removed', 'invalid_token']);
    if (
      response.status === 403 &&
      data?.revoked === true &&
      (!data.reason || ALLOWED_REVOKE_REASONS.has(data.reason))
    ) {
      writeStoredLicense(null);
      if (onRevoked) onRevoked(data.error || 'Lisensi Pro pada perangkat ini telah dicabut.');
      return;
    }

    if (response.ok && data?.ok && data.token) {
      writeStoredLicense({
        token: data.token,
        license: data.license || stored.license,
        devices: Array.isArray(data.devices) ? data.devices : stored.devices,
        lastVerifiedAt: new Date().toISOString(),
      });
      if (onRefreshed) onRefreshed();
    }
  } catch {
    // Offline or transient network issue -> keep Pro active locally
  }
}
