# DeepSeek 余额

v1.0.1

在左侧栏显示已登录 DeepSeek 账户的当前可用余额。按币种合并充值余额与赠金余额，存在赠金时单独注明。每 60 秒、页面重新可见时、账户刷新后及点击卡片时刷新。通过 DSH 现有的 DeepSeek 账户连接读取，不读取、保存或展示凭据；需要先登录 DeepSeek 账户，未登录时会显示相应提示。

## DeepSeek Balance

A compact account-balance card for the DSH sidebar footer. [中文说明](./README.zh.md)

### What it shows

- The current available balance of the signed-in DeepSeek account, with recharge and bonus wallets merged per currency.
- The last update time is always shown; when there is a positive bonus balance, "Incl. credit …" is shown together with the update time.
- "Refreshing…" while loading, replaced by the new update time on success. A busy state never relies on animation alone, including under reduced motion.
- Loading, signed-out, and failed states are explicitly distinguished; a failure is never presented as a zero balance.
- If a previous read succeeded and a later refresh fails, the last amount is kept with "Refresh failed · Updated …".

### Data and refresh

The card reads through the existing signed-in DeepSeek account connection in DSH, using the same Client Remote `account.getBalance` as the official Account Settings page. It never reads, stores, or displays credentials, and makes no direct requests to DeepSeek sites.

It refreshes every 60 seconds, when the page becomes visible again, on the `account-ui/refresh` event, and when the card is clicked. Balances are summed per currency from the recharge wallets (`value`) and bonus wallets (`bonusWallets`). Positive amounts are truncated to two decimals following the platform display convention; positive amounts below 0.01 are shown as `<¥0.01` or `<$0.01`.

When no DeepSeek account is signed in, the card asks the user to sign in. If the runtime does not provide the account Remote, the plugin stays inactive instead of breaking the interface.

### Placement

The entry registers with `sidebar.footer.action` (order 2), below the off-peak indicator and directly above Settings. It declares its own full-width stacked footer layout through the standard slot anchor, so this position does not depend on any other footer occupant (such as a music player) or a specific theme. Themes that keep a 56px rail when collapsed show a compact wallet button with the amount in its accessible label and tooltip; clicking still refreshes. Themes that hide the sidebar entirely when collapsed do not show the button.

### Requirements and installation

- DSH `^0.4.0-rc.1`
- Client platform: `web`, injected into `@deepseek-ai/dsh-client-ui-sidebar`
- Requires the runtime to provide `remote.account`
- Install this directory as a DSH plugin bundle. `cordis.patch.yml` registers the client module, and `client.js` renders the card; `index.js` is the empty host-side entry.

## License

[MIT](./LICENSE)
