// Case-file entrance: the case file takes off.
// A pine booklet flies along the green spine line above a floor of cloud, loose sheets drifting in its wake.
// Everything is made in code on the shared renderer, with no footage: the sky is a small shader, the cloud
// floor is a few hundred soft puffs standing in real space (so it streams past as the file flies), the
// spine is a tube with five station nodes, and the booklet is the model from booklet.js.
// Scroll moves the file along the spine; the pointer tilts it.
import { BK, bookletTextures, createBooklet, sheetGeometry } from './booklet.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const nextFrame = () => new Promise((r) => requestAnimationFrame(r));

/** One tileable 128 px tile: R = a 4-octave value noise (the high veil), B = white noise for dithering. */
function bakeNoise(THREE) {
  const S = 128, data = new Uint8Array(S * S * 4);
  let seed = 20261128;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const sm = (t) => t * t * (3 - 2 * t);
  const acc = new Float32Array(S * S);
  let amp = 0.5, total = 0;
  for (let per = 4; per <= 32; per *= 2) {
    const lat = new Float32Array(per * per);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    const cell = S / per;
    for (let y = 0; y < S; y++) {
      const fy = y / cell, y0 = Math.floor(fy), ty = sm(fy - y0), ya = (y0 % per) * per, yb = ((y0 + 1) % per) * per;
      for (let x = 0; x < S; x++) {
        const fx = x / cell, x0 = Math.floor(fx), tx = sm(fx - x0), xa = x0 % per, xb = (x0 + 1) % per;
        const a = lat[ya + xa] + (lat[ya + xb] - lat[ya + xa]) * tx, b = lat[yb + xa] + (lat[yb + xb] - lat[yb + xa]) * tx;
        acc[y * S + x] += (a + (b - a) * ty) * amp;
      }
    }
    total += amp; amp *= 0.5;
  }
  let lo = 1, hi = 0;
  for (let i = 0; i < acc.length; i++) { const v = acc[i] / total; if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < S * S; i++) { data[i * 4] = Math.round(255 * (acc[i] / total - lo) / (hi - lo)); data[i * 4 + 2] = Math.floor(rnd() * 256); data[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

const SKY_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uNoise;
uniform vec2 uRes;
uniform vec2 uSun;      // where the route ends: the light the file flies toward (0..1, y up)
uniform vec2 uHalo;     // the file itself: a faint haze behind it keeps its dark edge readable
uniform float uTime;
uniform float uP;
uniform float uHorizon; // where the cloud floor meets the sky
varying vec2 vUv;
void main() {
  float asp = uRes.x / uRes.y;
  vec2 p = vec2((vUv.x - 0.5) * asp, vUv.y - 0.5);
  float y = vUv.y, hz = uHorizon;
  vec2 sd = vec2((vUv.x - uSun.x) * asp, y - uSun.y);
  float sun2 = dot(sd, sd);

  // deep pine overhead, lighter and hazier toward the horizon
  float up = clamp((y - hz) / (1.0 - hz), 0.0, 1.0);
  vec3 col = mix(vec3(0.118, 0.420, 0.328), vec3(0.036, 0.176, 0.138), pow(up, 0.7));
  // below the horizon the gaps between the puffs show cloud, sinking into the world's ground colour
  col = mix(col, mix(vec3(0.24, 0.58, 0.46), vec3(0.055, 0.231, 0.180), smoothstep(0.0, 0.3, hz - y)), smoothstep(0.012, -0.012, y - hz));
  // the light at the end of the route, a band of haze lying on the horizon, a breath of light behind the file
  col += vec3(0.44, 0.80, 0.66) * 0.30 * exp(-sun2 * 3.4) + vec3(0.93, 0.98, 0.94) * 0.44 * exp(-sun2 * 30.0);
  col += vec3(0.36, 0.72, 0.58) * 0.12 * exp(-pow((y - hz) / 0.07, 2.0)) * (0.35 + 0.65 * exp(-sd.x * sd.x * 1.3));
  vec2 hd = vec2((vUv.x - uHalo.x) * asp, y - uHalo.y);
  col += vec3(0.36, 0.74, 0.60) * 0.15 * exp(-dot(hd, hd) * 8.0);
  // a thin veil overhead
  vec2 q = vec2(p.x * 0.2 - uTime * 0.0016 + 0.63, y * 0.9 + 0.41 - uP * 0.05);
  float d = texture2D(uNoise, q).r * 0.72 + texture2D(uNoise, q * 2.3 + 0.2).r * 0.28;
  col = mix(col, vec3(0.26, 0.58, 0.47), smoothstep(0.45, 0.95, d) * smoothstep(0.08, 0.36, y - hz) * 0.16);

  col *= 1.0 - 0.16 * smoothstep(0.45, 1.1, length(p * vec2(0.9, 0.75)));
  col += (texture2D(uNoise, gl_FragCoord.xy / 128.0).b - 0.5) / 150.0;
  gl_FragColor = vec4(col, 1.0);
}`;

// The route through the sky, designed on the screen of the opening frame and turned into world points:
// [x 0..1, y 0..1 from the top, distance from the camera]. The file starts where the fourth point is.
// Behind it the route comes from beside the viewer; ahead it sweeps away toward the light.
const ROUTE = {
  portrait: { file: [0.55, 0.355, 5.4], end: [0.52, 0.335, 9.2], fov: 44, floor: -2.7, pts: [[1.2, 0.86, 2.4], [1.02, 0.66, 3.3], [0.82, 0.49, 4.4], [0.55, 0.355, 5.4], [0.78, 0.20, 7.6], [0.80, 0.135, 11], [0.60, 0.105, 16.5], [0.38, 0.118, 23.5], [0.25, 0.150, 32], [0.19, 0.185, 44]], sun: [0.17, 0.80] },
  landscape: { file: [0.685, 0.455, 4.7], end: [0.60, 0.40, 8.2], fov: 32, floor: -2.9, pts: [[1.08, 0.98, 2.3], [0.96, 0.80, 3.1], [0.84, 0.62, 3.9], [0.685, 0.455, 4.7], [0.60, 0.27, 6.8], [0.50, 0.175, 10.4], [0.375, 0.150, 16], [0.27, 0.168, 23], [0.195, 0.205, 32], [0.15, 0.245, 44]], sun: [0.13, 0.74] },
};
const NODE_K = [0.13, 0.27, 0.45, 0.65, 0.86];      // the five stations, as shares of the route ahead
const FLIGHT_K = 0.36;                               // how much of the route ahead the scroll flies

export async function entranceStage(ctx, shared = {}) {
  const { THREE } = ctx;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const rtl = !!shared.rtl;

  const [tex, env] = await Promise.all([bookletTextures(THREE, { hi: !ctx.isMobile }), ctx.env()]);
  scene.environment = env;
  scene.environmentIntensity = 0.32;
  await nextFrame();

  // ---- Sky ------------------------------------------------------------------------------------------
  const noise = bakeNoise(THREE);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: {
      uNoise: { value: noise }, uRes: { value: new THREE.Vector2(1, 1) }, uSun: { value: new THREE.Vector2(0.2, 0.8) }, uHalo: { value: new THREE.Vector2(0.5, 0.6) },
      uTime: { value: 0 }, uP: { value: 0 }, uHorizon: { value: 0.45 },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: SKY_FRAG, depthTest: false, depthWrite: false,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);
  const U = sky.material.uniforms;

  // ---- Cloud floor: soft puffs in real space, far ones pale and hazy, near ones the colour of the ground ----
  // Each puff is shaded like a soft ball: lit from the side of the light, hazier with distance.
  const uSunDir = { value: new THREE.Vector3(-0.5, 0.74, 0.45).normalize() };
  const puffMat = new THREE.ShaderMaterial({
    uniforms: { uSunDir },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aTint; varying vec2 vUv; varying vec3 vTint;
      void main() { vUv = uv; vTint = aTint; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir; varying vec2 vUv; varying vec3 vTint;
      void main() {
        vec2 c = vUv * 2.0 - 1.0;
        float r2 = dot(c, c);
        if (r2 > 1.0) discard;
        float a = (1.0 - smoothstep(0.58, 1.0, sqrt(r2))) * vTint.z;
        vec3 n = vec3(c, sqrt(1.0 - r2));
        float l = clamp(dot(n, uSunDir) * 0.62 + 0.46, 0.0, 1.0);
        float k = vTint.x, s = vTint.y;                         // 0 near .. 1 far; how close to the light
        vec3 lit = mix(vec3(0.130, 0.400, 0.312), vec3(0.80, 0.95, 0.885), k) + vec3(0.15, 0.05, 0.085) * s * (0.25 + 0.75 * k);
        vec3 shade = mix(vec3(0.055, 0.231, 0.180), vec3(0.26, 0.60, 0.485), k);
        gl_FragColor = vec4(mix(shade, lit, l * l * (3.0 - 2.0 * l)), a);
      }`,
  });
  // A few towering clouds placed on purpose, as [x, y (screen of the opening frame), distance, size].
  const TOWERS = {
    portrait: [[0.06, 0.585, 30, 0.9], [0.98, 0.60, 26, 0.8], [0.40, 0.60, 44, 0.9]],
    landscape: [[0.43, 0.60, 27, 0.8], [0.96, 0.56, 31, 0.95], [0.05, 0.60, 36, 0.9], [0.68, 0.62, 48, 0.8]],
  };
  let puffs = null;
  function buildFloor(floorY, sunSide, toWorld) {
    if (puffs) { scene.remove(puffs); puffs.geometry.dispose(); }
    let seed = 4711;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const list = [];
    const sunAt = (px, depth) => Math.exp(-Math.pow((px / depth - sunSide * 0.42) * 2.2, 2));
    const wide = portrait ? 0.34 : 0.72;                       // half-width of the floor per unit of depth
    for (let depth = 8.5; depth < 96; depth += 1.3 + depth * 0.06) {
      const half = depth * wide + 3;
      const size = 2.0 + depth * 0.08;
      const step = size * 0.56;
      for (let x = -half; x <= half; x += step) {
        const sz = size * (0.7 + rnd() * 0.7);
        const px = x + (rnd() - 0.5) * step, pz = -(depth + (rnd() - 0.5) * 1.3);
        list.push([px, floorY + (rnd() - 0.42) * sz * 0.3, pz, sz * 1.3, sz, smooth(8, 60, depth), sunAt(px, depth), 0.9 + rnd() * 0.1]);
      }
    }
    for (const [x, y, d, size] of portrait ? TOWERS.portrait : TOWERS.landscape) {
      const base = toWorld([x, y, d]), u = d * 0.062 * size, k = smooth(8, 60, d), sun = sunAt(base.x, d);
      // a cauliflower: wide at the foot, narrowing as it stacks up
      [[-1.7, 0, 1.4], [-0.3, 0.1, 1.6], [1.4, 0, 1.4], [2.6, -0.2, 1.0], [-1.0, 0.95, 1.2], [0.5, 1.0, 1.3], [1.5, 0.7, 0.9], [-0.2, 1.75, 1.0], [0.7, 1.9, 0.8], [0.15, 2.5, 0.62], [-1.9, 0.75, 0.7]].forEach(([ox, oy, r], i) => {
        list.push([base.x + ox * u + (rnd() - 0.5) * u * 0.3, base.y + oy * u, base.z + i * 0.04, r * u * 2, r * u * 2, k, sun, 0.96]);
      });
    }
    list.sort((a, b) => a[2] - b[2]);                              // far first: painted back to front
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), puffMat, list.length);
    const tint = new Float32Array(list.length * 3), m = new THREE.Matrix4(), pos = v3(), q0 = new THREE.Quaternion(), s3 = v3();
    list.forEach((it, i) => {
      m.compose(pos.set(it[0], it[1], it[2]), q0, s3.set(it[3], it[4], 1));
      mesh.setMatrixAt(i, m);
      tint[i * 3] = it[5]; tint[i * 3 + 1] = it[6]; tint[i * 3 + 2] = it[7];
    });
    mesh.geometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
    mesh.frustumCulled = false; mesh.renderOrder = -5;
    scene.add(mesh);
    puffs = mesh;
    uSunDir.value.set(sunSide * 0.5, 0.74, 0.45).normalize();
  }
  await nextFrame();

  // ---- Light: a warm key from the viewer's side, a mint rim from the light the file flies toward --------
  scene.add(new THREE.HemisphereLight(0xe6f6ee, 0x0c3327, 0.7));
  const key = new THREE.DirectionalLight(0xfff4e2, 2.0);
  key.position.set(2.4, 3.2, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fe8c8, 1.6);
  rim.position.set(-4, 2.5, -4);
  scene.add(rim);

  // ---- The case file ----------------------------------------------------------------------------------
  const book = createBooklet(THREE, tex, { env: 1 });
  const SCALE = 1.3;
  const rig = new THREE.Group();          // place on the route
  const tilt = new THREE.Group();         // attitude
  book.root.scale.setScalar(SCALE);
  tilt.add(book.root); rig.add(tilt); scene.add(rig);

  // ---- Loose sheets drifting in its wake --------------------------------------------------------------
  const paper = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 176;
    const g = c.getContext('2d');
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 128, 176);
    g.fillStyle = '#A9CDBB'; g.beginPath(); g.roundRect(15, 19, 52, 8, 4); g.fill();
    g.fillStyle = '#DDEBE3';
    [[98, 42], [80, 56], [98, 70], [62, 84], [98, 106], [88, 120], [48, 134]].forEach(([wd, y]) => { g.beginPath(); g.roundRect(15, y, wd, 6, 3); g.fill(); });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4;        // read as authored: the sheet shader writes display colours
    return t;
  })();
  // [right, up, toward the viewer] from the file (file heights), how far it falls back when the file flies, spin, phase.
  // A phone shows four of them; the wide frame has room for five.
  const SHEETS = {
    portrait: [[-0.76, 0.56, -2.6, 0.6, 0.30, 0.2], [0.64, 0.04, -1.5, 1.5, 0.34, 3.4], [-0.68, -0.34, -1.7, 1.2, -0.3, 4.9], [0.96, -0.40, -3.6, 0.5, 0.22, 5.6]],
    landscape: [[-1.12, 0.46, -1.6, 0.6, 0.30, 0.2], [1.04, 0.44, -2.2, 0.9, -0.24, 1.7], [1.26, -0.20, -1.0, 1.5, 0.34, 3.4], [-1.66, -0.06, -2.8, 1.2, -0.3, 4.9], [-0.98, -0.52, -3.6, 0.8, -0.26, 0.9]],
  };
  const SHEET_K = 0.56, SHEET_N = 5;
  const sheetMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: paper } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying float vD;
      void main() {
        vUv = uv; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vD = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; varying vec2 vUv; varying vec3 vN; varying float vD;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float l = 0.86 + 0.14 * clamp(dot(n, normalize(vec3(0.3, 0.55, 0.78))), 0.0, 1.0);
        vec3 c = texture2D(uMap, vUv).rgb * l * (gl_FrontFacing ? 1.0 : 0.94);
        c = mix(c, vec3(0.60, 0.86, 0.76), smoothstep(8.0, 24.0, vD) * 0.36);     // paper further away takes on the air
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sheets = new THREE.InstancedMesh(sheetGeometry(THREE, BK.W * 0.94, BK.H * 0.94, 0.04, 3), sheetMat, SHEET_N);
  sheets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sheets.frustumCulled = false;
  scene.add(sheets);

  // ---- The route and its five stations (rebuilt when the frame's shape changes) -------------------------
  const uHead = { value: 0 };
  const lineMat = new THREE.ShaderMaterial({
    uniforms: { uHead },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aS; varying float vS; varying float vD;
      void main() { vS = aS; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform float uHead; varying float vS; varying float vD;
      void main() {
        // only the route still to fly is drawn; it fades with distance
        float a = smoothstep(0.0, 0.5, vS - uHead) * 0.9 * (1.0 - smoothstep(26.0, 46.0, vD));
        gl_FragColor = vec4(0.62, 0.90, 0.79, a);
      }`,
  });
  const nodeTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 14, 64, 64, 62);
    gr.addColorStop(0, 'rgba(127,216,180,0.42)'); gr.addColorStop(1, 'rgba(127,216,180,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#0E3B2E'; g.beginPath(); g.arc(64, 64, 24, 0, 7); g.fill();
    g.strokeStyle = '#EAF3EE'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 20.5, 0, 7); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const nodes = NODE_K.map(() => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: nodeTex, transparent: true, depthWrite: false }));
    sp.scale.setScalar(0.5); sp.renderOrder = 3;
    scene.add(sp);
    return { sprite: sp, at: 0, o: 1 };
  });

  let curve = null, line = null, total = 1, s0 = 0, ahead = 1, cfg = ROUTE.portrait, builtAsp = 0, builtPortrait = null;
  let w = 1, h = 1, portrait = true, progress = 0, time = 0;
  const C0 = v3();
  const lengthToU = (s) => clamp(s / total);
  function buildRoute() {
    if (line) { scene.remove(line); line.geometry.dispose(); }
    const asp = w / h, th = Math.tan(cfg.fov * Math.PI / 360);
    const flip = rtl && !portrait;
    const sx = (x) => (flip ? 1 - x : x);
    const [fx, fy, fd] = cfg.file;
    // the opening camera sits so that the origin (the file) lands on its place in the frame
    C0.set(-(2 * sx(fx) - 1) * fd * th * asp, -(1 - 2 * fy) * fd * th, fd);
    const toWorld = ([x, y, d]) => v3(C0.x + (2 * sx(x) - 1) * d * th * asp, C0.y + (1 - 2 * y) * d * th, C0.z - d);
    curve = new THREE.CatmullRomCurve3(cfg.pts.map(toWorld), false, 'centripetal');
    curve.arcLengthDivisions = 600;
    total = curve.getLength();
    let best = 1e9;
    for (let i = 0; i <= 600; i++) { const d = curve.getPointAt(i / 600).lengthSq(); if (d < best) { best = d; s0 = (i / 600) * total; } }
    ahead = total - s0;
    const g = new THREE.TubeGeometry(curve, 280, 0.021, 6, false);
    const n = g.attributes.position.count, aS = new Float32Array(n), uv = g.attributes.uv;
    for (let i = 0; i < n; i++) aS[i] = uv.getX(i) * total - s0;        // distance along the route, 0 at the file's start
    g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
    line = new THREE.Mesh(g, lineMat);
    line.frustumCulled = false; line.renderOrder = 1;
    scene.add(line);
    nodes.forEach((nd, i) => { nd.at = NODE_K[i] * ahead; nd.sprite.position.copy(curve.getPointAt(lengthToU(s0 + nd.at))); });
    U.uSun.value.set(sx(cfg.sun[0]), cfg.sun[1]);
    if (builtPortrait !== portrait || Math.abs(asp - builtAsp) > 0.25) buildFloor(cfg.floor, flip ? 1 : -1, toWorld);
    builtAsp = asp; builtPortrait = portrait;
  }

  // ---- Frame ---------------------------------------------------------------------------------------
  const ptr = { x: 0, y: 0 };
  const P = v3(), T = v3(), tmp = v3(), toCam = v3(), q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), sc = v3();

  function frame() {
    const p = progress;
    const fly = (p * p * (3 - 2 * p)) * 0.4 + p * 0.6;                 // a soft start, then steady
    const s = fly * FLIGHT_K * ahead;
    uHead.value = s;
    curve.getPointAt(lengthToU(s0 + s), P);
    curve.getTangentAt(lengthToU(s0 + s), T);
    const side = rtl && !portrait ? -1 : 1;
    const tt = ctx.reduced ? 0 : time;

    // camera: flies with the file and lets it pull ahead, so the route and the clouds stream past
    const A = cfg.file, B = cfg.end, ce = p * p * (3 - 2 * p);
    const cd = A[2] + (B[2] - A[2]) * ce, th = Math.tan(cfg.fov * Math.PI / 360);
    const cx = A[0] + (B[0] - A[0]) * ce, cy = A[1] + (B[1] - A[1]) * ce;
    camera.position.set(P.x - (2 * (side < 0 ? 1 - cx : cx) - 1) * cd * th * (w / h), P.y - (1 - 2 * cy) * cd * th, P.z + cd);
    camera.rotation.set(ptr.y * 0.012, -ptr.x * 0.016, 0);
    camera.updateMatrixWorld();

    // the file rides in front of the line, floats, banks into the turn and leans with the pointer
    toCam.copy(camera.position).sub(P).normalize();
    rig.position.copy(P).addScaledVector(toCam, 0.36);
    rig.position.y += Math.sin(tt * 0.9) * 0.035;
    e.set(-0.2 - 0.2 * p + ptr.y * 0.16 + Math.sin(tt * 0.7 + 1.0) * 0.02, (-0.36 + 0.16 * p) * side + ptr.x * 0.3, (0.105 + 0.12 * p) * side + Math.sin(tt * 0.55) * 0.018, 'YXZ');
    tilt.rotation.copy(e);

    // sheets: around and behind the file, falling back along the route once it flies, tumbling slowly
    const list = portrait ? SHEETS.portrait : SHEETS.landscape;
    for (let i = 0; i < SHEET_N; i++) {
      if (!list[i]) { m4.makeScale(0, 0, 0); sheets.setMatrixAt(i, m4); continue; }
      const [ox, oy, oz, fall, spin, ph] = list[i];
      tmp.copy(rig.position);
      tmp.x += ox * SCALE * side + Math.sin(tt * 0.5 + ph) * 0.07;
      tmp.y += oy * SCALE + Math.cos(tt * 0.43 + ph * 1.3) * 0.08;
      tmp.z += oz * SCALE;
      tmp.addScaledVector(T, -fall * fly * 2.2);
      e.set(Math.sin(ph * 1.3) * 0.6 + Math.sin(tt * spin * 0.9 + ph) * 0.3, Math.sin(ph * 2.1) * 0.7 + tt * spin * 0.5, ph * 0.9 + Math.sin(tt * 0.3 + ph) * 0.3, 'XYZ');
      q.setFromEuler(e);
      m4.compose(tmp, q, sc.set(SCALE * SHEET_K, SCALE * SHEET_K, SCALE * SHEET_K));
      sheets.setMatrixAt(i, m4);
    }
    sheets.instanceMatrix.needsUpdate = true;

    // a station fades away as the file reaches it
    for (const nd of nodes) {
      const o = 1 - smooth(-1.4, -0.3, s - nd.at);
      if (o !== nd.o) { nd.o = o; nd.sprite.material.opacity = o; nd.sprite.visible = o > 0.01; }
    }

    // sky: a haze behind the file; the horizon is wherever the far end of the cloud floor lands on screen
    tmp.copy(rig.position).project(camera);
    U.uHalo.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5);
    tmp.set(camera.position.x, cfg.floor + 0.9, camera.position.z - 90).project(camera);
    U.uHorizon.value = tmp.y * 0.5 + 0.5;
    U.uP.value = p; U.uTime.value = tt;
    if (puffs) puffs.position.x = Math.sin(tt * 0.05) * 0.6;
  }

  return {
    scene, camera,
    resize(nw, nh) {
      w = nw; h = nh; portrait = nh > nw * 1.05;
      cfg = portrait ? ROUTE.portrait : ROUTE.landscape;
      camera.fov = cfg.fov; camera.aspect = nw / nh; camera.updateProjectionMatrix();
      U.uRes.value.set(nw, nh);
      if (!curve || Math.abs(nw / nh - builtAsp) > 0.012) buildRoute();
    },
    setProgress(p) { progress = p; },
    update(dt) {
      if (!curve) return false;
      if (!ctx.reduced) {
        time += dt;
        const k = 1 - Math.exp(-4 * dt);
        ptr.x += ((ctx.pointer.inside ? ctx.pointer.x : 0) - ptr.x) * k;
        ptr.y += ((ctx.pointer.inside ? ctx.pointer.y : 0) - ptr.y) * k;
      }
      frame();
      return true;
    },
    dispose() { noise.dispose(); paper.dispose(); nodeTex.dispose(); for (const k in tex) tex[k].dispose(); },
  };
}
