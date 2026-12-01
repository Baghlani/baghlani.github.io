// Problem -> solution. Before: the answer is scattered over map snippets, profile pages and group
// chats, and none of them says whether the place is open, what it costs or how to get there.
// After: the scraps are drawn into one ask field, the need is typed once, and three clean results
// come out with exactly those three answers on them.
// DOM only: every piece moves by transform and opacity, driven by the scroll progress of the pin.
import { mascot, glyph, ICON, MIC } from './art.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// Abstract map scraps (no third-party map, no logo): streets, a few pins, a question mark.
const MAP_A = `<svg viewBox="0 0 150 116" aria-hidden="true" focusable="false"><rect width="150" height="116" fill="#F6E7C1"/>
  <path d="M-4 34h158M-4 78h158M36 -4v124M96 -4v124" stroke="#fffaf0" stroke-width="9"/><path d="M-6 104 60 44l40 6 56-52" fill="none" stroke="#fffaf0" stroke-width="7"/>
  <rect x="46" y="42" width="40" height="28" rx="4" fill="#EBD49B"/><rect x="104" y="86" width="34" height="22" rx="4" fill="#EBD49B"/><rect x="6" y="6" width="22" height="20" rx="4" fill="#EBD49B"/>
  <g fill="#1A1405"><path d="M64 20c-5.5 0-9 4-9 8.6 0 6 9 14.4 9 14.4s9-8.400 9-14.400c0-4.600-3.500-8.600-9-8.600zm0 12a3.300 3.300 0 1 1 0-6.600 3.300 3.300 0 0 1 0 6.600z"/><path d="M118 46c-4.300 0-7 3.100-7 6.700 0 4.700 7 11.300 7 11.300s7-6.600 7-11.300c0-3.600-2.700-6.700-7-6.700zm0 9.400a2.600 2.600 0 1 1 0-5.200 2.600 2.600 0 0 1 0 5.200z"/><path d="M22 60c-4.300 0-7 3.100-7 6.700 0 4.700 7 11.300 7 11.300s7-6.600 7-11.300c0-3.600-2.700-6.700-7-6.700zm0 9.400a2.600 2.600 0 1 1 0-5.200 2.600 2.600 0 0 1 0 5.200z"/></g></svg>`;
const MAP_B = `<svg viewBox="0 0 118 96" aria-hidden="true" focusable="false"><rect width="118" height="96" fill="#F2E0B0"/>
  <path d="M-4 28h126M-4 66h126M30 -4v104M82 -4v104" stroke="#fff7e6" stroke-width="8"/>
  <path d="M14 82C30 60 44 70 58 48S88 30 104 12" fill="none" stroke="#1A1405" stroke-opacity="0.55" stroke-width="2.6" stroke-dasharray="1 6" stroke-linecap="round"/>
  <circle cx="14" cy="82" r="5" fill="#1A1405"/><path fill="#1A1405" d="M104 -2c-4.900 0-8 3.500-8 7.600 0 5.300 8 12.800 8 12.800s8-7.500 8-12.800c0-4.100-3.100-7.600-8-7.600z" transform="translate(0 2)"/></svg>`;
const GRID = ['#EBC872', '#D9A441', '#F4DFAE', '#C98A1E', '#F0D38F', '#E2B55A'];
const page = (label, n) => `<span class="mj-f__head"><i></i><b></b><b></b></span><span class="mj-f__grid">${GRID.slice(0, n).map((c, i) => `<i style="background:${GRID[(i * 5 + n) % GRID.length]}"></i>`).join('')}</span><span class="mj-f__dm">${label}</span>`;

/** [kind, x, y (share of the chaos area), turn (deg), size] per piece; portrait and landscape are composed separately. */
const CHAOS = {
  portrait: [
    ['mapA', 0.26, 0.13, -9, 1], ['chat1', 0.69, 0.07, 4, 1], ['pageA', 0.83, 0.37, 10, 1], ['tag1', 0.3, 0.34, -6, 1],
    ['chat2', 0.34, 0.53, -4, 1], ['tag2', 0.66, 0.56, 7, 1], ['mapB', 0.78, 0.74, 13, 1], ['pageB', 0.17, 0.79, -12, 1],
    ['chat3', 0.55, 0.93, 5, 1], ['call', 0.5, 0.71, -7, 1], ['tag3', 0.58, 0.24, -3, 1], ['chat4', 0.24, 1.02, 3, 1],
  ],
  landscape: [
    ['mapA', 0.17, 0.22, -9, 1.5], ['chat1', 0.4, 0.1, 4, 1.3], ['pageA', 0.86, 0.34, 10, 1.45], ['tag1', 0.3, 0.52, -6, 1.3],
    ['chat2', 0.5, 0.4, -4, 1.3], ['tag2', 0.71, 0.6, 7, 1.3], ['mapB', 0.66, 0.2, 13, 1.5], ['pageB', 0.1, 0.66, -12, 1.4],
    ['chat3', 0.8, 0.9, 5, 1.3], ['call', 0.57, 0.8, -7, 1.3], ['tag3', 0.79, 0.04, -3, 1.3], ['chat4', 0.34, 0.84, 3, 1.3],
  ],
};

