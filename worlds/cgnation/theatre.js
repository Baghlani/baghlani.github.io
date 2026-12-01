// Theatre: the site as a working prototype, made of the real captures plus chrome recreated in HTML
// wherever the visitor can act. Four pages: the home wall, the gallery with its category chips, one
// artwork page ("Dreamy Bedroom") and its artist's profile.
//   captured, shown as they are (Persian)   the wall, the gallery tiles with artist names and counters,
//                                           the artwork render, the artist's cover, avatar and works
//   recreated and translated                header, navigation, category chips, sort tabs, buttons,
//                                           the featured badge, the counters that react to a like / follow
// A desktop browser shows the wide layout, a phone shows the phone layout (the kit swaps the device at 900 px).
import { media } from './data.js';

const I = {
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 6.5h17M3.5 12h17M3.5 17.5h17"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>',
  stack: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10.5" width="16" height="9.5" rx="2.5"/><path d="M6.5 7.2h11M9 4h6"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9.5 6 6 6-6"/></svg>',
  follow: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="7.5" r="4"/><path d="M4 20.5a7 7 0 0 1 10.2-6.2M17.5 15v6M14.5 18h6"/></svg>',
  followed: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="7.5" r="4"/><path d="M4 20.5a7 7 0 0 1 10.2-6.2M14.4 18.2l2.2 2.2 4-4.4"/></svg>',
  msg: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5.5" width="15" height="13" rx="3.5"/><path d="m9.5 9.5 4 3 4-3M2.5 9h1.5M2.5 12.5h1.5M2.5 16h1.5"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.6 2.5 5.3 5.8.7-4.3 4 1.1 5.8L12 16.6l-5.1 2.8L8 13.6l-4.3-4 5.8-.7z"/></svg>',
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.4 4.9 13.6a4.6 4.6 0 0 1 6.5-6.5l.6.6.6-.6a4.6 4.6 0 0 1 6.5 6.5z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
  comment: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 4.5h13a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5H12l-4.5 3v-3h-2A2.5 2.5 0 0 1 3 15V7a2.5 2.5 0 0 1 2.5-2.5z"/><path d="M8.5 11h7"/></svg>',
  thumb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10.5 12 3c1.6 0 2.6 1.2 2.4 2.8L14 9.5h4.6a2 2 0 0 1 2 2.4l-1.2 6.4a2.2 2.2 0 0 1-2.2 1.8H8z"/><path d="M8 10.5H4.2v9.6H8"/></svg>',
  medal: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="14" r="6"/><path d="M9 3.5h6M10 3.5v4.8M14 3.5v4.8M12 11.6l.8 1.6 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3z"/></svg>',
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.2 12 4l8 6.2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="14" r="1.6"/></svg>',
  works: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="4" transform="rotate(-8 12 12)"/><circle cx="12" cy="12" r="3"/></svg>',
  cart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h2.5l2 10h10l2-7.5H7M9.5 19.5h.01M16.5 19.5h.01"/></svg>',
  video: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="4"/><path d="M4 9.5h16M9 5v4.5M15 5v4.5M10.5 13v4l3.5-2z"/></svg>',
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="8" r="4"/><path d="M3.5 20.5a6.5 6.5 0 0 1 9-6M15 20.5l5.5-5.5 1.5 1.5-5.5 5.5H15z"/></svg>',
};

// The sixteen tiles cut from the capture of /artworks, in the page's own order. Categories only where
// the page itself shows it (titles in the phone capture: "Character design", "Hunter", a character
// sheet, "The Elevated Cabin") or the picture plainly is one (a building, a place without a figure).
const TILES = ['char', 'char', 'arch', 'env', '', '', 'char', '', 'env', '', '', 'arch', 'env', 'env', '', 'char'];
const CATS = [['all', -1], ['arch', 2], ['char', 1], ['env', 8]];        // chip, and the tile whose picture sits behind its label
// Counters as the captured pages show them.
const LIKES = 17, VIEWS = 297, SCORE = 820, COMMENTS = 3, FOLLOWERS = 79;
const VIEW = ['home', 'gallery', 'artwork', 'artist'];
const FOCUS = { home: 0, gallery: 0, artwork: 0.34, artist: 0.22 };       // phone "peek": which part of the tall screen a page shows

