/**
 * gestures.js — Navegación por deslizamiento horizontal entre vistas.
 *
 * Requisitos:
 * - Swipe izquierda → vista siguiente; swipe derecha → vista anterior.
 * - No interferir con scroll vertical.
 * - No activarse en inputs, selects, textareas, rangos, charts ni scrollables.
 * - Umbral mínimo de desplazamiento para evitar falsos positivos.
 * - Respeta prefers-reduced-motion (desactiva transición animada, igual cambia sección).
 * - Sincronizado con el store (misma fuente de verdad que los botones de nav).
 */

const VIEWS = ['inicio', 'cuentas', 'historial'];

/** Etiquetas de dirección del gesto para accesibilidad en la animación */
const SLIDE_CLASS = {
  next: 'slide-to-next',
  prev: 'slide-to-prev',
};

/**
 * Detecta si el elemento origen del toque está dentro de un control
 * que debe manejar el gesto horizontal por sí mismo.
 */
function isTouchExcluded(target) {
  const EXCLUDED = ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'];
  if (EXCLUDED.includes(target.tagName)) return true;

  // input[type=range] y controles similares
  if (target.closest('input[type="range"]')) return true;

  // Canvas (gráficos)
  if (target.closest('canvas')) return true;

  // Elementos con scroll horizontal propio
  const scrollable = target.closest('[data-no-swipe], .wallet-tabs, .wallet-cards-strip');
  if (scrollable) return true;

  // Si el elemento tiene overflow-x scroll / auto y puede desplazarse
  let el = target;
  while (el && el !== document.body) {
    const style = window.getComputedStyle(el);
    const overflowX = style.overflowX;
    if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth) {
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
  let tracking = false;
  let excluded = false;

  const MIN_SWIPE_X = 55;   // px mínimos horizontales para considerar swipe
  const MAX_ANGLE = 40;      // grados máximos de desviación vertical permitidos

  function onTouchStart(e) {
    if (e.touches.length !== 1) {
      tracking = false;
      return;
    }
    const touch = e.touches[0];
    startX = touch.clientX;
    startY = touch.clientY;
    tracking = true;
    excluded = isTouchExcluded(e.target);
  }

  function onTouchEnd(e) {
    if (!tracking || excluded) {
      tracking = false;
      return;
    }
    tracking = false;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;

    // Ignorar si el movimiento es demasiado pequeño
    if (Math.abs(dx) < MIN_SWIPE_X) return;

    // Ignorar si la diagonal es muy pronunciada (gesto más vertical que horizontal)
    const angle = Math.abs(Math.atan2(Math.abs(dy), Math.abs(dx)) * (180 / Math.PI));
    if (angle > MAX_ANGLE) return;

    const { activeView } = store.getSnapshot();
    const idx = VIEWS.indexOf(activeView);
    if (idx === -1) return;

    if (dx < 0) {
      // Swipe izquierda → siguiente sección
      if (idx < VIEWS.length - 1) {
        navigateTo(VIEWS[idx + 1], 'next');
      }
    } else {
      // Swipe derecha → sección anterior
      if (idx > 0) {
        navigateTo(VIEWS[idx - 1], 'prev');
      }
    }
  }

  function navigateTo(view, direction) {
    if (!prefersReduced) {
      // Aplica clase de dirección para la transición CSS
      appMain.classList.remove(SLIDE_CLASS.next, SLIDE_CLASS.prev);
      // Forzar reflow antes de agregar clase nueva
      void appMain.offsetWidth;
      appMain.classList.add(SLIDE_CLASS[direction]);
      // Limpiar la clase al terminar la transición
      appMain.addEventListener(
        'animationend',
        () => appMain.classList.remove(SLIDE_CLASS.next, SLIDE_CLASS.prev),
        { once: true }
      );
    }
    store.setView(view);
  }

  appMain.addEventListener('touchstart', onTouchStart, { passive: true });
  appMain.addEventListener('touchend', onTouchEnd, { passive: true });

  return () => {
    appMain.removeEventListener('touchstart', onTouchStart);
    appMain.removeEventListener('touchend', onTouchEnd);
  };
}
