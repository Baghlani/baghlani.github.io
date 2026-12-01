// Problem -> solution for the case-file concept: the kitchen table.
// Eight loose papers lie scattered on a pine table. As the visitor scrolls, the open case file glides
// in, the papers lift, square up and land on its page side, the cover swings shut over them, and the
// closed file rises to face the viewer: one structured case file.
// All of it is real 3D on the shared renderer (transparent canvas over the section's own pine); the
// papers are drawn in code in the visitor's language. Shadows are soft quads, not shadow maps.
import { BK, bookletTextures, createBooklet, sheetGeometry, shadowCanvas, fontsReady } from './booklet.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const mix = (a, b, t) => a + (b - a) * t;
const nextFrame = () => new Promise((r) => requestAnimationFrame(r));

const PW = BK.W - 0.03, PH = BK.H - 0.044;     // a loose sheet is exactly one page of the file
const INK = '#0C2019', MINT = '#D6E7DD', LINE = '#C2D7CC', FERN = '#177A52', SOFT = '#A6C9B7';

// ---- The eight papers, drawn in code (256 x 348 design units each) -----------------------------------
const bar = (g, x, y, w, h = 8, c = MINT) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); };
const box = (g, x, y, w, h, r, c = LINE, lw = 2) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); };
const tick = (g, x, y, s, c = FERN, lw = 2.6) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y + s * 0.5); g.lineTo(x + s * 0.36, y + s * 0.84); g.lineTo(x + s, y + s * 0.12); g.stroke(); };
const BODY = [
  // 1 application form: labelled fields and a tick box
  (g, y) => { for (let i = 0; i < 3; i++) { bar(g, 22, y + i * 50, 64 + i * 14, 7, SOFT); box(g, 22, y + 12 + i * 50, 212, 26, 6); bar(g, 32, y + 21 + i * 50, 120 - i * 30, 8); } box(g, 22, y + 158, 16, 16, 4, INK, 2); tick(g, 25, y + 161, 10, INK, 2.2); bar(g, 48, y + 162, 132, 8); },
  // 2 evidence checklist: ticked and open rows
  (g, y) => { for (let i = 0; i < 6; i++) { box(g, 22, y + i * 32, 18, 18, 5, i < 3 ? FERN : SOFT, 2); if (i < 3) tick(g, 26, y + 4 + i * 32, 10); bar(g, 52, y + 5 + i * 32, [150, 118, 164, 96, 140, 110][i], 8, i < 3 ? MINT : '#EEF4F0'); } },
  // 3 certificate and its translation: a seal, then two columns
  (g, y) => { g.strokeStyle = FERN; g.lineWidth = 2.4; g.beginPath(); g.arc(128, y + 30, 24, 0, 7); g.stroke(); g.lineWidth = 1.4; g.beginPath(); g.arc(128, y + 30, 17, 0, 7); g.stroke(); tick(g, 119, y + 22, 18); bar(g, 78, y + 68, 100, 7, SOFT); g.fillStyle = LINE; g.fillRect(127, y + 92, 2, 108); for (let i = 0; i < 5; i++) { bar(g, 22, y + 94 + i * 22, [88, 70, 92, 60, 80][i], 8); bar(g, 142, y + 94 + i * 22, [84, 92, 66, 88, 54][i], 8, '#DDEBE3'); } },
  // 4 financial documents: a small chart and rows of figures
  (g, y) => { const h = [34, 52, 44, 70, 60, 84]; h.forEach((v, i) => { g.fillStyle = i === 5 ? FERN : i > 2 ? '#9CCBB5' : MINT; g.beginPath(); g.roundRect(26 + i * 34, y + 88 - v, 22, v, 4); g.fill(); }); g.fillStyle = LINE; g.fillRect(22, y + 92, 212, 2); for (let i = 0; i < 4; i++) { bar(g, 22, y + 110 + i * 24, 110 - i * 12, 8); bar(g, 186, y + 110 + i * 24, 48, 8, i === 3 ? SOFT : MINT); } },
  // 5 passport photos: two portraits side by side
  (g, y) => { for (let i = 0; i < 2; i++) { const x = 22 + i * 110; g.fillStyle = MINT; g.beginPath(); g.roundRect(x, y, 98, 120, 7); g.fill(); g.save(); g.beginPath(); g.roundRect(x, y, 98, 120, 7); g.clip(); g.fillStyle = SOFT; g.beginPath(); g.arc(x + 49, y + 46, 20, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + 49, y + 122, 40, 46, 0, 0, 7); g.fill(); g.restore(); } bar(g, 22, y + 140, 150, 8); bar(g, 22, y + 160, 104, 8); },
  // 6 employment letter: letterhead, paragraphs, a signature
  (g, y) => { g.fillStyle = '#9CCBB5'; g.beginPath(); g.roundRect(22, y, 24, 24, 6); g.fill(); bar(g, 56, y + 2, 84, 8, SOFT); bar(g, 56, y + 15, 56, 7); [212, 196, 212, 150, 0, 204, 176].forEach((w, i) => { if (w) bar(g, 22, y + 46 + i * 20, w, 8); }); g.strokeStyle = INK; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(26, y + 204); g.bezierCurveTo(44, y + 172, 54, y + 222, 72, y + 196); g.bezierCurveTo(84, y + 180, 92, y + 212, 118, y + 194); g.stroke(); },
  // 7 previous visas: stamps at odd angles
  (g, y) => { g.save(); g.translate(86, y + 50); g.rotate(-0.14); box(g, -64, -36, 128, 72, 8, FERN, 2.4); bar(g, -50, -22, 62, 8, '#9CCBB5'); bar(g, -50, -4, 96, 8); bar(g, -50, 14, 74, 8); g.restore(); g.save(); g.translate(176, y + 132); g.rotate(0.2); g.strokeStyle = '#B98A4E'; g.lineWidth = 2.4; g.beginPath(); g.arc(0, 0, 38, 0, 7); g.stroke(); g.lineWidth = 1.3; g.beginPath(); g.arc(0, 0, 29, 0, 7); g.stroke(); bar(g, -20, -10, 40, 7, '#E7D3B4'); bar(g, -14, 5, 28, 7, '#E7D3B4'); g.restore(); bar(g, 22, y + 118, 78, 8); bar(g, 22, y + 138, 56, 8); },
  // 8 biographic information: a portrait and the fields beside it
  (g, y) => { g.fillStyle = MINT; g.beginPath(); g.roundRect(22, y, 78, 96, 7); g.fill(); g.save(); g.beginPath(); g.roundRect(22, y, 78, 96, 7); g.clip(); g.fillStyle = SOFT; g.beginPath(); g.arc(61, y + 38, 17, 0, 7); g.fill(); g.beginPath(); g.ellipse(61, y + 100, 34, 38, 0, 0, 7); g.fill(); g.restore(); [0, 26, 52, 78].forEach((d, i) => { bar(g, 114, y + 4 + d, 40, 6, SOFT); bar(g, 114, y + 14 + d, [120, 96, 110, 70][i], 8); }); for (let i = 0; i < 3; i++) { bar(g, 22, y + 118 + i * 24, 96, 8); bar(g, 132, y + 118 + i * 24, 102 - i * 20, 8); } },
];

