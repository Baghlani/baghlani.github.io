// Confidentech on the home page: the night village. The scene is the world's own entrance: the IKCO Tara from
// the Blender frames, driving the ring road of the night map; the camera lifts from the car into the app's
// tracking view.
//   1  what it is: the car, live (drag turns it through the nine turntable frames); the camera lifts into the
//      tracking view and the speed badge appears over the car
//   2  one trip, four moments (a long beat: PACE): scrolling drives the car along its route, and the world's four
//      alerts arrive one by one as it gets there: live position, moving, the car slows and parks, a knock on it,
//      the engine is cut (its lamps go out on the map). They stand on a rail whose fill is the trip so far.
//   3  a running business: the Cafe Bazaar rating, the accounts that moved, the three platforms
import strings from '../../strings/v-confidentech.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
// Icons of the world's alert feed (worlds/confidentech/world.js, IC.pin / speed / shock / powerOff).
const IC = {
  pin: '<path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0c0 5.4 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  speed: '<path d="M4.6 17.5a8.5 8.5 0 1 1 14.8 0"/><path d="M12 13.5l4-5"/><circle cx="12" cy="13.5" r="1.3" fill="currentColor" stroke="none"/>',
  shock: '<path d="M13 2.5l-1 5.5 4.5-2.5-2.5 4.5 6 .5-5 3 3.5 4.5-5.5-1.5-.5 5.5-2.5-5-4 3.5 1.5-5.5-5-1.5 5-2.5-3-4.5 5 2z"/>',
  powerOff: '<path d="M12 3.5v5"/><path d="M7 6.6a7.5 7.5 0 0 0 9.3 11.6M18.9 14.6A7.5 7.5 0 0 0 17 6.6"/><path d="M4 4l16 16"/>',
};
const FEED = [['pin', 'live'], ['speed', 'ok'], ['shock', 'crit'], ['powerOff', 'cut']];
const SPEED = 42;          // km/h, the world's own "Moving" alert
const PATH_BOX = 5.2;      // size of the quads that carry the 48 path frames (worlds/confidentech/world.js)
// Viewports of scroll per beat and for the fork (js/home.js pacesOf): beat 2 is the trip and gets room for its
// four moments, about half a screen of scroll each.
const PACE = [0.6, 2.4, 0.6, 0.5];
// A snap point just after each alert arrives (AT) and one for the fork.
const SNAP = [[], [0.12, 0.32, 0.67, 0.89], [0.2], [0.25]];
// Scene progress along the visit (4 equal parts of `visit`: beats 1-3 and the fork). The hero rests for the first
// half of beat 1, so the car can be turned; then the camera lifts into the tracking view by the start of beat 2.
const lift = (visit) => smooth(0.11, 0.255, visit);
// Beat 2, by its local progress: where on the trip each alert arrives, where the car slows to a stop, the knock,
// the cut. The alerts are thresholds (a timed arrival each), never faded by the scroll.
const AT = [0.05, 0.25, 0.6, 0.82];
const STOP = [0.4, 0.56], KNOCK = [0.58, 0.74], CUT = [0.8, 0.9];
const TRIP = 8;            // seconds of driving that scrolling through beat 2 adds to the car's own clock
const GAP = 340;           // ms: two alerts never arrive closer together than this, however fast the scroll

// What the controller and the stage share. The world's module state E (orbit, rtl) is reached once loaded.
//   trip  seconds of driving the scroll has asked for so far (beat 2); the stage's car catches up with it
const live = { move: 1, cut: 0, trip: 0, all: false, E: null };

