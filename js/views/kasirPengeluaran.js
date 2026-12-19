/**
 * Kasir — Sub-Tab 2: Pengeluaran Harian
 * CRUD pengeluaran ke store `expenses` dengan ringkasan periode aktif & filter kategori.
 */

import { getAll, put, deleteById } from '../db.js';
import { EXPENSE_CATEGORIES } from '../opsEngine.js';
import { safeNum } from '../hppEngine.js';
import {
  escapeHtml,
  formatRupiah,
  formatDate,
  isWithinPeriod,
  getPeriodLabel,
  generateId,
  showToast,
  refreshIcons,
} from '../utils.js';

const expState = {
  category: 'all',
};

function openExpModal(modalId, contentHtml) {
  let modal = document.getElementById(modalId);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-4 bg-ink/40';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);
  }
  modal.innerHTML = contentHtml;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  refreshIcons();

  const handleEsc = (e) => {
    if (e.key === 'Escape') closeExpModal(modalId);
  };
  modal.onclick = (e) => {
    if (e.target === modal) closeExpModal(modalId);
  };
  document.addEventListener('keydown', handleEsc);
  modal._escHandler = handleEsc;
  return modal;
}

function closeExpModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  modal.innerHTML = '';
  document.body.style.overflow = '';
  if (modal._escHandler) {
    document.removeEventListener('keydown', modal._escHandler);
    modal._escHandler = null;
  }
}

function toLocalDateInputValue(isoString) {
  const d = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function openExpenseFormModal(existing, { onSaved }) {
  const isEdit = Boolean(existing);
  const initial = existing || {
    id: generateId('exp'),
    date: new Date().toISOString(),
    title: '',
    category: 'Belanja Bahan',
    amount: '',
    note: '',
  };

  // Ensure legacy categories from presets (e.g. "Operasional", "Bahan Baku") are selectable cleanly
  const catOptions = EXPENSE_CATEGORIES.includes(initial.category)
    ? EXPENSE_CATEGORIES
    : [initial.category, ...EXPENSE_CATEGORIES];

  const modal = openExpModal(
    'expense-form-modal',
    `
      <div class="ls-card w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 border-b border-borderDefault flex items-center justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold text-ink">${isEdit ? 'Edit Pengeluaran' : 'Catat Pengeluaran Baru'}</h2>
            <p class="text-[12px] text-inkMuted">Catat belanja bahan, operasional, gaji, atau biaya dapur lainnya.</p>
          </div>
          <button type="button" data-close-exp class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-subtle flex items-center justify-center" aria-label="Tutup">
            <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
          </button>
        </div>

        <form id="expense-form" class="p-5 overflow-y-auto space-y-4">
          <div>
            <label for="exp-title" class="block text-[12px] font-medium text-inkSecondary mb-1">Judul Pengeluaran *</label>
            <input id="exp-title" name="title" type="text" required maxlength="80" value="${escapeHtml(initial.title)}" class="ls-input" placeholder="Contoh: Beli Gas LPG 3kg &amp; Es Batu" />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="exp-category" class="block text-[12px] font-medium text-inkSecondary mb-1">Kategori</label>
              <select id="exp-category" name="category" class="ls-input">
                ${catOptions
                  .map((c) => `<option value="${escapeHtml(c)}" ${initial.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`)
                  .join('')}
              </select>
            </div>
            <div>
              <label for="exp-date" class="block text-[12px] font-medium text-inkSecondary mb-1">Tanggal *</label>
              <input id="exp-date" name="date" type="date" required value="${toLocalDateInputValue(initial.date)}" class="ls-input tabular-nums" />
            </div>
          </div>

          <div>
            <label for="exp-amount" class="block text-[12px] font-medium text-inkSecondary mb-1">Nominal (Rp) *</label>
            <input id="exp-amount" name="amount" type="number" required min="1" step="500" value="${initial.amount === '' ? '' : Number(initial.amount)}" class="ls-input tabular-nums" placeholder="50000" />
          </div>

          <div>
            <label for="exp-note" class="block text-[12px] font-medium text-inkSecondary mb-1">Catatan (Opsional)</label>
            <input id="exp-note" name="note" type="text" maxlength="140" value="${escapeHtml(initial.note || '')}" class="ls-input" placeholder="Contoh: Pasar pagi / supplier langganan" />
          </div>

          <div class="pt-3 border-t border-borderDefault flex items-center justify-end gap-2.5">
            <button type="button" data-close-exp class="ls-btn-secondary">Batal</button>
            <button type="submit" class="ls-btn-primary">${isEdit ? 'Simpan Perubahan' : 'Simpan Pengeluaran'}</button>
          </div>
        </form>
      </div>
    `
  );

  modal.querySelectorAll('[data-close-exp]').forEach((b) => b.addEventListener('click', () => closeExpModal('expense-form-modal')));

  const form = modal.querySelector('#expense-form');
  form.querySelector('#exp-title')?.focus();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    const amount = Math.round(safeNum(fd.get('amount'), 0));
    const dateStr = String(fd.get('date') || '').trim();

    if (!title) {
      showToast('Judul pengeluaran tidak boleh kosong.', 'warning');
      return;
    }
    if (amount <= 0) {
      showToast('Nominal pengeluaran harus lebih dari 0.', 'warning');
      return;
    }

    // Preserve current time if today, otherwise noon local time
    const now = new Date();
    const todayStr = toLocalDateInputValue(now.toISOString());
    const isoDate =
      dateStr === todayStr
        ? isEdit && existing.date
          ? existing.date
          : now.toISOString()
        : new Date(`${dateStr}T12:00:00`).toISOString();

    const payload = {
      id: initial.id,
      date: isoDate,
      title,
      category: String(fd.get('category') || 'Lainnya'),
      amount,
      note: String(fd.get('note') || '').trim(),
    };

    await put('expenses', payload);
    closeExpModal('expense-form-modal');
    showToast(isEdit ? 'Pengeluaran berhasil diperbarui.' : 'Pengeluaran berhasil dicatat.');
    await onSaved();
  });
}

