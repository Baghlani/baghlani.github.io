// Iran Gate entrance: the sunflower. Every app is a seed in a phyllotaxis spiral (golden angle), the
// colours arranged as a wheel; one app at a time is lit and shown large in the hub. Recreated from the
// parked prototype iran-gate/web/design/hero/sunflower (not part of the live site) on the shared
// renderer: one instanced draw for all the seeds, one for the hub, one full-screen pass for the disc.
// The flower drifts, can be dragged or tapped, and scrolling turns it and pulls back until it is whole.
import { NoToneMapping } from 'three';
import { SEEDS } from './seeds-data.js';

export const STAGE_OPTS = { clear: 0x111113, clearAlpha: 1, toneMapping: NoToneMapping };

const COLS = 13, ROWS = 12;               // media/seeds.webp
const N = SEEDS.length;
const GA = Math.PI * (3 - Math.sqrt(5));
const TAU = Math.PI * 2;
const REF = 280;                          // radius of the flower in layout units
const NOTCH = -Math.PI / 2;               // the top of the dial (screen y points down)
const DRIFT = 0.045;                      // radians per second
const TURN = 1.5;                         // radians turned by the entrance scroll
const HOLD = 2.6;                         // seconds an app stays lit
// Apps a visitor is likely to recognise: the flower lights the one of these nearest the top of the dial.
const KNOWN = ['ChatGPT', 'Spotify', 'YouTube', 'Telegram', 'Canva', 'Duolingo', 'CapCut', 'Instagram', 'LinkedIn', 'Snapchat', 'Claude', 'Perplexity',
  'Google Drive', 'Microsoft Word', 'Apple Music', 'Prime Video', 'Twitch', 'Reddit', 'X', 'Zoom Workplace', 'Dropbox', 'Notion', 'Adobe Photoshop',
  'SoundCloud', 'YouTube Music', 'Deezer', 'Grammarly', 'Apple TV', 'HBO Max', 'Crunchyroll', 'Strava', 'Calm', 'Microsoft OneDrive', 'Lightroom'];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

// ---- Layout (ported from the prototype): a tapered sunflower, larger seeds towards the centre --------
function tapered(sMin, sMax, gap, hub) {
  const cOf = (s) => (s + gap) / 1.5;
  const sizeAt = (r, R) => sMax - (sMax - sMin) * clamp((r - hub) / (R - hub));
  let R = Math.sqrt(N) * cOf((sMin + sMax) / 2) + hub, out = [];
  for (let pass = 0; pass < 4; pass++) {
    out = [];
    let r2 = hub * hub;
    for (let i = 0; i < N; i++) {
      const c = cOf(sizeAt(Math.sqrt(r2), R));
      r2 += c * c * (i === 0 ? 0.5 : 1);
      const r = Math.sqrt(r2), t = i * GA;
      out.push({ r, t: wrap(t), x: r * Math.cos(t), y: r * Math.sin(t), size: sizeAt(r, R) });
    }
    R = out[N - 1].r;
  }
  return out;
}

function layout() {
  const gap = 4.5, taper = 1.45, hubK = 2.25;
  let lo = 10, hi = 44;
  for (let k = 0; k < 22; k++) {
    const s = (lo + hi) / 2, sl = tapered(s, s * taper, gap, s * taper * hubK);
    if (sl[N - 1].r + sl[N - 1].size / 2 > REF) hi = s; else lo = s;
  }
  const sMax = lo * taper, hub = sMax * hubK;
  return { slots: tapered(lo, sMax, gap, hub), hubR: hub - sMax / 2 - gap };
}

function hsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0;
  if (d) h = (mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  return { h: (h + 360) % 360, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l, chroma: d };
}

// The colour wheel: ring by ring from the centre out, apps ordered by hue follow the slots ordered by
// angle; the colourless icons take the inner rings.
function wheel(slots) {
  const apps = SEEDS.map((s, i) => { const c = hsl(s[2]); return { i, h: c.h, chroma: c.s < 0.18 || c.l < 0.13 || c.l > 0.93 ? 0 : c.chroma }; });
  [...apps].sort((a, b) => a.h - b.h).forEach((a, rank) => { a.wheel = NOTCH + (rank / N) * TAU; });
  const order = [...apps].sort((a, b) => a.chroma - b.chroma || a.wheel - b.wheel);
  const slotOf = new Array(N);
  for (let i = 0; i < N;) {
    const j = Math.min(N, i + Math.max(9, Math.round(Math.sqrt(i + 12) * 3)));
    const rs = Array.from({ length: j - i }, (_, k) => i + k).sort((a, b) => slots[a].t - slots[b].t);
    const ra = order.slice(i, j).sort((a, b) => wrap(a.wheel) - wrap(b.wheel));
    let best = 0, bestE = Infinity;
    for (let sh = 0; sh < rs.length; sh++) {
      let e = 0;
      for (let k = 0; k < rs.length; k++) { const d = wrap(slots[rs[(k + sh) % rs.length]].t - ra[k].wheel); e += d * d; }
      if (e < bestE) { bestE = e; best = sh; }
    }
    for (let k = 0; k < rs.length; k++) slotOf[ra[k].i] = rs[(k + best) % rs.length];
    i = j;
  }
  return slotOf;
}

