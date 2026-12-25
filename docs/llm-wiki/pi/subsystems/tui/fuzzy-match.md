---
id: subsys.tui.fuzzy-match
title: 模糊匹配
kind: subsystem
tier: T2
pkg: tui
source:
  - packages/tui/src/fuzzy.ts
symbols:
  - fuzzyMatch
  - fuzzyFilter
related:
  - subsys.tui.autocomplete
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> TUI fuzzy match 是一个 lightweight search utility: `fuzzyMatch(query, text)` 判断 query 字符是否按顺序出现在 text 中并给出 score, `fuzzyFilter(items, query, getText)` 用这些 score 过滤和排序任意 item 列表。

## 能回答的问题

- `fuzzyMatch()` 的匹配条件是什么, 为什么 query 字符不要求连续?
- `score` 越小还是越大越好, 连续命中、word boundary、exact match 怎样影响排序?
- `codex52` 为什么可以匹配 `gpt-5.2-codex` 这类 alpha-numeric 反序文本?
- `fuzzyFilter()` 怎样把一个 query 拆成多个 token, 多个 token 之间是 AND 还是 OR?
- 调用方传入 `getText` 后, 原始 item 对象怎样被保留并按匹配质量返回?
- `subsys.tui.autocomplete` 如何复用这个 fuzzy filtering 语义?

## 职责边界

`packages/tui/src/fuzzy.ts` 的可见职责集中在 case-insensitive fuzzy matching、score 计算、anchor 重对齐、multi-token filtering、可选 `getPenalty` 降权和按 score 升序排序: `fuzzyMatch()` 先 lower-case query/text, `fuzzyFilter()` 拆 token 后汇总 score 并排序 [E: packages/tui/src/fuzzy.ts:102] [E: packages/tui/src/fuzzy.ts:103] [E: packages/tui/src/fuzzy.ts:142] [E: packages/tui/src/fuzzy.ts:161] [E: packages/tui/src/fuzzy.ts:169] [E: packages/tui/src/fuzzy.ts:174]。源码没有 UI focus、keyboard input、terminal rendering 或 autocomplete popup lifecycle 相关逻辑 [I]。`FuzzyMatch` 结果对象由 `matches` 和 `score` 组成, `fuzzyFilter()` 排序后返回原始 item 数组 [E: packages/tui/src/fuzzy.ts:7] [E: packages/tui/src/fuzzy.ts:8] [E: packages/tui/src/fuzzy.ts:9] [E: packages/tui/src/fuzzy.ts:175]。

本节点只覆盖 `fuzzyMatch` 和 `fuzzyFilter` 的 matching semantics。使用这些函数构建 command/model/settings completion UI 的行为属于调用方节点, 其中 `subsys.tui.autocomplete` 应描述 autocomplete 如何把 prefix、candidate list 和 popup selection 接到 `fuzzyFilter()` 上 [I]。

## 关键文件

- `packages/tui/src/fuzzy.ts`: 定义 `FuzzyMatch` interface、`scorePositions()`、`alignFrom()`、`matchQuery()`、公开 `fuzzyMatch()`（含 anchor 重对齐与 alpha-numeric swap 比较）和 `fuzzyFilter()`（含 `getPenalty`）[E: packages/tui/src/fuzzy.ts:7] [E: packages/tui/src/fuzzy.ts:12] [E: packages/tui/src/fuzzy.ts:48] [E: packages/tui/src/fuzzy.ts:61] [E: packages/tui/src/fuzzy.ts:101] [E: packages/tui/src/fuzzy.ts:132]。

## 数据模型

`FuzzyMatch` 是最小结果对象: `matches` 表示 query 是否命中 text, `score` 表示匹配质量;文件注释与 `fuzzyFilter()` 的升序排序实现共同表明 lower score = better match [E: packages/tui/src/fuzzy.ts:7] [E: packages/tui/src/fuzzy.ts:7] [E: packages/tui/src/fuzzy.ts:8] [E: packages/tui/src/fuzzy.ts:9] [E: packages/tui/src/fuzzy.ts:174]。

`fuzzyMatch(query, text)` 在入口把两边都转换为 lower-case, 因此匹配是 case-insensitive 的 [E: packages/tui/src/fuzzy.ts:102] [E: packages/tui/src/fuzzy.ts:103]。空 query 直接匹配任意 text 且 score 为 `0`;如果 normalized query 长度大于 text 长度, 直接返回不匹配 [E: packages/tui/src/fuzzy.ts:62] [E: packages/tui/src/fuzzy.ts:63] [E: packages/tui/src/fuzzy.ts:66] [E: packages/tui/src/fuzzy.ts:67]。

