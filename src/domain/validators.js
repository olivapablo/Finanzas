import { ACCOUNT_IDS, SUPPORTED_CURRENCIES } from './accountsConfig.js';

/**
 * Convierte un importe numérico (ej. 120000 o 1234.56) a centavos enteros.
 * @param {number} amount
 * @returns {number}
 */
export function toCents(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    throw new TypeError('El importe debe ser un número finito.');
  }
  return Math.round(amount * 100);
}

/**
 * Convierte centavos enteros a número decimal de 2 decimales.
 * @param {number} cents
 * @returns {number}
 */
export function fromCents(cents) {
  if (!Number.isInteger(cents)) {
    throw new TypeError('Los centavos deben ser un número entero.');
  }
  return cents / 100;
}

/**
 * Valida que la moneda sea 'ARS' o 'USD'.
 * @param {string} currency
 */
export function assertValidCurrency(currency) {
  if (!SUPPORTED_CURRENCIES.includes(currency)) {
    throw new RangeError(`Moneda no soportada: ${currency}. Debe ser ARS o USD.`);
  }
}

/**
 * Valida que el ID de cuenta pertenezca a las 7 cuentas aprobadas.
 * @param {string} accountId
 */
export function assertValidAccountId(accountId) {
  if (!ACCOUNT_IDS.includes(accountId)) {
    throw new RangeError(`Cuenta desconocida: ${accountId}.`);
  }
}

/**
 * Valida que un monto en centavos sea entero y positivo (> 0).
 * @param {number} cents
 * @param {string} fieldName
 */
export function assertPositiveCents(cents, fieldName = 'importe') {
  if (!Number.isInteger(cents) || cents <= 0) {
    throw new RangeError(`El ${fieldName} debe ser un entero positivo en centavos.`);
  }
}

/**
 * Valida que una fecha ISO (YYYY-MM-DD o ISO completo) sea válida.
 * @param {string} dateStr
 */
export function assertValidDate(dateStr) {
  if (typeof dateStr !== 'string' || Number.isNaN(Date.parse(dateStr))) {
    throw new RangeError(`Fecha inválida: ${dateStr}`);
  }
}
