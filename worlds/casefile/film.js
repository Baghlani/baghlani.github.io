// The film: an excerpt of the 32-second Remotion piece in a tall 4:5 player (the opening: the kitchen table's
// papers sliding into one stack). Only this part is shown: the rest of the film, and the other cuts, carry the
// concept's original brand on the case file, which the site does not show. Poster first, nothing is fetched
// until the visitor presses play. With more than one part, a row of chapter buttons appears.
const PLAY = '<svg viewBox="0 0 14 16" width="14" height="16" aria-hidden="true"><path d="M2 1.9v12.2c0 .9 1 1.4 1.7.9l9-6.1c.6-.4.6-1.4 0-1.8l-9-6.1C3 .5 2 1 2 1.9Z" fill="currentColor"/></svg>';
const PARTS = [
  { key: 'film.c2', src: 'media/clip-table.mp4', poster: 'media/clip-table-poster.webp', dur: '0:04' },
];

export function filmSection(sec, api) {
  const { t } = api;
  sec.innerHTML = `<div class="ib-film">
    <div class="ib-film__copy">
      <h2 class="w-h2" data-reveal>${t('film.title')}</h2>
      <p class="w-body" data-reveal>${t('film.text')}</p>
      ${PARTS.length > 1 ? `<div class="ib-film__parts" role="group" aria-label="${t('film.chapters')}" data-reveal>
        ${PARTS.map((p, i) => `<button type="button" class="ib-film__part" data-clip="${i}" aria-pressed="${i === 0}"><span>${t(p.key)}</span><small>${api.digits(p.dur)}</small></button>`).join('')}
      </div>` : ''}
    </div>
    <div class="ib-film__player" data-reveal>
      <video muted playsinline preload="none" disablepictureinpicture width="720" height="900" poster="${api.media(PARTS[0].poster)}" src="${api.media(PARTS[0].src)}" aria-label="${t('film.alt')}"></video>
      <button type="button" class="ib-film__btn" aria-label="${t('film.play')}"><span>${PLAY}<b>${t('film.play')}</b></span></button>
      <i class="ib-film__bar" aria-hidden="true"><b></b></i>
    </div>
  </div>`;
  const player = sec.querySelector('.ib-film__player'), video = sec.querySelector('video');
  const btn = sec.querySelector('.ib-film__btn'), label = btn.querySelector('b'), bar = sec.querySelector('.ib-film__bar b');
  const parts = [...sec.querySelectorAll('.ib-film__part')];
  let current = 0;
  video.muted = true;

  const setLabel = (key) => { label.textContent = t(key); btn.setAttribute('aria-label', t(key)); };
  const play = () => { const p = video.play(); if (p && p.catch) p.catch(() => {}); };
  const toggle = () => { if (video.paused || video.ended) play(); else video.pause(); };
  api.on(btn, 'click', toggle);
  api.on(video, 'play', () => { player.classList.add('is-playing'); setLabel('film.pause'); });
  api.on(video, 'pause', () => { player.classList.remove('is-playing'); if (!video.ended) setLabel('film.play'); });
  api.on(video, 'ended', () => { player.classList.remove('is-playing'); setLabel('film.replay'); });
  api.on(video, 'timeupdate', () => { if (video.duration) bar.style.transform = `scaleX(${Math.min(1, video.currentTime / video.duration).toFixed(4)})`; });

  parts.forEach((b, i) => api.on(b, 'click', () => {
    if (i === current) { toggle(); return; }
    current = i;
    parts.forEach((o, k) => o.setAttribute('aria-pressed', String(k === i)));
    video.pause();
    bar.style.transform = 'scaleX(0)';
    video.poster = api.media(PARTS[i].poster);
    video.src = api.media(PARTS[i].src);
    play();
  }));

  return {
    onClose() { video.pause(); },
    destroy() { video.pause(); video.removeAttribute('src'); video.load(); },
  };
}
