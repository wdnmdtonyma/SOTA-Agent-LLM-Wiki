---
id: subsys.tui.runtime
title: TUI 运行时与渲染循环
kind: subsystem
tier: T2
pkg: tui
source:
  - packages/tui/src/tui.ts
  - packages/tui/src/tui-main-screen.ts
  - packages/tui/src/tui-alt-screen.ts
  - packages/tui/src/index.ts
  - packages/tui/src/layout.ts
symbols:
  - TUI
  - TuiBase
  - TuiMainScreen
  - TuiAltScreen
  - TuiMode
  - TuiStopOptions
related:
  - subsys.tui.diff-engine
  - subsys.tui.component-model
  - subsys.tui.layout
  - subsys.tui.alternate-screen
  - surface.modes.interactive
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `pi-tui` 的 runtime 已从单一可构造 `TUI` class 拆成共享契约、共享基类和两个具体 renderer：regular main screen 与 fullscreen alternate screen。

## 运行时边界

`TUI` 现在是 interface，声明 `mode`、component tree、terminal lifecycle、focus、overlay、render request、input listener 与 terminal query 能力；它不是可构造的 runtime value。[E: packages/tui/src/tui.ts:791] `mode` 是 readonly `TuiMode`（`"regular" | "fullscreen"`），接口没有 `setMode()`。[E: packages/tui/src/tui.ts:784] [E: packages/tui/src/tui.ts:792] package root 以 type-only 形式导出 `TUI`，并分别导出 `TuiAltScreen` 和 `TuiMainScreen`。[E: packages/tui/src/index.ts:183] [E: packages/tui/src/index.ts:194] [E: packages/tui/src/index.ts:195]

`TuiBase extends Container implements TUI` 是共享实现：它持有 terminal、focus、input listeners、overlay stack 与 render scheduler，并把实际 `doRender()` 留给子类。[E: packages/tui/src/tui.ts:839] [E: packages/tui/src/tui.ts:841] [E: packages/tui/src/tui.ts:843] [E: packages/tui/src/tui.ts:887] [E: packages/tui/src/tui.ts:904]

构造函数只接受 `Terminal`、可选 `showHardwareCursor` 和可选 `logDirectory`。`clearOnShrink` 默认 `false`，由 `setClearOnShrink()` 改；pi-tui **不再**读取 coding-agent 环境变量默认（旧 `PI_CLEAR_ON_SHRINK` / hardware-cursor env 不在本包生效）。[E: packages/tui/src/tui.ts:872] [E: packages/tui/src/tui.ts:895] [E: packages/tui/src/tui.ts:965]

具体 renderer 的职责不同：

- `TuiMainScreen` 的 mode 是 `regular`，把完整 line document 写入主屏和 scrollback。[E: packages/tui/src/tui-main-screen.ts:143]
- `TuiAltScreen` 的 mode 是 `fullscreen`，实现固定大小 viewport、layout root 与独立的 screen state。[E: packages/tui/src/tui-alt-screen.ts:212] [E: packages/tui/src/tui-alt-screen.ts:213] [E: packages/tui/src/tui-alt-screen.ts:337]

因此旧的 `new TUI(...)` 调用不再成立；调用方必须选择具体 renderer。运行时改 mode 也不是改字段：上层 `stop({ preserveScreen: true })` 再构造另一个 renderer 接管同一 `Terminal`。[E: packages/tui/src/tui.ts:788] [E: packages/tui/src/tui.ts:809] [I]

## 生命周期与调度

`start()` 先绑定 `process.on("exit", exitRestoreHandler)`（在未调用 `stop()` 的直接退出路径上经 `terminal.restoreOnExit()` 尽力恢复终端状态），置 `ownsTerminal = true` 并更新 `SIGTSTP` 监听（仅在 TUI 持有终端时监听），随后执行 renderer hook、启动 terminal input/resize callbacks、隐藏光标、查询 image cell size 并请求首帧；`stop(options?)` 先把 `stopped` 置 true 并卸载 `exit` handler，再对称执行 stop hooks、`terminal.showCursor()`、停止 terminal 与 `afterTerminalStop(options)`，最后把 `ownsTerminal` 置 false 并卸载 `SIGTSTP` 监听。[E: packages/tui/src/tui.ts:930] [E: packages/tui/src/tui.ts:1304] [E: packages/tui/src/tui.ts:1307] [E: packages/tui/src/tui.ts:1308] [E: packages/tui/src/tui.ts:1310] [E: packages/tui/src/tui.ts:1311] [E: packages/tui/src/tui.ts:1352] [E: packages/tui/src/tui.ts:1379] [E: packages/tui/src/tui.ts:1381] [E: packages/tui/src/tui.ts:1387] [E: packages/tui/src/tui.ts:1388] [E: packages/tui/src/tui.ts:1392]

