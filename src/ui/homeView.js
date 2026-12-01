import { ACCOUNTS_CONFIG } from '../domain/accountsConfig.js';
import { calculateDistribution } from '../domain/distribution.js';
import { computeCurrencySummary, registerExpense, registerIncome } from '../domain/ledger.js';
import { toCents } from '../domain/validators.js';
import { enhanceDatePickers } from './customDatePicker.js';
import { enhanceSelects } from './customSelect.js';
import { formatDateShort, formatHeroMoneyHtml, formatMoneyCents } from './formatters.js';
import { iconSvg } from './icons.js';
import { getWalletIconPath } from './walletIcons.js';

const ACCOUNT_PURPOSE_MAP = Object.freeze(
  Object.fromEntries(ACCOUNTS_CONFIG.map((acc) => [acc.id, acc.purpose]))
);

const MOVEMENT_LABELS = Object.freeze({
  income:     'Ingreso',
  allocation: 'Asignación',
  saving:     'Ahorro',
  expense:    'Gasto real',
  adjustment: 'Ajuste',
});

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** Icono circular SVG centrado según tipo de movimiento */
function txIconHtml(m) {
  if (m.type === 'income') {
    return `<span class="tx-icon is-income" aria-hidden="true">${iconSvg('arrowUp', 17)}</span>`;
  }
  if (m.type === 'expense') {
    if (m.accountId) {
      return `<span class="tx-icon is-expense" style="padding:6px;" aria-hidden="true">
        <img src="${getWalletIconPath(m.accountId)}" alt="" width="24" height="24" style="display:block;width:100%;height:100%;object-fit:contain;" />
      </span>`;
    }
    return `<span class="tx-icon is-expense" aria-hidden="true">${iconSvg('arrowDown', 17)}</span>`;
  }
  if (m.type === 'saving') {
    return `<span class="tx-icon is-saving" aria-hidden="true">${iconSvg('star', 16)}</span>`;
  }
  return `<span class="tx-icon is-adjustment" aria-hidden="true">${iconSvg('sliders', 16)}</span>`;
}

function txAmountClass(m) {
  if (m.type === 'income') return 'tx-amount is-income';
  if (m.type === 'expense') return 'tx-amount is-expense';
  return 'tx-amount is-neutral';
}

function renderHorizonBar(state, currency, staggerClass = '') {
  const last = state.currencies[currency]?.lastDistribution;
  const pctWidth = last?.incomeCents
    ? Math.round((last.totalPercentageCents / last.incomeCents) * 100)
    : 65;
  const claroWidth = last?.incomeCents
    ? Math.round((last.claroPayCents / last.incomeCents) * 100)
    : 0;
  const savingWidth = Math.max(0, 100 - pctWidth - claroWidth);

  const legendItems = last?.incomeCents
    ? [
        `Último ingreso: ${formatMoneyCents(last.incomeCents, currency)}`,
        `Claro Pay: ${last.claroPayCents > 0 ? formatMoneyCents(last.claroPayCents, currency) : 'Sin descuento'}`,
        `Naranja X: ${formatMoneyCents(last.naranjaXCents, currency)}`,
      ]
    : ['65% Asignaciones', 'Claro Pay (pendiente)', 'Naranja X (remanente)'];

  return `
    <div class="horizon-bar-wrap ${staggerClass}">
      <div class="horizon-bar-title">Distribución del último ingreso</div>
      <div class="horizon-bar" aria-hidden="true">
        <span class="horizon-segment-percent" style="width:${pctWidth}%"></span>
        <span class="horizon-segment-claro"   style="width:${claroWidth}%"></span>
        <span class="horizon-segment-saving"  style="width:${savingWidth}%"></span>
      </div>
      <div class="horizon-legend">
        ${legendItems.map((l) => `<span>${l}</span>`).join('')}
      </div>
    </div>
  `;
}

