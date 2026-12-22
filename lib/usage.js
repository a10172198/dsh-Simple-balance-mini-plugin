/**
 * Pure helpers for DeepSeek Platform balance and spend responses.
 * No I/O and no credentials live in this module.
 */

export const BEIJING_OFFSET_SECONDS = 28800;

/** A classified failure safe to map to a localized client message. */
export class GlanceError extends Error {
  /**
   * @param {'no-account'|'auth'|'api-key-auth'|'network'|'timeout'|'protocol'|'upstream'|'internal'} code
   */
  constructor(code) {
    super(code);
    this.name = 'GlanceError';
    this.code = code;
  }
}

/**
 * @param {unknown} error
 * @param {string} fallback
 * @returns {string}
 */
export function errorCode(error, fallback = 'internal') {
  return error instanceof GlanceError ? error.code : fallback;
}

/**
 * Current Beijing calendar day and month plus the epoch-second boundaries
 * used by the Platform's timezone-aware usage endpoints.
 * @param {Date} [now]
 */
export function beijingCalendar(now = new Date()) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new GlanceError('internal');
  }
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
  } catch {
    throw new GlanceError('internal');
  }
  const part = type => Number(parts.find(item => item.type === type)?.value);
  const year = part('year');
  const month = part('month');
  const day = part('day');
  if (![year, month, day].every(Number.isInteger)) throw new GlanceError('internal');

  const offsetMs = BEIJING_OFFSET_SECONDS * 1000;
  const dayStartMs = Date.UTC(year, month - 1, day) - offsetMs;
  const monthStartMs = Date.UTC(year, month - 1, 1) - offsetMs;
  const nextMonthStartMs = Date.UTC(year, month, 1) - offsetMs;
  const pad = value => String(value).padStart(2, '0');
  return {
    year,
    month,
    day,
    date: `${year}-${pad(month)}-${pad(day)}`,
    monthKey: `${year}-${pad(month)}`,
    dayStartSec: Math.floor(dayStartMs / 1000),
    dayEndSec: Math.floor((dayStartMs + 86400000) / 1000),
    monthStartSec: Math.floor(monthStartMs / 1000),
    nextMonthStartSec: Math.floor(nextMonthStartMs / 1000),
  };
}

/**
 * @param {unknown} value
 * @returns {number|null}
 */
export function finiteNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/** Keep sums of small decimal values free of binary floating-point noise. */
export function roundMoney(value) {
  return Math.round(value * 1e8) / 1e8;
}

/**
 * Unwrap a Platform response: `{ code, data: { biz_code, biz_data } }`.
 * @param {unknown} body
 */
export function unwrapPlatform(body) {
  if (body === null || typeof body !== 'object') throw new GlanceError('protocol');
  const root = /** @type {Record<string, unknown>} */ (body);
  if (root.code !== undefined && root.code !== null && root.code !== 0) {
    if (root.code === 40002 || root.code === 40003) throw new GlanceError('auth');
    throw new GlanceError('upstream');
  }
  const data = root.data;
  if (data === null || typeof data !== 'object') throw new GlanceError('protocol');
  const inner = /** @type {Record<string, unknown>} */ (data);
  if (inner.biz_code !== undefined && inner.biz_code !== null && inner.biz_code !== 0) {
    if (inner.biz_code === 40002 || inner.biz_code === 40003) throw new GlanceError('auth');
    throw new GlanceError('upstream');
  }
  if (!Object.prototype.hasOwnProperty.call(inner, 'biz_data')) throw new GlanceError('protocol');
  return inner.biz_data;
}

/**
 * @param {unknown} rows
 * @returns {Map<string, number>|null}
 */
function walletTotals(rows) {
  if (rows === undefined || rows === null) return new Map();
  if (!Array.isArray(rows)) return null;
  const totals = new Map();
  for (const row of rows) {
    if (row === null || typeof row !== 'object') continue;
    const wallet = /** @type {Record<string, unknown>} */ (row);
    if (typeof wallet.currency !== 'string' || wallet.currency.trim() === '') continue;
    const amount = finiteNumber(wallet.balance);
    if (amount === null) continue;
    const currency = wallet.currency.trim().toUpperCase();
    totals.set(currency, (totals.get(currency) || 0) + amount);
  }
  return totals;
}

/**
 * Project `normal_wallets` (top-up) and `bonus_wallets` (granted credit).
 * @param {unknown} bizData
 */
