/**
 * LabaSaji Menu Catalog & Poster Generator (100% Zero-Server, Client-Side Canvas)
 * - Generates clean WhatsApp text catalog ready to copy/share to WA Status or PO groups.
 * - Generates high-resolution PNG Menu Posters (9:16 WA Status/IG Story & 4:5 Feed/Brochure).
 * - 100% Honest Visuals: Displays ONLY real product photos uploaded by the owner (optional).
 *   When no photos are uploaded, renders an ultra-clean Editorial Café Menu Board (ZERO fake AI images).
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

function loadImg(src) {
  return new Promise((resolve) => {
    if (!src || !String(src).startsWith('data:image/')) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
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
  return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'id'));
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
    lines.push(`Pesan via WhatsApp: ${phone}`);
  }
  lines.push(`Siap dipesan hari ini! Terima kasih.`);
  return lines.join('\n');
}

/**
 * Render high-resolution Editorial Menu Poster onto an HTML5 Canvas.
 * Supports 9:16 (1080x1920 WA Status/IG Story) and 4:5 (1080x1350 Feed/Brochure).
 */
export async function renderMenuPosterToCanvas(
  canvas,
  { menus = [], settings = {}, channelKey = 'offline', format = 'story', tagline = '', showRealPhotos = true } = {}
) {
  const W = 1080;
  const H = format === 'feed' ? 1350 : 1920;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const bizName = String(settings?.businessName || 'Usaha Kuliner').trim();
  const phone = String(settings?.phone || '').trim();
  const storedLogo = getStoredBusinessLogo();
  const logoImg = await loadImg(storedLogo);

  // Preload owner-uploaded real product photos (if any)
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

  // Background Warm Alabaster
  ctx.fillStyle = '#F7F5F0';
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative top & bottom emerald bars
  ctx.fillStyle = '#047857';
  ctx.fillRect(0, 0, W, 18);

  // Main white editorial card container
  const mX = 56;
  const mTop = 64;
  const mBottom = 64;
  const cardW = W - mX * 2;
  const cardH = H - mTop - mBottom;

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

  // Header: Logo + Business Name + Subtitle
  if (logoImg) {
    const maxLogo = 112;
    const ratio = Math.min(maxLogo / logoImg.width, maxLogo / logoImg.height, 1);
    const lw = Math.round(logoImg.width * ratio);
    const lh = Math.round(logoImg.height * ratio);
    ctx.drawImage(logoImg, (W - lw) / 2, y, lw, lh);
    y += lh + 26;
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

  const subText = tagline.trim() || (phone ? `Order via WhatsApp: ${phone}` : 'Fresh & dibuat sesuai pesanan');
  ctx.fillStyle = '#52525B';
  ctx.font = '500 24px Poppins, system-ui, sans-serif';
  ctx.fillText(subText.slice(0, 56), W / 2, y);
  y += 40;

  // Clean horizontal divider
  ctx.strokeStyle = '#E7E5E0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX, y);
  ctx.lineTo(rightX, y);
  ctx.stroke();
  y += 46;

  // Menu list area
  const footerReserve = 128;
  const maxBodyY = mTop + cardH - footerReserve;
  const groups = groupMenusByCategory(menus);

  // Adaptive row spacing so up to ~12-16 items fit cleanly
  const totalItems = menus.length;
  const compactMode = (format === 'feed' && totalItems > 7) || totalItems > 11;
  const rowH = hasAnyPhoto ? (compactMode ? 96 : 114) : compactMode ? 62 : 76;
  const photoSize = compactMode ? 72 : 84;
  let renderedCount = 0;

  for (const [cat, items] of groups) {
    if (y + 42 > maxBodyY) break;

    // Category pill header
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

      // Menu name
      ctx.textAlign = 'left';
      ctx.fillStyle = '#18181B';
      ctx.font = `600 ${compactMode ? 26 : 30}px Poppins, system-ui, sans-serif`;
      const nameStr = String(m.name || 'Menu').slice(0, 30);
      ctx.fillText(nameStr, textX, midY);

      // Optional variants subtitle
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

      // Right-aligned price
      ctx.textAlign = 'right';
      ctx.fillStyle = '#047857';
      ctx.font = `700 ${compactMode ? 26 : 30}px Poppins, system-ui, sans-serif`;
      ctx.fillText(formatRupiah(price), rightX, midY);

      // Subtle row separator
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

  // Footer CTA pill
  const footerY = mTop + cardH - 76;
  ctx.fillStyle = '#047857';
  ctx.beginPath();
  ctx.roundRect(leftX, footerY - 26, innerW, 64, 18);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 24px Poppins, system-ui, sans-serif';
  const footerCta = phone ? `Pesan Sekarang via WA: ${phone}` : `Pesan Sekarang di ${bizName}`;
  ctx.fillText(footerCta.slice(0, 48), W / 2, footerY + 14);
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
    channelKey: 'offline',
    format: 'story', // 'story' (9:16) | 'feed' (4:5)
    tagline: settings?.phone ? `Order via WA: ${settings.phone}` : 'Fresh & dibuat sesuai pesanan',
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
            <p class="text-[12px] text-inkSecondary truncate">Siap post ke Status WA / IG Story — 100% pakai foto asli Anda &amp; tanpa watermark.</p>
          </div>
        </div>
        <button type="button" data-close-catalog class="w-9 h-9 rounded-[10px] text-inkMuted hover:bg-surface hover:text-ink flex items-center justify-center shrink-0" aria-label="Tutup">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>

      <div class="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <!-- Controls (6 col) -->
        <div class="lg:col-span-6 space-y-4">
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
              <button type="button" data-cat-format="story" class="px-3 py-2 rounded-[10px] border text-[12px] font-medium border-brand bg-brandSoft text-brand font-semibold">
                Status WA / IG Story (9:16)
              </button>
              <button type="button" data-cat-format="feed" class="px-3 py-2 rounded-[10px] border text-[12px] font-medium border-borderDefault bg-surface text-inkSecondary hover:bg-subtle">
                Feed / Brosur (4:5)
              </button>
            </div>
          </div>

          <div>
            <label for="cat-tagline-input" class="block text-[12px] font-semibold text-ink mb-1">Subjudul / Jam Buka / Info Order</label>
            <input id="cat-tagline-input" type="text" maxlength="60" value="${escapeHtml(state.tagline)}" class="ls-input text-[12.5px]" placeholder="Contoh: Buka 08.00–21.00 • Free Ongkir sekitar" />
          </div>

          <div class="p-3 rounded-[10px] border border-borderDefault bg-subtle/50 text-[11.5px] text-inkSecondary leading-relaxed">
            ${
              photoCount > 0
                ? `<label class="flex items-center gap-2 cursor-pointer">
                     <input type="checkbox" id="cat-show-photos" checked class="w-4 h-4 accent-brand rounded" />
                     <span>Tampilkan <strong>${photoCount} foto produk asli</strong> yang Anda unggah di poster.</span>
                   </label>`
                : `<span>Belum ada foto produk yang diunggah &mdash; poster otomatis menggunakan gaya <strong>Clean Café Menu Board</strong> (tipografi rapi, tanpa gambar AI palsu). Anda bisa upload foto asli kapan saja lewat tombol <em>Edit</em> di tiap menu.</span>`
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
        menus,
        settings,
        channelKey: state.channelKey,
        format: state.format,
        tagline: state.tagline,
        showRealPhotos: state.showRealPhotos,
      });
    }
  };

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
        b.className = `px-3 py-2 rounded-[10px] border text-[12px] font-medium ${
          active
            ? 'border-brand bg-brandSoft text-brand font-semibold'
            : 'border-borderDefault bg-surface text-inkSecondary hover:bg-subtle'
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
