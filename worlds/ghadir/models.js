// Geometry helpers shared by the two Ghadir stages (the entrance map and chaos -> order).
// Everything ends up as one non-indexed geometry with vertex colours, so each object is a single
// (instanced) draw call with a matte Lambert material.

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeOutBack = (x) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

/** Seeded pseudo-random numbers, so the scene is identical on every visit (and in the poster). */
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The stack model's ten flat materials, repainted in the world's pastels (bottom book -> top book).
const STACK_COLOURS = {
  mat10: '#7BD389', mat23: '#1D5E63',            // green cover, its elastic band
  mat21: '#F7F2E7',                              // page blocks
  mat8: '#FF7A59',                               // coral cover
  mat3: '#5CC8F0', mat5: '#2F93DA', mat4: '#1E7FBF',   // sky-blue cover, spine, ribbon
  mat16: '#2CC6B8', mat17: '#17877D', mat1: '#FFC857', // teal cover on top, its edge, yellow bands
};

/** Merge every mesh under a glTF root into one geometry in the root's space; material colours become vertex colours. */
export function bakeStack(THREE, root) {
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  let count = 0;
  for (const m of meshes) count += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const v = new THREE.Vector3(), c = new THREE.Color();
  let o = 0;
  for (const m of meshes) {
    const g = m.geometry, P = g.attributes.position, I = g.index;
    const hex = STACK_COLOURS[m.material.name];
    if (hex) c.set(hex); else c.copy(m.material.color);
    const n = I ? I.count : P.count;
    for (let i = 0; i < n; i++, o++) {
      v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(m.matrixWorld);
      pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z;
      col[o * 3] = c.r; col[o * 3 + 1] = c.g; col[o * 3 + 2] = c.b;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

/**
 * The parcel model shades itself with a palette texture: every vertex points into one of three cells
 * (cardboard with a top-to-bottom gradient, the grey label lines, the orange sticker). Those few colours
 * are reproduced here as vertex colours, so the texture is never decoded or read back, and the sticker
 * is repainted in the world's teal.
 */
export function bakeParcel(THREE, root) {
  root.updateMatrixWorld(true);
  let mesh = null;
  root.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, I = g.index;
  const n = I ? I.count : P.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld), c = new THREE.Color();
  const light = new THREE.Color('#E6AC7C'), deep = new THREE.Color('#B4734F'), label = new THREE.Color('#EFEADF'), teal = new THREE.Color('#2CC6B8');
  for (let i = 0; i < n; i++) {
    const k = I ? I.getX(i) : i;
    v.fromBufferAttribute(P, k).applyMatrix4(mesh.matrixWorld);
    pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
    v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize();
    nor[i * 3] = v.x; nor[i * 3 + 1] = v.y; nor[i * 3 + 2] = v.z;
    const cu = Math.floor(UV.getX(k) * 8), cvv = Math.floor(UV.getY(k) * 4);
    if (cu === 7 && cvv === 0) c.copy(light).lerp(deep, clamp((UV.getY(k) - 0.025) / 0.18));   // cardboard
    else if (cu === 2 && cvv === 0) c.copy(label);                                              // label lines
    else c.copy(teal);                                                                          // sticker
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // Centre it on its base, so instances rotate about their middle and sit on y = 0.
  out.computeBoundingBox();
  const bb = out.boundingBox;
  out.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  out.computeBoundingBox();
  return out;
}

const quad = (out, a, b, c, d) => { out.push(...a, ...b, ...c, ...a, ...c, ...d); };
function box(out, x0, x1, y0, y1, z0, z1) {
  quad(out, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);     // top
  quad(out, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);     // bottom
  quad(out, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);     // front (+z)
  quad(out, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);     // back
  quad(out, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);     // right
  quad(out, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);     // left
}

/**
 * One closed hardback, lying flat: 1 wide (x), 0.2 thick (y), 1.36 deep (z), centred, spine on -x.
 * Attributes: color + aCover (1 = takes the instance colour, 0 = keeps its own: pages, title band).
 */
export function bookGeometry(THREE) {
  const P = [], C = [], K = [];
  const add = (fn, rgb, cover) => { const s = P.length; fn(P); for (let i = s; i < P.length; i += 3) { C.push(...rgb); K.push(cover); } };
  const W = 0.5, D = 0.68, T = 0.1, cv = 0.022;
  add((o) => box(o, -W, W, T - cv, T, -D, D), [1, 1, 1], 1);                       // front cover
  add((o) => box(o, -W, W, -T, -T + cv, -D, D), [1, 1, 1], 1);                     // back cover
  add((o) => box(o, -W, -W + cv, -T + cv, T - cv, -D, D), [0.86, 0.86, 0.86], 1);  // spine (a shade darker)
  add((o) => box(o, -W + cv, W - 0.03, -T + cv, T - cv, -D + 0.03, D - 0.03), [0.97, 0.95, 0.9], 0);   // page block
  add((o) => quad(o, [-0.24, T + 0.002, -0.18], [0.3, T + 0.002, -0.18], [0.3, T + 0.002, -0.42], [-0.24, T + 0.002, -0.42]), [0.99, 0.97, 0.93], 0);   // title band
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aCover', new THREE.Float32BufferAttribute(K, 1));
  g.computeVertexNormals();
  return g;
}

/** Lambert material for instanced books: pages keep their own colour, covers take the instance colour. */
export function bookMaterial(THREE) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCover;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n\tvColor.xyz = mix( color.xyz, vColor.xyz, aCover );\n#endif');
  };
  return m;
}

/**
 * A small gabled house, 1 wide (x), 0.8 deep (z), 1 tall, standing on y = 0, door on +z.
 * aKind: 0 wall, 1 roof, 2 window / door (lights up).
 */
export function houseGeometry(THREE) {
  const P = [], K = [];
  const add = (fn, kind) => { const s = P.length; fn(P); for (let i = s; i < P.length; i += 3) K.push(kind); };
  const w = 0.5, d = 0.4, h = 0.56, top = 1, e = 0.07;
  add((o) => {
    quad(o, [-w, 0, d], [w, 0, d], [w, h, d], [-w, h, d]);                 // front
    quad(o, [w, 0, -d], [-w, 0, -d], [-w, h, -d], [w, h, -d]);             // back
    quad(o, [w, 0, d], [w, 0, -d], [w, h, -d], [w, h, d]);                 // right
    quad(o, [-w, 0, -d], [-w, 0, d], [-w, h, d], [-w, h, -d]);             // left
    o.push(-w, h, d, w, h, d, 0, top, d);                                    // front gable
    o.push(w, h, -d, -w, h, -d, 0, top, -d);                                 // back gable
  }, 0);
  add((o) => {
    quad(o, [-w - e, h - 0.06, d + e], [0, top + 0.03, d + e], [0, top + 0.03, -d - e], [-w - e, h - 0.06, -d - e]);   // left slope
    quad(o, [0, top + 0.03, d + e], [w + e, h - 0.06, d + e], [w + e, h - 0.06, -d - e], [0, top + 0.03, -d - e]);     // right slope
  }, 1);
  add((o) => {
    const z = d + 0.004, x = w + 0.004;
    quad(o, [-0.12, 0, z], [0.12, 0, z], [0.12, 0.34, z], [-0.12, 0.34, z]);                        // door
    quad(o, [-0.4, 0.2, z], [-0.2, 0.2, z], [-0.2, 0.42, z], [-0.4, 0.42, z]);                     // window, front left
    quad(o, [0.2, 0.2, z], [0.4, 0.2, z], [0.4, 0.42, z], [0.2, 0.42, z]);                         // window, front right
    quad(o, [x, 0.2, 0.14], [x, 0.2, -0.14], [x, 0.42, -0.14], [x, 0.42, 0.14]);                   // window, right side
    quad(o, [-x, 0.2, -0.14], [-x, 0.2, 0.14], [-x, 0.42, 0.14], [-x, 0.42, -0.14]);               // window, left side
  }, 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 1));
  g.computeVertexNormals();
  return g;
}

/** A unit quad in the xy plane (-1..1), for instanced billboards. */
export function quadGeometry(THREE) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
