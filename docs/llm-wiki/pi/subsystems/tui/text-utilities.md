---
id: subsys.tui.text-utilities
title: 文本宽度/截断/换行工具
kind: subsystem
tier: T2
pkg: tui
source: [packages/tui/src/utils.ts, packages/tui/src/components/markdown.ts, packages/coding-agent/src/utils/paths.ts, packages/coding-agent/src/core/settings-defaults.ts, packages/coding-agent/src/core/settings-manager.ts, packages/coding-agent/src/modes/interactive/interactive-mode.ts]
symbols: [visibleWidth, truncateToWidth, wrapTextWithAnsi, replaceControlCharacters]
related: [subsys.tui.diff-engine]
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 文本宽度/截断/换行工具是 `pi-tui` 的 terminal text measurement layer:它把 Unicode grapheme、East Asian Width、emoji、tab、ANSI/OSC escape sequence 统一折算成 terminal columns,并提供 ANSI-safe truncation 与 word wrapping。

## 能回答的问题

- `visibleWidth(str)` 为什么不能直接用 `str.length` 替代?
- `truncateToWidth(text, maxWidth, ellipsis, pad)` 如何避免 ANSI style 污染 ellipsis 或后续 terminal 输出?
- `wrapTextWithAnsi(text, width)` 如何在换行后延续 SGR style 与 OSC 8 hyperlink?
- CJK、emoji、regional indicator、Thai/Lao AM vowel、tab 在 TUI 宽度计算里如何处理?
- `Markdown` 如何渲染可点击 `file://` 链接、支持 `markdown.showLinkUrls`, 并在终端不支持时过滤 OSC 8?
- 这些 utilities 与 `subsys.tui.diff-engine` 的 line width hard guard 是什么关系?

## 职责边界

本节点覆盖 `packages/tui/src/utils.ts` 中对外文本测量与处理符号:`visibleWidth`、`truncateToWidth`、`wrapTextWithAnsi` 与 `replaceControlCharacters`（以及 `sliceWithWidth`/`extractSegments` 的关键边界语义）, 并记录 `Markdown` 组件在渲染链接时对 OSC 8 与 `file://` URL 的过滤接线。`visibleWidth` 是 terminal column measurement 的基础函数;`truncateToWidth` 接收 `maxWidth`、`ellipsis`、`pad` 并在截断路径走 `finalizeTruncatedResult`;`wrapTextWithAnsi` 按 input line 调用 `wrapSingleLine` 后返回数组;`replaceControlCharacters` 把连续 C0/C1 控制字符替换成单个空格 [E: packages/tui/src/utils.ts:329] [E: packages/tui/src/utils.ts:455] [E: packages/tui/src/utils.ts:1270] [E: packages/tui/src/utils.ts:1272] [E: packages/tui/src/utils.ts:1273] [E: packages/tui/src/utils.ts:1274] [E: packages/tui/src/utils.ts:1037] [E: packages/tui/src/utils.ts:1051] [E: packages/tui/src/utils.ts:1059]。

这个文件还包含支撑符号,包括 shared `Intl.Segmenter`、`graphemesOf`、`graphemeWidth`/`clusterWidth`、ANSI/OSC/APC parser、`AnsiCodeTracker`、`normalizeTerminalOutput`、`sliceByColumn`、`sliceWithWidth` 和 `extractSegments` [E: packages/tui/src/utils.ts:4] [E: packages/tui/src/utils.ts:5] [E: packages/tui/src/utils.ts:242] [E: packages/tui/src/utils.ts:254] [E: packages/tui/src/utils.ts:267] [E: packages/tui/src/utils.ts:559] [E: packages/tui/src/utils.ts:683] [E: packages/tui/src/utils.ts:532] [E: packages/tui/src/utils.ts:1412] [E: packages/tui/src/utils.ts:1417] [E: packages/tui/src/utils.ts:1493]。本节点只详写文本测量/换行/截断与 Markdown 链接过滤; overlay slicing 的合成语义由 [subsys.tui.diff-engine](diff-engine.md) 承接。

## 关键文件

`packages/tui/src/utils.ts` 是文本工具的 source of truth。它在顶部创建两个共享 segmenter:`graphemeSegmenter` 用于 grapheme cluster traversal,`wordSegmenter` 用于 word granularity traversal [E: packages/tui/src/utils.ts:4] [E: packages/tui/src/utils.ts:5]。宽度计算还依赖 `get-east-asian-width` 的 `eastAsianWidth(cp)` 结果,并在 `clusterWidth` 内作为 base visible codepoint 的基础宽度 [E: packages/tui/src/utils.ts:1] [E: packages/tui/src/utils.ts:297]。

