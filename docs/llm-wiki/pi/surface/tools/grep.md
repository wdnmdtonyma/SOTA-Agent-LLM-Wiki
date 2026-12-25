---
id: surface.tools.grep
title: grep 文本搜索工具
kind: tool
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/grep.ts
  - packages/coding-agent/src/core/tools/renderers/grep.ts
  - packages/coding-agent/src/core/tools/truncate.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/utils/tools-manager.ts
  - packages/coding-agent/src/config.ts
  - packages/agent/src/types.ts
  - packages/agent/src/agent.ts
  - packages/agent/src/agent-loop.ts
  - packages/coding-agent/test/tools.test.ts
symbols:
  - createGrepTool
  - createGrepToolDefinition
  - GrepToolInput
  - GrepToolDetails
  - GrepOperations
related:
  - subsys.coding-agent.output-truncation
  - subsys.coding-agent.path-resolution
  - ref.tools-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `grep` 是 pi-coding-agent 的内置文本搜索工具: 经 `findExisting(readCandidates(...))` 定位搜索根, 调用本地 ripgrep（`--no-config --json --hidden`）并直接从 `rg` 事件流取得 match 与 context 行（含非 UTF-8 `bytes` base64 解码）, 再做单行 500 字符与总 50KB 截断。

## 能回答的问题

- `grep` 的 wire name、schema、默认值与 `--no-config` / `--context` 参数是什么?
- 为什么 `GrepOperations.readFile` 已标记 `@deprecated Ignored`?
- 目录搜索为何在 `cwd: searchPath` 下搜索 `"."`, `glob` 前导 `./` 怎么处理?
- `matchLimitReached` 如何保留最后一个允许匹配的 trailing context 且只在确认存在额外匹配时触发?
- `grep` 的 `executionMode`、注册装配与 `GrepToolDetails` 字段是什么?

## 1 Identity

`grep` 的工具名与 UI label 都是 `"grep"`; `createGrepToolDefinition(cwd, options)` 返回 `ToolDefinition<typeof grepSchema, GrepToolDetails | undefined>`, `createGrepTool(cwd, options)` 经 `wrapToolDefinition()` 返回 `TypeBoxAgentTool<typeof grepSchema>` [E: packages/coding-agent/src/core/tools/grep.ts:85] [E: packages/coding-agent/src/core/tools/grep.ts:91] [E: packages/coding-agent/src/core/tools/grep.ts:92] [E: packages/coding-agent/src/core/tools/grep.ts:373] [E: packages/coding-agent/src/core/tools/grep.ts:374]。

`GrepToolInput` 是 `Static<typeof grepSchema>` [E: packages/coding-agent/src/core/tools/grep.ts:20] [E: packages/coding-agent/src/core/tools/grep.ts:44]。`GrepOperations` 提供 `isDirectory(absolutePath)`（自定义实现须对缺失路径抛 `code: "ENOENT"` 才会尝试备选拼写）; `readFile` 已标注 `@deprecated Ignored`, 因为上下文行现直接来自 ripgrep `--context` 事件流, 远程搜索需覆写整个 tool `execute()` [E: packages/coding-agent/src/core/tools/grep.ts:57] [E: packages/coding-agent/src/core/tools/grep.ts:62] [E: packages/coding-agent/src/core/tools/grep.ts:66] [E: packages/coding-agent/src/core/tools/grep.ts:69]。

## 2 用途定位

