import { DISPLAY_CURRENCIES } from './currency.js';

const HOLDINGS_KEY = 'assettracker.holdings';
const SETTINGS_KEY = 'assettracker.settings';

const DEFAULT_SETTINGS = { currency: 'EUR', sort: 'value', marketSort: 'rank' };

export function loadHoldings(storage = localStorage) {
  const stored = read(storage, HOLDINGS_KEY);
  return Array.isArray(stored) ? stored.filter(isHolding) : [];
}

export function saveHoldings(holdings, storage = localStorage) {
  write(storage, HOLDINGS_KEY, holdings);
}

export function loadSettings(storage = localStorage) {
  const settings = { ...DEFAULT_SETTINGS, ...read(storage, SETTINGS_KEY) };
  if (!DISPLAY_CURRENCIES.includes(settings.currency)) settings.currency = DEFAULT_SETTINGS.currency;
  return settings;
}

export function saveSettings(settings, storage = localStorage) {
  write(storage, SETTINGS_KEY, settings);
}

function isHolding(item) {
  return (
    item !== null &&
    typeof item === 'object' &&
    typeof item.id === 'string' &&
    typeof item.ref === 'string' &&
    typeof item.name === 'string' &&
    typeof item.symbol === 'string' &&
    (item.kind === 'crypto' || item.kind === 'cash') &&
    Number.isFinite(item.amount) &&
    item.amount > 0 &&
    (item.cost === null || isCost(item.cost))
  );
}

function isCost(cost) {
  return typeof cost === 'object' && Number.isFinite(cost.perUnit) && typeof cost.currency === 'string';
}

function read(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}

function write(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full quota. The app keeps working, it just won't remember.
  }
}
