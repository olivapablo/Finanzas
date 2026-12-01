/**
 * Iconos SVG geométricamente centrados para acciones, movimientos y métricas.
 * Evitan desfases de línea base propios de glifos tipográficos (+, −, ↑, ↓).
 */

const SVG_BASE = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

export function iconSvg(name, size = 16) {
  const dims = `width="${size}" height="${size}" style="display:block;flex-shrink:0;"`;
  switch (name) {
    case 'plus':
      return `<svg ${dims} ${SVG_BASE}><path d="M12 5v14M5 12h14"/></svg>`;
    case 'minus':
      return `<svg ${dims} ${SVG_BASE}><path d="M5 12h14"/></svg>`;
    case 'arrowUp':
      return `<svg ${dims} ${SVG_BASE}><path d="M12 19V5M6 11l6-6 6 6"/></svg>`;
    case 'arrowDown':
      return `<svg ${dims} ${SVG_BASE}><path d="M12 5v14M6 13l6 6 6-6"/></svg>`;
    case 'star':
      return `<svg ${dims} ${SVG_BASE}><polygon points="12 3 14.9 8.9 21.4 9.8 16.7 14.4 17.8 20.9 12 17.8 6.2 20.9 7.3 14.4 2.6 9.8 9.1 8.9 12 3"/></svg>`;
    case 'sliders':
      return `<svg ${dims} ${SVG_BASE}><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>`;
    case 'check':
      return `<svg ${dims} ${SVG_BASE}><path d="M20 6L9 17l-5-5"/></svg>`;
    case 'grid':
      return `<svg ${dims} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`;
    default:
      return '';
  }
}
