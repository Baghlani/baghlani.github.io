// Theatre: the concept page, recreated. The case file travels down the spine line through its five
// stations; each station is a card rebuilt from the concept's own markup and tokens, in the visitor's
// language. Two small interactions: tick an answer / attach the scan (the progress bar moves), and drag
// the "old ways vs the platform" handle. DOM only: every motion is a transform, opacity or clip-path.

const CHECK = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 6.5 2.3 2.3L9.5 3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CLIP = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 4.5 5.8 9.2a1.9 1.9 0 1 0 2.7 2.7l5-5a3.2 3.2 0 0 0-4.5-4.5l-5 5a4.5 4.5 0 0 0 6.4 6.4l3.6-3.7" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
const ARROWS = '<svg viewBox="0 0 20 14" aria-hidden="true"><path d="M6 2 2 7l4 5M14 2l4 5-4 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// The wordmark appears only here, on the concept's own case-file cover.
// The cover carries a neutral wordmark (the concept's original brand is not shown anywhere on the site).
const LOGO = '<b class="ib-bk__mark" aria-hidden="true">CASE FILE</b>';

export function theatre(screen, api, th) {
  const { t } = api;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const clearTimers = () => { for (const id of timers) clearTimeout(id); timers.clear(); };
  th.sceneIn.classList.add('ib-scene');          // the kit leaves a free scene unsized

  const node = (cls = '') => `<i class="ib-node" aria-hidden="true"></i><i class="ib-branch ${cls}" aria-hidden="true"></i>`;
  const stations = [
    // 1 Choose your path
    `${node()}<div class="ib-card ib-c1">
      <p class="ib-eyebrow ib-jr">${t('c1.eyebrow')}</p>
      <h4 class="ib-h ib-jr" style="--d:1">${t('c1.title')}</h4>
      <ul class="ib-ticks">${[1, 2, 3].map((i) => `<li class="ib-jr" style="--d:${i + 1}"><i>${CHECK}</i><span>${t(`c1.r${i}`)}</span></li>`).join('')}</ul>
      <p class="ib-pill ib-jr" style="--d:5">${t('c1.pill')}</p>
    </div>`,
    // 2 Smart questionnaire (interactive)
    `${node()}<div class="ib-card ib-c2">
      <div class="ib-hd"><h4 class="ib-h ib-h--s">${t('c2.title')}</h4><span class="ib-chip">${t('c2.chip')}</span></div>
      <div class="ib-prog"><i class="ib-prog__bar" aria-hidden="true"><b></b></i><span class="ib-prog__n" aria-live="polite"></span></div>
      <div class="ib-fields">
        <p><span>${t('c2.f1')}</span><i class="ib-fval" style="--w:100%;--d:0"></i></p>
        <p><span>${t('c2.f2')}</span><i class="ib-fval" style="--w:74%;--d:1"></i></p>
        <p><span>${t('c2.f3')}</span><i class="ib-fval" style="--w:52%;--d:2"></i></p>
      </div>
      <button type="button" class="ib-check" role="checkbox" aria-checked="false"><i>${CHECK}</i><span>${t('c2.check')}</span></button>
      <button type="button" class="ib-file" aria-pressed="false">${CLIP}<span class="ib-file__n">${t('c2.file')}</span><b class="ib-file__s"><span class="is-a">${t('c2.attach')}</span><span class="is-b">${t('c2.uploaded')} ✓</span></b></button>
      <span class="ib-saved">${t('c2.saved')}</span>
    </div>`,
    // 3 Professional review
    `${node()}<div class="ib-card ib-c3">
      <div class="ib-hd"><h4 class="ib-h ib-h--s">${t('c3.title')}</h4><span class="ib-flag ib-jr">${t('c3.flag')}</span></div>
      <div class="ib-lines" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="ib-note ib-jr" style="--d:2"><p class="ib-note__tag"><i></i>${t('c3.tag')}</p><p class="ib-note__t">${t('c3.note')}</p></div>
      <div class="ib-rev ib-jr" style="--d:3"><i>${CHECK}</i><p><b>${t('c3.rev')}</b><span>${t('c3.revSub')}</span></p></div>
      <div class="ib-stamp" aria-hidden="true"><b>${t('c3.stamp')}</b><span>✓ CASE FILE</span></div>
    </div>`,
    // 4 Documents assembled: the open file is the visual, three sheets land on its page
    `${node('ib-branch--mid')}<p class="ib-c4__tag ib-jr">${t('c4.tag')}</p>
    ${[1, 2, 3].map((i) => `<div class="ib-sheet ib-sheet--${i}"><b>${t(`c4.s${i}`)}</b><span>${t(`c4.s${i}n`)} ✓</span></div>`).join('')}`,
    // 5 Filing and ongoing support: the file is sealed, then the page compares the two ways
    `${node('ib-branch--long')}<p class="ib-c5__note">${t('c5.note')}</p>
    <div class="ib-card ib-cmp">
      <div class="ib-cmp__stage">
        <div class="ib-cmp__old"><div class="ib-cmp__in">
          <p class="ib-cmp__tag">${t('cmp.oldTag')}</p>
          <h4 class="ib-cmp__t">${t('cmp.oldTitle')}</h4>
          <ul>${[1, 2, 3, 4, 5].map((i) => `<li><span>${t(`cmp.old${i}`)}</span></li>`).join('')}</ul>
          <p class="ib-cmp__end">${t('cmp.oldEnd')}</p>
        </div></div>
        <div class="ib-cmp__new"><div class="ib-cmp__in">
          <p class="ib-cmp__tag">${t('cmp.newTag')}</p>
          <h4 class="ib-cmp__t">${t('cmp.newTitle')}</h4>
          <ul>${[1, 2, 3, 4, 5].map((i) => `<li><i>${CHECK}</i><span>${t(`cmp.new${i}`)}</span></li>`).join('')}</ul>
        </div></div>
        <div class="ib-cmp__handle"><div class="ib-cmp__grab" role="slider" tabindex="0" aria-orientation="horizontal" aria-label="${t('cmp.label')}" aria-valuemin="15" aria-valuemax="85"><i class="ib-cmp__knob">${ARROWS}</i><span class="ib-cmp__drag">${t('cmp.drag')}</span></div></div>
      </div>
    </div>`,
  ];

  screen.innerHTML = `<div class="ib-th" data-step="0" role="group" aria-label="${t('theatre.alt')}">
    <div class="ib-page">
      <i class="ib-spine" aria-hidden="true"><b></b></i>
      <div class="ib-stations">
        ${stations.map((html, i) => `<section class="ib-st" data-st="${i}" data-pos="${i ? 'next' : 'on'}">${html}</section>`).join('')}
        <div class="ib-bk" aria-hidden="true"><div class="ib-bk__float">
          <i class="ib-bk__shadow"></i>
          <div class="ib-bk__page"><i></i><i></i><i></i><i></i>${CHECK}</div>
          <div class="ib-bk__cover"><div class="ib-bk__front">${LOGO}<span>YOUR CASE JOURNEY</span><i></i><small>FIVE STEPS · ONE FLAT PRICE</small></div><div class="ib-bk__back"></div></div>
          <div class="ib-bk__seal"><b>CASE FILE</b><span>USCIS-READY ✓</span></div>
        </div></div>
      </div>
    </div>
  </div>`;
  const root = screen.firstElementChild;
  const sections = [...root.querySelectorAll('.ib-st')];

  // ---- Stations ------------------------------------------------------------------------------------
  let step = -1;
  const setStep = (i) => {
    if (i === step) return;
    step = i;
    clearTimers();
    root.dataset.step = String(i);
    root.classList.toggle('is-final', i === 4 && api.reduced);
    sections.forEach((s, k) => { s.dataset.pos = k < i ? 'prev' : k > i ? 'next' : 'on'; s.inert = k !== i; });
    // last station: the file shuts and takes its seal, then steps back to the line and the comparison arrives
    if (i === 4 && !api.reduced) later(() => root.classList.add('is-final'), 1500);
  };
  setStep(0);

  // ---- Station 2: answers move the progress bar --------------------------------------------------------
  const q = { check: false, file: false };
  const bar = root.querySelector('.ib-prog__bar b'), count = root.querySelector('.ib-prog__n'), saved = root.querySelector('.ib-saved');
  const checkBtn = root.querySelector('.ib-check'), fileBtn = root.querySelector('.ib-file');
  const paint = () => {
    const n = 3 + (q.check ? 1 : 0) + (q.file ? 1 : 0);
    bar.style.transform = `scaleX(${n / 5})`;
    count.textContent = t('c2.progress', { n: api.num(n), m: api.num(5) });
  };
  const bump = () => { if (!api.reduced && saved.animate) saved.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }); };
  api.on(checkBtn, 'click', () => { q.check = !q.check; checkBtn.setAttribute('aria-checked', String(q.check)); paint(); bump(); });
  api.on(fileBtn, 'click', () => { q.file = !q.file; fileBtn.setAttribute('aria-pressed', String(q.file)); paint(); bump(); });
  paint();

  // ---- Station 5: drag to compare (only --x changes: the handle's transform and the panel's clip-path read it) ----
  const cmp = root.querySelector('.ib-cmp'), stage = root.querySelector('.ib-cmp__stage'), grab = root.querySelector('.ib-cmp__grab');
  let x = api.rtl ? 48 : 52, rect = null, dragging = false;
  const setX = (v) => {
    x = Math.min(85, Math.max(15, v));
    stage.style.setProperty('--x', x.toFixed(2));
    grab.setAttribute('aria-valuenow', String(Math.round(x)));
    grab.setAttribute('aria-valuetext', t('cmp.value', { n: api.num(Math.round(x)) }));
  };
  setX(x);
  api.on(grab, 'pointerdown', (e) => {
    dragging = true; rect = stage.getBoundingClientRect();          // measured once per drag, never while moving
    cmp.classList.add('is-used');
    if (grab.setPointerCapture) { try { grab.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ } }
    e.preventDefault();
  });
  api.on(grab, 'pointermove', (e) => { if (dragging && rect) setX(((e.clientX - rect.left) / rect.width) * 100); }, { passive: true });
  const end = () => { dragging = false; };
  api.on(grab, 'pointerup', end); api.on(grab, 'pointercancel', end); api.on(grab, 'lostpointercapture', end);
  api.on(grab, 'keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); cmp.classList.add('is-used');
    setX(x + (e.key === 'ArrowRight' ? 4 : -4));
  });

  return { setStep, onClose() { dragging = false; }, destroy() { clearTimers(); } };
}
