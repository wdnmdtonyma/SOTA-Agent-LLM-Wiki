---
id: ref.tui.component-types
title: TUI 组件类型目录(16 public / 18 files)
kind: catalog
tier: T3
pkg: tui
source:
  - packages/tui/src/index.ts
  - packages/tui/src/components/box.ts
  - packages/tui/src/components/cancellable-loader.ts
  - packages/tui/src/components/editor.ts
  - packages/tui/src/components/h-stack.ts
  - packages/tui/src/components/image.ts
  - packages/tui/src/components/input.ts
  - packages/tui/src/components/loader.ts
  - packages/tui/src/components/markdown.ts
  - packages/tui/src/components/mouse-region.ts
  - packages/tui/src/components/scroll-view.ts
  - packages/tui/src/components/select-list.ts
  - packages/tui/src/components/settings-list.ts
  - packages/tui/src/components/spacer.ts
  - packages/tui/src/components/text.ts
  - packages/tui/src/components/truncated-text.ts
  - packages/tui/src/components/v-stack.ts
  - packages/tui/src/components/stack.ts
  - packages/tui/src/components/alt-screen-flash.ts
symbols:
  - Box
  - CancellableLoader
  - Editor
  - HStack
  - Image
  - Input
  - Loader
  - Markdown
  - MouseRegion
  - ScrollView
  - SelectList
  - SettingsList
  - Spacer
  - Text
  - TruncatedText
  - VStack
evidence: explicit
status: verified
updated: cd9c7cd4bc
related:
  - subsys.tui.component-model
---

> `ref.tui.component-types` 是 `@earendil-works/pi-tui` 的 public concrete component catalog：逐实例列出 package root 导出的 16 个 UI component class、入口、职责和源码证据。`packages/tui/src/components/` 现有 18 个 `.ts` 文件；未导出的 `stack.ts` 与 `alt-screen-flash.ts` 不计入这 16 个实例。

## 能回答的问题

- `packages/tui/src/components/` 当前有哪些可复用 TUI component classes?
- 哪些组件只负责 display rendering,哪些组件还处理 keyboard input?
- 每个 component 的 constructor / options / callbacks 入口是什么?
- `Editor`、`Input`、`SelectList`、`Markdown` 这些核心组件分别承担什么职责?
- `packages/tui/src/index.ts` 对外导出了哪些 component symbols?

## Catalog 口径

本轮 L2 只采信 `packages/tui/src/components/` 和 `packages/tui/src/index.ts`;`Component` / `Focusable` 的 runtime protocol 定义位于 `packages/tui/src/tui.ts`,不在本轮允许证据范围内,因此本节点不把 protocol 语义作为已核 `[E]` 结论 [U]。

`packages/tui/src/index.ts` 是 component public export surface：公开 concrete class **16** 个（`Box` … `VStack`，含 `MouseRegion`）[E: packages/tui/src/index.ts:40] [E: packages/tui/src/index.ts:54] [E: packages/tui/src/index.ts:72] [E: packages/tui/src/index.ts:78]。`packages/tui/src/components/` 目录现有 **18** 个 `.ts` 文件；内部 `stack.ts`（`Stack` 基类，HStack/VStack 共用）与 `alt-screen-flash.ts`（`AltScreenFlashContainer`）不从 package root 导出，不计入这 16 个 public 实例 [E: packages/tui/src/components/stack.ts:32] [E: packages/tui/src/components/alt-screen-flash.ts:13] [I]。

## 组件实例目录

