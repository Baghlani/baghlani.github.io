// The hero's workroom and the dive into its monitor.
//
// The hero is a tall section whose content is pinned (css .hero__pin). At rest it shows his isometric workroom (a
// silent 10 s loop, poster first) beside the name, the headline and the two buttons. As the visitor scrolls, the
// camera dives into the monitor on his desk: the room grows around the monitor's screen until that screen has
// become the film's frame, and the screen turns into his intro film (a short silent loop of it; the play control
// starts the film itself, with sound, in place). Then the pin lets go and the whole dark sheet scrolls away.
//
// The dive is a state, not a scrub. p = the pinned scroll (0 when the pin sticks, 1 when it lets go) only decides
// which of two states the hero is in, with hysteresis:
//   room   p below P_GO (coming from the top) / below P_BACK (coming back up)
//   film   past P_GO: the camera flies into the monitor by itself, in one timed move (FLY ms, eased), and the film
//          rests there, sharp, with its play control, until the pin lets go and the dark sheet scrolls away
// While it flies in, scroll input is absorbed, so the scroll never fights the flight and no scroll position can rest
// on an enlarged, soft frame of the room: new wheel / touch / key input is swallowed, and input that cannot be
// cancelled (a wheel or touch gesture already under way, momentum) is held at HOLD of the pin: the page is put back
// there every frame, which is invisible because the hero is pinned (nothing on screen moves with the scroll).
// The hero therefore cannot leave the screen before the film has landed. Scrolling back up past P_BACK flies out
// the same way.
// A jump (anchor, End / Home, scroll restoration, the hero off screen) lands in its state at once, without a flight.
// Reduced motion: no flight at all; the same thresholds crossfade the room and the copy to the film.
// The monitor's screen is a parallelogram in the drawing. The flight is one affine map applied to the room (so the
// room turns to face the camera as it grows) and the matching map applied to the film's frame, which is laid out at
// its final size and shrunk onto the monitor at the start (so it is sharp when it arrives). What appears or
// disappears (the copy, the film on the screen, the room going dark, the play control) is a short timed fade
// started by a threshold of the flight.
import { clamp, smooth, tick } from '../ticker.js';

// ---- The picture (re-measure these when media/room-* changes) ---------------------------------------------
// Everything is a fraction of the video frame as measured on the original files: x to the right, y down.
//   ar       the frame's aspect (width / height)
//   lit      the box around the room itself (the rest of the frame is the black ground); the layout sizes the frame
//            so that this box fills the room's slot
//   tl / tr / bl   three corners of the monitor's lit screen (inside the bezel): top-left, top-right, bottom-left.
//                  The fourth follows (tr + bl - tl). It is a parallelogram: the drawing is isometric.
// The numbers are for the picture as first drawn (the room opening toward the right). MIRRORED says the media files
// are its horizontal mirror, which they are since 2026-11-30 (the owner's choice: on a wide screen the room stands
// on the right and opens toward the copy on the left); the numbers are flipped here, never re-typed.
// FLIP_RTL: in a right-to-left language the copy stands on the right and the room on the left, so the picture is
// shown flipped there (a CSS transform on the image and the video, not another file) and opens toward the copy again.
// To check any of it: add ?monitor to the page URL and the screen's box is drawn on the room.
const MIRRORED = true;
const FLIP_RTL = true;
const SRC = {
  ar: 1216 / 768,
  lit: { x0: 0.181, y0: 0.038, x1: 0.822, y1: 0.979 },
  monitor: { tl: [0.4909, 0.3828], tr: [0.5876, 0.4408], bl: [0.4909, 0.4896] },
};
const flipped = ({ ar, lit, monitor: m }) => {
  const br = [m.tr[0] + m.bl[0] - m.tl[0], m.tr[1] + m.bl[1] - m.tl[1]];
  return { ar, lit: { ...lit, x0: 1 - lit.x1, x1: 1 - lit.x0 }, monitor: { tl: [1 - m.tr[0], m.tr[1]], tr: [1 - m.tl[0], m.tl[1]], bl: [1 - br[0], br[1]] } };
};
// The picture as it is shown: `flip` = draw the files mirrored (css .hero__room.is-flipped).
const pictureFor = (rtl) => { const flip = FLIP_RTL && rtl; return { flip, ...(MIRRORED !== flip ? flipped(SRC) : SRC) }; };

