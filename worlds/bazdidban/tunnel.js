// Entrance: a tunnel of real Persian YouTube channel avatars, flown through slowly (brought over from
// the earlier version of this world and adapted to the shared renderer). One instanced quad (920 tiles,
// one draw call) is placed on the inside of a cylinder in the vertex shader; every tile faces the axis
// and keeps its picture upright. Rings recycle to the far end and pick the next of four avatars. Tiles
// fog into the ground colour, breathe, lift on hover, and now and then one opens into a tiny channel
// card. A tap selects a tile (world.js shows its card), a sideways drag spins the shaft, scrolling flies
// forward. Picking is analytic (ray x cylinder, then exact quad tests), mirroring the vertex shader.
import { ATLAS16, HOME_CELLS, NAMED_CELLS } from './channels.js';

const TAU = Math.PI * 2;
const R = 2.3;          // tunnel radius
const NA = 20;          // tiles around
const PITCH = 0.72;     // ring spacing along the axis
const NR = 46;          // rings
const D = NR * PITCH;   // depth span; everything past about 26 is fogged out
const N = NA * NR;
const SIZE = 0.6;       // tile edge
const WAVE = 0.16;      // breathing depth
const SPEED = 0.5;      // drift, units per second
const START = 6.5;      // travel at time zero (the poster's pose)
const FLIGHT = 8;       // travel added by scrolling through the entrance

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
const outBack = (k) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
const inOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

const VERT = /* glsl */`
attribute vec4 aCells;
attribute vec3 aInfo;
uniform float uTravel, uTime, uRoll;
uniform float uHover, uSel, uSelK, uFlare, uFlareK;
varying vec2 vUv;
varying float vCell, vFog, vHi, vOpen, vAsp, vLight, vSel;
void main() {
  float ring = aInfo.x, slot = aInfo.y, seed = aInfo.z;
  float id = ring * ${NA}.0 + slot;
  float raw = ring * ${PITCH.toFixed(3)} - uTravel;
  float cyc = floor(raw / ${D.toFixed(4)});
  float d = raw - cyc * ${D.toFixed(4)};
  float c = mod(cyc, 4.0);
  vCell = c < 0.5 ? aCells.x : (c < 1.5 ? aCells.y : (c < 2.5 ? aCells.z : aCells.w));
  float ang = (slot + 0.5 * mod(ring, 2.0)) * 6.28318530718 / ${NA}.0 + uRoll;
  float w = 0.5 + 0.5 * sin(d * 0.42 - uTime * 0.9);
  float hov = 1.0 - step(0.5, abs(id - uHover));
  float sel = (1.0 - step(0.5, abs(id - uSel))) * uSelK;
  float fla = (1.0 - step(0.5, abs(id - uFlare))) * uFlareK;
  float r = ${R.toFixed(3)} - ${WAVE.toFixed(3)} * w * w - hov * 0.14 - sel * 0.36 - fla * 0.3;
  float ca = cos(ang), sa = sin(ang);
  vec3 N = vec3(-ca, -sa, 0.0);
  vec3 T = vec3(-sa, ca, 0.0);
  vec3 up = normalize(T * ca + vec3(0.0, 0.0, 0.9 * sa));
  vec3 right = cross(up, N);
  float s = ${SIZE.toFixed(3)} * (1.0 + hov * 0.1 + sel * 0.24 + fla * 0.14);
  float asp = 1.0 + fla * 0.85;
  vec3 p = vec3(ca * r, sa * r, -d) + right * (position.x * s * asp) + up * (position.y * s);
  vUv = uv;
  vAsp = asp;
  vOpen = fla;
  vSel = sel;
  vHi = max(hov, sel);
  vFog = (1.0 - smoothstep(6.5, 26.0, d)) * smoothstep(0.3, 1.4, d);
  vLight = (0.8 + 0.2 * fract(seed * 7.13)) * (0.9 + 0.1 * w);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */`
