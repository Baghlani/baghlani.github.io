// Pourvan: a three-language B2B commodity-trading site (EN / RU / FA) whose goal is requests for quotation.
//   entrance  a segment of the globe with the trade routes from Iran and the Gulf into Central Asia;
//             tapping a city sends a container to it along its route (scene.js)
//   shift     scattered messages and price lists -> one catalogue (shift.js)
//   theatre   the site recreated in a stylised form, with its own language switch (site.js)
import { defineWorld } from '../../js/kit.js';
import strings from '../../strings/pourvan.js';
import { entranceStage } from './scene.js';
import { shiftVisual } from './shift.js';
import { theatre } from './site.js';
import { ICON } from './data.js';

const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// City names over the 3D map: [id, side of the dot the name sits on (portrait, landscape), scroll progress at
// which it appears (portrait, landscape)].
const LABELS = [
  ['bnd', 'b', 'b', 0, 0], ['thr', 'b', 'l', 0, 0], ['ash', 'r', 'r', 0, 0], ['dus', 'r', 'r', 0, 0], ['tas', 'l', 'l', 0, 0],
  ['kbl', 'r', 'r', 0.1, 0.04], ['ask', 'l', 'l', 0.3, 0.18], ['alm', 'r', 'r', 0.3, 0.18], ['bis', 't', 't', 0.42, 0.3], ['akt', 'l', 'l', 0.5, 0.36], ['ast', 't', 't', 0.42, 0.3],
];

// The entrance needs one object shared by its DOM (labels, legend) and its WebGL stage, per mount.
let shared = null;

export default defineWorld({
  id: 'pourvan',
  strings,
  // The live site's own patina green: its deep tone as the ground, its dark-mode accent for small accent text.
  palette: { ground2: '#0E2722', ink2: '#A9C1BA', line: 'rgb(216 230 225 / 0.17)', accentInk: '#12302A' },
  entrance: {
    stage: (ctx) => entranceStage(ctx, shared || {}),
    // An opaque clear in the world's ground colour: the camera moves, so the poster under the canvas
    // must not show through where the scene is empty.
    stageOpts: { clear: 0x12302a, clearAlpha: 1 },
    scroll: 120,
    build(pin, api) {
      const stage = pin.querySelector('.w-stage');
      const shade = pin.querySelector('.w-entrance__shade');
      const wrap = api.el('<div class="pv-labels" aria-hidden="true"></div>');
      const labels = LABELS.map(([id, sideP, sideL, fromP, fromL]) => {
        const el = api.el(`<span class="pv-city pv-city--p${sideP} pv-city--l${sideL}" data-city="${id}"><i></i><b>${api.t(`city.${id}`)}</b></span>`);
        wrap.appendChild(el);
        return { id, el, fromP, fromL };
      });
      stage.appendChild(wrap);
      // What travels along the routes; shown once the whole network is in view and the copy has left.
      const legend = api.el(`<ul class="pv-legend">
        <li>${ICON.barrel}<span>${api.t('legend.petro')}</span></li>
        <li>${ICON.ingot}<span>${api.t('legend.metals')}</span></li>
        <li>${ICON.pellets}<span>${api.t('legend.food')}</span></li>
      </ul>`);
      pin.appendChild(legend);
      // Tap a city: a container leaves its port for it. The hint goes once the visitor has done it.
      const hint = api.el(`<p class="pv-tap">${api.t(api.finePointer ? 'tap.fine' : 'tap.touch')}</p>`);
      pin.appendChild(hint);
      const sh = { labels, rtl: api.rtl, cityAt: null, send: null, onArrive: null };
      shared = sh;
      const byId = Object.fromEntries(labels.map((l) => [l.id, l.el]));
      sh.onArrive = (id) => {
        const el = byId[id];
        if (!el) return;
        el.classList.remove('is-hit');
        void el.offsetWidth;                      // restart the arrival ring
        el.classList.add('is-hit');
      };
      let downX = 0, downY = 0, box = null;
      const local = (e) => { if (!box) box = stage.getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top]; };
      api.on(window, 'resize', () => { box = null; }, { passive: true });
      api.on(api.layer, 'scroll', () => { box = null; }, { passive: true });
      api.on(pin, 'pointerdown', (e) => { downX = e.clientX; downY = e.clientY; }, { passive: true });
      api.on(pin, 'click', (e) => {
        if (!sh.cityAt || Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return;
        const [x, y] = local(e);
        const id = sh.cityAt(x, y);
        if (id && sh.send(id)) { hint.classList.add('is-used'); if (api.entranceStage) api.entranceStage.invalidate(); }
      });
      if (api.finePointer) api.on(pin, 'pointermove', (e) => { if (!sh.cityAt) return; const [x, y] = local(e); pin.classList.toggle('pv-over', !!sh.cityAt(x, y)); }, { passive: true });
      shade.style.willChange = 'opacity';
      return {
        setProgress(p) {
          // The kit's bottom shade protects the copy. Once the copy has faded the map is the subject,
          // so the shade leaves with it (worked around here: the kit keeps it on for the whole pin).
          shade.style.opacity = (1 - smooth(0.5, 0.9, p)).toFixed(3);
          const k = smooth(0.8, 0.96, p);
          legend.style.opacity = k.toFixed(3);
          legend.style.transform = `translate3d(0,${((1 - k) * 12).toFixed(1)}px,0)`;
          hint.style.opacity = (1 - smooth(0.04, 0.2, p)).toFixed(3);
        },
      };
    },
  },
  shift: { build: shiftVisual, scroll: 210 },
  numbers: [
    { value: 3, key: 'n1' },
    { value: 7, key: 'n2' },
    { value: 16, key: 'n3' },
    { value: 1, key: 'n4' },
  ],
  theatre: { device: 'browser', url: 'theatre.url', steps: 4, build: theatre },
  hood: 4,
});
