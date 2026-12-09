import { convert } from './currency.js';

export function holdingId(kind, ref) {
  return `${kind}:${ref}`;
}

// `cost` is either null or { perUnit, currency }.
export function createHolding({ kind, ref, name, symbol }, amount, cost = null) {
  return { id: holdingId(kind, ref), kind, ref, name, symbol, amount, cost };
}

export function addHolding(holdings, incoming, rates) {
  const existing = holdings.find((holding) => holding.id === incoming.id);
  if (!existing) return [...holdings, incoming];

  const merged = {
    ...existing,
    amount: existing.amount + incoming.amount,
    cost: mergeCost(existing, incoming, rates),
  };
  return holdings.map((holding) => (holding.id === merged.id ? merged : holding));
}

// Two purchases of the same asset become one holding at the weighted average price.
// If only one of them has a price, that price is assumed for the whole position.
function mergeCost(first, second, rates) {
  if (!first.cost || !second.cost) return first.cost ?? second.cost;

  const secondPerUnit = convert(second.cost.perUnit, second.cost.currency, first.cost.currency, rates);
  if (secondPerUnit === null) return first.cost;

  const spent = first.amount * first.cost.perUnit + second.amount * secondPerUnit;
  return { perUnit: spent / (first.amount + second.amount), currency: first.cost.currency };
}

export function updateHolding(holdings, id, changes) {
  return holdings.map((holding) => (holding.id === id ? { ...holding, ...changes } : holding));
}

export function removeHolding(holdings, id) {
  return holdings.filter((holding) => holding.id !== id);
}

// Turns stored holdings into table rows priced in `currency`.
// `quotes` maps a coin id to { price, change24h }; a missing quote leaves the row unpriced.
export function valueHoldings(holdings, { quotes, rates, currency }) {
  const rows = holdings.map((holding) => {
    const quote = holding.kind === 'cash' ? cashQuote(holding.ref, currency, rates) : quotes[holding.ref];
    const price = quote?.price ?? null;
    const value = price === null ? null : price * holding.amount;
    const costPerUnit = holding.cost
      ? convert(holding.cost.perUnit, holding.cost.currency, currency, rates)
      : null;
    const costTotal = costPerUnit === null ? null : costPerUnit * holding.amount;
    const profit = value === null || costTotal === null ? null : value - costTotal;

    return {
      ...holding,
      price,
      value,
      change24h: quote?.change24h ?? null,
      costTotal,
      profit,
      profitPct: profit === null || costTotal === 0 ? null : (profit / costTotal) * 100,
    };
  });

  const total = rows.reduce((sum, row) => sum + (row.value ?? 0), 0);
  return rows.map((row) => ({
    ...row,
    share: row.value === null || total === 0 ? null : row.value / total,
  }));
}

function cashQuote(code, currency, rates) {
  return { price: convert(1, code, currency, rates), change24h: null };
}

export function summarise(rows) {
  const priced = rows.filter((row) => row.value !== null);
  const costed = priced.filter((row) => row.costTotal !== null);

  const value = sum(priced, (row) => row.value);
  const dayAgo = sum(priced, valueDayAgo);
  const cost = sum(costed, (row) => row.costTotal);
  const profit = costed.length > 0 ? sum(costed, (row) => row.value) - cost : null;

  return {
    value,
    pricedCount: priced.length,
    costedCount: costed.length,
    change24h: priced.length > 0 ? value - dayAgo : null,
    change24hPct: dayAgo > 0 ? ((value - dayAgo) / dayAgo) * 100 : null,
    profit,
    profitPct: cost > 0 ? (profit / cost) * 100 : null,
  };
}

function valueDayAgo(row) {
  if (row.change24h === null || row.change24h <= -100) return row.value;
  return row.value / (1 + row.change24h / 100);
}

function sum(rows, pick) {
  return rows.reduce((total, row) => total + pick(row), 0);
}

const descending = (key) => (a, b) => (b[key] ?? -Infinity) - (a[key] ?? -Infinity);

const SORTERS = {
  value: descending('value'),
  change: descending('change24h'),
  profit: descending('profit'),
  name: (a, b) => a.name.localeCompare(b.name),
};

export function sortRows(rows, key) {
  return [...rows].sort(SORTERS[key] ?? SORTERS.value);
}
