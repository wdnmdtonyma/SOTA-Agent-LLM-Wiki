---
id: clients.ui
title: 共享 UI、主题、本地化与导航菜单包
kind: subsystem
tier: T2
v: na
source:
  - packages/ui/package.json
  - packages/theme/package.json
  - packages/theme/src/tui/index.ts
  - packages/locale/package.json
  - packages/locale/src/index.ts
  - packages/nav-menus/package.json
  - packages/nav-menus/src/index.ts
symbols:
  - "@opencode/ui"
  - "@opencode/theme"
  - "@opencode/locale"
  - "@opencode/nav-menus"
  - LOCALES
  - LOCALE_COOKIE
  - LOCALE_HEADER
  - detectFromAcceptLanguage
  - resolveTheme
  - expandTheme
  - migrateV1
  - brandAssetsPath
  - logoFiles
related:
  - clients.desktop
  - tui.theming
  - peripheral.service-site
  - peripheral.data-platform
  - ref.themes
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本节点涵盖 OpenCode 2.x 跨 Web 站点与终端共享的 4 个前端/表现层包：`@opencode/ui`（SolidJS 组件与设计 tokens）、`@opencode/theme`（TUI 主题 schema/解析/迁移）、`@opencode/locale`（18 语言路由与检测）和 `@opencode/nav-menus`（无框架共享导航 Logo 菜单）。

## 能回答的问题

- `@opencode/ui` 在 SolidJS 桌面壳退出后还服务于哪些消费者，导出哪些子路径？
- `@opencode/theme` 如何解析、展开与迁移 V1 TUI 主题文档？
- `@opencode/locale` 支持哪 18 个语言代码，以及如何处理 RTL、cookie 与 `Accept-Language`？
- `@opencode/nav-menus` 为什么坚持零框架依赖？

## 四包职责总览

| 包路径 | npm 包名 | 发布 | 运行环境与职责 |
| --- | --- | --- | --- |
| `packages/ui/` | `@opencode/ui` | 公开 | SolidJS 组件库、47 个主题 JSON、CSS tokens、图标 spritesheet、动效与声音资源，供 `services/site` 与 `packages/data/app` 共享 [E: packages/ui/package.json:2] [E: packages/ui/package.json:11] |
| `packages/theme/` | `@opencode/theme` | 公开 | TUI 主题 Schema、OKLCH 对比度工具、展开/解析/选择与 V1→V2 主题迁移（导出 `./tui` 与 `./tui/v1`） [E: packages/theme/package.json:3] [E: packages/theme/package.json:19] [E: packages/theme/package.json:20] |
| `packages/locale/` | `@opencode/locale` | 私有 | 18 语言定义、路径前缀提取/剥离、BCP-47 标签、文字方向（`ar` 为 RTL）、cookie 与请求头解析 [E: packages/locale/package.json:3] [E: packages/locale/package.json:5] |
| `packages/nav-menus/` | `@opencode/nav-menus` | 私有 | 无框架共享顶部 Logo 右键/长按菜单与 lockup CSS（`opencode.ai`、docs、`/data` 等复用） [E: packages/nav-menus/package.json:3] [E: packages/nav-menus/package.json:5] |

## `@opencode/ui`（`packages/ui/`）

`packages/ui/` 在旧版 Electron 客户端被 Rune 替换后仍作为跨 Web 站点共享的设计 tokens、图标和 SolidJS UI 原语包继续维护 [E: packages/desktop/AGENTS.md:58]。其 `exports` 按领域提供细分入口：

- **交互与表单**：`./button`、`./icon-button`、`./split-button`、`./checkbox`、`./field`、`./inline-input`、`./radio`、`./redirect-paste`、`./search-list`、`./select`、`./switch`、`./text-input`、`./textarea`、`./typeahead` [E: packages/ui/package.json:39] [E: packages/ui/package.json:64] [E: packages/ui/package.json:71]。
- **数据展示与反馈**：`./accordion`、`./activity-ring`、`./avatar`、`./badge`、`./diff-changes`、`./keybind`、`./line-comment`（含状态机 `./line-comment/machine`）、`./loader`、`./progress-circle`、`./project-avatar`、`./toast` [E: packages/ui/package.json:35] [E: packages/ui/package.json:51] [E: packages/ui/package.json:53] [E: packages/ui/package.json:79]。
- **导航与覆盖层**：`./dialog`、`./menu`、`./mcp-sign-in`（含 `./mcp-sign-in/machine`）、`./segmented-control`、`./tab-state-indicator`、`./tabs`、`./tooltip` [E: packages/ui/package.json:41] [E: packages/ui/package.json:55] [E: packages/ui/package.json:65]。
- **动效、样式、主题与资产**：`./motion`、`./motion/solid`、`./motion-tuning*`、`./styles`、`./styles/tokens`、`./styles/tailwind`、`./theme`、`./theme/context`、`./icons/*`、`./fonts/*`、`./audio/*` [E: packages/ui/package.json:58] [E: packages/ui/package.json:87] [E: packages/ui/package.json:93]。