`fuzzyFilter<T>(items, query, getText, getPenalty?)` 保留泛型 item 本身, 只用 `getText(item)` 生成可匹配文本;命中的 item 先以 `{ item, totalScore }` 暂存, 若传入 `getPenalty` 则把 penalty 叠加进 `totalScore`, 排序后再 map 回原始 item [E: packages/tui/src/fuzzy.ts:132] [E: packages/tui/src/fuzzy.ts:151] [E: packages/tui/src/fuzzy.ts:154] [E: packages/tui/src/fuzzy.ts:169] [E: packages/tui/src/fuzzy.ts:170] [E: packages/tui/src/fuzzy.ts:175]。

## 控制流

1. `fuzzyMatch(query, text)` 先构造 `queryLower` 和 `textLower`, 再调用顶层 `matchQuery(queryLower, textLower)` 执行 primary match [E: packages/tui/src/fuzzy.ts:102] [E: packages/tui/src/fuzzy.ts:103] [E: packages/tui/src/fuzzy.ts:61] [E: packages/tui/src/fuzzy.ts:105]。
2. `alignFrom()` 从指定 `start` 位置贪心扫描 `normalizedQuery`, 用 `textLower.indexOf(char, next)` 填充 `positions`, 因而 query 字符必须按顺序出现, 但中间可以有 gap [E: packages/tui/src/fuzzy.ts:48] [E: packages/tui/src/fuzzy.ts:51] [E: packages/tui/src/fuzzy.ts:55] [E: packages/tui/src/fuzzy.ts:56]。
3. `scorePositions()` 逐个匹配位置计分:先判断 word boundary（index `0` 或前一个字符匹配 `[\s\-_./:]`）[E: packages/tui/src/fuzzy.ts:12] [E: packages/tui/src/fuzzy.ts:31]。
4. 如果当前命中紧接上一次命中, `consecutiveMatches` 递增并把 `score` 减去 `consecutiveMatches * 5`;如果不是连续命中且不是第一次命中, gap 长度会以每个字符 `2` 分加入 penalty [E: packages/tui/src/fuzzy.ts:19] [E: packages/tui/src/fuzzy.ts:20] [E: packages/tui/src/fuzzy.ts:21] [E: packages/tui/src/fuzzy.ts:25] [E: packages/tui/src/fuzzy.ts:26]。
5. word boundary 命中额外减 `10`, 较晚位置命中加 `i * 0.1` [E: packages/tui/src/fuzzy.ts:32] [E: packages/tui/src/fuzzy.ts:36] [E: packages/tui/src/fuzzy.ts:174] [I]。
6. 初次对齐成功后, `matchQuery()` 还会取 query 前导连续字母或数字（至少 2 个字符, 否则取整个 query）作为 `anchor`, 从 `positions[0] + 1` 起在每次 `anchor` 出现处重跑 `alignFrom()`, 取最低 `score`;这避免长文本里贪心对齐把 `"opus"` 或 `"opus55"` 散落到前面的无关词（如 `"openrouter"` / `"anthropic"`）上 [E: packages/tui/src/fuzzy.ts:83] [E: packages/tui/src/fuzzy.ts:85] [E: packages/tui/src/fuzzy.ts:90] [E: packages/tui/src/fuzzy.ts:91]。
7. 若 `normalizedQuery === textLower`, `score` 再减 `100` 以优先 exact match [E: packages/tui/src/fuzzy.ts:94] [E: packages/tui/src/fuzzy.ts:95]。
8. `fuzzyMatch()` 不再在 primary match 成功时提前返回:只要 query 符合纯 letters+digits 或 digits+letters, 它就同时尝试 `swappedQuery` 并计算 `swappedScore = swappedMatch.score + 5`, 即使 primary 已命中也会比较两者分值并返回更低分的一方 [E: packages/tui/src/fuzzy.ts:109] [E: packages/tui/src/fuzzy.ts:114] [E: packages/tui/src/fuzzy.ts:119] [E: packages/tui/src/fuzzy.ts:120] [E: packages/tui/src/fuzzy.ts:123]。

## Filtering 语义

`fuzzyFilter()` 对 blank query 直接返回原 `items` array, 不复制、不排序;`query.trim()` 为空时即走这个 fast path [E: packages/tui/src/fuzzy.ts:138] [E: packages/tui/src/fuzzy.ts:139]。非空 query 会先 `trim()`, 再用 `/[\s/]+/` 按 whitespace 和 slash 拆 token, 并过滤空 token [E: packages/tui/src/fuzzy.ts:142] [E: packages/tui/src/fuzzy.ts:143] [E: packages/tui/src/fuzzy.ts:144] [E: packages/tui/src/fuzzy.ts:145]。