`grep` 搜索文件内容并返回带路径与行号的匹配行, 尊重 `.gitignore`, 按 100 matches 或 50KB 先到者截断, 长行截到 500 chars [E: packages/coding-agent/src/core/tools/grep.ts:93]。执行时通过 `ensureTool("rg")` 获取 ripgrep [E: packages/coding-agent/src/core/tools/grep.ts:140]。

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `pattern` | `string` | 是 | 无 | 放在 `--` 之后传入 `rg` | 正则或字面量搜索模式 [E: packages/coding-agent/src/core/tools/grep.ts:21] [E: packages/coding-agent/src/core/tools/grep.ts:211]。 |
| `path` | `string` | 否 | `"."` | 经 `findExisting(readCandidates(searchDir || ".", ctx?.cwd || cwd), ...)` 查找 | 目录或文件; 保留前导 `@` 与 Unicode 空格 [E: packages/coding-agent/src/core/tools/grep.ts:22] [E: packages/coding-agent/src/core/tools/grep.ts:151] [E: packages/coding-agent/src/core/tools/grep.ts:152]。 |
| `glob` | `string` | 否 | 无 | 剥离前导 `./`（保留 `!` 取反）后传 `--glob` | 相对 `path` 的文件过滤 glob（无 `/` 时匹配任意深度的文件名） [E: packages/coding-agent/src/core/tools/grep.ts:23] [E: packages/coding-agent/src/core/tools/grep.ts:205]。 |
| `ignoreCase` | `boolean` | 否 | `false` | truthy 时加 `--ignore-case` | 忽略大小写 [E: packages/coding-agent/src/core/tools/grep.ts:29] [E: packages/coding-agent/src/core/tools/grep.ts:202]。 |
| `literal` | `boolean` | 否 | `false` | truthy 时加 `--fixed-strings` | 按字面量字符串匹配 [E: packages/coding-agent/src/core/tools/grep.ts:30] [E: packages/coding-agent/src/core/tools/grep.ts:203]。 |
| `context` | `number` | 否 | `0` | `Math.min(Math.floor(context), Number.MAX_SAFE_INTEGER)`（避免科学计数法） | 传入 `--context` 由 `rg` 输出前后上下文行 [E: packages/coding-agent/src/core/tools/grep.ts:33] [E: packages/coding-agent/src/core/tools/grep.ts:186] [E: packages/coding-agent/src/core/tools/grep.ts:207]。 |
| `limit` | `number` | 否 | `100` | `Math.max(1, Math.floor(limit ?? DEFAULT_LIMIT))` | 最大返回 match 数（`DEFAULT_LIMIT = 100`） [E: packages/coding-agent/src/core/tools/grep.ts:36] [E: packages/coding-agent/src/core/tools/grep.ts:45] [E: packages/coding-agent/src/core/tools/grep.ts:188]。 |

## 4 输出 & 截断

无匹配时返回 `"No matches found"` 与 `details: undefined` [E: packages/coding-agent/src/core/tools/grep.ts:323] [E: packages/coding-agent/src/core/tools/grep.ts:325]。`GrepToolDetails` 含三个可选字段: `truncation?: TruncationResult`、`matchLimitReached?: number`、`linesTruncated?: boolean`, 无 `fullOutputPath` [E: packages/coding-agent/src/core/tools/grep.ts:47] [E: packages/coding-agent/src/core/tools/grep.ts:48] [E: packages/coding-agent/src/core/tools/grep.ts:49] [E: packages/coding-agent/src/core/tools/grep.ts:50]。

匹配行格式为 `relativePath:lineNumber: text`, 上下文行格式为 `relativePath-lineNumber- text`（目录搜索返回相对 `searchPath` 的 POSIX 路径, 单文件返回 basename） [E: packages/coding-agent/src/core/tools/grep.ts:189] [E: packages/coding-agent/src/core/tools/grep.ts:196] [E: packages/coding-agent/src/core/tools/grep.ts:266] [E: packages/coding-agent/src/core/tools/grep.ts:268]。非 UTF-8 路径或行内容经 `decodeRgText()` 从 `bytes`（base64）解码 [E: packages/coding-agent/src/core/tools/grep.ts:74] [E: packages/coding-agent/src/core/tools/grep.ts:286] [E: packages/coding-agent/src/core/tools/grep.ts:289]。

