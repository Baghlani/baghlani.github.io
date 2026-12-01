// Demo content shared by the shift visual and the recreated site. The offers are neutral, invented
// examples (no client offer, price or contact detail is reproduced); `days` is how long each one stays
// valid from today, so the catalogue never shows an expired offer.
export const OFFERS = [
  { n: 1, code: 'OFR-2026-014', cat: 'petro', img: 'media/offer-1.webp', days: 16 },
  { n: 2, code: 'OFR-2026-015', cat: 'metals', img: 'media/offer-2.webp', days: 9 },
  { n: 3, code: 'OFR-2026-016', cat: 'petro', img: 'media/offer-3.webp', days: 23 },
  { n: 4, code: 'OFR-2026-017', cat: 'agri', img: 'media/offer-4.webp', days: 12 },
  { n: 5, code: 'OFR-2026-018', cat: 'sea', img: 'media/offer-5.webp', days: 6 },
];
/** The site's four product groups (and "all"), in the order of its catalogue. */
export const CATS = ['all', 'petro', 'metals', 'agri', 'sea'];
const PLURAL = { en: 'en', ru: 'ru', fa: 'fa' };
/** Plural category of a count in a site language: one / few / many / other. */
export const pluralIn = (n, lang) => new Intl.PluralRules(PLURAL[lang]).select(n);
export const SITE_LANGS = ['en', 'ru', 'fa'];
export const RFQ_CODE = 'RFQ-2026-041';
export const QUANTITIES = [100, 250, 500, 1000];
export const DESTS = ['dus', 'tas', 'alm'];
export const BUYER_MAIL = 'buyer@example.com';

const DATE_LOCALE = { en: 'en-GB', ru: 'ru-RU', fa: 'fa-IR-u-ca-gregory' };
const NUM_LOCALE = { en: 'en-US', ru: 'ru-RU', fa: 'fa-IR' };

const DATE_STYLE = {
  short: { day: 'numeric', month: 'short' },
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  long: { day: 'numeric', month: 'long', year: 'numeric' },
};
/** A date `days` from today, written the way each language of the site writes it. */
export function dateIn(days, lang, style = 'short') {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return new Intl.DateTimeFormat(DATE_LOCALE[lang], DATE_STYLE[style]).format(d);
}
export const numIn = (n, lang) => new Intl.NumberFormat(NUM_LOCALE[lang]).format(n);

/** Small inline icons (currentColor). */
export const ICON = {
  arrow: '<svg class="pv-ar" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m0 0-6-6m6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.6 4.6L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  // The site's mark: two routes leaving one point.
  mark: '<svg viewBox="0 0 28 28" aria-hidden="true"><rect width="28" height="28" fill="#1D443C"/><path d="M8 19.5c1.2-6.8 5-10.6 12-11.5M8 19.5c4.2-1.2 8.4-.6 12 2" fill="none" stroke="#E3945F" stroke-width="1.9" stroke-linecap="round"/><circle cx="8" cy="19.5" r="2.3" fill="#F5F7F6"/></svg>',
  // Legend: the three kinds of cargo that travel along the routes.
  barrel: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="3" width="11" height="18" rx="2.2" fill="#F1F5F3"/><path d="M6.5 9h11M6.5 15h11" stroke="#E3945F" stroke-width="1.6"/></svg>',
  pellets: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.6" cy="16" r="4.3" fill="#F1F5F3"/><circle cx="16.4" cy="16" r="4.3" fill="#F1F5F3"/><circle cx="12" cy="8.4" r="4.3" fill="#E3945F"/></svg>',
  ingot: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 7h9l4 10h-17z" fill="#E3945F"/><path d="M7.5 7h9l1.5 3.8h-12z" fill="#F0B48C"/></svg>',
};
