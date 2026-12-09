import { direction } from '../lib/format.js';

const ERROR_MESSAGES = {
  network: 'The data service could not be reached. Check your connection and try again.',
  timeout: 'The data service took too long to answer. Try again in a moment.',
  'rate-limit': 'Too many requests in a short time. Wait a minute, then try again.',
  server: 'The data service reported a problem. Try again later.',
};

export function describeError(error) {
  return ERROR_MESSAGES[error.reason] ?? 'Something went wrong while loading data. Try again.';
}

// Each input has a sibling paragraph with the id "<input id>-error" that it is described by.
export function setFieldError(input, message) {
  document.getElementById(`${input.id}-error`).textContent = message;
  input.setAttribute('aria-invalid', 'true');
}

export function clearFieldError(input) {
  document.getElementById(`${input.id}-error`).textContent = '';
  input.removeAttribute('aria-invalid');
}

export function showAlert(box, message, onRetry) {
  const text = document.createElement('p');
  text.textContent = message;
  box.replaceChildren(text);

  if (onRetry) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button button--small';
    button.textContent = 'Try again';
    button.addEventListener('click', onRetry);
    box.append(button);
  }
}

export function showValue(element, text) {
  delete element.dataset.direction;
  if (text !== null) {
    element.textContent = text;
    return;
  }
  element.replaceChildren(decorative('–'), screenReaderOnly('Not available'));
}

// Rising and falling values get an arrow and a sign in addition to their colour.
export function showChange(element, value, text) {
  if (value === null) {
    showValue(element, null);
    return;
  }
  const trend = direction(value);
  element.dataset.direction = trend;
  element.replaceChildren(text);
  if (trend !== 'flat') {
    element.prepend(decorative(trend === 'up' ? '▲ ' : '▼ '));
  }
}

function decorative(text) {
  const span = document.createElement('span');
  span.textContent = text;
  span.setAttribute('aria-hidden', 'true');
  return span;
}

function screenReaderOnly(text) {
  const span = document.createElement('span');
  span.textContent = text;
  span.className = 'visually-hidden';
  return span;
}
