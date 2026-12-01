// World kit: renders the fixed seven-part world template from a declarative config, so every world
// shares one structure, one type system and one motion language. A world supplies its strings, its
// 3D stage(s), its problem->solution visual and its recreated product UI; the kit does the rest.
//
//   1 entrance   stage (3D) + kicker, title, one plain sentence
//   2 shift      problem -> solution, pinned and scroll-driven
//   3 numbers    3-4 big animated numbers
//   4 theatre    recreated product UI in a device, copy steps beside it (pinned scene on mobile)
//   5 role       what I did, in 2-3 lines
//   6 hood       collapsed technical-challenge rows
//   7 next       the Frame grows into the next world
import { Scroller } from './scroll.js';
import { tick, clamp, smooth, lerp, easeOutExpo, easeInOutCubic } from './ticker.js';

export const defineWorld = (cfg) => cfg;

/** Proportions of the Frame per world shape: ar = width / height, long = longer side as a share of the viewport's shorter side, r = corner radius as a share of the shorter side of the frame. */
export const SHAPES = {
  phone: { ar: 0.47, long: 0.58, r: 0.15 },
  tile: { ar: 1, long: 0.44, r: 0.24 },
  disc: { ar: 1, long: 0.44, r: 0.5 },
  browser: { ar: 1.6, long: 0.72, r: 0.045 },
  canvas: { ar: 1.34, long: 0.68, r: 0.02 },
  booklet: { ar: 0.74, long: 0.52, r: 0.05 },
  pill: { ar: 3.2, long: 0.78, r: 0.5 },
  parcel: { ar: 1.3, long: 0.56, r: 0.05 },
};

/** Pixel rect of a shape centred in a viewport. */
export function shapeRect(shape, vw, vh, cy = 0.5) {
  const s = SHAPES[shape] || SHAPES.tile;
  const m = Math.min(vw, vh);
  let w, h;
  if (s.ar >= 1) { w = Math.min(s.long * m * 1.15, vw * 0.84); h = w / s.ar; }
  else { h = Math.min(s.long * vh, vh * 0.6); w = h * s.ar; if (w > vw * 0.8) { w = vw * 0.8; h = w / s.ar; } }
  const left = (vw - w) / 2, top = vh * cy - h / 2;
  return { left, top, width: w, height: h, right: left + w, bottom: top + h, radius: Math.min(w, h) * s.r };
}

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const range = (n) => Array.from({ length: n }, (_, i) => i);
const ARROW = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 12H5m0 0 6-6m-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * Build a world inside its layer (the scroll container).
 * env: { t, has, num, digits, lang, rtl, reduced, isMobile, finePointer, gl, base, meta, next, onBack, goNext, langSwitch(), toast }
 */
