// The CG Nation village's own stage: the wall of new work. The camera stands in front of a wall covered
// edge to edge with the community's real work, cut cell by cell from the captures of the site's own home
// wall (wall-m.webp on phones, wall-d.webp on wider screens), each cell at its own depth. In front of it
// float real cards of the site: gallery tiles with their artist and counters (tiles.webp, /artworks) and
// the works on one artist's profile (works.webp, /pezhmaan3d). Scroll walks the camera along the wall.
//   beat 1  the sculpture (cgnation-bust.js: the world's own bust on a turntable) stands large in front of the
//           far, dim wall and goes from wireframe cage to finished clay as the visitor scrolls; it is whole well
//           before the beat ends. Then the camera rises over it and flies on to the wall
//   beat 2  the wall fills the screen; a tapped work comes forward (the village opens its page card)
//   beat 3  the scene drops to its wireframe, the cards leave, three real phone pages of the current
//           site arrive, and an orange line sweeps down and renders everything again: rebuilt from scratch
// The scene's progress is four equal parts (the three beats and the fork); `seg` below counts from the start of
// beat 2, so the wall's own timeline reads as it always did.
// Budget: 6 draw calls (wall, cards x2, pages + the sculpture's three while it is in view), three textures (four
// with the atlas), no lights, no shadow maps, no post-processing. Everything is unlit shader maths; the wall's breathing is in the vertex shader.
import { ATLAS, clamp, lerp, smooth, damp, media } from '../../worlds/cgnation/data.js';
import { createBust } from './cgnation-bust.js';

const GROUND = '#1A2029', INK = '#EEF1F4', ACCENT = '#FF6B1A';

