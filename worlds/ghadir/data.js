// Facts and demo data for the Nazr-e Ghadir world.

// Books chosen per province: the "book lovers by province" list on the live home page of nazre-ghadir.ir
// (read from the capture of 2026-11-28). It counts sign-ups, not parcels that have arrived.
// 30 of the 31 provinces have at least one. The order matches media/geo.js.
export const PROVINCES = [
  ['isf', 419], ['teh', 336], ['qom', 306], ['khr', 221], ['yzd', 146], ['frs', 117], ['khz', 92], ['mrk', 60],
  ['smn', 57], ['khs', 55], ['hmd', 43], ['mzn', 34], ['gls', 31], ['krs', 29], ['chb', 29], ['krm', 27],
  ['khn', 22], ['lrs', 20], ['aze', 20], ['azw', 19], ['hrm', 18], ['alb', 18], ['znj', 18], ['gil', 15],
  ['ilm', 12], ['ard', 9], ['qzv', 9], ['sbl', 8], ['bsh', 7], ['kba', 1], ['krd', 0],
];

// Provinces that name themselves on the entrance map (the six largest), with the side of the cluster the
// label sits on in portrait / landscape (t, b, l, r) and whether phones show it.
export const LABELS = [
  ['isf', 'l', 'l', true], ['teh', 't', 't', true], ['qom', 'l', 'l', true], ['khr', 't', 't', true],
  ['yzd', 'r', 'r', true], ['frs', 'b', 'b', true],
];

// The pastel covers of the 3D books (the stack model's own colours, tuned to the world).
export const COVERS = ['#7BD389', '#FF7A59', '#5CC8F0', '#2CC6B8', '#FFC857'];
