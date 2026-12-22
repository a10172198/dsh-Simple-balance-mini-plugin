import test from 'node:test';
import assert from 'node:assert/strict';

import { collectStatus, errorCode } from '../lib/collect.js';
import { beijingCalendar } from '../lib/usage.js';

const NOW = new Date('2026-12-18T14:00:00.000Z');
const RANGE = beijingCalendar(NOW);
const YESTERDAY = RANGE.dayStartSec - 86400;

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) };
}

function envelope(bizData) {
  return { code: 0, data: { biz_code: 0, biz_data: bizData } };
}

const SUMMARY = envelope({
  normal_wallets: [{ currency: 'CNY', balance: '80.0000000000000000' }],
  bonus_wallets: [{ currency: 'CNY', balance: '4.59' }],
  total_costs: [{ currency: 'CNY', amount: '386.79681294' }],
});

const COST = envelope({
  start: RANGE.monthStartSec,
  end: RANGE.nextMonthStartSec,
  bucket: 86400,
  data: [{
    currency: 'CNY',
    series: [{
      api_key: { tracking_id: 'key-id', name: 'Test', sensitive_id: 'sk-test****', valid: true },
      model: 'deepseek-flash',
      buckets: [
        { time: YESTERDAY, cost: '2.00000000' },
        { time: RANGE.dayStartSec, cost: '31.70000000' },
        { time: RANGE.dayStartSec + 3600, cost: '3.12000000' },
      ],
    }],
  }],
});

function fakeAccount() {
  return {
    getState: async () => ({
      status: 'credential-stored',
      links: {
        usageUrl: 'https://platform.deepseek.com/usage',
        topUpUrl: 'https://platform.deepseek.com/top_up',
      },
    }),
    getPlatformSession: async () => ({
      origin: 'https://platform.deepseek.com',
      token: 'top-secret-platform-grant',
      requestHeaders: { cookie: 'deployment=value' },
    }),
  };
}

function fakeFetch(responses) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), headers: init.headers });
    for (const [needle, response] of responses) {
      if (String(url).includes(needle)) {
        return typeof response === 'function' ? response(url, init) : response;
      }
    }
    return jsonResponse({ code: 0, data: { biz_code: 0, biz_data: {} } });
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

test('collectStatus gets balance, today, and month from the DSH account session', async () => {
  const fetchImpl = fakeFetch([
    ['/api/v0/users/get_user_summary', jsonResponse(SUMMARY)],
    ['/api/v0/usage/by_api_key/cost', jsonResponse(COST)],
  ]);
  const payload = await collectStatus({ account: fakeAccount(), fetchImpl, now: NOW });

  assert.equal(payload.ok, true);
  assert.equal(payload.source, 'account');
  assert.equal(payload.month, '2026-12');
  assert.deepEqual(payload.balance, { currency: 'CNY', toppedUp: 80, bonus: 4.59, total: 84.59 });
  assert.deepEqual(payload.spend, { currency: 'CNY', today: 34.82, month: 36.82 });
  assert.equal(payload.usageError, null);
  assert.equal(payload.updatedAt, NOW.toISOString());

  assert.equal(fetchImpl.calls.length, 2);
  for (const call of fetchImpl.calls) {
    assert.equal(call.headers['x-dsh-auth-token'], 'top-secret-platform-grant');
    assert.equal(call.headers.cookie, 'deployment=value');
    assert.equal(typeof call.headers['x-client-version'], 'string');
    assert.equal(typeof call.headers['x-client-platform'], 'string');
  }
  const costCall = fetchImpl.calls.find(call => call.url.includes('/cost'));
  assert.match(costCall.url, new RegExp(`\\?start=${RANGE.monthStartSec}&end=${RANGE.nextMonthStartSec}&tz=28800$`));
  assert.ok(!JSON.stringify(payload).includes('top-secret-platform-grant'));
  assert.ok(!JSON.stringify(payload).includes('sk-test'));
});

