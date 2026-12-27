/**
 * LabaSaji High-End F&B Operations Module (Strictly Additive):
 * 1. Shift Kasir & Rekonsiliasi Laci Uang (Cash Drawer Opening/Closing & Variance)
 * 2. Waste / Bahan Basi Logs & Stock Opname History
 * 3. Thermal Receipt (58mm / 80mm) Print Builder
 *
 * Stored in isolated localStorage keys so IndexedDB v1 schema remains 100% untouched.
 */

import { safeNum } from './hppEngine.js';
import { getStoredBusinessLogo } from './storeExtras.js';
import {
  escapeHtml,
  formatRupiah,
  formatDate,
  getChannelLabel,
  generateId,
} from './utils.js';

const SHIFTS_STORAGE_KEY = 'labasaji_shifts_v1';
const WASTE_STORAGE_KEY = 'labasaji_waste_logs_v1';

// =========================================================
// 1. SHIFT KASIR & REKONSILIASI LACI UANG
// =========================================================

export function getShiftState() {
  try {
    const raw = window.localStorage.getItem(SHIFTS_STORAGE_KEY);
    if (!raw) return { activeShift: null, history: [] };
    const parsed = JSON.parse(raw);
    return {
      activeShift: parsed?.activeShift && typeof parsed.activeShift === 'object' ? parsed.activeShift : null,
      history: Array.isArray(parsed?.history) ? parsed.history : [],
    };
  } catch {
    return { activeShift: null, history: [] };
  }
}

