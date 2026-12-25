---
id: clients.rich-renderers
title: 终端富文本渲染器（LaTeX 与 Mermaid）
kind: subsystem
tier: T2
v: na
source:
  - packages/latex/package.json
  - packages/latex/src/plugin.ts
  - packages/merman/package.json
  - packages/merman/src/plugin.ts
  - packages/cli-rs/crates/latex/Cargo.toml
  - packages/cli-rs/crates/latex/src/lib.rs
  - packages/cli-rs/crates/mermaid/Cargo.toml
  - packages/cli-rs/crates/mermaid/src/lib.rs
  - packages/cli-rs/crates/mermaid/src/plugin.rs
symbols:
  - "@opencode/latex"
  - "@opencode/merman"
  - opencode-latex
  - opencode-mermaid
  - MAX_SOURCE_BYTES
  - inlineLatexText
  - createLatexCodeBlockRenderer
  - createMermaidCodeBlockRenderer
  - resolveOpenCodeDiagramPalette
  - Kind
  - SyntaxError
  - detect
related:
  - tui.feature-plugins
  - tui.cli-rs
  - plugin-api.tui
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 为终端 TUI 提供两套零外部进程、纯 Unicode 单元格渲染的富文本插件包：`@opencode/latex`（`packages/latex/`）与 `@opencode/merman`（`packages/merman/`），并在 Rust CLI/TUI `packages/cli-rs/` 中维护对应的孪生 crate `opencode-latex` 与 `opencode-mermaid`。

## 能回答的问题

- `packages/latex/` 与 `packages/merman/` 如何通过 `@opencode/plugin/tui` 注册到 TUI Markdown 管线？
- `opencode-mermaid` 与 `@opencode/merman` 支持哪 6 种 Mermaid 图表类型？
- 流式输出时 Mermaid 语法尚未闭合，Rust 孪生插件如何避免画面闪回原始代码？
- `opencode-latex` 有哪些输入长度与单元格数量保护？

## TypeScript 与 Rust 孪生包矩阵

| 能力 | TS 包（OpenTUI） | 插件 ID | Rust 孪生 Crate（`cli-rs`） | 依赖边界 |
| --- | --- | --- | --- | --- |
| LaTeX 公式（代码块 + 行内） | `packages/latex`（`@opencode/latex`） [E: packages/latex/package.json:3] | `opencode.latex` [E: packages/latex/src/plugin.ts:6] | `packages/cli-rs/crates/latex`（`opencode-latex`） [E: packages/cli-rs/crates/latex/Cargo.toml:2] | Rust 侧仅依赖 `opencode-plugin-abi`、`unicode-segmentation`、`unicode-width` [E: packages/cli-rs/crates/latex/Cargo.toml:14] |
| Mermaid 图表（代码块） | `packages/merman`（`@opencode/merman`） [E: packages/merman/package.json:3] | `opencode.merman` [E: packages/merman/src/plugin.ts:6] | `packages/cli-rs/crates/mermaid`（`opencode-mermaid`） [E: packages/cli-rs/crates/mermaid/Cargo.toml:2] | Rust 侧仅依赖 `opencode-plugin-abi`、`indexmap`、`regex`、`unicode-segmentation` [E: packages/cli-rs/crates/mermaid/Cargo.toml:16] |

两套 TS 包都是私有 workspace 包，导出 `./markdown`、`./plugin`（`merman` 另导出 `./palette`） [E: packages/latex/package.json:8] [E: packages/merman/package.json:8]。

## LaTeX 渲染器（`packages/latex` 与 `crates/latex`）

### 注册与渲染路径

- TS 插件通过 `Plugin.define` 调用 `context.markdown.registerCodeBlockRenderer("latex", render)`、`"math"` 与 `context.markdown.registerInlineMathRenderer(inlineLatexText)`，主题色取自 `context.theme.text.{base,muted}` [E: packages/latex/src/plugin.ts:12] [E: packages/latex/src/plugin.ts:13] [E: packages/latex/src/plugin.ts:14]。
- TS 模块拆分：`parser.ts` → `layout.ts` → `render.ts`（另有 `inline.ts`、`symbols.ts`、`limits.ts`、`types.ts`、`markdown.ts`）。
- Rust 孪生 `opencode-latex` 对称拆分为 `parse.rs`、`layout.rs`、`inline.rs`、`symbols.rs` 与 `oracle_rust.json`，在 `setup` 中注册 `latex` / `math` 代码块与 `inline_math`，并监听 `on_fence_gone` 回收按 fence key 缓存的渲染结果 [E: packages/cli-rs/crates/latex/src/lib.rs:34] [E: packages/cli-rs/crates/latex/src/lib.rs:38] [E: packages/cli-rs/crates/latex/src/lib.rs:43]。

### 保护阈值与回退

