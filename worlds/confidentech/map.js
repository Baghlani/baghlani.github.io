// The night map of the Confidentech world: one periodic city tile (T x T map units), generated from a
// fixed seed. The same road network feeds both of these, so they always agree:
//   - media/map-sdf.webp   distance field of the roads, baked by bake-map.mjs (WebGL ground)
//   - mapSVG()             the tile as vector art, used as a repeating CSS background (shift, theatre)
// No DOM or Node APIs here: bake-map.mjs imports this module as it is. Re-run it after any change.

export const T = 64; // tile size in map units (1 unit ~ 1 m of the car model: the car is 3.8 long)
export const RANGE = 2; // distance encoded on each side of a road edge in the SDF texture
const TAU = Math.PI * 2;

/** Expressway: periodic in x, runs west -> east through the tile (the widest road of the 2D map). */
export const EXP = { z0: 31.2, amp: 6.2, phase: 0.6, half: 0.62 };
const K = TAU / T;
export const expZ = (x) => EXP.z0 + EXP.amp * Math.sin(K * x + EXP.phase);
export const expSlope = (x) => EXP.amp * K * Math.cos(K * x + EXP.phase);

const RIV = { x0: 40.2, amp: 2.4, phase: 1.3, half: 1.35 };
const rivX = (y) => RIV.x0 + RIV.amp * Math.sin(K * y + RIV.phase) + 0.7 * Math.sin(3 * K * y + 0.4);
const wrapD = (d) => { d = ((d % T) + T) % T; return d > T / 2 ? d - T : d; };
export const HW = { lane: 0.06, street: 0.1, collector: 0.15, artery: 0.24 };

/** Colours of the vector tile (night map: cool side streets, warm arteries, a lit expressway). */
export const MAP_COLORS = {
  land: '#16171A', mass: '#1E2025', park: '#15261C', parkEdge: '#1E3527', water: '#0D1826', waterEdge: '#172B44',
  lane: '#2D3139', street: '#363B46', collector: '#444A57',
  artery: '#6A5742', arteryCore: '#A9855A', express: '#3A2E24', expressEdge: '#CE9157', expressCore: '#F4C48F',
};

