// Confidentech: the car on a night map, tracked live.
// Entrance = one continuous shot on the shared renderer. It opens on the pre-rendered IKCO Tara
// (Blender Cycles frames of the owner's model: wheels spinning, lamps lit) driving on a procedural night
// map, and scrolling lifts the camera into the tracking view that follows the car along its route.
import { defineWorld } from '../../js/kit.js';
import strings from '../../strings/confidentech.js';
import { T, mapSVG, buildMap } from './map.js';

const url = (p) => new URL(p, import.meta.url).href;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const damp = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
const RAD = Math.PI / 180;

// What the DOM side and the WebGL side of the entrance share (the stage factory runs later, lazily).
export const E = { rtl: false, orbit: 0, hud: null };

// ---- The camera that rendered the car frames (Blender "HomeCam") -----------------------------------
// 55 mm lens on a 36 mm sensor at 960x600, 10.2 m from a point 0.55 m above the ground, 13 deg above
// the horizon. The shipped frames are the central 704x440 of that picture, so a quad of QUAD_W x QUAD_H
// at that point, facing the camera, shows a frame exactly as it was rendered.
const CAM = { dist: 10.2, elev: 13 * RAD, aim: 0.55 };
const QUAD_H = 2 * CAM.dist * (11.25 / 55) * (440 / 600);
const QUAD_W = QUAD_H * 1.6;
const HERO = 32; // turntable frame at rest: front three-quarter, nose to the left
const CAR_IN_FRAME = 0.7; // share of the frame's width the car itself covers at the hero angle

const GROUND_VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

