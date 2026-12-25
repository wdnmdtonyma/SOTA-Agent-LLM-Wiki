---
id: subsys.tui.component-model
title: Component 渲染模型
kind: subsystem
tier: T2
pkg: tui
source:
  - packages/tui/src/tui.ts
  - packages/tui/src/index.ts
  - packages/tui/src/layout-node.ts
  - packages/tui/src/components/stack.ts
symbols:
  - Component
  - Focusable
  - Container
  - LayoutComponent
related:
  - subsys.tui.runtime
  - subsys.tui.layout
  - ref.tui.component-types
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> Component 仍以 `render(width): string[]` 为最小契约；本轮新增的 stack/scroll layout 是 fullscreen renderer 可识别的增量协议，不取代 line-oriented component model。

## 基础契约

`Component` 必须实现 `render(width): readonly string[]`（允许返回缓存数组，调用方不得就地修改）与 `invalidate()`，可以选择实现 `handleInput()`、`handleMouse()`、`wantsKeyRelease` 和 `capturesViewportInput`（聚焦时接管全屏 viewport 按键，如滚动与 prompt 跳转）。[E: packages/tui/src/tui.ts:131] [E: packages/tui/src/tui.ts:137] [E: packages/tui/src/tui.ts:140] [E: packages/tui/src/tui.ts:143] [E: packages/tui/src/tui.ts:149] [E: packages/tui/src/tui.ts:155] [E: packages/tui/src/tui.ts:161]

`Focusable` 是 structural interface；focus 切换时 runtime 写入组件的 `focused` flag，使 Input/Editor 决定是否输出 `CURSOR_MARKER`。[E: packages/tui/src/tui.ts:200] [E: packages/tui/src/tui.ts:206] [E: packages/tui/src/tui.ts:1026] [E: packages/tui/src/tui.ts:1032]

`Container` 维护 children，普通 `render(width)` 仍按 child 顺序纵向拼接所有 lines；但它内部通过 `ChildLines` 与 `renderChildLines()` 跨帧保留未变子树的引用（模块私有 symbol `RENDER_CHILD_LINES`），使未变容器零分配、嵌套纯容器只在最外层 `joinLines()` 拼接一次，且当子组件返回内容相同的新数组时更新存储项，下一帧改为按引用比较。[E: packages/tui/src/tui.ts:392] [E: packages/tui/src/tui.ts:567] [E: packages/tui/src/tui.ts:575] [E: packages/tui/src/tui.ts:593] [E: packages/tui/src/tui.ts:662] [E: packages/tui/src/tui.ts:698] 因此 `Container` 本身不是 flex/grid layout engine；`Spacer.render()` 也复用同一 `readonly string[]` 数组，`Box.render()` 不再每帧调用 `bgFn("test")` 采样背景。[E: packages/tui/src/components/spacer.ts:21] [E: packages/tui/src/components/spacer.ts:23] [E: packages/tui/src/components/box.ts:112] [I]

## Layout-capable components

新内部协议以 `LAYOUT_NODE` symbol 让 component 暴露 `vstack`、`hstack` 或 `scroll` node；`getLayoutNode()` 在 viewport layout 时做运行时探测。[E: packages/tui/src/layout-node.ts:3] [E: packages/tui/src/layout-node.ts:20] [E: packages/tui/src/layout-node.ts:36] [E: packages/tui/src/layout-node.ts:42] [E: packages/tui/src/layout-node.ts:48]

package root 新公开三个 concrete components：`HStack`、`ScrollView`、`VStack`，并导出相应 options/types。[E: packages/tui/src/index.ts:43] [E: packages/tui/src/index.ts:55] [E: packages/tui/src/index.ts:72] 抽象 `Stack` 与 `LAYOUT_NODE` 协议本身没有从 package root 导出，不能把它们写成稳定的用户 import surface。[E: packages/tui/src/components/stack.ts:32] [I]

`StackEntryOptions` 支持 `basis/grow/shrink/minSize/maxSize/visible`，stack 自己同步维护 component children 与 layout entries。[E: packages/tui/src/components/stack.ts:4] [E: packages/tui/src/components/stack.ts:13] [E: packages/tui/src/components/stack.ts:48] [E: packages/tui/src/components/stack.ts:61]

## 两种 render 语义

普通 renderer 或嵌套普通 component 直接调用 `render(width)`：`VStack` 纵向连接，`HStack` 在给定宽度内横向合成，`ScrollView` 返回 child 的完整 document，并不在这里按 viewport 裁剪；在全屏宽度变化时，`ScrollView` 会通过 `ChildLinesAnchor`（`contentLines` / `resizeAnchor`）把重排前的视口顶部行锚定到新宽度下的对应文本行。[E: packages/tui/src/components/v-stack.ts:10] [E: packages/tui/src/components/h-stack.ts:12] [E: packages/tui/src/components/scroll-view.ts:40] [E: packages/tui/src/components/scroll-view.ts:46] [E: packages/tui/src/components/scroll-view.ts:225] [E: packages/tui/src/components/scroll-view.ts:264]

fullscreen renderer 则读取 layout node，执行 basis/grow/shrink、clip、scroll offset、scrollbar 和固定高度 paint。[E: packages/tui/src/layout.ts:113] [E: packages/tui/src/layout.ts:177] [E: packages/tui/src/layout.ts:207] [E: packages/tui/src/layout.ts:337] [E: packages/tui/src/layout.ts:398]

## Gotchas

- 依赖 viewport height 的 `visible()` predicate 在 direct render fallback 中拿到的不是实际 terminal height；需要固定 viewport 语义时应通过 `TuiAltScreen.setLayoutRoot()` 渲染。[E: packages/tui/src/components/v-stack.ts:11] [E: packages/tui/src/tui-alt-screen.ts:337]
- `ScrollView` 强制只有一个 child；构造后 `addChild/removeChild/clear` 都会抛错。[E: packages/tui/src/components/scroll-view.ts:252] [E: packages/tui/src/components/scroll-view.ts:256] [E: packages/tui/src/components/scroll-view.ts:260]
- 公开 concrete component catalog 现为 **16** 个（含 `MouseRegion`，见 `ref.tui.component-types`）；`packages/tui/src/components/` 另有 2 个未导出内部文件 `stack.ts` 与 `alt-screen-flash.ts`，共 18 个 `.ts` 文件。[E: packages/tui/src/index.ts:40] [E: packages/tui/src/index.ts:54] [E: packages/tui/src/index.ts:78]

## Sources

- `packages/tui/src/tui.ts`
- `packages/tui/src/index.ts`
- `packages/tui/src/layout-node.ts`
- `packages/tui/src/components/stack.ts`
- `packages/tui/src/components/spacer.ts`
- `packages/tui/src/components/box.ts`
- `packages/tui/src/components/scroll-view.ts`
