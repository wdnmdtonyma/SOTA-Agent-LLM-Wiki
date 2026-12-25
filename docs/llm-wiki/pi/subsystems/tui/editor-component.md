---
id: subsys.tui.editor-component
title: 多行编辑器组件
kind: subsystem
tier: T2
pkg: tui
source: [packages/tui/src/editor-component.ts, packages/tui/src/components/editor.ts, packages/tui/src/keybindings.ts, packages/tui/test/editor-history-keybindings.test.ts]
symbols: [EditorComponent, Editor, onSubmit]
related: [subsys.tui.editor-mechanics, subsys.tui.autocomplete]
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 多行编辑器组件是 `packages/tui` 里的 terminal text editor 子系统: `EditorComponent` 定义可替换 editor 的最小 contract, `Editor` 是本文件导出的多行实现; raw input、rendered layout、autocomplete、paste marker、history、undo/kill-ring 与 `onSubmit` 回调的连接点在下文逐项展开。[E: packages/tui/src/editor-component.ts:11][E: packages/tui/src/components/editor.ts:335]

## 能回答的问题

- `EditorComponent` contract 要求自定义 editor 实现哪些 core methods 和 callbacks?
- `Editor` 如何把 terminal key input 变成文本修改、换行或提交?
- configurable `tui.editor.historyPrevious` / `historyNext`(例如 Ctrl+P/N) 和方向键浏览 history 有什么差别?
- `onSubmit` 收到的是普通 editor text 还是 expanded paste content?
- 大段 bracketed paste 为什么在 editor 里显示为 `[paste #n ...]`, 提交时如何恢复?
- autocomplete picker 如何触发、取消、应用 completion?
- editor rendering 如何处理 word wrap、scroll indicator 和 hardware cursor marker?

## 职责边界

`EditorComponent` 是扩展边界: 它继承 `Component`, 要求实现 `getText()`、`setText(text)`、`handleInput(data)`, 并允许宿主通过 `onSubmit` 与 `onChange` 接收用户提交和文本变化。[E: packages/tui/src/editor-component.ts:11][E: packages/tui/src/editor-component.ts:17][E: packages/tui/src/editor-component.ts:20][E: packages/tui/src/editor-component.ts:23][E: packages/tui/src/editor-component.ts:30][E: packages/tui/src/editor-component.ts:33]

`Editor` 是导出的多行实现: class `Editor` implements `Component, Focusable`, 内部状态由 `lines`、`cursorLine`、`cursorCol` 组成, 并持有 TUI、theme、padding、scroll、autocomplete、paste、history、kill ring 和 undo stack 等运行时状态。[E: packages/tui/src/components/editor.ts:219][E: packages/tui/src/components/editor.ts:335][E: packages/tui/src/components/editor.ts:336][E: packages/tui/src/components/editor.ts:350][E: packages/tui/src/components/editor.ts:352][E: packages/tui/src/components/editor.ts:362][E: packages/tui/src/components/editor.ts:368][E: packages/tui/src/components/editor.ts:389][E: packages/tui/src/components/editor.ts:397][E: packages/tui/src/components/editor.ts:402][E: packages/tui/src/components/editor.ts:419]

这个节点只描述 editor component 的 public contract 和 `Editor` 的端到端行为; kill-ring、undo、word navigation 的算法细节由 `subsys.tui.editor-mechanics` 承担, autocomplete provider/combiner 的候选生成由 `subsys.tui.autocomplete` 承担。[I]

## 关键文件

- `packages/tui/src/editor-component.ts`: 自定义 editor 的 interface, 包含文本访问、raw input、callbacks、history、insert/expanded text、autocomplete provider 和外观调节 hooks。[E: packages/tui/src/editor-component.ts:11][E: packages/tui/src/editor-component.ts:40][E: packages/tui/src/editor-component.ts:47][E: packages/tui/src/editor-component.ts:53][E: packages/tui/src/editor-component.ts:60][E: packages/tui/src/editor-component.ts:67][E: packages/tui/src/editor-component.ts:70][E: packages/tui/src/editor-component.ts:73]
- `packages/tui/src/components/editor.ts`: 导出 `Editor` 实现, 同时导出 `TextChunk`、`wordWrapLine`、`EditorTheme` 和 `EditorOptions` 等 editor-adjacent API。[E: packages/tui/src/components/editor.ts:107][E: packages/tui/src/components/editor.ts:124][E: packages/tui/src/components/editor.ts:260][E: packages/tui/src/components/editor.ts:265][E: packages/tui/src/components/editor.ts:335]

