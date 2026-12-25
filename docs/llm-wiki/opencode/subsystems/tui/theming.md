---
id: tui.theming
title: 语义主题令牌引擎（Theme Tokens）
kind: subsystem
tier: T2
v: na
source:
  - packages/theme/package.json
  - packages/theme/src/tui/index.ts
  - packages/theme/src/tui/schema.ts
  - packages/theme/src/tui/resolve.ts
  - packages/tui/src/theme/index.ts
  - packages/tui/src/theme/component.ts
  - packages/tui/src/theme/v1.ts
  - packages/tui/src/theme/resolve.ts
  - packages/tui/src/theme/system.ts
  - packages/tui/src/theme/discovery.ts
  - packages/tui/src/context/theme.tsx
  - AGENTS.md
symbols: [HueStep, ActionVariant, ActionState, SurfaceName, FeedbackKind, ThemeDocument, parseThemeDocument, resolveThemeDocument, createComponentTheme, getOpenCodeTheme, getOpenCodeClassicTheme, DEFAULT_THEMES, discoverThemes, generateSystem, terminalMode, ThemeProvider, useTheme]
related: [tui.architecture, tui.dialog-kit, tui.session-screen, config.tui, ref.themes, tui.cli-rs]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode `2.6.7` 把语义主题令牌引擎独立为 `@opencode/theme`（`packages/theme/`），以 `HueStep`（`100`–`900`）、`accent`/`interactive`/`neutral` 三大语义色阶与状态化的 `text`/`background`/`action`/`formfield`/`feedback`/`diff`/`find`/`syntax`/`markdown` 令牌取代旧版扁平颜色表；`packages/tui/src/theme/` 负责内置资产（2 套 v2 主题 + 33 个 `assets/*.json` 旧版 JSON，其中 32 套注册在 `DEFAULT_THEMES`）、V1 迁移、`system` 终端调色板派生与 SolidJS 上下文 [E: packages/theme/src/tui/schema.ts:3] [E: packages/tui/src/theme/index.ts:29] [E: packages/tui/src/theme/v1.ts:37]。

## 能回答的问题

- `@opencode/theme` 定义了哪些语义令牌角色、状态修饰符与 `@footer` 子表面（surface）？
- `AGENTS.md` 中的 `TUI Theme Tokens` 规范对组件取色有哪些强制约束？
- TUI 如何合并内置 v2 主题、`DEFAULT_THEMES`（V1 JSON 自动迁移）、自定义文件与 `system` 动态主题？
- 终端调色板（OSC palette）查询与明暗模式锁定（`lock`/`unlock`）如何避免首帧闪烁？
- `useTheme().surface("dialog")` 如何实现对话框局部令牌覆盖而不泄漏到外层？

## 职责边界