// The night map. Streets and arteries come from a distance-field texture (crisp at any zoom). The
// ring road the car drives on, its lane marks, the live trail, the heading cone, the head-lamp pool
// and the signal ping are analytic.
const RING = { x: 32, z: 32, r: 20, half: 1.05 };
const GROUND_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uCar, uDir, uFog;
uniform float uTime, uCone, uBeam, uShade, uTrail, uPing, uCarA;
uniform vec2 uArc;
uniform vec3 cLand, cMass, cStreet, cArtery, cCore, cRoad, cEdge, cDash, cPark, cWater, cLive, cFog, cBeam, cTail;
varying vec3 vW;
const float T = ${T.toFixed(1)}, TAU = 6.28318531;
const vec2 RC = vec2(${RING.x.toFixed(1)}, ${RING.z.toFixed(1)});
const float RR = ${RING.r.toFixed(1)}, HALF = ${RING.half.toFixed(2)};
void main() {
  vec2 p = vW.xz;
  vec3 m = texture2D(uMap, vec2(p.x / T, 1.0 - p.y / T)).rgb;
  float dS = (m.r - 0.5) * 4.0, dM = (m.g - 0.5) * 4.0;
  vec2 rc = p - RC;
  float q = length(rc) - RR;
  float dE = abs(q) - HALF;
  float th = atan(rc.y, rc.x);
  float aS = max(fwidth(dS), 0.0008), aM = max(fwidth(dM), 0.0008), aE = max(fwidth(q), 0.0008);

  float street = 1.0 - smoothstep(-aS, aS, dS);
  float artery = 1.0 - smoothstep(-aM, aM, dM);
  float core = 1.0 - smoothstep(-aM, aM, dM + 0.19);
  float road = 1.0 - smoothstep(-aE, aE, dE);
  float edge = 1.0 - smoothstep(-aE, aE, abs(dE + 0.08) - 0.06);

  vec3 col = mix(cLand, cMass, smoothstep(0.3, 0.75, min(dS, dM)) * 0.9);
  col = mix(col, cPark, smoothstep(0.55, 0.9, m.b));
  col = mix(col, cWater, 1.0 - smoothstep(0.1, 0.45, m.b));
  col = mix(col, cStreet, street);
  col += cArtery * exp(-max(dM, 0.0) * 2.6) * 0.18;
  col = mix(col, cArtery, artery);
  col = mix(col, cCore, core * 0.8);
  col += cEdge * exp(-max(dE, 0.0) * 1.5) * 0.17;
  col = mix(col, cRoad, road);
  col = mix(col, cEdge, edge);
  float aP = aE * uArc.x / RR;
  float dash = (1.0 - smoothstep(-aP, aP, abs(fract(th * uArc.x) - 0.5) - 0.25)) * (1.0 - smoothstep(-aE, aE, abs(q) - 0.055));
  col = mix(col, cDash, dash * 0.8);

  vec2 rel = p - uCar;
  float f = dot(rel, uDir), sd = dot(rel, vec2(-uDir.y, uDir.x)), r = length(rel);
  // Signal ping travelling out through the street network.
  float pr = fract(uTime / 3.6);
  float ring = exp(-pow((r - 3.0 - pr * 60.0) / 1.5, 2.0)) * pow(1.0 - pr, 1.6);
  col += cLive * ring * (0.022 + 1.2 * max(street, max(artery, road))) * uPing;
  // Head-lamp pool and tail-lamp glow on the ground; contact shadow of the real-time car.
  float bf = max(f - 1.4, 0.0);
  float beam = smoothstep(1.3, 2.8, f) * exp(-bf * 0.16) * exp(-pow(sd / (0.8 + bf * 0.4), 2.0));
  col += cBeam * beam * uBeam * (0.5 + 0.5 * max(road, street));
  col += cTail * exp(-pow((f + 2.7) / 1.2, 2.0) - pow(sd / 1.25, 2.0)) * uBeam * 0.32;
  col *= 1.0 - uShade * 0.72 * exp(-pow(f / 2.25, 4.0) - pow(sd / 1.08, 4.0));

  // Distance: the city fades into the night, with a little warm haze before it goes.
  col += cArtery * 0.024 * smoothstep(24.0, 64.0, r);
  col = mix(col, cFog, smoothstep(uFog.x, uFog.y, r));

  // Live layer, drawn over the fog so it reads to the horizon: the road already driven (a dot per
  // position report), the position disc with its pulse, and the heading cone of the app's marker.
  float back = mod(uCarA - th, TAU) * RR;
  float tr = smoothstep(1.3, 2.0, back) * (1.0 - smoothstep(uTrail * 0.5, uTrail, back));
  float tq = abs(q);
  col += cLive * exp(-tq * 1.2) * tr * 0.28;
  col = mix(col, vec3(0.86, 0.9, 1.0), (1.0 - smoothstep(-aE, aE, tq - 0.33)) * tr * 0.9);
  col = mix(col, cLive, (1.0 - smoothstep(-aE, aE, tq - 0.24)) * tr);
  float dd = length(vec2((fract(th * uArc.y) - 0.5) / uArc.y * RR, q));
  col = mix(col, vec3(0.92, 0.95, 1.0), (1.0 - smoothstep(-aE, aE, dd - 0.44)) * tr);
  col = mix(col, cLive, (1.0 - smoothstep(-aE, aE, dd - 0.29)) * tr);
  float ht = fract(uTime / 1.6);
  float halo = exp(-pow((r - mix(2.4, 6.2, ht)) / 0.13, 2.0)) * (1.0 - ht) * 0.75;
  float cone = step(0.0, f) * (1.0 - smoothstep(0.0, 10.0, f)) * (1.0 - smoothstep(f * 0.44, f * 0.5, abs(sd)));
  col = mix(col, cLive, clamp(halo * (0.4 + 0.6 * uCone) + ((1.0 - smoothstep(2.7, 2.9, r)) * 0.24 + cone * 0.5) * uCone, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

// The car is never drawn in real time. Three sets of Blender (Cycles) frames of the owner's own model
// cover the whole shot:
//   hero    the turntable frame the app rests on (a32), wheels blurred by their own spin
//   orbit   nine turntable frames around it (a28..a36), for the pointer
//   path    48 frames along the scroll-driven camera move: from the hero view (13 deg above the
//           horizon) round to the tracking view from behind and above (58 deg)
// Every frame is shown on a camera-facing quad of the size it was rendered at, so it sits on the map
// exactly as a real car would. They were re-rendered with an IKCO Tara by ../../../../work/tara/ (scripts/render_path.py).
const PATH_N = 48, PATH_PER = 16, PATH_BOX = 5.2;
const unEase = (e) => (e < 0.5 ? Math.cbrt(e / 4) : 1 - Math.cbrt(2 * (1 - e)) / 2);

async function entranceStage(ctx) {
  const { THREE } = ctx;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 700);
  const C = (hex) => new THREE.Color(hex);
  const big = !ctx.isMobile;
  let alive = true;

  const [sdf, hero] = await Promise.all([
    ctx.loadTexture(url('./media/map-sdf.webp'), { srgb: false, mips: true, anisotropy: ctx.isMobile ? 4 : 8, repeat: true }),
    ctx.loadTexture(url(big ? './media/hero-d.webp' : './media/hero-m.webp'), { mips: big, anisotropy: 2 }),
  ]);

  const circ = Math.PI * 2 * RING.r;
  const U = {
    uMap: { value: sdf }, uCar: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(1, 0) }, uFog: { value: new THREE.Vector2(36, 104) },
    uTime: { value: 0 }, uCone: { value: 0 }, uBeam: { value: 1 }, uShade: { value: 0 }, uTrail: { value: 60 }, uPing: { value: 1 }, uCarA: { value: 0 },
    uArc: { value: new THREE.Vector2(Math.round(circ / 2.1) / (Math.PI * 2), Math.round(circ / 3.6) / (Math.PI * 2)) },
    cLand: { value: C('#141518') }, cMass: { value: C('#1B1D22') }, cStreet: { value: C('#434A58') }, cArtery: { value: C('#8A6B49') }, cCore: { value: C('#D6A56F') },
    cRoad: { value: C('#1F1E1F') }, cEdge: { value: C('#DE9C5E') }, cDash: { value: C('#F7D2A4') }, cPark: { value: C('#14251B') }, cWater: { value: C('#0B1522') },
    cLive: { value: C('#2962FF') }, cFog: { value: C('#141416') }, cBeam: { value: C('#FFE9C4') }, cTail: { value: C('#FF2A1A') },
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(640, 640), new THREE.ShaderMaterial({ uniforms: U, vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG }));
  ground.rotation.x = -Math.PI / 2;
  ground.frustumCulled = false;
  scene.add(ground);

  const mkQuad = (geo, tex) => { const q = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); q.renderOrder = 10; q.visible = false; scene.add(q); return q; };
  const heroGeo = new THREE.PlaneGeometry(QUAD_W, QUAD_H), pathGeo = new THREE.PlaneGeometry(PATH_BOX, PATH_BOX);
  const quadHero = mkQuad(heroGeo, hero);
  quadHero.visible = true;
  let quadOrbit = null;
  const quadPath = [null, null, null];   // one quad per sheet of 16 frames, in order
  let pathReady = 0;                      // how many sheets have arrived, counted from the first

  // The rest arrives after the first frame, one texture per task, so no upload lands on a busy frame.
  const later = (fn, ms) => setTimeout(() => { if (alive) fn(); }, ms);
  const lazy = async (file, opts) => {
    const tex = await ctx.loadTexture(url(file), opts);
    if (!alive) { tex.dispose(); return null; }
    await new Promise((res) => requestAnimationFrame(res));
    ctx.renderer.initTexture(tex);
    return tex;
  };
  later(async () => {
    for (let k = 0; k < 3; k++) {
      try {
        const tex = await lazy(`./media/path-${k}-${big ? 'd' : 'm'}.webp`, { mips: false, anisotropy: 1 });
        if (!tex) return;
        tex.repeat.set(0.25, 0.25);
        quadPath[k] = mkQuad(pathGeo, tex);
        pathReady = k + 1;
        ctx.invalidate();
      } catch (err) { return; /* the camera then stops at the last frame that did arrive */ }
    }
    try {
      const tex = await lazy(big ? './media/orbit-d.webp' : './media/orbit-m.webp', { mips: false, anisotropy: 1 });
      if (!tex) return;
      tex.repeat.set(1 / 3, 1 / 3);
      quadOrbit = mkQuad(heroGeo, tex);
    } catch (err) { /* the hero simply stays on its resting angle */ }
  }, 450);

  // ---- state ------------------------------------------------------------------------------------
  let w = 1, h = 1, portrait = true;
  let progress = 0, pShown = 0, phi = -0.9, orbit = 0, dirty = true;
  const tgt = new THREE.Vector3();
  const SPEED = 5.2; // map units per second along the ring
  const HOLD = 0.3; // progress until which the camera only pulls back (the hero frame stays valid)
  const L = { tan0: 0.3, cx0: 0.5, cy0: 0.32, dm: 22, tan1: 0.27, cx1: 0.5, cy1: 0.56, dist1: 46 };

  function layout() {
    portrait = h >= w;
    const aspect = w / h;
    // Hero: how wide the car itself is on screen, and where it sits.
    const carFrac = portrait ? clamp(0.86 - (aspect - 0.46) * 0.5, 0.56, 0.86) : clamp(0.4 - (aspect - 1.6) * 0.05, 0.3, 0.44);
    L.tan0 = QUAD_W / 2 / CAM.dist / (carFrac / CAR_IN_FRAME) / aspect;
    L.cx0 = portrait ? 0.5 : (E.rtl ? 0.4 : 0.6); // landscape: clear of the copy, which sits bottom-start
    L.cy0 = portrait ? 0.34 : 0.38;
    L.dm = CAM.dist * (portrait ? 2.1 : 2.3);
    // Tracking view: the car about 12 % of the stage height long, heading up the screen.
    const len = portrait ? 0.118 : 0.15;
    L.tan1 = Math.tan((portrait ? 15 : 13) * RAD);
    L.dist1 = (3.84 * 0.86) / len / 2 / L.tan1;
    L.cx1 = 0.5; L.cy1 = portrait ? 0.5 : 0.56;
    if (E.hud) { E.hud.style.setProperty('--ct-hx', `${(L.cx1 * 100).toFixed(2)}%`); E.hud.style.setProperty('--ct-hy', `${(L.cy1 * h - len * h * 0.5 - 44).toFixed(1)}px`); }
  }

  return {
    scene, camera,
    resize(nw, nh) { w = nw; h = nh; layout(); dirty = true; },
    setProgress(p) { progress = p; dirty = true; },
    update(dt, time) {
      const still = ctx.reduced;
      // The camera only travels as far as the frames that have arrived allow.
      const limit = pathReady >= 3 ? 1 : pathReady === 0 ? HOLD - 0.06 : HOLD + (1 - HOLD) * unEase((pathReady * PATH_PER - 0.6) / (PATH_N - 1));
      const pGoal = Math.min(progress, limit);
      pShown = still ? pGoal : (Math.abs(pGoal - pShown) < 0.0005 ? pGoal : damp(pShown, pGoal, 9, dt));
      const p = pShown;
      if (!still) {
        phi += (SPEED * dt) / RING.r;
        if (phi > Math.PI) phi -= Math.PI * 2;
      } else if (!dirty && E.orbit === orbit) return false;
      dirty = false;

      const carX = RING.x + RING.r * Math.cos(phi), carZ = RING.z + RING.r * Math.sin(phi);
      const heading = -phi - Math.PI / 2; // the car turns right, the ring's centre on its right
      const e = ease(clamp((p - HOLD) / (1 - HOLD)));
      // Pointer orbit (hero only): the map turns smoothly, the car steps through its turntable frames.
      const orbitOn = quadOrbit ? 1 - smooth(0.02, 0.1, p) : 0;
      orbit = !quadOrbit ? 0 : still ? E.orbit : damp(orbit, E.orbit, 5, dt);
      const orbitDeg = orbit * orbitOn;
      const frame = HERO - Math.round(orbitDeg / 10);

      const az = (40 + orbitDeg + 140 * e) * RAD + heading;
      const el = CAM.elev + (58 * RAD - CAM.elev) * e;
      const dist = lerp(lerp(CAM.dist, L.dm, smooth(0, HOLD + 0.04, p)), L.dist1, e);
      tgt.set(carX, lerp(CAM.aim, 0.3, e), carZ);
      camera.position.set(tgt.x + dist * Math.cos(el) * Math.cos(az), tgt.y + dist * Math.sin(el), tgt.z - dist * Math.cos(el) * Math.sin(az));
      camera.lookAt(tgt);
      camera.fov = (2 * Math.atan(lerp(L.tan0, L.tan1, e))) / RAD;
      camera.aspect = w / h;
      const k = smooth(0.3, 0.95, p);
      camera.setViewOffset(w, h, w * (0.5 - lerp(L.cx0, L.cx1, k)), h * (0.5 - lerp(L.cy0, L.cy1, k)), w, h);
      camera.updateProjectionMatrix();

      // Hand-over: the hero frame dissolves into the first frame of the path while the camera is still
      // where both were rendered from; after that the path frames follow the camera.
      const fade = pathReady ? smooth(HOLD - 0.06, HOLD + 0.03, p) : 0;
      const onHero = frame === HERO || !quadOrbit;
      quadHero.visible = fade < 1 && onHero;
      if (quadOrbit) quadOrbit.visible = fade < 1 && !onHero;
      if (fade < 1) {
        const q = onHero ? quadHero : quadOrbit;
        q.position.set(carX, CAM.aim, carZ);
        q.lookAt(camera.position);
        q.material.opacity = fade > 0 ? 1 - fade * fade : 1;
        if (!onHero) { const i = clamp(frame - 28, 0, 8); q.material.map.offset.set((i % 3) / 3, 1 - (Math.floor(i / 3) + 1) / 3); }
      }
      const f = Math.min(pathReady * PATH_PER - 1, Math.round(e * (PATH_N - 1)));
      const sheet = fade > 0 ? Math.floor(f / PATH_PER) : -1;
      for (let i = 0; i < 3; i++) {
        const q = quadPath[i];
        if (!q) continue;
        q.visible = i === sheet;
        if (i !== sheet) continue;
        const c = f - i * PATH_PER;
        q.material.map.offset.set((c % 4) / 4, 1 - (Math.floor(c / 4) + 1) / 4);
        q.material.opacity = Math.min(1, fade * 1.6);
        q.position.set(carX, CAM.aim, carZ);
        q.lookAt(camera.position);
      }

      U.uCar.value.set(carX, carZ);
      U.uCarA.value = phi;
      U.uDir.value.set(Math.cos(heading), -Math.sin(heading));
      U.uTime.value = time % 3600;
      U.uCone.value = smooth(0.4, 0.8, p);
      U.uBeam.value = lerp(1, 0.22, e);
      U.uShade.value = fade * 0.5;
      U.uTrail.value = lerp(62, 34, e);
      U.uFog.value.set(lerp(36, 80, e), lerp(104, 180, e));
      ground.position.set(carX, 0, carZ);
      return true;
    },
    dispose() { alive = false; },
  };
}

