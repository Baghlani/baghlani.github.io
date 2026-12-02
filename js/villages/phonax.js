// Phonax on the home page: the lavender village. The scene is the world's own entrance (the phone with the app's
// home screen and the store's own accessory renders floating around it), drawn in as the visitor scrolls.
//   1  a real shop: phone accessories, about 20,000 customers, more than seven years, one engineer
//   2  two kinds of buyers: the theatre's charger in the app's product look; the visitor (or the scroll)
//      switches between a shopper and a shop owner, and the price changes by the store's own rule
//   3  the nine checks: the discount code of the theatre runs through the engine's chain (worlds/phonax/
//      world.js validate) one check after another with the scroll, then the total lands
import strings from '../../strings/v-phonax.js';

const CART = ['charger', 'powerbank', 'flash'];   // the theatre's cart, one of each
const LOCALES = { en: 'en-US', ru: 'ru-RU', fa: 'fa-IR', tg: 'ru-RU' };
const TICK = '<svg class="phv-xr__ok" viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg><svg class="phv-xr__no" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// The engine's own pricing, as the theatre's cart works it out: wholesale or retail unit, then the campaign
// percent; delivery is free from FREE_FROM; the code is worth what discountAmount says once the chain passes.
function quote(E, shop) {
  let list = 0, whole = 0, camp = 0;
  const lines = CART.map((id) => {
    const p = E.PRODUCTS[id], unit = shop ? p.whole : p.price, off = Math.round((unit * p.pct) / 100);
    list += p.price; whole += p.price - unit; camp += off;
    return { id, qty: 1, now: unit - off };
  });
  const sub = list - whole - camp, ship = sub >= E.FREE_FROM ? 0 : E.SHIP;
  const cart = { level: shop ? 'shop' : 'shopper', lines, sub, ship };
  const check = E.validate(E.OFF150, cart);
  const off = check.ok ? E.discountAmount(E.OFF150, cart) : 0;
  return { check, off, before: sub + ship, total: sub + ship - off };
}