function wrapLines(g, text, max) {
  const words = text.split(/\s+/), lines = [];
  let cur = '';
  for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (cur && g.measureText(t).width > max) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}

/** One atlas (4 x 2) with the eight papers. Returns a canvas. */
function drawAtlas(labels, lang, k) {
  const cw = Math.round(256 * k), ch = Math.round(348 * k);
  const c = document.createElement('canvas'); c.width = cw * 4; c.height = ch * 2;
  const g = c.getContext('2d');
  const family = lang === 'fa' ? '"Peyda", sans-serif' : '"IB Barlow", "IB Onest", "Golos Text Variable", sans-serif';
  const rtl = lang === 'fa';
  labels.forEach((label, i) => {
    g.save();
    g.translate((i % 4) * cw, Math.floor(i / 4) * ch); g.scale(k, k);
    g.fillStyle = i % 3 === 1 ? '#FCFDFB' : '#FFFFFF'; g.fillRect(0, 0, 256, 348);
    g.strokeStyle = '#DCE7E1'; g.lineWidth = 2; g.beginPath(); g.roundRect(1, 1, 254, 346, 11); g.stroke();
    // the largest size at which the label sits in two lines and no word is wider than the sheet
    let size = 0, lines = [];
    for (size of rtl ? [30, 27, 24, 21] : [32, 29, 26, 23, 20]) {
      g.font = `${rtl ? 700 : 600} ${size}px ${family}`;
      lines = wrapLines(g, label, 210);
      if (lines.length <= 2 && lines.every((ln) => g.measureText(ln).width <= 212)) break;
    }
    g.fillStyle = INK; g.textBaseline = 'alphabetic'; g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = rtl ? 'right' : 'left';
    const lh = size * (rtl ? 1.42 : 1.12);
    lines.forEach((ln, j) => g.fillText(ln, rtl ? 234 : 22, 46 + j * lh));
    const y = 46 + (lines.length - 1) * lh + 24;
    if (rtl) { g.translate(256, 0); g.scale(-1, 1); }                 // the printed body mirrors with the script
    BODY[i](g, y);
    g.restore();
  });
  return c;
}