- `opencode-latex` 限制源码长度为 `1..=4096` UTF-8 字节（`MAX_SOURCE_BYTES = 4096`） [E: packages/cli-rs/crates/latex/src/lib.rs:20] [E: packages/cli-rs/crates/latex/src/lib.rs:77]。
- 若布局超出 `layout::BLOCK_CELLS` 上限、公式为空或全空白不可见，则返回错误；`draws()` 返回 `false` 使宿主回退显示原始代码 [E: packages/cli-rs/crates/latex/src/lib.rs:47] [E: packages/cli-rs/crates/latex/src/lib.rs:68] [E: packages/cli-rs/crates/latex/src/lib.rs:70]。
- `inline_line()` 只渲染单行并继承周围前景色（`\textcolor` 例外），无效 TeX 返回 `None` [E: packages/cli-rs/crates/latex/src/lib.rs:52]。

## Mermaid 渲染器（`packages/merman` 与 `crates/mermaid`）

### 注册与支持的 6 种图表

- TS 插件注册 `mermaid` 代码块渲染器，调色板通过 `resolveOpenCodeDiagramPalette(context.theme, context.themeMode)` 从主题与明暗模式解析 [E: packages/merman/src/plugin.ts:8] [E: packages/merman/src/plugin.ts:11]。
- TS 与 Rust 孪生均支持并检测 **6 类** 图表（`Kind` 枚举）：`Flowchart`、`Sequence`、`State`、`Timeline`、`GitGraph`、`Gantt` [E: packages/cli-rs/crates/mermaid/src/lib.rs:21] [E: packages/cli-rs/crates/mermaid/src/lib.rs:22] [E: packages/cli-rs/crates/mermaid/src/lib.rs:23] [E: packages/cli-rs/crates/mermaid/src/lib.rs:24] [E: packages/cli-rs/crates/mermaid/src/lib.rs:25] [E: packages/cli-rs/crates/mermaid/src/lib.rs:26]。
- TS 额外提供 `bun run audit:layouts` 脚本（`script/layout-audit.ts`）做布局回归审计 [E: packages/merman/package.json:14]。

### 流式防闪烁与缓存

在 `crates/mermaid/src/plugin.rs` 中，每个代码块按 `fence.key` 缓存上一次成功绘制的 `Drew { kind, code, width, palette }` [E: packages/cli-rs/crates/mermaid/src/plugin.rs:24]：

- 如果源码、布局宽度（超过 120 列后折叠到同一宽度）与调色板都没变，直接返回 `Fenced::Keep` 避免重绘 [E: packages/cli-rs/crates/mermaid/src/plugin.rs:47] [E: packages/cli-rs/crates/mermaid/src/plugin.rs:50]。
- 如果流式追加导致新文本暂时触发 `Rendered::Syntax`，且类型仍与上一帧相同，则继续返回 `Fenced::Keep` 保留上一帧完整图表，避免闪烁 [E: packages/cli-rs/crates/mermaid/src/plugin.rs:55] [E: packages/cli-rs/crates/mermaid/src/plugin.rs:57] [E: packages/cli-rs/crates/mermaid/src/plugin.rs:59]。
- 块从屏幕消失后通过 `on_fence_gone` 从 `Shown` map 中移除 [E: packages/cli-rs/crates/mermaid/src/plugin.rs:40]。

## Gotcha

- 两个 Rust 孪生 crate 都刻意只依赖 `opencode-plugin-abi`，不依赖 `opentui` 或宿主 widget 类型，由宿主将返回的 `Fenced` 行/span 转换为终端控件 [E: packages/cli-rs/crates/latex/Cargo.toml:14] [E: packages/cli-rs/crates/mermaid/Cargo.toml:16]。
- `opencode-mermaid` 开启 `#![allow(clippy::int_plus_one)]`，以保持边界检查表达式与 TS 源的 `right = left + width - 1` 逐字对齐便于核对移植一致性 [E: packages/cli-rs/crates/mermaid/src/lib.rs:3]。
- `packages/merman` 在 `mermaid` 代码块顶部增加 1 行 margin 交给 Core Markdown 处理，而 Rust Markdown 宿主自身负责块间距，因此 `fenced()` 不重复插入空行 [E: packages/cli-rs/crates/mermaid/src/plugin.rs:73]。

## Sources

- `packages/latex/package.json`
- `packages/latex/src/plugin.ts`
- `packages/merman/package.json`
- `packages/merman/src/plugin.ts`
- `packages/cli-rs/crates/latex/Cargo.toml`
- `packages/cli-rs/crates/latex/src/lib.rs`
- `packages/cli-rs/crates/mermaid/Cargo.toml`
- `packages/cli-rs/crates/mermaid/src/lib.rs`
- `packages/cli-rs/crates/mermaid/src/plugin.rs`

## 相关

- [TUI Feature 插件](../tui/feature-plugins.md)
- [Rust CLI / TUI (`cli-rs`)](../tui/cli-rs.md)
- [TUI Plugin API](../../surface/plugin-api/tui.md)
