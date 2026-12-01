// Entrance stage: a night gallery. A long curved wall carries the real site as large luminous panels
// (whole UI surfaces from the live captures: desktop pages as wide canvases, phone pages as tall ones),
// mirrored faintly in a polished floor. In an alcove stands the one object that is ours: an original
// bust on a plinth, which turns like a modeller's turntable and goes from wireframe cage to finished
// clay as the visitor walks toward it. Scroll = walking along the wall; pointer = looking around.
//
// Budget: 9 draw calls, about 19k triangles, one 2048 px texture (1536 px on phones), no lights, no
// shadow maps, no post-processing. Everything is unlit shader maths.
import { ATLAS, clamp, lerp, smooth, damp, media } from './data.js';

// ---- The hall (metres) ---------------------------------------------------------------------------------
const R = 14;                 // radius of the curved wall
const EYE = 1.62;             // eye height
const MID = 2.5;              // centre line of the hang
const WIDE = { w: 5.76, h: 3.6 }, TALL = { w: 2.12, h: 4.59 };
const GAP = 0.6;
const NICHE = 2.3;            // width of the alcove behind the sculpture
const PHI_BUST = 0.62;        // where the sculpture stands along the wall (radians from the starting point)
const PHI_N = 0.686;          // centre of the alcove: where the visitor's line of sight through the sculpture meets the wall
const BUST = { r: R - 1.25, h: 1.5, plinth: 1.12 };
const WALL_TOP = 6.4;

// The hang, in walking order. The alcove is the anchor; panels are laid out to both sides of it.
const BEFORE = ['gallery', 'm-artwork', 'artist'];                                // nearest first, going back
const AFTER = ['m-wall', 'wall', 'm-artist', 'home', 'artwork', 'm-wall', 'artist', 'gallery'];   // going deeper

function layout() {
  const out = [];
  let a = PHI_N - NICHE / 2 / R;
  for (const key of BEFORE) {
    const s = ATLAS[key].ar > 1 ? WIDE : TALL;
    const b = a - GAP / R, c = b - s.w / R;
    out.push({ key, a: c, b, ...s });
    a = c;
  }
  a = PHI_N + NICHE / 2 / R;
  for (const key of AFTER) {
    const s = ATLAS[key].ar > 1 ? WIDE : TALL;
    const b = a + GAP / R, c = b + s.w / R;
    out.push({ key, a: b, b: c, ...s });
    a = c;
  }
  return out;
}

// Camera choreography per orientation: [start, end] of the walk.
//   phi    position along the wall         rc     distance from the hall's centre (R - rc = distance to the wall)
//   frame  where the camera keeps the sculpture, in degrees from the middle of the picture toward the wall side
//   pitch  degrees up                      look   how far the pointer can turn the head (degrees: yaw, pitch)
const SHOT = {
  landscape: { fov: 40, phi: [0, 0.4], rc: [9.2, 9.45], frame: [7, 7.5], pitch: [-7.4, -1.5], look: [4.5, 2.4] },
  portrait: { fov: 57, phi: [0.02, 0.31], rc: [8.9, 8.7], frame: [5, 4.5], pitch: [-7.2, -1.5], look: [0, 0] },
};

const GROUND = '#1A2029';

