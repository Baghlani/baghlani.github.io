// The one requestAnimationFrame loop. Everything that animates per frame (WebGL, scroll scenes,
// counters) subscribes here; when nothing is subscribed, no frame is requested.

const subs = new Set();
let list = [];
let stale = false;
let raf = 0;
let last = 0;

function frame(now) {
  // Inside a frame `raf` stays set, so a subscriber that subscribes another one (or itself again) from its callback
  // does not request a second frame: the request at the end of this one covers it.
  raf = -1;
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  // Iterate a snapshot: a subscriber added during this frame starts on the next one.
  if (stale) { list = [...subs]; stale = false; }
  for (let i = 0; i < list.length; i++) { const fn = list[i]; if (subs.has(fn)) fn(dt, now / 1000); }
  raf = subs.size ? requestAnimationFrame(frame) : 0;
}

/** Subscribe `fn(dt, time)` (seconds). Returns an unsubscribe function. */
export function tick(fn) {
  subs.add(fn);
  stale = true;
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  return () => { subs.delete(fn); stale = true; };
}

/** Frame-rate independent damping: move `cur` toward `target` with rate `k` (higher = snappier). */
export const damp = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
export const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