// ---- Sources: pixel rects of every cell, measured on the captures ------------------------------------------
// The home wall: a grid of square cells (cols / rows are pixel spans), some cells span 2 x 2 (or 2 x 1 where
// the capture ends). cells: [col, row, cols, rows].
const WALL_M = {
  file: 'wall-m.webp', W: 624, H: 2368, shift: 6, copies: [-2, -1, 0, 1, 2],
  cols: [[17, 206], [219, 404], [417, 604]],
  rows: [[9, 196], [211, 395], [408, 595], [607, 795], [807, 992], [1006, 1193], [1207, 1392], [1406, 1591], [1604, 1791], [1804, 1991], [2005, 2190]],
  cells: [[0, 0, 1, 1], [1, 0, 1, 1], [2, 0, 1, 1], [0, 1, 1, 1], [1, 1, 1, 1], [2, 1, 1, 1], [0, 2, 1, 1], [1, 2, 1, 1], [2, 2, 1, 1], [0, 3, 1, 1], [1, 3, 2, 2], [0, 4, 1, 1], [0, 5, 1, 1], [1, 5, 1, 1], [2, 5, 1, 1], [0, 6, 1, 1], [1, 6, 1, 1], [2, 6, 1, 1], [0, 7, 2, 2], [2, 7, 1, 1], [2, 8, 1, 1], [0, 9, 1, 1], [1, 9, 1, 1], [2, 9, 1, 1], [0, 10, 1, 1], [1, 10, 1, 1], [2, 10, 1, 1]],
};
const WALL_D = {
  file: 'wall-d.webp', W: 1200, H: 1433, shift: 4, copies: [-1, 0, 1],
  cols: [[25, 164], [169, 305], [311, 451], [455, 593], [598, 737], [742, 879], [885, 1024], [1028, 1166]],
  rows: [[6, 142], [149, 285], [292, 428], [436, 571], [579, 715], [722, 858], [865, 1002], [1009, 1145], [1152, 1288], [1295, 1432]],
  cells: [[0, 0, 1, 1], [1, 0, 1, 1], [2, 0, 1, 1], [3, 0, 1, 1], [4, 0, 1, 1], [5, 0, 1, 1], [6, 0, 1, 1], [7, 0, 1, 1], [0, 1, 1, 1], [1, 1, 1, 1], [2, 1, 2, 2], [4, 1, 1, 1], [5, 1, 1, 1], [6, 1, 1, 1], [7, 1, 1, 1], [0, 2, 1, 1], [1, 2, 1, 1], [4, 2, 1, 1], [5, 2, 1, 1], [6, 2, 1, 1], [7, 2, 1, 1], [0, 3, 1, 1], [1, 3, 1, 1], [2, 3, 1, 1], [3, 3, 1, 1], [4, 3, 1, 1], [5, 3, 1, 1], [6, 3, 1, 1], [7, 3, 1, 1], [0, 4, 1, 1], [1, 4, 1, 1], [2, 4, 1, 1], [3, 4, 1, 1], [4, 4, 1, 1], [5, 4, 1, 1], [6, 4, 2, 2], [0, 5, 1, 1], [1, 5, 1, 1], [2, 5, 2, 2], [4, 5, 1, 1], [5, 5, 1, 1], [0, 6, 1, 1], [1, 6, 1, 1], [4, 6, 1, 1], [5, 6, 1, 1], [6, 6, 1, 1], [7, 6, 1, 1], [0, 7, 1, 1], [1, 7, 1, 1], [2, 7, 1, 1], [3, 7, 1, 1], [4, 7, 1, 1], [5, 7, 1, 1], [6, 7, 1, 1], [7, 7, 1, 1], [0, 8, 1, 1], [1, 8, 1, 1], [2, 8, 1, 1], [3, 8, 1, 1], [4, 8, 1, 1], [5, 8, 1, 1], [6, 8, 2, 2], [0, 9, 1, 1], [1, 9, 1, 1], [2, 9, 2, 1], [4, 9, 1, 1], [5, 9, 1, 1]],
};
// Sixteen gallery tiles of /artworks (4 x 4, each with its own bar: the artist, likes and views).
const TILES = { file: 'tiles.webp', W: 1296, H: 1296 };
const tileRect = (i) => { const c = i % 4, r = Math.floor(i / 4); return [c * 324 + 3, r * 324 + 3, c * 324 + 321, r * 324 + 321]; };
// The nine works on the artist's profile (3 x 3). Number 5 is "Dreamy Bedroom", the featured work.
const WORKS = { file: 'works.webp', W: 788, H: 610, cols: [[0, 256], [264, 523], [531, 787]], rows: [[0, 197], [205, 404], [412, 609]] };
const workRect = (i) => { const c = WORKS.cols[i % 3], r = WORKS.rows[Math.floor(i / 3)]; return [c[0], r[0], c[1] + 1, r[1] + 1]; };
export const DREAMY = 5;
// Three real phone pages of the current site (the atlas): the wall, one artwork, its artist.
const PAGES = ['m-wall', 'm-artwork', 'm-artist'];

// Camera per orientation. a -> b: the walk of beat 1 (x is mirrored for right-to-left pages).
// page: where the camera stands for the pages of beat 3, relative to their centre (P).
// bust: the sculpture of beat 1, relative to the start of the walk (a): at = where its turntable stands (x, y, z
//   offsets; it is far in front of the wall, so the wall behind it is dim and soft), d = how far the camera
//   stands from it, off = how far to the side the sculpture sits in the picture (world units; the captions own
//   the other side on a wide screen), up = how far above the middle of the picture its centre sits (the captions
//   cover the lower part of a phone), over = how much higher the camera's path arcs on its way to the wall.
const SHOT = {
  portrait: { fov: 60, a: [-0.75, 2.1, 5.9], b: [0.85, -1.6, 5.2], yaw: 10, pitch: -3, P: [0.3, -0.55], page: { h: 2.75, dx: 0, dy: -1.05, z: 7.6 }, fog: [5.4, 12.5], bust: { at: [0.5, -2.45, 2.5], d: 3.6, off: 0, up: 0.68, over: 1.15 } },
  landscape: { fov: 40, a: [-2.6, 1.5, 8.6], b: [2.3, -1.5, 7.4], yaw: 12, pitch: -2, P: [1.2, -0.6], page: { h: 3.05, dx: -2.5, dy: -0.1, z: 9.8 }, fog: [7.8, 18], bust: { at: [1.2, -2.3, 2.6], d: 4.3, off: 0.72, up: 0.1, over: 1.2 } },
};
const BUST_H = 1.7;         // the sculpture's height, world units
const BUST_DONE = 0.72;     // share of beat 1 by which the sculpture is finished (the rest of the beat it turns, whole)
const GAP = 0.07;
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const uvOf = (r, W, H) => [r[0] / W, 1 - r[3] / H, r[2] / W, 1 - r[1] / H];

