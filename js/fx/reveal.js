// Masked line reveals for display headings (class "rv"): every word sits in its own clipping box and rises into
// it, one line after another. A heading is revealed when it enters the screen, or, when it lives inside a block
// that already has its own "shown" class (a signboard's copy, a scene's caption), by that class (css/fx.css).
//
// Words are wrapped in place (elements inside the heading stay whole), so the browser still breaks the lines; the
// line of each word is read once after layout and again when the width changes.
//
// Right-to-left pages: a run of Latin words inside the heading ("CG Nation", "Google Play") stays in ONE box. Each
// box is an inline-block, and inline-blocks are laid out in the paragraph's direction, so split into two boxes the
// run would read backwards ("Nation CG").
const LATIN = /^[^\u0590-\u08FF\uFB1D-\uFEFC]*[A-Za-z0-9][^\u0590-\u08FF\uFB1D-\uFEFC]*$/;
export function reveals(root, { reduced, rtl } = {}) {
  const heads = [...root.querySelectorAll('.rv')];
  for (const h of heads) {
    if (h.dataset.rv) continue;
    h.dataset.rv = '1';
    const out = document.createDocumentFragment();
    const word = (node) => { const w = document.createElement('span'); w.className = 'rv__w'; const i = document.createElement('span'); i.append(node); w.append(i); return w; };
    for (const node of [...h.childNodes]) {
      if (node.nodeType === 3) {
        const parts = node.textContent.split(/(\s+)/).filter(Boolean);
        if (rtl) for (let i = 0; i + 2 < parts.length;) { if (LATIN.test(parts[i]) && /^\s+$/.test(parts[i + 1]) && LATIN.test(parts[i + 2])) parts.splice(i, 3, `${parts[i]} ${parts[i + 2]}`); else i++; }
        parts.forEach((part) => { out.append(/^\s+$/.test(part) ? document.createTextNode(' ') : word(document.createTextNode(part))); });
      } else out.append(word(node));
    }
    h.setAttribute('aria-label', h.textContent.trim());
    h.replaceChildren(out);
  }
  const lines = () => {
    for (const h of heads) {
      let top = null, l = -1;
      for (const w of h.children) { const y = w.offsetTop; if (top === null || Math.abs(y - top) > 4) { top = y; l++; } w.style.setProperty('--l', l); }
    }
  };
  lines();
  const ro = new ResizeObserver(lines);
  ro.observe(root);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(lines);
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }, { threshold: 0.2, rootMargin: '0px 0px -8% 0px' });
  for (const h of heads) { if (reduced) h.classList.add('is-in'); else io.observe(h); }
  return () => { io.disconnect(); ro.disconnect(); };
}