| 组件名 | 文件 | props / 入口 | 职责 | 关键 evidence |
| --- | --- | --- | --- | --- |
| `Box` | `packages/tui/src/components/box.ts` | `constructor(paddingX = 1, paddingY = 1, bgFn?)`; child API: `addChild`, `removeChild`, `clear`, `setBgFn`, `setPaddingX`; `render(width): readonly string[]` | Container component:按顺序通过 `renderChildLines()` 渲染 children,加水平/垂直 padding 与可选 background function;缓存仅以 `childLines` 引用和 `width` 为键,不再每帧调用 `bgFn("test")` 采样。 | class 实现 `Component` [E: packages/tui/src/components/box.ts:20];constructor/children API [E: packages/tui/src/components/box.ts:30] [E: packages/tui/src/components/box.ts:36] [E: packages/tui/src/components/box.ts:41] [E: packages/tui/src/components/box.ts:49] [E: packages/tui/src/components/box.ts:58] [E: packages/tui/src/components/box.ts:63];渲染 children 并应用 padding/background/cache [E: packages/tui/src/components/box.ts:94] [E: packages/tui/src/components/box.ts:103] [E: packages/tui/src/components/box.ts:112] [E: packages/tui/src/components/box.ts:127] [E: packages/tui/src/components/box.ts:137] |
| `CancellableLoader` | `packages/tui/src/components/cancellable-loader.ts` | Extends `Loader`; `signal`, `aborted`, `onAbort?`, `handleInput(data)`, `dispose()` | 可取消 loading indicator:继承 `Loader` 的显示/动画能力,额外持有 `AbortController`,在 cancel keybinding 命中时 abort 并触发 `onAbort`。 | extends `Loader` [E: packages/tui/src/components/cancellable-loader.ts:13];暴露 `signal` / `aborted` [E: packages/tui/src/components/cancellable-loader.ts:20] [E: packages/tui/src/components/cancellable-loader.ts:25];cancel keybinding handling aborts and calls callback [E: packages/tui/src/components/cancellable-loader.ts:29] [E: packages/tui/src/components/cancellable-loader.ts:31] [E: packages/tui/src/components/cancellable-loader.ts:32] [E: packages/tui/src/components/cancellable-loader.ts:33] |
| `Editor` | `packages/tui/src/components/editor.ts` | `constructor(tui, theme, options?: EditorOptions)`; options: `paddingX?`, `autocompleteMaxVisible?`; callbacks: `onSubmit?`, `onChange?`; API: `setAutocompleteProvider`, `addToHistory`, `getText`, `setText`, `handleInput`, `render`, `capturesViewportInput` | Multi-line focused editor:维护 lines/cursor/scroll/history/undo/kill-ring/paste state,共享缓存 `VisualLayout` (`getVisualLayout()`),渲染 bordered multiline input（用 `renderFakeCursor()` 标记光标）,补全菜单打开时 `capturesViewportInput` 为 `true`。 | implements `Component, Focusable` [E: packages/tui/src/components/editor.ts:335];`capturesViewportInput` [E: packages/tui/src/components/editor.ts:346];state/callbacks/options [E: packages/tui/src/components/editor.ts:357] [E: packages/tui/src/components/editor.ts:422] [E: packages/tui/src/components/editor.ts:406] [E: packages/tui/src/components/editor.ts:425] [E: packages/tui/src/components/editor.ts:416];public API entries [E: packages/tui/src/components/editor.ts:469] [E: packages/tui/src/components/editor.ts:480] [E: packages/tui/src/components/editor.ts:1039] [E: packages/tui/src/components/editor.ts:1068];render/layout [E: packages/tui/src/components/editor.ts:573] [E: packages/tui/src/components/editor.ts:563] [E: packages/tui/src/components/editor.ts:590] [E: packages/tui/src/components/editor.ts:647] [E: packages/tui/src/components/editor.ts:676] [E: packages/tui/src/components/editor.ts:1784];keyboard入口 [E: packages/tui/src/components/editor.ts:752];autocomplete request path [E: packages/tui/src/components/editor.ts:2146] [E: packages/tui/src/components/editor.ts:2413] |
| `HStack` | `packages/tui/src/components/h-stack.ts` | `constructor(children?: StackChild[], options?: StackOptions)`; child entries support basis/grow/shrink/min/max/visible | 横向 stack：测量 child intrinsic width，按约束分配列宽；垂直偏移只对 `center`/`end` 计算，`start`/`stretch` 的 offset 都是 0 且不把 child 高度撑到行高。 | class/constructor [E: packages/tui/src/components/h-stack.ts:5] [E: packages/tui/src/components/h-stack.ts:8];宽度测量与分配 [E: packages/tui/src/components/h-stack.ts:18] [E: packages/tui/src/components/h-stack.ts:22];对齐 [E: packages/tui/src/components/h-stack.ts:32] [E: packages/tui/src/components/h-stack.ts:33] [E: packages/tui/src/components/h-stack.ts:34] |
| `Image` | `packages/tui/src/components/image.ts` | `constructor(base64Data, mimeType, theme, options?: ImageOptions, dimensions?)`; options: `maxWidthCells?`, `maxHeightCells?`, `filename?`, `imageId?`; API: `getImageId`, `invalidate`, `render(width): readonly string[]` | Terminal image component:根据 terminal image capabilities 渲染 Kitty/iTerm 等图像序列;不可渲染时输出 styled fallback text;按 width 缓存行。 | `ImageOptions` 字段 [E: packages/tui/src/components/image.ts:47];class fields and constructor [E: packages/tui/src/components/image.ts:55] [E: packages/tui/src/components/image.ts:68];capability 分支和 fallback [E: packages/tui/src/components/image.ts:103] [E: packages/tui/src/components/image.ts:74] [E: packages/tui/src/components/image.ts:154] [E: packages/tui/src/components/image.ts:158] |
| `Input` | `packages/tui/src/components/input.ts` | No explicit constructor; public callbacks `onSubmit?`, `onEscape?`; API: `getValue`, `setValue`, `handleInput`, `render` | Single-line focused input:保存 value/cursor（`setValue` 压入 undo 并将光标置于末尾）,用 `decodePrintableKey()` 解码 Kitty CSI-u 与 modifyOtherKeys 可打印键,支持横向 scrolling、bracketed paste、UndoStack、KillRing 和 editor-like keybindings;render 时输出 `> ` prompt 与 `renderFakeCursor()`。 | implements `Component, Focusable` [E: packages/tui/src/components/input.ts:32];callbacks and focus flag [E: packages/tui/src/components/input.ts:39] [E: packages/tui/src/components/input.ts:43];value API / input entry [E: packages/tui/src/components/input.ts:62] [E: packages/tui/src/components/input.ts:70] [E: packages/tui/src/components/input.ts:56];printable decode & keybinding handling [E: packages/tui/src/components/input.ts:100] [E: packages/tui/src/components/input.ts:103] [E: packages/tui/src/components/input.ts:115] [E: packages/tui/src/components/input.ts:223];render prompt/cursor [E: packages/tui/src/components/input.ts:423] [E: packages/tui/src/components/input.ts:437] [E: packages/tui/src/components/input.ts:484] [E: packages/tui/src/components/input.ts:495] |
| `Loader` | `packages/tui/src/components/loader.ts` | Extends `Text`; `constructor(ui, spinnerColorFn, messageColorFn, message = "Loading...", indicator?)`; API: `start`, `stop`, `setMessage`, `setIndicator`, `render` | Animated loading text:用 frames/interval 更新 spinner frame 和 message,每次 display 更新后请求 TUI rerender;`render` 在 `Text` 输出前加空行。 | `LoaderIndicatorOptions` [E: packages/tui/src/components/loader.ts:4];extends `Text` [E: packages/tui/src/components/loader.ts:17];constructor and default message [E: packages/tui/src/components/loader.ts:28] [E: packages/tui/src/components/loader.ts:32];animation interval/requestRender [E: packages/tui/src/components/loader.ts:77] [E: packages/tui/src/components/loader.ts:93] [E: packages/tui/src/components/loader.ts:98] |
| `Markdown` | `packages/tui/src/components/markdown.ts` | `constructor(text, paddingX, paddingY, theme, defaultTextStyle?, options?)`; options 含同步 `transform(markdown, availableWidth)`; `render(width): readonly string[]` | Markdown renderer:接入 `marked-cjk-friendly`、`containsTableStart()`、`lexReusingInline()` 增量 inline lexing 与块复用;transform 在 parser 前接收扣除 padding 后的 content width;render cache 按原 text+width 命中。 | class [E: packages/tui/src/components/markdown.ts:404];`marked-cjk-friendly` / table check [E: packages/tui/src/components/markdown.ts:2] [E: packages/tui/src/components/markdown.ts:122] [E: packages/tui/src/components/markdown.ts:244];options/transform signature [E: packages/tui/src/components/markdown.ts:373] [E: packages/tui/src/components/markdown.ts:379];content width、parser 前调用与增量 lex [E: packages/tui/src/components/markdown.ts:473] [E: packages/tui/src/components/markdown.ts:474] [E: packages/tui/src/components/markdown.ts:494];cache key [E: packages/tui/src/components/markdown.ts:468] |
| `MouseRegion` | `packages/tui/src/components/mouse-region.ts` | `constructor(child, onMouse)`; `MouseRegionHandler = (event: TuiMouseEvent) => TuiMouseEventResult \| undefined` | Wrapper：不改变 child 的 `render`/`invalidate`，`handleMouse` 先 `dispatchMouseEvent(child)`，child 未消费再交给 `onMouse`。 | class/handler [E: packages/tui/src/components/mouse-region.ts:9] [E: packages/tui/src/components/mouse-region.ts:12] [E: packages/tui/src/components/mouse-region.ts:16]; render 委托 [E: packages/tui/src/components/mouse-region.ts:21]; mouse dispatch [E: packages/tui/src/components/mouse-region.ts:25] [E: packages/tui/src/components/mouse-region.ts:26] [E: packages/tui/src/components/mouse-region.ts:27] |
| `ScrollView` | `packages/tui/src/components/scroll-view.ts` | `constructor(component, options?)`; vertical axis；follow/primary/overscroll/scrollbar；API: `scrollTo`, `scrollBy`, `scrollToStart`, `scrollToEnd`, `setScrollbar`, `render(width): readonly string[]` | 单 child 的垂直 viewport：维护 scrollTop/follow-end，宽度变化时经 `ChildLinesAnchor`（`contentLines`/`resizeAnchor`）锚定原顶部文本行，返回未消费 delta 供 nested chaining，并支持 hidden/auto/always scrollbar。 | class/options [E: packages/tui/src/components/scroll-view.ts:6] [E: packages/tui/src/components/scroll-view.ts:22] [E: packages/tui/src/components/scroll-view.ts:40] [E: packages/tui/src/components/scroll-view.ts:46];scroll API & resize anchor [E: packages/tui/src/components/scroll-view.ts:133] [E: packages/tui/src/components/scroll-view.ts:162] [E: packages/tui/src/components/scroll-view.ts:176] [E: packages/tui/src/components/scroll-view.ts:206] [E: packages/tui/src/components/scroll-view.ts:225] [E: packages/tui/src/components/scroll-view.ts:264];单 child invariant [E: packages/tui/src/components/scroll-view.ts:252] |
| `SelectList` | `packages/tui/src/components/select-list.ts` | `constructor(items, maxVisible, theme, layout?)`; `readonly capturesViewportInput = true`; types: `SelectItem`, `SelectListTheme`, `SelectListLayoutOptions`; callbacks: `onSelect?`, `onCancel?`, `onSelectionChange?`; API: `setFilter`, `setSelectedIndex`, `getSelectedItem`, `handleInput`, `render` | Command/menu style selection list:过滤 prefix match,维护 selectedIndex,可滚动显示 maxVisible 个条目,通过 `getSelectPageIndex()` 支持翻页,声明 `capturesViewportInput = true`。 | item/theme/layout types [E: packages/tui/src/components/select-list.ts:12] [E: packages/tui/src/components/select-list.ts:18] [E: packages/tui/src/components/select-list.ts:34];class/`capturesViewportInput` [E: packages/tui/src/components/select-list.ts:40] [E: packages/tui/src/components/select-list.ts:41];input handling & page index [E: packages/tui/src/components/select-list.ts:146] [E: packages/tui/src/components/select-list.ts:148] |
| `SettingsList` | `packages/tui/src/components/settings-list.ts` | `constructor(items, maxVisible, theme, onChange, onCancel, options?)`; `readonly capturesViewportInput = true`; API: `updateValue`, `handleInput`, `render(width): readonly string[]` | Settings picker：Enter 或搜索关闭/查询为空时的 Space 激活条目；通过 `getSelectPageIndex()` 翻页；搜索中未改动 query 的方向键不改变 selection；提示行按当前 resolved keybindings 生成。 | class/`capturesViewportInput` [E: packages/tui/src/components/settings-list.ts:38] [E: packages/tui/src/components/settings-list.ts:39];input entry [E: packages/tui/src/components/settings-list.ts:223];page index & Space gate [E: packages/tui/src/components/settings-list.ts:234] [E: packages/tui/src/components/settings-list.ts:246] [E: packages/tui/src/components/settings-list.ts:248];query-diff guard & dynamic hints [E: packages/tui/src/components/settings-list.ts:253] [E: packages/tui/src/components/settings-list.ts:256] [E: packages/tui/src/components/settings-list.ts:323] |
| `Spacer` | `packages/tui/src/components/spacer.ts` | `constructor(lines = 1)`; API: `setLines`, `render(_width): readonly string[]` | Layout spacer:输出指定数量的 empty lines,跨帧复用同一 `cached: readonly string[]` 数组以便父容器按引用跳过未变子组件。 | implements `Component` [E: packages/tui/src/components/spacer.ts:6];lines constructor/setter [E: packages/tui/src/components/spacer.ts:9] [E: packages/tui/src/components/spacer.ts:13];reused cached empty lines [E: packages/tui/src/components/spacer.ts:21] [E: packages/tui/src/components/spacer.ts:23] |
| `Text` | `packages/tui/src/components/text.ts` | `constructor(text = "", paddingX = 1, paddingY = 1, customBgFn?)`; API: `setText`, `setCustomBgFn`, `setPaddingX`, `invalidate`, `render(width): readonly string[]` | Plain multi-line text display:`setText()` 在文本未变时直接返回保留缓存;替换 tabs,ANSI-aware wrap,加 padding/background,按 text+width 缓存;空文本返回空行数组。 | implements `Component` [E: packages/tui/src/components/text.ts:7];constructor and mutators [E: packages/tui/src/components/text.ts:18] [E: packages/tui/src/components/text.ts:25] [E: packages/tui/src/components/text.ts:27] [E: packages/tui/src/components/text.ts:34] [E: packages/tui/src/components/text.ts:41] [E: packages/tui/src/components/text.ts:46];empty/wrap/padding/background/cache [E: packages/tui/src/components/text.ts:52] [E: packages/tui/src/components/text.ts:68] [E: packages/tui/src/components/text.ts:75] [E: packages/tui/src/components/text.ts:87] [E: packages/tui/src/components/text.ts:105] [E: packages/tui/src/components/text.ts:109] |
| `TruncatedText` | `packages/tui/src/components/truncated-text.ts` | `constructor(text, paddingX = 0, paddingY = 0)`; API: `render`, `invalidate` | Single-line clipped text display:只取首行,按 available width truncate,再补 horizontal/vertical padding 到 viewport width。 | implements `Component` [E: packages/tui/src/components/truncated-text.ts:7];constructor [E: packages/tui/src/components/truncated-text.ts:12];first-line + truncate + padding [E: packages/tui/src/components/truncated-text.ts:37] [E: packages/tui/src/components/truncated-text.ts:44] [E: packages/tui/src/components/truncated-text.ts:52] |
| `VStack` | `packages/tui/src/components/v-stack.ts` | `constructor(children?: StackChild[], options?: StackOptions)`; child entries support basis/grow/shrink/min/max/visible | 纵向 stack：`render()` 已调用 `allocateStackSizes`、slice child output 并 pad 到分配高度；`availableSize` 为 undefined 时 grow/shrink 被跳过，但尺寸分配/clip 仍发生。 | class/constructor [E: packages/tui/src/components/v-stack.ts:3] [E: packages/tui/src/components/v-stack.ts:6];allocate/slice/pad [E: packages/tui/src/components/v-stack.ts:14] [E: packages/tui/src/components/v-stack.ts:25] [E: packages/tui/src/components/v-stack.ts:27] |

