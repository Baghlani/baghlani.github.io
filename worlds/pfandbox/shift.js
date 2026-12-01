// Problem -> solution: loose bottles and cans tumbling everywhere are drawn into one tied sack, the
// sack is scanned at the door, and the deposit shows up as a wallet credit.
// Bottles and cans are instanced GLBs on the shared renderer (our own models, see make-props.py); the
// sack (a 2D render), the scanner frame and the credit row are DOM on top, driven by the same scroll progress.
import { mulberry, clamp, lerp, smooth, damp } from './three-utils.js';

const media = (f) => new URL(`./media/${f}`, import.meta.url).href;

// One layout for both halves (WebGL + DOM): where the sack sits (fx, fy as fractions of the stage) and
// how tall it is (px). Portrait: the barcode tag, the sack and the credit row stack between the bar
// and the copy, whose height depends on the language, so the sack shrinks and moves to fit.
// The CSS fallbacks (.pf-shift__spot, --sk in world.css) use the same numbers.
export function shiftLayout(w, h, rtl, copyH = 0) {
  if (h <= w) return { w, h, fx: rtl ? 0.4 : 0.6, fy: 0.4, sack: Math.min(0.44 * h, 0.3 * w), floor: copyH ? h - copyH : h * 0.6 };
  const floor = h - (copyH || h * 0.27); // where the copy begins
  const top = 66, room = floor - 14 - top;
  const around = 48 + 84; // tag above the scanner frame, credit row below it
  let sack = Math.min(0.34 * h, 0.62 * w);
  if (around + 1.1 * sack > room) sack = Math.max(110, (room - around) / 1.1);
  const slack = Math.max(0, room - around - 1.1 * sack);
  return { w, h, fx: 0.5, fy: (top + 48 + 0.56 * sack + slack * 0.45) / h, sack, floor };
}

// Materials by the names the GLBs carry. `tint` parts take a colour per instance.
const LOOK = {
  Plastic: { color: '#cdeefa', roughness: 0.06, metalness: 0.05, env: 1.5, opacity: 0.8 },
  Cap: { tint: 'cap', roughness: 0.32, metalness: 0, env: 0.8 },
  Label: { tint: 'paint', roughness: 0.4, metalness: 0, env: 0.6 },
  LabelArt: { color: '#ffffff', roughness: 0.4, metalness: 0, env: 0.6 },
  Mark: { color: '#14503a', roughness: 0.45, metalness: 0, env: 0.4 },
  CanPaint: { tint: 'paint', roughness: 0.27, metalness: 0.5, env: 1.15 },
  CanArt: { color: '#fffaf0', roughness: 0.3, metalness: 0.2, env: 0.9 },
  CanMark: { color: '#173a2c', roughness: 0.35, metalness: 0.2, env: 0.6 },
  Aluminium: { color: '#e6ecf0', roughness: 0.24, metalness: 1, env: 1.25 },
  AluDark: { color: '#8b949c', roughness: 0.36, metalness: 1, env: 1 },
};
// Label / can paint and the matching bottle cap.
const PAINT = { bottle: [['#22b85a', '#15803d'], ['#2f8fe0', '#1d6fbd'], ['#f2704a', '#d24f2b']], can: ['#ee5b3d', '#1f9d63', '#2f7fd6', '#f2a81d'] };

