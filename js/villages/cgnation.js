// CG Nation on the home page: the sculpture, then the wall of new work. The scene (cgnation-stage.js) is a wall
// covered edge to edge with the community's real work, cut cell by cell from the captures of the site's own home
// wall, with real gallery tiles and an artist's works floating in front of it; in front of all that stands the
// world's own bust on a turntable.
//   1  what it is: the home of Iran's digital artists, with the site's own two counters (artists, artworks),
//      while the sculpture goes from wireframe cage to finished clay with the scroll (a long beat: PACE)
//   2  the front page: the wall. A tapped work comes forward and opens its page card: where it lives on the
//      site (the front page, the gallery with its category, an artist's profile) and, where the site names
//      them, its artist and title
//   3  his part: the current version rebuilt from scratch. The scene drops to its wireframe, three real
//      phone pages of the site arrive and an orange line renders everything again; role, period, team
// With a mouse, the camera looks a little toward the pointer.
import strings from '../../strings/v-cgnation.js';

// The stage reads this object; the village has its own copy, apart from the full world's.
const shared = { rtl: false, fine: false, px: 0, py: 0 };
// The site's public counters (worlds/cgnation/world.js numbers n1, n2: artists, artworks).
const COUNTS = [20437, 8514];
// Categories of the sixteen gallery tiles, as worlds/cgnation/theatre.js files them ('' = not shown).
const TILE_CATS = ['char', 'char', 'arch', 'env', '', '', 'char', '', 'env', '', '', 'arch', 'env', 'env', '', 'char'];
const DREAMY = 5;   // works.webp cell of "Dreamy Bedroom" (cgnation-stage.js)
const DREAMY_PAGE = { file: 'dreamy.webp', W: 864, H: 486, px: [0, 0, 864, 486] };   // its render, as its page shows it
const MARK_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export default {
  id: 'cgnation',
  strings,
  beats: 3,
  // Viewports of scroll per beat and for the fork. Beat 1 (the sculpture) and beat 3 (the wall as a sketch, then
  // the colour sweeping back) get far more scroll than the others: the sculpture is finished by about 70 % of
  // its beat (about 1.3 screens of scroll) and then turns, whole, for the rest of it; the sketch holds for a
  // while, then the colour comes in slowly (both timed in cgnation-stage.js pose()).
  pace: [1.6, 0.7, 1.5, 0.5],
  // Beat 1: a point where the sculpture is finished (BUST_DONE). Beat 3: the sketch, then the colour restored.
  snap: [[0.74], [0.25], [0.2, 0.97], [0.25]],
  scene: [0, 1],
  async stage(c) {
    const { cgStage } = await import('./cgnation-stage.js');
    shared.rtl = c.rtl; shared.fine = c.finePointer; shared.px = shared.py = 0;
    return { factory: cgStage(shared), opts: { clear: 0x1a2029, clearAlpha: 1 } };
  },
  build(c) {
    // ---- Beat 1: the two counters ----------------------------------------------------------------------
    const nums = document.createElement('ul');
    nums.className = 'cgv-nums';
    nums.innerHTML = COUNTS.map((n, k) => `<li><b>${c.num(n)}</b><span>${c.t(`n${k + 1}`)}</span></li>`).join('');
    c.beats[0].appendChild(nums);

    // ---- Beat 2: a tapped work opens its page card -------------------------------------------------------
    const card = document.createElement('div');
    card.className = 'cgv-card';
    card.hidden = true;
    card.innerHTML = `<div class="cgv-card__in" role="dialog" aria-modal="false">
        <p class="cgv-card__bar"><img src="${c.media('logo.webp')}" width="218" height="56" alt="" decoding="async"><span>${c.t('card.site')}</span>
          <button type="button" class="cgv-card__x" aria-label="${c.t('card.close')}">${MARK_X}</button></p>
        <div class="cgv-card__pic"></div>
        <div class="cgv-card__body"><p class="cgv-card__k"></p><p class="cgv-card__t"></p><p class="cgv-card__b"></p></div>
      </div>`;
    c.custom.appendChild(card);
    const inner = card.firstElementChild, pic = card.querySelector('.cgv-card__pic');
    const kEl = card.querySelector('.cgv-card__k'), tEl = card.querySelector('.cgv-card__t'), bEl = card.querySelector('.cgv-card__b');
    let ctl = null, open = null, hideTimer = 0, beatNow = -1, visitNow = 0, openedAt = 0;
    c.onStage((s) => { ctl = s; });

    const text = (el, s, persian) => {
      el.hidden = !s;
      el.textContent = '';
      if (!s) return;
      if (persian) { const b = document.createElement('bdi'); b.dir = 'rtl'; b.textContent = s; el.appendChild(b); } else el.textContent = s;
    };
    function fill(p) {
      // The picture: the same cell of the same capture the wall shows. The featured work shows its render
      // as its own page does (dreamy.webp), not the album cover of the profile grid.
      const dreamy = p.kind === 'work' && p.cell === DREAMY;
      const src = dreamy ? DREAMY_PAGE : p;
      const [x0, y0, x1, y1] = src.px, w = x1 - x0, h = y1 - y0;
      pic.style.backgroundImage = `url('${c.media(src.file)}')`;
      pic.style.backgroundSize = `${((src.W / w) * 100).toFixed(3)}% ${((src.H / h) * 100).toFixed(3)}%`;
      pic.style.backgroundPosition = `${src.W > w ? ((x0 / (src.W - w)) * 100).toFixed(3) : 0}% ${src.H > h ? ((y0 / (src.H - h)) * 100).toFixed(3) : 0}%`;
      pic.style.aspectRatio = `${w} / ${h}`;
      card.classList.toggle('is-featured', dreamy);
      if (p.kind === 'wall') { text(kEl, c.t('card.wall.k')); text(tEl, ''); text(bEl, c.t('card.wall')); }
      else if (p.kind === 'tile') { const cat = TILE_CATS[p.cell]; text(kEl, cat ? c.t(`cat.${cat}`) : c.t('card.tile.k')); text(tEl, ''); text(bEl, c.t('card.tile')); }
      else if (dreamy) { text(kEl, c.t('card.dreamy.k')); text(tEl, c.t('card.dreamy.t')); text(bEl, c.t('card.artist'), true); }
      else { text(kEl, c.t('card.work.k')); text(tEl, c.t('card.artist'), true); text(bEl, c.t('card.work')); }
      inner.setAttribute('aria-label', tEl.textContent || kEl.textContent);
    }
    // Where the card sits: next to its work, always above the captions on a phone, on the scene's side wide.
    function place(r) {
      const W = c.stageEl.clientWidth, H = c.stageEl.clientHeight;
      const w = card.offsetWidth, h = card.offsetHeight;
      let x, y, ox, oy;
      if (!c.wide()) {
        const lim = H * 0.62;
        x = (W - w) / 2;
        y = r.bottom + 12;
        if (y + h > lim) y = r.top - h - 12;
        y = clamp(y, 64, Math.max(64, lim - h));
        ox = clamp((r.left + r.right) / 2 - x, 0, w); oy = clamp((r.top + r.bottom) / 2 - y, 0, h);
      } else {
        // Keep to the scene's side of the screen: the captions own the other side.
        const lo = c.rtl ? 16 : W * 0.42, hi = (c.rtl ? W * 0.58 : W - 16) - w;
        const after = c.rtl ? r.left - w - 20 < lo : r.right + 20 <= hi;
        x = clamp(after ? r.right + 20 : r.left - w - 20, lo, Math.max(lo, hi));
        y = clamp((r.top + r.bottom) / 2 - h / 2, 72, Math.max(72, H * 0.86 - h));
        ox = after ? 0 : w; oy = clamp((r.top + r.bottom) / 2 - y, 0, h);
      }
      card.style.transform = `translate3d(${x.toFixed(0)}px, ${y.toFixed(0)}px, 0)`;
      inner.style.transformOrigin = `${ox.toFixed(0)}px ${oy.toFixed(0)}px`;
    }
    function show(p) {
      if (!ctl) return;
      clearTimeout(hideTimer);
      open = p; openedAt = visitNow;
      ctl.select(p);
      card.hidden = false;
      card.classList.remove('is-on');
      fill(p);
      const r = ctl.rectOf(p);
      if (r) place(r);
      requestAnimationFrame(() => card.classList.add('is-on'));
    }
    function close() {
      if (!open) return;
      open = null;
      if (ctl) ctl.select(null);
      card.classList.remove('is-on');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { card.hidden = true; }, c.reduced ? 0 : 260);
    }
    card.querySelector('.cgv-card__x').addEventListener('click', close);

    // A tap (no drag, no scroll) on a work in the scene's part of the screen opens it; anywhere else closes.
    let down = null;
    const onDown = (e) => { down = e.pointerType === 'mouse' && e.button !== 0 ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp }; };
    const onUp = (e) => {
      const tap = down && e.timeStamp - down.t < 600 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10;
      down = null;
      if (!tap || !ctl) return;
      const r = c.stageEl.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const inScene = c.wide() ? (c.rtl ? x < r.width * 0.62 : x > r.width * 0.38) : y < r.height * 0.6;
      const p = beatNow === 1 && inScene ? ctl.pickAt(x, y) : null;
      if (p && (!open || p.id !== open.id)) show(p); else close();
    };
    const onCancel = () => { down = null; };
    c.stageEl.addEventListener('pointerdown', onDown, { passive: true });
    c.stageEl.addEventListener('pointerup', onUp, { passive: true });
    c.stageEl.addEventListener('pointercancel', onCancel, { passive: true });
    const onKey = (e) => { if (e.key === 'Escape' && open) close(); };
    addEventListener('keydown', onKey);

    // ---- Beat 3: role, period, team ----------------------------------------------------------------------
    const facts = document.createElement('dl');
    facts.className = 'cgv-facts';
    facts.innerHTML = [1, 2, 3].map((k) => `<div><dt>${c.t(`r${k}.k`)}</dt><dd>${c.t(`r${k}.v`)}</dd></div>`).join('');
    c.beats[2].appendChild(facts);

    // A mouse turns the camera a little (touch does nothing: the page scrolls).
    const onMove = (e) => {
      if (e.pointerType !== 'mouse') return;
      shared.px = (e.clientX / innerWidth) * 2 - 1; shared.py = (e.clientY / innerHeight) * 2 - 1;
    };
    const onLeave = () => { shared.px = shared.py = 0; };
    if (c.finePointer) {
      c.root.addEventListener('pointermove', onMove, { passive: true });
      c.root.addEventListener('pointerleave', onLeave, { passive: true });
    }
    return {
      progress(visit, beat) {
        visitNow = visit;
        if (beat !== beatNow) { beatNow = beat; if (beat !== 1) close(); }
        // The camera keeps walking while a card is open: once its work has moved on, the card goes too.
        if (open && Math.abs(visit - openedAt) > 0.04) close();
      },
      // The sheet has gone: the card is put away at once (no closing animation into another section).
      hide() { close(); clearTimeout(hideTimer); card.hidden = true; beatNow = -1; onLeave(); },
      destroy() {
        clearTimeout(hideTimer);
        onLeave();
        c.stageEl.removeEventListener('pointerdown', onDown);
        c.stageEl.removeEventListener('pointerup', onUp);
        c.stageEl.removeEventListener('pointercancel', onCancel);
        removeEventListener('keydown', onKey);
        c.root.removeEventListener('pointermove', onMove);
        c.root.removeEventListener('pointerleave', onLeave);
      },
    };
  },
};
