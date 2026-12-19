/**
 * LabaSaji Mini Admin Generator Controller (admin.html)
 * Secret is stored only in sessionStorage with explicit Lock button and 5x 401 -> 30s cooldown.
 */

import { copyTextToClipboard, showToast, refreshIcons } from './utils.js';

const SESSION_SECRET_KEY = 'labasaji_admin_secret_session';
const FAIL_STATE_KEY = 'labasaji_admin_401_state';
const MAX_401_FAILS = 5;
const COOLDOWN_MS = 30000;

let latestCodes = [];
let cooldownTimer = null;

function getSessionSecret() {
  try {
    return window.sessionStorage.getItem(SESSION_SECRET_KEY) || '';
  } catch {
    return '';
  }
}

function setSessionSecret(val) {
  try {
    if (val) window.sessionStorage.setItem(SESSION_SECRET_KEY, val);
    else window.sessionStorage.removeItem(SESSION_SECRET_KEY);
  } catch {
    // ignore
  }
}

function readFailState() {
  try {
    const raw = window.localStorage.getItem(FAIL_STATE_KEY);
    if (!raw) return { count: 0, lockedUntil: 0 };
    const p = JSON.parse(raw);
    return { count: Number(p.count) || 0, lockedUntil: Number(p.lockedUntil) || 0 };
  } catch {
    return { count: 0, lockedUntil: 0 };
  }
}

function writeFailState(st) {
  try {
    window.localStorage.setItem(FAIL_STATE_KEY, JSON.stringify(st));
  } catch {
    // ignore
  }
}

function getRemainingCooldownMs() {
  const { lockedUntil } = readFailState();
  const rem = lockedUntil - Date.now();
  return rem > 0 ? rem : 0;
}

function record401Failure() {
  const st = readFailState();
  const next = st.count + 1;
  if (next >= MAX_401_FAILS) {
    writeFailState({ count: 0, lockedUntil: Date.now() + COOLDOWN_MS });
    return { locked: true, attemptsLeft: 0 };
  }
  writeFailState({ count: next, lockedUntil: 0 });
  return { locked: false, attemptsLeft: MAX_401_FAILS - next };
}

function reset401Failures() {
  writeFailState({ count: 0, lockedUntil: 0 });
}

function buildWaDeliveryTemplate(codes) {
  const firstCode = codes[0] || '';
  const codeBlock = codes.length === 1 ? `*${firstCode}*` : codes.map((c, i) => `${i + 1}. ${c}`).join('\n');
  return [
    'Halo Kak, terima kasih sudah membeli *LabaSaji Pro (Lifetime)*!',
    '',
    'Berikut kode lisensi Pro Anda (bisa dipakai hingga 8 perangkat):',
    codeBlock,
    '',
    '*Cara Aktivasi:*',
    '1. Buka https://labasaji.my.id',
    '2. Ketuk badge *Lite* di atas (atau buka menu Pengaturan → Upgrade / Aktivasi Pro)',
    '3. Masukkan kode lisensi di atas lalu klik *Aktifkan Pro*',
    '4. Pasang ke Layar Utama HP agar bisa dipakai 100% offline',
    '',
    'Semoga usaha kulinernya makin laris dan anti-boncos!',
  ].join('\n');
}

