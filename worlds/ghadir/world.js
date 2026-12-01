// Nazr-e Ghadir: a charity book-gift program. People choose from a library of children's and family
// books; the books are packed into parcels and posted to their homes across Iran.
//   entrance  a relief map of Iran at night: books become parcels, parcels fly home (entrance.js)
//   shift     loose books, lists and address notes -> one labelled parcel per address (shift.js)
//   rush      the claim rush: places fill within minutes, none taken twice (rush.js)
//   theatre   the live site recreated in the phone: choose books, registered, packed and posted (theatre.js)
import { defineWorld } from '../../js/kit.js';
import strings from '../../strings/ghadir.js';
import { entranceStage } from './entrance.js';
import { shiftDom } from './shift.js';
import { theatre } from './theatre.js';
import { rushSection } from './rush.js';
import { PROVINCES, LABELS } from './data.js';

const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// One object shared by the entrance's DOM half (province names, legend) and its WebGL stage, per mount.
const shared = { labels: [], rtl: false, onLabel: null, measure: null, refit: null };
// The same for the chaos -> order beat: the DOM half measures the layout, the stage draws into it.
const sharedShift = { rtl: false, layout: null, onLayout: null, p: 0 };

function entranceDom(pin, api) {
  const stage = pin.querySelector('.w-stage');
  // The kit's bottom shade protects copy that sits on a bright scene. Here the ground under the copy is
  // empty night, and the shade would only dim the book stack in the foreground: it is switched off
  // (shade: 'keep' stops the kit from driving it).
  pin.querySelector('.w-entrance__shade').style.opacity = '0';
  const wrap = api.el('<div class="gh-labels" aria-hidden="true"></div>');
  const labels = LABELS.map(([id, sideP, sideL]) => {
    const p = PROVINCES.findIndex((x) => x[0] === id), n = PROVINCES[p][1];
    const el = api.el(`<span class="gh-prov gh-prov--p${sideP} gh-prov--l${sideL}"><span class="gh-prov__in"><b>${api.t(`prov.${id}`)}</b><i>${api.num(n)}</i></span></span>`);
    wrap.appendChild(el);
    return { p, n, el, num: el.querySelector('i') };
  });
  stage.appendChild(wrap);
  // What the numbers on the map count; shown once the copy has left and the whole country is lit.
  const legend = api.el(`<p class="gh-legend">${api.t('legend')}</p>`);
  pin.appendChild(legend);
  shared.labels = labels;
  shared.rtl = api.rtl;
  // Where the copy sits (in the pin's own coordinates), so the scene can be framed around it. Read on
  // resize only. Vertical positions come from offsetTop: the copy's entrance transition moves it.
  const copy = pin.querySelector('.w-entrance__copy');
  shared.measure = () => {
    const pr = pin.getBoundingClientRect(), range = document.createRange();
    let l = Infinity, r = -Infinity;
    for (const el of copy.children) {
      range.selectNodeContents(el);
      const b = range.getBoundingClientRect();
      if (b.width) { l = Math.min(l, b.left - pr.left); r = Math.max(r, b.right - pr.left); }
    }
    return { l, r, t: copy.offsetTop + copy.firstElementChild.offsetTop };
  };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (shared.refit) shared.refit(); });
  shared.onLabel = (k, on, first) => {
    const l = labels[k];
    l.el.classList.toggle('is-on', on);
    if (on && !first && !api.reduced) api.count(l.num, l.n, { duration: 800, from: Math.round(l.n * 0.35) });
  };
  return {
    setProgress(p) {
      const k = smooth(0.72, 0.94, p);
      legend.style.opacity = k.toFixed(3);
      legend.style.transform = `translate3d(0,${((1 - k) * 12).toFixed(1)}px,0)`;
    },
  };
}

export default defineWorld({
  id: 'ghadir',
  strings,
  palette: { ground2: '#081634', ink2: '#A6BDCB', line: 'rgb(233 245 244 / 0.15)', accentInk: '#04131F' },
  // An opaque clear in the ground colour: the still poster under the canvas never shows through.
  entrance: { stage: entranceStage(shared), stageOpts: { clear: 0x06102a, clearAlpha: 1 }, scroll: 50, shade: 'keep', build: entranceDom },
  shift: { scroll: 170, build: (el, api) => shiftDom(el, api, sharedShift) },
  numbers: [
    { value: 2205, key: 'n1' },
    { value: 1270, key: 'n2' },
    { value: 30, key: 'n3' },
    { value: 1000, prefixKey: 'n4.pre', key: 'n4' },
  ],
  extras: [{ id: 'rush', after: 'numbers', build: rushSection }],
  theatre: { device: 'phone', steps: 3, build: theatre },
  hood: 3,
});
