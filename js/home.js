// Home (v14). The hero (who he is: name, role, headline, two buttons, beside his isometric workroom on a dark
// ground; a small scroll flies the camera into the room's monitor, whose screen becomes his intro film:
// js/fx/room.js; landed there, the film offers a fork: play it, or keep scrolling to the first signboard), then the ten worlds in travelling order and the contact section. (The four proof numbers that
// stood between the hero and the first world are gone: every number lives inside its own world.)
//
// The Frame is the signboard's picture beside every dive / visit. For five of the six major worlds it is a
// showcase (js/fx/showcase.js, v14): three phones with real screens of the app, a laptop and a phone with the live
// site, a medallion with the car. Under it stands one 3D slab (js/slab.js) on the shared renderer: what the Frame
// shows for a world without a showcase (Bazdidban's tile) and until a showcase has been built. Whenever the Frame
// changes world, that world's ground colour grows out of it as a disc and takes the whole page.
//
// A world is met in one of three ways (its tier, js/registry.js):
//   dive      the signboard with a large title, then the world's live scene takes the whole screen and the camera
//             flies into it, lingers through the captioned beats, and comes back out after the fork
//   visit     the signboard, then a short full-bleed taste of the live scene (the v9 village): a few captioned
//             beats, then a fork (enter the full world, or keep scrolling)
// Both are a sheet (scene + scrim + captions) held still while it has the screen; at the end the whole sheet
// scrolls up with the page as one piece (css position: sticky inside its spacer) and the next section follows it.
//   signpost  a work card in a grid (poster, tags line, title) that opens the world
// See js/villages/index.js for the scenes; js/fx/* for the room and its dive, the cards and the reveals.
//
// Rule for transitions: scroll only MOVES things (the page, the 3D scenes, the captions' ride, a sheet's exit).
// Anything that appears or disappears (a signboard's copy, a caption, the Frame, a scene) is a short timed fade
// started by a threshold, so no scroll position can rest on a half-faded frame.
//
// Soft snap (v14, js/fx/snap.js): the page scrolls freely, but a gesture that ends near the start of a signboard or
// of a section's first beat settles on it, and one fling is caught on the next signboard instead of running into
// its section. It only moves the page (scripted scrolls); everything else follows from the scroll position as below.
//
// Rule for state (v13): everything that is on screen is decided from the CURRENT scroll position, on every scroll
// frame, in page() -> sheet(): which sheet is on, whether it covers the Frame, who draws. Nothing depends on having
// passed through the positions in between, so a fling, End / Home, an anchor jump or a restored scroll position
// lands in the same state as a slow scroll. Only what happens INSIDE a sheet that is on (its scene's progress, its
// captions) eases toward the scroll position, and a jump lands that at once too. See "Sheets" below.
import { Scroller } from './scroll.js';
import { clamp, lerp } from './ticker.js';
import { createSlab, dimsOf } from './slab.js';
import { VILLAGES } from './villages/index.js';
import { createRoom } from './fx/room.js';
import { createCards } from './fx/cards.js';
import { reveals } from './fx/reveal.js';
import { createShowcase } from './fx/showcase.js';
import { createSnap } from './fx/snap.js';