export function mountWorld(layer, cfg, env) {
  const id = cfg.id;
  const key = (k) => (k.startsWith('w.') || k.startsWith('core.') ? k : `${id}.${k}`);
  const t = (k, v) => env.t(key(k), v);
  const has = (k) => env.has(key(k));
  const media = (p) => new URL(p, env.base).href;
  const cleanups = [];
  const scroller = new Scroller(layer);
  scroller.setActive(false);
  let open = false;
  const loops = new Set();
  let untick = null;
  const syncTick = () => {
    const run = open && [...loops].some((l) => l.on);
    if (run && !untick) untick = tick((dt, time) => { for (const l of loops) if (l.on) l.fn(dt, time); });
    else if (!run && untick) { untick(); untick = null; }
  };

  const pal = { ...env.meta, ...(cfg.palette || {}) };
  const root = el(`<article class="w w--${id} w--${pal.tone || 'dark'}" data-world="${id}" lang="${env.lang}"></article>`);
  const css = root.style;
  css.setProperty('--g', pal.ground);
  css.setProperty('--ink', pal.ink);
  css.setProperty('--ac', pal.accent);
  if (pal.ground2) css.setProperty('--g2', pal.ground2);
  if (pal.ink2) css.setProperty('--ink2', pal.ink2);
  if (pal.accentInk) css.setProperty('--ac-ink', pal.accentInk);
  if (pal.line) css.setProperty('--line', pal.line);

  // ---- API handed to the world's own builders ---------------------------------------------------
  const api = {
    id, t, has, media, root, layer, scroller,
    num: env.num, digits: env.digits, lang: env.lang, rtl: env.rtl,
    reduced: env.reduced, isMobile: env.isMobile, finePointer: env.finePointer,
    el,
    /** addEventListener that is removed when the world is destroyed. */
    on(target, type, fn, opts) { target.addEventListener(type, fn, opts); cleanups.push(() => target.removeEventListener(type, fn, opts)); },
    /** Register a WebGL stage on the shared renderer. See gl.stage(). */
    stage(node, factory, opts = {}) { const h = env.gl.stage(node, factory, { ...opts, layer: id }); cleanups.push(() => h.dispose()); return h; },
    /** Scroll-driven progress (0..1) for a tall section with a sticky child. k = easing rate (0 = raw). */
    pin(node, onProgress, k = 8) { return scroller.add(node, { type: 'pin', k, onProgress }); },
    /** Progress (0..1) from a section entering the viewport to leaving it. */
    through(node, onProgress, k = 0) { return scroller.add(node, { type: 'through', k, onProgress }); },
    /** Run fn once (or on every change with once:false) when node is on screen. */
    inView(node, fn, { once = true, threshold = 0.25, margin = '0px' } = {}) {
      const o = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) { fn(true, e); if (once) o.disconnect(); } else if (!once) fn(false, e); } }, { root: layer, threshold, rootMargin: margin });
      o.observe(node); cleanups.push(() => o.disconnect()); return o;
    },
    /** Per-frame callback on the shared ticker that only runs while the world is open and `node` is on screen. */
    loop(node, fn) {
      const l = { fn, on: false };
      loops.add(l);
      const o = new IntersectionObserver(([e]) => { l.on = e.isIntersecting; syncTick(); }, { root: layer });
      o.observe(node); cleanups.push(() => { o.disconnect(); loops.delete(l); });
      return { stop: () => { l.on = false; loops.delete(l); syncTick(); } };
    },
    /** Tween on the shared ticker: { from = 0, to = 1, duration = 600 (ms), ease = easeOutExpo, onUpdate(v), onComplete() }. Returns stop(). */
    tween({ from = 0, to = 1, duration = 600, ease = easeOutExpo, onUpdate, onComplete } = {}) {
      if (env.reduced) { onUpdate && onUpdate(to); onComplete && onComplete(); return () => {}; }
      let time = 0;
      const stop = tick((dt) => {
        time += dt * 1000;
        const k = Math.min(1, time / duration);
        onUpdate && onUpdate(from + (to - from) * ease(k));
        if (k >= 1) { stop(); onComplete && onComplete(); }
      });
      cleanups.push(stop);
      return stop;
    },
    /** An extra device frame (same markup the theatre uses). kind: 'phone' | 'browser'. Returns { el, screen }. */
    device(kind = 'phone', urlText = '') {
      const d = el(kind === 'browser'
        ? `<div class="w-device w-device--browser"><div class="w-device__body"><div class="w-device__bar"><i></i><i></i><i></i><span>${urlText}</span></div><div class="w-device__screen"><div class="w-ui"></div></div></div></div>`
        : `<div class="w-device w-device--phone"><div class="w-device__body"><div class="w-device__screen"><div class="w-ui"></div></div><i class="w-device__island"></i></div></div>`);
      return { el: d, screen: d.querySelector('.w-ui') };
    },
    /** Resolves on the next animation frame of the shared ticker (use it to spread heavy setup across frames). */
    nextFrame() { return new Promise((res) => { const stop = tick(() => { stop(); res(); }); }); },
    /** Count a number up inside node. opts: { prefix, suffix, decimals, duration } */
    count(node, value, opts = {}) { return countUp(node, value, opts, env); },
    toast: env.toast,
  };

  // ---- Bar --------------------------------------------------------------------------------------
  const bar = el(`<header class="w-bar"><div class="w-bar__in">
      <button class="w-back" type="button">${ARROW}<span>${t('w.back')}</span></button>
      <div class="w-bar__lang"></div>
    </div></header>`);
  bar.querySelector('.w-back').addEventListener('click', env.onBack);
  bar.querySelector('.w-bar__lang').appendChild(env.langSwitch());
  root.appendChild(bar);

  const parts = {};
  const controllers = [];

  // ---- 1. Entrance ------------------------------------------------------------------------------
  {
    const e = cfg.entrance || {};
    const poster = e.poster === false ? {} : e.poster || { m: 'media/poster-m.webp', d: 'media/poster-d.webp' };
    const sec = el(`<section class="w-entrance" data-part="entrance" style="--entrance-scroll:${e.scroll != null ? e.scroll : 70}svh">
      <div class="w-entrance__pin">
        <div class="w-stage" style="${poster.m ? `--poster-m:url('${media(poster.m)}');` : ''}${poster.d ? `--poster-d:url('${media(poster.d)}');` : ''}"></div>
        <div class="w-entrance__shade"></div>
        <div class="w-entrance__copy">
          <p class="w-kicker" data-in>${t('kicker')}</p>
          <h1 class="w-title" data-in>${t('title')}</h1>
          <p class="w-lede" data-in>${t('lede')}</p>
          ${has('proof') ? `<p class="w-proof" data-in>${t('proof')}</p>` : ''}
        </div>
        <p class="w-cue" data-in aria-hidden="true"><span>${t('w.scroll')}</span><i></i></p>
      </div>
    </section>`);
    parts.entrance = sec;
    const stageEl = sec.querySelector('.w-stage');
    const copy = sec.querySelector('.w-entrance__copy');
    const cue = sec.querySelector('.w-cue');
    const shade = sec.querySelector('.w-entrance__shade');
    if (e.shade === false) shade.style.display = 'none';
    // Long one-word titles shrink to fit the viewport (--tl = longest word, in characters).
    const titleEl = sec.querySelector('.w-title');
    titleEl.style.setProperty('--tl', Math.max(6, ...titleEl.textContent.split(/\s+/).map((x) => x.length)));
    let handle = null;
    if (e.stage) handle = api.stage(stageEl, e.stage, e.stageOpts);
    api.entranceStage = handle;
    let extra = null;
    if (e.build) extra = e.build(sec.querySelector('.w-entrance__pin'), api) || null;
    if (extra) controllers.push(extra);
    scroller.add(sec, {
      type: 'pin', k: e.k != null ? e.k : 7,
      onProgress(p) {
        if (handle) handle.setProgress(p);
        if (extra && extra.setProgress) extra.setProgress(p);
        const out = smooth(0.5, 0.92, p);
        copy.style.opacity = 1 - out;
        copy.style.transform = `translate3d(0,${(-36 * out).toFixed(1)}px,0)`;
        if (e.shade !== 'keep' && e.shade !== false) shade.style.opacity = 1 - out;
        cue.style.opacity = 1 - smooth(0, 0.12, p);
      },
    });
    root.appendChild(sec);
  }

  // ---- 2. Shift (problem -> solution) -----------------------------------------------------------
  if (cfg.shift) {
    const s = cfg.shift;
    const sec = el(`<section class="w-shift" data-part="shift" style="--shift-scroll:${s.scroll != null ? s.scroll : 200}svh">
      <div class="w-shift__pin">
        <div class="w-shift__visual"></div>
        <div class="w-shift__copy">
          <div class="w-shift__rail" aria-hidden="true"><span class="is-a">${t('shift.before.tag')}</span><i><b></b></i><span class="is-b">${t('shift.after.tag')}</span></div>
          <div class="w-shift__lines">
            <p class="w-shift__line is-before">${t('shift.before.text')}</p>
            <p class="w-shift__line is-after">${t('shift.after.text')}</p>
          </div>
        </div>
      </div>
    </section>`);
    parts.shift = sec;
    const visual = sec.querySelector('.w-shift__visual');
    const before = sec.querySelector('.is-before'), after = sec.querySelector('.is-after');
    const fill = sec.querySelector('.w-shift__rail b');
    const tagA = sec.querySelector('.is-a'), tagB = sec.querySelector('.is-b');
    let handle = null, custom = null;
    if (s.stage) handle = api.stage(visual, s.stage, s.stageOpts);
    if (s.build) custom = s.build(visual, api) || null;
    if (custom) controllers.push(custom);
    scroller.add(sec, {
      type: 'pin', k: s.k != null ? s.k : 7,
      onProgress(p) {
        if (handle) handle.setProgress(p);
        if (custom && custom.setProgress) custom.setProgress(p);
        const a = smooth(0.36, 0.5, p), b = smooth(0.5, 0.64, p);
        before.style.opacity = 1 - a;
        before.style.transform = `translate3d(0,${(-14 * a).toFixed(1)}px,0)`;
        after.style.opacity = b;
        after.style.transform = `translate3d(0,${(14 * (1 - b)).toFixed(1)}px,0)`;
        fill.style.transform = `scaleX(${p.toFixed(4)})`;
        tagA.style.opacity = lerp(1, 0.45, b);
        tagB.style.opacity = lerp(0.45, 1, b);
      },
    });
    root.appendChild(sec);
  }

  // ---- 3. Numbers -------------------------------------------------------------------------------
  if (cfg.numbers && cfg.numbers.length) {
    const sec = el(`<section class="w-numbers" data-part="numbers">
      ${has('numbers.title') ? `<h2 class="w-h2" data-reveal>${t('numbers.title')}</h2>` : ''}
      <ul class="w-numbers__list w-numbers__list--${cfg.numbers.length}">
        ${cfg.numbers.map((n, i) => `<li data-reveal style="--i:${i}"><b class="w-num" data-n="${i}"></b><span class="w-num__label">${t(n.key || `n${i + 1}`)}</span></li>`).join('')}
      </ul>
    </section>`);
    parts.numbers = sec;
    const cells = [...sec.querySelectorAll('.w-num')];
    let longest = 3;
    const nums = cfg.numbers.map((n) => ({ ...n, prefix: n.prefixKey ? t(n.prefixKey) : n.prefix, suffix: n.suffixKey ? t(n.suffixKey) : n.suffix }));
    nums.forEach((n, i) => {
      const c = cells[i];
      c.textContent = n.text ? t(n.text) : finalText(n, env);
      longest = Math.max(longest, c.textContent.length);
      if (!n.text) c.style.minWidth = `${c.textContent.length * 0.5}em`;
    });
    const listEl = sec.querySelector('.w-numbers__list');
    listEl.style.setProperty('--len', longest);
    listEl.style.setProperty('--n', cfg.numbers.length);
    api.inView(sec.querySelector('.w-numbers__list'), () => {
      nums.forEach((n, i) => { if (!n.text) countUp(cells[i], n.value, { ...n, delay: i * 110 }, env); });
    }, { threshold: 0.35 });
    root.appendChild(sec);
  }

  // ---- 4. Theatre -------------------------------------------------------------------------------
  if (cfg.theatre) {
    const th = cfg.theatre;
    const n = th.steps || 3;
    const device = th.device || 'phone';
    const deviceHTML = device === 'phone'
      ? `<div class="w-device w-device--phone"><div class="w-device__body"><div class="w-device__screen"><div class="w-ui" data-screen></div></div><i class="w-device__island"></i></div></div>`
      : device === 'browser'
        ? `<div class="w-device w-device--browser"><div class="w-device__body"><div class="w-device__bar"><i></i><i></i><i></i><span>${th.url ? t(th.url) : ''}</span></div><div class="w-device__screen"><div class="w-ui" data-screen></div></div></div></div>`
        : `<div class="w-device w-device--free"><div class="w-ui" data-screen></div></div>`;
    // The heading sits inside the body: on wide screens it shares the copy column, so the pinned scene
    // starts level with it and the device is whole on screen by the time the heading is read.
    const sec = el(`<section class="w-theatre w-theatre--${device}" data-part="theatre">
      <div class="w-theatre__body">
        <div class="w-theatre__head">
          <h2 class="w-h2" data-reveal>${t('theatre.title')}</h2>
        </div>
        <div class="w-theatre__scene"><div class="w-theatre__sceneIn">${deviceHTML}</div></div>
        <ol class="w-theatre__steps">
          ${range(n).map((i) => `<li class="w-step" data-step="${i}"><div class="w-step__in">
            <span class="w-step__n">${env.num(i + 1)}<i>/${env.num(n)}</i></span>
            <h3>${t(`theatre.s${i + 1}.t`)}</h3>
            <p>${t(`theatre.s${i + 1}.b`)}</p>
            ${has(`theatre.s${i + 1}.try`) ? `<p class="w-step__try">${t(`theatre.s${i + 1}.try`)}</p>` : ''}
          </div></li>`).join('')}
        </ol>
      </div>
    </section>`);
    parts.theatre = sec;
    const body = sec.querySelector('.w-theatre__body');
    const scene = sec.querySelector('.w-theatre__scene');
    const sceneIn = sec.querySelector('.w-theatre__sceneIn');
    const dev = sec.querySelector('.w-device');
    const screen = sec.querySelector('[data-screen]');
    const steps = [...sec.querySelectorAll('.w-step')];
    let tops = [], heights = [], cur = -1, ctl = null, bodyTop = 0, shownIn = -1;
    const theatreApi = {
      scene, sceneIn, device: dev, screen, steps,
      get step() { return cur; },
      /** Mobile "peek" layout shows part of a tall device: f = 0 shows its top, 1 its bottom. */
      focus(f) { dev.style.setProperty('--focus', clamp(f)); },
    };
    api.theatre = theatreApi;
    if (th.build) ctl = th.build(screen, api, theatreApi) || null;
    if (ctl) controllers.push(ctl);
    const setStep = (i) => {
      if (i === cur) return;
      const prev = cur; cur = i;
      steps.forEach((s, k) => s.classList.toggle('is-active', k === i));
      if (ctl && ctl.setStep) ctl.setStep(i, prev);
    };
    scroller.add(body, {
      type: 'through',
      onMeasure(_, sc) { tops = steps.map((s) => sc.offset(s)); heights = steps.map((s) => s.offsetHeight); bodyTop = sc.offset(body); },
      onProgress(p, info) {
        const anchor = info.y + info.vh * (info.vw < 900 ? 0.8 : 0.5);
        let i = 0;
        for (let k = 0; k < tops.length; k++) if (anchor >= tops[k]) i = k;
        setStep(i);
        // Wide screens: the scene rises into place while the section arrives, and is settled before it pins.
        if (info.vw >= 900 && !env.reduced) {
          const k = Math.round(smooth(0.12, 0.62, (info.y + info.vh - bodyTop) / info.vh) * 100) / 100;
          if (k !== shownIn) { shownIn = k; sceneIn.style.opacity = k; sceneIn.style.transform = k >= 1 ? '' : `translate3d(0,${((1 - k) * 9).toFixed(2)}vh,0)`; }
        } else if (shownIn !== -1) { shownIn = -1; sceneIn.style.opacity = ''; sceneIn.style.transform = ''; }
      },
    });
    root.appendChild(sec);
  }

  // ---- 5. Role ----------------------------------------------------------------------------------
  {
    const meta = range(4).map((i) => `role.m${i + 1}`).filter(has).map((k) => t(k).split('|'));
    const sec = el(`<section class="w-role" data-part="role">
      <p class="w-kicker" data-reveal>${t('w.role')}</p>
      <div class="w-role__main">
        <p class="w-role__text" data-reveal>${t('role.text')}</p>
        ${meta.length ? `<dl class="w-role__meta" data-reveal>${meta.map(([a, b]) => `<div><dt>${a}</dt><dd>${b || ''}</dd></div>`).join('')}</dl>` : ''}
      </div>
    </section>`);
    parts.role = sec;
    root.appendChild(sec);
  }

  // ---- 6. Under the hood --------------------------------------------------------------------------
  if (cfg.hood) {
    const sec = el(`<section class="w-hood" data-part="hood">
      <div class="w-hood__head">
        <h2 class="w-h2" data-reveal>${t('w.hood')}</h2>
        <p class="w-body" data-reveal>${has('hood.sub') ? t('hood.sub') : t('w.hoodSub')}</p>
      </div>
      <div class="w-hood__list">
        ${range(cfg.hood).map((i) => `<details class="w-hood__card" data-reveal style="--i:${i}">
          <summary><h3>${t(`hood.${i + 1}.t`)}</h3>${has(`hood.${i + 1}.s`) ? `<span class="w-hood__stat">${t(`hood.${i + 1}.s`)}</span>` : '<span></span>'}<i class="w-hood__icon" aria-hidden="true"></i></summary>
          <div class="w-hood__body"><p>${t(`hood.${i + 1}.b`)}</p></div>
        </details>`).join('')}
      </div>
    </section>`);
    parts.hood = sec;
    sec.querySelectorAll('details').forEach((d) => {
      d.addEventListener('toggle', () => {
        if (d.open && !env.reduced) d.querySelector('.w-hood__body').animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.16,1,0.3,1)' });
      });
    });
    root.appendChild(sec);
  }

  // ---- 7. Next world ------------------------------------------------------------------------------
  {
    const nx = env.next;
    const sec = el(`<section class="w-next" data-part="next" style="--ng:${nx.ground};--nink:${nx.ink};--nac:${nx.accent}">
      <div class="w-next__pin">
        <div class="w-next__copy">
          <p class="w-kicker">${t(nx.id ? 'w.next' : 'w.nextEnd')}</p>
          <h2 class="w-next__title" style="--tl:${Math.max(6, ...String(nx.title).split(/\s+/).map((x) => x.length))}">${nx.title}</h2>
          <p class="w-next__line">${nx.line || ''}</p>
        </div>
        <div class="w-next__portal" style="${nx.posterM ? `--poster-m:url('${nx.posterM}');` : ''}${nx.posterD ? `--poster-d:url('${nx.posterD}');` : ''}"></div>
        <div class="w-next__foot"><span>${t('w.keep')}</span><button class="w-next__btn" type="button">${nx.id ? t('w.enter') : t('w.contact')}</button></div>
      </div>
    </section>`);
    parts.next = sec;
    const portal = sec.querySelector('.w-next__portal');
    const copy = sec.querySelector('.w-next__copy');
    const foot = sec.querySelector('.w-next__foot');
    let fired = false, vw = 1, vh = 1, r0 = null;
    let rectNow = null;
    const go = () => { if (fired || !open) return; fired = true; env.goNext(rectNow); };
    sec.querySelector('.w-next__btn').addEventListener('click', go);
    scroller.add(sec, {
      type: 'pin', k: 10,
      onMeasure(_, sc) {
        vw = sc.vw; vh = sc.vh;
        // The Frame takes only the room left between the copy and the foot (offset* ignores transforms).
        const r = shapeRect(nx.shape, vw, vh, 0.6);
        const lo = copy.offsetTop + copy.offsetHeight + 28, hi = foot.offsetTop - 12;
        const f = Math.min(1, Math.max(0, hi - lo) / r.height);
        const w = r.width * f, h = r.height * f;
        r0 = { width: w, height: h, top: clamp(r.top, lo, Math.max(lo, hi - h)), radius: r.radius * f };
      },
      onProgress(p) {
        if (!r0) return;
        const e = easeInOutCubic(clamp((p - 0.22) / 0.78));
        const appear = smooth(0, 0.18, p);
        const sc0 = lerp(0.82, 1, appear);
        const w = r0.width * sc0, h = r0.height * sc0;
        const l = lerp((vw - w) / 2, 0, e), tp = lerp(r0.top + (r0.height - h) / 2, 0, e);
        const rr = lerp((vw - w) / 2, 0, e), bt = lerp(vh - (r0.top + (r0.height - h) / 2) - h, 0, e);
        const rad = lerp(r0.radius, 0, e);
        rectNow = { top: tp, left: l, right: vw - rr, bottom: vh - bt, radius: rad };
        portal.style.clipPath = `inset(${tp.toFixed(1)}px ${rr.toFixed(1)}px ${bt.toFixed(1)}px ${l.toFixed(1)}px round ${rad.toFixed(1)}px)`;
        portal.style.opacity = appear;
        const fade = 1 - smooth(0.22, 0.38, p); // gone before the growing Frame reaches it
        copy.style.opacity = fade;
        copy.style.transform = `translate3d(0,${(-40 * (1 - fade)).toFixed(1)}px,0)`;
        foot.style.opacity = 1 - smooth(0.5, 0.7, p);
        if (p >= 0.992) go();
      },
    });
    api.resetNext = () => { fired = false; };
    root.appendChild(sec);
  }

  // ---- Extras (world-specific sections) -----------------------------------------------------------
  for (const x of cfg.extras || []) {
    const sec = el(`<section class="w-extra w-extra--${x.id || 'x'}" data-part="${x.id || 'extra'}"></section>`);
    const anchor = parts[x.after];
    if (anchor) anchor.after(sec); else root.insertBefore(sec, parts.next);
    const c = x.build(sec, api) || null;
    if (c) controllers.push(c);
    parts[x.id || 'extra'] = sec;
  }

  // ---- Reveal -------------------------------------------------------------------------------------
  const revealIO = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target); }
  }, { root: layer, rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  root.querySelectorAll('[data-reveal]').forEach((n) => revealIO.observe(n));
  cleanups.push(() => revealIO.disconnect());

  layer.appendChild(root);
  if (cfg.ready) { const c = cfg.ready(api, parts) || null; if (c) controllers.push(c); }

  return {
    id, root, api, parts,
    /** Start loading the entrance scene (called when the world is about to be opened). */
    prewarm() { if (api.entranceStage) api.entranceStage.prepare(); },
    open() {
      open = true;
      api.resetNext();
      root.classList.add('is-open');
      scroller.setActive(true);
      syncTick();
      for (const c of controllers) if (c.onOpen) c.onOpen();
    },
    close() {
      open = false;
      root.classList.remove('is-open');
      scroller.setActive(false);
      syncTick();
      for (const c of controllers) if (c.onClose) c.onClose();
    },
    destroy() {
      open = false; syncTick();
      for (const c of controllers) if (c.destroy) c.destroy();
      for (const fn of cleanups) fn();
      scroller.destroy();
      env.gl.disposeLayer(id);
      root.remove();
    },
  };
}

function finalText(n, env) {
  return `${n.prefix || ''}${env.num(n.value, n.decimals ? { minimumFractionDigits: n.decimals, maximumFractionDigits: n.decimals } : undefined)}${n.suffix || ''}`;
}

function countUp(node, value, opts, env) {
  const fmt = opts.decimals ? { minimumFractionDigits: opts.decimals, maximumFractionDigits: opts.decimals } : undefined;
  const put = (v) => { node.textContent = `${opts.prefix || ''}${env.num(v, fmt)}${opts.suffix || ''}`; };
  if (env.reduced) { put(value); return; }
  const dur = (opts.duration || 1500) / 1000;
  const from = opts.from != null ? opts.from : 0;
  const pow = opts.decimals ? Math.pow(10, opts.decimals) : 1;
  let time = -(opts.delay || 0) / 1000;
  put(from);
  const stop = tick((dt) => {
    time += dt;
    if (time < 0) return;
    const k = easeOutExpo(Math.min(1, time / dur));
    put(Math.round((from + (value - from) * k) * pow) / pow);
    if (time >= dur) { put(value); stop(); }
  });
}
