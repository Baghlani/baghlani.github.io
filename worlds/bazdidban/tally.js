// The number beat, right after the shift. While the section is pinned, scroll drives one sequence:
// 338,350 counts up alone, then its label; that slide lifts away and the funnel unfolds a row at a time
// (examined, Persian, the screening layers one by one, live). The big number is not written again: the
// funnel's second row is named, not numbered.
// Bars are to scale: each is that count's share of the channels examined. Copy: strings n1 and funnel.*.
// (funnel.about is the "about 500,000" format: a tilde in EN / RU, a word in FA, where a tilde lands on the wrong side.)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const easeOut = (k) => 1 - Math.pow(1 - k, 3);

const EXAMINED = 505000;   // every channel the engine examined, in any language (shown as "~500,000")
const FOUND = 338350;      // identified as Persian
const LIVE = 33370;        // on the public site today (shown as "33,000+")
const LAYERS = 5;
const SPAN = 4.2;          // section height in viewport heights (.bz-tally in world.css), until it is measured

export function tallySection(sec, api) {
  const { t, num } = api;
  sec.classList.add('bz-tally');
  const row = (value, key, share, cls = '') => `<li class="bz-fn__row${cls}"><p><b>${value}</b><span>${t(key)}</span></p><i data-w="${share.toFixed(4)}"></i></li>`;
  sec.innerHTML = `<div class="bz-tally__pin">
    <div class="bz-tally__count">
      <p class="bz-tally__num" aria-label="${num(FOUND)}"><b aria-hidden="true">${num(0)}</b></p>
      <p class="bz-tally__label">${t('n1')}</p>
    </div>
    <div class="bz-tally__funnel">
      <h2 class="w-h2">${t('funnel.title')}</h2>
      <ol class="bz-fn">
        ${row(t('funnel.about', { n: num(500000) }), 'funnel.examined', 1)}
        ${row(t('funnel.persianMark'), 'funnel.persian', FOUND / EXAMINED)}
        <li class="bz-fn__screen"><ul>${Array.from({ length: LAYERS }, (_, i) => `<li>${t(`funnel.l${i + 1}`)}</li>`).join('')}</ul></li>
        ${row(`${num(33000)}+`, 'funnel.live', LIVE / EXAMINED, ' bz-fn__row--live')}
      </ol>
    </div>
  </div>`;
  const q = (s) => sec.querySelector(s);
  const digits = q('.bz-tally__num b');
  const count = q('.bz-tally__count'), label = q('.bz-tally__label');
  const title = q('.bz-tally__funnel .w-h2');
  const rows = [...sec.querySelectorAll('.bz-fn__row')];
  const bars = rows.map((r) => r.querySelector('i'));
  const shares = bars.map((b) => Number(b.dataset.w));
  const layers = [...sec.querySelectorAll('.bz-fn__screen li')];

  // Style writes are skipped when the rounded value has not changed, so a resting scroll costs nothing.
  const seen = new Map();
  const fade = (node, k, dy = 14) => {
    const v = Math.round(k * 100);
    if (seen.get(node) === v) return;
    seen.set(node, v);
    node.style.opacity = v / 100;
    node.style.transform = v >= 100 ? '' : `translate3d(0,${((1 - k) * dy).toFixed(1)}px,0)`;
  };
  const grow = (node, k) => {
    const v = Math.round(k * 1000);
    if (seen.get(node) === v) return;
    seen.set(node, v);
    node.style.transform = `scaleX(${(v / 1000).toFixed(3)})`;
  };

  // The real height in viewport heights, read once per size (never per frame).
  let span = SPAN, measured = false;
  api.on(window, 'resize', () => { measured = false; }, { passive: true });

  let shown = -1;
  function paint(p, info) {
    if (!measured && info && info.vh > 0) { const h = sec.offsetHeight; if (h > 0) { span = h / info.vh; measured = true; } }
    const y = p * (span + 1);                 // viewport heights scrolled since the section's top came in
    const pin = clamp((y - 1) / (span - 1));  // 0..1 while the section is pinned
    // The count starts as the number rises into view and lands shortly after the section pins.
    const n = Math.round(FOUND * easeOut(clamp((y - 0.5) / 1.25)));
    if (n !== shown) { shown = n; digits.textContent = num(n); }
    fade(label, smooth(0.2, 0.27, pin));
    const out = smooth(0.4, 0.47, pin);
    const v = Math.round((1 - out) * 100);
    if (seen.get(count) !== v) {
      seen.set(count, v);
      count.style.opacity = v / 100;
      count.style.transform = `translate3d(0,${(-out * 36).toFixed(1)}px,0)`;
      count.style.visibility = v ? '' : 'hidden';
    }
    fade(title, smooth(0.45, 0.52, pin), 22);
    fade(rows[0], smooth(0.49, 0.56, pin)); grow(bars[0], shares[0] * smooth(0.5, 0.6, pin));
    fade(rows[1], smooth(0.58, 0.65, pin)); grow(bars[1], shares[1] * smooth(0.59, 0.68, pin));
    layers.forEach((l, i) => fade(l, smooth(0.7 + i * 0.038, 0.74 + i * 0.038, pin), 10));
    fade(rows[2], smooth(0.9, 0.95, pin)); grow(bars[2], shares[2] * smooth(0.91, 0.97, pin));
  }
  paint(0);
  api.through(sec, paint, 10);
}