export function shiftStage(shared) {
  return async function stage(ctx) {
    const { THREE } = ctx;
    const scene = new THREE.Scene();
    const D = 10;
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 40);
    camera.position.set(0, 0, D);
    // Studio light: the shared environment for reflections, a warm key and a mint rim.
    scene.add(new THREE.HemisphereLight(0xffffff, 0xbfdcc8, 0.75));
    const sun = new THREE.DirectionalLight(0xfff4e4, 1.6);
    sun.position.set(-4, 6, 7);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9ff5c4, 1.3);
    rim.position.set(5, 1, -2);
    scene.add(rim);

    const [bottleG, canG, crushG, envTex] = await Promise.all([
      ctx.loadGLTF(media('pfandbox-bottle.glb')), ctx.loadGLTF(media('pfandbox-can.glb')), ctx.loadGLTF(media('pfandbox-can-crushed.glb')),
      ctx.env(),
    ]);
    const mats = new Map();
    const material = (name) => {
      if (!mats.has(name)) {
        const l = LOOK[name] || LOOK.Aluminium;
        mats.set(name, new THREE.MeshStandardMaterial({
          color: l.color || '#ffffff', roughness: l.roughness, metalness: l.metalness, envMap: envTex, envMapIntensity: l.env,
          transparent: !!l.opacity, opacity: l.opacity || 1,
        }));
      }
      return mats.get(name);
    };
    // One geometry per material, all centred on the model's own middle, so it tumbles around itself.
    const partsOf = (gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const parts = [];
      gltf.scene.traverse((o) => { if (o.isMesh) parts.push({ name: o.material.name, geo: o.geometry.clone().applyMatrix4(o.matrixWorld) }); });
      const box = new THREE.Box3(), c = new THREE.Vector3();
      for (const part of parts) { part.geo.computeBoundingBox(); box.union(part.geo.boundingBox); }
      box.getCenter(c);
      for (const part of parts) part.geo.translate(-c.x, -c.y, -c.z);
      return parts;
    };
    const kinds = [
      { id: 'bottle', parts: partsOf(bottleG), n: ctx.isMobile ? 12 : 16, size: 1 },
      { id: 'can', parts: partsOf(canG), n: ctx.isMobile ? 9 : 12, size: 1.2 },
      { id: 'crushed', parts: partsOf(crushG), n: ctx.isMobile ? 3 : 4, size: 1.3 },
    ];
    const N = kinds.reduce((n, k) => n + k.n, 0);
    const group = new THREE.Group();
    scene.add(group);
    const items = [];
    const rnd = mulberry(23);
    const tint = new THREE.Color();
    for (const k of kinds) {
      k.meshes = k.parts.map(({ name, geo }) => {
        const mesh = new THREE.InstancedMesh(geo, material(name), k.n);
        mesh.frustumCulled = false;
        const what = LOOK[name] && LOOK[name].tint;
        if (what) for (let i = 0; i < k.n; i++) {
          const pair = k.id === 'bottle' ? PAINT.bottle[i % 3] : [PAINT.can[(i + (k.id === 'crushed' ? 1 : 0)) % 4]];
          mesh.setColorAt(i, tint.set(pair[what === 'cap' ? 1 : 0]));
        }
        group.add(mesh);
        return mesh;
      });
      // Every part of a model moves as one: they share the first part's instance matrices.
      k.mesh = k.meshes[0];
      for (const mesh of k.meshes) mesh.instanceMatrix = k.mesh.instanceMatrix;
      for (let i = 0; i < k.n; i++) {
        // Depth, size and tip toward the camera stay in a narrow band: no piece ever looks tiny or shows only an end.
        items.push({
          k, i, u: rnd(), v: rnd(), z: -0.8 + rnd() * 1.5, cx: 0, cy: 0,
          rx: rnd() * 6.283, ry: rnd() * 6.283, rz: rnd() * 6.283, wx: (rnd() - 0.5) * 0.7, wy: (rnd() - 0.5) * 0.9, wz: (rnd() - 0.5) * 0.5,
          ph: rnd() * 6.283, curl: (rnd() - 0.5) * 1.5, tilt: (rnd() - 0.5) * 0.7, a: 0, s: 0.95 + rnd() * 0.12,
        });
      }
    }
    // Shuffle, so bottles and cans are mixed across the picture.
    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }

    let progress = 0, t0 = 0, px = 0, py = 0;
    let Wd = 1, Hh = 1, unit = 1, mx = 0, my = 0, sx = 0, sy = 0;
    const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), QE = new THREE.Quaternion(), SC = new THREE.Vector3(), E = new THREE.Euler();
    const DUR = 0.19;

    let seen = -1, SW = 1, SH = 1;
    function layout(w, h) {
      SW = w; SH = h; seen = shared.shiftV;
      const m = shared.shift; // measured by the DOM half (it knows the copy's height)
      const L = m && Math.abs(m.w - w) < 2 && Math.abs(m.h - h) < 2 ? m : shiftLayout(w, h, shared.rtl);
      const portrait = h > w;
      camera.aspect = w / h;
      camera.fov = portrait ? 34 : 30;
      camera.updateProjectionMatrix();
      Hh = 2 * D * Math.tan((camera.fov * Math.PI) / 360);
      Wd = Hh * camera.aspect;
      const k = Hh / h; // world units per CSS pixel on the z = 0 plane
      const sackH = L.sack * k;
      sx = (L.fx - 0.5) * Wd; sy = (0.5 - L.fy) * Hh; // sack centre
      mx = sx - sackH * 0.03; my = sy + sackH * 0.6; // just above the knot
      unit = (sackH * 0.4) / 0.25; // a bottle is about 40 % of the sack's height
      // Chaos: a jittered grid over the upper two thirds, a little wider than the screen.
      const cols = portrait ? 4 : 7, rows = Math.ceil(N / cols);
      // The loose pieces stay above the copy (its top edge is L.floor, in px from the top of the stage).
      // Landscape: the copy only covers the start half, so the other half may reach further down.
      const top = Hh * 0.47;
      const above = Hh * 0.5 - (L.floor - 34) * k, open = Hh * 0.5 - Math.max(L.floor, h * 0.62) * k;
      items.forEach((it, n) => {
        const c = n % cols, r = Math.floor(n / cols);
        it.cx = ((c + 0.5 + (it.u - 0.5) * 0.7) / cols - 0.5) * Wd * 0.96;
        const overCopy = portrait || (shared.rtl ? it.cx > -Wd * 0.04 : it.cx < Wd * 0.04);
        it.cy = lerp(top, overCopy ? above : open, (r + 0.5 + (it.v - 0.5) * 0.8) / rows);
      });
      // The closest pieces go first.
      const order = items.map((it, n) => [Math.hypot(it.cx - mx, it.cy - my) + it.u * Hh * 0.12, n]).sort((a, b) => a[0] - b[0]);
      order.forEach(([, n], rank) => { items[n].a = 0.17 + 0.29 * (rank / (N - 1)); });
    }

    function place(time) {
      const p = progress;
      const still = ctx.reduced ? 0 : 1;
      for (const it of items) {
        const k = clamp((p - it.a) / DUR);
        if (k >= 1) { it.k.mesh.setMatrixAt(it.i, M.makeScale(0, 0, 0)); continue; }
        const depth = D / (D - it.z); // perspective: keep the picture stable while z varies
        // Loose: slow drift and tumble, plus a little lift as the page scrolls.
        let x = it.cx / depth + Math.sin(time * 0.5 + it.ph) * 0.07 * still;
        let y = it.cy / depth + Math.cos(time * 0.43 + it.ph * 1.7) * 0.09 * still + p * (0.5 + it.z * 0.22);
        let z = it.z;
        // Spin about its own axis and roll in the picture plane; only a slight tip toward or away from the camera.
        E.set(Math.sin(it.rx + time * it.wx * still + p * 2) * 0.42, it.ry + (time * it.wy) * still + p * 1.6, it.rz + (time * it.wz) * still + p * it.wz * 3, 'ZXY');
        Q.setFromEuler(E);
        let sc = unit * it.k.size * it.s;
        if (k > 0) {
          // Drawn in: an arc to just above the knot, then straight down into the sack.
          const fly = clamp(k / 0.74), e = fly * fly * (3 - 2 * fly), drop = smooth(0.74, 1, k);
          const dx = mx - x, dy = my - y, len = Math.hypot(dx, dy) || 1;
          const bend = Math.sin(e * Math.PI) * it.curl * Math.min(1.4, len * 0.34);
          x += dx * e + (-dy / len) * bend;
          y += dy * e + (dx / len) * bend + Math.sin(e * Math.PI) * 0.35;
          z = lerp(z, 0.4, e);
          x = lerp(x, sx, drop * 0.9); y = lerp(y, sy + (my - sy) * 0.15, drop);
          QE.setFromEuler(E.set(0, it.ph, Math.PI + it.tilt, 'ZXY'));
          Q.slerp(QE, smooth(0.25, 0.8, k));
          sc *= lerp(1, 0.9, e) * (1 - 0.3 * drop);
        }
        it.k.mesh.setMatrixAt(it.i, M.compose(P.set(x, y, z), Q, SC.set(sc, sc, sc)));
      }
      for (const k of kinds) k.mesh.instanceMatrix.needsUpdate = true;
    }

    return {
      scene, camera,
      resize(w, h) { layout(w, h); },
      setProgress(p) { progress = p; },
      update(dt, time) {
        if (!t0) t0 = time;
        if (seen !== shared.shiftV) layout(SW, SH);
        const q = ctx.pointer;
        px = damp(px, q.inside ? q.x : 0, 4, dt); py = damp(py, q.inside ? q.y : 0, 4, dt);
        group.position.set(px * -0.12, py * -0.08, 0);
        place(time - t0);
        return true;
      },
    };
  };
}

