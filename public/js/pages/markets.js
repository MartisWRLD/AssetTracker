import { formatCompactMoney, formatMoney, formatPercent, formatTime } from '../lib/format.js';
import { filterMarkets, sortMarkets } from '../lib/markets.js';
import { loadSettings, saveSettings } from '../lib/storage.js';
import { fetchTopCoins } from '../services/coingecko.js';
import { describeError, showAlert, showChange, showValue } from '../ui/feedback.js';
import { sparkline } from '../ui/sparkline.js';

const MAX_AGE = 60_000;

const byId = (id) => document.getElementById(id);

const page = {
  currency: byId('currency'),
  refresh: byId('refresh'),
  filters: byId('filters'),
  filter: byId('filter'),
  sort: byId('sort'),
  status: byId('status'),
  error: byId('error'),
  empty: byId('empty'),
  clearFilter: byId('clear-filter'),
  table: byId('markets'),
  rows: byId('market-rows'),
  rowTemplate: byId('market-row'),
};

let settings = loadSettings();
let coins = [];
let updatedAt = null;
let requests = 0;

function render() {
  const query = page.filter.value.trim();
  const visible = sortMarkets(filterMarkets(coins, query), settings.marketSort);
  const nothingMatches = coins.length > 0 && visible.length === 0;

  renderRows(visible);
  page.table.hidden = visible.length === 0;
  page.empty.hidden = !nothingMatches;
  if (coins.length > 0) page.status.textContent = describe(visible.length, query);
}

function describe(count, query) {
  if (query === '') {
    return `Showing ${count} assets. Prices in ${settings.currency} updated at ${formatTime(updatedAt)}.`;
  }
  if (count === 0) return `No asset matches “${query}”.`;
  return `Showing ${count} of ${coins.length} assets matching “${query}”.`;
}

function renderRows(visible) {
  const { currency } = settings;
  const fragment = document.createDocumentFragment();

  for (const coin of visible) {
    const tr = page.rowTemplate.content.firstElementChild.cloneNode(true);
    const cell = (name) => tr.querySelector(`[data-cell="${name}"]`);

    cell('rank').textContent = coin.rank ?? '';
    cell('name').textContent = coin.name;
    cell('symbol').textContent = coin.symbol;
    showValue(cell('price'), coin.price == null ? null : formatMoney(coin.price, currency));
    showPercent(cell('change24h'), coin.change24h);
    showPercent(cell('change7d'), coin.change7d);
    cell('trend').replaceChildren(sparkline(coin.trend));
    showValue(cell('market-cap'), coin.marketCap == null ? null : formatCompactMoney(coin.marketCap, currency));

    const add = cell('add');
    add.href = `index.html?${new URLSearchParams({ add: coin.id, name: coin.name, symbol: coin.symbol })}`;
    add.setAttribute('aria-label', `Add ${coin.name} to portfolio`);
    fragment.append(tr);
  }

  page.rows.replaceChildren(fragment);
}

function showPercent(element, percent) {
  showChange(element, percent ?? null, percent == null ? null : formatPercent(percent));
}

async function load({ fresh = false } = {}) {
  const request = ++requests;
  page.status.textContent = 'Loading prices…';
  page.error.replaceChildren();
  page.table.setAttribute('aria-busy', 'true');

  try {
    const loaded = await fetchTopCoins(settings.currency, { maxAge: fresh ? 0 : MAX_AGE });
    if (request !== requests) return;
    coins = loaded;
    updatedAt = new Date();
  } catch (error) {
    if (request !== requests) return;
    page.status.textContent = '';
    showAlert(page.error, describeError(error), () => {
      page.refresh.focus();
      load({ fresh: true });
    });
  }

  page.table.removeAttribute('aria-busy');
  render();
}

page.currency.addEventListener('change', () => {
  settings = { ...settings, currency: page.currency.value };
  saveSettings(settings);
  coins = [];
  render();
  load();
});

page.sort.addEventListener('change', () => {
  settings = { ...settings, marketSort: page.sort.value };
  saveSettings(settings);
  render();
});

page.filter.addEventListener('input', render);
page.filters.addEventListener('submit', (event) => event.preventDefault());
page.refresh.addEventListener('click', () => load({ fresh: true }));

page.clearFilter.addEventListener('click', () => {
  page.filter.value = '';
  render();
  page.filter.focus();
});

page.currency.value = settings.currency;
page.sort.value = settings.marketSort;
load();