## 数据模型

`EditorState` 是 `Editor` 的核心 mutable model: `lines` 保存 logical lines, `cursorLine` 和 `cursorCol` 保存光标所在 logical position。[E: packages/tui/src/components/editor.ts:219][E: packages/tui/src/components/editor.ts:220][E: packages/tui/src/components/editor.ts:221][E: packages/tui/src/components/editor.ts:222]

`LayoutLine` 是 render-time model: 每个 visual line 记录 `text`, 是否 `hasCursor`, 以及可选 `cursorPos`。[E: packages/tui/src/components/editor.ts:232] [E: packages/tui/src/components/editor.ts:233] [E: packages/tui/src/components/editor.ts:234] [E: packages/tui/src/components/editor.ts:235] 光标移动与渲染共享缓存的 `VisualLayout`（`getVisualLayout(width)` 替代旧的 `buildVisualLineMap()` 与 `layoutText()`）: 缓存 `width`、`lines`、有效 `pasteIds`、按逻辑行文本复用的 `chunks`、`rows` (`VisualLine[]`) 与每逻辑行首行索引 `firstRows`。[E: packages/tui/src/components/editor.ts:239] [E: packages/tui/src/components/editor.ts:247] [E: packages/tui/src/components/editor.ts:357] [E: packages/tui/src/components/editor.ts:1784] 文本、宽度与 `pasteIds` 未变时直接复用布局，编辑时只重新 wrap 变更行；`findVisualLineAt()` 从 `layout.firstRows[line]` 起定位而非从第 0 行扫描（越过行尾的光标列保留在该行末），`render()` 通过 `layoutRows()` 仅构建可见行的 `LayoutLine`；`submitValue()` 与 `invalidate()` 会丢弃缓存以释放内存。[E: packages/tui/src/components/editor.ts:559] [E: packages/tui/src/components/editor.ts:607] [E: packages/tui/src/components/editor.ts:1024] [E: packages/tui/src/components/editor.ts:1322] [E: packages/tui/src/components/editor.ts:1829] 按提交 `771646c50f` 基准（约 180 字符/行、宽 120、单键加一帧），1,000 行 prompt 的 Up 耗时从 365 ms 降至 0.5 ms（Left 188 ms → 0.2 ms、Typing 92 ms → 0.8 ms）；7,000 行 Up 从 2,553 ms 降至 0.4 ms。[I]

`TextChunk` 与 `wordWrapLine()` 表示 word-wrap 结果; `wordWrapLine()` 用 grapheme 宽度检测溢出, 在 whitespace/CJK 边界记录 wrap opportunity 并回退到该边界, 否则按当前位置 force-break。[E: packages/tui/src/components/editor.ts:107][E: packages/tui/src/components/editor.ts:124][E: packages/tui/src/components/editor.ts:148][E: packages/tui/src/components/editor.ts:153][E: packages/tui/src/components/editor.ts:157][E: packages/tui/src/components/editor.ts:166][E: packages/tui/src/components/editor.ts:199][E: packages/tui/src/components/editor.ts:206]

paste marker 是 editor 内部的 compact display model: 大 paste 会存入 `pastes: Map<number, string>`, editor 文本只插入 `[paste #n +x lines]` 或 `[paste #n x chars]` marker; `getExpandedText()` 和 submit path 会把 marker 替换回原文。[E: packages/tui/src/components/editor.ts:389][E: packages/tui/src/components/editor.ts:1043][E: packages/tui/src/components/editor.ts:1056][E: packages/tui/src/components/editor.ts:1254][E: packages/tui/src/components/editor.ts:1258][E: packages/tui/src/components/editor.ts:1261][E: packages/tui/src/components/editor.ts:1265][E: packages/tui/src/components/editor.ts:1318]

