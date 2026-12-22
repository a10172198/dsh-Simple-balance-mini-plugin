import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BEIJING_OFFSET_SECONDS,
  GlanceError,
  beijingCalendar,
  errorCode,
  readPublicBalance,
  readSpend,
  readSummary,
  unwrapPlatform,
} from '../lib/usage.js';

const NOW = new Date('2026-12-18T14:00:00.000Z');
const RANGE = beijingCalendar(NOW);
const YESTERDAY = RANGE.dayStartSec - 86400;

function envelope(bizData) {
  return { code: 0, data: { biz_code: 0, biz_data: bizData } };
}

test('beijingCalendar uses UTC+8 for day and month boundaries', () => {
  assert.deepEqual(RANGE, {
    year: 2026,
    month: 12,
    day: 18,
    date: '2026-12-18',
    monthKey: '2026-12',
    dayStartSec: Date.UTC(2026, 11, 18) / 1000 - BEIJING_OFFSET_SECONDS,
    dayEndSec: Date.UTC(2026, 11, 19) / 1000 - BEIJING_OFFSET_SECONDS,
    monthStartSec: Date.UTC(2026, 11, 1) / 1000 - BEIJING_OFFSET_SECONDS,
    nextMonthStartSec: Date.UTC(2027, 0, 1) / 1000 - BEIJING_OFFSET_SECONDS,
  });
});

test('beijingCalendar rolls into the new month at Beijing midnight', () => {
  const newYear = beijingCalendar(new Date('2026-12-31T16:30:00.000Z'));
  assert.equal(newYear.date, '2027-01-01');
  assert.equal(newYear.monthKey, '2027-01');
  assert.equal(newYear.dayStartSec, Date.UTC(2026, 11, 31, 16) / 1000);
  assert.equal(newYear.monthStartSec, Date.UTC(2026, 11, 31, 16) / 1000);
  assert.equal(newYear.nextMonthStartSec, Date.UTC(2027, 0, 31, 16) / 1000);
});

test('unwrapPlatform validates codes and returns biz_data', () => {
  assert.deepEqual(unwrapPlatform(envelope({ ok: 1 })), { ok: 1 });
  assert.throws(() => unwrapPlatform({ code: 40003 }), error => errorCode(error) === 'auth');
  assert.throws(
    () => unwrapPlatform({ code: 0, data: { biz_code: 50001, biz_data: {} } }),
    error => errorCode(error) === 'upstream',
  );
  assert.throws(() => unwrapPlatform({ code: 0, data: { biz_code: 0 } }), error => errorCode(error) === 'protocol');
  assert.throws(() => unwrapPlatform(null), error => errorCode(error) === 'protocol');
});

test('readSummary sums top-up and bonus wallets in one preferred currency', () => {
  const summary = readSummary({
    normal_wallets: [
      { currency: 'CNY', balance: '70.125' },
      { currency: 'CNY', balance: '14.464' },
      { currency: 'USD', balance: '9.00' },
    ],
    bonus_wallets: [{ currency: 'CNY', balance: '0.001' }],
  });
  assert.deepEqual(summary, { currency: 'CNY', toppedUp: 84.589, bonus: 0.001, total: 84.59 });
});

test('readSummary falls back to USD when only a USD wallet is present', () => {
  assert.deepEqual(readSummary({
    normal_wallets: [{ currency: 'USD', balance: '3.5' }],
    bonus_wallets: [{ currency: 'USD', balance: '1.5' }],
  }), { currency: 'USD', toppedUp: 3.5, bonus: 1.5, total: 5 });
});

test('readSummary rejects a malformed wallet response instead of inventing zero', () => {
  assert.throws(() => readSummary({ normal_wallets: 'bad', bonus_wallets: [] }), error => errorName(error) === 'protocol');
  assert.throws(() => readSummary({ something_else: [] }), error => errorName(error) === 'protocol');
});

function errorName(error) {
  return error instanceof GlanceError ? error.code : 'not-glance';
}

test('readSpend sums the month and only today buckets from multiple series', () => {
  const biz = {
    start: RANGE.monthStartSec,
    end: RANGE.nextMonthStartSec,
    bucket: 86400,
    data: [
      {
        currency: 'CNY',
        series: [
          {
            model: 'deepseek-flash',
            buckets: [
              { time: YESTERDAY, cost: '0.10' },
              { time: RANGE.dayStartSec, cost: '5.60885424' },
            ],
          },
          {
            model: 'deepseek-pro',
            buckets: [
              { time: RANGE.dayStartSec + 3600, cost: '0.20000000' },
              { time: RANGE.dayEndSec + 10, cost: 0.3 },
            ],
          },
        ],
      },
      {
        currency: 'USD',
        series: [{ buckets: [{ time: RANGE.dayStartSec, cost: '100' }] }],
      },
    ],
  };
  const spend = readSpend(biz, RANGE, 'CNY');
  assert.deepEqual(spend, { currency: 'CNY', today: 5.80885424, month: 6.20885424 });
});

test('readSpend accepts millisecond timestamps, legacy shapes, and the preferred currency', () => {
  assert.deepEqual(readSpend([{
    currency: 'usd',
    series: [{ buckets: [{ time: (RANGE.dayStartSec + 120) * 1000, cost: '2.5' }] }],
  }], RANGE, 'USD'), { currency: 'USD', today: 2.5, month: 2.5 });

  assert.deepEqual(readSpend({
    currency: 'CNY',
    series: [{ buckets: [{ time: RANGE.dayStartSec, cost: '1.25' }] }],
  }, RANGE, 'CNY'), { currency: 'CNY', today: 1.25, month: 1.25 });
});

test('readSpend rejects missing or malformed data', () => {
  assert.throws(() => readSpend({}, RANGE, 'CNY'), error => errorCode(error) === 'protocol');
  assert.throws(() => readSpend([{ currency: 'CNY' }], RANGE, 'CNY'), error => errorCode(error) === 'protocol');
  assert.throws(() => readSpend(null, RANGE, 'CNY'), error => errorCode(error) === 'protocol');
});

test('readSpend reports zero for a valid month with no usage buckets', () => {
  assert.deepEqual(readSpend({
    data: [{ currency: 'CNY', series: [] }],
  }, RANGE, 'CNY'), { currency: 'CNY', today: 0, month: 0 });
  assert.deepEqual(readSpend({
    data: [{ currency: 'CNY', series: [{ buckets: [] }] }],
  }, RANGE, 'CNY'), { currency: 'CNY', today: 0, month: 0 });
});

test('readPublicBalance normalizes the public API-key fallback shape', () => {
  assert.deepEqual(readPublicBalance({
    is_available: true,
    balance_infos: [
      { currency: 'USD', total_balance: '0', granted_balance: '0', topped_up_balance: '0' },
      { currency: 'CNY', total_balance: '110.00', granted_balance: '10.00', topped_up_balance: '100.00' },
    ],
  }), { currency: 'CNY', total: 110, bonus: 10, toppedUp: 100 });
  assert.throws(() => readPublicBalance({ balance_infos: [] }), error => errorCode(error) === 'protocol');
});
