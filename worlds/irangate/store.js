// The Iran Gate store, recreated in HTML from the live captures and its design tokens, re-languaged
// (the real store is Persian): the home page with the ChatGPT Plus offer, the AI category with its
// sort control, and the product page whose total rolls as a plan and a duration are picked.
// Built lazily, one screen per frame, when the theatre comes near.
import { APPS, appById, cellPos, EXTRA_CELLS, PLANS, DURATIONS, priceOf, wasOf, DISCOUNT, RATING, SITE } from './data.js';

const I = {
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.6"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.6-3.6 3.3-5.4 7-5.4s6.4 1.8 7 5.4"/></svg>',
  bag: '<svg viewBox="0 0 24 24"><path d="M6 8.5h12l1 11.5H5l1-11.5Z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2"/><path d="M12 7.6V12l2.8 1.9"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5.5 12.5 4.2 4.2 8.8-9.4"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14m0 0-5.5-5.5M19 12l-5.5 5.5"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M9 6.5v11M15 6.5v11"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5.5 18 12 7 18.5v-13Z"/></svg>',
  star: '<svg viewBox="0 0 24 24" class="is-fill"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.6Z"/></svg>',
  mark: '<svg viewBox="0 0 24 24" class="ig-mark"><path d="M3.4 21.4V11a8.6 8.6 0 0 1 17.2 0v10.4h-4.5V11.2a4.1 4.1 0 0 0-8.2 0v10.2H3.4Z"/></svg>',
};

// Mobile "peek": the lowest thing each step needs in view, in screen units (see focusFor below).
const NEED = [394, 388, 396];