function openDeleteExpenseModal(expense, { onDeleted }) {
  const modal = openExpModal(
    'expense-delete-modal',
    `
      <div class="ls-card w-full max-w-md overflow-hidden">
        <div class="p-5 space-y-3">
          <h3 class="text-[16px] font-semibold text-ink">Hapus Catatan Pengeluaran?</h3>
          <p class="text-[13px] text-inkSecondary">
            Anda akan menghapus <strong>${escapeHtml(expense.title)}</strong> senilai <strong class="tabular-nums">${formatRupiah(expense.amount)}</strong>.
          </p>
          <div class="pt-2 flex items-center justify-end gap-2">
            <button type="button" data-cancel-exp-del class="ls-btn-secondary">Batal</button>
            <button type="button" data-confirm-exp-del class="ls-btn-danger-solid">Hapus</button>
          </div>
        </div>
      </div>
    `
  );

  modal.querySelector('[data-cancel-exp-del]')?.addEventListener('click', () => closeExpModal('expense-delete-modal'));
  modal.querySelector('[data-confirm-exp-del]')?.addEventListener('click', async () => {
    await deleteById('expenses', expense.id);
    closeExpModal('expense-delete-modal');
    showToast('Catatan pengeluaran dihapus.', 'info');
    await onDeleted();
  });
}

/**
 * Render Sub-Tab 2: Pengeluaran Harian.
 */