function initAdminPage() {
  const authCard = document.getElementById('admin-auth-card');
  const genCard = document.getElementById('admin-generator-card');
  const resultCard = document.getElementById('admin-result-card');
  const lockBtn = document.getElementById('btn-admin-lock');
  const authBadge = document.getElementById('admin-auth-badge');
  const secretForm = document.getElementById('admin-secret-form');
  const secretInput = document.getElementById('input-admin-secret');
  const authFeedback = document.getElementById('admin-auth-feedback');
  const genForm = document.getElementById('admin-generate-form');
  const genBtn = document.getElementById('btn-generate-submit');
  const genFeedback = document.getElementById('admin-gen-feedback');
  const codesOutput = document.getElementById('admin-codes-output');
  const resultMeta = document.getElementById('admin-result-meta');

  const syncCooldown = () => {
    const rem = getRemainingCooldownMs();
    if (rem > 0) {
      if (genBtn) genBtn.disabled = true;
      genFeedback.textContent = `Terlalu banyak percobaan 401. Coba lagi dalam ${Math.ceil(rem / 1000)} detik.`;
      genFeedback.className = 'text-[12px] text-danger font-medium tabular-nums';
      genFeedback.classList.remove('hidden');

      if (!cooldownTimer) {
        cooldownTimer = window.setInterval(() => {
          const nextRem = getRemainingCooldownMs();
          if (nextRem <= 0) {
            window.clearInterval(cooldownTimer);
            cooldownTimer = null;
            if (genBtn) genBtn.disabled = false;
            genFeedback.textContent = 'Cooldown selesai. Silakan coba lagi.';
            genFeedback.className = 'text-[12px] text-inkMuted';
          } else {
            genFeedback.textContent = `Terlalu banyak percobaan 401. Coba lagi dalam ${Math.ceil(nextRem / 1000)} detik.`;
          }
        }, 500);
      }
    } else if (genBtn) {
      genBtn.disabled = false;
    }
  };

  const syncAuthUI = () => {
    const unlocked = Boolean(getSessionSecret());
    authCard.classList.toggle('hidden', unlocked);
    genCard.classList.toggle('hidden', !unlocked);
    lockBtn.classList.toggle('hidden', !unlocked);
    if (!unlocked) {
      resultCard.classList.add('hidden');
      authBadge.textContent = 'Terkunci';
      authBadge.className = 'ls-pill ls-pill-neutral shrink-0';
    } else {
      syncCooldown();
    }
  };

  secretForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = String(secretInput?.value || '').trim();
    if (val.length < 4) {
      authFeedback.textContent = 'Masukkan ADMIN_API_SECRET yang valid.';
      authFeedback.className = 'text-[12px] text-danger font-medium';
      authFeedback.classList.remove('hidden');
      return;
    }
    setSessionSecret(val);
    secretInput.value = '';
    authFeedback.classList.add('hidden');
    syncAuthUI();
    showToast('Halaman Admin terbuka untuk sesi tab ini.');
  });

  lockBtn?.addEventListener('click', () => {
    setSessionSecret('');
    latestCodes = [];
    codesOutput.textContent = '';
    syncAuthUI();
    showToast('Halaman Admin dikunci.', 'info');
  });

  genForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (getRemainingCooldownMs() > 0) {
      syncCooldown();
      return;
    }

    const secret = getSessionSecret();
    if (!secret) {
      syncAuthUI();
      return;
    }

    const count = Math.min(100, Math.max(1, Number(document.getElementById('gen-count')?.value) || 1));
    const maxDevices = Math.min(50, Math.max(1, Number(document.getElementById('gen-max-devices')?.value) || 8));
    const plan = String(document.getElementById('gen-plan')?.value || 'lifetime');
    const note = String(document.getElementById('gen-note')?.value || '').trim();

    genBtn.disabled = true;
    genFeedback.classList.add('hidden');

    try {
      const res = await fetch('/api/admin-generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-secret': secret,
        },
        body: JSON.stringify({ count, maxDevices, plan, note }),
      });

      const data = await res.json().catch(() => null);

      if (res.status === 401) {
        const fail = record401Failure();
        setSessionSecret('');
        syncAuthUI();
        authFeedback.textContent = fail.locked
          ? 'ADMIN_API_SECRET salah 5x. Akses dikunci 30 detik.'
          : `ADMIN_API_SECRET tidak cocok (401). Sisa percobaan: ${fail.attemptsLeft}x.`;
        authFeedback.className = 'text-[12px] text-danger font-medium tabular-nums';
        authFeedback.classList.remove('hidden');
        return;
      }

      if (!res.ok || !data?.ok) {
        genFeedback.textContent = data?.error || `Gagal menghasilkan kode (HTTP ${res.status}).`;
        genFeedback.className = 'text-[12px] text-danger font-medium';
        genFeedback.classList.remove('hidden');
        return;
      }

      reset401Failures();
      latestCodes = Array.isArray(data.codes) ? data.codes : [];
      codesOutput.textContent = data.plainList || latestCodes.join('\n');
      resultMeta.textContent = `${latestCodes.length} kode • Plan ${data.plan || plan} • Maks. ${data.maxDevices || maxDevices} perangkat`;
      resultCard.classList.remove('hidden');
      showToast(`${latestCodes.length} kode lisensi berhasil dibuat.`);
    } catch {
      genFeedback.textContent = 'Tidak dapat terhubung ke /api/admin-generate. Pastikan sudah deploy di Vercel.';
      genFeedback.className = 'text-[12px] text-danger font-medium';
      genFeedback.classList.remove('hidden');
    } finally {
      if (getRemainingCooldownMs() <= 0) {
        genBtn.disabled = false;
      }
    }
  });

  document.getElementById('btn-copy-all-codes')?.addEventListener('click', async () => {
    if (latestCodes.length === 0) return;
    await copyTextToClipboard(latestCodes.join('\n'));
    showToast('Semua kode lisensi disalin (1 kode per baris).');
  });

  document.getElementById('btn-copy-wa-template')?.addEventListener('click', async () => {
    if (latestCodes.length === 0) return;
    await copyTextToClipboard(buildWaDeliveryTemplate(latestCodes));
    showToast('Template pesan WhatsApp siap kirim disalin.');
  });

  syncAuthUI();
  refreshIcons();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAdminPage);
} else {
  initAdminPage();
}
