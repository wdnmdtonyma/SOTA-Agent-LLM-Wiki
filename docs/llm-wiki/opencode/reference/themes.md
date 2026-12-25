---
id: ref.themes
title: TUI Themes & V2 Token Schema
kind: catalog
tier: T3
v: na
source:
  - packages/theme/src/tui/schema.ts
  - packages/theme/src/tui/index.ts
  - packages/tui/src/theme/index.ts
  - packages/tui/src/theme/v1.ts
  - packages/tui/src/theme/system.ts
symbols:
  - ThemeDocument
  - ThemeDefinition
  - BaseThemeDefinition
  - ModeDefinition
  - SyntaxToken
  - MarkdownToken
  - DEFAULT_THEMES
  - getOpenCodeTheme
  - getOpenCodeClassicTheme
  - allThemes
  - parseTheme
  - generateSystem
related:
  - tui.theming
  - config.tui
  - ref.config-keys
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 TUI 主题系统由共享包 `@opencode/theme`（`packages/theme/src/tui/`）定义 **V2 语义色阶 Schema**（`ThemeDocument`），并在 `packages/tui/src/theme/` 中内置 **2 个 V2 主题**（`opencode`、`opencode-classic`）、**32 个注册的 V1 内置主题**（经 `migrateV1` / `migrateV1NewDesigns` 自动迁移）及 **1 个运行时 `system` 主题**；另有 1 份未注册的遗留 `assets/opencode.json` V1 副本。

## 能回答的问题

- V2 `ThemeDocument` 的顶层结构、色阶与语义 token 有哪些？
- `packages/tui/src/theme/` 一共内置了哪些主题，优先级如何合并？
- `assets/opencode.json` 与 `assets/v2/opencode.json` 的区别是什么？
- `system` 主题如何从终端 ANSI 调色板动态生成，以及如何判定明暗模式？

## V2 Theme Schema（`packages/theme/src/tui/schema.ts`）

- JSON Schema URL 为 `https://opencode.ai/theme.json` [E: packages/theme/src/tui/schema.ts:313]。
- `ThemeDocument` 由 `base`（`BaseThemeDefinition`）和 `light` / `dark`（`ModeDefinition`，至少提供其一）组成 [E: packages/theme/src/tui/schema.ts:318]。
- `HueStep` 取值 9 档字符串键 `"100"`–`"900"`（数字字面量 `[100, 200, 300, 400, 500, 600, 700, 800, 900]`），必填语义色相 `SemanticHue` 为 `"accent" | "interactive" | "neutral"` [E: packages/theme/src/tui/schema.ts:3]。
- `ColorValue` 接受 hex（3/4/6/8 位）、`"transparent"` 或 `$` 前缀引用；`HueColorValue` 仅接受 hex 或 `$hue.<name>.<100..900>` [E: packages/theme/src/tui/schema.ts:28]。
- `ActionVariant` 为 `"primary" | "secondary" | "destructive"`；`ActionState` / `FormfieldState` 为 `"disabled" | "pressed" | "focused" | "selected" | "hovered"`（键名前缀 `$`）[E: packages/theme/src/tui/schema.ts:7]。
- `FeedbackKind` 为 `"error" | "warning" | "success" | "info"`；`SurfaceName` 为 `"dialog" | "dialog.footer"`（对应 `@dialog` 与 `@dialog.@footer` 覆写块）[E: packages/theme/src/tui/schema.ts:14]。

### V2 Token 家族

| 顶层键 | 子键 / 枚举 | 必填性（`CompleteThemeTokensDefinition`） | 源码 |
|---|---|---|---|
| `hue` | `accent`, `interactive`, `neutral` + 自定义色相（9 档色阶或 `$hue.*` 引用） | `ModeDefinition` 必填 | [E: packages/theme/src/tui/schema.ts:55] |
| `categorical` | 非空色相名数组 | `BaseThemeDefinition` 必填，`ModeDefinition` 可覆写 | [E: packages/theme/src/tui/schema.ts:37] |
| `text` | `base`, `muted`, `faint?`, `selection?`, `action.{primary,secondary,destructive}`, `formfield`, `feedback.{error,warning,success,info}.{base,muted?}` | `base`/`muted`/`action`/`formfield`/`feedback.*.base` 必填 | [E: packages/theme/src/tui/schema.ts:245] |
| `background` | `base`, `selection?`, `raised.{base,high,max}`, `action.*`, `formfield`, `feedback.{error,warning,success,info}.base` | `base`/`raised`/`action`/`formfield`/`feedback.*.base` 必填 | [E: packages/theme/src/tui/schema.ts:255] |
| `border` | `base` | 必填 | [E: packages/theme/src/tui/schema.ts:268] |
| `scrollbar` | `base` | 必填 | [E: packages/theme/src/tui/schema.ts:269] |
| `diff` | `text.{added,removed,context,hunkHeader}`, `background.{added,removed,context}`, `highlight.{added,removed}`, `lineNumber.{text,background.{added,removed}}` | 必填 | [E: packages/theme/src/tui/schema.ts:270] |
| `find` | `text.current?`, `background.{match?,current?}` | 可选（缺省回退至 raised 与 focused token） | [E: packages/theme/src/tui/schema.ts:201] |
| `syntax` | **9** 个 `SyntaxToken`：`comment`, `keyword`, `function`, `variable`, `string`, `number`, `type`, `operator`, `punctuation` | 完整映射必填 | [E: packages/theme/src/tui/schema.ts:135] |
| `markdown` | **14** 个 `MarkdownToken`：`text`, `heading`, `link`, `linkText`, `code`, `blockQuote`, `emphasis`, `strong`, `horizontalRule`, `listItem`, `listEnumeration`, `image`, `imageText`, `codeBlock` | 完整映射必填 | [E: packages/theme/src/tui/schema.ts:150] |
| `@dialog` | 嵌套 `ThemeTokensDefinition` + `@footer?` | 可选 | [E: packages/theme/src/tui/schema.ts:221] |