达到 `effectiveLimit` 时先置 `limitHit = true` 并记录 `trailingContextEnd = lineNumber + contextValue`, 继续保留最后一条匹配的后置上下文（窗口内的重叠匹配作为 context 输出）, 仅当再见到另一条 match 时才置 `matchLimitReached = true` 并在离开 trailing context 窗口后 kill 子进程（`#9276`） [E: packages/coding-agent/src/core/tools/grep.ts:251] [E: packages/coding-agent/src/core/tools/grep.ts:294] [E: packages/coding-agent/src/core/tools/grep.ts:300] [E: packages/coding-agent/src/core/tools/grep.ts:304] [E: packages/coding-agent/src/core/tools/grep.ts:305] [E: packages/coding-agent/test/tools.test.ts:1035]。

收集阶段在 `outputBytes - 1 <= DEFAULT_MAX_BYTES` 内才将行存入 `outputLines`, 但持续累加 `outputLineCount` 与 `outputBytes`, 最后经 `truncateHead(rawOutput, { maxLines: Number.MAX_SAFE_INTEGER })` 裁剪并回填真实 `totalLines` / `totalBytes` [E: packages/coding-agent/src/core/tools/grep.ts:271] [E: packages/coding-agent/src/core/tools/grep.ts:272] [E: packages/coding-agent/src/core/tools/grep.ts:273] [E: packages/coding-agent/src/core/tools/grep.ts:332] [E: packages/coding-agent/src/core/tools/grep.ts:333] [E: packages/coding-agent/src/core/tools/grep.ts:334]。单行由 `truncateLine()` 限制为 `GREP_MAX_LINE_LENGTH`（500 chars） [E: packages/coding-agent/src/core/tools/grep.ts:264] [E: packages/coding-agent/src/core/tools/truncate.ts:13]。

TUI `renderers/grep.ts` 未 expanded 时最多显示 15 行 [E: packages/coding-agent/src/core/tools/renderers/grep.ts:49]。

## 5 执行模式

`grep` 未设置 `executionMode` 或 `constrainedSampling` [E: packages/coding-agent/src/core/tools/grep.ts:90] [E: packages/coding-agent/src/core/tools/grep.ts:95]。agent-core 默认 `toolExecution` 为 `"parallel"` [E: packages/agent/src/types.ts:517] [E: packages/agent/src/agent.ts:266] [E: packages/agent/src/agent-loop.ts:527]。因此 `grep` 默认可并行执行 [I]。

## 6 注册与装配

`tools/index.ts` 将 `grep` 纳入 `ToolName`、`allToolNames`、`ToolsOptions`、`createToolDefinition`、`createTool`、read-only preset 与 `createAllToolDefinitions` / `createAllTools`（不在 coding preset 与默认 active set） [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:102] [E: packages/coding-agent/src/core/tools/index.ts:113] [E: packages/coding-agent/src/core/tools/index.ts:130] [E: packages/coding-agent/src/core/tools/index.ts:153] [E: packages/coding-agent/src/core/tools/index.ts:176] [E: packages/coding-agent/src/core/tools/index.ts:189] [E: packages/coding-agent/src/core/tools/index.ts:207] [E: packages/coding-agent/src/core/tools/index.ts:220] [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3932]。

## 7 execute() 走读

