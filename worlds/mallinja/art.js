// The MallInja mark and its drawing kit, redrawn from the product's own brand geometry:
// the door (a map pin whose lower third is cut off, so it stands like a doorway, with two eyes in it),
// the pin it grows into, the flat category props that stand in for photos, and the line icons.
// Used three ways: as SVG in the recreated UI, as outlines for the extruded 3D character and pins.

// viewBox 0 0 100 100. Door: feet on y = 76, doorway 26 x 36 with a round top, eyes at y = 60.
export const DOOR = 'M23 76C22 64 20 52 20 40A30 30 0 0 1 80 40C80 52 78 64 77 76H63V60A13 13 0 0 0 37 60V76Z';
export const PIN = 'M50 98C45 89 20 66 20 40A30 30 0 0 1 80 40C80 66 55 89 50 98ZM61 40A11 11 0 0 0 39 40A11 11 0 0 0 61 40Z';

/** The character as SVG. `c` = its colour (amber on dark, ink on amber). */
export const mascot = (cls = '', c = 'currentColor') => `<svg class="mj-char ${cls}" viewBox="14 4 72 78" aria-hidden="true" focusable="false"><path fill="${c}" d="${DOOR}"/><g class="mj-char__eyes" fill="${c}"><circle cx="45" cy="60" r="3.4"/><circle cx="55" cy="60" r="3.4"/></g></svg>`;
export const pinMark = (cls = '') => `<svg class="${cls}" viewBox="14 6 72 96" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="${PIN}"/></svg>`;