export function readSummary(bizData) {
  if (bizData === null || typeof bizData !== 'object') throw new GlanceError('protocol');
  const summary = /** @type {Record<string, unknown>} */ (bizData);
  const hasNormal = Object.prototype.hasOwnProperty.call(summary, 'normal_wallets');
  const hasBonus = Object.prototype.hasOwnProperty.call(summary, 'bonus_wallets');
  if (!hasNormal && !hasBonus) throw new GlanceError('protocol');
  const toppedUp = walletTotals(summary.normal_wallets);
  const bonus = walletTotals(summary.bonus_wallets);
  if (toppedUp === null || bonus === null) throw new GlanceError('protocol');

  const currencies = new Set([...toppedUp.keys(), ...bonus.keys()]);
  const totalOf = currency => (toppedUp.get(currency) || 0) + (bonus.get(currency) || 0);
  const preferred = ['CNY', 'USD'];
  const currency = preferred.find(item => currencies.has(item) && totalOf(item) > 0)
    || preferred.find(item => currencies.has(item))
    || [...currencies][0]
    || 'CNY';
  return {
    currency,
    toppedUp: roundMoney(toppedUp.get(currency) || 0),
    bonus: roundMoney(bonus.get(currency) || 0),
    total: roundMoney(totalOf(currency)),
  };
}

/**
 * @param {unknown} value
 * @returns {number|null} epoch seconds, accepting second or millisecond values
 */
function bucketSeconds(value) {
  const number = finiteNumber(value);
  if (number === null) return null;
  return number > 1e12 ? number / 1000 : number;
}

/**
 * Project `/api/v0/usage/by_api_key/cost` for one Beijing month and day.
 * The live response groups cost series under `data`; a bare series object, an
 * array of currency entries, and the legacy array shape are also accepted.
 * @param {unknown} bizData
 * @param {{dayStartSec:number,dayEndSec:number,monthStartSec?:number,nextMonthStartSec?:number}} range
 * @param {string} [preferredCurrency]
 */
export function readSpend(bizData, range, preferredCurrency) {
  let entries = [];
  if (Array.isArray(bizData)) entries = bizData;
  else if (bizData !== null && typeof bizData === 'object') {
    const root = /** @type {Record<string, unknown>} */ (bizData);
    if (Array.isArray(root.data)) entries = root.data;
    else if (Array.isArray(root.series)) entries = [root];
  }
  if (entries.length === 0) throw new GlanceError('protocol');

  const totals = new Map();
  let hasSeriesShape = false;
  for (const item of entries) {
    if (item === null || typeof item !== 'object') continue;
    const entry = /** @type {Record<string, unknown>} */ (item);
    if (!Array.isArray(entry.series)) continue;
    hasSeriesShape = true;
    const currency = String(entry.currency || 'CNY').trim().toUpperCase() || 'CNY';
    if (!totals.has(currency)) totals.set(currency, { today: 0, month: 0 });
    const bucketTotals = totals.get(currency);
    for (const series of entry.series) {
      if (series === null || typeof series !== 'object') continue;
      const buckets = /** @type {Record<string, unknown>} */ (series).buckets;
      if (!Array.isArray(buckets)) continue;
      for (const bucket of buckets) {
        if (bucket === null || typeof bucket !== 'object') continue;
        const record = /** @type {Record<string, unknown>} */ (bucket);
        const cost = finiteNumber(record.cost);
        if (cost === null) continue;
        bucketTotals.month += cost;
        const at = bucketSeconds(record.time);
        if (at !== null && at >= range.dayStartSec && at < range.dayEndSec) bucketTotals.today += cost;
      }
    }
  }
  if (!hasSeriesShape || totals.size === 0) throw new GlanceError('protocol');
  const wanted = String(preferredCurrency || '').trim().toUpperCase();
  const currency = totals.has(wanted) ? wanted : totals.keys().next().value;
  const selected = totals.get(currency);
  return {
    currency,
    today: roundMoney(selected.today),
    month: roundMoney(selected.month),
  };
}

/**
 * Project the public API-key balance endpoint into the same shape as the
 * account summary. Used only when no DSH account is signed in.
 * @param {unknown} body
 */
export function readPublicBalance(body) {
  if (body === null || typeof body !== 'object') throw new GlanceError('protocol');
  const infos = /** @type {Record<string, unknown>} */ (body).balance_infos;
  if (!Array.isArray(infos)) throw new GlanceError('protocol');
  const rows = [];
  for (const info of infos) {
    if (info === null || typeof info !== 'object') continue;
    const row = /** @type {Record<string, unknown>} */ (info);
    if (typeof row.currency !== 'string' || row.currency.trim() === '') continue;
    const currency = row.currency.trim().toUpperCase();
    const total = finiteNumber(row.total_balance);
    if (total === null) continue;
    const bonus = finiteNumber(row.granted_balance) ?? 0;
    const toppedUp = finiteNumber(row.topped_up_balance) ?? Math.max(0, total - bonus);
    rows.push({ currency, total, bonus, toppedUp });
  }
  if (rows.length === 0) throw new GlanceError('protocol');
  const funded = rows.filter(row => row.total > 0);
  const preferred = ['CNY', 'USD'];
  const selected = preferred.map(currency => funded.find(row => row.currency === currency)).find(Boolean)
    || preferred.map(currency => rows.find(row => row.currency === currency)).find(Boolean)
    || funded[0]
    || rows[0];
  return {
    currency: selected.currency,
    total: roundMoney(selected.total),
    bonus: roundMoney(selected.bonus),
    toppedUp: roundMoney(selected.toppedUp),
  };
}
