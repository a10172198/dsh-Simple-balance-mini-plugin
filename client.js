window.__ModuleLoader__.load({
  id: '@local/dsh-balance-glance',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'dsh-balance-glance';
    const STATUS_URL = '/dsh-balance-glance/status';
    const REFRESH_MS = 60000;
    const POLL_TICK_MS = 30000;
    const REQUEST_TIMEOUT_MS = 20000;

    const ZH = {
      'app.title': '余额速览',
      'bar.balance': '余额',
      'bar.today': '今日',
      'bar.month': '本月',
      'bar.group': '账户余额与消费：余额 {balance}，今日 {today}，本月 {month}',
      'bar.hint.balance': '可用余额，包含充值余额与赠金',
      'bar.hint.today': '今日消费，按北京时间统计',
      'bar.hint.month': '本月消费，按北京时间统计',
      'bar.hint.updated': '更新于 {time}',
      'bar.hint.auto': '每 60 秒自动刷新',
      'bar.hint.stale': '刷新失败，正在显示上次成功的数据',
      'bar.hint.usage': '今日和本月消费暂时无法读取，余额仍会正常显示',
      'bar.hint.apiKeyOnly': '今日和本月统计需要登录 DSH 的 DeepSeek 账号；当前仅通过 API Key 读取余额',
      'bar.refresh': '刷新余额和消费',
      'bar.refreshing': '正在刷新余额和消费',
      'bar.loading': '正在读取余额、今日消费和本月消费',
      'bar.announceUpdated': '余额与消费已更新，更新于 {time}',
      'status.stale': '未更新 · 截至 {time}',
      'status.usageUnavailable': '用量暂不可用',
      'status.usageSignIn': '用量需登录',
      'short.auth': '登录已过期，请重新登录',
      'short.api-key-auth': 'API Key 无效，请检查',
      'short.no-account': '未登录或未配置凭据',
      'short.network': '网络异常，请重试',
      'short.timeout': '请求超时，请重试',
      'short.protocol': '数据异常，请重试',
      'short.upstream': '平台暂不可用，请重试',
      'short.internal': '读取失败，请重试',
      'short.local': '本地服务异常，请刷新',
      'short.unknown': '读取失败，请重试',
      'error.no-account': '未登录 DeepSeek 账号，且未配置 API Key。',
      'error.auth': 'DeepSeek 登录已失效，请在「设置 → 账号」重新登录。',
      'error.api-key-auth': 'DeepSeek API Key 无效，请在「设置 → 模型」中检查。',
      'error.network': '无法连接 DeepSeek，请检查网络后重试。',
      'error.timeout': 'DeepSeek 响应超时，请稍后重试。',
      'error.protocol': 'DeepSeek 返回的数据格式异常，请稍后重试。',
      'error.upstream': 'DeepSeek 服务暂时不可用，请稍后重试。',
      'error.internal': '读取余额时出错，请稍后重试。',
      'error.local': '无法连接本地余额服务，请刷新页面或重试。',
      'error.unknown': '读取失败，请稍后重试。',
    };

    const EN = {
      'app.title': 'Balance glance',
      'bar.balance': 'Balance',
      'bar.today': 'Today',
      'bar.month': 'This month',
      'bar.group': 'Account balance and spend: balance {balance}, today {today}, this month {month}',
      'bar.hint.balance': 'Available balance, including top-up and bonus credit',
      'bar.hint.today': "Today's spend in Beijing time",
      'bar.hint.month': "This month's spend in Beijing time",
      'bar.hint.updated': 'Updated at {time}',
      'bar.hint.auto': 'Refreshes automatically every 60 seconds',
      'bar.hint.stale': 'Refresh failed; showing the last successful data',
      'bar.hint.usage': "Today's and this month's spend are temporarily unavailable; the balance is still shown",
      'bar.hint.apiKeyOnly': "Today's and this month's totals need a signed-in DSH DeepSeek account; currently only the API-key balance is available",
      'bar.refresh': 'Refresh balance and spend',
      'bar.refreshing': 'Refreshing balance and spend',
      'bar.loading': 'Loading balance, today’s spend, and this month’s spend',
      'bar.announceUpdated': 'Balance and spend updated at {time}',
      'status.stale': 'Not updated · as of {time}',
      'status.usageUnavailable': 'Usage unavailable',
      'status.usageSignIn': 'Sign in for usage',
      'short.auth': 'Sign-in expired — sign in again',
      'short.api-key-auth': 'Invalid API key — check it',
      'short.no-account': 'Not signed in or no credentials',
      'short.network': 'Network error — try again',
      'short.timeout': 'Request timed out — try again',
      'short.protocol': 'Unexpected data — try again',
      'short.upstream': 'Platform unavailable — try again',
      'short.internal': 'Could not load — try again',
      'short.local': 'Local service error — refresh',
      'short.unknown': 'Could not load — try again',
      'error.no-account': 'Not signed in to DeepSeek and no API key is configured.',
      'error.auth': 'DeepSeek sign-in expired. Sign in again in Settings → Account.',
      'error.api-key-auth': 'The DeepSeek API key is invalid. Check it in Settings → Models.',
      'error.network': 'Could not reach DeepSeek. Check your network and try again.',
      'error.timeout': 'DeepSeek timed out. Try again in a moment.',
      'error.protocol': 'DeepSeek returned unexpected data. Try again later.',
      'error.upstream': 'DeepSeek is temporarily unavailable. Try again later.',
      'error.internal': 'Something went wrong while loading the balance.',
      'error.local': 'Could not reach the local balance service. Refresh the page or try again.',
      'error.unknown': 'Loading failed. Please try again later.',
    };

    const CSS = `
      /* The native dock is a single flex line. Let it wrap only while this
         extra reading is mounted so a narrow composer never squeezes the
         native session stats; wide layouts keep everything on one row. */
      [data-composer-dock]:has(.bg-root) {
        flex-wrap: wrap;
        row-gap: 4px;
      }
      .bg-root {
        position: relative;
        display: inline-flex;
        align-items: center;
        flex: none;
        order: 10;
        height: 22px;
        color: var(--dsw-alias-label-secondary);
        font-family: inherit;
        font-size: 12px;
        font-weight: 500;
        line-height: 20px;
        text-align: left;
        white-space: nowrap;
        /* Soft ink palette: semantic hues are mixed with the theme's primary
           label ink. Light mode yields muted jewel tones; dark mode yields
           gentle pastels. Both adapt automatically to DSH's theme tokens. */
        --bg-ink-balance: var(--dsw-alias-state-business-primary);
        --bg-ink-today: var(--dsw-alias-state-success-primary);
        --bg-ink-month: var(--dsw-alias-state-done-primary);
        --bg-balance-from: color-mix(in srgb, var(--bg-ink-balance) 68%, var(--dsw-alias-label-primary));
        --bg-balance-to: color-mix(in srgb, var(--bg-ink-balance) 82%, var(--dsw-alias-label-primary));
        --bg-today-from: color-mix(in srgb, var(--bg-ink-today) 50%, var(--dsw-alias-label-primary));
        --bg-today-to: color-mix(in srgb, var(--bg-ink-today) 60%, var(--dsw-alias-label-primary));
        --bg-month-from: color-mix(in srgb, var(--bg-ink-month) 66%, var(--dsw-alias-label-primary));
        --bg-month-to: color-mix(in srgb, var(--bg-ink-month) 82%, var(--dsw-alias-label-primary));
      }
      body[data-ds-dark-theme] .bg-root {
        --bg-balance-from: color-mix(in srgb, var(--bg-ink-balance) 52%, var(--dsw-alias-label-primary));
        --bg-balance-to: color-mix(in srgb, var(--bg-ink-balance) 78%, var(--dsw-alias-label-primary));
        --bg-today-from: color-mix(in srgb, var(--bg-ink-today) 48%, var(--dsw-alias-label-primary));
        --bg-today-to: color-mix(in srgb, var(--bg-ink-today) 72%, var(--dsw-alias-label-primary));
        --bg-month-from: color-mix(in srgb, var(--bg-ink-month) 45%, var(--dsw-alias-label-primary));
        --bg-month-to: color-mix(in srgb, var(--bg-ink-month) 72%, var(--dsw-alias-label-primary));
      }
      .bg-root *, .bg-root *::before, .bg-root *::after { box-sizing: border-box; }
      .bg-root button { font: inherit; }
      .bg-strip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        height: 22px;
        padding: 1px 5px 1px 6px;
        border-radius: 999px;
        color: inherit;
      }
      .bg-strip[data-state="ready"]:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); }
      .bg-wallet { display: inline-flex; align-items: center; flex: none; color: var(--dsw-alias-label-secondary); }
      .bg-metric { display: inline-flex; align-items: baseline; gap: 3px; min-width: 0; white-space: nowrap; }
      .bg-label { color: var(--dsw-alias-label-secondary); font-weight: 500; }
      .bg-value {
        color: var(--bg-from, var(--dsw-alias-label-primary));
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0;
      }
      .bg-balance { --bg-from: var(--bg-balance-from); --bg-to: var(--bg-balance-to); }
      .bg-today { --bg-from: var(--bg-today-from); --bg-to: var(--bg-today-to); }
      .bg-month { --bg-from: var(--bg-month-from); --bg-to: var(--bg-month-to); }
      @supports ((-webkit-background-clip: text) or (background-clip: text)) {
        .bg-root .bg-value {
          background-image: linear-gradient(105deg, var(--bg-from) 0%, var(--bg-to) 100%);
          -webkit-background-clip: text;
          background-clip: text;
          -webkit-text-fill-color: transparent;
          color: transparent;
        }
      }
      /* Placeholders and stale data never wear a fresh colour. */
      .bg-root .bg-value.bg-value--muted,
      .bg-root[data-state="stale"] .bg-value,
      .bg-root[data-state="error"] .bg-value,
      .bg-root[data-state="loading"] .bg-value,
      .bg-root[data-state="partial"] .bg-today .bg-value,
      .bg-root[data-state="partial"] .bg-month .bg-value {
        color: var(--dsw-alias-label-secondary);
        background-image: none;
        -webkit-text-fill-color: currentColor;
      }
      .bg-sep { display: inline-block; flex: none; width: 1px; height: 11px; background: var(--dsw-alias-border-l2); opacity: .9; }
      .bg-status {
        display: inline-flex;
        align-items: center;
        flex: none;
        max-width: 380px;
        overflow: hidden;
        text-overflow: ellipsis;
        margin-left: 1px;
        padding: 0 6px;
        border-radius: 999px;
        color: var(--dsw-alias-label-primary);
        font-size: 11px;
        font-weight: 600;
        line-height: 18px;
        background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
      }
      .bg-status--error { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); }
      .bg-status--warn { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 16%, transparent); }
      .bg-status--info { background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
      .bg-refresh {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
        width: 24px;
        height: 24px;
        margin: -1px 0;
        padding: 0;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        cursor: pointer;
        -webkit-app-region: no-drag;
      }
      .bg-refresh:hover { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
      .bg-refresh:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
      .bg-refresh[aria-busy="true"] { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
      .bg-refresh[aria-busy="true"] svg { animation: bg-spin .9s linear infinite; }
      @keyframes bg-spin { to { transform: rotate(360deg); } }
      .bg-sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        clip-path: inset(50%);
        white-space: nowrap;
        border: 0;
      }
      /* Keep all three amounts in flow. Narrow layouts only drop decoration. */
      @media (max-width: 1010px) {
        .bg-wallet, .bg-sep { display: none; }
        .bg-strip { gap: 6px; padding-left: 3px; }
      }
      @media (max-width: 950px) {
        .bg-root { font-size: 11px; }
        .bg-refresh { display: none; }
        .bg-strip { padding-right: 3px; }
        .bg-status { max-width: 220px; padding: 0 4px; font-size: 10px; }
      }
      @media (prefers-reduced-motion: reduce) {
        .bg-refresh[aria-busy="true"] svg { animation: none; }
      }
      @media (forced-colors: active) {
        .bg-root .bg-value {
          color: CanvasText;
          background-image: none;
          -webkit-text-fill-color: currentColor;
        }
      }
    `;

    function readLanguage(locale) {
      try {
        const snapshot = typeof locale.getSnapshot === 'function' ? locale.getSnapshot() : locale.getLocale();
        const active = snapshot && typeof snapshot.active === 'string' ? snapshot.active : 'en';
        return active.toLowerCase().startsWith('zh') ? 'zh' : 'en';
      } catch {
        return 'en';
      }
    }

    function createTranslator(t, language) {
      const dict = language === 'zh' ? ZH : EN;
      return function tr(key, params) {
        let text = '';
        try {
          text = t(key, params);
        } catch {
          text = '';
        }
        if (typeof text !== 'string' || text === '' || text === key) text = dict[key] || EN[key] || key;
        if (params && typeof text === 'string') {
          for (const [name, value] of Object.entries(params)) text = text.split('{' + name + '}').join(String(value));
        }
        return text;
      };
    }

    function formatMoney(value, currency) {
      if (value === null || value === undefined) return '—';
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      const code = String(currency || 'CNY').toUpperCase();
      const symbol = code === 'CNY' ? '¥' : code === 'USD' ? '$' : code === 'EUR' ? '€' : code + ' ';
      const absolute = Math.abs(number);
      if (absolute > 0 && absolute < 0.01) return (number < 0 ? '-' : '') + '<' + symbol + '0.01';
      let digits;
      try {
        digits = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(absolute);
      } catch {
        digits = absolute.toFixed(2);
      }
      return (number < 0 ? '-' : '') + symbol + digits;
    }

    function formatTime(iso) {
      const date = new Date(iso);
      if (!Number.isFinite(date.getTime())) return '';
      try {
        return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(date);
      } catch {
        return date.toLocaleTimeString();
      }
    }

    function WalletIcon(props) {
      const size = props.size || 14;
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
      },
        h('rect', { x: 3, y: 5.5, width: 18, height: 14, rx: 3.5 }),
        h('path', { d: 'M3 9.5h18' }),
        h('path', { d: 'M16.2 14.3h2.2' })
      );
    }

    function RefreshIcon(props) {
      const size = props.size || 14;
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
      },
        h('path', { d: 'M20 11.2a8 8 0 0 0-14.3-4.1L4 8.8' }),
        h('path', { d: 'M4 4.5v4.3h4.3' }),
        h('path', { d: 'M4 12.8a8 8 0 0 0 14.3 4.1L20 15.2' }),
        h('path', { d: 'M20 19.5v-4.3h-4.3' })
      );
    }

    function BalanceGlance(props) {
      const locale = props.locale;
      const t = props.t;
      const language = React.useState(() => readLanguage(locale));
      const setLanguage = language[1];
      const lang = language[0];
      const tr = createTranslator(t, lang);
      const [snapshot, setSnapshot] = React.useState({ data: null, error: null, loading: true, refreshing: false, stale: false });
      const [announcement, setAnnouncement] = React.useState(null);
      const requestRef = React.useRef(null);
      const lastAttemptRef = React.useRef(0);
      const mountedRef = React.useRef(true);

      React.useEffect(() => {
        let unsubscribe = () => {};
        try {
          unsubscribe = locale.subscribe(() => setLanguage(readLanguage(locale)));
        } catch {
          unsubscribe = () => {};
        }
        return () => { try { unsubscribe(); } catch {} };
      }, [locale]);

      const refresh = React.useCallback(function (force, userInitiated) {
        if (requestRef.current) return requestRef.current.promise;
        lastAttemptRef.current = Date.now();
        setAnnouncement(null);
        setSnapshot(previous => ({
          data: previous.data,
          error: previous.error,
          loading: previous.data === null && !previous.error,
          refreshing: true,
          stale: previous.stale,
        }));
        const controller = new AbortController();
        let timedOut = false;
        const timeoutId = window.setTimeout(() => { timedOut = true; controller.abort(); }, REQUEST_TIMEOUT_MS);
        const handle = { controller, promise: null, cancelled: false };
        const url = STATUS_URL + (force ? '?refresh=1' : '');
        const promise = window.fetch(url, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          signal: controller.signal,
        }).then(response => response.json().catch(() => null).then(body => ({ response, body })))
          .then(result => {
            const body = result.body;
            if (!body || typeof body !== 'object') {
              const error = new Error('invalid local response');
              error.code = 'local';
              throw error;
            }
            if (!result.response.ok || body.ok !== true) {
              const error = new Error('request failed');
              error.code = body.error && typeof body.error.code === 'string' ? body.error.code : 'local';
              throw error;
            }
            if (!mountedRef.current || handle.cancelled) return;
            setSnapshot({ data: body, error: null, loading: false, refreshing: false, stale: false });
            if (userInitiated) setAnnouncement({ updatedAt: body.updatedAt });
          }).catch(error => {
            if (handle.cancelled || !mountedRef.current) return;
            const code = timedOut ? 'timeout' : error && typeof error.code === 'string' ? error.code : 'local';
            setSnapshot(previous => previous.data
              ? { data: previous.data, error: code, loading: false, refreshing: false, stale: true }
              : { data: null, error: code, loading: false, refreshing: false, stale: false });
          }).then(() => {
            window.clearTimeout(timeoutId);
            if (requestRef.current === handle) requestRef.current = null;
          });
        handle.promise = promise;
        requestRef.current = handle;
        return promise;
      }, []);

      React.useEffect(() => {
        mountedRef.current = true;
        refresh(true, false);
        const maybeRefresh = () => {
          if (document.visibilityState === 'visible' && Date.now() - lastAttemptRef.current >= REFRESH_MS) refresh(false, false);
        };
        const timer = window.setInterval(maybeRefresh, POLL_TICK_MS);
        document.addEventListener('visibilitychange', maybeRefresh);
        window.addEventListener('focus', maybeRefresh);
        return () => {
          mountedRef.current = false;
          window.clearInterval(timer);
          document.removeEventListener('visibilitychange', maybeRefresh);
          window.removeEventListener('focus', maybeRefresh);
          const handle = requestRef.current;
          requestRef.current = null;
          if (handle) {
            handle.cancelled = true;
            handle.controller.abort();
          }
        };
      }, [refresh]);

      function errorMessage(code) {
        return tr('error.' + (typeof code === 'string' ? code : 'unknown'));
      }

      function shortError(code) {
        return tr('short.' + (typeof code === 'string' ? code : 'unknown'));
      }

      const data = snapshot.data;
      const balance = data && data.balance ? data.balance : null;
      const spend = data && data.spend ? data.spend : null;
      const balanceCurrency = balance && balance.currency ? balance.currency : 'CNY';
      const spendCurrency = spend && spend.currency ? spend.currency : balanceCurrency;
      const balanceText = balance ? formatMoney(balance.total, balanceCurrency) : snapshot.loading ? '…' : '—';
      const todayText = spend && spend.today !== null && spend.today !== undefined
        ? formatMoney(spend.today, spendCurrency) : snapshot.loading ? '…' : '—';
      const monthText = spend && spend.month !== null && spend.month !== undefined
        ? formatMoney(spend.month, spendCurrency) : snapshot.loading ? '…' : '—';
      const updatedTime = data && data.updatedAt ? formatTime(data.updatedAt) : '';
      const valueClass = text => 'bg-value' + (text === '—' || text === '…' ? ' bg-value--muted' : '');

      const refreshLabel = tr(snapshot.refreshing ? 'bar.refreshing' : 'bar.refresh');
      const hasIssue = Boolean(snapshot.error) || Boolean(data && data.usageError);
      const state = snapshot.data
        ? snapshot.error ? 'stale' : data && data.usageError ? 'partial' : 'ready'
        : snapshot.loading ? 'loading' : 'error';

      let statusText = '';
      let statusTone = '';
      if (snapshot.error) {
        statusTone = 'error';
        statusText = snapshot.data
          ? tr('status.stale', { time: updatedTime || '—' })
          : shortError(snapshot.error);
      } else if (data && data.usageError) {
        statusTone = data.usageError === 'no-account' ? 'info' : 'warn';
        statusText = data.usageError === 'no-account' ? tr('status.usageSignIn') : tr('status.usageUnavailable');
      }

      let hint;
      if (snapshot.error) {
        hint = (snapshot.data ? tr('bar.hint.stale') + ' · ' : '') + errorMessage(snapshot.error);
      } else if (data && data.usageError) {
        hint = data.usageError === 'no-account' ? tr('bar.hint.apiKeyOnly') : tr('bar.hint.usage');
      } else {
        hint = tr('bar.hint.balance') + ' · ' + tr('bar.hint.today') + ' · ' + tr('bar.hint.month');
      }
      if (updatedTime) {
        hint += ' · ' + tr('bar.hint.updated', { time: updatedTime }) + ' · ' + tr('bar.hint.auto');
      } else if (snapshot.loading) {
        hint = tr('bar.loading');
      }

      let liveStatus = snapshot.error
        ? snapshot.data
          ? tr('status.stale', { time: updatedTime || '—' }) + ' · ' + errorMessage(snapshot.error)
          : errorMessage(snapshot.error)
        : data && data.usageError
          ? data.usageError === 'no-account' ? tr('bar.hint.apiKeyOnly') : tr('bar.hint.usage')
          : announcement && announcement.updatedAt
            ? tr('bar.announceUpdated', { time: formatTime(announcement.updatedAt) })
            : snapshot.loading ? tr('bar.loading') : '';

      const groupLabel = tr('bar.group', { balance: balanceText, today: todayText, month: monthText })
        + (statusText ? ' · ' + statusText : '');

      return h('div', {
        className: 'bg-root',
        'data-balance-glance': true,
        'data-state': state,
        'data-refreshing': snapshot.refreshing ? 'true' : undefined,
        role: 'group',
        'aria-label': groupLabel,
        'aria-busy': snapshot.refreshing ? 'true' : undefined,
        title: hint,
      },
        h('style', null, CSS),
        h('div', { className: 'bg-strip', 'data-state': state },
          h('span', { className: 'bg-wallet' }, h(WalletIcon, { size: 14 })),
          h('span', { className: 'bg-metric bg-balance', title: hint, 'data-metric': 'balance' },
            h('span', { className: 'bg-label' }, tr('bar.balance')),
            h('span', { className: valueClass(balanceText) }, balanceText)
          ),
          h('span', { className: 'bg-sep bg-sep-today', 'aria-hidden': true }),
          h('span', { className: 'bg-metric bg-today', title: hint, 'data-metric': 'today' },
            h('span', { className: 'bg-label' }, tr('bar.today')),
            h('span', { className: valueClass(todayText) }, todayText)
          ),
          h('span', { className: 'bg-sep bg-sep-month', 'aria-hidden': true }),
          h('span', { className: 'bg-metric bg-month', title: hint, 'data-metric': 'month' },
            h('span', { className: 'bg-label' }, tr('bar.month')),
            h('span', { className: valueClass(monthText) }, monthText)
          ),
          statusText ? h('span', {
            className: 'bg-status bg-status--' + statusTone,
            title: hint,
            'data-status': statusTone,
          }, statusText) : null
        ),
        h('button', {
          type: 'button',
          className: 'bg-refresh',
          title: refreshLabel + (updatedTime ? ' · ' + tr('bar.hint.updated', { time: updatedTime }) : ''),
          'aria-label': refreshLabel,
          'aria-busy': snapshot.refreshing ? 'true' : undefined,
          onClick: () => { refresh(true, true); },
        }, h(RefreshIcon, { size: 14 })),
        h('span', {
          className: 'bg-sr-only',
          role: 'status',
          'aria-live': 'polite',
          'aria-atomic': 'true',
        }, liveStatus)
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.locale;
        ctx.effect(() => {
          const removeZh = locale.register(NS, 'zh', ZH);
          const removeEn = locale.register(NS, 'en', EN);
          return () => { removeZh(); removeEn(); };
        });
        const t = locale.bind(NS);
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'balance-glance',
          order: 100,
          label: () => {
            try { return t('app.title'); } catch { return 'Balance glance'; }
          },
        }, function (slotProps) {
          return h(BalanceGlance, Object.assign({}, slotProps, { locale, t }));
        }));
      },
    };
  },
});
