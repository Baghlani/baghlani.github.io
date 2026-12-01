// Problem -> solution for Pourvan: chat messages, PDF price lists and notes in three scripts fly in from
// a scattered pile and snap into one catalogue of offers, each with a reference code and an expiry date.
// DOM only; scroll progress drives transforms and opacity, geometry is measured on build and resize.
import { OFFERS, SITE_LANGS, numIn, pluralIn, ICON } from './data.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// Where each scrap lies before order arrives: x / y as shares of the box (from its centre), and a tilt.
// The first five turn into the five catalogue rows; the rest are swallowed by the catalogue.
const SCRAPS = [
  { kind: 'chat', key: 'scrap.ru', lang: 'ru', x: -0.17, y: -0.37, r: -7 },
  { kind: 'chatb', key: 'scrap.fa', lang: 'fa', x: 0.2, y: -0.13, r: 5 },
  { kind: 'chat', key: 'scrap.en', lang: 'en', x: -0.21, y: 0.16, r: 4 },
  { kind: 'pdf', key: 'scrap.pdf1', lang: 'en', x: 0.25, y: -0.44, r: 9 },
  { kind: 'pdf', key: 'scrap.pdf2', lang: 'ru', x: -0.3, y: -0.1, r: -11 },
  { kind: 'note', key: 'scrap.note', lang: 'fa', x: 0.31, y: 0.22, r: -9 },
  { kind: 'xls', key: 'scrap.xls', lang: 'en', x: -0.06, y: 0.5, r: -3 },
  { kind: 'voice', key: 'scrap.voice', lang: 'en', x: -0.02, y: -0.56, r: 3 },
];

function scrapHTML(s, t) {
  const text = t(s.key);
  const at = `lang="${s.lang}" dir="${s.lang === 'fa' ? 'rtl' : 'ltr'}"`;          // each scrap keeps its own script's direction
  if (s.kind === 'pdf') return `<span class="pv-scrap pv-scrap--pdf" ${at}><i class="pv-scrap__tag">${t('scrap.tag')}</i><i class="pv-scrap__lines"></i><b>${text}</b></span>`;
  if (s.kind === 'xls') return `<span class="pv-scrap pv-scrap--xls" ${at}><i class="pv-scrap__grid"></i><b>${text}</b></span>`;
  if (s.kind === 'note') return `<span class="pv-scrap pv-scrap--note" ${at}><b>${text}</b><i>${t('scrap.ask')}</i></span>`;
  if (s.kind === 'voice') return `<span class="pv-scrap pv-scrap--voice" ${at}><i class="pv-scrap__play"></i><i class="pv-scrap__wave"></i><b>${text}</b></span>`;
  return `<span class="pv-scrap pv-scrap--${s.kind === 'chat' ? 'chat' : 'chatb'}" ${at}><b>${text}</b></span>`;
}

export function shiftVisual(el, api) {
  const { t } = api;
  const L = SITE_LANGS.includes(api.lang) ? api.lang : 'en';   // the catalogue is in the visitor's language (English for a language the site does not have)
  const s = (k, v) => t(`s.${L}.${k}`, v);
  el.innerHTML = `
    <div class="pv-shift" aria-hidden="true">
      <div class="pv-shift__box">
        <div class="pv-cat">
          <div class="pv-cat__frame"></div>
          <div class="pv-cat__hd"><b>${s('list.title')}</b><span><i></i><i></i><i></i></span></div>
          <ol class="pv-cat__rows">
            ${OFFERS.map((o, i) => `<li class="pv-crow">
              <div class="pv-crow__in">
                <img src="${api.media(o.img)}" alt="" width="240" height="240" loading="lazy" decoding="async">
                <span class="pv-crow__main"><b>${s(`o${o.n}.n`)}</b><small><span class="pv-ccode"><i></i><em>${o.code}</em></span><span class="pv-cleft">${s(`left.${pluralIn(o.days, L)}`, { n: numIn(o.days, L) })}</span></small></span>
                <span class="pv-crow__btn">${s('quoteShort')}${ICON.arrow}</span>
              </div>
              ${scrapHTML(SCRAPS[i], t)}
            </li>`).join('')}
          </ol>
          ${SCRAPS.slice(OFFERS.length).map((sc) => `<div class="pv-loose">${scrapHTML(sc, t)}</div>`).join('')}
        </div>
      </div>
    </div>`;
  const box = el.querySelector('.pv-shift__box');
  const cat = el.querySelector('.pv-cat');
  const frame = el.querySelector('.pv-cat__frame');
  const head = el.querySelector('.pv-cat__hd');
  const rows = [...el.querySelectorAll('.pv-crow')].map((node, i) => ({
    node, inner: node.querySelector('.pv-crow__in'), scrap: node.querySelector('.pv-scrap'), chip: node.querySelector('.pv-ccode i'),
    c: SCRAPS[i], dx: 0, dy: 0,
  }));
  const loose = [...el.querySelectorAll('.pv-loose')].map((node, i) => ({ node, c: SCRAPS[OFFERS.length + i], dx: 0, dy: 0 }));

  // Geometry: read once per resize, never per frame.
  let p = 0;
  const measure = () => {
    const W = cat.offsetWidth, H = cat.offsetHeight;
    if (!W || !H) return;
    for (const r of rows) {
      const cx = r.node.offsetLeft + r.node.offsetWidth / 2, cy = r.node.offsetTop + r.node.offsetHeight / 2;
      r.dx = W / 2 + r.c.x * W - cx; r.dy = H / 2 + r.c.y * H - cy;
    }
    for (const l of loose) { l.dx = l.c.x * W; l.dy = l.c.y * H; }
    apply();
  };
  api.on(window, 'resize', measure, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

  function apply() {
    const k = clamp((p - 0.1) / 0.6);
    rows.forEach((r, i) => {
      const ki = clamp(k * 1.42 - i * 0.085);
      const e = easeInOut(ki), inv = 1 - e;
      r.node.style.transform = `translate3d(${(r.dx * inv).toFixed(1)}px,${(r.dy * inv).toFixed(1)}px,0) rotate(${(r.c.r * inv).toFixed(2)}deg)`;
      // The scrap has gone before the row's own content arrives, so the two never read on top of each other.
      r.scrap.style.opacity = (1 - smooth(0.5, 0.76, ki)).toFixed(3);
      r.inner.style.opacity = smooth(0.76, 0.97, ki).toFixed(3);
      r.chip.style.opacity = smooth(0.9, 1, ki).toFixed(3);
    });
    loose.forEach((l, i) => {
      const ki = clamp(k * 1.5 - 0.1 - i * 0.08), e = easeInOut(ki), inv = 1 - e;
      l.node.style.transform = `translate3d(${(l.dx * inv).toFixed(1)}px,${(l.dy * inv).toFixed(1)}px,0) rotate(${(l.c.r * inv).toFixed(2)}deg) scale(${(1 - 0.45 * e).toFixed(3)})`;
      l.node.style.opacity = (1 - smooth(0.45, 0.85, ki)).toFixed(3);
    });
    const f = smooth(0.2, 0.6, k);
    frame.style.opacity = f.toFixed(3);
    frame.style.transform = `scale(${(0.955 + 0.045 * f).toFixed(4)})`;
    head.style.opacity = smooth(0.5, 0.9, k).toFixed(3);
  }
  measure();
  let measured = false;
  return {
    setProgress(v) {
      if (!measured && box.offsetWidth) { measured = true; measure(); }     // first frame after the world is laid out
      p = v; apply();
    },
  };
}
