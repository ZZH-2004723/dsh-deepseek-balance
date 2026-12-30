window.__ModuleLoader__.load({
  id: '@local/dsh-deepseek-balance',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'deepseek.balance'
    // DSH runtime version this bundle targets; Platform only uses it as client metadata.
    const CLIENT_VERSION = '0.4.0-rc.1'

    const en = {
      caption: 'DeepSeek balance',
      loading: 'Loading…',
      signedOut: 'Not signed in',
      signedOutHint: 'Sign in to show balance',
      error: 'Balance unavailable',
      errorHint: 'Click to retry',
      includingBonus: 'Incl. credit',
      updated: 'Updated',
      refreshFailed: 'Refresh failed',
      refreshing: 'Refreshing…',
      refresh: 'Refresh DeepSeek balance',
      clickRefresh: 'Click to refresh',
      zeroBalance: '¥0.00',
    }

    const zh = {
      caption: 'DeepSeek 余额',
      loading: '读取中…',
      signedOut: '未登录 DeepSeek',
      signedOutHint: '登录后显示余额',
      error: '余额读取失败',
      errorHint: '点击刷新重试',
      includingBonus: '含赠金',
      updated: '更新于',
      refreshFailed: '刷新失败',
      refreshing: '刷新中…',
      refresh: '刷新 DeepSeek 余额',
      clickRefresh: '点击刷新',
      zeroBalance: '¥0.00',
    }

    const ZERO = { coeff: 0n, exponent: 0 }

    function pad2(value) {
      return String(value).padStart(2, '0')
    }

    /**
     * Parse the decimal strings the account service accepts, including scientific
     * notation and omitted integer/fraction parts, without going through Number.
     */
    function parseDecimal(input) {
      const match = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(String(input).trim())
      if (match === null) return null
      const whole = match[2] || ''
      const fraction = match[3] || match[4] || ''
      const exponent = Number(match[5] || '0')
      if (!Number.isFinite(exponent) || Math.abs(exponent) > 1000) return null
      const digits = (whole + fraction).replace(/^0+/, '') || '0'
      const sign = match[1] === '-' ? -1n : 1n
      return { coeff: sign * BigInt(digits), exponent: exponent - fraction.length }
    }

    function addDecimal(left, right) {
      if (left.coeff === 0n) return right
      if (right.coeff === 0n) return left
      if (left.exponent === right.exponent) {
        return { coeff: left.coeff + right.coeff, exponent: left.exponent }
      }
      if (left.exponent > right.exponent) {
        return {
          coeff: left.coeff * (10n ** BigInt(left.exponent - right.exponent)) + right.coeff,
          exponent: right.exponent,
        }
      }
      return {
        coeff: right.coeff * (10n ** BigInt(right.exponent - left.exponent)) + left.coeff,
        exponent: left.exponent,
      }
    }

    function groupDigits(digits) {
      return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    }

    /**
     * Match the Platform account display rule: positive amounts truncate to cents,
     * positive sub-cent amounts become <symbol0.01, and negative amounts round away.
     */
    function formatMoney(amount, symbol) {
      if (amount.coeff === 0n) return symbol + '0.00'
      const negative = amount.coeff < 0n
      const absolute = negative ? -amount.coeff : amount.coeff
      const shift = amount.exponent + 2
      let cents
      if (shift >= 0) {
        cents = absolute * (10n ** BigInt(shift))
      } else {
        const divisor = 10n ** BigInt(-shift)
        cents = absolute / divisor
        if (negative) {
          const remainder = absolute % divisor
          if (remainder * 2n >= divisor) cents += 1n
        }
      }
      if (cents === 0n) return (negative ? '-' : '<') + symbol + '0.01'
      const whole = groupDigits((cents / 100n).toString())
      const fraction = (cents % 100n).toString().padStart(2, '0')
      return (negative ? '-' : '') + symbol + whole + '.' + fraction
    }

    function currencySymbol(currency) {
      return currency === 'USD' ? '$' : '¥'
    }

    function summarizeBalance(wallets, bonusWallets) {
      const totals = new Map()
      function add(list, isBonus) {
        if (!Array.isArray(list)) return
        for (const wallet of list) {
          if (wallet === null || wallet === undefined || typeof wallet.balance !== 'string') continue
          const amount = parseDecimal(wallet.balance)
          if (amount === null) continue
          const currency = typeof wallet.currency === 'string' && wallet.currency !== '' ? wallet.currency : 'CNY'
          const entry = totals.get(currency) || { currency, total: ZERO, bonus: ZERO }
          entry.total = addDecimal(entry.total, amount)
          if (isBonus) entry.bonus = addDecimal(entry.bonus, amount)
          totals.set(currency, entry)
        }
      }
      add(wallets, false)
      add(bonusWallets, true)
      const order = { CNY: 0, USD: 1 }
      return Array.from(totals.values()).sort(function (left, right) {
        const rank = (order[left.currency] === undefined ? 99 : order[left.currency])
          - (order[right.currency] === undefined ? 99 : order[right.currency])
        return rank !== 0 ? rank : left.currency.localeCompare(right.currency)
      })
    }

    function formatTime(timestamp, locale) {
      if (!timestamp) return ''
      try {
        return new Intl.DateTimeFormat(locale || undefined, {
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(timestamp))
      } catch (error) {
        const date = new Date(timestamp)
        return pad2(date.getHours()) + ':' + pad2(date.getMinutes())
      }
    }

    async function readAccountBalance(ctx) {
      const result = await ctx.remote.account.getBalance({
        version: CLIENT_VERSION,
        locale: ctx.locale.getSnapshot().active,
        timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
      })
      if (result === null || result === undefined || result.ok !== true) return { kind: 'error' }
      const value = result.value
      if (value === null) return { kind: 'signed-out' }
      if (value.status !== 'ready') return { kind: 'error' }
      return { kind: 'ready', entries: summarizeBalance(value.value, value.bonusWallets) }
    }

    const CSS = [
      // The host footer row is a horizontal flex row around the layout-neutral
      // `sidebar.footer.action` slot anchor (display:contents). Target that row
      // through the standard slot anchor so the full-width stacked position
      // above Settings holds with or without any other footer occupant (such as
      // a music player), in wide and rail layouts alike.
      'div:has(> div[data-slot="sidebar.footer.action"] .dsh-balance){display:flex !important;flex-direction:column !important;align-items:stretch !important;justify-content:flex-start !important;gap:0 !important;width:100% !important;max-width:none !important;min-width:0 !important;box-sizing:border-box !important;}',
      '.dsh-balance{flex:0 0 auto;appearance:none;-webkit-appearance:none;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:calc(100% - 16px);min-width:0;margin:4px 8px 0;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer;transition:background-color 150ms ease,border-color 150ms ease;}',
      '.dsh-balance:not(:disabled):hover{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);}',
      '.dsh-balance:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}',
      '.dsh-balance:disabled{cursor:default;opacity:1;}',
      '.dsh-balance--rail{flex:none;align-self:center;width:36px;height:36px;margin:4px 0 0;padding:0;justify-content:center;border-radius:10px;}',
      '.dsh-balance__glyph{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:7px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent);}',
      '.dsh-balance[data-state="signed-out"] .dsh-balance__glyph{color:var(--dsw-alias-state-idle-primary);background:color-mix(in srgb,var(--dsw-alias-state-idle-primary) 14%,transparent);}',
      '.dsh-balance[data-state="error"] .dsh-balance__glyph,.dsh-balance[data-state="stale"] .dsh-balance__glyph{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent);}',
      '.dsh-balance__copy{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}',
      '.dsh-balance__head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;}',
      '.dsh-balance__caption{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;line-height:14px;color:var(--dsw-alias-label-secondary);}',
      '.dsh-balance__body{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:8px;row-gap:1px;min-width:0;}',
      '.dsh-balance__value{font-size:15px;line-height:20px;font-weight:600;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}',
      '.dsh-balance__meta{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);}',
      '.dsh-balance[data-state="loading"] .dsh-balance__value,.dsh-balance[data-state="signed-out"] .dsh-balance__value,.dsh-balance[data-state="error"] .dsh-balance__value{font-size:13px;line-height:19px;font-weight:500;color:var(--dsw-alias-label-secondary);}',
      '.dsh-balance[data-state="error"] .dsh-balance__value,.dsh-balance[data-state="stale"] .dsh-balance__value,.dsh-balance[data-state="error"] .dsh-balance__meta,.dsh-balance[data-state="stale"] .dsh-balance__meta{color:var(--dsw-alias-state-warn-primary);}',
      '.dsh-balance__refresh{flex:none;display:grid;place-items:center;width:24px;height:24px;color:var(--dsw-alias-label-secondary);}',
      '.dsh-balance:not(:disabled):hover .dsh-balance__refresh{color:var(--dsw-alias-brand-primary);}',
      '.dsh-balance[aria-busy="true"] .dsh-balance__refresh svg{animation:dsh-balance-spin 900ms linear infinite;}',
      '@keyframes dsh-balance-spin{from{transform:rotate(0deg);}to{transform:rotate(360deg);}}',
      '@media (prefers-reduced-motion:reduce){.dsh-balance[aria-busy="true"] .dsh-balance__refresh svg{animation:none;}}',
    ].join('')

    function WalletGlyph() {
      return h('svg', {
        width: 20,
        height: 20,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
      },
      h('path', {
        d: 'M4.5 7.5V7a2.2 2.2 0 0 1 2.2-2.2h9.7A2.6 2.6 0 0 1 19 7.4v1.1',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
      }),
      h('rect', {
        x: 3.5,
        y: 7.4,
        width: 17,
        height: 11.8,
        rx: 2.6,
        stroke: 'currentColor',
        strokeWidth: 1.7,
      }),
      h('path', {
        d: 'M14.4 11.9h6.1v2.9h-6.1a1.45 1.45 0 0 1 0-2.9Z',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        strokeLinejoin: 'round',
      }),
      h('circle', { cx: 15.8, cy: 13.35, r: 0.85, fill: 'currentColor' }))
    }

    function RefreshGlyph() {
      return h('svg', {
        width: 15,
        height: 15,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
      },
      h('path', {
        d: 'M20.5 12a8.5 8.5 0 1 1-2.5-6',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
      }),
      h('path', {
        d: 'M20.5 3.5V8H16',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }))
    }

    function createBalanceWidget(ctx) {
      return function BalanceWidget(props) {
      const t = props.t
      const wide = props.wide
      const [state, setState] = React.useState(function () {
        return { phase: 'loading', entries: null, updatedAt: 0, stale: false, busy: true }
      })
      const aliveRef = React.useRef(true)
      const requestRef = React.useRef(0)
      const busyRef = React.useRef(false)

      const refresh = React.useCallback(async function () {
        if (busyRef.current) return
        busyRef.current = true
        const requestId = ++requestRef.current
        setState(function (previous) {
          if (previous.phase === 'loading') return previous
          return { ...previous, busy: true }
        })
        let outcome
        try {
          outcome = await readAccountBalance(ctx)
        } catch (error) {
          outcome = { kind: 'error' }
        }
        if (requestRef.current !== requestId) return
        busyRef.current = false
        if (!aliveRef.current) return
        if (outcome.kind === 'ready') {
          setState({
            phase: 'ready',
            entries: outcome.entries,
            updatedAt: Date.now(),
            stale: false,
            busy: false,
          })
          return
        }
        if (outcome.kind === 'signed-out') {
          setState({ phase: 'signed-out', entries: null, updatedAt: 0, stale: false, busy: false })
          return
        }
        setState(function (previous) {
          if (previous.phase === 'ready' && previous.entries) {
            return { ...previous, busy: false, stale: true }
          }
          return { phase: 'error', entries: null, updatedAt: 0, stale: false, busy: false }
        })
      }, [])

      React.useEffect(function () {
        aliveRef.current = true
        void refresh()
        const timer = setInterval(function () { void refresh() }, 60000)
        function onVisibility() {
          if (document.visibilityState === 'visible') void refresh()
        }
        document.addEventListener('visibilitychange', onVisibility)
        const disposeAccountRefresh = ctx.on('account-ui/refresh', function () { void refresh() })
        return function () {
          aliveRef.current = false
          busyRef.current = false
          requestRef.current += 1
          clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisibility)
          if (typeof disposeAccountRefresh === 'function') disposeAccountRefresh()
        }
      }, [refresh])

      let mainText
      let metaText = ''
      if (state.phase === 'loading') {
        mainText = t('loading')
      } else if (state.phase === 'signed-out') {
        mainText = t('signedOut')
        metaText = t('signedOutHint')
      } else if (state.phase === 'error') {
        mainText = t('error')
        metaText = t('errorHint')
      } else {
        const entries = state.entries || []
        mainText = entries.length === 0
          ? t('zeroBalance')
          : entries.map(function (entry) {
            return formatMoney(entry.total, currencySymbol(entry.currency))
          }).join('  ')
        const bonusText = entries.filter(function (entry) {
          return entry.bonus.coeff !== 0n
        }).map(function (entry) {
          return formatMoney(entry.bonus, currencySymbol(entry.currency))
        }).join('  ')
        const timeText = formatTime(state.updatedAt, ctx.locale.getSnapshot().active)
        const updatedText = t('updated') + ' ' + timeText
        if (state.stale) {
          metaText = t('refreshFailed') + ' · ' + updatedText
        } else if (bonusText !== '') {
          metaText = t('includingBonus') + ' ' + bonusText + ' · ' + updatedText
        } else {
          metaText = updatedText
        }
      }
      if (state.busy && state.phase !== 'loading') metaText = t('refreshing')
      const stateKey = state.phase === 'ready' && state.stale ? 'stale' : state.phase
      const spoken = t('caption') + ': ' + mainText + (metaText === '' ? '' : '. ' + metaText)
      const busy = state.busy

      function onClick() {
        void refresh()
      }

      if (!wide) {
        const railLabel = spoken + '. ' + t('clickRefresh')
        return h(React.Fragment, null,
          h('style', { key: 'style' }, CSS),
          h('button', {
            key: 'rail',
            type: 'button',
            className: 'dsh-balance dsh-balance--rail',
            'data-state': stateKey,
            'aria-label': railLabel,
            'aria-busy': busy ? 'true' : undefined,
            title: railLabel,
            disabled: busy,
            onClick: onClick,
          }, h('span', { className: 'dsh-balance__glyph', 'aria-hidden': 'true' }, h(WalletGlyph))))
      }

      return h(React.Fragment, null,
        h('style', { key: 'style' }, CSS),
        h('button', {
          key: 'card',
          type: 'button',
          className: 'dsh-balance',
          'data-state': stateKey,
          'aria-busy': busy ? 'true' : undefined,
          title: t('refresh'),
          disabled: busy,
          onClick: onClick,
        },
        h('span', { className: 'dsh-balance__glyph', 'aria-hidden': 'true' }, h(WalletGlyph)),
        h('span', { className: 'dsh-balance__copy' },
          h('span', { className: 'dsh-balance__head' },
            h('span', { className: 'dsh-balance__caption' }, t('caption'))),
          h('span', { className: 'dsh-balance__body' },
            h('span', { className: 'dsh-balance__value' }, mainText),
            metaText === '' ? null : h('span', { className: 'dsh-balance__meta' }, metaText))),
        h('span', { className: 'dsh-balance__refresh', 'aria-hidden': 'true' }, h(RefreshGlyph))))
      }
    }

    function apply(ctx) {
      ctx.effect(function () {
        return ctx.locale.register(NS, { en, zh })
      }, 'deepseek-balance: locale')
      ctx.slots.inject('sidebar.footer.action', function () {
        return ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'deepseek-balance',
          order: 2,
          locale: NS,
        }, createBalanceWidget(ctx))
      })
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.account'],
      apply,
      __internals: {
        parseDecimal,
        addDecimal,
        formatMoney,
        summarizeBalance,
      },
    }
  },
})
