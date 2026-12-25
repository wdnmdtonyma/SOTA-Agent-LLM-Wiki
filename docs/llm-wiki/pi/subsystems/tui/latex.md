---
id: subsys.tui.latex
title: TUI LaTeX Unicode 渲染
kind: subsystem
tier: T2
pkg: tui
source:
 - packages/tui/src/latex.ts
 - packages/tui/test/latex.test.ts
 - packages/tui/src/components/markdown.ts
symbols:
 - renderLatex
 - RenderLatexOptions
 - LatexParser
related:
 - subsys.tui.text-utilities
 - ref.tui.component-types
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `renderLatex()` 把一段基础 LaTeX math 编成终端可用的 Unicode 文本；不支持或畸形的输入返回 `undefined`，Markdown 渲染器再回退到原文。

## 能回答的问题

- `renderLatex()` 支持哪些命令族、环境和运算符？
- display mode 怎样把分数和 operator limits 竖排，嵌套分数为什么仍走线性 `/`？
- 跨行 `{...}` argument 与 `\\` + 换行的 control space 如何被吃掉？
- 未知命令或不成对的 group 失败时，Markdown 会显示什么？
- `$` / `$$` / `\(` / `\[` 在 markdown tokenizer 里怎样切 inline / block math？

## 职责边界

`packages/tui/src/latex.ts` 只负责把 math source 编成纯文本：符号替换、上下标、分数/根号/矩阵排版、display stacking。[E: packages/tui/src/latex.ts:1479] [E: packages/tui/src/latex.ts:1488] `packages/tui/src/components/markdown.ts` 负责识别 `$…$`、`$$…$$`、`\(`…`\)`、`\[`…`\]`，再调用 `renderLatex()`；本节点不覆盖其它 markdown 元素。[E: packages/tui/src/components/markdown.ts:63] [E: packages/tui/src/components/markdown.ts:133] [E: packages/tui/src/components/markdown.ts:381]

`LatexParser` 是文件内 parser，不是 package export；对外 API 只有 `renderLatex` 与 `RenderLatexOptions`。[E: packages/tui/src/latex.ts:838] [E: packages/tui/src/latex.ts:1479] [E: packages/tui/src/latex.ts:1488]

## 关键文件

- `packages/tui/src/latex.ts`: 符号表、`LatexParser`、layout node、`renderLatex()`。
- `packages/tui/test/latex.test.ts`: 会话公式、矩阵/分数/运算符、control space、失败返回 `undefined`。
- `packages/tui/src/components/markdown.ts`: tokenizer 与 `renderLatex ?? raw` 回退。

## 数据模型

`RenderLatexOptions.display` 默认 `false`。`display: true` 时，顶层 `\frac`/`\dfrac` 和带 limits 的运算符改成多行 Unicode layout。[E: packages/tui/src/latex.ts:1479] [E: packages/tui/src/latex.ts:1481] [E: packages/tui/src/latex.ts:1490]

内部 `LayoutNode` 三种：`fraction`（分子/分母）、`operator`（符号 + 可选上下限）、`matrix`（已对齐的行）。[E: packages/tui/src/latex.ts:667] [E: packages/tui/src/latex.ts:673] [E: packages/tui/src/latex.ts:686] parser 在线性文本里插入 private-use marker，最后由 `renderLayout()` 把 marker 展开成多行。[E: packages/tui/src/latex.ts:700] [E: packages/tui/src/latex.ts:737]

Markdown 侧 `LatexToken` 有 `type: "latex" | "latexBlock"`、`text`、可选 `pending`。[E: packages/tui/src/components/markdown.ts:37] [E: packages/tui/src/components/markdown.ts:38] [E: packages/tui/src/components/markdown.ts:40] `MarkdownOptions.renderLatex` 默认视为开启，显式 `false` 时只输出原文。[E: packages/tui/src/components/markdown.ts:381] [E: packages/tui/src/components/markdown.ts:901]

## 支持的命令

parser 认命令名或单字符 escape。未命中任何分支就把 `supported` 置假。[E: packages/tui/src/latex.ts:1014] [E: packages/tui/src/latex.ts:1190] [E: packages/tui/src/latex.ts:1191]

