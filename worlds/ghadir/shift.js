// Problem -> solution for Nazr-e Ghadir: books tossed between sign-up lists, chat messages and address
// notes gather into three stacks, each stack is packed into a kraft parcel, and every parcel gets its
// label: one parcel per address, which is the system's real grouping rule.
//
// Two halves share one layout:
//   shiftDom    the paper scraps and the label cards (DOM, so the text is crisp and localised)
//   shiftStage  the books and the parcels (WebGL on the shared renderer, an orthographic "table" view)
// Scroll progress drives everything; nothing here runs on time, and geometry is read on resize only.
import { COVERS } from './data.js';
import { clamp, lerp, smooth, easeInOut, easeOutBack, bakeParcel, bookGeometry, bookMaterial, quadGeometry } from './models.js';

const url = (p) => new URL(p, import.meta.url).href;
const EL = 56 * Math.PI / 180;                  // the camera looks down at this angle
const SIN = Math.sin(EL), COS = Math.cos(EL);

// The three households. books = how many books they chose (3 + 2 + 4 = the nine books on the table).
const HOMES = [{ key: 'h1', books: 3 }, { key: 'h2', books: 2 }, { key: 'h3', books: 4 }];
// Where each book lies before order arrives: x / y as shares of the box, yaw and tilt in degrees, and the
// household it belongs to (neighbours on the table go to different parcels, so the paths cross).
const BOOKS = [
  { x: 0.13, y: 0.09, yaw: 24, tilt: 0, home: 0 }, { x: 0.80, y: 0.05, yaw: -38, tilt: 0, home: 2 }, { x: 0.47, y: 0.23, yaw: 78, tilt: 16, home: 1 },
  { x: 0.08, y: 0.45, yaw: -16, tilt: 0, home: 2 }, { x: 0.88, y: 0.41, yaw: 58, tilt: 0, home: 2 }, { x: 0.33, y: 0.62, yaw: 128, tilt: -13, home: 0 },
  { x: 0.72, y: 0.75, yaw: 18, tilt: 0, home: 2 }, { x: 0.12, y: 0.86, yaw: -66, tilt: 0, home: 0 }, { x: 0.55, y: 0.95, yaw: 98, tilt: 0, home: 1 },
];
// The paper trail: kind, position in the box, tilt, and the household whose label swallows it.
const SCRAPS = [
  { kind: 'list', x: 0.30, y: 0.14, r: -7, home: 0 }, { kind: 'chat', x: 0.72, y: 0.27, r: 5, home: 1 }, { kind: 'note', x: 0.80, y: 0.58, r: 9, home: 2 },
  { kind: 'chatb', x: 0.24, y: 0.37, r: -4, home: 1 }, { kind: 'sheet', x: 0.42, y: 0.80, r: 6, home: 2 }, { kind: 'chat', x: 0.20, y: 0.68, r: -9, home: 0 },
];

const TICK = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.2 8.4l3 3 6.4-6.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function scrapHTML(s, i, t) {
  const text = t(`shift.x.s${i + 1}`);
  if (s.kind === 'list') return `<span class="gh-scrap gh-scrap--list"><b>${text}</b>${[1, 2, 3].map((k) => `<i>${t(`shift.x.l${k}`)}</i>`).join('')}</span>`;
  if (s.kind === 'sheet') return `<span class="gh-scrap gh-scrap--sheet"><i class="gh-scrap__grid"></i><b>${text}</b></span>`;
  if (s.kind === 'note') return `<span class="gh-scrap gh-scrap--note"><b>${text}</b></span>`;
  return `<span class="gh-scrap gh-scrap--${s.kind}"><b>${text}</b></span>`;
}

