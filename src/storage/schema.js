import { DEFAULT_REFERENCE_COSTS } from '../domain/accountsConfig.js';

export const SCHEMA_VERSION = 2;
export const STORAGE_KEY = 'finanzas2Data';
export const LEGACY_STORAGE_KEY = 'financialDataV4';
export const LEGACY_BACKUP_KEY = 'financialDataV4_backup';

/**
 * Crea un estado inicial limpio para Finanzas 2.0 (esquema v2).
 * Mantiene ARS y USD completamente aislados.
 */
export function createEmptyState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      migratedFromV4: false,
    },
    settings: {
      activeCurrency: 'ARS',
      claroPayPeriodicity: 'pending',
      referenceCosts: {
        facultad: { ...DEFAULT_REFERENCE_COSTS.facultad },
        gimnasio: { ...DEFAULT_REFERENCE_COSTS.gimnasio },
      },
    },
    currencies: {
      ARS: {
        movements: [],
        goals: [],
        lastDistribution: null,
      },
      USD: {
        movements: [],
        goals: [],
        lastDistribution: null,
      },
    },
    legacyArchive: null,
  };
}
