// Icons and money formatting for the recreated Pfandbox UI.
// Both apps use Tabler Icons (MIT); media/ti.woff2 is the app's icon font, subset to these glyphs.
const GLYPH = {
  'antenna-bars-5': 'eccb', wifi: 'eb52', 'battery-3': 'ea31', recycle: 'eb9b', bell: 'ea35', user: 'eb4d', leaf: 'ed4f',
  'arrow-up-right': 'ea24', 'trending-up': 'eb43', 'arrow-right': 'ea1f', 'arrow-left': 'ea19', 'shopping-bag': 'f5f8',
  activity: 'ed23', refresh: 'eb13', 'home-2': 'eac0', 'truck-loading': 'f1da', 'box-multiple': 'ee17', wallet: 'eb75',
  x: 'eb55', minus: 'eaf2', plus: 'eb0b', 'info-circle': 'eac5', 'map-pin': 'eae8', 'shield-check': 'eb22', check: 'ea5e',
  hash: 'eabc', route: 'eb17', 'truck-return': 'ec4c', package: 'eaff', scan: 'ebc8', barcode: 'ebc6', 'chevron-right': 'ea61',
  dots: 'ea95', clock: 'ea70', progress: 'fa0d', 'building-bank': 'ebe2', 'file-text': 'eaa2', heart: 'eabe',
  'heart-handshake': 'f0f3', sun: 'eb30', moon: 'eaf8', truck: 'ebc4', 'circle-check': 'ea67', qrcode: 'eb11', tag: 'eb34',
  bottle: 'ef0b', receipt: 'edfd', 'currency-euro': 'eb85', 'building-warehouse': 'ebe3', checks: 'ebaa', 'chevron-left': 'ea60',
  lock: 'eae2', 'message-circle': 'eaed', 'truck-delivery': 'ec4b', 'calendar-event': 'ea52', home: 'eac1', door: 'ef4e',
};

/** An icon glyph. Sized by font-size, coloured by `color`. */
export const ic = (name, cls = '') => `<i class="pf-ti${cls ? ` ${cls}` : ''}" aria-hidden="true">&#x${GLYPH[name]};</i>`;

/** Euro amounts the way the app prints them, with the decimal mark and digits of the language. */
export function moneyFor(api) {
  const dec = api.lang === 'en' ? '.' : api.lang === 'fa' ? '٫' : ',';
  const fix = (n) => { const [a, b] = n.toFixed(2).split('.'); return [api.digits(a), api.digits(b)]; };
  const money = (n) => { const [a, b] = fix(n); return `€${a}${dec}${b}`; };
  /** Split amount for the big balance figures: { int, cents } where cents includes the decimal mark. */
  money.parts = (n) => { const [a, b] = fix(n); return { int: a, cents: `${dec}${b}` }; };
  return money;
}
