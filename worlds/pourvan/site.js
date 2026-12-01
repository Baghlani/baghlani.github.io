// The Pourvan site, recreated in a stylised form (no real screenshots) in the live site's own theme and
// type: a board of current offers with reference numbers and a days-left counter (never a price), a
// working EN / RU / FA switch that is independent of the visitor's language and turns the layout
// right-to-left for Persian, an offer page with a quotation request, and the company's side: the
// request in the admin panel and AI translation with per-field review.
import { OFFERS, CATS, SITE_LANGS, RFQ_CODE, QUANTITIES, DESTS, BUYER_MAIL, dateIn, numIn, pluralIn, ICON } from './data.js';

const NAV = ['products', 'offers', 'how', 'logistics', 'about', 'contact'];
const HERO_X = { 1: '0%', 2: '25%', 3: '50%', 4: '75%', 5: '100%' };      // which part of the still each offer page shows

export function theatre(screen, api, th) {
  const { t } = api;
  const st = { lang: 'en', view: 'home', offer: 0, cat: 'all', qty: 1, dest: DESTS[0], sending: false, sent: false, touched: false, step: -1, tr: [0, 0, 0] };
  const s = (k, v) => t(`s.${st.lang}.${k}`, v);
  const A = (k, v) => t(`adm.${k}`, v);
  const rfq = RFQ_CODE;
  /** "16 days left" in the site's language, with the right plural form. */
  const left = (n) => s(`left.${pluralIn(n, st.lang)}`, { n: numIn(n, st.lang) });
  const hero = api.media('media/site-hero.webp');

  screen.innerHTML = `
    <div class="pv-site">
      <div class="pv-pub" lang="en" dir="ltr">
        <header class="pv-hd">
          <span class="pv-logo">${ICON.mark}<b>${t('brand')}</b></span>
          <div class="pv-nav" aria-hidden="true"></div>
          <div class="pv-ls" role="group" aria-label="${s('switch')}">
            <i class="pv-ls__thumb"></i>
            ${SITE_LANGS.map((l) => `<button type="button" data-l="${l}" lang="${l}" aria-pressed="${l === st.lang}">${l.toUpperCase()}</button>`).join('')}
          </div>
        </header>
        <div class="pv-views"></div>
      </div>
      <div class="pv-adm" lang="${api.lang}" dir="${api.rtl ? 'rtl' : 'ltr'}" aria-hidden="true" inert></div>
    </div>`;
  const root = screen.firstElementChild;
  const pub = root.querySelector('.pv-pub');
  const nav = root.querySelector('.pv-nav');
  const ls = root.querySelector('.pv-ls');
  const views = root.querySelector('.pv-views');
  const adm = root.querySelector('.pv-adm');
  const bar = th.device.querySelector('.w-device__bar span');

  // ---- Public site ------------------------------------------------------------------------------
  const rowHTML = (o, i) => `
    <li${st.cat !== 'all' && st.cat !== o.cat ? ' hidden' : ''}>
      <button type="button" class="pv-row" data-offer="${i}">
        <img src="${api.media(o.img)}" alt="" width="240" height="240" loading="lazy" decoding="async">
        <span class="pv-row__main"><b>${s(`o${o.n}.n`)}</b><small>${s(`o${o.n}.s`)} · ${s(`o${o.n}.d`)}</small></span>
        <span class="pv-row__meta"><span class="pv-code">${o.code}</span><span class="pv-row__valid">${left(o.days)}</span></span>
        <span class="pv-row__btn"><i>${s('quote')}</i><em>${s('quoteShort')}</em>${ICON.arrow}</span>
      </button>
    </li>`;
  const homeHTML = () => `
    <div class="pv-hero">
      <div class="pv-hero__txt"><h4>${s('hero.h')}</h4><p>${s('hero.p')}</p><div class="pv-hero__btns"><button type="button" class="pv-cta" data-act="rfq"><span>${s('quote')}</span>${ICON.arrow}</button><button type="button" class="pv-cta pv-cta--line" data-act="offers"><span>${s('hero.btn')}</span></button></div></div>
      <img class="pv-hero__img" src="${hero}" alt="" width="1000" height="398" loading="lazy" decoding="async">
    </div>
    <div class="pv-list">
      <div class="pv-list__hd"><h5>${s('list.title')}</h5>
        <div class="pv-filters" role="group">${CATS.map((c) => `<button type="button" data-cat="${c}" aria-pressed="${c === st.cat}">${s(`f.${c}`)}</button>`).join('')}</div>
      </div>
      <ol class="pv-rows">${OFFERS.map(rowHTML).join('')}</ol>
    </div>
    <div class="pv-foot" aria-hidden="true"><span class="pv-logo">${ICON.mark}<b>${t('brand')}</b></span><span class="pv-foot__nav">${NAV.map((k) => `<i>${s(`nav.${k}`)}</i>`).join('')}</span></div>`;
  const formHTML = () => `
    <div class="pv-form${st.sending ? ' is-sending' : ''}">
      <h5>${s('form.title')}</h5>
      <div class="pv-f"><span class="pv-f__l">${s('form.qty')}</span>
        <div class="pv-step">
          <button type="button" data-act="less" aria-label="${s('form.less')}"${st.qty === 0 ? ' disabled' : ''}>${ICON.minus}</button>
          <output>${numIn(QUANTITIES[st.qty], st.lang)} ${s('form.unit')}</output>
          <button type="button" data-act="more" aria-label="${s('form.more')}"${st.qty === QUANTITIES.length - 1 ? ' disabled' : ''}>${ICON.plus}</button>
        </div></div>
      <div class="pv-f"><span class="pv-f__l">${s('form.to')}</span>
        <div class="pv-chips">${DESTS.map((d) => `<button type="button" data-dest="${d}" aria-pressed="${d === st.dest}">${s(`c.${d}`)}</button>`).join('')}</div></div>
      <div class="pv-f pv-f--mail"><span class="pv-f__l">${s('form.mail')}</span><span class="pv-input" dir="ltr">${BUYER_MAIL}</span></div>
      <button type="button" class="pv-send" data-act="send"${st.sending ? ' disabled' : ''}><span>${s(st.sending ? 'form.sending' : 'form.send')}</span>${ICON.arrow}</button>
    </div>`;
  const doneHTML = () => `
    <div class="pv-done">
      <i class="pv-done__ok">${ICON.check}</i>
      <h5>${s('done.t')}</h5>
      <p>${s('done.b', { ref: `<span class="pv-code">${rfq}</span>` })}</p>
      <button type="button" class="pv-link" data-act="back">${s('done.back')}</button>
    </div>`;
  const offerHTML = () => {
    const o = OFFERS[st.offer];
    return `
      <button type="button" class="pv-back" data-act="back">${ICON.arrow}<span>${s('back')}</span></button>
      <div class="pv-od">
        <div class="pv-od__info">
          <div class="pv-od__img" style="background-image:url('${hero}');--px:${HERO_X[o.n]}"></div>
          <div class="pv-od__title"><span class="pv-code">${o.code}</span><h4>${s(`o${o.n}.n`)}</h4></div>
          <dl class="pv-od__spec">
            <div><dt>${s('d.pack')}</dt><dd>${s(`o${o.n}.s`)}</dd></div>
            <div><dt>${s('d.basis')}</dt><dd>${s(`o${o.n}.d`)}</dd></div>
            <div><dt>${s('d.price')}</dt><dd>${s('d.onreq')}</dd></div>
            <div><dt>${s('d.valid')}</dt><dd>${dateIn(o.days, st.lang, 'long')} <em class="pv-left">${left(o.days)}</em></dd></div>
          </dl>
        </div>
        <div class="pv-rfq">${st.sent ? doneHTML() : formHTML()}</div>
      </div>`;
  };
  const paint = () => {
    nav.innerHTML = NAV.map((k) => `<span${k === 'offers' ? ' class="is-on"' : ''}>${s(`nav.${k}`)}</span>`).join('');
    views.innerHTML = `<section class="pv-view pv-home${st.view === 'home' ? ' is-on' : ''}">${homeHTML()}</section><section class="pv-view pv-offer${st.view === 'offer' ? ' is-on' : ''}">${offerHTML()}</section>`;
  };
  const setBar = () => {
    if (!bar) return;
    bar.textContent = st.step === 3 ? t('url.admin') : t('url.site', { lang: st.lang }) + (st.view === 'offer' ? `/${OFFERS[st.offer].code.toLowerCase()}` : '');
  };
  const refocus = (sel) => { if (!sel) return; const n = root.querySelector(sel); if (n && document.activeElement === document.body) n.focus({ preventScroll: true }); };

  function setLang(l) {
    if (l === st.lang) return;
    st.lang = l;
    pub.lang = l; pub.dir = l === 'fa' ? 'rtl' : 'ltr';
    ls.style.setProperty('--i', SITE_LANGS.indexOf(l));
    ls.setAttribute('aria-label', s('switch'));
    ls.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === l)));
    paint(); setBar();
    if (!api.reduced) views.animate([{ opacity: 0, transform: 'translate3d(0, 8px, 0)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  }
  function show(view) {
    st.view = view;
    views.querySelector('.pv-home').classList.toggle('is-on', view === 'home');
    views.querySelector('.pv-offer').classList.toggle('is-on', view === 'offer');
    setBar();
  }
  function openOffer(i) {
    if (i !== st.offer || st.sent) { st.offer = i; st.sent = false; st.sending = false; }
    views.querySelector('.pv-offer').innerHTML = offerHTML();
    show('offer');
  }
  const paintRfq = (focusSel) => { const box = views.querySelector('.pv-rfq'); if (box) { box.innerHTML = st.sent ? doneHTML() : formHTML(); refocus(focusSel); } };
  function send() {
    if (st.sending || st.sent) return;
    st.sending = true; paintRfq('.pv-send');
    later(() => {
      st.sending = false; st.sent = true; paintRfq('.pv-link');
      const done = views.querySelector('.pv-done');
      if (done && !api.reduced) done.animate([{ opacity: 0, transform: 'translate3d(0, 10px, 0) scale(0.98)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    }, api.reduced ? 0 : 900);
  }
  function setCat(c) {
    st.cat = c;
    views.querySelectorAll('.pv-filters button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === c)));
    views.querySelectorAll('.pv-rows li').forEach((li, i) => { li.hidden = c !== 'all' && OFFERS[i].cat !== c; });
  }

  // ---- Admin side (in the visitor's language) ---------------------------------------------------
  const spL = SITE_LANGS.includes(api.lang) ? api.lang : 'en';   // the site has no Tajik: its data shows in English
  const sp = (k) => t(`s.${spL}.${k}`);
  const fieldHTML = (n) => {
    const v = st.tr[n - 1];                          // 0 waiting, 1 accepted, -1 rejected
    return `<li class="pv-trf${v === 1 ? ' is-acc' : v === -1 ? ' is-rej' : ''}" data-f="${n}">
      <span class="pv-trf__l">${A(`tr.f${n}`)}</span>
      <p class="pv-trf__src" lang="en" dir="ltr">${t(`tr.src${n}`)}</p>
      <p class="pv-trf__dst" lang="ru" dir="ltr">${t(`tr.dst${n}`)}</p>
      ${n === 1 ? `<p class="pv-trf__note">${A('tr.note')}</p>` : ''}
      <div class="pv-trf__act">${v === 0
        ? `<button type="button" class="pv-acc" data-decide="${n}" data-v="1">${ICON.check}<span>${A('accept')}</span></button><button type="button" class="pv-rej" data-decide="${n}" data-v="-1">${ICON.cross}<span>${A('reject')}</span></button>`
        : `<span class="pv-trf__state">${v === 1 ? ICON.check : ICON.cross}<span>${A(v === 1 ? 'accepted' : 'rejected')}</span></span><button type="button" class="pv-link" data-decide="${n}" data-v="0">${A('undo')}</button>`}</div>
    </li>`;
  };
  const admHTML = () => {
    const o = OFFERS[st.offer];
    return `
      <div class="pv-adm__side">
        <b class="pv-adm__brand">${ICON.mark}<span>${A('brand')}</span></b>
        <div class="pv-adm__nav"><span class="is-on">${A('nav1')}<i>${api.num(1)}</i></span><span>${A('nav2')}</span><span>${A('nav3')}</span><span>${A('nav4')}</span></div>
      </div>
      <div class="pv-adm__main">
        <section class="pv-card pv-req">
          <header><h5>${A('req.h')}</h5><span class="pv-badge">${A('req.new')}</span></header>
          <p class="pv-req__ref"><span class="pv-code">${rfq}</span><small>${A('req.time')}</small></p>
          <dl>
            <div><dt>${A('req.offer')}</dt><dd>${sp(`o${o.n}.n`)} <span class="pv-code pv-code--q">${o.code}</span></dd></div>
            <div><dt>${A('req.qty')}</dt><dd>${api.num(QUANTITIES[st.qty])} ${sp('form.unit')}</dd></div>
            <div><dt>${A('req.to')}</dt><dd>${sp(`c.${st.dest}`)}</dd></div>
            <div><dt>${A('req.lang')}</dt><dd>${t(`lang.${st.lang}`)}</dd></div>
            <div><dt>${A('req.contact')}</dt><dd dir="ltr">${BUYER_MAIL}</dd></div>
          </dl>
        </section>
        <section class="pv-card pv-tr">
          <header><h5>${A('tr.h')}</h5><small>${A('tr.dir')}</small></header>
          <ol>${[1, 2, 3].map(fieldHTML).join('')}</ol>
        </section>
      </div>`;
  };
  function decide(n, v) {
    st.tr[n - 1] = v;
    const li = adm.querySelector(`[data-f="${n}"]`);
    if (!li) return;
    li.outerHTML = fieldHTML(n);
    const fresh = adm.querySelector(`[data-f="${n}"]`);
    if (v !== 0 && !api.reduced) fresh.querySelector('.pv-trf__state').animate([{ opacity: 0, transform: 'translate3d(0, 6px, 0)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    refocus(`[data-f="${n}"] button`);
  }

  // ---- Interaction --------------------------------------------------------------------------------
  const timers = new Set();
  function later(fn, ms) { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; }
  const clearTimers = () => { for (const id of timers) clearTimeout(id); timers.clear(); if (st.sending) { st.sending = false; paintRfq(); } };

  api.on(root, 'click', (e) => {
    const b = e.target.closest('button');
    if (!b || !root.contains(b) || b.disabled) return;
    const d = b.dataset;
    if (d.l) { st.touched = true; root.classList.remove('is-hint'); setLang(d.l); }
    else if (d.offer != null) openOffer(+d.offer);
    else if (d.cat) setCat(d.cat);
    else if (d.dest) { st.dest = d.dest; paintRfq(`[data-dest="${d.dest}"]`); }
    else if (d.decide) decide(+d.decide, +d.v);
    else if (d.act === 'back') show('home');
    else if (d.act === 'less' || d.act === 'more') { st.qty = Math.max(0, Math.min(QUANTITIES.length - 1, st.qty + (d.act === 'more' ? 1 : -1))); paintRfq(`[data-act="${d.act}"]`); }
    else if (d.act === 'send') send();
    else if (d.act === 'rfq') openOffer(st.offer);
    else if (d.act === 'offers') {
      const list = views.querySelector('.pv-rows');
      if (list && !api.reduced) [...list.children].forEach((li, i) => li.animate([{ opacity: 0.25, transform: 'translate3d(0, 6px, 0)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: i * 55, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' }));
    }
  });

  // Fetch the Cyrillic and Persian faces of the site before the switch is first used.
  api.inView(th.scene, () => {
    if (!document.fonts || !document.fonts.load) return;
    document.fonts.load('700 16px "PV Geologica"', 'Жд').catch(() => {});
    document.fonts.load('400 16px "PV Yekan"', 'یک').catch(() => {});
    document.fonts.load('700 16px "PV Yekan"', 'یک').catch(() => {});
  }, { threshold: 0, margin: '120% 0px 120% 0px' });

  paint();
  return {
    // 0 the catalogue · 1 the language switch · 2 an offer and its quote request · 3 the admin side
    setStep(i, prev) {
      st.step = i;
      clearTimers();
      root.classList.toggle('is-admin', i === 3);
      root.classList.toggle('is-hint', i === 1 && !st.touched);
      root.classList.toggle('is-peek', i !== 1);
      adm.setAttribute('aria-hidden', String(i !== 3));
      adm.inert = i !== 3; pub.inert = i === 3;                 // only the visible side takes focus
      // On phones only part of the tall browser is in view: 0 shows the header (and the switch), 0.8 the
      // content from the catalogue down.
      if (i === 3) { adm.innerHTML = admHTML(); th.focus(0.8); setBar(); return; }
      if (i === 0) { if (st.view !== 'home' && prev > 0) show('home'); th.focus(0.8); }
      if (i === 1) {
        if (st.view !== 'home') show('home');
        th.focus(0);
        // Show the switch at work once; after that it is the visitor's.
        if (!st.touched && prev === 0) later(() => setLang(api.lang === 'fa' ? 'fa' : 'ru'), 950);
      }
      if (i === 2) { th.focus(0.8); if (st.view === 'home') later(() => openOffer(st.offer), prev >= 0 && prev < 2 ? 600 : 0); }
      setBar();
    },
    onClose() { clearTimers(); },
    destroy() { clearTimers(); },
  };
}