## 数据模型

### Grapheme width model

`graphemeWidth(segment)` 是 `visibleWidth` 和 wrapping/truncation 的底层 cell-width oracle。单 UTF-16 code unit 的 ASCII 走 `1`, tab 固定计为 `3`, 非 ASCII 单 BMP 字符经 `singleUnitWidths` 缓存;其余 cluster 交给 `clusterWidth()` [E: packages/tui/src/utils.ts:254] [E: packages/tui/src/utils.ts:257] [E: packages/tui/src/utils.ts:258] [E: packages/tui/src/utils.ts:259] [E: packages/tui/src/utils.ts:267]。`graphemesOf(text)` 用 `isStandaloneGraphemeUnit()` 识别独立成簇的字符范围（可打印 ASCII、拉丁、无组合符希腊/西里尔、标点/箭头/制表符、假名、CJK 表意字与全角符号），仅在含组合符/连接符/emoji 等复杂片段时才回落到 `Intl.Segmenter` [E: packages/tui/src/utils.ts:184] [E: packages/tui/src/utils.ts:224] [E: packages/tui/src/utils.ts:242]。`terminalSpacingMarkRegex` 命中的 cluster 返回 `[...segment].length`（这些 mark 单独也占格）[E: packages/tui/src/utils.ts:269] [E: packages/tui/src/utils.ts:270]。其余 Default Ignorable、Control、Mark、Surrogate cluster 计为 0 [E: packages/tui/src/utils.ts:274] [E: packages/tui/src/utils.ts:275]。通过 broad prefilter 且匹配 `\p{RGI_Emoji}` 的 emoji 计为 2 [E: packages/tui/src/utils.ts:279] [E: packages/tui/src/utils.ts:280]。

Regional indicator singleton 也被保守计为 2 columns:代码在 U+1F1E6..U+1F1FF range 内直接返回 2;源码注释给出的 terminal streaming 动机只作为解释性背景 [E: packages/tui/src/utils.ts:293] [E: packages/tui/src/utils.ts:294] [I]。对于普通可见 codepoint,`clusterWidth` 先移除 leading non-printing codepoints,取 base codepoint 调用 `eastAsianWidth`,再累加 trailing 可见 codepoint：mark 后的 Indic 辅音、Halfwidth/Fullwidth Forms，以及 Thai/Lao AM vowel。[E: packages/tui/src/utils.ts:284] [E: packages/tui/src/utils.ts:297] [E: packages/tui/src/utils.ts:313] [E: packages/tui/src/utils.ts:315] [E: packages/tui/src/utils.ts:316]

### ANSI sequence model

`extractAnsiCode(str, pos)` 只在当前位置是 ESC 时尝试识别 escape sequence, 底层委派给 `ansiCodeLength()` [E: packages/tui/src/utils.ts:559] [E: packages/tui/src/utils.ts:560] [E: packages/tui/src/utils.ts:591]。它支持 CSI `ESC [` 序列,终止符限定为 `m/G/K/H/J`;支持 OSC `ESC ]` 序列,终止于 BEL 或 ST;支持 APC `ESC _` 序列,同样终止于 BEL 或 ST [E: packages/tui/src/utils.ts:597] [E: packages/tui/src/utils.ts:601] [E: packages/tui/src/utils.ts:610]。这些 escape sequences 不贡献 visible width,但会被 truncate/wrap 逻辑保留或重新发射 [E: packages/tui/src/utils.ts:352] [E: packages/tui/src/utils.ts:580] [E: packages/tui/src/utils.ts:1131]。

