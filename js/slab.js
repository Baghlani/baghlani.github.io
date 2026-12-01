// The Frame: the site's protagonist, as one real-time 3D slab on the shared renderer.
//
// It is a rounded slab whose proportions, corner radius, thickness and body colour morph from world to
// world (phone, tile, disc, browser, canvas, booklet, pill, parcel) and whose front carries that world's
// face. Its whole state is one number, theta (in turns): a critically damped spring pulls theta toward
// the index of the wanted world, the slab spins once per step, and the face is swapped while it is
// turned away. Because everything is a pure function of theta, any scroll speed stays coherent.
import { SHAPES } from './kit.js';

const THICK = { phone: 0.1, tile: 0.2, disc: 0.14, browser: 0.07, canvas: 0.09, booklet: 0.16, pill: 0.34, parcel: 0.62 };
const BODY = {
  pfandbox: '#12161b', bazdidban: '#1b1b1f', phonax: '#1d1228', confidentech: '#232326', pourvan: '#e9e2d0',
  cgnation: '#0d1015', casefile: '#0a2a20', irangate: '#1c1b1a', mallinja: '#1a160d', ghadir: '#b58852',
};
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const mix = (a, b, t) => a + (b - a) * t;

export function dimsOf(shape) {
  const s = SHAPES[shape] || SHAPES.tile;
  let w, h;
  if (s.ar >= 1) { w = s.long * 3; h = w / s.ar; } else { h = s.long * 3.4; w = h * s.ar; }
  return { w, h, d: THICK[shape] || 0.12, r: Math.min(w, h) * s.r };
}

/**
 * Create the slab controller. `worlds` is the registry list; `faceURL(id)` gives a world's face image.
 * Returns { factory, setWorld(i), snap(i), size(i) } where factory is the gl stage factory.
 */
