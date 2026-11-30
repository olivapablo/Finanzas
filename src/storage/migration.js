import { loadState, saveState } from './localStore.js';
import {
  LEGACY_BACKUP_KEY,
  LEGACY_STORAGE_KEY,
  createEmptyState,
} from './schema.js';

function resolveStorage(adapter) {
  if (adapter) return adapter;
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

/**
 * Ejecuta la migración protegida desde `financialDataV4` hacia `finanzas2Data`.
 *
 * Garantías:
 * - Nunca elimina ni sobrescribe `financialDataV4`.
 * - Crea una copia de seguridad en `financialDataV4_backup` si aún no existe.
 * - Preserva los registros históricos de `financialDataV4` en `legacyArchive` sin inventar
 *   asignaciones nuevas ni mezclar monedas.
 *
 * @param {Storage} [adapter]
 * @returns {{ state: object, migrated: boolean, backedUp: boolean, error: string|null }}
 */
export function loadOrMigrateState(adapter) {
  const storage = resolveStorage(adapter);
  const current = loadState(storage);

  if (!current.isNew) {
    return {
      state: current.state,
      migrated: false,
      backedUp: false,
      error: current.error,
    };
  }

  if (!storage) {
    return { state: current.state, migrated: false, backedUp: false, error: null };
  }

  const legacyRaw = storage.getItem(LEGACY_STORAGE_KEY);
  if (!legacyRaw) {
    return { state: current.state, migrated: false, backedUp: false, error: null };
  }

  let backedUp = false;
  try {
    if (!storage.getItem(LEGACY_BACKUP_KEY)) {
      storage.setItem(LEGACY_BACKUP_KEY, legacyRaw);
      backedUp = true;
    }

    const legacyParsed = JSON.parse(legacyRaw);
    const nextState = createEmptyState();
    nextState.meta.migratedFromV4 = true;
    nextState.meta.migratedAt = new Date().toISOString();

    if (legacyParsed.lastCurrency === 'USD' || legacyParsed.lastCurrency === 'ARS') {
      nextState.settings.activeCurrency = legacyParsed.lastCurrency;
    }

    nextState.legacyArchive = {
      sourceKey: LEGACY_STORAGE_KEY,
      archivedAt: new Date().toISOString(),
      currentMonth: legacyParsed.currentMonth || null,
      months: legacyParsed.months || {},
      goal: legacyParsed.goal || null,
      lastIncome: legacyParsed.lastIncome ?? null,
      lastCurrency: legacyParsed.lastCurrency || 'ARS',
    };

    const saved = saveState(nextState, storage);
    if (!saved.ok) {
      return { state: nextState, migrated: false, backedUp, error: saved.error };
    }

    return { state: nextState, migrated: true, backedUp, error: null };
  } catch (err) {
    return {
      state: createEmptyState(),
      migrated: false,
      backedUp,
      error: `Error al migrar desde ${LEGACY_STORAGE_KEY}: ${err.message}`,
    };
  }
}
