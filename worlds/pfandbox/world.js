// Pfandbox: one system behind a deposit-return service in Austria. Customer app, driver app and web panel.
import { defineWorld } from '../../js/kit.js';
import strings from '../../strings/pfandbox.js';
import { entranceStage } from './entrance.js';
import { shiftStage, shiftDom } from './shift.js';
import { theatre } from './theatre.js';
import { rolesSection } from './roles.js';
import { ic, moneyFor } from './icons.js';

// State shared between the DOM side (pointer, drag, language direction) and the WebGL stages.
const shared = { rtl: false, fine: false, px: 0, py: 0, orbit: { target: 0, drag: false, x: 0 }, shift: null, shiftV: 0, tap: null, onPickup: null };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function entranceDom(pin, api) {
  shared.rtl = api.rtl; shared.fine = api.finePointer; shared.px = shared.py = 0;
  const o = shared.orbit; o.target = 0; o.drag = false;
  pin.classList.add('pf-ent');
  const wake = () => api.entranceStage && api.entranceStage.invalidate();
  // A tap (no drag, no scroll) on the map adds a pickup there; the stage answers through shared.onPickup.
  const hint = api.el(`<p class="pf-ent__hint">${api.t(api.finePointer ? 'ent.click' : 'ent.tap')}</p>`);
  pin.appendChild(hint);
  let down = null, hideHint = 0;
  shared.tap = null;
  shared.onPickup = () => {
    hint.textContent = api.t('ent.added');
    hint.classList.remove('is-out');
    clearTimeout(hideHint);
    hideHint = setTimeout(() => hint.classList.add('is-out'), 2600);
  };
  api.on(pin, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    o.drag = true; o.x = e.clientX;
    down = e.target.closest('a, button') ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp };
  }, { passive: true });
  api.on(pin, 'pointermove', (e) => {
    if (e.pointerType === 'mouse') { shared.px = (e.clientX / innerWidth) * 2 - 1; shared.py = (e.clientY / innerHeight) * 2 - 1; }
    if (o.drag) { o.target = clamp(o.target - (e.clientX - o.x) * 0.0032, -0.4, 0.4); o.x = e.clientX; }
    wake();
  }, { passive: true });
  const end = () => { o.drag = false; wake(); };
  api.on(pin, 'pointerup', (e) => {
    if (down && e.timeStamp - down.t < 500 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) shared.tap = { x: e.clientX, y: e.clientY };
    down = null;
    end();
  }, { passive: true });
  api.on(pin, 'pointercancel', () => { down = null; end(); }, { passive: true });
  api.on(pin, 'pointerleave', () => { o.drag = false; shared.px = shared.py = 0; wake(); }, { passive: true });
  return { destroy() { clearTimeout(hideHint); shared.onPickup = null; } };
}

export default defineWorld({
  id: 'pfandbox',
  strings,
  // accent: the product's darker brand green, so small accent text (step numbers, stat chips) stays readable on the pale ground.
  palette: { ground2: '#DEEADB', ink2: '#45574B', line: 'rgba(15,26,43,0.14)', accent: '#15803D', accentInk: '#FFFFFF' },
  // The stage clears to the ground colour (opaque), so the still poster behind it never shows through.
  entrance: { stage: entranceStage(shared), stageOpts: { clear: 0xe9f1e7, clearAlpha: 1, shadows: true }, scroll: 110, build: entranceDom },
  shift: { stage: shiftStage(shared), stageOpts: { toneMapping: 7, exposure: 1 }, scroll: 230, build: (el, api) => (api.pfShift = shiftDom(el, api, { ic, money: moneyFor(api), shared })) },
  numbers: [
    { value: 5, key: 'n1' },
    { value: 3, key: 'n2' },
    { value: 9, key: 'n3' },
  ],
  theatre: { device: 'phone', steps: 5, build: theatre },
  hood: 4,
  // "One sack, five people": the five roles of the operation, one at a time, right after the shift.
  extras: [{ id: 'roles', after: 'shift', build: rolesSection }],
  // The kit destroys theatre and extras controllers; the shift's DOM half is released here.
  ready: (api) => ({ destroy() { if (api.pfShift) api.pfShift.destroy(); } }),
});
