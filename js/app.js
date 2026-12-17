/**
 * LabaSaji Application Entry Point
 * Initializes IndexedDB, period state, router, header business identity, and Settings modal.
 */

import { initDB, getSettings } from './db.js';
import { createRouter } from './router.js';
import { renderDashboardView } from './views/dashboard.js';
import { renderPlaceholderView, renderSettingsModalContent } from './views/placeholders.js';
import { escapeHtml, refreshIcons, showToast } from './utils.js';

const appState = {
  period: 'today',
  route: 'dashboard',
};

let router = null;

async function syncBusinessNameUI() {
  const settings = await getSettings();
  const desktopEl = document.getElementById('desktop-business-name');
  const mobileEl = document.getElementById('mobile-business-name');
  if (desktopEl) desktopEl.textContent = settings.businessName;
  if (mobileEl) mobileEl.textContent = settings.businessName;
}

async function renderCurrentView() {
  const viewEl = document.getElementById('app-view');
  if (!viewEl) return;

  try {
    if (appState.route === 'dashboard') {
      await renderDashboardView(viewEl, {
        period: appState.period,
        navigate: (r) => router.navigate(r),
        onDataChanged: handleDataChanged,
      });
    } else {
      await renderPlaceholderView(viewEl, appState.route, {
        navigate: (r) => router.navigate(r),
      });
    }

    // Bind any dynamic [data-open-settings] triggers rendered inside views
    viewEl.querySelectorAll('[data-open-settings]').forEach((btn) => {
      btn.addEventListener('click', openSettingsModal);
    });
  } catch (err) {
    console.error('Error rendering view:', err);
    viewEl.innerHTML = `
      <div class="ls-card p-6 border-danger/30 bg-dangerSoft/50 text-center max-w-lg mx-auto">
        <h2 class="text-[16px] font-semibold text-danger">Terjadi kesalahan saat memuat tampilan</h2>
        <p class="text-[13px] text-inkSecondary mt-1">${escapeHtml(err.message || 'Kesalahan tidak diketahui')}</p>
        <button type="button" id="btn-retry-view" class="ls-btn-primary mt-4">Muat Ulang Tampilan</button>
      </div>
    `;
    const retryBtn = document.getElementById('btn-retry-view');
    if (retryBtn) retryBtn.addEventListener('click', renderCurrentView);
  }
}

async function handleDataChanged() {
  await syncBusinessNameUI();
  await renderCurrentView();
}

async function openSettingsModal() {
  const modal = document.getElementById('settings-modal');
  const bodyEl = document.getElementById('settings-modal-body');
  if (!modal || !bodyEl) return;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.body.style.overflow = 'hidden';

  await renderSettingsModalContent(bodyEl, {
    onDataChanged: handleDataChanged,
    onClose: closeSettingsModal,
  });

  const closeBtn = document.getElementById('close-settings-btn');
  if (closeBtn) closeBtn.focus();
}

function closeSettingsModal() {
  const modal = document.getElementById('settings-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  document.body.style.overflow = '';
}

function bindGlobalControls() {
  // Period selectors (sync desktop & mobile)
  const periodSelects = document.querySelectorAll('[data-period-select]');
  periodSelects.forEach((select) => {
    select.value = appState.period;
    select.addEventListener('change', async (e) => {
      appState.period = e.target.value;
      periodSelects.forEach((s) => {
        s.value = appState.period;
      });
      await renderCurrentView();
    });
  });

  // Settings modal triggers
  document.querySelectorAll('[data-open-settings]').forEach((btn) => {
    btn.addEventListener('click', openSettingsModal);
  });

  const businessTrigger = document.getElementById('desktop-business-trigger');
  if (businessTrigger) {
    businessTrigger.addEventListener('click', openSettingsModal);
  }

  const closeBtn = document.getElementById('close-settings-btn');
  if (closeBtn) {
    closeBtn.addEventListener('click', closeSettingsModal);
  }

  const modal = document.getElementById('settings-modal');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeSettingsModal();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const m = document.getElementById('settings-modal');
      if (m && !m.classList.contains('hidden')) {
        closeSettingsModal();
      }
    }
  });
}

async function bootstrap() {
  try {
    await initDB();
    await syncBusinessNameUI();
    bindGlobalControls();

    router = createRouter({
      onRouteChange: async (routeId) => {
        appState.route = routeId;
        await renderCurrentView();
      },
    });
    router.init();
    refreshIcons();
  } catch (err) {
    console.error('Bootstrap error:', err);
    showToast('Gagal menginisialisasi database lokal.', 'danger');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
