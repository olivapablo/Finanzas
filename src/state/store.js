import { ACCOUNTS_CONFIG } from '../domain/accountsConfig.js';
import { saveState } from '../storage/localStore.js';
import { loadOrMigrateState } from '../storage/migration.js';

const VALID_VIEWS = new Set(['inicio', 'cuentas', 'historial']);

export function createAppStore() {
  const migrationResult = loadOrMigrateState();
  let state = migrationResult.state;
  let activeView = 'inicio';
  let selectedAccountId = ACCOUNTS_CONFIG[0].id;
  const listeners = new Set();

  function notify() {
    const snapshot = getSnapshot();
    for (const listener of listeners) {
      listener(snapshot);
    }
  }

  function getSnapshot() {
    return {
      state,
      activeView,
      activeCurrency: state.settings?.activeCurrency || 'ARS',
      selectedAccountId,
      migrationInfo: {
        migrated: migrationResult.migrated,
        backedUp: migrationResult.backedUp,
        error: migrationResult.error,
      },
    };
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function setView(viewName) {
    if (!VALID_VIEWS.has(viewName) || activeView === viewName) return;
    activeView = viewName;
    notify();
  }

  function setCurrency(currency) {
    if (currency !== 'ARS' && currency !== 'USD') return;
    if (state.settings?.activeCurrency === currency) return;
    state = {
      ...state,
      settings: {
        ...state.settings,
        activeCurrency: currency,
      },
    };
    saveState(state);
    notify();
  }

  function setSelectedAccount(accountId) {
    if (!ACCOUNTS_CONFIG.some((acc) => acc.id === accountId)) return;
    selectedAccountId = accountId;
    notify();
  }

  function updateState(nextState) {
    state = nextState;
    const saved = saveState(state);
    notify();
    return saved;
  }

  return {
    getSnapshot,
    subscribe,
    setView,
    setCurrency,
    setSelectedAccount,
    updateState,
  };
}
