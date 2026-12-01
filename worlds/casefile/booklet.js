// The case file: a real 3D booklet built in code and shared by the entrance, the shift and the theatre.
//   cover (the concept's own wording under a neutral "CASE FILE" wordmark: "YOUR CASE JOURNEY", "FIVE STEPS · ONE FLAT PRICE"),
//   a page block with striated edges, a two-joint spine so the cover can swing open and lie flat,
//   an endpaper with a document pocket, and the round seal the file earns at the last station.
// Local frame: closed booklet centred on the origin, cover facing +Z, spine on -X, 1 unit = its height.

export const BK = (() => { const W = 0.735, H = 1, TC = 0.012, TP = 0.05; return { W, H, TC, TP, T: TP + TC * 2, R: 0.058 }; })();

const FONT_BODY = '"IB Barlow", "Golos Text Variable", system-ui, sans-serif';
const FONT_DISPLAY = '"IB Bricolage", "Golos Text Variable", system-ui, sans-serif';

/** Wait for the faces a canvas is about to draw with (canvas text never triggers a font download by itself). */
export async function fontsReady(specs) {
  if (!document.fonts || !document.fonts.load) return;
  try { await Promise.race([Promise.all(specs.map(([font, text]) => document.fonts.load(font, text || 'A'))), new Promise((r) => setTimeout(r, 2500))]); } catch (err) { /* draw with the fallback face */ }
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Centred text with letter-spacing (em), drawn glyph by glyph so it does not depend on ctx.letterSpacing. */
function tracked(g, text, cx, y, em, size) {
  const sp = em * size;
  let total = -sp;
  const ws = [...text].map((ch) => { const w = g.measureText(ch).width; total += w + sp; return w; });
  let x = cx - total / 2;
  g.textAlign = 'left';
  [...text].forEach((ch, i) => { g.fillText(ch, x, y); x += ws[i] + sp; });
}

let grain = null;
function grainPattern(g) {
  if (!grain) {
    grain = canvas(96, 96);
    const c = grain.getContext('2d'), d = c.createImageData(96, 96);
    let s = 7;
    for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = (s & 255); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    c.putImageData(d, 0, 0);
  }
  return g.createPattern(grain, 'repeat');
}

function pineGradient(g, w, h, flip) {
  // CSS linear-gradient(150deg, #135741, #092A20)
  const a = 150 * Math.PI / 180, dx = Math.sin(a) * (flip ? -1 : 1), dy = -Math.cos(a);
  const len = Math.abs(w * dx) + Math.abs(h * dy);
  const gr = g.createLinearGradient(w / 2 - dx * len / 2, h / 2 - dy * len / 2, w / 2 + dx * len / 2, h / 2 + dy * len / 2);
  gr.addColorStop(0, '#135741'); gr.addColorStop(1, '#092A20');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // a soft bloom where the light falls, and a fine cloth grain
  const bl = g.createRadialGradient(w * (flip ? 0.74 : 0.26), h * 0.16, 0, w * (flip ? 0.74 : 0.26), h * 0.16, w * 0.9);
  bl.addColorStop(0, 'rgba(127,216,180,0.13)'); bl.addColorStop(1, 'rgba(127,216,180,0)');
  g.fillStyle = bl; g.fillRect(0, 0, w, h);
  g.save(); g.globalAlpha = 0.07; g.globalCompositeOperation = 'overlay'; g.fillStyle = grainPattern(g); g.fillRect(0, 0, w, h); g.restore();
}

function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

/** The front cover artwork, in the concept's own layout (150 x 204 design units). `full` = edge-to-edge art for the flat face image. */
export function drawCover(g, w, h, { frame = true } = {}) {
  const k = w / 150;
  pineGradient(g, w, h, false);
  if (frame) {
    // the hinge groove beside the spine and a blind-stamped frame
    g.fillStyle = 'rgba(0,0,0,0.26)'; g.fillRect(8.6 * k, 0, 0.9 * k, h);
    g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(9.5 * k, 0, 0.6 * k, h);
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = Math.max(1, 0.55 * k);
    rr(g, 15 * k, 7 * k, w - 22 * k, h - 14 * k, 6.5 * k); g.stroke();
  }
  const cx = (frame ? 79.5 : 75) * k;
  // A neutral wordmark (the concept's original brand is not shown anywhere on the site).
  const lh = 19 * k;
  const top = 67 * k;
  g.textBaseline = 'middle';
  let size = 17 * k;
  g.font = `800 ${size}px ${FONT_DISPLAY}`; g.fillStyle = '#FFFFFF';
  tracked(g, 'CASE FILE', cx, top + lh / 2, 0.06, size);
  size = 9.3 * k;
  g.font = `600 ${size}px ${FONT_BODY}`; g.fillStyle = 'rgba(255,255,255,0.88)';
  tracked(g, 'YOUR CASE JOURNEY', cx, top + lh + 14.5 * k, 0.16, size);
  g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(cx - 15 * k, top + lh + 25.2 * k, 30 * k, Math.max(1, 0.7 * k));
  size = 7.2 * k;
  g.font = `500 ${size}px ${FONT_BODY}`; g.fillStyle = 'rgba(255,255,255,0.62)';
  tracked(g, 'FIVE STEPS · ONE FLAT PRICE', cx, top + lh + 36 * k, 0.09, size);
}

function drawBack(g, w, h) {
  const k = w / 150;
  pineGradient(g, w, h, true);
  g.fillStyle = 'rgba(0,0,0,0.26)'; g.fillRect(w - 9.5 * k, 0, 0.9 * k, h);
  g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(w - 10.1 * k, 0, 0.6 * k, h);
}

function drawEndpaper(g, w, h) {
  g.fillStyle = '#E3EEE8'; g.fillRect(0, 0, w, h);
  // the document pocket
  g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.36); g.lineTo(w, h); g.lineTo(0, h); g.closePath();
  const gr = g.createLinearGradient(0, h * 0.36, 0, h);
  gr.addColorStop(0, '#D3E4DA'); gr.addColorStop(1, '#C6DACF');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(14,59,46,0.16)'; g.lineWidth = Math.max(1, w / 260);
  g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.36); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.beginPath(); g.moveTo(0, h * 0.5 + w / 120); g.lineTo(w, h * 0.36 + w / 120); g.stroke();
  g.save(); g.globalAlpha = 0.05; g.globalCompositeOperation = 'multiply'; g.fillStyle = grainPattern(g); g.fillRect(0, 0, w, h); g.restore();
}

