// Catalogue data for the recreated Iran Gate store. Names and benefit lines live in strings/irangate.js;
// this file holds what is not language: Latin brand names, Toman prices and each app's own light.

/** The AI category in the store's own order. Prices are the live Toman prices on 2026-11-28.
 *  cell = position in media/icons.webp (4 x 4 cells); light = the app's colour light, off = the ink of
 *  its discount segment on a dark surface (null = the neutral bone the store uses for dark brands). */
export const APPS = [
  { id: 'aichat', lat: 'AI Chat', price: 2099000, cell: 0, light: null, benefit: true },
  { id: 'genie', lat: 'Genie', price: 3199000, cell: 1, light: null, off: '#f5f2ea' },
  { id: 'claude', lat: 'Claude', price: 10299000, cell: 2, light: '#d9683f', off: '#f0a487', benefit: true },
  { id: 'perplexity', lat: 'Perplexity', price: 9799000, cell: 3, light: null, benefit: true },
  { id: 'chatgpt', lat: 'ChatGPT', price: 2899000, cell: 4, light: null, benefit: true },
  { id: 'copilot', lat: 'Microsoft Copilot', price: 2299000, cell: 5, light: '#2b8fe6', off: '#6fbcff' },
  { id: 'kling', lat: 'Kling AI', price: 2299000, cell: 6, light: null },
  { id: 'leonardo', lat: 'Leonardo.Ai', price: 2299000, cell: 7, light: '#7a5af8', off: '#a996ff' },
  { id: 'nova', lat: 'AI Chatbot', price: 1199000, cell: 8, light: null },
  { id: 'nebula', lat: 'Nebula', price: 4399000, cell: 9, light: null },
  { id: 'chatai', lat: 'Chat AI', price: 6899000, cell: 10, light: '#17a673', off: '#63d6a8' },
  { id: 'deepthink', lat: 'Deep Think', price: 2299000, cell: 11, light: null },
];
export const appById = (id) => APPS.find((a) => a.id === id);

/** Cells of the two extra icons in the atlas (the home poster's queue). */
export const EXTRA_CELLS = { wink: 12, inshot: 13 };

/** CSS background-position of an icon cell in the 4 x 4 atlas. */
export const cellPos = (cell) => `${((cell % 4) * 100) / 3}% ${(Math.floor(cell / 4) * 100) / 3}%`;

/** ChatGPT's plans on the product page: the monthly prices are the live ones. */
export const PLANS = [
  { id: 'go', name: 'Go', month: 2899000 },
  { id: 'plus', name: 'Plus', month: 10299000 },
];
export const DURATIONS = [1, 12];

// The store prices in bands that end in 99,000 Toman.
const band = (n) => Math.ceil((n + 1000) / 100000) * 100000 - 1000;
/** Total for a plan and a number of months. A longer term is the monthly price times the months, banded. */
export const priceOf = (plan, months) => (months === 1 ? plan.month : band(plan.month * months));
/** The previous price behind the store's 50% discount (2,899,000 <- 5,799,000). */
export const wasOf = (price) => (price + 1000) * 2 - 1000;
export const DISCOUNT = 0.5;

/** Play-store rating shown on the product's icon badge. */
export const RATING = 4.6;

/** Loose price slips of the "day zero" picture: foreign-currency amounts, some with a struck older price. */
export const SLIPS = [
  { now: '₺449,99', was: '₺399,99' },
  { now: '₺139,99' },
  { now: '₺1.299,00', was: '₺1.149,00' },
  { now: '₺229,99' },
  { now: '₺64,99' },
  { now: '₺899,99', was: '₺749,99' },
  { now: '₺319,99' },
  { now: '₺99,99' },
  { now: '₺549,99', was: '₺499,99' },
  { now: '₺174,99' },
  { now: '₺74,99' },
];

/** Apps of the "day six" grid, most recognisable first (phones show the first four). */
export const SHIFT_APPS = ['chatgpt', 'claude', 'perplexity', 'copilot', 'aichat', 'genie', 'kling', 'leonardo'];

export const SITE = 'iran-gate.com';
export const REPO = 'iran-gate';