共 16 个 public class。下面两个目录文件**不计入**这 16。

| 文件 | 符号 | 为何不计入 public catalog | 源码证据 |
| --- | --- | --- | --- |
| `packages/tui/src/components/stack.ts` | `Stack` / `StackChild` / `StackOptions` | HStack/VStack 共用 layout 基类；`index.ts` 只 re-export 类型与 VStack/HStack，不导出 `Stack` class。 | [E: packages/tui/src/components/stack.ts:32] [E: packages/tui/src/index.ts:73] [E: packages/tui/src/index.ts:78] |
| `packages/tui/src/components/alt-screen-flash.ts` | `AltScreenFlashContainer` | Alternate-screen 短暂 flash 容器；不在 `index.ts` 导出。 | [E: packages/tui/src/components/alt-screen-flash.ts:13] |

## 形态分组

Display/layout components 包括 `Box`、`HStack`、`VStack`、`ScrollView`、`Image`、`Markdown`、`Spacer`、`Text`、`TruncatedText` 和主要靠定时器刷新的 `Loader` [I]。`MouseRegion` 是 mouse wrapper：自己不画内容，只给 child 加 `handleMouse` [E: packages/tui/src/components/mouse-region.ts:12] [E: packages/tui/src/components/mouse-region.ts:21]。Interactive components 是实现 `handleInput(data)` 或通过 subclass 加入输入处理的组件：`CancellableLoader`、`Editor`、`Input`、`SelectList`、`SettingsList` [E: packages/tui/src/components/cancellable-loader.ts:29] [E: packages/tui/src/components/select-list.ts:146] [E: packages/tui/src/components/settings-list.ts:223] [E: packages/tui/src/components/input.ts:32]。