## 控制流

1. `constructor@packages/tui/src/components/editor.ts:345` 接收 `TUI`、`EditorTheme` 和 `EditorOptions`, 初始化 border color、`paddingX` 和 `autocompleteMaxVisible`; padding 被归一化为非负整数, autocomplete visible count 被 clamp 到 3 到 20。[E: packages/tui/src/components/editor.ts:425][E: packages/tui/src/components/editor.ts:429][E: packages/tui/src/components/editor.ts:430][E: packages/tui/src/components/editor.ts:431][E: packages/tui/src/components/editor.ts:432]
2. `render@packages/tui/src/components/editor.ts:573` 根据 width 算出 padding 后的 content width 和 layout width, 保存 `lastWidth` 供 cursor navigation 使用, 调用 `getVisualLayout(layoutWidth)` 布局文本、按 terminal rows 的 30% 计算 visible lines, 通过 `layoutRows()` 仅生成可见行并用 top/bottom scroll indicator 表示隐藏内容。[E: packages/tui/src/components/editor.ts:573][E: packages/tui/src/components/editor.ts:574][E: packages/tui/src/components/editor.ts:576][E: packages/tui/src/components/editor.ts:580][E: packages/tui/src/components/editor.ts:583][E: packages/tui/src/components/editor.ts:586][E: packages/tui/src/components/editor.ts:590][E: packages/tui/src/components/editor.ts:591][E: packages/tui/src/components/editor.ts:596][E: packages/tui/src/components/editor.ts:607][E: packages/tui/src/components/editor.ts:672]
3. `render@packages/tui/src/components/editor.ts:573` 在 focused 时输出 `CURSOR_MARKER`, 并以 `renderFakeCursor()` 包裹光标字形/空格（由 TUI 按 `showHardwareCursor` 决定是否转为反色或仅保留终端光标）; 同一 render pass 会把 active autocomplete `SelectList` 追加到 editor 下方。[E: packages/tui/src/components/editor.ts:573][E: packages/tui/src/components/editor.ts:647][E: packages/tui/src/components/editor.ts:652][E: packages/tui/src/components/editor.ts:676][E: packages/tui/src/components/editor.ts:677]
4. `handleInput@packages/tui/src/components/editor.ts:752` 是 raw terminal input dispatcher: 它先处理 jump mode、bracketed paste、copy/undo/autocomplete mode（补全菜单打开时 `capturesViewportInput` 返回 `true` 且转发 `tui.select.pageUp`/`pageDown`）, 再按 keybinding 分发 deletion（`shift+backspace` 与 `shift+delete` 已归入 `tui.editor.deleteCharBackward`/`deleteCharForward` 默认键,不再硬编码 `matchesKey`）、kill/yank、dedicated history browse、cursor movement、newline、submit、page scroll、character jump 和 printable insertion。[E: packages/tui/src/components/editor.ts:346][E: packages/tui/src/components/editor.ts:752][E: packages/tui/src/components/editor.ts:756][E: packages/tui/src/components/editor.ts:823][E: packages/tui/src/components/editor.ts:824][E: packages/tui/src/components/editor.ts:850][E: packages/tui/src/components/editor.ts:866][E: packages/tui/src/components/editor.ts:870][E: packages/tui/src/components/editor.ts:886][E: packages/tui/src/components/editor.ts:891][E: packages/tui/src/components/editor.ts:916][E: packages/tui/src/components/editor.ts:934][E: packages/tui/src/components/editor.ts:1011]
5. `submitValue@packages/tui/src/components/editor.ts:1315` 是调用 `onSubmit(result)` 的提交函数: 它先取消 autocomplete、清空 `removedTrigger`, expand paste markers, `trim()` 结果, 清空 editor/`visualLayout`/paste/history browsing/scroll/undo/lastAction, 触发 `onChange("")`, 最后调用 `onSubmit(result)`。[E: packages/tui/src/components/editor.ts:1315][E: packages/tui/src/components/editor.ts:1316][E: packages/tui/src/components/editor.ts:1317][E: packages/tui/src/components/editor.ts:1318][E: packages/tui/src/components/editor.ts:1320][E: packages/tui/src/components/editor.ts:1322][E: packages/tui/src/components/editor.ts:1323][E: packages/tui/src/components/editor.ts:1325][E: packages/tui/src/components/editor.ts:1326][E: packages/tui/src/components/editor.ts:1327][E: packages/tui/src/components/editor.ts:1328][E: packages/tui/src/components/editor.ts:1330][E: packages/tui/src/components/editor.ts:1331]
6. `setText@packages/tui/src/components/editor.ts:1022` 是 programmatic replace path: 它取消 autocomplete、退出 history browsing、normalize line endings/tabs, 如果内容变化则压入 undo snapshot, 然后经 `setTextInternal()` 更新状态并触发 `onChange`。[E: packages/tui/src/components/editor.ts:1068][E: packages/tui/src/components/editor.ts:1069][E: packages/tui/src/components/editor.ts:1071][E: packages/tui/src/components/editor.ts:1072][E: packages/tui/src/components/editor.ts:1074][E: packages/tui/src/components/editor.ts:1075][E: packages/tui/src/components/editor.ts:1079][E: packages/tui/src/components/editor.ts:1101][E: packages/tui/src/components/editor.ts:1102]
7. `insertTextAtCursor@packages/tui/src/components/editor.ts:1041` 是 programmatic insert path: 它把一次插入作为 atomic undo unit, 退出 history browsing, 由 `insertTextAtCursorInternal()` 处理单行或多行 splice, 最后只触发一次 `onChange`。[E: packages/tui/src/components/editor.ts:1087][E: packages/tui/src/components/editor.ts:1089][E: packages/tui/src/components/editor.ts:1090][E: packages/tui/src/components/editor.ts:1092][E: packages/tui/src/components/editor.ts:1093][E: packages/tui/src/components/editor.ts:1110][E: packages/tui/src/components/editor.ts:1121][E: packages/tui/src/components/editor.ts:1127][E: packages/tui/src/components/editor.ts:1148]
8. `requestAutocomplete@packages/tui/src/components/editor.ts:2177` 取消旧请求并生成 start token; 非 explicit tab/force 场景可按 trigger pattern 使用 20ms debounce, 请求执行时串行等待 previous task, 使用 `AbortController` 和 snapshot 校验丢弃 stale result。[E: packages/tui/src/components/editor.ts:2235][E: packages/tui/src/components/editor.ts:2248][E: packages/tui/src/components/editor.ts:2249][E: packages/tui/src/components/editor.ts:2251][E: packages/tui/src/components/editor.ts:2253][E: packages/tui/src/components/editor.ts:2267][E: packages/tui/src/components/editor.ts:2269][E: packages/tui/src/components/editor.ts:2274][E: packages/tui/src/components/editor.ts:2277][E: packages/tui/src/components/editor.ts:2423][E: packages/tui/src/components/editor.ts:2453]

