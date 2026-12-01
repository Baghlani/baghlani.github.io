// Iran Gate shift: day zero -> day six.
// Day zero is one dark window with nothing in it (an empty repository) and loose price slips in a
// foreign currency lying over and around it, some already overwritten by a newer price, next to a list
// of apps that runs off the page. As the visitor scrolls, the window becomes the store: every slip
// flies to a card and turns into that app's price in Toman, and the list becomes the store's product count.
// DOM only; every frame writes transforms and opacities, positions come from the layout tables below.
import { SLIPS, SHIFT_APPS, appById, cellPos, SITE, REPO } from './data.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// Geometry in "su" (the window is W su wide; see --su in world.css). Chaos poses are [x, y, degrees]
// from the window's centre. The CSS grid uses the same numbers, so nothing is measured.
const LAYOUT = {
  phone: {
    W: 400, H: 414, cols: 2, n: 4, cw: 180, ch: 150, gap: 12, pad: 14, bar: 34, head: 40, pill: [90, 122],
    chaos: [[-116, -148, -9], [96, -176, 6], [134, -50, 12], [-142, -14, -5], [8, 66, 4], [46, 214, 8], [140, 262, -8]],
    list: [-112, 264, -6], count: [128, -153],
  },
  desk: {
    W: 600, H: 440, cols: 4, n: 8, cw: 132, ch: 156, gap: 12, pad: 18, bar: 36, head: 44, pill: [66, 128],
    chaos: [[-332, -148, -10], [-186, -206, 5], [66, -226, -4], [292, -172, 9], [-304, 6, 7], [-58, -64, -6], [182, 34, 4], [296, 122, -9], [-172, 150, -3], [44, 196, 8], [252, 262, -5]],
    list: [-378, 132, -7], count: [226, -162],
  },
};