| 族 | 代表 | 行为 | 源 |
|---|---|---|---|
| 符号表 `SYMBOLS` | 希腊字母、`pm`/`times`/`cdot`、集合/关系、箭头、`sum`/`int`/`infty`、括号命令 | 查表换成 Unicode；`cdot`/`times` 与 `RELATION_COMMANDS` 两侧加空格 | [E: packages/tui/src/latex.ts:3] [E: packages/tui/src/latex.ts:1090] [E: packages/tui/src/latex.ts:1095] |
| 具名算子 | `sin`/`cos`/`log`/`lim`/`det` 等 `NAMED_OPERATORS` | 输出算子名，并用 private-use marker 在字母/数字旁补空格 | [E: packages/tui/src/latex.ts:231] [E: packages/tui/src/latex.ts:1097] [E: packages/tui/src/latex.ts:654] |
| 极限算子 | `lim`/`max`/`min`/`sup`/`inf`/`argmax` 等 | inline 用 `[lower]`；display 可竖排 | [E: packages/tui/src/latex.ts:265] [E: packages/tui/src/latex.ts:1086] [E: packages/tui/src/latex.ts:1242] |
| display 极限符号 | `sum`/`prod`/`int`/`bigcup` 等 | display 且未 `\nolimits` 时竖排上下限 | [E: packages/tui/src/latex.ts:280] [E: packages/tui/src/latex.ts:1092] |
| `\not` | `\not\subseteq`、`\not\in` | 查 `NEGATED_SYMBOLS`；否则给首字符叠 U+0338 | [E: packages/tui/src/latex.ts:1073] [E: packages/tui/src/latex.ts:389] [E: packages/tui/src/latex.ts:1084] |
| `\mathbb` | `\mathbb{C}` | `C/H/N/P/Q/R/Z` 换成黑板体 | [E: packages/tui/src/latex.ts:1149] [E: packages/tui/src/latex.ts:422] |
| 分数 | `\frac`/`\dfrac`/`\tfrac` | 线性 `num/den`，必要时加括号；display 且非 `\tfrac` 时画横线 | [E: packages/tui/src/latex.ts:1109] [E: packages/tui/src/latex.ts:636] [E: packages/tui/src/latex.ts:1110] |
| 根号 | `\sqrt`、`\sqrt[n]` | 2/3/4 用 `√/∛/∜`，其它 `ⁿ√` | [E: packages/tui/src/latex.ts:1124] [E: packages/tui/src/latex.ts:644] |
| 二项式 | `\binom`/`\dbinom`/`\tbinom` | `(n choose k)` | [E: packages/tui/src/latex.ts:1141] |
| 盒子 | `\boxed`/`\fbox` | `[content]` | [E: packages/tui/src/latex.ts:1138] |
| 重音 | `\hat`/`\vec`/`\overline` 等 | 单字符叠 combining mark，多字符保留 `cmd(value)` | [E: packages/tui/src/latex.ts:581] [E: packages/tui/src/latex.ts:1144] [E: packages/tui/src/latex.ts:1147] |
| wrapper | `\text`/`\mathrm`/`\mathbf`/`\mbox` 等 `PLAIN_WRAPPERS` | 丢掉字体命令，留下内容 | [E: packages/tui/src/latex.ts:549] [E: packages/tui/src/latex.ts:1178] |
| 间距 | `\,`/`\;`/`\quad`/`\ ` 与 `\!` | 正间距变空格；负间距裁掉前导空白 | [E: packages/tui/src/latex.ts:510] [E: packages/tui/src/latex.ts:524] [E: packages/tui/src/latex.ts:1044] [E: packages/tui/src/latex.ts:1047] |
| 忽略/尺寸 | `\displaystyle`/`\limits`/`\big`/`\left`/`\right` | 不输出；`\left.` 会吃掉 invisible delimiter | [E: packages/tui/src/latex.ts:527] [E: packages/tui/src/latex.ts:535] [E: packages/tui/src/latex.ts:1100] [E: packages/tui/src/latex.ts:1103] |
| 算子构造 | `\operatorname*`、`\bmod`/`\pmod`、`\overset`/`\underset` | 具名算子、mod 文本、上下叠标 | [E: packages/tui/src/latex.ts:1153] [E: packages/tui/src/latex.ts:1161] [E: packages/tui/src/latex.ts:1164] [E: packages/tui/src/latex.ts:1168] [E: packages/tui/src/latex.ts:1173] |
| 字面 escape | `\{` `\}` `\$` `\%` `\#` `\_` `\&` `\|` | 对应字符；`\|` 是 `‖` | [E: packages/tui/src/latex.ts:1060] [E: packages/tui/src/latex.ts:1070] |

上下标走 `^`/`_`：能映射的字符用 Unicode super/subscript，否则 `_x` / `^(…)`。[E: packages/tui/src/latex.ts:894] [E: packages/tui/src/latex.ts:622] [E: packages/tui/src/latex.ts:432] [E: packages/tui/src/latex.ts:475]

## 矩阵、分数、运算符