// One batch of quads = one geometry, one draw call. Each quad: centre, size, uv rect, id, seed, yaw.
function batch(THREE, quads) {
  const n = quads.length;
  const pos = new Float32Array(n * 12), cen = new Float32Array(n * 12), size = new Float32Array(n * 8);
  const uvr = new Float32Array(n * 16), meta = new Float32Array(n * 12);
  const idx = new Uint16Array(n * 6);
  const C = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]];
  quads.forEach((q, i) => {
    for (let k = 0; k < 4; k++) {
      const v = i * 4 + k;
      pos.set([C[k][0], C[k][1], 0], v * 3);
      cen.set([q.x, q.y, q.z], v * 3);
      size.set([q.w, q.h], v * 2);
      uvr.set(q.uv, v * 4);
      meta.set([q.id, q.seed, q.yaw || 0], v * 3);
    }
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aCenter', new THREE.BufferAttribute(cen, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 2));
  geo.setAttribute('aUvR', new THREE.BufferAttribute(uvr, 4));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(meta, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  return geo;
}

// kind 0 = wall cell, 1 = floating card, 2 = page. pad = room around the picture for its soft shadow.
const vert = (kind, pad) => /* glsl */`
  uniform float uTime, uSel, uLift, uOut, uEnter;
  uniform vec2 uCamXY;
  attribute vec3 aCenter, aMeta; attribute vec2 aSize; attribute vec4 aUvR;
  varying vec2 vLocal, vSize; varying vec4 vUvR; varying vec3 vW; varying float vSel;
  void main() {
    vec3 c = aCenter;
    float sel = 1.0 - step(0.5, abs(aMeta.x - uSel));
    ${kind === 0 ? `
    c.z += aMeta.y * 0.3 + 0.045 * sin(uTime * 0.55 + aMeta.y * 40.0) + sel * uLift;` : kind === 1 ? `
    c.z += 0.07 * sin(uTime * 0.5 + aMeta.y * 30.0) + sel * uLift;
    vec2 away = c.xy - uCamXY; away /= max(length(away), 0.3);
    c.xy += away * uOut * 2.4; c.z += uOut * 1.8;` : `
    c.y -= (1.0 - uEnter) * 2.6;`}
    vec2 lc = position.xy * (aSize + ${(pad * 2).toFixed(3)});
    float cy = cos(aMeta.z), sy = sin(aMeta.z);
    vec4 w = modelMatrix * vec4(c + vec3(lc.x * cy, lc.y, -lc.x * sy), 1.0);
    vLocal = lc; vSize = aSize; vUvR = aUvR; vW = w.xyz; vSel = sel;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const frag = (pad) => /* glsl */`
  uniform sampler2D uTex;
  uniform vec3 uGround, uInk, uAccent;
  uniform vec2 uFog, uRes, uTexel;
  uniform float uWire, uSweep, uDim, uAlpha;
  varying vec2 vLocal, vSize; varying vec4 vUvR; varying vec3 vW; varying float vSel;
  float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  void main() {
    float sd = sdBox(vLocal, vSize * 0.5, 0.045);
    float aa = max(fwidth(sd), 1e-4);
    float inside = clamp(0.5 - sd / aa, 0.0, 1.0);
    vec2 t = clamp(vLocal / vSize + 0.5, 0.0, 1.0);
    vec2 uv = mix(vUvR.xy, vUvR.zw, t);
    vec3 c = texture2D(uTex, uv).rgb;
    // A picture light from above, and the darker edge of the canvas.
    c *= 1.05 - 0.22 * smoothstep(0.2, 1.05, length((t - vec2(0.5, 0.8)) * vec2(1.0, 0.8)));
    c = mix(c, c * 0.45, smoothstep(0.03, 0.0, -sd));
    // Wireframe below the sweep: the picture's own edges as thin light lines, its box in the accent.
    float wa = uWire * (1.0 - smoothstep(uSweep - 0.03, uSweep + 0.03, vW.y));
    if (wa > 0.002) {
      vec2 d = uTexel * 1.6;
      float e = length(vec2(lum(texture2D(uTex, uv + vec2(d.x, 0.0)).rgb) - lum(texture2D(uTex, uv - vec2(d.x, 0.0)).rgb),
                            lum(texture2D(uTex, uv + vec2(0.0, d.y)).rgb) - lum(texture2D(uTex, uv - vec2(0.0, d.y)).rgb)));
      vec3 wire = uGround * 0.85 + uInk * smoothstep(0.05, 0.24, e) * 0.5;
      wire = mix(wire, uAccent * 0.95, (1.0 - smoothstep(0.0, aa * 1.6, abs(sd + aa))) * 0.85);
      c = mix(c, wire, wa);
    }
    // The bright line where the render arrives.
    c = mix(c, uAccent * 1.25 + 0.12, uWire * (1.0 - smoothstep(0.0, 0.07, abs(vW.y - uSweep))) * 0.85);
    // A chosen work: the others step back, it gets an accent edge.
    c *= mix(1.0, 0.3, uDim * (1.0 - vSel));
    c = mix(c, uAccent * 1.15, vSel * uDim * (1.0 - smoothstep(0.0, aa * 2.5, abs(sd + aa * 1.5))));
    c = mix(c, uGround, smoothstep(uFog.x, uFog.y, distance(vW, cameraPosition)) * 0.92);
    vec2 q = gl_FragCoord.xy / uRes - 0.5;
    c *= 1.0 - 0.6 * smoothstep(0.3, 0.74, length(q * vec2(1.15, 0.85)));
    float a = inside;
    ${pad > 0 ? `
    c = mix(c, uInk, (1.0 - smoothstep(0.0, aa * 1.5, abs(sd + aa))) * 0.22);
    float sh = (1.0 - smoothstep(-0.04, ${pad.toFixed(3)}, sdBox(vLocal + vec2(0.0, 0.07), vSize * 0.5, 0.08))) * 0.62;
    c = mix(vec3(0.0), c, inside);
    a = inside + sh * (1.0 - inside);` : ''}
    a *= uAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, a);
    #include <colorspace_fragment>
  }`;

export function cgStage(shared) {
  return async function stage(ctx) {
    const { THREE } = ctx;
    const s = shared.rtl ? -1 : 1;
    const sz = ctx.size();
    const portraitAtBuild = sz.h > sz.w * 1.05;
    const WALL = ctx.isMobile ? WALL_M : WALL_D;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 60);

    const [wallTex, tilesTex, worksTex, atlasTex, bust] = await Promise.all([
      ctx.loadTexture(media(WALL.file), { anisotropy: 4 }),
      ctx.loadTexture(media(TILES.file), { anisotropy: 4 }),
      ctx.loadTexture(media(WORKS.file), { anisotropy: 4 }),
      ctx.loadTexture(media(ctx.isMobile ? 'atlas-1k5.webp' : 'atlas-2k.webp'), { anisotropy: 4 }),
      createBust(ctx, { height: BUST_H, accent: ACCENT, side: s }),
    ]);
    scene.add(bust.group);

    // Uniforms every material shares (the texture and its texel size are per material).
    const U = {
      uGround: { value: new THREE.Color(GROUND) }, uInk: { value: new THREE.Color(INK) }, uAccent: { value: new THREE.Color(ACCENT) },
      uFog: { value: new THREE.Vector2(5, 13) }, uRes: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 }, uWire: { value: 0 }, uSweep: { value: 20 }, uDim: { value: 0 }, uSel: { value: -1 },
      uLift: { value: 0 }, uOut: { value: 0 }, uEnter: { value: 0 }, uCamXY: { value: new THREE.Vector2() },
    };
    const material = (kind, tex, w, h, pad, alpha) => new THREE.ShaderMaterial({
      uniforms: { ...U, uTex: { value: tex }, uTexel: { value: new THREE.Vector2(1 / w, 1 / h) }, uAlpha: alpha },
      vertexShader: vert(kind, pad), fragmentShader: frag(pad), side: THREE.DoubleSide,
      transparent: kind > 0, depthWrite: kind === 0, alphaToCoverage: kind === 0,
    });

    // Everything a tap can land on, with its corners for picking: { x, y, z, w, h, yaw, pick }.
    const hits = [];
    let nextId = 0;

    // ---- The wall: copies of the captured wall side by side, each shifted by some rows ------------------
    {
      const { cols, rows, cells, W, H } = WALL;
      const NC = cols.length, NR = rows.length;
      const XL = ctx.isMobile ? 6.5 : 12.5, YL = 8.5;
      const quads = [];
      for (const i of WALL.copies) {
        const shift = (((i * WALL.shift) % NR) + NR) % NR;
        for (let j = -1; j <= 1; j++) {
          cells.forEach(([c0, r0, cw, rh], k) => {
            const x = i * NC + c0 + cw / 2 - NC / 2;
            const y = NR / 2 - (r0 + shift + j * NR + rh / 2);
            if (Math.abs(x) - cw / 2 > XL || Math.abs(y) - rh / 2 > YL) return;
            const px = [cols[c0][0], rows[r0][0], cols[c0 + cw - 1][1] + 1, rows[r0 + rh - 1][1] + 1];
            const id = nextId++;
            const q = { x, y, z: 0, w: cw - GAP, h: rh - GAP, uv: uvOf(px, W, H), id, seed: hash(id + 0.5) };
            quads.push(q);
            hits.push({ ...q, z: q.seed * 0.3, layer: 0, pick: { kind: 'wall', cell: k, id, file: WALL.file, W, H, px } });
          });
        }
      }
      const mesh = new THREE.Mesh(batch(THREE, quads), material(0, wallTex, W, H, 0, { value: 1 }));
      mesh.frustumCulled = false; mesh.renderOrder = 0;
      scene.add(mesh);
    }

    // ---- Floating cards: the real tiles and works, on a loose lattice in front of the wall --------------
    const cardAlpha = { value: 1 };
    {
      const shot = portraitAtBuild ? SHOT.portrait : SHOT.landscape;
      const A = [shot.a[0] * s, shot.a[1]], B = [shot.b[0] * s, shot.b[1]];
      const toPath = (x, y) => {
        const dx = B[0] - A[0], dy = B[1] - A[1];
        const k = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy));
        return Math.hypot(x - A[0] - dx * k, (y - A[1] - dy * k) * (portraitAtBuild ? 0.55 : 1));
      };
      const slots = [];
      for (let r = -3; r <= 3; r++) {
        for (let c = -6; c <= 6; c++) {
          const n = r * 31 + c * 7 + 100;
          const x = (c + (r & 1) * 0.5) * 2.35 + (hash(n) - 0.5) * 0.7, y = r * 2.05 + (hash(n + 3) - 0.5) * 0.6;
          slots.push({ x, y, z: 1.0 + hash(n + 7) * 1.5, d: toPath(x, y) });
        }
      }
      slots.sort((p, q) => p.d - q.d);
      // The featured work first (the slot nearest the walk), then tiles and works in turn.
      const order = [['work', DREAMY]];
      const works = [0, 1, 2, 3, 4, 6, 7, 8];
      for (let i = 0; i < 16; i++) { order.push(['tile', i]); if (i % 2 === 1) order.push(['work', works[(i - 1) / 2]]); }
      const placed = order.map(([kind, cell], i) => {
        const sl = slots[i];
        const isTile = kind === 'tile';
        const px = isTile ? tileRect(cell) : workRect(cell);
        const src = isTile ? TILES : WORKS;
        const w = isTile ? 0.86 : 0.98, h = isTile ? 0.86 : 0.98 * ((px[3] - px[1]) / (px[2] - px[0]));
        const id = nextId++;
        return { x: sl.x, y: sl.y, z: sl.z, w, h, uv: uvOf(px, src.W, src.H), id, seed: hash(id * 1.7), src, pick: { kind, cell, id, file: src.file, W: src.W, H: src.H, px } };
      });
      // Far cards first, so nearer ones (and their shadows) paint over them.
      placed.sort((p, q) => p.z - q.z);
      for (const src of [TILES, WORKS]) {
        const quads = placed.filter((q) => q.src === src);
        const mesh = new THREE.Mesh(batch(THREE, quads), material(1, src === TILES ? tilesTex : worksTex, src.W, src.H, 0.2, cardAlpha));
        mesh.frustumCulled = false; mesh.renderOrder = 1;
        scene.add(mesh);
      }
      for (const q of placed) hits.push({ x: q.x, y: q.y, z: q.z, w: q.w, h: q.h, layer: 1, pick: q.pick });
    }

    // ---- Beat 2: three phone pages of the current site --------------------------------------------------
    const pageAlpha = { value: 0 };
    const pages = new THREE.Group();
    {
      const order = s > 0 ? PAGES : [...PAGES].reverse();
      const quads = order.map((key, i) => {
        const a = ATLAS[key], mid = i === 1;
        const h = mid ? 1 : 0.88, w = h * a.ar;
        const side = i - 1;
        return { x: side * 0.56, y: mid ? 0 : 0.02, z: mid ? 0 : -0.3, w, h, yaw: -side * 0.42, uv: [a.u, 1 - (a.v + a.h), a.u + a.w, 1 - a.v], id: nextId++, seed: 0 };
      });
      quads.sort((p, q) => p.z - q.z);
      const mesh = new THREE.Mesh(batch(THREE, quads), material(2, atlasTex, ctx.isMobile ? 1536 : 2048, ctx.isMobile ? 1536 : 2048, 0.12, pageAlpha));
      mesh.frustumCulled = false; mesh.renderOrder = 2;
      pages.add(mesh);
      scene.add(pages);
    }

    // ---- Camera ------------------------------------------------------------------------------------------
    let W = 1, H = 1, shot = SHOT.portrait, progress = 0, time = 0, dirty = true, sel = -1;
    // The sketch-to-colour sweep (beat 2): its scroll target, and the value shown, which follows the target no
    // faster than one full sweep in SWEEP_MIN seconds, so a fling through the beat still shows the colour coming in.
    const SWEEP_MIN = 1.6;
    let sweepTo = 0, sweepK = 0, fresh = true;
    // The sculpture's render follows its scroll target the same way (never faster than BUST_MIN for the whole
    // climb), so a fling that stops in beat 1 still shows it being finished.
    const BUST_MIN = 1.3;
    let bustTo = 0, bustK = 0;
    const posB = new THREE.Vector3(), dirB = new THREE.Vector3(), dirW = new THREE.Vector3(), bustAt = new THREE.Vector3();
    const ptr = { x: 0, y: 0 };
    const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), v3 = new THREE.Vector3();
    let P = [0, 0];
    function placePages() {
      P = [shot.P[0] * s, shot.P[1]];
      const k = shot.page.h;
      pages.scale.set(k, k, k);
      pages.position.set(P[0], P[1], 2.5);
      // The sculpture stands in front of the start of the walk, off the wall.
      const B = shot.bust;
      bustAt.set((shot.a[0] + B.at[0]) * s, shot.a[1] + B.at[1], shot.a[2] + B.at[2]);
      bust.group.position.copy(bustAt);
      bust.place();
    }
    function pose() {
      const s4 = progress * 4;                 // 0..1 the sculpture, 1..2 the wall, 2..3 the sketch, 3..4 the fork
      const seg = Math.max(0, s4 - 1);
      const e = smooth(0, 1, seg);
      const drift = ctx.reduced ? 0 : 1;
      const dx = Math.sin(time * 0.19) * 0.2 * drift + ptr.x * 0.35, dy = Math.sin(time * 0.13 + 1) * 0.13 * drift - ptr.y * 0.22;
      // Beat 1: the walk along the wall, turned a little so the wall recedes on one side.
      const x1 = lerp(shot.a[0], shot.b[0], e) * s, y1 = lerp(shot.a[1], shot.b[1], e), z1 = lerp(shot.a[2], shot.b[2], e);
      // Beat 2: square in front of the pages.
      const pg = shot.page;
      const x2 = P[0] + pg.dx * s, y2 = P[1] + pg.dy, z2 = pg.z + smooth(2, 3, seg) * 0.6;
      const k = smooth(0.82, 1.3, seg);
      pos.set(lerp(x1, x2, k) + dx, lerp(y1, y2, k) + dy, lerp(z1, z2, k));
      const yaw = (lerp(shot.yaw * s, 0, k) + Math.sin(time * 0.11) * 0.8 * drift) * Math.PI / 180;
      const pitch = lerp(shot.pitch, 0, k) * Math.PI / 180;
      dirW.set(Math.sin(yaw), Math.tan(pitch), -Math.cos(yaw)).normalize();
      // Beat 1: in front of the sculpture. kb = 1 there; from 0.84 of the beat the camera leaves for the wall,
      // climbing over the sculpture (an arc of `over`), which thins out as the camera passes it.
      const kb = 1 - smooth(0.84, 1.1, s4);
      if (kb > 0) {
        const B = shot.bust, mid = bustAt.y + bust.plate + BUST_H * 0.5;
        posB.set(bustAt.x - B.off * s + dx * 0.5, mid - B.up + 0.35 + dy * 0.5, bustAt.z + B.d);
        dirB.set(bustAt.x - B.off * s - posB.x, mid - B.up - posB.y, bustAt.z - posB.z).normalize();
        pos.lerp(posB, kb);
        pos.y += Math.sin(Math.PI * kb) * B.over;
        dirW.lerp(dirB, kb).normalize();
      }
      camera.position.copy(pos);
      camera.lookAt(tgt.copy(pos).add(dirW));
      U.uCamXY.value.set(pos.x, pos.y);
      // The sculpture: its render climbs with the scroll through beat 1, it turns once on its table on the way
      // (and keeps turning slowly by itself), and it is put away once the camera has left it behind.
      bustTo = smooth(0.05, BUST_DONE, s4);
      if (fresh || ctx.reduced) bustK = bustTo;
      bust.fade(smooth(0.12, 0.5, kb));
      if (kb > 0) {
        bust.camera(pos);
        bust.set(bustK);
        bust.turn((0.55 + Math.PI * 2 * smooth(0, 1, clamp(s4)) + time * 0.22 * drift) * s);
      }
      // The cards leave, the scene drops to its wireframe, the pages arrive, the sweep renders it all again.
      U.uOut.value = smooth(0.8, 1.12, seg);
      cardAlpha.value = 1 - smooth(0.86, 1.1, seg);
      U.uWire.value = smooth(0.84, 1.06, seg);
      const enter = smooth(0.86, 1.16, seg);
      U.uEnter.value = enter; pageAlpha.value = enter;
      // The wall turns to its sketch at the end of beat 1, holds it through the first third of beat 2, then the
      // colour sweeps back down over the rest of the beat.
      sweepTo = smooth(1.34, 1.94, seg);
      if (fresh || ctx.reduced) { sweepK = sweepTo; fresh = false; }
      U.uSweep.value = lerp(P[1] + 4.2, P[1] - 6.2, sweepK);
    }

    // Screen corners of a hit (stage pixels), for picking and for the card's starting point.
    const corners = (h) => {
      const out = [];
      for (const [cx, cy] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
        v3.set(h.x + cx * h.w, h.y + cy * h.h, h.z).project(camera);
        out.push([(v3.x + 1) * 0.5 * W, (1 - v3.y) * 0.5 * H, v3.z]);
      }
      return out;
    };
    const inside = (pts, x, y) => {
      let sign = 0;
      for (let i = 0; i < 4; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % 4];
        const cr = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
        if (cr !== 0) { if (sign === 0) sign = Math.sign(cr); else if (Math.sign(cr) !== sign) return false; }
      }
      return true;
    };

    return {
      scene, camera,
      resize(w, h, dpr) {
        W = w; H = h;
        shot = h > w * 1.05 ? SHOT.portrait : SHOT.landscape;
        camera.aspect = w / h; camera.fov = shot.fov; camera.updateProjectionMatrix();
        U.uRes.value.set(w * dpr, h * dpr);
        U.uFog.value.set(shot.fog[0], shot.fog[1]);
        bust.camera(camera.position, dpr);
        placePages(); pose(); dirty = true;
      },
      setProgress(p) { progress = p; pose(); dirty = true; },
      update(dt) {
        const target = sel >= 0 ? 1 : 0;
        const moving = Math.abs(U.uDim.value - target) > 0.002;
        U.uDim.value = ctx.reduced ? target : damp(U.uDim.value, target, 7, dt);
        U.uLift.value = U.uDim.value * 0.9;
        if (ctx.reduced) { const was = dirty || moving; dirty = false; if (was) pose(); return was; }
        time += dt;
        U.uTime.value = time;
        const tx = shared.fine ? shared.px * s : 0, ty = shared.fine ? shared.py : 0;
        ptr.x = damp(ptr.x, tx, 3, dt); ptr.y = damp(ptr.y, ty, 3, dt);
        const step = Math.min(dt, 0.1) / SWEEP_MIN;
        sweepK += clamp(sweepTo - sweepK, -step, step);
        const bstep = Math.min(dt, 0.1) / BUST_MIN;
        bustK += clamp(bustTo - bustK, -bstep, bstep);
        pose();
        return true;
      },
      /** The work under a stage point (front cards first; a tap on a gutter takes the nearest work), or null. */
      pickAt(x, y) {
        camera.updateMatrixWorld();
        let best = null, bestD = 13, bestZ = 9;
        for (const h of hits) {
          if (h.layer === 1 && cardAlpha.value < 0.5) continue;
          const pts = corners(h);
          if (pts.some((p) => p[2] > 1 || p[2] < -1)) continue;
          let d = 0;
          if (!inside(pts, x, y)) {
            const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
            d = Math.hypot(Math.max(Math.min(...xs) - x, 0, x - Math.max(...xs)), Math.max(Math.min(...ys) - y, 0, y - Math.max(...ys)));
            if (d >= bestD) continue;
          }
          const z = pts[0][2] - h.layer * 0.5;
          if (d < bestD || (d === 0 && z < bestZ)) { bestD = d; bestZ = z; best = h; }
        }
        return best ? best.pick : null;
      },
      /** Where a work is on screen (stage pixels). */
      rectOf(pick) {
        const h = pick && hits.find((o) => o.pick.id === pick.id);
        if (!h) return null;
        const pts = corners(h);
        const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
        return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
      },
      select(pick) { sel = pick ? pick.id : -1; if (pick) U.uSel.value = pick.id; ctx.invalidate(); },
    };
  };
}
