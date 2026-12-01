// Theatre: both Pfandbox apps recreated in HTML inside the phone, in the visitor's language.
// Customer app: home -> request a pickup (count, confirm, booked) -> track -> wallet.
// Driver app: the day's tour (stops in route order on a map) -> scan the sacks at the door.
// The screens are built from the apps' own design specs; see world.css for the tokens.
import { ic, moneyFor } from './icons.js';

const ORDER = ['home', 'count', 'confirm', 'done', 'dash', 'driver', 'track', 'wallet'];
const STEP_VIEW = ['home', 'count', 'dash', 'track', 'wallet'];
const DRIVER = new Set(['dash', 'driver']); // the driver app has no dark pair here
// The nine tracked statuses of a pickup, from the booking to the payout; the sixth is the current one.
const TRACK = ['r1', 's2', 'r2', 'r3', 's5', 'r4', 's7', 's8', 'r5'];
const TRACK_NOW = 5;
const BAL0 = 304.05, CREDIT = 8.4, GIFT = 10; // wallet before this pickup's credit, the credit, one donation
// Phones show a window of the tall device; which part each screen needs (0 = top, 1 = bottom).
const FOCUS = { home: 0, count: 0, confirm: 0, done: 0, dash: 0, driver: 0.52, track: 0.12, wallet: 0 };
const PAN = { home: [0, 0.66], dash: [0, 0.7], track: [0.12, 1] }; // screens that pan while their step scrolls past
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const round2 = (v) => Math.round(v * 100) / 100;

// A stylised street map for the driver's route card (the real app draws map tiles). Stop 2 is the new pickup.
const MAP = `<svg class="pf-map__svg" viewBox="0 0 350 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <path class="pf-map__park" d="M228 6c26-6 52 4 58 26 5 20-12 32-34 30-24-2-48-12-46-32 1-12 9-21 22-24Z"/>
  <path class="pf-map__park" d="M30 118c14-12 40-12 52 2 10 12 2 30-18 32-22 2-48-18-34-34Z"/>
  <path class="pf-map__river" d="M-10 44c40-8 70 6 104 2 40-5 58-30 98-30 44 0 64 30 104 36 30 4 48-6 66-14"/>
  <path class="pf-map__st" d="M-10 96h370M-10 134c80 6 150-4 220-18s110-6 150 2M40-10c6 60-2 120 14 180M128-10c-4 70 10 120 2 180M210-10c10 60 2 110 18 180M300-10c-6 80 8 120 0 180"/>
  <path class="pf-map__st pf-map__st--minor" d="M-10 70c60 4 110-4 170 2s130 10 200 0M84-10l10 180M170-10l-6 180M258-10l6 180"/>
  <path class="pf-map__route" d="M44 122C90 98 112 76 150 82"/>
  <path class="pf-map__route pf-map__route--old" d="M150 82C184 88 214 106 250 94"/>
  <path class="pf-map__route pf-map__route--new" d="M150 82C158 66 176 50 204 46S240 76 250 94"/>
  <path class="pf-map__route" d="M250 94C280 84 300 54 322 28"/>
</svg>`;
const PINS = [['done', 12.6, 81.3], ['new', 58.3, 30.7], ['box', 71.4, 62.7], ['', 92, 18.7]];
// A fixed, plausible barcode for the label in the viewfinder.
const BARS = (() => {
  const w = [2, 1, 1, 3, 1, 2, 2, 1, 1, 1, 3, 2, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 1, 2, 1, 1, 2, 2, 1, 3, 1, 2, 1, 1, 2, 1];
  let x = 4, out = '';
  w.forEach((v, i) => { if (i % 2 === 0) out += `<rect x="${x.toFixed(1)}" y="2" width="${(v * 1.35).toFixed(2)}" height="30"/>`; x += v * 1.35 + 0.6; });
  return `<svg viewBox="0 0 120 34" aria-hidden="true">${out}</svg>`;
})();