export function theatre(screen, api, th) {
  const { t, num } = api;
  const fa = api.lang === 'fa';
  const pct = num(DISCOUNT, { style: 'percent', maximumFractionDigits: 0 });
  const toman = t('u.toman'), tomanS = t('u.tomanS');
  const media = (f) => api.media(`media/${f}`);
  const img = (f, w, h, cls = '') => `<img class="${cls}" src="${media(f)}" alt="" width="${w}" height="${h}" loading="lazy" decoding="async" draggable="false">`;
  const ico = (cell) => `<i class="ig-ico" style="background-position:${cellPos(cell)}"></i>`;
  const tile = (cell, cls = '') => `<i class="ig-tile ${cls}">${ico(cell)}</i>`;
  const cgpt = appById('chatgpt');

  const st = { view: -1, step: -1, sort: 'pick', plan: 'go', months: 1, cart: 0, touched: false, built: false };
  screen.innerHTML = `<div class="ig-ui" lang="${api.lang}" dir="${api.rtl ? 'rtl' : 'ltr'}" style="--dir:${api.rtl ? -1 : 1}">
    <header class="ig-hd">
      <button type="button" class="ig-brand" data-go="0">${I.mark}<b>${t('ui.brand')}</b></button>
      <span class="ig-hd__nav"><button type="button" data-go="1">${t('ui.nav.cats')}</button><span>${t('ui.nav.orders')}</span></span>
      <span class="ig-hd__search">${I.search}<span>${t('ui.search')}</span><kbd>/</kbd></span>
      <span class="ig-hd__tools"><i>${I.sun}</i><i class="ig-hd__sign">${I.user}<span>${t('ui.signin')}</span></i><i class="ig-hd__cart">${I.bag}<span>${t('ui.cart')}</span><b class="ig-badge"></b></i></span>
    </header>
    <div class="ig-views"></div>
  </div>`;
  const root = screen.firstElementChild;
  const views = root.querySelector('.ig-views');
  const badge = root.querySelector('.ig-badge');
  const bar = th.device.querySelector('.w-device__bar span');
  const URLS = [SITE, `${SITE}/categories/ai`, `${SITE}/products/chatgpt`];

  // ---- 1. Home: the headline and the lead poster with the ChatGPT Plus offer ------------------------
  const homeHTML = () => `
    <div class="ig-intro"><h4 class="ig-h1">${t('ui.home.h1a')} <em>${t('ui.home.h1b')}</em></h4><p>${t('ui.home.sub')}</p></div>
    <div class="ig-posters">
      <article class="ig-lead">
        <div class="ig-lead__art">${img('silk.webp', 720, 403, 'ig-lead__silk')}${img('e-sparkles.webp', 192, 192, 'ig-lead__spark')}<i class="ig-tile ig-tile--flat ig-lead__tile">${img('chatgpt.webp', 224, 224)}</i></div>
        <span class="ig-kick">${t('ui.lead.kicker')}</span>
        <div class="ig-lead__body">
          <h5>${t('ui.lead.title')}</h5>
          <p class="ig-lead__desc">${t('ui.lead.desc')}</p>
          <p class="ig-lead__price"><small>${t('ui.from')}</small><b>${num(cgpt.price)}</b><small>${toman}</small><i class="ig-pct">${pct}</i></p>
          <p class="ig-lead__cta"><button type="button" class="ig-btn" data-go="2"><span>${t('ui.lead.cta')}</span>${I.arrow}</button><span class="ig-eta">${I.clock}<span>${t('ui.eta')}</span></span></p>
        </div>
        <div class="ig-queue"><i class="is-on">${ico(cgpt.cell)}</i><i>${ico(appById('claude').cell)}</i><i>${ico(appById('perplexity').cell)}</i><i>${ico(EXTRA_CELLS.inshot)}</i><i>${ico(EXTRA_CELLS.wink)}</i><span>${I.pause}</span></div>
      </article>
      <article class="ig-col ig-col--ai">
        <div class="ig-col__art">${img('e-robot.webp', 192, 192, 'ig-col__obj')}${tile(appById('claude').cell, 'is-a')}${tile(appById('perplexity').cell, 'is-b')}${tile(cgpt.cell, 'is-c')}${img('e-sparkles.webp', 192, 192, 'ig-col__obj2')}</div>
        <div class="ig-col__body"><span class="ig-kick">${t('ui.col1.k')}</span><h5>${t('ui.col1.t')}</h5><p>${t('ui.col1.d')}</p></div>
      </article>
      <article class="ig-col ig-col--create">
        <div class="ig-col__art">${img('e-clapper.webp', 192, 192, 'ig-col__obj')}${tile(EXTRA_CELLS.wink, 'is-b')}${tile(EXTRA_CELLS.inshot, 'is-c')}${img('e-camera.webp', 192, 192, 'ig-col__obj2')}</div>
        <div class="ig-col__body"><span class="ig-kick">${t('ui.col2.k')}</span><h5>${t('ui.col2.t')}</h5><p>${t('ui.col2.d')}</p></div>
      </article>
    </div>`;

  // ---- 2. The AI category: gloss cards with Toman prices, and the sort control ------------------------
  const cardHTML = (a) => {
    const tag = a.id === 'chatgpt' ? 'button type="button" data-go="2"' : 'div';
    return `<li data-app="${a.id}"><${tag} class="ig-card${a.light ? ' is-lit' : ''}" style="${a.light ? `--light:${a.light};` : ''}${a.off ? `--off:${a.off};` : ''}">
      <span class="ig-card__stage">${tile(a.cell)}</span>
      <span class="ig-card__body">
        <b class="ig-card__name">${t(`app.${a.id}`)}</b>
        ${fa ? `<span class="ig-card__lat">${a.lat}</span>` : ''}
        ${a.benefit ? `<span class="ig-card__line">${I.check}<span>${t(`app.${a.id}.b`)}</span></span>` : ''}
        <span class="ig-pill"><b>${num(a.price)}</b><small>${tomanS}</small><i class="ig-off">${pct}</i></span>
      </span>
    </${tag.split(' ')[0]}></li>`;
  };
  const CHIPS = ['ai', 'work', 'system', 'film', 'create', 'learn', 'health', 'social'];
  const SORTS = ['pick', 'low', 'high'];
  const catHTML = () => `
    <p class="ig-crumb"><span>${t('ui.brand')}</span><i>/</i><span>${t('ui.cat.ai')}</span></p>
    <div class="ig-banner">${img('e-robot.webp', 192, 192)}<div><h4>${t('ui.cat.ai')}</h4><p>${t('ui.cat.sub')}</p></div></div>
    <div class="ig-chips">${CHIPS.map((c, i) => `<span${i ? '' : ' class="is-on"'}>${t(`ui.chip.${c}`)}</span>`).join('')}</div>
    <div class="ig-tools">
      <div class="ig-fchips"><span>${t('ui.f.monthly')}</span><span>${t('ui.f.yearly')}</span></div>
      <div class="ig-sort"><span>${t('ui.sort')}</span><div class="ig-seg" role="group" aria-label="${t('ui.sort')}">${SORTS.map((s) => `<button type="button" data-sort="${s}" aria-pressed="${s === st.sort}">${t(`ui.sort.${s}`)}</button>`).join('')}</div></div>
    </div>
    <p class="ig-count">${t('ui.count')}</p>
    <ul class="ig-grid">${APPS.map(cardHTML).join('')}</ul>`;

  // ---- 3. The product page: identity, what you get, and the buy box ------------------------------------
  const plan = () => PLANS.find((p) => p.id === st.plan);
  const durLabel = (m) => t(`ui.b.d${m}`);
  const planTile = (p) => `<button type="button" class="ig-ptile" data-plan="${p.id}" aria-pressed="${p.id === st.plan}"><b><span class="ig-lat">${p.name}</span><i class="ig-tick">${I.check}</i></b><span><em>${num(p.month)}</em> ${toman}</span></button>`;
  const durTile = (m) => `<button type="button" class="ig-ptile" data-months="${m}" aria-pressed="${m === st.months}"><b><span>${durLabel(m)}</span><i class="ig-tick">${I.check}</i></b><span><em data-dur="${m}">${num(priceOf(plan(), m))}</em> ${toman}</span><small>${t(`ui.b.for${m}`)}</small></button>`;
  const prodHTML = () => `
    <div class="ig-prod__main">
      <p class="ig-crumb"><span>${t('ui.brand')}</span><i>/</i><span>${t('ui.cat.ai')}</span><i>/</i><span>${t('app.chatgpt')}</span></p>
      <div class="ig-ident">
        <div class="ig-ident__art"><i class="ig-rings"></i>${img('e-robot.webp', 192, 192, 'ig-ident__obj')}<i class="ig-tile ig-tile--flat">${img('chatgpt.webp', 224, 224)}</i>${img('e-sparkles.webp', 192, 192, 'ig-ident__obj2')}<span class="ig-rate">${I.play}<b>${num(RATING, { minimumFractionDigits: 1 })}</b>${I.star}</span></div>
        <div class="ig-ident__txt"><p class="ig-ident__kick">${t('ui.p.kicker')}</p><h4><span class="ig-ident__long">${t('ui.p.h1')}</span><span class="ig-ident__short">${t('ui.p.name')}</span></h4><p class="ig-ident__tag">${t('ui.lead.desc')}</p></div>
      </div>
      <div class="ig-secbar">${[1, 2, 3, 4, 5, 6].map((n) => `<span${n === 1 ? ' class="is-on"' : ''}>${t(`ui.p.nav${n}`)}</span>`).join('')}</div>
      <div class="ig-feat">
        <h5>${t('ui.p.feat')}</h5>
        <div class="ig-feat__row">
          <div class="ig-feat__img">${img('silk.webp', 720, 403)}<b>${t('ui.lead.desc')}</b></div>
          <ul>${[1, 2, 3, 4].map((n) => `<li>${I.check}<span>${t(`ui.p.f${n}`)}</span></li>`).join('')}</ul>
        </div>
      </div>
    </div>
    <aside class="ig-buy">
      <div class="ig-total">
        <div class="ig-total__picks"><b data-picks></b><span>${t('ui.b.mode')}</span></div>
        <div class="ig-total__sum">
          <p class="ig-total__was"><s data-was></s><i>${t('ui.b.off', { pct })}</i></p>
          <p class="ig-total__now"><span class="ig-roll" data-roll></span><small>${toman}</small></p>
        </div>
      </div>
      <button type="button" class="ig-cta" data-act="add">${I.bag}<span>${t('ui.b.add')}</span></button>
      <p class="ig-note">${I.clock}<span>${t('ui.eta')}</span></p>
      <div class="ig-buy__head"><h5>${t('ui.b.h')}</h5><p>${t('ui.b.sub')}</p></div>
      <div class="ig-group"><p class="ig-group__l"><b>${t('ui.b.plan')}</b></p>
        <div class="ig-tiles" data-group="plan"><i class="ig-glide"></i>${[...PLANS].reverse().map(planTile).join('')}</div></div>
      <div class="ig-group"><p class="ig-group__l"><b>${t('ui.b.dur')}</b><span>${t('ui.b.durHint')}</span></p>
        <div class="ig-tiles" data-group="dur"><i class="ig-glide"></i>${DURATIONS.map(durTile).join('')}</div></div>
      <div class="ig-group ig-group--mode"><p class="ig-group__l"><b>${t('ui.b.method')}</b></p>
        <div class="ig-tiles ig-tiles--one"><div class="ig-ptile is-set"><b><span>${t('ui.b.m1')}</span><i class="ig-tick">${I.check}</i></b><small>${t('ui.b.m1d')}</small></div></div></div>
    </aside>`;

  // ---- The rolling total: one column of digits per place, moved with transforms ------------------------
  let roll = null;
  function makeRoll(node) {
    const digits = fa ? '۰۱۲۳۴۵۶۷۸۹' : '0123456789';
    const slots = [...num(888888888)].map((ch) => (digits.includes(ch) ? 'd' : ch));
    node.innerHTML = slots.map((s) => (s === 'd'
      ? `<span class="ig-roll__cell"><span class="ig-roll__col">${[...digits].map((d) => `<i>${d}</i>`).join('')}</span></span>`
      : `<span class="ig-roll__sep">${s === ' ' ? '&nbsp;' : s}</span>`)).join('');
    const cells = [...node.children];
    return (value) => {
      const chars = [...num(value)], off = slots.length - chars.length;
      cells.forEach((cell, i) => {
        const ch = i >= off ? chars[i - off] : null;
        cell.classList.toggle('is-off', ch == null);
        if (ch != null && slots[i] === 'd') cell.firstElementChild.style.transform = `translate3d(0, ${-digits.indexOf(ch) * 10}%, 0)`;
      });
      node.dataset.len = String(chars.filter((c) => digits.includes(c)).length);
    };
  }
  function paintBuy() {
    if (!roll) return;
    const p = plan(), price = priceOf(p, st.months);
    roll(price);
    views.querySelector('[data-was]').textContent = num(wasOf(price));
    views.querySelector('[data-picks]').innerHTML = `<span class="ig-lat">${p.name}</span> · ${durLabel(st.months)}`;
    for (const m of DURATIONS) views.querySelector(`[data-dur="${m}"]`).textContent = num(priceOf(p, m));
    views.querySelectorAll('[data-plan]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.plan === st.plan)));
    views.querySelectorAll('[data-months]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.months === st.months)));
    views.querySelector('[data-group="plan"]').style.setProperty('--i', st.plan === 'plus' ? 0 : 1);
    views.querySelector('[data-group="dur"]').style.setProperty('--i', DURATIONS.indexOf(st.months));
  }

  // ---- Sorting the category (the cards slide to their new places) ----------------------------------------
  function sortBy(mode) {
    if (mode === st.sort) return;
    st.sort = mode;
    const grid = views.querySelector('.ig-grid');
    const items = [...grid.children];
    const first = api.reduced ? null : items.map((li) => li.getBoundingClientRect());
    const order = APPS.map((a, i) => ({ a, i })).sort((x, y) => (mode === 'pick' ? x.i - y.i : mode === 'low' ? x.a.price - y.a.price || x.i - y.i : y.a.price - x.a.price || x.i - y.i));
    for (const { a } of order) grid.appendChild(grid.querySelector(`[data-app="${a.id}"]`));
    views.querySelectorAll('[data-sort]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sort === mode)));
    if (!first) return;
    items.forEach((li, i) => {
      const r = li.getBoundingClientRect(), dx = first[i].left - r.left, dy = first[i].top - r.top;
      if (dx || dy) li.animate([{ transform: `translate3d(${dx}px, ${dy}px, 0)` }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    });
  }

  // ---- Views -----------------------------------------------------------------------------------------------
  // On phones only the top part of the tall browser is in view. Slide it so that what the step shows
  // sits above the fade at the bottom of the scene (0 = the browser's top, 1 = its bottom).
  function focusFor(i) {
    if (matchMedia('(min-width: 900px)').matches) return 0;
    const dw = th.device.offsetWidth, sceneH = th.scene.clientHeight;
    const range = Math.max(1, dw * 1.89 + 100 - sceneH);
    const over = 68 + 36 + (NEED[i] * dw) / 390 - (sceneH - 62);
    return Math.max(0, Math.min(1, over / range));
  }
  function show(i) {
    if (!st.built || i === st.view) return;
    const prev = st.view;
    st.view = i;
    [...views.children].forEach((v, k) => {
      v.classList.toggle('is-on', k === i);
      v.classList.toggle('is-past', k < i);
      v.inert = k !== i;
    });
    if (bar) bar.textContent = URLS[i];
    th.focus(focusFor(i));
    if (i === 2 && prev !== 2) demo();
  }
  // Show the price rolling once when the product page first appears; after that it is the visitor's.
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const clearTimers = () => { for (const id of timers) clearTimeout(id); timers.clear(); };
  function demo() {
    if (st.touched || api.reduced) return;
    later(() => { if (!st.touched && st.view === 2) { st.plan = 'plus'; paintBuy(); } }, 1100);
  }

  api.on(root, 'click', (e) => {
    const b = e.target.closest('button');
    if (!b || !root.contains(b)) return;
    const d = b.dataset;
    if (d.go != null) show(+d.go);
    else if (d.sort) sortBy(d.sort);
    else if (d.plan) { st.touched = true; clearTimers(); st.plan = d.plan; paintBuy(); }
    else if (d.months) { st.touched = true; clearTimers(); st.months = +d.months; paintBuy(); }
    else if (d.act === 'add') {
      st.touched = true; st.cart += 1;
      badge.textContent = num(st.cart);
      root.classList.add('has-cart');
      if (!api.reduced) badge.animate([{ transform: 'scale(0.4)' }, { transform: 'scale(1.25)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
      api.toast(t('ui.b.added', { plan: plan().name, dur: durLabel(st.months) }));
    }
  });

  // ---- Build: one screen per frame, when the theatre is within a viewport or so ---------------------------
  async function build() {
    if (st.built || st.building) return;
    st.building = true;
    const mk = (cls, html) => { const s = document.createElement('section'); s.className = `ig-view ${cls}`; s.inert = true; s.innerHTML = html; views.appendChild(s); };
    mk('ig-home', homeHTML());
    await api.nextFrame();
    mk('ig-cat', catHTML());
    await api.nextFrame();
    mk('ig-prod', prodHTML());
    roll = makeRoll(views.querySelector('[data-roll]'));
    paintBuy();
    await api.nextFrame();
    st.built = true;
    show(Math.max(0, st.step));
    if (document.fonts && document.fonts.load) {
      const f = fa ? ['800 16px "Peyda"', '400 16px "IG Yekan"', '700 16px "IG Yekan"'] : ['500 16px "IG Manrope"', '800 16px "IG Manrope"'];
      for (const s of f) document.fonts.load(s, fa ? 'یک' : api.lang === 'ru' || api.lang === 'tg' ? 'Жҷ' : 'Ag').catch(() => {});
    }
  }
  api.inView(th.scene, build, { threshold: 0, margin: '160% 0px 160% 0px' });

  const onResize = () => { if (st.built && st.view >= 0) th.focus(focusFor(st.view)); };
  api.on(window, 'resize', onResize, { passive: true });

  return {
    // 0 the home offer · 1 the AI category · 2 the product page
    setStep(i) {
      st.step = i;
      if (!st.built) { build(); return; }
      clearTimers();
      show(i);
    },
    onClose() { clearTimers(); },
    destroy() { clearTimers(); },
  };
}
