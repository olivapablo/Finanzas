import { ACCOUNTS_CONFIG } from '../domain/accountsConfig.js';
import { computeCurrencySummary, registerExpense } from '../domain/ledger.js';
import { toCents } from '../domain/validators.js';
import { enhanceDatePickers } from './customDatePicker.js';
import { enhanceSelects } from './customSelect.js';
import { formatDateShort, formatHeroMoneyHtml, formatMoneyCents } from './formatters.js';
import { iconSvg } from './icons.js';
import { getWalletIconPath } from './walletIcons.js';

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function createAccountsView(store) {
  let showQuickExpense = false;
  let editingRefKey    = null;
  let accountError     = null;
  let confirmBanner    = null;
  let confirmTimer     = null;
  const lastAccBalances = {};

  function showConfirm(message) {
    confirmBanner = message;
    if (confirmTimer) clearTimeout(confirmTimer);
    confirmTimer = setTimeout(() => {
      confirmBanner = null;
      render(store.getSnapshot());
    }, 3500);
  }

  function getReferenceCostForAccount(state, accountId) {
    const refs = state.settings?.referenceCosts || {};
    if (accountId === 'lemon_cash') return refs.facultad  || null;
    if (accountId === 'cocos')      return refs.gimnasio  || null;
    return null;
  }

  function render(snapshot) {
    const container = document.getElementById('view-cuentas');
    if (!container) return;

    const prevTabs = container.querySelector('.wallet-tabs');
    const prevTabsScrollLeft = prevTabs ? prevTabs.scrollLeft : 0;

    const { state, activeCurrency, selectedAccountId } = snapshot;
    const summary    = computeCurrencySummary(state, activeCurrency);
    const activeAcc  = ACCOUNTS_CONFIG.find((acc) => acc.id === selectedAccountId) || ACCOUNTS_CONFIG[0];
    const accSummary = summary.accounts[activeAcc.id];
    const refCost    = getReferenceCostForAccount(state, activeAcc.id);
    const claroPeriodicity = state.settings?.claroPayPeriodicity || 'pending';

    const balKey = `${activeCurrency}:${activeAcc.id}`;
    const amountChanged =
      lastAccBalances[balKey] !== undefined &&
      lastAccBalances[balKey] !== accSummary.availableCents;
    lastAccBalances[balKey] = accSummary.availableCents;

    const accountMovements = (state.currencies[activeCurrency]?.movements || [])
      .filter((m) => !m.voided && m.accountId === activeAcc.id)
      .slice(-6)
      .reverse();

    const isVault = activeAcc.isSavingsVault;

    container.innerHTML = `
      ${confirmBanner
        ? `<div class="toast-confirm" role="status">
            <span class="toast-confirm-icon">${iconSvg('check', 14)}</span>
            <span>${escapeHtml(confirmBanner)}</span>
          </div>`
        : ''}

      <div class="accounts-layout">

        <!-- Selector lateral de billeteras -->
        <div class="wallet-selector" role="tablist" aria-label="Billeteras">
          ${ACCOUNTS_CONFIG.map((acc) => {
            const avail = summary.accounts[acc.id].availableCents;
            const isActive = acc.id === activeAcc.id;
            return `
              <button
                type="button"
                class="wallet-tab"
                role="tab"
                data-wallet="${acc.id}"
                data-select-wallet="${acc.id}"
                aria-selected="${String(isActive)}"
              >
                <span class="wallet-badge wallet-badge-sm">
                  <img src="${getWalletIconPath(acc.id)}" alt="" width="22" height="22" />
                </span>
                <span style="min-width:0;">
                  <strong style="display:block;font-size:0.86rem;">${acc.name}</strong>
                  <span class="tabular" style="font-size:0.76rem;color:var(--text-muted);">
                    ${formatMoneyCents(avail, activeCurrency)}
                  </span>
                </span>
              </button>
            `;
          }).join('')}
        </div>

        <!-- Panel de detalle de cuenta -->
        <section class="glass-panel" aria-label="Detalle de ${activeAcc.name}">

          <!-- Tarjeta hero de cuenta -->
          <div class="account-hero-card ${isVault ? 'is-emerald-vault' : ''}" data-wallet="${activeAcc.id}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:0.85rem;margin-bottom:1.2rem;">
              <div style="display:flex;align-items:center;gap:0.85rem;">
                <span class="wallet-badge" style="${isVault ? 'background:#07150C;border-color:rgba(255,107,0,0.4);' : ''}">
                  <img src="${getWalletIconPath(activeAcc.id)}" alt="${activeAcc.name}" width="22" height="22" />
                </span>
                <div>
                  <h2 style="font-size:1.15rem;font-weight:700;">${activeAcc.name}</h2>
                  <p class="account-hero-muted" style="font-size:0.82rem;">${activeAcc.purpose}</p>
                </div>
              </div>
              <span class="mini-wallet-rule" style="${isVault ? 'background:rgba(3,18,9,0.18);color:#031209;' : ''}">${activeAcc.percentageLabel}</span>
            </div>

            <p class="account-hero-muted" style="font-size:0.76rem;font-weight:600;letter-spacing:0.01em;margin-bottom:0.3rem;">
              ${isVault ? `Ahorro real disponible (${activeCurrency})` : `Saldo real disponible (${activeCurrency})`}
            </p>
            <div class="account-hero-amount ${amountChanged ? 'is-amount-updated' : ''}">
              ${formatHeroMoneyHtml(accSummary.availableCents, activeCurrency)}
            </div>
          </div>

          <!-- Métricas de asignación y gasto -->
          <div class="account-metrics">
            <div>
              <div class="metric-label">Asignado (histórico)</div>
              <div class="metric-value tabular">${formatMoneyCents(accSummary.allocatedCents, activeCurrency)}</div>
            </div>
            <div>
              <div class="metric-label">Gastos reales</div>
              <div class="metric-value is-lavender tabular">−${formatMoneyCents(accSummary.spentCents, activeCurrency)}</div>
            </div>
          </div>

          <!-- Costo de referencia (Facultad / Gimnasio) -->
          ${refCost
            ? `<div class="ref-box">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
                  <div>
                    <div style="font-size:0.76rem;color:var(--text-muted);">Costo de referencia (${refCost.label})</div>
                    <strong class="tabular" style="font-size:1.08rem;">${formatMoneyCents(refCost.amountCents, 'ARS')}</strong>
                  </div>
                  <button type="button" class="chip-btn" data-edit-ref="${refCost.id}">Editar</button>
                </div>
                <p style="font-size:0.74rem;color:var(--text-subtle);margin-top:0.4rem;">
                  Referencia informativa — periodicidad sin definir; no altera porcentajes.
                </p>
                ${editingRefKey === refCost.id
                  ? `<form id="refCostForm" style="display:flex;gap:0.5rem;margin-top:0.7rem;">
                      <input id="refCostInput" class="field-input tabular" type="number" step="1" min="1"
                        value="${Math.round(refCost.amountCents / 100)}" required />
                      <button type="submit" class="btn btn-emerald" style="min-height:40px;padding:0 1rem;">Guardar</button>
                    </form>`
                  : ''}
              </div>`
            : ''}

          <!-- Configuración de Claro Pay -->
          ${activeAcc.id === 'claro_pay'
            ? `<div class="ref-box">
                <div style="font-size:0.84rem;font-weight:600;margin-bottom:0.35rem;">
                  Configuración de Claro Pay (\$3.000 fijos)
                </div>
                <p style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.65rem;">
                  ${claroPeriodicity === 'pending'
                    ? 'Periodicidad pendiente de definir: no se descuenta automáticamente hasta recibir confirmación.'
                    : `Periodicidad configurada: <strong>${claroPeriodicity}</strong>.`
                  }
                </p>
                <label class="field-label" for="claroPeriodicitySelect">Definir periodicidad</label>
                <select id="claroPeriodicitySelect" class="filter-select" style="width:100%;margin-top:0.4rem;border-radius:var(--radius-sm);">
                  <option value="pending"   ${claroPeriodicity === 'pending'   ? 'selected' : ''}>Pendiente de definir (sin descuento automático)</option>
                  <option value="manual"    ${claroPeriodicity === 'manual'    ? 'selected' : ''}>Manual (decidir en cada ingreso)</option>
                  <option value="weekly"    ${claroPeriodicity === 'weekly'    ? 'selected' : ''}>Semanal</option>
                  <option value="biweekly"  ${claroPeriodicity === 'biweekly'  ? 'selected' : ''}>Quincenal</option>
                  <option value="monthly"   ${claroPeriodicity === 'monthly'   ? 'selected' : ''}>Mensual</option>
                </select>
              </div>`
            : ''}

          <!-- Botón de gasto rápido con SVG centrado -->
          <div style="margin-bottom:1.1rem;">
            <button type="button" class="action-pill" data-toggle-acc-expense>
              <span class="action-pill-icon is-lavender">${iconSvg('minus', 17)}</span>
              <span>Registrar gasto en ${activeAcc.name}</span>
            </button>
          </div>

          <!-- Formulario de gasto rápido -->
          ${showQuickExpense
            ? `<form id="accountExpenseForm" class="form-grid"
                style="margin-bottom:1.15rem;padding:1rem;border-radius:var(--radius-md);background:var(--raised);border:1px solid var(--border-subtle);">
                <div class="form-grid form-grid-2">
                  <div class="field-group">
                    <label class="field-label" for="accExpenseAmount">Monto (${activeCurrency})</label>
                    <input id="accExpenseAmount" class="field-input tabular" type="number" step="0.01" min="0.01" required />
                  </div>
                  <div class="field-group">
                    <label class="field-label" for="accExpenseDate">Fecha</label>
                    <input id="accExpenseDate" class="field-input tabular" type="date"
                      value="${new Date().toISOString().slice(0, 10)}" required />
                  </div>
                </div>
                <div class="field-group">
                  <label class="field-label" for="accExpenseNote">Detalle</label>
                  <input id="accExpenseNote" class="field-input" type="text" maxlength="80" placeholder="Ej: Compra / Pago" />
                </div>
                ${accountError ? `<div class="notice notice-danger" role="alert">${escapeHtml(accountError)}</div>` : ''}
                <button type="submit" class="btn btn-emerald">Guardar gasto</button>
              </form>`
            : ''}

          <!-- Movimientos de la cuenta -->
          <div class="editorial-header">
            <h3 class="editorial-title">Movimientos de ${activeAcc.name}</h3>
          </div>
          ${accountMovements.length === 0
            ? `<p class="empty-state" style="padding:1.1rem 0;">
                Sin movimientos en ${activeCurrency} para esta cuenta.
              </p>`
            : `<ul class="ledger-list">
                ${accountMovements.map((m) => {
                  const isOut = m.type === 'expense';
                  return `
                    <li class="ledger-row">
                      <div>
                        <div class="ledger-row-title">${escapeHtml(m.note || m.type)}</div>
                        <div class="ledger-row-meta">${formatDateShort(m.date)}</div>
                      </div>
                      <strong class="tabular" style="color:${isOut ? 'var(--lavender)' : 'var(--emerald-light)'};">
                        ${isOut ? '−' : '+'}${formatMoneyCents(Math.abs(m.amountCents), activeCurrency)}
                      </strong>
                    </li>
                  `;
                }).join('')}
              </ul>`}

        </section>
      </div>
    `;

    bindEvents(container, state, activeAcc, activeCurrency);
  }

  function bindEvents(container, state, activeAcc, activeCurrency) {
    for (const tab of container.querySelectorAll('[data-select-wallet]')) {
      tab.addEventListener('click', () => {
        showQuickExpense = false;
        editingRefKey    = null;
        accountError     = null;
        store.setSelectedAccount(tab.dataset.selectWallet);
      });
    }

    container.querySelector('[data-toggle-acc-expense]')?.addEventListener('click', () => {
      showQuickExpense = !showQuickExpense;
      accountError = null;
      render(store.getSnapshot());
    });

    container.querySelector('[data-edit-ref]')?.addEventListener('click', (e) => {
      const key = e.currentTarget.dataset.editRef;
      editingRefKey = editingRefKey === key ? null : key;
      render(store.getSnapshot());
    });

    container.querySelector('#refCostForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = Number(container.querySelector('#refCostInput').value);
      if (!Number.isFinite(val) || val <= 0) return;
      const nextState = {
        ...state,
        settings: {
          ...state.settings,
          referenceCosts: {
            ...state.settings.referenceCosts,
            [editingRefKey]: {
              ...state.settings.referenceCosts[editingRefKey],
              amountCents: toCents(val),
            },
          },
        },
      };
      editingRefKey = null;
      showConfirm('Costo de referencia actualizado');
      store.updateState(nextState);
    });

    container.querySelector('#claroPeriodicitySelect')?.addEventListener('change', (e) => {
      const nextState = {
        ...state,
        settings: { ...state.settings, claroPayPeriodicity: e.target.value },
      };
      showConfirm('Periodicidad de Claro Pay actualizada');
      store.updateState(nextState);
    });

    container.querySelector('#accountExpenseForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        const amount = Number(container.querySelector('#accExpenseAmount').value);
        const date   = container.querySelector('#accExpenseDate').value;
        const note   = container.querySelector('#accExpenseNote').value;
        const amountCents = toCents(amount);
        const { nextState } = registerExpense(store.getSnapshot().state, {
          accountId:   activeAcc.id,
          amountCents,
          currency:    activeCurrency,
          date,
          note,
        });
        showQuickExpense = false;
        accountError     = null;
        showConfirm(`Gasto de ${formatMoneyCents(amountCents, activeCurrency)} guardado en ${activeAcc.name}`);
        store.updateState(nextState);
      } catch (err) {
        accountError = err.message;
        render(store.getSnapshot());
      }
    });

    enhanceSelects(container);
    enhanceDatePickers(container);

    const nextTabs = container.querySelector('.wallet-tabs');
    if (nextTabs) {
      nextTabs.scrollLeft = prevTabsScrollLeft;
      const selectedTab = nextTabs.querySelector('.wallet-tab[aria-selected="true"]');
      if (selectedTab && nextTabs.clientWidth > 0) {
        nextTabs.scrollLeft = Math.max(
          0,
          selectedTab.offsetLeft - nextTabs.clientWidth / 2 + selectedTab.offsetWidth / 2
        );
      }
    }
  }

  return { render };
}