export default {
  id: 'confidentech',
  strings,
  beats: 3,
  pace: PACE,
  snap: SNAP,
  scene: [0, 1],
  async stage(c) {
    const m = await import('../../worlds/confidentech/world.js');
    const cfg = m.default.entrance;
    live.E = m.E;
    m.E.rtl = c.rtl;
    live.all = false;
    // The world's own scene, with three things added around it (nothing inside it is changed):
    //   setProgress  the village's curve (hold, then lift)
    //   update       the car's clock runs slower as it parks (but never while the camera is still moving), and
    //                scrolling forward through beat 2 drives it on: the car's progress follows the scroll
    //   lamps        once the engine is cut, the head-lamp pool and the heading cone go out
    const factory = async (ctx) => {
      const s = await cfg.stage(ctx);
      if (!s) return s;
      const ground = s.scene.children.find((o) => o.material && o.material.uniforms && o.material.uniforms.uBeam);
      const U = ground ? ground.material.uniforms : null;
      let goal = 0, movedAt = 0, clock = 0, driven = live.trip;
      return {
        scene: s.scene, camera: s.camera,
        resize: (w, h, dpr) => s.resize(w, h, dpr),
        setProgress(v) { const g = lift(v); if (g !== goal) { goal = g; movedAt = clock; } s.setProgress(g); },
        update(dt, time) {
          clock += dt;
          // Recompute every frame, so the lamp override below always starts from the world's own values.
          s.setProgress(goal);
          const settling = clock - movedAt < 0.9;
          // What the scroll has added since the last frame (forward only; a jump is not replayed).
          const ask = live.trip - driven;
          driven = live.trip;
          const push = ask > 0 && ask < 2.5 ? Math.min(ask, 0.2) : 0;
          const changed = s.update(settling ? dt : (dt + push) * live.move, time);
          if (U && live.cut > 0) { U.uBeam.value *= 1 - live.cut; U.uCone.value *= 1 - live.cut * 0.85; }
          // The badge and the knock are placed on the car in the tracking view: only once every path frame
          // has arrived (before that the world holds its camera on the frames it has, and so do we).
          if (!live.all) live.all = s.scene.children.filter((o) => o.isMesh && o.geometry && o.geometry.parameters && o.geometry.parameters.width === PATH_BOX).length >= 3;
          return changed;
        },
        dispose: () => s.dispose(),
      };
    };
    return { factory, opts: cfg.stageOpts };
  },
  build(c) {
    const ic = (name) => `<svg class="ctv-ic" viewBox="0 0 24 24" aria-hidden="true">${IC[name]}</svg>`;
    // The tracking view's speed badge over the car, and the ring of a knock on it.
    const over = document.createElement('div');
    over.className = 'ctv-over';
    over.setAttribute('aria-hidden', 'true');
    over.innerHTML = `<i class="ctv-knock"></i><p class="ctv-hud"><b>${c.num(SPEED)}</b><span>${c.t('unit')}</span></p>`;
    c.custom.appendChild(over);
    const knock = over.querySelector('.ctv-knock'), hud = over.querySelector('.ctv-hud'), hudN = hud.querySelector('b');

    // Beat 2: the app's alerts on the trip's rail, at the top of the screen (as a phone shows them). Each row is
    // a state chip on the rail and a card beside it; a row that has not arrived yet is a small dot on the rail.
    const feed = document.createElement('ol');
    feed.className = 'ctv-feed';
    feed.innerHTML = `<i class="ctv-rail" aria-hidden="true"><i></i></i>${FEED.map(([icon, sev], i) => `<li class="is-${sev}"><span class="ctv-fi">${ic(icon)}</span><p class="ctv-fc"><b>${c.t(`a${i + 1}.t`)}</b><small>${c.t(`a${i + 1}.m`)}</small></p></li>`).join('')}`;
    c.custom.appendChild(feed);
    const fill = feed.querySelector('.ctv-rail i');
    const cards = [...feed.querySelectorAll('li')];
    // How many alerts are in. `want` comes from the scroll alone; `shown` follows it: down at once, up one alert
    // at a time (GAP apart), so even a fling through the beat shows them arriving one after another.
    let want = 0, shown = 0, gate = 0, lastAt = 0;
    const paint = () => cards.forEach((el, i) => el.classList.toggle('is-in', i < shown));
    function follow() {
      clearTimeout(gate); gate = 0;
      if (want <= shown) { if (want !== shown) { shown = want; paint(); } return; }
      const wait = c.reduced ? 0 : lastAt + GAP - performance.now();
      if (wait > 0) { gate = setTimeout(follow, wait); return; }
      shown++; lastAt = performance.now();
      paint();
      if (shown < want) gate = setTimeout(follow, c.reduced ? 0 : GAP);
    }
    // Put the feed away at once (the sheet has gone, or a jump): nothing arrives late into another section.
    function reset() {
      clearTimeout(gate); gate = 0;
      want = shown = 0; lastAt = 0;
      feed.classList.add('is-cut');
      paint();
      feed.classList.remove('is-open', 'is-out');
      last.open = last.out = null;
      void feed.offsetWidth;
      feed.classList.remove('is-cut');
    }

    // Beat 3: three numbers.
    const nums = document.createElement('ul');
    nums.className = 'ctv-nums';
    nums.innerHTML = [
      [c.num(4.3, { minimumFractionDigits: 1 }), 'n1'],
      [`~${c.num(380)}`, 'n2'],
      [c.num(3), 'n3'],
    ].map(([n, k]) => `<li><b>${n}</b><span>${c.t(k)}</span></li>`).join('');
    c.beats[2].appendChild(nums);

    // Drag turns the car through the world's nine turntable frames (only while the hero is on screen; the
    // world's stage ignores the orbit once the camera lifts). Horizontal only: vertical swipes scroll.
    let down = null;
    const onDown = (e) => {
      if (!live.E || (e.pointerType === 'mouse' && e.button !== 0)) return;
      down = { id: e.pointerId, x: e.clientX, base: live.E.orbit, w: Math.max(1, c.stageEl.clientWidth) };
    };
    const onMove = (e) => {
      if (!down || e.pointerId !== down.id) return;
      live.E.orbit = clamp(down.base + ((e.clientX - down.x) / down.w) * 110, -40, 40);
      c.invalidate();
    };
    const onEnd = (e) => { if (!down || e.pointerId !== down.id) return; down = null; live.E.orbit = 0; c.invalidate(); };
    c.stageEl.addEventListener('pointerdown', onDown, { passive: true });
    c.stageEl.addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerup', onEnd, { passive: true });
    addEventListener('pointercancel', onEnd, { passive: true });

    // Per-frame writes are cached: only what changed is touched.
    const last = { hud: '', hudN: '', knock: '', fill: '', open: null, out: null };
    const set = (el, key, op, tf) => { const v = `${op}|${tf}`; if (last[key] === v) return; last[key] = v; el.style.opacity = op; el.style.transform = tf; };
    return {
      progress(visit, beat, local) {
        const l2 = beat === 1 ? local : beat > 1 ? 1 : 0;
        live.move = 1 - smooth(STOP[0], STOP[1], l2);
        live.cut = smooth(CUT[0], CUT[1], l2);
        live.trip = l2 * TRIP;
        // The rail is there for the whole trip; beat 3 takes the screen back from the feed.
        const open = beat === 1, out = beat > 1;
        if (open !== last.open) { last.open = open; feed.classList.toggle('is-open', open); }
        if (out !== last.out) { last.out = out; feed.classList.toggle('is-out', out); }
        const n = beat < 1 ? 0 : beat > 1 ? AT.length : AT.reduce((k, at) => k + (l2 >= at ? 1 : 0), 0);
        if (n !== want) { want = n; follow(); }
        // The rail fills from one chip to the next as the trip goes on (the chips are evenly spaced on it).
        let f = 0;
        for (let i = 0; i < AT.length - 1; i++) f += clamp((l2 - AT[i]) / (AT[i + 1] - AT[i]));
        const fk = (f / (AT.length - 1)).toFixed(3);
        if (fk !== last.fill) { last.fill = fk; fill.style.transform = `scaleY(${fk})`; }
        // The badge: over the car once the tracking view is in; it counts down as the car parks.
        const hk = live.all ? smooth(0.78, 0.96, lift(visit)) : 0;
        set(hud, 'hud', Math.round(hk * 40) / 40, `translate3d(-50%, ${((1 - hk) * 10).toFixed(1)}px, 0)`);
        const sp = c.num(Math.round(SPEED * live.move));
        if (sp !== last.hudN) { last.hudN = sp; hudN.textContent = sp; }
        const hit = clamp((l2 - KNOCK[0]) / (KNOCK[1] - KNOCK[0]));
        const ko = live.all && hit > 0 && hit < 1 ? Math.sin(hit * Math.PI) : 0;
        set(knock, 'knock', ko.toFixed(2), `translate3d(-50%, -50%, 0) scale(${(0.7 + hit * 1.4).toFixed(3)})`);
        if (live.cut > 0 && live.cut < 1) c.invalidate();
      },
      hide() { down = null; if (live.E) live.E.orbit = 0; reset(); },
      destroy() {
        clearTimeout(gate);
        if (live.E) live.E.orbit = 0;
        live.move = 1; live.cut = 0; live.trip = 0;
        c.stageEl.removeEventListener('pointerdown', onDown);
        c.stageEl.removeEventListener('pointermove', onMove);
        removeEventListener('pointerup', onEnd);
        removeEventListener('pointercancel', onEnd);
      },
    };
  },
};
