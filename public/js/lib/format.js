const SIGNIFICANT_BELOW_ONE = 4;
const MAX_FRACTION_DIGITS = 10;
const FLAT_THRESHOLD = 0.005;

export function formatMoney(value, currency, locale, { signed = false } = {}) {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: fractionDigits(value),
    signDisplay: signed ? 'exceptZero' : 'auto',
  }).format(value);
}

// Prices below 1 keep four significant digits, otherwise cheap coins all read as 0.00.
function fractionDigits(value) {
  const size = Math.abs(value);
  if (size === 0 || size >= 1) return 2;
  const leadingZeros = -Math.floor(Math.log10(size)) - 1;
  return Math.min(leadingZeros + SIGNIFICANT_BELOW_ONE, MAX_FRACTION_DIGITS);
}

export function formatCompactMoney(value, currency, locale) {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatPercent(percent, locale) {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    signDisplay: 'exceptZero',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(percent / 100);
}

export function formatShare(fraction, locale) {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(fraction);
}

export function formatAmount(value, locale) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 8 }).format(value);
}

export function formatTime(date, locale) {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(date);
}

export function direction(value) {
  if (value == null || Math.abs(value) < FLAT_THRESHOLD) return 'flat';
  return value > 0 ? 'up' : 'down';
}