// Outlines for extrusion are sampled into plain point lists (no repeated point where a curve meets an
// arc, which would leave a spike in the bevel).
const bez = (out, p0, p1, p2, p3, n) => {
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
};
const arc = (out, cx, cy, r, a0, a1, n, from = 1) => { for (let i = from; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
const toShape = (THREE, pts, Kind = THREE.Shape) => new Kind(pts.map(([x, y]) => new THREE.Vector2(x, y)));

/** Outline of the door for extrusion: x centred, feet on y = 0, 66 units tall. */
export function doorShape(THREE) {
  const p = [[-27, 0]];
  bez(p, [-27, 0], [-28, 12], [-30, 24], [-30, 36], 8);
  arc(p, 0, 36, 30, Math.PI, 0, 30);
  bez(p, [30, 36], [30, 24], [28, 12], [27, 0], 8);
  p.push([13, 0], [13, 16]);
  arc(p, 0, 16, 13, 0, Math.PI, 16);
  p.push([-13, 0]);
  return toShape(THREE, p);
}

/** Outline of the pin for extrusion: tip on the origin, 1 unit tall, with its round hole. */
export function pinShape(THREE) {
  const k = 1 / 88, p = [[0, 0]];
  bez(p, [0, 0], [-5 * k, 9 * k], [-30 * k, 32 * k], [-30 * k, 58 * k], 12);
  arc(p, 0, 58 * k, 30 * k, Math.PI, 0, 30);
  bez(p, [30 * k, 58 * k], [30 * k, 32 * k], [5 * k, 9 * k], [0, 0], 12);
  p.pop();                                  // the outline closes on the tip by itself
  const s = toShape(THREE, p), hole = [];
  arc(hole, 0, 58 * k, 11 * k, 0, -Math.PI * 2, 24, 0);
  hole.pop();
  s.holes.push(toShape(THREE, hole, THREE.Path));
  return s;
}

// ---- Category props: flat objects in a 40 x 40 box centred on (0, 0), three colours each ----------------
const st = (t, w = 3) => `stroke="${t.ink}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const ln = (d, t, w = 3) => `<path d="${d}" fill="none" stroke="${t.ink}" stroke-width="${w + 3.4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${t.soft}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const PLUS = 'M-2.5 -2H2.5V3H7.5V8H2.5V13H-2.5V8H-7.5V3H-2.5Z';
export const PROPS = {
  // a clipboard with a plus
  clinic: (t) => `<rect x="-13" y="-14" width="26" height="32" rx="4" fill="${t.soft}" ${st(t)}/><rect x="-6" y="-18" width="12" height="8" rx="3" fill="${t.main}" ${st(t)}/><path d="${PLUS}" fill="${t.main}" ${st(t, 2.2)} transform="translate(0 1)"/>`,
  // a spool of thread and a needle
  tailor: (t) => `<rect x="-12" y="-17" width="24" height="5" rx="2" fill="${t.soft}" ${st(t, 2.6)}/><rect x="-12" y="12" width="24" height="5" rx="2" fill="${t.soft}" ${st(t, 2.6)}/><path d="M-8 -12H8V12H-8Z" fill="${t.main}" ${st(t)}/><path d="M-8 -4L8 -1M-8 3L8 6" fill="none" ${st(t, 1.8)}/>${ln('M14 -18L19 15', t, 2.2)}`,
  // a browser window with bars
  web: (t) => `<rect x="-18" y="-15" width="36" height="30" rx="4" fill="${t.soft}" ${st(t)}/><path d="M-18 -8H18" fill="none" ${st(t, 2.4)}/><rect x="-12" y="3" width="5" height="8" rx="1" fill="${t.main}"/><rect x="-3" y="-2" width="5" height="13" rx="1" fill="${t.main}"/><rect x="6" y="-5" width="5" height="16" rx="1" fill="${t.main}"/>`,
  // a screen with a play button over a book
  courses: (t) => `<rect x="-18" y="-16" width="36" height="24" rx="4" fill="${t.soft}" ${st(t)}/><path d="M-4 -11L8 -4L-4 3Z" fill="${t.main}" ${st(t, 2.6)}/><path d="M-18 12Q-9 9 0 14Q9 9 18 12V18Q9 15 0 19Q-9 15 -18 18Z" fill="${t.main}" ${st(t, 2.4)}/>`,
  // a T-shirt
  clothes: (t) => `<path d="M-8 -16L-19 -8L-14 -1L-9 -4V16H9V-4L14 -1L19 -8L8 -16Q0 -9 -8 -16Z" fill="${t.main}" ${st(t)}/><path d="M-5 -14Q0 -8 5 -14" fill="none" ${st(t, 2.2)}/><circle cx="0" cy="3" r="2" fill="${t.soft}"/>`,
  // a shopping cart
  store: (t) => `${ln('M-19 -13H-13L-9 7H13', t, 2.6)}<path d="M-12 -8H17L14 4H-9Z" fill="${t.main}" ${st(t)}/><circle cx="-6" cy="14" r="3" fill="${t.soft}" ${st(t, 2.4)}/><circle cx="10" cy="14" r="3" fill="${t.soft}" ${st(t, 2.4)}/>`,
  // a stethoscope-free doctor's visit: a heart-rate card
  visit: (t) => `<rect x="-17" y="-13" width="34" height="26" rx="5" fill="${t.soft}" ${st(t)}/><path d="M-11 1H-5L-2 -6L3 8L5 1H11" fill="none" stroke="${t.main}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  // a test tube
  lab: (t) => `<g transform="rotate(18)"><path d="M-6 -17H6M-4 -17V10A4 4 0 0 0 4 10V-17" fill="${t.soft}" ${st(t)}/><path d="M-4 0H4V10A4 4 0 0 1 -4 10Z" fill="${t.main}" ${st(t, 2.2)}/></g>`,
  // a syringe
  shot: (t) => `<g transform="rotate(-42)"><rect x="-6" y="-12" width="12" height="20" rx="2.5" fill="${t.soft}" ${st(t)}/><rect x="-6" y="-2" width="12" height="10" rx="2" fill="${t.main}" ${st(t, 2.2)}/>${ln('M0 8V18M-7 -12H7M0 -12V-18M-4 -18H4', t, 2)}</g>`,
  // trousers
  hem: (t) => `<path d="M-11 -16H11L14 17H3L0 -3L-3 17H-14Z" fill="${t.main}" ${st(t)}/><path d="M-11 -10H11" fill="none" ${st(t, 2.2)}/>`,
  // a zip
  zip: (t) => `<path d="M-9 -17V17M9 -17V17" fill="none" ${st(t, 3)}/><path d="M-9 -11H-3M9 -6H3M-9 -1H-3M9 4H3" fill="none" ${st(t, 2.4)}/><rect x="-4" y="7" width="8" height="11" rx="3" fill="${t.main}" ${st(t, 2.4)}/>`,
  // a jacket
  suit: (t) => `<path d="M-7 -16L-18 -9V16H18V-9L7 -16L0 -4Z" fill="${t.soft}" ${st(t)}/><path d="M-7 -16L0 -4L7 -16M0 -4V16" fill="none" ${st(t, 2.4)}/><circle cx="4" cy="5" r="1.8" fill="${t.main}"/><circle cx="4" cy="11" r="1.8" fill="${t.main}"/>`,
  // a shop bag
  shop: (t) => `${ln('M-8 -8V-12A8 8 0 0 1 8 -12V-8', t)}<path d="M-15 -8H15L17 18H-17Z" fill="${t.main}" ${st(t)}/><circle cx="-6" cy="-1" r="1.8" fill="${t.ink}"/><circle cx="6" cy="-1" r="1.8" fill="${t.ink}"/>`,
  // a pen nib over a mark
  logo: (t) => `<circle cx="0" cy="2" r="15" fill="${t.soft}" ${st(t)}/><path d="M-6 8L0 -9L6 8Z" fill="${t.main}" ${st(t, 2.4)}/><path d="M-3.5 2H3.5" fill="none" ${st(t, 2)}/>`,
  // a headset
  support: (t) => `${ln('M-13 4V-2A13 13 0 0 1 13 -2V4', t, 3)}<rect x="-18" y="1" width="9" height="14" rx="4" fill="${t.main}" ${st(t)}/><rect x="9" y="1" width="9" height="14" rx="4" fill="${t.main}" ${st(t)}/>`,
};
const TONE = { ink: '#14161f', main: '#f2a007', soft: '#f4efe4' };
/** A prop by itself (icon-sized slots). */
export const glyph = (name, cls = '') => `<svg class="${cls}" viewBox="-23 -23 46 46" aria-hidden="true" focusable="false">${PROPS[name](TONE)}</svg>`;
/** The compact illustration: the amber character with a prop at its shoulder, on flat ink. */
export const scene = (name, cls = '') => `<svg class="${cls}" viewBox="14 22 80 76" aria-hidden="true" focusable="false">
  <ellipse cx="42" cy="93" rx="22" ry="3.2" fill="rgb(0 0 0 / 0.28)"/>
  <g transform="translate(1 28.7) scale(0.82)"><path fill="#f2a007" d="${DOOR}"/><g class="mj-char__eyes" fill="#f2a007"><circle cx="45" cy="60" r="3.4"/><circle cx="55" cy="60" r="3.4"/></g></g>
  <g transform="translate(72 62) rotate(8) scale(0.95)">${PROPS[name](TONE)}</g>
</svg>`;

// ---- Line icons (24 x 24, two-pixel stroke) ---------------------------------------------------------------
const I = (d, cls = '') => `<svg class="mj-ic${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
export const MIC = I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>');
export const ICON = {
  mic: MIC,
  sun: I('<circle cx="12" cy="12" r="3.6"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>'),
  chev: I('<path d="m9 6 6 6-6 6"/>', ' mj-flip'),
  back: I('<path d="m15 6-6 6 6 6"/>', ' mj-flip'),
  arrow: I('<path d="M5 12h14m-6-6 6 6-6 6"/>', ' mj-flip'),
  share: I('<path d="M12 15V4m0 0L8 8m4-4 4 4M6 12v6a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6"/>'),
  phone: I('<path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>'),
  route: I('<path d="M12 2.8 21.2 12 12 21.2 2.8 12z"/><path d="M8.5 14v-2a1.5 1.5 0 0 1 1.5-1.5h5m0 0-2-2m2 2-2 2"/>'),
  save: I('<path d="M7 3.5h10a1 1 0 0 1 1 1V21l-6-4.2L6 21V4.5a1 1 0 0 1 1-1z"/>'),
  near: I('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>'),
  globe: I('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z"/>'),
  x: I('<path d="M7 7l10 10M17 7 7 17"/>'),
  home: I('<path d="M3.5 10.6 12 3.5l8.5 7.1V19a1.5 1.5 0 0 1-1.5 1.5h-4.5v-6h-5v6H5A1.5 1.5 0 0 1 3.5 19z"/>'),
  map: I('<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4zM9 4v14M15 6v14"/>'),
  user: I('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
  grid: I('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>'),
  status: '<svg class="mj-ic" viewBox="0 0 66 14" aria-hidden="true" focusable="false"><path d="M1 12.5v-2M5.5 12.5V8M10 12.5V5.5M14.5 12.5V2.5" stroke-width="2.4"/><path d="M24 6.2a8.5 8.5 0 0 1 12 0M26.6 9a4.8 4.8 0 0 1 6.8 0M30 12.2h.01" stroke-width="2"/><rect x="43.5" y="2" width="19" height="10" rx="3" stroke-width="1.3"/><rect class="mj-solid" x="45.3" y="3.8" width="13.4" height="6.4" rx="1.5"/><path d="M64.6 5.5v3" stroke-width="1.6"/></svg>',
};
