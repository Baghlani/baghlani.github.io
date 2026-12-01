// Phonax: an online store for phone accessories (wholesale and retail), live since 2018.
// Entrance: a glossy phone showing the app, with the store's own 3D accessory renders floating in depth
// around it; scrolling pulls every accessory into the phone. Every accessory on this page is a cut-out of
// those renders: nothing is modelled in code or generated. Shift: scattered prices, percents and coupons
// snap into one receipt. Theatre: the Flutter app recreated in HTML with a working cart; in the cart step
// a discount code runs through the engine's nine checks one by one with the scroll, and the total lands.
import { defineWorld } from '../../js/kit.js';
import strings from '../../strings/phonax.js';

const url = (p) => new URL(p, import.meta.url).href;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// =====================================================================================================
// 1. Entrance stage
// =====================================================================================================

// Cut-outs from the store's four product renders (power bank, USB stick, wall charger without its cable, USB
// plug, microSD card, the watch + earbuds + power bank set) packed into one atlas. `rect` is in pixels of the
// 2048-wide file; `soft` is the object's cell in the blurred-silhouette atlas and `fit` its size inside that cell.
const ATLAS = {
  w: 2048, h: 1696, soft: [576, 384],
  items: {
    powerbank: { rect: [28, 28, 450, 909], soft: [0, 0, 192], fit: [55, 112] },
    stick: { rect: [506, 28, 274, 903], soft: [192, 0, 192], fit: [34, 112] },
    charger: { rect: [808, 28, 545, 633], soft: [384, 0, 192], fit: [96, 112] },
    plug: { rect: [1381, 28, 268, 564], soft: [0, 192, 192], fit: [53, 112] },
    sd: { rect: [1677, 28, 237, 398], soft: [192, 192, 192], fit: [67, 112] },
    digital: { rect: [28, 965, 724, 680], soft: [384, 192, 192], fit: [112, 105] },
  },
};
const SOFT_K = 192 / 112; // a soft-silhouette cell is this many times the object's longest side

// Anchors [x, y, z, size] around the phone for portrait (p) and landscape (l); roll; scroll window; swirl.
const ACC = [
  { n: 'charger', p: [-0.55, 0.5, 0.46, 0.5], l: [-0.84, 0.5, 0.5, 0.64], r: -0.2, w: [0.08, 0.52], sw: 1.9 },
  { n: 'stick', p: [-0.6, -0.28, -0.42, 0.5], l: [-1.0, -0.2, -0.45, 0.6], r: -0.48, w: [0.14, 0.58], sw: -1.6 },
  { n: 'digital', p: [0.5, -0.45, 0.62, 0.6], l: [0.9, -0.14, 0.64, 0.74], r: 0.12, w: [0.22, 0.66], sw: 1.5 },
  { n: 'powerbank', p: [0.58, 0.56, -0.56, 0.54], l: [0.88, 0.7, -0.6, 0.62], r: 0.3, w: [0.3, 0.74], sw: -1.8 },
  { n: 'plug', p: [0.67, 0.08, 0.2, 0.26], l: [-0.5, 0.94, -0.3, 0.28], r: -0.36, w: [0.36, 0.8], sw: 2.1 },
  { n: 'sd', p: [-0.69, 0.1, 0.7, 0.15], l: [-1.38, 0.08, 0.3, 0.19], r: 0.42, w: [0.42, 0.84], sw: -2.0 },
];

