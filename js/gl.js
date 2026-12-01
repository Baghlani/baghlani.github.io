// One WebGL renderer and one canvas for the whole site.
//
// A "stage" is a DOM element that wants 3D. Only one stage renders at a time: the most visible one in
// the current layer (the index, or the open world). The canvas element is moved into that stage, the
// stage it left keeps a frozen copy of its last frame, and rendering stops when no stage is on screen.
import * as THREE from 'three';
import { tick } from './ticker.js';

export { THREE };
export const isMobile = matchMedia('(pointer: coarse)').matches || matchMedia('(max-width: 820px)').matches;
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAX_DPR = isMobile ? 1.5 : 2;

let renderer = null;
let canvas = null;
let dead = false;
let active = null;
let layer = 'index';
let untick = null;
let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
let slow = 0;
const stages = new Set();

function ensure() {
  if (renderer || dead) return renderer;
  canvas = document.createElement('canvas');
  canvas.className = 'gl-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false });
  } catch (err) {
    dead = true;
    document.documentElement.classList.add('no-webgl');
    return null;
  }
  renderer.setPixelRatio(dpr);
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), false);
  canvas.addEventListener('webglcontextrestored', () => { for (const s of stages) { s.dirty = true; s.sized = false; } wake(); }, false);
  return renderer;
}

// ---- Visibility --------------------------------------------------------------------------------
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const s = e.target.__stage;
    if (!s) continue;
    s.px = e.isIntersecting ? e.intersectionRect.width * e.intersectionRect.height : 0;
  }
  pick();
}, { threshold: [0, 0.02, 0.15, 0.3, 0.5, 0.7, 0.85, 1] });

// Start loading a stage one viewport before it arrives.
const ioNear = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const s = e.target.__stage;
    if (s && e.isIntersecting && s.layer === layer && s.state === 'idle' && !s.opts.manual) prepare(s);
  }
}, { rootMargin: '100% 0px 100% 0px' });

const ro = new ResizeObserver((entries) => {
  for (const e of entries) { const s = e.target.__stage; if (s) { s.sized = false; s.dirty = true; } }
  wake();
});

function pick() {
  let best = null;
  for (const s of stages) {
    if (s.layer !== layer || s.state !== 'ready') continue;
    // A manual stage (a village of the home page) is fixed over the whole viewport, so its visible area says
    // nothing: it renders exactly while its owner forces it, and then it wins over every other stage.
    if (s.opts.manual) { if (s.force) { best = s; break; } continue; }
    if (s.px <= 0) continue;
    if (!best || s.px > best.px) best = s;
  }
  if (best !== active) activate(best);
}

function activate(s) {
  const prev = active;
  if (prev && prev !== s) {
    // A `keep` stage always leaves its last frame behind (its owner decides when it is seen), whatever the observer says.
    if ((prev.px > 0 || prev.opts.keep) && prev.layer === layer && (!prev.opts.manual || prev.opts.keep)) freeze(prev);
    if (prev.ctl && prev.ctl.onHide) prev.ctl.onHide();
    prev.el.classList.remove('is-live');
  }
  active = s;
  if (prev && prev !== s) shown(prev);
  if (!s) { sleep(); return; }
  s.el.appendChild(canvas);
  s.sized = false; s.frames = 0; s.dirty = true;
  const o = s.opts;
  renderer.setClearColor(o.clear != null ? o.clear : 0x000000, o.clearAlpha != null ? o.clearAlpha : 0);
  renderer.toneMapping = o.toneMapping != null ? o.toneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = o.exposure != null ? o.exposure : 1;
  renderer.shadowMap.enabled = !!o.shadows;
  renderer.autoClear = true;
  renderer.setScissorTest(false);
  if (s.ctl.onShow) s.ctl.onShow();
  wake();
}

function size(s) {
  const w = Math.max(1, s.el.clientWidth);
  const h = Math.max(1, s.el.clientHeight);
  s.w = w; s.h = h; s.sized = true;
  renderer.setPixelRatio(Math.max(0.75, dpr * (s.opts.dprScale || 1)));
  renderer.setSize(w, h, false);
  const c = s.ctl;
  if (c.resize) c.resize(w, h, renderer.getPixelRatio());
  else if (c.camera && c.camera.isPerspectiveCamera) { c.camera.aspect = w / h; c.camera.updateProjectionMatrix(); }
}

function draw(s, dt, time) {
  const c = s.ctl;
  if (c.render) c.render(renderer, dt, time);
  else renderer.render(c.scene, c.camera);
}