关键依赖包括 `@kobalte/core`、`@kitlangton/solid-motion`、`@pierre/diffs`、`@pierre/highlights`、`katex` `0.18.11`、`marked`、`fuzzysort`、`solid-list`、`solid-sonner` 以及 `knobs` [E: packages/ui/package.json:130] [E: packages/ui/package.json:138] [E: packages/ui/package.json:140]。`packages/ui/src/theme/themes/` 下包含 47 个 JSON 主题定义。在根 `.oxlintrc.json` 中，`packages/ui/**` 额外启用了一组 `anti-slop/*` 警告规则 [E: .oxlintrc.json:61]。

## `@opencode/theme`（`packages/theme/`）

`@opencode/theme` 只依赖 `@opentui/core` 与 `effect`，集中维护 TUI 主题系统 [E: packages/theme/package.json:30] [E: packages/theme/package.json:31]。`src/tui/` 导出以下核心能力：

- **Schema 定义**：`ThemeDocument`、`ThemeDefinition`、`BaseThemeDefinition`、`ModeDefinition`、`HueName`、`HueStep`、`SurfaceName`、`ActionState`、`FormfieldState`、`FeedbackKind`、`SyntaxToken`、`MarkdownToken` 等 Effect Schema [E: packages/theme/src/tui/index.ts:1] [E: packages/theme/src/tui/index.ts:17] [E: packages/theme/src/tui/index.ts:18]。
- **计算与选择**：`contrast`、`rgbToOklch`、`expandTheme`、`parseThemeDocument`、`resolveTheme`、`resolveThemeDocument`、`selectTheme`、`selectThemeMode` 与 `generateSyntax` [E: packages/theme/src/tui/index.ts:44] [E: packages/theme/src/tui/index.ts:45] [E: packages/theme/src/tui/index.ts:48] [E: packages/theme/src/tui/index.ts:50]。
- **V1 兼容迁移**：`migrateV1` 与 `migrateV1NewDesigns`，并在 `exports` 暴露 `./tui/v1` [E: packages/theme/src/tui/index.ts:46] [E: packages/theme/src/tui/index.ts:47] [E: packages/theme/package.json:20]。

## `@opencode/locale`（`packages/locale/`）

零运行时依赖纯 TS 包，固定支持 **18 个** `LOCALES`：`en`、`zh`、`zht`、`ko`、`de`、`es`、`fr`、`it`、`da`、`ja`、`pl`、`ru`、`uk`、`ar`、`no`、`br`、`th`、`tr` [E: packages/locale/src/index.ts:1]。

- Cookie 名固定 `oc_locale`，请求头固定 `x-opencode-locale` [E: packages/locale/src/index.ts:24] [E: packages/locale/src/index.ts:25]。
- `tag()` 将 `zh`/`zht`/`br` 分别映射为 `zh-Hans`/`zh-Hant`/`pt-BR`；`dir()` 仅对 `ar` 返回 `"rtl"`，其余 `"ltr"` [E: packages/locale/src/index.ts:98] [E: packages/locale/src/index.ts:102]。
- 提供 `fromPathname`、`strip`、`detectFromLanguages`、`detectFromAcceptLanguage`、`localeFromCookieHeader`、`cookie` 与 `clearCookie` [E: packages/locale/src/index.ts:76] [E: packages/locale/src/index.ts:138] [E: packages/locale/src/index.ts:170]。

## `@opencode/nav-menus`（`packages/nav-menus/`）

零运行时依赖、无框架设计，使不水合的文档页与纯 HTML 状态页都能共用同一套顶部 Logo 右键菜单（支持右键、`Shift+F10`、菜单键与长按） [E: packages/nav-menus/src/index.ts:1]。

- 通过 `data-nav-logo` 与 `data-nav-name` 属性挂载，`installNavMenus()` 渲染浮层到 `document.body` 并拷贝触发器祖先上的 `--nav-menu-*` CSS 变量以隔绝宿主样式 [E: packages/nav-menus/src/index.ts:83]。
- 导出 `brandAssetsPath`（指向 `/files/site/2026-11/opencode-brand-assets.zip`）与 `logoFiles`（light/dark × transparent/solid × logo/wordmark 共 8 份 SVG） [E: packages/nav-menus/src/index.ts:23] [E: packages/nav-menus/src/index.ts:26]。

## Sources

- `packages/ui/package.json`
- `packages/theme/package.json`
- `packages/theme/src/tui/index.ts`
- `packages/locale/package.json`
- `packages/locale/src/index.ts`
- `packages/nav-menus/package.json`
- `packages/nav-menus/src/index.ts`
- `packages/desktop/AGENTS.md`
- `.oxlintrc.json`

## 相关

- [OpenCode (Rune) 桌面与 WebGPU 客户端](desktop.md)
- [TUI 主题系统](../tui/theming.md)
- [主题目录](../../reference/themes.md)
- [官网与 V2 文档 Worker](../peripheral/service-site.md)
- [OpenCode Data 数据平台](../peripheral/data-platform.md)