## 设计动机与权衡

`EditorComponent` 把 editor contract 与 extensions 解耦: contract 强制 text access 和 raw input; callbacks、history、cursor insertion、expanded text、autocomplete provider、padding 和 max visible options 都是 optional hooks, 因此 custom editor 可以按能力逐步兼容宿主。[E: packages/tui/src/editor-component.ts:11][E: packages/tui/src/editor-component.ts:17][E: packages/tui/src/editor-component.ts:20][E: packages/tui/src/editor-component.ts:23][E: packages/tui/src/editor-component.ts:30][E: packages/tui/src/editor-component.ts:33][E: packages/tui/src/editor-component.ts:40][E: packages/tui/src/editor-component.ts:47][E: packages/tui/src/editor-component.ts:53][E: packages/tui/src/editor-component.ts:60][E: packages/tui/src/editor-component.ts:70][E: packages/tui/src/editor-component.ts:73][I]

`Editor` 把 large paste 压缩成 marker 并保留原始 payload: editor 中移动、删除、word-wrap 会把有效 paste marker 当作 atomic segment, 但提交和 `getExpandedText()` 会恢复完整内容。[E: packages/tui/src/components/editor.ts:49][E: packages/tui/src/components/editor.ts:61][E: packages/tui/src/components/editor.ts:63][E: packages/tui/src/components/editor.ts:87][E: packages/tui/src/components/editor.ts:441][E: packages/tui/src/components/editor.ts:442][E: packages/tui/src/components/editor.ts:1254][E: packages/tui/src/components/editor.ts:1265][E: packages/tui/src/components/editor.ts:1318]

