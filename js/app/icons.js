// miniForestCamp · js/app/icons.js
// Лёгкие линейные SVG-иконки. Наследуют color через currentColor.
const S = (body, extra = '') => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ' + extra + '>' + body + '</svg>';

export const ICON = {
  emblem: '<svg viewBox="0 0 72 72" fill="none" aria-hidden="true"><circle cx="36" cy="36" r="34" stroke="currentColor" stroke-width="1.2" opacity=".55"/><circle cx="36" cy="36" r="30.5" stroke="currentColor" stroke-width=".7" opacity=".35" stroke-dasharray="1.5 3"/><circle cx="48" cy="24" r="5.2" fill="#e3a64d" opacity=".95"/><path d="M24 19.5 L29.8 34 H27 L32.2 46 H15.8 L21 34 H18.2 Z" fill="currentColor" opacity=".9"/><path d="M42.5 29 L46.8 40 H44.8 L48.6 49.5 H36.4 L40.2 40 H38.2 Z" fill="currentColor" opacity=".72"/><path d="M10 52.5 C17 48.5 22 56 29 52.5 C36 49 41 56 48 52.5 C54 49.5 59 54 62 52" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M16 58.5 C22 55.2 27 60.5 33 57.8 C39 55 44 60 51 57.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".55"/></svg>',
  soundOn: S('<path d="M4 9.5v5h3.2L12 18V6L7.2 9.5H4Z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18.2 6.4a8 8 0 0 1 0 11.2"/>'),
  soundOff: S('<path d="M4 9.5v5h3.2L12 18V6L7.2 9.5H4Z"/><path d="m15.5 9.5 5 5m0-5-5 5"/>'),
  journal: S('<path d="M5 4.5h11.5a2.5 2.5 0 0 1 2.5 2.5v12.5H7.5A2.5 2.5 0 0 1 5 17V4.5Z"/><path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H19"/><path d="M9 8.5h6M9 11.8h4"/>'),
  help: S('<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.8 2.8 0 1 1 4.3 2.4c-1 .6-1.7 1.2-1.7 2.4"/><circle cx="12" cy="17.2" r=".7" fill="currentColor" stroke="none"/>'),
  close: S('<path d="m6 6 12 12M18 6 6 18"/>'),
  sun: S('<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.2M12 19v2.2M2.8 12H5M19 12h2.2M5.5 5.5 7 7M17 17l1.5 1.5M18.5 5.5 17 7M7 17l-1.5 1.5"/>'),
  sunset: S('<path d="M3.5 17.5h17M6.5 20.5h11"/><path d="M7.2 17.5a4.8 4.8 0 0 1 9.6 0"/><path d="M12 7.5V4M4.8 10.5 3 8.7M19.2 10.5 21 8.7M8.5 2.9 9.5 4.4"/>'),
  moon: S('<path d="M20 14.2A8.3 8.3 0 0 1 9.8 4a8.5 8.5 0 1 0 10.2 10.2Z"/><path d="M17.3 4.2v2.2M16.2 5.3h2.2"/>'),
  door: S('<path d="M5 21V4.5A1.5 1.5 0 0 1 6.5 3h9A1.5 1.5 0 0 1 17 4.5V21"/><path d="M3 21h18M14 12.5h.01"/><path d="M17 8.5h3v7h-3" opacity=".55"/>'),
  lantern: S('<path d="M9 3.5h6M10 6h4M8 6h8l1.2 4H6.8L8 6Z"/><path d="M7.2 10h9.6v7.5a2 2 0 0 1-2 2H9.2a2 2 0 0 1-2-2V10Z"/><path d="M12 12.4v3.4M9 21.5h6"/>'),
  fire: S('<path d="M12 2.8c.4 3.2 4.5 4.8 4.5 9.4a4.5 4.5 0 0 1-9 0c0-1.5.7-2.7 1.6-3.6.1 1.6.8 2.4 1.5 2.7-.5-2.5.2-6 1.4-8.5Z"/><path d="M12 21.3c-3.3 0-5.3-2.1-5.3-4.7 0-1.3.5-2.4 1.3-3.2.2 1.3.9 2 1.6 2.3.6-1.5 1.5-2.9 2.4-3.6 1 1.9 3.3 3 3.3 5 0 2.4-1.4 4.2-3.3 4.2Z" transform="translate(0 -2)" stroke-width="1.4"/>'),
  ember: S('<path d="M5 18.5c2.1-1.5 3.6 1 5.7-.5 2.1-1.4 3.4.5 5.2-.2 1.2-.5 2.2-1.1 3.1-2.1"/><path d="M8 13.5c1.4-1.1 2.7.4 4.2-.5 1.4-.8 2.3.3 3.5-.2"/><path d="M10.5 5.5c.5 1.4 1.8 2.2 1.8 4a2.3 2.3 0 0 1-4.6 0c0-.8.3-1.4.8-2 .1.8.4 1.2.8 1.4-.2-1.2.4-2.6.8-3.4Z"/>'),
  axe: S('<path d="M14.5 3.5c2.2.3 4.2 1.4 5.8 3.2-1.7 1.7-3.7 2.6-6 2.6l-1.4-4c.5-.7 1-1.3 1.6-1.8Z"/><path d="m13.5 8.5 6.2 5.2c1 .9 1.1 2.4.2 3.4-.9 1-2.4 1-3.4.2l-5.5-5.2"/><path d="M8.7 10.6 3 20.2"/>'),
  drop: S('<path d="M12 3.2c2.6 3.5 6 6.6 6 10.7a6 6 0 0 1-12 0c0-4.1 3.4-7.2 6-10.7Z"/><path d="M9 14.2c.2 1.4 1.2 2.3 2.5 2.5"/>'),
  fish: S('<path d="M3.2 12c3-4 7-5.2 10.6-3.7 2 1 3.7 2.3 5.5 3.7-1.8 1.4-3.5 2.7-5.5 3.7C10.2 17.2 6.2 16 3.2 12Z"/><path d="m19.3 12 .9-3.2 3 3.2-3 3.2-.9-3.2Z" transform="translate(-1.3 0)"/><circle cx="8.2" cy="11" r=".8" fill="currentColor" stroke="none"/><path d="M11.5 7.3c1 1 1.6 2.2 1.8 3.6"/>'),
  heart: S('<path d="M12 20.2S4.2 15.5 4.2 9.6a4.4 4.4 0 0 1 7.8-2.8A4.4 4.4 0 0 1 19.8 9.6c0 5.9-7.8 10.6-7.8 10.6Z"/>'),
  cat: S('<path d="M5.2 9.6 4.5 4l4 2.4a8.6 8.6 0 0 1 7 0L19.5 4l-.7 5.6c.8 1.2 1.2 2.6 1.2 4.1 0 3.7-3.6 6.3-8 6.3s-8-2.6-8-6.3c0-1.5.4-2.9 1.2-4.1Z"/><path d="M8.7 12.3h.01M15.3 12.3h.01"/><path d="m10.6 15.5 1.4 1 1.4-1M9.4 15.6l-2.2.5M14.6 15.6l2.2.5"/>'),
  boat: S('<path d="M3 15.5c1.2 3 3.4 4.3 6.4 4.3h5.2c3 0 5.2-1.3 6.4-4.3H3Z"/><path d="M6.2 15.5 8 8.8h8l1.8 6.7"/><path d="M12 8.8V3.5M9.2 6.2h5.6"/>'),
  trail: S('<path d="M6 21 9.4 3h5.2L18 21"/><path d="M8.7 13.5h6.6"/><path d="M12 21v-4.7"/><path d="M4.7 17.7h5M14.3 17.7h5"/>'),
  home: S('<path d="m3.2 11.4 8.8-7.8 8.8 7.8"/><path d="M5.5 10v10.3h13V10"/><path d="M10 20.3v-5.6h4v5.6"/>'),
  wood: S('<circle cx="8" cy="9" r="4.5"/><circle cx="8" cy="9" r="1.8"/><circle cx="16.2" cy="15.5" r="4.5"/><circle cx="16.2" cy="15.5" r="1.8"/><path d="m11.4 11.4 2.2 2.1M3.6 17.7l4-3.2"/>'),
  pin: S('<path d="M12 21s6.3-6 6.3-11A6.3 6.3 0 0 0 5.7 10c0 5 6.3 11 6.3 11Z"/><circle cx="12" cy="10" r="2.2"/>'),
  check: S('<path d="m5 12.7 4.5 4.4L19.2 6.8"/>'),
  arrow: S('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  closeSmall: S('<path d="m7 7 10 10M17 7 7 17"/>'),
  leaf: S('<path d="M20 4C10 4 4 9 4 16c0 2 1 4 1 4s8-1 12-5c2.5-2.5 3-7 3-11Z"/><path d="M4.5 19.5C8 14 11.5 11 17 8"/>'),
  spark: S('<path d="m12 2.8 1.9 6.3L20 11l-6.1 1.9L12 19.2l-1.9-6.3L4 11l6.1-1.9L12 2.8Z"/>'),
  info: S('<circle cx="12" cy="12" r="9"/><path d="M12 10.7v5.6"/><circle cx="12" cy="7.8" r=".8" fill="currentColor" stroke="none"/>'),
};

export function icon(name) { return ICON[name] || ICON.spark; }
