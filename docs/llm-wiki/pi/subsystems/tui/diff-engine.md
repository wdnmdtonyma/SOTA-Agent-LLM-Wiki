---
id: subsys.tui.diff-engine
title: 差分渲染引擎
kind: subsystem
tier: T2
pkg: tui
source:
  - packages/tui/src/tui-main-screen.ts
  - packages/tui/src/tui-alt-screen.ts
  - packages/tui/src/tui.ts
symbols:
  - TuiMainScreen.doRender
  - TuiAltScreen.doRender
  - compositeTuiLine
  - BoundedTerminalWriter
related:
  - subsys.tui.runtime
  - subsys.tui.cursor-positioning
  - subsys.tui.layout
  - subsys.tui.alternate-screen
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> Pi 现在有两套差分算法：main screen 面向可增长的 scrollback document，alternate screen 面向固定大小的 viewport frame。

## 共享前处理

两个 renderer 都在 `TuiBase` 的调度下运行，并复用 overlay 合成、fake cursor 解析、line normalization/reset 与 cursor marker 提取。[E: packages/tui/src/tui.ts:839] [E: packages/tui/src/tui.ts:1790] [E: packages/tui/src/tui.ts:1865] [E: packages/tui/src/tui.ts:1877] [E: packages/tui/src/tui.ts:1900] [E: packages/tui/src/tui.ts:1931] 但上一帧状态、full redraw 判定和 terminal write 已不在旧 `tui.ts` 的单一 `TUI.doRender()` 中。[I]

## Main-screen diff

`TuiMainScreen` 保存上一帧 lines、原始组件输出 `previousRawLines`、`previousPureRows`、`previousKittyRows`、Kitty image IDs、terminal dimensions、logical/hardware cursor rows、历史最大行数与 viewport top。[E: packages/tui/src/tui-main-screen.ts:144] [E: packages/tui/src/tui-main-screen.ts:146] [E: packages/tui/src/tui-main-screen.ts:147] [E: packages/tui/src/tui-main-screen.ts:148] [E: packages/tui/src/tui-main-screen.ts:149] [E: packages/tui/src/tui-main-screen.ts:150] [E: packages/tui/src/tui-main-screen.ts:152] [E: packages/tui/src/tui-main-screen.ts:153] [E: packages/tui/src/tui-main-screen.ts:155]

`prepareFrame()` 负责生成并预处理帧：视口上方 `pureRows = Math.max(0, rawLines.length - height)` 行只取决于对应组件行；当 `raw === this.previousRawLines[i]` 时直接复用 `previousLines[i]` 并延续 `previousKittyRows`，从而跳过 OSC 133 剥离、fake cursor 解析与归一化，并让后续 diff 按对象引用比较。若存在 overlay 且其隐藏了起始行位于视口之上的 Kitty 图片，则从 `pureRows - getMaxKittyImageRows()` 起检测被 `compositeOverlays()` 修改过的行并将其重新归为非纯行准备。[E: packages/tui/src/tui-main-screen.ts:219] [E: packages/tui/src/tui-main-screen.ts:221] [E: packages/tui/src/tui-main-screen.ts:227] [E: packages/tui/src/tui-main-screen.ts:228] [E: packages/tui/src/tui-main-screen.ts:240] [E: packages/tui/src/tui-main-screen.ts:243] [E: packages/tui/src/tui-main-screen.ts:245] `SEGMENT_RESET` 改为在写出文本行时直接追加、不再存入 `previousLines`，因此未变文本行可直接持有组件自身字符串；`setShowHardwareCursor()` 在开关变化时将 `previousPureRows` 归零以便重解 fake cursor。[E: packages/tui/src/tui-main-screen.ts:267] [E: packages/tui/src/tui-main-screen.ts:268] [E: packages/tui/src/tui-main-screen.ts:395] [E: packages/tui/src/tui-main-screen.ts:646]

渲染顺序是 `prepareFrame()`（含 base document、OSC 133 剥离、fake cursor 解析、overlay 合成、`extractCursorPosition()`、按行 `prepareLine()`）与 diff/输出；`commitFrame()` 统一保存 `previousLines`/`previousRawLines`/`previousPureRows`/`previousKittyRows` 及 Kitty image IDs。首次渲染可直接输出，width change 与非 Termux 的 height change 触发 clear/full redraw。[E: packages/tui/src/tui-main-screen.ts:234] [E: packages/tui/src/tui-main-screen.ts:240] [E: packages/tui/src/tui-main-screen.ts:253] [E: packages/tui/src/tui-main-screen.ts:255] [E: packages/tui/src/tui-main-screen.ts:273] [E: packages/tui/src/tui-main-screen.ts:351] [E: packages/tui/src/tui-main-screen.ts:367] [E: packages/tui/src/tui-main-screen.ts:425] [E: packages/tui/src/tui-main-screen.ts:432] [E: packages/tui/src/tui-main-screen.ts:441]

