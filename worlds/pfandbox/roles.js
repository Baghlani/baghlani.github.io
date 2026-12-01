// "One sack, five people": the five roles of the operation, shown one at a time while the section is
// pinned. A sack travels along a rail of five stations; the station it reaches lights up and that
// role's software and job are shown. Copy: strings roles.*.
import { ic } from './icons.js';

const ICONS = ['home', 'truck', 'building-warehouse', 'heart-handshake', 'route'];
const N = ICONS.length;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

export function rolesSection(sec, api) {
  const { t } = api;
  sec.classList.add('pf-rl');
  sec.innerHTML = `<div class="pf-rl__pin">
    <div class="pf-rl__head"><h2 class="w-h2">${t('roles.title')}</h2><p class="pf-rl__sub">${t('roles.sub')}</p></div>
    <div class="pf-rl__body">
      <div class="pf-rl__rail" aria-hidden="true">
        <span class="pf-rl__line"><i></i></span>
        ${ICONS.map((name) => `<span class="pf-rl__node">${ic(name)}</span>`).join('')}
        <span class="pf-rl__sack"><img src="${api.media('media/sack.webp')}" width="639" height="742" alt="" decoding="async" loading="lazy"></span>
      </div>
      <ol class="pf-rl__list">${ICONS.map((_, i) => `<li class="pf-rl__role">
        <h3 class="pf-rl__name">${t(`roles.${i + 1}.n`)}</h3>
        <p class="pf-rl__for">${t(`roles.${i + 1}.for`)}</p>
        <p class="pf-rl__text">${t(`roles.${i + 1}.b`)}</p></li>`).join('')}</ol>
    </div>
  </div>`;
  const rail = sec.querySelector('.pf-rl__rail');
  const fill = sec.querySelector('.pf-rl__line i');
  const sack = sec.querySelector('.pf-rl__sack');
  const nodes = [...sec.querySelectorAll('.pf-rl__node')];
  const roles = [...sec.querySelectorAll('.pf-rl__role')];
  const dir = api.rtl ? -1 : 1;

  let step = 0, active = -1, last = 0;
  const measure = () => { step = rail.clientWidth / N; };
  api.on(window, 'resize', () => { measure(); paint(last); }, { passive: true });

  function paint(p) {
    last = p;
    if (!step) measure(); // first paint after the world became visible
    const x = clamp(p * N, 0, N - 0.001);
    const i = Math.floor(x);
    // The sack rests at a station for most of its stretch and moves on at the end of it.
    const move = i < N - 1 ? smooth(0.7, 1, x - i) : 0;
    const pos = i + move;
    sack.style.transform = `translate3d(${(dir * pos * step).toFixed(1)}px, ${(-Math.sin(move * Math.PI) * 14).toFixed(1)}px, 0) rotate(${(dir * Math.sin(move * Math.PI) * 7).toFixed(1)}deg)`;
    fill.style.transform = `scaleX(${(pos / (N - 1)).toFixed(4)})`;
    if (i === active) return;
    active = i;
    nodes.forEach((n, k) => { n.classList.toggle('is-on', k <= i); n.classList.toggle('is-now', k === i); });
    roles.forEach((r, k) => { r.classList.toggle('is-on', k === i); r.classList.toggle('is-past', k < i); });
  }
  paint(0);
  api.pin(sec, paint, 10);
}
