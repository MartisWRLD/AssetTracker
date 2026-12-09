export const DISPLAY_CURRENCIES = ['EUR', 'USD', 'CHF', 'GBP'];

const MAX_MATCHES = 6;

// `rates` holds how many units of each currency one euro buys, with EUR itself at 1.
export function convert(amount, from, to, rates) {
  if (from === to) return amount;
  const fromRate = rates?.[from];
  const toRate = rates?.[to];
  if (!fromRate || !toRate) return null;
  return (amount / fromRate) * toRate;
}

export function currencyName(code, locale) {
  return new Intl.DisplayNames(locale, { type: 'currency' }).of(code);
}

export function matchCurrencies(query, codes, locale) {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [];

  return codes
    .map((code) => ({ kind: 'cash', ref: code, symbol: code, name: currencyName(code, locale) }))
    .filter((asset) => matches(asset, needle))
    .sort((a, b) => isExact(b, needle) - isExact(a, needle))
    .slice(0, MAX_MATCHES);
}

function matches(asset, needle) {
  const words = asset.name.toLowerCase().split(/[\s-]+/);
  return asset.symbol.toLowerCase().startsWith(needle) || words.some((word) => word.startsWith(needle));
}

function isExact(asset, needle) {
  return asset.symbol.toLowerCase() === needle ? 1 : 0;
}
