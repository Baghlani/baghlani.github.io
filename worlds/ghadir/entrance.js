// Nazr-e Ghadir entrance: books become parcels, and the parcels fly home.
//
// A relief map of Iran at night. In the foreground a stack of books is packed into kraft parcels; each
// parcel flies along a teal arc to a province and lights a house there. More houses stand where more
// books went (the real per-province numbers in data.js). Scrolling sends more parcels until the whole
// country is lit, and the largest provinces name themselves.
//
// Everything is built in code on the shared renderer:
//   - media/atlas.webp + media/ids.webp + media/geo.js are baked offline from Natural Earth admin-1
//     boundaries and NOAA's ETOPO1 relief (both public domain; see geo.js);
//   - the book stack and the parcel are the library's low-poly models, baked to vertex colours;
//   - houses, glows and arc trails are instanced procedural geometry.
import GEO from './media/geo.js';
import { PROVINCES, COVERS } from './data.js';
import { clamp, lerp, smooth, easeOutBack, mulberry, bakeStack, bakeParcel, bookGeometry, bookMaterial, houseGeometry, quadGeometry } from './models.js';

const url = (p) => new URL(p, import.meta.url).href;
const RAD = Math.PI / 180;
const HALF = 9;                                        // half-side of the baked square, world units
const S = HALF / GEO.ext;                              // world units per radian of arc
const U = GEO.unit * S;                                // world units per integer step of geo.js
const HSCALE = (GEO.hmax / 6371000) * S * GEO.exag;    // world height of the height tile's 1.0
const TILE = GEO.tile;
const DEPTH = 0.62;                                    // thickness of the slab
const HALO = 1.5;                                      // the under-glow reaches this much further than the square

// Where the books are packed: off the south-west coast (over the Persian Gulf), so it covers no province.
const BASE = { x: -4.3, z: 7.5 };
const STACK = { x: BASE.x - 0.95, z: BASE.z + 0.1, s: 9.4 };
const PILE = { x: BASE.x + 1.75, z: BASE.z + 0.55, s: 4.3 };

// Camera: the bearing from the target to the camera (0 = due south of it, + = towards the east), the
// elevation and the field of view are fixed per orientation, at the first view (a) and once the copy has
// left (b). Distance and position on screen are solved on resize: see "Framing" below.
const VIEW = {
  portrait: { a: { az: -5, el: 50, fov: 50 }, b: { az: -1, el: 57, fov: 50 } },
  landscape: { a: { az: -6, el: 46, fov: 34 }, b: { az: -2, el: 54, fov: 34 } },
};

const GLSL = /* glsl */ `
uniform sampler2D uAtlas;
vec2 tile(vec2 uv, float col, float row) { uv = clamp(uv, 0.002, 0.998); return vec2((col + uv.x) / 3.0, 1.0 - (row + uv.y) / 2.0); }
`;

/**
 * shared (filled by the DOM half of the entrance, see world.js):
 *   labels  [{ p: province index, el, side: [portrait, landscape] }]   elements moved over their province
 *   onLabel(k, on, first)                                               a label turned on / off
 *   rtl
 */
