import { matchCurrencies } from '../lib/currency.js';
import { formatAmount, formatMoney, formatPercent, formatShare, formatTime } from '../lib/format.js';
import {
  addHolding,
  createHolding,
  holdingId,
  removeHolding,
  sortRows,
  summarise,
  updateHolding,
  valueHoldings,
} from '../lib/portfolio.js';
import { loadHoldings, loadSettings, saveHoldings, saveSettings } from '../lib/storage.js';
import { validateAmount, validateCost, validateQuery } from '../lib/validate.js';
import { fetchQuotes, searchCoins } from '../services/coingecko.js';
import { fetchRates } from '../services/frankfurter.js';
import { clearFieldError, describeError, setFieldError, showAlert, showChange, showValue } from '../ui/feedback.js';

const QUOTE_MAX_AGE = 60_000;
const COIN_ID = /^[\w.-]{1,100}$/;

const byId = (id) => document.getElementById(id);

const page = {
  currency: byId('currency'),
  refresh: byId('refresh'),
  status: byId('status'),
  error: byId('error'),
  totalValue: byId('total-value'),
  totalChange: byId('total-change'),
  totalProfit: byId('total-profit'),
  profitNote: byId('profit-note'),
  holdingsHeading: byId('holdings-heading'),
  sort: byId('sort'),
  notice: byId('notice'),
  empty: byId('empty'),
  table: byId('holdings'),
  rows: byId('holding-rows'),
  rowTemplate: byId('holding-row'),
  formHeading: byId('form-heading'),
  searchForm: byId('search-form'),
  query: byId('query'),
  searchStatus: byId('search-status'),
  searchError: byId('search-error'),
  holdingForm: byId('holding-form'),
  choices: byId('choices'),
  choiceList: byId('choice-list'),
  choiceTemplate: byId('choice'),
  amount: byId('amount'),
  cost: byId('cost'),
  costCurrency: byId('cost-currency'),
  save: byId('save'),
  cancel: byId('cancel'),
};

let holdings = loadHoldings();
let settings = loadSettings();
let quotes = {};
let rates = null;
let candidates = [];
let editingId = null;
let costCurrency = settings.currency;
let priceRequests = 0;
let searchRequests = 0;

// Rendering

function render() {
  const { currency } = settings;
  const rows = sortRows(valueHoldings(holdings, { quotes, rates, currency }), settings.sort);

  renderSummary(summarise(rows));
  renderRows(rows);
  page.empty.hidden = holdings.length > 0;
  page.table.hidden = holdings.length === 0;
}

function renderSummary(totals) {
  const { currency } = settings;
  const waitingForPrices = holdings.length > 0 && totals.pricedCount === 0;

  showValue(page.totalValue, waitingForPrices ? null : formatMoney(totals.value, currency));
  showChange(page.totalChange, totals.change24h, moneyWithPercent(totals.change24h, totals.change24hPct));
  showChange(page.totalProfit, totals.profit, moneyWithPercent(totals.profit, totals.profitPct));

  const partial = totals.costedCount > 0 && totals.costedCount < totals.pricedCount;
  page.profitNote.textContent = partial ? ` · ${totals.costedCount} of ${totals.pricedCount} holdings` : '';
}

function renderRows(rows) {
  const { currency } = settings;
  const fragment = document.createDocumentFragment();

  for (const row of rows) {
    const tr = page.rowTemplate.content.firstElementChild.cloneNode(true);
    const cell = (name) => tr.querySelector(`[data-cell="${name}"]`);

    tr.dataset.id = row.id;
    cell('name').textContent = row.name;
    cell('symbol').textContent = row.kind === 'cash' ? 'Cash' : row.symbol;
    cell('amount').textContent = formatAmount(row.amount);
    showValue(cell('price'), row.price === null ? null : formatMoney(row.price, currency));
    showChange(cell('change'), row.change24h, row.change24h === null ? null : formatPercent(row.change24h));
    showValue(cell('value'), row.value === null ? null : formatMoney(row.value, currency));
    showValue(cell('share'), row.share === null ? null : formatShare(row.share));
    cell('share-bar').style.width = `${(row.share ?? 0) * 100}%`;
    showChange(cell('profit'), row.profit, moneyWithPercent(row.profit, row.profitPct));

    tr.querySelector('[data-action="edit"]').setAttribute('aria-label', `Edit ${row.name}`);
    tr.querySelector('[data-action="remove"]').setAttribute('aria-label', `Remove ${row.name}`);
    fragment.append(tr);
  }

  page.rows.replaceChildren(fragment);
}