矩阵环境：`array`/`matrix`/`smallmatrix`/`pmatrix`/`bmatrix`/`Bmatrix`/`vmatrix`/`Vmatrix`。列用 `&` 分隔，行用 `\\`（可带 `[4pt]` 可选间距）。[E: packages/tui/src/latex.ts:1382] [E: packages/tui/src/latex.ts:1327] [E: packages/tui/src/latex.ts:1424] 单元格按列宽 pad，中间插 `│`；`pmatrix` 等再包 `⎛⎞⎜⎟⎝⎠` 一类括号。[E: packages/tui/src/latex.ts:1435] [E: packages/tui/src/latex.ts:1444] [E: packages/tui/test/latex.test.ts:373] 多于一行的矩阵变成 layout node，以便和旁边的分数/求和对齐。[E: packages/tui/src/latex.ts:1462] [E: packages/tui/src/latex.ts:1465]

对齐环境：`aligned`/`align`/`align*`/`alignedat`/`alignat`/`alignat*`/`gather`/`gathered`/`multline`/`multline*`/`split` 把每行编成一行文本。[E: packages/tui/src/latex.ts:1349] `cases`/`cases*` 用 `⎧⎨⎩`，条件前自动加 `if`（已有 if/when/for/otherwise 则不再加）。[E: packages/tui/src/latex.ts:1378] [E: packages/tui/src/latex.ts:1294] `equation`/`equation*`/`displaymath` 只渲染 body。[E: packages/tui/src/latex.ts:1345]

display 分数画 `─` 横线并把分子分母居中；嵌套分数把 `stackFractions` 关掉，内层保持 `a/b`。[E: packages/tui/src/latex.ts:762] [E: packages/tui/src/latex.ts:1252] [E: packages/tui/src/latex.ts:1110] 测试锁定：stacked display 分数是三行（分子、`─`、分母），例如 `\\frac{1}\\n{2}` → `1\\n─\\n2`，`\\frac{x^2+1}{x-1}` 同样三行；`\\tfrac{1}{2}` 与 `e^{\\frac{1}{2}}` 仍是线性。[E: packages/tui/test/latex.test.ts:464] [E: packages/tui/test/latex.test.ts:471] [E: packages/tui/test/latex.test.ts:472] [E: packages/tui/test/latex.test.ts:490] [E: packages/tui/test/latex.test.ts:495]

display 极限：`\sum_{i=0}^n` 变成三行 `n / ∑ / i=0`；`\int\nolimits` 仍用下标，`\int\limits` 强制竖排。[E: packages/tui/src/latex.ts:1205] [E: packages/tui/test/latex.test.ts:444] [E: packages/tui/test/latex.test.ts:453]

## 跨行 argument 与 control space

必选参数在读 `{` 或下一个 command/字符之前，会跳过任意空白（含换行）。因此 `\frac{1}\n{2}` 合法。[E: packages/tui/src/latex.ts:1260] [E: packages/tui/src/latex.ts:1268] [E: packages/tui/test/latex.test.ts:472]

