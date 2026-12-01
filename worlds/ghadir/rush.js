// The claim rush, unfolding with scroll (pinned): claims pour in around a stack of books, crowding, two of
// them reaching for the same place; then every claim takes places of its own (one per book, consecutive,
// so no number can appear twice), the count climbs to about 1,000 and the stack is wrapped into a parcel.
// DOM only, transforms and opacity. The tickets are a small sample; the counter is the real figure.
const CLAIMED = 1000;
// Books per claim in the sample: a person signs up themselves and their family.
const SIZES = [3, 1, 2, 4, 2, 1, 3, 2, 1, 4, 2, 3];
const CLASH = [2, 7];     // the two claims that start on the same place
const WANTED = 7;         // the place both reach for

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const band = (p, a, b) => clamp((p - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const inOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const out = (k) => 1 - Math.pow(1 - k, 3);
const rng = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

export function rushSection(sec, api) {
  const { t, num } = api;
  sec.classList.add('gh-rush');
  if (api.reduced) sec.classList.add('is-still');
  const plural = new Intl.PluralRules(api.lang);
  const books = (n) => { const k = `ui.books.${plural.select(n)}`; return t(api.has(k) ? k : 'ui.books.other', { n: num(n) }); };
  let next = 1;
  const tickets = SIZES.map((n, i) => {
    const from = next, to = next + n - 1;
    next = to + 1;
    const clash = CLASH.includes(i);
    const got = n > 1 ? t('rush.places', { a: num(from), b: num(to) }) : t('rush.place', { a: num(from) });
    return `<div class="gh-tk${clash ? ' is-clash' : ''}">
      <b>${books(n)}</b>
      <span class="gh-tk__st"><span class="gh-tk__want">${clash ? t('rush.want', { a: num(WANTED) }) : t('rush.wait')}</span><span class="gh-tk__got">${got}</span></span>
      ${CHECK}
    </div>`;
  }).join('');
  sec.innerHTML = `<div class="gh-rush__pin">
    <header class="gh-rush__head">
      <h2 class="w-h2">${t('rush.title')}</h2>
      <div class="gh-rush__caps">${[1, 2, 3].map((i) => `<p class="w-body${i === 1 ? ' is-on' : ''}">${t(`rush.c${i}`)}</p>`).join('')}</div>
    </header>
    <div class="gh-rush__field">
      <div class="gh-pile">
        <div class="gh-pile__art" aria-hidden="true">
          <img class="gh-pile__books" src="${api.media('media/rush-books.webp')}" width="518" height="431" alt="" loading="lazy" decoding="async">
          <img class="gh-pile__parcel" src="${api.media('media/rush-parcel.webp')}" width="509" height="335" alt="" loading="lazy" decoding="async">
        </div>
        <p class="gh-count"><b>${num(0)}</b><span>${t('rush.count')}</span></p>
      </div>
      <div class="gh-rush__tickets" aria-hidden="true">${tickets}</div>
    </div>
  </div>`;

  const field = sec.querySelector('.gh-rush__field');
  const pile = field.querySelector('.gh-pile');
  const counter = pile.querySelector('.gh-count');
  const count = counter.querySelector('b');
  const tks = [...field.querySelectorAll('.gh-tk')];
  const caps = [...sec.querySelectorAll('.gh-rush__caps p')];

  let W = 0, H = 0, chaos = [], order = [], home = { x: 0, y: 0 }, mid = { x: 0, y: 0 };
  let p = api.reduced ? 1 : 0, painted = -1, shown = '', cap = 0;

  // Desktop: two columns either side of the stack. Narrow: the stack on top, two columns underneath.
  function layout() {
    const wide = W >= 1000;
    const tw = wide ? 190 : Math.min(176, (W - 10) / 2), th = wide ? 62 : 50, gx = wide ? 14 : 10, gy = wide ? 14 : 8;
    const dir = api.rtl ? -1 : 1;
    const rowsFit = Math.min(5, Math.max(3, Math.floor((H - 186 + gy) / (th + gy))));
    const spare = Math.max(0, H - 186 - rowsFit * (th + gy)) / 2; // narrow: centres stack + tickets in the field
    const top = -H / 2 + spare + 186;                             // first row's top edge, from the centre
    const visible = wide ? SIZES.length : 2 * rowsFit;
    order = tks.map((_, i) => {
      if (i >= visible) return null;
      if (wide) {
        // 3 + 2 rows: claims 1..10 read row by row, two on each side of the stack.
        const row = Math.floor(i / 4), c = i % 4;
        const side = c < 2 ? -1 : 1, inner = c === 1 || c === 2;
        const rows = Math.ceil(SIZES.length / 4);
        return { x: side * (140 + tw / 2 + (inner ? 0 : tw + gx)) * dir, y: (row - (rows - 1) / 2) * (th + gy) };
      }
      return { x: (i % 2 ? 1 : -1) * ((tw + gx) / 2) * dir, y: top + Math.floor(i / 2) * (th + gy) + th / 2 };
    });
    const rnd = rng(wide ? 1402 : 77);
    chaos = tks.map((_, i) => {
      const a = (i / tks.length) * Math.PI * 2 + rnd() * 0.9, k = 0.45 + rnd() * 0.5;
      const rx = Math.max(0, W / 2 - tw / 2), ry = Math.max(0, H / 2 - th);
      return { x: Math.cos(a) * rx * k, y: Math.sin(a) * ry * k, r: (rnd() - 0.5) * 44 };
    });
    const [a, b] = CLASH;
    chaos[b] = { x: chaos[a].x + 26 * (chaos[a].x > 0 ? -1 : 1), y: chaos[a].y + (wide ? 52 : 44), r: chaos[a].r + 13 };
    tks.forEach((el) => { el.style.width = `${tw}px`; el.style.height = `${th}px`; });
    home = { x: 0, y: wide ? 0 : -H / 2 + spare + 88 };
    mid = { x: 0, y: wide ? 0 : -H * 0.04 };
    painted = -1;
  }

  function paint(v) {
    p = v;
    const at = p < 0.34 ? 0 : p < 0.78 ? 1 : 2;
    if (at !== cap) { caps[cap].classList.remove('is-on'); caps[at].classList.add('is-on'); cap = at; }
    const k = band(p, 0.5, 0.84);
    const text = k >= 1 ? t('rush.about', { n: num(CLAIMED) }) : num(Math.round((CLAIMED * k) / 10) * 10);
    if (text !== shown) { shown = text; count.textContent = text; }
    if (!W || Math.abs(p - painted) < 0.0004) return;
    painted = p;
    const press = out(band(p, 0, 0.32));
    const settle = band(p, 0.34, 0.74);
    tks.forEach((el, i) => {
      const o = order[i], c = chaos[i];
      const arrive = band(p + 0.09, i * 0.022, i * 0.022 + 0.07);
      const s = o ? inOut(clamp((settle - i * 0.03) / 0.7)) : 0;
      const gone = o ? 0 : inOut(band(p, 0.34, 0.52));
      const pull = 1 - press * 0.18, jit = (1 - s) * press * (1 - gone);
      const cx = c.x * pull + Math.sin(i * 2.1 + p * 30) * 6 * jit, cy = c.y * pull + Math.cos(i * 1.7 + p * 26) * 5 * jit;
      const x = o ? lerp(cx, o.x, s) : cx, y = o ? lerp(cy, o.y, s) : cy + gone * 40;
      el.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${(c.r * (1 - s)).toFixed(2)}deg) scale(${lerp(1.25, 1, arrive).toFixed(3)})`;
      el.style.opacity = (arrive * (1 - gone)).toFixed(3);
      el.style.zIndex = s > 0.5 ? 20 + i : CLASH.includes(i) ? 14 + i : i;
      el.classList.toggle('is-ok', s > 0.85);
    });
    const pk = inOut(settle), wrap = inOut(band(p, 0.8, 0.94));
    pile.style.transform = `translate(-50%, -50%) translate3d(${lerp(mid.x, home.x, pk).toFixed(1)}px, ${lerp(mid.y, home.y, pk).toFixed(1)}px, 0)`;
    pile.style.setProperty('--wrap', wrap.toFixed(3));
    counter.style.opacity = band(p, 0.54, 0.66).toFixed(3); // only once the crowd has cleared it
  }

  // The world is built hidden (0 x 0): lay out whenever the field gets or changes its size.
  const ro = new ResizeObserver(([e]) => {
    const { width, height } = e.contentRect;
    if (width < 2 || height < 2 || (Math.abs(width - W) < 1 && Math.abs(height - H) < 1)) return;
    W = width; H = height;
    layout();
    paint(p);
  });
  ro.observe(field);
  paint(p);
  if (!api.reduced) api.pin(sec, paint, 10);
  return { destroy() { ro.disconnect(); } };
}