`AnsiCodeTracker` 逐项记录 SGR attributes、foreground/background color 与 active OSC 8 hyperlink [E: packages/tui/src/utils.ts:683] [E: packages/tui/src/utils.ts:693] [E: packages/tui/src/utils.ts:694] [E: packages/tui/src/utils.ts:695]。`process()` 会把 OSC 8 hyperlink open/close 解析成 `activeHyperlink`,并解析 SGR reset、standard colors、256-color、RGB color 和 attribute on/off codes [E: packages/tui/src/utils.ts:697] [E: packages/tui/src/utils.ts:702] [E: packages/tui/src/utils.ts:704]。`getActiveCodes()` 将当前 SGR state 和 active hyperlink 序列化回 line prefix;`getLineEndReset()` 关闭 underline（`\x1b[24m`）、strikethrough（`\x1b[29m`）和 active OSC 8 hyperlink,不做 full reset,从而让 background color 可以跨 wrapped line 延续到 caller 的 padding 阶段 [E: packages/tui/src/utils.ts:851] [E: packages/tui/src/utils.ts:897] [E: packages/tui/src/utils.ts:900] [E: packages/tui/src/utils.ts:903] [E: packages/tui/src/utils.ts:906] [I]。

## 控制流

### `visibleWidth(str)`

1. 空字符串直接返回 0;由可打印 ASCII、box drawing/block elements（`U+2500..U+259F`）、tab 与 ANSI/OSC/APC sequence 组成的行直接走 `simpleVisibleWidth()` fast path, 避免 grapheme 分词与分配 [E: packages/tui/src/utils.ts:330] [E: packages/tui/src/utils.ts:336] [E: packages/tui/src/utils.ts:568] [E: packages/tui/src/utils.ts:573] [E: packages/tui/src/utils.ts:577] [E: packages/tui/src/utils.ts:580]。
2. 其他字符串先查 `widthCache`;cache size 上限现为 `4096`（由 512 扩容，避免长 transcript 单帧淘汰全部缓存）,写入前如果满了就删除第一个 key [E: packages/tui/src/utils.ts:52] [E: packages/tui/src/utils.ts:342] [E: packages/tui/src/utils.ts:344] [E: packages/tui/src/utils.ts:381]。
3. 输入中的 tab 在测量前替换成三个空格;ANSI/OSC/APC escape sequences 通过 `extractAnsiCode` 单 pass 跳过 [E: packages/tui/src/utils.ts:348] [E: packages/tui/src/utils.ts:349] [E: packages/tui/src/utils.ts:350] [E: packages/tui/src/utils.ts:352]。
4. 清洗后的字符串经 `graphemesOf(clean)` 遍历,每个 segment 交给 `graphemeWidth`,累加出 terminal visible width [E: packages/tui/src/utils.ts:242] [E: packages/tui/src/utils.ts:254] [E: packages/tui/src/utils.ts:376]。

### `truncateToWidth(text, maxWidth, ellipsis, pad)`

1. `maxWidth <= 0` 返回空串;空输入在 `pad=true` 时返回 `maxWidth` 个空格,否则返回空串 [E: packages/tui/src/utils.ts:1276] [E: packages/tui/src/utils.ts:1277] [E: packages/tui/src/utils.ts:1280] [E: packages/tui/src/utils.ts:1281]。
2. 先测量 ellipsis。如果 ellipsis 本身宽度大于等于 `maxWidth`,函数优先保留已经 fit 的原文;否则把 ellipsis 自己裁到 `maxWidth`,再用 `finalizeTruncatedResult` 输出 [E: packages/tui/src/utils.ts:1284] [E: packages/tui/src/utils.ts:1285] [E: packages/tui/src/utils.ts:1286] [E: packages/tui/src/utils.ts:1288] [E: packages/tui/src/utils.ts:1291] [E: packages/tui/src/utils.ts:1295]。
3. 纯 printable ASCII 走 fast path:若已经 fit,可选 padding;若超宽,保留 `maxWidth - ellipsisWidth` 个字符后接 ellipsis [E: packages/tui/src/utils.ts:1298] [E: packages/tui/src/utils.ts:1300] [E: packages/tui/src/utils.ts:1302] [E: packages/tui/src/utils.ts:1303]。
4. Unicode/ANSI 路径维护 `result`、`pendingAnsi`、`visibleSoFar`、`keptWidth`、`keepContiguousPrefix`、`overflowed` 与 `exhaustedInput` [E: packages/tui/src/utils.ts:1306] [E: packages/tui/src/utils.ts:1308] [E: packages/tui/src/utils.ts:1309] [E: packages/tui/src/utils.ts:1310] [E: packages/tui/src/utils.ts:1311] [E: packages/tui/src/utils.ts:1312] [E: packages/tui/src/utils.ts:1313]。`keepContiguousPrefix=false` 后不会跳过一个太宽 grapheme 又继续保留后面的内容,因此 truncate result 是原文的 contiguous prefix 加 ellipsis [E: packages/tui/src/utils.ts:1320] [E: packages/tui/src/utils.ts:1323] [E: packages/tui/src/utils.ts:1324] [E: packages/tui/src/utils.ts:1375] [E: packages/tui/src/utils.ts:1382] [E: packages/tui/src/utils.ts:1383]。
5. ANSI path 把 escape sequence 暂存到 `pendingAnsi`,只有下一个 visible segment 确认会被保留时才写入 result;如果对应 visible segment 已经不再保留,`pendingAnsi` 被清空 [E: packages/tui/src/utils.ts:1336] [E: packages/tui/src/utils.ts:1338] [E: packages/tui/src/utils.ts:1345] [E: packages/tui/src/utils.ts:1347] [E: packages/tui/src/utils.ts:1352] [E: packages/tui/src/utils.ts:1353] [E: packages/tui/src/utils.ts:1376] [E: packages/tui/src/utils.ts:1378] [E: packages/tui/src/utils.ts:1383] [E: packages/tui/src/utils.ts:1384]。
6. `finalizeTruncatedResult` 在 kept prefix 后先插入 `getActiveOsc8Close(prefix)` 关掉 active OSC 8，再追加 SGR reset；ellipsis 非空时再追加 ellipsis 和另一个 reset;`pad=true` 时再按 `maxWidth - visibleWidth` 追加 spaces [E: packages/tui/src/utils.ts:164] [E: packages/tui/src/utils.ts:165] [E: packages/tui/src/utils.ts:169] [E: packages/tui/src/utils.ts:172] [E: packages/tui/src/utils.ts:175]。OSC 8 close 独立于 SGR reset。[I]

