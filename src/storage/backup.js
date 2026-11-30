import { SUPPORTED_CURRENCIES } from '../domain/accountsConfig.js';
import { isValidStateShape } from './localStore.js';
import { SCHEMA_VERSION } from './schema.js';

const VALID_MOVEMENT_TYPES = new Set([
  'income',
  'allocation',
  'saving',
  'expense',
  'adjustment',
]);

/**
 * Genera un respaldo JSON descargable del estado actual de Finanzas 2.0
 * (e incluye opcionalmente una instantánea de `financialDataV4` si existe).
 */
export function exportBackupJson(state, legacySnapshot = null) {
  if (!isValidStateShape(state)) {
    throw new Error('No se puede exportar un estado inválido.');
  }

  const payload = {
    app: 'Finanzas 2.0',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: state,
    legacyV4Snapshot: legacySnapshot,
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Parsea y valida estrictamente un respaldo JSON antes de restaurarlo.
 * Lanza un error descriptivo si el archivo está corrupto o es incompatible.
 *
 * @param {string} jsonText
 * @returns {{ data: object, legacyV4Snapshot: object|null, exportedAt: string|null }}
 */
export function parseAndValidateBackup(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    throw new Error('El archivo de respaldo está vacío.');
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('El respaldo no contiene JSON válido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Estructura de respaldo inválida.');
  }

  if (parsed.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(
      `Versión de respaldo incompatible (${parsed.schemaVersion ?? 'desconocida'}). Se esperaba versión ${SCHEMA_VERSION}.`
    );
  }

  if (!isValidStateShape(parsed.data)) {
    throw new Error('Los datos internos del respaldo no cumplen con el esquema v2.');
  }

  for (const currency of SUPPORTED_CURRENCIES) {
    const movements = parsed.data.currencies[currency].movements;
    for (const mov of movements) {
      if (!mov || typeof mov !== 'object') {
        throw new Error(`Movimiento inválido en ${currency}.`);
      }
      if (!VALID_MOVEMENT_TYPES.has(mov.type)) {
        throw new Error(`Tipo de movimiento desconocido: ${mov.type}`);
      }
      if (mov.currency !== currency) {
        throw new Error(
          `Inconsistencia de moneda: movimiento ${mov.currency} dentro del bloque ${currency}.`
        );
      }
      if (!Number.isInteger(mov.amountCents)) {
        throw new Error(`Importe inválido en movimiento ${mov.id || 'sin ID'}.`);
      }
    }
  }

  return {
    data: parsed.data,
    legacyV4Snapshot: parsed.legacyV4Snapshot || null,
    exportedAt: parsed.exportedAt || null,
  };
}