let cached = null;
/** Build the road network (deterministic). */
export function buildMap() {
  if (cached) return cached;
  let seed = 20261128;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const cum = (sp, start) => { const tt = sp.reduce((a, b) => a + b, 0); const o = []; let a = start; for (const s of sp) { o.push(a); a += (s * T) / tt; } return o; };
  const xs = cum([4, 3.4, 4.6, 4, 3.4, 4.6, 4.2, 3.8, 3.5, 4.5, 4, 4, 3.5, 4.5, 4.2, 3.8], 2);
  const ys = cum([4.5, 4, 3.5, 4, 4, 4.5, 3.5, 4, 4.5, 4, 3.5, 4, 4, 4.5, 4, 3.5], 1.5);
  const G = xs.length;
  // A gentle periodic warp, so no street is perfectly straight.
  const warp = (x, y) => [
    x + 1.5 * Math.sin(K * y + 0.8) + 0.55 * Math.sin(2 * K * y + 2.1),
    y + 1.3 * Math.sin(K * x + 2.4) + 0.5 * Math.sin(2 * K * x + 0.3),
  ];
  const gx = (i) => (i < 0 ? xs[i + G] - T : i >= G ? xs[i - G] + T : xs[i]);
  const gy = (j) => (j < 0 ? ys[j + G] - T : j >= G ? ys[j - G] + T : ys[j]);
  const node = (i, j) => warp(gx(i), gy(j));
  const ARTERY_X = new Set([3, 11]), ARTERY_Y = new Set([5, 13]);
  const COLLECT_X = new Set([7, 15]), COLLECT_Y = new Set([1, 9]);
  const riverSD = (x, y) => Math.abs(wrapD(x - rivX(y))) - RIV.half;
  const segInRiver = (a, b) => { for (let k = 0; k <= 6; k++) { const t = k / 6; if (riverSD(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) < 0.25) return true; } return false; };
  const expD = (p) => Math.abs(wrapD(p[1] - expZ(p[0])));
  const lerp2 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

  const roads = []; // { a, b, hw, major, cls }
  const parks = [{ i: 1, j: 2, w: 2, h: 2 }, { i: 12, j: 9, w: 1, h: 2 }, { i: 5, j: 12, w: 2, h: 1 }, { i: 14, j: 4, w: 1, h: 1 }, { i: 6, j: 6, w: 1, h: 1 }];
  const blockInPark = (i, j) => parks.some((p) => i >= p.i && i < p.i + p.w && j >= p.j && j < p.j + p.h);
  const edgeInPark = (kind, i, j) => (kind === 'v'
    ? parks.some((p) => i > p.i && i < p.i + p.w && j >= p.j && j < p.j + p.h)
    : parks.some((p) => j > p.j && j < p.j + p.h && i >= p.i && i < p.i + p.w));

  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { // north-south edges
    const a = node(i, j), b = node(i, j + 1);
    const art = ARTERY_X.has(i), col = COLLECT_X.has(i);
    if (!art) {
      if (edgeInPark('v', i, j)) continue;
      if (segInRiver(a, b)) continue;
      if (!col && rnd() < 0.16) continue;
    }
    roads.push({ a, b, hw: art ? HW.artery : col ? HW.collector : HW.street, major: art, cls: art ? 'artery' : col ? 'collector' : 'street' });
  }
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { // east-west edges
    const a = node(i, j), b = node(i + 1, j);
    const art = ARTERY_Y.has(j), col = COLLECT_Y.has(j);
    if (!art) {
      if (edgeInPark('h', i, j)) continue;
      if (!col && segInRiver(a, b)) continue;
      if (!col && expD(lerp2(a, b, 0.5)) < 1.6 && rnd() < 0.7) continue;
      if (!col && rnd() < 0.15) continue;
    }
    roads.push({ a, b, hw: art ? HW.artery : col ? HW.collector : HW.street, major: art, cls: art ? 'artery' : col ? 'collector' : 'street' });
  }
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { // lanes that split some blocks
    if (blockInPark(i, j)) continue;
    const n00 = node(i, j), n10 = node(i + 1, j), n01 = node(i, j + 1), n11 = node(i + 1, j + 1);
    const c = lerp2(lerp2(n00, n10, 0.5), lerp2(n01, n11, 0.5), 0.5);
    if (riverSD(c[0], c[1]) < 1.2 || expD(c) < 1.8) continue;
    const dense = (i >= 5 && i <= 9 && j >= 8 && j <= 11) || (i >= 12 && j >= 12);
    const r = rnd();
    if (r < (dense ? 0.75 : 0.3)) {
      const t = 0.35 + rnd() * 0.3;
      if (rnd() < 0.5) roads.push({ a: lerp2(n00, n10, t), b: lerp2(n01, n11, t), hw: HW.lane, major: false, cls: 'lane' });
      else roads.push({ a: lerp2(n00, n01, t), b: lerp2(n10, n11, t), hw: HW.lane, major: false, cls: 'lane' });
      if (dense && rnd() < 0.5) { const u = 0.3 + rnd() * 0.4; roads.push({ a: lerp2(n00, n01, u), b: lerp2(lerp2(n00, n10, t), lerp2(n01, n11, t), u), hw: HW.lane, major: false, cls: 'lane' }); }
    } else if (r < 0.5) {
      const t = 0.3 + rnd() * 0.4, len = 0.35 + rnd() * 0.3;
      roads.push({ a: lerp2(n00, n10, t), b: lerp2(lerp2(n00, n10, t), lerp2(n01, n11, t), len), hw: HW.lane, major: false, cls: 'lane' });
    }
  }
  const diag = (i0, j0, i1, j1) => { const a = node(i0, j0), b = node(i1, j1); roads.push({ a, b, hw: HW.collector * 1.15, major: true, cls: 'avenue' }); };
  diag(3, 13, 7, 9);
  diag(11, 5, 15, 1);
  for (let k = 0; k < 160; k++) { const x0 = (k / 160) * T, x1 = ((k + 1) / 160) * T; roads.push({ a: [x0, expZ(x0)], b: [x1, expZ(x1)], hw: EXP.half, major: true, cls: 'express' }); }
  const rings = [{ c: node(3, 13), r: 0.9 }, { c: node(11, 5), r: 0.9 }];
  for (const g of rings) { const M = 32; for (let k = 0; k < M; k++) { const a0 = (k / M) * TAU, a1 = ((k + 1) / M) * TAU; roads.push({ a: [g.c[0] + Math.cos(a0) * g.r, g.c[1] + Math.sin(a0) * g.r], b: [g.c[0] + Math.cos(a1) * g.r, g.c[1] + Math.sin(a1) * g.r], hw: 0.17, major: true, cls: 'ring' }); } }

  const parkPolys = parks.map((p) => {
    const pts = [];
    for (let i = p.i; i < p.i + p.w; i++) pts.push(node(i, p.j));
    for (let j = p.j; j < p.j + p.h; j++) pts.push(node(p.i + p.w, j));
    for (let i = p.i + p.w; i > p.i; i--) pts.push(node(i, p.j + p.h));
    for (let j = p.j + p.h; j > p.j; j--) pts.push(node(p.i, j));
    return pts;
  });
  // Building mass: a few footprints per block.
  const mass = [];
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
    if (blockInPark(i, j)) continue;
    const n00 = node(i, j), n10 = node(i + 1, j), n01 = node(i, j + 1), n11 = node(i + 1, j + 1);
    const at = (u, v) => lerp2(lerp2(n00, n10, u), lerp2(n01, n11, u), v);
    const cells = 2 + Math.floor(rnd() * 2);
    for (let a = 0; a < cells; a++) for (let b = 0; b < cells; b++) {
      if (rnd() < 0.3) continue;
      const u0 = (a + 0.16 + rnd() * 0.1) / cells, u1 = (a + 0.84 - rnd() * 0.2) / cells, v0 = (b + 0.16 + rnd() * 0.1) / cells, v1 = (b + 0.84 - rnd() * 0.2) / cells;
      const c = at((u0 + u1) / 2, (v0 + v1) / 2);
      if (riverSD(c[0], c[1]) < 0.9 || expD(c) < 1.9) continue;
      mass.push([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]);
    }
  }
  cached = { G, node, roads, parkPolys, mass, riverSD, rivX, RIV, PARK_INSET: 0.55 };
  return cached;
}