/** DOM half. sh is the object shared with the stage. */
export function shiftDom(el, api, sh) {
  const { t } = api;
  el.insertAdjacentHTML('beforeend', `
    <div class="gh-shift" aria-hidden="true">
      <div class="gh-shift__gl"></div>
      <div class="gh-shift__box">
        <ol class="gh-rows">
          ${HOMES.map((hm, f) => `<li class="gh-row">
            <span class="gh-row__slot"></span>
            <div class="gh-card">
              <b>${t(`shift.x.${hm.key}.name`)}</b>
              <span>${t(`shift.x.${hm.key}.where`)}</span>
              <em class="gh-card__ok">${TICK}${t('shift.x.sent')}</em>
              <i class="gh-card__code">${`P-0${412 + f * 97}`}</i>
            </div>
          </li>`).join('')}
        </ol>
        ${SCRAPS.map((s, i) => `<div class="gh-loose" style="left:${(s.x * 100).toFixed(1)}%;top:${(s.y * 100).toFixed(1)}%">${scrapHTML(s, i, t)}</div>`).join('')}
      </div>
    </div>`);
  const root = el.querySelector('.gh-shift');
  // The 3D half gets its own stage element inside this world's layer (rather than the kit's
  // .w-shift__visual), so the parcels sit above the kit's bottom gradient like their labels do.
  const glEl = root.querySelector('.gh-shift__gl');
  const stage = api.stage(glEl, shiftStage(sh), {});
  const box = root.querySelector('.gh-shift__box');
  const slots = [...root.querySelectorAll('.gh-row__slot')];
  const cards = [...root.querySelectorAll('.gh-card')];
  const loose = [...root.querySelectorAll('.gh-loose')].map((node, i) => ({ node, s: SCRAPS[i], dx: 0, dy: 0 }));
  let p = 0;

  // Geometry in the visual's own coordinates. Read on resize only (and once fonts have settled).
  sh.rtl = api.rtl;
  sh.layout = null;
  sh.p = 0;
  const measure = () => {
    const vr = glEl.getBoundingClientRect(), br = box.getBoundingClientRect();
    if (!br.width || !br.height) return;
    const rect = (n) => { const r = n.getBoundingClientRect(); return { x: r.left - vr.left + r.width / 2, y: r.top - vr.top + r.height / 2, w: r.width, h: r.height }; };
    const S = slots.map(rect);
    sh.layout = { box: { x: br.left - vr.left, y: br.top - vr.top, w: br.width, h: br.height }, slots: S };
    for (const l of loose) { const hm = S[l.s.home]; l.dx = hm.x + hm.w * (api.rtl ? -1 : 1) * 1.3 - (br.left - vr.left + l.s.x * br.width); l.dy = hm.y - (br.top - vr.top + l.s.y * br.height); }
    if (sh.onLayout) sh.onLayout();
    apply();
  };
  api.on(window, 'resize', measure, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

  function apply() {
    loose.forEach((l, i) => {
      const k = clamp((p - 0.1 - i * 0.03) / 0.36), e = easeInOut(k);
      // a scrap drifts towards the label that replaces it and is gone before the label is there
      l.node.style.transform = `translate3d(${(l.dx * e * 0.55).toFixed(1)}px,${(l.dy * e * 0.55).toFixed(1)}px,0) rotate(${(l.s.r * (1 - e * 0.7)).toFixed(2)}deg) scale(${(1 - 0.32 * e).toFixed(3)})`;
      l.node.style.opacity = (1 - smooth(0.35, 0.9, k)).toFixed(3);
    });
    cards.forEach((c, f) => {
      const k = smooth(0.66 + f * 0.06, 0.82 + f * 0.06, p);
      c.style.opacity = k.toFixed(3);
      c.style.transform = `translate3d(${((1 - k) * (api.rtl ? 18 : -18)).toFixed(1)}px,0,0)`;
      c.classList.toggle('is-done', p > 0.86 + f * 0.04);
    });
  }
  measure();
  let measured = false;
  return {
    setProgress(v) {
      if (!measured && box.offsetWidth) { measured = true; measure(); }      // first frame after the world is laid out
      p = v; sh.p = v;
      apply();
      stage.setProgress(v);
    },
  };
}

/** WebGL half: the books and the parcels, in an orthographic view that maps the table to screen pixels. */
export function shiftStage(sh) {
  return async (ctx) => {
    const { THREE } = ctx;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
    camera.position.set(0, 60 * SIN, 60 * COS);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.HemisphereLight(0xe2eeff, 0x2a3d6e, 1.3));
    const key = new THREE.DirectionalLight(0xfff1de, 1.9);
    key.position.set(-5, 9, 6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfeaff, 0.7);
    fill.position.set(7, 4, 8);
    scene.add(fill);

    const gltf = await ctx.loadGLTF(url('./media/ghadir-parcel.glb'));
    await new Promise((r) => requestAnimationFrame(r));
    const parcelGeo = bakeParcel(THREE, gltf.scene);
    const PW = parcelGeo.boundingBox.max.x * 2;                                   // the parcel's width in model units

    const NB = BOOKS.length, NP = HOMES.length;
    const books = new THREE.InstancedMesh(bookGeometry(THREE), bookMaterial(THREE), NB);
    const cols = COVERS.map((c) => new THREE.Color(c));
    const tint = [0, 2, 1, 4, 3, 2, 0, 1, 4];                       // every cover colour, well mixed across the table
    BOOKS.forEach((b, i) => books.setColorAt(i, cols[tint[i] % cols.length]));
    books.instanceMatrix.setUsage(THREE.DynamicDrawUsage); books.frustumCulled = false;
    scene.add(books);
    const parcels = new THREE.InstancedMesh(parcelGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), NP);
    parcels.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parcels.frustumCulled = false;
    scene.add(parcels);

    // Soft contact shadows on the table (computed in the shader).
    const shA = new THREE.InstancedBufferAttribute(new Float32Array((NB + NP) * 4), 4);   // x, z, radius, strength
    shA.setUsage(THREE.DynamicDrawUsage);
    {
      const g = new THREE.InstancedBufferGeometry();
      const q = quadGeometry(THREE);
      g.setAttribute('position', q.attributes.position); g.setIndex(q.index);
      g.setAttribute('aS', shA); g.instanceCount = NB + NP;
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        vertexShader: /* glsl */ `attribute vec4 aS; varying vec2 vP; varying float vA;
          void main() { vP = position.xy; vA = aS.w; gl_Position = projectionMatrix * viewMatrix * vec4(aS.x + position.x * aS.z, 0.01, aS.y + position.y * aS.z, 1.0); }`,
        fragmentShader: /* glsl */ `varying vec2 vP; varying float vA;
          void main() { float d = length(vP); gl_FragColor = vec4(0.008, 0.024, 0.075, vA * exp(-d * d * 3.0) * (1.0 - smoothstep(0.8, 1.0, d))); }`,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = -1;
      scene.add(mesh);
    }

    // ---- Layout (from the DOM half, on resize) -------------------------------------------------------
    let w = 1, h = 1, s = 60, progress = sh.p || 0, ready = false;
    const scat = BOOKS.map(() => ({ x: 0, z: 0 })), home = HOMES.map(() => ({ x: 0, z: 0 }));
    let bookS = 1, parcelS = 1;
    function layout() {
      const L = sh.layout;
      if (!L || w < 2) return;
      // one world unit = s CSS pixels across; a parcel fills its slot
      s = L.slots[0].w / 2.25;
      const gx = (x) => (x - w / 2) / s, gz = (y) => (y - h / 2) / (s * SIN);
      camera.left = -w / 2 / s; camera.right = w / 2 / s; camera.top = h / 2 / s; camera.bottom = -h / 2 / s;
      camera.updateProjectionMatrix();
      parcelS = 1.72 / PW;
      bookS = 0.94;
      BOOKS.forEach((b, i) => { scat[i].x = gx(L.box.x + (sh.rtl ? 1 - b.x : b.x) * L.box.w); scat[i].z = gz(L.box.y + b.y * L.box.h); });
      // the parcel stands a little below its slot's centre, so that its top sits in the middle of the row
      L.slots.forEach((r, f) => { home[f].x = gx(r.x); home[f].z = gz(r.y + r.h * 0.2); });
      ready = true;
      paint();
      ctx.invalidate();
    }
    sh.onLayout = layout;

    // ---- Everything from scroll progress -------------------------------------------------------------
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), e3 = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
    const order = [0, 5, 2, 7, 3, 8, 1, 4, 6];                      // the order in which books leave the mess
    const slot = BOOKS.map(() => 0);
    { const n = HOMES.map(() => 0); for (const i of order) slot[i] = n[BOOKS[i].home]++; }
    const D2R = Math.PI / 180;
    function paint() {
      if (!ready) return;
      for (let i = 0; i < NB; i++) {
        const b = BOOKS[i], f = b.home, rank = order.indexOf(i);
        const e = easeInOut(clamp((progress - 0.1 - rank * 0.034) / 0.34));
        const ps = 0.5 + f * 0.06, pack = smooth(ps, ps + 0.15, progress);
        const thick = 0.2 * bookS;
        // from where it was tossed ... to its place on the stack
        e3.set(b.tilt * D2R, b.yaw * D2R * (sh.rtl ? -1 : 1), b.tilt ? 0.12 : 0, 'YXZ'); qa.setFromEuler(e3);
        e3.set(0, 0.32 + (slot[i] % 2 ? 0.1 : -0.07), 0, 'YXZ'); qb.setFromEuler(e3);
        q4.copy(qa).slerp(qb, e);
        const y0 = thick / 2 + (b.tilt ? 0.2 : 0), y1 = thick * (slot[i] + 0.5);
        const sc = bookS * (1 - 0.45 * pack);
        pv.set(lerp(scat[i].x, home[f].x, e), lerp(y0, y1, e) + Math.sin(Math.PI * e) * 0.95 - pack * y1 * 0.4, lerp(scat[i].z, home[f].z, e));
        m4.compose(pv, q4, sv.set(sc, sc, sc));
        books.setMatrixAt(i, m4);
        const lift = Math.sin(Math.PI * e);
        shA.setXYZW(i, pv.x + 0.08, pv.z + 0.1, 0.95 * bookS * (1 + lift * 0.5), 0.62 * (1 - lift * 0.55) * (1 - pack) * (slot[i] === 0 || e < 0.98 ? 1 : 0.25));
      }
      for (let f = 0; f < NP; f++) {
        const ps = 0.5 + f * 0.06, k = clamp((progress - ps) / 0.17), sc = parcelS * (k <= 0 ? 0.0001 : easeOutBack(k));
        e3.set(0, 0.36 * (sh.rtl ? -1 : 1), 0); q4.setFromEuler(e3);
        m4.compose(pv.set(home[f].x, 0, home[f].z), q4, sv.set(sc, sc, sc));
        parcels.setMatrixAt(f, m4);
        shA.setXYZW(NB + f, home[f].x + 0.1, home[f].z + 0.14, 1.5 * Math.min(1, k * 1.4), 0.55 * Math.min(1, k * 1.4));
      }
      books.instanceMatrix.needsUpdate = true; parcels.instanceMatrix.needsUpdate = true; shA.needsUpdate = true;
    }

    return {
      scene, camera,
      resize(nw, nh) { w = nw; h = nh; layout(); },
      setProgress(v) { progress = v; paint(); },
      update() { return false; },                                   // static between scroll moves
      dispose() { sh.onLayout = null; },
    };
  };
}
