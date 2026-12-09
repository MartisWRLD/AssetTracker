const TIMEOUT_MS = 10_000;
const CACHE_PREFIX = 'assettracker.cache.';

// `reason` is one of 'network', 'timeout', 'rate-limit' or 'server'.
export class ApiError extends Error {
  constructor(reason, status = null) {
    super(`Request failed (${reason})`);
    this.name = 'ApiError';
    this.reason = reason;
    this.status = status;
  }
}

// Answers younger than `maxAge` milliseconds come from sessionStorage, which keeps
// the app inside the rate limits of the free APIs when moving between pages.
export async function getJson(url, { maxAge = 0 } = {}) {
  const cached = readCache(url, maxAge);
  if (cached !== null) return cached;

  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw new ApiError(error.name === 'TimeoutError' ? 'timeout' : 'network');
  }

  if (response.status === 429) throw new ApiError('rate-limit', 429);
  if (!response.ok) throw new ApiError('server', response.status);

  const data = await response.json();
  writeCache(url, data);
  return data;
}

function readCache(url, maxAge) {
  if (maxAge <= 0) return null;
  try {
    const entry = JSON.parse(sessionStorage.getItem(CACHE_PREFIX + url));
    return entry && Date.now() - entry.savedAt < maxAge ? entry.data : null;
  } catch {
    return null;
  }
}

function writeCache(url, data) {
  try {
    sessionStorage.setItem(CACHE_PREFIX + url, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Storage is full or unavailable. The next request simply goes to the network again.
  }
}