const ARROW = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 12h15m0 0-6-6m6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DOWN = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 4v15m0 0-6-6m6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PAPER = { ground: '#F2EFE8', ink: '#16150F', accent: '#16150F', tone: 'light' };
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
// The hero is its own dark sheet (the night of his workroom; the colour is the room video's own black, css .hero).
// The top bar takes these colours while that sheet is under it.
const NIGHT = { ground: '#030304', ink: '#F3F0E9', accent: '#F3F0E9', tone: 'dark' };
const CARDS = -2;   // `active` while a grid of signpost cards has the page
// A village in viewports of scroll, measured from the moment its spacer's top edge enters at the bottom (u).
// The captions run from u = 1 + LEAD to GATE before the end; every beat and the fork take BEAT (a village may
// ask for more with `pace`). Before them the first caption rides in with the page; after them the fork rests
// for GATE. The sheet (scene, scrim, captions) crossfades in once the spacer's top edge is above VIL_IN of the
// screen (FADE ms). It is held still (css sticky) until the spacer's bottom edge reaches the bottom of the screen
// (u = H); from there the whole sheet scrolls up with the page, and the section after it takes the page at once
// (it is under the sheet, revealed as the sheet leaves). The scene hands the renderer to the Frame once the sheet
// has gone HAND of the way (the Frame stands under it; on phones it is at the top, so it is revealed late) and
// leaves its last frame behind on the sheet.
const GATE = 0.2, LEAD = 0.05, BEAT = 0.58, FADE = 420;
const VIL_IN = { m: 0.72, d: 0.5 }, HAND = { m: 0.4, d: 0.15 };
// A scroll step of more than JUMP viewports in one frame is a jump (End / Home, an anchor, a restored position):
// everything lands at once, without fades or easing. A sheet that is fading out is cut once the page has moved CUT
// viewports since the fade began (a fling: the fade would otherwise be seen over the next section).
const JUMP = 0.9, CUT = 0.6;
// A sheet's still (its poster) is the scene's first frame at the start of the visit; it is only shown while the
// visit is within POSTER_AT of its start (and a dive has landed), where the live scene's first frame matches it.
const POSTER_AT = 0.03;
// A dive is a village with more room: APPROACH viewports of flying in before the first caption, a slower pace
// while inside (DIVE_BEAT per beat unless the village sets `pace`), and EXIT viewports after the fork in which the
// camera flies back out (the fork stays on screen) before the sheet leaves.
const DIVE = { approach: 0.6, beat: 0.8, exit: 0.4 };
// A village's pace is one number for every beat and the fork, or a list with one entry per beat plus the fork
// (a beat that needs more scroll, like CG Nation's sketch-to-colour wall). Each segment still takes an equal share
// of `visit` (0..1), so a scene's own timeline is unchanged; only the scroll it takes is.
const pacesOf = (def, tier) => { const n = def.beats + 1, p = def.pace || (tier === 'dive' ? DIVE.beat : BEAT); return Array.isArray(p) ? Array.from({ length: n }, (_, k) => p[k] || BEAT) : Array(n).fill(p); };
const leadOf = (tier) => LEAD + (tier === 'dive' ? DIVE.approach : 0);
const gateOf = (tier) => GATE + (tier === 'dive' ? DIVE.exit : 0);
const villageHeight = (def, tier) => 1 + leadOf(tier) + pacesOf(def, tier).reduce((a, b) => a + b, 0) + gateOf(tier);   // in viewports
// u (viewports into the beats) -> visit 0..1, segment by segment.
function visitOf(paces, du) {
  const n = paces.length;
  if (du <= 0) return 0;
  for (let k = 0; k < n; k++) { if (du < paces[k]) return (k + du / paces[k]) / n; du -= paces[k]; }
  return 1;
}
// A dive's flight, phase by phase (u as above; uOn = where the sheet fades in, H = where it starts to leave):
//   approach  uOn .. 1 + leadOf   in 0 -> 1: the camera flies from far outside to the scene's own first framing;
//                                 the first caption stays hidden until RIDE_IN viewports before the end, then rides in
//                                 (the scrim behind the captions fades in at that point)
//   linger    the beats + fork    the scene's own progress plays (def.scene), the camera drifts slowly (drift 0 -> 1)
//   exit      H - gateOf .. H     out 0 -> 1: the camera pulls back out / up under the resting fork; then the sheet leaves
// The scene follows through ctl.setDive(far, out, drift) when it has one (a scene that is not a 3D camera, like
// Iran Gate's wheel); otherwise diveRig() carries its perspective camera around its own render. DIVE_RIG is the
// default pose at far = 1 / out = 1; a village tunes it with `dive` (js/villages/index.js).
const RIDE_IN = 0.42;
//   back  distance multiplier   lift  extra elevation (rad)   spin  orbit about the vertical (rad)   fov  fov multiplier
//   drop  moves the picture down by this share of the screen (scenes that lift theirs with a view offset for the
//         captions: far away the world is centred)   drift / driftSpin  dolly-in share / orbit across the beats
const DIVE_RIG = { back: 2.6, lift: 0.35, spin: 0.3, fov: 1, drop: 0, drift: 0.05, driftSpin: 0.04, out: { back: 2.2, lift: 0.3, spin: -0.15, fov: 1, drop: 0 } };
// The camera's pose for a flight state f = { far, out, drift } (null when it rests on the scene's own framing).
function divePose(f, c) {
  const a = f.far * f.far, o = f.out * f.out, d = f.drift;
  if (a < 1e-4 && o < 1e-4 && d < 1e-4) return null;
  return {
    back: Math.exp(a * Math.log(c.back) + o * Math.log(c.out.back)) * (1 - c.drift * d),
    lift: a * c.lift + o * c.out.lift,
    spin: a * c.spin + o * c.out.spin + d * c.driftSpin,
    fov: (1 + a * (c.fov - 1)) * (1 + o * (c.out.fov - 1)),
    drop: a * c.drop + o * c.out.drop,
  };
}
// Wraps a stage factory (js/gl.js): after the scene has placed its camera for the frame, the camera is moved
// around the scene's look-at point (ctl.target, else the origin) by the pose, the frame is drawn, and the camera
// is put back, so the scene's own logic (raycasts, billboards) never sees the flight. Scenes with setDive fly
// themselves and are returned untouched; so is anything without a perspective camera.
function diveRig(factory, fly, cfg) {
  return async (ctx) => {
    const ctl = await factory(ctx);
    if (!ctl || ctl.setDive || !(ctl.camera && ctl.camera.isPerspectiveCamera)) return ctl;
    const { Vector3, Quaternion } = ctx.THREE;
    const cam = ctl.camera, P = new Vector3(), Q = new Quaternion(), T = new Vector3(), O = new Vector3();
    const draw = ctl.render ? ctl.render.bind(ctl) : (r) => r.render(ctl.scene, cam);
    ctl.render = (r, dt, time) => {
      const p = divePose(fly, cfg);
      if (!p) { draw(r, dt, time); return; }
      P.copy(cam.position); Q.copy(cam.quaternion);
      const fov = cam.fov;
      T.copy(ctl.target || O.set(0, 0, 0));
      O.subVectors(P, T);
      const len = O.length() || 1;
      const el = Math.min(1.45, Math.asin(clamp(O.y / len, -1, 1)) + p.lift), az = Math.atan2(O.x, O.z) + p.spin, R = len * p.back;
      cam.position.set(T.x + R * Math.cos(el) * Math.sin(az), T.y + R * Math.sin(el), T.z + R * Math.cos(el) * Math.cos(az));
      cam.lookAt(T);
      const view = p.drop && cam.view && cam.view.enabled ? cam.view : null, oy = view ? view.offsetY : 0;
      if (view) view.offsetY = oy - p.drop * view.fullHeight;
      if (p.fov !== 1) cam.fov = fov * p.fov;
      if (view || p.fov !== 1) cam.updateProjectionMatrix();
      draw(r, dt, time);
      cam.position.copy(P); cam.quaternion.copy(Q);
      if (view) view.offsetY = oy;
      if (view || p.fov !== 1) { cam.fov = fov; cam.updateProjectionMatrix(); }
    };
    return ctl;
  };
}
// How the page meets a world (js/registry.js): a dive or a visit needs a village module, anything else is a signpost.
const tierOf = (w) => ((w.tier === 'dive' || w.tier === 'visit') && VILLAGES[w.id] ? w.tier : 'signpost');
const FULL_RECT = () => ({ top: 0, left: 0, right: innerWidth, bottom: innerHeight, radius: 0 });
// The owner's portrait: a file inside media/ (about 4:5). Smaller derivatives (-400, -800) sit beside it for srcset;
// the slot shows 96 px (mobile) or 148 px (desktop) wide. Set to null to fall back to his initials as a mark.
const PORTRAIT = 'portrait.webp';
const portraitImg = (alt, eager) => {
  const url = (f) => new URL(`../media/${f}`, import.meta.url).href;
  const [base, ext] = [PORTRAIT.replace(/\.[^.]+$/, ''), PORTRAIT.match(/\.[^.]+$/)[0]];
  return `<img src="${url(`${base}-400${ext}`)}" srcset="${url(`${base}-400${ext}`)} 400w, ${url(`${base}-800${ext}`)} 800w, ${url(PORTRAIT)} 1200w" sizes="(min-width: 900px) 148px, 96px" alt="${alt}" width="1200" height="1490" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
};
// TODO: confirm the Telegram handle with the owner (placeholder from the brief).
const CONTACTS = [
  { key: 'telegram', value: '@abolfazl_baghlani', href: 'https://t.me/abolfazl_baghlani', fast: true },
  { key: 'whatsapp', value: '+98 930 082 8159', href: 'https://wa.me/989300828159' },
  { key: 'email', value: 'baghlani.dev@gmail.com', href: 'mailto:baghlani.dev@gmail.com' },
  { key: 'linkedin', value: 'linkedin.com/in/a-baghlani', href: 'https://www.linkedin.com/in/a-baghlani' },
  { key: 'github', value: 'github.com/Baghlani', href: 'https://github.com/Baghlani' },
];

export async function initHome(app) {
  const { t, WORLDS, reduced } = app;
  const N = WORLDS.length;
  const shell = document.getElementById('shell');
  const home = document.getElementById('home');
  const wide = matchMedia('(min-width: 900px)');
  const face = (i) => app.mediaOf(WORLDS[i].id, 'face.webp');
  const idle = (fn, timeout = 1200) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout }) : setTimeout(fn, 200));
  let active = -1;        // -1 hero, 0..N-1 a dive or a visit, CARDS a grid of signposts, N contact
  const FIRST = Math.max(0, WORLDS.findIndex((w) => tierOf(w) !== 'signpost'));   // the world the Frame shows under the hero
  let hidden = false;
  let dwellTimer = 0, lastScroll = 0, lastY = -1, lastDir = 1;
  const landscape = matchMedia('(min-aspect-ratio: 1/1)');
  let returnTo = null;    // { id, y }: the fork a world was entered from, so leaving it lands back there

  // ---- Fixed layers: ground, Frame ----------------------------------------------------------------------
  const amb = document.createElement('div');
  amb.className = 'amb';
  amb.setAttribute('aria-hidden', 'true');
  amb.innerHTML = '<i></i>';
  shell.prepend(amb);
  const ambDot = amb.firstChild;
  const topBar = document.getElementById('top');

  const frame = document.createElement('div');
  frame.className = 'frame';
  frame.innerHTML = `<div class="frame__box">
      <div class="frame__stage"></div>
      <div class="frame__fallback"><img src="${face(0)}" alt="" decoding="async"></div>
      <div class="frame__shows"></div>
      <button type="button" class="frame__hit" tabindex="-1" aria-hidden="true"></button>
    </div>
    <p class="frame__label"><b></b><span></span></p>`;
  shell.appendChild(frame);
  const box = frame.querySelector('.frame__box');
  const stageEl = frame.querySelector('.frame__stage');
  const hit = frame.querySelector('.frame__hit');
  const label = frame.querySelector('.frame__label');
  const fallback = frame.querySelector('.frame__fallback');
  const fallbackImg = fallback.querySelector('img');

  // The villages' sheets live inside their spacers in the list (sticky, above the Frame: css .vil).

  // ---- The fx layer (js/fx): the room and its dive, the cards, masked headings -------------------------------
  // The room's media is kept across re-renders (a language change only moves it into the new markup).
  let heroOn = null, heroOver = null;
  const room = createRoom({ reduced, media: (f) => new URL(`../media/${f}`, import.meta.url).href, onState: () => setBarName(room.diving || !heroOn) });
  const cardFx = createCards({ reduced, media: app.mediaOf });
  let unreveal = null;

  const slab = createSlab({ worlds: WORLDS, faceURL: (id) => app.mediaOf(id, 'face.webp'), reduced });
  // The showcases stand over the slab inside the Frame's box; syncShow() (below) decides which one is on.
  const shows = createShowcase({
    host: frame.querySelector('.frame__shows'),
    c: { t, num: app.num, digits: app.digits, lang: app.getLang, rtl: app.isRTL, media: app.mediaOf },
    onReady: () => { syncShow(); },
  });

  // ---- Villages ------------------------------------------------------------------------------------------
  let villages = [];      // one per village world, in travelling order
  let openVillage = null; // the village whose layer is on screen
  function disposeVillages() {
    for (const v of villages) {
      clearTimeout(v.fullTimer); clearTimeout(v.leaveTimer); clearTimeout(v.liveTimer);
      if (v.ctl && v.ctl.destroy) v.ctl.destroy();
      if (v.handle) v.handle.dispose();
    }
    villages = []; openVillage = null;
    for (const el of home.querySelectorAll('.vil')) el.remove();
  }
  // An optional line of copy: nothing is rendered when the key is missing or empty.
  const opt = (key, cls) => { const s = t(key); return s && s !== key ? `<p class="${cls}">${s}</p>` : ''; };
  function buildVillages() {
    disposeVillages();
    WORLDS.forEach((w, i) => {
      const def = VILLAGES[w.id];
      const tier = tierOf(w);
      if (tier === 'signpost') return;
      const n = def.beats;
      const next = WORLDS[i + 1];
      const name = t(`p.${w.id}.title`);
      const el = document.createElement('section');
      el.className = `vil vil--${w.id} vil--${w.tone} vil--${tier}`;
      el.dataset.id = w.id;
      el.setAttribute('aria-label', name);
      el.style.cssText = `--fg:${w.ink};--bg:${w.ground};--ac:${w.accent}`;
      el.innerHTML = `
        <div class="vil__stage"></div>
        <div class="vil__veil"></div>
        ${def.shade === false ? '' : '<div class="vil__shade"></div>'}
        <div class="vil__custom"></div>
        <ol class="vil__beats">
          ${Array.from({ length: n }, (_, k) => `<li class="vil__beat">
            <p class="vil__where"><b>${name}</b><span>${app.num(k + 1)}<i>/${app.num(n)}</i></span></p>
            <h3 class="rv">${t(`v.${w.id}.b${k + 1}.t`)}</h3>
            ${opt(`v.${w.id}.b${k + 1}.b`, 'vil__body')}
            ${opt(app.finePointer && t(`v.${w.id}.b${k + 1}.try.fine`) !== `v.${w.id}.b${k + 1}.try.fine` ? `v.${w.id}.b${k + 1}.try.fine` : `v.${w.id}.b${k + 1}.try`, 'vil__try')}
          </li>`).join('')}
          <li class="vil__beat vil__fork">
            <p class="vil__where"><b>${name}</b></p>
            <h3>${t(`v.${w.id}.fork`)}</h3>
            <a class="btn btn--solid" href="#/${w.id}" data-open="${w.id}" data-fork>${t('village.enter', { name })}${ARROW}</a>
            <p class="vil__on">${next ? t('village.on', { name: t(`p.${next.id}.title`) }) : t('village.onEnd')}${DOWN}</p>
          </li>
        </ol>`;
      home.querySelector(`.vspace[data-v="${w.id}"]`).appendChild(el);
      const v = {
        i, id: w.id, w, def, el, n, tier,
        stageEl: el.querySelector('.vil__stage'), custom: el.querySelector('.vil__custom'),
        beats: [...el.querySelectorAll('.vil__beat')], shown: [], spacer: null,
        top: 0, h: 1, on: false, full: false, cover: false, hand: false, barOver: false, leaving: false, leaveY: 0, fullTimer: 0, leaveTimer: 0, live: false, liveTimer: 0, liveWait: 0, visit: 0, beat: -2, ride: 0, beatsEl: el.querySelector('.vil__beats'),
        handle: null, loading: null, failed: false, ctl: null, stageCbs: [],
        // A dive's flight (see DIVE_RIG): far 1 = still outside, out 1 = flown out, drift 0..1 across the beats.
        fly: { far: tier === 'dive' && !reduced ? 1 : 0, out: 0, drift: 0 }, flyKey: '', clear: null,
        // The still: veil = the stage has no picture of its own yet (ground colour, plus the poster when it matches).
        veil: null, poster: null, posterKey: '', posterReady: false,
        paces: pacesOf(def, tier),
        rig: tier === 'dive' ? { ...DIVE_RIG, ...(def.dive || {}), out: { ...DIVE_RIG.out, ...((def.dive && def.dive.out) || {}) } } : null,
      };
      // What a village module gets (see js/villages/index.js).
      v.c = {
        id: w.id, world: w, root: el, custom: v.custom, stageEl: v.stageEl, beats: v.beats,
        t: (k, vars) => t(`v.${w.id}.${k}`, vars), T: t, num: app.num, digits: app.digits,
        lang: app.getLang(), rtl: app.isRTL(), reduced, isMobile: app.isMobile, finePointer: app.finePointer,
        wide: () => wide.matches,
        media: (file) => app.mediaOf(w.id, file),
        onStage(fn) { v.stageCbs.push(fn); if (v.handle && v.handle.ready) fn(v.handle.ctl, v.handle); },
        invalidate() { if (v.handle) v.handle.invalidate(); },
        toast: app.toast,
      };
      v.ctl = (def.build && def.build(v.c)) || null;
      villages.push(v);
    });
  }
  // The world's own entrance scene, unless the village brings its own stage.
  async function stageSource(v) {
    if (v.def.stage) return v.def.stage(v.c);
    const cfg = (await import(new URL(`../worlds/${v.id}/world.js`, import.meta.url).href)).default;
    return { factory: cfg.entrance.stage, opts: cfg.entrance.stageOpts };
  }
  // Build a village's scene. Only ever started from a pause in scrolling; at most two are kept.
  function prepareVillage(v) {
    if (!v || v.handle || v.loading || v.failed) return v ? v.loading : null;
    const held = villages.filter((o) => o.handle && o !== v);
    while (held.length >= 2) {
      const far = held.filter((o) => !o.on).sort((a, b) => Math.abs(b.i - v.i) - Math.abs(a.i - v.i))[0];
      if (!far) break;
      far.handle.dispose(); far.handle = null;
      syncVeil(far);
      held.splice(held.indexOf(far), 1);
    }
    v.loading = (async () => {
      try {
        const { gl } = await app.gl();
        if (!gl.available) { v.failed = true; return; }
        const src = await stageSource(v);
        if (!villages.includes(v)) return;
        const factory = v.rig ? diveRig(src.factory, v.fly, v.rig) : src.factory;
        // keep: when the scene hands the renderer back (half way out, or faded out) its last frame stays on the sheet.
        // onShown: the stage gained or lost a picture of its own (its first live frame, the frame it leaves behind).
        const handle = gl.stage(v.stageEl, factory, { ...(src.opts || {}), layer: 'index', manual: true, keep: true, onShown: () => syncVeil(v) });
        v.handle = handle;
        await handle.prepare();
        if (!villages.includes(v) || v.handle !== handle) { handle.dispose(); return; }
        if (!handle.ready) { v.failed = true; v.handle = null; handle.dispose(); return; }
        handle.setProgress(sceneAt(v));
        if (v.rig) flyScene(v);
        for (const fn of v.stageCbs) fn(handle.ctl, handle);
        if (v.on && v.live) handle.force(true);
      } catch (err) { v.failed = true; console.error(`[village] ${v.id} stage failed`, err); }
      finally { v.loading = null; syncVeil(v); }
    })();
    return v.loading;
  }
  const sceneAt = (v) => { const [a, b] = v.def.scene || [0, 0.9]; return lerp(a, b, v.visit); };
  // Hand a dive's flight to its scene: a scene that flies itself gets setDive, the rig reads v.fly on its own.
  const flyScene = (v) => {
    const c = v.handle && v.handle.ready ? v.handle.ctl : null;
    if (!c) return;
    if (c.setDive) c.setDive(v.fly.far, v.fly.out, v.fly.drift);
    v.handle.invalidate();
  };
  // ---- Stills (posters) ------------------------------------------------------------------------------------
  // Each sheet has a veil over its stage (css .vil__veil): the world's ground colour, and on it the poster, a
  // capture of the village's own first live frame (tools/village-poster.mjs -> worlds/<id>/media/vposter-*.webp,
  // one per orientation and page direction, because the scenes frame themselves by both).
  //   veil    on exactly while the stage has no picture of its own (no live frame yet, no frame left behind): the
  //           renderer reports that (gl opts.onShown), so a veil can never stay over a live scene, and the live
  //           scene is uncovered (a timed fade of the veil) only once its first frame has really been drawn
  //   poster  shown on the veil only where it matches the frame the scene will open with: the visit is at its
  //           start (and a dive has landed). Anywhere else the veil is the plain ground colour.
  // The file is fetched ahead of time (this sheet's and the next one's, at rest: settled()) and put on the veil
  // only once it has been decoded, so it never appears half loaded.
  const posterURL = (v) => app.mediaOf(v.id, `vposter-${landscape.matches ? 'd' : 'm'}${app.isRTL() ? '-rtl' : ''}.webp`);
  function loadPoster(v) {
    const url = posterURL(v);
    if (v.posterKey === url) return;
    v.posterKey = url; v.posterReady = false;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    (img.decode ? img.decode() : new Promise((res, rej) => { img.onload = res; img.onerror = rej; })).then(() => {
      if (v.posterKey !== url || !villages.includes(v)) return;
      v.el.style.setProperty('--poster', `url('${url}')`);
      v.posterReady = true;
      syncVeil(v);
    }).catch(() => { /* no still for this view: the veil stays the plain ground colour */ });
  }
  function syncVeil(v) {
    if (!villages.includes(v)) return;
    const veil = !(v.handle && v.handle.shown);
    if (veil !== v.veil) { v.veil = veil; v.el.classList.toggle('is-veil', veil); }
    const landed = v.tier !== 'dive' || reduced || (v.fly.far < 0.001 && v.fly.out < 0.001);
    // Without WebGL the still is all there is: it stays for the whole visit.
    const poster = v.posterReady && landed && (v.failed || v.visit <= POSTER_AT);
    if (poster !== v.poster) { v.poster = poster; v.el.classList.toggle('is-poster', poster); }
  }

  function render() {
    // The worlds in page order: a dive / visit is a stop followed by its scene's spacer; neighbouring signposts share a grid.
    const parts = [];
    let run = null;
    WORLDS.forEach((w, i) => {
      const tier = tierOf(w);
      if (tier === 'signpost') { if (!run) { run = []; parts.push({ cards: run }); } run.push(i); } else { run = null; parts.push({ stop: i, tier }); }
    });
    let firstCards = true;
    const stopHTML = (i, tier) => {
      const w = WORLDS[i], vil = VILLAGES[w.id], name = t(`p.${w.id}.title`);
      return `<li class="stop stop--village stop--${tier}" data-i="${i}" style="--fg:${w.ink};--bg:${w.ground};--ac:${w.accent}">
            <div class="stop__copy">
              <p class="stop__meta"><span class="stop__n">${t('index.of', { n: app.num(i + 1), total: app.num(N) })}</span><span class="stop__tag">${t(`p.${w.id}.tag`)}</span></p>
              <h3 class="stop__title" style="--tl:${Math.max(6, ...name.split(/\s+/).map((x) => x.length))}"><a class="rv" href="#/${w.id}" data-open="${w.id}" data-stop="${i}">${name}</a></h3>
              <p class="stop__line">${t(`p.${w.id}.line`)}</p>
              <p class="stop__cue">${t(tier === 'dive' ? 'dive.cue' : 'village.cue')}${DOWN}</p>
            </div>
          </li><li class="vspace" data-v="${w.id}" style="height:${(villageHeight(vil, tier) * 100).toFixed(0)}svh"></li>`;
    };
    const cardsHTML = (list) => {
      const head = firstCards ? `<h3 class="cards__title rv" id="cards-title">${t('cards.title')}</h3>` : '';
      firstCards = false;
      return `<li class="cards" data-cards>${head}
            <ol class="cards__grid">${list.map((i) => {
              const w = WORLDS[i];
              return `<li class="card" data-card="${i}" style="--fg:${w.ink};--bg:${w.ground};--ac:${w.accent}"><a href="#/${w.id}" data-open="${w.id}">
                <span class="card__pic"><img class="card__img" src="${app.mediaOf(w.id, 'card.webp')}" alt="" width="1120" height="700" loading="lazy" decoding="async"></span>
                <span class="card__tag">${t(`p.${w.id}.tag`)}</span>
                <span class="card__title">${ARROW}<b>${t(`p.${w.id}.title`)}</b></span>
                <span class="card__line">${t(`p.${w.id}.line`)}</span></a></li>`;
            }).join('')}</ol>
          </li>`;
    };
    home.innerHTML = `
      <section class="hero" id="hero">
        <div class="hero__pin">
          <div class="hero__slot" role="img" aria-label="${t('hero.room')}"><div data-slot="room"></div></div>
          <div class="hero__head">
            <p class="hero__me"><b>${t('hero.name')}</b><span>${t('me.line')}</span></p>
            <h1 class="hero__title rv">${t('hero.title')}</h1>
            <p class="hero__sub">${t('hero.sub')}</p>
          </div>
          <div class="hero__acts">
            <a class="btn btn--solid hero__go" href="#hero" data-go="dive">${t('hero.cta')}${DOWN}</a>
            <a class="hero__talk" href="#contact" data-go="contact">${t('hero.cta2')}</a>
          </div>
          <div class="hero__reel" role="group" aria-label="${t('reel.title')}">
            <div data-slot="screen"></div>
            <h2 class="hero__phrase">${t('reel.phrase')}</h2>
            <button type="button" class="hero__play"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg><b>${t('reel.play')}</b><small>${t('reel.len')}</small></button>
            <a class="hero__skip" href="#worlds-index" data-go="index">${t('reel.skip')}${DOWN}</a>
            <button type="button" class="hero__close" aria-label="${t('reel.close')}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
          </div>
        </div>
      </section>
      <section class="index" id="worlds-index" aria-labelledby="index-title">
        <h2 class="sr" id="index-title">${t('index.title')}</h2>
        <ol class="stops vils">
          ${parts.map((p) => (p.cards ? cardsHTML(p.cards) : stopHTML(p.stop, p.tier))).join('')}
        </ol>
      </section>
      <section class="contact" id="contact" aria-labelledby="contact-title">
        <div class="contact__top">
          <div>
            <h2 class="contact__title rv" id="contact-title">${t('contact.title')}</h2>
            <p class="contact__lede">${t('contact.lede')}</p>
            <p class="contact__quick">
              <a class="btn btn--solid" href="${CONTACTS[0].href}" target="_blank" rel="noopener">${t('contact.qTelegram')}${ARROW}</a>
              <a class="btn btn--line" href="${CONTACTS[1].href}" target="_blank" rel="noopener">${t('contact.qWhatsapp')}${ARROW}</a>
            </p>
          </div>
          <figure class="me">
            <div class="me__pic">${PORTRAIT ? portraitImg(t('me.alt')) : `<span class="me__mono" aria-hidden="true">${t('me.mono')}</span>`}</div>
            <figcaption><b>${t('hero.name')}</b><span>${t('me.line')}</span></figcaption>
          </figure>
        </div>
        <div class="contact__cols">
          <div>
            <h3 class="contact__h">${t('contact.ways')}</h3>
            <ol class="ways">
              ${[1, 2, 3].map((k) => `<li><b>${t(`contact.w${k}.t`)}</b><span>${t(`contact.w${k}.b`)}</span></li>`).join('')}
            </ol>
          </div>
          <div>
            <h3 class="contact__h">${t('contact.reach')}</h3>
            <ul class="reach">
              ${CONTACTS.map((c) => `<li><a href="${c.href}"${c.href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>
                <span class="reach__k">${t(`contact.${c.key}`)}${c.fast ? `<em>${t('contact.fastest')}</em>` : ''}</span>
                <span class="reach__v" dir="ltr">${c.value}</span>${ARROW}</a></li>`).join('')}
            </ul>
          </div>
        </div>
        <footer class="foot">
          <details class="foot__credits"><summary>${t('foot.credits')}</summary><p>${t('foot.creditsBody')}</p></details>
          <p class="foot__made">${t('foot.made')}</p>
        </footer>
      </section>`;
    // Indexed by world: a signpost has no stop of its own (null), its card lives in a grid.
    stops = WORLDS.map((_, i) => home.querySelector(`.stops .stop[data-i="${i}"]`));
    shown = stops.map(() => null);
    cardSecs = [...home.querySelectorAll('.cards')].map((el) => ({ el, grid: el.querySelector('.cards__grid'), top: 1e9, h: 1, gridTop: 0 }));
    cards = [...home.querySelectorAll('.card')].map((el) => ({ el, i: +el.dataset.card, id: WORLDS[+el.dataset.card].id, pic: el.querySelector('.card__pic'), top: 0, h: 1 }));
    heroEl = home.querySelector('.hero');
    room.mount(heroEl);
    cardFx.set(cards);
    if (unreveal) unreveal();
    unreveal = reveals(home, { reduced, rtl: app.isRTL() });
    barName = null; heroOn = null; heroOver = null;
    buildVillages();
    for (const v of villages) v.spacer = home.querySelector(`.vspace[data-v="${v.id}"]`);
    // A stop or a grid of cards right after a sheet takes the page as soon as that sheet starts to leave: after a
    // scene's spacer, or first in the list (the sheet before it is the hero).
    afterSheet = (el) => !!(el && (!el.previousElementSibling || el.previousElementSibling.classList.contains('vspace')));
  }
  let afterSheet = () => false;
  let stops = [], shown = [], cardSecs = [], cards = [], heroEl = null, barName = null;

  function paintLabel(i) {
    const w = WORLDS[i];
    label.querySelector('b').textContent = t(`p.${w.id}.title`);
    label.querySelector('span').innerHTML = t(`p.${w.id}.tag`);
    hit.setAttribute('aria-label', `${t(`p.${w.id}.title`)}: ${t('index.enter')}`);
    hit.dataset.open = w.id;
  }
  // ---- Geometry (measured on build and resize, never per frame) ---------------------------------------
  let vh = innerHeight, vw = innerWidth, unit = 100, restCx = 0, restCy = 0;
  let stopTops = [], stopHs = [], stopAfter = [], contactTop = 1e9, heroH = 1;
  const sizeOf = (i) => { const d = dimsOf(WORLDS[i].shape); return { w: d.w * unit, h: d.h * unit, r: d.r * unit }; };
  function sizeFrame(i) {
    // The Frame's button (and the portal a world opens from) covers the showcase when one is on, else the slab's face.
    const s = (showOn && showOn === WORLDS[i].id && shows.size(showOn)) || sizeOf(i);
    for (const el of frame.classList.contains('is-3d') ? [hit] : [hit, fallback]) { el.style.width = `${s.w.toFixed(0)}px`; el.style.height = `${s.h.toFixed(0)}px`; el.style.borderRadius = `${s.r.toFixed(0)}px`; }
  }
  function measure(sc) {
    vh = sc.vh; vw = sc.vw;
    stopTops = stops.map((s) => (s ? sc.offset(s) : 1e9));
    stopHs = stops.map((s) => (s ? s.offsetHeight : 0));
    stopAfter = stops.map((s) => afterSheet(s));
    for (const c of cardSecs) { c.top = sc.offset(c.el); c.h = c.el.offsetHeight; c.after = afterSheet(c.el); }
    for (const c of cards) { c.top = sc.offset(c.pic); c.h = c.pic.offsetHeight; }
    heroH = heroEl.offsetHeight;
    contactTop = sc.offset(home.querySelector('.contact'));
    for (const v of villages) { v.top = sc.offset(v.spacer); v.h = v.spacer.offsetHeight; }
    const r = box.getBoundingClientRect();
    restCx = r.left + r.width / 2;
    restCy = r.top + r.height / 2;
    unit = Math.min(box.offsetWidth, box.offsetHeight) / 2.75;   // matches the slab camera's fit (layout size: the box may be mid-transition)
    sizeFrame(active >= 0 && active < N ? active : FIRST);
    room.measure(sc.offset(heroEl), heroH, vh);
    if (snap) snap.set(snapPoints());
  }
  // Where the page clicks into place (js/fx/snap.js): the start of every signboard (its stop's top edge at the top
  // of the screen: the sheet before it has just gone; `lim` is how far past it the next sheet comes on), and the
  // start of every section's first beat (a dive has landed, the first caption is in), and every village's own steps
  // (later beats and the sub-steps a beat plays through: pace gives each its room). No point lies inside the hero's
  // pin (its flight holds the page itself).
  function snapPoints() {
    const k = wide.matches ? 'd' : 'm', out = [];
    for (const v of villages) {
      const p = Math.ceil(stopTops[v.i]);
      out.push({ y: p, kind: 'stop', id: v.id, lim: Math.max(0, v.top - vh * VIL_IN[k] - p - 6) });
      out.push({ y: Math.ceil(v.top + (leadOf(v.tier) + 0.02) * vh), kind: 'beat', id: v.id });
      // The village's own steps (`snap`: one list of 0..1 positions per beat and the fork, js/villages/index.js).
      // A segment without a list gets one point just inside it (not the first beat: it has the point above).
      const sn = v.def.snap || [];
      let u = 1 + leadOf(v.tier);
      v.paces.forEach((pc, k) => {
        for (const l of sn[k] || (k ? [0.2] : [])) out.push({ y: Math.ceil(v.top + (u - 1 + l * pc) * vh), kind: 'step', id: v.id });
        u += pc;
      });
    }
    return out;
  }

  // ---- Ground: the page colour grows out of the Frame ---------------------------------------------------
  // A small circle is scaled up with a transform (compositor only); when it covers the viewport its
  // colour is committed to the base layer. Nothing in the document is repainted while it grows.
  let ambAnim = null, ambColor = '';
  function paint(color, instant, from) {
    if (color === ambColor) return;
    if (ambAnim) { ambAnim.cancel(); ambAnim = null; amb.style.background = ambColor; }
    ambColor = color;
    if (instant || reduced) { amb.style.background = color; return; }
    const cx = from ? from.x : restCx, cy = from ? from.y : restCy;
    const r0 = Math.max(innerWidth, innerHeight) * 0.2;
    const far = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 40;
    const at = `translate3d(${cx.toFixed(0)}px, ${cy.toFixed(0)}px, 0)`;
    ambDot.style.background = color;
    ambAnim = ambDot.animate([{ transform: `${at} scale(0.001)` }, { transform: `${at} scale(${(far / r0).toFixed(3)})` }], { duration: 900, easing: EASE, fill: 'forwards' });
    ambAnim.onfinish = () => { amb.style.background = color; if (ambAnim) ambAnim.cancel(); ambAnim = null; };
  }
  // Only the top bar and the Frame's label follow the world on show; the hero, every stop and
  // every village carry their own colours (set once), so changing world never restyles them.
  let toneOf = null, barOf = null, toneWant = PAPER;
  // The section that has the page sets the tone, except while a sheet is still under the top bar: a village's (on
  // its way out the next section already has the page, but the bar still stands on the sheet's colours), or the
  // hero's dark sheet (the first world under it already has the page).
  function setTone(w) { toneWant = w; applyTone(); }
  function applyTone() {
    const sv = villages.find((v) => v.barOver);
    shell.toggleAttribute('data-bar-sheet', !!sv || !!heroOver);
    tone(sv ? sv.w : toneWant, heroOver ? NIGHT : sv ? sv.w : toneWant);
  }
  function tone(w, bar = w) {
    if (w !== toneOf) {
      toneOf = w;
      frame.style.setProperty('--fg', w.ink); frame.style.setProperty('--bg', w.ground);
    }
    if (bar !== barOf) {
      barOf = bar;
      topBar.style.setProperty('--fg', bar.ink); topBar.style.setProperty('--bg', bar.ground);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', bar.ground);
      document.documentElement.style.backgroundColor = bar.ground;
    }
  }

  // ---- State --------------------------------------------------------------------------------------------
  function showWorld(i, instant) {
    // The slab only turns between two worlds it is seen in; next to a showcase it simply stands on its world.
    if (instant || showOn || shows.ready(WORLDS[i].id)) slab.snap(i); else slab.setWorld(i);
    paintLabel(i);
    syncShow(i);
    sizeFrame(i);
    fallback.dataset.shape = WORLDS[i].shape;
    if (!frame.classList.contains('is-3d')) fallbackImg.src = face(i);
  }
  // Which showcase is on: the one of the world the Frame stands on, once it has been built. The slab under it fades
  // out and is then taken out altogether (css .is-solo), so the renderer stops drawing it; a world without a
  // showcase gets the slab back, standing on that world.
  let showOn = null, soloTimer = 0;
  function syncShow(i = frameWorld()) {
    const id = WORLDS[i].id, on = shows.ready(id) ? id : null;
    if (on === showOn) return;
    const had = showOn;
    showOn = on;
    shows.show(on);
    frame.classList.toggle('has-show', !!on);
    clearTimeout(soloTimer);
    if (!on) frame.classList.remove('is-solo');
    else if (reduced || !frameIn) frame.classList.add('is-solo');
    else soloTimer = setTimeout(() => frame.classList.add('is-solo'), 300);
    if (had || on) slab.snap(i);
    sizeFrame(i);
  }
  function setActive(i, instant) {
    if (i === active && !instant) return;
    const prev = active;
    active = i;
    stops.forEach((s, k) => s && s.classList.toggle('is-active', k === i));
    shell.dataset.zone = i === CARDS ? 'cards' : i < 0 ? 'hero' : i >= N ? 'contact' : 'index';
    if (i >= 0 && i < N) {
      const w = WORLDS[i];
      showWorld(i, instant);
      // Leaving a village: its scene still covers the screen, so the next ground is laid at once and the scene
      // crossfades out onto it (no bloom hidden half under the fading scene).
      paint(w.ground, instant || !!(openVillage && openVillage.full));
      setTone(w);
    } else if (i === CARDS) {
      // A grid of signposts stands on paper; the Frame steps aside (syncFrame).
      paint(PAPER.ground, instant || !!(openVillage && openVillage.full));
      setTone(PAPER);
    } else if (i < 0) {
      // Under the hero's dark sheet the first world is already laid out (its ground, its Frame), so nothing has to
      // grow or turn while the sheet uncovers it.
      showWorld(FIRST, true);
      paint(WORLDS[FIRST].ground, true);
      setTone(WORLDS[FIRST]);
    } else {
      // The contact section is its own sheet of paper at the end of the page; the ground under it stays.
      setTone(PAPER);
    }
    syncFrame();
  }
  // ---- Scroll -------------------------------------------------------------------------------------------
  const scroller = new Scroller(window);
  // Soft snap: not with reduced motion (the page then scrolls natively), never while a world is open or the hero's
  // camera is flying (its own hold has the page).
  const snap = reduced ? null : createSnap({ busy: () => hidden || !!app.current || !!app.busy || room.flying, onMove: () => page(scrollY, vh) });
  let vilScenes = [];
  function wire() {
    for (const s of [...scroller.scenes]) scroller.scenes.delete(s);
    scroller.add(home.querySelector('.hero'), { type: 'exit', onMeasure: (_, sc) => measure(sc) });
    // page() comes first: it decides every sheet's state from the real scroll position before the sheets' own
    // scenes run in the same frame.
    scroller.add(home, { type: 'through', onProgress: (_, info) => page(info.y, info.vh) });
    // Inside a sheet, the scene and the captions ease toward the scroll position (the page itself is never
    // smoothed): they all read from one damped number.
    vilScenes = villages.map((v) => scroller.add(v.spacer, { type: 'through', k: reduced ? 0 : 10, onProgress: (p) => inside(v, (p * (v.h + vh)) / vh) }).scene);
  }
  // The bar carries his name whenever the hero's own name line is not on screen (the flight has begun, or the hero has left).
  function setBarName(on) { if (on !== barName) { barName = on; topBar.classList.toggle('is-bare', !on); } }

  // ---- Sheets --------------------------------------------------------------------------------------------
  // The state of one village's sheet at the page's real scroll position y: called for EVERY village on EVERY
  // scroll frame (from page()), never eased, so it cannot go stale after a jump or a fling.
  //   on       from the entrance threshold until the sheet has scrolled off the top (B <= 0). Between B = vh and
  //            B = 0 it is leaving with the page: css sticky moves it, nothing here does.
  //   cover    it covers the whole screen (the Frame under it is switched off)
  //   hand     it is far enough out for the Frame to take the renderer back
  // Geometry backs this up (css .vil): a sheet is pulled up by less than the height of its own signboard, so even
  // with the script stalled a sheet can only ever be on screen over its own signboard and its own spacer.
  function sheet(v, y, jump) {
    const T = v.top - y, B = T + v.h;
    const k = wide.matches ? 'd' : 'm';
    const on = T < vh * VIL_IN[k] && B > 0;
    if (on !== v.on) setVillageOn(v, on, T, y, jump);
    // A sheet still fading out when the page jumps or has moved on: cut it (see setVillageOn).
    else if (v.leaving && (jump || Math.abs(y - v.leaveY) > vh * CUT)) endLeave(v);
    const slide = clamp((vh - B) / vh);
    const cover = slide <= 0, hand = slide >= HAND[k];
    if (cover !== v.cover) { v.cover = cover; syncFrame(); }
    if (hand !== v.hand) { v.hand = hand; setLive(v); }
    const barOver = on && B > 64;
    if (barOver !== v.barOver) { v.barOver = barOver; applyTone(); }
  }
  // Inside a sheet that is on, at scroll position u (viewports since its spacer entered at the bottom of the
  // screen; eased, except after a jump): the scene's progress, the captions, a dive's flight.
  function inside(v, u) {
    if (!v.on) return;
    const H = v.h / vh;
    const k = wide.matches ? 'd' : 'm';
    // The visit: the beats, then the fork. The first caption rides in with the page; the fork stays where it is
    // and leaves with the sheet. A dive has its approach before u1 and its exit flight after u2 (DIVE).
    const dive = v.tier === 'dive';
    const u1 = 1 + leadOf(v.tier), u2 = H - gateOf(v.tier);
    const visit = visitOf(v.paces, u - u1);
    v.visit = visit;
    const seg = visit * (v.n + 1);
    const beat = Math.min(v.n, Math.floor(seg));
    // A dive keeps its first caption (and the scrim behind it) back for most of the approach: nothing but the flight.
    const clear = dive && u < u1 - RIDE_IN;
    setBeat(v, clear ? -1 : beat);
    if (dive) {
      if (clear !== v.clear) { v.clear = clear; v.el.classList.toggle('is-clear', clear); }
      const uOn = 1 - VIL_IN[k];
      const inP = reduced ? 1 : clamp((u - uOn) / (u1 - uOn)), outP = reduced ? 0 : clamp((u - u2) / (H - u2));
      const f = v.fly;
      f.far = 1 - inP; f.out = outP; f.drift = reduced ? 0 : visit;
      const key = `${f.far.toFixed(4)}|${f.out.toFixed(4)}|${f.drift.toFixed(4)}`;
      if (key !== v.flyKey) { v.flyKey = key; flyScene(v); if (v.ctl && v.ctl.dive) v.ctl.dive(inP, outP); }
    }
    // Only the captions ride in; the scrim behind them never moves (a moving scrim would draw its edge across the scene).
    const ride = Math.round((u < u1 ? (u1 - u) * 0.55 : 0) * vh);
    if (ride !== v.ride) {
      v.ride = ride;
      v.beatsEl.style.transform = ride ? `translate3d(0,${ride}px,0)` : '';
    }
    if (v.handle && v.handle.ready) v.handle.setProgress(sceneAt(v));
    // open: 0..1 how far into the visit the scene is from either end (1 well inside it).
    const g = 1 + gateOf(v.tier);
    if (v.ctl && v.ctl.progress) v.ctl.progress(visit, beat, seg - beat, clamp(Math.min(u / g, (H + 1 - u) / g)));
    syncVeil(v);
  }
  // Change a sheet without its fade (a jump, reduced motion, a sheet that is moving with the page).
  function instant(v) {
    const id = (v.cutId = (v.cutId || 0) + 1);
    v.el.style.transition = 'none';
    requestAnimationFrame(() => requestAnimationFrame(() => { if (v.cutId === id) v.el.style.transition = ''; }));
  }
  // A village's sheet crossfades in or out at the entrance threshold (timed, FADE ms; css .vil.is-on). At its other
  // end it is moving with the page (T < 0: scrolling back up into it, or off the top), and after a jump there is
  // nothing to crossfade from: it is switched at once.
  // While it fades out it is taken out of the flow (css .is-leaving: fixed to the screen), so the fade always
  // happens in place however far the page moves meanwhile; the fade is cut if the page jumps or moves on by more
  // than CUT viewports (sheet()). Either way endLeave() runs exactly once and puts everything away: the renderer
  // goes back to the Frame, the village closes what it had open (ctl.hide), the caption is cleared.
  function setVillageOn(v, on, T, y, jump) {
    v.on = on;
    clearTimeout(v.fullTimer); clearTimeout(v.leaveTimer);
    const t = reduced || jump || T < 0 ? 0 : FADE;
    if (!t) instant(v);
    v.el.classList.toggle('is-on', on);
    if (on) {
      v.el.classList.remove('is-leaving');
      if (!v.leaving && v.ctl && v.ctl.show) v.ctl.show();
      v.leaving = false;
      openVillage = v;
      loadPoster(v);
      syncVeil(v);
      if (!t) v.full = true; else v.fullTimer = setTimeout(() => { v.full = true; syncFrame(); setLive(v); }, t);
      syncFrame();
      setLive(v);
    } else {
      v.full = false;
      v.leaving = true; v.leaveY = y;
      if (openVillage === v) openVillage = null;
      syncFrame();
      if (t) { v.el.classList.add('is-leaving'); v.leaveTimer = setTimeout(() => endLeave(v), t); setLive(v); }
      else endLeave(v);
    }
  }
  function endLeave(v) {
    if (!v.leaving) return;
    clearTimeout(v.leaveTimer);
    v.leaving = false;
    if (v.el.classList.contains('is-leaving')) { instant(v); v.el.classList.remove('is-leaving'); }
    if (v.handle) v.handle.force(false);
    v.live = false;
    if (v.ctl && v.ctl.hide) v.ctl.hide();
    setBeat(v, -1);
    if (villages.includes(v)) setLive(v);
    syncFrame();
  }
  // Who draws: the village's scene, or the Frame. The Frame keeps the renderer until it has finished turning
  // to this world (it is still seen through the scene while that fades in, and a half-turned frozen slab would
  // look broken); the scene keeps it while it fades out, and gives it back once its sheet is HAND of the way out.
  function setLive(v) {
    const want = (v.on || v.leaving) && !v.hand;
    if (!want) v.liveWait = 0;
    const live = want && (v.leaving ? v.live : v.full || v.liveWait > 14 || slab.settled());   // after about 2 s the scene takes over regardless
    if (v.on && want && !live && !v.liveTimer) v.liveTimer = setTimeout(() => { v.liveTimer = 0; v.liveWait++; if (villages.includes(v)) setLive(v); }, 140);
    if (live !== v.live) { v.live = live; if (v.handle && v.handle.ready) v.handle.force(live); }
  }
  // One caption at a time: the one leaving fades out first, the next follows (timed in CSS, not by scroll).
  function setBeat(v, k) {
    if (k === v.beat) return;
    if (v.beat >= 0) v.beats[v.beat].classList.remove('is-on');
    if (k >= 0) v.beats[k].classList.add('is-on');
    v.beat = k;
  }
  // The Frame stands beside the stops from the end of the hero to the contact section; it is switched off
  // while a village's sheet covers the whole screen (as the sheet leaves, the Frame is uncovered under it).
  // While a village's scene has the renderer, the Frame's stage shows the frame the slab was frozen on. That frame
  // is only shown if it is the world that has the page now: after a fling or a jump it may be another world (or a
  // slab half way through its turn), and then it is hidden (css .frame.is-stale) until the slab draws again, which
  // it does standing on the right world (no turn from a picture nobody saw).
  let leave = 0, frameOff = null, frameIn = null, frameGo = false, frameStale = null;
  const frameWorld = () => (active >= 0 && active < N ? active : FIRST);
  function syncFrame() {
    const off = !!(openVillage && openVillage.full && openVillage.cover);
    if (off !== frameOff) { frameOff = off; frame.style.visibility = off ? 'hidden' : ''; }
    const on = frameGo && leave < 0.3 && active !== CARDS;
    if (on !== frameIn) { frameIn = on; frame.classList.toggle('is-in', on); }
    const f = slab.frozen;
    const stale = f !== null && f !== frameWorld();
    if (stale !== frameStale) { frameStale = stale; frame.classList.toggle('is-stale', stale); }
  }
  slab.onLive((live) => { if (live && frameStale) slab.snap(frameWorld()); syncFrame(); });

  // Loading is only ever started once scrolling has stopped. A signpost hints its world's files and, if the
  // visitor stays, builds the world so that entering is instant. A village's scene is built the same way, ahead
  // of time: the one the visitor is at (or the next one down the page) first, then its neighbour in the direction
  // of travel, each with its still, so a section's scene is normally ready before its sheet comes on. At most two
  // scenes are kept.
  const resting = () => performance.now() - lastScroll > 300;
  function settled() {
    if (hidden || app.current || app.busy) return;
    // At rest the sheets are checked once more against the scroll position (it costs nothing when all is right).
    for (const v of villages) { sheet(v, scrollY, false); syncVeil(v); }
    const here = openVillage || (active === CARDS || active >= N ? null : villages.find((v) => v.i >= Math.max(0, active)));
    if (here) {
      // The signboards' showcases are built at rest too: this world's, then the next two in the direction of travel.
      const k = villages.indexOf(here);
      [0, 1, 2].forEach((d) => { const o = villages[k + d * lastDir]; if (o) idle(() => { if (!hidden && resting()) shows.prepare(o.id); }, 400 + d * 500); });
      loadPoster(here);
      const p = prepareVillage(here);
      // ...then its neighbour in the direction the visitor is travelling.
      const next = villages[villages.indexOf(here) + lastDir] || villages[villages.indexOf(here) + 1];
      if (next) {
        loadPoster(next);
        (p || Promise.resolve()).then(() => idle(() => { if (!hidden && !app.current && resting() && villages.includes(next)) prepareVillage(next); }));
      }
    }
    if (active < 0 || active >= N) return;
    const i = active, w = WORLDS[i];
    app.prefetchWorld(w.id);
    // Building a hidden world (its stylesheets, its whole DOM) is one long task (about 240 ms on a phone profile): it runs
    // in an idle slot and only while the page is at rest, so it never lands in the middle of a scroll.
    dwellTimer = setTimeout(() => idle(() => { if (active === i && !hidden && !app.current && !app.busy && resting()) app.ensureWorld(w.id).catch(() => {}); }), openVillage ? 1600 : 650);
  }
  // Everything that depends on the page's scroll position: the active stop, each stop's copy, every sheet, the
  // Frame leaving for the contact section. Also called directly when the index is shown again after a world.
  function page(y, h, force) {
    lastScroll = performance.now();
    clearTimeout(dwellTimer);
    dwellTimer = setTimeout(settled, y < h * 0.5 ? 2400 : 320);
    // A jump (see JUMP): fades and easing are skipped, everything lands where the scroll position says.
    const jump = !!force || lastY < 0 || Math.abs(y - lastY) > h * JUMP;
    if (lastY >= 0 && y !== lastY) lastDir = y > lastY ? 1 : -1;
    lastY = y;
    if (jump) for (const sc of vilScenes) sc.cur = -1;
    const desk = wide.matches;
    const anchor = y + h * (desk ? 0.5 : 0.8);
    // A section right after a sheet takes the page as soon as the sheet starts to leave (it lies under the
    // sheet, so its ground, its Frame and its copy are ready by the time they are uncovered).
    const edge = y + h - 1;
    let i = -1, at = -1e9;
    for (let n = 0; n < stopTops.length; n++) if ((stopAfter[n] ? edge : anchor) >= stopTops[n]) { i = n; at = stopTops[n]; }
    for (const c of cardSecs) if ((c.after ? edge : anchor) >= c.top && c.top > at) { i = CARDS; at = c.top; }
    if (y + 64 >= contactTop) i = N;   // the contact sheet has reached the top bar
    // The hero is a dark sheet over the page (css .hero, above the Frame). The Frame steps in under it as soon as
    // the sheet starts to leave, so it is already standing there when the sheet uncovers it.
    frameGo = y > heroH - h;
    const on = !hidden && y < heroH, over = y < heroH - 64;
    if (on !== heroOn) { heroOn = on; room.setOnScreen(on); }
    room.scroll(y, h, jump);
    setBarName(room.diving || !on);
    if (over !== heroOver) { heroOver = over; applyTone(); }
    setActive(i, jump);
    for (const v of villages) sheet(v, y, jump);
    // A signpost's copy shows while its world has the page and there is still room for it under the Frame
    // (on phones the next section pushes it up: it steps out before it would slide behind the Frame).
    for (let n = 0; n < stops.length; n++) {
      const show = n === i && (desk || stopTops[n] + stopHs[n] - y > h * 0.78);
      if (show !== shown[n]) { shown[n] = show; if (stops[n]) stops[n].classList.toggle('is-shown', show); }
    }
    leave = clamp((y + h - contactTop) / (h * 0.55));
    syncFrame();
  }

  // ---- Interaction --------------------------------------------------------------------------------------
  const rectOfFrame = (i) => { const r = hit.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, radius: showOn === WORLDS[i].id ? 26 : sizeOf(i).r }; };
  const cardOf = (i) => cards.find((c) => c.i === i);
  const rectOfCard = (c) => { const r = c.pic.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, radius: 18 }; };
  shell.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open]');
    if (o) {
      e.preventDefault();
      if (app.busy) return;
      const i = WORLDS.findIndex((w) => w.id === o.dataset.open);
      // From a fork the visitor is already inside the scene: the world dissolves in, and leaving it lands here again.
      if (o.hasAttribute('data-fork')) { returnTo = { id: o.dataset.open, y: scrollY }; app.openWorld(o.dataset.open, { from: FULL_RECT() }); return; }
      // A signpost's card opens out of its own poster, and leaving the world lands on the card again.
      const card = o.closest('.card') && cardOf(i);
      if (card) { returnTo = { id: o.dataset.open, y: scrollY, card: true }; app.openWorld(o.dataset.open, { from: rectOfCard(card) }); return; }
      returnTo = null;
      sizeFrame(i);
      app.openWorld(o.dataset.open, { from: rectOfFrame(i) });
      return;
    }
    const g = e.target.closest('[data-go]');
    if (g) {
      e.preventDefault();
      // "Start the journey": the same as scrolling on from the hero, i.e. the dive into the monitor, where the film
      // waits with its play control (the room's flight takes over once the pin passes its threshold).
      if (g.dataset.go === 'dive') {
        const hero = home.querySelector('.hero');
        const r = hero.getBoundingClientRect();
        scrollTo({ top: Math.ceil(r.top + scrollY + (hero.offsetHeight - innerHeight) * 0.2), behavior: reduced ? 'auto' : 'smooth' });
        return;
      }
      const toContact = g.dataset.go === 'contact';
      // "See the work": to the first signboard, with the hero's sheet fully gone (the Frame stands under that sheet).
      const el = toContact ? home.querySelector('.contact') : stops.find((x) => x) || home.querySelector('.index');
      const top = Math.ceil(el.getBoundingClientRect().top + scrollY);   // a whole pixel past the edge: the sheet before it is fully gone
      room.pass();   // this scroll passes through the hero's pin on purpose: the flight must not hold it
      scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
    }
  });

  // A signboard's title is in the Tab order even while its copy is faded out: when the keyboard reaches one whose
  // stop does not have the page, the page goes there (the same landing as coming back from its world).
  shell.addEventListener('focusin', (e) => {
    const a = e.target.closest && e.target.closest('[data-stop]');
    if (!a || hidden || app.current || app.busy) return;
    const i = +a.dataset.stop;
    if (!shown[i]) jumpToStop(i);
  });

  // Jump the page (after a world, or a deep link): every damped scene lands at once instead of easing there.
  function land(top) {
    if (snap) snap.cancel();
    scrollTo({ top: Math.max(0, top), behavior: 'instant' });
    for (const s of scroller.scenes) s.cur = -1;
    page(scrollY, vh, true);
    scroller.dirty = true; scroller.wake();
  }
  function jumpToStop(i) {
    scroller.measure();
    const card = !stops[i] && cardOf(i);
    if (card) land(card.top + card.h / 2 - vh / 2);
    // A signboard's start (its snap point): the sheet before it (the hero's, or the previous section's) has just
    // gone, so the Frame and the copy have the whole screen.
    else land(wide.matches ? stopTops[i] + stopHs[i] / 2 - vh / 2 : Math.ceil(stopTops[i]));
  }

  app.setHome({
    frameRect(id) {
      const i = WORLDS.findIndex((w) => w.id === id);
      if (i < 0) return null;
      if (returnTo && returnTo.id === id) { scroller.measure(); land(returnTo.y); return returnTo.card && cardOf(i) ? rectOfCard(cardOf(i)) : FULL_RECT(); }
      if (!stops[i]) { jumpToStop(i); return cardOf(i) ? rectOfCard(cardOf(i)) : FULL_RECT(); }
      if (active !== i || openVillage) jumpToStop(i);
      return rectOfFrame(i);
    },
    contactRect() {
      scroller.measure();
      land(contactTop);
      setActive(N, true);
      return { top: innerHeight * 0.18, left: innerWidth * 0.08, right: innerWidth * 0.92, bottom: innerHeight * 0.82, radius: 28 };
    },
    setHidden(on) {
      hidden = on;
      shell.toggleAttribute('inert', on);
      shell.style.visibility = on ? 'hidden' : '';
      scroller.setActive(!on);
      room.setHidden(on);
      if (on) {
        clearTimeout(dwellTimer);
        // A world is open: keep only the scene the visitor left through (its last frame is what they come back to).
        for (const v of villages) if (v.handle && v !== openVillage) { v.handle.dispose(); v.handle = null; syncVeil(v); }
      }
    },
    onLang() { const a = active; shows.reset(); showOn = null; frame.classList.remove('has-show', 'is-solo'); shows.prepare(WORLDS[frameWorld()].id); render(); wire(); active = -3; toneOf = null; barOf = null; frameOff = null; frameIn = null; frameStale = null; scroller.measure(); setActive(a, true); page(scrollY, vh, true); scroller.dirty = true; scroller.wake(); },
    onReturn() { returnTo = null; scroller.measure(); page(scrollY, vh, true); scroller.dirty = true; scroller.wake(); },
    syncTo(id) { returnTo = null; const i = WORLDS.findIndex((w) => w.id === id); if (i >= 0) jumpToStop(i); },
    onOpening() { clearTimeout(dwellTimer); },
    onClosing() {},
  });

  // ---- Boot ---------------------------------------------------------------------------------------------
  render();
  shell.dataset.zone = 'hero';
  heroOver = true;
  applyTone();
  ambColor = PAPER.ground;
  amb.style.background = ambColor;
  wire();
  scroller.measure();
  showWorld(FIRST, true);
  wide.addEventListener('change', () => { scroller.needMeasure = true; scroller.dirty = true; scroller.wake(); });
  // The stills are per orientation: fetch the other one for every sheet that already asked for its still.
  landscape.addEventListener('change', () => { for (const v of villages) if (v.posterKey) loadPoster(v); });
  // The first sheet's still and the first signboard's showcase, once the page has gone quiet.
  idle(() => { if (villages[0]) loadPoster(villages[0]); }, 2500);
  idle(() => shows.prepare(WORLDS[FIRST].id), 1500);

  // three.js arrives after the first paint; the DOM fallback holds the Frame's place until then.
  const boot3D = async () => {
    try {
      const { gl } = await app.gl();
      if (!gl.available) return;
      const stage = gl.stage(stageEl, slab.factory, { layer: 'index' });
      await stage.prepare();
      slab.snap(frameWorld());
      frame.classList.add('is-3d');
    } catch (err) { console.error('[home] 3D boot failed', err); /* the DOM fallbacks stay */ }
  };
  idle(boot3D, 600);
  // Hook for the screenshot / perf scripts.
  window.__home = { villages: () => villages, prepare: (id) => prepareVillage(villages.find((v) => v.id === id)), geo: () => ({ heroH, contactTop, stopTops, cards: cardSecs.map((c) => c.top) }), room, frame: () => ({ frozen: slab.frozen, world: slab.world, want: frameWorld(), stale: frameStale, active, show: showOn }), shows, snap };
}
