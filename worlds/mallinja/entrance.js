// MallInja entrance: say it, and the map answers.
//
// One WebGL stage on the shared renderer, in two passes:
//   scene  a slab of night city floating on the amber ground: a few hundred blocks (one merged mesh),
//          every business as a dot (one Points cloud, lit in the vertex shader), the matching ones as
//          brand pins (one instanced mesh), the visitor as the blue "you are here" dot
//   hud    the ask field, in pixels: one quad draws the capsule, the character key, the mic key and
//          their shadow as a distance field; the character itself is a small extruded 3D glyph
// The words in the field are DOM (crisp in every script), placed from the same layout numbers.
// The story (type -> search wave -> pins) runs on the DOM side and is shared with the stage through
// one state object, so the text and the map can never drift apart.
import { doorShape, pinShape, MIC } from './art.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
/** Seeded random numbers: the city is the same on every visit, and in the poster. */
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- The city --------------------------------------------------------------------------------------
const SLAB = { w: 10.4, d: 7.6, t: 0.44, r: 0.62 };
const USER = { x: -1.5, z: 1.25 };             // "you are here": where every search starts
const REACH = 8.6;                              // a little more than the farthest corner from USER
const BUSINESSES = 15572;                       // the published count; phones draw a share of it
const RANK = [1, 0.8, 0.7, 0.62, 0.56, 0.52];   // pin size by rank
const PIN_H = 1.12;                             // height of the best match, in slab units

function buildCity(count) {
  const rnd = mulberry(20261027);
  const blocks = [];
  const leaf = (a) => {
    const w = a.x1 - a.x0, d = a.z1 - a.z0;
    if (w < 0.17 || d < 0.17) return;
    // An open square around the visitor, and a few empty lots.
    const nx = clamp(USER.x, a.x0, a.x1), nz = clamp(USER.z, a.z0, a.z1);
    if (Math.hypot(nx - USER.x, nz - USER.z) < 0.4) return;
    if (rnd() < 0.028) return;
    const cx = (a.x0 + a.x1) / 2, cz = (a.z0 + a.z1) / 2;
    const centre = Math.exp(-((cx - 1.7) ** 2 + (cz + 0.4) ** 2) / 3.4);
    const h = 0.06 + rnd() * 0.11 + centre * (rnd() < 0.72 ? 0.08 + rnd() * 0.4 : 0.04);
    blocks.push({ x0: a.x0, x1: a.x1, z0: a.z0, z1: a.z1, h, tone: rnd(), busy: 0.22 + rnd() ** 2 * 2.9 });
  };
  const split = (a, depth) => {
    const w = a.x1 - a.x0, d = a.z1 - a.z0;
    if (depth > 10 || (depth >= 3 && Math.max(w, d) < 0.36 + rnd() * 0.42)) { leaf(a); return; }
    const gap = depth === 0 ? 0.3 : depth === 1 ? 0.24 : depth < 4 ? 0.15 : 0.085;
    const r = 0.34 + rnd() * 0.32;
    if (w > d * (0.8 + rnd() * 0.4)) {
      const c = a.x0 + w * r;
      split({ ...a, x1: c - gap / 2 }, depth + 1); split({ ...a, x0: c + gap / 2 }, depth + 1);
    } else {
      const c = a.z0 + d * r;
      split({ ...a, z1: c - gap / 2 }, depth + 1); split({ ...a, z0: c + gap / 2 }, depth + 1);
    }
  };
  const m = 0.3;
  split({ x0: -SLAB.w / 2 + m, x1: SLAB.w / 2 - m, z0: -SLAB.d / 2 + m, z1: SLAB.d / 2 - m }, 0);

  // Businesses: dots on the roofs, more of them on busy blocks.
  const cum = new Float32Array(blocks.length);
  let total = 0;
  blocks.forEach((b, i) => { total += (b.x1 - b.x0) * (b.z1 - b.z0) * b.busy; cum[i] = total; });
  const pos = new Float32Array(count * 3), seed = new Float32Array(count), sel = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const r = rnd() * total;
    let lo = 0, hi = blocks.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
    const b = blocks[lo], inset = 0.035;
    pos[i * 3] = lerp(b.x0 + inset, b.x1 - inset, rnd());
    pos[i * 3 + 1] = b.h + 0.014;
    pos[i * 3 + 2] = lerp(b.z0 + inset, b.z1 - inset, rnd());
    seed[i] = rnd();
  }
  const at = (i) => ({ i, x: pos[i * 3], y: pos[i * 3 + 1], z: pos[i * 3 + 2], d: Math.hypot(pos[i * 3] - USER.x, pos[i * 3 + 2] - USER.z) });
  // Query 1 ("open now"): matches all over the city. Query 2 ("near me"): matches around the visitor.
  const share = count / BUSINESSES;
  const q1 = [], q2 = [];
  for (let i = 0, n = Math.round(150 * share + 40); i < count && q1.length < n; i += 1 + Math.floor(rnd() * (count / n) * 1.6)) q1.push(at(i));
  q1.forEach((p) => { sel[p.i] = 1; });
  for (let i = 0, n = Math.round(60 * share + 34); i < count && q2.length < n; i++) {
    const p = at(i);
    if (sel[i] === 0 && p.d < 3 && rnd() < Math.exp(-(p.d * p.d) / 1.9) * 0.5) q2.push(p);
  }
  q2.forEach((p) => { sel[p.i] = 2; });
  // The pins: well apart, clear of the far edge (the ask field floats over it).
  const spread = (list, n, gap, ok) => {
    const out = [];
    for (const p of list) {
      if (out.length >= n) break;
      if (!ok(p) || out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < gap)) continue;
      out.push(p);
    }
    return out;
  };
  // Query 1: the best match near the middle of the picture, the rest as far from each other as they can be.
  const okA = (p) => Math.abs(p.x) < 3.7 && p.z > -1.7 && p.z < 3.1 && p.d > 1.2;
  const poolA = q1.filter(okA);
  const a = [poolA.reduce((m, p) => (Math.hypot(p.x - 1.3, p.z - 1.2) < Math.hypot(m.x - 1.3, m.z - 1.2) ? p : m), poolA[0])];
  while (a.length < 6 && a.length < poolA.length) {
    let best = null, far = -1;
    for (const p of poolA) {
      const near = Math.min(...a.map((o) => Math.hypot(o.x - p.x, o.z - p.z)));
      if (near > far) { far = near; best = p; }
    }
    a.push(best);
  }
  const b = spread(q2.slice().sort((p, q) => p.d - q.d), 5, 0.66, (p) => p.d > 0.62 && (p.z < USER.z + 0.1 || Math.abs(p.x - USER.x) > 0.75));
  const pins = [...a.map((p, k) => ({ ...p, q: 0, rank: k })), ...b.map((p, k) => ({ ...p, q: 1, rank: k }))];
  return { blocks, pos, seed, sel, pins };
}

