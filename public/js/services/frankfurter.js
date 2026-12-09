import { getJson } from './http.js';

const LATEST = 'https://api.frankfurter.dev/v1/latest?base=EUR';
const MAX_AGE = 60 * 60_000;

// The reference rates change once per working day, so an hour of caching loses nothing.
export async function fetchRates() {
  const data = await getJson(LATEST, { maxAge: MAX_AGE });
  return { EUR: 1, ...data.rates };
}