// The DOM half of the entrance: pointer orbit and the speed badge that appears over the tracked car.
function entranceDom(pin, api) {
  E.rtl = api.rtl;
  E.orbit = 0;
  const hud = api.el(`<div class="ct-hud" aria-hidden="true"><b>${api.num(64)}</b><span>${api.t('hud.unit')}</span></div>`);
  pin.appendChild(hud);
  E.hud = hud;
  let down = false, x0 = 0, base = 0;
  const vw = () => Math.max(1, pin.clientWidth);
  let width = 0;
  api.on(pin, 'pointerdown', (ev) => { down = true; x0 = ev.clientX; base = E.orbit; width = vw(); }, { passive: true });
  api.on(pin, 'pointermove', (ev) => {
    if (ev.pointerType === 'mouse' && !down) { if (!width) width = vw(); E.orbit = clamp((ev.clientX / width) * 2 - 1, -1, 1) * 28; }
    else if (down) E.orbit = clamp(base + ((ev.clientX - x0) / Math.max(1, width)) * 110, -40, 40);
    if (api.entranceStage) api.entranceStage.invalidate();
  }, { passive: true });
  const end = () => { down = false; E.orbit = 0; if (api.entranceStage) api.entranceStage.invalidate(); };
  api.on(pin, 'pointerup', end, { passive: true });
  api.on(pin, 'pointercancel', end, { passive: true });
  api.on(pin, 'pointerleave', end, { passive: true });
  api.on(window, 'resize', () => { width = 0; }, { passive: true });
  return { setProgress(p) { const k = smooth(0.78, 0.96, p); hud.style.opacity = k; hud.style.transform = `translate3d(-50%, ${((1 - k) * 10).toFixed(1)}px, 0)`; } };
}

// ---- Shared by the shift and the theatre ------------------------------------------------------------
// The map tile is vector art generated in the page and used as a repeating CSS background (one blob
// URL for the lifetime of the module, shared by every part and every rebuild of the world).
let mapURL = null;
function useMap(root) {
  if (!mapURL) mapURL = URL.createObjectURL(new Blob([mapSVG(1024)], { type: 'image/svg+xml' }));
  root.style.setProperty('--ct-map', `url("${mapURL}")`);
}
const HEADINGS = 16;
/** Sprite cell for a compass course (0 = north, clockwise). The sheet is 4 columns x 8 rows: 16 lit, then 16 unlit. */
const spriteCell = (course, lit = true) => { const i = ((Math.round(course / 22.5) % HEADINGS) + HEADINGS) % HEADINGS; return { col: i % 4, row: (i >> 2) + (lit ? 0 : 4) }; };
const spritePos = (course, lit) => { const c = spriteCell(course, lit); return `${(c.col / 3) * 100}% ${(c.row / 7) * 100}%`; };