test('balance stays available when the private cost endpoint fails', async () => {
  const fetchImpl = fakeFetch([
    ['/api/v0/users/get_user_summary', jsonResponse(SUMMARY)],
    ['/api/v0/usage/by_api_key/cost', jsonResponse({ code: 0, data: {} }, 500)],
  ]);
  const payload = await collectStatus({ account: fakeAccount(), fetchImpl, now: NOW });
  assert.equal(payload.ok, true);
  assert.deepEqual(payload.balance, { currency: 'CNY', toppedUp: 80, bonus: 4.59, total: 84.59 });
  assert.deepEqual(payload.spend, { currency: 'CNY', today: null, month: null });
  assert.equal(payload.usageError, 'upstream');
});

test('a rejected platform grant is classified as an auth error', async () => {
  const fetchImpl = fakeFetch([
    ['/api/v0/users/get_user_summary', jsonResponse({ code: 40003, data: { biz_code: 40003 } })],
  ]);
  await assert.rejects(
    () => collectStatus({ account: fakeAccount(), fetchImpl, now: NOW }),
    error => errorCode(error) === 'auth',
  );
});

test('an unreadable stored account session is not treated as signed out', async () => {
  const credentials = { resolve: async () => ({ value: 'sk-test-key' }) };
  const fetchImpl = fakeFetch([]);
  await assert.rejects(
    () => collectStatus({
      account: {
        getState: async () => ({ status: 'credential-stored', links: {} }),
        getPlatformSession: async () => { throw new Error('session read failed'); },
      },
      credentials,
      fetchImpl,
      now: NOW,
    }),
    error => errorCode(error) === 'auth',
  );
  assert.equal(fetchImpl.calls.length, 0);
});

test('an unreadable account state becomes an internal error', async () => {
  await assert.rejects(
    () => collectStatus({
      account: { getState: async () => { throw new Error('state read failed'); } },
      fetchImpl: fakeFetch([]),
      now: NOW,
    }),
    error => errorCode(error) === 'internal',
  );
});

test('an account token that disappears from the session is an auth error', async () => {
  await assert.rejects(
    () => collectStatus({
      account: {
        getState: async () => ({ status: 'credential-stored' }),
        getPlatformSession: async () => ({ origin: 'https://platform.deepseek.com', token: '' }),
      },
      fetchImpl: fakeFetch([]),
      now: NOW,
    }),
    error => errorCode(error) === 'auth',
  );
});

test('API-key fallback returns only balance and marks spend as unavailable', async () => {
  const fetchImpl = fakeFetch([
    ['https://api.deepseek.com/user/balance', jsonResponse({
      is_available: true,
      balance_infos: [{
        currency: 'CNY', total_balance: '110.00', granted_balance: '10.00', topped_up_balance: '100.00',
      }],
    })],
  ]);
  const credentials = {
    resolve: async ref => ref === 'DEEPSEEK_API_KEY' ? { value: 'sk-test-key' } : undefined,
  };
  const payload = await collectStatus({ credentials, fetchImpl, now: NOW });
  assert.equal(payload.ok, true);
  assert.equal(payload.source, 'api-key');
  assert.deepEqual(payload.balance, { currency: 'CNY', total: 110, bonus: 10, toppedUp: 100 });
  assert.equal(payload.spend, null);
  assert.equal(payload.usageError, 'no-account');
  assert.equal(fetchImpl.calls.length, 1);
  assert.equal(fetchImpl.calls[0].headers.authorization, 'Bearer sk-test-key');
  assert.ok(!JSON.stringify(payload).includes('sk-test-key'));
});

test('missing account and missing API key is reported as no-account', async () => {
  await assert.rejects(
    () => collectStatus({
      account: { getState: async () => ({ status: 'signed-out' }) },
      fetchImpl: fakeFetch([]),
      now: NOW,
    }),
    error => errorCode(error) === 'no-account',
  );
});

test('invalid API key is classified separately from an expired account grant', async () => {
  const fetchImpl = fakeFetch([
    ['https://api.deepseek.com/user/balance', jsonResponse({ error: { message: 'bad key' } }, 401)],
  ]);
  const credentials = { resolve: async () => ({ value: 'sk-bad' }) };
  await assert.rejects(
    () => collectStatus({ credentials, fetchImpl, now: NOW }),
    error => errorCode(error) === 'api-key-auth',
  );
});
