import {
  ACCOUNTS_CONFIG,
  CLARO_PAY_FIXED_CENTS,
  PERCENTAGE_ACCOUNTS,
} from './accountsConfig.js';
import { assertPositiveCents, assertValidCurrency } from './validators.js';

/**
 * Calcula la distribución de un ingreso en centavos enteros respetando las reglas de Finanzas 2.0.
 *
 * - Los 5 porcentajes aprobados (65% total) se calculan siempre sobre el ingreso bruto y nunca se alteran.
 * - Claro Pay ($3.000 fijos) tiene periodicidad pendiente: si `claroPayPeriodicity === 'pending'` y
 *   `applyClaroPay` no es `true`, NO se descuenta automáticamente.
 * - Si se solicita aplicar Claro Pay y el remanente tras el 65% no alcanza para cubrir los $3.000,
 *   retorna `requiresDecision: true` sin generar saldos negativos artificiales ni modificar porcentajes,
 *   a menos que se indique una decisión explícita (`'skip'` o `'partial'`).
 *
 * @param {object} params
 * @param {number} params.incomeCents - Ingreso en centavos enteros (> 0).
 * @param {'ARS'|'USD'} [params.currency='ARS'] - Moneda del ingreso.
 * @param {'pending'|'weekly'|'biweekly'|'monthly'|'manual'} [params.claroPayPeriodicity='pending']
 * @param {boolean} [params.applyClaroPay=false] - Si el usuario decidió aplicar Claro Pay en este ingreso.
 * @param {'skip'|'partial'|null} [params.claroPayDecision=null] - Decisión ante insuficiencia.
 * @returns {object} Resultado completo de la distribución.
 */
export function calculateDistribution({
  incomeCents,
  currency = 'ARS',
  claroPayPeriodicity = 'pending',
  applyClaroPay = false,
  claroPayDecision = null,
}) {
  assertPositiveCents(incomeCents, 'ingreso');
  assertValidCurrency(currency);

  const allocationsByAccount = {};
  let totalPercentageCents = 0;

  for (const account of PERCENTAGE_ACCOUNTS) {
    const cents = Math.round((incomeCents * account.basisPoints) / 10000);
    allocationsByAccount[account.id] = cents;
    totalPercentageCents += cents;
  }

  const remainingAfterPercentagesCents = incomeCents - totalPercentageCents;

  // Claro Pay solo se aplica si la moneda es ARS y (fue confirmado expresamente o aplicado manualmente).
  // Mientras su periodicidad siga 'pending' y applyClaroPay sea false, no se descuenta automáticamente.
  const shouldApplyClaroPay =
    currency === 'ARS' && (applyClaroPay || claroPayPeriodicity !== 'pending');

  let claroPayCents = 0;
  let claroPayStatus = 'pending_not_applied';
  let requiresDecision = false;
  let shortfallCents = 0;

  if (shouldApplyClaroPay) {
    if (remainingAfterPercentagesCents >= CLARO_PAY_FIXED_CENTS) {
      claroPayCents = CLARO_PAY_FIXED_CENTS;
      claroPayStatus = 'applied';
    } else {
      shortfallCents = CLARO_PAY_FIXED_CENTS - remainingAfterPercentagesCents;
      if (claroPayDecision === 'skip') {
        claroPayCents = 0;
        claroPayStatus = 'insufficient_skipped';
      } else if (claroPayDecision === 'partial') {
        claroPayCents = remainingAfterPercentagesCents;
        claroPayStatus = 'insufficient_partial';
      } else {
        requiresDecision = true;
        claroPayStatus = 'insufficient_requires_decision';
      }
    }
  }

  allocationsByAccount.claro_pay = claroPayCents;
  const naranjaXCents = requiresDecision
    ? 0
    : remainingAfterPercentagesCents - claroPayCents;
  allocationsByAccount.naranja_x = naranjaXCents;

  const breakdown = ACCOUNTS_CONFIG.map((account) => ({
    accountId: account.id,
    name: account.name,
    purpose: account.purpose,
    ruleType: account.ruleType,
    percentageLabel: account.percentageLabel,
    amountCents: allocationsByAccount[account.id],
  }));

  return {
    incomeCents,
    currency,
    totalPercentageCents,
    remainingAfterPercentagesCents,
    claroPayCents,
    claroPayStatus,
    naranjaXCents,
    requiresDecision,
    shortfallCents,
    allocationsByAccount,
    breakdown,
  };
}
