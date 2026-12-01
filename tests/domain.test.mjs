import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  ACCOUNTS_CONFIG,
  CLARO_PAY_FIXED_CENTS,
  HABITUAL_WEEKLY_INCOME_CENTS,
  TOTAL_PERCENTAGE_BPS,
} from '../src/domain/accountsConfig.js';
import { calculateDistribution } from '../src/domain/distribution.js';
import {
  computeCurrencySummary,
  registerAdjustment,
  registerExpense,
  registerIncome,
} from '../src/domain/ledger.js';
import { toCents, fromCents } from '../src/domain/validators.js';
import { createEmptyState, LEGACY_BACKUP_KEY, LEGACY_STORAGE_KEY, STORAGE_KEY } from '../src/storage/schema.js';
import { loadState, saveState } from '../src/storage/localStore.js';
import { loadOrMigrateState } from '../src/storage/migration.js';
import { exportBackupJson, parseAndValidateBackup } from '../src/storage/backup.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

describe('Configuración de cuentas y precisión monetaria', () => {
  it('mantiene las 7 cuentas aprobadas y exactamente 65% en asignaciones porcentuales', () => {
    assert.equal(ACCOUNTS_CONFIG.length, 7);
    assert.equal(TOTAL_PERCENTAGE_BPS, 6500);
  });

  it('convierte importes a centavos enteros sin desvíos de coma flotante', () => {
    assert.equal(toCents(120000), 12000000);
    assert.equal(toCents(1234.56), 123456);
    assert.equal(fromCents(123456), 1234.56);
  });
});

describe('Distribución de ingresos (calculateDistribution)', () => {
  it('distribuye $120.000 ARS con Claro Pay pendiente sin descontarlo automáticamente', () => {
    const res = calculateDistribution({
      incomeCents: HABITUAL_WEEKLY_INCOME_CENTS,
      currency: 'ARS',
      claroPayPeriodicity: 'pending',
    });

    assert.equal(res.allocationsByAccount.mercado_pago, 2400000); // 20% = $24.000
    assert.equal(res.allocationsByAccount.lemon_cash, 1530000); // 12,75% = $15.300
    assert.equal(res.allocationsByAccount.cocos, 1230000); // 10,25% = $12.300
    assert.equal(res.allocationsByAccount.uala, 1800000); // 15% = $18.000
    assert.equal(res.allocationsByAccount.astropay, 840000); // 7% = $8.400
    assert.equal(res.allocationsByAccount.claro_pay, 0);
    assert.equal(res.claroPayStatus, 'pending_not_applied');
    assert.equal(res.allocationsByAccount.naranja_x, 4200000); // 35% = $42.000
    assert.equal(res.requiresDecision, false);
  });

  it('aplica $3.000 a Claro Pay cuando el usuario lo solicita expresamente y deja $39.000 en Naranja X', () => {
    const res = calculateDistribution({
      incomeCents: HABITUAL_WEEKLY_INCOME_CENTS,
      currency: 'ARS',
      claroPayPeriodicity: 'pending',
      applyClaroPay: true,
    });

    assert.equal(res.claroPayCents, CLARO_PAY_FIXED_CENTS);
    assert.equal(res.claroPayStatus, 'applied');
    assert.equal(res.naranjaXCents, 3900000); // $39.000
    assert.equal(
      res.totalPercentageCents + res.claroPayCents + res.naranjaXCents,
      HABITUAL_WEEKLY_INCOME_CENTS
    );
  });

  it('mantiene exactitud en ingresos variables con decimales ($123.456,78)', () => {
    const incomeCents = toCents(123456.78);
    const res = calculateDistribution({
      incomeCents,
      currency: 'ARS',
      applyClaroPay: true,
    });

    const sumAll = res.breakdown.reduce((acc, item) => acc + item.amountCents, 0);
    assert.equal(sumAll, incomeCents);
  });

  it('advierte insuficiencia y solicita decisión si tras el 65% no alcanza para Claro Pay ($7.000)', () => {
    const incomeCents = toCents(7000); // 65% = $4.550, quedan $2.450 < $3.000
    const res = calculateDistribution({
      incomeCents,
      currency: 'ARS',
      applyClaroPay: true,
    });

    assert.equal(res.requiresDecision, true);
    assert.equal(res.shortfallCents, toCents(550));
    assert.equal(res.claroPayStatus, 'insufficient_requires_decision');
    assert.ok(res.naranjaXCents >= 0);
  });

  it('resuelve insuficiencia con decisión explícita "skip" o "partial" sin saldos negativos', () => {
    const incomeCents = toCents(7000);
    const skipped = calculateDistribution({
      incomeCents,
      currency: 'ARS',
      applyClaroPay: true,
      claroPayDecision: 'skip',
    });
    assert.equal(skipped.requiresDecision, false);
    assert.equal(skipped.claroPayCents, 0);
    assert.equal(skipped.naranjaXCents, toCents(2450));

    const partial = calculateDistribution({
      incomeCents,
      currency: 'ARS',
      applyClaroPay: true,
      claroPayDecision: 'partial',
    });
    assert.equal(partial.requiresDecision, false);
    assert.equal(partial.claroPayCents, toCents(2450));
    assert.equal(partial.naranjaXCents, 0);
  });
});

