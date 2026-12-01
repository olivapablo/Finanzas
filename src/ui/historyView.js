import { ACCOUNTS_CONFIG } from '../domain/accountsConfig.js';
import { computeCurrencySummary, registerAdjustment } from '../domain/ledger.js';
import { toCents } from '../domain/validators.js';
import { exportBackupJson, parseAndValidateBackup } from '../storage/backup.js';
import { createEmptyState, LEGACY_STORAGE_KEY } from '../storage/schema.js';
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

const TYPE_PILLS = Object.freeze([
  { id: 'all',        label: 'Todo' },
  { id: 'income',     label: 'Ingresos' },
  { id: 'expense',    label: 'Gastos' },
  { id: 'saving',     label: 'Ahorros' },
  { id: 'adjustment', label: 'Correcciones' },
]);

const HISTORY_SECTIONS = Object.freeze([
  { id: 'movimientos', label: 'Movimientos' },
  { id: 'metas',       label: 'Metas' },
  { id: 'ajustes',     label: 'Ajustes' },
]);

const TYPE_LABELS = Object.freeze({
  income:     'Ingreso',
  allocation: 'Asignación',
  saving:     'Ahorro',
  expense:    'Gasto real',
  adjustment: 'Ajuste',
});

/** Icono circular SVG centrado según tipo */
function movTxIcon(m) {
  if (m.type === 'income') {
    return `<span class="tx-icon is-income" aria-hidden="true">${iconSvg('arrowUp', 17)}</span>`;
  }
  if (m.type === 'expense' && m.accountId) {
    return `<span class="tx-icon is-expense" style="padding:6px;" aria-hidden="true">
      <img src="${getWalletIconPath(m.accountId)}" alt="" width="24" height="24" style="display:block;width:100%;height:100%;object-fit:contain;" />
    </span>`;
  }
  if (m.type === 'expense') {
    return `<span class="tx-icon is-expense" aria-hidden="true">${iconSvg('arrowDown', 17)}</span>`;
  }
  if (m.type === 'saving') {
    return `<span class="tx-icon is-saving" aria-hidden="true">${iconSvg('star', 16)}</span>`;
  }
  return `<span class="tx-icon is-adjustment" aria-hidden="true">${iconSvg('sliders', 16)}</span>`;
}

/**
 * Curva SVG suave de evolución del saldo real.
 * Solo usa datos reales del array movements — cero datos ficticios.
 */
