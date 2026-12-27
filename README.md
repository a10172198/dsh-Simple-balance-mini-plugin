# 余额速览（Balance glance）

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

一个为 DeepSeek Harness（DSH）`0.3.0-rc.4` 至 `0.4.0-rc.1` 编写的开源插件。它在对话输入区下方的原生底部状态栏中保留一行常驻读数（位于原生会话统计与上下文占用之后），直接显示：

> 余额 ¥84.59　│　今日 ¥31.70　│　本月 ¥136.82

余额、今日消费和本月消费打开对话即可看到，不需要先点击小鲸鱼或打开面板。每 60 秒自动刷新；回到窗口时会按需补刷。读数右侧的刷新按钮只用于立即更新，不是查看数据的前提。

> **版本要求**：`1.2.0` 起支持 DSH `0.4.0-rc.1`（`engines.dsh` 为 `^0.3.0-rc.4 || ^0.4.0-rc.1`），同时保留 `0.3.0-rc.4` 兼容。若 DSH 显示 `incompatible-version`，请更新到本版本后在插件管理器中重新启用。

## 功能

- **余额**：显示当前 DSH 已登录 DeepSeek 账号的可用余额，即充值余额与赠金之和。
- **今日 / 本月**：读取 DeepSeek 官方平台同源的消费数据，按北京时间（UTC+8）的自然日和自然月汇总。
- **自动刷新**：页面可见时每 60 秒刷新；重新聚焦或从后台切回窗口时，若已超过 60 秒会立即补刷。也可点右侧刷新按钮强制更新。
- **失败不伪装成零、不冒充最新**：首次读取失败时显示 `—` 与可见的简短原因；曾成功读取后再次刷新失败，会保留上次金额、降低旧值显著度，并在条内明确显示「未更新 · 截至 22:09:54」。悬停可查看完整原因和下次自动刷新说明。
- **余额与用量分别降级**：私有用量接口异常时，余额仍正常显示，今日和本月显示 `—`，旁边显示「用量暂不可用」；仅用 API Key 时显示「用量需登录」。不会把不可用显示成 `0.00`。
- **现代柔和配色**：三项有效金额用同色系渐变墨色区分——余额为蓝、今日为翡翠绿、本月为紫；浅色主题是沉静的低饱和宝石色，深色主题是柔和粉彩。占位符、加载中与过期旧值保持中性次级色，不用“新鲜颜色”误导。
- **键盘与读屏**：整行 `aria-label` 包含三项金额及当前状态；可见状态文字可被读屏读取，刷新结果通过 `aria-live="polite"` 播报。刷新按钮命中区 24×24px，有本地化名称、`aria-busy` 与清晰焦点轮廓；减少动态效果时取消旋转，并以静态强调底色和 `aria-busy` 表示忙碌。
- **主题联动与对比度**：标签与状态保持 `--dsw-alias-label-primary` / `label-secondary` 中性墨色，警示用可见文字加浅色底纹表达。金额渐变由 DSH 语义色与 `label-primary` 按主题分别混合，随 DSH 主题自动切换；强制颜色模式下回退为系统文本色。
- **原生布局位，不覆盖控件**：读数注册到 `conversation.composer.dock` 这个为底栏读数预留的列表槽位，作为行内 flex 项参与布局并排在上下文占用之后，不使用绝对定位，因此不会盖住原生统计或右下角 Inspector 启动按钮。底栏只在挂载本读数时启用换行：宽度足够时三项金额与原生统计同一行；空间不足时底栏自动折成两行（会话统计一行，上下文占用与读数一行）并居中，不会挤压原生按钮。宽度不超过 1010px 时只收起钱包图标和分隔线，不超过 950px 时再收起手动刷新按钮；**三项金额在所有宽度都保留**。

## 安装

本仓库根目录就是一个完整的 DSH bundle。安装不需要 npm 依赖，也不需要构建。

1. 克隆仓库并进入目录：

   ```bash
   git clone https://github.com/a10172198/dsh-Simple-balance-mini-plugin.git
   cd dsh-Simple-balance-mini-plugin
   ```

2. 在 DSH 中打开 **Plugins（插件）** → **Add plugin（添加插件）**，选择上面克隆下来的整个目录（包含 `package.json` 的那一层）。
3. 启用「余额速览 / Balance glance」。如果当前页面仍显示旧内容，刷新一次 DSH 页面即可。

启用后，插件页显示名称「余额速览 / Balance glance」，图标为原创的钱包与消费走势图标。卸载时在 DSH 的插件管理器中停用或移除该插件。

## 数据来源与隐私

| 数据 | 请求（Host 端） |
| --- | --- |
| 充值余额、赠金、可用余额 | `GET {origin}/api/v0/users/get_user_summary` |
| 今日 / 本月消费 | `GET {origin}/api/v0/usage/by_api_key/cost?start={本月起点}&end={下月起点}&tz=28800` |
| 仅配置 API Key 时的余额回退 | `GET https://api.deepseek.com/user/balance` |