export function shiftBuild(visual, api) {
  const { t, num } = api;
  const time = (h) => t('ui.t', { h: num(h) });
  const query = t('q1');
  const kinds = {
    mapA: `<i class="mj-f mj-f--map">${MAP_A}</i>`,
    mapB: `<i class="mj-f mj-f--map mj-f--mapB">${MAP_B}</i>`,
    chat1: `<i class="mj-f mj-f--chat">${t('shift.c1')}</i>`,
    chat2: `<i class="mj-f mj-f--chat mj-f--reply">${t('shift.c2')}</i>`,
    chat3: `<i class="mj-f mj-f--chat">${t('shift.c3')}</i>`,
    chat4: `<i class="mj-f mj-f--chat mj-f--reply">${t('shift.c4')}</i>`,
    pageA: `<i class="mj-f mj-f--page">${page(t('shift.page'), 6)}</i>`,
    pageB: `<i class="mj-f mj-f--page mj-f--pageB">${page(t('shift.page'), 4)}</i>`,
    call: `<i class="mj-f mj-f--call">${ICON.phone}<span>${t('shift.call')}</span></i>`,
    tag1: `<i class="mj-f mj-f--tag">${t('shift.t1')}</i>`,
    tag2: `<i class="mj-f mj-f--tag">${t('shift.t2')}</i>`,
    tag3: `<i class="mj-f mj-f--tag">${t('shift.t3')}</i>`,
  };
  const results = [
    { name: t('shift.r1.name'), open: t('ui.openUntil', { t: time(21) }), price: 250000, route: t('shift.walk', { n: num(8) }) },
    { name: t('shift.r2.name'), open: t('ui.openUntil', { t: time(23) }), price: 280000, route: t('shift.drive', { n: num(6) }) },
    { name: t('shift.r3.name'), open: t('shift.allday'), price: 310000, route: t('shift.drive', { n: num(9) }) },
  ];
  const order = CHAOS.portrait.map((c) => c[0]);
  const root = api.el(`<div class="mj-shift" aria-hidden="true">
    <div class="mj-shift__chaos">${order.map((k) => kinds[k]).join('')}</div>
    <div class="mj-shift__order">
      <div class="mj-sp"><span class="mj-sp__key">${mascot()}</span><span class="mj-sp__text"><b></b><i></i></span><span class="mj-sp__mic">${MIC}</span></div>
      <ul class="mj-sr">${results.map((r) => `<li class="mj-sc">
        <span class="mj-sc__tile">${glyph('clinic')}</span>
        <span class="mj-sc__body">
          <b>${r.name}</b>
          <span class="mj-sc__open"><i></i>${r.open}</span>
          <span class="mj-sc__facts"><span>${t('shift.price', { n: num(r.price) })}</span><span class="mj-sc__route">${ICON.route}${r.route}</span></span>
        </span>
      </li>`).join('')}</ul>
    </div>
  </div>`);
  visual.appendChild(root);
  const pieces = [...root.querySelectorAll('.mj-f')];
  const pill = root.querySelector('.mj-sp'), typed = pill.querySelector('b'), cards = [...root.querySelectorAll('.mj-sc')];
  const orderBox = root.querySelector('.mj-shift__order');
  const copy = visual.parentElement.querySelector('.w-shift__copy');
  const rnd = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

  // Geometry, measured on resize only.
  let W = 0, H = 0, u = 1, wide = false, dirty = true, area = { top: 80, h: 400 }, target = { x: 0, y: 0 }, set = CHAOS.portrait, progress = 0, shownChars = -1, clock = 0;
  const ro = new ResizeObserver(() => {
    W = visual.clientWidth; H = visual.clientHeight;
    if (!W || !H) return;
    const portrait = H > W * 1.05;
    const copyTop = copy ? copy.getBoundingClientRect().top - visual.getBoundingClientRect().top : H * 0.7;
    u = portrait ? clamp(Math.min(W / 390, (copyTop - 60) / 470), 0.72, 1.5) : clamp(Math.min((W - 150) / 1080, (copyTop - 100) / 280), 0.6, 1.5);
    root.style.setProperty('--su', `${u.toFixed(4)}px`);
    wide = !portrait;
    root.classList.toggle('is-wide', wide);
    set = portrait ? CHAOS.portrait : CHAOS.landscape;
    const top = portrait ? 74 : 86;
    area = { top, h: Math.max(200, copyTop - top - (portrait ? 34 : 30)) };
    // The ordered half is laid out by CSS inside this box; the pieces fly to the middle of its field.
    const boxH = portrait ? (54 + 14 + 3 * 84 + 2 * 10) * u : (70 + 30 + 132) * u;
    const boxTop = top + Math.max(0, (area.h - boxH) * (portrait ? 0.4 : 0.46));
    orderBox.style.top = `${boxTop.toFixed(1)}px`;
    target = { x: W / 2, y: boxTop + (portrait ? 27 : 35) * u };
    paint();
  });
  ro.observe(visual);
  if (copy) ro.observe(copy);

  function paint() {
    if (!W) return;
    const p = progress;
    pieces.forEach((el, i) => {
      const c = set[i];
      const delay = rnd(i, 3) * 0.16;
      const k = smooth(0.2 + delay, 0.5 + delay, p);
      // Loose: a slow drift, and a churn as the page scrolls (this is the "scrolling to find out").
      const dx = (rnd(i, 1) - 0.5) * 2, dy = (rnd(i, 2) - 0.5) * 2;
      const drift = api.reduced ? 0 : 1 - k;
      let x = c[1] * W + dx * p * 70 * u + Math.sin(clock * (0.5 + rnd(i, 4) * 0.4) + i) * 5 * u * drift;
      let y = area.top + c[2] * area.h + dy * p * 46 * u + Math.cos(clock * (0.42 + rnd(i, 5) * 0.4) + i * 2) * 6 * u * drift;
      let rot = c[3] + (rnd(i, 6) - 0.5) * p * 36 + Math.sin(clock * 0.5 + i) * 1.6 * drift;
      // Drawn in: an arc into the field.
      const e = k * k * (3 - 2 * k);
      const bend = Math.sin(e * Math.PI) * (i % 2 ? 1 : -1) * 46 * u;
      x = lerp(x, target.x, e) + bend * 0.6;
      y = lerp(y, target.y, e) - Math.abs(bend) * 0.25;
      rot += e * (i % 2 ? 70 : -70);
      const sc = c[4] * lerp(1, 0.18, e);
      el.style.opacity = (1 - smooth(0.72, 1, k)).toFixed(3);
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
    });
    // The field arrives, takes the sentence, and gives back three answers.
    const a = smooth(0.17, 0.3, p);
    const gulp = Math.sin(smooth(0.3, 0.6, p) * Math.PI * 7) * 0.012 * (p > 0.3 && p < 0.6 ? 1 : 0);
    pill.style.opacity = a.toFixed(3);
    pill.style.transform = `translate3d(0,${((1 - a) * 14).toFixed(1)}px,0) scale(${(lerp(0.92, 1, a) + gulp).toFixed(4)})`;
    const n = Math.round(query.length * clamp((p - 0.43) / 0.17));
    if (n !== shownChars) { shownChars = n; typed.textContent = query.slice(0, n); pill.classList.toggle('is-said', n === query.length); }
    cards.forEach((el, i) => {
      const k = smooth(0.6 + i * 0.075, 0.74 + i * 0.075, p);
      el.style.opacity = k.toFixed(3);
      el.style.transform = wide
        ? `translate3d(${((1 - k) * (1 - i) * 40 * u).toFixed(1)}px,${((1 - k) * -34 * u).toFixed(1)}px,0) scale(${lerp(0.9, 1, k).toFixed(3)})`
        : `translate3d(0,${((1 - k) * (-30 - i * 26) * u).toFixed(1)}px,0) scale(${lerp(0.92, 1, k).toFixed(3)})`;
    });
  }

  // One paint per frame: on scroll, and for the idle drift while the loose pieces are still on screen.
  if (!api.reduced) api.loop(visual, (dt) => { if (progress < 0.6) { clock += dt; dirty = true; } if (dirty) { dirty = false; paint(); } });

  return {
    setProgress(p) { progress = p; if (api.reduced) paint(); else dirty = true; },
    destroy() { ro.disconnect(); },
  };
}