const IC = {
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.8-3.6 3.8-5.6 7.5-5.6s6.7 2 7.5 5.6"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  engine: '<path d="M4 10.5h2.5v-2H10V7h4v1.5h2.2l1.8 2H20v6h-2V18H9l-2-2H4z"/><path d="M9.5 4.8h5"/>',
  gps: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
  battery: '<rect x="3.5" y="8" width="17" height="11" rx="2"/><path d="M7 8V6h3v2M14 8V6h3v2M6.8 13.5h3.4M14 13.5h3.2M15.6 11.9v3.2"/>',
  speed: '<path d="M4.6 17.5a8.5 8.5 0 1 1 14.8 0"/><path d="M12 13.5l4-5"/><circle cx="12" cy="13.5" r="1.3" fill="currentColor" stroke="none"/>',
  pin: '<path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0c0 5.4 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  chart: '<path d="M5.5 20v-8M12 20V5M18.5 20v-5" stroke-width="3"/>',
  gear: '<circle cx="12" cy="12" r="2.8"/><path d="M12 3.2l1.5 2.6 3-.4.5 3 2.6 1.5-1.3 2.7 1.3 2.7-2.6 1.5-.5 3-3-.4-1.5 2.6-1.5-2.6-3 .4-.5-3-2.6-1.5 1.3-2.7-1.3-2.7 2.6-1.5.5-3 3 .4z"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20z"/>',
  next: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  history: '<path d="M4.2 12a7.8 7.8 0 1 0 2.5-5.7"/><path d="M4 4.5v4.2h4.2"/><path d="M12 8v4.4l3 1.8"/>',
  route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8"/>',
  power: '<path d="M12 3.5v8"/><path d="M7 6.6a7.5 7.5 0 1 0 10 0"/>',
  powerOff: '<path d="M12 3.5v5"/><path d="M7 6.6a7.5 7.5 0 0 0 9.3 11.6M18.9 14.6A7.5 7.5 0 0 0 17 6.6"/><path d="M4 4l16 16"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4"/><path d="M19.8 4.2v4.2h-4.2"/>',
  check: '<circle cx="12" cy="12" r="8.5"/><path d="M8.2 12.2l2.7 2.7 4.9-5.4"/>',
  hourglass: '<path d="M7 3.5h10M7 20.5h10M8 3.5c0 4.5 8 4.5 8 8.5s-8 4-8 8.5M16 3.5c0 4.5-8 4.5-8 8.5s8 4 8 8.5"/>',
  erase: '<path d="M9 5.5h10.5v13H9L3.5 12z"/><path d="M12 9.5l5 5M17 9.5l-5 5"/>',
  shock: '<path d="M13 2.5l-1 5.5 4.5-2.5-2.5 4.5 6 .5-5 3 3.5 4.5-5.5-1.5-.5 5.5-2.5-5-4 3.5 1.5-5.5-5-1.5 5-2.5-3-4.5 5 2z"/>',
  zone: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="3 2.6"/><path d="M12 16.5s3.2-2.9 3.2-5.6a3.2 3.2 0 0 0-6.4 0c0 2.7 3.2 5.6 3.2 5.6z"/>',
  drag: '<path d="M4 12h16M7.5 8.5L4 12l3.5 3.5M16.5 8.5L20 12l-3.5 3.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const ic = (name, cls = '') => `<svg class="ct-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${IC[name]}</svg>`;

// ---- 2. Shift: "somewhere in this circle?" tightens into the car; then the car drives and the app's ---
// four answers arrive one by one: where it is, that it moves, a knock on it, and the engine cut-off.
// The car stays in the middle of the view and the map moves under it, as in the app's tracking screen.
const FEED = [['pin', 'live'], ['speed', 'ok'], ['shock', 'crit'], ['powerOff', 'cut']];
function shiftVisual(el, api) {
  const { t } = api;
  useMap(api.root);
  // Ghost positions: where the car "could be", around the true spot (map units, x right / y down).
  const ghosts = [[-9.5, -6.5, 292], [8.5, -9, 135], [11.5, 4.5, 22], [-6, 7.5, 202], [1.5, -13.5, 68]];
  el.innerHTML = `<div class="ct-sh">
    <div class="ct-sh__at">
      <div class="ct-sh__world"><div class="ct-sh__map"></div><div class="ct-sh__trail"></div></div>
      <i class="ct-sh__veil"></i>
      <i class="ct-sh__zone"></i>
      <svg class="ct-sh__ring" viewBox="-50 -50 100 100" aria-hidden="true"><circle r="49" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="1.2 2.2" vector-effect="non-scaling-stroke" pathLength="100"/></svg>
      ${ghosts.map(([, , hd]) => `<span class="ct-sh__ghost"><i class="ct-spr" style="background-position:${spritePos(hd, false)}"></i><b>${t('shift.q')}</b></span>`).join('')}
      <div class="ct-sh__marker"><i class="ct-sh__disc"></i><i class="ct-sh__pulse"></i><i class="ct-sh__knock"></i><i class="ct-sh__cone"></i><i class="ct-spr is-off"></i><i class="ct-spr is-lit"></i></div>
      <ol class="ct-sh__feed">
        ${FEED.map(([icon, sev], i) => `<li class="is-${sev}"><span class="ct-sh__fi">${ic(icon)}</span><b>${t(`shift.f${i + 1}.t`)}</b><small>${t(`shift.f${i + 1}.m`)}</small></li>`).join('')}
      </ol>
    </div>
  </div>`;
  const q = (sel) => el.querySelector(sel);
  const at = q('.ct-sh__at'), world = q('.ct-sh__world'), veil = q('.ct-sh__veil'), zone = q('.ct-sh__zone'), ring = q('.ct-sh__ring');
  const marker = q('.ct-sh__marker'), cone = q('.ct-sh__cone'), knock = q('.ct-sh__knock'), trailEl = q('.ct-sh__trail');
  const sprLit = q('.ct-sh__marker .is-lit'), sprOff = q('.ct-sh__marker .is-off'), disc = q('.ct-sh__disc');
  const ghostEls = [...el.querySelectorAll('.ct-sh__ghost')];
  const cards = [...el.querySelectorAll('.ct-sh__feed li')];
  // The drive follows real streets of the generated map: four blocks up a collector road, a right turn
  // onto an artery, and a stop half a block on.
  const m = buildMap();
  const N = (i, j) => m.node(i, j);
  const lerp2 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const spot = lerp2(N(8, 5), N(9, 5), 0.55);
  const pts = [N(7, 9), N(7, 8), N(7, 7), N(7, 6), N(7, 5), N(8, 5), spot];
  at.style.setProperty('--mx', spot[0].toFixed(3)); at.style.setProperty('--my', spot[1].toFixed(3));
  const lens = [], acc = [0];
  for (let i = 0; i < pts.length - 1; i++) { lens.push(Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])); acc.push(acc[i] + lens[i]); }
  const total = acc[acc.length - 1];
  const posAt = (d) => {
    const sLen = clamp(d, 0, total);
    let i = 0;
    while (i < lens.length - 1 && acc[i + 1] < sLen) i++;
    return lerp2(pts[i], pts[i + 1], (sLen - acc[i]) / lens[i]);
  };
  // Heading from a short chord around the car, so it turns through the corner instead of snapping.
  const courseAt = (d) => { const a = posAt(d - 1.1), b = posAt(d + 1.1); return (Math.atan2(b[0] - a[0], -(b[1] - a[1])) / RAD + 360) % 360; };
  let html = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
    html += `<i class="ct-sh__seg" style="--x:${(a[0] - spot[0]).toFixed(3)};--y:${(a[1] - spot[1]).toFixed(3)};--l:${lens[i].toFixed(3)};--a:${ang.toFixed(2)}deg"></i>`;
  }
  for (let i = 0; i < pts.length - 1; i++) html += `<i class="ct-sh__dot" style="--x:${(pts[i][0] - spot[0]).toFixed(3)};--y:${(pts[i][1] - spot[1]).toFixed(3)}"></i>`;
  trailEl.innerHTML = html;
  const segs = [...trailEl.querySelectorAll('.ct-sh__seg')].map((n, i) => ({ n, a: acc[i] / total, b: acc[i + 1] / total }));
  const dots = [...trailEl.querySelectorAll('.ct-sh__dot')].map((n, i) => ({ n, a: acc[i] / total, on: false }));
  api.inView(el, () => el.classList.add('ct-near'), { threshold: 0, margin: '120% 0px 120% 0px' });
  let lastCell = '';
  function apply(p) {
    const tight = smooth(0.04, 0.3, p);        // the circle closes in
    const found = smooth(0.24, 0.34, p);       // the car is there
    const drive = ease(clamp((p - 0.4) / 0.3)); // it drives, the map moves under it
    const hit = clamp((p - 0.72) / 0.1);       // a knock on the parked car
    const cut = smooth(0.84, 0.9, p);          // the engine is cut: lamps out
    const sc = lerp(1, 0.085, tight * tight * (3 - 2 * tight) * 0.5 + tight * 0.5);
    zone.style.transform = `translate3d(-50%,-50%,0) scale(${sc.toFixed(4)})`;
    zone.style.opacity = lerp(1, 0, smooth(0.26, 0.38, p)).toFixed(3);
    ring.style.transform = `translate3d(-50%,-50%,0) scale(${sc.toFixed(4)}) rotate(${(p * 70).toFixed(1)}deg)`;
    ring.style.opacity = (1 - found).toFixed(3);
    veil.style.opacity = lerp(0.62, 0, smooth(0.16, 0.42, p)).toFixed(3);
    ghostEls.forEach((g, i) => {
      const k = smooth(0.05 + i * 0.04, 0.2 + i * 0.04, p);
      g.style.opacity = (1 - k).toFixed(3);
      const pull = 1 - k * 0.55;
      g.style.transform = `translate3d(calc(${(ghosts[i][0] * pull).toFixed(3)} * var(--ct-mu) - 50%), calc(${(ghosts[i][1] * pull).toFixed(3)} * var(--ct-mu) - 50%), 0) scale(${(1 - k * 0.3).toFixed(3)})`;
    });
    // The car: always at the anchor. The map and the road already driven slide the other way.
    const d = drive * total, pos = posAt(d), course = courseAt(d);
    world.style.transform = `translate3d(calc(${(spot[0] - pos[0]).toFixed(3)} * var(--ct-mu)), calc(${(spot[1] - pos[1]).toFixed(3)} * var(--ct-mu)), 0)`;
    const cell = spritePos(course, true);
    if (cell !== lastCell) { lastCell = cell; sprLit.style.backgroundPosition = cell; sprOff.style.backgroundPosition = spritePos(course, false); }
    cone.style.transform = `rotate(${course.toFixed(1)}deg)`;
    cone.style.opacity = (1 - cut).toFixed(3);
    disc.style.opacity = lerp(1, 0.45, cut).toFixed(3);
    sprLit.style.opacity = (1 - cut).toFixed(3);
    marker.style.opacity = found.toFixed(3);
    marker.style.transform = `translate3d(-50%,-50%,0) scale(${lerp(0.6, 1, found).toFixed(3)})`;
    knock.style.opacity = (hit > 0 && hit < 1 ? Math.sin(hit * Math.PI) : 0).toFixed(3);
    knock.style.transform = `scale(${lerp(0.7, 2.1, hit).toFixed(3)})`;
    for (const sg of segs) sg.n.style.transform = `translate3d(calc(var(--x) * var(--ct-mu)), calc(var(--y) * var(--ct-mu) - 50%), 0) rotate(var(--a)) scaleX(${clamp((drive - sg.a) / (sg.b - sg.a)).toFixed(4)})`;
    for (const dt of dots) { const on = drive > dt.a + 0.015 && found > 0.5; if (on !== dt.on) { dt.on = on; dt.n.style.opacity = on ? 1 : 0; } }
    // The feed: each answer arrives under the previous ones and pushes them up one row.
    const k = [smooth(0.32, 0.4, p), smooth(0.45, 0.53, p), smooth(0.74, 0.81, p), smooth(0.85, 0.92, p)];
    cards.forEach((c, i) => {
      let rows = 0;
      for (let j = i + 1; j < k.length; j++) rows += k[j];
      c.style.opacity = k[i].toFixed(3);
      c.style.transform = `translate3d(-50%, calc(${(-rows).toFixed(3)} * var(--ct-row) + ${((1 - k[i]) * 16).toFixed(1)}px), 0) scale(${lerp(0.94, 1, k[i]).toFixed(3)})`;
    });
  }
  apply(0);
  return { setProgress: apply };
}

