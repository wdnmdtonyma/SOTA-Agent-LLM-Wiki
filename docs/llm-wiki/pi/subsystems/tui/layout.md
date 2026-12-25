---
id: subsys.tui.layout
title: Viewport 布局与 ScrollView
kind: subsystem
tier: T2
pkg: tui
source:
  - packages/tui/src/layout-node.ts
  - packages/tui/src/layout.ts
  - packages/tui/src/components/stack.ts
  - packages/tui/src/components/h-stack.ts
  - packages/tui/src/components/v-stack.ts
  - packages/tui/src/components/scroll-view.ts
symbols:
  - LayoutNode
  - renderLayoutFrame
  - HStack
  - VStack
  - ScrollView
related:
  - subsys.tui.component-model
  - subsys.tui.runtime
  - subsys.tui.alternate-screen
  - subsys.tui.diff-engine
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 新 viewport layout engine 把 line-oriented components 组织为固定尺寸的 stack/scroll 几何树，并负责 clip、scrollbar、图片裁剪与 pointer hit testing。

## 布局协议

内部 `LayoutNode` union 包含 `vstack`、`hstack` 与 `scroll`；stack entry 可声明 basis、grow、shrink、min/max 和 viewport-dependent visibility。[E: packages/tui/src/layout-node.ts:10] [E: packages/tui/src/layout-node.ts:17] [E: packages/tui/src/layout-node.ts:20] [E: packages/tui/src/layout-node.ts:36] [E: packages/tui/src/layout-node.ts:42]

`Stack` 同步维护 children 与 layout entries；尺寸分配先用 basis 或 intrinsic size，再在 min/max 约束下按 grow 或 `shrink * currentSize` 分摊空间。[E: packages/tui/src/components/stack.ts:32] [E: packages/tui/src/components/stack.ts:48] [E: packages/tui/src/components/stack.ts:113] [E: packages/tui/src/components/stack.ts:119] [E: packages/tui/src/components/stack.ts:135]

`VStack` 纵向排列，`HStack` 横向分配宽度并支持 cross-axis `stretch/start/center/end`。[E: packages/tui/src/components/v-stack.ts:3] [E: packages/tui/src/components/h-stack.ts:5] [E: packages/tui/src/layout.ts:177] [E: packages/tui/src/layout.ts:229]

## ScrollView

`ScrollView` 只支持 vertical axis，并公开 follow-end、primary、overscroll chain/contain 与 hidden/auto/always scrollbar。[E: packages/tui/src/components/scroll-view.ts:4] [E: packages/tui/src/components/scroll-view.ts:6] [E: packages/tui/src/components/scroll-view.ts:8] [E: packages/tui/src/components/scroll-view.ts:9] [E: packages/tui/src/components/scroll-view.ts:10] [E: packages/tui/src/components/scroll-view.ts:11]

`scrollBy()` 返回未消费的 delta，供 nested ScrollView 继续向外 chain；follow-end 会在内容增长时更新到新的 bottom，手动离开底部后停止追随。[E: packages/tui/src/components/scroll-view.ts:176] [E: packages/tui/src/components/scroll-view.ts:206] [E: packages/tui/src/components/scroll-view.ts:219]

宽度变化时会重排文本；为避免旧行号指向别的内容（#13255），`ScrollView` 在非 follow-end 状态下保留上一帧 `contentLines`（`ChildLines`）与 `resizeAnchor`（`ChildLinesAnchor`），`updateLayout()` 检测到宽度变更时用 `resizeAnchor ?? previousContent.anchorAt(scrollTop)` 经 `content.rowOf(anchor)` 定位新行；若 resize 后抵达底部则置 `followSuppressedAtEnd = true` 而不自动恢复追随；手动滚动会清除 `resizeAnchor`。[E: packages/tui/src/components/scroll-view.ts:40] [E: packages/tui/src/components/scroll-view.ts:46] [E: packages/tui/src/components/scroll-view.ts:154] [E: packages/tui/src/components/scroll-view.ts:170] [E: packages/tui/src/components/scroll-view.ts:224] [E: packages/tui/src/components/scroll-view.ts:225] [E: packages/tui/src/components/scroll-view.ts:226] [E: packages/tui/src/components/scroll-view.ts:233]

