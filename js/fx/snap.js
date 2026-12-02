// Soft snap (v14): the page scrolls freely, but each new major section clicks into place, like a car seat that
// slides and then locks. Two kinds of points, given by the home page (js/home.js snapPoints):
//   stop  the start of a signboard (the sheet before it has just gone, the signboard has the whole screen)
//   beat  the start of a section's first beat (a dive has landed, the first caption is in)
//   step  a village's later beats and the sub-steps inside them (js/villages/*.js `snap`): each Pfandbox role, each
//         Phonax price state, the end of its discount ticking. A fast flick that reaches one is caught there (like a
//         signboard), a slow scroll is only drawn in when it stops within R_STEP of one.
// Nothing here is CSS scroll-snap; it only ever acts on a wheel / trackpad / touch gesture, in two ways:
//
// 1. The magnet, when a gesture has ENDED (no wheel event for GAP ms, no finger down, the page at rest): if the
//    page stopped near a point it settles there with one eased move (SETTLE ms, by distance).
//      toward   the gesture was heading for the point and stopped short of it, within R_STOP / R_BEAT of the screen
//      arrived  the gesture came from somewhere else, passed a signboard's start and stopped a little after it (not
//               further than R_STOP, and not once the next sheet has come on: point.lim): it is pulled back
//      nudge    it stopped within NUDGE px of a point on either side
//    A gesture that STARTED on a signboard (within HOME px of its point) and moves away is never pulled back beyond
//    the nudge: one notch of a mouse wheel (about 100 px) always gets away, in both directions.
// 2. The catch, while a gesture is still running: one fling must not carry the visitor past the start of the next
//    signboard into its section. When a gesture that started somewhere else crosses a signboard's point
//      wheel / trackpad   faster than V_CATCH (a slow, deliberate scroll is left alone), or
//      touch              after the finger has left the screen (momentum), or at the moment it leaves, a little past it
//    the page is brought to the point with one short move that starts at the speed the page had and slows into
//    the point, and it is held there while the rest of that gesture is absorbed. Neither a wheel sequence that is
//    under way nor touch momentum can be cancelled (browsers make every wheel event after the first of a sequence
//    uncancellable), so for the hold the root simply does not scroll (overflow-y: hidden; scripted scrolling still works)
//    where that is invisible (phones, overlay scrollbars). With a classic scrollbar overflow is never touched (it would
//    remove the scrollbar and resize every vw-based title): there the wheel absorber and the backstop, the page being
//    put back every frame, do the holding. The hold ends when the wheel stream has paused for GAP ms, when a new push is felt in it (a wheel delta
//    well above the decaying ones before it), on a touch, or after MAX_HOLD; what is then left of a long momentum
//    scrolls on and the magnet brings the page back when it ends. The next gesture starts on the signboard and is free.
//    The crossing is seen LOOK ms ahead (position + speed), so the page normally slows into the point from before
//    it instead of running over it and coming back.
//
// It never fights the visitor: a wheel event, a finger, a key or a mouse button during a settle cancels it at once;
// a finger on the screen is never caught; keyboard scrolling, anchor links, the scrollbar and scripted scrolls never
// arm it (it is armed by wheel and touchmove events only); `busy()` switches it off (a world is open, the hero's
// camera is flying). With reduced motion it is not created at all: the page scrolls natively.
const GAP = 140;          // ms without a wheel event: that wheel gesture is over
const REST = 100;         // ms without a scroll event: the page is at rest
const R_STOP = 0.3, R_BEAT = 0.2, R_STEP = 0.14, R_BACK = 0.16;   // of the screen's height
const NUDGE = 40, HOME = 48;        // px
const V_CATCH = 0.5;      // px per ms
const LOOK = 34;          // ms
const MAX_HOLD = 1200;    // ms
const KEYS = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'Tab']);
// cubic-bezier(0.3, 0, 0.15, 1): a short pull, then a long soft landing.
const ease = (x) => {
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 14; i++) { t = (lo + hi) / 2; const bx = 3 * (1 - t) * (1 - t) * t * 0.3 + 3 * (1 - t) * t * t * 0.15 + t * t * t; if (bx < x) lo = t; else hi = t; }
  return 3 * (1 - t) * t * t + t * t * t;
};
const out3 = (x) => 1 - (1 - x) * (1 - x) * (1 - x);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// A scroll that has really finished, where the browser says so (its own smooth wheel scrolling may still be creeping
// when scroll events have already stopped).
const HAS_END = 'onscrollend' in window;

