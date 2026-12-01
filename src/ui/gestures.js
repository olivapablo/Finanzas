/**
 * gestures.js — Navegación por deslizamiento horizontal entre vistas.
 *
 * Requisitos:
 * - Swipe izquierda → vista siguiente; swipe derecha → vista anterior.
 * - No interferir con scroll vertical ni con gestos nativos de borde del SO.
 * - No activarse en inputs, selects, textareas, rangos, charts ni tiras con scroll horizontal.
 * - Umbral equilibrado para evitar falsos positivos.
 * - Respeta prefers-reduced-motion (cambia de sección sin animación).
 * - Sincronizado con el store (misma fuente de verdad que los botones de nav).
 */

const VIEWS = ['inicio', 'cuentas', 'historial'];

const SLIDE_CLASS = {
  next: 'slide-to-next',
  prev: 'slide-to-prev',
};

/**
 * Detecta si el toque comenzó dentro de un control que requiere
 * interacción horizontal propia (inputs, selects, tiras scrollables).
 */
function isTouchExcluded(target) {
  if (!(target instanceof Element)) return false;

  if (target.closest('input, textarea, select, [contenteditable="true"], canvas')) {
    return true;
  }

  // Tiras y sub-navegaciones con desplazamiento horizontal propio
  if (target.closest('[data-no-swipe], .wallet-tabs, .wallet-cards-strip, .history-subnav, .custom-select-menu, .custom-datepicker-popover')) {
    return true;
  }

  // Cualquier otro contenedor con scroll horizontal real
  let el = target;
  while (el && el !== document.body) {
    const style = window.getComputedStyle(el);
    if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 2) {
      return true;
    }
    el = el.parentElement;
  }

  return false;
}

/**
 * Inicializa la navegación por gestos táctiles.
 * @param {object} store — estado central de la app (getSnapshot / setView / subscribe)
 * @returns {() => void} función para desregistrar los listeners
 */
export function initGestures(store) {
  const appMain = document.getElementById('appMain');
  if (!appMain) return () => {};

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let tracking = false;
  let excluded = false;

  const MIN_SWIPE_X = 45;     // px mínimos horizontales
  const MAX_ANGLE = 42;       // grados máximos de desviación vertical
  const MAX_DURATION = 800;   // ms máximos para considerar swipe intencional
  const EDGE_GUARD = 16;      // px de margen para no interferir con gesto "Atrás" del SO

  function onTouchStart(e) {
    if (e.touches.length !== 1) {
      tracking = false;
      return;
    }
    const touch = e.touches[0];
    // Respetar gestos nativos en los bordes extremos de la pantalla
    if (touch.clientX < EDGE_GUARD || touch.clientX > window.innerWidth - EDGE_GUARD) {
      tracking = false;
      return;
    }
    startX = touch.clientX;
    startY = touch.clientY;
    startTime = Date.now();
    tracking = true;
    excluded = isTouchExcluded(e.target);
  }

  function onTouchCancel() {
    tracking = false;
  }

  function onTouchEnd(e) {
    if (!tracking || excluded) {
      tracking = false;
      return;
    }
    tracking = false;

    if (Date.now() - startTime > MAX_DURATION) return;

    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;

    if (Math.abs(dx) < MIN_SWIPE_X) return;

    const angle = Math.abs(Math.atan2(Math.abs(dy), Math.abs(dx)) * (180 / Math.PI));
    if (angle > MAX_ANGLE) return;

    const { activeView } = store.getSnapshot();
    const idx = VIEWS.indexOf(activeView);
    if (idx === -1) return;

    if (dx < 0 && idx < VIEWS.length - 1) {
      navigateTo(VIEWS[idx + 1], 'next');
    } else if (dx > 0 && idx > 0) {
      navigateTo(VIEWS[idx - 1], 'prev');
    }
  }

  function navigateTo(view, direction) {
    if (!prefersReduced) {
      appMain.classList.remove(SLIDE_CLASS.next, SLIDE_CLASS.prev);
      void appMain.offsetWidth;
      appMain.classList.add(SLIDE_CLASS[direction]);
      appMain.addEventListener(
        'animationend',
        () => appMain.classList.remove(SLIDE_CLASS.next, SLIDE_CLASS.prev),
        { once: true }
      );
    }
    store.setView(view);
  }

  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchcancel', onTouchCancel, { passive: true });
  document.addEventListener('touchend', onTouchEnd, { passive: true });

  return () => {
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchcancel', onTouchCancel);
    document.removeEventListener('touchend', onTouchEnd);
  };
}
