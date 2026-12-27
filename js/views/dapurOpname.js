/**
 * Dapur & HPP — Sub-Tab 4: Stock Opname Kilat & Catatan Waste / Bahan Basi (High-End Pillar #2)
 * - Catat Waste / Bahan Rusak (Basi, Tumpah, Salah Buat, Susut, Konsumsi Staf) -> auto-potong stok & hitung kerugian Rp
 * - Stock Opname Kilat -> bandingkan Stok Sistem vs Stok Fisik Nyata -> hitung selisih Rp & terapkan 1-klik
 * - Riwayat Waste & Opname bulanan
 */

import { getAll, put } from '../db.js';
import { safeNum } from '../hppEngine.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
import {
  WASTE_REASONS,
  getWasteLogs,
  appendWasteLog,
  deleteWasteLog,
  getMonthlyWasteSummary,
} from '../proOps.js';
import {
  escapeHtml,
  formatRupiah,
  formatNumber,
  formatDate,
  showToast,
  refreshIcons,
} from '../utils.js';

let opnameSearch = '';

export async function renderOpnameWasteTab(container, { onMutated }) {
  const ingredients = (await getAll('ingredients')).sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), 'id')
  );
  const logs = getWasteLogs();
  const monthly = getMonthlyWasteSummary(logs);
  const lowStockCount = ingredients.filter((i) => safeNum(i.stock, 0) <= safeNum(i.minStock, 0)).length;

  const filteredIngs = ingredients.filter((ing) => {
    const q = opnameSearch.trim().toLowerCase();
    if (!q) return true;
    return String(ing.name || '').toLowerCase().includes(q) || String(ing.category || '').toLowerCase().includes(q);
  });

  const ingOptionsHtml = ingredients
    .map((ing) => {
      const stock = round2(safeNum(ing.stock, 0));
      const unitCost = round2(safeNum(ing.unitCost, 0));
      return `<option value="${escapeHtml(ing.id)}" data-unit="${escapeHtml(ing.usageUnit || '')}" data-cost="${unitCost}" data-stock="${stock}">
        ${escapeHtml(ing.name)} (Sisa: ${formatNumber(stock)} ${escapeHtml(ing.usageUnit || '')} &bull; ${formatRupiah(unitCost)}/${escapeHtml(ing.usageUnit || '')})
      </option>`;
    })
    .join('');

  container.innerHTML = `
    <div class="space-y-4">
      <!-- KPI Summary Strip -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div class="ls-bento-tile p-4">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-inkMuted">Kerugian Waste Bulan Ini</p>
          <p class="text-[22px] font-bold ${monthly.totalLoss > 0 ? 'text-danger' : 'text-brand'} tabular-nums mt-1">
            ${formatRupiah(monthly.totalLoss)}
          </p>
          <p class="text-[11.5px] text-inkMuted mt-0.5 tabular-nums">${monthly.wasteCount} catatan waste &bull; ${monthly.opnameCount} selisih opname</p>
        </div>

        <div class="ls-bento-tile p-4">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-inkMuted">Total Bahan Dipantau</p>
          <p class="text-[22px] font-bold text-ink tabular-nums mt-1">${ingredients.length} bahan</p>
          <p class="text-[11.5px] text-inkMuted mt-0.5">Siap cek fisik kapan saja (Stock Opname)</p>
        </div>

        <div class="ls-bento-tile p-4">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-inkMuted">Stok Kritis / Habis</p>
          <p class="text-[22px] font-bold ${lowStockCount > 0 ? 'text-warn' : 'text-brand'} tabular-nums mt-1">${lowStockCount} bahan</p>
          <p class="text-[11.5px] text-inkMuted mt-0.5">${lowStockCount > 0 ? 'Cek fisik agar daftar belanja akurat' : 'Semua stok masih di atas batas minimum'}</p>
        </div>
      </div>

      ${
        ingredients.length === 0
          ? `
            <div class="ls-bento-tile p-6 text-center space-y-2">
              <p class="text-[14px] font-semibold text-ink">Belum ada bahan baku di dapur</p>
              <p class="text-[12.5px] text-inkMuted">Tambahkan bahan baku terlebih dahulu di tab <strong>Bahan Baku</strong> untuk mulai mencatat waste dan Stock Opname.</p>
            </div>
          `
          : `
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <!-- LEFT (5 col): Catat Waste / Bahan Basi & Rusak -->
              <section class="ls-bento-tile p-5 lg:col-span-5 space-y-4">
                <div class="flex items-start gap-2.5 pb-3 border-b border-borderDefault">
                  <span class="w-8 h-8 rounded-[10px] bg-dangerSoft text-danger flex items-center justify-center shrink-0 mt-0.5">
                    <i data-lucide="alert-triangle" class="w-4 h-4" aria-hidden="true"></i>
                  </span>
                  <div>
                    <h2 class="text-[15px] font-semibold text-ink">Catat Waste / Bahan Rusak</h2>
                    <p class="text-[12px] text-inkMuted mt-0.5">Potong stok otomatis &amp; hitung nilai Rupiah yang hilang agar kebocoran dapur terlihat.</p>
                  </div>
                </div>

                <form id="form-record-waste" class="space-y-3.5">
                  <div>
                    <label for="waste-ingredient-select" class="block text-[12px] font-medium text-inkSecondary mb-1">Pilih Bahan Baku</label>
                    <select id="waste-ingredient-select" class="ls-input" required>
                      ${ingOptionsHtml}
                    </select>
                  </div>

                  <div class="grid grid-cols-2 gap-3">
                    <div>
                      <label for="waste-qty-input" class="block text-[12px] font-medium text-inkSecondary mb-1">
                        Jumlah Terbuang (<span id="waste-unit-label">${escapeHtml(ingredients[0]?.usageUnit || 'gr')}</span>)
                      </label>
                      <input id="waste-qty-input" type="number" min="0.1" step="any" placeholder="Contoh: 150" required class="ls-input tabular-nums" />
                    </div>
                    <div>
                      <label for="waste-reason-select" class="block text-[12px] font-medium text-inkSecondary mb-1">Alasan</label>
                      <select id="waste-reason-select" class="ls-input">
                        ${WASTE_REASONS.filter((r) => r !== 'Selisih Stock Opname')
                          .map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`)
                          .join('')}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label for="waste-note-input" class="block text-[12px] font-medium text-inkSecondary mb-1">Catatan (Opsional)</label>
                    <input id="waste-note-input" type="text" placeholder="Contoh: Susu basi karena kulkas kurang dingin" class="ls-input" />
                  </div>

                  <!-- Live Loss Preview -->
                  <div class="p-3 rounded-[10px] border border-[#FECACA] bg-dangerSoft/50 flex items-center justify-between gap-2 text-[12.5px] tabular-nums">
                    <span class="text-inkSecondary font-medium">Estimasi Kerugian Bahan</span>
                    <strong id="waste-loss-preview" class="text-danger text-[14px]">Rp 0</strong>
                  </div>

                  <button type="submit" class="ls-btn-primary ls-spring-press w-full">
                    <i data-lucide="minus-circle" class="w-4 h-4" aria-hidden="true"></i>
                    <span>Catat Waste &amp; Potong Stok</span>
                  </button>
                </form>
              </section>

              <!-- RIGHT (7 col): Stock Opname Kilat -->
              <section class="ls-bento-tile p-5 lg:col-span-7 space-y-4">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-borderDefault">
                  <div>
                    <h2 class="text-[15px] font-semibold text-ink">Stock Opname Kilat (Fisik vs Sistem)</h2>
                    <p class="text-[12px] text-inkMuted mt-0.5">Isi stok fisik nyata di gudang/kulkas. Biarkan kosong jika tidak berubah.</p>
                  </div>
                  <div class="relative w-full sm:w-48">
                    <i data-lucide="search" class="w-3.5 h-3.5 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true"></i>
                    <input id="opname-search-input" type="search" value="${escapeHtml(opnameSearch)}" placeholder="Cari bahan..." class="ls-input !min-h-[36px] !py-1.5 !pl-8 text-[12px]" />
                  </div>
                </div>

                <div class="overflow-x-auto -mx-2 px-2">
                  <table class="w-full text-left border-collapse text-[12.5px]">
                    <thead>
                      <tr class="border-b border-borderDefault text-[11px] uppercase text-inkMuted">
                        <th class="py-2 pr-2">Bahan Baku</th>
                        <th class="py-2 px-2 text-right">Stok Sistem</th>
                        <th class="py-2 px-2 text-right w-32">Stok Fisik</th>
                        <th class="py-2 pl-2 text-right">Selisih</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-borderDefault tabular-nums">
                      ${filteredIngs
                        .map((ing) => {
                          const sysStock = round2(safeNum(ing.stock, 0));
                          const unitCost = safeNum(ing.unitCost, 0);
                          return `
                            <tr data-opname-row="${escapeHtml(ing.id)}">
                              <td class="py-2.5 pr-2">
                                <p class="font-medium text-ink">${escapeHtml(ing.name)}</p>
                                <p class="text-[11px] text-inkMuted">${formatRupiah(unitCost)} / ${escapeHtml(ing.usageUnit || '')}</p>
                              </td>
                              <td class="py-2.5 px-2 text-right text-inkSecondary whitespace-nowrap">
                                ${formatNumber(sysStock)} ${escapeHtml(ing.usageUnit || '')}
                              </td>
                              <td class="py-2.5 px-2 text-right">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  data-opname-input="${escapeHtml(ing.id)}"
                                  data-sys-stock="${sysStock}"
                                  data-unit-cost="${unitCost}"
                                  data-unit="${escapeHtml(ing.usageUnit || '')}"
                                  placeholder="${sysStock}"
                                  class="ls-input !min-h-[34px] !py-1 !px-2 text-right text-[12.5px] tabular-nums w-28 ml-auto"
                                />
                              </td>
                              <td class="py-2.5 pl-2 text-right whitespace-nowrap">
                                <span data-opname-diff="${escapeHtml(ing.id)}" class="text-[11.5px] text-inkMuted">&mdash;</span>
                              </td>
                            </tr>
                          `;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>

                <div class="pt-3 border-t border-borderDefault flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div id="opname-summary-line" class="text-[12px] text-inkMuted tabular-nums">
                    Belum ada bahan yang diisi stok fisiknya.
                  </div>
                  <button type="button" id="btn-apply-opname" class="ls-btn-primary ls-spring-press shrink-0" disabled>
                    <i data-lucide="check-check" class="w-4 h-4" aria-hidden="true"></i>
                    <span>Terapkan Hasil Opname</span>
                  </button>
                </div>
              </section>
            </div>
          `
      }

      <!-- Riwayat Waste & Opname Terbaru -->
      <section class="ls-bento-tile p-5 space-y-3">
        <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-borderDefault">
          <div>
            <h2 class="text-[14.5px] font-semibold text-ink">Riwayat Waste &amp; Penyesuaian Opname</h2>
            <p class="text-[12px] text-inkMuted">Catatan kronologis untuk evaluasi efisiensi dapur.</p>
          </div>
          <span class="ls-pill ls-pill-neutral tabular-nums">${logs.length} catatan</span>
        </div>

        ${
          logs.length === 0
            ? `<p class="text-[13px] text-inkMuted text-center py-5">Belum ada catatan waste atau selisih stock opname.</p>`
            : `<div class="divide-y divide-borderDefault">
                ${logs
                  .slice(0, 15)
                  .map(
                    (item) => `
                      <div class="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div class="min-w-0">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <p class="text-[13px] font-semibold text-ink">${escapeHtml(item.ingredientName)}</p>
                            <span class="ls-pill ${item.type === 'opname' ? 'ls-pill-waspada' : 'ls-pill-boncos'} !text-[10.5px] !py-0">
                              ${escapeHtml(item.reason)}
                            </span>
                          </div>
                          <p class="text-[11.5px] text-inkMuted tabular-nums mt-0.5">
                            ${formatDate(item.date, 'full')} &bull; ${formatNumber(Math.abs(item.qty))} ${escapeHtml(item.unit)}
                            ${item.note ? ` &bull; ${escapeHtml(item.note)}` : ''}
                          </p>
                        </div>
                        <div class="flex items-center gap-2.5 shrink-0">
                          <span class="text-[13px] font-bold ${item.lossValue > 0 ? 'text-danger' : 'text-brand'} tabular-nums">
                            ${item.lossValue > 0 ? `-${formatRupiah(item.lossValue)}` : formatRupiah(0)}
                          </span>
                          <button type="button" data-delete-waste="${escapeHtml(item.id)}" class="w-8 h-8 rounded-[8px] text-inkMuted hover:bg-dangerSoft hover:text-danger flex items-center justify-center" title="Hapus catatan log" aria-label="Hapus catatan">
                            <i data-lucide="trash-2" class="w-3.5 h-3.5" aria-hidden="true"></i>
                          </button>
                        </div>
                      </div>
                    `
                  )
                  .join('')}
              </div>`
        }
      </section>
    </div>
  `;

  refreshIcons();

  // Waste form live preview
  const ingSelect = container.querySelector('#waste-ingredient-select');
  const qtyInput = container.querySelector('#waste-qty-input');
  const unitLabel = container.querySelector('#waste-unit-label');
  const lossPreview = container.querySelector('#waste-loss-preview');

  const updateWastePreview = () => {
    const opt = ingSelect?.selectedOptions?.[0];
    const unit = opt?.dataset.unit || '';
    const cost = safeNum(opt?.dataset.cost, 0);
    const qty = Math.max(0, safeNum(qtyInput?.value, 0));
    if (unitLabel) unitLabel.textContent = unit;
    if (lossPreview) lossPreview.textContent = formatRupiah(Math.round(qty * cost));
  };

  ingSelect?.addEventListener('change', updateWastePreview);
  qtyInput?.addEventListener('input', updateWastePreview);
  updateWastePreview();

  container.querySelector('#form-record-waste')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ingId = ingSelect?.value;
    const ing = ingredients.find((i) => i.id === ingId);
    const qty = safeNum(qtyInput?.value, 0);
    const reason = container.querySelector('#waste-reason-select')?.value || 'Basi / Kedaluwarsa';
    const note = container.querySelector('#waste-note-input')?.value || '';

    if (!ing || qty <= 0) {
      showToast('Masukkan jumlah bahan terbuang yang valid.', 'warning');
      return;
    }

    const nextStock = Math.max(0, round2(safeNum(ing.stock, 0) - qty));
    const lossValue = Math.round(qty * safeNum(ing.unitCost, 0));

    await put('ingredients', {
      ...ing,
      stock: nextStock,
      updatedAt: new Date().toISOString(),
    });

    appendWasteLog({
      type: 'waste',
      ingredientId: ing.id,
      ingredientName: ing.name,
      qty,
      unit: ing.usageUnit || '',
      lossValue,
      reason,
      note,
    });

    showToast(`Waste "${ing.name}" dicatat (-${formatRupiah(lossValue)}). Stok diperbarui.`);
    if (onMutated) await onMutated();
  });

  // Stock Opname search
  container.querySelector('#opname-search-input')?.addEventListener('input', (e) => {
    opnameSearch = e.target.value || '';
    renderOpnameWasteTab(container, { onMutated });
  });

  // Stock Opname live diff calculation
  const opnameInputs = Array.from(container.querySelectorAll('[data-opname-input]'));
  const summaryLine = container.querySelector('#opname-summary-line');
  const applyBtn = container.querySelector('#btn-apply-opname');

  const recomputeOpnameSummary = () => {
    let changedCount = 0;
    let totalShortageRp = 0;

    opnameInputs.forEach((inp) => {
      const id = inp.dataset.opnameInput;
      const sysStock = safeNum(inp.dataset.sysStock, 0);
      const unitCost = safeNum(inp.dataset.unitCost, 0);
      const unit = inp.dataset.unit || '';
      const diffEl = container.querySelector(`[data-opname-diff="${CSS.escape(id)}"]`);

      if (inp.value === '' || inp.value === null) {
        if (diffEl) {
          diffEl.className = 'text-[11.5px] text-inkMuted';
          diffEl.textContent = '—';
        }
        return;
      }

      const phys = Math.max(0, safeNum(inp.value, 0));
      const diff = round2(phys - sysStock);
      changedCount += 1;
      const diffRp = Math.round(diff * unitCost);
      if (diff < 0) totalShortageRp += Math.abs(diffRp);

      if (diffEl) {
        if (diff === 0) {
          diffEl.className = 'text-[11.5px] font-semibold text-brand';
          diffEl.textContent = 'Sesuai';
        } else if (diff > 0) {
          diffEl.className = 'text-[11.5px] font-semibold text-brand';
          diffEl.textContent = `+${formatNumber(diff)} ${unit}`;
        } else {
          diffEl.className = 'text-[11.5px] font-semibold text-danger';
          diffEl.textContent = `${formatNumber(diff)} ${unit} (-${formatRupiah(Math.abs(diffRp))})`;
        }
      }
    });

    if (applyBtn) applyBtn.disabled = changedCount === 0;
    if (summaryLine) {
      if (changedCount === 0) {
        summaryLine.textContent = 'Belum ada bahan yang diisi stok fisiknya.';
      } else if (totalShortageRp > 0) {
        summaryLine.innerHTML = `<strong class="text-ink">${changedCount} bahan</strong> diperiksa &bull; Selisih hilang: <strong class="text-danger">-${formatRupiah(totalShortageRp)}</strong>`;
      } else {
        summaryLine.innerHTML = `<strong class="text-ink">${changedCount} bahan</strong> siap disesuaikan &bull; <strong class="text-brand">Tidak ada selisih minus</strong>`;
      }
    }
  };

  opnameInputs.forEach((inp) => inp.addEventListener('input', recomputeOpnameSummary));

  applyBtn?.addEventListener('click', async () => {
    const updates = [];
    opnameInputs.forEach((inp) => {
      if (inp.value === '' || inp.value === null) return;
      const id = inp.dataset.opnameInput;
      const ing = ingredients.find((i) => i.id === id);
      if (!ing) return;
      const phys = Math.max(0, round2(safeNum(inp.value, 0)));
      const diff = round2(phys - safeNum(ing.stock, 0));
      updates.push({ ing, phys, diff });
    });

    if (updates.length === 0) return;

    applyBtn.disabled = true;
    for (const u of updates) {
      await put('ingredients', {
        ...u.ing,
        stock: u.phys,
        updatedAt: new Date().toISOString(),
      });
      if (u.diff < 0) {
        appendWasteLog({
          type: 'opname',
          ingredientId: u.ing.id,
          ingredientName: u.ing.name,
          qty: Math.abs(u.diff),
          unit: u.ing.usageUnit || '',
          lossValue: Math.round(Math.abs(u.diff) * safeNum(u.ing.unitCost, 0)),
          reason: 'Selisih Stock Opname',
          note: `Stok sistem ${formatNumber(u.ing.stock)} → fisik ${formatNumber(u.phys)}`,
        });
      }
    }

    showToast(`Stock Opname selesai! ${updates.length} stok bahan baku berhasil diperbarui.`);
    if (onMutated) await onMutated();
  });

  // Delete waste log entry (audit cleanup only, does not alter current stock)
  container.querySelectorAll('[data-delete-waste]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.deleteWaste;
      deleteWasteLog(id);
      showToast('Catatan riwayat dihapus.', 'info');
      renderOpnameWasteTab(container, { onMutated });
    });
  });
}