function drawPage(g, w, h) {
  const k = w / 150;
  g.fillStyle = '#FBFBF8'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#DFECE5';
  [1, 0.82, 0.62, 0.9, 0.45, 0.74].forEach((f, i) => { rr(g, 19 * k, (24 + i * 15) * k, (w - 38 * k) * f, 6.4 * k, 3.2 * k); g.fill(); });
  g.strokeStyle = '#177A52'; g.lineWidth = 3 * k; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(w - 36 * k, h - 26 * k); g.lineTo(w - 29 * k, h - 19 * k); g.lineTo(w - 17 * k, h - 35 * k); g.stroke();
}

function drawEdges(g, w, h) {
  g.fillStyle = '#EEEEE6'; g.fillRect(0, 0, w, h);
  let s = 11;
  for (let y = 0; y < h; y++) {
    s = (s * 16807) % 2147483647;
    const v = s % 100;
    if (y % 3 === 0 || v < 18) { g.fillStyle = v < 40 ? 'rgba(120,128,112,0.34)' : 'rgba(150,156,140,0.22)'; g.fillRect(0, y, w, 1); }
  }
}

function drawSeal(g, s) {
  const c = s / 2, FERN = '#177A52';
  g.clearRect(0, 0, s, s);
  g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(c, c, c - 1, 0, 7); g.fill();
  g.strokeStyle = FERN; g.lineWidth = s * 0.034; g.beginPath(); g.arc(c, c, c - s * 0.022, 0, 7); g.stroke();
  g.strokeStyle = 'rgba(23,122,82,0.5)'; g.lineWidth = s * 0.014; g.beginPath(); g.arc(c, c, c - s * 0.082, 0, 7); g.stroke();
  g.fillStyle = FERN; g.textBaseline = 'middle';
  let size = s * 0.122;
  g.font = `800 ${size}px ${FONT_DISPLAY}`; tracked(g, 'CASE FILE', c, c - s * 0.06, 0.03, size);
  size = s * 0.094;
  g.font = `700 ${size}px ${FONT_DISPLAY}`; tracked(g, 'USCIS-READY', c - s * 0.055, c + s * 0.105, 0.04, size);
  g.strokeStyle = FERN; g.lineWidth = s * 0.02; g.lineCap = 'round'; g.lineJoin = 'round';
  const x = c + s * 0.275, y = c + s * 0.105;
  g.beginPath(); g.moveTo(x - s * 0.035, y); g.lineTo(x - s * 0.008, y + s * 0.03); g.lineTo(x + s * 0.04, y - s * 0.04); g.stroke();
}

