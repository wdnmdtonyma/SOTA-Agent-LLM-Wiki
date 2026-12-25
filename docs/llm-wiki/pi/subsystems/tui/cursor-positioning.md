---
id: subsys.tui.cursor-positioning
title: 硬件光标/IME 定位
kind: subsystem
tier: T2
pkg: tui
source:
  - packages/tui/src/tui.ts
  - packages/tui/src/tui-main-screen.ts
  - packages/tui/src/tui-alt-screen.ts
  - packages/tui/src/layout.ts
symbols:
  - CURSOR_MARKER
  - extractCursorPosition
  - positionHardwareCursor
related:
  - subsys.tui.diff-engine
  - subsys.tui.layout
  - subsys.tui.alternate-screen
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 两种 renderer 共用 `CURSOR_MARKER` 提取协议，但 main-screen 用 scrollback-relative movement，alternate-screen 在固定 viewport 中写绝对光标坐标。

## Marker 协议

`Focusable` 只包含 `focused` flag；runtime 切换焦点时先清旧组件，再设置新组件，让组件决定是否在 render output 插入 `CURSOR_MARKER`。[E: packages/tui/src/tui.ts:200] [E: packages/tui/src/tui.ts:202] [E: packages/tui/src/tui.ts:973] [E: packages/tui/src/tui.ts:216]

`Editor` 与 `Input` 不再硬编码 `\x1b[7m...\x1b[27m` 反色光标，而是调用 `renderFakeCursor()` 用零宽 APC 标记 `FAKE_CURSOR_START` / `FAKE_CURSOR_END` 包裹光标单元格。[E: packages/tui/src/tui.ts:219] [E: packages/tui/src/tui.ts:220] [E: packages/tui/src/tui.ts:225] `resolveFakeCursor()` 在 `showHardwareCursor` 为 `true` 时会用 `FOCUSED_FAKE_CURSOR` 删除紧跟在 `CURSOR_MARKER` 后的 fake cursor 标记，只显示终端硬件光标（不叠加反色假光标）；未聚焦组件没有 `CURSOR_MARKER`，其 fake cursor 仍转为 `\x1b[7m...\x1b[27m` 保持可见。[E: packages/tui/src/tui.ts:222] [E: packages/tui/src/tui.ts:1926] [E: packages/tui/src/tui.ts:1931] [E: packages/tui/src/tui.ts:1933] [E: packages/tui/src/tui.ts:1934]

共享 `extractCursorPosition()` 只从当前可见的底部 `height` 行向上扫描，使用 marker 前文本的 `visibleWidth()` 计算 column，用 `replaceAll(CURSOR_MARKER, "")` 原地清除该行全部 marker（避免同行的多余哨兵泄漏）并返回 `{row,col}`。[E: packages/tui/src/tui.ts:1900] [E: packages/tui/src/tui.ts:1902] [E: packages/tui/src/tui.ts:1903] [E: packages/tui/src/tui.ts:1909] [E: packages/tui/src/tui.ts:1913] [E: packages/tui/src/tui.ts:1915] `prepareTextLine()` 亦会防御性清除残留 `CURSOR_MARKER`，避免 marker 进入终端输出。[E: packages/tui/src/tui.ts:1877] [E: packages/tui/src/tui.ts:1879]

## Main-screen 定位

main-screen 在 `prepareFrame()` 中先对非复用行执行 `resolveFakeCursor()`、合成 overlays，再提取 marker 并执行 `prepareLine()`。[E: packages/tui/src/tui-main-screen.ts:234] [E: packages/tui/src/tui-main-screen.ts:253] [E: packages/tui/src/tui-main-screen.ts:255] 它同时维护内容末尾的 `cursorRow` 与 terminal 实际位置 `hardwareCursorRow`，因为 IME 定位会让两者分离；切换 `setShowHardwareCursor()` 时会将 `previousPureRows` 归零，确保上方复用行的 fake cursor 重新解析。[E: packages/tui/src/tui-main-screen.ts:152] [E: packages/tui/src/tui-main-screen.ts:153] [E: packages/tui/src/tui-main-screen.ts:267] [E: packages/tui/src/tui-main-screen.ts:268]

`positionHardwareCursor()` 没有 marker 时隐藏 cursor；有 marker 时从当前 hardware row 做相对上下移动，再用 1-indexed absolute column 定位，最后按 runtime setting show/hide cursor。[E: packages/tui/src/tui-main-screen.ts:723] [E: packages/tui/src/tui-main-screen.ts:725] [E: packages/tui/src/tui-main-screen.ts:731] [E: packages/tui/src/tui-main-screen.ts:734] [E: packages/tui/src/tui-main-screen.ts:742] [E: packages/tui/src/tui-main-screen.ts:749]

即使文本行没有变化，main-screen 仍调用该定位函数，所以只有 marker 移动也能更新 IME 光标。[E: packages/tui/src/tui-main-screen.ts:487]

## Fullscreen 定位

layout engine 在普通 component 高于分配高度时寻找 marker，并通过 `lineOffset` 把 marker 所在行移入 box 的可见区域。[E: packages/tui/src/layout.ts:128] [E: packages/tui/src/layout.ts:129] [E: packages/tui/src/layout.ts:130]

alternate-screen 在高亮和合成之前先调用 `resolveFakeCursors()`，在 overlay/selection/flash 合成后提取 marker，并在同一个 synchronized frame buffer 中写绝对 `row;col H`；column 会 clamp 到 viewport width。[E: packages/tui/src/tui-alt-screen.ts:1718] [E: packages/tui/src/tui-alt-screen.ts:1721] [E: packages/tui/src/tui-alt-screen.ts:1726] [E: packages/tui/src/tui-alt-screen.ts:1801] [E: packages/tui/src/tui-alt-screen.ts:1802]

## Gotchas

- `extractCursorPosition()` 会 `replaceAll` 清除选中行上的全部 marker，且 `prepareTextLine()` 在写出前会再次剥离任何残留 marker（防泄漏，#9441）。[E: packages/tui/src/tui.ts:1913] [E: packages/tui/src/tui.ts:1877]
- `showHardwareCursor = true` 时，已聚焦组件紧跟 `CURSOR_MARKER` 的 fake cursor 会被移除，终端只显示硬件光标；未聚焦组件的 fake cursor 仍保持反色渲染。[E: packages/tui/src/tui.ts:1933] [E: packages/tui/src/tui.ts:1934]
- 多个 marker 同时存在时，扫描顺序选择可见区域中最靠下的行；同一行使用第一个 marker。[E: packages/tui/src/tui.ts:1903] [E: packages/tui/src/tui.ts:1905]
- main-screen 的 target column 只做非负 clamp，fullscreen 额外 clamp 到 viewport width；两种 renderer 的边界行为不同。[E: packages/tui/src/tui-main-screen.ts:731] [E: packages/tui/src/tui-alt-screen.ts:1802]

## Sources

- `packages/tui/src/tui.ts`
- `packages/tui/src/tui-main-screen.ts`
- `packages/tui/src/tui-alt-screen.ts`
- `packages/tui/src/layout.ts`
