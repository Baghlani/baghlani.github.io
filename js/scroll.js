// Scroll scenes without layout thrash: geometry is measured once (and on resize), scroll events only
// set a flag, and all progress maths + style writes happen in the shared ticker.
import { tick, damp, clamp } from './ticker.js';

export class Scroller {
  /** @param {HTMLElement|Window} target scroll container (a world layer) or window (the index). */
  constructor(target) {
    this.isWin = target === window;
    this.el = this.isWin ? document.documentElement : target;
    this.target = target;
    this.scenes = new Set();
    this.y = 0; this.vh = 1; this.vw = 1;
    this.needMeasure = true; this.dirty = true; this.active = true;
    this.untick = null; this.idle = 0;
    this.onScroll = () => { this.dirty = true; this.wake(); };
    target.addEventListener('scroll', this.onScroll, { passive: true });
    this.ro = new ResizeObserver(() => { this.needMeasure = true; this.dirty = true; this.wake(); });
    this.ro.observe(this.el);
    if (this.el.firstElementChild && !this.isWin) this.ro.observe(this.el.firstElementChild);
    if (this.isWin) this.ro.observe(document.body);
  }

  scrollTop() { return this.isWin ? window.scrollY : this.el.scrollTop; }

  /**
   * Add a scene.
   *  type 'pin'     progress 0..1 while a tall section with a sticky child scrolls (top hits top -> bottom hits bottom)
   *  type 'through' progress 0..1 from the section entering the viewport to leaving it
   *  type 'exit'    progress 0..1 while the section scrolls out through the top (top at top -> bottom at top)
   *  k              damping rate (0 = follow scroll exactly; 6..12 = eased)
   */
  add(node, { type = 'pin', k = 0, onProgress, onMeasure } = {}) {
    const s = { node, type, k, onProgress, onMeasure, top: 0, h: 1, cur: -1, target: 0 };
    this.scenes.add(s);
    this.needMeasure = true; this.dirty = true; this.wake();
    return { remove: () => this.scenes.delete(s), scene: s };
  }

  /** Document offset of an element inside this scroller. Call it from onMeasure (it reads layout). */
  offset(node) {
    const base = this.isWin ? 0 : this.el.getBoundingClientRect().top;
    return node.getBoundingClientRect().top - base + this.scrollTop();
  }

  measure() {
    this.needMeasure = false;
    const y = this.scrollTop();
    const base = this.isWin ? 0 : this.el.getBoundingClientRect().top;
    this.vh = this.isWin ? window.innerHeight : this.el.clientHeight;
    this.vw = this.isWin ? window.innerWidth : this.el.clientWidth;
    for (const s of this.scenes) {
      const r = s.node.getBoundingClientRect();
      s.top = r.top - base + y; s.h = r.height;
      if (s.onMeasure) s.onMeasure(s, this);
    }
  }

  wake() {
    if (this.untick || !this.active) return;
    this.idle = 0;
    this.untick = tick((dt) => this.frame(dt));
  }
  sleep() { if (this.untick) { this.untick(); this.untick = null; } }

  frame(dt) {
    if (this.needMeasure) this.measure();
    const y = this.scrollTop();
    const dir = y >= this.y ? 1 : -1;
    this.y = y;
    let moving = false;
    for (const s of this.scenes) {
      const span = s.type === 'pin' ? Math.max(1, s.h - this.vh) : s.type === 'exit' ? Math.max(1, s.h) : s.h + this.vh;
      const from = s.type === 'through' ? s.top - this.vh : s.top;
      s.target = clamp((y - from) / span);
      let next = s.target;
      if (s.k > 0 && s.cur >= 0) {
        next = damp(s.cur, s.target, s.k, dt);
        if (Math.abs(next - s.target) < 0.0005) next = s.target; else moving = true;
      }
      if (next !== s.cur) { s.cur = next; s.onProgress && s.onProgress(next, { y, vh: this.vh, vw: this.vw, dir, raw: s.target }); }
    }
    if (!moving && !this.dirty) { if (++this.idle > 2) this.sleep(); } else this.idle = 0;
    this.dirty = false;
  }

  /** Stop/start processing (a closed world should cost nothing). */
  setActive(on) { this.active = on; if (on) { this.dirty = true; this.needMeasure = true; this.wake(); } else this.sleep(); }

  destroy() {
    this.sleep();
    this.target.removeEventListener('scroll', this.onScroll);
    this.ro.disconnect();
    this.scenes.clear();
  }
}