`Editor` 和 `Input` 都声明实现 `Focusable`,并在 render output 中按 `focused` 状态放置 `CURSOR_MARKER` 并调用 `renderFakeCursor()`（当 `showHardwareCursor` 为 `true` 时,runtime 会移除紧跟 `CURSOR_MARKER` 的 fake cursor,仅显示终端硬件光标）。[E: packages/tui/src/components/editor.ts:335] [E: packages/tui/src/components/editor.ts:647] [E: packages/tui/src/components/editor.ts:652] [E: packages/tui/src/components/input.ts:32] [E: packages/tui/src/components/input.ts:43] [E: packages/tui/src/components/input.ts:495]

## 跨节点关系

`subsys.tui.component-model` 负责解释 component contract 与 runtime；`subsys.tui.layout` 解释 stack/scroll 的 fixed-viewport 语义。本节点 catalog 口径仍是 **16** 个 public concrete classes。目录另有 2 个未导出文件，见口径段 [I]。

## Sources

- `packages/tui/src/index.ts`
- `packages/tui/src/components/box.ts`
- `packages/tui/src/components/cancellable-loader.ts`
- `packages/tui/src/components/editor.ts`
- `packages/tui/src/components/h-stack.ts`
- `packages/tui/src/components/image.ts`
- `packages/tui/src/components/input.ts`
- `packages/tui/src/components/loader.ts`
- `packages/tui/src/components/markdown.ts`
- `packages/tui/src/components/mouse-region.ts`
- `packages/tui/src/components/scroll-view.ts`
- `packages/tui/src/components/select-list.ts`
- `packages/tui/src/components/settings-list.ts`
- `packages/tui/src/components/spacer.ts`
- `packages/tui/src/components/text.ts`
- `packages/tui/src/components/truncated-text.ts`
- `packages/tui/src/components/v-stack.ts`
- `packages/tui/src/components/stack.ts`
- `packages/tui/src/components/alt-screen-flash.ts`

## 相关

- `subsys.tui.component-model`:解释 `Component` / `Focusable` 如何被 TUI runtime、focus 管线和 diff renderer 使用。
