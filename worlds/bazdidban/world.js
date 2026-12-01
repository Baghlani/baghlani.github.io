// Bazdidban: the directory of Persian YouTube.
//   Entrance  a tunnel of real channel avatars, flown through; a tap opens a channel's card (tunnel.js).
//   Shift     the same tiles as a chaotic cloud that snaps into category shelves.
//   Count     338,350 counts up alone, then the funnel down to what is live today (tally.js).
//   Theatre   the recreated site in a phone: home, search, the categories, a channel page, a video page.
// Both 3D parts are one instanced quad each on the shared renderer; tile motion is in the vertex shader.
import { defineWorld } from '../../js/kit.js';
import { compactIn } from '../../js/i18n.js';
import strings from '../../strings/bazdidban.js';
import { tallySection } from './tally.js';
import { tunnelStage } from './tunnel.js';
import { CHANNELS, ATLAS16 } from './channels.js';

const url = (p) => new URL(p, import.meta.url).href;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const rnd = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

// ---- The avatar atlas ------------------------------------------------------------------------------
// 11 x 11 cells cut from the real home-page captures (the public avatar wall). Cells 0..112 are sharp
// wall tiles (cell 0 is Fresh Danial, the channel the theatre opens); cells 113..120 are small
// category-card thumbnails that complete the shelves. Phones get the half-size sheet.
const ATLAS = { grid: 11, cell: 93 / 1024, sharp: 113 };
const atlasURL = (mobile) => url(mobile ? './media/atlas-1k.webp' : './media/atlas-2k.webp');

// The six largest categories as the real directory lists them (name, channel count) and four real
// members of each, read off the category cards in the captures.
const SHELVES = [
  { key: 'cooking', count: 4998, tiles: [107, 86, 113, 114] },
  { key: 'education', count: 4102, tiles: [75, 115, 116, 117] },
  { key: 'gaming', count: 2722, tiles: [33, 90, 7, 87] },
  { key: 'psychology', count: 1906, tiles: [46, 71, 48, 109] },
  { key: 'music', count: 1897, tiles: [39, 12, 120, 119] },
  { key: 'tech', count: 1871, tiles: [93, 111, 26, 118] },
];

// One texture for both stages, freed when the last stage that uses it is disposed.
let atlas = null;
function useAtlas(ctx) {
  if (!atlas) atlas = { refs: 0, tex: ctx.loadTexture(atlasURL(ctx.isMobile), { anisotropy: ctx.isMobile ? 2 : 4 }) };
  atlas.refs++;
  return atlas.tex;
}
function releaseAtlas() {
  if (!atlas || --atlas.refs > 0) return;
  atlas.tex.then((t) => t.dispose()).catch(() => {});
  atlas = null;
}

const GLSL_TILE = /* glsl */`
  uniform sampler2D uTex;
  uniform float uGridN, uCellUV;
  float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  // t: 0..1 inside the tile, y up. A small inset keeps neighbouring cells out of the filter footprint.
  vec3 avatar(float id, vec2 t, float bias) {
    float i = floor(id + 0.5);
    vec2 cell = vec2(mod(i, uGridN), floor(i / uGridN));
    vec2 q = clamp(t, 0.0, 1.0) * 0.94 + 0.03;
    return texture2D(uTex, vec2((cell.x + q.x) * uCellUV, 1.0 - (cell.y + 1.0 - q.y) * uCellUV), bias).rgb;
  }
`;

// ---- 1. Entrance: the tunnel -------------------------------------------------------------------------
// The scene is tunnel.js; this is the DOM over it: a text button under the bar, and the card a tapped
// tile opens into.
const MARK_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