// ---- Shaders --------------------------------------------------------------------------------------------
const SEED_VERT = /* glsl */`
  attribute vec2 aPos; attribute float aSize, aCell, aId; attribute vec3 aColor;
  uniform float uRot, uScale, uFocus, uFocusK, uPrev, uPrevK;
  uniform vec2 uRes, uCentre;
  varying vec2 vQ, vPx; varying vec3 vColor; varying float vCell, vHi, vTile;
  void main() {
    float c = cos(uRot), s = sin(uRot);
    vec2 p = vec2(aPos.x * c - aPos.y * s, aPos.x * s + aPos.y * c) * uScale;
    float hi = (1.0 - step(0.5, abs(aId - uFocus))) * uFocusK + (1.0 - step(0.5, abs(aId - uPrev))) * uPrevK;
    float size = aSize * uScale * (1.0 + 0.36 * hi);
    vec2 q = position.xy * 1.6;                       // room for the shadow around the tile
    vec2 px = uCentre + p + vec2(q.x, -q.y) * size;
    gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
    vQ = q; vPx = px; vColor = aColor; vCell = aCell; vHi = hi; vTile = size;
  }`;

const SEED_FRAG = /* glsl */`
  uniform sampler2D uMap; uniform vec3 uBone; uniform vec2 uShadeX, uShadeY; uniform float uShade, uDim;
  varying vec2 vQ, vPx; varying vec3 vColor; varying float vCell, vHi, vTile;
  float box(vec2 p) { vec2 q = abs(p) - 0.5 + 0.23; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.23; }
  void main() {
    float aa = 1.1 / vTile;
    float d = box(vQ);
    float face = 1.0 - smoothstep(-aa, aa, d);
    float slab = 1.0 - smoothstep(-aa, aa, box(vQ + vec2(0.0, 0.075)));
    float shadow = (1.0 - smoothstep(-0.16, 0.22, box(vQ + vec2(0.0, 0.17)))) * 0.5;
    float ring = vHi * (1.0 - smoothstep(aa * 0.5, aa * 1.8, abs(d - 0.075)));
    float alpha = max(max(face, slab), max(shadow, ring));
    if (alpha < 0.004) discard;
    vec3 col = vec3(0.0);
    col = mix(col, vColor * 0.3, slab);
    if (face > 0.0) {
      float i = floor(vCell + 0.5);
      vec2 cell = vec2(mod(i, ${COLS}.0), floor(i / ${COLS}.0));
      vec2 t = clamp(vQ + 0.5, 0.0, 1.0) * 0.98 + 0.01;
      vec3 icon = texture2D(uMap, vec2((cell.x + t.x) / ${COLS}.0, 1.0 - (cell.y + 1.0 - t.y) / ${ROWS}.0)).rgb;
      float gloss = smoothstep(0.85, 0.0, length((vQ - vec2(-0.18, 0.52)) * vec2(0.8, 1.35)));
      icon += gloss * 0.11;
      icon *= 1.0 - 0.16 * smoothstep(-0.12, -0.5, vQ.y);
      icon += 0.14 * smoothstep(-0.055, -0.008, d) * smoothstep(-0.1, 0.45, vQ.y);
      col = mix(col, icon, face);
    }
    col = mix(col, uBone, ring);
    float quiet = smoothstep(uShadeY.x, uShadeY.y, vPx.y) * smoothstep(0.0, 1.0, clamp((vPx.x - uShadeX.x) * uShadeX.y, 0.0, 1.0));
    col *= (1.0 - uDim * (1.0 - min(vHi, 1.0))) * (1.0 - 0.5 * quiet * uShade);
    // fading the tile itself works in display space, so it reads much darker than dimming its colour
    gl_FragColor = vec4(col, alpha * (1.0 - 0.8 * quiet * uShade));
    #include <colorspace_fragment>
  }`;

