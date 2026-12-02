// Bazdidban on the home page: the black and red village. The scene is the world's own tunnel of real Persian
// YouTube channel pictures (worlds/bazdidban/tunnel.js), flown through as the visitor scrolls.
//   1  what it is: the map of Persian YouTube. A tap on a picture opens that channel's card, as the
//      directory shows it (name, subscribers, category): the same card the world's entrance opens
//   2  the engine: 338,350 counts up alone, then the screen every channel passes, one layer at a time
//   3  what is published so far: live channels, video pages, categories
import strings from '../../strings/v-bazdidban.js';
import { compactIn } from '../i18n.js';

const FOUND = 338350;                                         // Persian channels identified (CONTENT-v5 s.2)
const NUMBERS = [[33000, '+'], [727000, '+'], [26, '']];      // live today, video pages, categories
const LAYERS = 5;
const LOCALES = { en: 'en-US', ru: 'ru-RU', fa: 'fa-IR', tg: 'ru-RU' };
const STAGE_OPTS = { clear: 0x09090b, clearAlpha: 1 };        // the world's entrance.stageOpts
const MARK_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (k) => 1 - Math.pow(1 - k, 3);

// Set by stage(): the channel data of the tunnel's atlas (worlds/bazdidban/channels.js), loaded with the scene.
let CH = null;