- 浏览器只请求同源只读路由 `GET /dsh-balance-glance/status`；该路由要求 DSH 正常访问权限。
- DeepSeek 账号令牌只通过 `ctx.deepseekAccount.getPlatformSession()` 在 Host 进程内使用，不会发送到浏览器，也不会写入插件自己的文件或日志。
- 路由只返回整理后的金额、币种、月份、更新时间和分类错误码，不返回令牌、API Key、原始上游响应或账户身份。
- 插件不收集或上传数据，不包含遥测；网络请求只发往当前 DSH 账号配置的平台 origin 和 DeepSeek 官方余额接口。
- 今日与本月消费使用 DeepSeek 平台网页所用的私有接口，并非公开 API，可能随平台改版而暂时失效。余额来自 DSH 账号服务使用的同一平台余额来源，不依赖该私有用量接口。
- 还没有登录 DSH 的 DeepSeek 账号时，插件会尝试读取 DSH 已配置的 `DEEPSEEK_API_KEY`；此时只能显示余额，今日和本月无法读取。

## 配色

金额使用 `color-mix(in srgb, …)` 将 DSH 的主题强调色混入正文主色，再以 105° 小跨度线性渐变着色；不是高饱和纯色。浅色主题取较深的混合比例形成宝石墨色，深色主题取较浅比例形成粉彩。

| 读数 | 色系 | 浅色主题渐变端点（对白底对比度） | 深色主题渐变端点（对深色底对比度） |
| --- | --- | --- | --- |
| 余额 | 蓝 | `#3156a3 → #3864c0`（7.02 → 5.60） | `#b7d0fd → #96bcfe`（11.68 → 9.48） |
| 今日 | 翡翠绿 | `#196b3a → #1a7d41`（6.55 → 5.18） | `#92e1b0 → #5ed48a`（11.83 → 9.78） |
| 本月 | 鸢尾紫 | `#572ca4 → #6833c6`（9.12 → 7.30） | `#d4c8fb → #beaafa`（11.68 → 8.96） |

表中颜色/对比度是按 DSH `0.3.0-rc.4` 的 `design-platform.css` token 计算的名义值；两端均达到普通文本 ≥ 5:1。实际颜色随主题 token 变化，并非截图取色。过期旧值、首次失败占位、加载占位以及部分降级时不可用的今日/本月读数回到中性次级色。`0.4.0-rc.1` 上已核对本插件使用的 `webServer.register`、`deepseekAccount.getPlatformSession()`、`credentials.resolve()`、`conversation.composer.dock` 槽位与 `locale.register`，升级指南未列出影响这些表面的变更。

## 开发与验证

测试只依赖 Node.js 内置模块，不需要安装 npm 依赖。本仓库在 DSH 自带的 Node.js 24.22.3 下通过全部测试。

```bash
npm test
npm run syntax
```

源码结构：

| 文件 | 作用 |
| --- | --- |
| `index.js` | Host 入口：注册只读状态路由、10 秒短期缓存、并发去重 |
| `lib/collect.js` | 使用 DSH 账号会话或 API Key 回退采集数据 |
| `lib/usage.js` | 纯函数：北京时间边界、平台响应校验、钱包与消费解析 |
| `client.js` | Client 入口：`conversation.composer.dock` 行内常驻读数、自动刷新、可见状态、读屏与本地化 |
| `locale/*.json` | 插件页标题、说明与元数据 |
| `icon.svg` | 原创矢量图标 |
| `tests/*.test.mjs` | 20 项自动化测试 |

测试覆盖 20 项：北京时间与跨月边界、钱包与消费解析（含零用量）、平台错误分类、用量接口降级、账号会话路径、API Key 回退以及敏感令牌不外泄。接口字段和平台请求头的行为参考了 DSH 0.3.0-rc.4 自带的账号实现，以及社区公开的 DeepSeek 用量接口说明；本插件代码和图标为独立实现。

## 更新日志

- **1.2.0**：放宽 `engines.dsh` 为 `^0.3.0-rc.4 || ^0.4.0-rc.1`，修复在 DSH `0.4.0-rc.1` 上因陈旧版本声明被拒绝加载（`incompatible-version`）的问题；补齐 `homepage`、`repository`、`bugs`、`keywords` 元数据，指向 [GitHub 仓库](https://github.com/a10172198/dsh-Simple-balance-mini-plugin)；同步仓库的 README、LICENSE 与 CI 配置。功能代码未改动。

提交前请确认 `npm test` 与 `npm run syntax` 均通过。问题反馈请使用 GitHub Issues；请勿在 Issue 中粘贴账号令牌、API Key 或完整上游响应。

## English

Balance glance is an MIT-licensed plugin for DeepSeek Harness (DSH) `0.3.0-rc.4` through `0.4.0-rc.1`. It keeps your DeepSeek balance, today's spend, and the current month's spend visible in the composer status bar. The three values refresh every 60 seconds, follow Beijing time (UTC+8), and use muted theme-aware gradients; failed requests never masquerade as zero. Account tokens stay in the Host process and never reach the browser. Version `1.2.0` widens `engines.dsh` to `^0.3.0-rc.4 || ^0.4.0-rc.1` so the plugin loads on DSH `0.4.0-rc.1`, and adds the [GitHub repository](https://github.com/a10172198/dsh-Simple-balance-mini-plugin) metadata.

To install, clone this repository and select its root directory (the directory containing `package.json`) via **Plugins → Add plugin** in DSH. No dependencies or build step are required. Today's and this month's spend rely on DeepSeek Platform's private, login-backed usage endpoint and may temporarily become unavailable if that endpoint changes; balance remains available through the signed-in account or a configured `DEEPSEEK_API_KEY` (balance only with an API key). Run `npm test` and `npm run syntax` to validate the plugin. Full documentation is currently in Chinese above.

## License

[MIT](LICENSE) © 2026 a10172198
