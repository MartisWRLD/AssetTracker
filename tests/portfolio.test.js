import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addHolding,
  createHolding,
  removeHolding,
  sortRows,
  summarise,
  updateHolding,
  valueHoldings,
} from '../public/js/lib/portfolio.js';

const rates = { EUR: 1, USD: 1.25, CHF: 0.8 };
const bitcoin = { kind: 'crypto', ref: 'bitcoin', name: 'Bitcoin', symbol: 'BTC' };
const ether = { kind: 'crypto', ref: 'ethereum', name: 'Ethereum', symbol: 'ETH' };
const dollars = { kind: 'cash', ref: 'USD', name: 'US Dollar', symbol: 'USD' };

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not close to ${expected}`);
}

test('adding a new asset appends it', () => {
  const holdings = addHolding([], createHolding(bitcoin, 0.5), rates);
  assert.deepEqual(holdings, [
    { id: 'crypto:bitcoin', kind: 'crypto', ref: 'bitcoin', name: 'Bitcoin', symbol: 'BTC', amount: 0.5, cost: null },
  ]);
});

test('adding an asset that is already held merges at the weighted average price', () => {
  const first = createHolding(bitcoin, 1, { perUnit: 30000, currency: 'EUR' });
  const second = createHolding(bitcoin, 3, { perUnit: 50000, currency: 'USD' });

  const [merged, ...rest] = addHolding([first], second, rates);

  assert.equal(rest.length, 0);
  assert.equal(merged.amount, 4);
  assert.equal(merged.cost.currency, 'EUR');
  close(merged.cost.perUnit, (30000 + 3 * 40000) / 4);
});

test('merging keeps the only known purchase price', () => {
  const priced = createHolding(bitcoin, 1, { perUnit: 30000, currency: 'EUR' });
  const unpriced = createHolding(bitcoin, 1);

  assert.deepEqual(addHolding([priced], unpriced, rates)[0].cost, priced.cost);
  assert.deepEqual(addHolding([unpriced], priced, rates)[0].cost, priced.cost);
});

test('update and remove leave other holdings alone', () => {
  const holdings = [createHolding(bitcoin, 1), createHolding(ether, 2)];

  assert.equal(updateHolding(holdings, 'crypto:ethereum', { amount: 5 })[1].amount, 5);
  assert.equal(updateHolding(holdings, 'crypto:ethereum', { amount: 5 })[0], holdings[0]);
  assert.deepEqual(removeHolding(holdings, 'crypto:bitcoin'), [holdings[1]]);
});

test('crypto holdings are valued from quotes, cash from exchange rates', () => {
  const holdings = [
    createHolding(bitcoin, 0.5, { perUnit: 30000, currency: 'EUR' }),
    createHolding(dollars, 1000),
  ];
  const quotes = { bitcoin: { price: 40000, change24h: 2 } };

  const [btc, usd] = valueHoldings(holdings, { quotes, rates, currency: 'EUR' });

  assert.equal(btc.value, 20000);
  assert.equal(btc.profit, 5000);
  close(btc.profitPct, 100 / 3);
  assert.equal(usd.price, 0.8);
  assert.equal(usd.value, 800);
  assert.equal(usd.change24h, null);
  close(btc.share + usd.share, 1);
  close(usd.share, 800 / 20800);
});

test('a purchase price is converted into the display currency', () => {
  const holdings = [createHolding(bitcoin, 2, { perUnit: 25000, currency: 'USD' })];
  const quotes = { bitcoin: { price: 32000, change24h: 0 } };

  const [row] = valueHoldings(holdings, { quotes, rates, currency: 'CHF' });

  close(row.costTotal, 2 * 25000 * (0.8 / 1.25));
});

test('a holding without a quote stays unpriced and out of the totals', () => {
  const holdings = [createHolding(bitcoin, 1), createHolding(ether, 2)];
  const quotes = { ethereum: { price: 2000, change24h: -50 } };

  const rows = valueHoldings(holdings, { quotes, rates, currency: 'EUR' });
  const totals = summarise(rows);

  assert.equal(rows[0].value, null);
  assert.equal(rows[0].share, null);
  assert.equal(rows[1].share, 1);
  assert.equal(totals.value, 4000);
  assert.equal(totals.pricedCount, 1);
});

test('cash in the display currency needs no exchange rates', () => {
  const euros = { kind: 'cash', ref: 'EUR', name: 'Euro', symbol: 'EUR' };
  const [row] = valueHoldings([createHolding(euros, 250)], { quotes: {}, rates: null, currency: 'EUR' });
  assert.equal(row.value, 250);
});

test('the summary derives the 24-hour change from each holding', () => {
  const rows = [
    { value: 1100, change24h: 10, costTotal: 800 },
    { value: 900, change24h: -10, costTotal: null },
    { value: 500, change24h: null, costTotal: null },
  ];

  const totals = summarise(rows);

  assert.equal(totals.value, 2500);
  close(totals.change24h, 100 - 100);
  close(totals.change24hPct, 0);
  assert.equal(totals.profit, 300);
  close(totals.profitPct, 37.5);
  assert.equal(totals.costedCount, 1);
});

test('an empty portfolio has no change and no profit', () => {
  assert.deepEqual(summarise([]), {
    value: 0,
    pricedCount: 0,
    costedCount: 0,
    change24h: null,
    change24hPct: null,
    profit: null,
    profitPct: null,
  });
});

test('rows sort by value with unpriced rows last, or by name', () => {
  const rows = [
    { name: 'Solana', value: null },
    { name: 'Bitcoin', value: 10 },
    { name: 'Ethereum', value: 30 },
  ];

  assert.deepEqual(sortRows(rows, 'value').map((row) => row.name), ['Ethereum', 'Bitcoin', 'Solana']);
  assert.deepEqual(sortRows(rows, 'name').map((row) => row.name), ['Bitcoin', 'Ethereum', 'Solana']);
  assert.equal(rows[0].name, 'Solana');
});