按 `packages/tui/test/main-screen-render-bench.ts` 基准口径，在 50,000 行长会话（100×40 viewport、Node 22）下，该行复用改造将常规帧开销从约 57ms / 17 MB 分配降至约 8ms / 3.7 MB 分配（GC 后堆约 80 MB 降至 38 MB）。[I]

普通路径逐行寻找首尾变化（缺失行记为 `undefined` 而非 `""`，使增删空行也被视作变化，移除了原先单独的 append 扩展分支；`restoreRenderState()` 亦改用 `REDRAW_LINE` 哨兵标记旧图片行），只写变化区间；变化落在上一 viewport 之上时退回 full redraw。[E: packages/tui/src/tui-main-screen.ts:117] [E: packages/tui/src/tui-main-screen.ts:170] [E: packages/tui/src/tui-main-screen.ts:457] [E: packages/tui/src/tui-main-screen.ts:462] [E: packages/tui/src/tui-main-screen.ts:465] [E: packages/tui/src/tui-main-screen.ts:474] [E: packages/tui/src/tui-main-screen.ts:546] [E: packages/tui/src/tui-main-screen.ts:548] `expandChangedRangeForKittyImages()` 与 `collectKittyImageIds()` 仅遍历 `kittyRows` 集合而非全量扫描；Kitty 图片预清只在 `imageReservedRows > height` 时退回 full redraw，使底部追加图片可直接滚屏渲染而不触发整屏重绘。[E: packages/tui/src/tui-main-screen.ts:262] [E: packages/tui/src/tui-main-screen.ts:281] [E: packages/tui/src/tui-main-screen.ts:313] [E: packages/tui/src/tui-main-screen.ts:322] [E: packages/tui/src/tui-main-screen.ts:383] [E: packages/tui/src/tui-main-screen.ts:593]

每个普通 changed line 先清行再写入；若 component 返回的可见宽度超过 terminal width，renderer 会尝试写 `pi-tui-crash.log`（捕获写入失败以免掩盖宽错或跳过 `stop()`）、停止 TUI 并抛错。[E: packages/tui/src/tui-main-screen.ts:611] [E: packages/tui/src/tui-main-screen.ts:613] [E: packages/tui/src/tui-main-screen.ts:625] [E: packages/tui/src/tui-main-screen.ts:633] [E: packages/tui/src/tui-main-screen.ts:643]

`PI_TUI_DEBUG_REDRAW=1` 且构造时提供了 `logDirectory` 时，full redraw 原因写入 `pi-tui-debug.log`；未提供目录则关闭 redraw 日志，crash dump 落到 `os.tmpdir()`。[E: packages/tui/src/tui-main-screen.ts:415] [E: packages/tui/src/tui-main-screen.ts:418] [E: packages/tui/src/tui-main-screen.ts:613]

## V8 字符串上限与 chunked write(#8028)

image-heavy full render 曾把整帧拼成一个 string,触发 V8 字符串长度上限。`BoundedTerminalWriter` 把 stdout 写成最多 `MAX_RENDER_WRITE_CHARS = 1024 * 1024`(1 MiB)的 chunk,避免单次 `terminal.write` 形成超大 string [E: packages/tui/src/tui-main-screen.ts:12] [E: packages/tui/src/tui-main-screen.ts:21]。

`append()` 填满当前 chunk 就 `flush()`;超大输入按容量切开,若切点落在 UTF-16 surrogate pair 中间则 `end--`,保证每次 write 仍是合法 UTF-16 [E: packages/tui/src/tui-main-screen.ts:34] [E: packages/tui/src/tui-main-screen.ts:44] [E: packages/tui/src/tui-main-screen.ts:51]。调用方自己 append synchronized-output begin/end;`flush()` 写出余量(含 end sequence) [E: packages/tui/src/tui-main-screen.ts:21]。

`fullRender()` 与增量路径都 `new BoundedTerminalWriter((data) => this.terminal.write(data))`,不再 `buffer +=` 整帧 [E: packages/tui/src/tui-main-screen.ts:373] [E: packages/tui/src/tui-main-screen.ts:554] [E: packages/tui/src/tui-main-screen.ts:498]。debug dump 只记录 `[N chars written in bounded chunks]`,不再把整 buffer 序列化进日志 [E: packages/tui/src/tui-main-screen.ts:694]。