function frame(dt, time) {
  const s = active;
  if (!s) return;
  if (!s.sized) size(s);
  const c = s.ctl;
  const changed = c.update ? c.update(dt, time) : true;
  // Static scenes (update() returns false) and reduced-motion visitors only redraw when something changed.
  if ((changed === false || reduced) && s.frames > 2 && !s.dirty) return;
  s.dirty = false;
  draw(s, dt, time);
  s.frames++;
  if (s.frames === 2) {
    s.el.classList.add('is-live');
    if (s.freezeEl) { s.freezeEl.remove(); s.freezeEl = null; }
    shown(s);
  }
  // Governor: if the device cannot hold ~45fps for a while, trade resolution for smoothness.
  if (dt > 0.0225) { if (++slow > 45 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); slow = 0; s.sized = false; } }
  else if (slow > 0) slow--;
}

// Does this stage have a picture of its own on screen: its live canvas (two frames in) or the frame it left behind?
const hasFrame = (s) => (active === s && s.frames >= 2) || !!s.freezeEl;
// Tell the stage's owner whenever that changes (opts.onShown): a poster is only ever shown while this is false.
function shown(s) { if (s.opts.onShown) s.opts.onShown(hasFrame(s)); }

function wake() { if (!untick && active) untick = tick(frame); }
function sleep() { if (untick) { untick(); untick = null; } }

/** Keep the last frame of a stage visible after the canvas has moved elsewhere. */
function freeze(s) {
  if (!s || !s.ctl || !renderer || s.state !== 'ready') return;
  try {
    if (active !== s) return;
    if (!s.sized) size(s);
    draw(s, 0, performance.now() / 1000);
    const f = s.freezeEl || document.createElement('canvas');
    f.className = 'gl-freeze';
    f.width = canvas.width; f.height = canvas.height;
    f.getContext('2d').drawImage(canvas, 0, 0);
    s.freezeEl = f;
    s.el.appendChild(f);
  } catch (err) { /* a frozen frame is a nicety, never a blocker */ }
}

// ---- Loaders (shared, lazy) --------------------------------------------------------------------
let gltfPromise = null;
function gltfLoader() {
  if (!gltfPromise) {
    gltfPromise = Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/loaders/DRACOLoader.js'),
    ]).then(([{ GLTFLoader }, { DRACOLoader }]) => {
      const draco = new DRACOLoader();
      draco.setDecoderPath(new URL('../vendor/three/addons/libs/draco/gltf/', import.meta.url).href);
      const loader = new GLTFLoader();
      loader.setDRACOLoader(draco);
      return loader;
    });
  }
  return gltfPromise;
}
const gltfCache = new Map();
/** Load a (Draco) GLB. Cached by URL; clone the scene if you need several copies. */
export function loadGLTF(url) {
  if (!gltfCache.has(url)) gltfCache.set(url, gltfLoader().then((l) => l.loadAsync(url)));
  return gltfCache.get(url);
}

/**
 * Load a texture, decoded off the main thread when the browser can.
 * opts: { srgb = true, mips = true, anisotropy = 4, repeat = false }
 */
export async function loadTexture(url, opts = {}) {
  const { srgb = true, mips = true, anisotropy = 4, repeat = false } = opts;
  let tex;
  try {
    const blob = await (await fetch(url)).blob();
    const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none' });
    tex = new THREE.Texture(bmp);
    tex.flipY = false;
  } catch (err) {
    tex = await new THREE.TextureLoader().loadAsync(url);
  }
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = mips;
  tex.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

let envPromise = null;
/** A soft studio environment map (PMREM of three's RoomEnvironment), generated once and shared. */
export function env() {
  if (!envPromise) {
    envPromise = import('three/addons/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => {
      const pm = new THREE.PMREMGenerator(ensure());
      const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      tex.userData.shared = true;
      pm.dispose();
      return tex;
    });
  }
  return envPromise;
}

// ---- Public API --------------------------------------------------------------------------------
function prepare(s) {
  if (s.promise) return s.promise;
  s.state = 'loading';
  s.promise = (async () => {
    if (!ensure()) { s.state = 'failed'; return null; }
    try {
      const ctx = {
        THREE, renderer, el: s.el, isMobile, reduced, loadGLTF, loadTexture, env, pointer: s.pointer,
        size: () => ({ w: Math.max(1, s.el.clientWidth), h: Math.max(1, s.el.clientHeight) }),
        invalidate: () => { s.dirty = true; wake(); },
      };
      s.ctl = await s.factory(ctx);
      if (!s.ctl) { s.state = 'failed'; return null; }
      if (s.ctl.scene && s.ctl.camera && renderer.compileAsync) {
        try { await renderer.compileAsync(s.ctl.scene, s.ctl.camera); } catch (err) { /* compile lazily instead */ }
      }
      if (s.gone) return null;
      s.state = 'ready';
      pick();
    } catch (err) {
      console.error('[gl] stage failed:', err);
      s.state = 'failed';
    }
    return s.ctl;
  })();
  return s.promise;
}