关 overlay 与 `setShowHardwareCursor(false)` 都经 `hideTerminalCursor()`：`stopped` 之后不再 `terminal.hideCursor()`，避免 shutdown 时扩展关掉 overlay 把 shell 光标重新藏起来。[E: packages/tui/src/tui.ts:1222] [E: packages/tui/src/tui.ts:951] [E: packages/tui/src/tui.ts:1135] [E: packages/tui/src/tui.ts:1217]

`TuiStopOptions.preserveScreen` 表示把当前输出留给下一个接管同一 terminal 的 TUI。[E: packages/tui/src/tui.ts:786] [E: packages/tui/src/tui.ts:788] `TuiAltScreen` 在该标志下只退出 alternate screen，不把 document 打回 main scrollback；`TuiMainScreen` 提供 `captureRenderState()` / `restoreRenderState()` 以便 handoff 后继续 diff。[E: packages/tui/src/tui-alt-screen.ts:416] [E: packages/tui/src/tui-main-screen.ts:157] [E: packages/tui/src/tui-main-screen.ts:169] coding-agent `InteractiveMode` 切 regular/fullscreen 走这条 stop+recreate 路径，而不是原地改 `mode`。[I]

普通 `requestRender()` 会置 `contentChanged = true` 并经 `requestFrame()` 合并同一批请求；`force = true` 先调用 `resetRenderState()`，再在 next tick 立即调用 `renderFrame()`。`TuiBase` 采用自适应流式帧间隔：仅对可能改变内容的帧记录渲染耗时，保留最近 `FRAME_COST_SAMPLES = 5` 个样本，`getRenderInterval()` 取 5 帧耗时的中位数乘以 2，并 clamp 到 `MIN_RENDER_INTERVAL_MS = 16` 至 `MAX_RENDER_INTERVAL_MS = 100` ms 之间，避免长会话流式输出打满单核，同时用中位数忽略单帧 GC/resize 抖动。滚动、选区等纯视图变化走 `requestViewRender()`，保持 `contentChanged = false` 并置 `viewChangeRequested = true`，始终按 16ms 最小间隔调度且会重排等待时间更长的 content-frame 定时器。[E: packages/tui/src/tui.ts:857] [E: packages/tui/src/tui.ts:861] [E: packages/tui/src/tui.ts:865] [E: packages/tui/src/tui.ts:866] [E: packages/tui/src/tui.ts:870] [E: packages/tui/src/tui.ts:1404] [E: packages/tui/src/tui.ts:1410] [E: packages/tui/src/tui.ts:1418] [E: packages/tui/src/tui.ts:1429] [E: packages/tui/src/tui.ts:1436] [E: packages/tui/src/tui.ts:1446] [E: packages/tui/src/tui.ts:1453] [E: packages/tui/src/tui.ts:1476]

输入先经过 terminal query consumers 与按注册顺序运行的 input listeners；listener 可以消费或改写 data，之后才处理 debug key、overlay focus restore 和 focused component。[E: packages/tui/src/tui.ts:1495] [E: packages/tui/src/tui.ts:1526] 全屏 renderer 正是通过该 listener 层截获滚动、导航、搜索与鼠标事件。[E: packages/tui/src/tui-alt-screen.ts:291] [E: packages/tui/src/tui-alt-screen.ts:703]

`logDirectory` 未提供时，redraw 日志关闭，crash dump 落到 OS temp。debug 开关是 `PI_TUI_DEBUG_REDRAW`，不是旧的 `PI_DEBUG_REDRAW`。权威细节在 `subsys.tui.diff-engine`。[E: packages/tui/src/tui.ts:883] [E: packages/tui/src/tui-main-screen.ts:415] [E: packages/tui/src/tui-main-screen.ts:613]

