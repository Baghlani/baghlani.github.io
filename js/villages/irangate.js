// Iran Gate on the home page: the wheel of app icons (the world's own sunflower scene), and in front of it the
// thing that makes the shop worth building: its pricing robot.
//   1  the storefront: foreign apps, each with a price in Toman (drag the wheel to turn it)
//   2  the robot: it opens the lit app on a virtual Android phone, reads the Google Play price, and one
//      real Toman price after another lands on the board (prices of 28 November 2026, worlds/irangate/data.js)
//   3  it goes round again by itself; the three numbers
import strings from '../../strings/v-irangate.js';

// The four apps of the world's own price board, with the Toman prices the shop showed on 2026-11-28.
const BOARD = [['chatgpt', 2899000, 4], ['claude', 10299000, 2], ['perplexity', 9799000, 3], ['copilot', 2299000, 5]];
const cellPos = (cell) => `${((cell % 4) * 100) / 3}% ${(Math.floor(cell / 4) * 100) / 3}%`;
// Owner's figures (2026-11-30): about 3,000 apps priced by the robot, close to 2,000 of them live on the site today.
const NUMBERS = [['~', 3000], ['~', 2000], ['', 6]];
const SEED_COLS = 13, SEED_ROWS = 12;   // worlds/irangate/media/seeds.webp