`tui.editor.historyPrevious` / `tui.editor.historyNext` 是独立 prompt-history actions: 默认 `defaultKeys: []`(unbound), 用户可绑到 Ctrl+P/N 等键。命中后直接 `cancelAutocomplete()` + `navigateHistory()`, 不先移动光标。[E: packages/tui/src/keybindings.ts:11][E: packages/tui/src/keybindings.ts:12][E: packages/tui/src/keybindings.ts:74][E: packages/tui/src/keybindings.ts:75][E: packages/tui/src/keybindings.ts:78][E: packages/tui/src/keybindings.ts:79][E: packages/tui/src/components/editor.ts:886][E: packages/tui/src/components/editor.ts:887][E: packages/tui/src/components/editor.ts:888][E: packages/tui/src/components/editor.ts:891][E: packages/tui/src/components/editor.ts:892][E: packages/tui/src/components/editor.ts:893][E: packages/tui/test/editor-history-keybindings.test.ts:17][E: packages/tui/test/editor-history-keybindings.test.ts:18][E: packages/tui/test/editor-history-keybindings.test.ts:28][E: packages/tui/test/editor-history-keybindings.test.ts:29] 方向键 `cursorUp` 只在第一 visual line 且（空 editor 或 `historyIndex>-1` 或 `cursorCol===0`）时 browse history；否则第一 visual line 上跳到行首。`cursorDown` 只在已在 history **且** 最后 visual line 时 browse；空 editor / 光标在末尾不会开始 Down 的 history browse。[E: packages/tui/src/components/editor.ts:951][E: packages/tui/src/components/editor.ts:952][E: packages/tui/src/components/editor.ts:953][E: packages/tui/src/components/editor.ts:956][E: packages/tui/src/components/editor.ts:965][E: packages/tui/src/components/editor.ts:966]

autocomplete 请求带 token、abort 和 snapshot 校验, 说明 UI 只接受仍匹配当前文本与光标位置的 suggestions; stale async result 会被忽略, 避免旧候选覆盖新输入。[E: packages/tui/src/components/editor.ts:2248][E: packages/tui/src/components/editor.ts:2249][E: packages/tui/src/components/editor.ts:2274][E: packages/tui/src/components/editor.ts:2277][E: packages/tui/src/components/editor.ts:2423][E: packages/tui/src/components/editor.ts:2453]

## Gotcha

`onSubmit` 收到的是 `expandPasteMarkers(...).trim()` 后的字符串, 因此首尾空白会在提交边界被去掉, 且 large paste marker 会先恢复成原始 paste content。[E: packages/tui/src/components/editor.ts:1318][E: packages/tui/src/components/editor.ts:1331]

`disableSubmit` 只阻止 submit branch: `handleInput()` 在 submit key 分支直接 return, 而 newline branch 和 printable insertion branch 是独立分支。[E: packages/tui/src/components/editor.ts:423][E: packages/tui/src/components/editor.ts:916][E: packages/tui/src/components/editor.ts:929][E: packages/tui/src/components/editor.ts:934][E: packages/tui/src/components/editor.ts:935][E: packages/tui/src/components/editor.ts:946][E: packages/tui/src/components/editor.ts:1011][E: packages/tui/src/components/editor.ts:1013]

slash menu 被限制在第一 logical line: `isSlashMenuAllowed()` 只在 `cursorLine === 0` 时返回 true, slash context 和 start-of-message detection 都依赖这个 gate。[E: packages/tui/src/components/editor.ts:2146][E: packages/tui/src/components/editor.ts:2147][E: packages/tui/src/components/editor.ts:2152][E: packages/tui/src/components/editor.ts:2159]

