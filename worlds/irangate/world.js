// Iran Gate: a Persian storefront for subscriptions to foreign apps, priced in Toman.
//   entrance  every app icon laid out as the seeds of a sunflower (sunflower.js)
//   value     what a buyer is stuck on, and what a catalogue that prices itself gives the business (value.js)
//   shift     day zero (an empty repository, loose foreign-currency price slips) -> day six (the store) (shift.js)
//   theatre   the store recreated in HTML in a browser: home offer, a category, a product page whose
//             price rolls as a plan and a duration are picked (store.js)
import { defineWorld } from '../../js/kit.js';
import strings from '../../strings/irangate.js';
import { entranceStage, STAGE_OPTS } from './sunflower.js';
import { SEEDS } from './seeds-data.js';
import { shiftVisual } from './shift.js';
import { valueSection } from './value.js';
import { theatre } from './store.js';

// The lit app's name sits in the hub of the flower. The stage says which app and where; the visitor's
// drags and taps go the other way.
function entranceBuild(pin, api) {
  const stage = pin.querySelector('.w-stage');
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', api.t('sun.label'));
  const hub = api.el('<p class="ig-hub" aria-hidden="true"><bdi></bdi></p>');
  pin.appendChild(hub);
  const name = hub.firstElementChild;
  let shown = '';
  // Shared with the WebGL stage, which is created later (when the world is about to open).
  stage.__ig = {
    onFocus(i) { name.textContent = (api.lang === 'fa' && SEEDS[i][1]) || SEEDS[i][0]; },
    onPlace(x, y, scale) {
      const next = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0) scale(${Math.min(1.2, scale).toFixed(3)})`;
      if (next !== shown) { shown = next; hub.style.transform = next; }
    },
  };
  // Horizontal drags turn the flower; vertical swipes keep scrolling the page (touch-action: pan-y).
  const ctl = () => api.entranceStage && api.entranceStage.ctl;
  const at = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  let active = null;
  api.on(pin, 'pointerdown', (e) => {
    if (e.button > 0 || e.target.closest('a, button, .w-entrance__copy')) return;
    const c = ctl();
    if (c && c.down(...at(e))) active = e.pointerId;
  }, { passive: true });
  api.on(pin, 'pointermove', (e) => { if (e.pointerId === active) ctl()?.move(...at(e)); }, { passive: true });
  const end = (cancelled) => (e) => { if (e.pointerId !== active) return; active = null; ctl()?.up(...at(e), cancelled); };
  api.on(window, 'pointerup', end(false), { passive: true });
  api.on(window, 'pointercancel', end(true), { passive: true });
  return { destroy() { delete stage.__ig; } };
}

export default defineWorld({
  id: 'irangate',
  strings,
  // Dark warm ground (#111113), bone ink and a warm light as the accent, all from the registry.
  palette: { accentInk: '#111113', ground2: '#17171A', ink2: '#B4AEA3', line: 'rgb(243 240 234 / 0.16)' },
  entrance: {
    stage: entranceStage,
    stageOpts: STAGE_OPTS,
    // The scene dims its own seeds behind the copy; the kit's band would also bury the flower's foot.
    shade: false,
    scroll: 90,
    build: entranceBuild,
  },
  shift: { build: shiftVisual, scroll: 170 },
  numbers: [
    { value: 6, key: 'n1' },
    { value: 1700, suffix: '+', key: 'n2' },
    { value: 3000, suffix: '+', key: 'n.priced' },
    { value: 5500, suffix: '+', key: 'n3' },
  ],
  theatre: { device: 'browser', url: 'theatre.url', steps: 3, build: theatre },
  hood: 3,
  // The commercial beat comes straight after the entrance: why any of this is worth building.
  extras: [{ id: 'value', after: 'entrance', build: valueSection }],
});
