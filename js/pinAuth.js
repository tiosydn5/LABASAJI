/**
 * LabaSaji Owner 4-Digit PIN & Cashier Lock Security Module
 * Uses Web Crypto API SHA-256 (never stores plaintext PIN) with client-side
 * 5-attempt / 30-second brute-force lockout protection.
 */

const LOCK_STATE_KEY = 'labasaji_cashier_locked';
const ATTEMPT_STATE_KEY = 'labasaji_pin_attempts';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30000;

/**
 * Hash a 4-digit PIN with SHA-256 using Web Crypto API (salted locally).
 */
export async function hashOwnerPin(pin) {
  const clean = String(pin || '').trim();
  const payload = `LabaSaji::PIN::v1::${clean}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(payload);

  if (window.crypto && window.crypto.subtle && typeof window.crypto.subtle.digest === 'function') {
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // Fallback non-cryptographic deterministic hash only if crypto.subtle is absent in insecure HTTP
  let h1 = 0x811c9dc5;
  for (let i = 0; i < data.length; i += 1) {
    h1 ^= data[i];
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fallback_${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function isValidPinFormat(pin) {
  return /^\d{4}$/.test(String(pin || ''));
}

export function isCashierModeActive() {
  try {
    return window.localStorage.getItem(LOCK_STATE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setCashierModeActive(active) {
  try {
    if (active) {
      window.localStorage.setItem(LOCK_STATE_KEY, '1');
    } else {
      window.localStorage.removeItem(LOCK_STATE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

function readAttemptState() {
  try {
    const raw = window.localStorage.getItem(ATTEMPT_STATE_KEY);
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

function writeAttemptState(state) {
  try {
    window.localStorage.setItem(ATTEMPT_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function getPinLockoutRemainingMs() {
  const { lockedUntil } = readAttemptState();
  const remaining = lockedUntil - Date.now();
  return remaining > 0 ? remaining : 0;
}

export function resetPinAttempts() {
  writeAttemptState({ failCount: 0, lockedUntil: 0 });
}

/**
 * Verify a 4-digit PIN against stored SHA-256 hash with 5-attempt / 30s lockout.
 */
export async function verifyOwnerPin(inputPin, storedHash) {
  const remainingMs = getPinLockoutRemainingMs();
  if (remainingMs > 0) {
    return {
      ok: false,
      locked: true,
      remainingMs,
      failCount: MAX_FAILED_ATTEMPTS,
    };
  }

  const candidateHash = await hashOwnerPin(inputPin);
  if (storedHash && candidateHash === storedHash) {
    resetPinAttempts();
    return { ok: true, locked: false, remainingMs: 0, failCount: 0 };
  }

  const state = readAttemptState();
  const nextFail = state.failCount + 1;
  if (nextFail >= MAX_FAILED_ATTEMPTS) {
    const lockedUntil = Date.now() + LOCKOUT_MS;
    writeAttemptState({ failCount: 0, lockedUntil });
    return {
      ok: false,
      locked: true,
      remainingMs: LOCKOUT_MS,
      failCount: nextFail,
    };
  }

  writeAttemptState({ failCount: nextFail, lockedUntil: 0 });
  return {
    ok: false,
    locked: false,
    remainingMs: 0,
    failCount: nextFail,
    attemptsLeft: MAX_FAILED_ATTEMPTS - nextFail,
  };
}
