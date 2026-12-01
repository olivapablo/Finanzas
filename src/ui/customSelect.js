/**
 * customSelect.js — Mejora los <select> nativos con un desplegable
 * Luminous Dark Glass · Emerald manteniendo sincronizado el <select> real.
 */

let activeCloseHandler = null;

function closeAnyOpenSelect() {
  if (activeCloseHandler) {
    activeCloseHandler();
    activeCloseHandler = null;
  }
}

export function enhanceSelects(root) {
  if (!root) return;
  const selects = root.querySelectorAll('select:not([data-enhanced="true"])');

  for (const select of selects) {
    select.dataset.enhanced = 'true';
    const isFilter = select.classList.contains('filter-select');

    const wrapper = document.createElement('div');
    wrapper.className = `custom-select ${isFilter ? 'is-filter' : ''}`;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const labelSpan = document.createElement('span');
    labelSpan.className = 'custom-select-label';

    const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevron.setAttribute('viewBox', '0 0 24 24');
    chevron.setAttribute('width', '16');
    chevron.setAttribute('height', '16');
    chevron.setAttribute('aria-hidden', 'true');
    chevron.classList.add('custom-select-chevron');
    chevron.innerHTML = '<path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';

    trigger.append(labelSpan, chevron);

    const menu = document.createElement('ul');
    menu.className = 'custom-select-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;

    const syncFromSelect = () => {
      const selectedOpt = select.options[select.selectedIndex];
      labelSpan.textContent = selectedOpt ? selectedOpt.textContent : '';
      menu.innerHTML = '';

      Array.from(select.options).forEach((opt) => {
        const li = document.createElement('li');
        li.className = 'custom-select-option';
        li.setAttribute('role', 'option');
        li.dataset.value = opt.value;
        const isSelected = opt.value === select.value;
        li.setAttribute('aria-selected', String(isSelected));
        if (isSelected) li.classList.add('is-selected');

        const text = document.createElement('span');
        text.textContent = opt.textContent;

        const check = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        check.setAttribute('viewBox', '0 0 24 24');
        check.setAttribute('width', '15');
        check.setAttribute('height', '15');
        check.setAttribute('aria-hidden', 'true');
        check.classList.add('custom-select-check');
        check.innerHTML = '<path d="M5 13l4 4L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';

        li.append(text, check);

        li.addEventListener('click', (e) => {
          e.stopPropagation();
          if (select.value !== opt.value) {
            select.value = opt.value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
          }
          syncFromSelect();
          closeMenu();
        });

        menu.appendChild(li);
      });
    };

    const closeMenu = () => {
      menu.hidden = true;
      wrapper.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
    };

    const openMenu = () => {
      closeAnyOpenSelect();
      syncFromSelect();
      menu.hidden = false;
      wrapper.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      activeCloseHandler = closeMenu;
    };

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (menu.hidden) {
        openMenu();
      } else {
        closeMenu();
        activeCloseHandler = null;
      }
    });

    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeMenu();
        activeCloseHandler = null;
      }
    });

    // Ocultar el select nativo preservando accesibilidad de formulario
    select.classList.add('sr-only');
    select.tabIndex = -1;
    select.parentNode.insertBefore(wrapper, select);
    wrapper.append(select, trigger, menu);

    syncFromSelect();
  }
}

document.addEventListener('click', () => closeAnyOpenSelect());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAnyOpenSelect();
});
