// Entrance stage: Austria as a tabletop diorama. Nine extruded state tiles, the western Alps, two
// collection vans on their routes and pickup pins with sacks that hop into the van when it stops.
// Scroll dives from the whole country to a door in Vienna; pointer and drag give a small orbit.
// A tap on the map adds a pickup: a pin drops, a sack appears and the nearest van's route is planned
// again through the new stop (cheapest insertion into the loop, kept inside the country).
// Look: matte toy materials, one warm sun with a real (soft) shadow map, a cool rim light, a haze toward the
// horizon. The stage must be registered with `shadows: true` (js/gl.js), see worlds/pfandbox/world.js.
import { STATES as SRC } from './geo.js';
import { bake, bakeAt, lambert, blobTexture, mulberry, damp, clamp, lerp, smooth } from './three-utils.js';

const S = 0.02; // viewBox unit -> world unit (the country is 20 units wide)
const CX = 500, CY = 257;
const TOP = 0.34; // tile thickness
const X = (vx) => (vx - CX) * S;
const Z = (vy) => (vy - CY) * S;
const media = (f) => new URL(`./media/${f}`, import.meta.url).href;

// Pastel greens, one per state; Vienna is the brand green.
const TILE = {
  Vorarlberg: '#d3e8b9', Tirol: '#b3dfc2', Salzburg: '#cae8c4', Kärnten: '#c3e4ae', Steiermark: '#a9dab4',
  Oberösterreich: '#c9e6b8', Niederösterreich: '#b4deb8', Burgenland: '#d9ebbd', Wien: '#35cd6c',
};

// Routes in viewBox coordinates (closed Catmull-Rom loops).
const MAIN = [[902, 150], [878, 138], [848, 146], [798, 158], [700, 176], [623, 141], [560, 190], [462, 237], [346, 281], [296, 306], [250, 320], [216, 349], [238, 381], [300, 378], [362, 357], [428, 337], [442, 395], [520, 431], [567, 466], [626, 463], [700, 410], [774, 381], [866, 330], [914, 262], [930, 207], [918, 178]];
const WEST = [[30, 297], [27, 335], [52, 371], [100, 374], [138, 363], [160, 338], [150, 313], [100, 318], [62, 301]];

// Pickup stops: [route, vx, vy, items]. 's' = sack, 'c' = crate. The first one is the door in Vienna.
const STOPS = [
  [0, 902, 150, 'scs'], [0, 798, 158, 's'], [0, 623, 141, 'sc'], [0, 462, 237, 'ss'], [0, 216, 349, 's'], [0, 428, 337, 's'],
  [0, 567, 466, 's'], [0, 626, 463, 's'], [0, 774, 381, 'sc'], [0, 866, 330, 's'],
  [1, 30, 297, 'ss'], [1, 138, 363, 's'],
];
// Vienna, hand-placed: the pile in front of a home, in the middle of the brand-green tile.
const DOOR = { pile: [[889, 161], [882, 154], [887, 169]], home: [872, 165], wheel: [923, 149] };

// The Alps: [vx, vy, size, yaw]
const PEAKS = [
  [60, 392, 1.5, 0.4], [128, 400, 1.7, 2.1], [186, 392, 1.55, 4.0], [268, 398, 1.3, 1.0], [318, 330, 1.2, 5.2], [196, 302, 1.2, 3.2],
  [380, 405, 1.6, 2.6], [470, 372, 1.75, 0.2], [392, 300, 1.05, 4.4], [540, 392, 1.35, 3.6], [585, 322, 1.25, 1.7], [520, 286, 1.15, 5.6],
  [648, 270, 1.0, 2.9], [700, 300, 0.85, 0.9],
];

// Vienna is tiny on a true-scale map (55 of 1000 units). The diorama draws it 1.4x larger, so the tile
// the camera dives to can hold a door, a van and a Ferris wheel; Lower Austria's hole grows with it.
const VIENNA = 1.4;
const STATES = SRC.map((s) => {
  if (s.id !== 'Wien' && s.id !== 'Niederösterreich') return s;
  const [cx, cy] = SRC.find((q) => q.id === 'Wien').c;
  const grow = (r) => r.map((v, i) => (i % 2 ? cy + (v - cy) * VIENNA : cx + (v - cx) * VIENNA));
  return s.id === 'Wien' ? { ...s, rings: s.rings.map(grow) } : { ...s, holes: s.holes.map(grow) };
});

// Outlines for the tiles, smoothed: rounds of corner cutting (Chaikin) take the simplification's kinks out of
// the coast and the borders. A point is only cut when every ring that holds it has the same two neighbours
// there (so both sides of a border get the same curve); the points where borders meet stay put.
function soften(states, rounds) {
  let polys = states.map((s) => ({ id: s.id, rings: s.rings, holes: s.holes }));
  for (let round = 0; round < rounds; round++) {
    const seen = new Map();
    const all = polys.flatMap((q) => [...q.rings, ...q.holes]);
    const key = (r, i) => r[i * 2] + ',' + r[i * 2 + 1];
    for (const r of all) {
      const n = r.length / 2;
      for (let i = 0; i < n; i++) {
        const a = key(r, (i + n - 1) % n), b = key(r, (i + 1) % n), pair = a < b ? a + ';' + b : b + ';' + a, k = key(r, i), was = seen.get(k);
        seen.set(k, was === undefined || was === pair ? pair : false);
      }
    }
    const cut = (r) => {
      const n = r.length / 2, out = [];
      for (let i = 0; i < n; i++) {
        const x = r[i * 2], y = r[i * 2 + 1];
        if (seen.get(key(r, i)) === false) { out.push(x, y); continue; }
        const p = (i + n - 1) % n, q = (i + 1) % n;
        out.push(0.75 * x + 0.25 * r[p * 2], 0.75 * y + 0.25 * r[p * 2 + 1], 0.75 * x + 0.25 * r[q * 2], 0.75 * y + 0.25 * r[q * 2 + 1]);
      }
      return out;
    };
    polys = polys.map((q) => ({ id: q.id, rings: q.rings.map(cut), holes: q.holes.map(cut) }));
  }
  return polys;
}

