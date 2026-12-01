// Problem -> solution. Before: an artist's work is scattered as posts in a photo app, a messenger channel
// and a foreign portfolio site (drawn abstractly, no logos), with questions flying around about who made
// what. After: the same posts land in one gallery page of the site, and each turns into a real tile of
// the live gallery, with the artist's name and counters under it.
//
// The pictures inside the scattered posts are our own renders of the entrance's bust (posts.webp); the
// tiles they become are cut from the capture of cgnation.ir/artworks (tiles.webp), inside the page chrome.
// DOM only: every moving piece changes transform and opacity, nothing else.
import { clamp, lerp, smooth, media } from './data.js';

const rnd = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const out3 = (x) => 1 - Math.pow(1 - x, 3);

const IC = {
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.4 4.9 13.6a4.6 4.6 0 0 1 6.5-6.5l.6.6.6-.6a4.6 4.6 0 0 1 6.5 6.5z"/></svg>',
  comment: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.8a8.3 8.3 0 0 1-12 7.4L3.5 20.5l1.3-4.7a8.3 8.3 0 1 1 15.7-4z"/></svg>',
  send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 3.5-9.6 17-2-7.4-7.4-2z"/><path d="M9.4 13.1 21 3.5"/></svg>',
  mark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11v17L12 16l-5.5 4.5z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
  thumb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10.5 12 3c1.6 0 2.6 1.2 2.4 2.8L14 9.5h4.6a2 2 0 0 1 2 2.4l-1.2 6.4a2.2 2.2 0 0 1-2.2 1.8H8z"/><path d="M8 10.5H4.2v9.6H8"/></svg>',
  dots: '<svg viewBox="0 0 24 24" aria-hidden="true" class="cg-fill"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>',
};

// The nine scattered posts: which app style each wears, and which original render it shows.
const SKIN = ['a', 'b', 'c', 'd', 'b', 'a', 'c', 'a', 'b'];
const POST = [0, 1, 5, 4, 2, 6, 7, 8, 3];
const COUNT = ['214', '1280', '87', '', '640', '53', '129', '31', '2400'];