`\` 后面紧跟 `\n` 或 `\r\n` 被当成 control space，输出一个空格，而不是未知命令。`\\` 本身才是换行。[E: packages/tui/src/latex.ts:1023] [E: packages/tui/src/latex.ts:1028] [E: packages/tui/src/latex.ts:1041] 测试：`boxed` 列表里行末 `\` 会把下一行接上；`a\\\r\nb` 变成 `a b`。[E: packages/tui/test/latex.test.ts:432] [E: packages/tui/test/latex.test.ts:441]

普通空白序列压成单个空格；`~` 也是空格；序列里的 `&` 被丢掉（对齐环境另做单元格切分）。[E: packages/tui/src/latex.ts:1007] [E: packages/tui/src/latex.ts:922] [E: packages/tui/src/latex.ts:917]

## 失败回退到原文

`LatexParser.render()` 在 `supported === false` 或输入没吃完时返回 `undefined`。[E: packages/tui/src/latex.ts:853] [E: packages/tui/src/latex.ts:855] 触发包括：未知命令、多余 `}`、未闭合 group、`\begin` 没有匹配 `\end`、悬挂的 `\`。[E: packages/tui/src/latex.ts:870] [E: packages/tui/src/latex.ts:943] [E: packages/tui/src/latex.ts:1190] [E: packages/tui/src/latex.ts:1338] [E: packages/tui/src/latex.ts:1016] 测试：`\\unknown{y}`、`\\frac{1}{x`、`x}`、未闭合 `matrix`、以及 JS `"x\\\\"`（一个反斜杠的悬挂 `\\`）返回 `undefined`。两个反斜杠的 `x\\\\` 是 `\\\\` newline command，不是这条 malformed 路径。[E: packages/tui/test/latex.test.ts:505] [E: packages/tui/test/latex.test.ts:510] [E: packages/tui/src/latex.ts:1016]

Markdown 只在 token 非 `pending` 且 `renderLatex !== false` 时调用 `renderLatex()`。失败用 `??` 回到原文：inline 用 `latexToken.raw`（含 `$`/`\(` 定界符），block 在 `renderLatex()` 返回 `undefined` 或任一渲染行 `visibleWidth(line) > width` 时回退到 `raw.trim()`，并用 `applyBlockTextStyle()` 保留外层（如 blockquote）样式。[E: packages/tui/src/components/markdown.ts:723] [E: packages/tui/src/components/markdown.ts:726] [E: packages/tui/src/components/markdown.ts:730] [E: packages/tui/src/components/markdown.ts:734] [E: packages/tui/src/components/markdown.ts:901] [E: packages/tui/src/components/markdown.ts:902] streaming 未闭合的 inline `$` 若紧跟数字或含换行则不标 `pending`，避免把货币或跨行文本误吞为公式；block `$$`/`\[`（含 pending）经 `containsTableStart()` 拒绝跨越 GFM 表格起头（#11159），且 `latexBlock.start()` 只扫描至下一个空行以保持线性分词。[E: packages/tui/src/components/markdown.ts:101] [E: packages/tui/src/components/markdown.ts:103] [E: packages/tui/src/components/markdown.ts:122] [E: packages/tui/src/components/markdown.ts:137] [E: packages/tui/src/components/markdown.ts:142] [E: packages/tui/src/components/markdown.ts:148] [E: packages/tui/src/components/markdown.ts:151] [E: packages/tui/src/components/markdown.ts:165]

inline `$` 会拒绝尾随空白、后接数字、全大写标识符后接标识符、以及内部 backtick，以免把货币或代码切成 math。[E: packages/tui/src/components/markdown.ts:83]

## 控制流

1. `renderLatex@packages/tui/src/latex.ts:1488` 建空 `layoutNodes`，用 `options.display === true` 构造 `LatexParser`。[E: packages/tui/src/latex.ts:1489] [E: packages/tui/src/latex.ts:1490]
2. `parseSequence@packages/tui/src/latex.ts:861` 从左到右吃 `{…}`、`\command`、`^`/`_`、空白、关系符。
3. 分数/极限/多行矩阵往 `layoutNodes` 推 node，并在输出里写 `\u{f0000}index\u{f0001}`。[E: packages/tui/src/latex.ts:1114] [E: packages/tui/src/latex.ts:1238] [E: packages/tui/src/latex.ts:1465]
4. 解析失败返回 `undefined`；无 layout node 时只做空白归一化；否则 `renderLayout()` 按 baseline 拼接多行。[E: packages/tui/src/latex.ts:1491] [E: packages/tui/src/latex.ts:1494] [E: packages/tui/src/latex.ts:1497]
5. Markdown `latex` / `latexBlock` case 调用 `renderLatex`，失败或 pending 则输出原文。[E: packages/tui/src/components/markdown.ts:723] [E: packages/tui/src/components/markdown.ts:898]

## 设计动机与权衡

- 这是终端近似排版，不是 TeX：字体命令被剥掉，复杂重音在多字符上保留命令名，未知宏直接失败而不是半渲染。[E: packages/tui/src/latex.ts:1178] [E: packages/tui/src/latex.ts:1147] [E: packages/tui/src/latex.ts:1190] [I]
- display stacking 只作用于顶层分数和极限，嵌套保持线性，避免终端里出现无法对齐的多层横线。[E: packages/tui/src/latex.ts:1110] [E: packages/tui/src/latex.ts:1252] [E: packages/tui/test/latex.test.ts:475]

## Gotchas

- `renderLatex()` 失败返回 `undefined`，不会抛错；调用方必须自己决定是否回退。[E: packages/tui/src/latex.ts:1488] [E: packages/tui/src/latex.ts:1491]
- 未知命令在 parser 里会先拼 `\\cmd`，但 `supported=false` 使整个表达式作废，这段拼串不会泄漏到成功输出。[E: packages/tui/src/latex.ts:1190] [E: packages/tui/src/latex.ts:855]
- inline latex tokenizer 拒绝内部换行；多行公式必须走 `$$` / `\[` block。[E: packages/tui/src/components/markdown.ts:101]
- `\left`/`\right`/`\big` 不改变括号尺寸，只是被吃掉。[E: packages/tui/src/latex.ts:1100] [E: packages/tui/src/latex.ts:1103]

## 跨包边界

本节点停在 `pi-tui`。coding-agent 的 assistant markdown 只是把文本交给 `Markdown`；主题色、是否关 `renderLatex` 属于调用方，不在 `latex.ts` 内。[I]

## Sources

- `packages/tui/src/latex.ts`
- `packages/tui/test/latex.test.ts`
- `packages/tui/src/components/markdown.ts`

## 相关

- `subsys.tui.text-utilities` — `visibleWidth()` 给矩阵列宽和 layout pad 用。
- `ref.tui.component-types` — `Markdown` 组件类型与 options 总表。
