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

// =========================================================
// 4. WHITE-LABEL DIGITAL RECEIPT PNG (TANPA WATERMARK)
// =========================================================

function loadImageAsync(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const test = `${cur} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test;
    } else {
      lines.push(cur);
      cur = words[i];
    }
  }
  lines.push(cur);
  return lines;
}

/**
 * Render a crisp, high-DPI (2x) White-Label Digital Receipt PNG (ZERO watermark)
 * ready to share directly to customer WhatsApp or download.
 */
export async function renderReceiptToPngBlob(tx, settings) {
  const bizName = String(settings?.businessName || 'Usaha Kuliner').trim();
  const phone = String(settings?.phone || '').trim();
  const storedLogo = getStoredBusinessLogo();
  const logoImg = await loadImageAsync(storedLogo);

  const isKasbon = !tx.isPaid;
  const changeAmount =
    tx.paymentMethod === 'Tunai' && safeNum(tx.cashReceived, 0) > safeNum(tx.totalRevenue, 0)
      ? safeNum(tx.cashReceived, 0) - safeNum(tx.totalRevenue, 0)
      : 0;

  const scale = 2;
  const W = 420;
  const padX = 28;
  const contentW = W - padX * 2;
  const items = Array.isArray(tx.items) ? tx.items : [];

  // Measure height first
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  mCtx.font = '600 14px Poppins, system-ui, sans-serif';

  let itemBlockH = 0;
  const itemRows = items.map((item) => {
    const nameLines = wrapCanvasText(mCtx, item.name || 'Item', contentW - 10);
    const rowH = nameLines.length * 18 + 24;
    itemBlockH += rowH;
    return {
      item,
      nameLines,
      subtotal: Math.round(safeNum(item.price, 0) * safeNum(item.qty, 0)),
    };
  });

  const logoH = logoImg ? 76 : 0;
  const phoneH = phone ? 18 : 0;
  const custH = tx.customerName ? 22 : 0;
  const changeH = changeAmount > 0 ? 22 : 0;
  const H = 132 + logoH + phoneH + 84 + custH + Math.max(40, itemBlockH) + 114 + changeH + 56;

  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  // Subtle warm background frame
  ctx.fillStyle = '#F7F5F0';
  ctx.fillRect(0, 0, W, H);

  // Crisp white receipt card
  const cardX = 12;
  const cardY = 12;
  const cardW = W - 24;
  const cardH = H - 24;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E7E5E0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.stroke();

  // Top emerald accent bar inside card
  ctx.fillStyle = '#047857';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, 7, [16, 16, 0, 0]);
  ctx.fill();

  let y = cardY + 30;

  // Optional custom business logo
  if (logoImg) {
    const maxLogo = 58;
    const ratio = Math.min(maxLogo / logoImg.width, maxLogo / logoImg.height, 1);
    const lw = Math.round(logoImg.width * ratio);
    const lh = Math.round(logoImg.height * ratio);
    ctx.drawImage(logoImg, (W - lw) / 2, y, lw, lh);
    y += lh + 14;
  }

  // Business Name
  ctx.fillStyle = '#18181B';
  ctx.font = '700 18px Poppins, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(bizName, W / 2, y);
  y += 20;

  if (phone) {
    ctx.fillStyle = '#52525B';
    ctx.font = '500 12px Poppins, system-ui, sans-serif';
    ctx.fillText(`WA: ${phone}`, W / 2, y);
    y += 18;
  }

  // Status pill
  const pillText = isKasbon ? 'TAGIHAN / KASBON' : 'STRUK PEMBAYARAN LUNAS';
  ctx.font = '700 10.5px Poppins, system-ui, sans-serif';
  const pillW = ctx.measureText(pillText).width + 24;
  ctx.fillStyle = isKasbon ? '#FEF3C7' : '#ECFDF5';
  ctx.beginPath();
  ctx.roundRect((W - pillW) / 2, y + 2, pillW, 22, 11);
  ctx.fill();
  ctx.fillStyle = isKasbon ? '#B45309' : '#047857';
  ctx.fillText(pillText, W / 2, y + 17);
  y += 38;

  // Dashed divider helper
  const drawDashed = (posY) => {
    ctx.save();
    ctx.strokeStyle = '#D6D3CD';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padX, posY);
    ctx.lineTo(W - padX, posY);
    ctx.stroke();
    ctx.restore();
  };

  drawDashed(y);
  y += 20;

  // Metadata rows
  const drawMetaRow = (label, value) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#71717A';
    ctx.font = '500 12px Poppins, system-ui, sans-serif';
    ctx.fillText(label, padX, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#18181B';
    ctx.font = '600 12px Poppins, system-ui, sans-serif';
    ctx.fillText(value, W - padX, y);
    y += 21;
  };

  drawMetaRow('Tanggal', formatDate(tx.date, 'full'));
  drawMetaRow('Channel', getChannelLabel(tx.channel));
  if (tx.customerName) {
    drawMetaRow('Pelanggan', String(tx.customerName));
  }

  y += 2;
  drawDashed(y);
  y += 22;

  // Itemized lines
  itemRows.forEach(({ item, nameLines, subtotal }) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#18181B';
    ctx.font = '600 13.5px Poppins, system-ui, sans-serif';
    nameLines.forEach((line) => {
      ctx.fillText(line, padX, y);
      y += 18;
    });

    ctx.fillStyle = '#71717A';
    ctx.font = '500 12px Poppins, system-ui, sans-serif';
    ctx.fillText(`${item.qty} x ${formatRupiah(item.price)}`, padX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#18181B';
    ctx.font = '600 13px Poppins, system-ui, sans-serif';
    ctx.fillText(formatRupiah(subtotal), W - padX, y);
    y += 24;
  });

  y += 2;
  drawDashed(y);
  y += 26;

  // Total & Payment
  ctx.textAlign = 'left';
  ctx.fillStyle = '#18181B';
  ctx.font = '700 15px Poppins, system-ui, sans-serif';
  ctx.fillText('TOTAL BAYAR', padX, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#047857';
  ctx.font = '700 18px Poppins, system-ui, sans-serif';
  ctx.fillText(formatRupiah(tx.totalRevenue), W - padX, y);
  y += 26;

  const paidAmt = isKasbon
    ? 'Belum Lunas'
    : formatRupiah(
        tx.paymentMethod === 'Tunai' && safeNum(tx.cashReceived, 0) > 0
          ? tx.cashReceived
          : tx.totalRevenue
      );
  drawMetaRow(`Metode (${tx.paymentMethod || 'Tunai'})`, paidAmt);
  if (changeAmount > 0) {
    drawMetaRow('Kembalian', formatRupiah(changeAmount));
  }

  y += 6;
  drawDashed(y);
  y += 26;

  // Clean watermark-free thank you footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#52525B';
  ctx.font = '500 12px Poppins, system-ui, sans-serif';
  ctx.fillText('Terima kasih atas pesanan Anda!', W / 2, y);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const slug = bizName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'toko';
  const fileName = `struk-${slug}-${new Date(tx.date || Date.now()).toISOString().slice(0, 10)}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });
  return { blob, file, fileName };
}