/** DOM half of the shift: sack, scanner frame, barcode tag and the wallet credit. */
export function shiftDom(el, api, { ic, money, shared }) {
  const t = api.t;
  el.insertAdjacentHTML('beforeend', `
    <div class="pf-shift" aria-hidden="true">
      <div class="pf-shift__spot">
        <i class="pf-shift__ground"></i>
        <div class="pf-shift__sack"><img src="${api.media('media/sack.webp')}" width="639" height="742" alt="" decoding="async"></div>
        <div class="pf-shift__frame"><i></i><i></i><i></i><i></i><b class="pf-shift__beam"></b></div>
        <div class="pf-shift__tag pf-ui"><span class="pf-shift__tagIc">${ic('barcode')}</span><span class="pf-mono">${t('shift.code')}</span><i class="pf-shift__ok">${ic('check')}</i></div>
        <div class="pf-shift__credit pf-ui">
          <span class="pf-shift__bubble">${ic('wallet')}</span>
          <span class="pf-shift__creditTxt"><b>${t('shift.credit')}</b><small>${t('shift.creditMeta')}</small></span>
          <span class="pf-shift__amount pf-ltr">+ ${money(8.4)}</span>
        </div>
      </div>
    </div>`);
  const root = el.lastElementChild;
  const q = (s) => root.querySelector(s);
  const sack = q('.pf-shift__sack'), ground = q('.pf-shift__ground'), frame = q('.pf-shift__frame'), beam = q('.pf-shift__beam'), tag = q('.pf-shift__tag'), credit = q('.pf-shift__credit');
  const spot = q('.pf-shift__spot');
  let done = -1;

  // Fit the composition to the stage and to the copy below it (measured by ResizeObserver, never per frame).
  const copy = el.parentElement.querySelector('.w-shift__copy');
  let vw = 0, vh = 0, ch = 0;
  const size = (e) => (e.borderBoxSize && e.borderBoxSize[0] ? [e.borderBoxSize[0].inlineSize, e.borderBoxSize[0].blockSize] : [e.contentRect.width, e.contentRect.height]);
  const ro = new ResizeObserver((entries) => {
    for (const e of entries) { const [w, h] = size(e); if (e.target === el) { vw = w; vh = h; } else ch = h; }
    if (!vw || !vh) return;
    const L = shiftLayout(vw, vh, api.rtl, ch);
    root.style.setProperty('--sk', `${L.sack.toFixed(1)}px`);
    spot.style.top = `${(L.fy * 100).toFixed(2)}%`;
    spot.style.left = `${(L.fx * 100).toFixed(2)}%`;
    shared.shift = L; shared.shiftV = (shared.shiftV || 0) + 1;
  });
  ro.observe(el);
  if (copy) ro.observe(copy);
  return {
    destroy() { ro.disconnect(); },
    setProgress(p) {
      // Sack: rises and fills while the pieces arrive, then settles with a small squash.
      const inn = smooth(0.13, 0.27, p), fill = smooth(0.2, 0.64, p), settle = smooth(0.62, 0.7, p);
      const gulp = Math.sin(fill * Math.PI * 9) * 0.012 * (1 - settle) * (fill > 0 ? 1 : 0);
      const squash = Math.sin(settle * Math.PI) * 0.045;
      const sc = lerp(0.72, 0.92, inn) + 0.08 * fill + gulp;
      sack.style.opacity = inn.toFixed(3);
      sack.style.transform = `translate3d(0, ${((1 - inn) * 18).toFixed(2)}%, 0) scale(${(sc * (1 + squash)).toFixed(4)}, ${(sc * (1 - squash)).toFixed(4)})`;
      ground.style.opacity = (inn * 0.9).toFixed(3);
      ground.style.transform = `scale(${(0.6 + 0.4 * fill).toFixed(3)}, 1)`;
      // Scan: the frame closes in, the beam sweeps down once, the tag confirms.
      const fr = smooth(0.64, 0.71, p), sweep = clamp((p - 0.69) / 0.12), ok = p > 0.815 ? 1 : 0;
      frame.style.opacity = (fr * (1 - smooth(0.9, 0.97, p) * 0.55)).toFixed(3);
      frame.style.transform = `scale(${lerp(1.14, 1, fr).toFixed(4)})`;
      beam.style.opacity = (sweep > 0 && sweep < 1 ? 1 : 0).toString();
      beam.style.transform = `translate3d(0, ${(sweep * 100).toFixed(2)}%, 0)`;
      const tg = smooth(0.7, 0.77, p);
      tag.style.opacity = tg.toFixed(3);
      tag.style.transform = `translate3d(0, ${((1 - tg) * 10).toFixed(1)}px, 0) scale(${lerp(0.9, 1, tg).toFixed(3)})`;
      if (ok !== done) { done = ok; root.classList.toggle('is-scanned', !!ok); }
      // Value: the credit row slides in under the sack.
      const cr = smooth(0.83, 0.93, p);
      credit.style.opacity = cr.toFixed(3);
      credit.style.transform = `translate3d(0, ${((1 - cr) * 26).toFixed(1)}px, 0) scale(${lerp(0.94, 1, cr).toFixed(3)})`;
    },
  };
}