`BoundedTerminalWriter` 是 `tui-main-screen.ts` 的 file-private class,不是 package export [E: packages/tui/src/tui-main-screen.ts:21]。alternate-screen 仍用单次 `this.terminal.write(buffer)`,viewport 高度有界,不走这套 chunking [E: packages/tui/src/tui-alt-screen.ts:1808]。

## Alternate-screen diff

fullscreen 每帧先由 `renderLayoutFrame()` 生成固定高的 screen（当 `!contentChanged` 时传入 `this.currentLayout?.renderCache` 以复用未变组件输出，使滚动等视图帧保持 O(viewport)），随后先执行 `resolveFakeCursors()` 并剥离 OSC 133 标记，依次合成 search highlight、jump-to-end、overlay、selection 与 flash，再抽取 cursor marker 并截断超宽普通行。[E: packages/tui/src/tui-alt-screen.ts:1711] [E: packages/tui/src/tui-alt-screen.ts:1713] [E: packages/tui/src/tui-alt-screen.ts:1718] [E: packages/tui/src/tui-alt-screen.ts:1719] [E: packages/tui/src/tui-alt-screen.ts:1720] [E: packages/tui/src/tui-alt-screen.ts:1721] [E: packages/tui/src/tui-alt-screen.ts:1723] [E: packages/tui/src/tui-alt-screen.ts:1724] [E: packages/tui/src/tui-alt-screen.ts:1726] [E: packages/tui/src/tui-alt-screen.ts:1728]

上一帧为空或 terminal 尺寸变化时 full redraw；当协议为 Kitty 且已有已上传图片（`hadUploadedKittyImages`）时，full redraw 只发 `deleteAllKittyPlacements()` 而不发 `\x1b[2J`（因 Kitty 的 ED 2 会释放无 placement 的图片数据），依靠逐行 EL 2 擦除文本。若 changed row 涉及 image line 或覆盖 Kitty 图片单元格，则重建 placement，且所有 Kitty 终端都会在清屏和文本写完之后统一绘制图片 placement（`drawKittyImagesLast`），避免覆盖层/同行刷新抹除图片。[E: packages/tui/src/tui-alt-screen.ts:1732] [E: packages/tui/src/tui-alt-screen.ts:1738] [E: packages/tui/src/tui-alt-screen.ts:1750] [E: packages/tui/src/tui-alt-screen.ts:1759] [E: packages/tui/src/tui-alt-screen.ts:1761] [E: packages/tui/src/tui-alt-screen.ts:1764] [E: packages/tui/src/tui-alt-screen.ts:1770] [E: packages/tui/src/tui-alt-screen.ts:1778]

不同于 main-screen 的相对 cursor/scrollback 计算，alternate-screen 直接用绝对 `row;col H` 定位每个 changed row，并把整批更新包在 synchronized output 中。[E: packages/tui/src/tui-alt-screen.ts:1758] [E: packages/tui/src/tui-alt-screen.ts:1808]

## Gotchas

- “差分引擎在 `tui.ts` 的 `TUI` class 中”已失效；`tui.ts` 只保留共享前处理与调度。[E: packages/tui/src/tui.ts:904]
- main-screen 的超宽行是 hard failure；alternate-screen 会在 frame 边界做 column slice，两者不是同一错误策略。[E: packages/tui/src/tui-main-screen.ts:611] [E: packages/tui/src/tui-alt-screen.ts:1728]
- fullscreen 图片变化可能扩大为 placement 级重画，所以“只改一行就只写一行”对 image frame 不成立。[E: packages/tui/src/tui-alt-screen.ts:1723] [E: packages/tui/src/tui-alt-screen.ts:1768]
- main-screen chunking 按 UTF-16 字符数而不是字节数切 1 MiB;Kitty payload 本身仍由 `encodeKitty()` 按 4096 字符分块,那是另一层。[E: packages/tui/src/tui-main-screen.ts:12] [I]
- 旧名 `PI_DEBUG_REDRAW` 与 `pi-debug.log` / 无前缀 crash log 已失效；现行是 `PI_TUI_DEBUG_REDRAW` 与 `pi-tui-` 前缀。[E: packages/tui/src/tui-main-screen.ts:415] [E: packages/tui/src/tui-main-screen.ts:613]

## Sources

- `packages/tui/src/tui-main-screen.ts`
- `packages/tui/src/tui-alt-screen.ts`
- `packages/tui/src/tui.ts`