## Renderer 差异

main-screen renderer 通过 `prepareFrame()` 渲染 `Container` 的无界 line document（复用视口上方未变行并剥离 OSC 133 标记），overlay 合成后再做 scrollback-aware diff；写出时用 `BoundedTerminalWriter` 按 1 MiB chunk flush，避免 V8 字符串上限(#8028)。权威细节在 `subsys.tui.diff-engine`。[E: packages/tui/src/tui-main-screen.ts:219] [E: packages/tui/src/tui-main-screen.ts:351] [E: packages/tui/src/tui-main-screen.ts:373] [E: packages/tui/src/tui-main-screen.ts:12]

alternate-screen renderer 每帧用 terminal 宽高运行 `renderLayoutFrame()`（`!contentChanged` 时复用上一帧 `renderCache`），得到固定高度 screen，再先执行 `resolveFakeCursors()`，依次合成 search highlight、jump-to-end、overlay、selection 与 flash。[E: packages/tui/src/tui-alt-screen.ts:1705] [E: packages/tui/src/tui-alt-screen.ts:1711] [E: packages/tui/src/tui-alt-screen.ts:1713] [E: packages/tui/src/tui-alt-screen.ts:1718] [E: packages/tui/src/tui-alt-screen.ts:1719] [E: packages/tui/src/tui-alt-screen.ts:1720] [E: packages/tui/src/tui-alt-screen.ts:1721] [E: packages/tui/src/tui-alt-screen.ts:1723] [E: packages/tui/src/tui-alt-screen.ts:1724]

`ViewportTUI` 只把 `setLayoutRoot()` 加到通用 `TUI` 契约上，并可通过 `isViewportTUI()` 做运行时探测；滚动、flash 等仍是具体 `TuiAltScreen` 能力，不属于通用 interface。[E: packages/tui/src/tui.ts:830] [E: packages/tui/src/tui.ts:832] [E: packages/tui/src/tui.ts:835]

## Gotchas

- `TUI.mode` 不能原地改写；fullscreen ↔ regular 需要 `stop({ preserveScreen })` 后换一个 renderer 实例。overlay 仍挂在旧实例上时，上层通常拒绝切换。[E: packages/tui/src/tui.ts:792] [E: packages/tui/src/tui.ts:788] [I]
- regular renderer 的 document 可以长于 terminal；fullscreen renderer 的最终 frame 始终受 viewport 高度约束。[E: packages/tui/src/tui-alt-screen.ts:1722]
- 全屏 layout 协议不改变普通 `Component.render(width): readonly string[]` 契约；同一个 layout component 在 direct render 与 viewport layout 中可能有不同的裁剪/尺寸语义。[E: packages/tui/src/tui.ts:137] [E: packages/tui/src/layout.ts:125]
- 调用方必须自己把 `showHardwareCursor` / `logDirectory` / `setClearOnShrink()` 传进 renderer；pi-tui 不再从 coding-agent env 偷默认值。[E: packages/tui/src/tui.ts:895] [E: packages/tui/src/tui.ts:965]
- `stop()` 之后 overlay `hide()` / `hideOverlay()` 仍会走空栈分支，但 `hideTerminalCursor()` 是 no-op，光标保持 `stop()` 刚恢复的可见状态。[E: packages/tui/src/tui.ts:1222] [E: packages/tui/src/tui.ts:1387]

## Sources

- `packages/tui/src/tui.ts`
- `packages/tui/src/tui-main-screen.ts`
- `packages/tui/src/tui-alt-screen.ts`
- `packages/tui/src/index.ts`
- `packages/tui/src/layout.ts`

## 相关

- `subsys.tui.diff-engine` — main-screen scrollback-aware line diff 与 `BoundedTerminalWriter` chunking。
- `subsys.tui.component-model` — `Component` / `Container` 树。
- `subsys.tui.layout` — fullscreen `setLayoutRoot()` 与 `ScrollView`。
- `subsys.tui.alternate-screen` — `TuiAltScreen` viewport、鼠标与 preserveScreen 退出。
- `surface.modes.interactive` — coding-agent 如何构造并在运行时替换 renderer。