export function createSlab({ worlds, faceURL, reduced }) {
  const N = worlds.length;
  const dims = worlds.map((w) => dimsOf(w.shape));
  let theta = 0, vel = 0, target = 0;
  let api = null;
  // What the Frame's stage shows while the slab is NOT being drawn (a village's scene has the renderer and the stage
  // keeps a frozen frame): the world it stood on when it was frozen, -1 when it was frozen half way through a turn
  // or has never been drawn. null while the slab is live.
  let frozen = -1, onLive = null;

  const wrap = (k) => ((k % N) + N) % N;

  async function factory(ctx) {
    const { THREE } = ctx;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);

    // ---- geometry: rounded outline (4 corner arcs) x 4 rings (front cap, front edge, back edge, back cap)
    const ARC = 12, RING = 4 * ARC;
    const aS = [], aD = [], aK = [], aN = [], aF = [], idx = [];
    const ring = (inset, zSign, zDrop, nz, cap) => {
      for (let c = 0; c < 4; c++) {
        const sx = c === 0 || c === 3 ? 1 : -1, sy = c < 2 ? 1 : -1;
        for (let j = 0; j < ARC; j++) {
          const a = (c * Math.PI) / 2 + (j / (ARC - 1)) * (Math.PI / 2);
          const dx = Math.cos(a), dy = Math.sin(a);
          aS.push(sx, sy); aD.push(dx, dy); aK.push(inset, zSign, zDrop);
          const l = Math.hypot(1, nz);
          aN.push((dx * (cap ? 0.45 : 1)) / l, (dy * (cap ? 0.45 : 1)) / l, (zSign * (cap ? 1 : 0.45)) / l);
          aF.push(cap ? zSign : 0);
        }
      }
    };
    ring(1, 1, 0, 1, true); ring(0, 1, 1, 0.45, false); ring(0, -1, 1, 0.45, false); ring(1, -1, 0, 1, true);
    for (let r = 0; r < 3; r++) for (let j = 0; j < RING; j++) {
      const a = r * RING + j, b = r * RING + ((j + 1) % RING), c = a + RING, d = b + RING;
      idx.push(a, c, b, b, c, d);
    }
    // caps: fans from a centre vertex
    const centre = (zSign) => { aS.push(0, 0); aD.push(0, 0); aK.push(1, zSign, 0); aN.push(0, 0, zSign); aF.push(zSign); return aS.length / 2 - 1; };
    const cf = centre(1), cb = centre(-1);
    for (let j = 0; j < RING; j++) { idx.push(cf, j, (j + 1) % RING); idx.push(cb, 3 * RING + ((j + 1) % RING), 3 * RING + j); }
    const geo = new THREE.BufferGeometry();
    const count = aS.length / 2;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(aS), 2));
    geo.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(aD), 2));
    geo.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(aK), 3));
    geo.setAttribute('aN', new THREE.BufferAttribute(new Float32Array(aN), 3));
    geo.setAttribute('aF', new THREE.BufferAttribute(new Float32Array(aF), 1));
    geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);

    // ---- textures made in code: a studio matcap, the maker's mark, a soft shadow
    const canvasTex = (size, draw) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const matcap = canvasTex(256, (g, s) => {
      g.fillStyle = '#3a3a3e'; g.fillRect(0, 0, s, s);
      let gr = g.createRadialGradient(s * 0.5, s * 0.5, s * 0.1, s * 0.5, s * 0.5, s * 0.52);
      gr.addColorStop(0, '#8d8d92'); gr.addColorStop(0.7, '#5c5c61'); gr.addColorStop(1, '#2a2a2e');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
      gr = g.createRadialGradient(s * 0.3, s * 0.22, 0, s * 0.3, s * 0.22, s * 0.42);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
      gr = g.createRadialGradient(s * 0.74, s * 0.84, 0, s * 0.74, s * 0.84, s * 0.3);
      gr.addColorStop(0, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    });
    const mark = canvasTex(256, (g, s) => {
      g.clearRect(0, 0, s, s);
      g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.roundRect(s * 0.31, s * 0.2, s * 0.38, s * 0.6, s * 0.1); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 0.5, s * 0.31, s * 0.035, 0, 7); g.fill();
    });
    const shadowTex = canvasTex(128, (g, s) => {
      const gr = g.createRadialGradient(s / 2, s / 2, s * 0.12, s / 2, s / 2, s * 0.5);
      gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    });

    const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
    const uniforms = {
      uHalf: { value: new THREE.Vector3(0.5, 1, 0.05) }, uRadius: { value: 0.1 }, uBevel: { value: 0.034 },
      uMatcap: { value: matcap }, uMark: { value: mark }, uFace: { value: blank }, uHasFace: { value: 0 }, uTexAR: { value: 1 },
      uBody: { value: new THREE.Color('#15151a') }, uPlace: { value: new THREE.Color('#222') }, uAccent: { value: new THREE.Color('#fff') },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */`
        uniform vec3 uHalf; uniform float uRadius, uBevel;
        attribute vec2 aS; attribute vec2 aD; attribute vec3 aK; attribute vec3 aN; attribute float aF;
        varying vec3 vN; varying vec2 vUv; varying float vF;
        void main() {
          float R = min(uRadius, min(uHalf.x, uHalf.y));
          float b = min(uBevel, uHalf.z * 0.6);
          vec2 xy = aS * (uHalf.xy - vec2(R)) + aD * max(R - aK.x * b, 0.0);
          if (aS.x == 0.0 && aS.y == 0.0) xy = vec2(0.0);
          float z = aK.y * (uHalf.z - aK.z * b);
          vUv = xy / (uHalf.xy - vec2(b)) * 0.5 + 0.5;
          vF = aF;
          vN = normalize(normalMatrix * aN);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(xy, z, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMatcap, uMark, uFace; uniform float uHasFace, uTexAR; uniform vec3 uBody, uPlace, uAccent, uHalf;
        varying vec3 vN; varying vec2 vUv; varying float vF;
        void main() {
          vec3 n = normalize(vN);
          vec3 mc = texture2D(uMatcap, n.xy * 0.48 + 0.5).rgb;
          vec3 col = uBody * (0.35 + mc * 1.5) + mc * mc * 0.12;
          if (vF > 0.5) {
            // front: the world's face, cover-fitted to the current proportions
            float ar = uHalf.x / uHalf.y;
            vec2 uv = vUv - 0.5;
            if (ar > uTexAR) uv.y *= uTexAR / ar; else uv.x *= ar / uTexAR;
            vec3 face = mix(uPlace, texture2D(uFace, uv + 0.5).rgb, uHasFace);
            float gloss = smoothstep(0.55, 1.0, mc.r) * 0.1;
            col = face + gloss;
          } else if (vF < -0.5) {
            // back: the maker's mark
            vec2 uv = vUv - 0.5; float ar = uHalf.x / uHalf.y;
            if (ar > 1.0) uv.x *= ar; else uv.y /= ar;
            float m = texture2D(uMark, clamp(uv * 1.6 + 0.5, 0.0, 1.0)).a;
            col = mix(col, uAccent, m * 0.9);
          }
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const slab = new THREE.Mesh(geo, mat);
    const pivot = new THREE.Group();
    pivot.add(slab);
    scene.add(pivot);

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.5 }));
    shadow.position.set(0.1, -0.16, -0.9);
    scene.add(shadow);

    // ---- faces: decoded and resized off the main thread, uploaded one at a time in idle moments, so
    // scrolling the index never pays for a texture upload.
    const faces = new Array(N).fill(null);
    const asked = new Array(N).fill(null);
    const LONG = ctx.isMobile ? 640 : 1024;
    const loadFace = (i) => {
      if (asked[i]) return asked[i];
      const ar = (SHAPES[worlds[i].shape] || SHAPES.tile).ar;
      asked[i] = (async () => {
        let t;
        try {
          const blob = await (await fetch(faceURL(worlds[i].id))).blob();
          const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', resizeWidth: Math.round(ar >= 1 ? LONG : LONG * ar), resizeQuality: 'medium' });
          t = new THREE.Texture(bmp);
          t.flipY = false;
          t.colorSpace = THREE.SRGBColorSpace;
        } catch (err) {
          try { t = await ctx.loadTexture(faceURL(worlds[i].id), { mips: false }); } catch (e2) { return; }
        }
        t.generateMipmaps = false;
        t.minFilter = t.magFilter = THREE.LinearFilter;
        t.needsUpdate = true;
        ctx.renderer.initTexture(t);
        faces[i] = t; shown = -1; ctx.invalidate();
      })();
      return asked[i];
    };
    const bodyCols = worlds.map((w) => new THREE.Color(BODY[w.id] || '#17171b'));
    const placeCols = worlds.map((w) => new THREE.Color(w.ground).lerp(new THREE.Color(w.ink), 0.16));
    const accCols = worlds.map((w) => new THREE.Color(w.accent));
    let shown = -1;
    let px = 0, py = 0, portrait = false, dist = 12, unitPx = 100, W = 1, H = 1, edge = 2;

    function apply() {
      const k0 = Math.floor(theta), f = theta - k0;
      const a = wrap(k0), b = wrap(k0 + 1);
      const e = smooth(0.16, 0.84, f);
      const A = dims[a], B = dims[b];
      uniforms.uHalf.value.set(mix(A.w, B.w, e) / 2, mix(A.h, B.h, e) / 2, mix(A.d, B.d, e) / 2);
      uniforms.uRadius.value = mix(A.r, B.r, e);
      uniforms.uBody.value.copy(bodyCols[a]).lerp(bodyCols[b], e);
      const near = wrap(Math.round(theta));
      if (near !== shown) {
        shown = near;
        const t = faces[near];
        uniforms.uFace.value = t || blank;
        uniforms.uHasFace.value = t ? 1 : 0;
        uniforms.uTexAR.value = t && t.image ? t.image.width / t.image.height : 1;
        uniforms.uPlace.value.copy(placeCols[near]);
        uniforms.uAccent.value.copy(accCols[wrap(near + 1)]);
        loadFace(near); loadFace(wrap(near + 1));
      }
      shadow.scale.set(uniforms.uHalf.value.x * 3.1, uniforms.uHalf.value.y * 2.9, 1);
      return f;
    }

    api = {
      /** CSS-pixel size and corner radius of world i's face at rest, for the portal and the hit area. */
      size(i) { const d = dims[wrap(i)]; return { w: d.w * unitPx, h: d.h * unitPx, r: d.r * unitPx }; },
      invalidate: ctx.invalidate,
      /** True once the slab has stopped on its target world and that world's face is on it. */
      settled: () => theta === target && !!faces[wrap(Math.round(target))],
    };

    apply();
    // The first face now, the rest one by one when the main thread is idle.
    loadFace(0).then(async () => {
      const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 900 }) : setTimeout(r, 160)));
      for (let i = 1; i < N; i++) { await idle(); await loadFace(i); }
    });
    return {
      scene, camera,
      onShow() { frozen = null; if (onLive) onLive(true); },
      onHide() { frozen = theta === target ? wrap(Math.round(target)) : -1; if (onLive) onLive(false); },
      resize(w, h) {
        W = w; H = h; portrait = h > w * 1.05;
        camera.aspect = w / h;
        const fit = 2.75, t = Math.tan((camera.fov * Math.PI) / 360);
        dist = Math.max(fit / (2 * t), fit / (2 * t * camera.aspect));
        camera.position.set(0, 0, dist);
        camera.updateProjectionMatrix();
        unitPx = h / (2 * dist * t);
        edge = dist * t * camera.aspect - 0.12;
        if (api.onResize) api.onResize();
      },
      update(dt, time) {
        // critically damped spring toward the target turn
        if (reduced) { theta = target; vel = 0; }
        else {
          const om = 6.4, x = theta - target, ex = Math.exp(-om * dt);
          const nx = (x + (vel + om * x) * dt) * ex;
          vel = (vel - om * (vel + om * x) * dt) * ex;
          theta = target + nx;
          if (Math.abs(nx) < 0.0004 && Math.abs(vel) < 0.002) { theta = target; vel = 0; }
        }
        const f = apply();
        const p = ctx.pointer;
        px += ((p.inside ? p.x : 0) - px) * Math.min(1, dt * 5);
        py += ((p.inside ? p.y : 0) - py) * Math.min(1, dt * 5);
        const idle = reduced ? 0 : 1;
        pivot.rotation.y = f * Math.PI * 2 + 0.3 + px * 0.34 + Math.sin(time * 0.55) * 0.05 * idle;
        pivot.rotation.x = -0.1 - py * 0.2 + Math.sin(time * 0.43 + 1.3) * 0.03 * idle;
        pivot.rotation.z = -0.035 + Math.sin(f * Math.PI) * 0.1;
        pivot.position.y = Math.sin(time * 0.8) * 0.035 * idle;
        const lift = Math.sin(f * Math.PI);
        pivot.scale.setScalar(1 - lift * 0.07);
        shadow.material.opacity = 0.42 - lift * 0.14;
        return true;
      },
    };
  }

  return {
    factory,
    /** Show world i (index in the registry). The slab takes the nearest equivalent turn. */
    setWorld(i) { const base = Math.round((theta - i) / N); target = i + base * N; if (api) api.invalidate(); },
    /** Advance one step forward (the hero reel). */
    next() { target = Math.round(target) + 1; if (api) api.invalidate(); return wrap(target); },
    /** Jump without spinning. */
    snap(i) { const base = Math.round((theta - i) / N); target = i + base * N; theta = target; vel = 0; if (api) api.invalidate(); },
    size(i) { return api ? api.size(i) : null; },
    onResize(fn) { const set = () => { if (api) api.onResize = fn; else setTimeout(set, 200); }; set(); },
    get world() { return wrap(Math.round(target)); },
    /** The world on the frozen frame the Frame shows while the slab is not drawn (-1: none / mid-turn); null while live. */
    get frozen() { return frozen; },
    /** fn(live): the slab got the renderer (true) or gave it away (false). */
    onLive(fn) { onLive = fn; },
    /** False while the slab is still turning or waiting for its face (the home page keeps it drawing until then). */
    settled() { return !api || api.settled(); },
  };
}