const BACK_FRAG = /* glsl */`
  uniform vec2 uRes, uCentre; uniform float uScale, uDpr, uHub;
  uniform vec3 uGround, uLight, uBone;
  void main() {
    vec2 px = vec2(gl_FragCoord.x / uDpr, uRes.y - gl_FragCoord.y / uDpr);
    float r = length(px - uCentre), R = (${REF}.0 + 11.0) * uScale, hub = uHub * uScale;
    // the app's own light around the head, then the head itself
    vec3 col = uGround + uLight * (0.1 * exp(-pow(r / (R * 1.05), 4.0)));
    col += uBone * 0.006 * (1.0 - smoothstep(R - 1.0, R + 1.0, r));
    col += uLight * 0.07 * (1.0 - smoothstep(0.0, R, r));
    col = mix(col, uBone, 0.075 * (1.0 - smoothstep(0.4, 1.4, abs(r - R))));
    col = mix(col, uBone, 0.025 * (1.0 - smoothstep(0.4, 1.4, abs(r - R - 9.0 * uScale))));
    // the hub: a disc tinted by the lit app
    float inHub = 1.0 - smoothstep(-0.8, 0.8, r - hub);
    vec3 disc = mix(uLight * 0.42, uGround, smoothstep(0.0, 1.0, length(px - uCentre + vec2(0.0, hub * 0.45)) / (hub * 1.35)));
    col = mix(col, disc, inHub);
    col = mix(col, uBone, 0.12 * (1.0 - smoothstep(0.4, 1.4, abs(r - hub))));
    col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

export async function entranceStage(ctx) {
  const { THREE } = ctx;
  // Set by the DOM builder in world.js: receives the hub's place and the lit app's name.
  const shared = ctx.el.__ig || {};
  const map = await ctx.loadTexture(new URL('./media/seeds.webp', import.meta.url).href, { anisotropy: 2 });
  if (ctx.renderer.initTexture) ctx.renderer.initTexture(map);

  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const { slots, hubR } = layout();
  const slotOf = wheel(slots);
  const colour = SEEDS.map((s) => { const c = hsl(s[2]); return new THREE.Color(c.l < 0.13 ? '#4a4d55' : s[2]); });
  const bone = new THREE.Color('#F4E6CF');

  // ---- the seeds ------------------------------------------------------------------------------------------
  const quad = new THREE.PlaneGeometry(1, 1);
  function instanced(n) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    const attr = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); g.setAttribute(name, a); return a; };
    g.instanceCount = n;
    return { g, pos: attr('aPos', 2), size: attr('aSize', 1), cell: attr('aCell', 1), id: attr('aId', 1), color: attr('aColor', 3) };
  }
  const seeds = instanced(N);
  for (let i = 0; i < N; i++) {
    const s = slots[slotOf[i]];
    seeds.pos.setXY(i, s.x, s.y);
    seeds.size.setX(i, s.size);
    seeds.cell.setX(i, i);
    seeds.id.setX(i, i);
    seeds.color.setXYZ(i, colour[i].r, colour[i].g, colour[i].b);
  }
  const shared3 = { uRes: { value: new THREE.Vector2(1, 1) }, uCentre: { value: new THREE.Vector2() }, uScale: { value: 1 }, uBone: { value: bone } };
  const seedUniforms = {
    ...shared3, uMap: { value: map }, uRot: { value: 0 }, uFocus: { value: -1 }, uFocusK: { value: 1 }, uPrev: { value: -1 }, uPrevK: { value: 0 },
    uShadeX: { value: new THREE.Vector2(-1, 1000) }, uShadeY: { value: new THREE.Vector2(9000, 9001) }, uShade: { value: 1 }, uDim: { value: 0.14 },
  };
  const material = (uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: SEED_VERT, fragmentShader: SEED_FRAG, transparent: true, depthTest: false, depthWrite: false });
  const field = new THREE.Mesh(seeds.g, material(seedUniforms));
  field.frustumCulled = false;
  field.renderOrder = 1;

  // ---- the hub: the lit app, large -------------------------------------------------------------------------
  const one = instanced(1);
  one.id.setX(0, -5);
  const hubUniforms = { ...seedUniforms, uRot: { value: 0 }, uFocus: { value: -9 }, uPrev: { value: -9 }, uShade: { value: 0 }, uDim: { value: 0 } };
  const hubMesh = new THREE.Mesh(one.g, material(hubUniforms));
  hubMesh.frustumCulled = false;
  hubMesh.renderOrder = 2;
  const HUB_SIZE = hubR * 0.84;

  // ---- the disc behind -------------------------------------------------------------------------------------
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const light = new THREE.Color(), lightTo = new THREE.Color();
  const backUniforms = { ...shared3, uDpr: { value: 1 }, uHub: { value: hubR }, uGround: { value: new THREE.Color('#111113') }, uLight: { value: light } };
  const back = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms: backUniforms, depthTest: false, depthWrite: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: BACK_FRAG }));
  back.frustumCulled = false;
  scene.add(back, field, hubMesh);

  // ---- state -----------------------------------------------------------------------------------------------
  const start = Math.max(0, SEEDS.findIndex((s) => s[0] === 'ChatGPT'));
  const angleOf = (i) => slots[slotOf[i]].t;
  // `turn` is what time and the visitor added; scroll adds its own share on top.
  let turn = wrap(NOTCH - angleOf(start)), progress = 0, time = 0, held = 0, focus = -1, pop = 1;
  let drag = null, velocity = 0, goal = null, rest = 0;
  const recent = [];
  let rot = turn;
  const box = { cx: 0, cy: 0, scale: 1 }, from = { cx: 0, cy: 0, R: 280 }, to = { cx: 0, cy: 0, R: 200 };
  // An extra view on top of the scroll framing, set only by the home page's dive (setView); identity otherwise.
  const view = { k: 1, dy: 0, spin: 0 };
  let stageH = 1;

  function setFocus(i) {
    if (i === focus) return;
    if (focus >= 0) { seedUniforms.uPrev.value = focus; seedUniforms.uPrevK.value = seedUniforms.uFocusK.value; }
    focus = i;
    seedUniforms.uFocus.value = i;
    seedUniforms.uFocusK.value = time === 0 || ctx.reduced ? 1 : 0;
    one.cell.setX(0, i); one.cell.needsUpdate = true;
    one.color.setXYZ(0, colour[i].r, colour[i].g, colour[i].b); one.color.needsUpdate = true;
    lightTo.copy(colour[i]);
    if (time === 0 || ctx.reduced) light.copy(lightTo); else pop = 0;
    recent.push(i);
    if (recent.length > 8) recent.shift();
    if (shared.onFocus) shared.onFocus(i);
  }

  // The app to light next: among the recognisable ones not shown lately, the nearest to the top of the dial.
  const known = KNOWN.map((n) => SEEDS.findIndex((s) => s[0] === n)).filter((i) => i >= 0);
  function pickNear() {
    const r0 = REF * 0.7;
    let best = -1, bd = REF * 0.75;
    for (const i of known) {
      if (recent.includes(i)) continue;
      const s = slots[slotOf[i]], a = s.t + rot;
      const d = Math.hypot(s.r * Math.cos(a), s.r * Math.sin(a) + r0);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function place() {
    const k = smooth(0.08, 0.8, progress);
    box.cx = lerp(from.cx, to.cx, k);
    box.cy = lerp(from.cy, to.cy, k);
    box.scale = (lerp(from.R, to.R, k) / REF) * view.k;
    box.cy += view.dy * stageH;
    rot = turn + progress * TURN + view.spin;
    shared3.uCentre.value.set(box.cx, box.cy);
    shared3.uScale.value = box.scale;
    seedUniforms.uRot.value = rot;
    seedUniforms.uShade.value = 1 - smooth(0.45, 0.85, progress);
    const s = HUB_SIZE * (1 - 0.14 * Math.pow(1 - pop, 2));
    one.size.setX(0, s); one.size.needsUpdate = true;
    one.pos.setXY(0, 0, -hubR * 0.13); one.pos.needsUpdate = true;
    if (shared.onPlace) shared.onPlace(box.cx, box.cy + (hubR * 0.48) * box.scale, box.scale);
  }

  // The seed under a stage point (px), or -1.
  function hit(x, y) {
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < N; i++) {
      const q = slots[slotOf[i]];
      const sx = box.cx + (q.x * c - q.y * s) * box.scale, sy = box.cy + (q.x * s + q.y * c) * box.scale;
      const half = (q.size * box.scale) / 2 + 3;
      if (Math.abs(x - sx) < half && Math.abs(y - sy) < half) return i;
    }
    return -1;
  }

  const angleAt = (x, y) => Math.atan2(y - box.cy, x - box.cx);

  // Lit before the first frame, so the poster and the first live frame show the same app.
  setFocus(start);

  return {
    scene, camera,
    resize(w, h, dpr) {
      stageH = h;
      shared3.uRes.value.set(w, h);
      backUniforms.uDpr.value = dpr;
      const portrait = w < h * 1.05;
      const copy = ctx.el.parentNode.querySelector('.w-entrance__copy');
      const top = copy ? copy.getBoundingClientRect().top - ctx.el.getBoundingClientRect().top : h * 0.6;
      if (portrait) {
        // Cropped by the screen's sides at first, like a dial; whole at the end of the scroll.
        const R = Math.min(w * 0.7, h * 0.36);
        Object.assign(from, { cx: w / 2, cy: Math.max(78 + R * 0.9, Math.min(h * 0.4, top - R * 0.32)), R });
        Object.assign(to, { cx: w / 2, cy: h * 0.48, R: Math.min(w * 0.47, h * 0.34) });
        seedUniforms.uShadeX.value.set(-1, 1000);
        seedUniforms.uShadeY.value.set(top - 150, top - 10);
      } else {
        const rtl = document.documentElement.dir === 'rtl';
        const R = Math.min(h * 0.47, w * 0.29);
        Object.assign(from, { cx: w * (rtl ? 0.29 : 0.71), cy: h * 0.5, R });
        Object.assign(to, { cx: w / 2, cy: h * 0.52, R: Math.min(h * 0.44, w * 0.4) });
        seedUniforms.uShadeX.value.set(rtl ? w * 0.4 : w * 0.6, (rtl ? 1 : -1) / (w * 0.16));
        seedUniforms.uShadeY.value.set(top - 170, top - 20);
      }
      place();
    },
    setProgress(p) { progress = p; place(); },
    // The home page's dive: scale the wheel by k about its centre, move it by dy (a fraction of the stage height)
    // and turn it by spin radians. The world page never calls it.
    setView(k, dy, spin) { view.k = k; view.dy = dy; view.spin = spin; place(); },
    // ---- the visitor's hand (stage px) -------------------------------------------------------------------
    down(x, y) {
      if (Math.hypot(x - box.cx, y - box.cy) > (REF + 24) * box.scale) return false;
      drag = { a: angleAt(x, y), x, y, moved: false, last: performance.now() };
      velocity = 0; goal = null;
      return true;
    },
    move(x, y) {
      if (!drag) return;
      if (!drag.moved) {
        if (Math.abs(x - drag.x) < 8 || Math.abs(x - drag.x) < Math.abs(y - drag.y)) return;
        drag.moved = true; drag.a = angleAt(x, y);
      }
      const a = angleAt(x, y), d = wrap(a - drag.a), now = performance.now();
      drag.a = a; turn += d;
      velocity = clamp(d / Math.max(0.008, (now - drag.last) / 1000), -5, 5);
      drag.last = now; rest = 3;
      place();
      ctx.invalidate();
    },
    up(x, y, cancelled) {
      if (!drag) return;
      const tap = !drag.moved && !cancelled && Math.hypot(x - drag.x, y - drag.y) < 9;
      const moved = drag.moved;
      drag = null;
      if (tap) {
        const i = hit(x, y);
        if (i < 0) return;
        velocity = 0; recent.length = 0; held = -2.5; rest = 4;
        goal = turn + wrap(NOTCH - (angleOf(i) + rot));
        if (ctx.reduced) { turn = goal; goal = null; }
        setFocus(i); place(); ctx.invalidate();
      } else if (moved) { recent.length = 0; held = HOLD - 0.35; }
    },
    update(dt) {
      if (ctx.reduced) return false;
      dt = Math.min(dt, 0.05);
      time += dt;
      held += dt;
      rest = Math.max(0, rest - dt);
      if (!drag) {
        if (goal != null) { turn = damp(turn, goal, 5, dt); if (Math.abs(goal - turn) < 0.002) goal = null; }
        else {
          turn += velocity * dt + (rest ? 0 : DRIFT * dt * smooth(0.6, 2.4, time));
          velocity = damp(velocity, 0, 2.6, dt);
        }
        if (held > HOLD && goal == null && Math.abs(velocity) < 0.6) {
          const next = pickNear();
          if (next >= 0) setFocus(next);
          held = 0;
        }
      }
      seedUniforms.uFocusK.value = damp(seedUniforms.uFocusK.value, 1, 9, dt);
      seedUniforms.uPrevK.value = damp(seedUniforms.uPrevK.value, 0, 9, dt);
      pop = damp(pop, 1, 10, dt);
      light.lerp(lightTo, 1 - Math.exp(-4 * dt));
      place();
      return true;
    },
    dispose() { map.dispose(); },
  };
}