export default {
  id: 'phonax',
  strings,
  beats: 3,
  // Beat 2: the shopper's price (local 0..0.5), then the shop owner's. Beat 3: the nine checks tick from 0.14 to
  // 0.62, the verdict lands at 0.66, the total has rolled by 0.76. A snap point on each state, three on the chain.
  pace: [0.6, 1.0, 1.8, 0.5],
  snap: [[], [0.22, 0.78], [0.08, 0.38, 0.64, 0.88], [0.25]],
  scene: [0, 0.5],
  // The dive (js/home.js DIVE_RIG): the phone and its accessories start small and centred in the lavender air; the
  // camera flies in and round them (the accessories in front pass at their own depth) to the scene's own framing,
  // lingers while the accessories start swirling into the screen, then backs away and up after the fork.
  dive: { back: 3, lift: 0.22, spin: 0.4, drop: 0.13, out: { back: 2.8, lift: 0.25, spin: -0.3, drop: 0.1 } },
  build(c) {
    const nf = new Intl.NumberFormat(LOCALES[c.lang] || 'en-US');
    const pct = (n) => c.num(n / 100, { style: 'percent', maximumFractionDigits: 0 });
    let E = null, shop = false, touched = false, beatNow = -1;

    // ---- Beat 2: one product, two buyers -----------------------------------------------------------------
    const prod = document.createElement('div');
    prod.className = 'phv-buy';
    prod.innerHTML = `<div class="phv-prod">
        <span class="phv-prod__img"><img alt="" width="560" height="560" decoding="async"><span class="phv-off"></span></span>
        <span class="phv-prod__txt">
          <span class="phv-prod__t">${c.t('p.charger')}</span>
          <span class="phv-prices">${[0, 1].map((b) => `<span class="phv-p" data-b="${b}"><span class="phv-p__row"><s></s><b><em></em><small>${c.t('toman')}</small></b></span><span class="phv-p__why">${c.t(b ? 'why.shop' : 'why.shopper')}</span></span>`).join('')}</span>
        </span>
      </div>
      <div class="phv-seg" role="group" aria-label="${c.t('as')}">
        <button type="button" class="phv-seg__b" data-as="0" aria-pressed="true">${c.t('as.shopper')}</button><button type="button" class="phv-seg__b" data-as="1" aria-pressed="false">${c.t('as.shop')}</button>
      </div>`;
    c.beats[1].appendChild(prod);
    const card = prod.querySelector('.phv-prod'), segs = [...prod.querySelectorAll('[data-as]')];
    const setBuyer = (next) => {
      if (next === shop) return;
      shop = next;
      card.classList.toggle('is-shop', shop);
      segs.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.as === '1') === shop)));
      paintChecks();
    };
    prod.querySelector('.phv-seg').addEventListener('click', (e) => {
      const b = e.target.closest('[data-as]');
      if (!b) return;
      touched = true;
      setBuyer(b.dataset.as === '1');
    });

    // ---- Beat 3: the nine checks and the total -----------------------------------------------------------
    const xr = document.createElement('div');
    xr.className = 'phv-xr';
    xr.innerHTML = `<p class="phv-xr__code"><span>${c.t('code')}</span><b class="lat" dir="ltr">OFF150</b></p>
      <ol class="phv-xr__g" aria-label="${c.t('xr.label')}"></ol>
      <p class="phv-xr__msg" aria-live="polite"></p>
      <p class="phv-xr__pay"><span>${c.t('pay')}<em>${c.t('items', { n: c.num(CART.length) })}</em></span><b><span data-pay></span><small>${c.t('toman')}</small></b></p>`;
    c.beats[2].appendChild(xr);
    const grid = xr.querySelector('.phv-xr__g'), msg = xr.querySelector('.phv-xr__msg'), payEl = xr.querySelector('[data-pay]');
    let marks = [], q = null, xKey = '', payShown = -1, local3 = 0, beat3 = false;

    // The engine arrives with the scene (the shell imports the same module for the stage).
    function paintPrices() {
      const p = E.PRODUCTS.charger;
      card.querySelector('.phv-off').textContent = pct(p.pct);
      for (const el of card.querySelectorAll('.phv-p')) {
        const unit = el.dataset.b === '1' ? p.whole : p.price;
        el.querySelector('s').textContent = c.num(p.price);
        el.querySelector('em').textContent = c.num(unit - Math.round((unit * p.pct) / 100));
      }
    }
    function paintChecks() {
      if (!E) return;
      q = quote(E, shop);
      xKey = ''; payShown = -1;
      apply();
    }
    // One value drives the beat: the checks pass from local 0.14 to 0.62 (the chain stops at a failure), the
    // verdict lands at 0.66 and the total rolls down to its new amount by 0.76.
    function apply() {
      if (!q) return;
      const v = beat3 ? local3 : beatNow > 2 ? 1 : 0;
      const res = q.check, end = res.ok ? E.CHAIN.length : res.failAt + 1;
      const n = c.reduced && beat3 ? end : clamp(Math.floor((v - 0.14) / 0.053) + 1, 0, end);
      const landed = n >= end && (v >= 0.66 || !res.ok || c.reduced);
      const key = `${n}|${landed}`;
      if (key !== xKey) {
        xKey = key;
        marks.forEach((li, i) => { const s = i < n ? (i === res.failAt ? 'no' : 'ok') : landed ? 'skip' : ''; if (li.dataset.s !== s) li.dataset.s = s; });
        xr.classList.toggle('is-ok', landed && res.ok);
        const text = !landed ? '' : res.ok ? c.t('xr.ok', { v: c.num(q.off) }) : c.t('xr.fail', { n: c.num(res.failAt + 1), v: c.num(res.steps[res.failAt].short || 0) });
        if (msg.textContent !== text) msg.textContent = text;
      }
      const k = res.ok ? (c.reduced ? (landed ? 1 : 0) : smooth(0.66, 0.76, v)) : 0;
      const pay = Math.round((q.before - (q.before - q.total) * k) / 500) * 500;
      if (pay !== payShown) { payShown = pay; payEl.textContent = nf.format(k >= 1 ? q.total : pay); }
    }
    function load() {
      if (E) return;
      import('../../worlds/phonax/world.js').then((m) => {
        if (E) return;
        E = m;
        grid.innerHTML = E.CHAIN.map((id, i) => `<li><i class="phv-xr__m" aria-hidden="true"><em>${c.num(i + 1)}</em>${TICK}</i><span>${c.t(`xr.r.${id}`)}</span></li>`).join('');
        marks = [...grid.children];
        paintPrices();
        paintChecks();
      }).catch((err) => console.error('[village] phonax engine', err));
    }

    let imgSet = false;
    return {
      progress(visit, beat, local) {
        beatNow = beat;
        // Beat 2: if the visitor has not chosen, the scroll switches to the shop owner halfway through.
        if (!touched) setBuyer(beat > 1 || (beat === 1 && local >= 0.5));
        beat3 = beat === 2; local3 = local;
        apply();
      },
      show() {
        if (!imgSet) { imgSet = true; card.querySelector('img').src = c.media('p-charger.webp'); }
        load();
      },
      hide() { touched = false; },
    };
  },
};