多个 token 是 AND 关系: 每个 item 对每个 token 调用 `fuzzyMatch(token, text)`, 任一 token 不匹配就把 `allMatch` 置为 false 并 `break`;只有全部 token 都匹配的 item 才进入 `results` [E: packages/tui/src/fuzzy.ts:158] [E: packages/tui/src/fuzzy.ts:159] [E: packages/tui/src/fuzzy.ts:160] [E: packages/tui/src/fuzzy.ts:163] [E: packages/tui/src/fuzzy.ts:164] [E: packages/tui/src/fuzzy.ts:168] [E: packages/tui/src/fuzzy.ts:170]。

每个 token 的 score 会加到 `totalScore`, 最后 `results.sort((a, b) => a.totalScore - b.totalScore)` 按总分升序排列, 即 lower total score first [E: packages/tui/src/fuzzy.ts:155] [E: packages/tui/src/fuzzy.ts:161] [E: packages/tui/src/fuzzy.ts:174]。因为 `getText(item)` 对每个 item 只调用一次, 同一个 item 的所有 token 都匹配同一段 text, 不会为不同 token 生成不同 searchable fields [E: packages/tui/src/fuzzy.ts:154] [E: packages/tui/src/fuzzy.ts:158] [I]。

## 设计动机与权衡

- 该算法是 subsequence matcher, 不是 edit-distance、prefix-only 或 full-text scorer: 它只要求 query 字符按顺序出现, 并通过 gap penalty、boundary bonus、anchor 重对齐和 exact-match bonus 调整排序 [E: packages/tui/src/fuzzy.ts:26] [E: packages/tui/src/fuzzy.ts:32] [E: packages/tui/src/fuzzy.ts:51] [E: packages/tui/src/fuzzy.ts:83] [E: packages/tui/src/fuzzy.ts:95] [I]。
- score 使用负向 bonus 和正向 penalty 混合, 因此调用方不能把 `score > 0` 当作匹配条件;唯一可靠匹配布尔值是 `matches` [E: packages/tui/src/fuzzy.ts:8] [E: packages/tui/src/fuzzy.ts:9] [E: packages/tui/src/fuzzy.ts:67] [E: packages/tui/src/fuzzy.ts:98] [I]。
- alpha-numeric swap 只支持整体 query 形如 letters+digits 或 digits+letters;包含 hyphen、dot、slash 或多段混合的 query 不会进入 swap 分支, 但仍可能通过 normal subsequence 或 `fuzzyFilter()` tokenization 命中 [E: packages/tui/src/fuzzy.ts:109] [E: packages/tui/src/fuzzy.ts:114] [E: packages/tui/src/fuzzy.ts:144] [I]。

## Gotchas

- word boundary 字符集合固定为 whitespace、`-`、`_`、`.`、`/`、`:`, 不包括 camelCase transition;例如 `fooBar` 的 `B` 不会因为前一位是 lowercase letter 而被当作 boundary [E: packages/tui/src/fuzzy.ts:31] [I]。
- `fuzzyFilter()` 用 slash 拆 token, 所以 `provider/model` 查询会变成两个必须同时命中的 token;这适合 model/provider 这类 compound search, 但调用方如果希望 slash 作为普通字符参与 fuzzy subsequence, 需要直接调用 `fuzzyMatch()` 或调整 query/text 设计 [E: packages/tui/src/fuzzy.ts:144] [E: packages/tui/src/fuzzy.ts:158] [I]。
- `Array.prototype.sort()` 只按 `totalScore` 比较;源码没有显式 secondary tie-breaker, 因而本模块本身没有定义同分 item 的额外排序规则 [E: packages/tui/src/fuzzy.ts:174] [I]。
- blank query 返回传入的同一个 `items` 引用;调用方如果随后原地修改返回数组, 等同于修改原数组 [E: packages/tui/src/fuzzy.ts:138] [E: packages/tui/src/fuzzy.ts:139] [I]。

## 跨包边界

`subsys.tui.autocomplete` 是 TUI autocomplete UI 的权威节点: 它负责解释候选项、prefix extraction、selection state 和 popup rendering;本节点只定义 autocomplete 可复用的 candidate filtering/scoring primitive [I]。

`fuzzyFilter()` 的泛型签名允许调用方保留任意 item 结构, 但 scorer 本身只通过 `getText(item)` 看到字符串, 可选 `getPenalty(item)` 仅在全部 token 命中后追加排序惩罚 [E: packages/tui/src/fuzzy.ts:132] [E: packages/tui/src/fuzzy.ts:154] [E: packages/tui/src/fuzzy.ts:169] [I]。

## Sources

- `packages/tui/src/fuzzy.ts`

## 相关

- [subsys.tui.autocomplete](autocomplete.md): TUI autocomplete 候选过滤、prefix 匹配和弹出选择 UI 的计划节点。
