// Small hand-drawn icon set (24×24, stroke). No icon font = less data.
// Usage: icon('check')  or  icon('clock', { label: 'Temps restant' })
const PATHS = {
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6L6 18',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3.2 2',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c.6-3.8 4-6 8-6s7.4 2.2 8 6',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c.5-3.6 3.4-6 7-6s6.5 2.4 7 6M16 3.5a4 4 0 010 7.5M18 15c2.3.6 3.7 2.8 4 6',
  book: 'M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5v-15zM4 20.5A2.5 2.5 0 016.5 23H20v-5',
  chart: 'M4 20V11M10 20V5M16 20v-7M2 20h20',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20.5 14.5A8.5 8.5 0 019.5 3.5a8.5 8.5 0 1011 11z',
  contrast: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 3v18a9 9 0 000-18z',
  globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3.4 3 14.6 0 18M12 3c-3 3.4-3 14.6 0 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  zoom: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4M11 8v6M8 11h6',
  flag: 'M5 21V4M5 4h12l-2.5 4L17 12H5',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 10l5-5 5 5M5 20h14',
  lock: 'M6 11h12a1 1 0 011 1v8a1 1 0 01-1 1H6a1 1 0 01-1-1v-8a1 1 0 011-1zM8 11V7.5a4 4 0 018 0V11',
  unlock: 'M6 11h12a1 1 0 011 1v8a1 1 0 01-1 1H6a1 1 0 01-1-1v-8a1 1 0 011-1zM8 11V7.5a4 4 0 017.7-1.5',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  arrowLeft: 'M19 12H5M11 6l-6 6 6 6',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  target: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01',
  sparkles: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z',
  alert: 'M12 3.5L22 20.5H2L12 3.5zM12 10v4.5M12 17.6v.4',
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v6M12 7.6v.4',
  logout: 'M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3M10 16l-4-4 4-4M6 12h10',
  home: 'M3 11l9-7 9 7M5 9.5V20h5v-6h4v6h5V9.5',
  refresh: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  wifiOff: 'M3 3l18 18M8.5 16.5a5 5 0 017 0M5 12.5a10 10 0 015.2-2.8M19 12.5a10 10 0 00-2.8-1.9M2 8.8a15 15 0 014.4-2.7M22 8.8A15 15 0 0011 5.1M12 20h.01',
  trophy: 'M8 4h8v5a4 4 0 01-8 0V4zM8 6H4.5a3 3 0 003.6 4M16 6h3.5a3 3 0 01-3.6 4M12 13v4M8.5 21h7M9.5 17h5v4h-5z',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0012 3z',
  pencil: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  school: 'M2 9l10-5 10 5-10 5L2 9zM6 11v5c3.5 2.7 8.5 2.7 12 0v-5M22 9v6',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
  timerOff: 'M12 21a8 8 0 100-16 8 8 0 000 16zM10 2h4M12 9v4',
  play: 'M7 4.5v15l12-7.5-12-7.5z',
  send: 'M4 12l16-8-6 16-2.5-6.5L4 12z',
  rotate: 'M3 12a9 9 0 0115.5-6.2L21 8M21 3v5h-5',
  file: 'M14 3H6v18h12V7l-4-4zM14 3v4h4',
  cloudCheck: 'M7 18a5 5 0 01-.5-10A6 6 0 0118 9a4.5 4.5 0 01-.5 9H7zM9 13l2 2 4-4',
  mail: 'M4 6h16v12H4zM4 7.5l8 5.5 8-5.5',
  cloudOff: 'M3 3l18 18M7 18a5 5 0 01-1.6-9.7M9.8 6.2A6 6 0 0118 9a4.5 4.5 0 012.7 7.8M17 18H7',
};

const FLIP_RTL = new Set(['arrowRight', 'arrowLeft', 'send', 'logout']);

export function icon(name, { label, className = '' } = {}) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('class', `icon ${FLIP_RTL.has(name) ? 'flip-rtl' : ''} ${className}`.trim());
  if (label) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
  } else {
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
  }
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', PATHS[name] || PATHS.info);
  svg.append(path);
  return svg;
}

export const ICON_NAMES = Object.keys(PATHS);