`always` scrollbar在宽度大于 1 时永久保留最右列；`auto` 只在滚动/hover activity 后暂时显示，并覆盖内容列而不永久占宽。[E: packages/tui/src/components/scroll-view.ts:100] [E: packages/tui/src/components/scroll-view.ts:119] [E: packages/tui/src/components/scroll-view.ts:123]

## Frame 构建与绘制

`renderLayoutFrame()` 每帧创建 `LayoutRenderCache`（也可接受上一帧无内容变更时的 `reusableOutput`，使仅滚动帧复用组件输出而降为 O(viewport)）和 `LayoutBox` tree，把 root 限制在 terminal width/height，paint 到固定高度 lines，并把本帧 `renderCache` 随 `LayoutFrame` 返回。[E: packages/tui/src/layout.ts:37] [E: packages/tui/src/layout.ts:46] [E: packages/tui/src/layout.ts:84] [E: packages/tui/src/layout.ts:398] [E: packages/tui/src/layout.ts:407] [E: packages/tui/src/layout.ts:415] [E: packages/tui/src/layout.ts:422] [E: packages/tui/src/layout.ts:429]

paint 只遍历 clip 内的 rows；Kitty image 在 box bottom 或滚动 viewport top 被裁切时重建 placement。向上查找跨进 viewport 的 image line 时不再遇非空行即停，而是按 `getMaxKittyImageRows()` 限定回溯窗口并跳过非 image 行（占位行可能含 padding/边框/并排文本）；最后再绘制 scrollbar thumb。[E: packages/tui/src/layout.ts:337] [E: packages/tui/src/layout.ts:340] [E: packages/tui/src/layout.ts:346] [E: packages/tui/src/layout.ts:366] [E: packages/tui/src/layout.ts:371] [E: packages/tui/src/layout.ts:374] [E: packages/tui/src/layout.ts:387]

scrollbar thumb 最少 2 行（track 不足时跟随 track），位置按 content/viewport 比例计算；`getScrollViewsAt()` 返回命中点的 ScrollViews，按 deepest-first 排序。[E: packages/tui/src/layout.ts:287] [E: packages/tui/src/layout.ts:295] [E: packages/tui/src/layout.ts:302] [E: packages/tui/src/layout.ts:462] [E: packages/tui/src/layout.ts:470]

## Gotchas

- `LAYOUT_NODE`、`LayoutNode` 和 `renderLayoutFrame()` 没有从 package root 导出；公开 authoring surface 是 `HStack/VStack/ScrollView`，不是自定义 layout node。[E: packages/tui/src/index.ts:43] [E: packages/tui/src/index.ts:56] [E: packages/tui/src/index.ts:77]
- `ScrollView.render()` 的返回类型现为 `readonly string[]`，调用方不应原地修改复用缓存里的行数组。[E: packages/tui/src/components/scroll-view.ts:264]
- 多个 explicit `primary:true` 没有唯一性校验；遍历时后遇到的 primary 会覆盖前者。[E: packages/tui/src/layout.ts:160]
- `align` 目前只在 HStack 的 cross-axis 分支消费；不要把它描述成 VStack 的水平对齐能力。[E: packages/tui/src/layout.ts:229]

## Sources

- `packages/tui/src/layout-node.ts`
- `packages/tui/src/layout.ts`
- `packages/tui/src/components/stack.ts`
- `packages/tui/src/components/h-stack.ts`
- `packages/tui/src/components/v-stack.ts`
- `packages/tui/src/components/scroll-view.ts`