const BILLBOARD_VERT = /* glsl */ `
attribute vec2 uvS;
uniform vec2 uHalf;
varying vec2 vUv; varying vec2 vUvS; varying vec2 vL;
void main() {
  vUv = uv; vUvS = uvS; vL = position.xy / uHalf;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// A flat render made to answer the scene's light: a gloss band that slides as the card tilts, and a rim
// light / shade taken from the gradient of the object's blurred silhouette.
const BILLBOARD_FRAG = /* glsl */ `
uniform sampler2D uMap; uniform sampler2D uSoft;
uniform float uAlpha; uniform float uSweep; uniform float uGloss; uniform float uFog;
uniform vec2 uLight; uniform vec3 uFogCol;
varying vec2 vUv; varying vec2 vUvS; varying vec2 vL;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float a = t.a * uAlpha;
  if (a < 0.004) discard;
  vec3 col = t.rgb;
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float d = dot(vL, vec2(0.62, 0.48)) - uSweep;
  col += exp(-d * d * 9.0) * uGloss * (0.25 + 0.75 * lum);
  float s = texture2D(uSoft, vUvS).r;
  vec2 e = vec2(0.012, 0.0);
  vec2 n = vec2(texture2D(uSoft, vUvS - e.xy).r - texture2D(uSoft, vUvS + e.xy).r,
                texture2D(uSoft, vUvS - e.yx).r - texture2D(uSoft, vUvS + e.yx).r);
  float edge = 1.0 - smoothstep(0.5, 0.97, s);
  float facing = dot(n / (length(n) + 0.0001), uLight);
  col += vec3(1.0, 0.94, 1.0) * max(facing, 0.0) * edge * 0.28;
  col *= 1.0 - max(-facing, 0.0) * edge * 0.22;
  col = mix(col, uFogCol, uFog);
  gl_FragColor = vec4(col, a);
}`;
const SHADOW_VERT = /* glsl */ `
varying vec2 vUv; varying vec2 vP;
void main() { vUv = uv; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SHADOW_FRAG = /* glsl */ `
uniform sampler2D uSoft; uniform float uAlpha; uniform vec3 uCol;
varying vec2 vUv;
void main() { gl_FragColor = vec4(uCol, texture2D(uSoft, vUv).r * uAlpha); }`;
const BOXSHADOW_FRAG = /* glsl */ `
uniform vec2 uHalf; uniform float uR; uniform float uBlur; uniform float uAlpha; uniform vec3 uCol;
varying vec2 vP;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  float d = box(vP, uHalf, uR);
  float a = 1.0 - smoothstep(-uBlur, uBlur, d);
  gl_FragColor = vec4(uCol, a * a * uAlpha);
}`;
const BACKDROP_FRAG = /* glsl */ `
uniform float uTime; uniform float uAspect; uniform vec2 uC;
varying vec2 vUv;
void main() {
  vec3 ground = vec3(0.949, 0.918, 0.984);
  vec3 lilac = vec3(0.906, 0.812, 0.992);
  vec3 aqua = vec3(0.757, 0.922, 0.984);
  float side = smoothstep(0.0, 1.0, vUv.x + (vUv.y - 0.5) * 0.35 + sin(uTime * 0.07) * 0.06);
  vec3 col = mix(ground, mix(lilac, aqua, side), smoothstep(0.2, 0.98, vUv.y));
  vec2 a = vec2(uAspect, 1.0);
  vec2 d1 = (vUv - uC - vec2(-0.3 / uAspect + sin(uTime * 0.11) * 0.03, 0.17)) * a;
  col = mix(col, vec3(0.953, 0.72, 0.988), exp(-dot(d1, d1) * 6.5) * 0.4);
  vec2 d2 = (vUv - uC - vec2(0.32 / uAspect, -0.12 + cos(uTime * 0.09) * 0.03)) * a;
  col = mix(col, vec3(0.6, 0.875, 0.992), exp(-dot(d2, d2) * 6.0) * 0.38);
  vec2 d0 = (vUv - uC) * a;
  col = mix(col, vec3(1.0, 0.985, 1.0), exp(-dot(d0, d0) * 5.0) * 0.6);
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;
const GLOSS_FRAG = /* glsl */ `
uniform float uOff; uniform float uGlow;
varying vec2 vUv;
void main() {
  float d = (vUv.x * 0.72 + vUv.y * 0.55) - uOff;
  float streak = exp(-d * d * 26.0) * 0.085 + exp(-(d - 0.36) * (d - 0.36) * 160.0) * 0.045;
  vec2 c = vUv - 0.5;
  gl_FragColor = vec4(vec3(1.0, 0.97, 1.0) * (streak + exp(-dot(c, c) * 4.0) * uGlow), 1.0);
}`;

async function entranceStage(ctx) {
  const { THREE } = ctx;
  const html = document.documentElement;
  const rtl = html.dir === 'rtl';
  const lang = ['en', 'ru', 'fa'].includes(html.lang) ? html.lang : 'en';
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 30);

  const [atlas, soft, shot, envTex] = await Promise.all([
    ctx.loadTexture(url(`./media/acc-atlas-${ctx.isMobile ? 1024 : 2048}.webp`), { srgb: false, anisotropy: 4 }),
    ctx.loadTexture(url('./media/acc-soft.webp'), { srgb: false, anisotropy: 1 }),
    ctx.loadTexture(url(`./media/home-${lang}.webp`), { anisotropy: 8 }),
    ctx.env(),
  ]);
  scene.environment = envTex;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe6d4ff, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-2.2, 3.4, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xf0abfc, 1.4); rim.position.set(3.5, 1.2, -1.5); scene.add(rim);
  const fill = new THREE.DirectionalLight(0x67e8f9, 0.9); fill.position.set(-3, -2, 2.5); scene.add(fill);

  // ---- Backdrop: lilac -> aqua atmosphere that melts into the world's ground at the bottom ----------
  const bgU = { uTime: { value: 0 }, uAspect: { value: 1 }, uC: { value: new THREE.Vector2(0.5, 0.6) } };
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: bgU, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: BACKDROP_FRAG,
  }));
  bg.frustumCulled = false; bg.renderOrder = -100;
  scene.add(bg);

  // ---- The phone: a procedurally built glossy body with the app's home screen ------------------------
  const W = 0.776, H = 1.6, D = 0.088, R = 0.118;
  const rr = (w, h, r) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  };
  const phone = new THREE.Group();
  const bs = 0.018, bt = 0.03;
  const bodyG = new THREE.ExtrudeGeometry(rr(W - 2 * bs, H - 2 * bs, R - bs), { depth: D - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: 5, curveSegments: 12, steps: 1 });
  bodyG.translate(0, 0, -(D - 2 * bt) / 2);
  {
    const pos = bodyG.attributes.position, cols = new Float32Array(pos.count * 3);
    const top = new THREE.Color('#d9c2ff'), mid = new THREE.Color('#b9b4ff'), bot = new THREE.Color('#8fdcff'), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const k = clamp((pos.getY(i) + H / 2) / H + pos.getX(i) * 0.18);
      if (k > 0.5) c.lerpColors(mid, top, (k - 0.5) * 2); else c.lerpColors(bot, mid, k * 2);
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    bodyG.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  phone.add(new THREE.Mesh(bodyG, new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.16, envMapIntensity: 1.15 })));
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(rr(W - 0.014, H - 0.014, R - 0.007), 12), new THREE.MeshStandardMaterial({ color: 0x0b0613, roughness: 0.18, metalness: 0.1, envMapIntensity: 0.55 }));
  glass.position.z = D / 2 + 0.0008;
  phone.add(glass);
  const SW = W - 0.07, SH = H - 0.07;
  const screenG = new THREE.ShapeGeometry(rr(SW, SH, R - 0.035), 12);
  {
    const pos = screenG.attributes.position, uv = screenG.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / SW + 0.5, pos.getY(i) / SH + 0.5);
  }
  const screen = new THREE.Mesh(screenG, new THREE.MeshBasicMaterial({ map: shot, toneMapped: false }));
  screen.position.z = D / 2 + 0.0016;
  phone.add(screen);
  const glossU = { uOff: { value: 0.4 }, uGlow: { value: 0 } };
  const gloss = new THREE.Mesh(screenG, new THREE.ShaderMaterial({
    uniforms: glossU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: GLOSS_FRAG,
  }));
  gloss.position.z = D / 2 + 0.0024;
  phone.add(gloss);
  const island = new THREE.Mesh(new THREE.ShapeGeometry(rr(0.21, 0.056, 0.028), 8), new THREE.MeshBasicMaterial({ color: 0x08040c, toneMapped: false }));
  island.position.set(0, H / 2 - 0.068, D / 2 + 0.003);
  phone.add(island);
  scene.add(phone);

  // ---- Soft shadows on a studio wall behind the scene (no shadow maps) -------------------------------
  const WALL = -1.25, LX = 0.2, LY = -0.36;
  const SHADE = new THREE.Color(0.38, 0.15, 0.62);
  const softShadow = (extra, alpha = 0) => new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: alpha }, uCol: { value: SHADE }, ...extra },
    transparent: true, depthWrite: false, vertexShader: SHADOW_VERT, fragmentShader: extra.uSoft ? SHADOW_FRAG : BOXSHADOW_FRAG,
  });
  const phoneShadow = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.2, H * 1.7), softShadow({ uHalf: { value: new THREE.Vector2(W * 0.56, H * 0.53) }, uR: { value: 0.2 }, uBlur: { value: 0.2 } }, 0.3));
  phoneShadow.position.set(-LX * WALL, -LY * WALL, WALL);
  scene.add(phoneShadow);

  // ---- Accessories: the store's 3D renders as lit billboards at different depths ---------------------
  const FOG = new THREE.Color(0.925, 0.868, 0.985);
  const items = ACC.map((a, i) => {
    const it = ATLAS.items[a.n], [rx, ry, rw, rh] = it.rect, m = Math.max(rw, rh);
    const g = new THREE.PlaneGeometry(rw / m, rh / m);
    const u0 = rx / ATLAS.w, u1 = (rx + rw) / ATLAS.w, v1 = 1 - ry / ATLAS.h, v0 = 1 - (ry + rh) / ATLAS.h;
    g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2));
    const [cx, cy, cs] = it.soft, [fw, fh] = it.fit, [sw, sh] = ATLAS.soft;
    const l = cx + (cs - fw) / 2, tp = cy + (cs - fh) / 2;
    g.setAttribute('uvS', new THREE.Float32BufferAttribute([l / sw, 1 - tp / sh, (l + fw) / sw, 1 - tp / sh, l / sw, 1 - (tp + fh) / sh, (l + fw) / sw, 1 - (tp + fh) / sh], 2));
    const u = {
      uMap: { value: atlas }, uSoft: { value: soft }, uHalf: { value: new THREE.Vector2(rw / m / 2, rh / m / 2) },
      uAlpha: { value: 0 }, uSweep: { value: 2 }, uGloss: { value: 0.2 }, uFog: { value: 0 }, uFogCol: { value: FOG }, uLight: { value: new THREE.Vector2(-0.6, 0.8) },
    };
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: BILLBOARD_VERT, fragmentShader: BILLBOARD_FRAG }));
    scene.add(mesh);
    const sg = new THREE.PlaneGeometry(SOFT_K, SOFT_K);
    sg.setAttribute('uv', new THREE.Float32BufferAttribute([cx / sw, 1 - cy / sh, (cx + cs) / sw, 1 - cy / sh, cx / sw, 1 - (cy + cs) / sh, (cx + cs) / sw, 1 - (cy + cs) / sh], 2));
    const sm = softShadow({ uSoft: { value: soft } });
    const shadow = new THREE.Mesh(sg, sm);
    scene.add(shadow);
    return { ...a, mesh, u, shadow, su: sm.uniforms, ph: i * 1.7 + 0.4, f1: 0.42 + (i % 3) * 0.09, f2: 0.33 + (i % 4) * 0.07 };
  });

  // ---- Motion ------------------------------------------------------------------------------------------
  // The clock starts at zero on the first frame, and the still poster is this same scene at zero, so the
  // hand-off from poster to live picture is seamless. Reduced motion keeps the clock at zero.
  let p = 0, portrait = false, vw = 1, vh = 1, fw = 1, fh = 1, rise = 0, dist = 5.2, mirror = 1, t0 = -1, ptx = 0, pty = 0;
  const usePointer = !ctx.isMobile;
  const tmp = { x: 0, y: 0, z: 0, s: 1, a: 1, q: 0 };
  const pulse = { v: 0 };

  // Where an object is for the current scroll progress: drifting at its anchor, then swirled into the screen.
  function place(a, anchor, tm) {
    const q = smooth(a.w[0], a.w[1], p);
    let x = anchor[0] * mirror + Math.sin(tm * a.f1 + a.ph) * 0.035, y = anchor[1] + Math.cos(tm * a.f2 + a.ph * 1.7) * 0.045, z = anchor[2];
    let s = anchor[3], al = 1;
    if (q > 0) {
      const ang = Math.atan2(y, x) + a.sw * easeInOut(q), rad = Math.hypot(x, y) * (1 - smooth(0.28, 1, q));
      x = Math.cos(ang) * rad; y = Math.sin(ang) * rad;
      z = q < 0.5 ? lerp(z, 0.55, smooth(0, 0.5, q)) : lerp(0.55, 0.1, smooth(0.5, 1, q));
      s *= 1 - 0.88 * smooth(0.45, 1, q);
      al = 1 - smooth(0.9, 1, q);
      const g = (q - 0.95) / 0.035;
      pulse.v += Math.exp(-g * g); // the screen answers when something arrives
    }
    tmp.x = x; tmp.y = y; tmp.z = z; tmp.s = s; tmp.a = al; tmp.q = q;
    return tmp;
  }

  // The copy block under the scene: its height is read on resize (never per frame) to keep the scene clear of it.
  const copyEl = ctx.el && ctx.el.parentElement ? ctx.el.parentElement.querySelector('.w-entrance__copy') : null;
  const stage = {
    scene, camera,
    resize(w, h) {
      vw = w; vh = h;
      portrait = h > w * 1.05;
      mirror = !portrait && rtl ? -1 : 1; // landscape RTL: the copy is on the other side, so the scene flips
      // Frame the scene like the poster (background-size: cover) near the poster's own aspect, so the
      // live picture lands exactly on the still; further away the composition wins over the match.
      const a0 = portrait ? 390 / 844 : 1.6;
      let zoom = clamp(w / h / a0, 1, portrait ? 1.08 : 1.06);
      fh = h * zoom; fw = fh * a0;
      rise = (portrait ? 0.165 : 0.105) * fh;
      // Short phones or a long lede (Persian and Russian set more lines): the copy below needs about 300 px
      // or its own height, so the scene shrinks and sits just under the bar.
      const copyH = portrait && copyEl ? copyEl.offsetHeight : 0;
      const fit = portrait ? clamp(Math.min(h - 364, h - copyH - 94) / (0.468 * h), 0.72, 1) : 1;
      if (fit < 1) { zoom = fit; rise = h / 2 - 64 - 0.234 * fit * h; }
      camera.aspect = w / h;
      camera.fov = (Math.atan(Math.tan(((portrait ? 17 : 14) * Math.PI) / 180) / zoom) * 360) / Math.PI;
      dist = portrait ? 5.7 : 5.25;
      bgU.uAspect.value = w / h;
      camera.updateProjectionMatrix();
    },
    setProgress(v) { p = v; },
    update(dt, time) {
      if (t0 < 0) t0 = time;
      const tm = ctx.reduced ? 0 : time - t0;
      const k = 1 - Math.exp(-3.5 * dt);
      ptx += ((usePointer && ctx.pointer.inside ? ctx.pointer.x : 0) - ptx) * k;
      pty += ((usePointer && ctx.pointer.inside ? ctx.pointer.y : 0) - pty) * k;

      // Composition: the copy sits bottom-start, so the phone sits high (portrait) or on the end side
      // (landscape); a lens shift keeps it undistorted. Scrolling brings it to the centre.
      const c = smooth(0.66, 1, p), front = smooth(0.12, 0.62, p);
      const ox = (portrait ? 0 : (rtl ? 0.19 : -0.19) * (1 - c)) * fw, oy = lerp(rise, 0.015 * fh, c);
      camera.setViewOffset(vw, vh, ox, oy, vw, vh);
      bgU.uC.value.set(0.5 - ox / vw, 0.5 + oy / vh);
      bgU.uTime.value = tm;
      const calm = 1 - 0.7 * c;
      camera.position.set((ptx * 0.42 + Math.sin(tm * 0.31) * 0.1) * calm, (pty * 0.26 + Math.sin(tm * 0.23) * 0.07) * calm, dist);
      camera.lookAt(0, 0, 0);

      pulse.v = 0;
      const lightA = 2.2 + Math.sin(tm * 0.21) * 0.5 - ptx * 0.7, lx = Math.cos(lightA), ly = Math.sin(lightA);
      for (const a of items) {
        const o = place(a, portrait ? a.p : a.l, tm);
        const m = a.mesh;
        m.visible = a.shadow.visible = o.a > 0.004;
        if (!m.visible) continue;
        m.position.set(o.x, o.y, o.z);
        m.quaternion.copy(camera.quaternion);
        m.rotateZ(a.r * mirror * (1 - o.q) + o.q * a.sw * 0.9 + Math.sin(tm * a.f1 * 0.8 + a.ph) * 0.05);
        const ty = Math.sin(tm * 0.4 + a.ph) * 0.16 + ptx * 0.22;
        m.rotateY(ty); m.rotateX(Math.cos(tm * 0.33 + a.ph) * 0.09 - pty * 0.12);
        m.scale.setScalar(o.s);
        a.u.uAlpha.value = o.a;
        a.u.uSweep.value = Math.sin(tm * 0.45 + a.ph * 2) * 1.7 + ty * 3;
        a.u.uFog.value = clamp(-o.z * 0.34, 0, 0.24);
        a.u.uLight.value.set(lx, ly);
        const dz = o.z - WALL;
        a.shadow.position.set(o.x + LX * dz, o.y + LY * dz, WALL + 0.002);
        a.shadow.scale.setScalar(o.s * (1 + dz * 0.07));
        a.shadow.rotation.z = a.r * mirror * (1 - o.q);
        a.su.uAlpha.value = 0.44 * o.a * Math.exp(-dz * 1.05);
      }

      const pv = Math.min(1.2, pulse.v);
      phone.rotation.set(0.06 + Math.sin(tm * 0.5) * 0.02 - pty * 0.07, (portrait ? -0.26 : rtl ? 0.32 : -0.32) * (1 - front) + Math.sin(tm * 0.37) * 0.05 * calm + ptx * 0.12, 0.045 * (1 - front));
      phone.position.y = Math.sin(tm * 0.8) * 0.014;
      phone.scale.setScalar((1 + (portrait ? 0.1 : 0.2) * c) * (1 + 0.022 * pv));
      glossU.uOff.value = 0.98 + phone.rotation.y * 1.5 + Math.sin(tm * 0.3) * 0.1;
      glossU.uGlow.value = pv * 0.16 * (1 - smooth(0.9, 1, p));
      return true;
    },
    dispose() { atlas.dispose(); soft.dispose(); shot.dispose(); },
  };
  // Web fonts change how the lede wraps: fit the scene again once they are in.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (vw > 1) { stage.resize(vw, vh); if (ctx.invalidate) ctx.invalidate(); } });
  return stage;
}

// The entrance shade (a kit element) is lifted as the copy leaves, so the finale shows the whole scene.
function entranceBuild(pin) {
  const shade = pin.querySelector('.w-entrance__shade');
  return { setProgress(v) { if (shade) shade.style.opacity = (1 - smooth(0.42, 0.88, v)).toFixed(3); } };
}

// =====================================================================================================
// 2. Shift: scattered prices, percents and coupons -> one receipt where the lines add up
// =====================================================================================================
function shiftVisual(el, api) {
  const { t, num } = api;
  const dir = api.rtl ? -1 : 1;
  const neg = (n) => `−${num(n)}`;
  const pct = (n) => num(n / 100, { style: 'percent', maximumFractionDigits: 0 });
  const img = (f) => `<img src="${api.media(`media/${f}`)}" alt="" width="360" height="360" loading="lazy" decoding="async">`;
  const Y = { p: [86, 132, 178], partner: 232, campaign: 262, code: 292, ship: 322, total: 372 };
  const row = (y, inner, cls = '') => `<div class="px-r ${cls}" style="top:calc(${y} * var(--su))">${inner}</div>`;
  const root = api.el(`<div class="px-shift" aria-hidden="true"><div class="px-shift__field">
    <div class="px-receipt">
      <div class="px-receipt__shadow"></div>
      <div class="px-receipt__paper">
        ${row(31, `<b>${t('sv.head')}</b><span>${t('sv.acct')}</span>`, 'px-r--head')}
        <div class="px-rule" style="top:calc(56 * var(--su))"></div>
        ${[0, 1, 2].map((i) => row(Y.p[i], `<span class="px-r__name">${t(`sv.p${i + 1}`)}</span>`)).join('')}
        <div class="px-rule" style="top:calc(207 * var(--su))"></div>
        ${row(Y.partner, `<span class="px-r__label">${t('sv.r.partner')}</span><b class="px-r__amt" data-st="0">${neg(365000)}</b>`)}
        ${row(Y.campaign, `<span class="px-r__label">${t('sv.r.campaign')}</span><b class="px-r__amt" data-st="1">${neg(382500)}</b>`)}
        ${row(Y.code, `<span class="px-r__label">${t('sv.r.code')}</span><b class="px-r__amt" data-st="2">${neg(150000)}</b>`)}
        ${row(Y.ship, `<span class="px-r__label">${t('sv.r.ship')}</span><b class="px-r__amt" data-st="3">${t('sv.free')}</b>`)}
        <div class="px-rule px-rule--solid" style="top:calc(346 * var(--su))"></div>
        ${row(Y.total, `<span class="px-r__label">${t('sv.total')}</span><b class="px-r__amt" data-st="4">${num(1892500)}</b>`, 'px-r--total')}
        <i class="px-seal" data-st="5"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></i>
      </div>
    </div>
  </div></div>`);
  const field = root.firstElementChild;
  const receipt = field.querySelector('.px-receipt');
  const paper = field.querySelector('.px-receipt__paper');
  const staged = [...field.querySelectorAll('[data-st]')];
  // Torn-paper edge at the bottom of the receipt.
  {
    const teeth = 15, pts = ['0 0', '100% 0'];
    for (let i = 0; i <= teeth * 2; i++) pts.push(`${(100 - (i / (teeth * 2)) * 100).toFixed(2)}% calc(100% - ${i % 2 ? 0 : 7} * var(--su))`);
    paper.style.clipPath = `polygon(${pts.join(',')})`;
  }

  // Pieces: chaos [x, y, rotation, scale] around the centre -> place on the receipt [x, y] (receipt
  // pixels, 300 x 436), anchored at its start (s), centre (c) or end (e). `gone` = melts into its line.
  const P3 = ['p-charger.webp', 'p-powerbank.webp', 'p-flash.webp'];
  const defs = [
    ...[[-88, -118, -8], [96, -34, 7], [-50, 100, -5]].map((c, i) => ({ html: `<div class="px-piece px-prod">${img(P3[i])}</div>`, c: [...c, 1.5], o: [35, Y.p[i]], an: 'c', os: 0.64, d: 0.04 + i * 0.05 })),
    ...[[-24, -60, 10, 890000], [148, 40, -12, 1450000], [42, 152, 7, 450000]].map((c, i) => ({ html: `<div class="px-piece px-tag"><i class="px-tag__skin"></i><small>${t('sv.retail')}</small><b>${num(c[3])}</b></div>`, c: [c[0], c[1], c[2], 1.08], o: [284, Y.p[i]], an: 'e', os: 1, d: 0.1 + i * 0.05, skin: true })),
    ...[[-150, -36, -14, 770000], [62, -122, 9, 1260000], [-134, 168, -9, 395000]].map((c, i) => ({ html: `<div class="px-piece px-tag px-tag--whole"><i class="px-tag__skin"></i><small>${t('sv.whole')}</small><b>${num(c[3])}</b></div>`, c: [c[0], c[1], c[2], 1.08], o: [284, Y.partner], an: 'e', os: 0.9, d: 0.18 + i * 0.04, gone: [0.55, 0.92] })),
    ...[[-152, -184, -16, 20], [152, -92, 12, 15], [114, 114, -8, 10]].map((c, i) => ({ html: `<div class="px-piece px-pct">${pct(c[3])}</div>`, c: [c[0], c[1], c[2], 1.3], o: [196, Y.campaign], an: 'e', os: 1, d: 0.24 + i * 0.04, gone: i === 1 ? null : [0.6, 0.95] })),
    { html: `<div class="px-piece px-coupon">${t('sv.k1')}</div>`, c: [-126, 36, 6, 1.2], o: [196, Y.code], an: 'e', os: 1, d: 0.32 },
    { html: `<div class="px-piece px-coupon px-coupon--void">${t('sv.k2')}</div>`, c: [76, 204, -5, 1.2], o: [196, Y.code], an: 'e', os: 0.9, d: 0.34, gone: [0.5, 0.9] },
    ...[[34, -190, 5], [-46, 216, -7], [156, -170, 9]].map((c, i) => ({ html: `<div class="px-piece px-note">${t(`sv.n${i + 1}`)}</div>`, c: [...c, 1], o: [150 + (i - 1) * 40, 150], an: 'c', os: 0.7, d: i * 0.04, gone: [0.05, 0.45] })),
  ];
  const DMAX = 0.36;
  const pieces = defs.map((d) => {
    const node = api.el(d.html);
    field.appendChild(node);
    const ax = d.an === 'c' ? -50 : (d.an === 'e') === (dir === 1) ? -100 : 0;
    return { ...d, el: node, ax, skinEl: d.skin ? [node.querySelector('.px-tag__skin'), node.querySelector('small')] : null };
  });
  el.appendChild(root);

  let su = 1, spread = 1, last = 0, measured = false;
  const measure = () => {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    measured = true;
    su = Math.max(0.6, Math.min(w / 400, (h - 360) / 470));
    spread = clamp(w / (400 * su), 1, 2.25);
    root.style.setProperty('--su', `${su.toFixed(3)}px`);
    root.style.setProperty('--cy', `${Math.round((h - 256) / 2)}px`);
    apply(last);
  };
  function apply(v) {
    last = v;
    const k = clamp((v - 0.12) / 0.6);
    for (const pc of pieces) {
      const e = easeInOut(clamp((k - pc.d) / (1 - DMAX)));
      const x = lerp(pc.c[0] * spread, dir * (pc.o[0] - 150), e) * su;
      const y = (lerp(pc.c[1], pc.o[1] - 218, e) - Math.sin(e * Math.PI) * 22) * su;
      pc.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(${lerp(-50, pc.ax, e).toFixed(1)}%,-50%) rotate(${(pc.c[2] * (1 - e)).toFixed(2)}deg) scale(${lerp(pc.c[3], pc.os, e).toFixed(3)})`;
      if (pc.gone) pc.el.style.opacity = (1 - smooth(pc.gone[0], pc.gone[1], e)).toFixed(3);
      if (pc.skinEl) { const o = (1 - smooth(0.5, 0.92, e)).toFixed(3); pc.skinEl[0].style.opacity = o; pc.skinEl[1].style.opacity = o; }
    }
    const a = smooth(0.14, 0.5, k);
    receipt.style.opacity = a.toFixed(3);
    receipt.style.transform = `translate3d(0,${((1 - a) * 26 * su).toFixed(1)}px,0) rotate(${((1 - a) * -3 * dir).toFixed(2)}deg) scale(${lerp(0.93, 1, a).toFixed(3)})`;
    for (const s of staged) {
      const i = +s.dataset.st;
      if (i < 4) s.style.opacity = smooth(0.7 + i * 0.05, 0.86 + i * 0.045, k).toFixed(3);
      else if (i === 4) s.style.opacity = smooth(0.72, 0.82, v).toFixed(3);
      else { const z = smooth(0.8, 0.9, v); s.style.opacity = z.toFixed(3); s.style.transform = `scale(${lerp(0.4, 1, easeOut(z)).toFixed(3)}) rotate(${((1 - z) * -40).toFixed(1)}deg)`; }
    }
  }
  api.on(window, 'resize', measure, { passive: true });
  measure();
  return { setProgress(v) { if (!measured) measure(); apply(v); } };
}

