// Shell: language, routing, world layers and the portal transition.
// Worlds are lazy modules (worlds/<id>/world.js) rendered by the kit into fixed, scrollable layers.
import core from '../strings/core.js';
import { register, setLang, getLang, detectLang, applyStrings, t, has, num, digits, isRTL, LIVE_LANGS } from './i18n.js';
import { WORLDS, worldById, nextOf, mediaOf } from './registry.js';

register(core);
setLang(detectLang());
// The index position is managed here (it follows the world being visited), not restored by the browser.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

const html = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const isMobile = matchMedia('(pointer: coarse)').matches || matchMedia('(max-width: 820px)').matches;
const EASE_PORTAL = 'cubic-bezier(0.76, 0, 0.18, 1)';
const FULL = 'inset(0px 0px 0px 0px round 0px)';
const worldsRoot = document.getElementById('worlds');
const worlds = new Map(); // id -> { layer, inst, cfg, used }
const loading = new Map(); // id -> promise
let current = null;
let busy = false;
let home = null; // set by home.js: { frameRect(id), setHidden(bool), onLang(), syncTo(id) }
let glMod = null;
let kitMod = null;

// ---- Language -----------------------------------------------------------------------------------
function paintShell() {
  document.title = t('meta.title');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description'));
  applyStrings(document.getElementById('shell') || document);
  document.querySelectorAll('.lang__btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === getLang())));
}

/** A language switch element. Every instance stays in sync. */
export function langSwitch() {
  const el = document.createElement('div');
  el.className = 'lang';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', t('lang.label'));
  el.innerHTML = LIVE_LANGS.map((l) => `<button type="button" class="lang__btn" data-lang="${l}" lang="${l}" aria-pressed="${l === getLang()}">${l === 'fa' ? 'فا' : l === 'tg' ? 'Тоҷикӣ' : l.toUpperCase()}</button>`).join('');
  el.addEventListener('click', (e) => { const b = e.target.closest('.lang__btn'); if (b) changeLang(b.dataset.lang); });
  return el;
}

async function changeLang(l) {
  if (l === getLang() || busy) return;
  setLang(l);
  try { localStorage.setItem('lang', l); } catch {}
  const u = new URL(location.href);
  u.searchParams.set('lang', l);
  history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  paintShell();
  if (home) home.onLang();
  // Worlds render their copy at build time: rebuild them in the new language.
  const openId = current;
  let ratio = 0;
  if (openId) { const w = worlds.get(openId); ratio = w.layer.scrollTop / Math.max(1, w.layer.scrollHeight - w.layer.clientHeight); }
  for (const [id, w] of [...worlds]) { w.inst.destroy(); w.layer.remove(); worlds.delete(id); }
  loading.clear();
  if (openId) {
    const w = await ensureWorld(openId);
    w.layer.classList.add('is-visible');
    glMod.gl.setLayer(openId);
    w.inst.prewarm();
    w.inst.open();
    requestAnimationFrame(() => { w.layer.scrollTop = ratio * (w.layer.scrollHeight - w.layer.clientHeight); });
  }
}

// ---- Worlds ---------------------------------------------------------------------------------------
const cssLoaded = new Map();
function loadCSS(href) {
  if (!cssLoaded.has(href)) {
    cssLoaded.set(href, new Promise((res) => {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = href;
      l.onload = res; l.onerror = res;
      document.head.appendChild(l);
    }));
  }
  return cssLoaded.get(href);
}
const worldURL = (id, file) => new URL(`../worlds/${id}/${file}`, import.meta.url).href;

/**
 * Warm the network cache for a world without evaluating anything: hint links only (module preload for
 * the code, low-priority prefetch for the stylesheet and the poster), so scrolling the index never
 * runs a world's code on the main thread.
 */
const hinted = new Set();
export function prefetchWorld(id) {
  if (!worldById(id) || hinted.has(id) || worlds.has(id)) return;
  hinted.add(id);
  const hint = (rel, href, as) => { const l = document.createElement('link'); l.rel = rel; l.href = href; if (as) l.as = as; document.head.appendChild(l); };
  hint('modulepreload', worldURL(id, 'world.js'));
  hint('modulepreload', new URL(`../strings/${id}.js`, import.meta.url).href);
  hint('prefetch', worldURL(id, 'world.css'), 'style');
  hint('prefetch', mediaOf(id, innerHeight > innerWidth ? 'poster-m.webp' : 'poster-d.webp'), 'image');
  if (!hinted.has('kit')) { hinted.add('kit'); hint('prefetch', new URL('../css/world.css', import.meta.url).href, 'style'); }
}

function nextInfo(id) {
  const nx = nextOf(id);
  if (!nx) return { id: null, title: t('w.endTitle'), line: t('w.endLine'), ground: '#F2EFE8', ink: '#16150F', accent: '#16150F', shape: 'tile' };
  return { ...nx, title: t(`p.${nx.id}.title`), line: t(`p.${nx.id}.line`), posterM: mediaOf(nx.id, 'poster-m.webp'), posterD: mediaOf(nx.id, 'poster-d.webp') };
}

/** Load and build a world (hidden). Safe to call early: the layer is laid out but not painted. */
export function ensureWorld(id) {
  if (worlds.has(id)) { const w = worlds.get(id); w.used = performance.now(); return Promise.resolve(w); }
  if (loading.has(id)) return loading.get(id);
  const p = (async () => {
    const meta = worldById(id);
    const [kit, glm, mod] = await Promise.all([
      import('./kit.js'), import('./gl.js'), import(worldURL(id, 'world.js')),
      loadCSS(new URL('../css/world.css', import.meta.url).href), loadCSS(worldURL(id, 'world.css')),
    ]);
    kitMod = kit; glMod = glm;
    const cfg = mod.default;
    if (cfg.strings) register(cfg.strings, id);
    const layer = document.createElement('section');
    layer.className = 'world';
    layer.id = `world-${id}`;
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    layer.setAttribute('aria-label', t(`p.${id}.title`));
    layer.tabIndex = -1;
    layer.style.setProperty('--g', meta.ground);
    worldsRoot.appendChild(layer);
    const inst = kit.mountWorld(layer, cfg, {
      t, has, num, digits, lang: getLang(), rtl: isRTL(), reduced, isMobile, finePointer,
      gl: glm.gl, base: worldURL(id, 'world.js'), meta, next: nextInfo(id),
      onBack: () => leaveWorld(),
      goNext: (rect) => { const nx = nextOf(id); if (nx) switchWorld(nx.id, rect); else leaveWorld({ toContact: true }); },
      langSwitch, toast,
    });
    const w = { layer, inst, cfg, used: performance.now() };
    worlds.set(id, w);
    loading.delete(id);
    trim(id);
    return w;
  })();
  loading.set(id, p);
  p.catch((err) => { loading.delete(id); console.error(`[world] ${id} failed to load`, err); });
  return p;
}

// Keep at most three built worlds in memory (the open one, plus neighbours).
function trim(keep) {
  if (worlds.size <= 3) return;
  const old = [...worlds].filter(([id]) => id !== keep && id !== current).sort((a, b) => a[1].used - b[1].used);
  while (worlds.size > 3 && old.length) { const [id, w] = old.shift(); w.inst.destroy(); w.layer.remove(); worlds.delete(id); }
}

const insetOf = (r) => `inset(${Math.max(0, r.top).toFixed(1)}px ${Math.max(0, innerWidth - r.right).toFixed(1)}px ${Math.max(0, innerHeight - r.bottom).toFixed(1)}px ${Math.max(0, r.left).toFixed(1)}px round ${(r.radius || 0).toFixed(1)}px)`;
const centreRect = () => ({ top: innerHeight * 0.3, left: innerWidth * 0.2, right: innerWidth * 0.8, bottom: innerHeight * 0.7, radius: 24 });
const nearlyFull = (r) => r && r.top < 4 && r.left < 4 && innerWidth - r.right < 4 && innerHeight - r.bottom < 4;

async function openWorld(id, { from = null, push = true, instant = false } = {}) {
  if (busy || current === id || !worldById(id)) return;
  busy = true;
  html.classList.add('is-loading-world');
  let w;
  try { w = await ensureWorld(id); } catch (err) { busy = false; html.classList.remove('is-loading-world'); return; }
  html.classList.remove('is-loading-world');
  const r = from || (home && home.frameRect(id)) || centreRect();
  w.layer.scrollTop = 0;
  w.layer.classList.add('is-visible');
  glMod.gl.setLayer(id);
  w.inst.prewarm();
  if (push) history.pushState({ world: id }, '', `${location.pathname}${location.search}#/${id}`);
  html.classList.add('world-open');
  w.inst.open();
  if (home && home.onOpening) home.onOpening(id, r, instant || reduced);
  if (!instant && !reduced) {
    // From a village the visitor is already inside the scene (the "Frame" fills the screen): dissolve instead.
    const anim = nearlyFull(r)
      ? w.layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' })
      : w.layer.animate([{ clipPath: insetOf(r) }, { clipPath: FULL }], { duration: 950, easing: EASE_PORTAL, fill: 'both' });
    try { await anim.finished; } catch {}
    anim.cancel();
  }
  current = id;
  if (home) home.setHidden(true);
  w.layer.focus({ preventScroll: true });
  busy = false;
  warmNext(id);
}

// While a world is being read, hint the next world's files early, and build it only during a pause in
// scrolling once the reader is well into the current world. Mounting a world is the one unavoidable
// chunk of main-thread work (about 100 ms on a throttled phone), so it must never land mid-scroll.
function warmNext(id) {
  const nx = nextOf(id);
  const w = worlds.get(id);
  if (!nx || !w) return;
  setTimeout(() => { if (current === id) prefetchWorld(nx.id); }, 1800);
  let lastScroll = performance.now();
  const onScroll = () => { lastScroll = performance.now(); };
  w.layer.addEventListener('scroll', onScroll, { passive: true });
  const timer = setInterval(() => {
    if (current !== id || worlds.has(nx.id)) { clearInterval(timer); w.layer.removeEventListener('scroll', onScroll); return; }
    const far = w.layer.scrollTop / Math.max(1, w.layer.scrollHeight - w.layer.clientHeight);
    if (!busy && far > 0.4 && performance.now() - lastScroll > 600) ensureWorld(nx.id).then((built) => { if (current === id && !busy) built.inst.prewarm(); }).catch(() => {});
  }, 700);
}

async function closeWorld({ toContact = false } = {}) {
  if (busy || !current) return;
  busy = true;
  const id = current;
  const w = worlds.get(id);
  if (home) home.setHidden(false);
  const r = (home && (toContact ? home.contactRect() : home.frameRect(id))) || centreRect();
  w.inst.close();
  glMod.gl.setLayer('index');
  html.classList.remove('world-open');
  if (home && home.onClosing) home.onClosing(id, r);
  if (!reduced) {
    const anim = nearlyFull(r)
      ? w.layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 460, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' })
      : w.layer.animate([{ clipPath: FULL }, { clipPath: insetOf(r) }], { duration: 820, easing: EASE_PORTAL, fill: 'both' });
    try { await anim.finished; } catch {}
    w.layer.classList.remove('is-visible');
    anim.cancel();
  } else w.layer.classList.remove('is-visible');
  current = null;
  busy = false;
  if (home) home.onReturn(id, toContact);
}

async function switchWorld(nextId, rect) {
  if (busy) return;
  busy = true;
  const prevId = current;
  let w;
  try { w = await ensureWorld(nextId); } catch (err) { busy = false; return; }
  w.layer.scrollTop = 0;
  w.layer.style.zIndex = '61';
  w.layer.classList.add('is-visible');
  glMod.gl.setLayer(nextId);
  w.inst.prewarm();
  w.inst.open();
  history.replaceState({ world: nextId }, '', `${location.pathname}${location.search}#/${nextId}`);
  if (!reduced && rect && !nearlyFull(rect)) {
    const anim = w.layer.animate([{ clipPath: insetOf(rect) }, { clipPath: FULL }], { duration: 760, easing: EASE_PORTAL, fill: 'both' });
    try { await anim.finished; } catch {}
    anim.cancel();
  }
  const pw = worlds.get(prevId);
  if (pw) { pw.inst.close(); pw.layer.classList.remove('is-visible'); }
  w.layer.style.zIndex = '';
  current = nextId;
  if (home) home.syncTo(nextId);
  w.layer.focus({ preventScroll: true });
  busy = false;
  warmNext(nextId);
}

/** Leave the open world: go back in history when we pushed an entry, otherwise just close. */
function leaveWorld(opts = {}) {
  if (opts.toContact) { history.replaceState(null, '', `${location.pathname}${location.search}#contact`); closeWorld({ toContact: true }); return; }
  if (history.state && history.state.world) history.back();
  else { history.replaceState(null, '', `${location.pathname}${location.search}`); closeWorld(); }
}

// Old world slugs that still arrive from shared links: each one opens the world under its current id.
const MOVED = { immbark: 'casefile' };
const slugOf = () => { const m = location.hash.match(/^#\/([\w-]+)/); return m ? [m[0], MOVED[m[1]] || m[1]] : null; };
addEventListener('popstate', () => {
  const m = slugOf();
  if (m && worldById(m[1])) { if (current !== m[1]) { if (current) switchWorld(m[1]); else openWorld(m[1], { push: false }); } }
  else if (current) closeWorld();
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && current && !busy) leaveWorld(); });

// ---- Toast ------------------------------------------------------------------------------------------
let toastTimer = 0;
export function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 2600);
}

// ---- Boot -------------------------------------------------------------------------------------------
export const app = {
  t, num, digits, getLang, isRTL, reduced, finePointer, isMobile, WORLDS, mediaOf,
  openWorld, prefetchWorld, ensureWorld, langSwitch, toast,
  get current() { return current; },
  get busy() { return busy; },
  setHome(h) { home = h; },
  gl: () => import('./gl.js').then((m) => { glMod = m; return m; }),
};

document.querySelectorAll('[data-lang-switch]').forEach((slot) => slot.appendChild(langSwitch()));
paintShell();

const deep = slugOf();
import('./home.js').then((m) => m.initHome(app)).then(() => {
  if (deep && worldById(deep[1])) {
    history.replaceState(null, '', `${location.pathname}${location.search}`);
    if (home) home.syncTo(deep[1]);
    openWorld(deep[1], { instant: true });
  }
});

// Hooks for the screenshot / perf scripts.
window.__v4 = { openWorld, closeWorld, switchWorld, ensureWorld, changeLang, get current() { return current; }, get busy() { return busy; }, worlds };
