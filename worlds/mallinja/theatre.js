// The recreated product in a phone: home ("What do you need?"), a need typed and understood, a
// business page. Rebuilt from the live captures with the product's own tokens (night theme), then
// re-languaged. The three needs, their businesses, prices and hours are invented demo data.
import { mascot, pinMark, glyph, scene, ICON, DOOR } from './art.js';

// Opening hours are [open, close] for Saturday..Wednesday, with a short Thursday and a closed Friday.
const NEEDS = [
  { prop: 'clinic', chips: ['cat', 'open', 'near'], count: 12, a: { m: 600, until: 21, week: [8, 21], thu: [8, 14], offers: [['visit', 250000], ['lab', 480000], ['shot', 620000]] }, b: { m: 1400, until: 23, prop: 'visit' } },
  { prop: 'tailor', chips: ['cat', 'near'], count: 7, a: { m: 350, until: 20, week: [9, 20], thu: [9, 13], offers: [['hem', 120000], ['zip', 150000], ['suit', 680000]] }, b: { m: 900, until: 19, prop: 'suit' } },
  { prop: 'web', chips: ['cat', 'online'], count: 9, a: { m: 0, until: 18, week: [9, 18], thu: [9, 13], offers: [['shop', 28000000], ['logo', 4500000], ['support', 1800000]] }, b: { m: 0, until: 17, prop: 'logo' } },
];
const TODAY = 2;        // Monday, in a week that starts on Saturday
const NOW = 9.68;       // 9:41, the time in the status bar
const VIEWS = ['home', 'search', 'biz'];

