import assert from 'node:assert/strict';
import { test } from 'node:test';

import { convert, matchCurrencies } from '../public/js/lib/currency.js';
import { direction, formatAmount, formatMoney, formatPercent, formatShare } from '../public/js/lib/format.js';
import { filterMarkets, sortMarkets, sparklinePoints, thin } from '../public/js/lib/markets.js';
import { loadHoldings, loadSettings, saveHoldings } from '../public/js/lib/storage.js';
import { parseDecimal, validateAmount, validateCost, validateQuery } from '../public/js/lib/validate.js';

const rates = { EUR: 1, USD: 1.25, CHF: 0.8 };

function fakeStorage(initial = {}) {
  const items = new Map(Object.entries(initial));
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  };
}

test('convert goes through the euro base rate', () => {
  assert.equal(convert(100, 'EUR', 'USD', rates), 125);
  assert.equal(convert(125, 'USD', 'EUR', rates), 100);
  assert.equal(convert(125, 'USD', 'CHF', rates), 80);
  assert.equal(convert(5, 'USD', 'USD', null), 5);
  assert.equal(convert(5, 'USD', 'JPY', rates), null);
  assert.equal(convert(5, 'USD', 'EUR', null), null);
});

test('currencies match on code or on a word of their name', () => {
  const codes = ['AUD', 'CHF', 'EUR', 'USD'];
  const symbols = (query) => matchCurrencies(query, codes, 'en').map((asset) => asset.symbol);

  assert.deepEqual(symbols('usd'), ['USD']);
  assert.deepEqual(symbols('dollar'), ['AUD', 'USD']);
  assert.deepEqual(symbols('Swiss'), ['CHF']);
  assert.deepEqual(matchCurrencies('dollar', codes, 'de').map((asset) => asset.symbol), ['AUD', 'USD']);
  assert.deepEqual(symbols('bitcoin'), []);
  assert.deepEqual(symbols('  '), []);
});

test('money keeps two decimals, small prices keep four significant digits', () => {
  assert.equal(formatMoney(1234.5, 'EUR', 'en-US'), '€1,234.50');
  assert.equal(formatMoney(0, 'USD', 'en-US'), '$0.00');
  assert.equal(formatMoney(0.5, 'USD', 'en-US'), '$0.50');
  assert.equal(formatMoney(0.012345, 'USD', 'en-US'), '$0.01235');
  assert.equal(formatMoney(0.0000123456, 'USD', 'en-US'), '$0.00001235');
  assert.equal(formatMoney(12.3, 'USD', 'en-US', { signed: true }), '+$12.30');
  assert.equal(formatMoney(-12.3, 'USD', 'en-US', { signed: true }), '-$12.30');
});

test('percentages carry their sign', () => {
  assert.equal(formatPercent(5.0386, 'en-US'), '+5.04%');
  assert.equal(formatPercent(-1.2, 'en-US'), '-1.20%');
  assert.equal(formatPercent(0, 'en-US'), '0.00%');
  assert.equal(formatShare(0.4213, 'en-US'), '42.1%');
  assert.equal(formatAmount(0.123456789, 'en-US'), '0.12345679');
});

test('direction treats changes that round to zero as flat', () => {
  assert.equal(direction(0.2), 'up');
  assert.equal(direction(-0.2), 'down');
  assert.equal(direction(0.004), 'flat');
  assert.equal(direction(null), 'flat');
});

test('decimals may be written with a dot or a comma', () => {
  assert.equal(parseDecimal('0.5'), 0.5);
  assert.equal(parseDecimal('0,5'), 0.5);
  assert.equal(parseDecimal(' 1 250 '), 1250);
  assert.equal(parseDecimal('.25'), 0.25);
  assert.equal(parseDecimal(''), null);
  assert.ok(Number.isNaN(parseDecimal('abc')));
  assert.ok(Number.isNaN(parseDecimal('1,000.50')));
  assert.ok(Number.isNaN(parseDecimal('-3')));
});

test('amount is required and positive, purchase price is optional', () => {
  assert.deepEqual(validateAmount('2'), { value: 2 });
  assert.match(validateAmount('').error, /Enter the amount/);
  assert.match(validateAmount('two').error, /must be a number/);
  assert.match(validateAmount('0').error, /greater than zero/);

  assert.deepEqual(validateCost(''), { value: null });
  assert.deepEqual(validateCost('0'), { value: 0 });
  assert.match(validateCost('cheap').error, /must be a number/);
});

test('search needs at least two characters', () => {
  assert.deepEqual(validateQuery('  eth '), { value: 'eth' });
  assert.match(validateQuery(' b ').error, /at least 2/);
  assert.match(validateQuery('x'.repeat(51)).error, /50 characters/);
});

test('markets filter on name or symbol and sort without changing the input', () => {
  const coins = [
    { rank: 1, name: 'Bitcoin', symbol: 'BTC', price: 40000, change24h: -1 },
    { rank: 2, name: 'Ethereum', symbol: 'ETH', price: 2000, change24h: 4 },
    { rank: 3, name: 'Tether', symbol: 'USDT', price: 1, change24h: null },
  ];

  assert.deepEqual(filterMarkets(coins, 'eth').map((coin) => coin.symbol), ['ETH', 'USDT']);
  assert.deepEqual(filterMarkets(coins, ' BTC ').map((coin) => coin.symbol), ['BTC']);
  assert.equal(filterMarkets(coins, ''), coins);
  assert.deepEqual(sortMarkets(coins, 'change24h').map((coin) => coin.symbol), ['ETH', 'BTC', 'USDT']);
  assert.deepEqual(sortMarkets(coins, 'name').map((coin) => coin.symbol), ['BTC', 'ETH', 'USDT']);
  assert.equal(coins[0].symbol, 'BTC');
});

test('sparkline points span the box and keep the first and last value', () => {
  assert.equal(sparklinePoints([1, 3, 2], 100, 24, 2), '0.0,22.0 50.0,2.0 100.0,12.0');
  assert.equal(sparklinePoints([5, 5], 10, 24, 2), '0.0,22.0 10.0,22.0');
  assert.equal(sparklinePoints([5], 10, 24), '');

  const series = Array.from({ length: 168 }, (_, index) => index);
  const thinned = thin(series, 40);
  assert.equal(thinned.length, 40);
  assert.equal(thinned[0], 0);
  assert.equal(thinned.at(-1), 167);
  assert.deepEqual(thin([1, 2, 3], 40), [1, 2, 3]);
});

test('holdings survive a round trip and damaged entries are dropped', () => {
  const storage = fakeStorage();
  const holding = {
    id: 'crypto:bitcoin', kind: 'crypto', ref: 'bitcoin', name: 'Bitcoin', symbol: 'BTC', amount: 1, cost: null,
  };

  saveHoldings([holding], storage);
  assert.deepEqual(loadHoldings(storage), [holding]);

  const damaged = fakeStorage({
    'assettracker.holdings': JSON.stringify([holding, { id: 'x' }, null, { ...holding, amount: -1 }]),
  });
  assert.deepEqual(loadHoldings(damaged), [holding]);
  assert.deepEqual(loadHoldings(fakeStorage({ 'assettracker.holdings': '{not json' })), []);
});

test('settings fall back to defaults', () => {
  assert.equal(loadSettings(fakeStorage()).currency, 'EUR');
  const stored = fakeStorage({ 'assettracker.settings': JSON.stringify({ currency: 'XXX', sort: 'name' }) });
  assert.deepEqual(loadSettings(stored), { currency: 'EUR', sort: 'name', marketSort: 'rank' });
});