function renderRealEvolutionChart(state, currency) {
  const realEvents = (state.currencies[currency]?.movements || []).filter(
    (m) => !m.voided && (m.type === 'income' || m.type === 'expense' || m.type === 'adjustment')
  );

  if (realEvents.length < 2) {
    return `
      <div class="analytics-chart-card">
        <div class="analytics-chart-title">Evolución del saldo real (${currency})</div>
        <p class="empty-state" style="padding:1.4rem 0.5rem;">
          Registrá al menos 2 movimientos en ${currency} para visualizar la curva de evolución.
        </p>
      </div>
    `;
  }

  let running = 0;
  const points = realEvents.slice(-16).map((m) => {
    if (m.type === 'income')     running += m.amountCents;
    else if (m.type === 'expense') running -= m.amountCents;
    else                          running += m.amountCents;
    return { date: m.date, value: running };
  });

  const values  = points.map((p) => p.value);
  const minVal  = Math.min(...values, 0);
  const maxVal  = Math.max(...values, 1);
  const span    = maxVal - minVal || 1;
  const W = 600, H = 130, padY = 16;

  const coords = points.map((p, idx) => {
    const x = (idx / (points.length - 1)) * W;
    const y = H - padY - ((p.value - minVal) / span) * (H - padY * 2);
    return { x, y, ...p };
  });

  let linePath = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1], curr = coords[i];
    const cx   = (prev.x + curr.x) / 2;
    linePath += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  const areaPath = `${linePath} L ${coords.at(-1).x} ${H} L ${coords[0].x} ${H} Z`;
  const lastPt   = coords.at(-1);

  return `
    <div class="analytics-chart-card">
      <div style="display:flex;align-items:baseline;justify-content:space-between;gap:0.75rem;margin-bottom:0.95rem;">
        <div>
          <span class="analytics-chart-title" style="display:block;">Evolución real (${currency})</span>
          <span class="font-display tabular" style="font-size:1.5rem;font-weight:700;letter-spacing:-0.03em;color:var(--text);">
            ${formatHeroMoneyHtml(lastPt.value, currency)}
          </span>
        </div>
        <span class="chip chip-emerald tabular">${points.length} registros</span>
      </div>
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Curva de evolución real">
        <defs>
          <linearGradient id="emeraldAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stop-color="#22E06B" stop-opacity="0.32" />
            <stop offset="85%"  stop-color="#22E06B" stop-opacity="0.04" />
            <stop offset="100%" stop-color="#22E06B" stop-opacity="0" />
          </linearGradient>
          <!-- Halo del punto activo -->
          <radialGradient id="dotGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%"   stop-color="#7CF2A6" stop-opacity="0.6" />
            <stop offset="100%" stop-color="#7CF2A6" stop-opacity="0" />
          </radialGradient>
        </defs>
        <!-- Área rellena -->
        <path d="${areaPath}" fill="url(#emeraldAreaGrad)" />
        <!-- Línea de curva -->
        <path d="${linePath}" fill="none" stroke="#22E06B" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
        <!-- Halo del punto final -->
        <circle cx="${lastPt.x}" cy="${lastPt.y}" r="14" fill="url(#dotGlow)" opacity="0.7" />
        <!-- Punto actual destacado -->
        <circle cx="${lastPt.x}" cy="${lastPt.y}" r="5.5" fill="#7CF2A6" stroke="#07070A" stroke-width="2.5" />
      </svg>
      <div style="display:flex;justify-content:space-between;font-size:0.71rem;color:var(--text-subtle);margin-top:0.4rem;">
        <span>${formatDateShort(points[0].date)}</span>
        <span>${formatDateShort(lastPt.date)}</span>
      </div>
    </div>
  `;
}