export function theatre(screen, api, th) {
  const { t, num } = api;
  const mq = window.matchMedia('(min-width: 900px)');
  const barText = th.device.querySelector('.w-device__bar span');
  let wide = mq.matches, built = false, open = false, step = 0, view = 'home', liked = false, followed = false;
  let root = null, el = {};

  const img = (file, w, h, cls = '') => `<img class="${cls}" src="${media(file)}" width="${w}" height="${h}" alt="" loading="lazy" decoding="async" draggable="false">`;
  const stat = (icon, label, value, cls = '') => `<li><i>${I[icon]}</i><b class="${cls}" aria-label="${t(label)}">${num(value)}</b></li>`;
  const sq = (kind, icon, label, act) => (act
    ? `<button type="button" class="cg-sq cg-sq--${kind}" data-act="${act}" aria-pressed="false" aria-label="${t(label)}">${I[icon]}</button>`
    : `<span class="cg-sq cg-sq--${kind}" aria-hidden="true">${I[icon]}</span>`);

  const header = () => `<header class="cg-hd">
      <span class="cg-hd__menu" aria-hidden="true">${I.menu}</span>
      <img class="cg-logo" src="${media('logo.webp')}" width="218" height="56" alt="${t('ui.brand')}" decoding="async">
      <nav class="cg-nav">
        <button type="button" data-go="home">${t('ui.nav.home')}</button>
        <button type="button" data-go="gallery">${t('ui.nav.works')}</button>
        <span>${t('ui.nav.artists')}</span><span>${t('ui.nav.academy')}</span><span>${t('ui.nav.shop')}</span><span>${t('ui.nav.blog')}</span>
      </nav>
      <span class="cg-hd__end"><span class="cg-login">${t('ui.login')}</span><i aria-hidden="true">${I.search}</i></span>
    </header>`;
  const home = () => `<section class="cg-view cg-home is-on" data-view="home">
      <div class="cg-wall">${img(wide ? 'wall-d.webp' : 'wall-m.webp', wide ? 1200 : 624, wide ? 1433 : 2368)}</div>
    </section>`;
  const gallery = () => `<section class="cg-view cg-gallery" data-view="gallery">
      <div class="cg-chips" role="group" aria-label="${t('ui.cats')}">
        <span class="cg-chips__all" aria-hidden="true">${I.stack}</span>
        ${CATS.map(([c, tile]) => `<button type="button" class="cg-chip" data-cat="${c}" aria-pressed="${c === 'all'}"${tile >= 0 ? ` style="--tc:${tile % 4};--tr:${Math.floor(tile / 4)}"` : ''}><span>${t(`ui.cat.${c}`)}</span></button>`).join('')}
        <span class="cg-chips__more" aria-hidden="true">${I.chev}</span>
      </div>
      <p class="cg-sort" aria-hidden="true"><b>${t('ui.sort.new')}</b><span>${t('ui.sort.pop')}</span><span>${t('ui.sort.top')}</span><span>${t('ui.sort.views')}</span><em>${t('ui.sort.field')}${I.down}</em></p>
      <div class="cg-grid">${TILES.map((c, i) => `<i class="cg-tile" data-cat="${c}" style="--tc:${i % 4};--tr:${Math.floor(i / 4)}"></i>`).join('')}</div>
    </section>`;
  const artwork = () => `<section class="cg-view cg-art" data-view="artwork">
      <div class="cg-abar">
        <button type="button" class="cg-who" data-go="artist" aria-label="${t('ui.art.toArtist')}">
          ${img('avatar.webp', 128, 128, 'cg-avatar')}
          <span lang="fa" dir="rtl"><b>${t('c.artist')}</b><em>${t('c.role')}</em></span>
        </button>
        ${sq('follow', 'follow', 'ui.follow', 'follow')}${sq('msg', 'msg', 'ui.message')}
        <span class="cg-abar__gap"></span>
        ${sq('star', 'star', 'ui.save')}${sq('heart', 'heart', 'ui.like', 'like')}
      </div>
      <div class="cg-art__body">
        <p class="cg-badge">${t('ui.art.featured')}</p>
        <figure class="cg-shot">${img('dreamy.webp', 864, 486)}<figcaption>${t('ui.art.caption')}</figcaption></figure>
        <div class="cg-info" lang="fa" dir="rtl"><h5>${t('c.title')}</h5><p>${t('c.desc')}</p><small>${t('c.date')}</small></div>
        <ul class="cg-stats">${stat('eye', 'ui.stat.views', VIEWS)}${stat('heart', 'ui.stat.likes', LIKES, 'cg-likes')}${stat('star', 'ui.stat.score', SCORE)}${stat('comment', 'ui.stat.comments', COMMENTS)}</ul>
      </div>
      <span class="cg-fab cg-fab--star" aria-hidden="true">${I.star}</span>
      <button type="button" class="cg-fab cg-fab--heart" data-act="like" aria-pressed="false" aria-label="${t('ui.like')}">${I.heart}</button>
    </section>`;
  const artist = () => `<section class="cg-view cg-pro" data-view="artist">
      <div class="cg-cover">${img('cover.webp', 960, 130)}</div>
      <div class="cg-pro__body">
        <div class="cg-pcard">
          ${img('avatar.webp', 128, 128, 'cg-avatar')}
          <div class="cg-pcard__id" lang="fa" dir="rtl"><h5>${t('c.artist')}</h5><p>${t('c.role')}</p></div>
          <ul class="cg-stats cg-stats--pro">${stat('eye', 'ui.stat.views', 2777)}${stat('thumb', 'ui.stat.likes', 175)}${stat('star', 'ui.stat.score', 6610)}${stat('medal', 'ui.stat.medals', 3)}</ul>
          <h6>${t('ui.pro.position')}</h6>
          <p class="cg-pills" lang="fa" dir="rtl"><i>${t('c.role1')}</i><i>${t('c.role2')}</i><i>${t('c.role3')}</i></p>
        </div>
        <div class="cg-pro__main">
          <p class="cg-ptabs"><b>${t('ui.pro.works')} (${num(10)})</b><span class="cg-ptabs__m">${t('ui.pro.info')}</span><span>${t('ui.pro.albums')} (${num(2)})</span><span>${t('ui.pro.followers')} (<i class="cg-followers">${num(FOLLOWERS)}</i>)</span><span class="cg-ptabs__d">${t('ui.pro.followingTab')} (${num(50)})</span></p>
          <div class="cg-works">${img('works.webp', 788, 610)}<button type="button" class="cg-works__hit" data-go="artwork" aria-label="${t('ui.art.open')}"></button></div>
        </div>
      </div>
    </section>`;
  const tabs = () => `<nav class="cg-tabs" aria-hidden="true"><i data-tab="home">${I.home}</i><i data-tab="gallery">${I.works}</i><i>${I.cart}</i><i>${I.video}</i><i>${I.user}</i></nav>`;

  async function build() {
    if (built) return;
    built = true;
    screen.innerHTML = `<div class="cg-site cg-site--${wide ? 'd' : 'm'} cg-site--${api.lang}"></div>`;
    root = screen.firstElementChild;
    root.style.setProperty('--tiles', `url("${media('tiles.webp')}")`);
    const mine = root;
    // The pages are added over several frames, so no single frame pays for all of them.
    await api.nextFrame();
    if (mine !== root) return;
    root.insertAdjacentHTML('beforeend', header());
    await api.nextFrame();
    if (mine !== root) return;
    root.insertAdjacentHTML('beforeend', `<div class="cg-views">${home()}</div>${tabs()}`);
    const views = root.querySelector('.cg-views');
    for (const part of [gallery, artwork, artist]) {
      await api.nextFrame();
      if (mine !== root) return;
      views.insertAdjacentHTML('beforeend', part());
    }
    el = {
      views: Object.fromEntries(VIEW.map((v) => [v, root.querySelector(`[data-view="${v}"]`)])),
      chips: [...root.querySelectorAll('.cg-chip')], tiles: [...root.querySelectorAll('.cg-tile')],
      likes: [...root.querySelectorAll('.cg-likes')], hearts: [...root.querySelectorAll('[data-act="like"]')],
      follows: [...root.querySelectorAll('[data-act="follow"]')], followers: root.querySelector('.cg-followers'),
      nav: [...root.querySelectorAll('.cg-nav [data-go]')], tabs: root.querySelector('.cg-tabs'),
    };
    root.addEventListener('click', onClick);
    filter('all');
    setLike(liked, true); setFollow(followed);
    root.classList.add('is-built');
    show(VIEW[step]);
    if (open) root.classList.add('is-live');
  }

  function show(v) {
    if (!el.views) return;
    view = v;
    for (const k of VIEW) el.views[k].classList.toggle('is-on', k === v);
    root.dataset.view = v;
    el.nav.forEach((n) => n.classList.toggle('is-on', n.dataset.go === (v === 'home' ? 'home' : 'gallery')));
    el.tabs.dataset.on = v === 'home' ? 'home' : 'gallery';
    // The address keeps Latin digits in the Persian version too (the shell's .lat class).
    if (barText) { barText.classList.add('lat'); barText.textContent = t(`ui.url.${v}`); }
    th.focus(FOCUS[v]);
  }

  function filter(cat) {
    let n = 0;
    const cols = wide ? 4 : 2;
    for (const tile of el.tiles) {
      const on = cat === 'all' || tile.dataset.cat === cat;
      tile.classList.toggle('is-off', !on);
      if (on) { tile.style.setProperty('--col', n % cols); tile.style.setProperty('--row', Math.floor(n / cols)); n++; }
    }
    for (const c of el.chips) c.setAttribute('aria-pressed', String(c.dataset.cat === cat));
  }

  function setLike(v, quiet) {
    liked = v;
    if (!el.likes) return;
    root.classList.toggle('is-liked', v);
    for (const n of el.likes) n.textContent = num(LIKES + (v ? 1 : 0));
    for (const b of el.hearts) {
      b.setAttribute('aria-pressed', String(v));
      b.setAttribute('aria-label', t(v ? 'ui.unlike' : 'ui.like'));
      if (!quiet && v && !api.reduced) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(0.94)' }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(0.16,1,0.3,1)' });
    }
  }
  function setFollow(v) {
    followed = v;
    if (!el.follows) return;
    root.classList.toggle('is-followed', v);
    for (const b of el.follows) {
      b.setAttribute('aria-pressed', String(v));
      b.setAttribute('aria-label', t(v ? 'ui.following' : 'ui.follow'));
      b.innerHTML = v ? I.followed : I.follow;
    }
    if (el.followers) el.followers.textContent = num(FOLLOWERS + (v ? 1 : 0));
  }

  function onClick(e) {
    const act = e.target.closest('[data-act]');
    if (act) { if (act.dataset.act === 'like') setLike(!liked); else setFollow(!followed); return; }
    const chip = e.target.closest('.cg-chip');
    if (chip) { filter(chip.dataset.cat); return; }
    const go = e.target.closest('[data-go]');
    if (go) show(go.dataset.go);
  }

  function rebuild() {
    if (!built) { wide = mq.matches; return; }
    wide = mq.matches;
    if (root) root.removeEventListener('click', onClick);
    built = false; root = null; el = {};
    build();
  }
  api.on(mq, 'change', rebuild);

  // Build (and fetch the first pictures) only when the theatre is near.
  api.inView(th.scene, build, { margin: '150% 0px 150% 0px', threshold: 0 });
  // The wall pans only while the device is on screen.
  api.inView(th.scene, (on) => { open = on; if (root) root.classList.toggle('is-live', on); }, { once: false, threshold: 0 });

  return {
    setStep(i) { step = i; if (built && el.views) show(VIEW[i]); },
    onClose() { if (root) root.classList.remove('is-live'); },
    destroy() { if (root) root.removeEventListener('click', onClick); built = true; root = null; el = {}; },
  };
}