const pip = (x, y, r) => {
  let c = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const BOX = STATES.map((s) => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const r of s.rings) for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
  return [x0, y0, x1, y1];
});
const stateAt = (x, y) => STATES.find((s, i) => x >= BOX[i][0] && x <= BOX[i][2] && y >= BOX[i][1] && y <= BOX[i][3] && s.rings.some((r) => pip(x, y, r)) && !s.holes.some((r) => pip(x, y, r)));
// Building the diorama is split over several frames, so opening the world never blocks for long.
const breathe = () => new Promise((r) => requestAnimationFrame(() => r()));
const EXTRA = 6; // pickups a visitor can add; after that the oldest one is reused
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function entranceStage(shared) {
  return async function stage(ctx) {
    const { THREE } = ctx;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 120);
    const mobile = ctx.isMobile;

    // ---- Light: bright, soft, slightly warm from the north-west ---------------------------------
    // The sun casts the only real shadows (one map, fitted to what the camera sees, see fitShadow); a cool, low
    // light from behind gives the far sides of mountains and roofs a second tone; the haze takes the far end of
    // the map toward the ground colour (its range follows the camera, see scene.onBeforeRender below).
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb9d6bf, 1.74));
    const SUN = new THREE.Vector3(-6, 10, 5).normalize();
    const sun = new THREE.DirectionalLight(0xfff4e2, 1.84);
    sun.position.copy(SUN).multiplyScalar(40);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(mobile ? 1536 : 2048);
    sun.shadow.camera.near = 20; sun.shadow.camera.far = 60;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2.6;
    scene.add(sun, sun.target);
    const rim = new THREE.DirectionalLight(0xd6e6ff, 0.36);
    rim.position.set(7, 3.2, -8);
    scene.add(rim);
    scene.fog = new THREE.Fog(0xe9f1e7, 10, 100);
    // The map's square on the ground: centre (x, z) and half-size. The centre moves in whole texels (along the
    // map's own axes), so a shadow edge never crawls while the camera travels.
    const sunR = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(), sunU = new THREE.Vector3().crossVectors(SUN, sunR);
    let shadowHalf = 0;
    const fitShadow = (x, z, half) => {
      if (Math.abs(half - shadowHalf) > 1e-4) {
        shadowHalf = half;
        const c = sun.shadow.camera;
        c.left = -half; c.right = half; c.top = half; c.bottom = -half;
        c.updateProjectionMatrix();
      }
      const texel = (2 * half) / sun.shadow.mapSize.x, t = sun.target.position.set(x, 0, z);
      const r = t.dot(sunR), u = t.dot(sunU);
      t.addScaledVector(sunR, Math.round(r / texel) * texel - r).addScaledVector(sunU, Math.round(u / texel) * texel - u);
      sun.position.copy(t).addScaledVector(SUN, 40);
    };

    const [vanG, sackG, crateG, peaksG] = await Promise.all([
      ctx.loadGLTF(media('pfandbox-van.glb')), ctx.loadGLTF(media('pfandbox-sack.glb')),
      ctx.loadGLTF(media('pfandbox-crate.glb')), ctx.loadGLTF(media('terrain-mountains.glb')),
    ]);

    await breathe();
    const world = new THREE.Group();
    scene.add(world);
    const matVC = lambert(THREE, { vertexColors: true });
    // Everything that shares a material also shares receiveShadow (a material used both ways would be compiled twice
    // and swapped per draw). cast(): throws a shadow and takes one; tiles only take.
    const cast = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
    const tmpM = new THREE.Matrix4(), tmpM2 = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpE = new THREE.Euler();
    const tmpC = new THREE.Color();
    const compose = (px, py, pz, ry, s, sy = s) => tmpM.compose(tmpP.set(px, py, pz), tmpQ.setFromEuler(tmpE.set(0, ry, 0)), tmpS.set(s, sy, s));

    // ---- Tiles ---------------------------------------------------------------------------------
    const bt = 0.045, bs = 0.05, gap = 0.014;
    const cTop = new THREE.Color(), cRim = new THREE.Color(), cWallA = new THREE.Color(), cWallB = new THREE.Color(), white = new THREE.Color('#ffffff');
    let built = 0;
    for (const st of soften(STATES, 2)) {
      if (built++) await breathe();
      const shapes = st.rings.map((r, ri) => {
        const sh = new THREE.Shape();
        for (let i = 0; i < r.length; i += 2) { const x = X(r[i]), y = -Z(r[i + 1]); if (i) sh.lineTo(x, y); else sh.moveTo(x, y); }
        if (ri === 0) for (const h of st.holes) {
          const p = new THREE.Path();
          for (let i = 0; i < h.length; i += 2) { const x = X(h[i]), y = -Z(h[i + 1]); if (i) p.lineTo(x, y); else p.moveTo(x, y); }
          sh.holes.push(p);
        }
        return sh;
      });
      const geo = new THREE.ExtrudeGeometry(shapes, { depth: TOP - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelOffset: -(bs + gap), bevelSegments: 1, curveSegments: 1, steps: 1 });
      geo.translate(0, 0, bt);
      geo.rotateX(-Math.PI / 2);
      geo.deleteAttribute('uv');
      geo.computeVertexNormals();
      const P = geo.attributes.position, N = geo.attributes.normal;
      const col = new Float32Array(P.count * 3);
      cTop.set(TILE[st.id]);
      cRim.copy(cTop).lerp(white, 0.42);
      cWallA.copy(cTop).multiplyScalar(0.5).offsetHSL(-0.02, 0.1, 0);
      cWallB.copy(cTop).multiplyScalar(0.74).offsetHSL(-0.01, 0.06, 0);
      for (let i = 0; i < P.count; i++) {
        const ny = N.getY(i);
        if (ny > 0.9) tmpC.copy(cTop);
        else if (ny > 0.15) tmpC.copy(cRim);
        else tmpC.copy(cWallA).lerp(cWallB, clamp(P.getY(i) / TOP));
        col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mesh = new THREE.Mesh(geo, matVC);
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = true;
      world.add(mesh);
    }

    await breathe();
    // Soft shadow of the whole country on the "table" (one blurred silhouette, no shadow map).
    {
      const m = 46, w = 512, h = Math.round((w * (515 + 2 * m)) / (1000 + 2 * m));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      const k = w / (1000 + 2 * m);
      g.shadowColor = 'rgba(26,64,44,0.62)'; g.shadowBlur = 15; g.shadowOffsetX = w * 2;
      g.fillStyle = '#000';
      g.translate(-w * 2, 0);
      for (const st of STATES) for (const r of st.rings) {
        g.beginPath();
        for (let i = 0; i < r.length; i += 2) { const x = (r[i] + m) * k, y = (r[i + 1] + m) * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
        g.closePath(); g.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry((1000 + 2 * m) * S, (515 + 2 * m) * S), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(X(500) + 0.1, 0.004, Z(257.5) + 0.2);
      plane.renderOrder = -1;
      world.add(plane);
    }

    // ---- Routes --------------------------------------------------------------------------------
    const makeRoute = (pts) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(X(x), 0, Z(y))), true, 'centripetal');
      const n = Math.max(120, Math.round(curve.getLength() * 9));
      const sp = curve.getSpacedPoints(n);
      const xs = new Float32Array(n + 1), zs = new Float32Array(n + 1);
      for (let i = 0; i <= n; i++) { xs[i] = sp[i].x; zs[i] = sp[i].z; }
      const len = curve.getLength();
      const at = (s, out) => {
        const u = (((s % len) + len) % len) / len * n;
        const i = Math.floor(u), f = u - i, j = Math.min(n, i + 1);
        out.x = xs[i] + (xs[j] - xs[i]) * f; out.z = zs[i] + (zs[j] - zs[i]) * f;
        return out;
      };
      const nearest = (x, z) => { let b = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } return (b / n) * len; };
      return { len, at, nearest, n, xs, zs };
    };
    const ctrl = [MAIN.map((q) => q.slice()), WEST.map((q) => q.slice())]; // control points; taps insert into these
    const routes = ctrl.map(makeRoute);
    const a2 = { x: 0, z: 0 }, b2 = { x: 0, z: 0 };

    // Dotted route line on the tiles (with room for the detours that added pickups cause).
    let layDots;
    {
      let cap = 0;
      for (const r of routes) cap += Math.floor(r.len / 0.2);
      cap = Math.round(cap * 1.5) + 40;
      const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.043, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false }), cap);
      dots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Only the positions change (the dots walk along the road, in the driving direction), so they are written
      // straight into the matrices. shift: 0..1 of one dot spacing.
      const A = dots.instanceMatrix.array;
      for (let i = 0; i < cap; i++) { A[i * 16] = A[i * 16 + 5] = A[i * 16 + 10] = A[i * 16 + 15] = 1; A[i * 16 + 13] = TOP + 0.006; }
      layDots = (shift = 0) => {
        let k = 0;
        for (const r of routes) { const m = Math.floor(r.len / 0.2), step = r.len / m; for (let i = 0; i < m && k < cap; i++, k++) { r.at((i + shift) * step, a2); A[k * 16 + 12] = a2.x; A[k * 16 + 14] = a2.z; } }
        dots.count = k;
        dots.instanceMatrix.needsUpdate = true;
      };
      layDots();
      dots.frustumCulled = false;
      dots.renderOrder = 1;
      world.add(dots);
    }

    await breathe();
    // ---- Mountains, trees, houses ----------------------------------------------------------------
    const rnd = mulberry(7);
    const keepOut = []; // [x, z, radius]
    {
      const g = bake(THREE, peaksG.scene, { colors: { Dirt: '#9fd0a4', Stone: '#9aa3ad', Snow: '#fbfdff' } });
      const peaks = new THREE.InstancedMesh(g, matVC, PEAKS.length);
      PEAKS.forEach(([vx, vy, s, r], i) => { peaks.setMatrixAt(i, compose(X(vx), TOP - 0.012, Z(vy), r, s, s * 1.12)); keepOut.push([X(vx), Z(vy), s * 0.5]); });
      world.add(cast(peaks));
    }
    const nearRoute = (x, z, d) => { for (const r of routes) for (let i = 0; i < r.n; i += 2) if ((r.xs[i] - x) ** 2 + (r.zs[i] - z) ** 2 < d * d) return true; return false; };
    const free = (x, z, d) => !nearRoute(x, z, d) && !keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < (kr + d) ** 2);
    // ---- Stops: pins, sacks, crates (placed before the trees, so no tree grows on a pile) ---------
    const sackGeo = bake(THREE, sackG.scene, { colors: { SackPlastic: '#2fc96a' } });
    const sackMat = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x3a4a40, shininess: 34, side: THREE.DoubleSide });
    const crateGeo = bake(THREE, crateG.scene, { colors: { CrateOuter: '#f6d36b', CrateInner: '#d9ad45' } });
    const SACK = 0.42, CRATE = 0.8, OFF = 0.5;
    const nSacks = STOPS.reduce((n, s) => n + (s[3].match(/s/g) || []).length, 0);
    const nCrates = STOPS.reduce((n, s) => n + (s[3].match(/c/g) || []).length, 0);
    const sacks = new THREE.InstancedMesh(sackGeo, sackMat, nSacks + EXTRA);
    sacks.count = nSacks;
    const crates = new THREE.InstancedMesh(crateGeo, matVC, nCrates);
    sacks.frustumCulled = crates.frustumCulled = false;
    world.add(cast(sacks), cast(crates));

    // Pin: a map marker, coloured per instance (purple = open pickup, green = collected): a smooth, flat-backed
    // drop that always faces the camera, with a white dot on its face, so it never reads as a balloon.
    const PIN_C = 2.0, PIN_A = Math.asin(1 / PIN_C), PIN_D = 0.56; // head centre height, tip half-angle, depth
    const profile = [new THREE.Vector2(0, 0)];
    for (let i = 0; i <= 14; i++) {
      const a = -PIN_A + (i / 14) * (Math.PI / 2 + PIN_A);
      profile.push(new THREE.Vector2(i === 14 ? 0 : Math.cos(a), PIN_C + Math.sin(a)));
    }
    const pinGeo = new THREE.LatheGeometry(profile, 28).scale(1, 1, PIN_D);
    pinGeo.deleteAttribute('uv');
    // The dot follows the curve of the head (a cap of the same ellipsoid, pushed out a little).
    const capGeo = new THREE.SphereGeometry(1, 28, 5, 0, Math.PI * 2, 0, Math.asin(0.46)).rotateX(Math.PI / 2).scale(1.02, 1.02, PIN_D * 1.04).translate(0, PIN_C, 0);
    capGeo.deleteAttribute('uv');
    const pins = new THREE.InstancedMesh(pinGeo, new THREE.MeshPhongMaterial({ specular: 0x555555, shininess: 48, emissive: 0x141414 }), STOPS.length + EXTRA);
    const caps = new THREE.InstancedMesh(capGeo, new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, specular: 0x333333 }), STOPS.length + EXTRA);
    pins.count = caps.count = STOPS.length;
    pins.frustumCulled = caps.frustumCulled = false;
    pins.castShadow = true; // the marker hovers: its shadow lands beside the pile
    world.add(pins, caps);
    const PIN_OPEN = new THREE.Color('#8b5cf6'), PIN_DONE = new THREE.Color('#22c55e');

    // Soft blob shadows (vans, piles): one instanced quad.
    const NB = 2 + STOPS.length + EXTRA;
    const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTexture(THREE, '20,56,38', 0.5), transparent: true, depthWrite: false }), NB);
    blobs.frustumCulled = false; blobs.renderOrder = 2;
    blobs.count = 2 + STOPS.length;
    world.add(blobs);
    const setBlob = (i, x, z, sx, sz, ry = 0) => { tmpM.compose(tmpP.set(x, TOP + 0.012, z), tmpQ.setFromEuler(tmpE.set(0, ry, 0)), tmpS.set(sx, 1, sz)); blobs.setMatrixAt(i, tmpM); };
    // Contact shade under trees and houses (static, fainter than the blobs): filled in once everything is placed.
    const contact = []; // [x, z, sx, sz, ry]

    // A ring that spreads on the ground where a pin lands (a pickup was booked). A small pool, reused.
    const ringGeo = new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2);
    const rings = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0, depthWrite: false }));
      m.scale.setScalar(0.001); m.renderOrder = 3; // visible (at nothing) until the first frame, so its shader is compiled with the rest
      world.add(m);
      return { m, t: 1 };
    });
    const ripple = (x, z) => {
      let r = rings[0];
      for (const q of rings) if (q.t > r.t) r = q;
      r.t = 0; r.m.position.set(x, TOP + 0.016, z); r.m.scale.setScalar(0.001); r.m.visible = true;
    };
    const stepRings = (dt) => {
      for (const r of rings) {
        if (!r.m.visible) continue;
        r.t += dt / 0.95;
        const k = Math.min(1, r.t), e = 1 - Math.pow(1 - k, 3);
        r.m.scale.setScalar((0.1 + 0.52 * e) * (1 - 0.4 * dive));
        r.m.material.opacity = 0.55 * Math.pow(1 - k, 1.4);
        if (k >= 1) r.m.visible = false;
      }
    };

    let si = 0, ci = 0;
    const stops = STOPS.map(([ri, vx, vy, kinds], idx) => {
      const r = routes[ri];
      const s = r.nearest(X(vx), Z(vy));
      r.at(s - 0.25, a2); r.at(s + 0.25, b2);
      const tx = b2.x - a2.x, tz = b2.z - a2.z, tl = Math.hypot(tx, tz) || 1;
      // The pile sits beside the road: on the camera side when that is still inside the country.
      r.at(s, a2);
      let nx = -tz / tl, nz = tx / tl;
      if (nz < 0) { nx = -nx; nz = -nz; }
      const inside = (k) => !!stateAt((a2.x + nx * k) / S + CX, (a2.z + nz * k) / S + CY) && !!stateAt((a2.x + nx * k * 1.6) / S + CX, (a2.z + nz * k * 1.6) / S + CY);
      if (!inside(OFF)) { nx = -nx; nz = -nz; }
      let px = a2.x + nx * OFF, pz = a2.z + nz * OFF;
      if (idx === 0) { px = X(DOOR.pile[0][0]); pz = Z(DOOR.pile[0][1]); }
      keepOut.push([px, pz, 0.45]);
      const items = [...kinds].map((k, i) => {
        const a = idx * 1.7 + i * 2.2, d = i ? 0.15 : 0, along = (i - (kinds.length - 1) / 2) * 0.24;
        let x = px + Math.cos(a) * d + along * tx / tl, z = pz + Math.sin(a) * d * 0.6 + along * tz / tl;
        if (idx === 0) { x = X(DOOR.pile[i][0]); z = Z(DOOR.pile[i][1]); }
        // A sack turns its tag roughly to the camera; a crate may face anywhere.
        const turn = rnd(), grow = k === 's' ? rnd() : 0;
        return { kind: k, id: k === 's' ? si++ : ci++, x, z, ry: k === 's' ? turn * 1.2 - 0.2 : turn * 6.283, sc: k === 's' ? SACK * (0.94 + grow * 0.12) : CRATE, state: 0, t: 0, back: 0, van: null }; // state: 0 rest, 1 hopping, 2 gone, 3 popping in
      });
      return { route: ri, s, ax: X(vx), az: Z(vy), px, pz, items, pin: 1, pinT: 1, rung: true, idx, wait: 0, served: false, phase: rnd() * 6.283 };
    });
    const itemMesh = (it) => (it.kind === 's' ? sacks : crates);
    const placeItem = (it, x, y, z, sc, ry) => { itemMesh(it).setMatrixAt(it.id, compose(x, y, z, ry, sc)); };
    for (const st of stops) for (const it of st.items) placeItem(it, it.x, TOP, it.z, it.sc, it.ry);

    await breathe();
    // Trees
    {
      // Two kinds, both faceted: a fir (three tiers, lighter toward the top) and, in the lower east, a round crown.
      const fir = bakeAt(THREE, [
        [new THREE.ConeGeometry(0.52, 0.74, 7, 1).translate(0, 0.66, 0), '#4dab6d'],
        [new THREE.ConeGeometry(0.4, 0.64, 7, 1).rotateY(0.45).translate(0, 1.03, 0), '#59b377'],
        [new THREE.ConeGeometry(0.27, 0.54, 7, 1).rotateY(0.9).translate(0, 1.38, 0), '#69bf86'],
        [new THREE.CylinderGeometry(0.09, 0.12, 0.34, 6, 1).translate(0, 0.17, 0), '#a98467'],
      ]);
      const leafy = bakeAt(THREE, [
        [new THREE.IcosahedronGeometry(0.5, 1).scale(1, 0.9, 1).translate(0, 0.9, 0), '#62bb7d'],
        [new THREE.IcosahedronGeometry(0.3, 0).rotateY(0.6).translate(0.24, 1.2, 0.1), '#74c88c'],
        [new THREE.CylinderGeometry(0.075, 0.11, 0.52, 6, 1).translate(0, 0.26, 0), '#a98467'],
      ]);
      const ALPINE = { Vorarlberg: 1, Tirol: 1, Salzburg: 1, Kärnten: 1 };
      const kind = mulberry(23); // its own sequence, so the trees stand where they always stood
      const spots = [];
      let guard = 0;
      while (spots.length < (mobile ? 54 : 78) && guard++ < 4000) {
        const vx = 60 + rnd() * 900, vy = 30 + rnd() * 460;
        const st = stateAt(vx, vy);
        if (!st || st.id === 'Wien') continue;
        const cx = X(vx), cz = Z(vy);
        if (!free(cx, cz, 0.42)) continue;
        const n = 2 + Math.floor(rnd() * 3);
        const round = !ALPINE[st.id] && kind() < 0.42;
        for (let i = 0; i < n; i++) {
          const a = rnd() * 6.283, d = i ? 0.16 + rnd() * 0.26 : 0;
          const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
          const s2 = stateAt(x / S + CX, z / S + CY);
          if (s2 && s2.id === st.id && free(x, z, 0.3)) spots.push([x, z, 0.2 + rnd() * 0.13, rnd() * 6.283, round]);
        }
      }
      const tint = new THREE.Color();
      for (const round of [false, true]) {
        const list = spots.filter((q) => q[4] === round);
        const trees = new THREE.InstancedMesh(round ? leafy : fir, matVC, list.length);
        list.forEach(([x, z, s, r], i) => {
          const tall = round ? 0.82 + rnd() * 0.2 : 0.9 + rnd() * 0.35;
          trees.setMatrixAt(i, compose(x, TOP, z, r, round ? s * 0.86 : s, s * tall));
          trees.setColorAt(i, tint.setHSL(0, 0, 0.86 + rnd() * 0.14));
          contact.push([x, z, s * 1.9, s * 1.9, 0]);
        });
        world.add(cast(trees));
      }
    }

    // Little houses beside each stop (white walls, coral roofs). Vienna gets a home with a door, where
    // the sacks wait, and a tiny Ferris wheel.
    let wheel = null;
    {
      // A house: walls, a gable roof with eaves and a ridge, a chimney; the front (+z) has the door.
      // W x D footprint, H wall height, rise = roof height above the walls.
      const gable = (hw, hd, y0, y1) => {
        const a = [-hw, y0, hd], b = [-hw, y0, -hd], c = [-hw, y1, 0], d = [hw, y0, hd], e = [hw, y0, -hd], f = [hw, y1, 0];
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([b, a, c, d, e, f, a, d, f, a, f, c, e, b, c, e, c, f].flat()), 3));
        return g;
      };
      const shell = (W, D, H, rise, eave) => {
        const hd = D / 2, th = 0.07, slope = Math.hypot(rise, hd), ang = Math.atan2(rise, hd), w = slope + eave;
        const uy = -rise / slope, uz = hd / slope; // down the slope; the outward normal is (0, uz, -uy)
        const cy = H + rise + uy * (w / 2) + uz * (th / 2), cz = uz * (w / 2) - uy * (th / 2);
        return [
          [new THREE.BoxGeometry(W, H, D).translate(0, H / 2, 0), '#fbfaf5'],
          [gable(W / 2, hd, H, H + rise - 0.012), '#fbfaf5'],
          [new THREE.BoxGeometry(W + eave * 1.5, th, w).rotateX(ang).translate(0, cy, cz), '#f58a6c'],
          [new THREE.BoxGeometry(W + eave * 1.5, th, w).rotateX(-ang).translate(0, cy, -cz), '#f58a6c'],
          [new THREE.BoxGeometry(W + eave * 1.5, 0.07, 0.11).translate(0, H + rise + 0.035, 0), '#e9795b'],
          [new THREE.BoxGeometry(0.13, 0.36, 0.13).translate(W * 0.27, H + rise * 0.72, -hd * 0.42), '#efe9dd'],
        ];
      };
      const g = bakeAt(THREE, [
        ...shell(1, 0.8, 0.62, 0.42, 0.13),
        [new THREE.BoxGeometry(0.17, 0.33, 0.03).translate(0.16, 0.165, 0.405), '#55657a'],
        [new THREE.BoxGeometry(0.17, 0.17, 0.03).translate(-0.22, 0.36, 0.405), '#9fd4e6'],
        [new THREE.BoxGeometry(0.17, 0.17, 0.03).translate(-0.2, 0.36, -0.405), '#9fd4e6'],
        [new THREE.BoxGeometry(0.17, 0.17, 0.03).translate(0.2, 0.36, -0.405), '#9fd4e6'],
        [new THREE.BoxGeometry(0.03, 0.17, 0.2).translate(0.505, 0.36, 0), '#9fd4e6'],
        [new THREE.BoxGeometry(0.03, 0.17, 0.2).translate(-0.505, 0.36, 0), '#9fd4e6'],
      ]);
      const list = [];
      const hx = X(DOOR.home[0]), hz = Z(DOOR.home[1]), wx = X(DOOR.wheel[0]), wz = Z(DOOR.wheel[1]);
      keepOut.push([hx, hz, 0.34], [wx, wz, 0.3]);
      stops.forEach((st, i) => {
        const n = i === 0 ? 4 : st.route === 0 && i % 2 ? 3 : 2;
        for (let k = 0; k < n; k++) {
          for (let tries = 0; tries < 14; tries++) {
            const a = rnd() * 6.283, d = (i === 0 ? 0.62 : 0.5) + rnd() * 0.5;
            const x = st.px + Math.cos(a) * d, z = st.pz + Math.sin(a) * d;
            const here = stateAt(x / S + CX, z / S + CY);
            if (!here || (i === 0 && (here.id === 'Wien' || z > st.pz)) || !free(x, z, 0.26) || list.some((h) => (h[0] - x) ** 2 + (h[1] - z) ** 2 < 0.08)) continue;
            list.push([x, z, 0.18 + rnd() * 0.06, rnd() * 6.283]); keepOut.push([x, z, 0.16]);
            break;
          }
        }
      });
      const houses = new THREE.InstancedMesh(g, matVC, list.length);
      list.forEach(([x, z, sc, r], i) => { houses.setMatrixAt(i, compose(x, TOP, z, r, sc)); contact.push([x, z, sc * 2.5, sc * 2.2, r]); });
      world.add(cast(houses));

      // The home in Vienna: two storeys, a door and two windows facing the camera.
      const face = 0.7; // yaw: the front looks south-east, toward the sacks and the camera
      const home = new THREE.Mesh(bakeAt(THREE, [
        ...shell(1.2, 0.9, 0.95, 0.5, 0.14),
        [new THREE.BoxGeometry(0.24, 0.46, 0.04).translate(0.02, 0.23, 0.46), '#334155'],
        [new THREE.BoxGeometry(0.32, 0.05, 0.05).translate(0.02, 0.5, 0.47), '#e6e2d6'],
        [new THREE.BoxGeometry(0.035, 0.035, 0.03).translate(0.1, 0.23, 0.485), '#f6d36b'],
        [new THREE.BoxGeometry(0.2, 0.2, 0.04).translate(-0.36, 0.56, 0.46), '#9fd4e6'],
        [new THREE.BoxGeometry(0.2, 0.2, 0.04).translate(0.38, 0.56, 0.46), '#9fd4e6'],
        [new THREE.BoxGeometry(0.26, 0.04, 0.07).translate(-0.36, 0.44, 0.47), '#e6e2d6'],
        [new THREE.BoxGeometry(0.26, 0.04, 0.07).translate(0.38, 0.44, 0.47), '#e6e2d6'],
        [new THREE.BoxGeometry(0.04, 0.2, 0.22).translate(0.605, 0.56, 0), '#9fd4e6'],
        [new THREE.BoxGeometry(0.04, 0.2, 0.22).translate(-0.605, 0.56, 0), '#9fd4e6'],
        [new THREE.BoxGeometry(0.42, 0.06, 0.2).translate(0.02, 0.03, 0.56), '#d9d6cc'],
      ]), matVC);
      home.position.set(hx, TOP, hz); home.rotation.y = face; home.scale.setScalar(0.3);
      world.add(cast(home));
      contact.push([hx, hz, 0.86, 0.72, face]);

      // Ferris wheel: the ring with its cabins turns slowly, the legs stand still.
      const ring = [[new THREE.TorusGeometry(0.5, 0.022, 5, 24), '#ffffff'], [new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8).rotateX(Math.PI / 2), '#e2e8f0']];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ring.push([new THREE.BoxGeometry(0.016, 0.98, 0.016).rotateZ(a), '#ffffff']);
        ring.push([new THREE.BoxGeometry(0.13, 0.11, 0.1).translate(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0), '#f26b4f']);
      }
      wheel = new THREE.Mesh(bakeAt(THREE, ring), matVC);
      const legs = new THREE.Mesh(bakeAt(THREE, [
        [new THREE.BoxGeometry(0.035, 0.74, 0.035).rotateZ(0.42).translate(-0.15, 0.33, 0.08), '#cbd5e1'], [new THREE.BoxGeometry(0.035, 0.74, 0.035).rotateZ(-0.42).translate(0.15, 0.33, 0.08), '#cbd5e1'],
        [new THREE.BoxGeometry(0.035, 0.74, 0.035).rotateZ(0.42).translate(-0.15, 0.33, -0.08), '#cbd5e1'], [new THREE.BoxGeometry(0.035, 0.74, 0.035).rotateZ(-0.42).translate(0.15, 0.33, -0.08), '#cbd5e1'],
      ]), matVC);
      const fw = new THREE.Group();
      wheel.position.y = 0.66;
      fw.add(cast(wheel), cast(legs));
      fw.position.set(wx, TOP, wz); fw.rotation.y = 0.42; fw.scale.setScalar(0.56);
      world.add(fw);

      const tex = blobTexture(THREE, '20,56,38', 0.3, 64);
      const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), contact.length);
      contact.forEach(([x, z, sx, sz, ry], i) => { tmpM.compose(tmpP.set(x, TOP + 0.004, z), tmpQ.setFromEuler(tmpE.set(0, ry, 0)), tmpS.set(sx, 1, sz)); shade.setMatrixAt(i, tmpM); });
      shade.frustumCulled = false; shade.renderOrder = 0;
      world.add(shade);
    }

    await breathe();
    // ---- Vans ------------------------------------------------------------------------------------
    const VAN = 0.21;
    vanG.scene.updateMatrixWorld(true);
    const vanTex = lambert(THREE, { map: null });
    let bodyGeo = null; const wheelGeo = {}; const hubs = [];
    vanG.scene.traverse((o) => {
      if (!o.isMesh) return;
      if (!vanTex.map) { vanTex.map = o.material.map; vanTex.needsUpdate = true; }
      if (o.name === 'body') bodyGeo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      else {
        o.matrixWorld.decompose(tmpP, tmpQ, tmpS);
        const side = o.name.endsWith('left') ? 'L' : 'R';
        if (!wheelGeo[side]) wheelGeo[side] = o.geometry.clone().applyMatrix4(tmpM.compose(new THREE.Vector3(), tmpQ, tmpS));
        hubs.push({ side, x: tmpP.x, y: tmpP.y, z: tmpP.z });
      }
    });
    const NV = 2;
    const body = new THREE.InstancedMesh(bodyGeo, vanTex, NV);
    const wheelsL = new THREE.InstancedMesh(wheelGeo.L, vanTex, NV * 2), wheelsR = new THREE.InstancedMesh(wheelGeo.R, vanTex, NV * 2);
    body.frustumCulled = wheelsL.frustumCulled = wheelsR.frustumCulled = false;
    world.add(cast(body), cast(wheelsL), cast(wheelsR));
    const vans = [
      { route: 0, s: routes[0].len - 5.2, v: 1, spin: 0, x: 0, z: 0, ox: 0, oz: 0, yaw: 0, squash: 0, hold: null, wob: 0 },
      { route: 1, s: 2.4, v: 0.8, spin: 0, x: 0, z: 0, ox: 0, oz: 0, yaw: 0, squash: 0, hold: null, wob: 1.7 },
    ];
    const vanM = new THREE.Matrix4(), wheelM = new THREE.Matrix4(), rotX = new THREE.Matrix4();
    const placeVan = (i, van, time) => {
      const r = routes[van.route];
      r.at(van.s + 0.28, a2); r.at(van.s - 0.28, b2);
      van.x = (a2.x + b2.x) / 2 + van.ox; van.z = (a2.z + b2.z) / 2 + van.oz; // ox, oz: the slide onto a re-planned route
      van.yaw = Math.atan2(a2.x - b2.x, a2.z - b2.z);
      const bob = ctx.reduced ? 0 : Math.sin(time * 9 + van.wob) * 0.004 * Math.min(1, van.v) + Math.sin(time * 2.1 + van.wob) * 0.003;
      const sq = 1 - van.squash * 0.1;
      tmpM.compose(tmpP.set(van.x, TOP + bob, van.z), tmpQ.setFromEuler(tmpE.set(0, van.yaw, 0)), tmpS.set(VAN * (1 + van.squash * 0.05), VAN * sq, VAN * (1 + van.squash * 0.05)));
      vanM.copy(tmpM);
      body.setMatrixAt(i, vanM);
      let l = 0, rr = 0;
      rotX.makeRotationX(van.spin);
      for (const h of hubs) {
        wheelM.makeTranslation(h.x, h.y, h.z).multiply(rotX);
        tmpM2.multiplyMatrices(vanM, wheelM);
        if (h.side === 'L') wheelsL.setMatrixAt(i * 2 + l++, tmpM2); else wheelsR.setMatrixAt(i * 2 + rr++, tmpM2);
      }
      setBlob(i, van.x, van.z, VAN * 2.7, VAN * 4.7, van.yaw); // contact shade; the sun's shadow does the rest
    };

    // ---- Simulation --------------------------------------------------------------------------------
    let progress = 0, time0 = 0, hurry = 0, dive = 0, camYaw = 0.3, march = 0; // pins face the camera
    const HOP = 0.62, POP = 0.42;
    // A pin arrives: it falls (faster and faster), lands at LAND of its time, then hops twice, each lower.
    const LAND = 0.4;
    const pinDrop = (k) => {
      if (k < LAND) { const q = k / LAND; return 0.95 * (1 - q * q); }
      const q = (k - LAND) / (1 - LAND);
      return 0.17 * Math.abs(Math.sin(q * Math.PI * 2)) * (1 - q) * (1 - q);
    };
    const ahead = (r, from, to) => (((to - from) % r.len) + r.len) % r.len; // distance from `from` forward to `to`

    function stepVan(van, dt) {
      const r = routes[van.route];
      let f = 1;
      let target = null, best = 1e9;
      for (const st of stops) {
        if (st.route !== van.route) continue;
        const d = ahead(r, van.s, st.s);
        const hasLoad = st.items.some((it) => it.state === 0 || it.state === 3);
        const dn = d > r.len - 0.3 ? d - r.len : d; // just passed counts as "at"
        if (hasLoad && dn < best && dn > -0.3) { best = dn; target = st; }
      }
      const vienna = stops[0];
      const diving = van.route === 0 && hurry > 0.01;
      if (diving) {
        // The camera is on its way to Vienna: get there, skip the other stops, then wait at the door.
        const d = ahead(r, van.s, vienna.s);
        const dn = d > r.len - 0.4 ? 0 : d;
        if (dn > 0.06) f = (1 + 5 * hurry * clamp(dn / 5)) * clamp(dn / 0.9, 0.16, 1);
        else { f = 0; van.hold = vienna; }
      } else if (target) {
        if (best > 0.05) f = clamp(best / 1.1, 0.14, 1);
        else { f = 0; van.hold = target; }
      }
      if (van.hold) {
        // Parked at a stop: the waiting sacks hop in one after another, then the van leaves. While the
        // camera is at the door in Vienna, the van stays and collected sacks keep reappearing.
        const st = van.hold;
        st.wait += dt;
        let resting = null, busy = false;
        for (const it of st.items) {
          if (it.state === 0) resting = resting || it;
          else if (it.state !== 2) busy = true;
        }
        const keep = diving && st === vienna;
        if (resting) { if (st.wait > (keep && st.served ? 1.7 : 0.42)) { resting.state = 1; resting.t = 0; resting.back = 0; resting.van = van; st.wait = 0; st.served = keep; } }
        else if (!busy && !keep && st.wait > 0.45) { van.hold = null; st.wait = 0; st.served = false; }
        if (keep) for (const it of st.items) if (it.state === 2 && (it.back += dt) > 0.9) { it.state = 3; it.t = 0; }
        if (van.hold) f = 0;
      }
      van.v = damp(van.v, f * (van.route === 0 ? 1.05 : 0.8), f === 0 ? 7 : 2.6, dt);
      const ds = van.v * dt;
      van.s = (van.s + ds) % r.len;
      van.spin += ds / (0.467 * VAN);
      van.squash = damp(van.squash, 0, 9, dt);
      van.ox = damp(van.ox, 0, 3.2, dt); van.oz = damp(van.oz, 0, 3.2, dt);
    }

    function stepStops(dt, time) {
      let dirtyS = false, dirtyC = false, dirtyP = false;
      for (const st of stops) {
        let open = false;
        for (const it of st.items) {
          if (it.state === 1) {
            it.t += dt / HOP;
            const k = Math.min(1, it.t), e = k * k * (3 - 2 * k), van = it.van;
            const tx = van.x - Math.sin(van.yaw) * 0.1, tz = van.z - Math.cos(van.yaw) * 0.1;
            placeItem(it, lerp(it.x, tx, e), TOP + Math.sin(Math.PI * k) * 0.6 + 0.14 * e, lerp(it.z, tz, e), it.sc * (1 - 0.72 * smooth(0.62, 1, k)), it.ry + k * 3);
            if (k >= 1) { it.state = 2; van.squash = 1; placeItem(it, 0, -50, 0, 0.0001, 0); }
            if (it.kind === 's') dirtyS = true; else dirtyC = true;
          } else if (it.state === 3) {
            it.t += dt / POP;
            const k = Math.min(1, it.t), e = 1 - Math.pow(1 - k, 3), over = 1 + Math.sin(k * Math.PI) * 0.18;
            placeItem(it, it.x, TOP, it.z, it.sc * e * over, it.ry);
            if (k >= 1) it.state = 0;
            if (it.kind === 's') dirtyS = true; else dirtyC = true;
            open = true;
          } else if (it.state === 0) open = true;
          else if (it.state === 2) {
            // Come back once the van that served this stop is far away again.
            const v = it.van || vans[st.route], r = routes[st.route];
            if (!v.hold && ahead(r, st.s, v.s) > r.len * 0.3 && ahead(r, st.s, v.s) < r.len * 0.8) { it.state = 3; it.t = 0; }
          }
        }
        const want = open ? 1 : 0;
        if (st.pin !== want) { st.pin = want; st.pinT = 0; st.rung = !want; }
        st.pinT = Math.min(1, st.pinT + dt / (want ? 0.78 : 1.6));
        const k = st.pinT;
        let sc, sy = 1, mix;
        if (want) {
          sc = 1 - Math.pow(1 - Math.min(1, k / LAND), 3); mix = 0;
          // Touching down squeezes the marker for a moment (wider, shorter), then it springs back.
          const hit = Math.sin(clamp((k - LAND) / 0.16) * Math.PI) * 0.16;
          sy = 1 - hit; sc *= 1 + hit * 0.5;
          if (!st.rung && k >= LAND) { st.rung = true; ripple(st.px, st.pz); }
        } else { mix = smooth(0, 0.18, k); sc = 1 + Math.sin(smooth(0, 0.3, k) * Math.PI) * 0.25 - smooth(0.62, 1, k); }
        const bob = Math.sin(time * 1.7 + st.phase) * 0.035 * (want ? smooth(0.7, 1, k) : 1);
        const size = Math.max(0.0001, sc) * (st.idx === 0 ? 0.21 : 0.18) * (1 - 0.4 * dive);
        tmpM.compose(tmpP.set(st.px, TOP + 0.4 + bob + (want ? pinDrop(k) : 0), st.pz), tmpQ.setFromEuler(tmpE.set(0, camYaw, 0)), tmpS.set(size, size * sy, size));
        pins.setMatrixAt(st.idx, tmpM); caps.setMatrixAt(st.idx, tmpM);
        pins.setColorAt(st.idx, tmpC.copy(PIN_OPEN).lerp(PIN_DONE, mix));
        dirtyP = true;
        const pile = st.items.reduce((n, it) => n + (it.state === 0 ? 1 : it.state === 3 ? Math.min(1, it.t) : 0), 0) / st.items.length;
        const shade = Math.min(1, pile * 3); // no pile, no shade
        setBlob(2 + st.idx, st.px, st.pz, (0.5 + 0.62 * pile) * shade, (0.4 + 0.5 * pile) * shade);
      }
      if (dirtyS) sacks.instanceMatrix.needsUpdate = true;
      if (dirtyC) crates.instanceMatrix.needsUpdate = true;
      if (dirtyP) { pins.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true; if (pins.instanceColor) pins.instanceColor.needsUpdate = true; }
    }

    function simulate(dt, time) {
      hurry = smooth(0.42, 0.74, progress);
      for (const van of vans) stepVan(van, dt);
      vans.forEach((van, i) => placeVan(i, van, time));
      body.instanceMatrix.needsUpdate = wheelsL.instanceMatrix.needsUpdate = wheelsR.instanceMatrix.needsUpdate = true;
      stepStops(dt, time);
      if (wheel) wheel.rotation.z = -time * 0.35;
      blobs.instanceMatrix.needsUpdate = true;
      stepRings(dt);
      march = (march + dt * 0.5) % 1; // half a dot spacing per second
      layDots(march);
    }

    // ---- A tap adds a pickup ---------------------------------------------------------------------------
    const added = []; // stops added by the visitor, oldest first
    const inCountry = (a, b) => { for (let k = 1; k < 6; k++) if (!stateAt(a[0] + ((b[0] - a[0]) * k) / 6, a[1] + ((b[1] - a[1]) * k) / 6)) return false; return true; };
    function replan(ri) {
      routes[ri] = makeRoute(ctrl[ri]);
      const r = routes[ri];
      for (const st of stops) if (st.route === ri) st.s = r.nearest(st.ax, st.az);
      for (const van of vans) {
        if (van.route !== ri) continue;
        // Keep the van where it is and let it slide onto the new line.
        const x = van.x, z = van.z;
        van.s = r.nearest(x, z);
        r.at(van.s, a2);
        van.ox = x - a2.x; van.oz = z - a2.z;
      }
      layDots(march);
    }
    function addPickup(x, z) {
      const vx = x / S + CX, vy = z / S + CY;
      if (!stateAt(vx, vy)) return false;
      for (const st of stops) if ((st.px - x) ** 2 + (st.pz - z) ** 2 < 0.2) return false;
      let st;
      if (added.length < EXTRA) {
        st = { route: 0, s: 0, ax: 0, az: 0, px: 0, pz: 0, items: [{ kind: 's', id: nSacks + added.length, x: 0, z: 0, ry: 0, sc: SACK, state: 0, t: 0, back: 0, van: null }], pin: 0, pinT: 1, rung: true, idx: stops.length, wait: 0, served: false, phase: 0, cp: null };
        stops.push(st);
        pins.count = caps.count = stops.length;
        blobs.count = 2 + stops.length;
        sacks.count = nSacks + added.length + 1;
      } else {
        st = added.shift();
        if (st.cp) { const P = ctrl[st.route]; P.splice(P.indexOf(st.cp), 1); const ri = st.route; st.cp = null; st.route = -1; replan(ri); }
        for (const van of vans) if (van.hold === st) van.hold = null;
      }
      added.push(st);
      // The road passes just behind the pile (away from the camera) where that is still inside the country.
      const back = 0.42 / S;
      const q = stateAt(vx, vy - back) ? [vx, vy - back] : stateAt(vx, vy + back) ? [vx, vy + back] : [vx, vy];
      const cands = [];
      ctrl.forEach((P, ri) => P.forEach((a, i) => { const b = P[(i + 1) % P.length]; cands.push([far(a, q) + far(q, b) - far(a, b), ri, i + 1]); }));
      cands.sort((a, b) => a[0] - b[0]);
      const pick = cands.slice(0, 8).find(([, ri, i]) => { const P = ctrl[ri]; return inCountry(P[i - 1], q) && inCountry(q, P[i % P.length]); });
      const it = st.items[0];
      Object.assign(it, { x, z, ry: 0.4 + ((x * 7.3 + z * 3.1) % 0.6), state: 3, t: 0, back: 0, van: null });
      Object.assign(st, { px: x, pz: z, pin: 0, pinT: 1, wait: 0, served: false, phase: (x + z) % 6.283 });
      if (pick) {
        ctrl[pick[1]].splice(pick[2], 0, q);
        Object.assign(st, { cp: q, route: pick[1], ax: X(q[0]), az: Z(q[1]) });
        replan(pick[1]);
      } else {
        // No detour stays inside the country: the nearest van serves the stop from its own road.
        Object.assign(st, { cp: null, route: cands[0][1], ax: x, az: z });
        st.s = routes[st.route].nearest(x, z);
      }
      if (ctx.reduced) { st.pin = 1; it.state = 0; placeItem(it, x, TOP, z, it.sc, it.ry); sacks.instanceMatrix.needsUpdate = true; }
      return true;
    }
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP), hit = new THREE.Vector3();
    function tapAt(cx, cy) {
      const r = ctx.el.getBoundingClientRect(); // one read per tap
      if (!r.width || !r.height) return false;
      ndc.set(((cx - r.left) / r.width) * 2 - 1, 1 - ((cy - r.top) / r.height) * 2);
      camera.updateMatrixWorld();
      ray.setFromCamera(ndc, camera);
      return !!ray.ray.intersectPlane(ground, hit) && addPickup(hit.x, hit.z);
    }

    // First layout (also the whole picture for reduced motion, where the van simply waits at the door).
    if (ctx.reduced) vans[0].s = stops[0].s;
    vans.forEach((van, i) => placeVan(i, van, 0));
    stepStops(0, 0);
    sacks.instanceMatrix.needsUpdate = crates.instanceMatrix.needsUpdate = true;

    // ---- Camera rig ---------------------------------------------------------------------------------
    // Scroll progress dives from the whole country to the door in Vienna. Composed separately for
    // portrait and landscape; the copy sits bottom-start, so the picture is lifted with a view offset.
    const VX = X(897), VZ = Z(157);
    const RIG = {
      p: { from: [5.3, 0.5, 32.5, 1.06, 0.8, 0.185], to: [VX, VZ, 6.2, 0.42, 0.6, 0.13] }, // target x, target z, distance, azimuth, elevation, lift
      l: { from: [1.1, 0.5, 27.5, 0.3, 0.86, 0.17], to: [VX - 0.1, VZ, 4.5, 0.5, 0.56, 0.11] },
    };
    // RTL_PAN: share of the width the picture is panned left in landscape RTL, at the overview / at the door.
    // The overview keeps the whole country on screen; the pan grows early in the dive, while the east is still in view.
    const RTL_PAN = [0.1, 0.24];
    let portrait = false, W = 1, H = 1, yaw = 0, pitchO = 0, settle = ctx.reduced ? 0 : 1;
    const look = new THREE.Vector3();
    const rig = (dt) => {
      const o = shared.orbit;
      if (!o.drag) o.target = damp(o.target, 0, 1.4, dt);
      const px = shared.fine ? shared.px : 0, py = shared.fine ? shared.py : 0;
      yaw = damp(yaw, o.target + px * 0.09, 6, dt);
      pitchO = damp(pitchO, py * 0.035, 6, dt);
      settle = damp(settle, 0, 2.2, dt);
      const p = progress, e = p * p * (3 - 2 * p);
      dive = e;
      const r = RIG[portrait ? 'p' : 'l'];
      // Landscape, right-to-left: the copy sits bottom-right, so the overview is taken from the south-west
      // instead (the wide east recedes, up and away from the title) and swings round during the dive.
      const flip = !portrait && shared.rtl;
      const tx = lerp(r.from[0] - (flip ? 1 : 0), r.to[0], e), tz = lerp(r.from[1], r.to[1], e);
      // Distance eases in log space, so the dive keeps an even pace from far to near.
      const dist = Math.exp(lerp(Math.log(r.from[2] * (flip ? 1.04 : 1)), Math.log(r.to[2]), e)) * (1 + settle * 0.07);
      const az = lerp(flip ? -r.from[3] - 0.06 : r.from[3], r.to[3], e) + yaw;
      camYaw = az;
      const el = clamp(lerp(r.from[4], r.to[4], e) + pitchO, 0.3, 1.3);
      const lift = lerp(r.from[5], r.to[5], e);
      const ce = Math.cos(el);
      camera.position.set(tx + dist * ce * Math.sin(az), TOP + dist * Math.sin(el), tz + dist * ce * Math.cos(az));
      camera.lookAt(look.set(tx, TOP, tz));
      // Right-to-left (landscape): the copy covers the right half, where the dive's active area (the east, Vienna)
      // would be; the picture is panned left instead (a view offset, so the geography is never mirrored).
      const ox = portrait ? 0 : flip ? W * lerp(RTL_PAN[0], RTL_PAN[1], Math.sqrt(e)) : -W * 0.035 * (1 - e);
      camera.setViewOffset(W, H, ox, H * lift, W, H);
      // The shadow map covers the whole country from afar and closes in on the door with the dive (sharper there),
      // in six steps rather than continuously: between two steps the shadows hold perfectly still.
      const near = Math.round(e * 6) / 6;
      fitShadow(lerp(0, tx * 0.85, near), lerp(0.1, tz * 0.85, near), 11.8 * Math.pow(6.2 / 11.8, near));
    };
    // Haze: starts just behind what the camera looks at and is complete a few of those distances away; measured
    // from the camera that really draws the frame (the home page flies its own around this scene).
    scene.onBeforeRender = (r, sc, cam) => {
      const d = cam.position.distanceTo(look);
      scene.fog.near = d * 0.96; scene.fog.far = d * lerp(2.5, 3.3, dive);
    };
    // The stage is compiled right after this function returns, and the materials must be compiled with shadows on:
    // js/gl.js only switches the shadow map on (opts.shadows) when the stage takes the canvas.
    ctx.renderer.shadowMap.enabled = true;
    // three compiles the shadow pass's depth shaders on the first shadow pass, on the main thread: a long first
    // frame on a slow phone. The same four programs (a mesh, an instanced mesh, one with instance colours, one
    // with a texture: the van) are asked for here instead, through the non-blocking compile, with a stand-in scene that gives them the same
    // cache key (same lights, a render target bound, back faces as the shadow pass draws them). If a three.js
    // update changes that key, nothing breaks: the first frame is simply as long as it would have been.
    // The stand-in materials live as long as the stage: disposing them would free the programs again.
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.BackSide });
    const dmMap = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.BackSide, map: vanTex.map });
    try {
      const warm = new THREE.Scene(), r = ctx.renderer, prev = r.getRenderTarget(), rt = new THREE.WebGLRenderTarget(1, 1);
      const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
      const key = new THREE.DirectionalLight();
      key.castShadow = true;
      const tinted = new THREE.InstancedMesh(tri, dm, 1);
      tinted.setColorAt(0, tmpC.set(0xffffff));
      warm.add(new THREE.HemisphereLight(), key, new THREE.DirectionalLight(), new THREE.Mesh(tri, dm), new THREE.InstancedMesh(tri, dm, 1), tinted, new THREE.InstancedMesh(tri, dmMap, 1));
      const done = () => { rt.dispose(); tri.dispose(); };
      r.setRenderTarget(rt);
      r.compileAsync(warm, camera).then(done, done);
      r.setRenderTarget(prev);
    } catch (err) { /* a warm-up, never a blocker */ }

    return {
      scene, camera,
      target: look, // where the camera looks this frame (read by the home page's dive rig; unused here)
      dispose() { sun.shadow.dispose(); dm.dispose(); dmMap.dispose(); },
      resize(w, h) {
        W = w; H = h; portrait = h > w * 1.05;
        camera.aspect = w / h;
        camera.fov = portrait ? 36 : 30;
        rig(0);
      },
      setProgress(p) { progress = p; },
      update(dt, time) {
        if (!time0) time0 = time;
        if (shared.tap) {
          const tap = shared.tap;
          shared.tap = null;
          if (tapAt(tap.x, tap.y) && shared.onPickup) shared.onPickup();
        }
        if (!ctx.reduced) simulate(dt, time - time0);
        rig(dt);
        if (ctx.reduced) stepStops(0, 0); // nothing moves by itself, but the pins still follow the dive
        return true;
      },
    };
  };
}
