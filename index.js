/**
 * Host half of Balance Glance: one authenticated, read-only loopback route
 * that returns sanitized balance and spend totals to the DSH page.
 */
import { collectStatus, errorCode } from './lib/collect.js';

export const inject = ['webServer'];

const STATUS_ROUTE = '/dsh-balance-glance/status';
const CACHE_TTL_MS = 10000;
const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

function httpStatusFor(code) {
  if (code === 'no-account') return 503;
  if (code === 'auth' || code === 'api-key-auth') return 401;
  if (code === 'timeout') return 504;
  if (code === 'network' || code === 'upstream' || code === 'protocol') return 502;
  return 500;
}

export function apply(ctx) {
  let cached = null;
  let inFlight = null;

  /**
   * Concurrent browser polls share one upstream refresh. Successful results
   * live for a few seconds so a page reload does not spam DeepSeek Platform.
   * @param {boolean} force
   */
  function load(force) {
    if (!force && cached !== null && Date.now() - cached.at < CACHE_TTL_MS) {
      return Promise.resolve(cached.payload);
    }
    if (inFlight !== null) return inFlight;
    const account = typeof ctx.get === 'function' ? ctx.get('deepseekAccount') : undefined;
    const credentials = typeof ctx.get === 'function' ? ctx.get('credentials') : undefined;
    const request = collectStatus({ account, credentials })
      .then(payload => {
        cached = { at: Date.now(), payload };
        return payload;
      })
      .finally(() => {
        if (inFlight === request) inFlight = null;
      });
    inFlight = request;
    return request;
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: STATUS_ROUTE,
    auth: 'required',
    resource: async request => {
      let force = false;
      try {
        force = new URL(request.url).searchParams.get('refresh') === '1';
      } catch {
        force = false;
      }
      try {
        return jsonResponse(200, await load(force));
      } catch (error) {
        const code = errorCode(error, 'internal');
        if (code === 'internal') console.error('[balance-glance] status request failed');
        return jsonResponse(httpStatusFor(code), { ok: false, error: { code } });
      }
    },
  }), 'balance-glance: status route');
}