function entranceBuild(pin, api) {
  const { t, num } = api;
  const stage = pin.querySelector('.w-stage');
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', t('stage.label'));
  pin.style.setProperty('--bz-tun', `url('${api.media(`media/tunnel-${api.isMobile ? 'm' : '2k'}.webp`)}')`);
  const hint = api.el(`<button type="button" class="bz-hint">${t(api.finePointer ? 'tun.hint.fine' : 'tun.hint')}</button>`);
  const card = api.el(`<div class="bz-ccard" hidden><div class="bz-ccard__in" role="dialog" aria-modal="false">
      <div class="bz-ccard__banner"></div>
      <div class="bz-ccard__body">
        <i class="bz-ccard__av"></i>
        <h2 class="bz-ccard__name"></h2>
        <p class="bz-ccard__meta"></p>
        <div class="bz-ccard__foot"><p>${t('tun.page')}</p><button type="button" class="bz-ccard__x" aria-label="${t('tun.close')}">${MARK_X}</button></div>
      </div>
    </div></div>`);
  pin.append(hint, card);
  const inner = card.firstElementChild;
  const ctl = () => api.entranceStage && api.entranceStage.ctl;
  const compact = { format: (n) => compactIn(n, api.lang) };

  let open = -1, size = { w: 300, h: 230, W: 390, H: 844 }, hideTimer = 0, placed = '';
  function place(id, first) {
    const r = ctl()?.tileRect(id);
    if (!r) return;
    const { w, h, W, H } = size;
    let x, y, ox, oy;
    if (W < 900) {
      x = (W - w) / 2;
      y = r.bottom + 14;
      if (y + h > H * 0.62) y = r.top - h - 14;
      y = clamp(y, 74, H - h - 12);
      ox = clamp(r.cx - x, 0, w); oy = r.cy < y ? 0 : h;
    } else {
      const after = r.cx < W * 0.6;
      x = clamp(after ? r.right + 22 : r.left - w - 22, 16, W - w - 16);
      y = clamp(r.cy - h / 2, 80, H - h - 24);
      ox = after ? 0 : w; oy = clamp(r.cy - y, 0, h);
    }
    const next = `translate3d(${x.toFixed(0)}px, ${y.toFixed(0)}px, 0)`;
    if (next !== placed) { placed = next; card.style.transform = next; }
    if (first) inner.style.transformOrigin = `${ox.toFixed(0)}px ${oy.toFixed(0)}px`;
  }
  function fill(cell) {
    const c = CHANNELS[cell];
    const col = cell % ATLAS16.cols, row = Math.floor(cell / ATLAS16.cols);
    card.querySelector('.bz-ccard__av').style.backgroundPosition = `${(col / (ATLAS16.cols - 1)) * 100}% ${(row / (ATLAS16.rows - 1)) * 100}%`;
    const name = card.querySelector('.bz-ccard__name'), meta = card.querySelector('.bz-ccard__meta');
    if (c) {
      name.innerHTML = '<bdi></bdi>';
      name.firstElementChild.textContent = c.name;
      meta.innerHTML = `${t('tun.subs', { n: compact.format(c.subs) })}${c.cat ? ` <i>·</i> ${t(`cat.${c.cat}`)}` : ''}`;
    } else {
      name.textContent = t('tun.anon', { n: `${num(33000)}+` });
      meta.textContent = t('tun.anonSub');
    }
    // banner: the same avatar drawn very large, soft without any CSS blur
    const Z = 334;
    card.querySelector('.bz-ccard__banner').style.backgroundPosition = `${(size.w / 2 - (col + 0.5) * Z).toFixed(0)}px ${(46 - (row + 0.5) * Z).toFixed(0)}px`;
  }
  function show(id) {
    const c = ctl();
    if (!c || id < 0) return;
    clearTimeout(hideTimer);
    open = id;
    c.select(id);
    card.hidden = false;
    card.classList.remove('is-on');
    size = { w: card.offsetWidth, h: card.offsetHeight, W: pin.clientWidth, H: pin.clientHeight };
    fill(c.cellOf(id));
    size.h = card.offsetHeight;
    place(id, true);
    requestAnimationFrame(() => card.classList.add('is-on'));
  }
  function close() {
    if (open < 0) return;
    open = -1;
    ctl()?.select(-1);
    card.classList.remove('is-on');
    hideTimer = setTimeout(() => { card.hidden = true; }, api.reduced ? 0 : 260);
  }
  // Shared with the WebGL stage, which is created later: the card follows its tile while the tile moves.
  stage.__bz = { onSelectMove(id) { if (id === open) place(id, false); } };

  card.querySelector('.bz-ccard__x').addEventListener('click', () => { close(); hint.focus({ preventScroll: true }); });
  hint.addEventListener('click', () => { const c = ctl(); if (c) show(c.randomNamed()); });
  api.on(api.root, 'keydown', (e) => { if (e.key === 'Escape' && open >= 0) { e.stopPropagation(); close(); } }, true);

  // tap to open, sideways drag to spin (vertical swipes keep scrolling the page), hover on a fine pointer
  const at = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onCopy = (e) => e.target.closest('a, button, .bz-ccard, .w-entrance__copy');
  let down = null;
  api.on(pin, 'pointerdown', (e) => { if (!onCopy(e) && e.button <= 0) down = { x: e.clientX, y: e.clientY, last: e.clientX, t: performance.now(), drag: false }; }, { passive: true });
  api.on(pin, 'pointermove', (e) => {
    const c = ctl();
    if (!c) return;
    if (down) {
      const dx = e.clientX - down.x;
      if (!down.drag && Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(e.clientY - down.y)) down.drag = true;
      if (down.drag) { c.spin(((e.clientX - down.last) / Math.max(320, size.W)) * 9); down.last = e.clientX; }
      return;
    }
    if (api.finePointer && e.pointerType === 'mouse') stage.classList.toggle('bz-can-tap', !onCopy(e) && c.hover(...at(e)) >= 0);
  }, { passive: true });
  api.on(pin, 'pointerup', (e) => {
    const c = ctl();
    const tap = down && !down.drag && performance.now() - down.t < 600 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10;
    down = null;
    if (!tap || !c || onCopy(e)) return;
    const id = c.pickAt(...at(e));
    if (id >= 0 && id !== open) show(id); else close();
  });
  // A press released (or taken over by scrolling) anywhere else must not keep spinning the shaft.
  api.on(window, 'pointerup', () => { down = null; }, { passive: true });
  api.on(window, 'pointercancel', () => { down = null; }, { passive: true });
  api.on(pin, 'pointerleave', () => { ctl()?.hover(null); }, { passive: true });

  let shownOpacity = 1;
  return {
    setProgress(p) {
      const o = Math.round((1 - smooth(0.2, 0.6, p)) * 100) / 100;
      if (o !== shownOpacity) { shownOpacity = o; hint.style.opacity = o; hint.style.visibility = o ? '' : 'hidden'; }
      if (p > 0.4) close();
    },
    onClose() { close(); },
    destroy() { clearTimeout(hideTimer); delete stage.__bz; },
  };
}

// ---- 2. Shift: chaos -> shelves ----------------------------------------------------------------------
// One instanced mesh. Every tile has a "chaos" pose (derived from a random seed in the shader) and an
// "order" pose (a shelf slot measured from the DOM, or a cell of the dim wall behind). Scroll mixes them.
const CROWD = 208;
const HERO = SHELVES.length * 4;