// Where each paper lies before order arrives: [x, z, turn in degrees] on the table (file heights), per frame shape.
// Papers later in the list lie on top. The last one ends up as the top page of the file.
const CHAOS = {
  portrait: [[-0.60, -1.34, -14], [0.62, -1.20, 11], [-0.98, -0.34, 19], [1.0, -0.26, -9], [-0.06, -0.62, 6], [0.36, 0.60, -17], [-0.74, 0.78, 5], [0.92, 1.32, -4]],
  landscape: [[-1.95, -0.86, -14], [1.62, -0.98, 11], [-1.08, 0.2, 19], [2.36, 0.06, -9], [-0.34, -0.98, 6], [1.06, 0.72, -17], [-2.66, -0.1, 5], [0.42, -0.22, -4]],
};
// Camera and staging per frame shape. `at` = where the table's centre and the finished file sit on screen.
const VIEW = {
  portrait: { fov: 36, dist: 8.0, pitch: 63, oy: -0.105, ox: 0, book: [0.36, -0.2], hero: [0.5, 0.335, 3.75] },
  landscape: { fov: 30, dist: 6.3, pitch: 54, oy: -0.075, ox: 0.1, book: [0.5, -0.12], hero: [0.62, 0.43, 3.45] },
};

export async function shiftStage(ctx, shared = {}) {
  const { THREE } = ctx;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const rtl = !!shared.rtl;
  const labels = shared.labels || [];

  const [tex, env] = await Promise.all([bookletTextures(THREE, { hi: !ctx.isMobile }), ctx.env()]);
  await fontsReady(shared.lang === 'fa' ? [['700 28px "Peyda"', labels.join(' ')]] : [['600 28px "IB Barlow"'], ['600 28px "IB Onest"', labels.join(' ')]]);
  scene.environment = env;
  scene.environmentIntensity = 0.3;
  await nextFrame();

  scene.add(new THREE.HemisphereLight(0xf3faf6, 0x0c3327, 1.9));
  // The key light comes low from the side: the finished file faces the viewer and must not catch it as a flat sheen.
  const key = new THREE.DirectionalLight(0xfff5e6, 1.5);
  key.position.set(-5.2, 2.9, 2.2);
  scene.add(key);

  // ---- Papers --------------------------------------------------------------------------------------
  const atlas = new THREE.CanvasTexture(drawAtlas(labels, shared.lang, ctx.isMobile ? 1.5 : 2));
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 8;
  await nextFrame();
  const paperMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.92, metalness: 0, envMapIntensity: 0.3, emissive: 0xffffff, emissiveMap: atlas, emissiveIntensity: 0.16 });
  const shadowTex = new THREE.CanvasTexture(shadowCanvas(128, 0.2, 0.05, 0.1));
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  const mkShadow = (order) => {
    const m = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, color: 0x02110c, transparent: true, depthWrite: false, opacity: 0.4 }));
    m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2; m.renderOrder = order;
    scene.add(m);
    return m;
  };
  const papers = labels.map((_, i) => {
    const geo = sheetGeometry(THREE, PW, PH, 0.03, 4);
    const uv = geo.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, ((i % 4) + uv.getX(j)) / 4, 1 - (Math.floor(i / 4) + (1 - uv.getY(j))) / 2);
    const mesh = new THREE.Mesh(geo, paperMat);
    mesh.rotation.order = 'YXZ';
    scene.add(mesh);
    return { mesh, shadow: mkShadow(1), i };
  });

  // ---- The case file ---------------------------------------------------------------------------------
  const book = createBooklet(THREE, tex, { env: 1, rough: 0.74 });
  const rig = new THREE.Group();
  rig.add(book.root); scene.add(rig);
  const bookShadow = mkShadow(0);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(127,216,180,0.5)'); gr.addColorStop(0.45, 'rgba(127,216,180,0.16)'); gr.addColorStop(1, 'rgba(127,216,180,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })(),
    transparent: true, depthWrite: false, opacity: 0,          // depth-tested: it glows behind the file, never over its cover
  }));
  glow.renderOrder = -1;
  scene.add(glow);

  // ---- Staging ---------------------------------------------------------------------------------------
  let w = 1, h = 1, portrait = true, progress = 0, time = 0, view = VIEW.portrait, chaos = CHAOS.portrait;
  const side = () => (rtl && !portrait ? -1 : 1);
  const tablePos = v3(), heroPos = v3(), startPos = v3(), tmp = v3(), dir = v3(), fwd = v3();
  const qTable = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const qHero = new THREE.Quaternion(), qStart = new THREE.Quaternion(), qe = new THREE.Quaternion(), eul = new THREE.Euler();
  const ptr = { x: 0, y: 0 };

  function stage() {
    view = portrait ? VIEW.portrait : VIEW.landscape;
    chaos = portrait ? CHAOS.portrait : CHAOS.landscape;
    const s = side();
    camera.fov = view.fov; camera.aspect = w / h;
    const pitch = view.pitch * Math.PI / 180;
    camera.position.set(0, Math.sin(pitch) * view.dist, Math.cos(pitch) * view.dist);
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(w, h, -view.ox * s * w, -view.oy * h, w, h);       // also updates the projection
    camera.updateMatrixWorld();
    // where the open file lies on the table: the page side right of centre, the cover to its left
    tablePos.set(view.book[0] * s, BK.T / 2 + 0.03, view.book[1]);          // it comes to rest on top of the scattered papers
    // the finished file: upright in front of the camera, at its place in the frame
    const [hx, hy, hd] = view.hero;
    tmp.set((s < 0 ? 1 - hx : hx) * 2 - 1, 1 - hy * 2, 0.5).unproject(camera);
    dir.copy(tmp).sub(camera.position).normalize();
    camera.getWorldDirection(fwd);
    heroPos.copy(camera.position).addScaledVector(dir, hd / dir.dot(fwd));
    qHero.copy(camera.quaternion).multiply(qe.setFromEuler(eul.set(-0.1, -0.3 * s, 0.105 * s, 'YXZ')));
    // it arrives from above the far edge of the table
    startPos.set((view.book[0] + 0.5) * s, 3.4, view.book[1] - 6.2);
    qStart.setFromEuler(eul.set(-0.5, 0.5, -0.35, 'YXZ'));
  }

  const q = new THREE.Quaternion();
  function frame() {
    const p = progress, s = side();
    const tt = ctx.reduced ? 0 : time;

    // 1. the open file glides in and lands on the table
    const arrive = easeOut(smooth(0.03, 0.30, p));
    const open = Math.PI * smooth(0.10, 0.29, p) * (1 - easeInOut(smooth(0.52, 0.665, p)));
    // 3. shut, it rises off the table and turns to face the viewer
    const rise = easeInOut(smooth(0.645, 0.9, p));
    const landed = [];
    let fill = 0;
    for (let i = 0; i < papers.length; i++) { const t0 = 0.14 + i * 0.03; landed[i] = smooth(t0, t0 + 0.19, p); fill += smooth(t0 + 0.13, t0 + 0.19, p); }
    book.setPages(0.14 + 0.86 * (fill / papers.length));
    book.setOpen(open);

    if (rise > 0) { rig.position.lerpVectors(tablePos, heroPos, rise); rig.position.y += Math.sin(rise * Math.PI) * 0.25; q.copy(qTable).slerp(qHero, rise); }
    else { rig.position.lerpVectors(startPos, tablePos, arrive); q.copy(qStart).slerp(qTable, easeOut(smooth(0.03, 0.26, p))); }
    if (rise >= 1) {
      rig.position.y += Math.sin(tt * 0.9) * 0.012;
      q.multiply(qe.setFromEuler(eul.set(ptr.y * 0.14 + Math.sin(tt * 0.7) * 0.012, ptr.x * 0.22, Math.sin(tt * 0.55) * 0.01, 'YXZ')));
    }
    rig.quaternion.copy(q);
    rig.visible = p > 0.03;
    const bx = tablePos.x;       // (right-to-left wide frames mirror the table; the file itself is never mirrored)

    // its shadow on the table: tight while it lies there, wide and faint while it is in the air
    const lift = Math.max(0, rig.position.y - tablePos.y);
    const wide = 1 + (open / Math.PI) * 1.02;
    bookShadow.position.set(rig.position.x - (open / Math.PI) * BK.W * 0.5 + lift * 0.12, 0.0245, rig.position.z + 0.04 + lift * 0.1);
    bookShadow.scale.set((BK.W * 1.36 + lift * 0.5) * wide, BK.H * 1.3 + lift * 0.6, 1);
    bookShadow.material.opacity = 0.42 * (1 - smooth(0.2, 2.2, lift)) * smooth(0.03, 0.12, p);
    bookShadow.visible = bookShadow.material.opacity > 0.01;

    // 2. the papers lift, square up and land on the page side
    const topZ = book.pageTopZ();
    const fx = tablePos.x - (BK.W / 2 + 0.03), fz = tablePos.z;          // centre of the open file's footprint
    for (const pp of papers) {
      const i = pp.i, c = chaos[i], k = easeInOut(landed[i]);
      const drift = ctx.reduced ? 0 : 0.012 * (1 - k);
      const cx = c[0] * s + Math.sin(tt * 0.4 + i * 1.7) * drift, cz = c[1] + Math.cos(tt * 0.33 + i * 2.3) * drift;
      const restY = 0.004 + i * 0.0026;
      const tx = tablePos.x - 0.009, tz = tablePos.z, ty = tablePos.y + topZ + 0.0012 + i * 0.0014;
      // A paper the file landed on first slides out from under it; then every paper arcs up and over onto the
      // page side (a cubic curve: out along the table, then down onto the stack from above).
      const penX = BK.W + 0.4 - Math.abs(c[0] * s - fx), penZ = 0.98 - Math.abs(c[1] - fz);
      let ox = 0, oz = 0;
      if (penX > 0 && penZ > 0) { if (penX < penZ) ox = (c[0] * s < fx ? -1 : 1) * penX * 2.4; else oz = (c[1] < fz ? -1 : 1) * penZ * 2.4; }
      const up = 0.8 + i * 0.06;
      const b0 = (1 - k) * (1 - k) * (1 - k), b1 = 3 * (1 - k) * (1 - k) * k, b2 = 3 * (1 - k) * k * k, b3 = k * k * k;
      const base = restY + (ty - restY) * k;
      const m = pp.mesh;
      m.position.set((b0 + b1) * cx + b1 * ox + (b2 + b3) * tx, (b0 + b1) * restY + b2 * (ty + up) + b3 * ty, (b0 + b1) * cz + b1 * oz + (b2 + b3) * tz);
      const air = Math.max(0, m.position.y - base);
      // it tilts only as far as it has lifted, so no edge ever dips under its own shadow
      const swing = Math.sin(landed[i] * Math.PI) * Math.min(1, air / 0.14);
      m.rotation.y = mix(c[2] * s, i % 2 ? 1.2 : -1.2, k) * Math.PI / 180;
      m.rotation.x = -Math.PI / 2 + swing * 0.26;
      m.rotation.z = swing * (i % 2 ? 0.12 : -0.12);
      m.visible = open > 0.5 || p < 0.5;
      const sh = pp.shadow;
      sh.position.set(m.position.x + 0.03 + air * 0.16, base - 0.0009, m.position.z + 0.035 + air * 0.12);
      sh.rotation.y = m.rotation.y;
      sh.scale.set(PW * (1.32 + air * 0.9), PH * (1.26 + air * 0.8), 1);
      sh.material.opacity = Math.max(0, 0.44 - air * 0.5) * (1 - k * 0.45);
      sh.visible = m.visible && sh.material.opacity > 0.01;
    }

    glow.position.copy(heroPos).addScaledVector(fwd, 0.6);
    glow.scale.setScalar(3.4);
    glow.material.opacity = rise * 0.9;
    glow.visible = rise > 0.01;
  }

  return {
    scene, camera,
    resize(nw, nh) { w = nw; h = nh; portrait = nh > nw * 1.05; stage(); },
    setProgress(p) { progress = p; },
    update(dt) {
      if (!ctx.reduced) {
        time += dt;
        const k = 1 - Math.exp(-4 * dt);
        ptr.x += ((ctx.pointer.inside ? ctx.pointer.x : 0) - ptr.x) * k;
        ptr.y += ((ctx.pointer.inside ? ctx.pointer.y : 0) - ptr.y) * k;
      }
      frame();
      return true;
    },
    dispose() { atlas.dispose(); shadowTex.dispose(); glow.material.map.dispose(); for (const k in tex) tex[k].dispose(); },
  };
}

/** The DOM half: a pool of light on the table, and the "in order" pill that lands under the finished file. */
export function shiftDom(el, api) {
  el.classList.add('ib-table');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', api.t('shift.alt'));
  const pool = api.el('<i class="ib-table__pool" aria-hidden="true"></i>');
  const pill = api.el(`<p class="ib-table__pill" aria-hidden="true"><svg viewBox="0 0 14 14" width="14" height="14"><path d="m2.5 7.5 3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${api.t('shift.pill')}</span></p>`);
  el.append(pool, pill);
  return {
    setProgress(p) {
      const k = smooth(0.86, 0.96, p);
      pill.style.opacity = k.toFixed(3);
      pill.style.transform = `translate3d(${api.rtl ? 50 : -50}%, ${((1 - k) * 14).toFixed(1)}px, 0) scale(${(1.12 - 0.12 * k).toFixed(3)})`;
      pool.style.opacity = (1 - smooth(0.6, 0.9, p) * 0.55).toFixed(3);
    },
  };
}