export function theatre(screen, apiIn, th) {
  // The app's own interface is German (Austrian product): on fa and ru it stays German, left-to-right, Latin digits.
  const uiLang = typeof apiIn.lang === 'function' ? apiIn.lang() : apiIn.lang;
  const de = uiLang !== 'en';
  const api = de ? { ...apiIn, lang: 'de', rtl: false, digits: (s) => String(s) } : { ...apiIn, lang: 'en', rtl: false };
  const { t } = api;
  const d = api.digits;
  const money = moneyFor(api);
  const plural = new Intl.PluralRules(api.lang);
  const word = (n) => { const k = `ui.sack.${plural.select(n)}`; return api.has(k) ? t(k) : t('ui.sack.other'); };
  const state = { view: null, n: 8, k: 0, dark: false, step: 0, demo: false, toured: false, wal: { bal: BAL0, credited: false, donated: false, paid: false } };
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };

  screen.innerHTML = `<div class="pf-app pf-ui"${de ? ' dir="ltr" lang="de"' : ''} role="group" aria-label="${t('ui.a.demo')}"></div>`;
  const app = screen.firstElementChild;
  const views = {};

  // ---- Pieces shared by several screens -----------------------------------------------------------
  const sb = () => `<div class="pf-sb"><span class="pf-num">${d('9:41')}</span><span>${ic('antenna-bars-5')}${ic('wifi')}${ic('battery-3')}</span></div>`;
  const TABS = [['home', 'home-2', 'ui.tab.home'], ['track', 'truck-loading', 'ui.tab.ship'], [null, 'box-multiple'], ['wallet', 'wallet', 'ui.tab.wallet'], [null, 'user']];
  const tabs = (on) => `<nav class="pf-tabs">${TABS.map(([id, icon, key]) => (id
    ? `<button type="button" class="pf-tab${id === on ? ' is-on' : ''}" data-act="go" data-to="${id}" aria-label="${t(key)}"${id === on ? ' aria-current="page"' : ''}>${ic(icon)}${id === on ? `<span>${t(key)}</span>` : ''}</button>`
    : `<span class="pf-tab">${ic(icon)}</span>`)).join('')}</nav>`;
  const eur = (n) => { const p = money.parts(n); return `<i>€</i>${p.int}<span>${p.cents}</span>`; };
  const code = (i) => `BAG-00342-${String(i).padStart(2, '0')}`;
  const sacksOf = (n) => ({ n: d(String(n)), sacks: word(n) });
  const tx = (kind, icon, title, meta, amount, extra = '', cls = '') => `<div class="pf-tx__r${cls}"><span class="pf-tx__i ${kind}">${ic(icon)}</span><div class="pf-tx__b"><div class="pf-tx__t">${t(title)}</div><div class="pf-tx__m">${t(meta)}</div></div><div class="pf-tx__e"><span class="pf-tx__a ${kind === 'donate' ? '' : kind} pf-num">${amount}</span>${extra}</div></div>`;
  const paying = () => `<span class="pf-tx__st">${ic('clock')}${t('ui.tx.paying')}</span>`;
  const wizard = (step, body, foot) => `${sb()}
    <div class="pf-wz__hd"><button type="button" class="pf-ib" data-act="go" data-to="home" aria-label="${t('ui.a.close')}">${ic('x')}</button>
      <div><div class="pf-wz__tt">${t('ui.book.title')}</div><div class="pf-wz__st">${t(`ui.book.step${step}`)}</div></div></div>
    <div class="pf-bar">${[1, 2, 3, 4].map((i) => `<i class="${i < step ? 'done' : i === step ? 'act' : ''}"></i>`).join('')}</div>
    ${body}<div class="pf-wz__ft">${foot}</div>`;

  // ---- Screens ------------------------------------------------------------------------------------
  const make = {
    home: () => `${sb()}
      <div class="pf-hd"><div class="pf-brand"><i>${ic('recycle')}</i><span>Pfand<b>box</b></span></div>
        <div class="pf-acts"><span class="pf-ib">${ic('bell')}<span class="pf-ib__n">${d('4')}</span></span><span class="pf-ib">${ic('user')}</span></div></div>
      <div class="pf-hero"><div class="pf-pre">${ic('leaf')}Pfandbox</div><h4 class="pf-h1">${t('ui.home.h1')}</h4></div>
      <div class="pf-stack">
        <button type="button" class="pf-pass" data-act="go" data-to="count"><span class="pf-pass__t">${t('ui.home.pass')}</span><span class="pf-pass__s">${t('ui.home.passSub')}</span>
          <span class="pf-pass__f"><span class="pf-pass__go">${ic('arrow-up-right', 'pf-flip')}</span></span></button>
        <div class="pf-card pf-bal"><div class="pf-lab">${t('ui.home.bal')}</div><div class="pf-bal__amt pf-num">€ ${money(142.8).slice(1)}</div>
          <div class="pf-bal__in">${ic('trending-up')}<span>${t('ui.home.month', { v: `<span class="pf-num">+ € ${money(42.8).slice(1)}</span>` })}</span></div>
          <div class="pf-foot"><span class="pf-sub">${t('ui.home.avail')}</span><span class="pf-pill">${t('ui.home.payout')} ${ic('arrow-right', 'pf-flip')}</span></div></div>
        <div class="pf-card pf-sk"><div class="pf-lab">${ic('shopping-bag')}${t('ui.home.sacks')}</div>
          <div class="pf-sk__line"><span class="pf-sk__n pf-num">${d('7')}</span><span class="pf-sk__of">${t('ui.home.stock')}</span></div>
          <div class="pf-sk__rate">${ic('activity')}<span>${t('ui.home.rate')}</span></div>
          <div class="pf-sk__row">${Array.from({ length: 10 }, (_, i) => `<i class="${i < 7 ? 'on' : ''}">${ic('shopping-bag')}</i>`).join('')}</div>
          <div class="pf-foot"><span class="pf-sub">${t('ui.home.last')}</span><span class="pf-pill pf-pill--soft">${ic('refresh')}${t('ui.home.reorder')}</span></div></div>
      </div>${tabs('home')}`,

    count: () => wizard(3, `
      <div class="pf-sh"><h4>${t('ui.book.h1')}</h4><p>${t('ui.book.sub')}</p></div>
      <div class="pf-stp"><div class="pf-stp__row">
          <button type="button" class="pf-pm" data-act="less" aria-label="${t('ui.a.less')}">${ic('minus')}</button>
          <div class="pf-cnt pf-num" aria-live="polite"><span>${d(String(state.n))}</span></div>
          <button type="button" class="pf-pm" data-act="more" aria-label="${t('ui.a.more')}">${ic('plus')}</button></div>
        <div class="pf-stp__lab" data-unit>${word(state.n)}</div>
        <div class="pf-help">${ic('info-circle')}<span>${t('ui.book.help')}</span></div></div>`,
    `<button type="button" class="pf-bk" data-act="go" data-to="home" aria-label="${t('ui.a.back')}">${ic('arrow-left', 'pf-flip')}</button>
     <button type="button" class="pf-cta" data-act="go" data-to="confirm">${t('ui.book.next')}${ic('arrow-right', 'pf-flip')}</button>`),

    confirm: () => wizard(4, `
      <div class="pf-sh"><h4>${t('ui.book.h2')}</h4><p>${t('ui.book.sub2')}</p></div>
      <div class="pf-sum">
        <div class="pf-sum__r"><span class="pf-sum__i">${ic('map-pin')}</span><div class="pf-sum__c"><div class="pf-sum__lab">${t('ui.book.addr')}</div><div class="pf-sum__v">${t('ui.book.place')}</div><div class="pf-sum__s">${t('ui.book.addrLine')}</div></div><span class="pf-sum__e">${t('ui.book.change')}</span></div>
        <div class="pf-sum__r"><span class="pf-sum__i">${ic('shopping-bag')}</span><div class="pf-sum__c"><div class="pf-sum__lab">${t('ui.book.what')}</div><div class="pf-sum__v">${t('ui.book.whatVal', { n: d(String(state.n)), sacks: word(state.n) })}</div></div><span class="pf-sum__e">${t('ui.book.change')}</span></div>
      </div>
      <div class="pf-note"><div class="pf-note__lab">${t('ui.book.note')}</div><div class="pf-note__a">${t('ui.book.notePh')}</div></div>
      <div class="pf-att">${ic('shield-check')}<span>${t('ui.book.attest')}</span></div>`,
    `<button type="button" class="pf-bk" data-act="go" data-to="count" aria-label="${t('ui.a.back')}">${ic('arrow-left', 'pf-flip')}</button>
     <button type="button" class="pf-cta" data-act="go" data-to="done">${ic('check')}${t('ui.book.confirm')}</button>`),

    done: () => `${sb()}<div class="pf-ok">
        <div class="pf-ok__c">${ic('check')}</div>
        <h4 class="pf-ok__t">${t('ui.book.done')}</h4>
        <p class="pf-ok__s">${t('ui.book.doneSub', { n: d(String(state.n)), sacks: word(state.n) })}</p>
        <div class="pf-ok__id pf-mono">${ic('hash')}00342</div>
        <div class="pf-ok__row"><button type="button" class="pf-bk" data-act="go" data-to="home" aria-label="${t('ui.a.home')}">${ic('home-2')}</button>
          <button type="button" class="pf-cta" data-act="go" data-to="track">${ic('route')}${t('ui.book.track')}</button></div>
      </div>`,

    dash: () => `${sb()}
      <div class="pf-dsh__hd"><span class="pf-dsh__av">${t('ui.dsh.name').split(' ').map((w) => w[0]).join('')}</span>
        <div class="pf-dsh__who"><div class="pf-dsh__hi">${t('ui.dsh.hi')}</div><div class="pf-dsh__nm"><span dir="ltr">${t('ui.dsh.name')}</span></div></div>
        <div class="pf-acts"><span class="pf-ib">${ic('message-circle')}</span><span class="pf-ib">${ic('bell')}</span></div></div>
      <div class="pf-dsh__hero"><h4 class="pf-h1">${t('ui.dsh.h1')}</h4><p>${ic('calendar-event')}<span>${t('ui.dsh.sub')}</span></p></div>
      <div class="pf-map"><div class="pf-map__hd"><span class="pf-map__ico">${ic('map-pin')}</span><div class="pf-map__m"><b>${t('ui.dsh.route')}</b><small>${t('ui.dsh.routeSub')}</small></div><span class="pf-map__n pf-num">${d('1')} / ${d('4')}</span></div>
        <div class="pf-map__cv">${MAP}${PINS.map(([cls, x, y], i) => `<span class="pf-pin ${cls}" style="left:${x}%;top:${y}%"><b class="pf-num">${cls === 'done' ? ic('check') : d(String(i + 1))}</b></span>`).join('')}<span class="pf-map__tag">${t('ui.dsh.new')}</span></div></div>
      <div class="pf-stops">${[['done', 'a1', 'kDone', 3], ['new', 'a2', 'kPick', state.n], ['box', 'a3', 'kBox', 0], ['', 'a4', 'kPick', 5]].map(([cls, a, k, n], i) => `<div class="pf-stop ${cls}"><span class="pf-stop__n pf-num">${cls === 'done' ? ic('check') : d(String(i + 1))}</span>
          <div class="pf-stop__c"><div class="pf-stop__t">${t(`ui.dsh.${a}`)}</div><div class="pf-stop__s">${t(`ui.dsh.${k}`, sacksOf(n))}</div></div>${ic(cls === 'box' ? 'package' : 'truck-return', 'pf-stop__k')}</div>`).join('')}</div>
      <div class="pf-dsh__ft"><button type="button" class="pf-dsh__go" data-act="go" data-to="driver">${t('ui.dsh.cta')}${ic('arrow-right', 'pf-flip')}</button></div>`,

    driver: () => `${sb()}
      <div class="pf-nav"><button type="button" class="pf-ib" data-act="go" data-to="dash" aria-label="${t('ui.a.back')}">${ic('arrow-left', 'pf-flip')}</button>
        <div class="pf-nav__t"><div class="pf-nav__lab">${t('ui.drv.label')}</div><div class="pf-nav__h">${t('ui.drv.title')}</div></div><span class="pf-nav__sp"></span></div>
      <div class="pf-wzs"><span class="pf-wzs__s done"><i>${ic('check')}</i>${t('ui.drv.w1')}</span><span class="pf-wzs__ln done"></span>
        <span class="pf-wzs__s act"><i class="pf-num">${d('2')}</i>${t('ui.drv.w2')}</span><span class="pf-wzs__ln"></span>
        <span class="pf-wzs__s"><i class="pf-num">${d('3')}</i>${t('ui.drv.w3')}</span></div>
      <div class="pf-ord"><span class="pf-ord__i">${ic('truck-return')}</span><div class="pf-ord__c"><div class="pf-ord__t">${t('ui.drv.addr')}</div><div class="pf-ord__s pf-mono">#00342</div></div><span class="pf-ord__k">${t('ui.drv.chip')}</span></div>
      <div class="pf-prg"><div class="pf-prg__h"><div class="pf-prg__t">${ic('package')}${t('ui.drv.progress')}</div><div class="pf-prg__n pf-num" data-count></div></div><div class="pf-rows"></div></div>
      <button type="button" class="pf-vf" data-act="scan" aria-label="${t('ui.a.scan')}"><i></i><i></i><i></i><i></i><span class="pf-vf__label">${BARS}<small class="pf-mono" data-next></small></span><span class="pf-vf__line"></span>
        <span class="pf-vf__hit"><b>${ic('check')}</b><span class="pf-mono"></span></span><span class="pf-vf__hint">${ic('scan')}<span data-hint>${t('ui.drv.hint')}</span></span></button>
      <div class="pf-bc"><div class="pf-bc__lab">${ic('barcode')}${t('ui.drv.code')}</div>
        <div class="pf-bc__w"><div class="pf-bc__in" data-input>${t('ui.drv.ph')}</div><button type="button" class="pf-bc__go" data-act="scan" aria-label="${t('ui.a.scan')}">${ic('scan')}</button></div></div>
      <div class="pf-drv__ft"><p>${t('ui.drv.foot')}</p><p>${t('ui.drv.problem')} <b>${t('ui.drv.cancel')}</b></p></div>`,

    track: () => `${sb()}
      <div class="pf-th"><button type="button" class="pf-ib" data-act="go" data-to="home" aria-label="${t('ui.a.back')}">${ic('arrow-left', 'pf-flip')}</button>
        <div class="pf-th__c"><div class="pf-th__lab">${t('ui.trk.small')}</div><div class="pf-th__t">${t('ui.trk.big')}</div></div><span class="pf-ib">${ic('dots')}</span></div>
      <div class="pf-dh"><div class="pf-dh__top"><span class="pf-chip">${ic('truck-loading')}${t('ui.trk.type')}</span><span class="pf-badge">${t('ui.trk.status')}</span></div>
        <div class="pf-dh__t">${t('ui.trk.title', { n: d(String(state.n)), sacks: word(state.n) })}</div><p class="pf-dh__s">${t('ui.trk.sub')}</p></div>
      <div class="pf-tl"><div class="pf-tl__h">${t('ui.trk.head')}</div><div class="pf-tl__c">
        ${TRACK.map((k, i) => {
          const cls = i < TRACK_NOW ? 'done' : i === TRACK_NOW ? 'act' : 'fut';
          return `<div class="pf-tr ${cls}" style="--i:${(i * 0.5).toFixed(1)}"><div class="pf-tr__r"><span class="pf-tr__d">${cls === 'done' ? ic('check') : cls === 'act' ? ic('progress') : ''}</span></div>
          <div class="pf-tr__b"><div class="pf-tr__t">${t(`ui.trk.${k}.t`)}</div>${api.has(`ui.trk.${k}.w`) ? `<div class="pf-tr__w">${t(`ui.trk.${k}.w`)}</div>` : ''}${cls === 'act' && api.has(`ui.trk.${k}.x`) ? `<div class="pf-tr__x">${t(`ui.trk.${k}.x`)}</div>` : ''}</div></div>`;
        }).join('')}
      </div></div>${tabs('track')}`,

    wallet: () => `${sb()}
      <div class="pf-ph"><h4 class="pf-h1">${t('ui.wal.h1')}</h4><p>${t('ui.wal.sub')}</p>
        <button type="button" class="pf-ib" data-act="theme" aria-label="${t('ui.a.theme')}" aria-pressed="${state.dark}">${ic(state.dark ? 'sun' : 'moon')}</button></div>
      <div class="pf-bh"><div class="pf-bh__mono">PFANDBOX</div><div class="pf-bh__lab">${t('ui.wal.avail')}</div>
        <div class="pf-bh__amt pf-num"><i>€</i><b data-int>${money.parts(state.wal.bal).int}</b><span data-cents>${money.parts(state.wal.bal).cents}</span></div>
        <div class="pf-bh__pend" data-line>${ic('clock')}<span>${t('ui.wal.pending', { v: `<b class="pf-num">${money(50)}</b>` })}</span></div>
        <div class="pf-bh__cta"><span class="pf-bh__btn" role="button" tabindex="0" data-act="payout">${ic('building-bank')}${t('ui.wal.payout')}</span><span class="pf-bh__btn pf-bh__btn--ghost" role="button" tabindex="0" data-act="donate">${ic('heart')}${t('ui.wal.donate')}</span></div></div>
      <div class="pf-bt"><div class="pf-bt__c"><div class="pf-bt__lab">${t('ui.wal.total')}</div><div class="pf-bt__n pf-num">${eur(847.3)}</div><div class="pf-bt__m">${t('ui.wal.since')}</div></div>
        <div class="pf-bt__c"><div class="pf-bt__lab">${t('ui.wal.month')}</div><div class="pf-bt__n pf-num">${eur(42.8)}</div></div>
        <div class="pf-bt__c"><div class="pf-bt__lab">${t('ui.wal.last')}</div><div class="pf-bt__n pf-bt__n--soft">${t('ui.wal.lastV')}</div></div></div>
      <div class="pf-shd">${t('ui.wal.recent')}<span>${t('ui.wal.all')} ${ic('chevron-right', 'pf-flip')}</span></div>
      <div class="pf-tx" data-tx>
        ${tx('credit', 'wallet', 'ui.tx.credit', 'ui.tx.now', `+ ${money(CREDIT)}`, '', ` pf-tx__r--new${state.wal.credited ? ' is-in' : ''}`)}
        ${tx('credit', 'wallet', 'ui.tx.credit', 'ui.tx.c1', `+ ${money(12.8)}`)}
        ${tx('pending', 'building-bank', 'ui.tx.payout', 'ui.tx.p1', `− ${money(50)}`, paying())}
        ${tx('donate', 'heart-handshake', 'ui.tx.donation', 'ui.tx.d1', `− ${money(15)}`)}
      </div>${tabs('wallet')}`,
  };
  const CLASS = { home: 'pf-home', count: 'pf-wz', confirm: 'pf-wz', done: 'pf-wz pf-okv', dash: 'pf-drv pf-dsh', driver: 'pf-drv', track: 'pf-trk', wallet: 'pf-wal' };

  function ensure(name) {
    if (views[name]) return views[name];
    const el = document.createElement('section');
    el.className = `pf-view ${CLASS[name]}${state.dark && !DRIVER.has(name) ? ' is-dark' : ''}`;
    el.dataset.view = name;
    el.dataset.pos = 'after';
    el.innerHTML = make[name]();
    app.appendChild(el);
    views[name] = el;
    if (name === 'driver') paintScan(el);
    return el;
  }
  const drop = (...names) => { for (const n of names) if (views[n] && state.view !== n) { views[n].remove(); delete views[n]; } };

  // ---- Navigation -----------------------------------------------------------------------------------
  function show(name) {
    if (state.view === name) return;
    const next = ensure(name);
    const prev = state.view ? views[state.view] : null;
    const fwd = ORDER.indexOf(name) > ORDER.indexOf(state.view);
    if (prev) prev.dataset.pos = fwd ? 'before' : 'after';
    next.dataset.pos = 'on';
    if (prev && !api.reduced && next.animate) {
      // The incoming screen slides in from the side it arrives from.
      const from = `translate3d(${(fwd ? 9 : -9) * (api.rtl ? -1 : 1)}%, 0, 0)`;
      next.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    }
    state.view = name;
    th.focus(FOCUS[name]);
    if (name === 'track') {
      const tl = next.querySelector('.pf-tl');
      tl.classList.remove('is-in');
      later(() => tl.classList.add('is-in'), 60);
    }
    if (name === 'dash') {
      // The customer's pickup joins the tour: the new stop drops onto the map and into the list.
      next.classList.remove('has-new');
      later(() => next.classList.add('has-new'), api.reduced ? 0 : 420);
      // Left alone, the tour moves on to the door once, so the scan is seen without a tap.
      if (!state.toured && !api.reduced) { state.toured = true; later(() => { if (state.view === 'dash' && state.step === 2) show('driver'); }, 4600); }
    }
    if (name === 'wallet' && !state.wal.credited) {
      // The credit of this pickup arrives: the balance counts up and the movement slides in.
      state.wal.credited = true;
      later(() => { countTo(BAL0, round2(BAL0 + CREDIT)); const row = next.querySelector('.pf-tx__r--new'); if (row) row.classList.add('is-in'); }, api.reduced ? 0 : 520);
    }
    if (name === 'driver' && !state.demo && !api.reduced) {
      // Show once what a scan does; after that it is the visitor's turn.
      state.demo = true;
      later(() => { if (state.view === 'driver' && state.k === 0) scan(); }, 1300);
    }
  }

  // ---- Request a pickup: the stepper ------------------------------------------------------------------
  function setCount(n) {
    n = clamp(n, 1, 100);
    if (n === state.n) return;
    const up = n > state.n;
    state.n = n; state.k = 0; state.demo = false;
    const v = views.count;
    const box = v.querySelector('.pf-cnt');
    const old = box.lastElementChild;
    const neu = document.createElement('span');
    neu.textContent = d(String(n));
    if (!api.reduced) neu.className = up ? 'is-down' : 'is-up';
    box.appendChild(neu);
    if (!api.reduced) { void neu.offsetWidth; neu.className = ''; old.className = up ? 'is-up' : 'is-down'; }
    later(() => old.remove(), api.reduced ? 0 : 400);
    v.querySelector('[data-unit]').textContent = word(n);
    v.querySelector('[data-act="less"]').disabled = n <= 1;
    v.querySelector('[data-act="more"]').disabled = n >= 100;
    drop('confirm', 'done', 'dash', 'driver', 'track'); // they quote the number: rebuild them when next shown
  }

  // ---- Driver: scan the sacks -----------------------------------------------------------------------
  function paintScan(v) {
    const { n, k } = state;
    const box = v.querySelector('.pf-rows');
    const first = clamp(k - 1, 0, Math.max(0, n - 3));
    const have = new Map([...box.children].map((r) => [+r.dataset.j, r]));
    for (let j = Math.max(0, first - 1); j <= Math.min(n - 1, first + 3); j++) {
      let row = have.get(j);
      if (!row) {
        row = document.createElement('div');
        row.dataset.j = j;
        row.innerHTML = `<span class="pf-row__c"></span><div class="pf-row__i"><div class="pf-row__n">${t('ui.drv.sack', { n: d(String(j + 1)) })}</div><div class="pf-row__b">${ic('barcode')}<span class="pf-mono">${code(j + 1)}</span></div></div><span class="pf-row__a"></span>`;
        box.appendChild(row);
      }
      have.delete(j);
      const st = j < k ? 'ok' : j === k ? 'cur' : 'pend';
      if (row.dataset.st !== st) {
        row.dataset.st = st;
        row.className = `pf-row ${st}`;
        row.firstElementChild.innerHTML = st === 'ok' ? ic('check') : st === 'cur' ? ic('scan') : `<span class="pf-num">${d(String(j + 1))}</span>`;
        row.lastElementChild.innerHTML = st === 'ok' ? ic('check') : ic('chevron-right', 'pf-flip');
      }
      row.style.transform = `translate3d(0, calc(${(j - first) * 66} * var(--u)), 0)`;
    }
    for (const row of have.values()) row.remove();
    const count = v.querySelector('[data-count]');
    count.textContent = `${d(String(k))} / ${d(String(n))}`;
    count.classList.toggle('all', k >= n);
    const input = v.querySelector('[data-input]');
    input.classList.toggle('is-set', k > 0);
    if (k > 0) input.innerHTML = `<span class="pf-mono">${code(k)}</span>`;
    const vf = v.querySelector('.pf-vf');
    vf.querySelector('[data-next]').textContent = k < n ? code(k + 1) : '';
    vf.classList.toggle('is-done', k >= n);
    if (k >= n) { vf.querySelector('.pf-vf__hit .pf-mono').textContent = ''; v.querySelector('[data-hint]').textContent = t('ui.drv.all'); }
  }
  function scan() {
    const v = views.driver;
    if (!v || state.k >= state.n) return;
    state.k++;
    const vf = v.querySelector('.pf-vf');
    vf.classList.remove('is-hit');
    void vf.offsetWidth;
    vf.classList.add('is-hit');
    paintScan(v);
    // The label that was just read stays under the tick; then the next sack comes into view.
    const label = vf.querySelector('[data-next]');
    label.textContent = code(state.k);
    if (state.k < state.n) later(() => { if (views.driver === v) label.textContent = code(state.k + 1); }, 700);
  }

  // ---- Wallet: the credit arrives, then it is paid out to a bank account or donated ------------------
  let stopCount = null;
  function paintBal(v) {
    const w = views.wallet;
    if (!w) return;
    const p = money.parts(Math.max(0, v));
    w.querySelector('[data-int]').textContent = p.int;
    w.querySelector('[data-cents]').textContent = p.cents;
  }
  function countTo(from, to, duration = 1100) {
    if (stopCount) stopCount();
    state.wal.bal = to;
    stopCount = api.tween({ from, to, duration, onUpdate: paintBal, onComplete: () => { stopCount = null; paintBal(to); } });
  }
  function addMove(html, line) {
    const w = views.wallet;
    const box = w.querySelector('[data-tx]');
    box.insertAdjacentHTML('afterbegin', html);
    box.firstElementChild.classList.add('pf-tx__r--new', 'is-in');
    while (box.children.length > 4) box.lastElementChild.remove();
    w.querySelector('[data-line]').innerHTML = line;
    for (const b of w.querySelectorAll('[data-act="payout"], [data-act="donate"]')) {
      const off = b.dataset.act === 'payout' ? state.wal.paid || state.wal.bal <= 0 : state.wal.donated || state.wal.bal < GIFT;
      b.classList.toggle('is-off', off);
      b.setAttribute('aria-disabled', String(off));
    }
  }
  function donate() {
    const w = state.wal;
    if (w.donated || w.bal < GIFT) return;
    w.donated = true;
    countTo(w.bal, round2(w.bal - GIFT), 700);
    addMove(tx('donate', 'heart-handshake', 'ui.tx.donation', 'ui.tx.dNow', `− ${money(GIFT)}`), `${ic('heart-handshake')}<span>${t('ui.wal.donated', { v: `<b class="pf-num">${money(GIFT)}</b>` })}</span>`);
  }
  function payout() {
    const w = state.wal;
    if (w.paid || w.bal <= 0) return;
    const amount = w.bal;
    w.paid = true;
    countTo(amount, 0, 800);
    addMove(tx('pending', 'building-bank', 'ui.tx.payout', 'ui.tx.pNow', `− ${money(amount)}`, paying()), `${ic('clock')}<span>${t('ui.wal.pending', { v: `<b class="pf-num">${money(amount)}</b>` })}</span>`);
  }

  // ---- Wallet: light <-> dark, revealed in a circle that grows out of the button -------------------
  let revealing = false;
  function setTheme(dark) {
    state.dark = dark;
    for (const [name, el] of Object.entries(views)) if (!DRIVER.has(name)) el.classList.toggle('is-dark', dark);
    const btn = views.wallet && views.wallet.querySelector('[data-act="theme"]');
    if (btn) { btn.innerHTML = ic(dark ? 'sun' : 'moon'); btn.setAttribute('aria-pressed', String(dark)); }
  }
  function toggleTheme(btn) {
    if (revealing) return;
    const dark = !state.dark;
    const cur = views[state.view];
    if (api.reduced || !cur.animate) { setTheme(dark); return; }
    const vr = cur.getBoundingClientRect(), br = btn.getBoundingClientRect();
    const x = (((br.left + br.width / 2 - vr.left) / vr.width) * 100).toFixed(1), y = (((br.top + br.height / 2 - vr.top) / vr.height) * 100).toFixed(1);
    const ghost = cur.cloneNode(true);
    ghost.classList.add('pf-ghost');
    ghost.classList.toggle('is-dark', dark);
    ghost.setAttribute('aria-hidden', 'true');
    const gb = ghost.querySelector('[data-act="theme"]');
    if (gb) gb.innerHTML = ic(dark ? 'sun' : 'moon');
    app.appendChild(ghost);
    revealing = true;
    const anim = ghost.animate([{ clipPath: `circle(0% at ${x}% ${y}%)` }, { clipPath: `circle(135% at ${x}% ${y}%)` }], { duration: 720, easing: 'cubic-bezier(0.65, 0, 0.2, 1)' });
    const finish = () => { setTheme(dark); ghost.remove(); revealing = false; };
    anim.finished.then(finish, finish);
  }

  // ---- Events -----------------------------------------------------------------------------------------
  api.on(app, 'click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !app.contains(b) || b.disabled) return;
    const act = b.dataset.act;
    if (act === 'go') show(b.dataset.to);
    else if (act === 'less') setCount(state.n - 1);
    else if (act === 'more') setCount(state.n + 1);
    else if (act === 'scan') scan();
    else if (act === 'theme') toggleTheme(b);
    else if (act === 'donate') donate();
    else if (act === 'payout') payout();
  });
  // The wallet's two actions are not <button>s (they keep the card's own look): give them the keyboard.
  api.on(app, 'keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const b = e.target.closest('[role="button"][data-act]');
    if (b) { e.preventDefault(); b.click(); }
  });

  // Nothing is built while the world opens: the first screen appears when the theatre is two viewports
  // away, and the others follow one by one in idle time.
  let booted = false;
  const idle = (fn) => later(() => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 500 }) : fn()), 160); // one screen per frame, with air in between
  api.inView(th.scene, () => {
    booted = true;
    show(STEP_VIEW[state.step]);
    const rest = ORDER.filter((n) => !views[n]);
    const next = () => { const n = rest.shift(); if (!n) return; ensure(n); idle(next); };
    idle(next);
  }, { margin: '200% 0px 200% 0px', threshold: 0 });

  // Phones: tall screens pan while their step scrolls past, so the whole screen is seen.
  th.steps.forEach((el, i) => {
    const pan = PAN[STEP_VIEW[i]];
    if (!pan) return;
    api.through(el, (p) => {
      if (state.step !== i || state.view !== STEP_VIEW[i]) return;
      const k = clamp((p - 0.16) / 0.3);
      th.focus(pan[0] + (pan[1] - pan[0]) * k * k * (3 - 2 * k));
    });
  });

  return {
    setStep(i) {
      state.step = i;
      if (!booted) return;
      const want = STEP_VIEW[i];
      // Keep the visitor's place inside the booking flow; otherwise show the step's own screen.
      if (want === 'count' && (state.view === 'confirm' || state.view === 'done')) return;
      // Likewise at the door: once the tour has been seen, the driver's step stays on the scan.
      if (want === 'dash' && (state.view === 'driver' || state.toured)) { show('driver'); return; }
      show(want);
    },
    destroy() { for (const id of timers) clearTimeout(id); timers.clear(); if (stopCount) stopCount(); },
  };
}