async function shiftStage(ctx) {
  const { THREE } = ctx;
  const tex = await useAtlas(ctx);
  const scene = new THREE.Scene();
  const FOV = 36;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 10000);

  const N = HERO + CROWD;
  const heroIds = SHELVES.flatMap((s) => s.tiles);
  const pool = [];
  for (let i = 0; i < ATLAS.sharp; i++) if (!heroIds.includes(i)) pool.push(i);
  const aSeed = new Float32Array(N * 4), aTile = new Float32Array(N), aOrder = new Float32Array(N * 3), aGoal = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    aSeed.set([rnd(i, 1), rnd(i, 2), rnd(i, 3), rnd(i, 4)], i * 4);
    const hero = i < HERO;
    aTile[i] = hero ? heroIds[i] : pool[(i * 7) % pool.length];
    // goal: size (px), kind (1 shelf / 0 wall), start of its flight (in scroll progress)
    aGoal.set([40, hero ? 1 : 0, hero ? 0.2 + 0.05 * Math.floor(i / 4) + 0.012 * (i % 4) : 0.1 + 0.3 * rnd(i, 5)], i * 3);
  }
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 4));
  geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(aTile, 1));
  const orderAttr = new THREE.InstancedBufferAttribute(aOrder, 3);
  const goalAttr = new THREE.InstancedBufferAttribute(aGoal, 3);
  geo.setAttribute('aOrder', orderAttr);
  geo.setAttribute('aGoal', goalAttr);
  geo.instanceCount = N;

  const uniforms = {
    uTex: { value: tex }, uGridN: { value: ATLAS.grid }, uCellUV: { value: ATLAS.cell },
    uP: { value: 0 }, uTime: { value: 0 }, uPointer: { value: new THREE.Vector2() },
    uSpread: { value: new THREE.Vector3(1, 1, 0) }, uDepth: { value: new THREE.Vector2(-1, 1) }, uSize: { value: new THREE.Vector2(40, 80) },
    uUnit: { value: 1 }, uGround: { value: new THREE.Color('#101014') }, uFade: { value: new THREE.Vector2(0, 1) },
  };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, alphaToCoverage: true,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; attribute vec3 aOrder, aGoal; attribute float aTile;
      uniform float uP, uTime, uUnit; uniform vec2 uPointer, uDepth, uSize; uniform vec3 uSpread;
      varying vec2 vQ; varying float vTile, vE, vHero, vFog;
      mat3 euler(vec3 a) {
        vec3 s = sin(a), c = cos(a);
        return mat3(c.y * c.z, c.y * s.z, -s.y,
                    s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y,
                    c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y);
      }
      void main() {
        float k = clamp((uP - aGoal.z) / 0.3, 0.0, 1.0);
        float e = 1.0 - pow(1.0 - k, 3.0);                       // fast approach, soft landing
        float swing = sin(k * 3.14159);
        // chaos: a tumbling cloud
        vec3 cp = vec3((aSeed.x - 0.5) * uSpread.x, uSpread.z + (aSeed.y - 0.5) * uSpread.y, mix(uDepth.x, uDepth.y, aSeed.z * aSeed.z));
        float t = uTime;
        cp += vec3(sin(t * (0.2 + aSeed.w * 0.3) + aSeed.x * 40.0), cos(t * (0.16 + aSeed.z * 0.3) + aSeed.y * 40.0), sin(t * 0.13 + aSeed.w * 40.0)) * uUnit * 0.03;
        vec3 ca = (vec3(aSeed.y, aSeed.w, aSeed.x) - 0.5) * vec3(2.1, 2.3, 1.5);
        ca += vec3(sin(t * 0.4 + aSeed.z * 30.0), cos(t * 0.33 + aSeed.x * 30.0), sin(t * 0.27 + aSeed.y * 30.0)) * 0.24;
        float cs = mix(uSize.x, uSize.y, fract(aSeed.w * 7.31));
        vec3 pos = mix(cp, aOrder, e);
        pos.z += swing * uUnit * (0.05 + 0.1 * aSeed.x) * aGoal.y;  // shelf tiles swoop toward the viewer on the way
        vec3 ang = ca * (1.0 - e);
        float size = mix(cs, aGoal.x, e) * (1.0 + 0.1 * swing * aGoal.y);
        pos.xy += uPointer * pos.z * 0.05;                          // parallax, zero on the shelf plane
        vec3 p = pos + euler(ang) * vec3(position.xy * size, 0.0);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vQ = position.xy; vTile = aTile; vE = e; vHero = aGoal.y;
        vFog = smoothstep(uDepth.x, uDepth.y * 0.6, pos.z);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_TILE}
      uniform vec3 uGround; uniform vec2 uFade;
      varying vec2 vQ; varying float vTile, vE, vHero, vFog;
      void main() {
        float sd = sdRound(vQ, vec2(0.5), 0.24);
        float a = clamp(0.5 - sd / max(fwidth(sd), 1e-4), 0.0, 1.0);
        if (a < 0.03) discard;
        vec3 col = avatar(vTile, vQ + 0.5, (1.0 - vHero) * vE * 1.4);
        float grey = dot(col, vec3(0.299, 0.587, 0.114));
        // chaos: washed out and sunk in fog; order: shelf tiles in full colour, the wall behind kept dim
        float sat = mix(0.42, mix(0.55, 1.0, vHero), vE);
        float light = mix(mix(0.2, 0.8, vFog), mix(0.045, 1.0, vHero), vE);
        light *= mix(1.0, smoothstep(uFade.x, uFade.y, gl_FragCoord.y), 1.0 - vHero * vE);   // nothing loud behind the copy
        col = mix(uGround, mix(vec3(grey), col, sat), light);
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  scene.add(mesh);

  let progress = 0, time = 0, dirty = true;
  const ptr = { x: 0, y: 0 };

  function layout(w, h) {
    const D = h / 2 / Math.tan((FOV * Math.PI) / 360);
    camera.aspect = w / h; camera.near = D * 0.04; camera.far = D * 5; camera.position.set(0, 0, D);
    camera.updateProjectionMatrix();
    const portrait = h > w * 1.05;
    const unit = Math.min(w, h);
    uniforms.uUnit.value = h;
    uniforms.uSpread.value.set(w * (portrait ? 1.7 : 1.5), h * (portrait ? 0.78 : 0.86), h * (portrait ? 0.15 : 0.12));
    uniforms.uDepth.value.set(-1.3 * h, 0.5 * D);
    uniforms.uSize.value.set(unit * (portrait ? 0.1 : 0.085), unit * (portrait ? 0.19 : 0.17));
    // Shelf slots: measured from the DOM so the tiles land exactly beside their labels in every language.
    const base = ctx.el.getBoundingClientRect();
    const slots = ctx.el.querySelectorAll('.bz-slot');
    for (let i = 0; i < HERO; i++) {
      const el = slots[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      aOrder.set([r.left - base.left + r.width / 2 - w / 2, h / 2 - (r.top - base.top + r.height / 2), 0], i * 3);
      aGoal[i * 3] = r.width;
    }
    // The wall behind: every other channel, in a calm grid that fills the upper part of the stage.
    const zWall = -0.85 * h, scale = (D - zWall) / D;
    const area = w * h * (portrait ? 0.64 : 0.58);
    const pitch = Math.sqrt(area / CROWD);
    const cols = Math.ceil(w / pitch) + 1, rows = Math.floor(CROWD / cols);
    for (let i = 0; i < CROWD; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      // Only complete rows; the few left over wait beside the stage.
      const x = r < rows ? (c - (cols - 1) / 2) * pitch : w + c * pitch, y = h / 2 - (Math.min(r, rows - 1) + 0.5) * pitch;
      const n = HERO + i;
      aOrder.set([x * scale, y * scale, zWall], n * 3);
      aGoal[n * 3] = pitch * 0.86 * scale;
    }
    orderAttr.needsUpdate = true; goalAttr.needsUpdate = true;
    dirty = true;
  }

  return {
    scene, camera,
    resize(w, h, dpr) { layout(w, h); uniforms.uFade.value.set(h * dpr * 0.2, h * dpr * 0.46); },
    setProgress(p) { progress = p; uniforms.uP.value = p; dirty = true; },
    update(dt) {
      if (ctx.reduced) { const was = dirty; dirty = false; return was; }
      time += dt;
      uniforms.uTime.value = time;
      const tx = ctx.pointer.inside ? ctx.pointer.x : 0, ty = ctx.pointer.inside ? ctx.pointer.y : 0;
      ptr.x = damp(ptr.x, tx, 3, dt); ptr.y = damp(ptr.y, ty, 3, dt);
      uniforms.uPointer.value.set(-ptr.x, -ptr.y);
      // Once every tile has landed nothing moves by itself, so a still frame is enough.
      const still = progress > 0.82 && Math.abs(ptr.x - tx) + Math.abs(ptr.y - ty) < 0.002;
      const was = dirty; dirty = false;
      return still ? was : true;
    },
    dispose() { releaseAtlas(); },
  };
}

// The shelf labels (DOM). Their empty slots are what the 3D tiles fly into.
/** "4,998 channels", with the right plural for the language. */
function channelCount(api) {
  const rules = new Intl.PluralRules(api.lang);
  return (n) => { const k = `shift.count.${rules.select(n)}`; return api.t(api.has(k) ? k : 'shift.count.other', { n: api.num(n) }); };
}

function shiftBuild(visual, api) {
  const { t } = api;
  const count = channelCount(api);
  const node = api.el(`<div class="bz-order" aria-hidden="true">
    <p class="bz-order__head"><b>${t('shift.cats')}</b><span>${t('shift.all')}</span></p>
    <ul class="bz-shelves">${SHELVES.map((s) => `<li class="bz-shelf">
      <p class="bz-shelf__label"><b>${t(`cat.${s.key}`)}</b><span>${count(s.count)}</span></p>
      <span class="bz-shelf__slots">${'<i class="bz-slot"></i>'.repeat(4)}</span>
    </li>`).join('')}</ul>
  </div>`);
  visual.appendChild(node);
  const head = node.querySelector('.bz-order__head');
  const labels = [...node.querySelectorAll('.bz-shelf')];
  return {
    setProgress(p) {
      const h = smooth(0.5, 0.64, p);
      head.style.opacity = h;
      head.style.transform = `translate3d(0,${(8 * (1 - h)).toFixed(1)}px,0)`;
      labels.forEach((el, i) => {
        const k = smooth(0.52 + i * 0.05, 0.64 + i * 0.05, p);
        el.style.opacity = k;
        el.style.transform = `translate3d(0,${(8 * (1 - k)).toFixed(1)}px,0)`;
      });
    },
  };
}

// ---- 4. Theatre: the recreated site ------------------------------------------------------------------
const ICON = {
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>',
  gem: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11L22 9.5 12 21 2 9.5z"/><path d="M2 9.5h20M9.5 3.5 8 9.5 12 21l4-11.5-1.5-6"/></svg>',
  chevron: '<svg class="bz-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10.6 12 3.5l8.5 7.1V19a1.5 1.5 0 0 1-1.5 1.5h-4.5v-6h-5v6H5A1.5 1.5 0 0 1 3.5 19z"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="m10.2 9.2 4.6 2.8-4.6 2.8z"/></svg>',
  box: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 7.8 12 3 3.5 7.8v8.4L12 21l8.5-4.8z"/><path d="m3.5 7.8 8.5 4.8 8.5-4.8M12 12.6V21M7.7 5.4l8.6 4.8"/></svg>',
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/></svg>',
  users: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.7a3.5 3.5 0 0 1 0 6.6M18.6 14.3a6.5 6.5 0 0 1 2.9 5.7"/></svg>',
  film: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M8 4.5v15M16 4.5v15M3.5 9.5H8M3.5 14.5H8M16 9.5h4.5M16 14.5h4.5"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6.5 8.5 5.5L9 17.5z"/></svg>',
  playSolid: '<svg class="bz-solid" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.6v12.8a.8.8 0 0 0 1.2.7l10-6.4a.8.8 0 0 0 0-1.4l-10-6.4a.8.8 0 0 0-1.2.7z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="m8.3 10.7 7.4-3.9M8.3 13.3l7.4 3.9"/></svg>',
  dots: '<svg class="bz-solid" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>',
  logo: '<svg class="bz-mark" viewBox="0 0 40 40" aria-hidden="true"><path fill="#f00" d="M8 7.4c0-2.6 2.8-4.2 5-2.9l21.9 12.6c2.2 1.3 2.2 4.5 0 5.8L13 35.5c-2.2 1.3-5-.3-5-2.9z"/><circle cx="18" cy="19.6" r="6.3" fill="#0b0b0c" stroke="#fff" stroke-width="3.7"/><circle cx="18" cy="19.6" r="1.5" fill="#fff"/><path d="m22.3 24.9 2.6 4.7" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg>',
  status: '<svg viewBox="0 0 66 14" aria-hidden="true"><path d="M1 12.5v-2M5.5 12.5V8M10 12.5V5.5M14.5 12.5V2.5" stroke-width="2.4"/><path d="M24 6.2a8.5 8.5 0 0 1 12 0M26.6 9a4.8 4.8 0 0 1 6.8 0M30 12.2h.01" stroke-width="2"/><rect x="43.5" y="2" width="19" height="10" rx="3" stroke-width="1.3"/><rect class="bz-solid" x="45.3" y="3.8" width="13.4" height="6.4" rx="1.5"/><path d="M64.6 5.5v3" stroke-width="1.6"/></svg>',
};

// Where the wall leaves its hole for the counter: rows 2..5 of the six-column grid, as on the real page.
const WALL_ROWS = [[0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5], [0, 5], [], [], [0, 5], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5]];
const WALL_SPLIT = 7;
// The categories page: the twelve cards the directory shows first (name key, channel count), in the
// order of the mosaics in media/ui-cats.webp (4 x 3 cells, cut from the same captures).
// A count is shown only where CONTENT-v5.md confirms it live (the total, cooking, education, gaming); the rest are null.
const TOPICS = [['all', 33370], ['cooking', 4998], ['education', 4102], ['gaming', 2722], ['psychology', null], ['music', null], ['tech', null], ['art', null], ['fun', null], ['sport', null], ['life', null], ['health', null]];
const WALL_IDS = [6, 28, 43, 21, 61, 2, 84, 0, 14, 98, 52, 66, 76, 107, 32, 87, 45, 71, 23, 110, 36, 3, 55, 93, 9, 49, 17, 104, 63, 26, 81, 46, 40, 99, 13, 58, 68, 30, 95, 5, 75, 88, 19, 102, 38, 60];