function saveShiftState(state) {
  try {
    window.localStorage.setItem(SHIFTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors gracefully
  }
}

export function openCashierShift({ cashierName = 'Kasir', openingCash = 0 } = {}) {
  const cleanName = String(cashierName || '').trim() || 'Kasir';
  const cleanOpening = Math.max(0, Math.round(safeNum(openingCash, 0)));
  const state = getShiftState();
  const activeShift = {
    id: generateId('shift'),
    cashierName: cleanName,
    openingCash: cleanOpening,
    openedAt: new Date().toISOString(),
  };
  saveShiftState({ ...state, activeShift });
  return activeShift;
}

export function computeShiftSummary(activeShift, transactions = [], expenses = []) {
  if (!activeShift) return null;
  const startMs = new Date(activeShift.openedAt).getTime() || 0;

  const shiftTx = (transactions || []).filter((tx) => {
    const t = new Date(tx.date).getTime();
    return Number.isFinite(t) && t >= startMs;
  });

  const shiftExpenses = (expenses || []).filter((exp) => {
    const t = new Date(exp.date).getTime();
    return Number.isFinite(t) && t >= startMs;
  });

  let cashSales = 0;
  let qrisSales = 0;
  let transferSales = 0;
  let kasbonSales = 0;
  let totalSales = 0;

  shiftTx.forEach((tx) => {
    const rev = Math.max(0, Math.round(safeNum(tx.totalRevenue, 0)));
    totalSales += rev;
    if (tx.isPaid === false || tx.paymentMethod === 'Kasbon') {
      kasbonSales += rev;
    } else if (tx.paymentMethod === 'QRIS') {
      qrisSales += rev;
    } else if (tx.paymentMethod === 'Transfer') {
      transferSales += rev;
    } else {
      cashSales += rev;
    }
  });

  const totalShiftExpenses = shiftExpenses.reduce(
    (sum, exp) => sum + Math.max(0, Math.round(safeNum(exp.amount, 0))),
    0
  );

  const openingCash = Math.max(0, Math.round(safeNum(activeShift.openingCash, 0)));
  const expectedCash = openingCash + cashSales - totalShiftExpenses;

  return {
    txCount: shiftTx.length,
    openingCash,
    cashSales,
    qrisSales,
    transferSales,
    nonCashSales: qrisSales + transferSales,
    kasbonSales,
    totalSales,
    totalShiftExpenses,
    expectedCash,
  };
}

export function closeCashierShift({ actualCash = 0, note = '', transactions = [], expenses = [] } = {}) {
  const state = getShiftState();
  if (!state.activeShift) {
    throw new Error('Tidak ada shift kasir yang sedang aktif.');
  }

  const summary = computeShiftSummary(state.activeShift, transactions, expenses);
  const cleanActual = Math.max(0, Math.round(safeNum(actualCash, 0)));
  const variance = cleanActual - summary.expectedCash;

  const closedRecord = {
    ...state.activeShift,
    closedAt: new Date().toISOString(),
    actualCash: cleanActual,
    expectedCash: summary.expectedCash,
    variance,
    note: String(note || '').trim(),
    summary,
  };

  const nextHistory = [closedRecord, ...state.history].slice(0, 50);
  saveShiftState({ activeShift: null, history: nextHistory });
  return closedRecord;
}

export function buildShiftClosingWaText(shiftRecord, settings) {
  const bizName = settings?.businessName || 'Usaha Kuliner';
  const s = shiftRecord.summary || {};
  const variance = Number(shiftRecord.variance) || 0;
  const varianceLabel =
    variance === 0
      ? 'PAS (Rp 0)'
      : variance > 0
        ? `LEBIH +${formatRupiah(variance)}`
        : `MINUS -${formatRupiah(Math.abs(variance))}`;

  const lines = [
    `*LAPORAN TUTUP SHIFT KASIR — ${bizName}*`,
    `Kasir: ${shiftRecord.cashierName || 'Kasir'}`,
    `Buka: ${formatDate(shiftRecord.openedAt, 'full')}`,
    `Tutup: ${formatDate(shiftRecord.closedAt, 'full')}`,
    `--------------------------------`,
    `Total Transaksi: ${s.txCount || 0} trx`,
    `Total Omzet Shift: ${formatRupiah(s.totalSales || 0)}`,
    `- Tunai: ${formatRupiah(s.cashSales || 0)}`,
    `- QRIS: ${formatRupiah(s.qrisSales || 0)}`,
    `- Transfer: ${formatRupiah(s.transferSales || 0)}`,
    `- Kasbon: ${formatRupiah(s.kasbonSales || 0)}`,
    ``,
    `*Rekonsiliasi Laci Kasir:*`,
    `- Modal Awal Laci: ${formatRupiah(s.openingCash || 0)}`,
    `- Penjualan Tunai: +${formatRupiah(s.cashSales || 0)}`,
    `- Pengeluaran Shift: -${formatRupiah(s.totalShiftExpenses || 0)}`,
    `- Uang Seharusnya: ${formatRupiah(shiftRecord.expectedCash || 0)}`,
    `- Uang Fisik Dihitung: ${formatRupiah(shiftRecord.actualCash || 0)}`,
    `- *Selisih Laci: ${varianceLabel}*`,
  ];

  if (shiftRecord.note) {
    lines.push(``, `Catatan: ${shiftRecord.note}`);
  }
  lines.push(`--------------------------------`, `Dicatat otomatis via LabaSaji`);
  return lines.join('\n');
}

// =========================================================
// 2. WASTE / BAHAN BASI & STOCK OPNAME LOGS
// =========================================================

export const WASTE_REASONS = [
  'Basi / Kedaluwarsa',
  'Tumpah / Salah Buat',
  'Susut Dapur',
  'Konsumsi Staf',
  'Selisih Stock Opname',
];

export function getWasteLogs() {
  try {
    const raw = window.localStorage.getItem(WASTE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveWasteLogs(logs) {
  try {
    window.localStorage.setItem(WASTE_STORAGE_KEY, JSON.stringify(logs.slice(0, 200)));
  } catch {
    // ignore storage errors
  }
}

export function appendWasteLog(entry) {
  const logs = getWasteLogs();
  const record = {
    id: generateId('waste'),
    date: new Date().toISOString(),
    type: entry.type === 'opname' ? 'opname' : 'waste',
    ingredientId: entry.ingredientId || '',
    ingredientName: String(entry.ingredientName || 'Bahan').trim(),
    qty: safeNum(entry.qty, 0),
    unit: String(entry.unit || '').trim(),
    lossValue: Math.round(safeNum(entry.lossValue, 0)),
    reason: String(entry.reason || 'Basi / Kedaluwarsa').trim(),
    note: String(entry.note || '').trim(),
  };
  saveWasteLogs([record, ...logs]);
  return record;
}

export function deleteWasteLog(id) {
  const logs = getWasteLogs().filter((item) => item.id !== id);
  saveWasteLogs(logs);
  return logs;
}

export function getMonthlyWasteSummary(logs = null) {
  const all = Array.isArray(logs) ? logs : getWasteLogs();
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  const monthly = all.filter((item) => {
    const d = new Date(item.date);
    return d.getFullYear() === y && d.getMonth() === m;
  });

  const totalLoss = monthly.reduce((sum, item) => sum + Math.max(0, safeNum(item.lossValue, 0)), 0);
  const wasteCount = monthly.filter((i) => i.type === 'waste').length;
  const opnameCount = monthly.filter((i) => i.type === 'opname').length;

  return {
    monthlyLogs: monthly,
    totalLoss,
    wasteCount,
    opnameCount,
  };
}

// =========================================================
// 3. THERMAL RECEIPT (58mm / 80mm) PRINT BUILDER
// =========================================================

export function buildThermalReceiptHtml(tx, settings, { paperWidth = '58mm' } = {}) {
  const widthCss = paperWidth === '80mm' ? '80mm' : '58mm';
  const bizName = settings?.businessName || 'LabaSaji';
  const storedLogo = getStoredBusinessLogo();
  const isKasbon = !tx.isPaid;
  const changeAmount =
    tx.paymentMethod === 'Tunai' && safeNum(tx.cashReceived, 0) > safeNum(tx.totalRevenue, 0)
      ? safeNum(tx.cashReceived, 0) - safeNum(tx.totalRevenue, 0)
      : 0;

  const itemsHtml = (tx.items || [])
    .map((item) => {
      const subtotal = Math.round(safeNum(item.price, 0) * safeNum(item.qty, 0));
      const variantLine = item.variantName
        ? `<div style="font-size:10px;color:#444;padding-left:6px;">+ ${escapeHtml(item.variantName)}</div>`
        : '';
      return `
        <div style="margin-bottom:5px;">
          <div style="font-weight:600;word-break:break-word;">${escapeHtml(item.name)}</div>
          ${variantLine}
          <div style="display:flex;justify-content:space-between;font-size:11px;">
            <span>${item.qty} x ${formatRupiah(item.price)}</span>
            <span style="font-weight:600;">${formatRupiah(subtotal)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div style="width:${widthCss};max-width:100%;margin:0 auto;padding:8px 6px;background:#fff;color:#111;font-family:'Courier New',Courier,monospace;font-size:11.5px;line-height:1.35;">
      <div style="text-align:center;margin-bottom:8px;">
        ${
          storedLogo
            ? `<img src="${escapeHtml(storedLogo)}" alt="Logo" style="max-width:52px;max-height:52px;object-fit:contain;margin:0 auto 4px;display:block;" />`
            : ''
        }
        <div style="font-size:14px;font-weight:700;text-transform:uppercase;">${escapeHtml(bizName)}</div>
        ${settings?.phone ? `<div style="font-size:10.5px;">WA: ${escapeHtml(settings.phone)}</div>` : ''}
      </div>

      <div style="border-top:1px dashed #222;border-bottom:1px dashed #222;padding:5px 0;margin-bottom:6px;font-size:10.5px;">
        <div style="display:flex;justify-content:space-between;">
          <span>Tgl</span>
          <span>${escapeHtml(formatDate(tx.date, 'full'))}</span>
        </div>
        <div style="display:flex;justify-content:space-between;">
          <span>Channel</span>
          <span>${escapeHtml(getChannelLabel(tx.channel))}</span>
        </div>
        ${
          tx.customerName
            ? `<div style="display:flex;justify-content:space-between;"><span>Pelanggan</span><span>${escapeHtml(tx.customerName)}</span></div>`
            : ''
        }
      </div>

      <div style="margin-bottom:6px;">
        ${itemsHtml}
      </div>

      <div style="border-top:1px dashed #222;padding-top:6px;margin-top:6px;">
        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;">
          <span>TOTAL</span>
          <span>${formatRupiah(tx.totalRevenue)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;margin-top:3px;">
          <span>Bayar (${escapeHtml(tx.paymentMethod || 'Tunai')})</span>
          <span>${isKasbon ? 'BELUM LUNAS' : formatRupiah(tx.paymentMethod === 'Tunai' && safeNum(tx.cashReceived, 0) > 0 ? tx.cashReceived : tx.totalRevenue)}</span>
        </div>
        ${
          changeAmount > 0
            ? `<div style="display:flex;justify-content:space-between;font-size:11px;margin-top:2px;">
                 <span>Kembali</span>
                 <span>${formatRupiah(changeAmount)}</span>
               </div>`
            : ''
        }
      </div>

      <div style="border-top:1px dashed #222;margin-top:8px;padding-top:6px;text-align:center;font-size:10.5px;">
        <div>Terima kasih sudah berkunjung!</div>
        <div style="font-size:9.5px;color:#555;margin-top:2px;">Struk dicetak via LabaSaji</div>
      </div>
    </div>
  `;
}

export function printThermalReceipt(tx, settings, { paperWidth = '58mm' } = {}) {
  let root = document.getElementById('print-sheet-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'print-sheet-root';
    document.body.appendChild(root);
  }
  root.innerHTML = buildThermalReceiptHtml(tx, settings, { paperWidth });
  window.print();
}