export async function renderKasirPengeluaranTab(container, { period, onMutated }) {
  const allExpenses = await getAll('expenses');
  const periodExpenses = allExpenses
    .filter((exp) => isWithinPeriod(exp.date, period))
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  const periodTotal = periodExpenses.reduce((sum, e) => sum + safeNum(e.amount, 0), 0);
  const filtered = periodExpenses.filter((e) => expState.category === 'all' || e.category === expState.category);

  // Gather all categories present + standard categories
  const filterCategories = [...new Set([...EXPENSE_CATEGORIES, ...periodExpenses.map((e) => e.category).filter(Boolean)])];

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Summary & Action Bar -->
      <div class="grid grid-cols-1 md:grid-cols-12 gap-3 lg:gap-4">
        <article class="ls-card p-4 lg:p-5 md:col-span-5 flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[12px] font-medium text-inkMuted">Total Pengeluaran (${escapeHtml(getPeriodLabel(period))})</span>
            <span class="ls-pill ls-pill-neutral tabular-nums">${periodExpenses.length} catatan</span>
          </div>
          <p class="text-[28px] font-semibold text-ink tracking-tight leading-tight tabular-nums">${formatRupiah(periodTotal)}</p>
        </article>

        <div class="ls-card p-4 lg:p-5 md:col-span-7 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex-1">
            <label for="exp-filter-cat" class="block text-[12px] font-medium text-inkSecondary mb-1">Filter Kategori</label>
            <select id="exp-filter-cat" class="ls-input">
              <option value="all" ${expState.category === 'all' ? 'selected' : ''}>Semua Kategori (${periodExpenses.length})</option>
              ${filterCategories
                .map((c) => `<option value="${escapeHtml(c)}" ${expState.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`)
                .join('')}
            </select>
          </div>
          <button type="button" id="btn-add-expense" class="ls-btn-primary shrink-0 sm:self-end">
            <i data-lucide="plus" class="w-4 h-4" aria-hidden="true"></i>
            <span>Catat Pengeluaran</span>
          </button>
        </div>
      </div>

      <!-- Expense List -->
      ${
        filtered.length === 0
          ? `
            <div class="ls-card p-8 text-center">
              <p class="text-[15px] font-semibold text-ink">Belum ada pengeluaran pada periode ${escapeHtml(getPeriodLabel(period))}</p>
              <p class="text-[13px] text-inkSecondary mt-1">Catat belanja bahan, gas, listrik, atau biaya operasional harian agar arus kas tetap terkontrol.</p>
              <button type="button" id="btn-add-expense-empty" class="ls-btn-primary mt-4">
                <i data-lucide="plus" class="w-4 h-4" aria-hidden="true"></i>
                <span>Catat Pengeluaran</span>
              </button>
            </div>
          `
          : `
            <div class="ls-card overflow-hidden">
              <div class="divide-y divide-borderDefault">
                ${filtered
                  .map(
                    (exp) => `
                      <div class="px-4 lg:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-subtle/30 transition-colors">
                        <div class="min-w-0">
                          <div class="flex items-center gap-2 flex-wrap">
                            <p class="text-[14px] font-semibold text-ink truncate">${escapeHtml(exp.title)}</p>
                            <span class="ls-pill ls-pill-neutral">${escapeHtml(exp.category || 'Lainnya')}</span>
                          </div>
                          <p class="text-[12px] text-inkMuted mt-0.5 tabular-nums">
                            ${formatDate(exp.date, 'full')}${exp.note ? ` &bull; ${escapeHtml(exp.note)}` : ''}
                          </p>
                        </div>
                        <div class="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <span class="text-[15px] font-semibold text-danger tabular-nums">-${formatRupiah(exp.amount)}</span>
                          <div class="flex items-center gap-1.5">
                            <button type="button" data-edit-exp="${escapeHtml(exp.id)}" class="ls-btn-secondary !min-h-[34px] px-2.5 text-[12px]" aria-label="Edit pengeluaran">
                              <i data-lucide="pencil" class="w-3.5 h-3.5" aria-hidden="true"></i>
                            </button>
                            <button type="button" data-del-exp="${escapeHtml(exp.id)}" class="ls-btn-danger !min-h-[34px] px-2.5 text-[12px]" aria-label="Hapus pengeluaran">
                              <i data-lucide="trash-2" class="w-3.5 h-3.5" aria-hidden="true"></i>
                            </button>
                          </div>
                        </div>
                      </div>
                    `
                  )
                  .join('')}
              </div>
            </div>
          `
      }
    </div>
  `;

  refreshIcons();

  container.querySelector('#exp-filter-cat')?.addEventListener('change', (e) => {
    expState.category = e.target.value;
    renderKasirPengeluaranTab(container, { period, onMutated });
  });

  const handleAdd = () => openExpenseFormModal(null, { onSaved: onMutated });
  container.querySelector('#btn-add-expense')?.addEventListener('click', handleAdd);
  container.querySelector('#btn-add-expense-empty')?.addEventListener('click', handleAdd);

  container.querySelectorAll('[data-edit-exp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const exp = allExpenses.find((e) => e.id === btn.dataset.editExp);
      if (exp) openExpenseFormModal(exp, { onSaved: onMutated });
    });
  });

  container.querySelectorAll('[data-del-exp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const exp = allExpenses.find((e) => e.id === btn.dataset.delExp);
      if (exp) openDeleteExpenseModal(exp, { onDeleted: onMutated });
    });
  });
}
