// The showcases (v14): what the Frame shows on a major world's signboard instead of the 3D slab.
//   pfandbox      three phones side by side: the customer app's home (front, larger), the sack counter of a
//                 pickup request and the driver's route for today
//   phonax        three phones: the app's home (front), the product page and the cart
//   confidentech  a medallion: the tracking view of the night map in a lens, the IKCO Tara standing in front of it
//   irangate      a laptop with the store's home page and a phone with its mobile view
//   cgnation      a laptop with the site's home page and a phone scrolled into the wall of works
// Every screen is real: the two app trios are the worlds' own recreated UI (worlds/pfandbox/theatre.js and the
// theatre of worlds/phonax/world.js, each driven through a small shim and left still), the two sites are captures
// of the live sites (worlds/<id>/media/show-d.webp / show-m.webp), the car is the owner's Blender render. A world
// without a showcase (Bazdidban, or one whose showcase is not built yet or failed) keeps the slab.
//
// A showcase is built once per language, only when asked (js/home.js asks at rest, never while scrolling), and is
// then a still: nothing in it runs per frame and nothing in it can be focused or clicked (the Frame's own button
// above it opens the world). Device frames and compositions: css/showcase.css.
import { register } from '../i18n.js';

const WORLD = (p) => new URL(`../../worlds/${p}`, import.meta.url).href;
const sheets = new Map();
// A world's own stylesheet (its fonts, its recreated UI), loaded once for the page.
function loadCss(id) {
  const href = WORLD(`${id}/world.css`);
  if (!sheets.has(href)) {
    sheets.set(href, new Promise((res) => {
      let l = [...document.querySelectorAll('link[rel="stylesheet"]')].find((x) => x.href === href);
      if (l && l.sheet) { res(); return; }
      if (!l) { l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); }
      l.addEventListener('load', res, { once: true });
      l.addEventListener('error', res, { once: true });
    }));
  }
  return sheets.get(href);
}
const within = (p, ms) => Promise.race([p, new Promise((r) => { setTimeout(r, ms); })]);
// The faces a recreated UI uses, in the visitor's language; never wait more than a few seconds for them.
function loadFonts(list, sample) {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  return within(Promise.all(list.map((f) => document.fonts.load(f, f.includes('Icons') ? '' : sample).catch(() => null))), 4000);
}
const sampleOf = (lang) => (lang === 'fa' ? 'اب۱' : lang === 'ru' || lang === 'tg' ? 'Жҷ1' : 'Aa1');
// Every picture inside a showcase is fetched and decoded before the showcase is shown.
function settle(el) {
  const imgs = [...el.querySelectorAll('img')];
  for (const i of imgs) { i.loading = 'eager'; i.decoding = 'async'; }
  return within(Promise.all(imgs.map((i) => (i.decode ? i.decode().catch(() => null) : null))), 5000);
}
const html = (s) => { const d = document.createElement('div'); d.innerHTML = s.trim(); return d.firstElementChild; };
const phone = (cls, inner = '') => `<div class="dv-phone ${cls}"><div class="dv-phone__screen">${inner}</div><i class="dv-phone__island"></i></div>`;
const laptop = (inner) => `<div class="dv-laptop"><div class="dv-laptop__lid"><i class="dv-laptop__cam"></i><div class="dv-laptop__screen">${inner}</div></div><div class="dv-laptop__base"></div></div>`;

