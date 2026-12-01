// Small helpers shared by the two Pfandbox stages (entrance diorama, chaos -> order).

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const damp = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));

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

/** Matte toy material: everything in these scenes is Lambert (cheap, no reflections). */
export const lambert = (THREE, opts = {}) => new THREE.MeshLambertMaterial(opts);

/**
 * Merge every mesh under a glTF root into one non-indexed geometry in the root's space, with the
 * material colours baked into a vertex-colour attribute (one draw call per model, instancing-friendly).
 * opts.colors: { materialName: '#hex' } overrides. Keeps uv when every mesh has one (palette textures).
 */
export function bake(THREE, root, opts = {}) {
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  let count = 0;
  for (const m of meshes) count += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const withUV = meshes.every((m) => m.geometry.attributes.uv);
  const uv = withUV ? new Float32Array(count * 2) : null;
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), c = new THREE.Color();
  let o = 0;
  for (const m of meshes) {
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index;
    nm.getNormalMatrix(m.matrixWorld);
    const name = m.material.name;
    if (opts.colors && opts.colors[name]) c.set(opts.colors[name]); else c.copy(m.material.color);
    const cnt = I ? I.count : P.count;
    for (let i = 0; i < cnt; i++, o++) {
      const k = I ? I.getX(i) : i;
      v.fromBufferAttribute(P, k).applyMatrix4(m.matrixWorld);
      pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z;
      if (N) { n.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); nor[o * 3] = n.x; nor[o * 3 + 1] = n.y; nor[o * 3 + 2] = n.z; }
      col[o * 3] = c.r; col[o * 3 + 1] = c.g; col[o * 3 + 2] = c.b;
      if (uv) { uv[o * 2] = U.getX(k); uv[o * 2 + 1] = U.getY(k); }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (opts.flat || meshes.some((m) => !m.geometry.attributes.normal)) out.computeVertexNormals();
  return out;
}

/** Merge already-placed geometries, each with one flat colour: [[geometry, '#hex'], ...]. Faceted normals. */
export function bakeAt(THREE, parts) {
  const list = parts.map(([g, hex]) => [g.index ? g.toNonIndexed() : g, new THREE.Color(hex)]);
  let count = 0;
  for (const [g] of list) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  let o = 0;
  for (const [g, c] of list) {
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++, o++) {
      pos[o * 3] = P.getX(i); pos[o * 3 + 1] = P.getY(i); pos[o * 3 + 2] = P.getZ(i);
      col[o * 3] = c.r; col[o * 3 + 1] = c.g; col[o * 3 + 2] = c.b;
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

/** Radial falloff texture for fake contact shadows. rgb = 'r,g,b' (0-255), alpha = opacity at the centre. */
export function blobTexture(THREE, rgb = '0,0,0', alpha = 0.4, size = 96) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, `rgba(${rgb},${alpha})`);
  grad.addColorStop(0.45, `rgba(${rgb},${alpha * 0.62})`);
  grad.addColorStop(0.8, `rgba(${rgb},${alpha * 0.14})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