export function shiftVisual(el, api) {
  const { t } = api;
  const N = 9;
  const post = (i) => {
    const pic = `<i class="cg-post__pic" style="--pc:${POST[i] % 3};--pr:${Math.floor(POST[i] / 3)}"></i>`;
    const n = `<b>${api.digits(COUNT[i])}</b>`;
    switch (SKIN[i]) {
      case 'a': return `<div class="cg-post cg-post--a"><p class="cg-post__top"><i class="cg-av"></i><i class="cg-ln"></i>${IC.dots}</p>${pic}<p class="cg-post__bar">${IC.heart}${IC.comment}${IC.send}<span></span>${IC.mark}</p></div>`;
      case 'b': return `<div class="cg-post cg-post--b"><p class="cg-post__fwd">${t('sh.fwd')}</p>${pic}<p class="cg-post__cap"><i class="cg-ln"></i><i class="cg-ln cg-ln--s"></i></p><p class="cg-post__meta">${IC.eye}${n}</p></div>`;
      case 'c': return `<div class="cg-post cg-post--c">${pic}<p class="cg-post__foot"><i class="cg-av"></i><i class="cg-ln"></i>${IC.thumb}${n}</p></div>`;
      default: return `<div class="cg-post cg-post--d">${pic}<p class="cg-post__story"><i></i><i></i><i></i></p><p class="cg-post__who"><i class="cg-av"></i><i class="cg-ln"></i></p></div>`;
    }
  };
  const root = api.el(`<div class="cg-shift" role="img" aria-label="${t('sh.label')}">
    <div class="cg-shift__space">
      <div class="cg-frame" aria-hidden="true">
        <div class="cg-frame__hd"><img class="cg-logo" src="${media('logo.webp')}" width="218" height="56" alt="" decoding="async"><span class="cg-frame__nav"><b>${t('ui.nav.works')}</b><i>${t('ui.nav.artists')}</i></span><span class="cg-frame__login">${t('ui.login')}</span></div>
        <div class="cg-frame__chips"><b>${t('ui.cat.all')}</b><i>${t('ui.cat.arch')}</i><i>${t('ui.cat.char')}</i><i>${t('ui.cat.env')}</i></div>
        <div class="cg-frame__grid">${'<i class="cg-slot"></i>'.repeat(N)}</div>
      </div>
      <div class="cg-cards" aria-hidden="true">
        ${Array.from({ length: N }, (_, i) => `<div class="cg-card">${post(i)}<i class="cg-card__tile" style="--tc:${i % 4};--tr:${Math.floor(i / 4)}"></i></div>`).join('')}
      </div>
      <div class="cg-bits" aria-hidden="true">
        <p class="cg-bit cg-bit--q">${t('sh.q1')}</p>
        <p class="cg-bit cg-bit--q cg-bit--me">${t('sh.q2')}</p>
        <p class="cg-bit cg-bit--chip"><i class="cg-av"></i><i class="cg-ln"></i><b>${t('sh.follow')}</b></p>
        <p class="cg-bit cg-bit--like">${IC.heart}<b>${api.digits('214')}</b></p>
        <p class="cg-bit cg-bit--views">${IC.eye}<b>${api.digits('1280')}</b></p>
        <p class="cg-bit cg-bit--thumb">${IC.thumb}<b>${api.digits('87')}</b></p>
        <p class="cg-bit cg-bit--chip cg-bit--dark"><i class="cg-av"></i><i class="cg-ln"></i></p>
      </div>
    </div>
  </div>`);
  el.appendChild(root);
  const space = root.firstElementChild;
  const frame = root.querySelector('.cg-frame');
  const chrome = [root.querySelector('.cg-frame__hd'), root.querySelector('.cg-frame__chips')];
  const slots = [...root.querySelectorAll('.cg-slot')];
  const cards = [...root.querySelectorAll('.cg-card')].map((node, i) => ({ node, post: node.firstElementChild, tile: node.lastElementChild, i }));
  const bits = [...root.querySelectorAll('.cg-bit')].map((node, i) => ({ node, i }));

  let p = 0, time = 0, ready = false, pending = true, shown = N;
  let ptrX = 0, ptrY = 0, curX = 0, curY = 0;
  let W = 1, H = 1;

  // Geometry is read here only: on build and when the stage changes size.
  function measure() {
    const base = space.getBoundingClientRect();
    W = base.width; H = base.height;
    if (W < 2 || H < 2) return;
    const fr = frame.getBoundingClientRect();
    const fx = fr.left - base.left + fr.width / 2, fy = fr.top - base.top + fr.height / 2;
    const wide = W > H;
    const dir = api.rtl ? -1 : 1;
    const copy = el.parentNode.querySelector('.w-shift__copy');
    const copyTop = copy ? copy.getBoundingClientRect().top - base.top : H * 0.6;
    shown = 0;
    for (const c of cards) {
      const r = slots[c.i].getBoundingClientRect();
      c.on = r.width > 1;
      c.node.hidden = !c.on;
      if (!c.on) continue;
      shown++;
      c.w = r.width; c.h = r.height;
      c.ox = r.left - base.left; c.oy = r.top - base.top;
      c.node.style.width = `${r.width.toFixed(1)}px`; c.node.style.height = `${r.height.toFixed(1)}px`;
      c.node.style.setProperty('--cw', `${r.width.toFixed(1)}px`);
      // Scattered pose: a loose ring around where the page will form, at different depths and tilts.
      const a = (c.i / N) * Math.PI * 2 + rnd(c.i, 1) * 0.9, rad = 0.62 + rnd(c.i, 2) * 0.5;
      const rx = (wide ? fr.width * 0.92 : W * 0.56) * rad, ry = (wide ? fr.height * 0.78 : fr.height * 0.6) * rad;
      c.cx = fx + Math.cos(a) * rx - r.width / 2 + (wide ? -dir * W * 0.06 : 0);
      c.cy = fy + Math.sin(a) * ry - r.height / 2;
      c.cz = -380 + rnd(c.i, 3) * 520;
      c.rx = (rnd(c.i, 4) - 0.5) * 50; c.ry = (rnd(c.i, 5) - 0.5) * 64; c.rz = (rnd(c.i, 6) - 0.5) * 40;
      c.cs = (wide ? 1.0 : 1.12) + rnd(c.i, 7) * 0.4;
      // Keep every loose post where it can be seen: under the bar, inside the stage, and never on the copy.
      const hw = (r.width * c.cs) / 2, hh = (r.height * c.cs) / 2;
      let mx = c.cx + r.width / 2, my = c.cy + r.height / 2;
      mx = clamp(mx, wide ? (dir > 0 ? W * 0.32 + hw : hw * 0.6) : hw * 0.45, wide ? (dir > 0 ? W - hw * 0.6 : W * 0.68 - hw) : W - hw * 0.45);
      const beside = wide && (dir > 0 ? mx - hw > W * 0.56 : mx + hw < W * 0.44);
      my = clamp(my, 62 + hh, Math.max(62 + hh, (beside ? copyTop + H * 0.1 : copyTop - 16) - hh));
      c.cx = mx - r.width / 2; c.cy = my - r.height / 2;
      c.from = 0.1 + 0.028 * c.i;
    }
    // Nearer loose posts paint over farther ones (the cards share no 3D space, see world.css).
    [...cards].filter((c) => c.on).sort((a, b) => a.cz - b.cz).forEach((c, k) => { c.rank = k + 1; });
    for (const b of bits) {
      const a = (b.i / bits.length) * Math.PI * 2 + 0.5 + rnd(b.i, 11) * 0.8, rad = 0.82 + rnd(b.i, 12) * 0.34;
      const rx = (wide ? fr.width * 0.74 : W * 0.44) * rad, ry = (wide ? fr.height * 0.7 : fr.height * 0.62) * rad;
      b.cx = fx + Math.cos(a) * rx; b.cy = fy + Math.sin(a) * ry;
      b.cx = clamp(b.cx, wide && dir > 0 ? W * 0.34 : 70, wide && dir < 0 ? W * 0.66 : W - 70);
      b.cy = clamp(b.cy, 84, Math.max(84, copyTop - 34));
      b.cz = -120 + rnd(b.i, 13) * 320;
      b.rz = (rnd(b.i, 14) - 0.5) * 26; b.ry = (rnd(b.i, 15) - 0.5) * 40;
      // They drift a little toward the page and are gone before the first post lands.
      b.tx = lerp(b.cx, fx, 0.3); b.ty = lerp(b.cy, fy, 0.3);
    }
    ready = true; pending = true;
  }

  function apply() {
    if (!ready) return;
    pending = false;
    const drift = api.reduced ? 0 : 1;
    // A little head movement while the pieces are still loose: near and far pieces shift by their depth.
    const tilt = 1 - smooth(0.2, 0.7, p);
    const px = curX * 0.056 * tilt, py = curY * 0.042 * tilt;
    for (const c of cards) {
      if (!c.on) continue;
      const e = out3(clamp((p - c.from) / 0.38));
      const loose = 1 - e;
      const wob = drift * loose;
      const z = c.cz * loose;
      const x = lerp(c.cx, c.ox, e) + Math.sin(time * (0.35 + c.i * 0.04) + c.i * 2.1) * 9 * wob + z * px;
      const y = lerp(c.cy, c.oy, e) + Math.cos(time * (0.3 + c.i * 0.05) + c.i * 1.3) * 11 * wob + z * py;
      // A landed tile stays under every post that is still on its way.
      const layer = e > 0.995 ? 0 : c.rank;
      if (layer !== c.layer) { c.layer = layer; c.node.style.zIndex = layer; }
      const tw = Math.sin(time * 0.4 + c.i) * 3 * wob;
      c.node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${z.toFixed(1)}px) rotateX(${(c.rx * loose).toFixed(2)}deg) rotateY(${(c.ry * loose + tw).toFixed(2)}deg) rotateZ(${(c.rz * loose).toFixed(2)}deg) scale(${lerp(c.cs, 1, e).toFixed(3)})`;
      const k = smooth(0.6, 0.97, e);
      // The real tile fades in over the post; the post stays solid underneath until it is covered.
      c.post.style.opacity = k > 0.995 ? '0' : '1';
      c.tile.style.opacity = k.toFixed(3);
      // Posts deep in the dark are dimmer; they brighten as they come forward into the page.
      c.node.style.opacity = lerp(0.5 + 0.5 * clamp((c.cz + 380) / 420), 1, smooth(0, 0.5, e)).toFixed(3);
    }
    const gone = smooth(0.06, 0.27, p);
    for (const b of bits) {
      const e = out3(clamp((p - 0.1 - b.i * 0.02) / 0.42));
      const loose = 1 - e, wob = drift * loose;
      const z = b.cz * loose;
      const x = lerp(b.cx, b.tx, e) + Math.sin(time * (0.3 + b.i * 0.05) + b.i) * 8 * wob + z * px;
      const y = lerp(b.cy, b.ty, e) + Math.cos(time * (0.34 + b.i * 0.04) + b.i * 1.7) * 9 * wob + z * py;
      b.node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${z.toFixed(1)}px) translate(-50%,-50%) rotateY(${(b.ry * loose).toFixed(2)}deg) rotateZ(${(b.rz * loose).toFixed(2)}deg) scale(${lerp(1, 0.6, e).toFixed(3)})`;
      b.node.style.opacity = (1 - gone).toFixed(3);
    }
    const page = smooth(0.1, 0.36, p);
    frame.style.setProperty('--page', page.toFixed(3));
    const chromeIn = smooth(0.32, 0.56, p);
    for (const c of chrome) { c.style.opacity = chromeIn.toFixed(3); c.style.transform = `translate3d(0,${((1 - chromeIn) * 8).toFixed(1)}px,0)`; }
    if (!root.classList.contains('is-ready')) root.classList.add('is-ready');
  }

  const ro = new ResizeObserver(() => { measure(); if (api.reduced) apply(); });
  ro.observe(el);
  // The sprites are fetched when the beat is near, not with the entrance.
  api.inView(el, () => {
    root.style.setProperty('--posts', `url("${media('posts.webp')}")`);
    root.style.setProperty('--tiles', `url("${media('tiles.webp')}")`);
  }, { margin: '200% 0px 200% 0px', threshold: 0 });
  if (api.finePointer) {
    api.on(el, 'pointermove', (e) => { if (e.pointerType === 'mouse') { ptrX = (e.clientX / innerWidth) * 2 - 1; ptrY = (e.clientY / innerHeight) * 2 - 1; } }, { passive: true });
    api.on(el, 'pointerleave', () => { ptrX = ptrY = 0; }, { passive: true });
  }
  api.loop(el, (dt) => {
    const loose = p < 0.74 && !api.reduced;
    if (loose) { time += dt; curX += (ptrX - curX) * Math.min(1, dt * 4); curY += (ptrY - curY) * Math.min(1, dt * 4); }
    if (pending || loose) apply();
  });

  return {
    setProgress(v) { p = v; pending = true; if (api.reduced) apply(); },
    destroy() { ro.disconnect(); },
  };
}