// ---- Pfandbox: three screens of the two apps -------------------------------------------------------------
// One recreated screen, built once and left still: the theatre is told which step to show before it boots, then
// stopped before it builds its other screens in idle time.
function pfandboxScreen(theatre, c, step) {
  const el = document.createElement('div');
  el.className = 'dv-ui';
  let boot = null;
  const key = (k) => `pfandbox.${k}`;
  const api = {
    t: (k, v) => c.t(key(k), v), has: (k) => c.t(key(k)) !== key(k), digits: c.digits, lang: c.lang, rtl: c.rtl,
    reduced: true, on() {}, through() {}, tween: () => () => {}, inView: (_, cb) => { boot = cb; },
  };
  const th = theatre(el, api, { scene: el, steps: [], focus() {} });
  th.setStep(step);
  if (boot) boot();
  th.destroy();
  // The driver's tour with the customer's pickup already on it (the theatre adds it a moment after showing the screen).
  const dash = el.querySelector('.pf-dsh');
  if (dash) dash.classList.add('has-new');
  return el;
}
async function pfandbox(c) {
  const [, s, th] = await Promise.all([loadCss('pfandbox'), import('../../strings/pfandbox.js'), import('../../worlds/pfandbox/theatre.js')]);
  register(s.default, 'pfandbox');   // the same keys js/main.js registers when the world is opened
  const el = html(`<div class="show show--trio show--pfandbox"><div class="show__in">${phone('dv--a')}${phone('dv--b')}${phone('dv--mid')}</div></div>`);
  const slots = [...el.querySelectorAll('.dv-phone__screen')];
  // By the theatre's step index: 1 the sack counter of the booking, 2 the driver's route, 0 the customer's home.
  [1, 2, 0].forEach((step, k) => slots[k].appendChild(pfandboxScreen(th.theatre, c, step)));
  const f = ['400 16px "Pf Icons"', ...[400, 500, 600, 700, 800].map((w) => `${w} 16px "Pf Jakarta"`)];
  if (c.lang === 'fa') f.push('400 16px "Pf Yekan"', '600 16px "Pf Yekan"', '700 16px "Pf Yekan"');
  if (c.lang === 'ru' || c.lang === 'tg') f.push('500 16px "Pf Manrope"', '700 16px "Pf Manrope"');
  await Promise.all([loadFonts(f, sampleOf(c.lang)), settle(el)]);
  return { el, label: 'show.trio' };
}

