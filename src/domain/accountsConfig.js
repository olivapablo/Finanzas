/**
 * Configuración inmutable de cuentas y reglas de distribución de Finanzas 2.0.
 * Los porcentajes se expresan en puntos básicos (bps: 10000 = 100%) para operar en enteros.
 */

export const SUPPORTED_CURRENCIES = Object.freeze(['ARS', 'USD']);

export const HABITUAL_WEEKLY_INCOME_CENTS = 120000 * 100; // $120.000 ARS
export const CLARO_PAY_FIXED_CENTS = 3000 * 100; // $3.000 ARS

export const DEFAULT_REFERENCE_COSTS = Object.freeze({
  facultad: Object.freeze({
    id: 'facultad',
    label: 'Facultad',
    accountId: 'lemon_cash',
    amountCents: 56000 * 100,
    currency: 'ARS',
    periodicity: 'pending',
  }),
  gimnasio: Object.freeze({
    id: 'gimnasio',
    label: 'Gimnasio',
    accountId: 'cocos',
    amountCents: 45000 * 100,
    currency: 'ARS',
    periodicity: 'pending',
  }),
});

export const ACCOUNTS_CONFIG = Object.freeze([
  Object.freeze({
    id: 'mercado_pago',
    name: 'Mercado Pago',
    purpose: 'Transporte, cigarrillos y Uber',
    ruleType: 'percentage',
    basisPoints: 2000, // 20%
    percentageLabel: '20%',
    brandColor: '#00BCFF',
    isSavingsVault: false,
  }),
  Object.freeze({
    id: 'lemon_cash',
    name: 'Lemon Cash',
    purpose: 'Facultad',
    ruleType: 'percentage',
    basisPoints: 1275, // 12,75%
    percentageLabel: '12,75%',
    brandColor: '#FFD500',
    isSavingsVault: false,
  }),
  Object.freeze({
    id: 'cocos',
    name: 'Cocos',
    purpose: 'Gimnasio',
    ruleType: 'percentage',
    basisPoints: 1025, // 10,25%
    percentageLabel: '10,25%',
    brandColor: '#22E06B',
    isSavingsVault: false,
  }),
  Object.freeze({
    id: 'uala',
    name: 'Ualá',
    purpose: 'Salidas',
    ruleType: 'percentage',
    basisPoints: 1500, // 15%
    percentageLabel: '15%',
    brandColor: '#00D4FF',
    isSavingsVault: false,
  }),
  Object.freeze({
    id: 'astropay',
    name: 'AstroPay',
    purpose: 'Disfrute personal y colecciones',
    ruleType: 'percentage',
    basisPoints: 700, // 7%
    percentageLabel: '7%',
    brandColor: '#FF5A36',
    isSavingsVault: false,
  }),
  Object.freeze({
    id: 'claro_pay',
    name: 'Claro Pay',
    purpose: 'Plan de celular',
    ruleType: 'fixed',
    fixedCents: CLARO_PAY_FIXED_CENTS,
    percentageLabel: '$3.000 fijos',
    brandColor: '#E50019',
    isSavingsVault: false,
  }),
  Object.freeze({
    id: 'naranja_x',
    name: 'Naranja X',
    purpose: 'Ahorro y saldo restante',
    ruleType: 'remainder',
    percentageLabel: 'Remanente',
    brandColor: '#FF6B00',
    isSavingsVault: true,
  }),
]);

export const ACCOUNT_IDS = Object.freeze(ACCOUNTS_CONFIG.map((acc) => acc.id));
export const PERCENTAGE_ACCOUNTS = Object.freeze(
  ACCOUNTS_CONFIG.filter((acc) => acc.ruleType === 'percentage')
);
export const TOTAL_PERCENTAGE_BPS = PERCENTAGE_ACCOUNTS.reduce(
  (sum, acc) => sum + acc.basisPoints,
  0
); // 6500 bps = 65%
