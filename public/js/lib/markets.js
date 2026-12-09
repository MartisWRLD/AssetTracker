export function filterMarkets(coins, query) {
  const needle = query.trim().toLowerCase();
  if (needle === '') return coins;
  return coins.filter(
    (coin) => coin.name.toLowerCase().includes(needle) || coin.symbol.toLowerCase().includes(needle),
  );
}

const descending = (key) => (a, b) => (b[key] ?? -Infinity) - (a[key] ?? -Infinity);

const SORTERS = {
  rank: (a, b) => a.rank - b.rank,
  price: descending('price'),
  change24h: descending('change24h'),
  change7d: descending('change7d'),
  name: (a, b) => a.name.localeCompare(b.name),
};

export function sortMarkets(coins, key) {
  return [...coins].sort(SORTERS[key] ?? SORTERS.rank);
}

export function thin(values, maxPoints) {
  if (values.length <= maxPoints) return values;
  const step = (values.length - 1) / (maxPoints - 1);
  return Array.from({ length: maxPoints }, (_, index) => values[Math.round(index * step)]);
}

// Maps a price series onto a width × height box, leaving `padding` free above and below the line.
export function sparklinePoints(values, width, height, padding = 2) {
  if (values.length < 2) return '';
  const low = Math.min(...values);
  const range = Math.max(...values) - low || 1;
  const stepX = width / (values.length - 1);
  const drawable = height - padding * 2;

  return values
    .map((value, index) => {
      const x = index * stepX;
      const y = padding + drawable - ((value - low) / range) * drawable;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}
