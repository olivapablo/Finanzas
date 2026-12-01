import { ACCOUNTS_CONFIG } from './accountsConfig.js';
import { calculateDistribution } from './distribution.js';
import {
  assertPositiveCents,
  assertValidAccountId,
  assertValidCurrency,
  assertValidDate,
} from './validators.js';

function createId(prefix) {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Calcula los totales reales por cuenta en una única moneda (sin mezclar ARS y USD).
 * Diferencia explícitamente: ingresos asignados, ahorros, gastos reales, ajustes y saldo disponible real.
 *
 * @param {object} state
 * @param {'ARS'|'USD'} currency
 */
export function computeCurrencySummary(state, currency) {
  assertValidCurrency(currency);
  const bucket = state.currencies[currency];
  const movements = bucket.movements || [];

  const perAccount = {};
  for (const acc of ACCOUNTS_CONFIG) {
    perAccount[acc.id] = {
      accountId: acc.id,
      name: acc.name,
      purpose: acc.purpose,
      percentageLabel: acc.percentageLabel,
      brandColor: acc.brandColor,
      isSavingsVault: acc.isSavingsVault,
      allocatedCents: 0,
      savedCents: 0,
      spentCents: 0,
      adjustmentsCents: 0,
      availableCents: 0,
    };
  }

  let totalIncomeCents = 0;

  for (const mov of movements) {
    if (mov.currency !== currency || mov.voided) continue;

    if (mov.type === 'income') {
      totalIncomeCents += mov.amountCents;
      continue;
    }

    const acc = perAccount[mov.accountId];
    if (!acc) continue;

    if (mov.type === 'allocation') {
      acc.allocatedCents += mov.amountCents;
    } else if (mov.type === 'saving') {
      acc.allocatedCents += mov.amountCents;
      acc.savedCents += mov.amountCents;
    } else if (mov.type === 'expense') {
      acc.spentCents += mov.amountCents;
    } else if (mov.type === 'adjustment') {
      acc.adjustmentsCents += mov.amountCents;
    }
  }

  let operativeAvailableCents = 0;
  let savedAvailableCents = 0;
  let totalSpentCents = 0;
  let totalAllocatedCents = 0;

  for (const acc of Object.values(perAccount)) {
    acc.availableCents = Math.max(
      0,
      acc.allocatedCents + acc.adjustmentsCents - acc.spentCents
    );
    totalAllocatedCents += acc.allocatedCents;
    totalSpentCents += acc.spentCents;

    if (acc.isSavingsVault) {
      savedAvailableCents += acc.availableCents;
    } else {
      operativeAvailableCents += acc.availableCents;
    }
  }

  return {
    currency,
    totalIncomeCents,
    totalAllocatedCents,
    totalSpentCents,
    operativeAvailableCents,
    savedAvailableCents,
    totalAvailableCents: operativeAvailableCents + savedAvailableCents,
    accounts: perAccount,
  };
}

/**
 * Registra un ingreso y genera las asignaciones correspondientes en la moneda indicada.
 * No marca el dinero asignado como gastado.
 *
 * @param {object} state
 * @param {object} params
 * @returns {{ nextState: object, distribution: object, incomeMovement: object }}
 */
export function registerIncome(
  state,
  {
    incomeCents,
    currency = 'ARS',
    date = new Date().toISOString().slice(0, 10),
    note = '',
    applyClaroPay = false,
    claroPayDecision = null,
  }
) {
  assertPositiveCents(incomeCents, 'ingreso');
  assertValidCurrency(currency);
  assertValidDate(date);

  const claroPayPeriodicity = state.settings?.claroPayPeriodicity || 'pending';
  const distribution = calculateDistribution({
    incomeCents,
    currency,
    claroPayPeriodicity,
    applyClaroPay,
    claroPayDecision,
  });

  if (distribution.requiresDecision) {
    throw new Error(
      `Fondos insuficientes para cubrir Claro Pay ($3.000). Faltan ${distribution.shortfallCents} centavos; se requiere decisión explícita.`
    );
  }

  const incomeId = createId('inc');
  const createdAt = new Date().toISOString();

  const incomeMovement = {
    id: incomeId,
    type: 'income',
    currency,
    amountCents: incomeCents,
    date,
    note: String(note || '').trim(),
    claroPayStatus: distribution.claroPayStatus,
    createdAt,
  };

  const allocationMovements = distribution.breakdown
    .filter((item) => item.amountCents > 0)
    .map((item) => ({
      id: createId('alc'),
      parentIncomeId: incomeId,
      type: item.accountId === 'naranja_x' ? 'saving' : 'allocation',
      accountId: item.accountId,
      currency,
      amountCents: item.amountCents,
      date,
      note: item.accountId === 'naranja_x' ? 'Remanente de ingreso' : `Asignación ${item.percentageLabel}`,
      createdAt,
    }));

  const prevBucket = state.currencies[currency];
  const nextState = {
    ...state,
    currencies: {
      ...state.currencies,
      [currency]: {
        ...prevBucket,
        movements: [...prevBucket.movements, incomeMovement, ...allocationMovements],
        lastDistribution: {
          incomeId,
          date,
          ...distribution,
        },
      },
    },
  };

  return { nextState, distribution, incomeMovement };
}

/**
 * Registra un gasto real en una cuenta específica dentro de una moneda.
 * Evita generar saldos negativos artificiales: rechaza gastos que superen el saldo disponible.
 *
 * @param {object} state
 * @param {object} params
 * @returns {{ nextState: object, expenseMovement: object }}
 */
export function registerExpense(
  state,
  {
    accountId,
    amountCents,
    currency = 'ARS',
    date = new Date().toISOString().slice(0, 10),
    note = '',
  }
) {
  assertValidAccountId(accountId);
  assertPositiveCents(amountCents, 'gasto');
  assertValidCurrency(currency);
  assertValidDate(date);

  const summary = computeCurrencySummary(state, currency);
  const currentAvailable = summary.accounts[accountId].availableCents;

  if (amountCents > currentAvailable) {
    throw new RangeError(
      `Saldo insuficiente en ${summary.accounts[accountId].name}: disponible ${currentAvailable} centavos, gasto ${amountCents} centavos.`
    );
  }

  const expenseMovement = {
    id: createId('exp'),
    type: 'expense',
    accountId,
    currency,
    amountCents,
    date,
    note: String(note || '').trim(),
    createdAt: new Date().toISOString(),
  };

  const prevBucket = state.currencies[currency];
  const nextState = {
    ...state,
    currencies: {
      ...state.currencies,
      [currency]: {
        ...prevBucket,
        movements: [...prevBucket.movements, expenseMovement],
      },
    },
  };

  return { nextState, expenseMovement };
}

/**
 * Agrega un ajuste auditable (positivo o negativo) sin eliminar historial ni generar saldo negativo.
 */
export function registerAdjustment(
  state,
  {
    accountId,
    deltaCents,
    currency = 'ARS',
    date = new Date().toISOString().slice(0, 10),
    reason = '',
  }
) {
  assertValidAccountId(accountId);
  assertValidCurrency(currency);
  assertValidDate(date);
  if (!Number.isInteger(deltaCents) || deltaCents === 0) {
    throw new RangeError('El ajuste debe ser un entero distinto de cero en centavos.');
  }

  const summary = computeCurrencySummary(state, currency);
  const currentAvailable = summary.accounts[accountId].availableCents;
  if (currentAvailable + deltaCents < 0) {
    throw new RangeError('El ajuste no puede dejar la cuenta con saldo negativo artificial.');
  }

  const adjustmentMovement = {
    id: createId('adj'),
    type: 'adjustment',
    accountId,
    currency,
    amountCents: deltaCents,
    date,
    note: String(reason || 'Corrección manual').trim(),
    createdAt: new Date().toISOString(),
  };

  const prevBucket = state.currencies[currency];
  const nextState = {
    ...state,
    currencies: {
      ...state.currencies,
      [currency]: {
        ...prevBucket,
        movements: [...prevBucket.movements, adjustmentMovement],
      },
    },
  };

  return { nextState, adjustmentMovement };
}