/** A soft drop shadow for a rounded rectangle, as a texture (drawn with the canvas' own shadow blur). */
export function shadowCanvas(size = 128, inset = 0.26, radius = 0.08, blur = 0.14, alpha = 1) {
  const c = canvas(size, size), g = c.getContext('2d');
  g.shadowColor = `rgba(0,0,0,${alpha})`; g.shadowBlur = size * blur; g.shadowOffsetX = size * 2;
  g.fillStyle = '#000';
  rr(g, size * inset - size * 2, size * inset, size * (1 - inset * 2), size * (1 - inset * 2), size * radius); g.fill();
  return c;
}

/** Rounded rectangle outline (spine side gets a tighter radius). */
export function bookShape(THREE, w, h, r, rs = r * 0.3) {
  const s = new THREE.Shape(), x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2;
  s.moveTo(x0 + rs, y0);
  s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + rs, y1); s.absarc(x0 + rs, y1 - rs, rs, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + rs); s.absarc(x0 + rs, y0 + rs, rs, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** A flat rounded sheet with 0..1 UVs (papers, decals). */
export function sheetGeometry(THREE, w, h, r, seg = 4) {
  const geo = new THREE.ShapeGeometry(bookShape(THREE, w, h, r, r), seg);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return geo;
}

/**
 * Textures for the booklet. Call once per stage (they are small); `hi` picks the desktop resolution.
 * Returns { cover, back, endpaper, page, edges, seal } as THREE.CanvasTexture.
 */
export async function bookletTextures(THREE, { hi = true, seal = false, anisotropy = 4 } = {}) {
  await fontsReady([[`600 24px ${FONT_BODY}`], [`500 24px ${FONT_BODY}`], [`800 24px ${FONT_DISPLAY}`, 'CASE FILE']]);
  const cw = hi ? 1024 : 736, ch = Math.round(cw * 204 / 150);
  const tex = (c, srgb = true) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  };
  const make = (w, h, draw) => { const c = canvas(w, h); draw(c.getContext('2d'), w, h); return c; };
  const out = {
    cover: tex(make(cw, ch, drawCover)),
    back: tex(make(cw / 4, ch / 4, drawBack)),
    endpaper: tex(make(cw / 2, ch / 2, drawEndpaper)),
    page: tex(make(cw / 2, ch / 2, drawPage)),
    edges: tex(make(4, 64, drawEdges)),
  };
  out.edges.wrapS = out.edges.wrapT = THREE.RepeatWrapping;
  if (seal) out.seal = tex(make(256, 256, (g) => drawSeal(g, 256)));
  return out;
}

/**
 * Build the booklet. opts: { env (envMapIntensity), rough (cover roughness) }.
 * Returns { root, setOpen(theta 0..PI), setPages(k 0..1), setSeal(k 0..1), cover (group), pageTopZ() }.
 */