// ---- Phonax: three screens of the app --------------------------------------------------------------------
function phonaxScreen(theatre, c, step) {
  const el = document.createElement('div');
  el.className = 'dv-ui';
  const key = (k) => `phonax.${k}`;
  const api = {
    t: (k, v) => c.t(key(k), v), has: (k) => c.t(key(k)) !== key(k), num: c.num, digits: c.digits, lang: c.lang, rtl: c.rtl,
    reduced: true, media: (p) => c.media('phonax', p.replace(/^media\//, '')), on() {}, through: () => ({}), el: html,
    tween: ({ to = 1, onUpdate, onComplete } = {}) => { if (onUpdate) onUpdate(to); if (onComplete) onComplete(); return () => {}; },
  };
  const th = theatre(el, api, { steps: [], focus() {} });
  th.setStep(step, -1);
  th.destroy();
  for (const v of el.querySelectorAll('.px-view:not(.is-on)')) v.remove();
  return el;
}
async function phonax(c) {
  const [, m] = await Promise.all([loadCss('phonax'), import('../../worlds/phonax/world.js')]);
  register(m.default.strings, 'phonax');
  // w--phonax: the world's stylesheet sets the app's Persian face and a few weights under that class.
  const el = html(`<div class="show show--trio show--phonax w--phonax"><div class="show__in">${phone('dv--a')}${phone('dv--b')}${phone('dv--mid')}</div></div>`);
  const slots = [...el.querySelectorAll('.dv-phone__screen')];
  // By the theatre's step index: 1 the product page, 2 the cart, 0 the home screen.
  [1, 2, 0].forEach((step, k) => slots[k].appendChild(phonaxScreen(m.theatre, c, step)));
  const f = c.lang === 'fa' ? [400, 500, 700, 900].map((w) => `${w} 16px "PX Yekan"`) : [400, 500, 700, 800].map((w) => `${w} 16px "PX Rubik"`);
  await Promise.all([loadFonts(f, sampleOf(c.lang)), settle(el)]);
  return { el, label: 'show.trio' };
}

// ---- The two sites: a laptop and a phone with captures of the live site ------------------------------------
const duo = (id, flip) => async (c) => {
  const el = html(`<div class="show show--duo show--${id}${flip ? ' show--flip' : ''}"><div class="show__in">
      ${laptop(`<img src="${c.media(id, 'show-d.webp')}" alt="" width="1280" height="800">`)}
      ${phone('dv--dark', `<img src="${c.media(id, 'show-m.webp')}" alt="" width="540" height="1169">`)}
    </div></div>`);
  await settle(el);
  return { el, label: 'show.duo' };
};

// ---- Confidentech: the medallion -------------------------------------------------------------------------
// The lens is the app's tracking view (the world's own "coin", face.webp); the car in front of it is the IKCO Tara
// from the owner's Blender frames (hero-d / hero-m, the same picture the world opens with).
async function confidentech(c) {
  const ticks = Array.from({ length: 72 }, (_, k) => `<i style="--a:${k * 5}deg"${k % 6 ? '' : ' class="is-long"'}></i>`).join('');
  const el = html(`<div class="show show--disc show--confidentech"><div class="show__in"><div class="md">
      <i class="md__halo"></i>
      <div class="md__ring">${ticks}</div>
      <div class="md__lens"><img src="${c.media('confidentech', 'face.webp')}" alt="" width="768" height="768"><i class="md__glass"></i></div>
      <i class="md__ground"></i>
      <img class="md__car" src="${c.media('confidentech', 'hero-m.webp')}" srcset="${c.media('confidentech', 'hero-m.webp')} 704w, ${c.media('confidentech', 'hero-d.webp')} 1408w" sizes="(min-width: 900px) 520px, 300px" alt="" width="704" height="440">
    </div></div></div>`);
  await settle(el);
  return { el, label: 'show.disc' };
}

const BUILDERS = { pfandbox, phonax, confidentech, irangate: duo('irangate', false), cgnation: duo('cgnation', true) };

/**
 * host: the layer inside the Frame's box that holds the showcases.
 * c: { t, num, digits, lang(), rtl(), media(id, file) }.  onReady(id): a showcase has just become ready.
 */
export function createShowcase({ host, c, onReady }) {
  let items = new Map();   // id -> { el, state: 'loading' | 'ready' | 'failed' }
  let gen = 0, shown = null;
  function prepare(id) {
    if (!BUILDERS[id] || items.has(id)) return;
    const it = { el: null, state: 'loading' }, g = gen;
    items.set(id, it);
    const ctx = { t: c.t, num: c.num, digits: c.digits, lang: c.lang(), rtl: c.rtl(), media: c.media };
    BUILDERS[id](ctx).then(({ el, label }) => {
      if (g !== gen) return;   // the language changed while it was being built
      el.dataset.id = id;
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', c.t(label, { name: c.t(`p.${id}.title`) }));
      // A still: nothing inside it is read out on its own, focused or clicked.
      const inner = el.firstElementChild;
      inner.setAttribute('aria-hidden', 'true');
      inner.inert = true;
      host.appendChild(el);
      it.el = el; it.state = 'ready';
      onReady(id);
    }).catch((err) => { if (g === gen) it.state = 'failed'; console.error(`[showcase] ${id} failed`, err); });
  }
  return {
    has: (id) => !!BUILDERS[id],
    prepare,
    ready: (id) => { const it = items.get(id); return !!it && it.state === 'ready'; },
    /** Show one showcase (or none). Only a ready one can be shown. */
    show(id) {
      if (id === shown) return;
      const a = shown && items.get(shown), b = id && items.get(id);
      if (a && a.el) a.el.classList.remove('is-on');
      if (b && b.el) b.el.classList.add('is-on');
      shown = id;
    },
    get shown() { return shown; },
    /** Layout size of a ready showcase's composition (for the Frame's button and the portal a world opens from). */
    size(id) { const it = items.get(id); const n = it && it.el && it.el.firstElementChild; return n ? { w: n.offsetWidth, h: n.offsetHeight, r: 26 } : null; },
    /** A new language: every showcase is thrown away and built again when asked. */
    reset() { gen++; for (const it of items.values()) if (it.el) it.el.remove(); items = new Map(); shown = null; },
  };
}