/** The tile as an SVG string. `px` is the intrinsic size in CSS pixels (it scales cleanly anyway). */
export function mapSVG(px = 1024, C = MAP_COLORS) {
  const m = buildMap();
  const f = (v) => +v.toFixed(2);
  const seg = (r) => `M${f(r.a[0])} ${f(r.a[1])}L${f(r.b[0])} ${f(r.b[1])}`;
  const group = (cls) => m.roads.filter((r) => cls.includes(r.cls)).map(seg).join('');
  const polyD = (pts) => 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L') + 'Z';
  const inset = (pts, d) => { const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length; return pts.map((p) => { const vx = cx - p[0], vy = cy - p[1], l = Math.hypot(vx, vy); return [p[0] + (vx / l) * d * 1.35, p[1] + (vy / l) * d * 1.35]; }); };
  // The expressway is drawn once, on top, across the tile edges (it only repeats along x).
  let exp = 'M', len = 0;
  for (let k = -8; k <= 136; k++) { const x = (k / 128) * T; exp += `${k > -8 ? 'L' : ''}${f(x)} ${f(expZ(x))}`; if (k >= 0 && k < 128) len += Math.hypot(T / 128, expZ(x + T / 128) - expZ(x)); }
  const dash = len / Math.round(len / 1.4) / 2;
  const L = [], R = [];
  for (let k = -6; k <= 134; k++) { const y = (k / 128) * T; L.push(`${f(m.rivX(y) - m.RIV.half)} ${f(y)}`); R.push(`${f(m.rivX(y) + m.RIV.half)} ${f(y)}`); }
  const river = `M${L.join('L')}L${R.slice().reverse().join('L')}Z`;
  const body = `<path d="${m.mass.map(polyD).join('')}" fill="${C.mass}"/>`
    + `<path d="${river}" fill="${C.water}"/><path d="M${L.join('L')}M${R.join('L')}" fill="none" stroke="${C.waterEdge}" stroke-width="0.14"/>`
    + `<path d="${m.parkPolys.map((p) => polyD(inset(p, m.PARK_INSET))).join('')}" fill="${C.park}" stroke="${C.parkEdge}" stroke-width="0.12" stroke-linejoin="round"/>`
    + '<g fill="none" stroke-linecap="round" stroke-linejoin="round">'
    + `<path d="${group(['lane'])}" stroke="${C.lane}" stroke-width="0.13"/>`
    + `<path d="${group(['street'])}" stroke="${C.street}" stroke-width="0.2"/>`
    + `<path d="${group(['collector'])}" stroke="${C.collector}" stroke-width="0.3"/>`
    + `<path d="${group(['artery', 'avenue', 'ring'])}" stroke="${C.artery}" stroke-opacity="0.16" stroke-width="1.5"/>`
    + `<path d="${group(['avenue', 'ring'])}" stroke="${C.artery}" stroke-width="0.34"/>`
    + `<path d="${group(['artery'])}" stroke="${C.artery}" stroke-width="0.48"/>`
    + `<path d="${group(['artery'])}" stroke="${C.arteryCore}" stroke-width="0.1"/>`
    + '</g>';
  const express = '<g fill="none" stroke-linejoin="round">'
    + `<path d="${exp}" stroke="${C.expressEdge}" stroke-opacity="0.1" stroke-width="4"/>`
    + `<path d="${exp}" stroke="${C.expressEdge}" stroke-opacity="0.16" stroke-width="2.5"/>`
    + `<path d="${exp}" stroke="${C.expressEdge}" stroke-width="${f(EXP.half * 2 + 0.24)}"/>`
    + `<path d="${exp}" stroke="${C.express}" stroke-width="${f(EXP.half * 2 - 0.12)}"/>`
    + `<path d="${exp}" stroke="${C.expressCore}" stroke-width="0.09" stroke-dasharray="${dash.toFixed(4)} ${dash.toFixed(4)}"/>`
    + '</g>';
  const shifts = [[-T, 0], [T, 0], [0, -T], [0, T], [-T, -T], [T, T], [-T, T], [T, -T]];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${T} ${T}" width="${px}" height="${px}"><rect width="${T}" height="${T}" fill="${C.land}"/><g id="t">${body}</g>${shifts.map(([x, y]) => `<use href="#t" x="${x}" y="${y}"/>`).join('')}${express}</svg>`;
}