export default {
  id: 'irangate',
  strings,
  beats: 3,
  // Beat 2: four prices land one after another (local 0.185 apart, see progress()): a point after each.
  pace: [0.6, 1.9, 0.9, 0.5],
  snap: [[], [0.28, 0.46, 0.65, 0.87], [0.2], [0.25]],
  scene: [0, 0.82],
  // The dive: the wheel is a flat dial drawn in screen space (no 3D camera), so it flies itself: it starts as a
  // small coin far off, grows and turns while the page scrolls until it is larger than the screen around the hub
  // (the scene's own first framing), then pulls back out and up after the fork (setView in sunflower.js).
  dive: { k: 0.14, dy: 0.04, spin: 2.4, out: { k: 0.28, dy: -0.3, spin: -0.7 } },
  async stage(c) {
    const m = await import('../../worlds/irangate/sunflower.js');
    const d = this.dive;
    const factory = async (ctx) => {
      const ctl = await m.entranceStage(ctx);
      if (ctl && ctl.setView) {
        ctl.setDive = (far, out) => {
          const a = far * far, o = out * out;
          ctl.setView(Math.exp(a * Math.log(d.k) + o * Math.log(d.out.k)), a * d.dy + o * d.out.dy, a * d.spin + o * d.out.spin);
        };
      }
      return ctl;
    };
    return { factory, opts: m.STAGE_OPTS };
  },
  build(c) {
    c.root.style.setProperty('--ig-icons', `url('${c.media('icons.webp')}')`);
    c.root.style.setProperty('--ig-seeds', `url('${c.media('seeds.webp')}')`);
    // The robot's phone sits over the hub of the wheel: the scene says where the hub is and which app is lit.
    // The phone shows that app (its icon is a cell of the scene's own atlas), a scan passes, the price is read.
    const bot = document.createElement('div');
    bot.className = 'igv-bot';
    bot.innerHTML = `<div class="igv-bot__phone"><i class="igv-bot__ico"></i><b class="igv-bot__app"><bdi></bdi></b>
      <p class="igv-bot__price"><i></i><span>${c.t('bot.done')}</span></p><i class="igv-bot__scan"></i></div>`;
    c.custom.appendChild(bot);
    const ico = bot.querySelector('.igv-bot__ico'), app = bot.querySelector('.igv-bot__app bdi');
    const name = document.createElement('p');
    name.className = 'igv-name';
    name.innerHTML = '<bdi></bdi>';
    c.custom.appendChild(name);
    let seeds = null, lit = -1, shown = '', phase = -1, readAt = 0;
    const label = (i) => {
      if (!seeds || i < 0) return;
      const text = (c.lang === 'fa' && seeds[i][1]) || seeds[i][0];
      name.firstElementChild.textContent = text; app.textContent = text;
      ico.style.backgroundPosition = `${((i % SEED_COLS) * 100) / (SEED_COLS - 1)}% ${(Math.floor(i / SEED_COLS) * 100) / (SEED_ROWS - 1)}%`;
    };
    import('../../worlds/irangate/seeds-data.js').then((m) => { seeds = m.SEEDS; label(lit); });
    const setPhase = (p) => { if (p !== phase) { phase = p; bot.dataset.phase = p; } };
    c.stageEl.__ig = {
      onFocus(i) { lit = i; label(i); readAt = performance.now(); setPhase(0); },
      onPlace(x, y, scale) {
        const next = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        if (next === shown) return;
        shown = next;
        bot.style.transform = next;
        bot.style.setProperty('--s', scale.toFixed(3));
        name.style.transform = `${next} translate(-50%, 0) scale(${Math.min(1.2, scale).toFixed(3)})`;
      },
    };
    // Every lit app (the scene holds one for 2.6 s) is read: the app opens, a scan passes, the price is in.
    let timer = 0;
    const tickPhase = () => { const dt = performance.now() - readAt; setPhase(dt < 500 ? 0 : dt < 1500 ? 1 : 2); };

    // Drag turns the wheel (horizontal only; vertical swipes scroll the page).
    let ctl = null, active = null;
    c.onStage((s) => { ctl = s; });
    const at = (e) => { const r = c.stageEl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const onDown = (e) => { if (e.button > 0 || !ctl) return; if (ctl.down(...at(e))) active = e.pointerId; };
    const onMove = (e) => { if (e.pointerId === active && ctl) ctl.move(...at(e)); };
    const onEnd = (cancelled) => (e) => { if (e.pointerId !== active) return; active = null; if (ctl) ctl.up(...at(e), cancelled); };
    const onUp = onEnd(false), onCancel = onEnd(true);
    c.stageEl.addEventListener('pointerdown', onDown, { passive: true });
    c.stageEl.addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerup', onUp, { passive: true });
    addEventListener('pointercancel', onCancel, { passive: true });

    // Beat 2: the board of real prices fills in row by row.
    const board = document.createElement('figure');
    board.className = 'igv-board';
    board.innerHTML = `<ol>${BOARD.map(([id, price, cell]) => `<li><i class="igv-ico" style="background-position:${cellPos(cell)}"></i><b>${c.t(`app.${id}`)}</b><span><em class="igv-okmark">✓</em> <small>${c.t('bot.done')}</small></span></li>`).join('')}</ol><figcaption>${c.t('board')}</figcaption>`;
    c.beats[1].appendChild(board);
    const rows = [...board.querySelectorAll('li')];
    let filled = -1;

    // Beat 3: the numbers.
    const nums = document.createElement('ul');
    nums.className = 'igv-nums';
    nums.innerHTML = NUMBERS.map(([txt, n], k) => `<li><b>${txt}${c.num(n)}</b><span>${c.t(`n${k + 1}`)}</span></li>`).join('');
    c.beats[2].appendChild(nums);

    let botOn = null;
    return {
      progress(visit, beat, local) {
        const on = beat === 1 || (beat === 2 && local < 0.5);
        if (on !== botOn) { botOn = on; c.root.classList.toggle('is-bot', on); }
        const n = beat === 1 ? Math.min(4, Math.floor(local * 5.4)) : beat > 1 ? 4 : 0;
        if (n !== filled) { filled = n; rows.forEach((r, i) => r.classList.toggle('is-in', i < n)); }
      },
      show() { clearInterval(timer); timer = setInterval(tickPhase, 200); },
      hide() { clearInterval(timer); },
      destroy() {
        clearInterval(timer);
        delete c.stageEl.__ig;
        c.stageEl.removeEventListener('pointerdown', onDown);
        c.stageEl.removeEventListener('pointermove', onMove);
        removeEventListener('pointerup', onUp);
        removeEventListener('pointercancel', onCancel);
      },
    };
  },
};
