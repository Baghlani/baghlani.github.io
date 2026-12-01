// The commercial beat, in plain words: what stops a buyer, and what the business gets when the
// catalogue prices itself. The board between them is four real apps with the prices the shop showed
// on 28 November 2026 (data.js), filling in one row after another when it comes into view.
import { appById, cellPos } from './data.js';

const ROWS = ['chatgpt', 'claude', 'perplexity', 'copilot'];

export function valueSection(sec, api) {
  const { t, num } = api;
  sec.classList.add('ig-val');
  sec.innerHTML = `
    <h2 class="w-h2" data-reveal>${t('val.title')}</h2>
    <div class="ig-val__buyer" data-reveal>
      <h3>${t('val.buyer')}</h3>
      <p class="ig-val__big">${t('val.buyer.problem')}</p>
      <p>${t('val.buyer.answer')}</p>
    </div>
    <figure class="ig-board">
      <ol>${ROWS.map((id, i) => {
        const a = appById(id);
        return `<li style="--i:${i}"><i class="ig-ico" style="background-position:${cellPos(a.cell)}"></i><b>${t(`app.${id}`)}</b>
          <span class="ig-board__price"><i aria-hidden="true"></i><span><em>${num(a.price)}</em> <small>${t('u.tomanS')}</small></span></span></li>`;
      }).join('')}</ol>
      <figcaption>${t('val.board')}</figcaption>
    </figure>
    <div class="ig-val__biz" data-reveal>
      <h3>${t('val.biz')}</h3>
      <ul>${[1, 2, 3].map((n) => `<li><b>${t(`val.b${n}.t`)}</b><span>${t(`val.b${n}`)}</span></li>`).join('')}</ul>
      <p class="ig-val__end">${t('val.end')}</p>
    </div>`;
  const board = sec.querySelector('.ig-board');
  api.inView(board, () => board.classList.add('is-filled'), { threshold: 0.45 });
}