describe('Libro mayor, saldos reales disponibles y separación ARS/USD', () => {
  it('diferencia ingresos, asignaciones, gastos reales, ahorros y saldo disponible real', () => {
    let state = createEmptyState();
    const { nextState: s1 } = registerIncome(state, {
      incomeCents: HABITUAL_WEEKLY_INCOME_CENTS,
      currency: 'ARS',
      date: '2026-11-30',
      applyClaroPay: true,
    });
    state = s1;

    // Gasto real de $10.000 en Ualá (tenía $18.000 asignados)
    const { nextState: s2 } = registerExpense(state, {
      accountId: 'uala',
      amountCents: toCents(10000),
      currency: 'ARS',
      date: '2026-11-30',
      note: 'Cena',
    });
    state = s2;

    const summary = computeCurrencySummary(state, 'ARS');
    assert.equal(summary.totalIncomeCents, toCents(120000));
    assert.equal(summary.totalSpentCents, toCents(10000));
    assert.equal(summary.accounts.uala.allocatedCents, toCents(18000));
    assert.equal(summary.accounts.uala.spentCents, toCents(10000));
    assert.equal(summary.accounts.uala.availableCents, toCents(8000));
    assert.equal(summary.savedAvailableCents, toCents(39000));
    assert.equal(summary.totalAvailableCents, toCents(110000));
  });

  it('impide registrar gastos o ajustes que generen saldos negativos artificiales', () => {
    const { nextState } = registerIncome(createEmptyState(), {
      incomeCents: toCents(10000),
      currency: 'ARS',
      date: '2026-11-30',
    });

    assert.throws(() => {
      registerExpense(nextState, {
        accountId: 'astropay', // 7% = $700
        amountCents: toCents(1000),
        currency: 'ARS',
        date: '2026-11-30',
      });
    }, /Saldo insuficiente/);

    assert.throws(() => {
      registerAdjustment(nextState, {
        accountId: 'astropay',
        deltaCents: -toCents(800),
        currency: 'ARS',
        date: '2026-11-30',
      });
    }, /saldo negativo artificial/);
  });

  it('mantiene aislamiento estricto entre ARS y USD', () => {
    let state = createEmptyState();
    state = registerIncome(state, {
      incomeCents: toCents(120000),
      currency: 'ARS',
      date: '2026-11-30',
    }).nextState;

    state = registerIncome(state, {
      incomeCents: toCents(200),
      currency: 'USD',
      date: '2026-11-30',
    }).nextState;

    const ars = computeCurrencySummary(state, 'ARS');
    const usd = computeCurrencySummary(state, 'USD');

    assert.equal(ars.totalAvailableCents, toCents(120000));
    assert.equal(usd.totalAvailableCents, toCents(200));
  });
});

describe('Persistencia local, migración protegida y respaldo JSON', () => {
  it('guarda y carga el estado en almacenamiento local y tolera JSON corrupto', () => {
    const storage = createMemoryStorage();
    const state = registerIncome(createEmptyState(), {
      incomeCents: toCents(50000),
      currency: 'ARS',
      date: '2026-11-30',
    }).nextState;

    const saved = saveState(state, storage);
    assert.equal(saved.ok, true);

    const loaded = loadState(storage);
    assert.equal(loaded.error, null);
    assert.equal(loaded.isNew, false);
    assert.equal(computeCurrencySummary(loaded.state, 'ARS').totalAvailableCents, toCents(50000));

    storage.setItem(STORAGE_KEY, '{corrupto');
    const corrupted = loadState(storage);
    assert.ok(corrupted.error);
    assert.equal(corrupted.state.schemaVersion, 2);
  });

  it('migra desde financialDataV4 sin modificar ni eliminar la clave original', () => {
    const legacyPayload = {
      currentMonth: '2026-11',
      months: {
        '2026-11': {
          weeks: [{ amount: 120000, wallet: 'Brubank' }],
          savings: [{ amount: 30000 }],
          manualSavings: [],
          closed: false,
        },
      },
      goal: { name: 'Notebook', targetAmount: 1000, targetCurrency: 'USD' },
      lastIncome: 120000,
      lastCurrency: 'ARS',
    };
    const originalRaw = JSON.stringify(legacyPayload);
    const storage = createMemoryStorage({
      [LEGACY_STORAGE_KEY]: originalRaw,
    });

    const result = loadOrMigrateState(storage);
    assert.equal(result.error, null);
    assert.equal(result.migrated, true);
    assert.equal(result.backedUp, true);

    // La clave original permanece intacta
    assert.equal(storage.getItem(LEGACY_STORAGE_KEY), originalRaw);
    assert.equal(storage.getItem(LEGACY_BACKUP_KEY), originalRaw);
    assert.equal(result.state.meta.migratedFromV4, true);
    assert.deepEqual(result.state.legacyArchive.months, legacyPayload.months);
  });

  it('exporta y valida respaldos JSON rechazando archivos inválidos o inconsistentes', () => {
    const state = registerIncome(createEmptyState(), {
      incomeCents: toCents(120000),
      currency: 'ARS',
      date: '2026-11-30',
    }).nextState;

    const json = exportBackupJson(state);
    const restored = parseAndValidateBackup(json);
    assert.equal(restored.data.schemaVersion, 2);
    assert.equal(computeCurrencySummary(restored.data, 'ARS').totalAvailableCents, toCents(120000));

    assert.throws(() => parseAndValidateBackup('no-json'), /JSON válido/);
    assert.throws(
      () => parseAndValidateBackup(JSON.stringify({ schemaVersion: 1, data: {} })),
      /Versión de respaldo incompatible/
    );
  });
});