uniform sampler2D uMap;
uniform vec3 uBg, uAccent, uBody;
uniform float uDir, uDpr, uShade;
uniform vec2 uRes, uShadeX, uShadeY;
varying vec2 vUv;
varying float vCell, vFog, vHi, vOpen, vAsp, vLight, vSel;
float sdRR(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
vec3 cell(vec2 uv) {
  float t = floor(vCell + 0.5);
  vec2 c = vec2(mod(t, ${ATLAS16.cols}.0), floor(t / ${ATLAS16.cols}.0));
  vec2 st = clamp(uv, 0.0, 1.0) * (124.0 / 128.0) + (2.0 / 128.0);
  return texture2D(uMap, vec2((c.x + st.x) / ${ATLAS16.cols}.0, 1.0 - (c.y + 1.0 - st.y) / ${ATLAS16.rows}.0)).rgb;
}
void main() {
  vec2 p = vec2((vUv.x - 0.5) * vAsp, vUv.y - 0.5);
  float dOut = sdRR(p, vec2(vAsp * 0.5, 0.5), 0.17);
  float aa = max(fwidth(dOut), 1e-4);
  float alpha = 1.0 - smoothstep(-aa, aa, dOut);
  if (alpha < 0.01 || vFog < 0.004) discard;
  float bez = 0.05;
  // the avatar slides to the start edge when the tile opens into a little channel card
  vec2 ap = p - vec2(uDir * (0.5 - vAsp * 0.5), 0.0);
  float inAv = 1.0 - smoothstep(-aa, aa, sdRR(ap, vec2(0.5 - bez), 0.135));
  vec3 avatar = cell(ap / (1.0 - 2.0 * bez) + 0.5);
  vec3 col = uBody * (0.85 + 0.5 * smoothstep(-0.5, 0.5, p.y));
  if (vOpen > 0.01) {
    // name, subscribers and a red button (drawn left to right, mirrored for right-to-left)
    vec2 q = vec2(p.x * uDir, p.y);
    float x0 = -vAsp * 0.5 + 1.04;
    float span = max(vAsp - 1.16, 0.0);
    float k = smoothstep(0.55, 1.0, vOpen);
    float b1 = sdRR(q - vec2(x0 + span * 0.36, 0.17), vec2(span * 0.36, 0.045), 0.045);
    float b2 = sdRR(q - vec2(x0 + span * 0.24, 0.0), vec2(span * 0.24, 0.035), 0.035);
    float b3 = sdRR(q - vec2(x0 + span * 0.25, -0.2), vec2(span * 0.25, 0.07), 0.07);
    col = mix(col, vec3(0.92), (1.0 - smoothstep(-aa, aa, b1)) * k);
    col = mix(col, vec3(0.42), (1.0 - smoothstep(-aa, aa, b2)) * k);
    col = mix(col, uAccent, (1.0 - smoothstep(-aa, aa, b3)) * k);
  }
  col = mix(col, avatar, inAv);
  // a thin lit rim on the upper edge, a darker one below: the tile reads as a slab
  float rim = smoothstep(-0.05, -0.004, dOut);
  col += rim * 0.16 * smoothstep(-0.25, 0.5, p.y);
  col *= 1.0 - rim * 0.35 * (1.0 - smoothstep(-0.5, 0.1, p.y));
  col *= vLight * (1.0 + vHi * 0.22);
  col = mix(col, uAccent * 1.15, rim * clamp(vSel + vOpen * 0.6, 0.0, 1.0));
  // keep the corner where the copy sits quiet
  vec2 sp = gl_FragCoord.xy / uDpr;
  float quiet = smoothstep(uShadeY.x, uShadeY.y, uRes.y - sp.y) * smoothstep(0.0, 1.0, clamp((sp.x - uShadeX.x) * uShadeX.y, 0.0, 1.0));
  col *= 1.0 - 0.8 * quiet * uShade;
  col = mix(uBg, col, vFog);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`;

const HALO_FRAG = /* glsl */`
uniform float uK; uniform vec3 uColor; varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r2 = dot(p, p);
  float g = exp(-r2 * 3.2) * 0.5 + exp(-r2 * 14.0) * 0.3;
  gl_FragColor = vec4(uColor * g * uK, 1.0);
  #include <colorspace_fragment>
}`;

export async function tunnelStage(ctx) {
  const { THREE } = ctx;
  // Set by the entrance's DOM builder (world.js): told when the selected tile moves.
  const shared = ctx.el.__bz || {};
  const rtl = document.documentElement.dir === 'rtl';
  const map = await ctx.loadTexture(new URL(`./media/tunnel-${ctx.isMobile ? 'm' : '2k'}.webp`, import.meta.url).href, { anisotropy: ctx.isMobile ? 4 : 8 });
  if (ctx.renderer.initTexture) ctx.renderer.initTexture(map);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(74, 1, 0.05, 80);

  // ---- instances ------------------------------------------------------------------------------------------
  const info = new Float32Array(N * 3), cells = new Float32Array(N * 4);
  const rnd = rng(1405);
  const pickCell = () => (rnd() < 0.3 ? NAMED_CELLS[(rnd() * NAMED_CELLS.length) | 0] : HOME_CELLS[(rnd() * HOME_CELLS.length) | 0]);
  for (let ring = 0; ring < NR; ring++) for (let slot = 0; slot < NA; slot++) {
    const i = ring * NA + slot;
    info.set([ring, slot, rnd()], i * 3);
    for (let k = 0; k < 4; k++) {
      let c = pickCell();
      if (slot > 0 && c === cells[(i - 1) * 4 + k]) c = pickCell();   // not the same face twice in a row
      cells[i * 4 + k] = c;
    }
  }
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('uv', quad.getAttribute('uv'));
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 3));
  geo.setAttribute('aCells', new THREE.InstancedBufferAttribute(cells, 4));
  geo.instanceCount = N;

  const accent = new THREE.Color('#FF3B3B');
  const U = {
    uMap: { value: map }, uTravel: { value: START }, uTime: { value: 0 }, uRoll: { value: 0.18 },
    uHover: { value: -1 }, uSel: { value: -1 }, uSelK: { value: 0 }, uFlare: { value: -1 }, uFlareK: { value: 0 },
    uBg: { value: new THREE.Color('#09090B') }, uAccent: { value: accent }, uBody: { value: new THREE.Color('#17171A') },
    uDir: { value: rtl ? -1 : 1 }, uDpr: { value: 1 }, uShade: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) },
    uShadeX: { value: new THREE.Vector2(-1, 1000) }, uShadeY: { value: new THREE.Vector2(9000, 9001) },
  };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true }));
  mesh.frustumCulled = false;
  scene.add(mesh);

  // two soft red glows: behind the tile that opened by itself, and behind the one the visitor picked
  const halos = [0, 1].map(() => {
    const h = new THREE.Mesh(quad, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { uK: { value: 0 }, uColor: { value: accent } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: HALO_FRAG,
    }));
    h.frustumCulled = false; h.renderOrder = 5; h.visible = false;
    scene.add(h);
    return h;
  });

  // ---- state ----------------------------------------------------------------------------------------------
  let time = 0, drift = 0, speed = 0, roll = 0.18, rollVel = 0, dragVel = 0, progress = 0;
  let intro = ctx.reduced ? 1 : 0, dive = 0, px = 0, py = 0, sway = 0;
  let selId = -1, selK = 0, selTarget = 0, hoverId = -1;
  const flare = { id: -1, t: 0, next: 2.4 };
  const W = { w: 1, h: 1, portrait: true };

  // CPU mirror of the vertex shader.
  const travelNow = () => START + drift + dive + progress * FLIGHT;
  const travelW = () => ((travelNow() % (4 * D)) + 4 * D) % (4 * D);
  const tmp = { center: new THREE.Vector3(), N: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3() };
  function pose(id, out = tmp) {
    const ring = (id / NA) | 0, slot = id % NA;
    const raw = ring * PITCH - travelW();
    const cyc = Math.floor(raw / D);
    const d = raw - cyc * D;
    const c = ((cyc % 4) + 4) % 4;
    const ang = (slot + 0.5 * (ring & 1)) * TAU / NA + roll;
    const w = 0.5 + 0.5 * Math.sin(d * 0.42 - time * 0.9);
    const sel = id === selId ? selK : 0, fla = id === flare.id ? flareK() : 0, hov = id === hoverId ? 1 : 0;
    const r = R - WAVE * w * w - hov * 0.14 - sel * 0.36 - fla * 0.3;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    out.d = d;
    out.s = SIZE * (1 + hov * 0.1 + sel * 0.24 + fla * 0.14);
    out.cell = cells[id * 4 + c];
    out.center.set(ca * r, sa * r, -d);
    out.N.set(-ca, -sa, 0);
    out.up.set(-sa * ca, ca * ca, 0.9 * sa).normalize();
    out.right.crossVectors(out.up, out.N);
    return out;
  }

  // ---- framing: the vanishing point sits up and away from the copy, and centres as the copy leaves ----------
  function frameCamera() {
    const k = smooth(0.35, 0.95, progress);
    const vx = W.portrait ? 0.5 : lerp(rtl ? 0.37 : 0.63, 0.5, k);
    const vy = W.portrait ? lerp(0.33, 0.46, k) : lerp(0.42, 0.5, k);
    camera.fov = W.portrait ? 74 : 56;
    camera.aspect = W.w / W.h;
    camera.setViewOffset(W.w, W.h, (0.5 - vx) * W.w, (0.5 - vy) * W.h, W.w, W.h);
  }
  const look = new THREE.Vector3();
  function placeCamera() {
    camera.position.set(Math.sin(sway * 0.21) * 0.16 + px * 0.34, Math.sin(sway * 0.17) * 0.12 - py * 0.24, 0);
    look.set(camera.position.x * 0.35 + px * 0.5, camera.position.y * 0.35 - py * 0.32, -10);
    camera.lookAt(look);
    camera.rotation.z += Math.sin(sway * 0.13) * 0.012 + px * 0.02;
    camera.updateMatrixWorld();
  }

  // ---- projection and picking, in stage pixels --------------------------------------------------------------
  const proj = new THREE.Vector3(), corner = new THREE.Vector3();
  function toStage(v) {
    proj.copy(v).project(camera);
    if (proj.z > 1 || proj.z < -1) return null;
    return { x: (proj.x * 0.5 + 0.5) * W.w, y: (-proj.y * 0.5 + 0.5) * W.h };
  }
  const CORNERS = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  function quadOf(id) {
    pose(id);
    const out = [];
    for (const [cx, cy] of CORNERS) {
      corner.copy(tmp.center).addScaledVector(tmp.right, cx * tmp.s).addScaledVector(tmp.up, cy * tmp.s);
      const q = toStage(corner);
      if (!q) return null;
      out.push(q);
    }
    return out;
  }
  function inQuad(x, y, q) {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4];
      const cr = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
      if (Math.abs(cr) < 1e-9) continue;
      const s = Math.sign(cr);
      if (!sign) sign = s; else if (s !== sign) return false;
    }
    return true;
  }
  const origin = new THREE.Vector3(), dir = new THREE.Vector3();
  function pickAt(x, y) {
    origin.setFromMatrixPosition(camera.matrixWorld);
    dir.set((x / W.w) * 2 - 1, -(y / W.h) * 2 + 1, 0.5).unproject(camera).sub(origin).normalize();
    const Re = R - WAVE * 0.4;
    const A = dir.x * dir.x + dir.y * dir.y, B = 2 * (origin.x * dir.x + origin.y * dir.y), C = origin.x * origin.x + origin.y * origin.y - Re * Re;
    const disc = B * B - 4 * A * C;
    if (A < 1e-6 || disc < 0) return -1;
    const t = (-B + Math.sqrt(disc)) / (2 * A);
    if (t <= 0) return -1;
    const d = -(origin.z + dir.z * t);
    if (d < 1.2 || d > 22) return -1;
    const ring0 = Math.round((d + travelW()) / PITCH);
    const ang = Math.atan2(origin.y + dir.y * t, origin.x + dir.x * t);
    let best = -1, bd = 1e9;
    for (let dr = -1; dr <= 1; dr++) {
      const ring = (((ring0 + dr) % NR) + NR) % NR;
      const slot0 = Math.round((ang - roll - 0.5 * (ring & 1) * TAU / NA) / (TAU / NA));
      for (let ds = -1; ds <= 1; ds++) {
        const id = ring * NA + ((((slot0 + ds) % NA) + NA) % NA);
        const q = quadOf(id);
        if (q && inQuad(x, y, q) && tmp.d < bd) { bd = tmp.d; best = id; }
      }
    }
    return best;
  }
  function tileRect(id) {
    const q = quadOf(id);
    if (!q) return null;
    const xs = q.map((v) => v.x), ys = q.map((v) => v.y);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    return { left, right, top, bottom, cx: (left + right) / 2, cy: (top + bottom) / 2 };
  }

  // ---- now and then a tile opens into a tiny channel card ----------------------------------------------------
  function flareK() {
    const t = flare.t;
    if (flare.id < 0) return 0;
    if (t < 0.5) return outBack(t / 0.5);
    if (t < 2) return 1;
    return 1 - inOut(clamp((t - 2) / 0.5));
  }
  function visibleTile(test, tries = 60) {
    for (let n = 0; n < tries; n++) {
      const id = (Math.random() * N) | 0;
      if (id === selId) continue;
      pose(id);
      if (tmp.d < 4.5 || tmp.d > 11 || !test(tmp.cell)) continue;
      const p = toStage(tmp.center);
      if (!p) continue;
      const fx = p.x / W.w, fy = p.y / W.h;
      if (fx > 0.12 && fx < 0.88 && fy > 0.14 && fy < (W.portrait ? 0.5 : 0.6)) return id;
    }
    return -1;
  }
  function stepFlare(dt) {
    if (flare.id >= 0) {
      flare.t += dt;
      if (flare.t > 2.5) { flare.id = -1; flare.t = 0; flare.next = 2.2 + Math.random() * 2.6; }
    } else if (selId < 0) {
      flare.next -= dt;
      if (flare.next <= 0) { flare.id = visibleTile(() => true); flare.t = 0; if (flare.id < 0) flare.next = 1; }
    }
    U.uFlare.value = flare.id;
    U.uFlareK.value = flareK();
  }

  const basis = new THREE.Matrix4();
  function placeHalo(h, id, k, asp = 1) {
    h.visible = id >= 0 && k > 0.01;
    if (!h.visible) return;
    pose(id);
    h.position.copy(tmp.center).addScaledVector(tmp.N, 0.25);
    basis.makeBasis(tmp.right, tmp.up, tmp.N);
    h.quaternion.setFromRotationMatrix(basis);
    h.scale.set(tmp.s * 3 * asp, tmp.s * 3, 1);
    h.material.uniforms.uK.value = k;
  }

  function apply() {
    U.uTravel.value = travelW();
    U.uTime.value = time;
    U.uRoll.value = roll;
    U.uHover.value = hoverId;
    U.uSel.value = selId;
    U.uSelK.value = selK;
  }

  return {
    scene, camera,
    resize(w, h, dpr) {
      W.w = w; W.h = h; W.portrait = w / h < 0.9;
      // measured once per size: where the copy begins
      const copy = ctx.el.parentNode.querySelector('.w-entrance__copy');
      const top = copy ? copy.getBoundingClientRect().top - ctx.el.getBoundingClientRect().top : h * 0.6;
      U.uDpr.value = dpr; U.uRes.value.set(w, h);
      U.uShadeY.value.set(top - 120, top + 10);
      if (W.portrait) U.uShadeX.value.set(-1, 1000);
      else U.uShadeX.value.set(rtl ? w * 0.45 : w * 0.55, (rtl ? 1 : -1) / (w * 0.2));
      frameCamera(); placeCamera(); apply();
    },
    setProgress(p) { progress = p; U.uShade.value = 1 - smooth(0.4, 0.85, p); frameCamera(); },
    pickAt,
    tileRect,
    cellOf: (id) => pose(id).cell,
    /** A named channel near the middle of the view, for the keyboard and the hint button. */
    randomNamed: () => visibleTile((c) => NAMED_CELLS.includes(c), 400),
    hover(x, y) {
      const id = x === null ? -1 : pickAt(x, y);
      if (id !== hoverId) { hoverId = id; ctx.invalidate(); }
      return id;
    },
    spin(v) { dragVel = clamp(dragVel + v, -2.6, 2.6); },
    select(id) {
      if (id >= 0) { selId = id; selTarget = 1; if (ctx.reduced) selK = 1; flare.id = -1; flare.t = 0; U.uFlare.value = -1; U.uFlareK.value = 0; }
      else { selTarget = 0; if (ctx.reduced) { selK = 0; selId = -1; } }
      apply();
      ctx.invalidate();
    },
    update(dt) {
      if (ctx.reduced) { apply(); return false; }
      dt = Math.min(dt, 0.05);
      time += dt;
      // a short dive as the page opens; it starts from rest, so the first live frame matches the poster
      if (intro < 1) intro = Math.min(1, intro + dt / 2.2);
      dive = inOut(intro) * 5;
      // drift pauses while a channel card is open
      speed = damp(speed, selTarget > 0 ? 0 : SPEED, 2.2, dt);
      drift += speed * dt;
      rollVel = damp(rollVel, 0.018, 1.2, dt);
      roll += (rollVel + dragVel) * dt;
      dragVel = damp(dragVel, 0, 2.4, dt);
      const fine = !ctx.isMobile && ctx.pointer.inside;
      px = damp(px, fine ? ctx.pointer.x : 0, 2.6, dt);
      py = damp(py, fine ? -ctx.pointer.y : 0, 2.6, dt);
      sway += dt;
      placeCamera();
      selK = damp(selK, selTarget, 9, dt);
      if (selTarget === 0 && selK < 0.01) { selK = 0; selId = -1; }
      stepFlare(dt);
      apply();
      placeHalo(halos[0], flare.id, U.uFlareK.value * 0.8, 1 + U.uFlareK.value * 0.85);
      placeHalo(halos[1], selId, selK);
      if (selTarget > 0 && shared.onSelectMove) shared.onSelectMove(selId);
      return true;
    },
    dispose() { map.dispose(); },
  };
}
