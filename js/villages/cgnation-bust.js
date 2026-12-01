// The CG Nation sculpture for the home page: the world's own bust (worlds/cgnation/media/bust.glb and its quad
// cage bust-cage.glb, the same files and the same look as the world's entrance, worlds/cgnation/entrance.js) on a
// low turntable. It starts as an orange wireframe cage and is "rendered" from the base up into finished clay as
// the visitor scrolls: a bright line climbs the bust, clay below it, cage above it.
// Three draw calls (clay, cage, turntable), no lights, no shadow maps: unlit shader maths like the rest of the stage.
import { media } from '../../worlds/cgnation/data.js';

const GRAIN = /* glsl */`float grain(vec2 p) { return (fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; }
  // A screen-door fade (the pieces stay opaque, so they keep their depth): uFade 1 = all there, 0 = gone.
  float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

/**
 * Build the sculpture. `height` is its height in world units; it stands with its base on the turntable at the
 * group's origin and faces +z. Returns { group, set(k), turn(a), fade(f), base, top }.
 *   set(k)   0 = all cage, 1 = all clay (the sweep line is at base + k * height)
 *   turn(a)  the turntable's angle (radians)
 *   fade(f)  1 = there, 0 = gone
 */
export async function createBust(ctx, { height = 1.7, accent = '#FF6B1A', side = 1 } = {}) {
  const { THREE } = ctx;
  const [bustG, cageG] = await Promise.all([ctx.loadGLTF(media('bust.glb')), ctx.loadGLTF(media('bust-cage.glb'))]);
  let g = null, cg = null;
  bustG.scene.traverse((o) => { if (o.isMesh && !g) g = o.geometry; });
  cageG.scene.traverse((o) => { if (o.isMesh && !cg) cg = o.geometry; });
  g.computeBoundingBox();
  const bb = g.boundingBox, scale = height / (bb.max.y - bb.min.y);
  const PLATE = 0.07;                                   // thickness of the turntable
  const U = {
    uSweep: { value: 0 }, uAccent: { value: new THREE.Color(accent) }, uCam: { value: new THREE.Vector3() }, uDpr: { value: 1 }, uFade: { value: 1 },
    // A warm key from above on the camera's side, a cool fill from the other side.
    uKey: { value: new THREE.Vector3(-0.5 * side, 1, 0.62).normalize() },
    uFill: { value: new THREE.Vector3(0.85 * side, 0.12, 0.3).normalize() },
  };
  const group = new THREE.Group();
  const spin = new THREE.Group();                       // what turns: the plate and the bust on it
  group.add(spin);
  const body = new THREE.Group();
  body.scale.setScalar(scale);
  body.position.y = PLATE - bb.min.y * scale;
  spin.add(body);

  // Finished clay: the detailed mesh, with ambient occlusion baked into its vertices.
  const col = g.getAttribute('color');
  const ao = new Float32Array(g.getAttribute('position').count);
  for (let i = 0; i < ao.length; i++) ao[i] = col ? col.getX(i) : 1;
  g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
  const clay = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`
      attribute float aAo; varying vec3 vN, vW; varying float vAo;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vAo = aAo;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uSweep, uFade; uniform vec3 uAccent, uKey, uFill, uCam; ${GRAIN}
      varying vec3 vN, vW; varying float vAo;
      void main() {
        if (vW.y > uSweep) discard;                                   // not "rendered" yet above the sweep
        if (dither(gl_FragCoord.xy) >= uFade) discard;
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
  body.add(clay);

  // Wireframe: the quad cage. The file stores quads as (a, b, c, a, c, d); un-indexed here with an edge mask per
  // corner, so the shader draws the four real edges and not the diagonal.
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
    uniforms: U, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    vertexShader: /* glsl */`
      attribute vec3 aEdge; varying vec3 vE, vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vE = aEdge; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uSweep, uDpr, uFade; uniform vec3 uAccent, uCam; ${GRAIN}
      varying vec3 vE, vW;
      void main() {
        if (dither(gl_FragCoord.xy) >= uFade) discard;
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
  body.add(cage);

  // The turntable: a low dark disc; the key light catches its top, a warm pool lies under the bust, and a thin
  // accent line marks its rim (it reads as a modeller's turntable, and shows that it turns: one notch on the rim).
  const R = height * 0.33;
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.04, PLATE, 64, 1), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`
      varying vec3 vN, vW, vL;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uKey, uAccent; uniform float uFade; ${GRAIN}
      varying vec3 vN, vW, vL;
      void main() {
        if (dither(gl_FragCoord.xy) >= uFade) discard;
        vec3 n = normalize(vN);
        float top = smoothstep(0.5, 1.0, n.y);
        float r = length(vL.xz) / ${R.toFixed(4)};
        float side = 0.5 + 0.5 * dot(n, normalize(vec3(uKey.x, 0.0, uKey.z)));
        vec3 c = vec3(0.05, 0.058, 0.074) * (0.55 + 0.9 * side);
        vec3 t = vec3(0.115, 0.125, 0.15) + vec3(0.36, 0.27, 0.18) * exp(-r * r * 3.2);       // the pool of light on the plate
        t = mix(t, uAccent * 0.9, smoothstep(0.035, 0.0, abs(r - 0.93)) * 0.55);              // the rim line
        float ang = atan(vL.z, vL.x);
        t = mix(t, uAccent * 1.1, smoothstep(0.05, 0.0, abs(ang)) * smoothstep(0.74, 0.8, r) * step(r, 0.93));   // the notch
        c = mix(c, t, top);
        gl_FragColor = vec4(c + grain(gl_FragCoord.xy), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  plate.position.y = PLATE / 2;
  plate.frustumCulled = false; plate.renderOrder = 3;
  spin.add(plate);

  let baseY = 0;
  return {
    group, height, plate: PLATE,
    /** Call after moving the group: the sweep works in world heights. */
    place() { group.updateMatrixWorld(true); baseY = group.position.y + PLATE; },
    set(k) { U.uSweep.value = baseY - 0.05 + k * (height + 0.12); },
    turn(a) { spin.rotation.y = a; },
    fade(f) { U.uFade.value = f; group.visible = f > 0.004; },
    camera(v, dpr) { U.uCam.value.copy(v); if (dpr) U.uDpr.value = dpr; },
  };
}
