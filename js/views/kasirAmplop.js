/**
 * Kasir — Sub-Tab 4: Amplop Laba (Alokasi Profit Otomatis)
 * Membagi Profit Bersih periode aktif ke Modal Putar, Gaji Owner, dan Dana Darurat
 * serta menyediakan pengaturan persentase amplop (wajib total = 100%).
 */

import { getAll, getSettings, put } from '../db.js';
import { safeNum } from '../hppEngine.js';
import {
  escapeHtml,
  formatRupiah,
  isWithinPeriod,
  getPeriodLabel,
  showToast,
  refreshIcons,
} from '../utils.js';

export async function renderKasirAmplopTab(container, { period, onMutated }) {
  const [settings, transactions] = await Promise.all([getSettings(), getAll('transactions')]);

  const periodTx = transactions.filter((tx) => isWithinPeriod(tx.date, period));
  const totalNetProfit = periodTx.reduce((sum, tx) => sum + safeNum(tx.netProfit, 0), 0);
  const allocBase = Math.max(0, totalNetProfit);

  const modalPct = safeNum(settings.envelopes?.modal, 50);
  const ownerPct = safeNum(settings.envelopes?.owner, 30);
  const emergencyPct = safeNum(settings.envelopes?.emergency, 20);

  const envelopes = [
    {
      key: 'modal',
      label: 'Modal Putar',
      desc: 'Dana belanja ulang bahan baku & ekspansi stok harian.',
      pct: modalPct,
      amount: Math.round(allocBase * (modalPct / 100)),
      barClass: 'bg-brand',
      badgeClass: 'ls-pill ls-pill-sehat',
    },
    {
      key: 'owner',
      label: 'Gaji Owner',
      desc: 'Hak pemilik usaha agar uang pribadi & uang usaha tidak tercampur.',
      pct: ownerPct,
      amount: Math.round(allocBase * (ownerPct / 100)),
      barClass: 'bg-info',
      badgeClass: 'ls-pill ls-pill-info',
    },
    {
      key: 'emergency',
      label: 'Dana Darurat',
      desc: 'Cadangan alat rusak, kenaikan bahan mendadak, atau hari sepi.',
      pct: emergencyPct,
      amount: Math.round(allocBase * (emergencyPct / 100)),
      barClass: 'bg-warn',
      badgeClass: 'ls-pill ls-pill-waspada',
    },
  ];

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Hero Allocation Card -->
      <section class="ls-card p-5 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <span class="text-[12px] font-medium text-inkMuted">Total Profit Bersih (${escapeHtml(getPeriodLabel(period))})</span>
            <p class="text-[28px] lg:text-[30px] font-semibold ${totalNetProfit < 0 ? 'text-danger' : 'text-ink'} tracking-tight leading-tight tabular-nums mt-0.5">
              ${formatRupiah(totalNetProfit)}
            </p>
          </div>
          <span class="text-[12px] text-inkMuted tabular-nums">
            Dari ${periodTx.length} transaksi periode ${escapeHtml(getPeriodLabel(period))}
          </span>
        </div>

        ${
          totalNetProfit <= 0
            ? `
              <div class="p-3 rounded-[10px] bg-subtle border border-borderDefault text-[12px] text-inkSecondary">
                Belum ada laba bersih positif pada periode ${escapeHtml(getPeriodLabel(period))}, sehingga alokasi amplop ditampilkan <strong>Rp 0</strong>. Catat penjualan di Kasir POS untuk mulai membagi laba.
              </div>
            `
            : ''
        }

        <!-- Proportional Stacked Bar -->
        <div class="space-y-1.5">
          <div class="w-full h-3.5 rounded-full bg-subtle overflow-hidden flex gap-0.5">
            ${envelopes
              .map(
                (env) =>
                  `<div class="h-full ${env.barClass} transition-all duration-300" style="width: ${env.pct}%" title="${escapeHtml(env.label)} ${env.pct}%"></div>`
              )
              .join('')}
          </div>
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-inkSecondary tabular-nums">
            ${envelopes
              .map(
                (env) => `
                  <span class="inline-flex items-center gap-1.5">
                    <span class="w-2.5 h-2.5 rounded-full ${env.barClass}" aria-hidden="true"></span>
                    ${escapeHtml(env.label)} <strong>${env.pct}%</strong>
                  </span>
                `
              )
              .join('')}
          </div>
        </div>
      </section>

      <!-- 3 Envelope Cards -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3 lg:gap-4">
        ${envelopes
          .map(
            (env) => `
              <article class="ls-card p-4 lg:p-5 flex flex-col justify-between gap-3">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-[15px] font-semibold text-ink">${escapeHtml(env.label)}</h3>
                  <span class="${env.badgeClass} tabular-nums">${env.pct}%</span>
                </div>
                <p class="text-[24px] font-semibold text-ink tracking-tight tabular-nums">${formatRupiah(env.amount)}</p>
                <p class="text-[12px] text-inkMuted leading-relaxed">${escapeHtml(env.desc)}</p>
              </article>
            `
          )
          .join('')}
      </div>

      <!-- Inline Percentage Settings Form -->
      <section class="ls-card p-5">
        <form id="amplop-settings-form" class="space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 class="text-[15px] font-semibold text-ink">Atur Persentase Amplop Laba</h3>
              <p class="text-[12px] text-inkMuted mt-0.5">Sesuaikan porsi pembagian laba bersih Anda. Total ketiga pos wajib tepat 100%.</p>
            </div>
            <span id="amplop-total-badge" class="ls-pill ls-pill-sehat tabular-nums self-start sm:self-auto">
              Total: ${modalPct + ownerPct + emergencyPct}%
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label for="env-modal" class="block text-[12px] font-medium text-inkSecondary mb-1">Modal Putar (%)</label>
              <input id="env-modal" name="modal" type="number" required min="0" max="100" step="1" value="${modalPct}" class="ls-input tabular-nums" />
            </div>
            <div>
              <label for="env-owner" class="block text-[12px] font-medium text-inkSecondary mb-1">Gaji Owner (%)</label>
              <input id="env-owner" name="owner" type="number" required min="0" max="100" step="1" value="${ownerPct}" class="ls-input tabular-nums" />
            </div>
            <div>
              <label for="env-emergency" class="block text-[12px] font-medium text-inkSecondary mb-1">Dana Darurat (%)</label>
              <input id="env-emergency" name="emergency" type="number" required min="0" max="100" step="1" value="${emergencyPct}" class="ls-input tabular-nums" />
            </div>
          </div>

          <div class="flex items-center justify-end">
            <button type="submit" id="btn-save-amplop" class="ls-btn-primary">Simpan Persentase Amplop</button>
          </div>
        </form>
      </section>
    </div>
  `;

  refreshIcons();

  const form = container.querySelector('#amplop-settings-form');
  const modalInp = form.querySelector('#env-modal');
  const ownerInp = form.querySelector('#env-owner');
  const emergInp = form.querySelector('#env-emergency');
  const totalBadge = form.querySelector('#amplop-total-badge');
  const saveBtn = form.querySelector('#btn-save-amplop');

  const updateTotalState = () => {
    const sum = safeNum(modalInp.value, 0) + safeNum(ownerInp.value, 0) + safeNum(emergInp.value, 0);
    const isValid = Math.abs(sum - 100) < 0.001;
    totalBadge.textContent = `Total: ${sum}%`;
    totalBadge.className = `ls-pill tabular-nums self-start sm:self-auto ${isValid ? 'ls-pill-sehat' : 'ls-pill-boncos'}`;
    saveBtn.disabled = !isValid;
  };

  [modalInp, ownerInp, emergInp].forEach((inp) => inp.addEventListener('input', updateTotalState));
  updateTotalState();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const m = Math.max(0, Math.round(safeNum(modalInp.value, 0)));
    const o = Math.max(0, Math.round(safeNum(ownerInp.value, 0)));
    const em = Math.max(0, Math.round(safeNum(emergInp.value, 0)));

    if (m + o + em !== 100) {
      showToast('Total persentase ketiga amplop harus tepat 100%.', 'warning');
      return;
    }

    await put('settings', {
      ...settings,
      envelopes: { modal: m, owner: o, emergency: em },
      updatedAt: new Date().toISOString(),
    });
    showToast('Persentase Amplop Laba berhasil disimpan.');
    await onMutated();
  });
}