const FILES = { loop: ['room-loop.webm', 'room-loop.mp4'], poster: 'room-poster.webp', still: ['room-still-1000.webp', 'room-still-1920.webp'] };
// The intro film follows the page's language (film v3: English, Tajik); the silent loop on the monitor has no words.
// Two sizes: 1080p for wide screens (the film can go full screen there), 720p for phones (lighter on mobile data).
const FILMS = { en: ['reel-{q}.mp4', 'reel-poster.webp'], tg: ['reel-{q}-tg.mp4', 'reel-poster-tg.webp'] };
const filmOf = () => {
  const [src, poster] = FILMS[document.documentElement.lang] || FILMS.en;
  const big = matchMedia('(min-width: 900px)').matches && !(navigator.connection && navigator.connection.saveData);
  return [src.replace('{q}', big ? '1080' : '720'), poster];
};
const GLASS = 'reel-loop.mp4', GLASS_POSTER = 'reel-loop-poster.webp';
const P_GO = 0.13, P_BACK = 0.06;            // see the header (shares of the pinned scroll)
const FLY = 1000;                            // ms, the whole flight (a reversed flight takes its share of it)
const HOLD = 0.5;                            // while flying in, the page is held at this share of the pin at most
const E_IN = 0.4;                            // the film appears on the monitor once the flight is this far (0..1)
const E_DEEP = 0.58;                         // the room goes dark around the screen from here
const KEYS = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'End', 'Home']);
// The flight's pace: a soft start, a quick middle and a long, soft landing.
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export function createRoom({ reduced, media, onState }) {
  const conn = navigator.connection;
  const lean = reduced || !!(conn && conn.saveData) || matchMedia('(prefers-reduced-data: reduce)').matches;   // no video
  const debug = new URLSearchParams(location.search).has('monitor');

  // The two pieces that carry media are built once and moved into the new markup when the language changes.
  const roomEl = Object.assign(document.createElement('div'), { className: 'hero__room' });
  roomEl.innerHTML = lean
    ? `<img class="hero__still" src="${media(FILES.still[0])}" srcset="${media(FILES.still[0])} 1000w, ${media(FILES.still[1])} 1920w" sizes="(min-width: 900px) 90vw, 160vw" alt="" width="1920" height="1200" decoding="async" fetchpriority="high">`
    : `<img class="hero__still" src="${media(FILES.poster)}" alt="" width="1216" height="768" decoding="async" fetchpriority="high">`;
  const screenEl = Object.assign(document.createElement('div'), { className: 'hero__screen' });
  screenEl.innerHTML = `<div class="hero__glass"><img src="${media(GLASS_POSTER)}" alt="" width="640" height="360" loading="lazy" decoding="async"></div><div class="hero__film"></div>`;
  const glassEl = screenEl.firstChild, filmEl = screenEl.lastChild;

  let el = null, pin = null, playBtn = null, pic = pictureFor(false);
  let loop = null, glass = null, film = null;
  let top = 0, h = 1, vh = 1, p = 0, e = 0, lastY = 0;
  let want = 0;            // 0 = the room, 1 = the film (decided by p with hysteresis)
  let fresh = true;        // no scroll position seen yet since mount: the first one lands at once
  let fly = null;          // { from, to, t0, ms } while the camera is flying
  let passUntil = 0;       // the page is being scrolled on purpose (a button): the flight does not hold it
  let unfly = null;        // the ticker subscription of the flight
  let onScreen = true, hidden = false, playing = false;
  const cls = { diving: null, in: null, deep: null, set: null };
  // Geometry in the pin's pixels (measured with the transforms off): the room's box, the film's final frame, and
  // the monitor's screen at rest (its centre c, its two edge vectors as length + angle).
  let R = null, F = null, G = null;

  const flag = (k, on) => { if (cls[k] !== on) { cls[k] = on; if (el) el.classList.toggle(`is-${k}`, on); return true; } return false; };

  // ---- Media ----------------------------------------------------------------------------------------------
  const run = (v) => { const r = v.play(); if (r && r.catch) r.catch(() => {}); };
  function sync() {
    const live = onScreen && !hidden && !document.hidden;
    // Deep in the dive the room has gone dark (css): its loop rests.
    if (loop) { if (live && !playing && !cls.deep) run(loop); else loop.pause(); }
    if (glass) { if (live && cls.in && !playing) run(glass); else glass.pause(); }
  }
  // The room's loop: after the first paint, so the poster is what the page opens with.
  function loadLoop() {
    if (lean || loop) return;
    loop = document.createElement('video');
    loop.className = 'hero__loop';
    loop.muted = true; loop.loop = true; loop.playsInline = true; loop.preload = 'auto'; loop.disablePictureInPicture = true;
    loop.setAttribute('muted', ''); loop.setAttribute('playsinline', ''); loop.setAttribute('aria-hidden', 'true'); loop.tabIndex = -1;
    loop.width = 1216; loop.height = 768;
    for (const f of FILES.loop) { const s = document.createElement('source'); s.src = media(f); s.type = f.endsWith('.webm') ? 'video/webm' : 'video/mp4'; loop.append(s); }
    // Shown only once a frame is really on screen, so the poster never gives way to an empty box.
    loop.addEventListener('playing', () => requestAnimationFrame(() => roomEl.classList.add('is-live')), { once: true });
    roomEl.append(loop);
    sync();
  }
  // The film's silent loop on the monitor: fetched when the dive begins (or a little after the page has settled).
  function loadGlass() {
    if (lean || glass) return;
    glass = document.createElement('video');
    glass.muted = true; glass.loop = true; glass.playsInline = true; glass.preload = 'auto'; glass.disablePictureInPicture = true;
    glass.setAttribute('muted', ''); glass.setAttribute('playsinline', ''); glass.setAttribute('aria-hidden', 'true'); glass.tabIndex = -1;
    glass.src = media(GLASS);
    glass.addEventListener('playing', () => requestAnimationFrame(() => glassEl.classList.add('is-live')), { once: true });
    glassEl.append(glass);
    sync();
  }

  // ---- The film itself ------------------------------------------------------------------------------------
  const onKey = (ev) => { if (ev.key === 'Escape') stop(); };
  function stop() {
    if (!playing) return;
    playing = false;
    if (film) film.pause();
    if (el) el.classList.remove('is-playing');
    removeEventListener('keydown', onKey);
    // Keyboard focus was inside the film: hand it back to the control that opened it (if it is still on screen).
    if (filmEl.contains(document.activeElement)) { if (cls.set && playBtn) playBtn.focus({ preventScroll: true }); else document.activeElement.blur(); }
    sync();
  }
  function play() {
    if (playing || !el || !cls.set) return;
    if (!film) {
      film = document.createElement('video');
      film.className = 'hero__video';
      film.controls = true; film.playsInline = true; film.preload = 'metadata';
      film.setAttribute('playsinline', '');
      const [src, poster] = filmOf();
      film.poster = media(poster);
      film.src = media(src);
      film.addEventListener('ended', stop);
    }
    if (film.parentNode !== filmEl) filmEl.prepend(film);
    playing = true;
    el.classList.add('is-playing');
    addEventListener('keydown', onKey);
    // The control fades away under the film: move focus onto the film so the keyboard stays with what is on screen.
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.hero__play')) film.focus({ preventScroll: true });
    sync();
    film.muted = false;
    run(film);
  }

  // ---- The dive -------------------------------------------------------------------------------------------
  const M = (a, b, c, d, x, y) => `matrix(${a.toFixed(5)},${b.toFixed(5)},${c.toFixed(5)},${d.toFixed(5)},${x.toFixed(2)},${y.toFixed(2)})`;
  let lastKey = '';
  function draw() {
    if (!el || !G) return;
    if (reduced || e <= 0) {
      // At rest. (Reduced motion never moves: the film's frame stays at its final place and is crossfaded in.)
      const key = reduced ? 'r' : '0';
      if (key === lastKey) return;
      lastKey = key;
      roomEl.style.transform = '';
      screenEl.style.transform = reduced ? '' : M(G.u.x / F.w, G.u.y / F.w, G.v.x / F.h, G.v.y / F.h, G.a.x - F.x, G.a.y - F.y);
      return;
    }
    const key = e >= 1 ? 'film' : e.toFixed(5);
    if (key === lastKey) return;
    lastKey = key;
    // The screen's two edges turn from the drawing's angles to square, and grow from the monitor's size to the
    // film's (geometrically, so the zoom has an even pace). The turn finishes a little before the growth does.
    const g = smooth(0, 0.85, e);
    const ul = G.ul * Math.pow(F.w / G.ul, e), ua = G.ua * (1 - g);
    const vl = G.vl * Math.pow(F.h / G.vl, e), va = G.va + (Math.PI / 2 - G.va) * g;
    const ux = ul * Math.cos(ua), uy = ul * Math.sin(ua), vx = vl * Math.cos(va), vy = vl * Math.sin(va);
    // The screen's centre travels to the middle of the film's frame in step with the scale (a zoom about one point).
    const S = F.w / G.ul, s = ul / G.ul, k = S > 1.001 ? (s - 1) / (S - 1) : e;
    const cx = G.c.x + (F.cx - G.c.x) * k, cy = G.c.y + (F.cy - G.c.y) * k;
    const ax = cx - (ux + vx) / 2, ay = cy - (uy + vy) / 2;
    if (e >= 1) screenEl.style.transform = '';
    else screenEl.style.transform = M(ux / F.w, uy / F.w, vx / F.h, vy / F.h, ax - F.x, ay - F.y);
    // The same map for the room: L takes the monitor's resting edges to the current ones.
    const l11 = ux * G.i11 + vx * G.i21, l12 = ux * G.i12 + vx * G.i22, l21 = uy * G.i11 + vy * G.i21, l22 = uy * G.i12 + vy * G.i22;
    const dx = R.x - G.c.x, dy = R.y - G.c.y;
    roomEl.style.transform = M(l11, l21, l12, l22, l11 * dx + l12 * dy + cx - R.x, l21 * dx + l22 * dy + cy - R.y);
  }
  function state() {
    if (!el) return;
    const was = cls.diving;
    // The copy steps aside as soon as the flight starts and returns once the camera is back out.
    flag('diving', want === 1 || e > 0.001);
    let changed = flag('in', debug || e > E_IN);
    changed = flag('deep', e > E_DEEP) || changed;
    flag('set', want === 1 && e >= 1);
    if (e > 0.02) loadGlass();
    if (changed) sync();
    if (playing && !cls.set) stop();
    draw();
    if (was !== cls.diving && onState) onState();
  }
  // ---- The flight (time, not scroll) --------------------------------------------------------------------------
  // Input that would scroll the page is swallowed while the camera flies (only then are these listeners attached,
  // so scrolling stays passive everywhere else). A touch scroll that is already under way cannot be cancelled: the
  // rest of the pin absorbs it.
  const swallow = (ev) => { if (ev.cancelable) ev.preventDefault(); };
  const swallowKey = (ev) => { if (KEYS.has(ev.key) && !ev.metaKey && !ev.ctrlKey && !ev.altKey) ev.preventDefault(); };
  function lock(on) {
    const f = on ? addEventListener : removeEventListener;
    f('wheel', swallow, { passive: false });
    f('touchmove', swallow, { passive: false });
    f('keydown', swallowKey);
  }
  function land() {
    if (unfly) { unfly(); unfly = null; lock(false); }
    fly = null;
    e = want;
  }
  function step() {
    // Hold the page inside the pin while the camera flies in (see the header).
    if (fly.to === 1 && performance.now() > passUntil) { const cap = top + (h - vh) * HOLD; if (scrollY > cap + 1) scrollTo({ top: cap, behavior: 'instant' }); }
    const x = clamp((performance.now() - fly.t0) / fly.ms);
    e = fly.from + (fly.to - fly.from) * ease(x);
    if (x >= 1) land();
    state();
  }
  // Go to the wanted state: flown when the visitor is watching and scrolled there, at once otherwise.
  function go(instant) {
    if (reduced || instant || !el || !onScreen || hidden || document.hidden) { land(); state(); return; }
    if (fly && fly.to === want) return;
    const span = Math.abs(want - e);
    if (span < 0.001) { land(); state(); return; }
    // A flight turned round part of the way takes its share of the time (never less than a third of it).
    fly = { from: e, to: want, t0: performance.now(), ms: FLY * Math.max(0.34, span) };
    if (!unfly) { unfly = tick(step); if (performance.now() > passUntil) lock(true); }
    state();
  }
  function decide(instant) {
    const next = want ? (p > P_BACK ? 1 : 0) : (p >= P_GO ? 1 : 0);
    if (next !== want) { want = next; go(instant); }
    else if (instant && fly) { land(); state(); }
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden && fly) { land(); state(); } sync(); });
  // The loops arrive once the page has painted and gone quiet.
  const later = (fn, ms) => { const go = () => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: ms }) : setTimeout(fn, 200)); if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true }); };
  later(loadLoop, 1500);
  // The monitor's loop (1.7 MB) is prefetched on wide screens only; on a phone it starts when the flight begins (its
  // poster is on the monitor until then), so the first load carries the room loop and the villages alone.
  if (matchMedia('(min-width: 900px)').matches) later(() => setTimeout(loadGlass, 2500), 4000);

  return {
    lean,
    /** (Re)attach to the hero's markup (js/home.js render). */
    mount(node) {
      stop();
      el = node; pin = el.querySelector('.hero__pin'); playBtn = el.querySelector('.hero__play');
      el.querySelector('[data-slot="room"]').replaceWith(roomEl);
      el.querySelector('[data-slot="screen"]').replaceWith(screenEl);
      pic = pictureFor(document.documentElement.dir === 'rtl');
      roomEl.classList.toggle('is-flipped', pic.flip);
      const L = pic.lit;
      el.style.setProperty('--rar', pic.ar.toFixed(5));
      el.style.setProperty('--lw', (L.x1 - L.x0).toFixed(4)); el.style.setProperty('--lh', (L.y1 - L.y0).toFixed(4));
      el.style.setProperty('--lcx', ((L.x0 + L.x1) / 2).toFixed(4)); el.style.setProperty('--lcy', ((L.y0 + L.y1) / 2).toFixed(4));
      el.classList.toggle('is-debug', debug);
      for (const k in cls) cls[k] = null;
      lastKey = ''; fresh = true;
      land();
      playBtn.addEventListener('click', play);
      // The control is in the Tab order from the start: when the keyboard reaches it before the dive, go to the film.
      playBtn.addEventListener('focus', () => { if (!want && !hidden) scrollTo({ top: top + (h - vh) * 0.5, behavior: 'instant' }); });
      // The film's frame is one large target for a pointer; the keyboard has the play control.
      glassEl.onclick = play;
      // The close control comes with the markup (its label is in the page's language) and lives inside the film's box.
      for (const old of filmEl.querySelectorAll('.hero__close')) old.remove();
      const close = el.querySelector('.hero__close');
      close.addEventListener('click', stop);
      filmEl.append(close);
    },
    /** Geometry (on build and resize): the section's place in the page, then the boxes inside the pin. */
    measure(t, hh, v) {
      top = t; h = hh; vh = v;
      if (!el) return;
      const a = roomEl.style.transform, b = screenEl.style.transform;
      roomEl.style.transform = 'none'; screenEl.style.transform = 'none';
      const pr = pin.getBoundingClientRect(), r = roomEl.getBoundingClientRect(), f = screenEl.getBoundingClientRect();
      roomEl.style.transform = a; screenEl.style.transform = b;
      R = { x: r.left - pr.left, y: r.top - pr.top, w: r.width, h: r.height };
      F = { x: f.left - pr.left, y: f.top - pr.top, w: f.width, h: f.height };
      F.cx = F.x + F.w / 2; F.cy = F.y + F.h / 2;
      const at = (q) => ({ x: R.x + q[0] * R.w, y: R.y + q[1] * R.h });
      const A = at(pic.monitor.tl), B = at(pic.monitor.tr), C = at(pic.monitor.bl);
      const u = { x: B.x - A.x, y: B.y - A.y }, w = { x: C.x - A.x, y: C.y - A.y };
      const det = u.x * w.y - w.x * u.y || 1;
      G = {
        a: A, u, v: w, c: { x: A.x + (u.x + w.x) / 2, y: A.y + (u.y + w.y) / 2 },
        ul: Math.hypot(u.x, u.y), ua: Math.atan2(u.y, u.x), vl: Math.hypot(w.x, w.y), va: Math.atan2(w.y, w.x),
        // The inverse of [u v] (columns), for the room's map.
        i11: w.y / det, i12: -w.x / det, i21: -u.y / det, i22: u.x / det,
      };
      lastKey = '';
      state();
    },
    /** The page's scroll position. `jump`: the page was put there (not scrolled): land without a flight. */
    scroll(y, v, jump) {
      const np = clamp((y - top) / Math.max(1, h - v));
      if (playing && y > top + h - v * 0.55) stop();
      const leap = fresh || jump;
      lastY = y;
      if (np === p && !fresh) { if (leap && fly) { land(); state(); } return; }
      p = np; fresh = false;
      decide(leap);
      if (cls.set === null) state();
    },
    /** The hero is (not) on screen: its loops only run while it is. */
    setOnScreen(on) { if (on !== onScreen) { onScreen = on; if (!on) { stop(); if (fly) { land(); state(); } } sync(); } },
    setHidden(on) { hidden = on; if (on) { stop(); if (fly) { land(); state(); } } sync(); },
    get progress() { return p; },
    get diving() { return !!cls.diving; },
    get flying() { return !!fly; },
    /** The page is about to be scrolled on purpose (a button's smooth scroll): for `ms` the flight does not hold it. */
    pass(ms = 1600) { passUntil = performance.now() + ms; if (unfly) lock(false); },
  };
}