1. 检查并监听 `AbortSignal`, 触发时 kill 子进程并 reject `Operation aborted` [E: packages/coding-agent/src/core/tools/grep.ts:120] [E: packages/coding-agent/src/core/tools/grep.ts:236] [E: packages/coding-agent/src/core/tools/grep.ts:240]。
2. 调用 `ensureTool("rg")`; `getToolPath("rg")` 先查 `getBinDir()` 托管目录再查 PATH, 找不到且非 `PI_OFFLINE` 时尝试下载 [E: packages/coding-agent/src/core/tools/grep.ts:140] [E: packages/coding-agent/src/utils/tools-manager.ts:15] [E: packages/coding-agent/src/utils/tools-manager.ts:72] [E: packages/coding-agent/src/utils/tools-manager.ts:339] [E: packages/coding-agent/src/config.ts:680]。
3. `findExisting(readCandidates(searchDir || ".", ctx?.cwd || cwd), customOps ? (c) => ops.isDirectory(c) : localEntry, signal)` 查找路径; 若 custom `isDirectory` 已返回 boolean 则直接复用, 本地模式下再调 `ops.isDirectory(searchPath)` 并区分 `isAbsence` 与其它失败 [E: packages/coding-agent/src/core/tools/grep.ts:151] [E: packages/coding-agent/src/core/tools/grep.ts:158] [E: packages/coding-agent/src/core/tools/grep.ts:162] [E: packages/coding-agent/src/core/tools/grep.ts:167] [E: packages/coding-agent/src/core/tools/grep.ts:171] [E: packages/coding-agent/src/core/tools/grep.ts:175]。
4. 构造参数 `["--no-config", "--json", "--line-number", "--color=never", "--hidden"]`, 按需追加 `--ignore-case`、`--fixed-strings`、`--glob`、`--context`, 最后追加 `["--", pattern, isDirectory ? "." : searchPath]` [E: packages/coding-agent/src/core/tools/grep.ts:201] [E: packages/coding-agent/src/core/tools/grep.ts:202] [E: packages/coding-agent/src/core/tools/grep.ts:203] [E: packages/coding-agent/src/core/tools/grep.ts:205] [E: packages/coding-agent/src/core/tools/grep.ts:207] [E: packages/coding-agent/src/core/tools/grep.ts:211]。
5. 目录搜索时以 `cwd: searchPath` 启动 `spawn(rgPath, args)`（使 `rg` 的 `--glob` 根对齐 `searchPath`, 并避免 macOS `/tmp` 等 symlink 路径因 `rg` canonicalize cwd 而失配, `#11807`） [E: packages/coding-agent/src/core/tools/grep.ts:213] [E: packages/coding-agent/src/core/tools/grep.ts:214]。
6. 按行解析 JSON 的 `match` / `context` 事件, `close` 时接受退出码 `0` 与 `1`, 汇总 `matchLimitReached` / `truncation` / `linesTruncated` notices 并返回 [E: packages/coding-agent/src/core/tools/grep.ts:284] [E: packages/coding-agent/src/core/tools/grep.ts:318] [E: packages/coding-agent/src/core/tools/grep.ts:339] [E: packages/coding-agent/src/core/tools/grep.ts:345] [E: packages/coding-agent/src/core/tools/grep.ts:349] [E: packages/coding-agent/src/core/tools/grep.ts:355]。

## 8 设计动机·edge

- `--no-config`: 隔离用户环境变量 `RIPGREP_CONFIG_PATH`, 确保工具契约不受外部 ripgrep 配置干扰 [E: packages/coding-agent/src/core/tools/grep.ts:201]。
- 仅剥离行尾 `\r?\n?$` 而不删行内孤立 `\r`, 与 `read` 保持一致 [E: packages/coding-agent/src/core/tools/grep.ts:262] [E: packages/coding-agent/test/tools.test.ts:1124]。
- flag-like pattern（如 `--pre=...`）经 `--` 隔离不会被 `rg` 当成选项 [E: packages/coding-agent/src/core/tools/grep.ts:211] [E: packages/coding-agent/test/tools.test.ts:1256]。

## Sources

- packages/coding-agent/src/core/tools/grep.ts
- packages/coding-agent/src/core/tools/renderers/grep.ts
- packages/coding-agent/src/core/tools/path-utils.ts
- packages/coding-agent/src/core/tools/truncate.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/utils/tools-manager.ts
- packages/coding-agent/src/config.ts
- packages/agent/src/types.ts
- packages/agent/src/agent.ts
- packages/agent/src/agent-loop.ts
- packages/coding-agent/test/tools.test.ts

## 相关

- [subsys.coding-agent.output-truncation](../../subsystems/coding-agent/output-truncation.md): `TruncationResult`、`truncateLine()` 与 `truncateHead()` 共享机制。
- [subsys.coding-agent.path-resolution](../../subsystems/coding-agent/path-resolution.md): `readCandidates()`、`findExisting()` 与 `ENOENT` 契约。
- [ref.tools-catalog](../../reference/tools-catalog.md): 内置工具全集与 presets。