function renderWalletStrip(summary, currency, staggerClass = '') {
  const ordered = [
    ...ACCOUNTS_CONFIG.filter((a) => a.isSavingsVault),
    ...ACCOUNTS_CONFIG.filter((a) => !a.isSavingsVault),
  ];

  return `
    <section class="${staggerClass}" aria-label="Resumen de billeteras">
      <div class="strip-header">
        <h2 class="strip-title">Mis billeteras (${currency})</h2>
        <button type="button" class="chip-btn" data-go-accounts>Ver todas</button>
      </div>
      <div class="wallet-cards-strip">
        ${ordered.map((acc) => {
          const avail = summary.accounts[acc.id].availableCents;
          const isVault = acc.isSavingsVault;
          return `
            <button type="button"
              class="mini-wallet-card ${isVault ? 'is-emerald-vault' : ''}"
              data-wallet="${acc.id}"
              data-jump-wallet="${acc.id}"
            >
              <div class="mini-wallet-top">
                <span class="mini-wallet-name">
                  <span class="mini-wallet-logo" aria-hidden="true">
                    <img src="${getWalletIconPath(acc.id)}" alt="" width="20" height="20" />
                  </span>
                  <span>${acc.name}</span>
                </span>
                <span class="mini-wallet-rule">${acc.percentageLabel}</span>
              </div>
              <div>
                <div class="mini-wallet-label">${isVault ? 'Ahorro disponible' : 'Disponible real'}</div>
                <div class="mini-wallet-balance tabular">${formatMoneyCents(avail, currency)}</div>
              </div>
            </button>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

export function createHomeView(store) {
  let activePanel = null;
  let incomeDraft = {
    amount: '',
    date: new Date().toISOString().slice(0, 10),
    note: '',
    applyClaroPay: false,
    claroPayDecision: null,
  };
  let expenseDraft = {
    accountId: ACCOUNTS_CONFIG[0].id,
    amount: '',
    date: new Date().toISOString().slice(0, 10),
    note: '',
  };
  let feedbackError = null;
  let confirmBanner = null;
  let confirmTimer = null;
  let hasRenderedOnce = false;
  const lastTotals = { ARS: null, USD: null };

  function showConfirm(message) {
    confirmBanner = message;
    if (confirmTimer) clearTimeout(confirmTimer);
    confirmTimer = setTimeout(() => {
      confirmBanner = null;
      render(store.getSnapshot());
    }, 3500);
  }

  function renderIncomePreviewBlock(state, currency) {
    const numericAmount = Number(incomeDraft.amount);
    const hasValidAmount = Number.isFinite(numericAmount) && numericAmount > 0;
    const claroPayPeriodicity = state.settings?.claroPayPeriodicity || 'pending';

    let preview = null;
    if (hasValidAmount) {
      try {
        preview = calculateDistribution({
          incomeCents: toCents(numericAmount),
          currency,
          claroPayPeriodicity,
          applyClaroPay: incomeDraft.applyClaroPay,
          claroPayDecision: incomeDraft.claroPayDecision,
        });
      } catch { preview = null; }
    }

    return `
      ${preview
        ? `<ul class="dist-preview-list">
            ${preview.breakdown.map((item) => {
              const purpose = ACCOUNT_PURPOSE_MAP[item.accountId] || '';
              return `
              <li class="dist-preview-row ${item.accountId === 'naranja_x' ? 'is-vault' : ''}">
                <span style="display:flex;align-items:center;gap:0.65rem;">
                  <img src="${getWalletIconPath(item.accountId)}" alt="" width="22" height="22" style="display:block;flex-shrink:0;" />
                  <span style="display:flex;flex-direction:column;gap:0.1rem;">
                    <span>${item.name} <span style="color:var(--text-subtle);font-size:0.78rem;">(${item.percentageLabel})</span></span>
                    ${purpose ? `<span style="color:var(--text-muted);font-size:0.75rem;line-height:1.25;">${escapeHtml(purpose)}</span>` : ''}
                  </span>
                </span>
                <strong class="tabular">${formatMoneyCents(item.amountCents, currency)}</strong>
              </li>`;
            }).join('')}
          </ul>`
        : ''}

      ${preview?.requiresDecision
        ? `<div class="notice notice-warning" role="alert">
            <strong>Fondos insuficientes para cubrir Claro Pay ($3.000)</strong>
            <span>Quedan ${formatMoneyCents(preview.remainingAfterPercentagesCents, currency)} tras el 65% (faltan ${formatMoneyCents(preview.shortfallCents, currency)}). Elegí cómo proceder:</span>
            <div class="decision-actions">
              <button type="button" class="chip-btn" data-claro-decision="skip">No descontar Claro Pay en este ingreso</button>
              <button type="button" class="chip-btn" data-claro-decision="partial">Asignar solo ${formatMoneyCents(preview.remainingAfterPercentagesCents, currency)} a Claro Pay</button>
            </div>
          </div>`
        : ''}

      ${feedbackError ? `<div class="notice notice-danger" role="alert">${escapeHtml(feedbackError)}</div>` : ''}

      <button type="submit" class="btn btn-emerald" style="width:100%;margin-top:0.4rem;"
        ${!hasValidAmount || preview?.requiresDecision ? 'disabled style="width:100%;margin-top:0.4rem;opacity:0.55;cursor:not-allowed;"' : ''}>
        Confirmar distribución
      </button>
    `;
  }

  function renderIncomePanel(state, currency) {
    const claroPayPeriodicity = state.settings?.claroPayPeriodicity || 'pending';

    return `
      <section class="glass-panel inline-panel" aria-label="Registrar ingreso">
        <div class="inline-panel-header">
          <h2 style="font-size:1.08rem;font-weight:600;">Registrar ingreso (${currency})</h2>
          <button type="button" class="chip-btn" data-close-panel>Cerrar</button>
        </div>

        <form id="incomeForm" class="form-grid">
          <div class="field-group">
            <label class="field-label" for="incomeAmountInput">Monto del ingreso (${currency})</label>
            <input id="incomeAmountInput" class="field-input tabular" type="number" step="0.01" min="0.01" inputmode="decimal"
              placeholder="Ej: 120000" value="${escapeHtml(incomeDraft.amount)}" required />
            ${currency === 'ARS'
              ? `<div class="quick-chips">
                  <button type="button" class="chip-btn tabular" data-quick-income="120000">$120.000 (Habitual)</button>
                </div>`
              : ''}
          </div>

          <div class="form-grid form-grid-2">
            <div class="field-group">
              <label class="field-label" for="incomeDateInput">Fecha</label>
              <input id="incomeDateInput" class="field-input tabular" type="date" value="${escapeHtml(incomeDraft.date)}" required />
            </div>
            <div class="field-group">
              <label class="field-label" for="incomeNoteInput">Nota (opcional)</label>
              <input id="incomeNoteInput" class="field-input" type="text" maxlength="80" placeholder="Ej: Semana 1" value="${escapeHtml(incomeDraft.note)}" />
            </div>
          </div>

          ${currency === 'ARS' && claroPayPeriodicity === 'pending'
            ? `<label class="toggle-row" style="grid-column:1 / -1;">
                <input id="applyClaroPayToggle" type="checkbox" ${incomeDraft.applyClaroPay ? 'checked' : ''} />
                <span>
                  <strong>Incluir $3.000 de Claro Pay en este ingreso</strong><br />
                  <span style="color:var(--text-muted);font-size:0.78rem;">Periodicidad aún sin definir — no se descuenta automáticamente.</span>
                </span>
              </label>`
            : ''}

          <div id="incomePreviewWrap" style="grid-column:1 / -1;">
            ${renderIncomePreviewBlock(state, currency)}
          </div>
        </form>
      </section>
    `;
  }

  function renderExpensePanel(summary, currency) {
    return `
      <section class="glass-panel inline-panel" aria-label="Anotar gasto real">
        <div class="inline-panel-header">
          <h2 style="font-size:1.08rem;font-weight:600;">Anotar gasto real (${currency})</h2>
          <button type="button" class="chip-btn" data-close-panel>Cerrar</button>
        </div>

        <form id="expenseForm" class="form-grid">
          <div class="field-group">
            <label class="field-label" for="expenseAccountSelect">Cuenta</label>
            <select id="expenseAccountSelect" class="field-input">
              ${ACCOUNTS_CONFIG.map((acc) => {
                const avail = summary.accounts[acc.id].availableCents;
                return `<option value="${acc.id}" ${expenseDraft.accountId === acc.id ? 'selected' : ''}>
                  ${acc.name} — Disponible: ${formatMoneyCents(avail, currency)}
                </option>`;
              }).join('')}
            </select>
          </div>

          <div class="form-grid form-grid-2">
            <div class="field-group">
              <label class="field-label" for="expenseAmountInput">Monto gastado (${currency})</label>
              <input id="expenseAmountInput" class="field-input tabular" type="number" step="0.01" min="0.01" placeholder="Ej: 4500" value="${escapeHtml(expenseDraft.amount)}" required />
            </div>
            <div class="field-group">
              <label class="field-label" for="expenseDateInput">Fecha</label>
              <input id="expenseDateInput" class="field-input tabular" type="date" value="${escapeHtml(expenseDraft.date)}" required />
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="expenseNoteInput">Detalle (opcional)</label>
            <input id="expenseNoteInput" class="field-input" type="text" maxlength="80" placeholder="Ej: Viaje Uber / Cuota" value="${escapeHtml(expenseDraft.note)}" />
          </div>

          ${feedbackError ? `<div class="notice notice-danger" role="alert">${escapeHtml(feedbackError)}</div>` : ''}

          <button type="submit" class="btn btn-emerald">Registrar gasto real</button>
        </form>
      </section>
    `;
  }

  function render(snapshot) {
    const container = document.getElementById('view-inicio');
    if (!container) return;

    const { state, activeCurrency } = snapshot;
    const summary = computeCurrencySummary(state, activeCurrency);
    const amountChanged =
      lastTotals[activeCurrency] !== null &&
      lastTotals[activeCurrency] !== summary.totalAvailableCents;
    lastTotals[activeCurrency] = summary.totalAvailableCents;

    const useStagger = !hasRenderedOnce;
    hasRenderedOnce = true;

    const allMovements = (state.currencies[activeCurrency]?.movements || [])
      .filter((m) => !m.voided && m.type !== 'allocation')
      .slice(-5)
      .reverse();

    const accountMap = Object.fromEntries(ACCOUNTS_CONFIG.map((a) => [a.id, a.name]));

    container.innerHTML = `
      ${confirmBanner
        ? `<div class="toast-confirm" role="status">
            <span class="toast-confirm-icon">${iconSvg('check', 14)}</span>
            <span>${escapeHtml(confirmBanner)}</span>
          </div>`
        : ''}

      <!-- Tarjeta de balance premium -->
      <div class="balance-fintech-card ${useStagger ? 'reveal-stagger-1' : ''}">
        <div class="bfc-eyebrow">Disponible real · ${activeCurrency}</div>
        <div class="bfc-amount tabular ${amountChanged ? 'is-amount-updated' : ''}">${formatHeroMoneyHtml(summary.totalAvailableCents, activeCurrency)}</div>
        <div class="bfc-breakdown">
          <div class="bfc-item">
            <span class="bfc-item-label">Operativo</span>
            <span class="bfc-item-value is-emerald tabular">${formatMoneyCents(summary.operativeAvailableCents, activeCurrency)}</span>
          </div>
          <div class="bfc-item">
            <span class="bfc-item-label">Ahorro (Naranja X)</span>
            <span class="bfc-item-value tabular">${formatMoneyCents(summary.savedAvailableCents, activeCurrency)}</span>
          </div>
        </div>
      </div>

      <!-- Acciones rápidas con iconos SVG centrados -->
      <div class="fintech-actions ${useStagger ? 'reveal-stagger-2' : ''}">
        <button type="button" class="action-pill action-pill-primary" data-open-panel="income">
          <span class="action-pill-icon is-emerald">${iconSvg('plus', 17)}</span>
          <span>Registrar ingreso</span>
        </button>
        <button type="button" class="action-pill" data-open-panel="expense">
          <span class="action-pill-icon is-lavender">${iconSvg('minus', 17)}</span>
          <span>Anotar gasto</span>
        </button>
        <button type="button" class="action-icon-btn" data-go-accounts title="Ver billeteras" aria-label="Ver billeteras">
          ${iconSvg('grid', 18)}
        </button>
      </div>

      ${activePanel === 'income'  ? renderIncomePanel(state, activeCurrency) : ''}
      ${activePanel === 'expense' ? renderExpensePanel(summary, activeCurrency) : ''}

      ${renderWalletStrip(summary, activeCurrency, useStagger ? 'reveal-stagger-3' : '')}
      ${renderHorizonBar(state, activeCurrency, useStagger ? 'reveal-stagger-3' : '')}

      <!-- Movimientos recientes -->
      <section class="transactions-sheet ${useStagger ? 'reveal-stagger-4' : ''}" aria-label="Últimos movimientos">
        <div class="editorial-header">
          <h2 class="editorial-title">Últimos movimientos (${activeCurrency})</h2>
          <button type="button" class="chip-btn" data-go-history>Ver todos</button>
        </div>
        ${allMovements.length === 0
          ? `<p class="empty-state">Todavía no hay movimientos registrados en ${activeCurrency}.</p>`
          : `<ul class="ledger-list">
              ${allMovements.map((m) => {
                const isOut = m.type === 'expense';
                const sign = isOut ? '−' : '+';
                const title = m.accountId
                  ? `${accountMap[m.accountId] || m.accountId}${m.note ? ` · ${escapeHtml(m.note)}` : ''}`
                  : escapeHtml(m.note || 'Ingreso registrado');
                return `
                  <li class="ledger-row">
                    <div class="ledger-row-main">
                      ${txIconHtml(m)}
                      <div style="min-width:0;">
                        <div class="ledger-row-title">${title}</div>
                        <div class="ledger-row-meta">${formatDateShort(m.date)} · ${MOVEMENT_LABELS[m.type] || m.type}</div>
                      </div>
                    </div>
                    <strong class="${txAmountClass(m)}">${sign}${formatMoneyCents(Math.abs(m.amountCents), activeCurrency)}</strong>
                  </li>
                `;
              }).join('')}
            </ul>`
        }
      </section>
    `;

    bindEvents(container, activeCurrency);
  }

  function bindEvents(container, activeCurrency) {
    for (const btn of container.querySelectorAll('[data-open-panel]')) {
      btn.addEventListener('click', () => {
        const target = btn.dataset.openPanel;
        feedbackError = null;
        activePanel = activePanel === target ? null : target;
        render(store.getSnapshot());
      });
    }

    container.querySelector('[data-close-panel]')?.addEventListener('click', () => {
      activePanel = null;
      feedbackError = null;
      render(store.getSnapshot());
    });

    container.querySelector('[data-go-history]')?.addEventListener('click', () => {
      store.setView('historial');
    });

    for (const btn of container.querySelectorAll('[data-go-accounts]')) {
      btn.addEventListener('click', () => { store.setView('cuentas'); });
    }

    for (const card of container.querySelectorAll('[data-jump-wallet]')) {
      card.addEventListener('click', () => {
        store.setSelectedAccount(card.dataset.jumpWallet);
        store.setView('cuentas');
      });
    }

    const incomeForm = container.querySelector('#incomeForm');
    if (incomeForm) {
      const amountInput = incomeForm.querySelector('#incomeAmountInput');
      const dateInput   = incomeForm.querySelector('#incomeDateInput');
      const noteInput   = incomeForm.querySelector('#incomeNoteInput');
      const claroToggle = incomeForm.querySelector('#applyClaroPayToggle');

      const bindDecisionButtons = () => {
        for (const decBtn of incomeForm.querySelectorAll('[data-claro-decision]')) {
          decBtn.addEventListener('click', () => {
            incomeDraft.claroPayDecision = decBtn.dataset.claroDecision;
            feedbackError = null;
            refreshPreview();
          });
        }
      };

      const refreshPreview = () => {
        const previewWrap = incomeForm.querySelector('#incomePreviewWrap');
        if (!previewWrap) return;
        const { state: curState, activeCurrency: curCurrency } = store.getSnapshot();
        previewWrap.innerHTML = renderIncomePreviewBlock(curState, curCurrency);
        bindDecisionButtons();
      };

      amountInput?.addEventListener('input', () => {
        incomeDraft.amount = amountInput.value;
        incomeDraft.claroPayDecision = null;
        feedbackError = null;
        refreshPreview();
      });

      dateInput?.addEventListener('change', () => { incomeDraft.date = dateInput.value; });
      noteInput?.addEventListener('input',  () => { incomeDraft.note = noteInput.value; });

      claroToggle?.addEventListener('change', () => {
        incomeDraft.applyClaroPay = claroToggle.checked;
        incomeDraft.claroPayDecision = null;
        refreshPreview();
      });

      incomeForm.querySelector('[data-quick-income]')?.addEventListener('click', (e) => {
        incomeDraft.amount = e.currentTarget.dataset.quickIncome;
        incomeDraft.claroPayDecision = null;
        feedbackError = null;
        if (amountInput) amountInput.value = incomeDraft.amount;
        refreshPreview();
      });

      bindDecisionButtons();

      incomeForm.addEventListener('submit', (e) => {
        e.preventDefault();
        try {
          const incomeCents = toCents(Number(incomeDraft.amount));
          const { nextState } = registerIncome(store.getSnapshot().state, {
            incomeCents,
            currency: activeCurrency,
            date:  incomeDraft.date,
            note:  incomeDraft.note,
            applyClaroPay:    incomeDraft.applyClaroPay,
            claroPayDecision: incomeDraft.claroPayDecision,
          });
          incomeDraft = {
            amount: '',
            date: new Date().toISOString().slice(0, 10),
            note: '',
            applyClaroPay: false,
            claroPayDecision: null,
          };
          activePanel = null;
          feedbackError = null;
          showConfirm(`Ingreso de ${formatMoneyCents(incomeCents, activeCurrency)} distribuido`);
          store.updateState(nextState);
        } catch (err) {
          feedbackError = err.message;
          render(store.getSnapshot());
        }
      });
    }

    const expenseForm = container.querySelector('#expenseForm');
    if (expenseForm) {
      const accountSelect = expenseForm.querySelector('#expenseAccountSelect');
      const amountInput   = expenseForm.querySelector('#expenseAmountInput');
      const dateInput     = expenseForm.querySelector('#expenseDateInput');
      const noteInput     = expenseForm.querySelector('#expenseNoteInput');

      accountSelect?.addEventListener('change', () => { expenseDraft.accountId = accountSelect.value; });
      amountInput?.addEventListener('input',    () => { expenseDraft.amount = amountInput.value; });
      dateInput?.addEventListener('change',     () => { expenseDraft.date   = dateInput.value; });
      noteInput?.addEventListener('input',      () => { expenseDraft.note   = noteInput.value; });

      expenseForm.addEventListener('submit', (e) => {
        e.preventDefault();
        try {
          const amountCents = toCents(Number(expenseDraft.amount));
          const { nextState } = registerExpense(store.getSnapshot().state, {
            accountId:   expenseDraft.accountId,
            amountCents,
            currency:    activeCurrency,
            date:        expenseDraft.date,
            note:        expenseDraft.note,
          });
          expenseDraft.amount = '';
          expenseDraft.note   = '';
          activePanel = null;
          feedbackError = null;
          showConfirm(`Gasto de ${formatMoneyCents(amountCents, activeCurrency)} registrado`);
          store.updateState(nextState);
        } catch (err) {
          feedbackError = err.message;
          render(store.getSnapshot());
        }
      });
    }

    enhanceSelects(container);
    enhanceDatePickers(container);
  }

  return { render };
}
