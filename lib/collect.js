/**
 * Host-side collection for the corner glance. Account credentials stay in
 * this process; the browser receives only categorized status and amounts.
 */
import {
  BEIJING_OFFSET_SECONDS,
  GlanceError,
  beijingCalendar,
  errorCode,
  readPublicBalance,
  readSpend,
  readSummary,
  unwrapPlatform,
} from './usage.js';

const API_KEY_REF = 'DEEPSEEK_API_KEY';
const PUBLIC_BALANCE_URL = 'https://api.deepseek.com/user/balance';
const REQUEST_TIMEOUT_MS = 15000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const USER_AGENT = 'DSH-BalanceGlance/1.0';

/**
 * @param {Response} response
 */
async function readJsonBody(response) {
  let text;
  try {
    text = await response.text();
  } catch (error) {
    if (error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new GlanceError('timeout');
    }
    throw new GlanceError('network');
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_RESPONSE_BYTES) throw new GlanceError('protocol');
  if (text === '') return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new GlanceError('protocol');
  }
}

/**
 * @param {typeof fetch} fetchImpl
 * @param {string} url
 * @param {Record<string,string>} headers
 */
async function getJson(fetchImpl, url, headers) {
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new GlanceError('timeout');
    }
    throw new GlanceError('network');
  }
  if (!response.ok) {
    await response.body?.cancel?.().catch?.(() => {});
    if (response.status === 401 || response.status === 403) throw new GlanceError('auth');
    throw new GlanceError('upstream');
  }
  return readJsonBody(response);
}

/**
 * The same client identity headers DSH's account service sends alongside the
 * Host-only grant. `session.requestHeaders` contains deployment headers owned
 * by DSH; the token itself is added only here and never leaves the Host.
 * @param {{requestHeaders?: Record<string,string>, token: string}} session
 */
function platformHeaders(session) {
  const headers = {};
  if (session.requestHeaders && typeof session.requestHeaders === 'object') {
    for (const [key, value] of Object.entries(session.requestHeaders)) {
      if (typeof value === 'string') headers[key.toLowerCase()] = value;
    }
  }
  const version = String(process.env.DSH_CLIENT_VERSION || process.env.DSH_VERSION || '0.3.0');
  const isDesktop = process.env.DSH_PROFILE === 'desktop';
  const platform = isDesktop
    ? process.platform === 'win32'
      ? 'desktop-win'
      : process.platform === 'darwin' ? 'desktop-mac' : 'desktop-linux'
    : 'web';
  Object.assign(headers, {
    'accept': 'application/json',
    'x-client-bundle-id': '',
    'x-client-platform': platform,
    'x-client-version': version,
    'x-client-locale': 'zh_CN',
    'x-client-timezone-offset': String(-new Date().getTimezoneOffset() * 60),
    'x-dsh-auth-token': session.token,
  });
  return headers;
}

/**
 * Query official wallet balances and current spend using DSH's stored
 * DeepSeek account session. Returns null only when no account is stored.
 * @param {any} account
 * @param {typeof fetch} fetchImpl
 * @param {Date} now
 */
async function collectFromAccount(account, fetchImpl, now) {
  let state;
  try {
    state = await account.getState();
  } catch {
    throw new GlanceError('internal');
  }
  if (!state || state.status !== 'credential-stored') return null;
  if (typeof account.getPlatformSession !== 'function') throw new GlanceError('internal');

  let session;
  try {
    session = await account.getPlatformSession();
  } catch {
    throw new GlanceError('auth');
  }
  if (!session || typeof session.token !== 'string' || session.token.trim() === ''
    || typeof session.origin !== 'string') {
    throw new GlanceError('auth');
  }
  let origin;
  try {
    const url = new URL(session.origin);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new GlanceError('internal');
    origin = url.origin;
  } catch (error) {
    if (error instanceof GlanceError) throw error;
    throw new GlanceError('internal');
  }

  const range = beijingCalendar(now);
  const query = `?start=${range.monthStartSec}&end=${range.nextMonthStartSec}&tz=${BEIJING_OFFSET_SECONDS}`;
  const headers = {
    ...platformHeaders(session),
    origin,
    referer: `${origin}/usage`,
    'user-agent': USER_AGENT,
  };
  const summaryUrl = `${origin}/api/v0/users/get_user_summary`;
  const costUrl = `${origin}/api/v0/usage/by_api_key/cost${query}`;
  const [summaryResult, costResult] = await Promise.allSettled([
    getJson(fetchImpl, summaryUrl, headers),
    getJson(fetchImpl, costUrl, headers),
  ]);
  if (summaryResult.status === 'rejected') throw summaryResult.reason;

  const summary = readSummary(unwrapPlatform(summaryResult.value));
  const payload = {
    ok: true,
    source: 'account',
    updatedAt: now.toISOString(),
    month: range.monthKey,
    balance: summary,
    spend: { currency: summary.currency, today: null, month: null },
    usageError: null,
  };
  try {
    if (costResult.status === 'rejected') throw costResult.reason;
    const spend = readSpend(unwrapPlatform(costResult.value), range, summary.currency);
    payload.spend = spend;
  } catch (error) {
    // The balance remains useful if the private usage endpoint fails or changes.
    payload.usageError = errorCode(error, 'unknown');
  }
  return payload;
}

/**
 * Balance-only fallback for a profile with an API key but no signed-in DSH
 * account. The public API key endpoint has no official spend data.
 * @param {any} credentials
 * @param {typeof fetch} fetchImpl
 * @param {Date} now
 */
async function collectFromApiKey(credentials, fetchImpl, now) {
  if (!credentials || typeof credentials.resolve !== 'function') return null;
  let credential;
  try {
    credential = await credentials.resolve(API_KEY_REF);
  } catch {
    return null;
  }
  if (!credential || typeof credential.value !== 'string' || credential.value.trim() === '') return null;

  let body;
  try {
    body = await getJson(fetchImpl, PUBLIC_BALANCE_URL, {
      accept: 'application/json',
      authorization: `Bearer ${credential.value.trim()}`,
    });
  } catch (error) {
    if (error instanceof GlanceError && error.code === 'auth') throw new GlanceError('api-key-auth');
    throw error;
  }
  const balance = readPublicBalance(body);
  return {
    ok: true,
    source: 'api-key',
    updatedAt: now.toISOString(),
    month: null,
    balance,
    spend: null,
    usageError: 'no-account',
  };
}

/**
 * Collect one complete status payload. A stored DSH DeepSeek account is
 * preferred; an API key supplies balance-only data when no account is stored.
 * @param {{account?: any, credentials?: any, fetchImpl?: typeof fetch, now?: Date}} [options]
 */
export async function collectStatus({ account, credentials, fetchImpl = fetch, now = new Date() } = {}) {
  if (account) {
    const result = await collectFromAccount(account, fetchImpl, now);
    if (result !== null) return result;
  }
  const fallback = await collectFromApiKey(credentials, fetchImpl, now);
  if (fallback !== null) return fallback;
  throw new GlanceError('no-account');
}

export { GlanceError, errorCode };
