/**
 * LabaSaji Menu Catalog & Poster Generator (100% Zero-Server, Client-Side Canvas)
 * - Generates clean WhatsApp text catalog ready to copy/share to WA Status or PO groups.
 * - Generates high-resolution PNG Menu Posters in 2 styles:
 *   1. "Papan Menu Kafe (3 Kolom)" [DEFAULT]: 3-column category grid, compact "12k" prices,
 *      organic torn-ink top corners, bottom full-bleed real product photo strip (up to 4 photos),
 *      and floating WhatsApp pill badge.
 *   2. "Kartu 1 Kolom": Clean Emerald editorial card for smaller menus (3–6 items).
 * - 100% Honest Visuals: Displays ONLY real product photos uploaded by the owner (optional).
 */

import { safeNum } from './hppEngine.js';
import { getStoredBusinessLogo } from './storeExtras.js';
import {
  escapeHtml,
  formatRupiah,
  getChannelLabel,
  copyTextToClipboard,
  showToast,
  refreshIcons,
} from './utils.js';

const CATALOG_MODAL_ID = 'menu-catalog-poster-modal';

function getPrice(menu, channelKey) {
  const p = safeNum(menu?.prices?.[channelKey], 0);
  if (p > 0) return p;
  return safeNum(menu?.prices?.offline, 0);
}

/**
 * Format price in authentic Indonesian café shorthand (e.g. 12000 -> "12k", 12500 -> "12.5k").
 */
function formatShortPrice(amount) {
  const n = Math.max(0, Math.round(safeNum(amount, 0)));
  if (n >= 1000) {
    const k = n / 1000;
    const str = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, '');
    return `${str}k`;
  }
  return String(n);
}

/**
 * Format phone nicely for poster pill (e.g. "6281234567890" -> "0812-3456-7890").
 */
function formatDisplayPhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '0812-3456-7890';
  if (digits.startsWith('62')) digits = `0${digits.slice(2)}`;
  if (digits.length >= 10 && digits.length <= 13) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}`;
  }
  return digits;
}

function loadImg(src) {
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

let cachedCornerImgPromise = null;
function loadPosterCornerAsset() {
  if (!cachedCornerImgPromise) {
    cachedCornerImgPromise = loadImg('./assets/poster-header-corners.png');
  }
  return cachedCornerImgPromise;
}

function getCategorySortPriority(catName) {
  const c = String(catName || '').toLowerCase().trim();
  // Always put Additional / Add-on / Topping / Extra / Lainnya at the very end
  if (
    c.includes('additional') ||
    c.includes('add-on') ||
    c.includes('addon') ||
    c.includes('tambahan') ||
    c.includes('topping') ||
    c.includes('extra') ||
    c.includes('ekstra') ||
    c.includes('lainnya') ||
    c.includes('other')
  ) {
    return 99;
  }
  if (c.includes('non-coffee') || c.includes('non coffee') || c.includes('tea') || c.includes('teh') || c.includes('matcha') || c.includes('jus')) {
    return 20;
  }
  if (c.includes('coffee') || c.includes('kopi') || c.includes('signature') || c.includes('espresso') || c.includes('minuman') || c.includes('drink')) {
    return 10;
  }
  if (c.includes('food') || c.includes('makanan') || c.includes('rice') || c.includes('nasi') || c.includes('ayam') || c.includes('mie') || c.includes('paket') || c.includes('main')) {
    return 30;
  }
  if (c.includes('snack') || c.includes('cemilan') || c.includes('pastry') || c.includes('bakery') || c.includes('roti') || c.includes('kue') || c.includes('dessert')) {
    return 40;
  }
  return 50;
}

function groupMenusByCategory(menus = []) {
  const map = new Map();
  [...menus]
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'id'))
    .forEach((m) => {
      const cat = String(m.category || 'Menu Utama').trim() || 'Menu Utama';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(m);
    });
  return Array.from(map.entries()).sort((a, b) => {
    const diff = getCategorySortPriority(a[0]) - getCategorySortPriority(b[0]);
    if (diff !== 0) return diff;
    return a[0].localeCompare(b[0], 'id');
  });
}

export function buildWhatsAppMenuCatalogText({ menus = [], settings = {}, channelKey = 'offline', tagline = '' } = {}) {
  const bizName = String(settings?.businessName || 'Usaha Kuliner').trim();
  const phone = String(settings?.phone || '').trim();
  const groups = groupMenusByCategory(menus);

  const lines = [
    `*DAFTAR MENU — ${bizName.toUpperCase()}*`,
    channelKey !== 'offline' ? `Harga khusus ${getChannelLabel(channelKey)}` : '',
    tagline ? tagline.trim() : '',
    `--------------------------------`,
  ].filter(Boolean);

  groups.forEach(([cat, items]) => {
    lines.push(``, `*${cat.toUpperCase()}*`);
    items.forEach((m) => {
      const price = getPrice(m, channelKey);
      lines.push(`• ${m.name} — *${formatRupiah(price)}*`);
      if (Array.isArray(m.variants) && m.variants.length > 0) {
        const varSummary = m.variants
          .filter((v) => v?.name)
          .map((v) => `${v.name}${safeNum(v.extraPrice, 0) > 0 ? ` (+${formatRupiah(v.extraPrice)})` : ''}`)
          .join(', ');
        if (varSummary) lines.push(`  _Pilihan: ${varSummary}_`);
      }
    });
  });

  lines.push(``, `--------------------------------`);
  if (phone) {
    lines.push(`Pesan via WhatsApp: ${formatDisplayPhone(phone)}`);
  }
  lines.push(`Siap dipesan hari ini! Terima kasih.`);
  return lines.join('\n');
}

/**
 * Draw decorative torn-paper ink corners (top-left & top-right) matching the Café Board aesthetic.
 */
function drawTornInkCorners(ctx, W) {
  const drawLeftCorner = (pts, fill) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    pts.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };

  const drawRightCorner = (pts, fill) => {
    ctx.beginPath();
    ctx.moveTo(W, 0);
    pts.forEach(([x, y]) => ctx.lineTo(W - x, y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };

  // Outer soft gray torn-paper lip
  const outerPts = [
    [325, 0],
    [296, 36],
    [268, 52],
    [244, 86],
    [216, 118],
    [196, 134],
    [152, 116],
    [122, 134],
    [82, 124],
    [54, 152],
    [36, 186],
    [16, 224],
    [0, 248],
  ];
  // White torn edge highlight
  const midPts = [
    [306, 0],
    [276, 30],
    [248, 48],
    [224, 80],
    [202, 108],
    [182, 122],
    [144, 104],
    [114, 120],
    [76, 112],
    [44, 140],
    [22, 174],
    [0, 212],
  ];
  // Deep black ink fill
  const innerPts = [
    [292, 0],
    [264, 24],
    [238, 44],
    [212, 74],
    [194, 98],
    [176, 110],
    [140, 92],
    [110, 108],
    [74, 100],
    [40, 126],
    [16, 158],
    [0, 188],
  ];

  drawLeftCorner(outerPts, '#8E8E93');
  drawLeftCorner(midPts, '#F4F4F5');
  drawLeftCorner(innerPts, '#09090B');

  drawRightCorner(outerPts, '#8E8E93');
  drawRightCorner(midPts, '#F4F4F5');
  drawRightCorner(innerPts, '#09090B');
}

/**
 * Draw crisp vector WhatsApp green badge icon inside Canvas.
 */
function drawWhatsAppIcon(ctx, x, y, size) {
  ctx.save();
  // Green rounded square
  ctx.fillStyle = '#25D366';
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, size * 0.24);
  ctx.fill();

  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size * 0.33;

  // White speech bubble ring
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = size * 0.085;
  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.02, r, Math.PI * 0.72, Math.PI * 2.52);
  ctx.stroke();

  // Speech bubble tail (bottom-left)
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.72, cy + r * 0.56);
  ctx.lineTo(cx - r * 1.05, cy + r * 1.02);
  ctx.lineTo(cx - r * 0.35, cy + r * 0.86);
  ctx.closePath();
  ctx.fill();

  // Crisp phone handset inside bubble
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = size * 0.09;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx + size * 0.02, cy - size * 0.03, r * 0.44, Math.PI * 0.22, Math.PI * 0.88);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw a single menu line with regular name + bold shorthand price (e.g. "Americano 12k")
 * supporting 'left', 'center', or 'right' alignment cleanly.
 */
function drawCafeMenuItemLine(ctx, { name, priceStr, x, y, align, fontSize, maxWidth }) {
  const regularFont = `400 ${fontSize}px Poppins, system-ui, sans-serif`;
  const boldFont = `700 ${fontSize}px Poppins, system-ui, sans-serif`;

  ctx.font = boldFont;
  const priceText = ` ${priceStr}`;
  const priceW = ctx.measureText(priceText).width;

  ctx.font = regularFont;
  let cleanName = String(name || 'Menu').trim();
  const availNameW = Math.max(60, maxWidth - priceW);
  while (cleanName.length > 4 && ctx.measureText(cleanName).width > availNameW) {
    cleanName = `${cleanName.slice(0, -2)}…`;
  }
  const nameW = ctx.measureText(cleanName).width;
  const totalW = nameW + priceW;

  let startX = x;
  if (align === 'center') startX = x - totalW / 2;
  else if (align === 'right') startX = x - totalW;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#18181B';
  ctx.font = regularFont;
  ctx.fillText(cleanName, startX, y);

  ctx.fillStyle = '#09090B';
  ctx.font = boldFont;
  ctx.fillText(priceText, startX + nameW, y);
}

/**
 * STYLE 1 (DEFAULT): Papan Menu Kafe 3-Kolom (User's Custom Café Board Template)
 */
async function renderCafe3ColPoster(
  canvas,
  { menus = [], settings = {}, channelKey = 'offline', format = 'feed', tagline = '', showRealPhotos = true } = {}
) {
  const W = 1080;
  const H = format === 'story' ? 1920 : 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const bizName = String(settings?.businessName || 'Usaha Kuliner').trim().toUpperCase();
  const phoneDisplay = formatDisplayPhone(settings?.phone || '');
  const storedLogo = getStoredBusinessLogo();
  const [logoImg, cornerImg] = await Promise.all([loadImg(storedLogo), loadPosterCornerAsset()]);

  // Collect up to 4 real owner-uploaded product photos for the bottom horizontal strip
  const realPhotos = [];
  if (showRealPhotos) {
    for (const m of menus) {
      if (m.photoDataUrl && realPhotos.length < 4) {
        const img = await loadImg(m.photoDataUrl);
        if (img) realPhotos.push(img);
      }
    }
  }
  const hasPhotoStrip = realPhotos.length > 0;

  // Pure white canvas
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Authentic organic torn-paper ink corners (falls back to vector if asset unavailable)
  if (cornerImg) {
    const cornerH = Math.round(cornerImg.height * (W / cornerImg.width));
    ctx.drawImage(cornerImg, 0, 0, W, cornerH);
  } else {
    drawTornInkCorners(ctx, W);
  }

  // Header block
  let y = 84;
  if (logoImg) {
    const maxLogo = 58;
    const ratio = Math.min(maxLogo / logoImg.width, maxLogo / logoImg.height, 1);
    const lw = Math.round(logoImg.width * ratio);
    const lh = Math.round(logoImg.height * ratio);
    ctx.drawImage(logoImg, (W - lw) / 2, y - 48, lw, lh);
    y += lh - 6;
  }

  // "Daftar Menu" outlined chunky serif subtitle
  ctx.textAlign = 'center';
  ctx.font = '700 46px Georgia, "Times New Roman", serif';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#09090B';
  ctx.lineJoin = 'round';
  ctx.strokeText('Daftar Menu', W / 2, y);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Daftar Menu', W / 2, y);

  y += 96;

  // Chunky Rounded Slab-Serif Business Name
  let titleSize = 90;
  ctx.font = `700 ${titleSize}px Georgia, "Times New Roman", serif`;
  while (titleSize > 44 && ctx.measureText(bizName).width > W - 260) {
    titleSize -= 4;
    ctx.font = `700 ${titleSize}px Georgia, "Times New Roman", serif`;
  }
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = '#09090B';
  ctx.strokeText(bizName, W / 2, y);
  ctx.fillStyle = '#09090B';
  ctx.fillText(bizName, W / 2, y);

  y += 60;

  // Opening hours / Tagline
  const channelSuffix = channelKey !== 'offline' ? ` • Harga ${getChannelLabel(channelKey)}` : '';
  const subText = `${(tagline || 'Buka setiap hari • 09:00 - 22:00').trim()}${channelSuffix}`;
  ctx.font = '400 32px Poppins, system-ui, sans-serif';
  ctx.fillStyle = '#18181B';
  ctx.fillText(subText.slice(0, 56), W / 2, y);

  y += 78;

  // Reserve bottom space for Floating WhatsApp Pill + optional Real Photo Strip
  const pillH = 104;
  const pillBottomMargin = format === 'story' ? 72 : 44;
  const pillY = H - pillBottomMargin - pillH;
  const stripH = hasPhotoStrip ? (format === 'story' ? 270 : 196) : 0;
  const stripGap = hasPhotoStrip ? 38 : 0;
  const stripY = pillY - stripGap - stripH;
  const maxGridBottomY = hasPhotoStrip ? stripY - 26 : pillY - 34;

  // 3-Column Category Grid
  const groups = groupMenusByCategory(menus);
  const padX = 40;
  const colWidth = (W - padX * 2 - 44) / 3;
  const colAnchors = [
    { x: padX, align: 'left' },
    { x: W / 2, align: 'center' },
    { x: W - padX, align: 'right' },
  ];

  const totalItems = menus.length;
  const dense = totalItems > 22 && format === 'feed';
  const catFontSize = dense ? 36 : 42;
  const itemFontSize = dense ? 24 : 28;
  const lineH = dense ? 33 : 39;
  const rowGap = dense ? 42 : 62;

  // Chunk categories into rows of 3
  for (let rowStart = 0; rowStart < groups.length; rowStart += 3) {
    if (y + catFontSize + lineH > maxGridBottomY) break;

    const rowGroups = groups.slice(rowStart, rowStart + 3);
    let maxRowHeight = 0;

    rowGroups.forEach(([catName, items], colIdx) => {
      // Match template: 1-item row centered; 2-item row left + center; 3-item row left + center + right
      const anchor = rowGroups.length === 1 ? colAnchors[1] : colAnchors[colIdx];
      let curY = y;

      ctx.textAlign = anchor.align;
      ctx.font = `700 ${catFontSize}px Georgia, "Times New Roman", serif`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#09090B';
      ctx.strokeText(catName.slice(0, 18), anchor.x, curY);
      ctx.fillStyle = '#09090B';
      ctx.fillText(catName.slice(0, 18), anchor.x, curY);
      curY += lineH + 6;

      for (const m of items) {
        if (curY > maxGridBottomY) break;
        drawCafeMenuItemLine(ctx, {
          name: m.name,
          priceStr: formatShortPrice(getPrice(m, channelKey)),
          x: anchor.x,
          y: curY,
          align: anchor.align,
          fontSize: itemFontSize,
          maxWidth: colWidth,
        });
        curY += lineH;
      }

      const usedH = curY - y;
      if (usedH > maxRowHeight) maxRowHeight = usedH;
    });

    y += maxRowHeight + rowGap;
  }

  // Optional Full-Bleed Real Owner Photo Strip right above WA Pill
  if (hasPhotoStrip) {
    const count = realPhotos.length;
    const tileW = W / count;
    realPhotos.forEach((img, idx) => {
      const dx = Math.round(idx * tileW);
      const dw = Math.ceil(tileW);
      ctx.save();
      ctx.beginPath();
      ctx.rect(dx, stripY, dw, stripH);
      ctx.clip();

      // Cover crop
      const scale = Math.max(dw / img.width, stripH / img.height);
      const sw = img.width * scale;
      const sh = img.height * scale;
      ctx.drawImage(img, dx + (dw - sw) / 2, stripY + (stripH - sh) / 2, sw, sh);
      ctx.restore();
    });
  }

  // Floating White WhatsApp Pill with Soft Drop Shadow
  const pillW = 550;
  const pillX = (W - pillW) / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.restore();

  // Subtle pill border
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
  ctx.stroke();

  // WhatsApp Icon + Phone Number centered inside pill
  const iconSize = 58;
  ctx.font = '700 40px Poppins, system-ui, sans-serif';
  const phoneW = ctx.measureText(phoneDisplay).width;
  const gapIconText = 20;
  const innerTotalW = iconSize + gapIconText + phoneW;
  const contentStartX = (W - innerTotalW) / 2;

  drawWhatsAppIcon(ctx, contentStartX, pillY + (pillH - iconSize) / 2, iconSize);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#09090B';
  ctx.fillText(phoneDisplay, contentStartX + iconSize + gapIconText, pillY + pillH / 2 + 14);
}

/**
 * STYLE 2: Kartu Editorial 1-Kolom (Clean Emerald Card for 3–8 menus with side thumbnails)
 */
async function renderEditorial1ColPoster(
  canvas,
  { menus = [], settings = {}, channelKey = 'offline', format = 'story', tagline = '', showRealPhotos = true } = {}
) {
  const W = 1080;
  const H = format === 'feed' ? 1350 : 1920;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const bizName = String(settings?.businessName || 'Usaha Kuliner').trim();
  const phone = formatDisplayPhone(settings?.phone || '');
  const storedLogo = getStoredBusinessLogo();
  const logoImg = await loadImg(storedLogo);

  const photoMap = new Map();
  if (showRealPhotos) {
    await Promise.all(
      menus.map(async (m) => {
        if (m.photoDataUrl) {
          const img = await loadImg(m.photoDataUrl);
          if (img) photoMap.set(m.id, img);
        }
      })
    );
  }
  const hasAnyPhoto = photoMap.size > 0;

  ctx.fillStyle = '#F7F5F0';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#047857';
  ctx.fillRect(0, 0, W, 18);

  const mX = 56;
  const mTop = 64;
  const cardW = W - mX * 2;
  const cardH = H - mTop * 2;

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E7E5E0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(mX, mTop, cardW, cardH, 36);
  ctx.fill();
  ctx.stroke();

  const innerPadX = 68;
  const leftX = mX + innerPadX;
  const rightX = mX + cardW - innerPadX;
  const innerW = rightX - leftX;
  let y = mTop + 66;

  if (logoImg) {
    const maxLogo = 104;
    const ratio = Math.min(maxLogo / logoImg.width, maxLogo / logoImg.height, 1);
    const lw = Math.round(logoImg.width * ratio);
    const lh = Math.round(logoImg.height * ratio);
    ctx.drawImage(logoImg, (W - lw) / 2, y, lw, lh);
    y += lh + 24;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#047857';
  ctx.font = '700 22px Poppins, system-ui, sans-serif';
  ctx.fillText(channelKey === 'offline' ? 'DAFTAR MENU' : `DAFTAR MENU • ${getChannelLabel(channelKey).toUpperCase()}`, W / 2, y);
  y += 52;

  ctx.fillStyle = '#18181B';
  ctx.font = '700 50px Poppins, system-ui, sans-serif';
  ctx.fillText(bizName.slice(0, 28), W / 2, y);
  y += 36;

  const subText = tagline.trim() || `Buka setiap hari • Order WA: ${phone}`;
  ctx.fillStyle = '#52525B';
  ctx.font = '500 24px Poppins, system-ui, sans-serif';
  ctx.fillText(subText.slice(0, 56), W / 2, y);
  y += 40;

  ctx.strokeStyle = '#E7E5E0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX, y);
  ctx.lineTo(rightX, y);
  ctx.stroke();
  y += 46;

  const maxBodyY = mTop + cardH - 128;
  const groups = groupMenusByCategory(menus);
  const compactMode = (format === 'feed' && menus.length > 7) || menus.length > 11;
  const rowH = hasAnyPhoto ? (compactMode ? 96 : 114) : compactMode ? 62 : 76;
  const photoSize = compactMode ? 72 : 84;
  let renderedCount = 0;

  for (const [cat, items] of groups) {
    if (y + 42 > maxBodyY) break;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ECFDF5';
    ctx.font = '700 22px Poppins, system-ui, sans-serif';
    const catText = cat.toUpperCase();
    const catPillW = ctx.measureText(catText).width + 36;
    ctx.beginPath();
    ctx.roundRect(leftX, y - 24, catPillW, 38, 12);
    ctx.fill();
    ctx.fillStyle = '#047857';
    ctx.fillText(catText, leftX + 18, y + 3);
    y += 44;

    for (const m of items) {
      if (y + rowH > maxBodyY) break;
      const price = getPrice(m, channelKey);
      const itemPhoto = photoMap.get(m.id);
      let textX = leftX;

      if (hasAnyPhoto && itemPhoto) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(leftX, y - 6, photoSize, photoSize, 16);
        ctx.clip();
        ctx.drawImage(itemPhoto, leftX, y - 6, photoSize, photoSize);
        ctx.restore();
        ctx.strokeStyle = '#E7E5E0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(leftX, y - 6, photoSize, photoSize, 16);
        ctx.stroke();
        textX = leftX + photoSize + 24;
      }

      const midY = hasAnyPhoto && itemPhoto ? y + photoSize * 0.42 : y + 18;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#18181B';
      ctx.font = `600 ${compactMode ? 26 : 30}px Poppins, system-ui, sans-serif`;
      ctx.fillText(String(m.name || 'Menu').slice(0, 30), textX, midY);

      if (Array.isArray(m.variants) && m.variants.length > 0) {
        const varText = m.variants
          .filter((v) => v?.name)
          .slice(0, 3)
          .map((v) => `${v.name}${safeNum(v.extraPrice, 0) > 0 ? ` +${formatRupiah(v.extraPrice)}` : ''}`)
          .join(' • ');
        if (varText) {
          ctx.fillStyle = '#71717A';
          ctx.font = `500 ${compactMode ? 18 : 20}px Poppins, system-ui, sans-serif`;
          ctx.fillText(varText.slice(0, 44), textX, midY + (compactMode ? 24 : 28));
        }
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = '#047857';
      ctx.font = `700 ${compactMode ? 26 : 30}px Poppins, system-ui, sans-serif`;
      ctx.fillText(formatRupiah(price), rightX, midY);

      ctx.strokeStyle = '#F1EFEA';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(leftX, y + rowH - 12);
      ctx.lineTo(rightX, y + rowH - 12);
      ctx.stroke();

      y += rowH;
      renderedCount += 1;
    }
    y += 14;
  }

  if (renderedCount < menus.length) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#71717A';
    ctx.font = '500 20px Poppins, system-ui, sans-serif';
    ctx.fillText(`+ ${menus.length - renderedCount} menu lainnya tersedia`, W / 2, Math.min(y + 12, maxBodyY + 8));
  }

  const footerY = mTop + cardH - 76;
  ctx.fillStyle = '#047857';
  ctx.beginPath();
  ctx.roundRect(leftX, footerY - 26, innerW, 64, 18);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 24px Poppins, system-ui, sans-serif';
  ctx.fillText(`Pesan Sekarang via WA: ${phone}`.slice(0, 48), W / 2, footerY + 14);
}

/**
 * Dispatcher for rendering Menu Poster onto Canvas.
 * Defaults to style = 'cafe3col' (3-Column Café Menu Board).
 */
export async function renderMenuPosterToCanvas(canvas, options = {}) {
  const style = options.style === 'editorial1col' ? 'editorial1col' : 'cafe3col';
  if (style === 'editorial1col') {
    return renderEditorial1ColPoster(canvas, options);
  }
  return renderCafe3ColPoster(canvas, options);
}

/**
 * Open the interactive Menu Catalog & Poster Generator Modal.
 */
export function openMenuCatalogModal({ menus = [], settings = {} } = {}) {
  if (!menus || menus.length === 0) {
    showToast('Tambahkan minimal 1 menu terlebih dahulu untuk membuat daftar menu.', 'warning');
    return;
  }

  let modal = document.getElementById(CATALOG_MODAL_ID);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = CATALOG_MODAL_ID;
    modal.className = 'fixed inset-0 z-50 hidden items-center justify-center p-3 sm:p-4 bg-ink/45';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'catalog-poster-title');
    document.body.appendChild(modal);
  }

  const closeModal = () => {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    modal.innerHTML = '';
    document.body.style.overflow = '';
    if (modal._escHandler) {
      document.removeEventListener('keydown', modal._escHandler);
      modal._escHandler = null;
    }
  };

  const state = {
    style: 'cafe3col', // 'cafe3col' (default 3-col café board) | 'editorial1col'
    channelKey: 'offline',
    format: 'feed', // 'feed' (4:5) | 'story' (9:16)
    tagline: 'Buka setiap hari • 09:00 - 22:00',
    showRealPhotos: true,
  };

  const photoCount = menus.filter((m) => Boolean(m.photoDataUrl)).length;

  modal.innerHTML = `
    <div class="ls-bento-tile ls-sheet-slide-up w-[96vw] sm:w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
      <div class="px-5 py-4 border-b border-borderDefault bg-brandSoft/40 flex items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-9 h-9 rounded-[10px] bg-brandSoft text-brand border border-[#A7F3D0] flex items-center justify-center shrink-0">
            <i data-lucide="layout-list" class="w-5 h-5" aria-hidden="true"></i>
          </span>
          <div class="min-w-0">
            <h2 id="catalog-poster-title" class="text-[16px] font-semibold text-ink truncate">Generator Daftar Menu &amp; Poster (PNG)</h2>
            <p class="text-[12px] text-inkSecondary truncate">Siap cetak atau post ke Status WA / IG — 100% foto asli Anda &amp; tanpa watermark.</p>
          </div>
        </div>
        <button type="button" data-close-catalog class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-surface hover:text-ink flex items-center justify-center shrink-0" aria-label="Tutup">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>

      <div class="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <!-- Controls (6 col) -->
        <div class="lg:col-span-6 space-y-3.5">
          <div>
            <label class="block text-[12px] font-semibold text-ink mb-1.5">Gaya Desain Poster</label>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" data-cat-style="cafe3col" class="px-3 py-2 rounded-[10px] border text-[12px] font-semibold border-brand bg-brandSoft text-brand">
                Papan Kafe (3 Kolom)
              </button>
              <button type="button" data-cat-style="editorial1col" class="px-3 py-2 rounded-[10px] border text-[12px] font-medium border-borderDefault bg-surface text-inkSecondary hover:bg-subtle">
                Kartu 1 Kolom
              </button>
            </div>
          </div>

          <div>
            <label class="block text-[12px] font-semibold text-ink mb-1.5">Harga Channel yang Ditampilkan</label>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              ${['offline', 'gofood', 'grabfood', 'shopeefood']
                .map(
                  (ch) => `
                    <button type="button" data-cat-channel="${ch}" class="px-2.5 py-2 rounded-[10px] border text-[12px] font-medium transition-colors ${
                      ch === state.channelKey
                        ? 'border-brand bg-brandSoft text-brand font-semibold'
                        : 'border-borderDefault bg-surface text-inkSecondary hover:bg-subtle'
                    }">
                      ${getChannelLabel(ch)}
                    </button>
                  `
                )
                .join('')}
            </div>
          </div>

          <div>
            <label class="block text-[12px] font-semibold text-ink mb-1.5">Ukuran Poster Gambar (PNG)</label>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" data-cat-format="feed" class="px-3 py-2 rounded-[10px] border text-[12px] font-semibold border-brand bg-brandSoft text-brand">
                Feed / Cetak (4:5)
              </button>
              <button type="button" data-cat-format="story" class="px-3 py-2 rounded-[10px] border text-[12px] font-medium border-borderDefault bg-surface text-inkSecondary hover:bg-subtle">
                Status WA / Story (9:16)
              </button>
            </div>
          </div>

          <div>
            <label for="cat-tagline-input" class="block text-[12px] font-semibold text-ink mb-1">Jam Buka / Subjudul</label>
            <input id="cat-tagline-input" type="text" maxlength="60" value="${escapeHtml(state.tagline)}" class="ls-input text-[12.5px]" placeholder="Contoh: Buka setiap hari • 09:00 - 22:00" />
          </div>

          <div class="p-3 rounded-[10px] border border-borderDefault bg-subtle/50 text-[11.5px] text-inkSecondary leading-relaxed">
            ${
              photoCount > 0
                ? `<label class="flex items-center gap-2 cursor-pointer">
                     <input type="checkbox" id="cat-show-photos" checked class="w-4 h-4 accent-brand rounded" />
                     <span>Tampilkan <strong>${Math.min(4, photoCount)} foto produk asli</strong> di strip galeri poster.</span>
                   </label>`
                : `<span>Belum ada foto produk yang diunggah &mdash; poster tampil bersih tanpa foto. Upload foto asli menu lewat tombol <em>Edit</em> di tiap menu untuk memunculkan strip foto di bagian bawah poster.</span>`
            }
          </div>

          <div class="space-y-2 pt-1">
            <button type="button" id="btn-share-menu-poster" class="ls-btn-primary w-full">
              <i data-lucide="download" class="w-4 h-4" aria-hidden="true"></i>
              <span>Share / Unduh Poster Menu (PNG)</span>
            </button>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" id="btn-copy-menu-wa" class="ls-btn-secondary text-[12px]">
                <i data-lucide="copy" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                <span>Salin Teks WA</span>
              </button>
              <a id="btn-send-menu-wa" href="#" target="_blank" rel="noopener noreferrer" class="ls-btn-secondary text-[12px] text-center no-underline">
                <i data-lucide="message-circle" class="w-3.5 h-3.5 text-brand" aria-hidden="true"></i>
                <span>Kirim Teks ke WA</span>
              </a>
            </div>
          </div>
        </div>

        <!-- Live Poster Preview (6 col) -->
        <div class="lg:col-span-6 flex flex-col items-center">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-inkMuted mb-2 self-start">Preview Poster Siap Share</p>
          <div class="w-full p-2.5 rounded-[14px] bg-subtle border border-borderDefault flex items-center justify-center">
            <canvas id="menu-poster-canvas" class="max-w-full max-h-[460px] w-auto h-auto rounded-[10px] border border-borderDefault block"></canvas>
          </div>
        </div>
      </div>
    </div>
  `;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';
  refreshIcons();

  const canvas = modal.querySelector('#menu-poster-canvas');
  const waBtn = modal.querySelector('#btn-send-menu-wa');

  const refreshPreview = async () => {
    const waText = buildWhatsAppMenuCatalogText({
      menus,
      settings,
      channelKey: state.channelKey,
      tagline: state.tagline,
    });
    if (waBtn) waBtn.href = `https://wa.me/?text=${encodeURIComponent(waText)}`;
    if (canvas) {
      await renderMenuPosterToCanvas(canvas, {
        style: state.style,
        menus,
        settings,
        channelKey: state.channelKey,
        format: state.format,
        tagline: state.tagline,
        showRealPhotos: state.showRealPhotos,
      });
    }
  };

  modal.querySelectorAll('[data-cat-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.style = btn.dataset.catStyle;
      modal.querySelectorAll('[data-cat-style]').forEach((b) => {
        const active = b.dataset.catStyle === state.style;
        b.className = `px-3 py-2 rounded-[10px] border text-[12px] ${
          active
            ? 'font-semibold border-brand bg-brandSoft text-brand'
            : 'font-medium border-borderDefault bg-surface text-inkSecondary hover:bg-subtle'
        }`;
      });
      refreshPreview();
    });
  });

  modal.querySelectorAll('[data-cat-channel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.channelKey = btn.dataset.catChannel;
      modal.querySelectorAll('[data-cat-channel]').forEach((b) => {
        const active = b.dataset.catChannel === state.channelKey;
        b.className = `px-2.5 py-2 rounded-[10px] border text-[12px] font-medium transition-colors ${
          active
            ? 'border-brand bg-brandSoft text-brand font-semibold'
            : 'border-borderDefault bg-surface text-inkSecondary hover:bg-subtle'
        }`;
      });
      refreshPreview();
    });
  });

  modal.querySelectorAll('[data-cat-format]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.format = btn.dataset.catFormat;
      modal.querySelectorAll('[data-cat-format]').forEach((b) => {
        const active = b.dataset.catFormat === state.format;
        b.className = `px-3 py-2 rounded-[10px] border text-[12px] ${
          active
            ? 'font-semibold border-brand bg-brandSoft text-brand'
            : 'font-medium border-borderDefault bg-surface text-inkSecondary hover:bg-subtle'
        }`;
      });
      refreshPreview();
    });
  });

  modal.querySelector('#cat-tagline-input')?.addEventListener('input', (e) => {
    state.tagline = e.target.value;
    refreshPreview();
  });

  modal.querySelector('#cat-show-photos')?.addEventListener('change', (e) => {
    state.showRealPhotos = Boolean(e.target.checked);
    refreshPreview();
  });

  modal.querySelector('#btn-copy-menu-wa')?.addEventListener('click', async () => {
    const waText = buildWhatsAppMenuCatalogText({
      menus,
      settings,
      channelKey: state.channelKey,
      tagline: state.tagline,
    });
    try {
      await copyTextToClipboard(waText);
      showToast('Teks daftar menu WA disalin ke clipboard.');
    } catch {
      showToast('Gagal menyalin daftar menu.', 'warning');
    }
  });

  modal.querySelector('#btn-share-menu-poster')?.addEventListener('click', async (e) => {
    if (!canvas) return;
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const slug = String(settings?.businessName || 'menu')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'menu';
      const fileName = `daftar-menu-${slug}-${state.format}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });

      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            title: `Daftar Menu ${settings?.businessName || ''}`,
            files: [file],
          });
          showToast('Poster daftar menu siap dibagikan ke Status WA / IG.');
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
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
      showToast('Poster daftar menu (PNG) berhasil diunduh.');
    } catch {
      showToast('Gagal mengekspor poster daftar menu.', 'danger');
    } finally {
      btn.disabled = false;
    }
  });

  modal.querySelector('[data-close-catalog]')?.addEventListener('click', closeModal);
  modal.onclick = (e) => {
    if (e.target === modal) closeModal();
  };
  const escHandler = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', escHandler);
  modal._escHandler = escHandler;

  refreshPreview();
}
