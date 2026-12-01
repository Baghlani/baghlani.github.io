// Theatre: the live site recreated in HTML inside the phone, in the visitor's language (the original
// is Persian). Three screens, one per copy step:
//   wall   the book library: tap up to three books into "your gift", then register
//   done   the confirmation and the home page's live counters (places taken, 1,270 people, 91 titles)
//   staff  the fulfilment workspace: one parcel per address, its printable label, "mark as ready",
//          and the text message the family then receives
// Built from the captures of nazre-ghadir.ir (dark navy, teal; see world.css for the tokens). The
// covers are the real ones and stay inside this UI. Names, address and codes are invented.

const ORDER = ['wall', 'done', 'staff'];
// Phones show a window of the tall device; which part each screen needs (0 = top, 1 = bottom).
const FOCUS = { wall: 0.42, done: 0.1, staff: 0 };
const MAX = 3;
const NBOOKS = 9;

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${extra}>${d}</svg>`;
const ICON = {
  gift: svg('<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13"/><path d="M12 7c-1.4-3.2-5-3.4-5-1 0 1.2 2 1 5 1zm0 0c1.4-3.2 5-3.4 5-1 0 1.2-2 1-5 1z"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', ' stroke-width="2.6"'),
  users: svg('<circle cx="9" cy="8" r="3.4"/><path d="M2.8 19.5c.6-3.3 3-5 6.2-5s5.600 1.700 6.200 5M16 4.900a3.300 3.300 0 0 1 0 6.200M18.300 14.800c1.600.700 2.600 2.200 2.900 4.200"/>'),
  books: svg('<path d="M5 4v16M9 4v16M13 4v16M16.500 5l3.500 14.500"/>'),
  print: svg('<path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2M7 14h10v6H7z"/>'),
  send: svg('<path d="M3 7h11v9H3zM14 10h3.500l3 3v3H14M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>'),
  msg: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
  redo: svg('<path d="M4 12a8 8 0 1 0 2.600-5.900M4 4v4.500h4.500"/>'),
};

export function theatre(screen, api, th) {
  const { t } = api;
  const d = api.digits;
  const plural = new Intl.PluralRules(api.lang);
  const nBooks = (n) => { const k = `ui.books.${plural.select(n)}`; return t(api.has(k) ? k : 'ui.books.other', { n: api.num(n) }); };
  const state = { view: null, step: 0, picks: [], posted: false, printed: false, booted: false, demo: false };
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };

  screen.innerHTML = `<div class="gh-app" role="group" aria-label="${t('ui.a.demo')}" style="--covers:url('${api.media('media/covers.webp')}')"></div>`;
  const app = screen.firstElementChild;
  const views = {};
  /** The books a parcel holds: the visitor's own choice, or the first three when nothing was chosen. */
  const chosen = () => (state.picks.length ? state.picks : [1, 2, 3]);
  const cover = (i, cls = '') => `<span class="gh-cv ${cls}" style="--cx:${(i - 1) % 3};--cy:${Math.floor((i - 1) / 3)}"></span>`;
  const sb = () => `<div class="gh-sb"><span>${d('9:41')}</span><span class="gh-sb__r"><i></i><i></i><i></i></span></div>`;
  const bar = (right) => `<header class="gh-bar"><span class="gh-logo">${ICON.gift}</span><b>${t('ui.brand')}</b><span class="gh-bar__r">${right}</span></header>`;

  // ---- Screens ------------------------------------------------------------------------------------
  const make = {
    wall: () => `${sb()}${bar(`<span>${t('ui.nav.gallery')}</span><span>${t('ui.nav.login')}</span>`)}
      <div class="gh-wall">
        <div class="gh-wall__hd"><h4>${t('ui.wall.title')}</h4><span class="gh-pill">${t('ui.wall.count')}</span></div>
        <div class="gh-tray">
          <div class="gh-tray__slots" data-slots></div>
          <div class="gh-tray__tx"><b data-count></b><span data-hint></span></div>
          <button type="button" class="gh-cta" data-act="register" disabled>${t('ui.tray.cta')}</button>
        </div>
        <div class="gh-chips" aria-hidden="true"><span class="is-on">${t('ui.f.all')}</span><span>${t('ui.f.a1')}</span><span>${t('ui.f.a2')}</span><span>${t('ui.f.a3')}</span><span>${t('ui.f.a4')}</span></div>
        <div class="gh-grid">
          ${Array.from({ length: NBOOKS }, (_, k) => k + 1).map((i) => `<button type="button" class="gh-book" data-act="pick" data-b="${i}" aria-pressed="false" aria-label="${t('ui.a.pick', { t: t(`ui.b${i}.t`) })}">
            ${cover(i)}<i class="gh-book__ck">${ICON.check}</i>
            <span class="gh-book__t">${t(`ui.b${i}.t`)}</span><span class="gh-book__a">${t(`ui.b${i}.a`)}</span>
          </button>`).join('')}
        </div>
      </div>`,

    done: () => `${sb()}${bar(`<span>${t('ui.nav.books')}</span>`)}
      <div class="gh-done">
        <section class="gh-ok">
          <span class="gh-ok__ic">${ICON.check}</span>
          <div><h4>${t('ui.ok.title')}</h4><p>${t('ui.ok.sub')}</p></div>
          <div class="gh-ok__books" data-reserved></div>
        </section>
        <section class="gh-stats">
          <div class="gh-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" class="gh-ring__bg"/><circle cx="60" cy="60" r="50" class="gh-ring__fg"/></svg><b dir="ltr"><span data-n="99">${api.num(99)}</span>%</b></div>
          <div class="gh-stats__tx"><b>${t('ui.stats.title')}</b><span>${t('ui.stats.of')}</span></div>
          <div class="gh-stat"><i class="gh-stat__ic gh-stat__ic--a">${ICON.users}</i><b data-n="1270">${api.num(1270)}</b><span>${t('ui.stats.people')}</span></div>
          <div class="gh-stat"><i class="gh-stat__ic gh-stat__ic--b">${ICON.books}</i><b data-n="91">${api.num(91)}</b><span>${t('ui.stats.titles')}</span></div>
        </section>
        <section class="gh-next">
          <b>${t('ui.next.title')}</b>
          <ol><li class="is-done"><i>${ICON.check}</i>${t('ui.next.1')}</li><li><i></i>${t('ui.next.2')}</li><li><i></i>${t('ui.next.3')}</li></ol>
        </section>
        <section class="gh-mine"><b>${t('ui.mine.title')}</b><div class="gh-mine__list" data-mine></div></section>
      </div>`,

    staff: () => `${sb()}
      <header class="gh-bar gh-bar--staff"><span class="gh-logo">${ICON.gift}</span><b>${t('ui.staff.title')}</b><span class="gh-badge">${t('ui.staff.badge')}</span></header>
      <div class="gh-staff">
        <section class="gh-parcel">
          <div class="gh-parcel__hd"><b>${t('ui.staff.parcel', { code: '<span class="gh-lat">P-0412</span>' })}</b><span class="gh-state" data-state></span></div>
          <div class="gh-label">
            <div class="gh-label__from">${ICON.gift}<span>${t('ui.label.from')}</span><em class="gh-lat">P-0412</em></div>
            <div class="gh-label__to"><small>${t('ui.label.to')}</small><b>${t('ui.label.name')}</b><span>${t('ui.label.addr')}</span></div>
            <div class="gh-label__row"><div><small>${t('ui.label.zip')}</small><b class="gh-lat">81746-13359</b></div><div><small>${t('ui.label.items')}</small><b data-items></b></div><i class="gh-barcode"></i></div>
          </div>
          <p class="gh-rule">${t('ui.staff.rule')}</p>
          <div class="gh-acts">
            <button type="button" class="gh-ghost" data-act="print">${ICON.print}<span data-print>${t('ui.staff.print')}</span></button>
            <button type="button" class="gh-cta" data-act="post">${ICON.send}<span data-post>${t('ui.staff.post')}</span></button>
          </div>
        </section>
        <section class="gh-queue">
          <b>${t('ui.q.title')}</b>
          <div class="gh-q"><span class="gh-lat">P-0509</span><span>${t('ui.q.r1')}</span><i>${ICON.check}</i></div>
          <div class="gh-q"><span class="gh-lat">P-0606</span><span>${t('ui.q.r2')}</span><i>${ICON.check}</i></div>
          ${['P-0318', 'P-0274', 'P-0151', 'P-0096'].map((code, k) => `<div class="gh-q"><span class="gh-lat">${code}</span><span>${t(`ui.q.r${k + 3}`)}</span><i>${ICON.check}</i></div>`).join('')}
        </section>
      </div>
      <div class="gh-sms" role="status" aria-live="polite">
        <span class="gh-sms__ic">${ICON.msg}</span>
        <div><small><b>${t('ui.sms.app')}</b><span>${t('ui.sms.now')}</span></small><b>${t('ui.sms.from')}</b><p data-sms></p></div>
      </div>`,
  };

  function ensure(name) {
    if (views[name]) return views[name];
    const el = document.createElement('section');
    el.className = `gh-view gh-view--${name}`;
    el.dataset.view = name;
    el.innerHTML = make[name]();
    app.appendChild(el);
    views[name] = el;
    if (name === 'wall') paintWall();
    if (name === 'done') paintDone();
    if (name === 'staff') paintStaff();
    return el;
  }

  // ---- Painting state into the screens ------------------------------------------------------------------
  function paintWall() {
    const v = views.wall;
    if (!v) return;
    const full = state.picks.length >= MAX;
    v.querySelectorAll('.gh-book').forEach((b) => {
      const i = +b.dataset.b, on = state.picks.includes(i);
      b.classList.toggle('is-on', on);
      b.classList.toggle('is-off', full && !on);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', t(on ? 'ui.a.unpick' : 'ui.a.pick', { t: t(`ui.b${i}.t`) }));
    });
    v.querySelector('[data-slots]').innerHTML = Array.from({ length: MAX }, (_, k) => (state.picks[k] ? cover(state.picks[k], 'gh-cv--s') : '<span class="gh-cv gh-cv--s gh-cv--none"></span>')).join('');
    v.querySelector('[data-count]').textContent = state.picks.length ? nBooks(state.picks.length) : t('ui.tray.title');
    v.querySelector('[data-hint]').textContent = t(state.picks.length ? (full ? 'ui.tray.full' : 'ui.tray.more') : 'ui.tray.empty');
    v.querySelector('[data-act="register"]').disabled = !state.picks.length;
  }
  function paintDone() {
    const v = views.done;
    if (!v) return;
    const list = chosen();
    v.querySelector('[data-reserved]').innerHTML = `${list.map((i) => cover(i, 'gh-cv--s')).join('')}<span>${t('ui.ok.books', { books: nBooks(list.length) })}</span>`;
    v.querySelector('[data-mine]').innerHTML = list.map((i) => `<div class="gh-mine__row">${cover(i, 'gh-cv--s')}<span><b>${t(`ui.b${i}.t`)}</b><small>${t(`ui.b${i}.a`)}</small></span><em>${t('ui.mine.ok')}</em></div>`).join('');
  }
  function paintStaff() {
    const v = views.staff;
    if (!v) return;
    const n = chosen().length, posted = state.posted;
    v.classList.toggle('is-posted', posted);
    v.querySelector('[data-items]').textContent = nBooks(n);
    v.querySelector('[data-sms]').textContent = t('ui.sms.text', { books: nBooks(n) });
    v.querySelector('[data-state]').innerHTML = posted ? `${ICON.check}${t('ui.staff.done')}` : t('ui.staff.ready');
    v.querySelector('[data-print]').textContent = t(state.printed ? 'ui.staff.printed' : 'ui.staff.print');
    v.querySelector('[data-act="print"]').classList.toggle('is-done', state.printed);
    v.querySelector('[data-post]').textContent = t(posted ? 'ui.staff.again' : 'ui.staff.post');
    v.querySelector('[data-act="post"]').classList.toggle('is-again', posted);
  }

  // ---- Navigation ---------------------------------------------------------------------------------------
  function show(name) {
    if (state.view === name) return;
    const next = ensure(name);
    const prev = state.view ? views[state.view] : null;
    const fwd = ORDER.indexOf(name) > ORDER.indexOf(state.view);
    if (prev) prev.classList.remove('is-on');
    next.classList.add('is-on');
    if (prev && !api.reduced && next.animate) {
      const from = `translate3d(${(fwd ? 8 : -8) * (api.rtl ? -1 : 1)}%, 0, 0)`;
      next.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }], { duration: 480, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    }
    state.view = name;
    th.focus(FOCUS[name]);
    if (name === 'done') {
      paintDone();
      // the live counters run up once, as they do on the home page
      if (!api.reduced && !next.dataset.counted) {
        next.dataset.counted = '1';
        next.querySelectorAll('[data-n]').forEach((n, k) => api.count(n, +n.dataset.n, { duration: 1100, delay: 180 + k * 120 }));
      }
    }
    if (name === 'staff') {
      paintStaff();
      // Show once what marking a parcel ready does; after that it is the visitor's turn.
      if (!state.demo && !state.posted && !api.reduced) {
        state.demo = true;
        later(() => { if (state.view === 'staff' && !state.posted) post(true); }, 2600);
      }
    }
  }

  function pick(i) {
    const at = state.picks.indexOf(i);
    if (at >= 0) state.picks.splice(at, 1);
    else if (state.picks.length < MAX) state.picks.push(i);
    else return;
    paintWall();
    paintDone();
    paintStaff();
  }
  function post(on) {
    state.posted = on;
    if (on) state.printed = true;
    paintStaff();
  }

  api.on(app, 'click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !app.contains(b) || b.disabled) return;
    const act = b.dataset.act;
    if (act === 'pick') pick(+b.dataset.b);
    else if (act === 'register') show('done');
    else if (act === 'print') { state.printed = true; paintStaff(); }
    else if (act === 'post') { state.demo = true; post(!state.posted); }
  });

  // Nothing is built while the world opens: the first screen appears when the theatre is two viewports
  // away, and the others follow one per frame.
  api.inView(th.scene, async () => {
    state.booted = true;
    show(ORDER[state.step]);
    for (const name of ORDER) { if (!views[name]) { await api.nextFrame(); await api.nextFrame(); ensure(name); } }
  }, { margin: '200% 0px 200% 0px', threshold: 0 });

  return {
    setStep(i) {
      state.step = i;
      if (!state.booted) return;
      show(ORDER[i]);
    },
    destroy() { for (const id of timers) clearTimeout(id); timers.clear(); },
  };
}
