// Pourvan entrance: a segment of the globe centred between the Caspian and the Pamirs, with the trade
// routes running from Iran and the Gulf into Central Asia.
//
// Everything is built in code on the shared renderer:
//   - coastlines, lake shores and borders come from media/geo.js (Natural Earth, public domain);
//   - media/atlas.webp is one grayscale sheet of four 1024 px tiles baked offline from the same boundaries
//     and from NOAA's ETOPO1 Global Relief Model (public domain; a 4 arc-minute subset fetched from NOAA
//     CoastWatch ERDDAP, dataset etopo180): terrain normal x | normal y / height | distance to the coast;
//   - routes, city markers and the commodity tokens (barrel, ingots, pellets) are procedural.
import GEO from './media/geo.js';

const url = (p) => new URL(p, import.meta.url).href;
const RAD = Math.PI / 180;
const R = 10;                       // globe radius in world units (1 radian of arc = 10 units)
const EXT = GEO.ext * RAD;          // half-extent of the baked square, radians of arc
const RELIEF = 0.21;                // world height of the atlas' highest terrain (6 500 m, about 20x exaggerated)
const [C_LON, C_LAT] = GEO.centre;
const SIN0 = Math.sin(C_LAT * RAD), COS0 = Math.cos(C_LAT * RAD);

const COPPER = '#E3945F', CHALK = '#F1F5F3';
const TOKEN_POW = 0.66;             // tokens grow with distance^0.66: far ones stay readable, near ones do not take over

/** Longitude / latitude (degrees) -> plane coordinates in radians of arc from the centre: [x east, z south]. */
function project(lon, lat) {
  const l = (lon - C_LON) * RAD, p = lat * RAD;
  const sp = Math.sin(p), cp = Math.cos(p), cl = Math.cos(l);
  const c = Math.acos(Math.min(1, Math.max(-1, SIN0 * sp + COS0 * cp * cl)));
  const k = c < 1e-9 ? 1 : c / Math.sin(c);
  return [k * cp * Math.sin(l), -k * (COS0 * sp - SIN0 * cp * cl)];
}
/** Plane coordinates + height above the surface -> position on the globe segment (its top sits at the origin). */
function bend(qx, qz, h, out) {
  const r = Math.hypot(qx, qz), s = r > 1e-9 ? Math.sin(r) / r : 1, c = Math.cos(r);
  return out.set(qx * s * (R + h), c * (R + h) - R, qz * s * (R + h));
}
function normalAt(qx, qz, out) {
  const r = Math.hypot(qx, qz), s = r > 1e-9 ? Math.sin(r) / r : 1;
  return out.set(qx * s, Math.cos(r), qz * s);
}

const GLSL = /* glsl */ `
const float R = 10.0;
const float EXT = ${EXT.toFixed(7)};
uniform sampler2D uAtlas;
vec3 bendN(vec2 q) { float r = length(q); vec2 d = r > 1e-6 ? q / r : vec2(0.0); float s = sin(r); return vec3(d.x * s, cos(r), d.y * s); }
vec3 bend(vec2 q, float h) { return bendN(q) * (R + h) - vec3(0.0, R, 0.0); }
vec2 tile(vec2 q, float col, float row) { vec2 uv = clamp(q / (2.0 * EXT) + 0.5, 0.001, 0.999); return vec2((col + uv.x) * 0.5, 1.0 - (row + uv.y) * 0.5); }
float heightAt(vec2 q) { return texture2D(uAtlas, tile(q, 0.0, 1.0)).r * ${RELIEF.toFixed(3)}; }
float rimFade(vec2 q) { return 1.0 - smoothstep(EXT * 0.76, EXT * 0.985, length(q)); }
`;

// Routes: from, to, sideways bow (share of the length; + bends to the right of travel), token kind
// (0 drum = petrochemicals, 1 plates = metals, 2 produce = food), starting phase. The destinations sit
// in the markets the live site names: Turkmenistan, Tajikistan, Uzbekistan, Kazakhstan, Kyrgyzstan,
// Afghanistan and Russia.
const ROUTES = [
  ['bnd', 'dus', 0.1, 0, 0.3],
  ['bnd', 'tas', -0.05, 1, 0.74],
  ['bnd', 'alm', 0.17, 2, 0.52],
  ['bnd', 'ash', 0.1, 2, 0.08],
  ['bnd', 'thr', -0.16, 1, 0.9],
  ['thr', 'ask', -0.12, 0, 0.62],
  ['bnd', 'kbl', 0.16, 2, 0.36],
  ['thr', 'akt', 0.12, 1, 0.2],
  ['thr', 'ast', -0.06, 0, 0.42],
  ['thr', 'bis', -0.15, 2, 0.0],
];
const HUBS = ['bnd', 'thr'];