function disposeStage(s) {
  s.gone = true;
  if (active === s) { active = null; sleep(); }
  io.unobserve(s.el); ioNear.unobserve(s.el); ro.unobserve(s.el);
  stages.delete(s);
  delete s.el.__stage;
  if (s.freezeEl) s.freezeEl.remove();
  const c = s.ctl;
  if (!c) return;
  if (c.dispose) c.dispose();
  if (c.scene) {
    c.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        for (const k in m) { const v = m[k]; if (v && v.isTexture && !(v.userData && v.userData.shared)) v.dispose(); }
        m.dispose();
      }
    });
  }
}

export const gl = {
  /**
   * Register a stage.
   *   el       element the canvas fills while this stage is active (give it a size and position)
   *   factory  async (ctx) => ({ scene, camera, update(dt, time), resize(w, h, dpr), render(renderer),
   *            setProgress(p), onShow(), onHide(), dispose() })  - only scene + camera are required
   *   opts     { layer, clear, clearAlpha, toneMapping, exposure, shadows, dprScale, manual, keep, onShown }
   *            onShown(has): called whenever the stage gains or loses a picture of its own (see handle.shown)
   *            manual: never prepared or picked by visibility; the owner calls prepare() and force(on)
   *            keep: a manual stage that leaves its last frame behind when it gives the renderer back
   */
  stage(el, factory, opts = {}) {
    const s = {
      el, factory, opts, layer: opts.layer || layer, state: 'idle', ctl: null, px: 0, sized: false,
      frames: 0, dirty: true, w: 1, h: 1, promise: null, freezeEl: null, gone: false, force: false,
      pointer: { x: 0, y: 0, inside: false, down: false },
    };
    el.__stage = s;
    el.classList.add('gl-stage');
    stages.add(s);
    io.observe(el); ioNear.observe(el); ro.observe(el);
    const p = s.pointer;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      p.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      p.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      p.inside = true;
    };
    el.addEventListener('pointermove', move, { passive: true });
    el.addEventListener('pointerdown', (e) => { p.down = true; move(e); }, { passive: true });
    el.addEventListener('pointerup', () => { p.down = false; }, { passive: true });
    el.addEventListener('pointerleave', () => { p.inside = false; p.down = false; }, { passive: true });
    return {
      el,
      prepare: () => prepare(s),
      invalidate: () => { s.dirty = true; wake(); },
      dispose: () => disposeStage(s),
      get ready() { return s.state === 'ready'; },
      get live() { return active === s && s.frames >= 2; },
      /** True while the stage shows a picture of its own: live, or the frame it left behind (opts.keep). */
      get shown() { return hasFrame(s); },
      /** Manual stages only: take (or give back) the renderer. */
      force(on) { if (s.force !== !!on) { s.force = !!on; pick(); } },
      get ctl() { return s.ctl; },
      /** Forward scroll progress to the scene (ctl.setProgress) and redraw. */
      setProgress(v) { if (s.ctl && s.ctl.setProgress) { s.ctl.setProgress(v); s.dirty = true; if (active === s) wake(); } },
    };
  },

  /** Make one layer's stages eligible ('index' or a world id). Freezes whatever was showing. */
  setLayer(id) {
    if (id === layer) return;
    if (active) { const a = active; freeze(a); if (a.ctl && a.ctl.onHide) a.ctl.onHide(); a.el.classList.remove('is-live'); active = null; sleep(); shown(a); }
    layer = id;
    for (const s of stages) if (s.layer === layer && s.state === 'idle' && s.px > 0 && !s.opts.manual) prepare(s);
    pick();
  },
  get layer() { return layer; },

  /** Free every stage that belongs to a layer (a world that was closed long ago). */
  disposeLayer(id) { for (const s of [...stages]) if (s.layer === id) disposeStage(s); },

  get available() { return !dead && !!ensure(); },
  get renderer() { return ensure(); },
  get dpr() { return dpr; },
  isMobile,
  reduced,
};