function moneyWithPercent(value, percent) {
  if (value === null) return null;
  const money = formatMoney(value, settings.currency, undefined, { signed: true });
  return percent === null ? money : `${money} (${formatPercent(percent)})`;
}

function showNotice(message, action) {
  const text = document.createElement('p');
  text.textContent = message;
  page.notice.replaceChildren(text);
  if (!action) return null;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button button--small';
  button.textContent = action.label;
  button.addEventListener('click', action.run);
  page.notice.append(button);
  return button;
}

// Prices

async function loadPrices({ fresh = false } = {}) {
  const request = ++priceRequests;
  const coinIds = holdings.filter((holding) => holding.kind === 'crypto').map((holding) => holding.ref);

  page.status.textContent = 'Loading prices…';
  page.error.replaceChildren();
  page.table.setAttribute('aria-busy', 'true');

  const [quoteResult, rateResult] = await Promise.allSettled([
    fetchQuotes(coinIds, settings.currency, { maxAge: fresh ? 0 : QUOTE_MAX_AGE }),
    fetchRates(),
  ]);
  if (request !== priceRequests) return;

  if (quoteResult.status === 'fulfilled') quotes = quoteResult.value;
  if (rateResult.status === 'fulfilled') rates = rateResult.value;
  page.table.removeAttribute('aria-busy');
  render();

  const failed = [quoteResult, rateResult].find((result) => result.status === 'rejected');
  if (failed) {
    page.status.textContent = '';
    showAlert(page.error, describeError(failed.reason), () => {
      page.refresh.focus();
      loadPrices({ fresh: true });
    });
  } else if (holdings.length === 0) {
    page.status.textContent = 'No holdings to price yet.';
  } else {
    page.status.textContent = `Prices in ${settings.currency} updated at ${formatTime(new Date())}.`;
  }
}

function commit(nextHoldings) {
  holdings = nextHoldings;
  saveHoldings(holdings);
  render();
}

// Search

async function search(event) {
  event.preventDefault();

  const query = validateQuery(page.query.value);
  if (query.error) {
    setFieldError(page.query, query.error);
    page.query.focus();
    return;
  }
  clearFieldError(page.query);

  const request = ++searchRequests;
  page.searchError.replaceChildren();
  page.searchStatus.textContent = 'Searching…';

  let coins;
  try {
    coins = await searchCoins(query.value);
  } catch (error) {
    if (request !== searchRequests) return;
    page.searchStatus.textContent = '';
    showAlert(page.searchError, describeError(error));
    return;
  }
  if (request !== searchRequests) return;

  const currencies = matchCurrencies(query.value, Object.keys(rates ?? {}), document.documentElement.lang);
  const found = [...currencies, ...coins];

  if (found.length === 0) {
    page.holdingForm.hidden = true;
    page.searchStatus.textContent =
      `Nothing found for “${query.value}”. Check the spelling or try the ticker symbol.`;
    return;
  }

  showChoices(found);
  const results = found.length === 1 ? '1 result' : `${found.length} results`;
  page.searchStatus.textContent = `${results} for “${query.value}”. Choose one and enter the amount you hold.`;
}

function showChoices(assets) {
  candidates = assets;

  const labels = assets.map((asset, index) => {
    const label = page.choiceTemplate.content.firstElementChild.cloneNode(true);
    const radio = label.querySelector('input');
    const held = holdings.find((holding) => holding.id === holdingId(asset.kind, asset.ref));

    radio.value = holdingId(asset.kind, asset.ref);
    radio.checked = index === 0;
    label.querySelector('[data-cell="name"]').textContent = asset.name;
    label.querySelector('[data-cell="meta"]').textContent = [
      asset.symbol,
      asset.kind === 'cash' ? 'Cash' : 'Crypto',
      held ? `you hold ${formatAmount(held.amount)}` : null,
    ].filter(Boolean).join(' · ');
    return label;
  });

  page.choiceList.replaceChildren(...labels);
  page.holdingForm.hidden = false;
}

// Adding and editing