function theatre(screen, api, th) {
  const { t, num } = api;
  // "a · b" where each part keeps its own direction (a Latin handle next to Persian words, and so on).
  const pair = (...parts) => parts.map((x) => `<bdi>${x}</bdi>`).join(' · ');
  const VIDEOS = {
    a: { title: 'ui.v.title', img: 'ui-player.webp', thumb: ['ui-tesla.webp', 368, 207], len: 'ui.v.len', meta: () => pair(t('ui.v.views', { n: num(1004924) }), t('ui.v.ago'), t('ui.v.len')) },
    b: { title: 'ui.v2.title', img: 'ui-latest.webp', thumb: ['ui-latest.webp', 720, 405], len: 'ui.v2.len', meta: () => pair(t('ui.v.ago'), t('ui.v2.len')) },
  };
  const VIEWS = ['home', 'search', 'topics', 'channel', 'video'];
  const count = channelCount(api);
  screen.innerHTML = '<div class="bz-app"></div>';
  const app = screen.firstElementChild;
  app.classList.add(`bz-app--${api.lang}`);
  // The tunnel's red light, spilling from behind the phone so the dark device reads against the dark ground.
  th.sceneIn.prepend(api.el('<i class="bz-aura" aria-hidden="true"></i>'));
  let started = false, ready = false, open = false, seen = false, step = -1, view = 'home', job = 0, query = '', talk = false;
  let el = {};

  const img = (file, w, h, cls = '') => `<img class="${cls}" src="${api.media(`media/${file}`)}" width="${w}" height="${h}" alt="" loading="lazy" decoding="async" draggable="false">`;
  const tile = (id, r, c) => `<button type="button" class="bz-tile" tabindex="-1" data-id="${id}" style="--c:${id % ATLAS.grid};--r:${Math.floor(id / ATLAS.grid)};grid-area:${r + 1}/${c + 1}"></button>`;
  const videoCard = (key, v) => `<button type="button" class="bz-vcard" data-video="${key}" aria-label="${t('ui.v.open')}">
      <span class="bz-thumb">${img(...v.thumb)}<i>${t(v.len)}</i></span>
      <span class="bz-vcard__meta">${img('ui-avatar.webp', 200, 200)}<em>${t('ui.ch.name')}</em><em>${t('ui.v.ago')}</em></span>
      <b>${t(v.title)}</b>
    </button>`;

  // The screens, as markup. They are added over several frames (see build) so no single frame pays for all of them.
  const shell = () => `
    <div class="bz-status" aria-hidden="true"><b>${t('ui.time')}</b>${ICON.status}</div>
    <header class="bz-top">
      <button type="button" class="bz-logo" data-go="home" aria-label="${t('ui.home')}">${ICON.logo}<b>${t('ui.brand')}</b></button>
      <button type="button" class="bz-pill" data-go="search" aria-label="${t('ui.search')}">${ICON.search}<span>${t('ui.search')}</span></button>
      <span class="bz-cta">${ICON.gem}<b>${t('ui.signup')}</b></span>
    </header>
    <div class="bz-views"></div>
    <nav class="bz-tabs" data-on="home" aria-hidden="true">
      <span data-tab="home">${ICON.home}<b>${t('ui.tab.home')}</b></span>
      <span data-tab="list">${ICON.list}<b>${t('ui.tab.list')}</b></span>
      <span>${ICON.box}<b>${t('ui.tab.tools')}</b></span>
      <span>${ICON.user}<b>${t('ui.tab.login')}</b></span>
    </nav>`;
  // The wall, in two halves (rows above and below WALL_SPLIT), so its tiles are not all styled in one frame.
  const wall = (from, to) => {
    let n = 0, html = '';
    WALL_ROWS.forEach((cols, r) => cols.forEach((c) => { const id = WALL_IDS[n++]; if (r >= from && r < to) html += tile(id, r, c); }));
    return html;
  };
  const home = () => `<section class="bz-view bz-home is-on" data-view="home">
      <div class="bz-wall" aria-hidden="true">${wall(0, WALL_SPLIT)}</div>
      <div class="bz-hero">
        <b class="bz-count">${num(33370)}</b>
        <p class="bz-sub"><span>${t('ui.count.channels')}</span><i></i><span>${t('ui.count.videos', { n: num(727000) })}</span></p>
        <button type="button" class="bz-field" data-go="search">${ICON.search}<span>${t('ui.field')}</span></button>
        <button type="button" class="bz-choose" data-go="topics">${t('ui.choose')}${ICON.chevron}</button>
      </div>
    </section>`;
  const search = () => `<section class="bz-view bz-search" data-view="search">
      <div class="bz-field bz-field--live">${ICON.search}<span class="bz-q"><b></b><i></i><em>${t('ui.field')}</em></span><button type="button" class="bz-clear" aria-label="${t('ui.s.clear')}">${ICON.x}</button></div>
      <div class="bz-try">${[1, 2, 3].map((i) => `<button type="button" dir="auto" data-q="${t(`ui.s.q${i}`)}">${t(`ui.s.q${i}`)}</button>`).join('')}</div>
      <div class="bz-sbody">
        <p class="bz-shint">${t('ui.s.hint')}</p>
        <div class="bz-results">
          <h5>${t('ui.s.channels')}</h5>
          <button type="button" class="bz-res" data-go="channel" aria-label="${t('ui.v.toChannel')}">
            ${img('ui-avatar.webp', 200, 200, 'bz-res__av')}
            <span class="bz-res__body"><b>${t('ui.ch.name')}</b><em>${pair(t('ui.ch.handle'), t('ui.ch.cat'))}</em><em>${t('ui.ch.subsLine', { n: num(1950000) })}</em><em>${t('ui.s.stats', { n: num(1515) })}</em></span>
            ${ICON.chevron}
          </button>
          <h5>${t('ui.s.videos')}</h5>
          ${['a', 'b'].map((k) => `<button type="button" class="bz-res bz-res--v" data-video="${k}" aria-label="${t('ui.v.open')}">
            <span class="bz-thumb">${img(...VIDEOS[k].thumb)}<i>${t(VIDEOS[k].len)}</i></span>
            <span class="bz-res__body"><b>${t(VIDEOS[k].title)}</b><em>${pair(t('ui.ch.name'), t('ui.v.ago'))}</em></span>
          </button>`).join('')}
        </div>
      </div>
    </section>`;
  const topics = () => `<section class="bz-view bz-topics" data-view="topics">
      <h5 class="bz-h">${t('ui.cats')}</h5>
      <div class="bz-cats">${TOPICS.map(([key, n], i) => `<button type="button" class="bz-cat${i ? '' : ' is-sel'}" data-cat="${key}" aria-pressed="${i ? 'false' : 'true'}">
        <i style="--cx:${i % 4};--cy:${Math.floor(i / 4)}"></i>
        <span><b>${t(`cat.${key}`)}</b>${n == null ? '' : `<em>${count(n)}</em>`}</span>
      </button>`).join('')}</div>
      <p class="bz-allcats">${t('ui.cats.all')}${ICON.chevron}</p>
    </section>`;
  const channel = () => `<section class="bz-view bz-channel" data-view="channel">
      <div class="bz-scroll">
        <p class="bz-crumb"><span>${t('ui.ch.cat')}</span>${ICON.chevron}<b>${t('ui.ch.name')}</b></p>
        <div class="bz-banner">${img('ui-banner.webp', 720, 474)}</div>
        <div class="bz-chhead">
          ${img('ui-avatar.webp', 200, 200, 'bz-chav')}
          <h4>${t('ui.ch.name')}</h4>
          <p class="bz-chmeta"><b>${t('ui.ch.cat')}${ICON.chevron}</b><span>${t('ui.ch.handle')}</span></p>
          <p class="bz-chdesc">${t('ui.ch.desc')}</p>
        </div>
        <div class="bz-stats">
          <div class="bz-stats__main"><i>${ICON.users}</i><span>${t('ui.ch.subs')}</span><b>${num(1950000)}</b></div>
          <dl>
            <div><i>${ICON.film}</i><dt>${t('ui.ch.videos')}</dt><dd>${num(1515)}</dd></div>
            <div><i>${ICON.play}</i><dt>${t('ui.ch.views')}</dt><dd>${t('ui.ch.viewsVal')}</dd></div>
            <div><i>${ICON.clock}</i><dt>${t('ui.ch.last')}</dt><dd>${t('ui.ch.lastVal')}</dd></div>
            <div><i>${ICON.cal}</i><dt>${t('ui.ch.age')}</dt><dd>${t('ui.ch.ageVal')}</dd></div>
          </dl>
        </div>
        <p class="bz-note">${ICON.info}<span>${t('ui.ch.note')}</span></p>
        <h5 class="bz-h">${t('ui.ch.latest')}</h5>
        <div class="bz-strip">${videoCard('a', VIDEOS.a)}${videoCard('b', VIDEOS.b)}</div>
      </div>
    </section>`;
  const videoPage = () => `<section class="bz-view bz-video" data-view="video">
      <div class="bz-player">${img('ui-player.webp', 720, 405)}<i class="bz-play">${ICON.playSolid}</i></div>
      <div class="bz-vinfo">
        <h4></h4>
        <p class="bz-vmeta"></p>
        <button type="button" class="bz-vch" data-go="channel" aria-label="${t('ui.v.toChannel')}">
          ${img('ui-avatar.webp', 200, 200)}
          <span><b>${t('ui.ch.name')}</b><em>${t('ui.ch.subsLine', { n: num(1950000) })}</em></span>
          ${ICON.share}${ICON.dots}
        </button>
        <p class="bz-official"><span>${t('ui.v.official')}</span>${ICON.info}</p>
      </div>
      <div class="bz-talk">
        <h5 class="bz-h">${t('ui.c.title')}</h5>
        <div class="bz-cbox">
          <span class="bz-q"><b></b><i></i><em>${t('ui.c.ph')}</em></span>
          <button type="button" class="bz-send">${t('ui.c.send')}</button>
        </div>
        <div class="bz-cm">
          <i class="bz-cm__av">${ICON.user}</i>
          <p class="bz-cm__h"><b>${t('ui.c.you')}</b><em>${t('ui.c.now')}</em></p>
          <p class="bz-cm__t">${t('ui.c.text')}</p>
          <p class="bz-cm__pend">${ICON.clock}<span>${t('ui.c.pending')}</span></p>
        </div>
      </div>
      <h5 class="bz-h bz-h--sugg">${t('ui.v.suggested')}</h5>
      <ul class="bz-sugg">
        ${[3, 4].map((i) => `<li>
          <span class="bz-thumb">${img(`ui-sugg${i - 2}.webp`, 368, 207)}<i>${t(`ui.v${i}.len`)}</i></span>
          <span class="bz-sugg__body"><b>${t(`ui.v${i}.title`)}</b><em>${img(`ui-sav${i - 2}.webp`, 54, 54)}<span>${pair(t(`ui.v${i}.ch`), t(`ui.v${i}.ago`))}</span></em></span>
        </li>`).join('')}
      </ul>
    </section>`;

  function build() {
    if (started) return;
    started = true;
    app.style.setProperty('--atlas', `url("${atlasURL(api.isMobile)}")`);
    app.style.setProperty('--cats', `url("${api.media('media/ui-cats.webp')}")`);
    app.innerHTML = shell();
    const views = app.querySelector('.bz-views');
    const add = (part) => () => views.insertAdjacentHTML('beforeend', part());
    const queue = [add(home), () => app.querySelector('.bz-wall').insertAdjacentHTML('beforeend', wall(WALL_SPLIT, WALL_ROWS.length)), add(search), add(topics), add(channel), add(videoPage)];
    const next = () => {
      const task = queue.shift();
      if (task) { task(); nextFrame(next); return; }
      finish();
    };
    nextFrame(next);
  }
  /** Run fn in a later frame. (A tween that starts inside a tick is also ticked in that same frame, so the first update is skipped.) */
  function nextFrame(fn) {
    if (api.reduced) { fn(); return; }
    let armed = false;
    const stop = api.tween({ duration: 1e7, onUpdate: () => { if (!armed) { armed = true; return; } stop(); fn(); } });
  }
  function finish() {
    el = {
      views: Object.fromEntries(VIEWS.map((v) => [v, app.querySelector(`[data-view="${v}"]`)])),
      q: app.querySelector('.bz-q b'), search: app.querySelector('.bz-search'),
      scroll: app.querySelector('.bz-scroll'), tabs: app.querySelector('.bz-tabs'), wall: [...app.querySelectorAll('.bz-tile')],
      vTitle: app.querySelector('.bz-vinfo h4'), vMeta: app.querySelector('.bz-vmeta'), vImg: app.querySelector('.bz-player img'),
      count: app.querySelector('.bz-count'),
      video: app.querySelector('.bz-video'), draft: app.querySelector('.bz-cbox .bz-q b'), cats: [...app.querySelectorAll('.bz-cat')],
    };
    api.on(app, 'click', onClick);
    // A dropped request should not leave a broken picture: try once more, then hide it.
    api.on(app, 'error', (e) => {
      const node = e.target;
      if (!node || node.tagName !== 'IMG') return;
      if (node.dataset.retried) { node.style.visibility = 'hidden'; return; }
      node.dataset.retried = '1';
      const src = node.src;
      api.tween({ duration: 1400, onComplete: () => { node.src = src; } });
    }, true);
    ready = true;
    if (step > 0) apply(step);
    if (seen) countIn();
  }
  const countIn = () => api.count(el.count, 33370, { from: 33000, duration: 1500 });

  /** Run fn after ms unless the scene has moved on in the meantime. */
  const later = (ms, fn) => { const mine = job; api.tween({ duration: ms, onComplete: () => { if (mine === job && open) fn(); } }); };

  function show(next) {
    view = next;
    for (const v of VIEWS) el.views[v].classList.toggle('is-on', v === next);
    el.tabs.dataset.on = next === 'home' || next === 'search' ? 'home' : 'list';
    // Phones show the upper part of the device; the comment box sits in the lower part of the video page.
    th.focus(next === 'video' && talk ? 1 : 0);
  }
  function setQuery(q) {
    query = q;
    el.q.textContent = q;
    // Latin text typed into the right-to-left field still runs left to right, with the caret after it.
    el.q.parentNode.classList.toggle('is-ltr', /^[@\w]/.test(q));
    el.search.classList.toggle('has-q', q.length > 0);
    el.search.classList.toggle('has-results', q.length >= 3);
  }
  function type(text) {
    const mine = ++job;
    setQuery('');
    if (api.reduced) { setQuery(text); return; }
    api.tween({ duration: 70 * text.length + 120, ease: (x) => x, onUpdate: (k) => { if (mine === job) setQuery(text.slice(0, Math.round(k * text.length))); } });
  }
  function openSearch() {
    job++;
    show('search');
    if (!query) later(420, () => type(t('ui.s.q1')));
  }
  function openChannel() {
    job++;
    el.scroll.classList.remove('is-panning');
    el.scroll.style.setProperty('--sy', 0);
    show('channel');
    // The page opens at its top, then pans down to the numbers (further on phones, where less of the device shows).
    later(1000, () => { el.scroll.classList.add('is-panning'); el.scroll.style.setProperty('--sy', api.isMobile ? 258 : 188); });
  }
  // The comment box on the video page: the draft types itself, Send posts it, and it waits for review.
  function setDraft(text) {
    el.draft.textContent = text;
    el.video.classList.toggle('has-draft', text.length > 0);
  }
  function openTalk() {
    openVideo('a', true);
    el.video.classList.remove('is-sent');
    setDraft('');
    const text = t('ui.c.text');
    if (api.reduced) { setDraft(text); return; }
    const mine = job;
    later(900, () => api.tween({ duration: 55 * text.length + 120, ease: (x) => x, onUpdate: (k) => { if (mine === job) setDraft(text.slice(0, Math.round(k * text.length))); } }));
  }
  function openVideo(key, withTalk = false) {
    job++;
    talk = withTalk;
    el.video.classList.toggle('is-talk', talk);
    const v = VIDEOS[key];
    el.vTitle.textContent = t(v.title);
    el.vMeta.innerHTML = v.meta();
    el.vImg.src = api.media(`media/${v.img}`);
    app.dataset.playing = key;   // tints the page like the real one does, from the video's own colours
    show('video');
  }
  function onClick(e) {
    const q = e.target.closest('[data-q]');
    if (q) { type(q.dataset.q); return; }
    if (e.target.closest('.bz-clear')) { job++; setQuery(''); return; }
    if (e.target.closest('.bz-send')) {
      if (!el.video.classList.contains('is-sent')) { job++; setDraft(''); el.video.classList.add('is-sent'); }
      return;
    }
    const cat = e.target.closest('.bz-cat');
    if (cat) {
      for (const c of el.cats) { const on = c === cat; c.classList.toggle('is-sel', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); }
      return;
    }
    const v = e.target.closest('[data-video]');
    if (v) { openVideo(v.dataset.video); return; }
    const go = e.target.closest('[data-go]');
    if (go) {
      if (go.dataset.go === 'search') openSearch();
      else if (go.dataset.go === 'topics') { job++; show('topics'); }
      else if (go.dataset.go === 'channel') openChannel();
      else { job++; show('home'); }
      return;
    }
    const tl = e.target.closest('.bz-tile');
    if (tl) tl.classList.toggle('is-lit');
  }
  function apply(i) {
    talk = false;
    if (i === 0) { job++; show('home'); }
    else if (i === 1) { setQuery(''); openSearch(); }
    else if (i === 2) { job++; show('topics'); }
    else if (i === 3) openChannel();
    else openTalk();
  }

  // Build the UI (and so fetch its typeface and images) only when the theatre is near.
  api.inView(th.scene, build, { margin: '160% 0px 160% 0px', threshold: 0 });
  // Looping CSS (the caret, the light on the red button) only runs while the phone is on screen.
  api.inView(th.scene, (on) => app.classList.toggle('is-live', on), { once: false, threshold: 0 });
  api.inView(th.device, () => { seen = true; build(); if (ready) countIn(); }, { threshold: 0.2 });

  // Life on the wall: every so often one tile turns over to another channel.
  let acc = 0, turn = 0;
  const shown = new Set(WALL_IDS);
  api.loop(th.scene, (dt) => {
    if (!ready || api.reduced || view !== 'home') return;
    acc += dt;
    if (acc < 1.5) return;
    acc = 0;
    const node = el.wall[Math.floor(rnd(++turn, 9) * el.wall.length)];
    // A channel that is not on the wall right now (the wall starts with WALL_IDS, one per tile).
    let id = Math.floor(rnd(turn, 11) * ATLAS.sharp);
    while (shown.has(id)) id = (id + 1) % ATLAS.sharp;
    shown.delete(Number(node.dataset.id)); shown.add(id);
    // The face that is showing becomes the base; the new one fades in on top. Swapping between two
    // identical keyframe sets restarts the animation without forcing a reflow.
    if (node.dataset.id) { node.style.setProperty('--c', node.dataset.id % ATLAS.grid); node.style.setProperty('--r', Math.floor(node.dataset.id / ATLAS.grid)); }
    node.dataset.id = id;
    node.style.setProperty('--c2', id % ATLAS.grid);
    node.style.setProperty('--r2', Math.floor(id / ATLAS.grid));
    const a = node.classList.contains('is-turn-a');
    node.classList.toggle('is-turn-a', !a);
    node.classList.toggle('is-turn-b', a);
  });

  return {
    setStep(i) { step = i; if (ready) apply(i); },
    onOpen() { open = true; },
    onClose() { open = false; job++; },
    destroy() { open = false; job++; },
  };
}

export default defineWorld({
  id: 'bazdidban',
  strings,
  palette: { ground2: '#101014', ink2: '#ADA7A2', line: 'rgb(244 242 238 / 0.15)', accentInk: '#0B0607' },
  entrance: { stage: tunnelStage, stageOpts: { clear: 0x09090b, clearAlpha: 1 }, scroll: 80, build: entranceBuild },
  shift: { stage: shiftStage, stageOpts: { clear: 0x101014, clearAlpha: 1 }, scroll: 210, build: shiftBuild },
  // 338,350 and 33,000+ are not repeated here: the beat right above has just counted both.
  numbers: [
    { value: 727000, suffix: '+', key: 'n3' },
    { value: 26, key: 'n.cats' },
    { value: 6.8, decimals: 1, suffixKey: 'n4.unit', key: 'n4' },
  ],
  theatre: { device: 'phone', steps: 5, build: theatre },
  hood: 4,
  // The number beat, between the shift and the four numbers.
  extras: [{ id: 'tally', after: 'shift', build: tallySection }],
});