/**
 * Share white-label PNG receipt via Web Share API (mobile WA) or download cleanly on desktop.
 */
export async function shareOrDownloadReceiptPng(tx, settings) {
  const { blob, file, fileName } = await renderReceiptToPngBlob(tx, settings);

  if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: `Struk ${settings?.businessName || 'Pembayaran'}`,
        files: [file],
      });
      return { method: 'share' };
    } catch (err) {
      if (err && err.name === 'AbortError') return { cancelled: true };
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { method: 'download' };
}

// =========================================================
// 5. DIRECT WEB BLUETOOTH ESC/POS 58mm THERMAL PRINTER
// =========================================================

const BT_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
];

function padRightLeft(left, right, width = 32) {
  const l = String(left || '').replace(/[^\x20-\x7E]/g, '');
  const r = String(right || '').replace(/[^\x20-\x7E]/g, '');
  const space = Math.max(1, width - l.length - r.length);
  return `${l}${' '.repeat(space)}${r}`.slice(0, width);
}

function buildEscPosReceiptBytes(tx, settings) {
  const encoder = new TextEncoder();
  const chunks = [];
  const pushBytes = (arr) => chunks.push(new Uint8Array(arr));
  const pushText = (str) => chunks.push(encoder.encode(`${String(str).replace(/[^\x20-\x7E\n]/g, '')}\n`));

  const bizName = String(settings?.businessName || 'Usaha Kuliner').trim().toUpperCase();
  const phone = String(settings?.phone || '').trim();
  const isKasbon = !tx.isPaid;
  const changeAmount =
    tx.paymentMethod === 'Tunai' && safeNum(tx.cashReceived, 0) > safeNum(tx.totalRevenue, 0)
      ? safeNum(tx.cashReceived, 0) - safeNum(tx.totalRevenue, 0)
      : 0;

  // ESC @ (Init)
  pushBytes([0x1b, 0x40]);
  // Center + Bold + Double Height for Business Name
  pushBytes([0x1b, 0x61, 0x01, 0x1b, 0x45, 0x01, 0x1d, 0x21, 0x01]);
  pushText(bizName.slice(0, 32));
  // Normal size + Bold off
  pushBytes([0x1d, 0x21, 0x00, 0x1b, 0x45, 0x00]);
  if (phone) pushText(`WA: ${phone}`);
  pushText('--------------------------------');

  // Left align metadata
  pushBytes([0x1b, 0x61, 0x00]);
  pushText(padRightLeft('Tgl', formatDate(tx.date, 'full')));
  pushText(padRightLeft('Channel', getChannelLabel(tx.channel)));
  if (tx.customerName) pushText(padRightLeft('Pelanggan', tx.customerName));
  pushText('--------------------------------');

  // Items
  (tx.items || []).forEach((item) => {
    const subtotal = Math.round(safeNum(item.price, 0) * safeNum(item.qty, 0));
    pushText(String(item.name || 'Item').slice(0, 32));
    pushText(padRightLeft(`  ${item.qty} x ${formatRupiah(item.price)}`, formatRupiah(subtotal)));
  });

  pushText('--------------------------------');
  // Bold Total
  pushBytes([0x1b, 0x45, 0x01]);
  pushText(padRightLeft('TOTAL', formatRupiah(tx.totalRevenue)));
  pushBytes([0x1b, 0x45, 0x00]);

  const paidStr = isKasbon
    ? 'BELUM LUNAS'
    : formatRupiah(
        tx.paymentMethod === 'Tunai' && safeNum(tx.cashReceived, 0) > 0
          ? tx.cashReceived
          : tx.totalRevenue
      );
  pushText(padRightLeft(`Bayar (${tx.paymentMethod || 'Tunai'})`, paidStr));
  if (changeAmount > 0) {
    pushText(padRightLeft('Kembali', formatRupiah(changeAmount)));
  }

  pushText('--------------------------------');
  pushBytes([0x1b, 0x61, 0x01]);
  pushText('Terima kasih sudah berkunjung!');
  // Feed 3 lines & partial cut
  pushBytes([0x1b, 0x64, 0x03, 0x1d, 0x56, 0x41, 0x03]);

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  chunks.forEach((c) => {
    merged.set(c, offset);
    offset += c.length;
  });
  return merged;
}