// =====================================================================================================
// 4. Theatre: the mobile app, recreated
// =====================================================================================================
const ICON = {
  search: '<circle cx="10" cy="10" r="7"/><path d="m21 21-6-6"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  flame: '<path d="M12 12c2-2.96 0-7-1-8 0 3.038-1.773 4.741-3 6-1.226 1.26-2 3.24-2 5a6 6 0 1 0 12 0c0-1.532-1.056-3.94-2-5-1.786 3-2.791 3-4 2z"/>',
  home: '<path d="M5 12H3l9-9 9 9h-2M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/><path d="M9 21v-6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v6"/>',
  category: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z"/><circle cx="17" cy="17" r="3"/>',
  bag: '<path d="M6.331 8H17.67a2 2 0 0 1 1.977 2.304l-1.255 8.152A3 3 0 0 1 15.426 21H8.574a3 3 0 0 1-2.965-2.544l-1.255-8.152A2 2 0 0 1 6.331 8z"/><path d="M9 11V6a3 3 0 0 1 6 0v5"/>',
  heart: '<path d="M19.5 12.572 12 20l-7.5-7.428A5 5 0 1 1 12 6.006a5 5 0 1 1 7.5 6.572"/>',
  user: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.168 18.849A4 4 0 0 1 10 16h4a4 4 0 0 1 3.834 2.855"/>',
  back: '<path d="M5 12h14M5 12l6 6M5 12l6-6"/>',
  share: '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="m8.7 10.7 6.6-3.4M8.7 13.3l6.6 3.4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/>',
  receipt: '<path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-3-2-2 2-2-2-2 2-2-2-3 2M9 7h6M9 11h6M13 15h2"/>',
  ticket: '<path d="M15 5v2M15 11v2M15 17v2M5 5h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4V7a2 2 0 0 1 2-2"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  shield: '<path d="m9 12 2 2 4-4"/><path d="M12 3a12 12 0 0 0 8.5 3A12 12 0 0 1 12 21 12 12 0 0 1 3.500 6 12 12 0 0 0 12 3"/>',
};
const ic = (name, cls = '') => `<svg class="px-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`;
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 17.75-6.172 3.245 1.179-6.873-5-4.867 6.9-1 3.086-6.253 3.086 6.253 6.9 1-5 4.867 1.179 6.873z"/></svg>';
const STATUS = '<svg viewBox="0 0 18 12" aria-hidden="true"><rect y="8" width="3" height="4" rx="1"/><rect x="5" y="5.500" width="3" height="6.500" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" width="3" height="12" rx="1"/></svg><svg viewBox="0 0 16 12" aria-hidden="true"><path d="M8 11.600 1 4.100a10.200 10.200 0 0 1 14 0z"/></svg><svg viewBox="0 0 27 12" aria-hidden="true"><rect x="0.500" y="0.500" width="22" height="11" rx="3.500" fill="none" stroke="currentColor" opacity="0.4"/><rect x="2" y="2" width="19" height="8" rx="2"/><path d="M24.500 4v4c.900-.300 1.500-1 1.500-2s-.600-1.700-1.500-2z" opacity="0.45"/></svg>';