function cityGeometry(THREE, blocks) {
  const n = blocks.length;
  const P = new Float32Array(n * 20 * 3), N = new Float32Array(n * 20 * 3), U = new Float32Array(n * 20 * 2), I = new Float32Array(n * 20 * 3);
  const idx = new Uint16Array(n * 30);
  let v = 0, k = 0;
  const put = (x, y, z, nx, ny, nz, u, w, b) => {
    P.set([x, y, z], v * 3); N.set([nx, ny, nz], v * 3); U.set([u, w], v * 2);
    I.set([(b.x1 - b.x0) / 2, (b.z1 - b.z0) / 2, b.tone], v * 3);
    return v++;
  };
  const quad = (a, b, c, d) => { idx.set([a, b, c, a, c, d], k); k += 6; };
  for (const b of blocks) {
    const { x0, x1, z0, z1, h } = b, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    quad(put(x0, h, z0, 0, 1, 0, x0 - cx, z0 - cz, b), put(x0, h, z1, 0, 1, 0, x0 - cx, z1 - cz, b), put(x1, h, z1, 0, 1, 0, x1 - cx, z1 - cz, b), put(x1, h, z0, 0, 1, 0, x1 - cx, z0 - cz, b));
    const wall = (ax, az, bx, bz, nx, nz) => quad(put(ax, 0, az, nx, 0, nz, 0, 0, b), put(bx, 0, bz, nx, 0, nz, 0, 0, b), put(bx, h, bz, nx, 0, nz, 0, 1, b), put(ax, h, az, nx, 0, nz, 0, 1, b));
    wall(x0, z1, x1, z1, 0, 1); wall(x1, z1, x1, z0, 1, 0); wall(x1, z0, x0, z0, 0, -1); wall(x0, z0, x0, z1, -1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('aUv', new THREE.BufferAttribute(U, 2));
  g.setAttribute('aInfo', new THREE.BufferAttribute(I, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// ---- The character, as a small extruded object (also used for the face of the Frame) --------------------
const GLSL_OUT = '\n#include <colorspace_fragment>\n';
export function buildMascot(THREE) {
  const group = new THREE.Group();
  const body = new THREE.ExtrudeGeometry(doorShape(THREE), { depth: 13, bevelEnabled: true, bevelThickness: 2.2, bevelSize: 1.7, bevelOffset: -1.7, bevelSegments: 3, curveSegments: 18 });
  body.translate(0, 0, -6.5);
  // Marked transparent only so the HUD draws it after the field (the field is a blended quad).
  const amber = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uFront: { value: new THREE.Color('#F2A007') }, uSide: { value: new THREE.Color('#9C5A00') }, uHi: { value: new THREE.Color('#FFCB5E') } },
    vertexShader: /* glsl */`varying vec3 vN; varying float vY;
      void main() { vN = normalize(normalMatrix * normal); vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`uniform vec3 uFront, uSide, uHi; varying vec3 vN; varying float vY;
      void main() {
        vec3 n = normalize(vN);
        vec3 col = mix(uSide, uFront, smoothstep(0.3, 0.9, n.z));
        col = mix(col, uHi, smoothstep(0.35, 1.0, n.y) * 0.6 * (1.0 - smoothstep(0.9, 1.0, n.z)));
        col *= 0.93 + 0.07 * smoothstep(0.0, 66.0, vY);
        gl_FragColor = vec4(col, 1.0);${GLSL_OUT}
      }`,
  });
  const mesh = new THREE.Mesh(body, amber);
  // The doorway is a dark recess, not a hole: whatever is behind the character never shows through.
  const back = new THREE.Mesh(new THREE.PlaneGeometry(30, 31), new THREE.MeshBasicMaterial({ color: '#0b0c11', transparent: true }));
  back.position.set(0, 16.2, -6);
  const eyeGeo = new THREE.SphereGeometry(3.5, 14, 10);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#F6A70C', transparent: true });
  const eyes = new THREE.Group();
  const e1 = new THREE.Mesh(eyeGeo, eyeMat), e2 = new THREE.Mesh(eyeGeo, eyeMat);
  e1.position.set(-5, 16, 0); e2.position.set(5, 16, 0);
  eyes.add(e1, e2);
  eyes.position.z = -1.5;
  eyes.scale.z = 0.5;
  group.add(back, mesh, eyes);
  return {
    group, eyes,
    dispose() { body.dispose(); amber.dispose(); back.geometry.dispose(); back.material.dispose(); eyeGeo.dispose(); eyeMat.dispose(); },
  };
}

// ---- Layout: one function for the DOM and for the stage -----------------------------------------------
const FOV = 30, TAN = Math.tan((FOV * Math.PI) / 360);
/** Camera distance at which the slab is `width` px wide, where its outline then falls on screen (px from the
 *  centre, y down) and where one point of the map (`at`: slab x, z) lands. */
function frame(h, width, elev, yaw, at) {
  const k = h / 2 / TAN, s = Math.sin(elev), c = Math.cos(elev), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const project = (dist, lx, y, lz) => {
    const x = lx * cy + lz * sy, z = -lx * sy + lz * cy;
    const depth = dist - (y * s + z * c);
    return [(x / depth) * k, -((y * c - z * s) / depth) * k];
  };
  const box = (dist) => {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, -SLAB.t]) {
      const [px, py] = project(dist, (sx * SLAB.w) / 2, y, (sz * SLAB.d) / 2);
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    return { x0, x1, y0, y1 };
  };
  let lo = 6, hi = 140;
  for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2, b = box(mid); if (b.x1 - b.x0 > width) lo = mid; else hi = mid; }
  const dist = (lo + hi) / 2;
  return { dist, ...box(dist), at: at ? project(dist, at.x, 0, at.z) : null };
}

export function layout(w, h, rtl, copyTop) {
  const portrait = h > w * 1.05;
  const s = rtl ? -1 : 1;
  const L = { w, h, portrait, rtl };
  let P;
  if (portrait) {
    const pw = Math.min(w - 28, 470), ph = clamp(w * 0.154, 54, 66);
    P = { x: (w - pw) / 2, y: clamp(h * 0.143, 104, 156), w: pw, h: ph };
    L.font = clamp(w * 0.0436, 15, 19);
  } else {
    const ph = clamp(h * 0.084, 58, 80), pw = clamp(w * 0.39, 400, 640);
    P = { x: w * (rtl ? 0.335 : 0.665) - pw / 2, y: clamp(h * 0.155, 92, 176), w: pw, h: ph };
    L.font = clamp(ph * 0.31, 18, 25);
  }
  L.pill = P;
  const startX = rtl ? P.x + P.w : P.x, endX = rtl ? P.x : P.x + P.w, mid = P.y + P.h / 2;
  L.key = { r: P.h / 2 + (portrait ? 8 : 10), cx: startX + s * (P.h / 2 + 1), cy: mid };
  L.mic = { r: P.h / 2 - 7, cx: endX - s * (P.h / 2), cy: mid };
  const a = L.key.cx + s * (L.key.r + (portrait ? 11 : 16)), b = L.mic.cx - s * (L.mic.r + 10);
  L.text = { x: Math.min(a, b), w: Math.abs(b - a) };

  // First pose: the whole slab, its far edge under the field; in portrait it stops above the copy.
  // Last pose (end of the entrance scroll): a dive toward the visitor's dot, where the second answer is.
  const yaw = s * -0.33;
  const whole = (width, elev, yw, cx, top, bottom) => {
    let f = frame(h, width, elev, yw);
    if (bottom && top + (f.y1 - f.y0) > bottom) { width = Math.max(portrait ? w * 0.8 : width * 0.55, (width * (bottom - top)) / (f.y1 - f.y0)); f = frame(h, width, elev, yw); }
    return { dist: f.dist, elev, yaw: yw, sx: cx - (f.x0 + f.x1) / 2 - w / 2, sy: top - f.y0 - h / 2 };
  };
  const dive = (width, elev, yw, tx, ty) => {
    const f = frame(h, width, elev, yw, USER);
    return { dist: f.dist, elev, yaw: yw, sx: tx - f.at[0] - w / 2, sy: ty - f.at[1] - h / 2 };
  };
  if (portrait) {
    L.pose0 = whole(Math.min(w * 1.2, 760), 0.9, yaw, w / 2 + s * w * 0.03, P.y + P.h - 26, (copyTop || h * 0.6) + 14);
    L.pose1 = dive(Math.min(w * 2.05, 1300), 1.02, yaw + s * 0.2, w * (0.5 - s * 0.05), h * 0.6);
  } else {
    const cx = P.x + P.w / 2;
    L.pose0 = whole(Math.min(w * 0.6, h * 1.1), 0.78, yaw, cx - s * w * 0.012, P.y + P.h - 34, h - 22);
    L.pose1 = dive(Math.min(w * 0.92, h * 1.7), 0.74, yaw + s * 0.15, w * (0.5 - s * 0.03), h * 0.6);
  }
  return L;
}

// ---- Shared state (one per mounted world) -------------------------------------------------------------
let current = null;
const newState = () => ({
  L: null, v: 0, rtl: false, reduced: false, copyTop: 0,
  frames: 0, t: 0, p: 0, want: 0, shown: '', mode: 'rest', typed: 0, texts: ['', ''],
  active: -1, waveT: 0, done: false, hop: -1, ping: -1, idle: 0,
  over: false, px: 0, py: 0,
});
const TYPE = 0.052, ERASE = 0.016, START = 1.5, PAUSE = 0.28, WAVE = 1.7;
const waveR = (t) => REACH * (1 - Math.pow(1 - clamp(t / WAVE), 2.6));

// ---- DOM half: the words in the field, and the story ---------------------------------------------------
export function entranceBuild(pin, api) {
  const S = current = newState();
  S.rtl = api.rtl; S.reduced = api.reduced;
  S.texts = [api.t('q1'), api.t('q2')];
  const stage = pin.querySelector('.w-stage');
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', api.t('stage.label'));
  const ask = api.el(`<div class="mj-ask" aria-hidden="true"><span class="mj-ask__text"><b></b><i></i></span><span class="mj-ask__mic">${MIC}</span><span class="mj-ask__size"></span></div>`);
  stage.after(ask);
  const text = ask.querySelector('b'), sizer = ask.querySelector('.mj-ask__size'), mic = ask.querySelector('.mj-ask__mic');
  const copy = pin.querySelector('.w-entrance__copy');
  let W = 0, H = 0;

  const relayout = () => {
    if (!W || !H) return;
    const L = layout(W, H, S.rtl, S.copyTop);
    const P = L.pill;
    ask.style.cssText = `left:${P.x.toFixed(1)}px;top:${P.y.toFixed(1)}px;width:${P.w.toFixed(1)}px;height:${P.h.toFixed(1)}px;font-size:${L.font.toFixed(2)}px`;
    // The sentence always fits: measure both once per layout and shrink the type if needed.
    let widest = 1;
    for (const q of S.texts) { sizer.textContent = q; widest = Math.max(widest, sizer.getBoundingClientRect().width); }
    sizer.textContent = '';
    const fit = Math.min(1, (L.text.w - 6) / widest);
    ask.style.fontSize = `${(L.font * fit).toFixed(2)}px`;
    const tx = ask.querySelector('.mj-ask__text');
    tx.style.left = `${(L.text.x - P.x).toFixed(1)}px`; tx.style.width = `${L.text.w.toFixed(1)}px`;
    mic.style.left = `${(L.mic.cx - P.x).toFixed(1)}px`; mic.style.width = mic.style.height = `${(L.mic.r * 2).toFixed(1)}px`;
    S.L = L; S.v++;
  };
  const ro = new ResizeObserver((entries) => {
    for (const e of entries) if (e.target === pin) { W = e.contentRect.width; H = e.contentRect.height; }
    // Where the copy begins (it is laid out even while the world is still closed).
    const top = copy.getBoundingClientRect().top - pin.getBoundingClientRect().top;
    if (top > 0) S.copyTop = top;
    relayout();
  });
  ro.observe(pin); ro.observe(copy);

  if (api.finePointer) {
    api.on(pin, 'pointermove', (e) => { if (W && H) { S.px = (e.clientX / W) * 2 - 1; S.py = 1 - (e.clientY / H) * 2; S.over = true; } }, { passive: true });
    api.on(pin, 'pointerleave', () => { S.over = false; }, { passive: true });
  }

  const show = () => { text.textContent = S.shown; S.typed = S.shown.length / Math.max(1, S.texts[S.want].length); };
  const mode = (m) => { if (m !== S.mode) { S.mode = m; ask.dataset.mode = m; } };
  const search = (q, instant) => { S.active = q; S.waveT = instant ? 99 : 0; S.done = instant; S.hop = -1; mode('found'); };
  let acc = 0, settle = 0;

  // The story. Everything stands still at first (see START), so the poster is exactly the first frame.
  api.loop(pin, (dt) => {
    if (S.frames < 2) return;                       // wait for the live scene
    if (S.reduced) {
      // No clock: the answer simply stands.
      const target = S.texts[S.want];
      if (S.shown !== target || S.active !== S.want) { S.shown = target; show(); search(S.want, true); }
      return;
    }
    S.t += dt;
    if (S.t < START) return;
    const target = S.texts[S.want];
    if (S.shown !== target) {
      acc += dt;
      if (target.startsWith(S.shown)) {
        mode('typing');
        while (acc >= TYPE && S.shown.length < target.length) { S.shown = target.slice(0, S.shown.length + 1); acc -= TYPE; }
        if (S.shown === target) { settle = PAUSE; acc = 0; }
      } else {
        mode('typing');
        if (S.active >= 0) { S.active = -1; S.done = false; }     // the old answer leaves with the old question
        while (acc >= ERASE && S.shown.length) { S.shown = S.shown.slice(0, -1); acc -= ERASE; }
      }
      show();
    } else if (settle > 0) {
      settle -= dt;
      if (settle <= 0) search(S.want, false);
    } else if (S.active >= 0) {
      S.waveT += dt;
      if (!S.done && S.waveT > WAVE + 0.4) { S.done = true; S.idle = 0; mode('idle'); }
      if (S.done) { S.idle += dt; if (S.idle > 6.5) { S.idle = 0; S.ping = 0; } }
      if (S.ping >= 0) { S.ping += dt; if (S.ping > 2.4) S.ping = -1; }
    }
  });

  return {
    setProgress(p) {
      S.p = p;
      // Scrolling asks the second question; scrolling back returns to the first.
      const want = S.want === 0 ? (p > 0.2 ? 1 : 0) : (p < 0.12 ? 0 : 1);
      if (want !== S.want) { S.want = want; acc = 0; settle = 0; }
    },
    destroy() { ro.disconnect(); if (current === S) current = null; },
  };
}

// ---- WebGL half ------------------------------------------------------------------------------------------
export async function entranceStage(ctx) {
  const { THREE } = ctx;
  const S = current || newState();
  const count = ctx.isMobile ? 6400 : BUSINESSES;
  const city = buildCity(count);
  const col = (hex) => new THREE.Color(hex);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 400);
  const rig = new THREE.Group();          // turns with the camera pose
  const slab = new THREE.Group();         // floats and tilts on top of that
  rig.add(slab);
  scene.add(rig);

  const ring = { value: new THREE.Vector4(0, 0, 0, 0) };      // search wave radius + strength, ping radius + strength
  const user = { value: new THREE.Vector2(USER.x, USER.z) };
  const GLSL_RING = /* glsl */`
    uniform vec4 uRing; uniform vec2 uUser;
    float ringAt(vec2 xz) {
      float d = distance(xz, uUser);
      float a = (d - uRing.x) / 0.26, b = (d - uRing.z) / 0.34;
      return uRing.y * exp(-a * a) + uRing.w * exp(-b * b);
    }`;

  // The shadow the slab throws on the amber ground.
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(SLAB.w + 5, SLAB.d + 5).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uHalf: { value: new THREE.Vector2(SLAB.w / 2, SLAB.d / 2) }, uSoft: { value: 0.95 }, uCol: { value: col('#7A4300') } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`uniform vec2 uHalf; uniform float uSoft; uniform vec3 uCol; varying vec2 vP;
      void main() {
        vec2 q = abs(vP) - uHalf + 0.7;
        float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.7;
        float a = 1.0 - smoothstep(-uSoft * 0.5, uSoft * 1.5, sd);
        gl_FragColor = vec4(uCol, a * a * 0.5);${GLSL_OUT}
      }`,
  }));
  shadow.position.set(0.18, -SLAB.t - 1.02, 0.3);
  shadow.renderOrder = -2;
  rig.add(shadow);

  // The slab itself.
  const rr = new THREE.Shape();
  { const x = -SLAB.w / 2, y = -SLAB.d / 2, r = SLAB.r, w = SLAB.w, d = SLAB.d;
    rr.moveTo(x + r, y); rr.lineTo(x + w - r, y); rr.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
    rr.lineTo(x + w, y + d - r); rr.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
    rr.lineTo(x + r, y + d); rr.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
    rr.lineTo(x, y + r); rr.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false); }
  const baseGeo = new THREE.ExtrudeGeometry(rr, { depth: SLAB.t, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.045, bevelOffset: -0.045, bevelSegments: 2, curveSegments: 10 });
  baseGeo.rotateX(Math.PI / 2); baseGeo.translate(0, -0.045, 0);
  const base = new THREE.Mesh(baseGeo, new THREE.ShaderMaterial({
    uniforms: { uRing: ring, uUser: user, uTop: { value: col('#0b0c12') }, uSide: { value: col('#101219') }, uWarm: { value: col('#5a3608') }, uEdge: { value: col('#3a3f51') }, uAmber: { value: col('#F2A007') }, uT: { value: SLAB.t } },
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main() { vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`${GLSL_RING}
      uniform vec3 uTop, uSide, uWarm, uEdge, uAmber; uniform float uT; varying vec3 vN; varying vec3 vP;
      void main() {
        vec3 n = normalize(vN);
        vec3 c;
        if (n.y > 0.85) c = uTop + uAmber * ringAt(vP.xz) * 0.16;
        else if (n.y > 0.2) c = uEdge;                                    // the bevel catches the light
        else c = mix(uWarm, uSide, smoothstep(-uT, -uT * 0.25, vP.y));    // the amber ground glows up the wall
        gl_FragColor = vec4(c, 1.0);${GLSL_OUT}
      }`,
  }));
  slab.add(base);

  // Blocks: one mesh. Roofs carry a hairline, walls fall off toward the street.
  const blockGeo = cityGeometry(THREE, city.blocks);
  const blocks = new THREE.Mesh(blockGeo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uRing: ring, uUser: user, uRoof: { value: col('#171a24') }, uRoof2: { value: col('#20242f') }, uRim: { value: col('#3b4155') }, uWall: { value: col('#11131b') }, uAmber: { value: col('#F2A007') } },
    vertexShader: /* glsl */`attribute vec2 aUv; attribute vec3 aInfo; varying vec3 vN; varying vec2 vUv; varying vec3 vInfo; varying vec3 vP;
      void main() { vN = normal; vUv = aUv; vInfo = aInfo; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`${GLSL_RING}
      uniform vec3 uRoof, uRoof2, uRim, uWall, uAmber; varying vec3 vN; varying vec2 vUv; varying vec3 vInfo; varying vec3 vP;
      void main() {
        vec3 c;
        float glow = ringAt(vP.xz);
        if (vN.y > 0.5) {
          float edge = min(vInfo.x - abs(vUv.x), vInfo.y - abs(vUv.y));
          float fw = max(fwidth(edge), 1e-4);
          float line = 1.0 - smoothstep(fw * 0.9, fw * 2.1, edge);
          c = mix(mix(uRoof, uRoof2, vInfo.z), uRim, line * 0.85);
          c += uAmber * glow * 0.3;
        } else {
          float l = 0.62 + 0.38 * max(0.0, dot(vN, vec3(-0.5, 0.0, 0.866)));
          c = uWall * l * mix(0.5, 1.15, vUv.y) + uAmber * glow * 0.14 * vUv.y;
        }
        gl_FragColor = vec4(c, 1.0);${GLSL_OUT}
      }`,
  }));
  slab.add(blocks);

  // Businesses: dormant specks that flash as the wave passes; the matches stay lit.
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute('position', new THREE.BufferAttribute(city.pos, 3));
  dotGeo.setAttribute('aSeed', new THREE.BufferAttribute(city.seed, 1));
  dotGeo.setAttribute('aSel', new THREE.BufferAttribute(city.sel, 1));
  const dotU = {
    uRing: ring, uUser: user, uSize: { value: 40 }, uTime: { value: 0 }, uMatch: { value: new THREE.Vector4(0, 0, 0, 0) }, uWoke: { value: 0 },
    uDim: { value: col('#515873') }, uWake: { value: col('#8088a6') }, uHot: { value: col('#FFE3A8') }, uAmber: { value: col('#FFB020') },
  };
  const dots = new THREE.Points(dotGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: dotU,
    vertexShader: /* glsl */`attribute float aSeed, aSel;
      uniform vec4 uRing, uMatch; uniform vec2 uUser; uniform float uSize, uTime, uWoke;
      varying float vFlash, vLit, vWoke, vSeed;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = distance(position.xz, uUser);
        float a = (d - uRing.x) / 0.3, b = (d - uRing.z) / 0.36;
        float flash = uRing.y * exp(-a * a) + 0.6 * uRing.w * exp(-b * b);
        float m1 = step(0.5, aSel) * step(aSel, 1.5), m2 = step(1.5, aSel);
        float lit = m1 * uMatch.y * smoothstep(uMatch.x, uMatch.x - 0.35, d) + m2 * uMatch.w * smoothstep(uMatch.z, uMatch.z - 0.35, d);
        lit *= 0.86 + 0.14 * sin(uTime * (1.3 + aSeed * 2.2) + aSeed * 50.0);
        vFlash = flash; vLit = lit; vSeed = aSeed;
        vWoke = uWoke * smoothstep(uRing.x, uRing.x - 0.5, d);
        float size = uSize * (0.72 + 0.56 * aSeed) * (1.0 + 1.25 * flash + 3.1 * lit);
        gl_PointSize = max(1.1, size / -mv.z);
      }`,
    fragmentShader: /* glsl */`uniform vec3 uDim, uWake, uHot, uAmber; varying float vFlash, vLit, vWoke, vSeed;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float speck = 1.0 - smoothstep(0.5, 1.0, r);
        float core = 1.0 - smoothstep(0.34, 0.5, r);
        float halo = (1.0 - r) * (1.0 - r);
        vec3 c = mix(mix(uDim, uWake, vWoke), uHot, clamp(vFlash, 0.0, 1.0));
        c = mix(c, uAmber, clamp(vLit, 0.0, 1.0));
        float alpha = mix(speck * (0.62 + 0.3 * vSeed + 0.4 * vFlash), core + 0.34 * halo, clamp(vLit, 0.0, 1.0));
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(c, min(alpha, 1.0));${GLSL_OUT}
      }`,
  }));
  dots.frustumCulled = false;
  slab.add(dots);

  // You are here.
  const here = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uBlue: { value: col('#2563eb') }, uPulse: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`uniform vec3 uBlue; uniform float uPulse; varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float fw = fwidth(r);
        float dotA = 1.0 - smoothstep(0.24 - fw, 0.24, r);
        float ringA = (1.0 - smoothstep(0.31 - fw, 0.31, r)) * (1.0 - dotA);
        float halo = (1.0 - smoothstep(0.32, 0.64 + 0.3 * uPulse, r)) * (0.4 - 0.24 * uPulse);
        vec3 c = mix(uBlue, vec3(1.0), ringA);
        float alpha = max(max(dotA, ringA), halo);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(c, alpha);${GLSL_OUT}
      }`,
  }));
  here.position.set(USER.x, 0.03, USER.z);
  here.scale.setScalar(1.5);
  here.renderOrder = 1;
  slab.add(here);

  // The answers: brand pins, instanced. A soft light under each one.
  const PINS = city.pins.length;
  const pinGeo = new THREE.ExtrudeGeometry(pinShape(THREE), { depth: 0.15, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.02, bevelOffset: -0.02, bevelSegments: 2, curveSegments: 14 });
  pinGeo.translate(0, 0, -0.075);
  const pinMat = new THREE.ShaderMaterial({
    uniforms: { uFront: { value: col('#F6A50A') }, uSide: { value: col('#9A5800') }, uHi: { value: col('#FFC955') } },
    vertexShader: /* glsl */`varying vec3 vNo; varying float vY;
      void main() { vNo = normal; vY = position.y; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`uniform vec3 uFront, uSide, uHi; varying vec3 vNo; varying float vY;
      void main() {
        float f = abs(normalize(vNo).z);
        vec3 c = mix(uSide, mix(uFront, uHi, smoothstep(0.45, 1.0, vY) * 0.5), smoothstep(0.3, 0.92, f));
        gl_FragColor = vec4(c, 1.0);${GLSL_OUT}
      }`,
  });
  const pins = new THREE.InstancedMesh(pinGeo, pinMat, PINS);
  pins.frustumCulled = false;
  pins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const glowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const glowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uAmber: { value: col('#F2A007') } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`uniform vec3 uAmber; varying vec2 vUv;
      void main() { float r = clamp(1.0 - length(vUv - 0.5) * 2.0, 0.0, 1.0); gl_FragColor = vec4(uAmber * r * r * 0.5, 1.0);${GLSL_OUT} }`,
  });
  const glows = new THREE.InstancedMesh(glowGeo, glowMat, PINS);
  glows.frustumCulled = false;
  glows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  glows.renderOrder = 2;
  pins.renderOrder = 3;
  slab.add(glows, pins);
  const pinState = city.pins.map((p, i) => ({ ...p, level: 0, vel: 0, phase: i * 1.7, size: PIN_H * RANK[p.rank] }));
  const M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), E = new THREE.Euler(), CAM = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < PINS; i++) { pins.setMatrixAt(i, zero); glows.setMatrixAt(i, zero); }

  // ---- HUD: the ask field and the character, in pixels ----
  const hud = new THREE.Scene();
  const hudCam = new THREE.OrthographicCamera(0, 1, 1, 0, -2000, 2000);
  const pillU = {
    uView: { value: new THREE.Vector2(1, 1) }, uPill: { value: new THREE.Vector4() }, uKey: { value: new THREE.Vector3() }, uMic: { value: new THREE.Vector3() },
    uInk: { value: col('#14161f') }, uKeyInk: { value: col('#20232f') }, uAmber: { value: col('#F2A007') }, uShade: { value: col('#2a1800') },
  };
  const pill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: pillU,
    vertexShader: /* glsl */`uniform vec2 uView; varying vec2 vPx;
      void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vPx = vec2(wp.x, uView.y - wp.y); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: /* glsl */`uniform vec4 uPill; uniform vec3 uKey, uMic, uInk, uKeyInk, uAmber, uShade; varying vec2 vPx;
      float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
      // The field and the round key that holds the character, joined with a soft fillet.
      float shape(vec2 p) { return smin(sdBox(p - uPill.xy, uPill.zw, uPill.w), length(p - uKey.xy) - uKey.z, 8.0); }
      void main() {
        float sd = shape(vPx);
        float aa = max(fwidth(sd), 0.35);
        float body = clamp(0.5 - sd / aa, 0.0, 1.0);
        float soft = uPill.w * 0.95;
        float drop = 1.0 - smoothstep(-soft * 0.55, soft * 1.25, shape(vPx - vec2(0.0, soft * 0.48)));
        float shade = drop * drop * 0.46 * (1.0 - body);
        float kd = length(vPx - uKey.xy) - uKey.z + 4.0;
        vec3 c = mix(uInk, uKeyInk, clamp(0.5 - kd / aa, 0.0, 1.0));
        c = mix(c, vec3(1.0), (1.0 - smoothstep(0.0, 1.4, abs(kd))) * 0.1);
        c = mix(c, uAmber, clamp(0.5 - (length(vPx - uMic.xy) - uMic.z) / aa, 0.0, 1.0));
        float alpha = body + shade;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4((c * body + uShade * shade) / alpha, alpha);${GLSL_OUT}
      }`,
  }));
  pill.frustumCulled = false;
  pill.renderOrder = 0;
  hud.add(pill);
  const mascot = buildMascot(THREE);
  mascot.group.renderOrder = 1;
  hud.add(mascot.group);
  try { ctx.renderer.compile(hud, hudCam); } catch (err) { /* compiled on first draw instead */ }

  // ---- State ----
  let W = 1, H = 1, DPR = 1, L = null, seen = -1;
  let progress = 0, time = 0, amp = 0;
  const ptr = { x: 0, y: 0 };
  const lit = [0, 0], reach = [0, 0];
  const look = { x: 0, y: 0 };
  let woke = 0, hopT = -1, hopped = false, lastActive = -1, drawn = '';
  const pose = { dist: 30, elev: 0.8, yaw: 0, sx: 0, sy: 0 };

  function apply(next) {
    L = next; seen = S.v;
    const P = L.pill, pad = P.h * 2.4;
    hudCam.right = W; hudCam.top = H; hudCam.updateProjectionMatrix();
    pillU.uView.value.set(W, H);
    pillU.uPill.value.set(P.x + P.w / 2, P.y + P.h / 2, P.w / 2, P.h / 2);
    pillU.uKey.value.set(L.key.cx, L.key.cy, L.key.r);
    pillU.uMic.value.set(L.mic.cx, L.mic.cy, L.mic.r);
    pill.position.set(P.x + P.w / 2, H - (P.y + P.h / 2), 0);
    pill.scale.set(P.w + pad * 2, P.h + pad * 2, 1);
    // Dots keep their true size on the map: about a pixel and a half on a phone, two on a desktop.
    dotU.uSize.value = 0.03 * (H * DPR) / (2 * TAN);
  }

  function compose() {
    if (!L) return;
    const e = smooth(0.42, 1, progress);     // first the question changes, then the camera dives
    const a = L.pose0, b = L.pose1;
    pose.dist = lerp(a.dist, b.dist, e); pose.elev = lerp(a.elev, b.elev, e); pose.yaw = lerp(a.yaw, b.yaw, e);
    pose.sx = lerp(a.sx, b.sx, e); pose.sy = lerp(a.sy, b.sy, e);
    camera.position.set(0, pose.dist * Math.sin(pose.elev), pose.dist * Math.cos(pose.elev));
    camera.lookAt(0, 0, 0);
    camera.aspect = W / H;
    camera.setViewOffset(W, H, -pose.sx, -pose.sy, W, H);
    rig.rotation.y = pose.yaw + ptr.x * 0.05;
    rig.rotation.x = ptr.y * -0.025;
  }

  function place(dt) {
    // The search wave and what it leaves behind.
    const active = S.active;
    if (active !== lastActive) {
      if (active >= 0) { reach[active] = 0; hopped = false; }
      lastActive = active;
    }
    const still = S.reduced;
    let R = 0, strength = 0;
    if (active >= 0) {
      R = still ? REACH : waveR(S.waveT);
      strength = still ? 0 : 1 - smooth(WAVE * 0.72, WAVE + 0.35, S.waveT);
      reach[active] = R;
      woke = still ? 0.6 : Math.max(woke, smooth(0, 0.5, S.waveT) * 0.75);
    }
    woke = damp(woke, active >= 0 ? 0.42 : 0, 0.6, dt);
    for (let q = 0; q < 2; q++) lit[q] = still ? (q === active ? 1 : 0) : damp(lit[q], q === active ? 1 : 0, q === active ? 14 : 7, dt);
    const ping = S.ping >= 0 ? S.ping / 2.4 : -1;
    ring.value.set(R, strength, ping >= 0 ? REACH * 0.62 * (1 - Math.pow(1 - ping, 2.2)) : 0, ping >= 0 ? 0.3 * (1 - ping) * smooth(0, 0.12, ping) : 0);
    dotU.uMatch.value.set(reach[0], lit[0], reach[1], lit[1]);
    dotU.uWoke.value = woke;
    dotU.uTime.value = time;

    // Pins: each one answers when the wave reaches it; the ones for the other question sink.
    CAM.copy(camera.position);
    rig.worldToLocal(CAM);
    let anyUp = false;
    for (let i = 0; i < PINS; i++) {
      const p = pinState[i];
      const target = p.q === active && R >= p.d ? 1 : 0;
      if (still) { p.level = target; p.vel = 0; }
      else {
        // A light spring: quick up with a little overshoot, quicker down.
        const kf = target ? 150 : 260, kd = target ? 13 : 30;
        p.vel += ((target - p.level) * kf - p.vel * kd) * dt;
        p.level += p.vel * dt;
        if (!target && p.level < 0.002) { p.level = 0; p.vel = 0; }
      }
      const lv = Math.max(0, p.level);
      if (lv > 0.5) anyUp = true;
      if (lv <= 0) { pins.setMatrixAt(i, zero); glows.setMatrixAt(i, zero); continue; }
      const bob = amp * Math.sin(time * 1.5 + p.phase) * 0.022 * (p.rank === 0 ? 1.6 : 1);
      const s = p.size * lv;
      E.set(-pose.elev * 0.62, Math.atan2(CAM.x - p.x, CAM.z - p.z), 0, 'YXZ');   // leaning back, so the shape reads from above
      Q.setFromEuler(E);
      pins.setMatrixAt(i, M.compose(V.set(p.x, p.y + 0.02 + bob + (1 - Math.min(1, lv)) * -0.2, p.z), Q, SC.set(s, s * (1 + p.vel * 0.02), s)));
      const g = (0.9 + p.size * 1.25) * Math.min(1.15, lv);
      glows.setMatrixAt(i, M.compose(V.set(p.x, p.y + 0.012, p.z), Q.identity(), SC.set(g, 1, g)));
    }
    pins.instanceMatrix.needsUpdate = true;
    glows.instanceMatrix.needsUpdate = true;
    if (anyUp && !hopped && !still) { hopped = true; hopT = 0; }
  }

  function character(dt) {
    if (!L) return;
    const k = L.key, s = (k.r * 1.34) / 66;
    // Eyes: on the words while they are typed, down at the map while it answers, on the pointer otherwise.
    let lx = 0, ly = 0;
    const dir = L.rtl ? -1 : 1;
    if (S.mode === 'typing') { lx = dir * (1.2 + 2.2 * S.typed); ly = -0.6; }
    else if (S.mode === 'found') { lx = dir * 1.6 * Math.sin(time * 5.2) * (1 - smooth(0.2, 1.1, S.waveT)) + dir * 0.8; ly = -2.6; }
    else if (S.over) { lx = clamp((S.px - (k.cx / W * 2 - 1)) * 4, -2.6, 2.6); ly = clamp((S.py - (1 - k.cy / H * 2)) * 3, -2.4, 2.4); }
    look.x = S.reduced ? 0 : damp(look.x, lx, 9, dt); look.y = S.reduced ? 0 : damp(look.y, ly, 9, dt);
    mascot.eyes.position.x = look.x; mascot.eyes.position.y = look.y;
    let hop = 0, squash = 0;
    if (hopT >= 0) {
      hopT += dt;
      const u = hopT / 0.62;
      if (u >= 1) hopT = -1;
      else { hop = Math.sin(u * Math.PI) * k.r * 0.34; squash = Math.sin(u * Math.PI * 2) * 0.07; }
    }
    const bob = amp * Math.sin(time * 1.7) * 1.4;
    mascot.group.position.set(k.cx, H - k.cy - 33 * s * 0.92 + bob + hop, 40);
    mascot.group.scale.set(s * (1 - squash), s * (1 + squash), s);
    mascot.group.rotation.set(amp * Math.sin(time * 0.9) * 0.05 - look.y * 0.03, dir * -0.3 + amp * Math.sin(time * 0.6) * 0.22 + look.x * 0.05, 0);
  }

  return {
    scene, camera,
    resize(w, h, dpr) {
      W = w; H = h; DPR = dpr;
      apply(S.L && Math.abs(S.L.w - w) < 1 && Math.abs(S.L.h - h) < 1 ? S.L : layout(w, h, S.rtl, S.copyTop));
      compose();
    },
    setProgress(p) { progress = p; },
    update(dt) {
      S.frames++;
      if (seen !== S.v && S.L && Math.abs(S.L.w - W) < 1 && Math.abs(S.L.h - H) < 1) apply(S.L);
      if (!S.reduced) {
        time = Math.max(0, S.t - 1.3);
        // Nothing moves by itself for the first 1.3 s: that still is the poster (tools/poster.mjs --wait 600, without --reduced).
        amp = smooth(1.3, 2.9, S.t);
        ptr.x = damp(ptr.x, S.over ? S.px : 0, 3, dt); ptr.y = damp(ptr.y, S.over ? S.py : 0, 3, dt);
        slab.position.y = amp * Math.sin(time * 0.7) * 0.06;
        slab.rotation.z = amp * Math.sin(time * 0.5) * 0.008;
        here.material.uniforms.uPulse.value = amp * (0.5 - 0.5 * Math.cos(time * 2.1));
      } else {
        // No clock: draw again only when the answer or the scroll position has changed.
        const now = `${S.active}|${S.shown.length}|${progress.toFixed(3)}|${S.v}`;
        if (now !== drawn) { drawn = now; ctx.invalidate(); }
      }
      compose();
      place(dt);
      character(dt);
      return true;
    },
    render(renderer) {
      renderer.render(scene, camera);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(hud, hudCam);
      renderer.autoClear = true;
    },
    dispose() {
      mascot.dispose();
      pill.geometry.dispose(); pill.material.dispose();
    },
  };
}
