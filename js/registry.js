// The worlds, in the order a visitor travels through them down the home page.
//   tier    how the home page meets this world. Move a world between tiers by changing this one word; the order of
//           this list is the order on the page.
//             'dive'      the main path grows big: a title, then the camera flies into the world's live scene, lingers
//                         there (captioned beats, more room than a visit) and comes back out
//             'visit'     the signboard, then a short full-bleed taste of the live scene with captions (the v9 village)
//             'signpost'  a work card (poster, tags line, title) that links to the world; neighbours share one grid
//           'dive' and 'visit' need a village module (js/villages/<id>.js); a world without one is shown as a signpost.
//   shape   what the Frame (the signboard beside a dive / visit) turns into for this world; see SHAPES in kit.js
//   ground / ink / accent   the world's palette, also used by the cards and the next-world portal
export const WORLDS = [
  { id: 'pfandbox', tier: 'dive', shape: 'phone', tone: 'light', ground: '#E9F1E7', ink: '#0F1A2B', accent: '#15803D' },
  { id: 'irangate', tier: 'dive', shape: 'browser', tone: 'dark', ground: '#111113', ink: '#F3F0EA', accent: '#F4E6CF' },
  { id: 'phonax', tier: 'dive', shape: 'phone', tone: 'light', ground: '#F2EAFB', ink: '#2B0E3D', accent: '#A21CAF' },
  { id: 'confidentech', tier: 'visit', shape: 'disc', tone: 'dark', ground: '#141416', ink: '#F5F2EF', accent: '#F18779' },
  { id: 'cgnation', tier: 'visit', shape: 'canvas', tone: 'dark', ground: '#1A2029', ink: '#EEF1F4', accent: '#FF6B1A' },
  { id: 'bazdidban', tier: 'visit', shape: 'tile', tone: 'dark', ground: '#09090B', ink: '#F4F2EE', accent: '#FF3B3B' },
  { id: 'pourvan', tier: 'signpost', shape: 'browser', tone: 'dark', ground: '#12302A', ink: '#F1F5F3', accent: '#8FC4B4' },
  { id: 'ghadir', tier: 'signpost', shape: 'parcel', tone: 'dark', ground: '#06102A', ink: '#E9F5F4', accent: '#2CC6B8' },
  { id: 'mallinja', tier: 'signpost', shape: 'pill', tone: 'light', ground: '#FFB020', ink: '#1A1405', accent: '#1A1405' },
  { id: 'casefile', tier: 'signpost', shape: 'booklet', tone: 'dark', ground: '#0E3B2E', ink: '#EAF3EE', accent: '#7FD8B4' },
];

export const worldById = (id) => WORLDS.find((w) => w.id === id);
export const nextOf = (id) => { const i = WORLDS.findIndex((w) => w.id === id); return i >= 0 && i < WORLDS.length - 1 ? WORLDS[i + 1] : null; };
export const mediaOf = (id, file) => new URL(`../worlds/${id}/media/${file}`, import.meta.url).href;