- **所属层**：视觉令牌 Schema 与运行时解析层（`v: na`）。完整内置主题清单见 [ref.themes](../../reference/themes.md)，用户配置项见 [config.tui](../../surface/config/tui.md)。
- **跨包结构**：
  - `packages/theme/`（发布为 `@opencode/theme`，导出 `./tui` 与 `./tui/v1`）只依赖 `@opentui/core` 与 `effect`，负责 Effect Schema、色彩空间转换（`rgbToOklch` / `contrast`）、令牌展开/解析、语法高亮生成与 V1 迁移器 [E: packages/theme/package.json:18] [E: packages/theme/src/tui/index.ts:44]。
  - `packages/tui/src/theme/` 负责打包 JSON 资产、发现用户目录自定义主题、从终端 16 色调色板合成 `system` 主题以及暴露 `ComponentTheme` [E: packages/tui/src/theme/index.ts:1] [E: packages/tui/src/theme/component.ts:5]。
  - `packages/tui/src/context/theme.tsx` 负责 SolidJS 响应式 `store`、缓存终端调色板、监听 `SIGUSR2` 热刷新与抛出 `ThemeError` 事件 [E: packages/tui/src/context/theme.tsx:76]。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/theme/src/tui/schema.ts` | 332 行语义令牌 Effect Schema：`HueStep`、`ActionVariant`、`ActionState`、`SurfaceName`、`FeedbackKind`、`SyntaxToken`、`MarkdownToken`、`DiffDefinition`、`FindDefinition`、`DialogTokensDefinition` [E: packages/theme/src/tui/schema.ts:3] |
| `packages/theme/src/tui/resolve.ts` | `parseThemeDocument()`、`resolveThemeDocument()`、`resolveTheme()` [E: packages/theme/src/tui/resolve.ts:45] |
| `packages/tui/src/theme/index.ts` | 汇总 `opencode`、`opencode-classic`、`DEFAULT_THEMES`、`customThemes`、`system` 优先级与 `parseTheme()` `WeakMap` 缓存 [E: packages/tui/src/theme/index.ts:29] |
| `packages/tui/src/theme/assets/v2/opencode.json` | 默认 v2 语义主题（使用 `base` 与 `$hue.neutral.100` 等引用）[E: packages/tui/src/theme/assets/v2/opencode.json:2] |
| `packages/tui/src/theme/assets/v2/opencode-classic.json` | 原默认主题的 v2 保留版 `"opencode-classic"` [E: packages/tui/src/theme/index.ts:35] |
| `packages/tui/src/theme/v1.ts` | 注册 32 个旧版 `assets/*.json` 到 `DEFAULT_THEMES`（`assets/opencode.json` 未加入 `DEFAULT_THEMES`）[E: packages/tui/src/theme/v1.ts:37] |
| `packages/tui/src/theme/component.ts` | `createComponentTheme()`：惰性 getter 代理与共享 `Map<SurfaceName, ComponentTheme>` 缓存 [E: packages/tui/src/theme/component.ts:5] |
| `packages/tui/src/theme/system.ts` | `terminalMode()` 与 `generateSystem()` 终端调色板派生 [E: packages/tui/src/theme/system.ts:4] |
| `packages/tui/src/theme/discovery.ts` | `discoverThemes()` 扫描配置目录加载自定义主题 JSON [E: packages/tui/src/theme/discovery.ts:4] |
| `packages/tui/src/context/theme.tsx` | 448 行 `ThemeProvider`、`useTheme()`、`useThemes()`、`createThemeSource()` [E: packages/tui/src/context/theme.tsx:76] |

## 数据模型

### 语义令牌表

| 域 | Schema 定义 | 说明 |
| --- | --- | --- |
| **色阶 `hue`** | `HueStep`（`100`–`900`）+ 必填语义色 `accent` / `interactive` / `neutral` | 禁止组件直接读取 `theme.hue`，仅用于主题内部引用（`$hue.<name>.<step>`）[E: packages/theme/src/tui/schema.ts:3] [E: packages/theme/src/tui/schema.ts:51] [E: AGENTS.md:31] |
| **分类色 `categorical`** | 非空 `HueName[]` | 图表/多标签分类色板 [E: packages/theme/src/tui/schema.ts:38] |
| **状态修饰符** | `ActionState` / `FormfieldState`: `disabled`、`pressed`、`focused`、`selected`、`hovered` | 在文档中以 `$<state>` 键名声明 [E: packages/theme/src/tui/schema.ts:10] |
| **动作 `action`** | `ActionVariant`: `primary`、`secondary`、`destructive` | 挂在 `text.action` 与 `background.action` 下 [E: packages/theme/src/tui/schema.ts:7] [E: packages/theme/src/tui/schema.ts:79] |
| **反馈 `feedback`** | `FeedbackKind`: `error`、`warning`、`success`、`info` | 专用于结果/状态反馈（`text.feedback`、`background.feedback`）[E: packages/theme/src/tui/schema.ts:21] [E: AGENTS.md:32] |
| **表面 `surface`** | `SurfaceName`: `"dialog"`、`"dialog.footer"` | `DialogTokensDefinition` 支持嵌套 `@footer` 覆盖 [E: packages/theme/src/tui/schema.ts:14] [E: packages/theme/src/tui/schema.ts:214] |
| **文本与背景** | `text.{base,muted,faint,selection}`、`background.{base,selection,raised.{base,high,max}}`、`border.base`、`scrollbar.base` | 基础层级与抬升表面 [E: packages/theme/src/tui/schema.ts:90] [E: packages/theme/src/tui/schema.ts:201] |
| **领域专用** | `diff`（added/removed/context/hunkHeader/highlight/lineNumber）、`find`（match/current）、`syntax`（9 令牌）、`markdown`（14 令牌） | `find` 可选，缺省回退至 raised 与 focused 令牌 [E: packages/theme/src/tui/schema.ts:170] |

### `AGENTS.md` 强制主题规范

仓内 `AGENTS.md` 的 `TUI Theme Tokens` 小节规定 [E: AGENTS.md:29]：

- 按语义角色而非当前颜色选取令牌；禁止直接使用 `theme.hue` 或借用无关语义令牌凑外观。
- `text.feedback` / `background.feedback` 仅用于错误、警告、成功与提示信息；表单控件文字/序号/选中标记使用 `formfield` 状态，按钮与操作使用 `action` 状态。
- 缺少所需语义角色时必须先扩展 Schema、默认值、解析与类型定义，并验证内置明暗主题及自定义主题回退路径。

## 控制流

### 1. 主题注册优先级与 V1 迁移

`listThemes()` 按从低到高优先级合并：`DEFAULT_THEMES`（32 个 V1 JSON）→ `opencode`（`assets/v2/opencode.json`）→ `opencode-classic`（`assets/v2/opencode-classic.json`）→ `customThemes`（用户配置目录发现）→ `system`（终端调色板实时派生，缺失时回退已有 `themes.system` 或 `themes.opencode`）[E: packages/tui/src/theme/index.ts:40]。`parseTheme()` 检测源对象含 `"theme"` 键时调用 `@opencode/theme/tui` 的 `migrateV1` 或 `migrateV1NewDesigns` 自动迁为 `ThemeDocument`，否则走 `parseThemeDocument()`；结果按 `current` 与 `newDesigns` 两个 `WeakMap` 缓存 [E: packages/tui/src/theme/index.ts:20] [E: packages/tui/src/theme/index.ts:68]。

### 2. 首帧不阻塞与终端调色板探测

1. 初始化时先读 `Storage` 键 `"system-theme"` 中缓存的 `TerminalColors`；若可用则立即调用 `setSystemTheme(generateSystem(palette, store.mode))` 完成首屏绘制 [E: packages/tui/src/context/theme.tsx:135] [E: packages/tui/src/context/theme.tsx:183]。
2. `onMount()` 异步执行 `discoverThemes(configDirectories(config, process.cwd()))`；完成后把 `store.ready` 置 `true` [E: packages/tui/src/context/theme.tsx:76] [E: packages/tui/src/context/theme.tsx:174]。
3. 首帧输出并等待 `50ms` 后，`App()` 调用 `themes.afterPaint()` 开启 `canProbe = true`；仅当激活主题为 `"system"` 时才会触发 `renderer.getPalette({ size: 16 })` 并把新调色板写回缓存 [E: packages/tui/src/app.tsx:536] [E: packages/tui/src/context/theme.tsx:207]。
4. `SIGUSR2` 信号订阅通过 `createThemeSource()` 触发主题重扫描 [E: packages/tui/src/context/theme.tsx:81]。

### 3. `surface()` 局部覆盖

`createComponentTheme()` 返回使用 `get` 访问器代理的 `ComponentTheme`，并共享同一个 `Map<SurfaceName, ComponentTheme>` 缓存。因此即便在已调用 `useTheme().surface("dialog")` 的子树内再次调用 `surface("dialog.footer")`，路径仍保持绝对语义名而非相对嵌套拼接 [E: packages/tui/src/theme/component.ts:5]。

## 设计动机与权衡

- **独立 `@opencode/theme` 包**：让桌面端、CLI、TUI 与外部分发包共享同一套 Schema 与 JSON Schema 发布能力（注释注明正则仅带 `u` 标志以兼容 JSON Schema 生成）[E: packages/theme/src/tui/schema.ts:28] [E: packages/theme/package.json:2]。
- **首帧与 OSC 探测解耦**：终端调色板查询会与帧输出串行化，若在首帧前发起会造成可见黑屏；缓存 `system-theme` + `afterPaint()` 兼顾冷启动速度与颜色准确度 [E: packages/tui/src/context/theme.tsx:175] [E: packages/tui/src/context/theme.tsx:202]。
- **兼容期双轨并存**：`packages/tui/src/theme/resolve.ts` 与 `v1.ts` 保留 V1 颜色解析器以服务旧版自定义主题与尚未迁完的兼容路径 [E: packages/tui/src/theme/resolve.ts:5]。

## Gotcha

- `packages/tui/src/theme/assets/` 下共有 `33` 个顶层 `.json` 文件（含旧版 `opencode.json`）及 `2` 个 `v2/*.json` 文件；`DEFAULT_THEMES` 只收录了除顶层 `opencode.json` 外的 `32` 个旧版主题，`opencode` 与 `opencode-classic` 均由 `assets/v2/` 供应 [E: packages/tui/src/theme/v1.ts:37] [E: packages/tui/src/theme/index.ts:10]。
- `refreshPalette()` 在 `renderer.paletteDetectionStatus === "detecting"` 时不会取消进行中的探测，而是共享它并设置 `retry = true`，待完成后自动补发一次新鲜探测 [E: packages/tui/src/context/theme.tsx:215]。
- `store` 与 `themeSources` 在 `context/theme.tsx` 模块顶层创建，因此 `ThemeError` 通过独立 `createThemeErrors()` 队列缓冲，在 `ThemeErrorToast` 挂载前发射的错误也能被补收 [E: packages/tui/src/context/theme.tsx:41] [E: packages/tui/src/context/theme.tsx:117]。

## Sources

- `AGENTS.md`
- `packages/theme/package.json`
- `packages/theme/src/tui/index.ts`
- `packages/theme/src/tui/schema.ts`
- `packages/theme/src/tui/resolve.ts`
- `packages/tui/src/theme/index.ts`
- `packages/tui/src/theme/component.ts`
- `packages/tui/src/theme/v1.ts`
- `packages/tui/src/theme/resolve.ts`
- `packages/tui/src/theme/system.ts`
- `packages/tui/src/theme/discovery.ts`
- `packages/tui/src/context/theme.tsx`
- `packages/tui/src/theme/assets/v2/opencode.json`
- `packages/tui/src/app.tsx`

## 相关

- [tui.architecture](./architecture.md)
- [tui.dialog-kit](./dialog-kit.md)
- [tui.session-screen](./session-screen.md)
- [config.tui](../../surface/config/tui.md)
- [ref.themes](../../reference/themes.md)
- [tui.cli-rs](./cli-rs.md)
