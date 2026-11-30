import { SCHEMA_VERSION, STORAGE_KEY, createEmptyState } from './schema.js';

function resolveStorage(adapter) {
  if (adapter) return adapter;
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

/**
 * Verifica que un objeto de estado cumpla con la estructura mínima del esquema v2.
 */
export function isValidStateShape(candidate) {
  if (!candidate || typeof candidate !== 'object') return false;
  if (candidate.schemaVersion !== SCHEMA_VERSION) return false;
  if (!candidate.currencies || !candidate.currencies.ARS || !candidate.currencies.USD) {
    return false;
  }
  if (
    !Array.isArray(candidate.currencies.ARS.movements) ||
    !Array.isArray(candidate.currencies.USD.movements)
  ) {
    return false;
  }
  return true;
}

/**
 * Carga el estado desde almacenamiento local de forma segura.
 * @returns {{ state: object, isNew: boolean, error: string|null }}
 */
export function loadState(adapter) {
  const storage = resolveStorage(adapter);
  if (!storage) {
    return { state: createEmptyState(), isNew: true, error: null };
  }

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return { state: createEmptyState(), isNew: true, error: null };
    }
    const parsed = JSON.parse(raw);
    if (!isValidStateShape(parsed)) {
      return {
        state: createEmptyState(),
        isNew: false,
        error: 'El esquema guardado es inválido o incompatible.',
      };
    }
    return { state: parsed, isNew: false, error: null };
  } catch (err) {
    return {
      state: createEmptyState(),
      isNew: false,
      error: `No se pudo leer el almacenamiento local: ${err.message}`,
    };
  }
}

/**
 * Guarda el estado en almacenamiento local actualizando `updatedAt`.
 * @returns {{ ok: boolean, error: string|null }}
 */
export function saveState(state, adapter) {
  if (!isValidStateShape(state)) {
    return { ok: false, error: 'Intento de guardar un estado con esquema inválido.' };
  }

  const storage = resolveStorage(adapter);
  if (!storage) {
    return { ok: false, error: 'Almacenamiento local no disponible.' };
  }

  try {
    const payload = {
      ...state,
      meta: {
        ...state.meta,
        updatedAt: new Date().toISOString(),
      },
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: `Error al guardar en localStorage: ${err.message}` };
  }
}
