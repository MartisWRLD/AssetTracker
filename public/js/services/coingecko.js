import { thin } from '../lib/markets.js';
import { getJson } from './http.js';

const API = 'https://api.coingecko.com/api/v3';
const SEARCH_MAX_AGE = 5 * 60_000;
const SEARCH_LIMIT = 8;
const TOP_COUNT = 50;
const TREND_POINTS = 42;

export async function searchCoins(query) {
  const data = await getJson(`${API}/search?query=${encodeURIComponent(query)}`, { maxAge: SEARCH_MAX_AGE });
  return data.coins.slice(0, SEARCH_LIMIT).map((coin) => ({
    kind: 'crypto',
    ref: coin.id,
    name: coin.name,
    symbol: coin.symbol.toUpperCase(),
  }));
}

// Resolves to { [coinId]: { price, change24h } } in the given currency.
export async function fetchQuotes(ids, currency, options) {
  if (ids.length === 0) return {};

  const params = new URLSearchParams({
    vs_currency: currency.toLowerCase(),
    ids: [...ids].sort().join(','),
    per_page: 250,
  });
  const coins = await getJson(`${API}/coins/markets?${params}`, options);

  return Object.fromEntries(
    coins.map((coin) => [coin.id, { price: coin.current_price, change24h: coin.price_change_percentage_24h }]),
  );
}

export async function fetchTopCoins(currency, options) {
  const params = new URLSearchParams({
    vs_currency: currency.toLowerCase(),
    order: 'market_cap_desc',
    per_page: TOP_COUNT,
    page: 1,
    sparkline: true,
    price_change_percentage: '7d',
  });
  const coins = await getJson(`${API}/coins/markets?${params}`, options);

  return coins.map((coin) => ({
    id: coin.id,
    rank: coin.market_cap_rank,
    name: coin.name,
    symbol: coin.symbol.toUpperCase(),
    price: coin.current_price,
    change24h: coin.price_change_percentage_24h,
    change7d: coin.price_change_percentage_7d_in_currency,
    marketCap: coin.market_cap,
    trend: thin(coin.sparkline_in_7d?.price ?? [], TREND_POINTS),
  }));
}