### `wrapTextWithAnsi(text, width)`

1. 空输入返回 `[""]` [E: packages/tui/src/utils.ts:1038] [E: packages/tui/src/utils.ts:1039]。
2. 函数先按 literal newline 切分 input line,并用外层 `AnsiCodeTracker` 在这些输入行之间传递 active ANSI state;除第一行外,每个后续 input line 会先 prepend `tracker.getActiveCodes()` 再进入 `wrapSingleLine` [E: packages/tui/src/utils.ts:1050] [E: packages/tui/src/utils.ts:1051] [E: packages/tui/src/utils.ts:1056]。
3. `wrapSingleLine` 对已经 fit 的单行直接返回;否则调用 `splitIntoTokensWithAnsi` 生成 tokens [E: packages/tui/src/utils.ts:1067] [E: packages/tui/src/utils.ts:1068] [E: packages/tui/src/utils.ts:1069] [E: packages/tui/src/utils.ts:1074]。tokenizer 把 pending ANSI 附着到下一个 visible character,将 CJK grapheme 单独作为可断点 token,并把普通空格与 word 分成不同 token [E: packages/tui/src/utils.ts:936] [E: packages/tui/src/utils.ts:1224]。
4. 普通 token path 用 `isWhitespaceToken(token)` 判定纯空白 token（跳过闭合样式的 ANSI 码而不额外分配 stripped copy）,超宽时先 `trimEnd`, 若当前 token 是空白则把其中的 ANSI 码留在本行并更新 tracker, 再追加 `tracker.getLineEndReset()`, 把非空白 token 放到新行并 prepend active codes;纯空白本身超宽于空行且含 ESC 时也只保留其中的 ANSI 码 [E: packages/tui/src/utils.ts:433] [E: packages/tui/src/utils.ts:1080] [E: packages/tui/src/utils.ts:1081] [E: packages/tui/src/utils.ts:1111] [E: packages/tui/src/utils.ts:1114] [E: packages/tui/src/utils.ts:1117] [E: packages/tui/src/utils.ts:1120] [E: packages/tui/src/utils.ts:1124] [E: packages/tui/src/utils.ts:1127] [E: packages/tui/src/utils.ts:1131] [E: packages/tui/src/utils.ts:1136]。
5. 单个非 whitespace token 若自身宽度超过 `width`, 先 `trimEnd` 当前行并写 `getLineEndReset()`, 再由 `breakLongWord` 把 token 拆成 ANSI segment 与 grapheme segment,在 grapheme 边界处换行并续开 active style/hyperlink [E: packages/tui/src/utils.ts:1084] [E: packages/tui/src/utils.ts:1087] [E: packages/tui/src/utils.ts:1099] [E: packages/tui/src/utils.ts:1171] [E: packages/tui/src/utils.ts:1173] [E: packages/tui/src/utils.ts:1219] [E: packages/tui/src/utils.ts:1224]。
6. 每个 token 处理后用 `updateTrackerFromText(token, tracker)` 更新 ANSI state;最终输出会对每行 `trimEnd`,因为 trailing whitespace 可能让可见宽度超过目标 width [E: packages/tui/src/utils.ts:912] [E: packages/tui/src/utils.ts:1143]。