export function createHistoryView(store) {
  let activeSection = 'movimientos';
  let filterType    = 'all';
  let filterAccount = 'all';
  let showAdjustmentForm = false;
  let showGoalForm       = false;
  let contributingGoalId = null;
  let confirmResetApp    = false;
  let statusMessage = null;
  let statusKind    = 'emerald';

  function render(snapshot) {
    const container = document.getElementById('view-historial');
    if (!container) return;

    const { state, activeCurrency } = snapshot;
    const summary    = computeCurrencySummary(state, activeCurrency);
    const accountMap = Object.fromEntries(ACCOUNTS_CONFIG.map((a) => [a.id, a.name]));

    const rawMovements = (state.currencies[activeCurrency]?.movements || [])
      .filter((m) => !m.voided)
      .filter((m) => filterType    === 'all' ? true : m.type       === filterType)
      .filter((m) => filterAccount === 'all' ? true : m.accountId  === filterAccount)
      .slice()
      .reverse();

    const goals = state.currencies[activeCurrency]?.goals || [];
    const totalGoalSavedCents = goals.reduce((sum, g) => sum + (g.currentCents || 0), 0);
    const totalGoalTargetCents = goals.reduce((sum, g) => sum + (g.targetCents || 0), 0);
    const globalGoalPct = totalGoalTargetCents > 0
      ? Math.min(100, Math.round((totalGoalSavedCents / totalGoalTargetCents) * 100))
      : 0;

    const subNavHtml = `
      <div class="wallet-tabs" role="tablist" aria-label="Secciones de Historial" style="margin-bottom:0.2rem;">
        ${HISTORY_SECTIONS.map((sec) => {
          const badge = sec.id === 'metas' && goals.length > 0 ? ` (${goals.length})` : '';
          return `<button type="button" class="wallet-tab" role="tab" data-history-section="${sec.id}"
            aria-selected="${String(activeSection === sec.id)}">${sec.label}${badge}</button>`;
        }).join('')}
      </div>
    `;

    const movimientosHtml = `
      <div>
        <div class="filter-pills" role="group" aria-label="Filtrar movimientos por tipo">
          ${TYPE_PILLS.map((p) =>
            `<button type="button" class="filter-pill-btn" data-pill-type="${p.id}"
              aria-pressed="${String(filterType === p.id)}">${p.label}</button>`
          ).join('')}
        </div>
        ${renderRealEvolutionChart(state, activeCurrency)}
      </div>

      <div class="stats-pair">
        <div class="stat-card is-emerald">
          <span class="stat-icon is-emerald" aria-hidden="true">${iconSvg('arrowUp', 17)}</span>
          <div class="stat-label">Total ingresos (${activeCurrency})</div>
          <div class="stat-value is-emerald tabular">${formatMoneyCents(summary.totalIncomeCents, activeCurrency)}</div>
        </div>
        <div class="stat-card is-lavender">
          <span class="stat-icon is-lavender" aria-hidden="true">${iconSvg('arrowDown', 17)}</span>
          <div class="stat-label">Total gastos reales</div>
          <div class="stat-value is-lavender tabular">${formatMoneyCents(summary.totalSpentCents, activeCurrency)}</div>
        </div>
      </div>

      <section class="transactions-sheet" aria-label="Historial de movimientos">
        <div class="editorial-header">
          <h2 class="editorial-title">Movimientos (${activeCurrency})</h2>
          <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
            <select id="historyAccountFilter" class="filter-select" aria-label="Filtrar por cuenta">
              <option value="all" ${filterAccount === 'all' ? 'selected' : ''}>Todas las cuentas</option>
              ${ACCOUNTS_CONFIG.map((acc) =>
                `<option value="${acc.id}" ${filterAccount === acc.id ? 'selected' : ''}>${acc.name}</option>`
              ).join('')}
            </select>
            <button type="button" class="chip-btn" data-toggle-adjustment>+ Ajuste</button>
          </div>
        </div>

        ${showAdjustmentForm
          ? `<form id="adjustmentForm" class="form-grid"
              style="margin:1rem 0;padding:1rem;border-radius:var(--radius-md);background:var(--raised);border:1px solid var(--border-subtle);">
              <div class="field-group">
                <label class="field-label" for="adjAccountSelect">Cuenta a corregir (${activeCurrency})</label>
                <select id="adjAccountSelect" class="field-input">
                  ${ACCOUNTS_CONFIG.map((acc) =>
                    `<option value="${acc.id}">${acc.name} (Disp: ${formatMoneyCents(summary.accounts[acc.id].availableCents, activeCurrency)})</option>`
                  ).join('')}
                </select>
              </div>
              <div class="form-grid form-grid-2">
                <div class="field-group">
                  <label class="field-label" for="adjDeltaInput">Monto (+ o −)</label>
                  <input id="adjDeltaInput" class="field-input tabular" type="number" step="0.01" placeholder="Ej: 1500 o -500" required />
                </div>
                <div class="field-group">
                  <label class="field-label" for="adjDateInput">Fecha</label>
                  <input id="adjDateInput" class="field-input tabular" type="date" value="${new Date().toISOString().slice(0, 10)}" required />
                </div>
              </div>
              <div class="field-group">
                <label class="field-label" for="adjReasonInput">Motivo de corrección</label>
                <input id="adjReasonInput" class="field-input" type="text" maxlength="90" placeholder="Ej: Corrección de monto" required />
              </div>
              <button type="submit" class="btn btn-emerald">Aplicar ajuste auditable</button>
            </form>`
          : ''}

        ${rawMovements.length === 0
          ? `<p class="empty-state">No hay movimientos para los filtros seleccionados en ${activeCurrency}.</p>`
          : `<ul class="ledger-list">
              ${rawMovements.slice(0, 40).map((m) => {
                const isNegative = m.type === 'expense' || m.amountCents < 0;
                const accLabel   = m.accountId ? accountMap[m.accountId] || m.accountId : 'Ingreso general';
                const canVoid    = m.type === 'expense' || m.type === 'adjustment';
                const amtClass   = isNegative ? 'tx-amount is-expense' : 'tx-amount is-income';
                const sign       = (isNegative && m.amountCents > 0) ? '−' : (m.amountCents > 0 ? '+' : '−');
                return `
                  <li class="ledger-row">
                    <div class="ledger-row-main">
                      ${movTxIcon(m)}
                      <div style="min-width:0;">
                        <div class="ledger-row-title">${escapeHtml(accLabel)}${m.note ? ` · ${escapeHtml(m.note)}` : ''}</div>
                        <div class="ledger-row-meta">${formatDateShort(m.date)} · ${TYPE_LABELS[m.type] || m.type}</div>
                      </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:0.5rem;flex-shrink:0;">
                      <strong class="${amtClass}">${sign}${formatMoneyCents(Math.abs(m.amountCents), activeCurrency)}</strong>
                      ${canVoid ? `<button type="button" class="chip-btn" data-void-id="${m.id}" title="Anular registro">Anular</button>` : ''}
                    </div>
                  </li>
                `;
              }).join('')}
            </ul>`}
      </section>
    `;

    const metasHtml = `
      <section class="balance-fintech-card" style="margin-bottom:0;" aria-label="Resumen de metas">
        <div class="balance-card-top">
          <div>
            <div class="balance-card-eyebrow">Metas de ahorro · ${activeCurrency}</div>
            <div class="balance-hero-amount tabular">${formatHeroMoneyHtml(totalGoalSavedCents, activeCurrency)}</div>
          </div>
          <span class="goal-pct-label">${globalGoalPct}%</span>
        </div>
        <div class="goal-progress-track" style="margin:0.85rem 0 0.7rem;">
          <div class="goal-progress-fill" style="width:${globalGoalPct}%"></div>
        </div>
        <div class="balance-submetrics" style="justify-content:space-between;align-items:center;">
          <div class="submetric">
            <span class="submetric-label">Objetivo total</span>
            <span class="submetric-val tabular">${formatMoneyCents(totalGoalTargetCents, activeCurrency)}</span>
          </div>
          <button type="button" class="btn btn-emerald" data-toggle-goal style="min-height:42px;padding:0.5rem 1rem;">
            ${showGoalForm ? 'Cerrar' : '+ Nueva meta'}
          </button>
        </div>
      </section>

      ${showGoalForm
        ? `<section class="glass-panel" aria-label="Crear nueva meta">
            <h2 class="editorial-title" style="margin-bottom:0.85rem;">Nueva meta en ${activeCurrency}</h2>
            <form id="goalForm" class="form-grid">
              <div class="form-grid form-grid-2">
                <div class="field-group">
                  <label class="field-label" for="goalNameInput">Nombre de la meta</label>
                  <input id="goalNameInput" class="field-input" type="text" maxlength="60" placeholder="Ej: Fondo de emergencia" required />
                </div>
                <div class="field-group">
                  <label class="field-label" for="goalTargetInput">Monto objetivo (${activeCurrency})</label>
                  <input id="goalTargetInput" class="field-input tabular" type="number" step="0.01" min="1" inputmode="decimal" placeholder="Ej: 150000" required />
                </div>
              </div>
              <button type="submit" class="btn btn-emerald" style="grid-column:1 / -1;">Crear meta en ${activeCurrency}</button>
            </form>
          </section>`
        : ''}

      <section class="glass-panel" aria-label="Lista de metas de ahorro">
        <div class="editorial-header">
          <h2 class="editorial-title">Tus metas (${goals.length})</h2>
          <span class="chip chip-emerald">${activeCurrency}</span>
        </div>
        ${goals.length === 0
          ? `<p class="empty-state" style="padding:1.5rem 0;">Sin metas creadas en ${activeCurrency}. Creá tu primera meta arriba.</p>`
          : goals.map((g) => {
              const pct = Math.min(100, Math.round((g.currentCents / g.targetCents) * 100));
              const remainingCents = Math.max(0, g.targetCents - g.currentCents);
              return `
                <div style="padding:1.15rem 0;border-bottom:1px solid var(--border-subtle);">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.55rem;">
                    <div>
                      <strong style="font-size:0.98rem;display:block;">${escapeHtml(g.name)}</strong>
                      <span style="font-size:0.76rem;color:var(--text-subtle);">
                        ${remainingCents === 0 ? '¡Meta alcanzada!' : `Faltan ${formatMoneyCents(remainingCents, activeCurrency)}`}
                      </span>
                    </div>
                    <span class="goal-pct-label">${pct}%</span>
                  </div>
                  <div class="goal-progress-track">
                    <div class="goal-progress-fill" style="width:${pct}%"></div>
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-top:0.55rem;font-size:0.8rem;color:var(--text-muted);flex-wrap:wrap;">
                    <span class="tabular">${formatMoneyCents(g.currentCents, activeCurrency)} / ${formatMoneyCents(g.targetCents, activeCurrency)}</span>
                    <div style="display:flex;gap:0.45rem;">
                      <button type="button" class="chip-btn" data-add-goal="${g.id}">+ Aportar</button>
                      <button type="button" class="chip-btn" data-delete-goal="${g.id}">Eliminar</button>
                    </div>
                  </div>
                  ${contributingGoalId === g.id
                    ? `<form class="form-grid" data-contribute-form="${g.id}"
                        style="margin-top:0.8rem;padding:0.9rem;border-radius:var(--radius-md);background:var(--raised);border:1px solid var(--border-subtle);">
                        <div style="display:flex;flex-wrap:wrap;gap:0.55rem;align-items:center;">
                          <input type="number" step="0.01" min="0.01" inputmode="decimal" class="field-input tabular"
                            data-contribute-input="${g.id}" placeholder="Monto a aportar (${activeCurrency})" required style="flex:1;min-width:150px;" />
                          <button type="submit" class="btn btn-emerald" style="min-height:42px;padding:0.45rem 1rem;">Sumar</button>
                          <button type="button" class="chip-btn" data-cancel-contribute>Cancelar</button>
                        </div>
                      </form>`
                    : ''}
                </div>
              `;
            }).join('')}
      </section>
    `;

    const ajustesHtml = `
      <section class="glass-panel" aria-label="Copias de seguridad locales">
        <div class="editorial-header">
          <h2 class="editorial-title">Copias de seguridad JSON</h2>
          <span class="chip chip-emerald">100% Local</span>
        </div>
        <p style="font-size:0.84rem;color:var(--text-muted);margin:0.75rem 0 1.15rem;">
          Tus datos permanecen únicamente en este dispositivo. Exportá o restaurá un archivo JSON cuando quieras resguardar tu historial.
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:0.65rem;">
          <button type="button" class="btn btn-emerald" id="exportBackupBtn">Exportar respaldo JSON</button>
          <label class="btn btn-surface" style="cursor:pointer;">
            Importar respaldo JSON
            <input type="file" id="importBackupInput" accept="application/json,.json" hidden />
          </label>
        </div>
        ${state.legacyArchive
          ? `<p style="font-size:0.76rem;color:var(--text-subtle);margin-top:0.95rem;">
              Datos heredados de <code>financialDataV4</code> preservados de forma segura en solo lectura.
            </p>`
          : ''}
      </section>

      <section class="glass-panel" aria-label="Restablecer aplicación desde cero">
        <div class="editorial-header">
          <h2 class="editorial-title">Restablecer aplicación</h2>
          <span class="chip" style="color:#FDA4AF;border-color:rgba(244,63,94,0.32);">Zona de reinicio</span>
        </div>
        <p style="font-size:0.84rem;color:var(--text-muted);margin:0.75rem 0 1.1rem;">
          Si estuviste probando la aplicación y querés comenzar desde cero en $0, podés limpiar los movimientos, saldos y metas actuales sin afectar tus respaldos descargados.
        </p>
        <button type="button" class="btn btn-surface" id="requestResetAppBtn"
          style="color:#FDA4AF;border-color:rgba(244,63,94,0.35);background:rgba(244,63,94,0.08);">
          Restablecer aplicación desde cero
        </button>
        ${confirmResetApp
          ? `<div class="notice notice-danger" role="alert" style="margin-top:0.95rem;">
              <strong>¿Confirmás restablecer Finanzas 2.0 a $0?</strong>
              <span>Se borrarán los ingresos, gastos, correcciones y metas actuales en este dispositivo (<code>financialDataV4</code> permanece intacta).</span>
              <div class="decision-actions">
                <button type="button" class="btn btn-surface" id="confirmResetAppBtn"
                  style="background:rgba(244,63,94,0.22);border-color:rgba(244,63,94,0.5);color:#FECDD3;min-height:42px;">
                  Sí, restablecer a $0
                </button>
                <button type="button" class="chip-btn" id="cancelResetAppBtn">Cancelar</button>
              </div>
            </div>`
          : ''}
      </section>
    `;

    container.innerHTML = `
      <div class="stack-gap">
        ${subNavHtml}

        ${statusMessage
          ? statusKind === 'danger'
            ? `<div class="notice notice-danger" role="alert">${escapeHtml(statusMessage)}</div>`
            : `<div class="toast-confirm" style="margin-bottom:0;" role="status">
                <span class="toast-confirm-icon">${iconSvg('check', 14)}</span>
                <span>${escapeHtml(statusMessage)}</span>
              </div>`
          : ''}

        ${activeSection === 'movimientos'
          ? movimientosHtml
          : activeSection === 'metas'
            ? metasHtml
            : ajustesHtml}
      </div>
    `;

    bindEvents(container, state, activeCurrency);
    enhanceSelects(container);
    enhanceDatePickers(container);
  }

  function bindEvents(container, state, activeCurrency) {
    for (const secBtn of container.querySelectorAll('[data-history-section]')) {
      secBtn.addEventListener('click', () => {
        activeSection = secBtn.dataset.historySection;
        statusMessage = null;
        render(store.getSnapshot());
      });
    }

    for (const pill of container.querySelectorAll('[data-pill-type]')) {
      pill.addEventListener('click', () => {
        filterType = pill.dataset.pillType;
        render(store.getSnapshot());
      });
    }

    container.querySelector('#historyAccountFilter')?.addEventListener('change', (e) => {
      filterAccount = e.target.value;
      render(store.getSnapshot());
    });

    container.querySelector('[data-toggle-adjustment]')?.addEventListener('click', () => {
      showAdjustmentForm = !showAdjustmentForm;
      statusMessage = null;
      render(store.getSnapshot());
    });

    container.querySelector('#adjustmentForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        const accountId  = container.querySelector('#adjAccountSelect').value;
        const deltaCents = toCents(Number(container.querySelector('#adjDeltaInput').value));
        const date       = container.querySelector('#adjDateInput').value;
        const reason     = container.querySelector('#adjReasonInput').value;
        const { nextState } = registerAdjustment(store.getSnapshot().state, {
          accountId, deltaCents, currency: activeCurrency, date, reason,
        });
        showAdjustmentForm = false;
        statusKind = 'emerald';
        statusMessage = 'Ajuste aplicado correctamente.';
        store.updateState(nextState);
      } catch (err) {
        statusKind = 'danger';
        statusMessage = err.message;
        render(store.getSnapshot());
      }
    });

    for (const voidBtn of container.querySelectorAll('[data-void-id]')) {
      voidBtn.addEventListener('click', () => {
        const id     = voidBtn.dataset.voidId;
        const bucket = state.currencies[activeCurrency];
        const nextMovements = bucket.movements.map((m) =>
          m.id === id ? { ...m, voided: true, voidedAt: new Date().toISOString() } : m
        );
        const candidateState = {
          ...state,
          currencies: { ...state.currencies, [activeCurrency]: { ...bucket, movements: nextMovements } },
        };
        const check = computeCurrencySummary(candidateState, activeCurrency);
        const hasNegative = Object.values(check.accounts).some((a) => a.availableCents < 0);
        if (hasNegative) {
          statusKind = 'danger';
          statusMessage = 'No se puede anular este registro porque dejaría un saldo negativo.';
          render(store.getSnapshot());
          return;
        }
        statusKind = 'emerald';
        statusMessage = 'Registro anulado manteniendo trazabilidad.';
        store.updateState(candidateState);
      });
    }

    container.querySelector('[data-toggle-goal]')?.addEventListener('click', () => {
      showGoalForm = !showGoalForm;
      render(store.getSnapshot());
    });

    container.querySelector('#goalForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const name   = container.querySelector('#goalNameInput').value.trim();
      const target = Number(container.querySelector('#goalTargetInput').value);
      if (!name || !Number.isFinite(target) || target <= 0) return;
      const bucket  = state.currencies[activeCurrency];
      const newGoal = {
        id: `goal_${Date.now()}`,
        name,
        currency: activeCurrency,
        targetCents: toCents(target),
        currentCents: 0,
        createdAt: new Date().toISOString(),
      };
      showGoalForm = false;
      statusKind = 'emerald';
      statusMessage = `Objetivo "${name}" creado en ${activeCurrency}.`;
      store.updateState({
        ...state,
        currencies: { ...state.currencies, [activeCurrency]: { ...bucket, goals: [...bucket.goals, newGoal] } },
      });
    });

    for (const addBtn of container.querySelectorAll('[data-add-goal]')) {
      addBtn.addEventListener('click', () => {
        const gid = addBtn.dataset.addGoal;
        contributingGoalId = contributingGoalId === gid ? null : gid;
        render(store.getSnapshot());
        container.querySelector(`[data-contribute-input="${gid}"]`)?.focus();
      });
    }

    container.querySelector('[data-cancel-contribute]')?.addEventListener('click', () => {
      contributingGoalId = null;
      render(store.getSnapshot());
    });

    for (const form of container.querySelectorAll('[data-contribute-form]')) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const gid = form.dataset.contributeForm;
        const val = Number(form.querySelector(`[data-contribute-input="${gid}"]`)?.value);
        if (!Number.isFinite(val) || val <= 0) return;
        const addCents = toCents(val);
        const bucket   = state.currencies[activeCurrency];
        const nextGoals = bucket.goals.map((g) =>
          g.id === gid ? { ...g, currentCents: g.currentCents + addCents } : g
        );
        contributingGoalId = null;
        statusKind = 'emerald';
        statusMessage = `Aporte de ${formatMoneyCents(addCents, activeCurrency)} sumado al objetivo.`;
        store.updateState({
          ...state,
          currencies: { ...state.currencies, [activeCurrency]: { ...bucket, goals: nextGoals } },
        });
      });
    }

    container.querySelector('#requestResetAppBtn')?.addEventListener('click', () => {
      confirmResetApp = !confirmResetApp;
      render(store.getSnapshot());
    });

    container.querySelector('#cancelResetAppBtn')?.addEventListener('click', () => {
      confirmResetApp = false;
      render(store.getSnapshot());
    });

    container.querySelector('#confirmResetAppBtn')?.addEventListener('click', () => {
      confirmResetApp = false;
      showGoalForm = false;
      contributingGoalId = null;
      showAdjustmentForm = false;
      filterType = 'all';
      filterAccount = 'all';
      statusKind = 'emerald';
      statusMessage = 'Aplicación restablecida a $0 correctamente.';
      store.updateState(createEmptyState());
    });

    for (const delBtn of container.querySelectorAll('[data-delete-goal]')) {
      delBtn.addEventListener('click', () => {
        const bucket    = state.currencies[activeCurrency];
        const nextGoals = bucket.goals.filter((g) => g.id !== delBtn.dataset.deleteGoal);
        store.updateState({
          ...state,
          currencies: { ...state.currencies, [activeCurrency]: { ...bucket, goals: nextGoals } },
        });
      });
    }

    container.querySelector('#exportBackupBtn')?.addEventListener('click', () => {
      try {
        let legacySnapshot = null;
        try {
          const rawLegacy = globalThis.localStorage?.getItem(LEGACY_STORAGE_KEY);
          if (rawLegacy) legacySnapshot = JSON.parse(rawLegacy);
        } catch { legacySnapshot = null; }
        const json = exportBackupJson(store.getSnapshot().state, legacySnapshot);
        const blob = new Blob([json], { type: 'application/json' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href     = url;
        a.download = `finanzas-2.0-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        statusKind = 'emerald';
        statusMessage = 'Respaldo JSON exportado correctamente.';
        render(store.getSnapshot());
      } catch (err) {
        statusKind = 'danger';
        statusMessage = err.message;
        render(store.getSnapshot());
      }
    });

    container.querySelector('#importBackupInput')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text     = await file.text();
        const restored = parseAndValidateBackup(text);
        statusKind = 'emerald';
        statusMessage = 'Respaldo JSON validado y restaurado correctamente.';
        store.updateState(restored.data);
      } catch (err) {
        statusKind = 'danger';
        statusMessage = `Error al importar respaldo: ${err.message}`;
        render(store.getSnapshot());
      }
    });
  }

  return { render };
}
