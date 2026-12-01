// Relocation case file: a self-initiated concept redesign of an immigration-services homepage, plus the film about it.
//   entrance  the case file takes off: a 3D booklet flying along the green spine line (entrance.js)
//   shift     the kitchen table: eight loose papers gather into one case file (shift.js)
//   theatre   the journey along the spine: five stations recreated from the concept page (theatre.js)
//   film      the 32-second Remotion film in a tall player (film.js)
import { defineWorld } from '../../js/kit.js';
import strings from '../../strings/casefile.js';
import { entranceStage } from './entrance.js';
import { shiftStage, shiftDom } from './shift.js';
import { theatre } from './theatre.js';
import { filmSection } from './film.js';

// One object per mount, shared between the DOM side (language, direction, paper labels) and the WebGL stages.
const shared = { rtl: false, lang: 'en', labels: [] };

export default defineWorld({
  id: 'casefile',
  strings,
  // ground2 is the concept's deepest pine (its chaos theatre); ink2 is a mint-tinted muted text colour.
  palette: { ground2: '#092A20', ink2: '#A9C8B9', line: 'rgb(234 243 238 / 0.16)', accentInk: '#092A20' },
  entrance: {
    stage: (ctx) => entranceStage(ctx, shared),
    // The sky fills the whole stage, so the canvas is opaque.
    stageOpts: { clear: 0x0e3b2e, clearAlpha: 1 },
    scroll: 110,
    build(pin, api) {
      shared.rtl = api.rtl; shared.lang = api.lang;
      shared.labels = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => api.t(`paper.${i}`));
    },
  },
  shift: { stage: (ctx) => shiftStage(ctx, shared), scroll: 230, build: shiftDom },
  numbers: [
    { value: 8, key: 'n1' },
    { value: 1, key: 'n2' },
    { value: 5, key: 'n3' },
    { value: 32, suffixKey: 'n4.unit', key: 'n4' },
  ],
  // device 'none': the scene is this world's own (a page surface, the spine, the travelling case file).
  theatre: { device: 'none', steps: 5, build: theatre },
  extras: [{ id: 'film', after: 'theatre', build: filmSection }],
  hood: 3,
});
