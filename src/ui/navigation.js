/**
 * Inicializa la navegación por píldora flotante (Inicio, Cuentas, Historial)
 * y el conmutador de moneda aislada (ARS | USD).
 */
export function initNavigation(store) {
  const navButtons = Array.from(document.querySelectorAll('[data-nav-view]'));
  const currencyButtons = Array.from(document.querySelectorAll('[data-currency]'));
  const viewSections = Array.from(document.querySelectorAll('[data-view-section]'));
  const appMain = document.getElementById('appMain');
  let lastView = store.getSnapshot().activeView;
  let lastCurrency = store.getSnapshot().activeCurrency;

  for (const btn of navButtons) {
    btn.addEventListener('click', () => {
      store.setView(btn.dataset.navView);
    });
  }

  for (const btn of currencyButtons) {
    btn.addEventListener('click', () => {
      store.setCurrency(btn.dataset.currency);
    });
  }

  function syncNavigation({ activeView, activeCurrency }) {
    for (const btn of navButtons) {
      const isCurrent = btn.dataset.navView === activeView;
      if (isCurrent) {
        btn.setAttribute('aria-current', 'page');
        btn.setAttribute('aria-selected', 'true');
      } else {
        btn.removeAttribute('aria-current');
        btn.setAttribute('aria-selected', 'false');
      }
    }

    for (const section of viewSections) {
      section.hidden = section.dataset.viewSection !== activeView;
    }

    if (activeView !== lastView) {
      lastView = activeView;
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (activeView === 'cuentas') {
        requestAnimationFrame(() => {
          const tabs = document.querySelector('#view-cuentas .wallet-tabs');
          const selected = tabs?.querySelector('.wallet-tab[aria-selected="true"]');
          if (tabs && selected && tabs.clientWidth > 0) {
            tabs.scrollLeft = Math.max(
              0,
              selected.offsetLeft - tabs.clientWidth / 2 + selected.offsetWidth / 2
            );
          }
        });
      }
    }

    for (const btn of currencyButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.currency === activeCurrency));
    }

    if (appMain && activeCurrency !== lastCurrency) {
      lastCurrency = activeCurrency;
      appMain.classList.remove('is-currency-switching');
      void appMain.offsetWidth;
      appMain.classList.add('is-currency-switching');
    }
  }

  syncNavigation(store.getSnapshot());
  return store.subscribe(syncNavigation);
}