## Markdown 链接与 OSC 8 过滤

`Markdown` 组件在渲染 `link` token 时按终端能力与 URL 解析结果决定是否发射 OSC 8 hyperlink [E: packages/tui/src/components/markdown.ts:942] [E: packages/tui/src/components/markdown.ts:944] [E: packages/tui/src/components/markdown.ts:945]:

- **URL 解析与过滤**: `MarkdownTheme.resolveLink?(href)` 允许宿主把 href 解析为可打开 URL; 未提供时回落到 `defaultLinkUrl(href)`, 仅放行 `http:`、`https:`、`mailto:`、`file:` [E: packages/tui/src/components/markdown.ts:368] [E: packages/tui/src/components/markdown.ts:400]。当返回 `undefined` 时不加链接样式、不发 OSC 8, 避免提示用户点击无法打开的链接 [E: packages/tui/src/components/markdown.ts:953] [E: packages/tui/src/components/markdown.ts:955]。
- **`clickable` 门控**: 只有 `url !== undefined && getCapabilities().hyperlinks` 同时成立才调用 `hyperlink(styledLink, url)` 包裹 OSC 8; 终端不支持 hyperlinks 时仅输出带链接样式的文本（无 OSC 8）[E: packages/tui/src/components/markdown.ts:945] [E: packages/tui/src/components/markdown.ts:959]。
- **`markdown.showLinkUrls`**: 当 `(!clickable || this.theme.showLinkUrls)` 且显示文本不等于 `href`（邮箱 autolink 忽略 `mailto:` 前缀）时, 在链接文本后追加 ` (${token.href})` [E: packages/tui/src/components/markdown.ts:370] [E: packages/tui/src/components/markdown.ts:948] [E: packages/tui/src/components/markdown.ts:949] [E: packages/tui/src/components/markdown.ts:952]。
- **`file://` 可点击文件链接**: `coding-agent` 在 `resolveLinkUrl(href, cwd)` 中直接透传 `http`/`https`/`mailto`/`file:` URL, 对相对或绝对文件路径剥离 `:line` / `:line:col` / `#Lline` / `#Lstart-Lend` 后缀并按 `cwd` 解析, 仅在 `existsSync(absolutePath)` 为真时返回 `pathToFileURL(absolutePath).href` [E: packages/coding-agent/src/utils/paths.ts:158] [E: packages/coding-agent/src/utils/paths.ts:159] [E: packages/coding-agent/src/utils/paths.ts:161] [E: packages/coding-agent/src/utils/paths.ts:163] [E: packages/coding-agent/src/utils/paths.ts:164]。`markdown.showLinkUrls` 默认 `false`, 通过 `SettingsManager.getShowLinkUrls()` 注入 `InteractiveMode.getMarkdownThemeWithSettings()` [E: packages/coding-agent/src/core/settings-defaults.ts:51] [E: packages/coding-agent/src/core/settings-manager.ts:1453] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1598] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1599]。

## 设计动机与权衡

`visibleWidth` 对可打印 ASCII、制表符/块字符和 ANSI 序列使用 `simpleVisibleWidth()` fast path, 对其他行使用 `4096`-entry `widthCache`, 同时 `graphemesOf()` 对独立字符跳过 `Intl.Segmenter`（减少约 15x 分词开销）;这是长 transcript 渲染的 hot-path optimization [E: packages/tui/src/utils.ts:52] [E: packages/tui/src/utils.ts:242] [E: packages/tui/src/utils.ts:336] [E: packages/tui/src/utils.ts:381] [E: packages/tui/src/utils.ts:568] [I]。

