// Strings, language and number formatting. All copy lives in /strings (core.js + one file per world);
// nothing user-facing is hard-coded in the code that renders it.

// tg uses the ru-RU number format (a no-break space between thousand groups, a decimal comma): Chrome ships no `tg` locale data.
const LOCALES = { en: 'en-US', ru: 'ru-RU', fa: 'fa-IR', tg: 'ru-RU' };
/** Every language the code and the strings know. */
export const LANGS = ['en', 'ru', 'fa', 'tg'];
/** The languages that are live: the switcher shows these, ?lang= and the stored choice are limited to them.
 *  ru and fa keep their bundles and code; add them back here to switch them on. */
export const LIVE_LANGS = ['en', 'tg'];
const dict = { en: {}, ru: {}, fa: {}, tg: {} };
let lang = 'en';
const listeners = new Set();

/** Register a bundle `{ en: {...}, ru: {...}, fa: {...} }`. With a namespace, keys become `ns.key`. */
export function register(bundle, ns = '') {
  for (const l of LANGS) {
    const src = bundle[l] || {};
    for (const k in src) dict[l][ns ? `${ns}.${k}` : k] = src[k];
  }
}

export const getLang = () => lang;
export const isRTL = () => lang === 'fa';

export function setLang(next) {
  lang = LIVE_LANGS.includes(next) ? next : 'en';
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === 'fa' ? 'rtl' : 'ltr';
  for (const fn of listeners) fn(lang);
}
export function onLang(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** Look up a string. Falls back to English, then to the key itself. `{name}` placeholders are replaced from vars. */
export function t(key, vars) {
  let s = dict[lang][key];
  if (s == null) s = dict.en[key];
  if (s == null) return key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return s;
}
export const has = (key) => dict[lang][key] != null || dict.en[key] != null;

/** Locale-aware number: 33,000 / 33 000 / ۳۳٬۰۰۰. */
export function num(n, opts) { return new Intl.NumberFormat(LOCALES[lang], opts).format(n); }

/** Compact number (12 500 -> 12.5K / 12,5 тыс. / 12,5 ҳаз.). Tajik units are written here because no tg locale data ships with browsers. */
const TG_UNITS = [[1e9, 'млрд'], [1e6, 'млн'], [1e3, 'ҳаз.']];
export function compactIn(n, l = lang) {
  if (l === 'tg') {
    const u = TG_UNITS.find(([v]) => n >= v);
    return u ? `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(Math.round((n / u[0]) * 10) / 10)} ${u[1]}` : new Intl.NumberFormat('ru-RU').format(n);
  }
  return new Intl.NumberFormat(LOCALES[l] || 'en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

/**
 * Swap the digits of an already formatted string to Persian when the language is Persian. A Latin thousands
 * separator between digit groups becomes the Persian one (U+066C), a decimal point the Persian one (U+066B).
 */
export function digits(str) {
  if (lang !== 'fa') return String(str);
  return String(str)
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1\u066C')
    .replace(/(\d)\.(?=\d)/g, '$1\u066B')
    .replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
}

/** Fill every `[data-i18n]` (innerHTML) and `[data-i18n-attr="attr:key;attr2:key2"]` under root. */
export function applyStrings(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.innerHTML = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-attr]').forEach((el) => {
    for (const pair of el.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':');
      if (attr && key) el.setAttribute(attr.trim(), t(key.trim()));
    }
  });
}

/** Pick the starting language: ?lang=, then the stored choice, then the browser (only a Tajik browser starts in
 *  Tajik; everything else starts in English). A language that is not live falls back to English. */
export function detectLang() {
  const q = new URLSearchParams(location.search).get('lang');
  if (LIVE_LANGS.includes(q)) return q;
  try { const s = localStorage.getItem('lang'); if (LIVE_LANGS.includes(s)) return s; } catch {}
  const n = (navigator.language || 'en').toLowerCase().slice(0, 2);
  return LIVE_LANGS.includes(n) ? n : 'en';
}
