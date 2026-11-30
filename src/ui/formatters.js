import { fromCents } from '../domain/validators.js';

const arsFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formatea centavos enteros en la moneda indicada sin mezclar monedas.
 * @param {number} cents
 * @param {'ARS'|'USD'} currency
 */
export function formatMoneyCents(cents, currency = 'ARS') {
  const value = fromCents(cents);
  if (currency === 'USD') {
    return `USD ${usdFormatter.format(value).replace('$', '')}`;
  }
  return arsFormatter.format(value);
}

/**
 * Devuelve HTML con parte entera protagonista y decimales atenuados,
 * manteniendo el mismo formato numérico exacto.
 */
export function formatHeroMoneyHtml(cents, currency = 'ARS') {
  const formatted = formatMoneyCents(cents, currency);
  const sepIndex = currency === 'USD' ? formatted.lastIndexOf('.') : formatted.lastIndexOf(',');
  if (sepIndex === -1) return formatted;
  const main = formatted.slice(0, sepIndex);
  const dec = formatted.slice(sepIndex);
  return `${main}<span class="split-amount-cents">${dec}</span>`;
}

/**
 * Formatea una fecha ISO (YYYY-MM-DD) de forma breve en español.
 * @param {string} isoDate
 */
export function formatDateShort(isoDate) {
  if (!isoDate) return '';
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}