// Catalogue of the three products shown (Toman): list price, wholesale price, campaign percent, category.
export const PRODUCTS = {
  charger: { price: 890000, whole: 770000, pct: 20, cat: 'chargers', img: 'p-charger.webp', size: 560, cover: true },
  powerbank: { price: 1450000, whole: 1260000, pct: 15, cat: 'batteries', img: 'p-powerbank.webp', size: 360, dot: '#c4b5fd' },
  flash: { price: 450000, whole: 395000, pct: 10, cat: 'storage', img: 'p-flash.webp', size: 360 },
};
const COLOURS = { aqua: { dot: '#62cdf2', img: 'p-charger.webp' }, violet: { dot: '#8b7cf6', img: 'p-charger-violet.webp' }, mint: { dot: '#6fdfb2', img: 'p-charger-mint.webp' } };
export const SHIP = 45000, FREE_FROM = 2000000, COUPON = 150000, COUPON_FROM = 2000000;
const VIEWS = ['home', 'product', 'cart', 'done'];
const NONE = '—'; // an invoice line whose rule is not active

// ---- A small mirror of the store's discount engine ---------------------------------------------------------
// A chain of nine validators (the first one that fails stops the chain and says why), one strategy per
// discount type (a percentage, a fixed amount or free shipping) and the product, category and maximum
// restrictions. Wholesale and campaign prices come first; the code is worked out on the cart at those prices.
export const CHAIN = ['active', 'dates', 'uses', 'userUses', 'minOrder', 'products', 'categories', 'level', 'user'];
// The code used in the theatre. Its amount and minimum order are the ones on the receipt of the shift.
export const OFF150 = {
  type: 'fixed', value: COUPON, max: 0, active: true, inDates: true, usageLimit: 1000, used: 812, perUser: 1, usedByUser: 0,
  minOrder: COUPON_FROM, products: null, categories: null, levels: null, users: null,
};
// cart = { level: 'shopper' | 'shop', lines: [{ id, qty, now }], sub, ship }
const VALIDATORS = {
  active: (d) => ({ ok: !!d.active }),
  dates: (d) => ({ ok: !!d.inDates }),
  uses: (d) => ({ ok: d.usageLimit == null || d.used < d.usageLimit }),
  userUses: (d) => ({ ok: d.usedByUser < d.perUser }),
  minOrder: (d, c) => ({ ok: !(d.minOrder > 0 && c.sub < d.minOrder), short: Math.max(0, d.minOrder - c.sub) }),
  products: (d, c) => ({ ok: !d.products || c.lines.some((l) => d.products.includes(l.id)) }),
  categories: (d, c) => ({ ok: !d.categories || c.lines.some((l) => d.categories.includes(PRODUCTS[l.id].cat)) }),
  level: (d, c) => ({ ok: !d.levels || d.levels.includes(c.level) }),
  user: (d) => ({ ok: !d.users }),
};
// Runs the chain in order and stops at the first failure.
export function validate(d, cart) {
  const steps = [];
  let failAt = -1;
  for (let i = 0; i < CHAIN.length; i++) {
    const r = VALIDATORS[CHAIN[i]](d, cart);
    steps.push({ id: CHAIN[i], ...r });
    if (!r.ok) { failAt = i; break; }
  }
  return { ok: failAt < 0, failAt, steps };
}
export function discountAmount(d, cart) {
  let lines = cart.lines;
  if (d.products) lines = lines.filter((l) => d.products.includes(l.id));
  if (d.categories) lines = lines.filter((l) => d.categories.includes(PRODUCTS[l.id].cat));
  const eligible = lines.reduce((sum, l) => sum + l.now * l.qty, 0);
  let amount = 0;
  if (d.type === 'percentage') amount = Math.min(Math.round((eligible * d.value) / 100), eligible);
  else if (d.type === 'fixed') amount = Math.min(d.value, eligible);
  else if (d.type === 'shipping') amount = d.value === 0 ? cart.ship : Math.min(cart.ship, d.value);
  if (d.max > 0 && d.type === 'percentage') amount = Math.min(amount, d.max);
  return amount;
}