/**
 * busy(): true while nothing may be snapped. onMove(): called right after this module has moved the page, so the
 * page's state follows in the same frame (a scripted scroll's own scroll event only arrives a frame later).
 * Returns { set(points), cancel(), state }. points: [{ y, kind, lim }].
 */
export function createSnap({ busy, onMove }) {
  let points = [];
  let g = null;             // the gesture under way: { src, y0, dir, moved, released, crossed }
  let touching = false;
  let lastWheel = 0, lastScroll = 0, lastY = scrollY, lastT = performance.now(), vel = 0;
  let anim = null;          // { from, to, t0, ms, fn }
  let ended = true;         // no native scroll is under way (scrollend)
  let hold = null;          // { p, t0, src, lastDelta, quiet, locked }
  let mine = -1e9;          // the position this module last asked for (its own scroll events are not input)
  let idleTimer = 0, raf = 0;
  const vh = () => innerHeight;
  const now = () => performance.now();
  const put = (y) => { mine = y; scrollTo({ top: y, behavior: 'instant' }); if (onMove) onMove(); };
  const loop = () => { if (!raf) raf = requestAnimationFrame(frame); };

  function frame() {
    raf = 0;
    const t = now();
    if (anim) {
      const k = clamp((t - anim.t0) / anim.ms, 0, 1);
      put(anim.from + (anim.to - anim.from) * anim.fn(k));
      if (k >= 1) { put(anim.to); anim = null; if (!hold) lastY = scrollY; }
    }
    if (hold) {
      // Momentum that could not be cancelled keeps moving the page: it is put back until it has died down.
      if (!anim) { if (Math.abs(scrollY - hold.p) > 0.5) { put(hold.p); hold.quiet = 0; } else hold.quiet++; }
      const over = t - hold.t0;
      const done = hold.src === 'wheel' ? !anim && t - lastWheel > GAP : !anim && hold.quiet > 8;
      if (done || over > MAX_HOLD) endHold(done);
    }
    if (anim || hold) loop();
  }
  function settle(to) {
    const from = scrollY, dist = Math.abs(to - from);
    if (dist < 1) return;
    anim = { from, to, t0: now(), ms: clamp(230 + dist * 0.5, 250, 400), fn: ease };
    loop();
  }
  function cancelAnim() { if (anim && !hold) { anim = null; lastY = scrollY; } }

  // ---- The catch --------------------------------------------------------------------------------------
  const absorb = (e) => {
    if (!hold) return;
    const d = Math.abs(e.deltaY), t = now();
    // A new push inside the stream: the visitor is scrolling on. It starts from the signboard.
    if (t - hold.t0 > 300 && d > hold.lastDelta * 1.6 + 3) { endHold(true); g = { src: 'wheel', y0: scrollY, dir: Math.sign(e.deltaY), moved: true, released: false, crossed: null }; lastWheel = t; return; }
    hold.lastDelta = d;
    lastWheel = t;
    if (e.cancelable) e.preventDefault();   // only the first event of a wheel sequence can be (a mouse wheel's notches)
  };
  // The root stops scrolling for the hold, but only where that changes nothing the visitor can see: phones and
  // overlay scrollbars (no gutter). With a classic scrollbar overflow is NEVER toggled: that removed the scrollbar
  // and, because vw/vh then no longer assume a scrollbar, resized every vw-based title (a visible layout shift).
  // There the hold is the wheel absorber plus the per-frame backstop only.
  function lock() {
    const root = document.documentElement;
    if (innerWidth - root.clientWidth >= 1) return false;
    root.style.overflowY = 'hidden';
    return true;
  }
  function unlock() { document.documentElement.style.overflowY = ''; }
  function startHold(p, src, speed = 0) {
    const y = scrollY, dist = Math.abs(y - p);
    hold = { p, t0: now(), src, lastDelta: 1e9, quiet: 0, locked: lock() };
    if (src === 'wheel') addEventListener('wheel', absorb, { passive: false });
    // Carried on at the speed the page had (a cubic ease-out starts at 3 x distance / time), slowing into the point;
    // from rest (a finger just lifted) the magnet's own curve.
    anim = dist < 1 ? null : speed > 0.2 ? { from: y, to: p, t0: now(), ms: clamp((3 * dist) / speed, 160, 380), fn: out3 } : { from: y, to: p, t0: now(), ms: clamp(200 + dist * 0.6, 220, 380), fn: ease };
    if (!anim) put(p);
    loop();
  }
  // caught: the gesture ended on the signboard. Otherwise (MAX_HOLD) what is left of it scrolls on, and the magnet
  // brings the page back when it ends.
  function endHold(caught) {
    if (!hold) return;
    if (hold.src === 'wheel') removeEventListener('wheel', absorb);
    if (hold.locked) unlock();
    const p = hold.p;
    hold = null; anim = null;
    lastY = scrollY; vel = 0;
    if (caught) g = null;
    else if (g) { g.crossed = p; scheduleIdle(); }
  }
  // A signboard's point lies between where this gesture started and y (and the gesture did not start there).
  function crossed(y) {
    if (!g || !g.dir) return null;
    let best = null;
    for (const P of points) {
      if (P.kind !== 'stop' || Math.abs(g.y0 - P.y) <= HOME) continue;
      const hit = g.dir > 0 ? g.y0 < P.y && y >= P.y : g.y0 > P.y && y <= P.y;
      if (hit && (!best || Math.abs(P.y - g.y0) > Math.abs(best.y - g.y0))) best = P;   // the one passed last
    }
    return best;
  }
  // A beat / step point reached by this scroll move (prev -> y, seen LOOK ahead like a signboard): the first one
  // in the direction of travel, so a fast flick lands on the next step and never flies past it.
  function reached(prev, y) {
    if (!g || !g.dir) return null;
    let best = null;
    for (const P of points) {
      if (P.kind === 'stop' || Math.abs(g.y0 - P.y) <= HOME) continue;
      const hit = g.dir > 0 ? prev < P.y && y >= P.y && g.y0 < P.y : prev > P.y && y <= P.y && g.y0 > P.y;
      if (hit && (!best || Math.abs(P.y - prev) < Math.abs(best.y - prev))) best = P;
    }
    return best;
  }
  function check(y, prev = y) {
    if (!g || hold || anim || busy()) return;
    if (g.src === 'touch' && touching) return;                       // a finger is never caught
    const sp = Math.abs(vel), quick = sp >= V_CATCH;
    // Seen a moment ahead when the page is moving fast, so it can slow into the point instead of running over it.
    const ahead = quick ? y + vel * LOOK : y;
    const P = crossed(ahead) || reached(prev, ahead);
    if (!P || g.crossed === P.y) return;                             // only at the moment it is crossed
    if (g.src === 'wheel' && !quick) { g.crossed = P.y; return; }    // a slow scroll: the magnet will do
    g.crossed = P.y;
    startHold(P.y, g.src, sp);
  }

  // ---- The magnet -------------------------------------------------------------------------------------
  function pick(y, g) {
    let best = null, bd = 1e9;
    const H = vh();
    for (const P of points) {
      const d = y - P.y, a = Math.abs(d);                // d > 0: the page is past the point
      if (a < 1 || a > H * R_STOP) continue;
      const R = H * (P.kind === 'stop' ? R_STOP : P.kind === 'step' ? R_STEP : R_BEAT);
      const toward = (g.dir > 0 && d < 0) || (g.dir < 0 && d > 0);
      let ok = a <= NUDGE;
      if (toward) ok = a <= R;
      else if (P.kind === 'stop' && (g.crossed === P.y || Math.abs(g.y0 - P.y) > HOME) && (g.dir > 0 ? g.y0 < P.y : g.y0 > P.y)) ok = a <= Math.min(R, d > 0 && P.lim != null ? P.lim : R);
      if (ok && a < bd) { best = P.y; bd = a; }
    }
    return best;
  }
  function scheduleIdle() { clearTimeout(idleTimer); idleTimer = setTimeout(onIdle, REST); }
  function onIdle() {
    if (anim || hold || touching || !g) return;
    const t = now();
    // Still going: wheel events, scroll events, or the browser's own smooth scroll (never waited for longer than 600 ms).
    if ((g.src === 'wheel' && t - lastWheel < GAP) || t - lastScroll < REST - 10 || (HAS_END && !ended && t - lastScroll < 600)) { scheduleIdle(); return; }
    const was = g;
    g = null;
    if (busy() || !was.moved || !was.dir) return;
    const to = pick(scrollY, was);
    if (to != null) settle(to);
  }

  // ---- Input ------------------------------------------------------------------------------------------
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || hold) return;
    cancelAnim();
    if (busy()) { g = null; return; }
    const t = now();
    if (!g || g.src !== 'wheel' || t - lastWheel > GAP) g = { src: 'wheel', y0: scrollY, dir: 0, moved: true, released: false, crossed: null };
    lastWheel = t;
    scheduleIdle();
  }, { passive: true });
  addEventListener('touchstart', () => {
    touching = true;
    if (hold) endHold(true);
    cancelAnim();
    g = busy() ? null : { src: 'touch', y0: scrollY, dir: 0, moved: false, released: false, crossed: null };
  }, { passive: true });
  addEventListener('touchmove', () => { if (g && g.src === 'touch') g.moved = true; }, { passive: true });
  const touchEnd = (e) => {
    if (e.touches && e.touches.length) return;
    touching = false;
    if (!g || g.src !== 'touch') return;
    g.released = true;
    // The finger itself carried the page over a signboard's start, a little: the momentum that follows is caught.
    const y = scrollY, P = g.moved && !busy() ? crossed(y) : null;
    if (P && g.crossed !== P.y) { g.crossed = P.y; if (Math.abs(y - P.y) <= vh() * R_STOP) { startHold(P.y, 'touch'); return; } }
    // Likewise a step the finger carried the page just over: the momentum is caught on it (a short pull back, at
    // most R_BACK of the screen), so a quick flick of a phone's thumb does not skip it.
    const dir = Math.sign(y - g.y0);
    if (!P && g.moved && !busy() && dir) {
      let Q = null;
      for (const S of points) {
        if (S.kind === 'stop' || Math.abs(g.y0 - S.y) <= HOME || g.crossed === S.y) continue;
        const behind = dir > 0 ? g.y0 < S.y && S.y <= y : g.y0 > S.y && S.y >= y;
        if (behind && Math.abs(y - S.y) <= vh() * R_BACK && (!Q || Math.abs(y - S.y) < Math.abs(y - Q.y))) Q = S;
      }
      if (Q) { g.crossed = Q.y; startHold(Q.y, 'touch'); return; }
    }
    scheduleIdle();
  };
  addEventListener('touchend', touchEnd, { passive: true });
  addEventListener('touchcancel', touchEnd, { passive: true });
  const drop = () => { if (hold) endHold(true); cancelAnim(); g = null; clearTimeout(idleTimer); };
  addEventListener('keydown', (e) => { if (KEYS.has(e.key)) drop(); });
  addEventListener('mousedown', drop, { passive: true });
  addEventListener('scroll', () => {
    const y = scrollY, t = now();
    if (Math.abs(y - mine) < 1.5 && (anim || hold)) return;          // this module's own move
    const prevY = lastY, dt = Math.max(1, t - lastT), v = (y - lastY) / dt;
    vel = t - lastScroll > 120 ? v : vel * 0.4 + v * 0.6;
    if (g && y !== lastY) g.dir = y > lastY ? 1 : -1;
    lastY = y; lastT = t; lastScroll = t; ended = false;
    if (hold) { loop(); return; }
    check(y, prevY);
    if (g) scheduleIdle();
  }, { passive: true });

  if (HAS_END) addEventListener('scrollend', () => { ended = true; }, { passive: true });

  return {
    set(list) { points = list; },
    /** A scripted jump (a world closed, a deep link, a language change): whatever was going on is dropped. */
    cancel: drop,
    get state() { return { anim: !!anim, hold: !!hold, gesture: g ? g.src : null, points }; },
  };
}