export function entranceStage(shared) {
  return async function stage(ctx) {
    const { THREE } = ctx;
    const s = shared.rtl ? -1 : 1;          // which side the wall is on: mirrored for right-to-left pages
    const P = (r, phi, y) => new THREE.Vector3(s * r * Math.cos(phi), y, -r * Math.sin(phi));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 80);

    const [tex, bustG, cageG] = await Promise.all([
      ctx.loadTexture(media(ctx.isMobile ? 'atlas-1k5.webp' : 'atlas-2k.webp'), { anisotropy: ctx.isMobile ? 4 : 8 }),
      ctx.loadGLTF(media('bust.glb')),
      ctx.loadGLTF(media('bust-cage.glb')),
    ]);

    const ground = new THREE.Color(GROUND);
    const U = {                                   // uniforms shared by every material
      uTex: { value: tex }, uGround: { value: ground }, uCam: { value: new THREE.Vector3() },
      uFog: { value: new THREE.Vector2(9, 30) }, uTime: { value: 0 }, uDpr: { value: 1 },
    };
    const FOG = /* glsl */`
      uniform vec3 uGround, uCam; uniform vec2 uFog;
      float fogOf(vec3 w) { return smoothstep(uFog.x, uFog.y, distance(w, uCam)) * 0.9; }
      float grain(vec2 p) { return (fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; }
    `;

    // ---- Panels: every panel is a bent quad on the wall; all of them are one geometry ------------------
    const hang = layout();
    const SEG = (p) => (p.w > 3 ? 14 : 6);
    {
      const nQ = hang.reduce((n, p) => n + SEG(p), 0);
      const pos = new Float32Array(nQ * 4 * 3), uv = new Float32Array(nQ * 4 * 2), loc = new Float32Array(nQ * 4 * 2), size = new Float32Array(nQ * 4 * 2);
      const idx = new Uint16Array(nQ * 6);
      let v = 0, q = 0;
      for (const p of hang) {
        const c = ATLAS[p.key], y0 = MID - p.h / 2, y1 = MID + p.h / 2, n = SEG(p);
        for (let i = 0; i < n; i++) {
          for (let k = 0; k < 2; k++) {
            const t = (i + k) / n, phi = lerp(p.a, p.b, t);
            // Facing the wall from inside, "deeper" is to the viewer's left when the wall is on the right.
            const tu = s > 0 ? 1 - t : t;
            for (let j = 0; j < 2; j++) {
              const w = P(R - 0.06, phi, j ? y1 : y0);
              pos.set([w.x, w.y, w.z], v * 3);
              uv.set([c.u + c.w * tu, 1 - (c.v + c.h * (1 - j))], v * 2);
              loc.set([tu, j], v * 2);
              size.set([p.w, p.h], v * 2);
              v++;
            }
          }
          const o = q * 4;
          idx.set([o, o + 2, o + 1, o + 1, o + 2, o + 3], q * 6);
          q++;
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setAttribute('aLoc', new THREE.BufferAttribute(loc, 2));
      geo.setAttribute('aSize', new THREE.BufferAttribute(size, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      const vert = (mirror) => /* glsl */`
        attribute vec2 aLoc, aSize;
        varying vec2 vUv, vLoc, vSize; varying vec3 vW;
        void main() {
          vec3 p = position; ${mirror ? 'p.y = -p.y;' : ''}
          vUv = uv; vLoc = aLoc; vSize = aSize; vW = p;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`;
      const BOX = /* glsl */`
        float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      `;
      const panels = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms: U, side: THREE.DoubleSide, alphaToCoverage: true,
        vertexShader: vert(false),
        fragmentShader: /* glsl */`
          uniform sampler2D uTex; ${FOG} ${BOX}
          varying vec2 vUv, vLoc, vSize; varying vec3 vW;
          void main() {
            vec2 p = (vLoc - 0.5) * vSize;
            float sd = sdBox(p, vSize * 0.5, 0.05);
            float a = clamp(0.5 - sd / max(fwidth(sd), 1e-4), 0.0, 1.0);
            if (a < 0.02) discard;
            vec3 c = texture2D(uTex, vUv).rgb;
            // A picture light from above: a little brighter toward the top centre, falling off to the corners.
            c *= 1.06 - 0.26 * smoothstep(0.15, 1.05, length((vLoc - vec2(0.5, 0.78)) * vec2(1.0, 0.8)));
            c = mix(c, c * 0.35, smoothstep(0.035, 0.0, -sd));        // the edge of the canvas
            c = mix(c, uGround, fogOf(vW));
            gl_FragColor = vec4(c + grain(gl_FragCoord.xy), a);
            #include <colorspace_fragment>
          }`,
      }));
      panels.frustumCulled = false; panels.renderOrder = 2;
      // The floor: the same panels upside down, softer and fading with depth and with the viewing angle.
      const mirror = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms: U, side: THREE.DoubleSide,
        vertexShader: vert(true),
        fragmentShader: /* glsl */`
          uniform sampler2D uTex; ${FOG}
          varying vec2 vUv, vLoc, vSize; varying vec3 vW;
          void main() {
            float h = -vW.y;
            vec3 c = texture2D(uTex, vUv, 1.6 + h * 0.75).rgb;
            vec3 v = normalize(vW - uCam);
            float fres = pow(1.0 - clamp(-v.y, 0.0, 1.0), 4.0);        // a polished floor mirrors more at a grazing angle
            float k = exp(-h * 0.42) * (0.1 + 0.72 * fres) * (1.0 - fogOf(vW));
            gl_FragColor = vec4(mix(uGround, c, k) + grain(gl_FragCoord.xy), 1.0);
            #include <colorspace_fragment>
          }`,
      }));
      mirror.frustumCulled = false; mirror.renderOrder = 1;
      scene.add(mirror, panels);
    }

    // ---- The wall and its light: one bent strip, painted once on a small canvas --------------------------
    // Wall-washer scallops above every panel, a warm pool in the alcove; mirrored in the floor like the panels.
    const PHI_A = hang.reduce((m, p) => Math.min(m, p.a), 9) - 0.12, PHI_B = hang.reduce((m, p) => Math.max(m, p.b), -9) + 0.12;
    {
      const cw = 1024, chh = 128;
      const cv = document.createElement('canvas'); cv.width = cw; cv.height = chh;
      const g = cv.getContext('2d');
      const X = (phi) => { const t = (phi - PHI_A) / (PHI_B - PHI_A); return (s > 0 ? 1 - t : t) * cw; };
      const Y = (y) => (1 - y / WALL_TOP) * chh;
      const base = g.createLinearGradient(0, 0, 0, chh);
      base.addColorStop(0, '#0d1016'); base.addColorStop(0.3, '#161b23'); base.addColorStop(0.72, '#1b212b'); base.addColorStop(1, '#151a22');
      g.fillStyle = base; g.fillRect(0, 0, cw, chh);
      g.globalCompositeOperation = 'lighter';
      const pool = (phi, y, rw, rh, rgb, alpha) => {
        const x = X(phi), yy = Y(y), rx = (rw / R / (PHI_B - PHI_A)) * cw, ry = (rh / WALL_TOP) * chh;
        g.save(); g.translate(x, yy); g.scale(1, ry / rx);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
        gr.addColorStop(0, `rgba(${rgb},${alpha})`); gr.addColorStop(0.5, `rgba(${rgb},${alpha * 0.42})`); gr.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore();
      };
      for (const p of hang) {
        const mid = (p.a + p.b) / 2;
        pool(mid, MID + p.h / 2 + 0.25, p.w * 0.62, 1.7, '150,170,205', 0.2);        // the scallop above the canvas
        pool(mid, MID, p.w * 0.78, p.h * 0.85, '120,140,175', 0.1);                  // light spilling around it
      }
      pool(PHI_N, BUST.plinth + 1.3, 1.5, 2.6, '255,190,130', 0.2);                  // the alcove
      const wtex = new THREE.CanvasTexture(cv);
      wtex.colorSpace = THREE.SRGBColorSpace;
      const n = 64;
      const pos = new Float32Array((n + 1) * 2 * 3), uv = new Float32Array((n + 1) * 2 * 2);
      const idx = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, phi = lerp(PHI_A, PHI_B, t);
        const a = P(R, phi, 0), b = P(R, phi, WALL_TOP);
        pos.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
        const tu = s > 0 ? 1 - t : t;
        uv.set([tu, 0, tu, 1], i * 4);
        if (i < n) { const o = i * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(idx);
      const mat = (mirror) => new THREE.ShaderMaterial({
        uniforms: { ...U, uWall: { value: wtex } }, side: THREE.DoubleSide,
        vertexShader: /* glsl */`
          varying vec2 vUv; varying vec3 vW;
          void main() { vec3 p = position; ${mirror ? 'p.y = -p.y;' : ''} vUv = uv; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
        fragmentShader: /* glsl */`
          uniform sampler2D uWall; ${FOG}
          varying vec2 vUv; varying vec3 vW;
          void main() {
            vec3 c = texture2D(uWall, vUv).rgb;
            ${mirror ? `
            float h = -vW.y; vec3 v = normalize(vW - uCam);
            float fres = pow(1.0 - clamp(-v.y, 0.0, 1.0), 4.0);
            c = mix(uGround, c, exp(-h * 0.42) * (0.1 + 0.72 * fres) * (1.0 - fogOf(vW)));` : `
            c *= 1.0 - 0.5 * smoothstep(0.22, 0.0, vW.y);          // the wall darkens where it meets the floor
            c = mix(c, uGround, fogOf(vW));`}
            gl_FragColor = vec4(c + grain(gl_FragCoord.xy), 1.0);
            #include <colorspace_fragment>
          }`,
      });
      const wall = new THREE.Mesh(geo, mat(false)), wallM = new THREE.Mesh(geo, mat(true));
      wall.frustumCulled = wallM.frustumCulled = false;
      wall.renderOrder = 0; wallM.renderOrder = 0;
      scene.add(wall, wallM);
    }

    // ---- The sculpture ------------------------------------------------------------------------------------
    const S = P(BUST.r, PHI_BUST, 0);
    const inward = new THREE.Vector3(-s * Math.cos(PHI_BUST), 0, Math.sin(PHI_BUST));     // from the wall into the hall
    const back = new THREE.Vector3(s * Math.sin(PHI_BUST), 0, Math.cos(PHI_BUST));         // toward where the visitor starts
    const UB = {
      uSweep: { value: 0 }, uAccent: { value: new THREE.Color('#FF6B1A') },
      uKey: { value: new THREE.Vector3().copy(inward).multiplyScalar(0.55).add(new THREE.Vector3(0, 1, 0)).addScaledVector(back, 0.3).normalize() },
      uFill: { value: new THREE.Vector3().copy(back).multiplyScalar(-1).addScaledVector(inward, 0.4).add(new THREE.Vector3(0, 0.15, 0)).normalize() },
    };
    const bust = new THREE.Group();
    bust.position.set(S.x, BUST.plinth, S.z);
    bust.scale.setScalar(BUST.h);
    scene.add(bust);
    {
      // Finished clay: the detailed mesh, with ambient occlusion baked into its vertices.
      let g = null;
      bustG.scene.traverse((o) => { if (o.isMesh && !g) g = o.geometry; });
      const col = g.getAttribute('color');
      const ao = new Float32Array(g.getAttribute('position').count);
      for (let i = 0; i < ao.length; i++) ao[i] = col ? col.getX(i) : 1;
      g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
      const clay = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { ...U, ...UB },
        vertexShader: /* glsl */`
          attribute float aAo; varying vec3 vN, vW; varying float vAo;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vAo = aAo;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */`
          uniform float uSweep; uniform vec3 uAccent, uKey, uFill; ${FOG}
          varying vec3 vN, vW; varying float vAo;
          void main() {
            if (vW.y > uSweep) discard;                                   // not "rendered" yet above the sweep
            vec3 n = normalize(vN), v = normalize(uCam - vW);
            float ao = smoothstep(0.02, 0.62, vAo);
            float key = max(dot(n, uKey), 0.0);
            float wrap = 0.5 + 0.5 * dot(n, uFill);
            float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
            float spec = pow(max(dot(n, normalize(uKey + v)), 0.0), 26.0);
            vec3 clay = vec3(0.80, 0.765, 0.72);
            vec3 c = clay * (vec3(0.085, 0.105, 0.14) * (0.45 + 0.55 * ao)
                           + vec3(1.0, 0.9, 0.76) * key * (0.4 + 0.6 * ao) * 1.02
                           + vec3(0.30, 0.38, 0.52) * wrap * wrap * 0.3 * ao);
            c += vec3(1.0, 0.93, 0.82) * spec * 0.1 * ao + vec3(1.0, 0.45, 0.14) * rim * 0.16 * (0.3 + 0.7 * ao);
            float band = smoothstep(0.045, 0.0, uSweep - vW.y);          // the bright line where the render arrives
            c = mix(c, uAccent * 1.25 + 0.2, band * 0.9);
            gl_FragColor = vec4(c + grain(gl_FragCoord.xy), 1.0);
            #include <colorspace_fragment>
          }`,
      }));
      clay.frustumCulled = false; clay.renderOrder = 3;
      bust.add(clay);

      // Wireframe: the quad cage. The file stores quads as (a, b, c, a, c, d); un-indexed here with an
      // edge mask per corner, so the shader draws the four real edges and not the diagonal.
      let cg = null;
      cageG.scene.traverse((o) => { if (o.isMesh && !cg) cg = o.geometry; });
      const ci = cg.index.array, cp = cg.getAttribute('position');
      const pos = new Float32Array(ci.length * 3), mask = new Float32Array(ci.length * 3);
      const M = [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 0, 1], [0, 1, 1], [0, 0, 1]];
      for (let i = 0; i < ci.length; i++) {
        pos.set([cp.getX(ci[i]), cp.getY(ci[i]), cp.getZ(ci[i])], i * 3);
        mask.set(M[i % 6], i * 3);
      }
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      wg.setAttribute('aEdge', new THREE.BufferAttribute(mask, 3));
      const cage = new THREE.Mesh(wg, new THREE.ShaderMaterial({
        uniforms: { ...U, ...UB }, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
        vertexShader: /* glsl */`
          attribute vec3 aEdge; varying vec3 vE, vW;
          void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vE = aEdge; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */`
          uniform float uSweep, uDpr; uniform vec3 uAccent; ${FOG}
          varying vec3 vE, vW;
          void main() {
            vec3 d = max(fwidth(vE), 1e-5);
            vec3 e = vE / d;
            float m = min(min(e.x, e.y), e.z);                                        // distance to the nearest real edge, in pixels
            float line = 1.0 - clamp(m - (0.55 * uDpr - 0.5), 0.0, 1.0);
            float glow = exp(-m / (3.2 * uDpr)) * 0.28;
            vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
            float rim = pow(1.0 - abs(dot(n, normalize(uCam - vW))), 2.0);
            vec3 fill = mix(vec3(0.030, 0.038, 0.050), uAccent * 0.2, rim * 0.55);     // a dark shell hides the far side of the cage
            vec3 c = mix(fill + uAccent * glow, uAccent * 1.12 + 0.06, line);
            float below = uSweep - vW.y;
            float a = below < 0.0 ? 1.0 : line * exp(-below * 7.0) * 0.8;              // under the sweep only a trace of the cage stays
            if (a < 0.012) discard;
            gl_FragColor = vec4(c + grain(gl_FragCoord.xy), a);
            #include <colorspace_fragment>
          }`,
      }));
      cage.frustumCulled = false; cage.renderOrder = 6;
      bust.add(cage);
    }

    // ---- Plinth, spotlight cone, light pool, dust -----------------------------------------------------------
    {
      const pw = 0.74;
      const geo = new THREE.BoxGeometry(pw, BUST.plinth, pw);
      geo.translate(0, BUST.plinth / 2, 0);
      const mat = (mirror) => new THREE.ShaderMaterial({
        uniforms: { ...U, ...UB },
        vertexShader: /* glsl */`
          varying vec3 vN, vW; varying float vY;
          void main() {
            vec3 p = position; vY = p.y;
            vec4 w = modelMatrix * vec4(p, 1.0); ${mirror ? 'w.y = -w.y;' : ''}
            vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 uKey, uFill; ${FOG}
          varying vec3 vN, vW; varying float vY;
          void main() {
            vec3 n = normalize(vN);
            float top = smoothstep(0.5, 1.0, n.y);
            float side = 0.5 + 0.5 * dot(n, normalize(vec3(uKey.x, 0.0, uKey.z)));
            float up = smoothstep(0.0, ${BUST.plinth.toFixed(2)}, vY);
            // dark stone: the spotlight catches the top and the upper part of the sides, the foot stays in the dark
            vec3 c = vec3(0.04, 0.048, 0.064) * (0.5 + 0.9 * side) * mix(0.5, 1.5, up * up);
            c += vec3(0.22, 0.17, 0.12) * pow(up, 7.0) * (0.25 + 0.75 * side);
            ${mirror ? '' : 'c = mix(c, vec3(0.42, 0.36, 0.29), top * 0.8);'}
            ${mirror ? `
            float h = -vW.y; vec3 v = normalize(vW - uCam);
            c = mix(uGround, c, exp(-h * 1.6) * (0.1 + 0.6 * pow(1.0 - clamp(-v.y, 0.0, 1.0), 4.0)));` : ''}
            gl_FragColor = vec4(c + grain(gl_FragCoord.xy), 1.0);
            #include <colorspace_fragment>
          }`,
      });
      const plinth = new THREE.Mesh(geo, mat(false)), plinthM = new THREE.Mesh(geo, mat(true));
      for (const m of [plinth, plinthM]) { m.position.set(S.x, 0, S.z); m.rotation.y = Math.atan2(inward.x, inward.z); m.frustumCulled = false; m.renderOrder = 3; }
      scene.add(plinthM, plinth);

      // Light in the air and on the floor: one additive mesh. The beam is a soft strip that always faces
      // the camera (brightest through its middle, like a real shaft of light seen from the side); the pool
      // is a quad on the floor. Both are depth-tested, so the sculpture stays crisp in front of the beam.
      const segs = 10, bm = [], bi = [];
      for (let i = 0; i <= segs; i++) { bm.push(i / segs, -1, 0, i / segs, 1, 0); if (i < segs) { const o = i * 2; bi.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } }
      const base = (segs + 1) * 2;
      for (const [qx, qz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bm.push(qx, qz, 1);
      bi.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(bm.length), 3));
      lg.setAttribute('aBeam', new THREE.Float32BufferAttribute(bm, 3));
      lg.setIndex(bi);
      const light = new THREE.Mesh(lg, new THREE.ShaderMaterial({
        uniforms: { ...U, uLamp: { value: new THREE.Vector3(S.x, WALL_TOP + 1.6, S.z) }, uFoot: { value: new THREE.Vector3(S.x, 0, S.z) } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */`
          attribute vec3 aBeam; uniform vec3 uLamp, uFoot, uCam;
          varying vec3 vB, vW;
          void main() {
            vec3 p;
            if (aBeam.z > 0.5) p = vec3(uFoot.x + aBeam.x * 3.0, 0.012, uFoot.z + aBeam.y * 3.0);
            else {
              vec3 c = mix(uLamp, uFoot, aBeam.x);
              vec3 side = normalize(cross(normalize(uFoot - uLamp), uCam - c));
              p = c + side * aBeam.y * mix(0.12, 1.5, aBeam.x);
            }
            vB = aBeam; vW = p;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 uGround; uniform vec2 uFog;
          varying vec3 vB, vW;
          void main() {
            float k;
            if (vB.z > 0.5) { float r2 = dot(vB.xy, vB.xy); k = (exp(-r2 * 8.0) * 0.2 + exp(-r2 * 2.4) * 0.045) * smoothstep(1.0, 0.45, r2); }
            else { float prof = max(0.0, 1.0 - vB.y * vB.y); k = prof * prof * (0.012 + 0.05 * pow(1.0 - vB.x, 2.0)) * smoothstep(1.0, 0.82, vB.x); }
            gl_FragColor = vec4(vec3(1.0, 0.82, 0.62) * k, 1.0);
            #include <colorspace_fragment>
          }`,
      }));
      light.frustumCulled = false; light.renderOrder = 4;
      scene.add(light);

      // Dust in the beam.
      const N = ctx.isMobile ? 30 : 56, top = WALL_TOP;
      const dp = new Float32Array(N * 3), ds = new Float32Array(N * 3);
      const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
      for (let i = 0; i < N; i++) {
        const h = 0.5 + rnd(i, 1) * 4.6, rad = (0.2 + 1.1 * (1 - h / (top + 1.6))) * Math.sqrt(rnd(i, 2)), a = rnd(i, 3) * 6.2832;
        dp.set([S.x + Math.cos(a) * rad, h, S.z + Math.sin(a) * rad], i * 3);
        ds.set([rnd(i, 4), rnd(i, 5), rnd(i, 6)], i * 3);
      }
      const dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
      dg.setAttribute('aSeed', new THREE.BufferAttribute(ds, 3));
      const dust = new THREE.Points(dg, new THREE.ShaderMaterial({
        uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */`
          attribute vec3 aSeed; uniform float uTime, uDpr; varying float vA;
          void main() {
            vec3 p = position;
            float t = uTime * (0.05 + aSeed.x * 0.06);
            p += vec3(sin(t * 3.0 + aSeed.y * 40.0), sin(t * 2.0 + aSeed.z * 40.0) * 1.6, cos(t * 2.6 + aSeed.x * 40.0)) * 0.16;
            vec4 mv = viewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = max(1.0, (0.8 + aSeed.z * 1.3) * uDpr * 7.0 / -mv.z);
            vA = (0.25 + 0.75 * aSeed.y) * (0.6 + 0.4 * sin(uTime * (0.5 + aSeed.x) + aSeed.z * 30.0));
          }`,
        fragmentShader: /* glsl */`
          varying float vA;
          void main() {
            float r = length(gl_PointCoord - 0.5);
            gl_FragColor = vec4(vec3(1.0, 0.86, 0.68) * smoothstep(0.5, 0.05, r) * vA * 0.42, 1.0);
            #include <colorspace_fragment>
          }`,
      }));
      dust.frustumCulled = false; dust.renderOrder = 5;
      scene.add(dust);
    }

    // ---- Ceiling: a dark band over the wall, so the room is closed above the canvases ---------------------
    {
      const n = 48, cp = [], ci = [];
      for (let i = 0; i <= n; i++) {
        const phi = lerp(PHI_A - 0.4, PHI_B + 0.4, i / n);
        const a = P(R + 0.2, phi, WALL_TOP), b = P(1.5, phi, WALL_TOP);
        cp.push(a.x, a.y, a.z, b.x, b.y, b.z);
        if (i < n) { const o = i * 2; ci.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      }
      const cg = new THREE.BufferGeometry();
      cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
      cg.setIndex(ci);
      const ceil = new THREE.Mesh(cg, new THREE.ShaderMaterial({
        uniforms: U, side: THREE.DoubleSide,
        vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */`
          ${FOG} varying vec3 vW;
          void main() {
            vec3 c = mix(vec3(0.045, 0.055, 0.075), uGround, fogOf(vW));
            gl_FragColor = vec4(c + grain(gl_FragCoord.xy), 1.0);
            #include <colorspace_fragment>
          }`,
      }));
      ceil.frustumCulled = false;
      scene.add(ceil);
    }

    // ---- Camera ----------------------------------------------------------------------------------------------
    let W = 1, H = 1, shot = SHOT.landscape;
    let progress = 0, time = 0, dirty = true;
    const ptr = { x: 0, y: 0 };
    const pos = new THREE.Vector3(), dir = new THREE.Vector3(), tgt = new THREE.Vector3();
    const sweepLo = BUST.plinth - 0.06, sweepHi = BUST.plinth + BUST.h + 0.7;

    function pose() {
      const k = progress;
      const e = k * k * (3 - 2 * k);
      const phi = lerp(shot.phi[0], shot.phi[1], e);
      const rc = lerp(shot.rc[0], shot.rc[1], e);
      // A breath of sideways sway, so the still gallery never feels frozen (not for reduced motion).
      const sway = ctx.reduced ? 0 : Math.sin(time * 0.23) * 0.05;
      pos.copy(P(rc + ptr.x * 0.18, phi, EYE + sway * 0.25));
      // straight ahead = along the wall, deeper into the gallery (t); n points at the wall
      const tx = -s * Math.sin(phi), tz = -Math.cos(phi), nx = s * Math.cos(phi), nz = -Math.sin(phi);
      // The camera pans to keep the sculpture at a fixed place in the picture while it walks.
      const bx = S.x - pos.x, bz = S.z - pos.z;
      const bearing = Math.atan2(bx * nx + bz * nz, bx * tx + bz * tz);
      const yaw = bearing - ((lerp(shot.frame[0], shot.frame[1], e) - ptr.x * shot.look[0]) * Math.PI) / 180 + sway * 0.1;
      const pitch = ((lerp(shot.pitch[0], shot.pitch[1], e) + ptr.y * shot.look[1]) * Math.PI) / 180;
      dir.set(tx * Math.cos(yaw) + nx * Math.sin(yaw), Math.tan(pitch), tz * Math.cos(yaw) + nz * Math.sin(yaw));
      camera.position.copy(pos);
      camera.lookAt(tgt.copy(pos).add(dir));
      U.uCam.value.copy(pos);
      // The render sweeps up the bust while the visitor walks. The bust keeps a three-quarter face to the
      // visitor at both ends of the walk and makes one slow turn of the turntable in between.
      UB.uSweep.value = lerp(sweepLo, sweepHi, smooth(0.08, 0.9, k));
      const face = Math.atan2(pos.x - S.x, pos.z - S.z);
      const idle = ctx.reduced ? 0 : Math.sin(time * 0.31) * 0.2;
      bust.rotation.y = face + s * (0.6 + Math.PI * 2 * e) + idle;
    }

    return {
      scene, camera,
      resize(w, h, dpr) {
        W = w; H = h;
        shot = h > w * 1.05 ? SHOT.portrait : SHOT.landscape;
        camera.aspect = w / h; camera.fov = shot.fov; camera.updateProjectionMatrix();
        U.uDpr.value = dpr;
        pose(); dirty = true;
      },
      setProgress(p) { progress = p; pose(); dirty = true; },
      update(dt) {
        if (ctx.reduced) { const was = dirty; dirty = false; return was; }
        time += dt;
        U.uTime.value = time;
        const tx = shared.fine ? shared.px * s : 0, ty = shared.fine ? -shared.py : 0;
        ptr.x = damp(ptr.x, tx, 3, dt); ptr.y = damp(ptr.y, ty, 3, dt);
        pose();
        return true;
      },
    };
  };
}

/** DOM side of the entrance: a label for the scene and the pointer that looks around. */
export function entranceDom(shared) {
  return function build(pin, api) {
    shared.rtl = api.rtl; shared.fine = api.finePointer; shared.px = shared.py = 0;
    const stage = pin.querySelector('.w-stage');
    stage.setAttribute('role', 'img');
    stage.setAttribute('aria-label', api.t('stage.label'));
    if (!api.finePointer) return null;
    api.on(pin, 'pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      shared.px = (e.clientX / innerWidth) * 2 - 1; shared.py = (e.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
    api.on(pin, 'pointerleave', () => { shared.px = shared.py = 0; }, { passive: true });
    return null;
  };
}