export function createBooklet(THREE, tex, opts = {}) {
  const { W, H, TC, TP, R } = BK;
  const root = new THREE.Group();
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, envMapIntensity: opts.env != null ? opts.env : 1, ...o });
  const fit = (t, w, h) => { t.repeat.set(1 / w, 1 / h); t.offset.set(0.5, 0.5); return t; };

  const BEV = 0.004;
  const slab = () => {
    const g = new THREE.ExtrudeGeometry(bookShape(THREE, W, H, R), { depth: TC - BEV * 2, bevelEnabled: true, bevelThickness: BEV, bevelSize: BEV, bevelOffset: -BEV, bevelSegments: 2, curveSegments: 7 });
    g.translate(0, 0, BEV);
    return g;
  };
  const edgeMat = std({ color: 0x0f4a38, roughness: 0.5 });
  const coverMat = std({ map: fit(tex.cover, W, H), roughness: opts.rough != null ? opts.rough : 0.56 });
  const backMat = std({ map: fit(tex.back, W, H), roughness: opts.rough != null ? opts.rough : 0.6 });

  // back cover: z 0..TC, sitting at the bottom of the stack
  const back = new THREE.Mesh(slab(), [backMat, edgeMat]);
  back.position.z = -BK.T / 2;
  root.add(back);

  // page block: flush at the spine, a little inside the covers on the other three sides
  const pw = W - 0.03, ph = H - 0.044;
  const pagesGeo = new THREE.ExtrudeGeometry(bookShape(THREE, pw, ph, R - 0.016, 0.006), { depth: TP, bevelEnabled: false, curveSegments: 6 });
  const edges = tex.edges; edges.repeat.set(1, 26);
  const pages = new THREE.Mesh(pagesGeo, [std({ map: fit(tex.page, pw, ph), roughness: 0.92, envMapIntensity: 0.35 }), std({ map: edges, roughness: 0.95, envMapIntensity: 0.3 })]);
  pages.position.set(-0.009, 0, -BK.T / 2 + TC);
  root.add(pages);

  // spine: a strip between two hinges, so the cover can open flat like a real file
  const hingeA = new THREE.Group();
  hingeA.position.set(-W / 2, 0, -BK.T / 2 + TC);
  root.add(hingeA);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(TC, H - 0.018, TP), edgeMat);
  strip.geometry.translate(-TC / 2, 0, TP / 2);
  hingeA.add(strip);
  const hingeB = new THREE.Group();
  hingeB.position.set(0, 0, TP);
  hingeA.add(hingeB);

  const coverGeo = slab(); coverGeo.translate(W / 2, 0, 0);
  const cover = new THREE.Mesh(coverGeo, [coverMat, edgeMat]);
  hingeB.add(cover);
  const endGeo = sheetGeometry(THREE, W - 0.022, H - 0.022, R - 0.008, 6);
  endGeo.rotateY(Math.PI); endGeo.translate(W / 2, 0, -0.0006);
  const endpaper = new THREE.Mesh(endGeo, std({ map: tex.endpaper, roughness: 0.9, envMapIntensity: 0.35 }));
  hingeB.add(endpaper);

  let seal = null;
  if (tex.seal) {
    const r = W * 0.213;
    const g = new THREE.CircleGeometry(r, 48);
    seal = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex.seal, roughness: 0.7, metalness: 0, envMapIntensity: 0.4, transparent: true, opacity: 0, depthWrite: false }));
    seal.position.set(W / 2 + W * 0.407, H * 0.4216, TC + 0.004);
    seal.visible = false; seal.renderOrder = 5;
    hingeB.add(seal);
  }

  let pagesK = 1;
  const api = {
    root, cover: hingeB, pages, back,
    /** Cover angle: 0 = shut, Math.PI = lying flat beside the back cover. */
    setOpen(theta) { hingeA.rotation.y = -theta / 2; hingeB.rotation.y = -theta / 2; },
    /** How full the page block is (0.1 = an almost empty file). */
    setPages(k) { pagesK = Math.max(0.04, k); pages.scale.z = pagesK; strip.scale.z = pagesK; hingeB.position.z = TP * pagesK; },
    /** Local z of the top page. */
    pageTopZ() { return -BK.T / 2 + TC + TP * pagesK; },
    /** The seal lands: k 0..1 (scale overshoots from 1.6, turns from +16 deg to -9 deg, fades in). */
    setSeal(k) {
      if (!seal) return;
      seal.visible = k > 0.001;
      const e = 1 - Math.pow(1 - k, 3);
      seal.material.opacity = Math.min(1, k * 2.2);
      seal.scale.setScalar(1.6 - 0.6 * e);
      seal.rotation.z = (16 - 25 * e) * Math.PI / 180;
    },
  };
  api.setOpen(0);
  return api;
}
