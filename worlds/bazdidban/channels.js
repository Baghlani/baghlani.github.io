// The tunnel's avatar atlas (media/tunnel-*.webp, 16 x 8 cells) and the channels in it whose names and
// subscriber counts were read from bazdidban.com (brought over from the earlier version of this world).
// `cat` only where the site shows it. Cells 24..108 are the avatars of the site's home wall, unnamed there.
export const ATLAS16 = { cols: 16, rows: 8 };
export const HOME_CELLS = Array.from({ length: 85 }, (_, i) => 24 + i);

export const CHANNELS = {
  0: { name: 'Mona’s Playroom', subs: 100000 },
  1: { name: 'HaMa Kurdish', subs: 740000, cat: 'gaming' },
  2: { name: 'Football360 || فوتبال ۳۶۰', short: 'Football360', subs: 296000, cat: 'sport' },
  3: { name: 'AKA AssassiN', subs: 475000 },
  4: { name: 'Mahziyary', subs: 5000, cat: 'science' },
  5: { name: 'Kasra Sh', subs: 112000 },
  6: { name: 'MMA FARSI', subs: 214000, cat: 'sport' },
  7: { name: 'Grag', subs: 496000 },
  8: { name: 'Vigiato', subs: 151000 },
  9: { name: 'SA PLUS TV', subs: 271000 },
  10: { name: 'Sajjad Vanguard', subs: 201000 },
  11: { name: 'LORD B22', subs: 247000 },
  12: { name: 'Peshawar Food Network', subs: 207000 },
  13: { name: 'Bandar With Najiba', subs: 125000 },
  14: { name: 'keywenu', subs: 217 },
  15: { name: 'Beniamin Gaming', subs: 125000 },
  16: { name: 'HATOSHAH', subs: 103000 },
  17: { name: 'Reactor Shorts', subs: 101000 },
  18: { name: 'Flame Hosein', subs: 201000 },
  19: { name: 'NazaninBeautyBlog', subs: 570000, cat: 'beauty' },
  20: { name: 'Motor.sangin', subs: 110000, cat: 'cars' },
  21: { name: 'Zi Football', subs: 116000 },
  22: { name: 'Public Uncut', subs: 132000 },
  23: { name: 'Hosein Aura', subs: 307000, cat: 'psychology' },
  109: { name: 'Fresh Danial', subs: 1950000, cat: 'cars' },
  110: { name: 'Dari Media', subs: 100000 },
};
export const NAMED_CELLS = Object.keys(CHANNELS).map(Number);