// Camera keys (orbit around a point on the ground): target lon / lat, bearing from the target to the
// camera (180 = camera due south), elevation above the horizon, distance, field of view, and where the
// target sits on screen (ox / oy as shares of the viewport; + = right / down).
const CAM = {
  portrait: {
    a: { lon: 60.8, lat: 35.2, az: 197, el: 34, d: 8.3, fov: 46, ox: 0, oy: -0.175 },
    b: { lon: 63.4, lat: 39.6, az: 180, el: 66, d: 17.4, fov: 40, ox: 0, oy: 0.0 },
  },
  landscape: {
    a: { lon: 61.5, lat: 35.5, az: 203, el: 27, d: 6.6, fov: 34, ox: 0.17, oy: -0.02 },
    b: { lon: 63.4, lat: 39.4, az: 180, el: 60, d: 10.9, fov: 32, ox: 0, oy: 0.01 },
  },
};

export async function entranceStage(ctx, shared = {}) {
  const { THREE } = ctx;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.4, 90);
  const v3 = () => new THREE.Vector3();

  const atlas = await ctx.loadTexture(url('./media/atlas.webp'), { srgb: false, anisotropy: 4 });
  await new Promise((r) => requestAnimationFrame(r));      // keep setup out of one long task

  // ---- Boundaries -------------------------------------------------------------------------------
  const arcs = GEO.arcs.map((a) => {
    const o = new Float32Array(a.length);
    let x = 0, y = 0;
    for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o[i] = x * GEO.unit; o[i + 1] = -y * GEO.unit; }
    return o;
  });
  const cityQ = {};
  for (const id in GEO.cities) { const [x, y, h] = GEO.cities[id]; cityQ[id] = { x: x * GEO.unit, z: -y * GEO.unit, h: h * RELIEF }; }
  // Two cities the baked set does not carry: [longitude, latitude, height as a share of the relief].
  for (const [id, lon, lat, hh] of [['kbl', 69.17, 34.53, 0.277], ['ask', 48.03, 46.35, 0]]) { const [x, z] = project(lon, lat); cityQ[id] = { x, z, h: hh * RELIEF }; }

  // Tint mask for the countries in focus (red = the buyers' markets, green = Iran), drawn from the same arcs.
  const mask = (() => {
    const S = 512, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    const px = (v) => (v / EXT * 0.5 + 0.5) * S;
    const trace = (id) => {
      for (const ring of GEO.focus[id]) {
        let first = true;
        for (const ref of ring) {
          const rev = ref < 0, a = arcs[rev ? ~ref : ref], n = a.length / 2;
          for (let k = 0; k < n; k++) {
            const i = (rev ? n - 1 - k : k) * 2;
            if (first) { g.moveTo(px(a[i]), px(a[i + 1])); first = false; } else g.lineTo(px(a[i]), px(a[i + 1]));
          }
        }
        g.closePath();
      }
    };
    g.beginPath(); for (const id in GEO.focus) if (id !== 'IR' && id !== 'AZ') trace(id);
    g.fillStyle = '#f00'; g.fill();
    g.beginPath(); trace('IR');
    g.fillStyle = '#0f0'; g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace;
    t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return t;
  })();

  // ---- Terrain: one displaced grid, shaded per pixel from the atlas ------------------------------
  const uCam = { value: v3() };
  const uLight = { value: new THREE.Vector3(-0.56, 0.6, -0.57).normalize() };
  {
    const SEG = ctx.isMobile ? 128 : 184, n = SEG + 1;
    const pos = new Float32Array(n * n * 3);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 3; pos[k] = (i / SEG * 2 - 1) * EXT; pos[k + 2] = (j / SEG * 2 - 1) * EXT; }
    const idx = [];
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      const cx = ((i + 0.5) / SEG * 2 - 1), cz = ((j + 0.5) / SEG * 2 - 1);
      if (Math.hypot(cx, cz) > 1.02) continue;                // outside the rim: never visible
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(n * n > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: atlas }, uMask: { value: mask }, uCam, uLight },
      transparent: true,
      vertexShader: /* glsl */ `${GLSL}
        varying vec2 vQ; varying vec3 vP;
        void main() { vQ = position.xz; vP = bend(vQ, heightAt(vQ)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: /* glsl */ `${GLSL}
        uniform sampler2D uMask; uniform vec3 uCam; uniform vec3 uLight;
        varying vec2 vQ; varying vec3 vP;
        const vec3 SEA = vec3(0.036, 0.118, 0.100);
        const vec3 LAND = vec3(0.082, 0.228, 0.196);
        const vec3 LAND_FOCUS = vec3(0.128, 0.330, 0.284);
        const vec3 HAZE = vec3(0.250, 0.520, 0.450);
        float lineAt(float x, float at, float w) { return 1.0 - smoothstep(0.0, w * 1.25, abs(x - at)); }
        void main() {
          float fade = rimFade(vQ);
          if (fade < 0.004) discard;
          float r = length(vQ);
          vec2 uv = vQ / (2.0 * EXT) + 0.5;
          float sd = (texture2D(uAtlas, tile(vQ, 1.0, 1.0)).r - 0.5) * 48.0;      // px of the 1024 tile, + = land
          float w = max(fwidth(sd), 1e-4);
          float land = smoothstep(-w * 0.75, w * 0.75, sd);

          // Terrain normal from the atlas, moved into the globe's local frame.
          vec2 nxy = vec2(texture2D(uAtlas, tile(vQ, 0.0, 0.0)).r, texture2D(uAtlas, tile(vQ, 1.0, 0.0)).r) * 2.0 - 1.0;
          vec3 N0 = bendN(vQ);
          vec2 d = r > 1e-5 ? vQ / r : vec2(1.0, 0.0);
          vec3 tr = vec3(d.x * cos(r), -sin(r), d.y * cos(r));
          vec3 ta = vec3(-d.y, 0.0, d.x);
          vec3 N = normalize(N0 * sqrt(max(0.0, 1.0 - dot(nxy, nxy))) + tr * dot(nxy, d) + ta * dot(nxy, vec2(-d.y, d.x)));
          float globe = clamp(dot(N0, uLight), 0.0, 1.0);
          float lit = dot(N, uLight) - dot(N0, uLight);

          vec3 m = texture2D(uMask, vec2(uv.x, 1.0 - uv.y)).rgb;
          vec3 col = mix(LAND, LAND_FOCUS, max(m.r, m.g * 0.62));
          col *= 0.84 + 0.26 * globe;
          col += vec3(0.34, 0.60, 0.52) * max(lit, 0.0) * 0.92;
          col *= 1.0 - 0.9 * clamp(-lit, 0.0, 0.62);
          col += vec3(0.10, 0.22, 0.19) * (1.0 - smoothstep(0.0, 1.9, sd)) * step(0.0, sd);   // a lit edge along the coast

          // Sea: a soft shelf near the land and three fine lines that follow the coast.
          float off = -sd;
          float fine = 1.0 - smoothstep(0.9, 2.4, w);
          float wl = lineAt(off, 3.4, w) * 0.30 + lineAt(off, 7.8, w) * 0.17 + lineAt(off, 13.2, w) * 0.09;
          vec3 sea = SEA * (0.9 + 0.2 * globe) + vec3(0.030, 0.095, 0.082) * exp(-max(off, 0.0) * 0.13) + vec3(0.30, 0.58, 0.50) * wl * fine;
          vec3 color = mix(sea, col, land);

          // Graticule every 10 degrees.
          float sc = sin(r), co = cos(r), yN = -vQ.y;
          float lat = asin(clamp(co * ${SIN0.toFixed(6)} + (r > 1e-6 ? yN * sc * ${COS0.toFixed(6)} / r : 0.0), -1.0, 1.0));
          float lon = atan(vQ.x * sc, r * ${COS0.toFixed(6)} * co - yN * ${SIN0.toFixed(6)} * sc);
          vec2 g = vec2(degrees(lon) + ${C_LON.toFixed(1)}, degrees(lat)) / 10.0;
          vec2 gd = abs(fract(g - 0.5) - 0.5) / max(fwidth(g), 1e-5);
          float grat = 1.0 - clamp(min(gd.x, gd.y), 0.0, 1.0);
          color += vec3(0.46, 0.78, 0.68) * grat * mix(0.085, 0.05, land);

          // Aerial perspective toward the limb.
          vec3 V = normalize(uCam - vP);
          float rim = pow(1.0 - clamp(dot(N0, V), 0.0, 1.0), 2.4);
          color = mix(color, HAZE, rim * 0.72);
          gl_FragColor = vec4(color, fade);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 0;
    scene.add(mesh);
  }
  await new Promise((r) => requestAnimationFrame(r));

  // ---- Routes ------------------------------------------------------------------------------------
  const routes = ROUTES.map(([from, to, bowK, kind, phase], i) => {
    const A = cityQ[from], B = cityQ[to];
    const dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz);
    const px = -dz / len, pz = dx / len, bow = bowK * len;
    const lift = 0.05 + 0.092 * len * R;
    const dur = 6.5 + len * R * 1.75;
    const q = (u, out) => { const s = Math.sin(Math.PI * u); out.x = A.x + dx * u + px * bow * s; out.z = A.z + dz * u + pz * bow * s; return out; };
    const tmp = { x: 0, z: 0 };
    const at = (u, out) => { q(u, tmp); const s = Math.sin(Math.PI * u); return bend(tmp.x, tmp.z, A.h + (B.h - A.h) * u + 0.012 + lift * Math.pow(s, 0.86), out); };
    return { i, to, kind, phase, dur, len, q, at };
  });

  // Hairlines: coasts, borders and the ground track of every route, draped on the relief.
  const uDpr = { value: 1 };
  {
    const pos = [], col = [], idx = [];
    const add = (pts, rgba) => {
      const base = pos.length / 3, n = pts.length / 2;
      for (let k = 0; k < n; k++) { pos.push(pts[k * 2], 0, pts[k * 2 + 1]); col.push(rgba[0], rgba[1], rgba[2], rgba[3]); if (k) idx.push(base + k - 1, base + k); }
    };
    const COAST = [0.82, 0.95, 0.90, 0.62], BORDER = [0.76, 0.92, 0.86, 0.40], TRACK = [0.89, 0.58, 0.37, 0.36];
    arcs.forEach((a, i) => add(a, i < GEO.coast ? COAST : BORDER));
    const t = { x: 0, z: 0 };
    for (const r of routes) { const pts = new Float32Array(98); for (let k = 0; k < 49; k++) { r.q(k / 48, t); pts[k * 2] = t.x; pts[k * 2 + 1] = t.z; } add(pts, TRACK); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 4));
    geo.setIndex(pos.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: atlas }, uDpr },
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `${GLSL}
        attribute vec4 aCol; varying vec4 vCol;
        void main() { vec2 q = position.xz; vCol = vec4(aCol.rgb, aCol.a * rimFade(q)); gl_Position = projectionMatrix * viewMatrix * vec4(bend(q, heightAt(q) + 0.012), 1.0); }`,
      fragmentShader: /* glsl */ `uniform float uDpr; varying vec4 vCol; void main() { gl_FragColor = vec4(vCol.rgb, vCol.a * (0.62 + 0.19 * uDpr)); }`,
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false; lines.renderOrder = 1;
    scene.add(lines);
  }

  // Glowing arcs: camera-facing ribbons with a light that travels from origin to destination.
  const uTime = { value: 0 }, uRes = { value: new THREE.Vector2(1, 1) };
  {
    const N = 72, pos = [], prev = [], next = [], side = [], uu = [], seed = [], idx = [];
    const p = v3(), a = v3(), b = v3();
    routes.forEach((r) => {
      const base = pos.length / 3;
      for (let k = 0; k <= N; k++) {
        const u = k / N;
        r.at(u, p); r.at(Math.max(0, u - 1 / N), a); r.at(Math.min(1, u + 1 / N), b);
        for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); prev.push(a.x, a.y, a.z); next.push(b.x, b.y, b.z); side.push(s); uu.push(u); seed.push(r.phase, 1 / r.dur); }
        if (k) { const i = base + k * 2; idx.push(i - 2, i - 1, i, i, i - 1, i + 1); }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aPrev', new THREE.Float32BufferAttribute(prev, 3));
    geo.setAttribute('aNext', new THREE.Float32BufferAttribute(next, 3));
    geo.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    geo.setAttribute('aU', new THREE.Float32BufferAttribute(uu, 1));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 2));
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime, uRes, uDpr },
      transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aPrev; attribute vec3 aNext; attribute float aSide; attribute float aU; attribute vec2 aSeed;
        uniform vec2 uRes; uniform float uDpr; uniform float uTime;
        varying float vSide; varying float vU; varying float vHead;
        void main() {
          mat4 m = projectionMatrix * viewMatrix;
          vec4 c = m * vec4(position, 1.0), a = m * vec4(aPrev, 1.0), b = m * vec4(aNext, 1.0);
          vec2 dir = (b.xy / b.w - a.xy / a.w) * uRes;
          dir = length(dir) > 1e-4 ? normalize(dir) : vec2(1.0, 0.0);
          float halfW = 7.0 * uDpr;
          c.xy += vec2(-dir.y, dir.x) * aSide * halfW * 2.0 / uRes * c.w;
          vSide = aSide; vU = aU; vHead = fract(aSeed.x + uTime * aSeed.y);
          gl_Position = c;
        }`,
      fragmentShader: /* glsl */ `
        varying float vSide; varying float vU; varying float vHead;
        void main() {
          float x = abs(vSide) * 7.0;                                   // css px from the centre line
          float core = 1.0 - smoothstep(0.6, 1.5, x);
          float glow = exp(-x * x * 0.1);
          float d = vHead - vU; d += step(d, 0.0);                      // how far behind the travelling light this point is
          float tail = exp(-d * 6.5) * smoothstep(0.0, 0.012, d);
          float ends = smoothstep(0.0, 0.03, vU) * (1.0 - smoothstep(0.965, 1.0, vU));
          float a = core * (0.74 + 0.26 * tail) * ends;                // the line itself covers what is behind it (stays copper over green)
          vec3 line = mix(vec3(0.89, 0.58, 0.37), vec3(1.0, 0.88, 0.76), tail);
          vec3 halo = vec3(0.95, 0.46, 0.20) * glow * (0.10 + 0.52 * tail) * ends;   // the halo only adds light
          gl_FragColor = vec4(line * a + halo, a);                     // premultiplied
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 4;
    scene.add(mesh);
  }

  // City markers: a copper dot and a slow ring.
  const cityIds = Object.keys(cityQ).filter((id) => HUBS.includes(id) || ROUTES.some((r) => r[1] === id));
  {
    const pos = [], size = [], seed = [];
    cityIds.forEach((id, i) => { const c = cityQ[id]; pos.push(c.x, 0, c.z); size.push(HUBS.includes(id) ? 1.35 : 1); seed.push((i * 0.37) % 1); });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: atlas }, uTime, uDpr },
      transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true,
      vertexShader: /* glsl */ `${GLSL}
        attribute float aSize; attribute float aSeed; uniform float uDpr; uniform float uTime;
        varying float vT; varying float vS;
        void main() {
          vec2 q = position.xz;
          gl_Position = projectionMatrix * viewMatrix * vec4(bend(q, heightAt(q) + 0.02), 1.0);
          gl_PointSize = 44.0 * uDpr * aSize;
          vT = fract(aSeed + uTime * 0.36); vS = aSize;
        }`,
      fragmentShader: /* glsl */ `
        varying float vT; varying float vS;
        void main() {
          float d = length(gl_PointCoord * 2.0 - 1.0);
          float r0 = 0.17;
          float core = 1.0 - smoothstep(r0 - 0.035, r0 + 0.012, d);
          float sep = (1.0 - smoothstep(r0 + 0.05, r0 + 0.10, d)) * (1.0 - core);            // a dark hairline keeps the dot off the arcs
          float rr = mix(r0, 0.94, vT);
          float ring = (1.0 - smoothstep(0.0, 0.075, abs(d - rr))) * (1.0 - vT) * (1.0 - vT) * 0.8;
          float halo = exp(-d * d * 8.0) * 0.30;
          vec3 gold = vec3(0.89, 0.58, 0.37);
          vec3 rgb = mix(vec3(1.0, 0.88, 0.76), gold, smoothstep(0.0, r0 * 0.9, d)) * core + vec3(0.02, 0.09, 0.07) * sep * 0.8 + gold * (ring * 0.8 + halo);
          gl_FragColor = vec4(rgb, core + sep * 0.8);                                             // premultiplied: ring and halo only add light
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false; pts.renderOrder = 5;
    scene.add(pts);
  }
  await new Promise((r) => requestAnimationFrame(r));

  // ---- Commodity tokens ----------------------------------------------------------------------------
  const matcap = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#6d6a66'; g.fillRect(0, 0, 256, 256);
    let gr = g.createRadialGradient(96, 80, 4, 128, 128, 146);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, '#f6f4ee'); gr.addColorStop(0.62, '#d2cdc2'); gr.addColorStop(0.86, '#a39d92'); gr.addColorStop(1, '#7a756c');
    g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill();
    g.globalCompositeOperation = 'lighter';
    gr = g.createRadialGradient(186, 204, 2, 186, 204, 70);
    gr.addColorStop(0, 'rgba(120,220,190,0.36)'); gr.addColorStop(1, 'rgba(120,220,190,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  /** Merge parts ([geometry, matrix, colour]) into one non-indexed geometry with vertex colours. */
  const merge = (parts) => {
    const P = [], Nn = [], C = [], col = new THREE.Color(), nm = new THREE.Matrix3(), v = v3();
    for (const [g0, m, hex] of parts) {
      const g = g0.index ? g0.toNonIndexed() : g0;
      const pa = g.attributes.position, na = g.attributes.normal;
      col.set(hex); nm.getNormalMatrix(m);
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(m); P.push(v.x, v.y, v.z);
        v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); Nn.push(v.x, v.y, v.z);
        C.push(col.r, col.g, col.b);
      }
      if (g !== g0) g.dispose();
      g0.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    return out;
  };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
  const ingot = () => {                      // a cast bar: trapezoid section, long axis along z, flat shaded
    const w0 = 0.34, w1 = 0.23, h = 0.3, l0 = 0.74, l1 = 0.62;
    const c = [[-w0, 0, -l0], [w0, 0, -l0], [w0, 0, l0], [-w0, 0, l0], [-w1, h, -l1], [w1, h, -l1], [w1, h, l1], [-w1, h, l1]];
    const f = [[0, 1, 2, 3], [7, 6, 5, 4], [4, 5, 1, 0], [6, 7, 3, 2], [5, 6, 2, 1], [7, 4, 0, 3]];
    const P = [];
    for (const [a, b, cc, d] of f) for (const k of [a, b, cc, a, cc, d]) P.push(...c[k]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
    return g;
  };
  const COPPER_D = '#B9683A', STEEL = '#E6ECEA';
  const tokenGeos = [
    merge([                                  // 0: drum (petrochemicals)
      [new THREE.CylinderGeometry(0.4, 0.4, 1.08, 22, 1), M(0, 0, 0), CHALK],
      [new THREE.TorusGeometry(0.405, 0.04, 6, 22), M(0, 0.2, 0, Math.PI / 2), COPPER],
      [new THREE.TorusGeometry(0.405, 0.04, 6, 22), M(0, -0.2, 0, Math.PI / 2), COPPER],
      [new THREE.TorusGeometry(0.385, 0.045, 6, 22), M(0, 0.52, 0, Math.PI / 2), COPPER_D],
      [new THREE.TorusGeometry(0.385, 0.045, 6, 22), M(0, -0.52, 0, Math.PI / 2), COPPER_D],
    ]),
    merge([                                  // 1: cathode plates (metals)
      [ingot(), M(-0.31, -0.26, 0, 0, 0, 0, 0.84), COPPER], [ingot(), M(0.31, -0.26, 0, 0, 0, 0, 0.84), COPPER], [ingot(), M(0, 0.0, 0, 0, 0, 0, 0.84), COPPER_D],
    ]),
    merge([                                  // 2: produce (food and agriculture)
      [new THREE.IcosahedronGeometry(0.3, 2), M(-0.29, -0.2, 0.17), CHALK], [new THREE.IcosahedronGeometry(0.3, 2), M(0.29, -0.2, 0.17), CHALK],
      [new THREE.IcosahedronGeometry(0.3, 2), M(0, -0.2, -0.33), CHALK], [new THREE.IcosahedronGeometry(0.3, 2), M(0, 0.28, 0), COPPER],
    ]),
  ];
  // 3: a shipping container, sent along a route when the visitor taps its city.
  const containerGeo = (() => {
    const parts = [[new THREE.BoxGeometry(0.62, 0.62, 1.5), M(0, 0, 0), COPPER]];
    for (let i = -3; i <= 3; i++) parts.push([new THREE.BoxGeometry(0.66, 0.5, 0.05), M(0, 0, i * 0.2), COPPER_D]);
    parts.push([new THREE.BoxGeometry(0.5, 0.5, 0.04), M(0, 0, 0.76), CHALK]);
    return merge(parts);
  })();
  const tokenMat = new THREE.MeshMatcapMaterial({ matcap, vertexColors: true });
  const byKind = [0, 1, 2].map((k) => routes.filter((r) => r.kind === k));
  const tokens = byKind.map((list, k) => {
    const m = new THREE.InstancedMesh(tokenGeos[k], tokenMat, list.length);
    m.frustumCulled = false; m.renderOrder = 6;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m);
    return m;
  });
  // Containers the visitor sends: up to SENDS on the way at once.
  const SENDS = 4, sends = [];
  const sent = new THREE.InstancedMesh(containerGeo, tokenMat, SENDS);
  sent.frustumCulled = false; sent.renderOrder = 7; sent.count = 0;
  sent.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(sent);
  // Soft contact shadows, draped on the relief under every token.
  const shadowAttr = new THREE.InstancedBufferAttribute(new Float32Array((routes.length + SENDS) * 4), 4);
  shadowAttr.setUsage(THREE.DynamicDrawUsage);
  {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    g.setAttribute('aInst', shadowAttr);
    g.instanceCount = routes.length + SENDS;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: atlas } },
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `${GLSL}
        attribute vec4 aInst; varying vec2 vC; varying float vA;
        void main() { vC = position.xz; vA = aInst.w; vec2 q = aInst.xy + position.xz * aInst.z; gl_Position = projectionMatrix * viewMatrix * vec4(bend(q, heightAt(q) + 0.016), 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vC; varying float vA; void main() { float d = length(vC); gl_FragColor = vec4(0.008, 0.045, 0.036, exp(-d * d * 3.4) * (1.0 - smoothstep(0.8, 1.0, d)) * vA); }`,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 2;
    scene.add(mesh);
  }

  // A thin glow where the segment meets the sky.
  {
    const g = new THREE.SphereGeometry(R * 1.022, 96, 40, 0, Math.PI * 2, 0, 1.25);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uCam },
      transparent: true, depthWrite: false, side: THREE.BackSide, premultipliedAlpha: true,
      vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vP; void main() { vN = normalize(position); vP = position - vec3(0.0, ${R.toFixed(1)}, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCam; varying vec3 vN; varying vec3 vP;
        void main() {
          vec3 V = normalize(uCam - vP);
          float k = pow(clamp(-dot(normalize(vN), V) / 0.2, 0.0, 1.0), 1.7);                        // strongest at the limb, gone at the outer edge
          float away = 1.0 - smoothstep(0.50, 0.86, acos(clamp(normalize(vN).y, -1.0, 1.0)));     // fades with the segment
          gl_FragColor = vec4(vec3(0.22, 0.56, 0.47) * k * away * 0.9, 0.0);
        }`,
    });
    const shell = new THREE.Mesh(g, mat);
    shell.frustumCulled = false; shell.renderOrder = 3;
    scene.add(shell);
  }

  // ---- Camera ------------------------------------------------------------------------------------------
  // Time starts at T0 for everyone. Visitors who prefer no motion stay on that frame, and the posters are
  // captured on it too, so the live scene takes over from the poster without a jump.
  const T0 = 3.2;
  let w = 1, h = 1, portrait = false, progress = 0, time = T0, clock = 0, tokenK = 0.05;
  const rtl = !!shared.rtl;
  const P0 = v3(), east = v3(), north = v3(), up = v3(), hdir = v3(), tmpA = v3(), tmpB = v3(), tmpC = v3();
  const ease = (x) => x * x * (3 - 2 * x);
  const mix = (a, b, t) => a + (b - a) * t;
  const ptr = { x: 0, y: 0 };
  let lastKey = '';
  function placeCamera(dt) {
    const set = portrait ? CAM.portrait : CAM.landscape;
    const A = set.a, B = set.b;
    const e = ease(progress), eh = ease(Math.min(1, progress * 1.25));       // the lift leads, the turn follows
    const lon = mix(A.lon, B.lon, e), lat = mix(A.lat, B.lat, e);
    let az = mix(A.az, B.az, e), el = mix(A.el, B.el, eh);
    const d = Math.exp(mix(Math.log(A.d), Math.log(B.d), eh));
    if (!ctx.reduced) {
      const k = 1 - Math.exp(-3 * dt);
      ptr.x += ((ctx.pointer.inside ? ctx.pointer.x : 0) - ptr.x) * k; ptr.y += ((ctx.pointer.inside ? ctx.pointer.y : 0) - ptr.y) * k;
      az += Math.sin((time - T0) * 0.11) * 0.9 * (1 - e * 0.6) - ptr.x * 2.2;
      el += Math.sin((time - T0) * 0.083) * 0.35 + ptr.y * 1.1;
    }
    const [qx, qz] = project(lon, lat);
    bend(qx, qz, 0, P0); normalAt(qx, qz, up);
    bend(qx + 1e-3, qz, 0, east).sub(P0).normalize();
    bend(qx, qz - 1e-3, 0, north).sub(P0).normalize();
    const a = az * RAD, l = el * RAD;
    hdir.copy(east).multiplyScalar(Math.sin(a)).addScaledVector(north, Math.cos(a));
    camera.position.copy(P0).addScaledVector(hdir, d * Math.cos(l)).addScaledVector(up, d * Math.sin(l));
    camera.up.copy(up).multiplyScalar(Math.cos(l)).addScaledVector(hdir, -Math.sin(l));
    camera.lookAt(P0);
    const fov = mix(A.fov, B.fov, e), ox = mix(A.ox, B.ox, e) * (rtl ? -1 : 1), oy = mix(A.oy, B.oy, e);
    const key = `${fov.toFixed(3)}|${ox.toFixed(4)}|${oy.toFixed(4)}|${w}|${h}`;
    if (key !== lastKey) {
      lastKey = key;
      camera.fov = fov; camera.aspect = w / h;
      camera.setViewOffset(w, h, -ox * w, -oy * h, w, h);       // also updates the projection matrix
    }
    camera.updateMatrixWorld();
    uCam.value.copy(camera.position);
  }

  // ---- Per-frame: tokens, shadows, labels -----------------------------------------------------------------
  const mat4 = new THREE.Matrix4(), bx = v3(), by = v3(), bz = v3(), pos = v3(), q = { x: 0, z: 0 };
  function placeTokens() {
    const counters = [0, 0, 0];
    routes.forEach((r, i) => {
      const u = ((r.phase + time / r.dur) % 1 + 1) % 1;
      const grow = Math.min(1, u / 0.06) * Math.min(1, (1 - u) / 0.07);
      r.at(u, pos);
      const size = tokenK * Math.pow(pos.distanceTo(camera.position), TOKEN_POW);
      const s = size * (0.25 + 0.75 * ease(Math.max(0, Math.min(1, grow)))); r.at(Math.min(1, u + 0.01), tmpA); r.at(Math.max(0, u - 0.01), tmpB);
      bz.copy(tmpA).sub(tmpB).normalize();
      r.q(u, q); normalAt(q.x, q.z, by);
      by.addScaledVector(bz, -by.dot(bz)).normalize();
      bx.crossVectors(by, bz);
      pos.addScaledVector(by, s * 0.62);
      mat4.makeBasis(bx, by, bz).scale(tmpC.set(s, s, s)).setPosition(pos);
      tokens[r.kind].setMatrixAt(counters[r.kind]++, mat4);
      const lift = Math.sin(Math.PI * u);
      shadowAttr.setXYZW(i, q.x, q.z, (size * (0.9 + lift * 1.5)) / R, (0.5 - 0.3 * lift) * grow);
    });
    // Sent containers: one trip each, eased out of the origin and into the destination.
    let n = 0;
    for (let k = sends.length - 1; k >= 0; k--) {
      const sd = sends[k], r = sd.route;
      const x = (clock - sd.t0) / sd.dur;
      if (x >= 1) { sends.splice(k, 1); if (shared.onArrive) shared.onArrive(sd.to); continue; }
      const u = ease(Math.max(0, x)), grow = Math.min(1, x / 0.08) * Math.min(1, (1 - x) / 0.08);
      r.at(u, pos);
      const size = tokenK * Math.pow(pos.distanceTo(camera.position), TOKEN_POW) * 1.5;
      const s = size * (0.3 + 0.7 * ease(Math.max(0, Math.min(1, grow))));
      r.at(Math.min(1, u + 0.01), tmpA); r.at(Math.max(0, u - 0.01), tmpB);
      bz.copy(tmpA).sub(tmpB).normalize();
      r.q(u, q); normalAt(q.x, q.z, by);
      by.addScaledVector(bz, -by.dot(bz)).normalize();
      bx.crossVectors(by, bz);
      pos.addScaledVector(by, s * 0.5);
      mat4.makeBasis(bx, by, bz).scale(tmpC.set(s, s, s)).setPosition(pos);
      sent.setMatrixAt(n, mat4);
      const lift = Math.sin(Math.PI * u);
      shadowAttr.setXYZW(routes.length + n, q.x, q.z, (size * (1.1 + lift * 1.5)) / R, (0.55 - 0.3 * lift) * grow);
      n++;
    }
    for (let k = n; k < SENDS; k++) shadowAttr.setXYZW(routes.length + k, 0, 0, 0, 0);
    sent.count = n;
    sent.instanceMatrix.needsUpdate = true;
    for (const t of tokens) t.instanceMatrix.needsUpdate = true;
    shadowAttr.needsUpdate = true;
  }
  // The city nearest to a point of the stage (css px), if one is close enough to count as a tap on it.
  function cityAt(x, y) {
    let best = null, bd = 44;
    for (const l of labels) {
      if (!(l.o > 0.5)) continue;
      const d = Math.hypot(x - l.x, y - l.y);
      if (d < bd) { bd = d; best = l.id; }
    }
    return best;
  }
  /** Send a container to a city along its route. Returns false when the city has no route into it. */
  function send(id) {
    const route = routes.find((r) => r.to === id);
    if (!route || sends.length >= SENDS || sends.some((sd) => sd.to === id)) return false;
    sends.push({ route, to: id, t0: clock, dur: ctx.reduced ? 0.01 : 2.2 + route.len * R * 0.5 });
    return true;
  }
  shared.cityAt = cityAt; shared.send = send;

  const labels = (shared.labels || []).map((l) => {
    const c = cityQ[l.id];
    return { ...l, pos: bend(c.x, c.z, c.h + 0.02, v3()), o: -1, x: NaN, y: NaN };
  });
  const proj = v3();
  function placeLabels() {
    for (const l of labels) {
      proj.copy(l.pos).project(camera);
      const x = (proj.x * 0.5 + 0.5) * w, y = (-proj.y * 0.5 + 0.5) * h;
      const from = portrait ? l.fromP : l.fromL;
      let o = Math.max(0, Math.min(1, (progress - from) / 0.12 + (from <= 0 ? 1 : 0)));
      if (proj.z > 1 || x < 10 || x > w - 10 || y < 56 || y > h - 8) o = 0;
      // While the entrance copy is on screen, names stay out of its corner.
      const inCopy = portrait ? y > h * 0.56 : y > h * 0.47 && (rtl ? x > w * 0.52 : x < w * 0.48);
      if (inCopy) o *= ease(Math.max(0, Math.min(1, (progress - 0.5) / 0.3)));
      if (o !== l.o) { l.o = o; l.el.style.opacity = o.toFixed(3); }
      if (o > 0 && !(Math.abs(x - l.x) <= 0.05 && Math.abs(y - l.y) <= 0.05)) { l.x = x; l.y = y; l.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; }
    }
  }

  return {
    scene, camera,
    resize(nw, nh, dpr) {
      w = nw; h = nh; portrait = nh > nw * 1.05;
      uRes.value.set(nw * dpr, nh * dpr); uDpr.value = dpr;
      lastKey = '';
      // Token size: a fixed size on screen in the final (whole network) view.
      const B = (portrait ? CAM.portrait : CAM.landscape).b;
      tokenK = ((portrait ? 20 : 26) * 2 * Math.tan(B.fov * RAD / 2) * B.d / nh) / Math.pow(B.d, TOKEN_POW);
      if (shared.onResize) shared.onResize(portrait);
    },
    setProgress(p) { progress = p; },
    update(dt, now) {
      if (!ctx.reduced) time += dt;
      clock += dt;
      uTime.value = time;
      placeCamera(dt);
      placeTokens();
      placeLabels();
      return true;
    },
    dispose() { atlas.dispose(); mask.dispose(); matcap.dispose(); shared.cityAt = shared.send = null; },
  };
}