/**
 * Print 58mm ESC/POS receipt directly via Web Bluetooth API (Chrome Android / Desktop).
 */
export async function printReceiptViaWebBluetooth(tx, settings) {
  if (typeof navigator === 'undefined' || !navigator.bluetooth) {
    throw new Error(
      'Browser ini belum mendukung Web Bluetooth (misal Safari iOS). Gunakan Chrome Android/Desktop, atau klik tombol "Struk 58mm" untuk cetak lewat print standar.'
    );
  }

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BT_PRINTER_SERVICES,
  });

  const server = await device.gatt.connect();
  let writeChar = null;

  for (const svcUuid of BT_PRINTER_SERVICES) {
    try {
      const service = await server.getPrimaryService(svcUuid);
      const chars = await service.getCharacteristics();
      writeChar = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (writeChar) break;
    } catch {
      // try next known printer service UUID
    }
  }

  if (!writeChar) {
    try {
      const allSvcs = await server.getPrimaryServices();
      for (const svc of allSvcs) {
        const chars = await svc.getCharacteristics();
        writeChar = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
        if (writeChar) break;
      }
    } catch {
      // ignore discovery fallback error
    }
  }

  if (!writeChar) {
    try {
      device.gatt.disconnect();
    } catch {
      // ignore
    }
    throw new Error('Printer Bluetooth terhubung tetapi tidak ditemukan channel tulis ESC/POS. Coba gunakan tombol "Struk 58mm".');
  }

  const payload = buildEscPosReceiptBytes(tx, settings);
  const chunkSize = 100;
  for (let i = 0; i < payload.length; i += chunkSize) {
    const slice = payload.slice(i, i + chunkSize);
    if (writeChar.properties.writeWithoutResponse) {
      await writeChar.writeValueWithoutResponse(slice);
    } else {
      await writeChar.writeValue(slice);
    }
  }

  window.setTimeout(() => {
    try {
      if (device.gatt.connected) device.gatt.disconnect();
    } catch {
      // ignore
    }
  }, 500);

  return { deviceName: device.name || 'Printer Bluetooth' };
}