### `@opencode/theme/tui` 辅助模块

- `packages/theme/src/tui/index.ts` 导出 `contrast`、`rgbToOklch`、`expandTheme`、`migrateV1`、`migrateV1NewDesigns`、`parseThemeDocument`、`resolveTheme`、`resolveThemeDocument`、`themeDecodeError`、`selectTheme`、`selectThemeMode`、`supportsThemeMode`、`themeModes`、`generateSyntax` [E: packages/theme/src/tui/index.ts:45]。
- `parseTheme()` 使用两个 `WeakMap`（`current` 与 `newDesigns`）按源对象缓存解析结果；含 `"theme"` 字段的 V1 JSON 经 `migrateV1` 或 `migrateV1NewDesigns` 迁移，含 `"base"` 字段的 V2 JSON 经 `parseThemeDocument` 解析 [E: packages/tui/src/theme/index.ts:68]。

## 内置主题清单（共 35 个注册/资产条目）

合并优先级在 `listThemes()` 中固定为：`DEFAULT_THEMES`（32 个 V1） < `opencode` 与 `opencode-classic`（2 个 V2） < `customThemes` < 生成的 `system`（缺省回退至 `themes.system ?? themes.opencode`）[E: packages/tui/src/theme/index.ts:40]。

### V2 内置主题（2 个，`packages/tui/src/theme/assets/v2/`）

| 主题名 | 文件 | 加载函数 | 说明 |
|---|---|---|---|
| `opencode` | `packages/tui/src/theme/assets/v2/opencode.json` | `getOpenCodeTheme()` | 默认主题，含 `light` 与 `dark` 双模式 [E: packages/tui/src/theme/index.ts:29] |
| `opencode-classic` | `packages/tui/src/theme/assets/v2/opencode-classic.json` | `getOpenCodeClassicTheme()` | 原版 OpenCode 视觉配色，保留为可选 V2 主题 [E: packages/tui/src/theme/index.ts:35] |

### V1 内置主题（32 个，`DEFAULT_THEMES` in `packages/tui/src/theme/v1.ts`）

注册表位于 `packages/tui/src/theme/v1.ts` 第 37–70 行 [E: packages/tui/src/theme/v1.ts:37]。

| 主题名 | 资产文件（`packages/tui/src/theme/assets/`） | 主题名 | 资产文件（`packages/tui/src/theme/assets/`） |
|---|---|---|---|
| `aura` | `aura.json` | `matrix` | `matrix.json` |
| `ayu` | `ayu.json` | `mercury` | `mercury.json` |
| `carbonfox` | `carbonfox.json` | `monokai` | `monokai.json` |
| `catppuccin` | `catppuccin.json` | `nightowl` | `nightowl.json` |
| `catppuccin-frappe` | `catppuccin-frappe.json` | `nord` | `nord.json` |
| `catppuccin-macchiato` | `catppuccin-macchiato.json` | `one-dark` | `one-dark.json` |
| `cobalt2` | `cobalt2.json` | `orng` | `orng.json` |
| `cursor` | `cursor.json` | `osaka-jade` | `osaka-jade.json` |
| `dracula` | `dracula.json` | `palenight` | `palenight.json` |
| `everforest` | `everforest.json` | `rosepine` | `rosepine.json` |
| `flexoki` | `flexoki.json` | `solarized` | `solarized.json` |
| `github` | `github.json` | `synthwave84` | `synthwave84.json` |
| `gruvbox` | `gruvbox.json` | `tokyonight` | `tokyonight.json` |
| `kanagawa` | `kanagawa.json` | `vercel` | `vercel.json` |
| `lucent-orng` | `lucent-orng.json` | `vesper` | `vesper.json` |
| `material` | `material.json` | `zenburn` | `zenburn.json` |

### 特殊与未注册条目

- **`system`**（动态生成）：`terminalMode(colors)` 按 BT.601 亮度公式 `0.299*r + 0.587*g + 0.114*b > 0.5` 判定 `"light"` / `"dark"` [E: packages/tui/src/theme/system.ts:4]；`generateSystem(colors, mode)` 以终端 `defaultBackground`/`defaultForeground` 与 ANSI palette 0–15 合成透明背景的 V1 主题对象（`diffAlpha` 暗色 `0.22`、亮色 `0.14`）[E: packages/tui/src/theme/system.ts:11]。
- **`packages/tui/src/theme/assets/opencode.json`**（第 33 个 `assets/*.json` 文件）：未导入 `DEFAULT_THEMES`，仅作 V1→V2 迁移测试夹具与 `error-component.tsx` 回退配色参考（Rust `theme_oracle.rs` 亦注释其为 unused V1 copy 并跳过校验）[E: packages/cli-rs/crates/ui/tests/all/theme_oracle.rs:138]。

## Sources

- `packages/theme/src/tui/schema.ts`
- `packages/theme/src/tui/index.ts`
- `packages/tui/src/theme/index.ts`
- `packages/tui/src/theme/v1.ts`
- `packages/tui/src/theme/system.ts`
- `packages/tui/src/theme/assets/`
- `packages/tui/src/theme/assets/v2/`
- `packages/cli-rs/crates/ui/tests/all/theme_oracle.rs`

## 相关

- [tui.theming](../subsystems/tui/theming.md) — TUI 主题加载、监听与模式切换
- [config.tui](../surface/config/tui.md) — `tui.json` 中的主题与色彩模式配置
- [ref.config-keys](config-keys.md) — 配置键索引
