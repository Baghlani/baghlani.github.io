// The signpost cards ("More work"). Each poster is uncovered from its bottom edge upward (a clip-path) while the
// picture settles from a slight enlargement, once, when the card first comes into view; cards that arrive together
// follow each other by column (60 ms apart). Under a pointer or keyboard focus a card shows a second real frame of
// the same project when it has one (ALT below), otherwise the picture eases in a little (css/fx.css).
//
// Nothing here runs per frame: the reveal is two CSS transitions started by a class, and the second frame is an
// image that is only fetched the first time a card is hovered or focused (so phones never download it).

// A second frame per world: a file in worlds/<id>/media and where to hold it inside the 16:10 poster. Only real
// frames of the same project (looked at one by one); a world without a good one is left out and gets the zoom.
//   pourvan    face.webp                the site's own offers page
//   ghadir     face.webp                the parcel label printed for each gift
//   casefile   clip-table-poster.webp   a frame of the film: the papers of one case on the table
export const ALT = {
  pourvan: { file: 'face.webp', at: '50% 0%' },
  ghadir: { file: 'face.webp', at: '50% 58%' },
  casefile: { file: 'clip-table-poster.webp', at: '50% 76%' },
};
const STAGGER = 60;   // ms between columns

export function createCards({ reduced, media } = {}) {
  let io = null;
  const reveal = (entries) => {
    // Cards that come in together are ordered by their column (their place across the page, in reading direction).
    const rtl = document.documentElement.dir === 'rtl';
    const seen = entries.filter((x) => x.isIntersecting).map((x) => ({ el: x.target, r: x.boundingClientRect }));
    const xs = [...new Set(seen.map((s) => Math.round(s.r.left)))].sort((a, b) => (rtl ? b - a : a - b));
    for (const s of seen) {
      const pic = s.el.querySelector('.card__pic');
      pic.style.setProperty('--wait', `${xs.indexOf(Math.round(s.r.left)) * STAGGER}ms`);
      pic.classList.add('is-in');
      io.unobserve(s.el);
    }
  };
  // The second frame is created on the first hover / focus of its card.
  const arm = (c) => {
    const alt = ALT[c.id];
    if (!alt) { c.pic.classList.add('is-zoom'); return; }
    const load = () => {
      c.el.removeEventListener('pointerenter', load); c.el.removeEventListener('focusin', load);
      const img = new Image();
      img.className = 'card__alt'; img.alt = ''; img.decoding = 'async';
      img.style.objectPosition = alt.at;
      img.addEventListener('load', () => { c.pic.append(img); requestAnimationFrame(() => requestAnimationFrame(() => c.pic.classList.add('has-alt'))); }, { once: true });
      img.src = media(c.id, alt.file);
    };
    c.el.addEventListener('pointerenter', load);
    c.el.addEventListener('focusin', load);
  };
  return {
    /** The cards of a fresh render: [{ el, pic, id }]. */
    set(list) {
      if (io) io.disconnect();
      io = null;
      for (const c of list) arm(c);
      if (reduced || !('IntersectionObserver' in window)) { for (const c of list) c.pic.classList.add('is-in'); return; }
      // The card is watched, not its poster: a poster that is still fully clipped has nothing to intersect.
      io = new IntersectionObserver(reveal, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
      for (const c of list) io.observe(c.el);
    },
  };
}