// ---- 4. Theatre: the app, recreated in HTML and re-languaged -------------------------------------------
// Four screens of the real Flutter app (home card with the turntable, live map, alerts, engine cut-off),
// rebuilt from its widgets and theme tokens. Every length is a multiple of --u.
const CUES = {
  off: '<g class="ct-zz"><path d="M44.5 6.5h6l-6 7h6"/><path d="M54 2.5h4.2L54 7.3h4.2"/></g>',
  on: '<circle cx="46.7" cy="28" r="3.2" opacity=".65" fill="currentColor" stroke="none"/><circle cx="51.8" cy="24.8" r="4.2" opacity=".48" fill="currentColor" stroke="none"/><circle cx="57.6" cy="21.2" r="5.1" opacity=".35" fill="currentColor" stroke="none"/>',
  moving: '<path d="M49.3 18.8h9.6" opacity=".95"/><path d="M49.3 23.6h12.2" opacity=".75"/><path d="M49.3 28.4h8.3" opacity=".55"/>',
  shock: '<path d="M46.5 15.5l3.5-4.5M50.5 19.5l6-2M43.5 12l.5-5.5"/><path d="M55 5.5l1.2 2.6 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4z" fill="currentColor" stroke="none" opacity=".85"/>',
};

function theatre(screen, api, th) {
  const { t } = api;
  const D = api.digits;
  const carName = t('ui.car');
  const media = (f) => api.media(`media/${f}`);
  const m = buildMap();
  useMap(api.root);
  const thumb = (state, cue, sev) => `<span class="ct-thumb is-${sev}"><img src="${media(state === 'off' ? 'side-off.webp' : 'side-on.webp')}" alt="" width="288" height="180" loading="lazy" decoding="async"><svg viewBox="0 0 64 40" aria-hidden="true">${CUES[cue]}</svg></span>`;
  const iconBox = (name, sev) => `<span class="ct-thumb is-icon is-${sev}">${ic(name)}</span>`;
  const row = (sev, pic, title, body, time, unread) => `<li class="is-${sev}${unread ? ' is-new' : ''}">${pic}<div><p><b>${title} (${carName})</b><time>${time}</time></p><small>${body}</small></div>${unread ? '<i class="ct-unread"></i>' : ''}</li>`;
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'x'];

  screen.innerHTML = `<div class="ct-app">
    <div class="ct-sb" aria-hidden="true"><span>${D('9:41')}</span><span class="ct-sb__r"><svg viewBox="0 0 18 12"><path d="M1 9.5h2.5v2H1zM5.2 7h2.5v4.5H5.2zM9.4 4.5h2.5v7H9.4zM13.6 1.5h2.5v10h-2.5z"/></svg><svg viewBox="0 0 26 12"><rect x=".7" y=".7" width="21.5" height="10.6" rx="3" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5"/><rect x="2.3" y="2.3" width="15" height="7.4" rx="1.6"/><path d="M23.8 4v4c.9-.3 1.5-1.1 1.5-2s-.6-1.7-1.5-2z" opacity=".5"/></svg></span></div>

    <section class="ct-view ct-home" data-view="home">
      <header class="ct-top"><span class="ct-ib">${ic('user')}</span><span class="ct-ib ct-ib--bell">${ic('bell')}<b>${api.num(2)}</b></span></header>
      <h4 class="ct-name">${carName}</h4>
      <p class="ct-state is-amber"><i></i>${t('ui.stopped')}</p>
      <p class="ct-tags"><span>${ic('engine')}${t('ui.engineOn')}</span><span>${ic('gps')}${t('ui.gps')}</span></p>
      <div class="ct-metrics">
        <div class="ct-metric is-ok"><p>${ic('battery')}${t('ui.battery')}</p><b>${api.num(12.6, { minimumFractionDigits: 1 })}<small>${t('ui.volt')}</small></b></div>
        <div class="ct-metric"><p>${ic('speed')}${t('ui.speed')}</p><b>${api.num(0)}<small>${t('ui.kmh')}</small></b></div>
      </div>
      <div class="ct-spin" role="img" tabindex="0" aria-label="${t('ui.spinLabel')}"><canvas width="560" height="350"></canvas><span class="ct-spin__hint">${ic('drag')}${t('ui.turnHint')}</span></div>
      <p class="ct-services">${ic('heart')}${t('ui.services')}<small>${t('ui.soon')}</small></p>
      <div class="ct-quick"><span>${ic('pin')}${t('ui.location')}</span><span>${ic('chart')}${t('ui.charts')}</span><span>${ic('gear')}${t('ui.settings')}</span></div>
      <p class="ct-dots" aria-hidden="true"><i class="is-on"></i><i></i></p>
    </section>

    <section class="ct-view ct-live" data-view="map">
      <div class="ct-live__map"></div>
      <canvas class="ct-live__trail" aria-hidden="true"></canvas>
      <div class="ct-mk" aria-hidden="true"><i class="ct-mk__disc"></i><i class="ct-mk__pulse"></i><i class="ct-spr"></i><span class="ct-mk__speed"><b></b><small>${t('hud.unit')}</small></span></div>
      <div class="ct-info">
        <span class="ct-info__av"><img class="is-on" src="${media('car-on.webp')}" alt="" width="704" height="440" loading="lazy" decoding="async"><img class="is-off" src="${media('car-off.webp')}" alt="" width="704" height="440" loading="lazy" decoding="async"></span>
        <div class="ct-info__tx"><b>${carName}</b><p class="ct-st"><i></i><span data-live="moving">${t('ui.moving')}</span><span data-live="parked">${t('ui.parked')}</span></p><small>${t('ui.liveNow')}</small></div>
        <div class="ct-info__sp"><b data-speed>${api.num(64)}</b><small>${t('hud.unit')}</small></div>
      </div>
      <div class="ct-live__bar" aria-hidden="true"><span>${ic('history')}${t('ui.history')}</span><span>${ic('route')}${t('ui.directions')}</span></div>
    </section>

    <section class="ct-view ct-alerts" data-view="alerts">
      <header class="ct-appbar"><button class="ct-back" type="button" aria-label="${t('ui.backLabel')}">${ic('back')}</button><h4>${t('ui.alerts')}</h4></header>
      <p class="ct-filter" aria-hidden="true"><span class="is-on">${t('ui.all')}</span><span>${t('ui.a.shock')}</span><span>${t('ui.a.geo')}</span><span>${t('ui.a.batt')}</span></p>
      <ul class="ct-list">
        ${row('crit', thumb('off', 'shock', 'crit'), t('ui.a.shock'), t('ui.a.shockB'), D('02:14'), true)}
        ${row('warn', thumb('on', 'on', 'warn'), t('ui.a.ignOn'), t('ui.a.ignOnB'), D('21:40'), false)}
        ${row('warn', thumb('on', 'moving', 'warn'), t('ui.a.speed'), t('ui.a.speedB'), D('18:05'), false)}
        ${row('info', iconBox('zone', 'info'), t('ui.a.geo'), t('ui.a.geoB'), D('17:52'), false)}
        ${row('info', thumb('off', 'off', 'info'), t('ui.a.ignOff'), t('ui.a.ignOffB'), D('08:31'), false)}
        ${row('warn', iconBox('battery', 'warn'), t('ui.a.batt'), t('ui.a.battB'), t('ui.yesterday'), false)}
      </ul>
    </section>

    <section class="ct-view ct-relay" data-view="relay">
      <header class="ct-appbar"><span class="ct-back" aria-hidden="true">${ic('back')}</span><h4>${t('ui.cutTitle')}</h4></header>
      <div class="ct-hero"><img class="is-on" src="${media('car-on.webp')}" alt="" width="704" height="440" loading="lazy" decoding="async"><img class="is-off" src="${media('car-off.webp')}" alt="" width="704" height="440" loading="lazy" decoding="async"></div>
      <h4 class="ct-name">${carName}</h4>
      <p class="ct-pill"><i></i><span data-pill="on">${t('ui.stopped')} · ${t('ui.engineOn')}</span><span data-pill="off">${t('ui.engineOff')}</span></p>
      <div class="ct-badge"><span class="ct-badge__ic">${ic('power')}${ic('powerOff')}</span><span class="ct-badge__tx"><b data-badge="on">${t('ui.connected')}</b><b data-badge="off">${t('ui.cut')}</b><small>${t('ui.report')}</small></span>${ic('refresh')}</div>
      <div class="ct-rbtns">
        <button class="ct-rbtn ct-rbtn--cut" type="button" data-act="cut">${ic('powerOff')}<span>${t('ui.btnCut')}</span></button>
        <button class="ct-rbtn ct-rbtn--connect" type="button" data-act="connect">${ic('power')}<span>${t('ui.btnConnect')}</span></button>
      </div>
      <p class="ct-last" role="status"><span class="ct-last__ic">${ic('hourglass')}${ic('check')}</span><span data-last></span></p>
      <ul class="ct-set" aria-hidden="true">
        <li><span>${ic('shock')}${t('ui.set.shock')}</span><span class="ct-seg"><i>${t('ui.set.low')}</i><i class="is-on">${t('ui.set.mid')}</i><i>${t('ui.set.high')}</i></span></li>
        <li><span>${ic('zone')}${t('ui.set.zone')}</span><b>${t('ui.set.zoneV')}</b>${ic('next', 'ct-flip')}</li>
        <li><span>${ic('speed')}${t('ui.set.speed')}</span><b>${api.num(110)} ${t('ui.kmh')}</b>${ic('next', 'ct-flip')}</li>
      </ul>
    </section>

    <button class="ct-banner" type="button">${thumb('off', 'shock', 'crit')}<span class="ct-banner__tx"><b>${t('ui.bannerTitle', { car: carName })}</b><small>${t('ui.bannerBody')}</small></span>${ic('next', 'ct-flip')}</button>

    <i class="ct-scrim"></i>
    <div class="ct-sheet" role="dialog" aria-modal="true" aria-labelledby="ct-sheet-h">
      <p class="ct-sheet__h">${ic('powerOff', 'ct-ic--cut')}${ic('power', 'ct-ic--connect')}<b id="ct-sheet-h"></b></p>
      <p class="ct-sheet__b"></p>
      <div class="ct-code"><b class="ct-code__show"></b><span class="ct-code__in" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>
      <p class="ct-sheet__err" role="alert">${t('ui.mismatch')}</p>
      <div class="ct-sheet__btns"><button class="ct-btn is-ghost" type="button" data-sheet="cancel">${t('ui.cancel')}</button><button class="ct-btn is-go" type="button" data-sheet="send">${t('ui.send')}</button></div>
      <div class="ct-keys">${keys.map((k) => (k === '' ? '<i></i>' : k === 'x' ? `<button type="button" data-k="x" aria-label="${t('ui.delete')}">${ic('erase')}</button>` : `<button type="button" data-k="${k}">${D(k)}</button>`)).join('')}</div>
    </div>
    <p class="ct-toast" role="status"></p>
    <i class="ct-homebar" aria-hidden="true"></i>
  </div>`;

  const $ = (sel) => screen.querySelector(sel);
  const app = $('.ct-app');
  const views = { home: $('.ct-home'), map: $('.ct-live'), alerts: $('.ct-alerts'), relay: $('.ct-relay') };
  const show = (name) => { for (const k in views) views[k].classList.toggle('is-on', k === name); };
  let step = -1, timers = [], u = 1, seen = false;
  const after = (ms, fn) => { const id = setTimeout(fn, api.reduced ? Math.min(ms, 80) : ms); timers.push(id); };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

  // -- Home: the turntable. 36 pre-rendered frames in four sheets, decoded off the main thread. -------
  const spin = $('.ct-spin'), cv = spin.querySelector('canvas'), c2 = cv.getContext('2d');
  const FW = 560, FH = 350, sheets = [null, null, null, null];
  let angle = HERO, shown = -1, loading = false, introDone = false, dragging = false;
  const frameOf = (a) => ((Math.round(a) % 36) + 36) % 36;
  function draw() {
    const i = frameOf(angle);
    if (i === shown) return;
    const k = (i - 27 + 36) % 36, sh = sheets[Math.floor(k / 9)];
    if (!sh) return; // hold the previous frame until this sheet has arrived
    const j = k % 9;
    c2.clearRect(0, 0, FW, FH);
    c2.drawImage(sh, (j % 3) * FW, Math.floor(j / 3) * FH, FW, FH, 0, 0, FW, FH);
    shown = i;
  }
  const setAngle = (a) => { angle = a; draw(); };
  async function loadSheets() {
    if (loading) return;
    loading = true;
    for (const n of [0, 3, 1, 2]) {
      try {
        const blob = await (await fetch(media(`spin-${n}.webp`))).blob();
        sheets[n] = await createImageBitmap(blob);
      } catch (err) { continue; }
      shown = shown === frameOf(angle) ? shown : -1;
      draw();
      if (n === 3) intro();
    }
  }
  function intro() {
    if (introDone || api.reduced || dragging || step !== 0 || !seen) return;
    if (!sheets[0] || !sheets[3]) return;
    introDone = true;
    api.tween({ from: HERO - 9, to: HERO, duration: 1400, ease: (x) => 1 - Math.pow(1 - x, 3), onUpdate: (v) => { if (!dragging) setAngle(v); } });
  }
  let x0 = 0, a0 = 0, sw = 1;
  api.on(spin, 'pointerdown', (ev) => { dragging = true; introDone = true; x0 = ev.clientX; a0 = angle; sw = Math.max(1, spin.clientWidth); spin.classList.add('is-used'); try { spin.setPointerCapture(ev.pointerId); } catch (err) { /* synthetic pointers */ } });
  api.on(spin, 'pointermove', (ev) => { if (dragging) setAngle(a0 - ((ev.clientX - x0) / (sw / 36)) * 0.9); }, { passive: true });
  const drop = () => { dragging = false; };
  api.on(spin, 'pointerup', drop); api.on(spin, 'pointercancel', drop);
  api.on(spin, 'keydown', (ev) => { if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); introDone = true; spin.classList.add('is-used'); setAngle(Math.round(angle) + (ev.key === 'ArrowLeft' ? 1 : -1)); } });

  // -- Live map: the marker follows a loop of real streets of the generated map. ---------------------
  const MU = 17; // --u per map unit on the phone map
  const N = (i, j) => m.node(i, j);
  const loop = (() => {
    const V = [N(3, 13), N(7, 9), N(6, 9), N(5, 9), N(4, 9), N(3, 9), N(3, 10), N(3, 11), N(3, 12)];
    const pts = [], n = V.length;
    for (let i = 0; i < n; i++) {
      const p0 = V[(i + n - 1) % n], p1 = V[i], p2 = V[(i + 1) % n];
      const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const d = Math.min(1.5, l1 * 0.45, l2 * 0.45);
      const a = [p1[0] + ((p0[0] - p1[0]) / l1) * d, p1[1] + ((p0[1] - p1[1]) / l1) * d], b = [p1[0] + ((p2[0] - p1[0]) / l2) * d, p1[1] + ((p2[1] - p1[1]) / l2) * d];
      for (let k = 0; k <= 8; k++) { const q = k / 8, w = 1 - q; pts.push([w * w * a[0] + 2 * w * q * p1[0] + q * q * b[0], w * w * a[1] + 2 * w * q * p1[1] + q * q * b[1]]); }
    }
    const acc = [0];
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; acc.push(acc[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    let x0b = Infinity, x1b = -Infinity, y0b = Infinity, y1b = -Infinity;
    for (const q of pts) { x0b = Math.min(x0b, q[0]); x1b = Math.max(x1b, q[0]); y0b = Math.min(y0b, q[1]); y1b = Math.max(y1b, q[1]); }
    const total = acc[pts.length];
    const at = (s) => {
      s = ((s % total) + total) % total;
      let lo = 0, hi = pts.length;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (acc[mid] <= s) lo = mid; else hi = mid; }
      const a = pts[lo], b = pts[(lo + 1) % pts.length], k = (s - acc[lo]) / Math.max(1e-6, acc[lo + 1] - acc[lo]);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[0] - a[0], -(b[1] - a[1])) / RAD];
    };
    return { at, total, cx: (x0b + x1b) / 2, cy: (y0b + y1b) / 2 };
  })();
  const SX = 195, SY = 356; // where the centre of the loop sits on the phone screen, in --u
  const toU = (x, y) => [SX + (x - loop.cx) * MU, SY + (y - loop.cy) * MU];
  const mapEl = $('.ct-live__map');
  mapEl.style.setProperty('--bx', (SX - loop.cx * MU).toFixed(2));
  mapEl.style.setProperty('--by', (SY - loop.cy * MU).toFixed(2));
  const mk = $('.ct-mk'), mkSpr = mk.querySelector('.ct-spr'), mkSpeed = mk.querySelector('.ct-mk__speed b'), cardSpeed = $('[data-speed]');
  const trail = $('.ct-live__trail'), tc = trail.getContext('2d');
  const TB = { x: SX - 172, y: SY - 172, s: 344 }; // trail canvas box, in --u
  let dist = loop.total * 0.2, live = true, lastCell = '', lastSpeed = -1, speed = 62, turn = 0, lastCourse = 0, dpr = 1;
  function sizeTrail() {
    u = Math.max(0.2, screen.clientWidth / 390);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(TB.s * u * dpr);
    if (trail.width !== px) { trail.width = px; trail.height = px; }
    paint(0);
  }
  function paint(dt) {
    const [x, y, course] = loop.at(dist);
    const [ux, uy] = toU(x, y);
    mk.style.transform = `translate3d(${(ux * u).toFixed(2)}px, ${(uy * u).toFixed(2)}px, 0)`;
    const cell = spritePos(course, live);
    if (cell !== lastCell) { mkSpr.style.backgroundPosition = cell; lastCell = cell; }
    // Speed eases down through corners, as a driver would.
    let dc = course - lastCourse; dc = ((dc + 540) % 360) - 180; lastCourse = course;
    if (dt > 0) { turn = damp(turn, Math.min(1, Math.abs(dc) / (dt * 70)), 6, dt); speed = damp(speed, live ? lerp(66, 31, turn) : 0, 3, dt); }
    const shownSpeed = Math.round(speed);
    if (shownSpeed !== lastSpeed) { lastSpeed = shownSpeed; const txt = api.num(shownSpeed); mkSpeed.textContent = txt; cardSpeed.textContent = live ? txt : '–'; }
    // Trail: the last stretch of road, a dot for every position report.
    const k = u * dpr;
    tc.setTransform(1, 0, 0, 1, 0, 0);
    tc.clearRect(0, 0, trail.width, trail.height);
    tc.setTransform(k, 0, 0, k, -TB.x * k, -TB.y * k);
    const LEN = 15, STEP = 0.35;
    tc.lineCap = 'round'; tc.lineJoin = 'round';
    for (const [wd, col] of [[7.5, 'rgba(255,255,255,0.8)'], [5, '#2962FF']]) {
      tc.beginPath();
      for (let s = 0; s <= LEN; s += STEP) { const q = loop.at(dist - 1.2 - s); const [qx, qy] = toU(q[0], q[1]); if (s === 0) tc.moveTo(qx, qy); else tc.lineTo(qx, qy); }
      tc.strokeStyle = col; tc.lineWidth = wd; tc.stroke();
    }
    const first = Math.ceil((dist - 1.2 - LEN) / 1.9) * 1.9;
    for (let s = first; s < dist - 1.6; s += 1.9) {
      const q = loop.at(s); const [qx, qy] = toU(q[0], q[1]);
      tc.beginPath(); tc.arc(qx, qy, 5.2, 0, Math.PI * 2); tc.fillStyle = 'rgba(255,255,255,0.85)'; tc.fill();
      tc.beginPath(); tc.arc(qx, qy, 3.6, 0, Math.PI * 2); tc.fillStyle = '#2962FF'; tc.fill();
    }
    // Fade the tail out.
    tc.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i++) { const q = loop.at(dist - 1.2 - LEN + i * 0.9); const [qx, qy] = toU(q[0], q[1]); tc.beginPath(); tc.arc(qx, qy, 9, 0, Math.PI * 2); tc.fillStyle = `rgba(0,0,0,${(0.8 - i * 0.13).toFixed(2)})`; tc.fill(); }
    tc.globalCompositeOperation = 'source-over';
  }
  const ro = new ResizeObserver(sizeTrail);
  ro.observe(screen);
  api.loop(screen, (dt) => {
    if (step !== 1 && !(step === 2 && speed > 0.5)) return;
    if (!api.reduced) dist += dt * 3.1 * (live ? 1 : Math.min(1, speed / 30));
    paint(dt);
  });
  function setLive(on) { live = on; app.classList.toggle('ct-parked', !on); lastCell = ''; if (api.reduced) { speed = on ? 62 : 0; lastSpeed = -1; } paint(0); }

  // -- Alerts: the banner arrives, a tap opens the list. ---------------------------------------------
  const banner = $('.ct-banner');
  api.on(banner, 'click', () => { if (step !== 2) return; banner.classList.remove('is-on'); show('alerts'); th.focus(0); });
  api.on($('.ct-alerts .ct-back'), 'click', () => { if (step === 2) show('map'); });

  // -- Engine cut-off: two buttons, a typed four-digit confirmation, then the tracker's own answer. ---
  const sheet = $('.ct-sheet'), scrim = $('.ct-scrim'), toast = $('.ct-toast'), lastLine = $('[data-last]');
  const slots = [...sheet.querySelectorAll('.ct-code__in i')], sendBtn = sheet.querySelector('[data-sheet="send"]');
  const R = { cut: false, busy: false, mode: null, code: '', typed: '' };
  const paintRelay = () => {
    app.classList.toggle('ct-cut', R.cut);
    $('[data-act="cut"]').disabled = R.busy || R.cut;
    $('[data-act="connect"]').disabled = R.busy || !R.cut;
  };
  const paintCode = () => { slots.forEach((n, i) => { n.textContent = R.typed[i] ? D(R.typed[i]) : ''; n.classList.toggle('is-next', i === R.typed.length); }); sendBtn.disabled = R.mode === 'cut' && R.typed.length < 4; };
  function openSheet(mode) {
    R.mode = mode; R.typed = '';
    R.code = String(Math.floor(Math.random() * 9000) + 1000);
    sheet.classList.toggle('ct-sheet--cut', mode === 'cut');
    sheet.classList.remove('is-wrong');
    sheet.querySelector('#ct-sheet-h').textContent = t(mode === 'cut' ? 'ui.sheetCut' : 'ui.sheetConnect');
    sheet.querySelector('.ct-sheet__b').textContent = t(mode === 'cut' ? 'ui.sheetCutBody' : 'ui.sheetConnectBody');
    sheet.querySelector('.ct-code__show').textContent = D(R.code);
    paintCode();
    app.classList.add('ct-sheet-open');
    th.focus(1);
  }
  function closeSheet() { R.mode = null; app.classList.remove('ct-sheet-open'); }
  function say(msg) { toast.textContent = msg; toast.classList.add('is-on'); after(2400, () => toast.classList.remove('is-on')); }
  function send() {
    if (R.mode === 'cut' && R.typed !== R.code) { R.typed = ''; sheet.classList.add('is-wrong'); paintCode(); return; }
    const cutting = R.mode === 'cut';
    closeSheet(); th.focus(0);
    R.busy = true; paintRelay();
    say(t(cutting ? 'ui.sentCut' : 'ui.sentConnect'));
    app.classList.add('ct-waiting'); app.classList.remove('ct-done');
    lastLine.textContent = t('ui.waiting');
    after(2100, () => {
      R.busy = false; R.cut = cutting; paintRelay();
      app.classList.remove('ct-waiting'); app.classList.add('ct-done');
      lastLine.textContent = t(cutting ? 'ui.doneCut' : 'ui.doneConnect');
    });
  }
  api.on(views.relay, 'click', (ev) => { const b = ev.target.closest('[data-act]'); if (b && !b.disabled && step === 3) openSheet(b.dataset.act); });
  api.on(sheet, 'click', (ev) => {
    const k = ev.target.closest('[data-k]'), s = ev.target.closest('[data-sheet]');
    if (k && R.mode === 'cut') { sheet.classList.remove('is-wrong'); if (k.dataset.k === 'x') R.typed = R.typed.slice(0, -1); else if (R.typed.length < 4) R.typed += k.dataset.k; paintCode(); }
    if (s && s.dataset.sheet === 'cancel') { closeSheet(); th.focus(0); }
    if (s && s.dataset.sheet === 'send' && !s.disabled) send();
  });
  api.on(scrim, 'click', () => { if (R.mode === 'connect') { closeSheet(); th.focus(0); } });
  function resetRelay() { R.cut = false; R.busy = false; closeSheet(); app.classList.remove('ct-waiting', 'ct-done'); lastLine.textContent = ''; toast.classList.remove('is-on'); paintRelay(); }

  api.inView(th.scene, () => { seen = true; app.classList.add('ct-near'); loadSheets(); intro(); }, { threshold: 0, margin: '60% 0px 60% 0px' });
  resetRelay();
  return {
    setStep(i) {
      step = i;
      clearTimers(); closeSheet(); banner.classList.remove('is-on'); toast.classList.remove('is-on');
      th.focus(0);
      if (i === 0) { show('home'); intro(); }
      else if (i === 1) { show('map'); setLive(true); }
      else if (i === 2) { show('map'); setLive(false); after(1100, () => banner.classList.add('is-on')); }
      else { show('relay'); resetRelay(); }
    },
    onClose() { clearTimers(); },
    destroy() { clearTimers(); ro.disconnect(); for (const b of sheets) if (b && b.close) b.close(); },
  };
}

export default defineWorld({
  id: 'confidentech',
  strings,
  palette: { ground2: '#18181B', ink2: '#B4ADA8', line: 'rgb(245 242 239 / 0.14)', accentInk: '#1F1F1F' },
  entrance: { stage: entranceStage, stageOpts: { clear: 0x141416, clearAlpha: 1 }, scroll: 120, build: entranceDom },
  shift: { build: shiftVisual, scroll: 260 },
  numbers: [
    { value: 380, prefixKey: 'n.approx', key: 'n1' },
    { value: 306, prefixKey: 'n.approx', key: 'n2' },
    { text: 'n3.val', key: 'n3' },
    { value: 3, key: 'n4' },
  ],
  theatre: { device: 'phone', steps: 4, build: theatre },
  hood: 4,
});
