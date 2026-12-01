// MallInja: "say what you need" business discovery.
import { defineWorld } from '../../js/kit.js';
import strings from '../../strings/mallinja.js';
import { entranceStage, entranceBuild } from './entrance.js';
import { shiftBuild } from './shift.js';
import { theatre } from './theatre.js';

export default defineWorld({
  id: 'mallinja',
  strings,
  // The product's own saffron as the alternate ground; muted ink is a dark amber, never grey.
  palette: { ground2: '#F5A613', ink2: '#4E3600', line: 'rgb(26 20 5 / 0.2)', accentInk: '#FFB020' },
  entrance: { stage: entranceStage, stageOpts: { clear: 0xffb020, clearAlpha: 1 }, scroll: 50, build: entranceBuild },
  shift: { scroll: 180, build: shiftBuild },
  numbers: [
    { value: 15572, key: 'n1' },
    { value: 54343, key: 'n2' },
    { value: 109, key: 'n3' },
    { value: 2, prefix: '~', key: 'n4' },
  ],
  theatre: { device: 'phone', steps: 3, build: theatre },
  hood: 3,
});