`normalizeTerminalOutput` 先把 Thai/Lao AM vowel 换成 compatibility decomposition；之后把可见 tab 展开成三个空格，但 ANSI/OSC/APC sequence 内的 tab 保持不动。[E: packages/tui/src/utils.ts:532] [E: packages/tui/src/utils.ts:534] [E: packages/tui/src/utils.ts:539] [E: packages/tui/src/utils.ts:544] [E: packages/tui/src/utils.ts:550]。这说明该 normalization 是 terminal renderer workaround,不是 `visibleWidth` 的输入规范化要求 [I]。

`wrapTextWithAnsi` 的代码路径只返回 `wrapSingleLine` 产生的 line array,而 background padding 位于单独的 `applyBackgroundToLine` utility [E: packages/tui/src/utils.ts:1051] [E: packages/tui/src/utils.ts:1059] [E: packages/tui/src/utils.ts:1248] [I]。因此 wrapped line 的长度约束是 `visibleWidth(line) <= width`,而不是每行 string length 或 padded width 等于 `width` [I]。

## Gotcha

- `extractAnsiCode` 不是通用 terminal parser;CSI 终止符只覆盖 `m/G/K/H/J`,OSC/APC 只覆盖 BEL/ST 终止的序列 [E: packages/tui/src/utils.ts:597] [E: packages/tui/src/utils.ts:601] [E: packages/tui/src/utils.ts:610]。新 escape type 若没有被识别,会像普通字符一样参与后续 string traversal [I]。
- `sliceWithWidth()` 不把 `startCol` 之前的 APC 序列（`\x1b_...` 一次性位置标记）结转进切片;而 `extractSegments()` 即使尚未 `afterStarted` 也会保留边界上的零宽 APC 标记（如 `CURSOR_MARKER`）[E: packages/tui/src/utils.ts:1417] [E: packages/tui/src/utils.ts:1440] [E: packages/tui/src/utils.ts:1493] [E: packages/tui/src/utils.ts:1524]。
- `truncateToWidth` 默认 ellipsis 是 `"..."`,但 caller 可以传空字符串;即使 ellipsis 为空,`finalizeTruncatedResult` 仍会在 kept prefix 后追加 SGR reset [E: packages/tui/src/utils.ts:1273] [E: packages/tui/src/utils.ts:169] [E: packages/tui/src/utils.ts:172]。
- tab 在宽度模型里固定为 3 columns,不是 terminal tab stop 的动态宽度 [E: packages/tui/src/utils.ts:258] [E: packages/tui/src/utils.ts:349] [E: packages/tui/src/utils.ts:350]。
- `wrapTextWithAnsi` 对 whitespace token 的处理会避免新行以 whitespace 开始;换行后如果 token 是 whitespace,新行只保留 active ANSI codes 且 visible width 归零 [E: packages/tui/src/utils.ts:1125] [E: packages/tui/src/utils.ts:1127] [E: packages/tui/src/utils.ts:1128]。
- OSC 8 hyperlink reset 与 reopen 会保留原始 terminator;`formatOsc8Hyperlink` 和 `formatOsc8Close` 都使用 tracker 存储的 `terminator`,不是固定改写成 ST [E: packages/tui/src/utils.ts:650] [E: packages/tui/src/utils.ts:651] [E: packages/tui/src/utils.ts:654] [E: packages/tui/src/utils.ts:655]。

## 跨包边界

`utils.ts` 在本节点内提供 `visibleWidth`、`truncateToWidth`、`wrapTextWithAnsi`、`replaceControlCharacters` 等基础文本工具 [E: packages/tui/src/utils.ts:329] [E: packages/tui/src/utils.ts:455] [E: packages/tui/src/utils.ts:1037] [E: packages/tui/src/utils.ts:1270]。`coding-agent` 通过 `MarkdownTheme.resolveLink` 与 `markdown.showLinkUrls` 把 `cwd` 文件解析成 `file://` URL 并交给 `pi-tui` 的 `Markdown` 组件决定是否输出 OSC 8 [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1598] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1599]。`subsys.tui.diff-engine` 如何消费这些工具在 diff-engine 节点内核证 [I]。

## Sources

- packages/tui/src/utils.ts
- packages/tui/src/components/markdown.ts
- packages/coding-agent/src/utils/paths.ts
- packages/coding-agent/src/core/settings-defaults.ts
- packages/coding-agent/src/core/settings-manager.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts

## 相关

- [subsys.tui.diff-engine](diff-engine.md) - TUI diff/runtime 的行合成与宽度防线,消费本节点的 `visibleWidth`、`sliceByColumn`、`extractSegments` 等 utility。
