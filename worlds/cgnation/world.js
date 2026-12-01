// CG Nation: a leading Iranian art and design community (cgnation.ir, live). Abolfazl was its full-stack
// engineer and technical lead from 2022 to 2024, one of two core engineers.
//   entrance  a night gallery: real pages of the site as luminous panels on a curved wall, and an
//             original bust that goes from wireframe to clay as the visitor walks (entrance.js)
//   shift     posts scattered over other apps -> one gallery page of the site (shift.js)
//   theatre   the site as a prototype made of the real captures (theatre.js)
// Artists' works appear only inside the site's own UI (panels, tiles, pages), never cut out on their own.
import { defineWorld } from '../../js/kit.js';
import strings from '../../strings/cgnation.js';
import { entranceStage, entranceDom } from './entrance.js';
import { shiftVisual } from './shift.js';
import { theatre } from './theatre.js';

// Shared between the DOM side of the entrance (pointer, page direction) and its WebGL stage.
const shared = { rtl: false, fine: false, px: 0, py: 0 };

export default defineWorld({
  id: 'cgnation',
  strings,
  palette: { ground2: '#151A22', ink2: '#A3AEBB', line: 'rgb(238 241 244 / 0.14)', accentInk: '#1A0F06' },
  // The stage clears to the ground colour (opaque), so the still poster under it never shows through.
  entrance: { stage: entranceStage(shared), stageOpts: { clear: 0x1a2029, clearAlpha: 1 }, scroll: 120, build: entranceDom(shared) },
  shift: { build: shiftVisual, scroll: 200 },
  // n1-n3: the site's own public counters, read from the live home page (cgnation.ir, "today"):
  // 20,437 artists, 8,514 artworks, 20,588 images inside those artworks (plus 981 videos). They are the
  // platform's numbers, not his. n4: one of two core engineers (CONTENT-v5.md, CG Nation).
  numbers: [
    { value: 20437, key: 'n1' },
    { value: 8514, key: 'n2' },
    { value: 20588, key: 'n3' },
    { value: 2, key: 'n4' },
  ],
  theatre: { device: 'browser', url: 'theatre.url', steps: 4, build: theatre },
  hood: 3,
});
