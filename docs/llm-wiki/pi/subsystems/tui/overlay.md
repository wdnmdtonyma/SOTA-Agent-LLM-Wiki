---
id: subsys.tui.overlay
title: Overlay 栈、布局与焦点恢复
kind: subsystem
tier: T2
pkg: tui
source:
  - packages/tui/src/tui.ts
  - packages/tui/src/tui-main-screen.ts
  - packages/tui/src/tui-alt-screen.ts
  - packages/tui/src/components/select-list.ts
  - packages/tui/src/components/settings-list.ts
  - packages/tui/test/overlay-options.test.ts
symbols:
  - OverlayOptions
  - OverlayHandle
  - TuiBase.showOverlay
  - TuiBase.compositeOverlays
related:
  - subsys.tui.runtime
  - subsys.tui.diff-engine
  - subsys.tui.alternate-screen
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> Overlay 是 `TuiBase` 的 renderer-neutral 能力：共享栈管理位置、可见性和焦点恢复，main-screen 与 alternate-screen 在各自 frame diff 前调用同一合成器。

## 栈与句柄

`showOverlay()` 记录 component、options、先前焦点、hidden 状态和单调递增的 `focusOrder`；可见且非 `nonCapturing` 的 overlay 会取得焦点。[E: packages/tui/src/tui.ts:1291] [E: packages/tui/src/tui.ts:1292] [E: packages/tui/src/tui.ts:1110] [E: packages/tui/src/tui.ts:1112] [E: packages/tui/src/tui.ts:1116]

返回的 handle 区分删除 entry 的 `hide()` 与保留 entry 的 `setHidden()`，并支持 bring-to-front 的 `focus()`、显式恢复目标的 `unfocus()` 及状态查询。[E: packages/tui/src/tui.ts:1124] [E: packages/tui/src/tui.ts:1139] [E: packages/tui/src/tui.ts:329]

`showOverlay()`、handle `hide()` 和 `hideOverlay()` 关光标都走 `hideTerminalCursor()`：仅在 `!this.stopped` 时调用 `terminal.hideCursor()`。`stop()` 先把 `stopped` 置 true 再 `terminal.showCursor()`；之后扩展再关 overlay 不能把 shell 光标重新藏起来。[E: packages/tui/src/tui.ts:1119] [E: packages/tui/src/tui.ts:1135] [E: packages/tui/src/tui.ts:1217] [E: packages/tui/src/tui.ts:1222] [E: packages/tui/src/tui.ts:1379] [E: packages/tui/src/tui.ts:1387] [E: packages/tui/test/overlay-options.test.ts:558] [E: packages/tui/test/overlay-options.test.ts:570]

topmost capturing overlay 按 `focusOrder` 选择，而不是数组位置；`nonCapturing` entry 仍被渲染，但不会成为 fallback focus target。[E: packages/tui/src/tui.ts:1288] [E: packages/tui/src/tui.ts:1291] [E: packages/tui/src/tui.ts:1292]

## 布局与合成

overlay width/maxHeight 先按 terminal 尺寸和 margin 解析，支持 absolute/percentage row/col、anchor 与 offsets，最终 clamp 在可用边界内。[E: packages/tui/src/tui.ts:1655] [E: packages/tui/src/tui.ts:1664] [E: packages/tui/src/tui.ts:274]

`compositeOverlays()` 过滤 visible entries、按 `focusOrder` 升序渲染，对每个 overlay 的输出先调用 `resolveFakeCursors()`，先确定宽度再以真实渲染高度重新定位，并把短 base document pad 到至少一个 viewport 高度。[E: packages/tui/src/tui.ts:1790] [E: packages/tui/src/tui.ts:1810] [E: packages/tui/src/tui.ts:1813] [E: packages/tui/src/tui.ts:1838]

逐层从后向前合成前，`hideImagesUnderOverlay()` 会移除与当前 overlay 矩形在行和列上均相交的终端图片 placement（包括起始行在 `viewportStart` 之上最多 `getMaxKittyImageRows()` 行的 Kitty 图片），由 renderer 删除并在关闭 overlay 后重画；与 overlay 并排的图片保留，但其锚点行上 overlay 仍被 `compositeTuiLine()` 跳过。overlay line 在按列合成前会被防御性截断。[E: packages/tui/src/tui.ts:764] [E: packages/tui/src/tui.ts:1849] [E: packages/tui/src/tui.ts:1855] [E: packages/tui/src/tui.ts:726] [E: packages/tui/src/tui.ts:733] [E: packages/tui/src/tui.ts:754]