export function shiftVisual(el, api) {
  const { t, num } = api;
  const dir = api.rtl ? -1 : 1;
  const wide = matchMedia('(min-width: 900px)');
  const apps = SHIFT_APPS.map(appById);
  const rows = [34, 52, 28, 46, 38, 56, 30];

  const root = api.el(`<div class="ig-shift" aria-hidden="true"><div class="ig-shift__box">
    <div class="ig-day">
      <p class="ig-day__line"><span class="ig-day__word">${t('day.word')}</span><span class="ig-day__num"><i>${[0, 1, 2, 3, 4, 5, 6].map((n) => `<b>${num(n)}</b>`).join('')}</i></span><span class="ig-day__end"><span class="ig-day__of">${t('day.of')}</span><span class="ig-day__live">${t('day.live')}</span></span></p>
      <p class="ig-day__pips">${'<i></i>'.repeat(6)}</p>
    </div>
    <div class="ig-win">
      <div class="ig-win__bar"><i></i><i></i><i></i>
        <span class="ig-win__tab"><b>${REPO}</b></span>
        <span class="ig-win__url"><b>${SITE}</b></span>
      </div>
      <div class="ig-win__body">
        <div class="ig-repo">
          <div class="ig-repo__tree"><b>${REPO}</b><span>${t('sv.files')}</span></div>
          <div class="ig-repo__main"><span class="ig-repo__ln">1</span><i class="ig-repo__cursor"></i><p>${t('sv.empty')}</p></div>
        </div>
        <div class="ig-store">
          <div class="ig-store__head"><span class="ig-mark"></span><b>${t('ui.brand')}</b><span class="ig-store__count">${t('sv.count')}</span></div>
          <ul class="ig-scards">${apps.map((a) => `<li class="ig-scard" style="--light:${a.light || '#8d8a84'}">
            <i class="ig-ico" style="background-position:${cellPos(a.cell)}"></i>
            <b>${t(`app.${a.id}`)}</b>
            <span class="ig-scard__pill"><em>${num(a.price)}</em><small>${t('u.tomanS')}</small></span>
          </li>`).join('')}</ul>
        </div>
      </div>
    </div>
    <div class="ig-loose ig-loose--list"><div class="ig-list">
      <b>${t('sv.list')}</b>
      ${rows.map((w, i) => `<span><i class="ig-list__dot" style="--h:${(i * 47) % 360}"></i><i style="width:${w}%"></i><i></i></span>`).join('')}
      <small>${t('sv.more')}</small>
    </div></div>
    ${SLIPS.map((s) => `<div class="ig-loose ig-loose--slip"><div class="ig-slip${s.was ? ' ig-slip--was' : ''}">${s.was ? `<s>${s.was}</s>` : ''}<p><b>${s.now}</b><small>${t('sv.mo')}</small></p></div></div>`).join('')}
  </div></div>`);
  el.appendChild(root);

  const repo = root.querySelector('.ig-repo');
  const store = root.querySelector('.ig-store');
  const tab = root.querySelector('.ig-win__tab');
  const url = root.querySelector('.ig-win__url');
  const count = root.querySelector('.ig-store__count');
  const cards = [...root.querySelectorAll('.ig-scard')];
  const pillEls = cards.map((c) => c.querySelector('.ig-scard__pill'));
  const slips = [...root.querySelectorAll('.ig-loose--slip')];
  const list = root.querySelector('.ig-loose--list');
  // The six days, counted by the same scroll that builds the store.
  const day = root.querySelector('.ig-day');
  const dayCol = day.querySelector('.ig-day__num i');
  const pips = [...day.querySelectorAll('.ig-day__pips i')];
  let shownDay = -1;
  const setDay = (n) => {
    if (n === shownDay) return;
    shownDay = n;
    dayCol.style.transform = `translate3d(0, ${(-n * 100) / 7}%, 0)`;
    pips.forEach((pip, i) => pip.classList.toggle('is-on', i < n));
    day.classList.toggle('is-live', n === 6);
  };
  const su = (n) => `calc(${n.toFixed(2)} * var(--su))`;
  const place = (node, x, y, r, s, a) => {
    node.style.transform = `translate3d(${su(x)}, ${su(y)}, 0) rotate(${r.toFixed(2)}deg) scale(${s.toFixed(3)})`;
    node.style.opacity = a.toFixed(3);
  };

  let last = 0;
  function setProgress(p) {
    last = p;
    setDay(Math.round(clamp((p - 0.12) / 0.6) * 6));
    const L = wide.matches ? LAYOUT.desk : LAYOUT.phone;
    // the window: empty repository -> store
    const out = smooth(0.12, 0.32, p), inn = smooth(0.3, 0.5, p);
    repo.style.opacity = (1 - out).toFixed(3);
    tab.style.opacity = (1 - out).toFixed(3);
    store.style.opacity = inn.toFixed(3);
    url.style.opacity = inn.toFixed(3);
    root.classList.toggle('is-live', p > 0.7);
    root.classList.toggle('is-empty', p < 0.2);

    const cx = L.count[0] * dir, cy = L.count[1];
    for (let i = 0; i < slips.length; i++) {
      const c = L.chaos[i];
      if (!c) { slips[i].style.opacity = 0; continue; }
      const k = clamp((p - 0.13 - i * 0.026) / 0.4), e = easeInOut(k);
      let tx, ty, end;
      if (i < L.n) {
        // this slip becomes the price of card i
        const col = i % L.cols, row = Math.floor(i / L.cols);
        tx = (-L.W / 2 + L.pad + col * (L.cw + L.gap) + L.pill[0]) * dir;
        ty = -L.H / 2 + L.bar + L.head + L.pad + row * (L.ch + L.gap) + L.pill[1];
        end = 0.86;
        const land = smooth(0.84, 1, k);
        pillEls[i].style.opacity = land.toFixed(3);
        const rise = smooth(0.34 + i * 0.03, 0.5 + i * 0.03, p);
        cards[i].style.opacity = rise.toFixed(3);
        cards[i].style.transform = `translate3d(0, ${su((1 - rise) * 14)}, 0)`;
      } else {
        // the rest are counted into the store's product total
        tx = cx; ty = cy; end = 0.62;
      }
      const lift = Math.sin(Math.PI * e) * -26;
      place(slips[i], lerp(c[0] * dir, tx, e), lerp(c[1], ty, e) + lift, c[2] * dir * (1 - e), lerp(1, i < L.n ? 0.86 : 0.5, e), 1 - smooth(end, 1, k));
    }
    for (let i = L.n; i < cards.length; i++) cards[i].style.opacity = 0;

    // the long list slides into the header and becomes the count
    const lk = easeInOut(clamp((p - 0.3) / 0.34));
    place(list, lerp(L.list[0] * dir, cx, lk), lerp(L.list[1], cy, lk), L.list[2] * dir * (1 - lk), lerp(1, 0.3, lk), 1 - smooth(0.55, 1, lk));
    const ck = smooth(0.56, 0.7, p);
    count.style.opacity = ck.toFixed(3);
    count.style.transform = `scale(${(0.8 + 0.2 * ck).toFixed(3)})`;
  }

  api.on(wide, 'change', () => setProgress(last));
  setProgress(0);
  return { setProgress };
}