export function theatre(screen, api, th) {
  const { t, num } = api;
  const T = (k, v) => t(`ui.${k}`, v);
  const media = (f) => api.media(`media/${f}`);
  const pct = (n) => num(n / 100, { style: 'percent', maximumFractionDigits: 0 });
  const toman = (n) => `${num(n)}<small>${T('toman')}</small>`;
  const neg = (n) => `−${num(n)}`;
  // One formatter for the amounts that roll every frame (api.num builds a new one on each call).
  const rolling = new Intl.NumberFormat({ en: 'en-US', ru: 'ru-RU', fa: 'fa-IR', tg: 'ru-RU' }[api.lang] || 'en-US');
  const roll = (n) => rolling.format(n);
  const count = (n) => {
    let form = 'other';
    try { form = new Intl.PluralRules(api.lang).select(n); } catch (err) { /* keep "other" */ }
    return t(api.has(`ui.count.${form}`) ? `ui.count.${form}` : 'ui.count.other', { n: num(n) });
  };
  const pic = (id, cls = '') => { const p = PRODUCTS[id]; return `<img class="${p.cover ? 'is-cover' : ''} ${cls}" src="${media(p.img)}" alt="" width="${p.size}" height="${p.size}" loading="lazy" decoding="async">`; };
  // What one unit costs this buyer: the wholesale price for a shop owner, then the campaign percent.
  const unitNow = (id) => { const p = PRODUCTS[id], unit = st.shop ? p.whole : p.price; return unit - Math.round((unit * p.pct) / 100); };
  const priceTag = (id) => `<s>${num(PRODUCTS[id].price)}</s><b>${toman(unitNow(id))}</b>`;

  const st = { view: 'home', step: 0, colour: 'aqua', shop: false, code: false, level: 4, items: [{ id: 'charger', qty: 1, colour: 'aqua' }, { id: 'powerbank', qty: 1 }, { id: 'flash', qty: 1 }] };
  const timers = new Set(), stagger = new Set();
  const later = (fn, ms, set = timers) => { const id = setTimeout(() => { set.delete(id); fn(); }, ms); set.add(id); return id; };

  const card = (id, tag, extra = '') => `<${tag} class="px-card" ${extra}>
      <span class="px-card__img">${id === 'charger' ? `<span class="px-rate">${STAR}${num(4.5, { minimumFractionDigits: 1 })}</span>` : ''}<span class="px-off">${pct(PRODUCTS[id].pct)}</span>${pic(id)}</span>
      <span class="px-card__t">${T(`s.${id}`)}</span>
      <span class="px-card__p" data-price="${id}">${priceTag(id)}</span>
    </${tag}>`;
  const fab = (cls = '') => `<button type="button" class="px-fab ${cls}" data-go="cart" aria-label="${T('nav.cart')}">${ic('bag')}<b class="px-badge" data-badge></b></button>`;

  screen.innerHTML = `<div class="px-app" dir="${api.rtl ? 'rtl' : 'ltr'}">
    <div class="px-status" aria-hidden="true"><span>${T('time')}</span><span class="px-status__icons">${STATUS}</span></div>

    <section class="px-view px-home is-on" data-view="home">
      <div class="px-capsule"><div class="px-capsule__bar">
        <img class="px-logo" src="${media('logo.webp')}" alt="${T('logo')}" width="410" height="143" decoding="async">
        <i class="px-capsule__div"></i>
        <span class="px-capsule__q">${ic('search')}<span>${T('search')}</span></span>
      </div></div>
      <div class="px-banner"><div class="px-banner__track">
        ${[['p-charger.webp', 560], ['p-digital.webp', 400], ['p-powerbank.webp', 360]].map(([f, s], i) => `<div class="px-slide px-slide--${i + 1}"><div class="px-slide__txt"><b>${T(`b${i + 1}.t`)}</b><span>${T(`b${i + 1}.b`)}</span></div><img class="px-slide__art" src="${media(f)}" alt="" width="${s}" height="${s}" loading="lazy" decoding="async"></div>`).join('')}
      </div><div class="px-banner__dots"><i class="is-on"></i><i></i><i></i></div></div>
      <div class="px-sec"><b>${T('cats')}</b><span class="px-sec__link">${T('all')}${ic('chev', 'px-flip')}</span></div>
      <div class="px-cats">
        ${[['p-charger.webp', 560], ['p-powerbank.webp', 360], ['p-flash.webp', 360], ['p-digital.webp', 400]].map(([f, s], i) => `<div class="px-cat"><div class="px-cat__tile"><img src="${media(f)}" alt="" width="${s}" height="${s}" loading="lazy" decoding="async"></div><span>${T(`cat${i + 1}`)}</span></div>`).join('')}
      </div>
      <div class="px-sale">
        <div class="px-sale__head"><span class="px-sale__badge">${ic('flame')}</span><b>${T('sale')}</b><span class="px-sec__link">${T('all')}${ic('chev', 'px-flip')}</span></div>
        <div class="px-rail">
          ${card('charger', 'button', `type="button" data-go="product" aria-label="${T('open')}: ${T('p.charger')}"`)}
          ${card('powerbank', 'div')}
          ${card('flash', 'div')}
        </div>
      </div>
      <div class="px-nav">
        <span class="px-nav__i is-on">${ic('home')}<i></i><em>${T('nav.home')}</em></span>
        <span class="px-nav__i">${ic('category')}</span>
        ${fab()}
        <span class="px-nav__i">${ic('heart')}</span>
        <span class="px-nav__i">${ic('user')}</span>
      </div>
    </section>

    <section class="px-view px-product" data-view="product">
      <div class="px-gallery">
        ${Object.keys(COLOURS).map((c) => `<img class="px-gallery__img${c === 'aqua' ? ' is-on' : ''}" data-img="${c}" src="${media(COLOURS[c].img)}" alt="" width="560" height="560" loading="lazy" decoding="async">`).join('')}
        <span class="px-off">${pct(PRODUCTS.charger.pct)}</span>
      </div>
      <div class="px-phead">
        <button type="button" class="px-ibtn" data-go="home" aria-label="${T('back')}">${ic('back', 'px-flip')}</button><i></i>
        <span class="px-ibtn">${ic('share')}</span><span class="px-ibtn">${ic('heart')}</span>
      </div>
      <div class="px-pinfo">
        <h4>${T('p.charger')}</h4>
        <div class="px-prate"><span class="px-stars">${STAR.repeat(5)}</span><span>${num(4.5, { minimumFractionDigits: 1 })} · ${T('reviews')}</span></div>
        <div class="px-plabel">${T('colour')}: <b data-colour-name>${T('c.aqua')}</b></div>
        <div class="px-chips" role="group" aria-label="${T('colour')}">
          ${Object.keys(COLOURS).map((c) => `<button type="button" class="px-chip" data-colour="${c}" aria-pressed="${c === 'aqua'}"><i style="background:${COLOURS[c].dot}"></i>${T(`c.${c}`)}</button>`).join('')}
        </div>
      </div>
      ${fab('px-fab--float')}
      <div class="px-buybar">
        <div class="px-buybar__p" data-price="charger">${priceTag('charger')}</div>
        <button type="button" class="px-cta" data-add><span class="px-cta__a">${ic('bag')}${T('add')}</span><span class="px-cta__b">${ic('check')}${T('added')}</span></button>
      </div>
    </section>

    <section class="px-view px-cart" data-view="cart">
      <div class="px-bhead"><button type="button" class="px-ibtn" data-go="home" aria-label="${T('back')}">${ic('back', 'px-flip')}</button><b>${T('cart')}</b><span data-count></span></div>
      <div class="px-cbody">
        <div class="px-list" data-list></div>
        <div class="px-code" data-code data-state="idle">
          <span class="px-code__ic">${ic('ticket')}</span>
          <span class="px-code__f"><span class="px-code__ph">${T('code.ph')}</span><b class="px-code__val" data-code-val></b></span>
          <button type="button" class="px-code__btn" data-code-btn aria-label="${T('code.apply')}"><span>${T('code.apply')}</span>${ic('x')}</button>
        </div>
        <div class="px-inv">
          <div class="px-inv__t">${ic('receipt')}<b>${T('sum')}</b></div>
          <div class="px-row" data-row="items"><span></span><b></b></div>
          <div class="px-row is-rule" data-row="partner"><span>${T('r.partner')}</span><b></b></div>
          <div class="px-row is-rule" data-row="campaign"><span>${T('r.campaign')}</span><b></b></div>
          <div class="px-row is-rule" data-row="code"><span>${T('r.code')}</span><b></b></div>
          <div class="px-row is-rule" data-row="ship"><span>${T('r.ship')}</span><b></b></div>
          <div class="px-row px-row--total" data-row="total"><span>${T('r.total')}</span><b><span data-total></span><small>${T('toman')}</small></b></div>
          <button type="button" class="px-cta px-cta--wide" data-go="done">${T('checkout')}${ic('back', api.rtl ? '' : 'px-turn')}</button>
        </div>
      </div>
    </section>

    <section class="px-view px-done" data-view="done">
      <div class="px-done__in">
        <div class="px-tick"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="m13 25 8 8 15-17"/></svg></div>
        <b class="px-done__t">${T('done.t')}</b>
        <span class="px-done__no">${T('done.no')}</span>
        <div class="px-done__card">
          <div><span>${T('done.paid')}</span><b class="is-paid" data-paid></b></div>
          <div><span>${T('done.saved')}</span><b class="is-saved" data-saved></b></div>
          <div><span>${T('done.ship')}</span><b data-dship></b></div>
        </div>
        <p class="px-done__check">${ic('shield')}<span>${T('done.check')}</span></p>
        <button type="button" class="px-cta px-cta--ghost" data-go="home">${T('done.again')}</button>
      </div>
    </section>
  </div>`;

  const app = screen.firstElementChild;
  const $ = (s) => app.querySelector(s);
  const views = Object.fromEntries(VIEWS.map((v) => [v, $(`[data-view="${v}"]`)]));
  const badges = [...app.querySelectorAll('[data-badge]')];
  const listEl = $('[data-list]'), codeEl = $('[data-code]'), codeVal = $('[data-code-val]'), codeBtn = $('[data-code-btn]');
  const rows = Object.fromEntries([...app.querySelectorAll('[data-row]')].map((r) => [r.dataset.row, { el: r, label: r.firstElementChild, val: r.lastElementChild, shown: null, state: '' }]));
  const totalEl = $('[data-total]');
  const track = $('.px-banner__track'), dots = [...app.querySelectorAll('.px-banner__dots i')];
  const priceEls = [...app.querySelectorAll('[data-price]')];

  // The nine checks sit in the copy of the cart step (world chrome): a number that turns into a tick.
  const stepCart = th.steps[2] || null, stepCartIn = stepCart && stepCart.querySelector('.w-step__in');
  const xr = stepCartIn && api.el(`<div class="px-xr">
      <ol class="px-xr__g" aria-label="${t('xr.label')}">${CHAIN.map((id, i) => `<li><i class="px-xr__m" aria-hidden="true"><em>${num(i + 1)}</em><svg class="px-xr__ok" viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg><svg class="px-xr__no" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></i><span>${t(`xr.r.${id}`)}</span></li>`).join('')}</ol>
      <div class="px-xr__msg" aria-live="polite"></div>
      <div class="px-xr__pay"><span>${T('r.total')}</span><b><span data-xr-pay></span><small>${T('toman')}</small></b></div>
    </div>`);
  if (xr) stepCartIn.appendChild(xr);
  const marks = xr ? [...xr.querySelectorAll('li')] : [];
  const msgEl = xr && xr.querySelector('.px-xr__msg'), payEl = xr && xr.querySelector('[data-xr-pay]');
  const putTotal = (text) => { totalEl.textContent = text; if (payEl) payEl.textContent = text; };

  // ---- The pricing rules (a small model of the store's discount engine) ---------------------------------
  function quote() {
    let n = 0, list = 0, whole = 0, camp = 0;
    const lines = [];
    for (const it of st.items) {
      const p = PRODUCTS[it.id], unit = st.shop ? p.whole : p.price, off = Math.round((unit * p.pct) / 100);
      n += it.qty; list += p.price * it.qty; whole += (p.price - unit) * it.qty; camp += off * it.qty;
      lines.push({ id: it.id, qty: it.qty, now: unit - off });
    }
    const sub = list - whole - camp;
    const free = sub >= FREE_FROM, ship = free ? 0 : SHIP;
    const cart = { level: st.shop ? 'shop' : 'shopper', lines, sub, ship };
    const check = validate(OFF150, cart); // the nine checks; `off` is what the code is worth once they pass
    const off = check.ok ? discountAmount(OFF150, cart) : 0;
    const codeOk = st.code && check.ok, cut = codeOk ? off : 0;
    return { n, list, whole, camp, sub, check, off, codeOk, cut, free, ship, total: sub - cut + ship, saved: whole + camp + cut + (free ? SHIP : 0) };
  }

  // ---- Painting -----------------------------------------------------------------------------------------
  function paintBadges(bump) {
    const n = st.items.reduce((a, it) => a + it.qty, 0);
    for (const b of badges) {
      b.textContent = num(n);
      if (bump && !api.reduced) { b.classList.remove('is-bump'); void b.offsetWidth; b.classList.add('is-bump'); }
    }
    $('[data-count]').textContent = count(n);
  }
  // Cart lines are patched in place (prices, quantity), and only rebuilt when a line is added or removed.
  const priceHTML = (it) => {
    const p = PRODUCTS[it.id], unit = st.shop ? p.whole : p.price, now = unit - Math.round((unit * p.pct) / 100);
    return `<span class="px-item__old"><s>${num(p.price)}</s><em>${pct(p.pct)}</em></span><b>${toman(now)}</b>`;
  };
  const lineKey = () => st.items.map((it) => `${it.id}:${it.colour || ''}`).join('|');
  let listKey = '';
  function paintItems(changed) {
    if (lineKey() !== listKey) {
      listKey = lineKey();
      listEl.innerHTML = st.items.map((it) => {
        const p = PRODUCTS[it.id], colour = COLOURS[it.colour || 'aqua'];
        const variant = it.id === 'charger' ? `<i style="background:${colour.dot}"></i>${T(`c.${it.colour || 'aqua'}`)}` : `${p.dot ? `<i style="background:${p.dot}"></i>` : ''}${T(`v.${it.id}`)}`;
        return `<div class="px-item" data-id="${it.id}">
          <div class="px-item__img">${it.id === 'charger' ? `<img class="is-cover" src="${media(colour.img)}" alt="" width="560" height="560" loading="lazy" decoding="async">` : pic(it.id)}</div>
          <div class="px-item__body">
            <div class="px-item__t">${T(`p.${it.id}`)}</div>
            <div class="px-item__v">${variant}<em class="px-item__tier" hidden>${T('partner')}</em></div>
            <div class="px-item__row">
              <div class="px-item__p"></div>
              <div class="px-qty">
                <button type="button" class="px-qty__b" data-act="inc" aria-label="${T('more')}">${ic('plus')}</button>
                <span class="px-qty__v"><b></b></span>
                <button type="button" class="px-qty__b" data-act="dec" aria-label="${T('less')}"></button>
              </div>
            </div>
          </div>
        </div>`;
      }).join('');
    }
    for (const it of st.items) {
      const node = listEl.querySelector(`[data-id="${it.id}"]`), qty = node.querySelector('.px-qty__v b'), dec = node.querySelector('[data-act="dec"]');
      node.querySelector('.px-item__p').innerHTML = priceHTML(it);
      node.querySelector('.px-item__tier').hidden = !st.shop;
      qty.textContent = num(it.qty);
      const icon = it.qty > 1 ? 'minus' : 'trash';
      if (dec.dataset.icon !== icon) { dec.dataset.icon = icon; dec.innerHTML = ic(icon); }
      dec.disabled = it.qty <= 1 && st.items.length < 2;
      if (changed === it.id && !api.reduced) { qty.classList.remove('is-pop'); void qty.offsetWidth; qty.classList.add('is-pop'); }
    }
  }
  // One invoice line. `value` is a number that rolls to its new amount, or a ready string.
  function setRow(key, state, value, sign = 1) {
    const r = rows[key];
    const flash = state === 'on' && r.state !== 'on' && r.state !== '';
    if (r.state !== state) for (const c of ['on', 'wait', 'plain']) r.el.classList.toggle(`is-${c}`, state === c);
    r.state = state;
    if (flash && !api.reduced) { r.el.classList.remove('is-flash'); void r.el.offsetWidth; r.el.classList.add('is-flash'); }
    if (r.stop) { r.stop(); r.stop = null; }
    if (typeof value !== 'number') { r.val.textContent = value; r.shown = null; return; }
    const put = (v) => { r.val.textContent = sign < 0 ? `−${roll(v)}` : roll(v); };
    const from = r.shown == null ? (flash ? 0 : value) : r.shown;
    r.shown = value;
    if (from === value || api.reduced) { put(value); return; }
    r.stop = api.tween({ from, to: value, duration: 620, onUpdate: (v) => put(Math.round(v / 500) * 500), onComplete: () => put(value) });
  }
  let totalShown = null, totalStop = null;
  function paintInvoice() {
    const q = quote(), L = st.level;
    rows.items.label.textContent = T('r.items', { n: num(q.n) });
    setRow('items', 'plain', q.list);
    const whole = st.shop && L >= 1, camp = q.camp > 0 && L >= 2, code = st.code && L >= 3;
    setRow('partner', whole ? 'on' : 'off', whole ? q.whole : NONE, -1);
    setRow('campaign', camp ? 'on' : 'off', camp ? q.camp : NONE, -1);
    if (code && q.codeOk) setRow('code', 'on', q.cut, -1);
    else if (code) setRow('code', 'wait', T('r.min', { v: num(COUPON_FROM) }));
    else setRow('code', 'off', NONE);
    if (L < 4) setRow('ship', 'off', NONE);
    else if (q.free) setRow('ship', 'on', T('free'));
    else setRow('ship', 'plain', q.ship);
    const total = q.list - (whole ? q.whole : 0) - (camp ? q.camp : 0) - (code ? q.cut : 0) + (L >= 4 ? q.ship : 0);
    if (totalStop) { totalStop(); totalStop = null; }
    const from = totalShown == null ? total : totalShown;
    totalShown = total;
    if (from === total || api.reduced) putTotal(num(total));
    else {
      totalStop = api.tween({ from, to: total, duration: 700, onUpdate: (v) => putTotal(roll(Math.round(v / 500) * 500)), onComplete: () => putTotal(roll(total)) });
      rows.total.el.classList.remove('is-roll'); void rows.total.el.offsetWidth; rows.total.el.classList.add('is-roll');
    }
    codeEl.dataset.state = codeTyping ? 'typing' : !st.code ? 'idle' : q.codeOk ? 'ok' : 'wait';
    codeBtn.setAttribute('aria-label', st.code ? T('code.remove') : T('code.apply'));
  }
  function paintDone() {
    const q = quote();
    $('[data-paid]').innerHTML = toman(q.total);
    $('[data-saved]').innerHTML = toman(q.saved);
    $('[data-dship]').innerHTML = q.free ? T('free') : toman(q.ship);
  }
  const paintCart = (changed) => { paintItems(changed); syncXr(); paintInvoice(); };
  function paintPrices(pop) {
    for (const node of priceEls) {
      node.innerHTML = priceTag(node.dataset.price);
      if (pop && !api.reduced) { node.classList.remove('is-roll'); void node.offsetWidth; node.classList.add('is-roll'); }
    }
  }

  // ---- Navigation ---------------------------------------------------------------------------------------
  let homeFocus = 0;
  const focusOf = (v) => (v === 'home' ? homeFocus : v === 'done' ? 0.5 : 1);
  function show(v) {
    if (v === 'done') paintDone();
    if (v !== st.view) {
      st.view = v;
      for (const k of VIEWS) views[k].classList.toggle('is-on', k === v);
    }
    th.focus(focusOf(v));
  }
  // The discount rules arrive one after another, and the total follows.
  function reveal() {
    for (const id of stagger) clearTimeout(id);
    stagger.clear();
    if (api.reduced) { st.level = 4; paintInvoice(); return; }
    st.level = 0; paintInvoice();
    [1, 2, 3, 4].forEach((l) => later(() => { st.level = l; paintInvoice(); }, 420 + l * 300, stagger));
  }

  // ---- The nine checks: track A's scroll beat ----------------------------------------------------------
  // One value drives it. v = 0 is an empty code field; the code is typed until 0.14, the checks pass one by
  // one from 0.2 to 0.68 (the chain stops at the first that fails) and at 0.76 the verdict lands: the code
  // line joins the invoice and the total rolls. Scrolling through the pinned copy sets v; a tap on the code
  // field plays it on a clock instead, and removing the code holds it at zero until the step is left.
  const CODE = T('code');
  let codeTyping = false, addBusy = false;
  let xv = api.reduced ? 1 : 0, scrollV = xv, xKey = '', override = null, xrStop = null;
  // Applies v to the code field and the marks. Returns true when the code joined or left the invoice.
  function syncXr(v = xv) {
    xv = v;
    const q = quote(), res = q.check;
    const end = res.ok ? CHAIN.length : res.failAt + 1; // marks shown before the verdict
    const chars = Math.round(CODE.length * clamp(v / 0.14));
    const n = v < 0.2 ? 0 : Math.min(end, Math.floor((v - 0.2) / 0.06 + 1.0001));
    const landed = n >= end && (v >= 0.76 || !res.ok);
    const key = `${chars}|${n}|${landed}|${res.failAt}|${q.sub}`;
    if (key === xKey) return false;
    xKey = key;
    const typed = CODE.slice(0, chars);
    if (codeVal.textContent !== typed) codeVal.textContent = typed;
    codeTyping = chars > 0 && !landed;
    codeEl.dataset.state = codeTyping ? 'typing' : !landed ? 'idle' : res.ok ? 'ok' : 'wait';
    marks.forEach((li, i) => {
      const state = i < n ? (i === res.failAt ? 'no' : 'ok') : landed ? 'skip' : '';
      if (li.dataset.s !== state) li.dataset.s = state;
    });
    if (xr) {
      xr.classList.toggle('is-ok', landed && res.ok);
      const msg = !landed ? '' : res.ok ? t('xr.ok', { v: num(q.off) }) : t('xr.fail', { n: num(res.failAt + 1), v: num(res.steps[res.failAt].short || 0) });
      if (msgEl.textContent !== msg) msgEl.textContent = msg;
    }
    if (st.code === landed) return false;
    st.code = landed;
    return true;
  }
  const setXr = (v) => { if (syncXr(v)) paintInvoice(); };
  const stopXr = () => { if (xrStop) { xrStop(); xrStop = null; } };
  function playXr() {
    if (xrStop || st.code) return;
    override = 'on';
    if (api.reduced) { setXr(1); return; }
    const from = Math.min(xv, 0.76);
    xrStop = api.tween({ from, to: 0.8, duration: 500 + (0.8 - from) * 2400, ease: (x) => x, onUpdate: setXr, onComplete: () => { xrStop = null; setXr(1); } });
  }
  // The copy of the cart step is pinned by CSS: the whole copy on wide screens, the checks alone (under the
  // device) on phones. v is the progress through that pinned stretch. Layout is read on resize, not per frame.
  if (xr && !api.reduced) {
    const before = xr.previousElementSibling;
    let geo = null;
    const measure = (info) => {
      const box = stepCart.getBoundingClientRect(), cs = getComputedStyle(stepCart);
      let from, size, to, stick;
      if (info.vw >= 900) {
        size = stepCartIn.offsetHeight; from = parseFloat(cs.paddingTop) || 0; to = box.height - (parseFloat(cs.paddingBottom) || 0);
        stick = Math.max(88, Math.round((info.vh - size) / 2));
      } else {
        size = xr.offsetHeight; from = before.getBoundingClientRect().bottom - box.top; to = stepCartIn.getBoundingClientRect().bottom - box.top;
        stick = Math.round(info.vh * 0.6);
      }
      stepCart.style.setProperty('--px-stick', `${stick}px`);
      const d0 = info.vh + from - stick;
      geo = { vh: info.vh, vw: info.vw, h: box.height, d0, span: Math.max(1, info.vh + to - stick - size - d0) };
    };
    const sc = api.through(stepCart, (p, info) => {
      if (!geo || geo.vh !== info.vh || geo.vw !== info.vw || geo.h !== sc.h) measure(info);
      scrollV = clamp((p * (sc.h + info.vh) - geo.d0) / geo.span);
      if (!override) setXr(scrollV);
    }).scene;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { geo = null; });
  }

  // ---- Interactions -------------------------------------------------------------------------------------
  function addToCart(btn) {
    if (addBusy) return;
    addBusy = true;
    const mine = st.items.find((it) => it.id === 'charger');
    if (mine) { mine.qty = Math.min(9, mine.qty + 1); mine.colour = st.colour; } else st.items.push({ id: 'charger', qty: 1, colour: st.colour });
    btn.classList.add('is-done');
    later(() => { btn.classList.remove('is-done'); addBusy = false; }, 1500);
    const land = () => { paintBadges(true); st.level = 4; paintCart(); };
    if (api.reduced || !app.animate) { land(); return; }
    // A copy of the product photo flies into the cart button.
    const s = app.clientWidth / 312, gh = matchMedia('(max-width: 899px)').matches ? 218 : 304;
    const fly = api.el(`<img class="px-fly" src="${media(COLOURS[st.colour].img)}" alt="" width="560" height="560">`);
    views.product.appendChild(fly);
    const x0 = (156 - 48) * s, y0 = (480 - gh / 2 - 48) * s, x1 = ((api.rtl ? 39 : 273) - 48) * s, y1 = (480 - 48) * s;
    const anim = fly.animate([
      { transform: `translate3d(${x0}px,${y0}px,0) scale(${(gh / 96) * 0.8})`, opacity: 0.95 },
      { transform: `translate3d(${lerp(x0, x1, 0.55)}px,${y0 - 34 * s}px,0) scale(0.9)`, opacity: 1, offset: 0.5 },
      { transform: `translate3d(${x1}px,${y1}px,0) scale(0.16)`, opacity: 0.5 },
    ], { duration: 720, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' });
    anim.onfinish = anim.oncancel = () => { fly.remove(); land(); };
  }
  api.on(app, 'click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { show(go.dataset.go); return; }
    const chip = e.target.closest('[data-colour]');
    if (chip) {
      st.colour = chip.dataset.colour;
      for (const c of app.querySelectorAll('[data-colour]')) c.setAttribute('aria-pressed', String(c === chip));
      for (const im of app.querySelectorAll('[data-img]')) im.classList.toggle('is-on', im.dataset.img === st.colour);
      $('[data-colour-name]').textContent = T(`c.${st.colour}`);
      return;
    }
    const add = e.target.closest('[data-add]');
    if (add) { addToCart(add); return; }
    const act = e.target.closest('[data-act]');
    if (act && !act.disabled) {
      const id = act.closest('[data-id]').dataset.id, it = st.items.find((x) => x.id === id);
      if (act.dataset.act === 'inc') it.qty = Math.min(9, it.qty + 1);
      else if (it.qty > 1) it.qty -= 1;
      else st.items = st.items.filter((x) => x !== it);
      st.level = 4; paintBadges(true); paintCart(id);
      return;
    }
    if (e.target.closest('[data-code-btn]') && st.code) { stopXr(); override = 'off'; setXr(0); return; }
    if (e.target.closest('[data-code]')) playXr();
  });

  // "See the prices as a shopper / a shop owner": a control of this page, next to the copy of the product step.
  const stepIn = th.steps[1] && th.steps[1].querySelector('.w-step__in');
  if (stepIn) {
    const sw = api.el(`<div class="px-as"><span class="px-as__l">${T('as')}</span><div class="px-as__seg" role="group" aria-label="${T('as')}">
      <button type="button" class="px-as__b" data-as="0" aria-pressed="true">${T('as.shopper')}</button><button type="button" class="px-as__b" data-as="1" aria-pressed="false">${T('as.shop')}</button></div></div>`);
    stepIn.appendChild(sw);
    api.on(sw, 'click', (e) => {
      const b = e.target.closest('[data-as]');
      if (!b) return;
      st.shop = b.dataset.as === '1';
      for (const x of sw.querySelectorAll('[data-as]')) x.setAttribute('aria-pressed', String(x === b));
      st.level = 4; paintPrices(true); paintCart();
    });
  }

  // Phone-size peek: the home screen pans from its top to the bottom nav as its copy scrolls by.
  if (th.steps[0]) api.through(th.steps[0], (v) => {
    const f = Math.round(smooth(0.29, 0.45, v) * 50) / 50;
    if (f === homeFocus) return;
    homeFocus = f;
    if (st.view === 'home') th.focus(f);
  });

  // Promo banner: three slides.
  let slide = 0, bannerTimer = 0;
  const nextSlide = () => {
    if (st.view !== 'home') return;
    slide = (slide + 1) % 3;
    track.style.transform = `translate3d(${(api.rtl ? 1 : -1) * slide * 100}%,0,0)`;
    dots.forEach((d, i) => d.classList.toggle('is-on', i === slide));
  };

  paintBadges(false);
  paintCart();

  return {
    setStep(i, prev) {
      st.step = i;
      if (i !== 2 && override) { stopXr(); override = null; setXr(scrollV); } // back to the scroll
      show(VIEWS[i] || 'home');
      if (i === 2 && prev !== 2) reveal();
    },
    onOpen() { if (!bannerTimer && !api.reduced) bannerTimer = setInterval(nextSlide, 3600); },
    onClose() { clearInterval(bannerTimer); bannerTimer = 0; },
    destroy() { stopXr(); clearInterval(bannerTimer); for (const id of [...timers, ...stagger]) clearTimeout(id); timers.clear(); stagger.clear(); },
  };
}

export default defineWorld({
  id: 'phonax',
  strings,
  // The registry accent (#C026D3) is 4.0:1 on this ground; the brand's deeper magenta keeps small accent text at AA.
  palette: { accent: '#A21CAF', accentInk: '#FFFFFF', ground2: '#EADDF8', ink2: '#674C7C' },
  entrance: { stage: entranceStage, stageOpts: { clear: 0xf2eafb, clearAlpha: 1, toneMapping: 7, exposure: 1 }, scroll: 110, build: entranceBuild },
  shift: { build: shiftVisual, scroll: 210 },
  numbers: [
    { value: 20000, prefix: '~', key: 'n1' },
    { value: 13000, prefix: '~', key: 'n2' },
    { value: 7, suffix: '+', key: 'n3' },
    { value: 1500, prefix: '~', key: 'n4' },
  ],
  theatre: { device: 'phone', steps: 4, build: theatre },
  hood: 4,
});
