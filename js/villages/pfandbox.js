// Pfandbox on the home page: the green village. The scene is the world's own Austria diorama (vans on their
// routes, sacks waiting at doors); a dive: flown into from high above, then from the whole country to one door in Vienna.
//   1  what the service does; a tap on the map adds a pickup and the nearest van's route is planned again
//   2  one sack, five people: the five roles, lit one after another as the visitor scrolls
//   3  who uses it, and the three numbers of the system
import strings from '../../strings/v-pfandbox.js';

// The stage reads this object (pointer, taps); a village has its own copy, apart from the full world's.
const shared = { rtl: false, fine: false, px: 0, py: 0, orbit: { target: 0, drag: false, x: 0 }, shift: null, shiftV: 0, tap: null, onPickup: null };
const NUMBERS = [5, 3, 9];

export default {
  id: 'pfandbox',
  strings,
  beats: 3,
  // Beat 2 lights five roles one after another: 0.38 viewport of scroll each, a snap point on every one.
  pace: [0.6, 1.9, 0.7, 0.5],
  snap: [[], [0.1, 0.3, 0.5, 0.7, 0.9], [0.2], [0.25]],
  scene: [0, 0.94],
  // The dive (js/home.js DIVE_RIG): the camera comes down from high above the whole country (centred, small) to
  // the scene's own overview; the beats then dive from the country to one door in Vienna (the scene's progress);
  // after the fork the camera rises and pulls back until Austria is whole again.
  dive: { back: 2.8, lift: 0.3, spin: 0.35, drop: 0.16, out: { back: 4.5, lift: 0.4, spin: -0.25, drop: 0.06 } },
  async stage(c) {
    const { entranceStage } = await import('../../worlds/pfandbox/entrance.js');
    shared.rtl = c.rtl;
    return { factory: entranceStage(shared), opts: { clear: 0xe9f1e7, clearAlpha: 1, shadows: true } };
  },
  build(c) {
    // Beat 1: the hint line doubles as the answer to a tap.
    const tryEl = c.beats[0].querySelector('.vil__try');
    const hint = tryEl ? tryEl.textContent : '';
    let timer = 0;
    shared.onPickup = () => {
      if (!tryEl) return;
      tryEl.textContent = c.t('b1.added');
      tryEl.classList.add('is-answer');
      clearTimeout(timer);
      timer = setTimeout(() => { tryEl.textContent = hint; tryEl.classList.remove('is-answer'); }, 3200);
    };
    // A tap (no drag, no scroll) on the map adds a pickup there.
    let down = null;
    const onDown = (e) => { down = e.pointerType === 'mouse' && e.button !== 0 ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp }; };
    const onUp = (e) => {
      if (down && e.timeStamp - down.t < 500 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) { shared.tap = { x: e.clientX, y: e.clientY }; c.invalidate(); }
      down = null;
    };
    c.stageEl.addEventListener('pointerdown', onDown, { passive: true });
    c.stageEl.addEventListener('pointerup', onUp, { passive: true });

    // Beat 2: the five roles.
    const roles = document.createElement('ol');
    roles.className = 'pfv-roles';
    roles.innerHTML = [1, 2, 3, 4, 5].map((k) => `<li><b>${c.t(`role.${k}`)}</b><span>${c.t(`for.${k}`)}</span></li>`).join('');
    c.beats[1].appendChild(roles);
    const rows = [...roles.children];
    let lit = -1;

    // Beat 3: three numbers.
    const nums = document.createElement('ul');
    nums.className = 'pfv-nums';
    nums.innerHTML = NUMBERS.map((n, k) => `<li><b>${c.num(n)}</b><span>${c.t(`n${k + 1}`)}</span></li>`).join('');
    c.beats[2].appendChild(nums);

    return {
      progress(visit, beat, local) {
        const k = beat === 1 ? Math.min(4, Math.floor(local * 5)) : beat > 1 ? 4 : 0;
        if (k !== lit) { lit = k; rows.forEach((r, i) => r.classList.toggle('is-on', i === k)); }
      },
      destroy() {
        clearTimeout(timer);
        shared.onPickup = null;
        c.stageEl.removeEventListener('pointerdown', onDown);
        c.stageEl.removeEventListener('pointerup', onUp);
      },
    };
  },
};