export function theatre(screen, api, th) {
  const { t, num } = api;
  const time = (h) => t('ui.t', { h: num(h) });
  const dist = (m) => (m < 1000 ? t('ui.m', { n: num(m) }) : t('ui.km', { n: num(m / 1000, { maximumFractionDigits: 1 }) }));
  const days = t('ui.days').split('|'), daysLong = t('ui.daysLong').split('|');
  const hoursOf = (n, d) => (d === 6 ? null : d === 5 ? n.a.thu : n.a.week);
  const sub = (n, who) => `${t(`need.${n.i}.cat`)} · ${who.m ? t('ui.away', { d: dist(who.m) }) : t('ui.online')}`;
  NEEDS.forEach((n, i) => { n.i = i + 1; });

  screen.innerHTML = `<div class="mj-app mj-app--${api.lang}"></div>`;
  const app = screen.firstElementChild;
  let started = false, ready = false, open = false, step = -1, view = 'home', need = -1, job = 0, saved = false;
  let el = {};

  // ---- Markup ----
  const shell = () => `
    <div class="mj-status" aria-hidden="true"><b>${t('ui.time')}</b>${ICON.status}</div>
    <div class="mj-views"></div>`;
  const tile = (key, prop, cls, to) => `<${to != null ? `button type="button" data-need="${to}"` : 'div'} class="mj-nt ${cls}">${scene(prop, 'mj-nt__art')}<b>${t(`ui.need.${key}`)}</b></${to != null ? 'button' : 'div'}>`;
  const home = () => `<section class="mj-view mj-home is-on" data-view="home">
      <div class="mj-hero">
        <div class="mj-hdr"><span class="mj-brand"><svg viewBox="14 4 72 78" aria-hidden="true"><path fill="currentColor" d="${DOOR}"/></svg><b>${t('ui.brand')}</b></span><span class="mj-ibtn" aria-hidden="true">${ICON.sun}</span></div>
        <button type="button" class="mj-hero__char" data-go="search" aria-label="${t('ui.ask')}">${mascot()}</button>
        <p class="mj-hello">${t('ui.hello')}</p>
        <p class="mj-q">${t('ui.ask')}</p>
        <button type="button" class="mj-askf" data-go="search"><span>${t('ui.field')}</span><i aria-hidden="true">${ICON.mic}</i></button>
      </div>
      <div class="mj-sec"><b>${t('ui.ask')}</b><span>${t('ui.all')}${ICON.chev}</span></div>
      <div class="mj-needs">
        ${tile('courses', 'courses', 'mj-nt--big', null)}
        <div class="mj-needs__col">${tile('web', 'web', 'mj-nt--tall', 2)}${tile('clinic', 'clinic', '', 0)}</div>
        <div class="mj-needs__col">${tile('store', 'store', '', null)}${tile('clothes', 'clothes', 'mj-nt--tall', null)}</div>
      </div>
    </section>`;
  const search = () => `<section class="mj-view mj-search" data-view="search">
      <div class="mj-sbar">
        <button type="button" class="mj-key" data-go="home" aria-label="${t('ui.back')}">${ICON.back}</button>
        <div class="mj-pill"><i class="mj-pill__cat" aria-hidden="true"></i><span class="mj-pill__q"><b></b><i></i><em>${t('ui.field')}</em></span><button type="button" class="mj-pill__x" aria-label="${t('ui.clear')}">${ICON.x}</button></div>
      </div>
      <div class="mj-try">${NEEDS.map((n) => `<button type="button" data-try="${n.i - 1}">${t(`need.${n.i}.q`)}</button>`).join('')}</div>
      <div class="mj-got">
        <p class="mj-got__head"><span>${t('ui.understood')}</span><em></em></p>
        <div class="mj-got__chips"></div>
      </div>
      <div class="mj-list"></div>
      <nav class="mj-nav" aria-hidden="true">
        <div class="mj-nav__bar"><span class="is-on">${ICON.home}<b>${t('ui.tab.home')}</b></span><span>${ICON.map}<b>${t('ui.tab.map')}</b></span><i></i><span>${ICON.save}<b>${t('ui.tab.saved')}</b></span><span>${ICON.user}<b>${t('ui.tab.me')}</b></span></div>
        <span class="mj-nav__key">${pinMark()}</span>
      </nav>
    </section>`;
  const biz = () => '<section class="mj-view mj-biz" data-view="biz"><div class="mj-biz__in"></div></section>';

  const chip = (kind, n) => {
    if (kind === 'cat') return `<span class="mj-chip">${glyph(n.prop)}${t(`need.${n.i}.cat`)}</span>`;
    if (kind === 'open') return `<span class="mj-chip mj-chip--open"><i></i>${t('ui.openNow')}</span>`;
    if (kind === 'near') return `<span class="mj-chip">${ICON.near}${t('ui.nearYou')}</span>`;
    return `<span class="mj-chip">${ICON.globe}${t('ui.online')}</span>`;
  };
  const results = (n) => `
    <article class="mj-bc">
      <div class="mj-bc__head">
        <span class="mj-bc__media">${glyph(n.prop)}</span>
        <b class="mj-bc__name">${t(`need.${n.i}.a`)}</b>
        <span class="mj-bc__sub">${sub(n, n.a)}</span>
        <span class="mj-bc__save" aria-hidden="true">${ICON.save}</span>
      </div>
      <div class="mj-bc__facts"><span class="mj-open"><i></i>${t('ui.openUntil', { t: time(n.a.until) })}</span><span class="mj-bc__call" aria-hidden="true">${ICON.phone}</span></div>
      <div class="mj-bc__strip">${n.a.offers.map(([p], k) => `<span class="mj-bc__tile"><i>${glyph(p)}</i><em>${t(`need.${n.i}.o${k + 1}`)}</em></span>`).join('')}</div>
      <button type="button" class="mj-bc__go" data-go="biz"><span>${t('ui.view')}</span><i aria-hidden="true">${ICON.arrow}</i></button>
    </article>
    <article class="mj-bc mj-bc--b">
      <div class="mj-bc__head">
        <span class="mj-bc__media">${glyph(n.b.prop)}</span>
        <b class="mj-bc__name">${t(`need.${n.i}.b`)}</b>
        <span class="mj-bc__sub">${sub(n, n.b)}</span>
        <span class="mj-bc__save" aria-hidden="true">${ICON.save}</span>
      </div>
      <div class="mj-bc__facts"><span class="mj-open"><i></i>${t('ui.openUntil', { t: time(n.b.until) })}</span><span class="mj-bc__call" aria-hidden="true">${ICON.phone}</span></div>
    </article>`;
  const page = (n) => {
    const [a, b] = n.a.week;
    return `
      <header class="mj-bh">
        <div class="mj-bh__keys"><button type="button" class="mj-key mj-key--glass" data-go="search" aria-label="${t('ui.back')}">${ICON.back}</button><span class="mj-key mj-key--glass" aria-hidden="true">${ICON.share}</span></div>
        <h4>${t(`need.${n.i}.a`)}</h4>
        <div class="mj-bh__row"><p>${sub(n, n.a)} · <span class="mj-star">★ —</span></p><p class="mj-bh__st"><b class="mj-open"><i></i>${t('ui.isOpen')}</b><em>${t('ui.closesAt', { t: time(n.a.until) })}</em></p></div>
      </header>
      <div class="mj-band" aria-hidden="true">${glyph(n.a.offers[0][0], 'mj-band__p1')}${glyph(n.a.offers[1][0], 'mj-band__p2')}${glyph(n.a.offers[2][0], 'mj-band__p3')}${scene(n.prop, 'mj-band__art')}</div>
      <div class="mj-act">
        <span class="mj-act__call">${ICON.phone}${t('ui.call')}</span>
        <span>${ICON.route}${t('ui.route')}</span>
        <button type="button" class="mj-act__save" aria-pressed="${saved}">${ICON.save}<b>${t(saved ? 'ui.saved' : 'ui.save')}</b></button>
      </div>
      <h5 class="mj-h">${t('ui.offers')}</h5>
      <ul class="mj-prods">${n.a.offers.map(([p, price], k) => `<li><i>${glyph(p)}</i><b>${t(`need.${n.i}.o${k + 1}`)}</b><span><b>${num(price)}</b><em>${t('ui.toman')}</em></span></li>`).join('')}</ul>
      <section class="mj-hours">
        <div class="mj-hours__head"><b>${t('ui.today', { a: time(a), b: time(b) })}</b><span class="mj-pilltag"><i></i>${t('ui.isOpen')}</span></div>
        <div class="mj-track" style="--a:${a};--b:${b};--now:${NOW}"><i class="mj-track__span"></i><i class="mj-track__now"><em>${t('ui.now')}</em></i></div>
        <p class="mj-ticks" aria-hidden="true">${[0, 6, 12, 18, 24].map((h) => `<span>${num(h)}</span>`).join('')}</p>
        <div class="mj-days">${days.map((d, i) => `<button type="button" data-day="${i}" class="${i === TODAY ? 'is-today is-on' : ''}${i === 6 ? ' is-closed' : ''}" aria-label="${daysLong[i]}">${d}</button>`).join('')}</div>
      </section>`;
  };

  // ---- Build: only when the theatre is near, and spread over a few frames ----
  async function build() {
    if (started) return;
    started = true;
    app.innerHTML = shell();
    const views = app.querySelector('.mj-views');
    for (const part of [home, search, biz]) {
      await api.nextFrame();
      if (!app.isConnected) return;
      views.insertAdjacentHTML('beforeend', part());
    }
    await api.nextFrame();
    el = {
      views: Object.fromEntries(VIEWS.map((v) => [v, app.querySelector(`[data-view="${v}"]`)])),
      search: app.querySelector('.mj-search'), q: app.querySelector('.mj-pill__q b'), cat: app.querySelector('.mj-pill__cat'),
      tries: [...app.querySelectorAll('[data-try]')], chips: app.querySelector('.mj-got__chips'), count: app.querySelector('.mj-got__head em'),
      list: app.querySelector('.mj-list'), page: app.querySelector('.mj-biz__in'),
    };
    api.on(app, 'click', onClick);
    ready = true;
    if (step >= 0) apply(step);
  }

  /** Run fn after ms unless the scene has moved on in the meantime. */
  const later = (ms, fn) => {
    const mine = job;
    if (api.reduced) { fn(); return; }
    api.tween({ duration: ms, onComplete: () => { if (mine === job && open) fn(); } });
  };
  const focus = (f) => th.focus(api.isMobile ? f : 0);

  function show(next) {
    view = next;
    for (const v of VIEWS) el.views[v].classList.toggle('is-on', v === next);
  }
  function setQuery(q) {
    el.q.textContent = q;
    el.search.classList.toggle('has-q', q.length > 0);
  }
  function clear() {
    job++;
    need = -1;
    setQuery('');
    el.search.classList.remove('is-got', 'has-results');
    el.tries.forEach((b) => b.classList.remove('is-on'));
    el.cat.innerHTML = '';
    focus(0);
  }
  /** A need is said: it is typed, understood as chips, and answered. */
  function say(i) {
    const n = NEEDS[i], text = t(`need.${n.i}.q`);
    const mine = ++job;
    need = i;
    saved = false;
    el.tries.forEach((b, k) => b.classList.toggle('is-on', k === i));
    el.search.classList.remove('is-got', 'has-results');
    el.cat.innerHTML = '';
    setQuery('');
    focus(0);
    const done = () => {
      if (mine !== job) return;
      setQuery(text);
      el.cat.innerHTML = glyph(n.prop);
      el.chips.innerHTML = n.chips.map((c) => chip(c, n)).join('');
      el.count.textContent = t('ui.results', { n: num(n.count) });
      el.list.innerHTML = results(n);
      el.search.classList.add('is-got');
      later(api.reduced ? 0 : 520, () => { el.search.classList.add('has-results'); later(900, () => focus(0.22)); });
    };
    if (api.reduced) { done(); return; }
    api.tween({ duration: 46 * text.length + 100, ease: (x) => x, onUpdate: (k) => { if (mine === job) setQuery(text.slice(0, Math.round(k * text.length))); }, onComplete: () => { if (open) later(160, done); else done(); } });
  }
  function openSearch(i) {
    job++;
    show('search');
    if (i != null) later(380, () => say(i));
    else if (need < 0) later(700, () => say(0));
    else focus(el.search.classList.contains('has-results') ? 0.22 : 0);
  }
  function openBiz() {
    job++;
    const n = NEEDS[need < 0 ? 0 : need];
    if (need < 0) need = 0;
    el.page.innerHTML = page(n);
    show('biz');
    focus(0);
    // On a phone the device shows its top first (name, status, actions), then glides to prices and hours.
    later(1900, () => focus(0.94));
  }
  function pickDay(d) {
    const n = NEEDS[need < 0 ? 0 : need], h = hoursOf(n, d);
    const head = el.page.querySelector('.mj-hours__head b'), track = el.page.querySelector('.mj-track');
    el.page.querySelectorAll('[data-day]').forEach((b, i) => b.classList.toggle('is-on', i === d));
    head.textContent = d === TODAY ? t('ui.today', { a: time(h[0]), b: time(h[1]) }) : h ? t('ui.dayHours', { d: daysLong[d], a: time(h[0]), b: time(h[1]) }) : t('ui.dayClosed', { d: daysLong[d] });
    track.classList.toggle('is-other', d !== TODAY);
    track.classList.toggle('is-shut', !h);
    if (h) { track.style.setProperty('--a', h[0]); track.style.setProperty('--b', h[1]); }
    el.page.querySelector('.mj-pilltag').classList.toggle('is-off', d !== TODAY);
  }
  function onClick(e) {
    const tr = e.target.closest('[data-try]');
    if (tr) { say(+tr.dataset.try); return; }
    if (e.target.closest('.mj-pill__x')) { clear(); return; }
    const nd = e.target.closest('.mj-nt[data-need]');
    if (nd) { openSearch(+nd.dataset.need); return; }
    const day = e.target.closest('[data-day]');
    if (day) { pickDay(+day.dataset.day); return; }
    const sv = e.target.closest('.mj-act__save');
    if (sv) {
      saved = !saved;
      sv.setAttribute('aria-pressed', saved);
      sv.querySelector('b').textContent = t(saved ? 'ui.saved' : 'ui.save');
      return;
    }
    const go = e.target.closest('[data-go]');
    if (!go) return;
    if (go.dataset.go === 'search') openSearch();
    else if (go.dataset.go === 'biz') openBiz();
    else { job++; show('home'); focus(0); }
  }
  function apply(i) {
    if (i === 0) { job++; show('home'); focus(0); }
    else if (i === 1) openSearch();
    else openBiz();
  }

  api.inView(th.scene, build, { margin: '160% 0px 160% 0px', threshold: 0 });
  // The blinking caret and the character's blink only run while the phone is on screen.
  api.inView(th.scene, (on) => app.classList.toggle('is-live', on), { once: false, threshold: 0 });

  return {
    setStep(i) { step = i; if (ready) apply(i); },
    onOpen() { open = true; },
    onClose() { open = false; job++; },
    destroy() { open = false; job++; },
  };
}
