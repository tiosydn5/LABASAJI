/**
 * LabaSaji Client-Side Tab Router
 * Syncs desktop segmented pills, mobile bottom bar, mobile header title, and hash URL.
 */

export const ROUTES = {
  dashboard: { id: 'dashboard', title: 'Dashboard', mobileTitle: 'Dashboard' },
  dapur: { id: 'dapur', title: 'Dapur & HPP', mobileTitle: 'Dapur & HPP' },
  kasir: { id: 'kasir', title: 'Kasir', mobileTitle: 'Kasir Mini' },
  simulasi: { id: 'simulasi', title: 'Simulasi', mobileTitle: 'Simulasi Promo' },
  belanja: { id: 'belanja', title: 'Belanja', mobileTitle: 'Daftar Belanja' },
};

export function createRouter({ onRouteChange }) {
  let currentRoute = 'dashboard';

  function parseHash() {
    const raw = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
    return ROUTES[raw] ? raw : 'dashboard';
  }

  function syncNavUI(routeId) {
    // Desktop Segmented Pill Tabs
    document.querySelectorAll('header [role="tab"][data-route]').forEach((btn) => {
      const isActive = btn.dataset.route === routeId;
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      btn.classList.toggle('is-active', isActive);
    });

    // Mobile Bottom Tab Bar
    document.querySelectorAll('.mobile-nav-btn[data-route]').forEach((btn) => {
      const isActive = btn.dataset.route === routeId;
      const isKasir = btn.dataset.route === 'kasir';

      if (isActive) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }

      if (!isKasir) {
        btn.classList.toggle('text-brand', isActive);
        btn.classList.toggle('font-semibold', isActive);
        btn.classList.toggle('text-inkMuted', !isActive);
        btn.classList.toggle('font-medium', !isActive);
      }
    });

    // Mobile Top Header Title
    const mobileTitleEl = document.getElementById('mobile-page-title');
    if (mobileTitleEl && ROUTES[routeId]) {
      mobileTitleEl.textContent = ROUTES[routeId].mobileTitle;
    }
  }

  function navigate(routeId, { updateHash = true } = {}) {
    const target = ROUTES[routeId] ? routeId : 'dashboard';
    currentRoute = target;

    if (updateHash && window.location.hash !== `#${target}`) {
      window.location.hash = `#${target}`;
    }

    syncNavUI(target);
    onRouteChange(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function init() {
    document.querySelectorAll('[data-route]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const route = e.currentTarget.dataset.route;
        if (route) navigate(route);
      });
    });

    window.addEventListener('hashchange', () => {
      const next = parseHash();
      if (next !== currentRoute) {
        navigate(next, { updateHash: false });
      }
    });

    navigate(parseHash(), { updateHash: false });
  }

  return {
    init,
    navigate,
    getCurrentRoute: () => currentRoute,
  };
}