export default {
  id: 'bazdidban',
  strings,
  beats: 3,
  // Beat 2: the count lands (to local 0.32), then five layers light from 0.44, 0.07 apart: three points.
  pace: [0.7, 1.4, 0.6, 0.5],
  snap: [[], [0.28, 0.56, 0.86], [0.2], [0.25]],
  scene: [0, 0.8],
  async stage() {
    const [tunnel, channels] = await Promise.all([import('../../worlds/bazdidban/tunnel.js'), import('../../worlds/bazdidban/channels.js')]);
    CH = channels;
    return { factory: tunnel.tunnelStage, opts: STAGE_OPTS };
  },
  build(c) {
    const nf = new Intl.NumberFormat(LOCALES[c.lang] || 'en-US');
    const compact = { format: (n) => compactIn(n, c.lang) };
    c.root.style.setProperty('--bzv-tun', `url('${c.media(`tunnel-${c.isMobile ? 'm' : '2k'}.webp`)}')`);

    // ---- Beat 1: a tapped picture opens its channel's card ------------------------------------------------
    const card = document.createElement('div');
    card.className = 'bzv-card';
    card.hidden = true;
    card.innerHTML = `<div class="bzv-card__in" role="dialog" aria-modal="false">
        <div class="bzv-card__banner"></div>
        <div class="bzv-card__body">
          <i class="bzv-card__av"></i>
          <p class="bzv-card__name"></p>
          <p class="bzv-card__meta"></p>
          <div class="bzv-card__foot"><p>${c.t('card.page')}</p><button type="button" class="bzv-card__x" aria-label="${c.t('card.close')}">${MARK_X}</button></div>
        </div>
      </div>`;
    c.custom.appendChild(card);
    const inner = card.firstElementChild;
    const av = card.querySelector('.bzv-card__av'), nameEl = card.querySelector('.bzv-card__name');
    const meta = card.querySelector('.bzv-card__meta'), banner = card.querySelector('.bzv-card__banner');
    let ctl = null, open = -1, size = { w: 300, h: 230, W: 390, H: 844 }, placed = '', hideTimer = 0, beatNow = -1;
    c.onStage((s) => { ctl = s; });

    // Where the card sits: next to its tile, always above the captions.
    function place(id, first) {
      const r = ctl && ctl.tileRect(id);
      if (!r) return;
      const { w, h, W, H } = size;
      const lim = H * (W < 900 ? 0.56 : 0.62);
      let x, y, ox, oy;
      if (W < 900) {
        x = (W - w) / 2;
        y = r.bottom + 14;
        if (y + h > lim) y = r.top - h - 14;
        y = clamp(y, 72, Math.max(72, lim - h));
        ox = clamp(r.cx - x, 0, w); oy = r.cy < y ? 0 : h;
      } else {
        const after = r.cx < W * 0.6;
        x = clamp(after ? r.right + 22 : r.left - w - 22, 16, W - w - 16);
        y = clamp(r.cy - h / 2, 80, Math.max(80, lim - h));
        ox = after ? 0 : w; oy = clamp(r.cy - y, 0, h);
      }
      const next = `translate3d(${x.toFixed(0)}px, ${y.toFixed(0)}px, 0)`;
      if (next !== placed) { placed = next; card.style.transform = next; }
      if (first) inner.style.transformOrigin = `${ox.toFixed(0)}px ${oy.toFixed(0)}px`;
    }
    function fill(cell) {
      const { CHANNELS, ATLAS16 } = CH;
      const ch = CHANNELS[cell];
      const col = cell % ATLAS16.cols, row = Math.floor(cell / ATLAS16.cols);
      av.style.backgroundPosition = `${(col / (ATLAS16.cols - 1)) * 100}% ${(row / (ATLAS16.rows - 1)) * 100}%`;
      if (ch) {
        nameEl.innerHTML = '<bdi></bdi>';
        nameEl.firstElementChild.textContent = ch.name;
        meta.innerHTML = `${c.t('card.subs', { n: compact.format(ch.subs) })}${ch.cat ? ` <i>·</i> ${c.t(`cat.${ch.cat}`)}` : ''}`;
      } else {
        nameEl.textContent = c.t('card.anon', { n: `${c.num(33000)}+` });
        meta.textContent = c.t('card.anonSub');
      }
      // The banner is the same avatar drawn very large: soft without any CSS blur.
      const Z = 334;
      banner.style.backgroundPosition = `${(size.w / 2 - (col + 0.5) * Z).toFixed(0)}px ${(46 - (row + 0.5) * Z).toFixed(0)}px`;
    }
    function show(id) {
      if (!ctl || !CH || id < 0) return;
      clearTimeout(hideTimer);
      open = id;
      ctl.select(id);
      card.hidden = false;
      card.classList.remove('is-on');
      size = { w: card.offsetWidth, h: card.offsetHeight, W: c.stageEl.clientWidth, H: c.stageEl.clientHeight };
      fill(ctl.cellOf(id));
      size.h = card.offsetHeight;
      place(id, true);
      requestAnimationFrame(() => card.classList.add('is-on'));
    }
    function close() {
      if (open < 0) return;
      open = -1;
      if (ctl) ctl.select(-1);
      card.classList.remove('is-on');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { card.hidden = true; }, c.reduced ? 0 : 260);
    }
    // Read by the tunnel when it is created: the card follows its tile while the tile drifts.
    c.stageEl.__bz = { onSelectMove(id) { if (id === open) place(id, false); } };
    card.querySelector('.bzv-card__x').addEventListener('click', close);

    // A tap (no drag, no scroll) on a picture in the upper part of the screen opens it.
    let down = null;
    const onDown = (e) => { down = e.pointerType === 'mouse' && e.button !== 0 ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp }; };
    const onUp = (e) => {
      const tap = down && e.timeStamp - down.t < 600 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10;
      down = null;
      if (!tap || !ctl) return;
      const r = c.stageEl.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const id = beatNow === 0 && y < r.height * (c.wide() ? 0.72 : 0.6) ? ctl.pickAt(x, y) : -1;
      if (id >= 0 && id !== open) show(id); else close();
    };
    const onCancel = () => { down = null; };
    c.stageEl.addEventListener('pointerdown', onDown, { passive: true });
    c.stageEl.addEventListener('pointerup', onUp, { passive: true });
    c.stageEl.addEventListener('pointercancel', onCancel, { passive: true });
    const onKey = (e) => { if (e.key === 'Escape' && open >= 0) close(); };
    addEventListener('keydown', onKey);

    // ---- Beat 2: the count, then the screen --------------------------------------------------------------
    const eng = document.createElement('div');
    eng.className = 'bzv-eng';
    const vars = { 2: { n: c.num(26) }, 4: { n: c.num(41000) } };
    eng.innerHTML = `<div class="bzv-count">
        <p class="bzv-count__n" aria-label="${c.num(FOUND)}"><b aria-hidden="true">${nf.format(0)}</b></p>
        <p class="bzv-count__l">${c.t('count')}</p>
      </div>
      <ol class="bzv-screen">${Array.from({ length: LAYERS }, (_, k) => `<li>${c.t(`l${k + 1}`, vars[k + 1])}</li>`).join('')}</ol>`;
    c.beats[1].appendChild(eng);
    const digits = eng.querySelector('.bzv-count__n b'), count = eng.querySelector('.bzv-count');
    const layers = [...eng.querySelectorAll('.bzv-screen li')];
    let shownN = -1, countOut = null, lit = -1;

    // ---- Beat 3: what is published so far ----------------------------------------------------------------
    const nums = document.createElement('ul');
    nums.className = 'bzv-nums';
    nums.innerHTML = NUMBERS.map(([n, plus], k) => `<li><b>${c.num(n)}${plus}</b><span>${c.t(`n${k + 1}`)}</span></li>`).join('');
    c.beats[2].appendChild(nums);

    return {
      progress(visit, beat, local) {
        if (beat !== beatNow) { beatNow = beat; if (beat !== 0) close(); }
        // 338,350 counts up while the beat arrives, holds, then gives its place to the screen.
        const k = beat === 1 ? (c.reduced ? 1 : easeOut(clamp((local - 0.02) / 0.3))) : beat > 1 ? 1 : 0;
        const n = Math.round(FOUND * k);
        if (n !== shownN) { shownN = n; digits.textContent = nf.format(n); }
        const out = beat > 1 || (beat === 1 && local > 0.4);
        if (out !== countOut) { countOut = out; count.classList.toggle('is-out', out); }
        const m = beat === 1 ? clamp(Math.floor((local - 0.44) / 0.07) + 1, 0, LAYERS) : beat > 1 ? LAYERS : 0;
        if (m !== lit) { lit = m; layers.forEach((li, i) => li.classList.toggle('is-in', i < m)); }
      },
      // The sheet has gone: the card is put away at once (no closing animation into another section).
      hide() { close(); clearTimeout(hideTimer); card.hidden = true; beatNow = -1; },
      destroy() {
        clearTimeout(hideTimer);
        delete c.stageEl.__bz;
        c.stageEl.removeEventListener('pointerdown', onDown);
        c.stageEl.removeEventListener('pointerup', onUp);
        c.stageEl.removeEventListener('pointercancel', onCancel);
        removeEventListener('keydown', onKey);
      },
    };
  },
};