## 与两种 renderer 的关系

main-screen 在 `prepareFrame()` 生成文档并处理视口上方未变行后合成 overlays（若合成修改了上方 `getMaxKittyImageRows()` 范围内被隐藏图片的纯行，则将该行标记为非纯行重做准备），再提取 cursor marker 和做 scrollback diff。[E: packages/tui/src/tui-main-screen.ts:240] [E: packages/tui/src/tui-main-screen.ts:243] [E: packages/tui/src/tui-main-screen.ts:253] [E: packages/tui/src/tui-main-screen.ts:255]

alternate-screen 在 layout frame、fake cursor 解析、search highlight 与 jump-to-end 之后合成 overlays，再叠加 selection 与 flash；overlay 不属于 layout tree，也不跟随 ScrollView 的 clip/scrollTop。[E: packages/tui/src/tui-alt-screen.ts:1718] [E: packages/tui/src/tui-alt-screen.ts:1719] [E: packages/tui/src/tui-alt-screen.ts:1721] [E: packages/tui/src/tui-alt-screen.ts:1723] [E: packages/tui/src/tui-alt-screen.ts:1724] [I]

## 列表 hover 不改 selection 与 viewport 接管

overlay 里常见的 `SelectList` / `SettingsList` 声明 `capturesViewportInput = true`，聚焦时接管全屏 viewport 按键，并通过 `getSelectPageIndex()` 支持翻页；在 left-button `press`/`click` 以及 `wheel` 时改 `selectedIndex`。[E: packages/tui/src/components/select-list.ts:41] [E: packages/tui/src/components/select-list.ts:112] [E: packages/tui/src/components/select-list.ts:115] [E: packages/tui/src/components/select-list.ts:148] [E: packages/tui/src/components/settings-list.ts:39] [E: packages/tui/src/components/settings-list.ts:196] [E: packages/tui/src/components/settings-list.ts:199] [E: packages/tui/src/components/settings-list.ts:234] hover（以及非左键、非 wheel）直接 return，因为可见窗口以当前 selection 为中心，hover 改选会让列表自己 recenter，随后 click 打到另一项。[E: packages/tui/src/components/select-list.ts:120] [E: packages/tui/src/components/settings-list.ts:203]

## Gotchas

- `hideOverlay()` 删除数组最后一个 entry，不按 visual `focusOrder` 查找；bring-to-front 后的视觉顶层不一定等于数组尾。[E: packages/tui/src/tui.ts:1206] [E: packages/tui/src/tui.ts:1207] [E: packages/tui/src/tui.ts:1211]
- `visible()` 使用当前 terminal columns/rows 动态判断；input path 会重新验证 focused overlay，必要时迁移焦点。[E: packages/tui/src/tui.ts:1279] [E: packages/tui/src/tui.ts:1282] [E: packages/tui/src/tui.ts:1227]
- fullscreen 的 selection/flash 在 overlay 之后合成，不能假设 overlay 永远是最终视觉层。[E: packages/tui/src/tui-alt-screen.ts:1721] [E: packages/tui/src/tui-alt-screen.ts:1723] [E: packages/tui/src/tui-alt-screen.ts:1724]
- overlay 关闭后若栈已空会再调 `hideTerminalCursor()`。TUI 仍在跑时这会藏硬件光标；`stop()` 之后必须保持可见，否则 session shutdown 期间关 overlay 会留给 shell 一个隐形光标（#10026）。[E: packages/tui/src/tui.ts:1222] [E: packages/tui/src/tui.ts:1223] [E: packages/tui/test/overlay-options.test.ts:565]

## Sources

- `packages/tui/src/tui.ts`
- `packages/tui/src/tui-main-screen.ts`
- `packages/tui/src/tui-alt-screen.ts`
- `packages/tui/src/components/select-list.ts`
- `packages/tui/src/components/settings-list.ts`
- `packages/tui/test/overlay-options.test.ts`
