/**
 * customDatePicker.js — Calendario Luminous Dark Glass · Emerald
 * para reemplazar el selector de fechas nativo manteniendo el <input type="date"> sincronizado.
 */

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const WEEKDAYS = ['DO', 'LU', 'MA', 'MI', 'JU', 'VI', 'SA'];

let activeDateCloser = null;

function closeAnyDatePicker() {
  if (activeDateCloser) {
    activeDateCloser();
    activeDateCloser = null;
  }
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toIsoDate(year, monthIndex, day) {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function formatDisplayDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'Seleccionar fecha';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function parseIso(iso) {
  if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split('-').map(Number);
    return { year: y, month: m - 1, day: d };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

export function enhanceDatePickers(root) {
  if (!root) return;
  const inputs = root.querySelectorAll('input[type="date"]:not([data-enhanced="true"])');

  for (const input of inputs) {
    input.dataset.enhanced = 'true';

    const wrapper = document.createElement('div');
    wrapper.className = 'custom-datepicker';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-datepicker-trigger tabular';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');

    const textSpan = document.createElement('span');
    textSpan.textContent = formatDisplayDate(input.value);

    const calIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    calIcon.setAttribute('viewBox', '0 0 24 24');
    calIcon.setAttribute('width', '17');
    calIcon.setAttribute('height', '17');
    calIcon.setAttribute('aria-hidden', 'true');
    calIcon.classList.add('custom-datepicker-icon');
    calIcon.innerHTML = '<rect x="3" y="4" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 2v4M16 2v4M3 10h18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';

    trigger.append(textSpan, calIcon);

    const popover = document.createElement('div');
    popover.className = 'custom-datepicker-popover';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', 'Selector de fecha');
    popover.hidden = true;

    let viewState = parseIso(input.value);

    const closePopover = () => {
      popover.hidden = true;
      wrapper.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
    };

    const renderCalendar = () => {
      const { year, month } = viewState;
      const firstWeekday = new Date(year, month, 1).getDay();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const now = new Date();
      const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());

      const cells = [];
      for (let i = 0; i < firstWeekday; i += 1) {
        cells.push('<span class="dp-empty"></span>');
      }
      for (let d = 1; d <= daysInMonth; d += 1) {
        const iso = toIsoDate(year, month, d);
        const isSelected = iso === input.value;
        const isToday = iso === todayIso;
        cells.push(
          `<button type="button" class="dp-day tabular ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}" data-dp-iso="${iso}">${d}</button>`
        );
      }

      popover.innerHTML = `
        <div class="dp-header">
          <span class="dp-title">${MONTH_NAMES[month]} ${year}</span>
          <div class="dp-nav">
            <button type="button" class="dp-nav-btn" data-dp-prev aria-label="Mes anterior">‹</button>
            <button type="button" class="dp-nav-btn" data-dp-next aria-label="Mes siguiente">›</button>
          </div>
        </div>
        <div class="dp-weekdays">
          ${WEEKDAYS.map((w) => `<span>${w}</span>`).join('')}
        </div>
        <div class="dp-grid">
          ${cells.join('')}
        </div>
        <div class="dp-footer">
          <button type="button" class="dp-action-btn" data-dp-today>Hoy</button>
          <button type="button" class="dp-action-btn is-muted" data-dp-close>Cerrar</button>
        </div>
      `;

      popover.querySelector('[data-dp-prev]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        viewState.month -= 1;
        if (viewState.month < 0) {
          viewState.month = 11;
          viewState.year -= 1;
        }
        renderCalendar();
      });

      popover.querySelector('[data-dp-next]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        viewState.month += 1;
        if (viewState.month > 11) {
          viewState.month = 0;
          viewState.year += 1;
        }
        renderCalendar();
      });

      popover.querySelector('[data-dp-today]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        input.value = todayIso;
        textSpan.textContent = formatDisplayDate(todayIso);
        input.dispatchEvent(new Event('change', { bubbles: true }));
        closePopover();
        activeDateCloser = null;
      });

      popover.querySelector('[data-dp-close]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closePopover();
        activeDateCloser = null;
      });

      for (const dayBtn of popover.querySelectorAll('[data-dp-iso]')) {
        dayBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const iso = dayBtn.dataset.dpIso;
          input.value = iso;
          textSpan.textContent = formatDisplayDate(iso);
          input.dispatchEvent(new Event('change', { bubbles: true }));
          closePopover();
          activeDateCloser = null;
        });
      }
    };

    popover.addEventListener('click', (e) => e.stopPropagation());

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (popover.hidden) {
        closeAnyDatePicker();
        viewState = parseIso(input.value);
        renderCalendar();
        popover.classList.remove('is-align-right');
        const rect = trigger.getBoundingClientRect();
        const shell = trigger.closest('.app-shell') || document.documentElement;
        const maxRight = Math.min(window.innerWidth, shell.getBoundingClientRect().right);
        if (rect.left + 296 > maxRight - 8) {
          popover.classList.add('is-align-right');
        }
        popover.hidden = false;
        wrapper.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
        activeDateCloser = closePopover;
      } else {
        closePopover();
        activeDateCloser = null;
      }
    });

    input.classList.add('sr-only');
    input.tabIndex = -1;
    input.parentNode.insertBefore(wrapper, input);
    wrapper.append(input, trigger, popover);
  }
}

document.addEventListener('click', () => closeAnyDatePicker());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAnyDatePicker();
});