export function entranceStage(shared) {
  return async (ctx) => {
    const { THREE } = ctx;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 1, 140);
    const v3 = () => new THREE.Vector3();
    const breathe = () => new Promise((r) => requestAnimationFrame(r));      // keep setup out of one long task

    const [atlas, ids, booksGltf, parcelGltf] = await Promise.all([
      ctx.loadTexture(url('./media/atlas.webp'), { srgb: false, anisotropy: 4 }),
      ctx.loadTexture(url('./media/ids.webp'), { srgb: false, mips: false, anisotropy: 1 }),
      ctx.loadGLTF(url('./media/ghadir-books.glb')),
      ctx.loadGLTF(url('./media/ghadir-parcel.glb')),
    ]);
    ids.minFilter = ids.magFilter = THREE.NearestFilter;
    // Both are single-channel data: upload them as R8 (a quarter of the memory and of the upload time),
    // and upload them now, one per frame, rather than all inside the first rendered frame.
    atlas.format = ids.format = THREE.RedFormat;
    await breathe();
    ctx.renderer.initTexture(atlas);
    await breathe();
    ctx.renderer.initTexture(ids);
    await breathe();

    // ---- Data ---------------------------------------------------------------------------------------
    const provinces = GEO.provinces.map(([id, x, y, h], i) => ({ id, i, x: x * U, z: -y * U, y: h * HSCALE, n: PROVINCES[i][1], houses: [] }));
    const rnd = mulberry(7151263);
    const houses = GEO.houses.map(([p, x, y, h], j) => ({ j, p, x: x * U, z: -y * U, y: h * HSCALE, yaw: (rnd() - 0.5) * 1.5, size: 0.86 + rnd() * 0.3 }));
    for (const h of houses) provinces[h.p].houses.push(h);
    const outline = GEO.outline.map((r) => { const o = []; let x = 0, y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; o.push(x * U, -y * U); } return o; });

    // ---- Lights (for the Lambert objects: books, parcels, plinth) -----------------------------------
    scene.add(new THREE.HemisphereLight(0xe2eeff, 0x2a3d6e, 1.3));
    const key = new THREE.DirectionalLight(0xfff1de, 1.9);
    key.position.set(-5, 9, 8);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfeaff, 0.75);
    fill.position.set(7, 4, 9);
    scene.add(fill);
    const rimLight = new THREE.DirectionalLight(0x2cc6b8, 1.0);
    rimLight.position.set(4, 3, -9);
    scene.add(rimLight);

    const uLight = { value: new THREE.Vector3(-0.56, 0.62, -0.55).normalize() };
    const uLit = { value: new Float32Array(32) };
    const uDpr = { value: 1 }, uRes = { value: new THREE.Vector2(1, 1) };

    // ---- Under-glow: the country's blurred silhouette as teal light on the floor below the slab ------
    const halo = (() => {
      const SZ = 256, c = document.createElement('canvas');
      c.width = c.height = SZ;
      const g = c.getContext('2d');
      const px = (v) => (v / (HALF * HALO) * 0.5 + 0.5) * SZ;
      g.fillStyle = '#000'; g.fillRect(0, 0, SZ, SZ);
      g.shadowColor = '#fff'; g.shadowBlur = 24; g.fillStyle = '#fff';
      for (let pass = 0; pass < 2; pass++) {
        g.beginPath();
        for (const r of outline) { for (let i = 0; i < r.length; i += 2) { if (i) g.lineTo(px(r[i]), px(r[i + 1])); else g.moveTo(px(r[i]), px(r[i + 1])); } g.closePath(); }
        g.fill();
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
      return t;
    })();
    {
      const g = new THREE.PlaneGeometry(HALF * 2 * HALO, HALF * 2 * HALO);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.ShaderMaterial({
        uniforms: { uHalo: { value: halo } },
        transparent: true, depthWrite: false, premultipliedAlpha: true,
        vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position.x, ${(-DEPTH - 0.06).toFixed(2)}, position.z, 1.0); }`,
        fragmentShader: /* glsl */ `uniform sampler2D uHalo; varying vec2 vUv;
          void main() { float g = texture2D(uHalo, vUv).r; gl_FragColor = vec4(vec3(0.07, 0.50, 0.52) * g * g * 0.62, 0.0); }`,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = 0;
      scene.add(mesh);
    }

    // ---- The slab's wall: a glowing edge that fades downwards ----------------------------------------
    {
      const pos = [], tt = [], idx = [];
      for (const r of outline) {
        const n = r.length / 2, base = pos.length / 3;
        for (let i = 0; i < n; i++) { pos.push(r[i * 2], 0, r[i * 2 + 1], r[i * 2], 0, r[i * 2 + 1]); tt.push(0, 1); }
        for (let i = 0; i < n; i++) { const a = base + i * 2, b = base + ((i + 1) % n) * 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aT', new THREE.Float32BufferAttribute(tt, 1));
      g.setIndex(idx);
      const m = new THREE.ShaderMaterial({
        transparent: true, side: THREE.DoubleSide,
        vertexShader: /* glsl */ `attribute float aT; varying float vT; void main() { vT = aT; gl_Position = projectionMatrix * viewMatrix * vec4(position.x, -aT * ${DEPTH.toFixed(2)}, position.z, 1.0); }`,
        fragmentShader: /* glsl */ `varying float vT;
          void main() {
            vec3 col = mix(vec3(0.20, 0.86, 0.80), vec3(0.03, 0.11, 0.25), smoothstep(0.0, 0.42, vT));
            gl_FragColor = vec4(col, 1.0 - smoothstep(0.45, 1.0, vT));
          }`,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = 1;
      scene.add(mesh);
    }

    // ---- The relief: one displaced grid, shaded per pixel from the atlas ------------------------------
    {
      const SEG = ctx.isMobile ? 120 : 176, n = SEG + 1;
      const pos = new Float32Array(n * n * 3);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 3; pos[k] = (i / SEG * 2 - 1) * HALF; pos[k + 2] = (j / SEG * 2 - 1) * HALF; }
      const idx = new Uint16Array(SEG * SEG * 6);
      let o = 0;
      for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      const m = new THREE.ShaderMaterial({
        uniforms: { uAtlas: { value: atlas }, uIds: { value: ids }, uLit, uLight },
        transparent: true,
        vertexShader: /* glsl */ `${GLSL}
          varying vec2 vUv; varying float vH;
          void main() {
            vUv = position.xz / ${(HALF * 2).toFixed(1)} + 0.5;
            vH = texture2D(uAtlas, tile(vUv, 0.0, 0.0)).r;
            gl_Position = projectionMatrix * viewMatrix * vec4(position.x, vH * ${HSCALE.toFixed(4)}, position.z, 1.0);
          }`,
        fragmentShader: /* glsl */ `${GLSL}
          uniform sampler2D uIds; uniform float uLit[32]; uniform vec3 uLight;
          varying vec2 vUv; varying float vH;
          const int T = ${TILE};
          float litAt(ivec2 p) {
            p = clamp(p, ivec2(0), ivec2(T - 1));
            return uLit[int(texelFetch(uIds, ivec2(p.x, T - 1 - p.y), 0).r * 255.0 + 0.5)];
          }
          void main() {
            float sd = (texture2D(uAtlas, tile(vUv, 0.0, 1.0)).r - 0.5) * ${(GEO.sdfRange * 2).toFixed(1)};      // texels, + inside
            float w = max(fwidth(sd), 1e-4);
            float alpha = smoothstep(-0.75 * w, 0.75 * w, sd);
            if (alpha < 0.004) discard;

            vec2 n2 = vec2(texture2D(uAtlas, tile(vUv, 1.0, 0.0)).r, texture2D(uAtlas, tile(vUv, 2.0, 0.0)).r) * 2.0 - 1.0;
            vec3 N = normalize(vec3(n2.x, sqrt(max(0.04, 1.0 - dot(n2, n2))), n2.y));
            float d = dot(N, uLight);
            float k = smoothstep(uLight.y - 0.46, uLight.y + 0.34, d);        // shadowed slope .. flat .. facing the light

            // How far this province has been reached (0 dark .. 1 every house lit), blended across borders.
            vec2 f = vUv * float(T) - 0.5; ivec2 i0 = ivec2(floor(f)); vec2 t = fract(f);
            float lit = mix(mix(litAt(i0), litAt(i0 + ivec2(1, 0)), t.x), mix(litAt(i0 + ivec2(0, 1)), litAt(i0 + ivec2(1, 1)), t.x), t.y);

            vec3 dark = mix(vec3(0.021, 0.045, 0.118), vec3(0.066, 0.122, 0.264), k);
            vec3 lite = mix(vec3(0.022, 0.068, 0.162), vec3(0.076, 0.262, 0.385), k);
            vec3 col = mix(dark, lite, lit);
            col += vec3(0.10, 0.50, 0.47) * pow(max(0.0, d - uLight.y) / (1.0 - uLight.y), 1.5) * (0.22 + 0.78 * lit);   // ridges catch the teal light
            col += vec3(0.015, 0.045, 0.07) * vH;

            float bd = texture2D(uAtlas, tile(vUv, 1.0, 1.0)).r * ${GEO.borderRange.toFixed(1)};                 // texels to the nearest province border
            float bw = max(fwidth(bd), 1e-4);
            float line = 1.0 - smoothstep(0.5 * bw, 1.5 * bw, bd);
            col = mix(col, vec3(0.30, 0.66, 0.72), line * mix(0.2, 0.46, lit));

            col += vec3(0.16, 0.80, 0.74) * exp(-max(sd, 0.0) * 0.6) * 0.75;        // the edge of the country glows
            gl_FragColor = vec4(col, alpha);
          }`,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = 2;
      scene.add(mesh);
    }
    await breathe();

    // ---- Glows: one soft warm light per house, one wide haze per province -----------------------------
    const NG = houses.length + provinces.length + 1;                     // + the packing place
    const glowA = new THREE.InstancedBufferAttribute(new Float32Array(NG * 4), 4);      // x, y, z, size
    const glowB = new THREE.InstancedBufferAttribute(new Float32Array(NG * 4), 4);      // r, g, b, strength
    const glowP = new THREE.InstancedBufferAttribute(new Float32Array(NG).fill(1), 1);  // ripple progress (1 = none)
    glowB.setUsage(THREE.DynamicDrawUsage); glowP.setUsage(THREE.DynamicDrawUsage);
    {
      houses.forEach((h, j) => { glowA.setXYZW(j, h.x, h.y + 0.14, h.z, 0.62 * h.size); glowB.setXYZW(j, 1.0, 0.66, 0.26, 0); });
      provinces.forEach((p, i) => { glowA.setXYZW(houses.length + i, p.x, p.y + 0.1, p.z, 0.55 + Math.sqrt(p.n) * 0.075); glowB.setXYZW(houses.length + i, 1.0, 0.60, 0.26, 0); });
      glowA.setXYZW(NG - 1, BASE.x, 0.9, BASE.z, 5.6); glowB.setXYZW(NG - 1, 0.08, 0.50, 0.52, 0.42);
      const g = new THREE.InstancedBufferGeometry();
      const q = quadGeometry(THREE);
      g.setAttribute('position', q.attributes.position); g.setIndex(q.index);
      g.setAttribute('aG', glowA); g.setAttribute('aC', glowB); g.setAttribute('aPulse', glowP);
      g.instanceCount = NG;
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true,
        vertexShader: /* glsl */ `attribute vec4 aG; attribute vec4 aC; attribute float aPulse;
          varying vec2 vP; varying vec4 vC; varying float vPulse;
          void main() {
            vec4 mv = viewMatrix * vec4(aG.xyz, 1.0);
            mv.xy += position.xy * aG.w;
            vP = position.xy; vC = aC; vPulse = aPulse;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `varying vec2 vP; varying vec4 vC; varying float vPulse;
          void main() {
            float d = length(vP);
            float core = exp(-d * d * 4.6);
            float ring = (1.0 - smoothstep(0.0, 0.11, abs(d - 0.12 - vPulse * 0.8))) * (1.0 - vPulse) * (1.0 - vPulse) * step(vPulse, 0.999);
            float a = (core * vC.a + ring * 0.75) * (1.0 - smoothstep(0.82, 1.0, d));
            gl_FragColor = vec4(vC.rgb * a, 0.0);
          }`,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = 3;
      scene.add(mesh);
    }

    // ---- Houses ---------------------------------------------------------------------------------------
    const houseA = new THREE.InstancedBufferAttribute(new Float32Array(houses.length * 4), 4);   // x, y, z, yaw
    const houseB = new THREE.InstancedBufferAttribute(new Float32Array(houses.length * 2), 2);   // size, lit
    houseB.setUsage(THREE.DynamicDrawUsage);
    const uHouse = { value: 0.4 };
    {
      houses.forEach((h, j) => { houseA.setXYZW(j, h.x, h.y - 0.01, h.z, h.yaw); houseB.setXY(j, h.size, 0); });
      const g = new THREE.InstancedBufferGeometry();
      const hg = houseGeometry(THREE);
      g.setAttribute('position', hg.attributes.position); g.setAttribute('normal', hg.attributes.normal); g.setAttribute('aKind', hg.attributes.aKind);
      g.setAttribute('aI', houseA); g.setAttribute('aJ', houseB);
      g.instanceCount = houses.length;
      const m = new THREE.ShaderMaterial({
        uniforms: { uLight, uHouse },
        transparent: true,
        vertexShader: /* glsl */ `attribute float aKind; attribute vec4 aI; attribute vec2 aJ; uniform vec3 uLight; uniform float uHouse;
          varying float vKind; varying float vLit; varying float vShade;
          void main() {
            float c = cos(aI.w), s = sin(aI.w);
            vec3 p = position * aJ.x * uHouse * (0.82 + 0.18 * aJ.y);
            p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
            vec3 n = vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z);
            vShade = 0.5 + 0.5 * dot(n, normalize(vec3(-0.5, 0.7, 0.6)));
            vKind = aKind; vLit = aJ.y;
            gl_Position = projectionMatrix * viewMatrix * vec4(p + aI.xyz, 1.0);
          }`,
        fragmentShader: /* glsl */ `varying float vKind; varying float vLit; varying float vShade;
          void main() {
            float sh = 0.5 + 0.5 * vShade;
            vec3 dark = (vKind < 0.5 ? vec3(0.085, 0.140, 0.285) : (vKind < 1.5 ? vec3(0.120, 0.200, 0.370) : vec3(0.050, 0.090, 0.195))) * (0.7 + 0.3 * sh);
            vec3 lite = vKind < 0.5 ? vec3(1.0, 0.925, 0.78) * (0.72 + 0.28 * sh) : (vKind < 1.5 ? vec3(0.97, 0.44, 0.30) * (0.62 + 0.38 * sh) : vec3(1.0, 0.76, 0.30));
            gl_FragColor = vec4(mix(dark, lite, vLit), 1.0);
          }`,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = 4;
      scene.add(mesh);
    }
    await breathe();

    // ---- The packing place: plinth, book stack, a pile of finished parcels ----------------------------
    const stackGeo = bakeStack(THREE, booksGltf.scene);
    await breathe();
    const parcelGeo = bakeParcel(THREE, parcelGltf.scene);
    await breathe();
    const matte = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
    {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.16, 56), new THREE.MeshLambertMaterial({ color: 0x0f2a57, transparent: true }));
      disc.position.set(BASE.x, -0.08, BASE.z); disc.renderOrder = 5;
      scene.add(disc);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.0, 0.035, 6, 72), new THREE.MeshBasicMaterial({ color: 0x2cc6b8, transparent: true }));
      ring.rotation.x = Math.PI / 2; ring.position.set(BASE.x, 0.0, BASE.z); ring.renderOrder = 5;
      scene.add(ring);
      // Soft contact shadows under the stack and the pile (computed in the shader: a canvas gradient is
      // dithered, and the dither shows when it is stretched this large).
      const shadowMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false,
        vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `varying vec2 vP; void main() { float d = length(vP); gl_FragColor = vec4(0.008, 0.027, 0.086, 0.74 * exp(-d * d * 3.2) * (1.0 - smoothstep(0.8, 1.0, d))); }`,
      });
      for (const [x, z, r] of [[STACK.x, STACK.z, 2.7], [PILE.x, PILE.z, 1.6]]) {
        const sh = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), shadowMat);
        sh.rotation.x = -Math.PI / 2; sh.position.set(x, 0.012, z); sh.renderOrder = 5.5;
        scene.add(sh);
      }
      const stack = new THREE.Mesh(stackGeo, matte);
      stack.position.set(STACK.x, 0, STACK.z); stack.scale.setScalar(STACK.s); stack.rotation.y = 0.5; stack.renderOrder = 6;
      scene.add(stack);
    }
    const stackTop = v3().set(STACK.x, 0.21 * STACK.s + 0.25, STACK.z);
    const pileH = parcelGeo.boundingBox.max.y * PILE.s;
    const start = v3().set(PILE.x, pileH * 2 + 0.35, PILE.z);                // where a parcel takes off

    // Parcels: two resting on the pile + the ones in the air.
    const MAXF = ctx.isMobile ? 26 : 34;
    const parcels = new THREE.InstancedMesh(parcelGeo, matte, MAXF + 2);
    parcels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parcels.frustumCulled = false; parcels.renderOrder = 7;
    scene.add(parcels);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), sc = v3(), ps = v3();
    const setInst = (mesh, i, x, y, z, rx, ry, rz, s) => { e4.set(rx, ry, rz); q4.setFromEuler(e4); m4.compose(ps.set(x, y, z), q4, sc.set(s, s, s)); mesh.setMatrixAt(i, m4); };
    setInst(parcels, 0, PILE.x, 0, PILE.z, 0, 0.35, 0, PILE.s);
    setInst(parcels, 1, PILE.x + 0.08, pileH, PILE.z - 0.05, 0, -0.5, 0, PILE.s * 0.92);

    // Books on their way from the stack into a parcel.
    const MAXB = 8;
    const books = new THREE.InstancedMesh(bookGeometry(THREE), bookMaterial(THREE), MAXB);
    books.material.transparent = true;
    books.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    books.frustumCulled = false; books.renderOrder = 7; books.count = 0;
    const coverCols = COVERS.map((c) => new THREE.Color(c));
    for (let i = 0; i < MAXB; i++) books.setColorAt(i, coverCols[i % coverCols.length]);
    scene.add(books);
    await breathe();

    // ---- Arc trails: one ribbon per house, a light that follows the parcel ----------------------------
    const trailFly = new THREE.InstancedBufferAttribute(new Float32Array(houses.length * 3), 3);   // apex height, head (u of the parcel; < 0 = none), line strength
    trailFly.setUsage(THREE.DynamicDrawUsage);
    {
      const NSEG = 44, pos = [], idx = [];
      for (let k = 0; k <= NSEG; k++) { pos.push(k / NSEG, -1, 0, k / NSEG, 1, 0); if (k) { const i = k * 2; idx.push(i - 2, i - 1, i, i, i - 1, i + 1); } }
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      const ends = new Float32Array(houses.length * 3);
      houses.forEach((h, j) => {
        ends[j * 3] = h.x; ends[j * 3 + 1] = h.y + 0.22; ends[j * 3 + 2] = h.z;
        h.dist = Math.hypot(h.x - start.x, h.z - start.z);
        h.apex = 1.5 + 0.24 * h.dist;
        h.dur = 1.5 + 0.075 * h.dist;
        trailFly.setXYZ(j, h.apex, -1, 0);
      });
      g.setAttribute('aEnd', new THREE.InstancedBufferAttribute(ends, 3));
      g.setAttribute('aFly', trailFly);
      g.instanceCount = houses.length;
      const m = new THREE.ShaderMaterial({
        uniforms: { uStart: { value: start }, uRes, uDpr },
        transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, side: THREE.DoubleSide,
        vertexShader: /* glsl */ `attribute vec3 aEnd; attribute vec3 aFly;
          uniform vec3 uStart; uniform vec2 uRes; uniform float uDpr;
          varying float vSide; varying float vU; varying float vHead; varying float vLine;
          vec3 arc(float u) { vec3 p = mix(uStart, aEnd, u); p.y += aFly.x * 4.0 * u * (1.0 - u); return p; }
          void main() {
            float u = position.x;
            mat4 m = projectionMatrix * viewMatrix;
            vec4 c = m * vec4(arc(u), 1.0), a = m * vec4(arc(max(0.0, u - 0.02)), 1.0), b = m * vec4(arc(min(1.0, u + 0.02)), 1.0);
            vec2 dir = (b.xy / b.w - a.xy / a.w) * uRes;
            dir = length(dir) > 1e-4 ? normalize(dir) : vec2(1.0, 0.0);
            c.xy += vec2(-dir.y, dir.x) * position.y * 7.0 * uDpr * 2.0 / uRes * c.w;
            vSide = position.y; vU = u; vHead = aFly.y; vLine = aFly.z;
            gl_Position = c;
          }`,
        fragmentShader: /* glsl */ `varying float vSide; varying float vU; varying float vHead; varying float vLine;
          void main() {
            float x = abs(vSide) * 7.0;                                     // css px from the centre line
            float core = 1.0 - smoothstep(0.45, 1.3, x);
            float glow = exp(-x * x * 0.12);
            float d = vHead - vU;                                            // how far behind the parcel this point is
            float tail = d > 0.0 ? exp(-d * 3.0) * (1.0 - smoothstep(1.0, 1.55, vHead)) : 0.0;
            float ends = smoothstep(0.0, 0.05, vU) * (1.0 - smoothstep(0.975, 1.0, vU));
            vec3 teal = vec3(0.17, 0.78, 0.72);
            vec3 rgb = teal * core * vLine * 0.13 * smoothstep(0.06, 0.55, vU)                   // the route stays as a faint line
                     + mix(teal, vec3(0.82, 1.0, 0.97), tail * tail) * (core * 1.1 + glow * 0.5) * tail;    // the light behind the parcel
            gl_FragColor = vec4(rgb * ends, 0.0);
          }`,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = 6;
      scene.add(mesh);
    }

    // ---- Delivery order: the lights spread outwards from where most books went -------------------------
    {
      let cx = 0, cz = 0, cw = 0;
      for (const p of provinces.slice(0, 3)) { cx += p.x * p.n; cz += p.z * p.n; cw += p.n; }
      cx /= cw; cz /= cw;
      let far = 0;
      for (const h of houses) { h.r = Math.hypot(h.x - cx, h.z - cz); far = Math.max(far, h.r); }
      for (const h of houses) h.th = clamp(0.03 + 0.86 * Math.pow(h.r / far, 0.9) + (rnd() - 0.5) * 0.1, 0.02, 0.97);
    }
    const level = (p) => lerp(0.4, 1.0, smooth(0.02, 0.74, p));         // share of the houses reached at scroll progress p

    // ---- State -----------------------------------------------------------------------------------------
    // A house: want (should be lit), lit (0..1, eased), fly (a parcel is on its way), head (trail position).
    let progress = 0, time = 0, w = 1, h = 1, portrait = false, queueClock = 0, ambientClock = 0.35;
    const rtl = !!shared.rtl;
    for (const hs of houses) { hs.want = hs.th <= level(0); hs.lit = hs.want ? 1 : 0; hs.line = hs.lit; hs.fly = false; hs.queued = false; hs.t0 = 0; hs.head = -1; hs.pulse = 1; hs.book = -1; }
    // The first frame already has parcels in the air (it is also the poster and the reduced-motion pose).
    {
      const lit0 = houses.filter((x) => x.want).sort((a, b) => b.dist - a.dist);
      const picks = [0.06, 0.22, 0.36, 0.5, 0.63, 0.78, 0.9].map((k) => lit0[Math.floor(k * (lit0.length - 1))]);
      [0.84, 0.3, 0.62, 0.14, 0.46, 0.72, 0.9].forEach((u, i) => { const hs = picks[i]; if (!hs || hs.fly) return; hs.fly = true; hs.t0 = -u * hs.dur; });
    }
    const flightU = (t) => t * (0.55 + 0.45 * t * (3 - 2 * t));      // leaves the pile gently, travels steadily
    const queue = [];
    const launch = (hs, at) => { hs.fly = true; hs.queued = false; hs.t0 = at + 0.42; hs.head = -1; hs.book = at; };

    function step(dt) {
      const still = ctx.reduced;
      const D = level(progress);
      for (const hs of houses) {
        if (hs.th <= D) {
          if (!hs.want) { hs.want = true; if (still) { hs.lit = 1; hs.line = 1; } else if (!hs.fly && !hs.queued) { hs.queued = true; queue.push(hs); } }
        } else if (hs.want && hs.th > D + 0.03) {
          hs.want = false; hs.queued = false;
          if (hs.fly && hs.lit < 0.5) { hs.fly = false; hs.head = -1; }
          if (still) { hs.lit = 0; hs.line = 0; }
        }
      }
      if (still) return;
      // Take-offs are spaced a little, so a fast scroll sends a stream rather than one clump.
      queueClock -= dt;
      while (queue.length && queueClock <= 0) { const hs = queue.shift(); if (hs.queued && hs.want) { launch(hs, time); queueClock += 0.045; } }
      if (!queue.length && queueClock < 0) queueClock = 0;
      // Between scroll moves, parcels keep leaving for homes that are already lit.
      ambientClock -= dt;
      if (ambientClock <= 0) {
        ambientClock = 0.2 + rnd() * 0.24;
        const pool = houses.filter((x) => x.want && x.lit > 0.9 && !x.fly && x.head < 0);
        if (pool.length && houses.reduce((a, x) => a + (x.fly ? 1 : 0), 0) < MAXF - 8) launch(pool[Math.floor(rnd() * pool.length)], time);
      }
      const kLit = 1 - Math.exp(-9 * dt), kLine = 1 - Math.exp(-3 * dt);
      for (const hs of houses) {
        if (hs.fly && time >= hs.t0 + hs.dur) { hs.fly = false; hs.tEnd = time; hs.head = 1; if (hs.want) hs.pulse = 0; hs.landed = true; }
        const target = hs.want && (hs.landed || !hs.fly) && !hs.queued ? 1 : 0;
        hs.lit += (target - hs.lit) * kLit;
        hs.line += ((hs.want && hs.lit > 0.5 ? 1 : 0) - hs.line) * kLine;
        if (hs.pulse < 1) hs.pulse = Math.min(1, hs.pulse + dt / 1.1);
        if (!hs.want) hs.landed = false;
      }
    }

    // ---- Per-frame writes ----------------------------------------------------------------------------------
    const pA = v3(), pB = v3();
    const arc = (hs, u, out) => { out.set(lerp(start.x, hs.x, u), lerp(start.y, hs.y + 0.22, u) + hs.apex * 4 * u * (1 - u), lerp(start.z, hs.z, u)); return out; };
    function paint() {
      let np = 2, nb = 0;
      for (const hs of houses) {
        const j = hs.j;
        // the trail's head: with the parcel while it flies, then it runs out past the end
        let head = -1;
        if (hs.fly) {
          const t = (time - hs.t0) / hs.dur;
          if (t >= 0) {
            const u = flightU(clamp(t));
            head = u;
            if (np < MAXF + 2) {
              arc(hs, u, pA); arc(hs, Math.min(1, u + 0.02), pB);
              const pop = easeOutBack(clamp(t / 0.12)), shrink = 1 - 0.72 * smooth(0.74, 1, u);
              const yaw = Math.atan2(pB.x - pA.x, pB.z - pA.z), pitch = -Math.atan2(pB.y - pA.y, Math.hypot(pB.x - pA.x, pB.z - pA.z)) * 0.6;
              setInst(parcels, np++, pA.x, pA.y, pA.z, pitch, yaw, Math.sin(j * 1.7 + t * 5.0) * 0.22, 2.35 * pop * shrink * parcelK);
            }
          } else if (nb < MAXB && hs.book >= 0) {
            // before take-off: a book leaves the stack and drops into the parcel
            const b = clamp((time - hs.book) / 0.42), e = b * b * (3 - 2 * b);
            const x = lerp(stackTop.x, start.x, e), z = lerp(stackTop.z, start.z, e), y = lerp(stackTop.y, start.y, e) + Math.sin(Math.PI * e) * 1.25;
            books.setColorAt(nb, coverCols[j % coverCols.length]);
            setInst(books, nb++, x, y, z, e * 2.4, 0.5 + e * 3.4, 0.3 * Math.sin(e * 3.14), 1.22 * (1 - 0.5 * e * e));
          }
        } else if (hs.head >= 1) {
          head = 1 + (time - hs.tEnd) / 0.5 * 0.55;
          if (head >= 1.55) { head = -1; hs.head = -1; }
        }
        trailFly.setXYZ(j, hs.apex, head, hs.line);
        houseB.setY(j, hs.lit);
        const flash = (1 - hs.pulse) * (1 - hs.pulse);
        glowB.setW(j, hs.lit * (0.46 + 1.0 * flash));
        glowP.setX(j, hs.pulse);
      }
      for (const p of provinces) {
        let s = 0; for (const hs of p.houses) s += hs.lit;
        p.lit = p.houses.length ? s / p.houses.length : 0;
        uLit.value[p.i + 1] = p.lit;
        glowB.setW(houses.length + p.i, p.lit * 0.1);
      }
      parcels.count = np; books.count = nb;
      parcels.instanceMatrix.needsUpdate = true;
      if (nb) { books.instanceMatrix.needsUpdate = true; if (books.instanceColor) books.instanceColor.needsUpdate = true; }
      trailFly.needsUpdate = true; houseB.needsUpdate = true; glowB.needsUpdate = true; glowP.needsUpdate = true;
    }

    // ---- Framing ---------------------------------------------------------------------------------------------
    // The subject (the map and the packing place) is fitted into the part of the viewport that the copy
    // leaves free: as large as it can be, in the corner opposite the copy. Solved on resize, never per frame.
    const TARGET = v3().set(0.3, 0, 0.4);
    const subject = [];
    for (const r of outline) for (let i = 0; i < r.length; i += 6) subject.push(v3().set(r[i], 0.1, r[i + 1]));
    for (let k = 0; k < 20; k++) subject.push(v3().set(BASE.x + Math.cos(k / 20 * 6.2832) * 3.12, 0, BASE.z + Math.sin(k / 20 * 6.2832) * 3.12));
    subject.push(v3().set(STACK.x, 0.21 * STACK.s + 1.0, STACK.z), v3().set(start.x, start.y + 1.3, start.z));
    const probe = new THREE.PerspectiveCamera(), spx = new Float32Array(subject.length * 2), proj = v3();
    function projectSubject(view, d) {
      const a = view.az * RAD, l = view.el * RAD;
      probe.fov = view.fov; probe.aspect = w / h; probe.near = 1; probe.far = 400; probe.updateProjectionMatrix();
      probe.position.set(TARGET.x + d * Math.sin(a) * Math.cos(l), d * Math.sin(l), TARGET.z + d * Math.cos(a) * Math.cos(l));
      probe.lookAt(TARGET); probe.updateMatrixWorld();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < subject.length; i++) {
        proj.copy(subject[i]).project(probe);
        const x = (proj.x * 0.5 + 0.5) * w, y = (-proj.y * 0.5 + 0.5) * h;
        spx[i * 2] = x; spx[i * 2 + 1] = y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      return { x0, x1, y0, y1 };
    }
    /** V = area the subject may use, C = the copy's box (or null), alignX = -1 left, 0 centre, 1 right. */
    function fit(view, V, C, alignX) {
      const place = (d) => {
        const bb = projectSubject(view, d);
        if (bb.x1 - bb.x0 > V.r - V.l || bb.y1 - bb.y0 > V.b - V.t) return null;
        const tx = alignX > 0 ? V.r - bb.x1 : alignX < 0 ? V.l - bb.x0 : (V.l + V.r) / 2 - (bb.x0 + bb.x1) / 2;
        const tyC = (V.t + V.b) / 2 - (bb.y0 + bb.y1) / 2, tyT = V.t - bb.y0;
        const hit = (ty) => {
          if (!C) return false;
          for (let i = 0; i < subject.length; i++) { const x = spx[i * 2] + tx, y = spx[i * 2 + 1] + ty; if (x > C.l && x < C.r && y > C.t && y < C.b) return true; }
          return false;
        };
        if (!hit(tyC)) return { d, tx, ty: tyC };              // centred in the free height
        if (hit(tyT)) return null;                             // does not even fit against the top
        let lo = tyT, hi = tyC;                                // otherwise: as low as it goes without touching the copy
        for (let k = 0; k < 10; k++) { const mid = (lo + hi) / 2; if (hit(mid)) hi = mid; else lo = mid; }
        return { d, tx, ty: lo };
      };
      let lo = 10, hi = 160, best = place(hi);
      for (let k = 0; k < 16; k++) { const mid = (lo + hi) / 2, r = place(mid); if (r) { best = r; hi = mid; } else lo = mid; }
      return best || { d: 60, tx: 0, ty: 0 };
    }
    let fitA = { d: 45, tx: 0, ty: 0 }, fitB = { d: 45, tx: 0, ty: 0 };
    function frame() {
      const set = portrait ? VIEW.portrait : VIEW.landscape;
      const c = shared.measure ? shared.measure() : null;
      const bar = 74, gap = 18;
      let V, C = null, align = 0;
      if (portrait) {
        V = { l: 10, r: w - 10, t: bar, b: h - 24 };
        if (c) C = { l: -1, r: w + 1, t: c.t - gap, b: h + 1 };
      } else {
        // the scene keeps to the side away from the copy
        V = rtl ? { l: 22, r: w * 0.72, t: bar, b: h - 30 } : { l: w * 0.28, r: w - 22, t: bar, b: h - 30 };
        align = rtl ? -1 : 1;
        if (c) C = rtl ? { l: c.l - gap * 1.6, r: w + 1, t: c.t - gap, b: h + 1 } : { l: -1, r: c.r + gap * 1.6, t: c.t - gap, b: h + 1 };
      }
      fitA = fit(set.a, V, C, align);
      // once the copy has left: the whole scene, centred above the legend
      fitB = fit(set.b, { l: w * (portrait ? 0.03 : 0.08), r: w * (portrait ? 0.97 : 0.92), t: bar + 6, b: h - (portrait ? 84 : 70) }, null, 0);
    }

    // ---- Camera ------------------------------------------------------------------------------------------------
    const ptr = { x: 0, y: 0 };
    let lastKey = '', parcelK = 1;
    const ease = (x) => x * x * (3 - 2 * x);
    function placeCamera(dt) {
      const set = portrait ? VIEW.portrait : VIEW.landscape, A = set.a, B = set.b;
      const e = ease(clamp(progress / 0.9));
      let az = lerp(A.az, B.az, e), el = lerp(A.el, B.el, e);
      const d = lerp(fitA.d, fitB.d, e);
      if (!ctx.reduced) {
        const k = 1 - Math.exp(-3 * dt);
        ptr.x += ((ctx.pointer.inside ? ctx.pointer.x : 0) - ptr.x) * k; ptr.y += ((ctx.pointer.inside ? ctx.pointer.y : 0) - ptr.y) * k;
        az += Math.sin(time * 0.13) * 1.2 - ptr.x * 2.2;
        el += Math.sin(time * 0.097) * 0.45 + ptr.y * 1.1;
      }
      const a = az * RAD, l = el * RAD;
      camera.position.set(TARGET.x + d * Math.sin(a) * Math.cos(l), d * Math.sin(l), TARGET.z + d * Math.cos(a) * Math.cos(l));
      camera.lookAt(TARGET);
      const fov = lerp(A.fov, B.fov, e), tx = lerp(fitA.tx, fitB.tx, e), ty = lerp(fitA.ty, fitB.ty, e);
      const key2 = `${fov.toFixed(3)}|${tx.toFixed(2)}|${ty.toFixed(2)}|${w}|${h}`;
      if (key2 !== lastKey) { lastKey = key2; camera.fov = fov; camera.aspect = w / h; camera.setViewOffset(w, h, -tx, -ty, w, h); }
      camera.updateMatrixWorld();
    }

    // ---- Province names over the map -----------------------------------------------------------------------------
    const labels = (shared.labels || []).map((l) => { const p = provinces[l.p]; return { ...l, prov: p, pos: v3().set(p.x, p.y + 0.3, p.z), on: null, x: NaN, y: NaN, seen: false }; });
    function placeLabels() {
      for (let k = 0; k < labels.length; k++) {
        const l = labels[k];
        proj.copy(l.pos).project(camera);
        const x = (proj.x * 0.5 + 0.5) * w, y = (-proj.y * 0.5 + 0.5) * h;
        const on = l.prov.lit > 0.45 && proj.z < 1 && x > 8 && x < w - 8 && y > 60 && y < h - 8;
        if (on !== l.on) { const first = l.on === null; l.on = on; if (shared.onLabel) shared.onLabel(k, on, first); }
        if (on && !(Math.abs(x - l.x) <= 0.05 && Math.abs(y - l.y) <= 0.05)) { l.x = x; l.y = y; l.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; }
      }
    }

    return {
      scene, camera,
      resize(nw, nh, dpr) {
        w = nw; h = nh; portrait = nh > nw * 1.05;
        uRes.value.set(nw * dpr, nh * dpr); uDpr.value = dpr;
        // Phones show the map small: houses and parcels are drawn a little larger there so they still read.
        uHouse.value = portrait ? 0.44 : 0.36;
        parcelK = portrait ? 1.12 : 0.9;
        shared.refit = () => { if (w > 1) { frame(); lastKey = ''; ctx.invalidate(); } };
        lastKey = '';
        frame();
      },
      setProgress(p) { progress = p; },
      update(dt) {
        if (!ctx.reduced) time += dt;
        step(dt);
        paint();
        placeCamera(dt);
        placeLabels();
        return true;
      },
      dispose() { atlas.dispose(); ids.dispose(); halo.dispose(); },
    };
  };
}