## 跨包边界

本节点属于 `pkg: tui`: `Editor` 依赖同包的 `AutocompleteProvider`、keybindings、key decoding、kill ring、undo stack、word navigation、TUI cursor marker 和 `SelectList`; 源文件没有直接依赖 `agent` 或 `coding-agent` 包。[E: packages/tui/src/components/editor.ts:1][E: packages/tui/src/components/editor.ts:2][E: packages/tui/src/components/editor.ts:3][E: packages/tui/src/components/editor.ts:4][E: packages/tui/src/components/editor.ts:13][E: packages/tui/src/components/editor.ts:14][E: packages/tui/src/components/editor.ts:25][E: packages/tui/src/components/editor.ts:26]

`subsys.tui.editor-mechanics` 是同包邻接节点, 负责解释 `KillRing`、`UndoStack`、`findWordBackward` 和 `findWordForward` 的 mechanics; `Editor` 在 deletion/yank/undo/word movement 中调用这些 primitives。[E: packages/tui/src/components/editor.ts:4][E: packages/tui/src/components/editor.ts:14][E: packages/tui/src/components/editor.ts:25][E: packages/tui/src/components/editor.ts:402][E: packages/tui/src/components/editor.ts:419][E: packages/tui/src/components/editor.ts:1586][E: packages/tui/src/components/editor.ts:1958][E: packages/tui/src/components/editor.ts:2072][E: packages/tui/src/components/editor.ts:2077][E: packages/tui/src/components/editor.ts:1942][E: packages/tui/src/components/editor.ts:2137][I]

`subsys.tui.autocomplete` 是同包邻接节点, 负责 autocomplete provider contract 和候选生成; `Editor` 只消费 provider 的 `getSuggestions()`、`applyCompletion()`、trigger characters 和 optional file-completion gate, 并把候选渲染为 `SelectList`。[E: packages/tui/src/components/editor.ts:1][E: packages/tui/src/components/editor.ts:469][E: packages/tui/src/components/editor.ts:473][E: packages/tui/src/components/editor.ts:2413] 应用补全时，`insertCompletion()` 会移除并在 `removedTrigger` 中暂存条目自带的 `trigger`（如 `@`）以向文本插入纯路径，同时在 `completionView()` 中临时补回该 trigger 供继续补全（在提交、替换文本 `setTextInternal()`、undo、更换 provider 时立即清除）；`confirmAutocomplete()` 仅在 `isInSlashCommandNameContext()` 成立时才会在 Enter 确认斜杠命令后自动提交，避免路径/参数补全误提交；`addToHistory()` 会把重复出现的 prompt 移到队首而非重复存储；paste marker 重编号使用 `suffixGroup ?? ""` 保留无后缀短 marker。[E: packages/tui/src/components/editor.ts:306][E: packages/tui/src/components/editor.ts:386][E: packages/tui/src/components/editor.ts:471][E: packages/tui/src/components/editor.ts:480][E: packages/tui/src/components/editor.ts:546][E: packages/tui/src/components/editor.ts:1371][E: packages/tui/src/components/editor.ts:2079][E: packages/tui/src/components/editor.ts:2163][E: packages/tui/src/components/editor.ts:2325][E: packages/tui/src/components/editor.ts:2353][E: packages/tui/src/components/editor.ts:2507][E: packages/tui/src/components/editor.ts:2527][I]

## Sources

- packages/tui/src/editor-component.ts
- packages/tui/src/components/editor.ts
- packages/tui/src/keybindings.ts
- packages/tui/test/editor-history-keybindings.test.ts

## 相关

- [subsys.tui.editor-mechanics](../../subsystems/tui/editor-mechanics.md): 解释 editor 使用的 kill-ring、undo stack 与 word navigation mechanics。
- [subsys.tui.autocomplete](../../subsystems/tui/autocomplete.md): 解释 autocomplete provider 如何生成 suggestions, 供 `Editor` 渲染和应用 completion。
