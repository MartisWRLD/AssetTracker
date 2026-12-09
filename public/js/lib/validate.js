const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 50;

// Accepts "0.5" as well as "0,5". Returns null for an empty field and NaN for anything unreadable.
export function parseDecimal(input) {
  const text = String(input).trim().replace(/\s/g, '');
  if (text === '') return null;
  const normalised = text.includes('.') ? text : text.replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(normalised) ? Number(normalised) : NaN;
}

export function validateQuery(input) {
  const value = String(input).trim();
  if (value.length < MIN_QUERY_LENGTH) {
    return { error: `Enter at least ${MIN_QUERY_LENGTH} characters, for example "btc" or "euro".` };
  }
  if (value.length > MAX_QUERY_LENGTH) {
    return { error: `Use ${MAX_QUERY_LENGTH} characters or fewer.` };
  }
  return { value };
}

export function validateAmount(input) {
  const value = parseDecimal(input);
  if (value === null) return { error: 'Enter the amount you hold, for example 0.5.' };
  if (Number.isNaN(value)) return { error: 'The amount must be a number, for example 0.5 or 0,5.' };
  if (value <= 0) return { error: 'The amount must be greater than zero.' };
  return { value };
}

export function validateCost(input) {
  const value = parseDecimal(input);
  if (value === null) return { value: null };
  if (Number.isNaN(value)) {
    return { error: 'The purchase price must be a number, for example 250 or 0,75. Leave it empty if you don’t know it.' };
  }
  return { value };
}