function submitHolding(event) {
  event.preventDefault();

  const amount = validateAmount(page.amount.value);
  const cost = validateCost(page.cost.value);
  showValidation(page.amount, amount);
  showValidation(page.cost, cost);

  if (amount.error || cost.error) {
    (amount.error ? page.amount : page.cost).focus();
    return;
  }

  const price = cost.value === null ? null : { perUnit: cost.value, currency: costCurrency };

  if (editingId) {
    const edited = holdings.find((holding) => holding.id === editingId);
    commit(updateHolding(holdings, editingId, { amount: amount.value, cost: price }));
    showNotice(`Updated ${edited.name}.`);
  } else {
    const chosen = page.choiceList.querySelector('input:checked').value;
    const asset = candidates.find((candidate) => holdingId(candidate.kind, candidate.ref) === chosen);
    const alreadyHeld = holdings.some((holding) => holding.id === chosen);
    const added = `${formatAmount(amount.value)} ${asset.symbol}`;

    commit(addHolding(holdings, createHolding(asset, amount.value, price), rates));
    showNotice(alreadyHeld ? `Added ${added} to your existing ${asset.name} holding.` : `Added ${added}.`);
    if (asset.kind === 'crypto' && !quotes[asset.ref]) loadPrices();
  }

  resetForm();
  page.holdingsHeading.focus();
}

function showValidation(input, result) {
  if (result.error) setFieldError(input, result.error);
  else clearFieldError(input);
}

function startEdit(id) {
  const holding = holdings.find((item) => item.id === id);
  resetForm();

  editingId = id;
  page.formHeading.textContent = `Edit ${holding.name}`;
  page.save.textContent = 'Save changes';
  page.searchForm.hidden = true;
  page.choices.hidden = true;
  page.holdingForm.hidden = false;

  page.amount.value = String(holding.amount);
  if (holding.cost) {
    page.cost.value = String(Number(holding.cost.perUnit.toFixed(8)));
    setCostCurrency(holding.cost.currency);
  }
  page.amount.focus();
}

// A purchase price is stored in the currency it was entered in, which the hint below the field names.
function setCostCurrency(code) {
  costCurrency = code;
  page.costCurrency.textContent = code;
}

function resetForm() {
  editingId = null;
  candidates = [];
  searchRequests += 1;

  page.formHeading.textContent = 'Add a holding';
  page.save.textContent = 'Add holding';
  setCostCurrency(settings.currency);
  page.searchForm.reset();
  page.holdingForm.reset();
  page.searchForm.hidden = false;
  page.choices.hidden = false;
  page.holdingForm.hidden = true;
  page.choiceList.replaceChildren();
  page.searchStatus.textContent = '';
  page.searchError.replaceChildren();
  for (const input of [page.query, page.amount, page.cost]) clearFieldError(input);
}

function cancel() {
  const editButton = editingId
    ? page.rows.querySelector(`tr[data-id="${CSS.escape(editingId)}"] [data-action="edit"]`)
    : null;
  resetForm();
  (editButton ?? page.query).focus();
}

function remove(id) {
  const removed = holdings.find((holding) => holding.id === id);
  const before = holdings;
  if (editingId === id) resetForm();

  commit(removeHolding(holdings, id));
  const undo = showNotice(`Removed ${removed.name}.`, {
    label: 'Undo',
    run: () => {
      commit(before);
      showNotice(`Restored ${removed.name}.`);
      page.holdingsHeading.focus();
    },
  });
  undo.focus();
}

// The Markets page links here with ?add=<coin id>&name=…&symbol=… to start a new holding.
function prefillFromUrl() {
  const params = new URLSearchParams(location.search);
  const ref = params.get('add');
  if (!ref) return;
  history.replaceState(null, '', location.pathname);
  if (!COIN_ID.test(ref)) return;

  const asset = {
    kind: 'crypto',
    ref,
    name: params.get('name') || ref,
    symbol: (params.get('symbol') || ref).toUpperCase(),
  };
  showChoices([asset]);
  page.searchStatus.textContent = `${asset.name} is selected. Enter the amount you hold.`;
  page.amount.focus();
}

// Events

page.currency.addEventListener('change', () => {
  settings = { ...settings, currency: page.currency.value };
  saveSettings(settings);
  if (!editingId) setCostCurrency(settings.currency);
  quotes = {};
  render();
  loadPrices();
});

page.sort.addEventListener('change', () => {
  settings = { ...settings, sort: page.sort.value };
  saveSettings(settings);
  render();
});

page.rows.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { id } = button.closest('tr').dataset;
  if (button.dataset.action === 'edit') startEdit(id);
  else remove(id);
});

page.refresh.addEventListener('click', () => loadPrices({ fresh: true }));
page.searchForm.addEventListener('submit', search);
page.holdingForm.addEventListener('submit', submitHolding);
page.cancel.addEventListener('click', cancel);

page.currency.value = settings.currency;
page.sort.value = settings.sort;
setCostCurrency(settings.currency);
render();
prefillFromUrl();
loadPrices();
