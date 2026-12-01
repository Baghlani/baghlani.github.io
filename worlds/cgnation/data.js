// Shared data for the CG Nation world.

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const damp = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
export const media = (f) => new URL(`./media/${f}`, import.meta.url).href;

// ---- The entrance atlas ------------------------------------------------------------------------------
// Eight whole UI surfaces of the live site, uncropped inside their own chrome (captured 2026-11-28):
// five desktop viewports (1440 x 900) and three phone viewports (390 x 844).
//   home       cgnation.ir, scrolled to the "featured works of the month" row, the category chips and the wall
//   wall       cgnation.ir, the art wall further down the same page
//   gallery    /artworks, top of the page (header, category chips, grid with artist names and likes)
//   artwork    /pezhmaan3d/project-2027 ("Dreamy Bedroom"), top of the page
//   artist     /pezhmaan3d, top of the page
//   m-artwork, m-artist   the same two pages on a phone;  m-wall   the home wall on a phone
// u, v = top-left corner in the sheet (0..1, v down), w, h = size, ar = width / height.
export const ATLAS = {
  home: { u: 0.00439, v: 0.00293, w: 0.49072, h: 0.30664, ar: 1.6 },
  wall: { u: 0.50439, v: 0.00293, w: 0.49072, h: 0.30664, ar: 1.6 },
  gallery: { u: 0.00439, v: 0.31543, w: 0.49072, h: 0.30664, ar: 1.6 },
  artwork: { u: 0.50439, v: 0.31543, w: 0.49072, h: 0.30664, ar: 1.6 },
  artist: { u: 0.00439, v: 0.62793, w: 0.49072, h: 0.30664, ar: 1.6 },
  'm-artwork': { u: 0.50293, v: 0.63135, w: 0.16016, h: 0.34668, ar: 0.462 },
  'm-artist': { u: 0.66895, v: 0.63135, w: 0.16016, h: 0.34668, ar: 0.462 },
  'm-wall': { u: 0.83496, v: 0.63135, w: 0.16016, h: 0.34668, ar: 0.462 },
};
