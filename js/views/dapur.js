/**
 * LabaSaji Dapur & HPP View Controller
 * Sub-navigasi Segmented Tabs: 1. Bahan Baku, 2. Sub-Resep, 3. Menu & Harga Ojol.
 */

import { getAll } from '../db.js';
import { renderBahanTab } from './dapurBahan.js';
import { renderSubResepTab } from './dapurSubResep.js';
import { renderMenuTab } from './dapurMenu.js';
import { renderOpnameWasteTab } from './dapurOpname.js';
import { getMonthlyWasteSummary } from '../proOps.js';
import { initSlidingPillGroup, applyBentoStagger } from '../motionEngine.js';
import { refreshIcons } from '../utils.js';

let activeSubTab = 'bahan';

export function setDapurSubTab(subTab) {
  if (['bahan', 'subresep', 'menu', 'opname'].includes(subTab)) {
    activeSubTab = subTab;
  }
}

export async function renderDapurView(container, { onDataChanged, onOpenUpgrade }) {
  const [ingredients, subRecipes, menus] = await Promise.all([
    getAll('ingredients'),
    getAll('subRecipes'),
    getAll('menus'),
  ]);
  const wasteMonthly = getMonthlyWasteSummary();

  const tabs = [
    { id: 'bahan', label: 'Bahan Baku', count: ingredients.length },
    { id: 'subresep', label: 'Sub-Resep', count: subRecipes.length },
    { id: 'menu', label: 'Menu & Harga Ojol', count: menus.length },
    { id: 'opname', label: 'Stok & Waste', count: wasteMonthly.monthlyLogs.length },
  ];

  container.innerHTML = `
    <div class="space-y-4">
      <!-- Page Header + Sliding Pill Sub-Navigation -->
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <h1 class="text-[20px] lg:text-[22px] font-semibold text-ink tracking-tight leading-tight">
            Dapur &amp; Kalkulator HPP
          </h1>
          <p class="text-[13px] text-inkMuted mt-0.5">
            Kelola bahan baku, sub-resep batch, HPP menu, harga Ojol, serta Stock Opname &amp; Waste dapur.
          </p>
        </div>

        <div id="dapur-subtab-pills" class="ls-sliding-pills self-start lg:self-auto overflow-x-auto max-w-full" role="tablist" aria-label="Sub-menu Dapur dan HPP">
          <span class="ls-sliding-pill-thumb" aria-hidden="true"></span>
          ${tabs
            .map(
              (t) => `
                <button
                  type="button"
                  role="tab"
                  data-dapur-tab="${t.id}"
                  aria-selected="${activeSubTab === t.id ? 'true' : 'false'}"
                  class="ls-sliding-pill-btn gap-1.5 ${activeSubTab === t.id ? 'is-active' : ''}"
                >
                  <span>${t.label}</span>
                  <span class="px-1.5 py-0.5 rounded-full text-[10.5px] tabular-nums ${
                    activeSubTab === t.id ? 'bg-brandSoft text-brand' : 'bg-surface/80 text-inkMuted'
                  }">${t.count}</span>
                </button>
              `
            )
            .join('')}
        </div>
      </div>

      <!-- Active Sub-Tab Workspace -->
      <div id="dapur-subtab-content"></div>
    </div>
  `;

  refreshIcons();

  const pillGroup = container.querySelector('#dapur-subtab-pills');
  const repositionThumb = initSlidingPillGroup(pillGroup);
  const subContentEl = container.querySelector('#dapur-subtab-content');

  const handleMutated = async () => {
    await renderDapurView(container, { onDataChanged, onOpenUpgrade });
  };

  const handleSwitchSubTab = async (nextTab) => {
    setDapurSubTab(nextTab);
    await renderDapurView(container, { onDataChanged, onOpenUpgrade });
  };

  container.querySelectorAll('[data-dapur-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.dapurTab;
      if (next && next !== activeSubTab) {
        container.querySelectorAll('[data-dapur-tab]').forEach((b) => {
          const active = b.dataset.dapurTab === next;
          b.setAttribute('aria-selected', active ? 'true' : 'false');
          b.classList.toggle('is-active', active);
        });
        repositionThumb();
        window.setTimeout(() => handleSwitchSubTab(next), 130);
      }
    });
  });

  if (activeSubTab === 'bahan') {
    await renderBahanTab(subContentEl, { onMutated: handleMutated, onOpenUpgrade });
  } else if (activeSubTab === 'subresep') {
    await renderSubResepTab(subContentEl, {
      onMutated: handleMutated,
      onSwitchSubTab: handleSwitchSubTab,
      onOpenUpgrade,
    });
  } else if (activeSubTab === 'opname') {
    await renderOpnameWasteTab(subContentEl, { onMutated: handleMutated });
  } else {
    await renderMenuTab(subContentEl, {
      onMutated: handleMutated,
      onSwitchSubTab: handleSwitchSubTab,
      onOpenUpgrade,
    });
  }

  applyBentoStagger(subContentEl, { selector: '.ls-bento-tile, .ls-card', stepMs: 40 });
}
