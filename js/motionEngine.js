/**
 * LabaSaji Global Motion Engine (GPU-Composited & Reduced-Motion Aware)
 * Animates ONLY `transform` and `opacity` (plus requestAnimationFrame number count-up).
 * Zero external dependencies.
 */

import { formatRupiah } from './utils.js';

export function prefersReducedMotion() {
  try {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Rolling Odometer / Count-Up animation using requestAnimationFrame (~550ms ease-out cubic).
 */
export function animateNumber(
  el,
  targetValue,
  { duration = 550, formatter = formatRupiah, fromValue = 0 } = {}
) {
  if (!el) return;
  const end = Number.isFinite(Number(targetValue)) ? Number(targetValue) : 0;
  const start = Number.isFinite(Number(fromValue)) ? Number(fromValue) : 0;

  if (prefersReducedMotion() || duration <= 0 || start === end) {
    el.textContent = formatter(end);
    return;
  }

  // Cancel any previous running animation on this element
  if (el._lsAnimFrame) {
    window.cancelAnimationFrame(el._lsAnimFrame);
    el._lsAnimFrame = null;
  }

  const startTime = performance.now();
  const delta = end - start;

  function tick(now) {
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / duration);
    // Ease-out cubic: 1 - (1 - t)^3
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(start + delta * eased);
    el.textContent = formatter(current);

    if (progress < 1) {
      el._lsAnimFrame = window.requestAnimationFrame(tick);
    } else {
      el.textContent = formatter(end);
      el._lsAnimFrame = null;
    }
  }

  el._lsAnimFrame = window.requestAnimationFrame(tick);
}

/**
 * Choreographed Staggered Bento Entrance (45ms per tile, transform + opacity only).
 */
export function applyBentoStagger(rootEl, { selector = '[data-bento-tile]', stepMs = 45 } = {}) {
  if (!rootEl) return;
  const tiles = rootEl.querySelectorAll(selector);
  if (prefersReducedMotion()) {
    tiles.forEach((tile) => {
      tile.style.opacity = '1';
      tile.style.transform = 'none';
    });
    return;
  }

  tiles.forEach((tile, idx) => {
    tile.style.setProperty('--bento-delay', `${idx * stepMs}ms`);
    tile.classList.add('ls-bento-stagger');
  });
}

/**
 * Trigger GPU-composited scaleX progress bars smoothly on the next frame.
 */
export function animateScaleBars(rootEl) {
  if (!rootEl) return;
  const bars = rootEl.querySelectorAll('[data-scale-bar]');
  if (bars.length === 0) return;

  if (prefersReducedMotion()) {
    bars.forEach((bar) => {
      const ratio = Math.min(1, Math.max(0, Number(bar.dataset.scaleBar) || 0));
      bar.style.transform = `scaleX(${ratio})`;
    });
    return;
  }

  bars.forEach((bar) => {
    bar.style.transform = 'scaleX(0)';
  });

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      bars.forEach((bar) => {
        const ratio = Math.min(1, Math.max(0, Number(bar.dataset.scaleBar) || 0));
        bar.style.transform = `scaleX(${ratio})`;
      });
    });
  });
}

/**
 * Initialize a sliding segmented pill indicator using GPU transform: translateX(...).
 * Expects a `.ls-sliding-pill-thumb` element inside `groupEl` and buttons with `.is-active`.
 */
export function initSlidingPillGroup(groupEl) {
  if (!groupEl) return () => {};
  const thumb = groupEl.querySelector('.ls-sliding-pill-thumb');
  if (!thumb) return () => {};

  const positionThumb = (animate = true) => {
    const activeBtn = groupEl.querySelector('[aria-selected="true"], .is-active');
    if (!activeBtn) return;

    const groupRect = groupEl.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    if (!btnRect.width) return;

    const offsetX = btnRect.left - groupRect.left;
    if (!animate || prefersReducedMotion()) {
      thumb.style.transition = 'none';
    } else {
      thumb.style.transition = 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)';
    }

    thumb.style.width = `${Math.round(btnRect.width)}px`;
    thumb.style.transform = `translate3d(${Math.round(offsetX)}px, 0, 0)`;
    thumb.style.opacity = '1';
  };

  window.requestAnimationFrame(() => positionThumb(false));
  window.addEventListener('resize', () => positionThumb(false), { passive: true });

  return () => positionThumb(true);
}

/**
 * Replay native-like subtle fade + 8px slide entrance when switching tabs.
 */
export function triggerViewEnterTransition(viewEl) {
  if (!viewEl || prefersReducedMotion()) return;
  viewEl.classList.remove('ls-view-enter');
  // Force reflow once so CSS animation replays cleanly
  void viewEl.offsetWidth;
  viewEl.classList.add('ls-view-enter');
}

/**
 * Target Tembus Micro-Celebration (>= 100% daily target).
 * Runs subtle emerald pulse + lightweight 12-particle SVG burst ONCE per browser session.
 */
export function triggerTargetCelebration(cardEl, { sessionKey = 'labasaji_target_celebrated_v1' } = {}) {
  if (!cardEl || prefersReducedMotion()) return;
  try {
    if (window.sessionStorage.getItem(sessionKey) === '1') return;
    window.sessionStorage.setItem(sessionKey, '1');
  } catch {
    // proceed if sessionStorage unavailable
  }

  cardEl.classList.add('ls-target-pulse');

  const overlay = document.createElement('div');
  overlay.className = 'ls-celebration-layer';
  overlay.setAttribute('aria-hidden', 'true');

  const colors = ['#047857', '#10B981', '#34D399', '#D97706', '#059669', '#6EE7B7'];
  const particleCount = 12;
  let dotsHtml = '';

  for (let i = 0; i < particleCount; i += 1) {
    const angle = (Math.PI * 2 * i) / particleCount - Math.PI / 2;
    const dist = 34 + (i % 3) * 14;
    const tx = Math.round(Math.cos(angle) * dist);
    const ty = Math.round(Math.sin(angle) * dist);
    const color = colors[i % colors.length];
    const size = i % 2 === 0 ? 6 : 5;
    dotsHtml += `<span class="ls-confetti-dot" style="--tx:${tx}px;--ty:${ty}px;width:${size}px;height:${size}px;background:${color};"></span>`;
  }

  overlay.innerHTML = dotsHtml;
  cardEl.appendChild(overlay);

  window.setTimeout(() => {
    overlay.remove();
    cardEl.classList.remove('ls-target-pulse');
  }, 950);
}

/**
 * Replay a short GPU pop/bump animation class on an element safely.
 */
export function triggerPopClass(el, className = 'ls-badge-pop') {
  if (!el || prefersReducedMotion()) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

/**
 * Return an inline crisp SVG checkmark with stroke-dashoffset draw animation.
 */
export function buildAnimatedCheckSvg({ size = 20, strokeWidth = 2.6, color = 'currentColor' } = {}) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        class="ls-svg-check-path"
        d="M5 13l4 4L19 7"
        stroke="${color}"
        stroke-width="${strokeWidth}"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  `;
}
