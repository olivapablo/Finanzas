import { createAppStore } from './state/store.js';
import { createAccountsView } from './ui/accountsView.js';
import { createHistoryView } from './ui/historyView.js';
import { createHomeView } from './ui/homeView.js';
import { initNavigation } from './ui/navigation.js';
import { initGestures } from './ui/gestures.js';

const store = createAppStore();
const homeView = createHomeView(store);
const accountsView = createAccountsView(store);
const historyView = createHistoryView(store);

function renderAll(snapshot) {
  homeView.render(snapshot);
  accountsView.render(snapshot);
  historyView.render(snapshot);
}

function bootstrap() {
  initNavigation(store);
  initGestures(store);
  renderAll(store.getSnapshot());
  store.subscribe(renderAll);

  // Registrar Service Worker y activar actualizaciones limpias
  if ('serviceWorker' in navigator) {
    let refreshing = false;
    const hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker.register('./service-worker.js', { updateViaCache: 'none' }).then((reg) => {
      reg.update().catch(() => {});
    }).catch((err) => {
      console.warn('[App] Error al registrar SW:', err);
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
