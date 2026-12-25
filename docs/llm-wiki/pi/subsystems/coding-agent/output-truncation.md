---
id: subsys.coding-agent.output-truncation
title: 输出累积与截断
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/output-accumulator.ts
  - packages/coding-agent/src/utils/output-files.ts
  - packages/coding-agent/src/core/tools/truncate.ts
  - packages/coding-agent/src/core/output-guard.ts
  - packages/coding-agent/src/core/tools/bash.ts
  - packages/coding-agent/src/core/tools/renderers/bash.ts
  - packages/coding-agent/src/core/tools/grep.ts
  - packages/coding-agent/src/core/tools/read.ts
  - packages/coding-agent/src/core/tools/find.ts
  - packages/coding-agent/src/core/tools/ls.ts
  - packages/coding-agent/src/core/bash-executor.ts
  - packages/coding-agent/src/extensions/codemode/execute.ts
  - packages/coding-agent/src/extensions/mcp/tools.ts
  - packages/coding-agent/src/core/messages.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/main.ts
  - packages/coding-agent/src/modes/rpc/rpc-mode.ts
  - packages/coding-agent/test/tools.test.ts
symbols:
  - OutputAccumulator
  - truncateHead
  - truncateTail
  - truncateLine
  - sliceHead
  - sliceTail
  - takeOverStdout
  - writeOutputFile
  - createOutputFileStream
related:
  - surface.tools.bash
  - surface.tools.grep
  - ref.tools-catalog
  - subsys.coding-agent.bash-executor
  - subsys.coding-agent.codemode
  - subsys.coding-agent.mcp
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 输出截断子系统把工具输出限制成模型和 TUI 可消费的 preview: 纯函数决定 head/tail/line 裁剪, `OutputAccumulator` 负责 streaming bash 的 tail snapshot、temp-file spillover 与 `readFullOutput()`, `output-files.ts` 提供不抛错的 `OutputFileStream` 并报告 `saved` / `failed`。

## 能回答的问题

- `truncateHead()`、`truncateTail()`、`truncateLine()`、`sliceHead()`、`sliceTail()` 各自做什么?（`truncateMiddle` 已从 `truncate.ts` 移除）
- bash tool 的 `fullOutputPath` 与 `fullOutputError` 是何时生成的, 如何与 `details.truncation`、`structuredContent` 配合?
- grep/read/find/ls 的 `details.truncation` 与 bash 的临时文件有什么不同?
- `OutputAccumulator` 怎样在 streaming 输出里避免无界内存增长并支持 1 MiB `readFullOutput()`?
- `takeOverStdout()` 解决什么问题, 与工具输出截断是什么关系?
- `!` 命令的 `bashExecutionToText()` 怎样通过 `bashTruncationNote()` 呈现落盘路径或失败原因?

## 职责边界

`packages/coding-agent/src/core/tools/truncate.ts` 是纯截断策略层: 默认限制为 2000 行与 50KB, grep 单行限制为 500 字符; 提供 `TruncationResult`、`truncateHead()`、`truncateTail()`、`truncateLine()`、`sliceHead()` 与 `sliceTail()` [E: packages/coding-agent/src/core/tools/truncate.ts:11] [E: packages/coding-agent/src/core/tools/truncate.ts:12] [E: packages/coding-agent/src/core/tools/truncate.ts:13] [E: packages/coding-agent/src/core/tools/truncate.ts:15] [E: packages/coding-agent/src/core/tools/truncate.ts:82] [E: packages/coding-agent/src/core/tools/truncate.ts:172] [E: packages/coding-agent/src/core/tools/truncate.ts:277] [E: packages/coding-agent/src/core/tools/truncate.ts:288] [E: packages/coding-agent/src/core/tools/truncate.ts:297]。此前存在的 `truncateMiddle` 在 `cd9c7cd4bc` 的 `packages/coding-agent/src/` 中已不存在。

`packages/coding-agent/src/core/tools/output-accumulator.ts` 是 streaming shell tool 的状态层: 用 streaming `TextDecoder` 维护有界 decoded tail, 超过阈值时创建 `OutputFileStream`, 通过 `OutputSnapshot.fullOutputFile` 暴露 `{ kind: "saved", path } | { kind: "failed", error }`, 并提供 `closeTempFile()` 与 `readFullOutput(maxBytes)` [E: packages/coding-agent/src/core/tools/output-accumulator.ts:11] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:15] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:40] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:116] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:127]。

`packages/coding-agent/src/core/output-guard.ts` 不裁剪工具内容: 它在非交互或 RPC 模式下把 `process.stdout.write` 改道到 stderr, 并提供 `writeRawStdout()` / `flushRawStdout()` 保护协议通道 [E: packages/coding-agent/src/core/output-guard.ts:45] [E: packages/coding-agent/src/core/output-guard.ts:54] [E: packages/coding-agent/src/core/output-guard.ts:85] [E: packages/coding-agent/src/core/output-guard.ts:105]。

## 关键文件

- `packages/coding-agent/src/core/tools/truncate.ts`: 截断常量、`TruncationResult`、`truncateHead()`、`truncateTail()`、`truncateLine()`、`sliceHead()`、`sliceTail()` [E: packages/coding-agent/src/core/tools/truncate.ts:11] [E: packages/coding-agent/src/core/tools/truncate.ts:82] [E: packages/coding-agent/src/core/tools/truncate.ts:172] [E: packages/coding-agent/src/core/tools/truncate.ts:277] [E: packages/coding-agent/src/core/tools/truncate.ts:288] [E: packages/coding-agent/src/core/tools/truncate.ts:297]。
- `packages/coding-agent/src/core/tools/output-accumulator.ts`: `OutputAccumulatorOptions`、`OutputSnapshot`、`FullOutput`、`OutputAccumulator` [E: packages/coding-agent/src/core/tools/output-accumulator.ts:5] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:11] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:18] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:35]。
- `packages/coding-agent/src/utils/output-files.ts`: `OUTPUT_FILE_MODE`、`writeOutputFile()`、`OutputFileResult`、`OutputFileStream`、`createOutputFileStream()` [E: packages/coding-agent/src/utils/output-files.ts:15] [E: packages/coding-agent/src/utils/output-files.ts:23] [E: packages/coding-agent/src/utils/output-files.ts:31] [E: packages/coding-agent/src/utils/output-files.ts:38] [E: packages/coding-agent/src/utils/output-files.ts:47]。
- `packages/coding-agent/src/core/output-guard.ts`: stdout takeover 与 raw stdout 队列 [E: packages/coding-agent/src/core/output-guard.ts:45] [E: packages/coding-agent/src/core/output-guard.ts:85] [E: packages/coding-agent/src/core/output-guard.ts:105]。
- `packages/coding-agent/src/core/tools/bash.ts`: 将 `OutputSnapshot` 映射为 `details.truncation` / `details.fullOutputPath` / `details.fullOutputError` 及 `structuredContent` [E: packages/coding-agent/src/core/tools/bash.ts:70] [E: packages/coding-agent/src/core/tools/bash.ts:391] [E: packages/coding-agent/src/core/tools/bash.ts:450] [E: packages/coding-agent/src/core/tools/bash.ts:481]。
- `packages/coding-agent/src/core/tools/grep.ts`: 流式丢弃超出字节上限的行, 同时用 `truncateLine()` 和 `truncateHead()` 维护准确总数 [E: packages/coding-agent/src/core/tools/grep.ts:264] [E: packages/coding-agent/src/core/tools/grep.ts:271] [E: packages/coding-agent/src/core/tools/grep.ts:332]。

## 数据模型与函数

`TruncationResult` 记录 `truncatedBy`（`"lines" | "bytes" | null`）、`totalLines`、`totalBytes`、`outputLines`、`outputBytes`、`lastLinePartial` 与 `firstLineExceedsLimit` [E: packages/coding-agent/src/core/tools/truncate.ts:15] [E: packages/coding-agent/src/core/tools/truncate.ts:21] [E: packages/coding-agent/src/core/tools/truncate.ts:31] [E: packages/coding-agent/src/core/tools/truncate.ts:33]。

`truncateHead(content, options)` 保留开头完整行; 首行单独超 byte limit 时返回空 content 且 `firstLineExceedsLimit: true` [E: packages/coding-agent/src/core/tools/truncate.ts:82] [E: packages/coding-agent/src/core/tools/truncate.ts:108] [E: packages/coding-agent/src/core/tools/truncate.ts:109]。`truncateTail(content, options)` 倒序收集末尾行; 若最后一条非空行本身超 byte limit（即使其后只有空行）, 从该行末尾截出可容纳片段并置 `lastLinePartial: true` [E: packages/coding-agent/src/core/tools/truncate.ts:172] [E: packages/coding-agent/src/core/tools/truncate.ts:203] [E: packages/coding-agent/src/core/tools/truncate.ts:212] [E: packages/coding-agent/src/core/tools/truncate.ts:216] [E: packages/coding-agent/src/core/tools/truncate.ts:220]。

`truncateLine(line, maxChars = GREP_MAX_LINE_LENGTH)` 按 UTF-16 code units 裁剪并借助 `sliceHead()` 避免劈开 surrogate pair, 超限时追加 `"... [truncated]"` [E: packages/coding-agent/src/core/tools/truncate.ts:277] [E: packages/coding-agent/src/core/tools/truncate.ts:281] [E: packages/coding-agent/src/core/tools/truncate.ts:284] [E: packages/coding-agent/src/core/tools/truncate.ts:288] [E: packages/coding-agent/src/core/tools/truncate.ts:297]。

`OutputAccumulator.snapshot({ persistIfTruncated })` 对 `getRetainedText()` 调 `truncateTail()`, 用全量 decoded counters 校正 `totalLines` / `totalBytes` / `truncated` / `truncatedBy`, 并在需要时调用 `ensureTempFile()`, 返回 `{ content, truncation, fullOutputFile }` [E: packages/coding-agent/src/core/tools/output-accumulator.ts:89] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:90] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:108] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:112] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:217]。`readFullOutput(maxBytes)` 在无临时文件时直接解码 `rawChunks`, 在 `failed` 时退回 `readRetainedOutput(maxBytes)`, 在 `saved` 且超过 `maxBytes` 时取首尾各约一半并插入 `[... N bytes omitted ...]` [E: packages/coding-agent/src/core/tools/output-accumulator.ts:127] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:132] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:141] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:154] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:223]。

工具 details 分层: `bash` / `powershell` 的 details 含 `truncation`、`fullOutputPath`、`fullOutputError`; `grep` / `read` / `find` / `ls` 只有 `truncation` 与各自的 limit/image 标志, 无临时文件字段 [E: packages/coding-agent/src/core/tools/bash.ts:71] [E: packages/coding-agent/src/core/tools/bash.ts:72] [E: packages/coding-agent/src/core/tools/bash.ts:74] [E: packages/coding-agent/src/core/tools/grep.ts:48] [E: packages/coding-agent/src/core/tools/read.ts:41] [E: packages/coding-agent/src/core/tools/find.ts:45] [E: packages/coding-agent/src/core/tools/ls.ts:25]。

## 控制流

1. `truncateHead()` 与 `truncateTail()` 先用 `splitLinesForCounting()` 统计行数（不把末尾 `\n` 算成额外空行）, 未超限则原样返回 [E: packages/coding-agent/src/core/tools/truncate.ts:47] [E: packages/coding-agent/src/core/tools/truncate.ts:52] [E: packages/coding-agent/src/core/tools/truncate.ts:91] [E: packages/coding-agent/src/core/tools/truncate.ts:181]。
2. `OutputAccumulator.append()` 累加 `totalRawBytes`, streaming decode chunk 后调用 `appendDecodedText()`, 在已有 `tempFile` 或 `shouldUseTempFile()` 为真时写入 raw chunks, 否则暂存 `rawChunks` [E: packages/coding-agent/src/core/tools/output-accumulator.ts:63] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:68] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:71] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:247]。
3. `trimTail()` 在 `tailBytes > maxRollingBytes * 2` 时触发, 保留末尾 `maxRollingBytes` 并前移到合法 UTF-8 边界 [E: packages/coding-agent/src/core/tools/output-accumulator.ts:173] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:195] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:202]。
4. `bash` 的 `finishOutput()` 在关停写入后 `await output.closeTempFile()`, 再取最终 snapshot 构造 `details` 与模型可见 footer; 之后调用 `output.readFullOutput(STRUCTURED_OUTPUT_MAX_BYTES)` 填充 `structuredContent` [E: packages/coding-agent/src/core/tools/bash.ts:377] [E: packages/coding-agent/src/core/tools/bash.ts:383] [E: packages/coding-agent/src/core/tools/bash.ts:391] [E: packages/coding-agent/src/core/tools/bash.ts:450]。
5. `read` 对常规范围流式读取时只在内存保留 `truncateHead()` 可展示的行（及越界判断用的一行）, 然后补写准确 `totalLines` / `totalBytes` [E: packages/coding-agent/src/core/tools/read.ts:145] [E: packages/coding-agent/src/core/tools/read.ts:181] [E: packages/coding-agent/src/core/tools/read.ts:223]。
6. `grep`、`find`、`ls` 都调用 `truncateHead(rawOutput, { maxLines: Number.MAX_SAFE_INTEGER })` 仅施加字节上限; `grep` 与 `find` 在收集阶段就停止保留超出 byte cap 的后续行, 但持续累计总数 [E: packages/coding-agent/src/core/tools/grep.ts:271] [E: packages/coding-agent/src/core/tools/grep.ts:332] [E: packages/coding-agent/src/core/tools/find.ts:166] [E: packages/coding-agent/src/core/tools/find.ts:305] [E: packages/coding-agent/src/core/tools/ls.ts:154]。
7. `takeOverStdout()` 在 `main.ts` 非交互路径与 `rpc-mode.ts` 入口启用, RPC 响应经 `writeRawStdout()` 写入真实 stdout [E: packages/coding-agent/src/main.ts:712] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:56] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:62]。

## 设计动机与权衡

head 与 tail 按工具语义分离: `read` / `grep` / `find` / `ls` 保留开头, `bash` / `powershell` 保留末尾错误和结论 [E: packages/coding-agent/src/core/tools/read.ts:224] [E: packages/coding-agent/src/core/tools/grep.ts:332] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:90]。

`OutputFileStream` 将所有 open/write/close 错误吞为状态机结果而非 unhandled stream error, 防止磁盘满/配额超限/只读 tmpdir 弄崩宿主进程, 并在已打开后出错时删掉残缺文件（`wx` 打开失败则绝不动他人文件） [E: packages/coding-agent/src/utils/output-files.ts:38] [E: packages/coding-agent/src/utils/output-files.ts:56] [E: packages/coding-agent/src/utils/output-files.ts:60] [E: packages/coding-agent/src/utils/output-files.ts:64]。

## Gotcha

- `truncateLine()` 限制的是 UTF-16 length 而不是 UTF-8 bytes 或显示宽度; 多字节字节预算由 `truncateHead()` / `truncateTail()` 处理 [E: packages/coding-agent/src/core/tools/truncate.ts:277] [E: packages/coding-agent/src/core/tools/truncate.ts:281] [E: packages/coding-agent/src/core/tools/truncate.ts:288]。
- `OutputAccumulator` 落盘 raw `Buffer`, 而 `bash-executor.ts` 落盘已 strip ANSI / sanitize / 去 `\r` 的文本; 两者虽同走 `output-files.ts`（`0o600`, `wx`）, 内容字节不同 [E: packages/coding-agent/src/core/tools/output-accumulator.ts:71] [E: packages/coding-agent/src/core/bash-executor.ts:81] [E: packages/coding-agent/src/core/bash-executor.ts:91] [E: packages/coding-agent/src/utils/output-files.ts:49]。
- `OutputAccumulator.closeTempFile()` 等待的是 stream `close` 事件而非 `finish`, 因为延迟的 `ENOSPC` / `EDQUOT`（NFS/FUSE/quota）可能在 `finish` 之后、`close` 之前才到达 [E: packages/coding-agent/src/utils/output-files.ts:64] [E: packages/coding-agent/src/utils/output-files.ts:73]。
- `bash` renderer 在 final 渲染时用 `footerMarker = fullOutputPath ?? fullOutputError` 剥去正文中重复的 footer, 再在 warning 行统一呈现 [E: packages/coding-agent/src/core/tools/renderers/bash.ts:44] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:45] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:78] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:80]。

## 共享输出文件

截断全文、二进制 MCP resource、codemode 图片都经 `packages/coding-agent/src/utils/output-files.ts` 落到 OS temp 目录, `OUTPUT_FILE_MODE = 0o600`, 使用 `flag: "wx"` / `flags: "wx"` 防符号链接攻击, 文件名 `<prefix>-<16hex><extension>` [E: packages/coding-agent/src/utils/output-files.ts:15] [E: packages/coding-agent/src/utils/output-files.ts:19] [E: packages/coding-agent/src/utils/output-files.ts:26] [E: packages/coding-agent/src/utils/output-files.ts:49]。

| 调用点 | helper | 写入什么 |
|---|---|---|
| `OutputAccumulator.ensureTempFile()` | `createOutputFileStream(prefix, ".log")` | streaming 工具的 raw chunks; 默认 prefix `"pi-output"`, bash 传入 `"pi-bash"`, powershell 传入 `"pi-powershell"` [E: packages/coding-agent/src/core/tools/output-accumulator.ts:60] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:257] [E: packages/coding-agent/src/core/tools/bash.ts:494] [E: packages/coding-agent/src/core/tools/powershell.ts:71] |
| `executeBashWithOperations()` | `createOutputFileStream("pi-bash", ".log")` | 已 strip ANSI、sanitize、去 `\r` 的文本 chunk [E: packages/coding-agent/src/core/bash-executor.ts:69] [E: packages/coding-agent/src/core/bash-executor.ts:81] |
| codemode `spillOutput()` | `writeOutputFile("pi-codemode", ".txt", text)` | 脚本超预算的全文 [E: packages/coding-agent/src/extensions/codemode/execute.ts:437] |
| codemode `saveImages()` | `writeOutputFile("pi-codemode", extension, bytes)` | `image()` 的字节 [E: packages/coding-agent/src/extensions/codemode/execute.ts:466] |
| MCP `saveToTempFile()` | `writeOutputFile("pi-mcp", extension, data)` | 模型侧超长文本与二进制 resource [E: packages/coding-agent/src/extensions/mcp/tools.ts:64] |

## 跨包边界

[surface.tools.bash](../../surface/tools/bash.md) 详写 `bash` 的执行后端、`structuredContent` 与超时; [surface.tools.grep](../../surface/tools/grep.md) 详写 `rg` 参数与 match limit; [ref.tools-catalog](../../reference/tools-catalog.md) 汇总内置工具导出。

`AgentSession.recordBashResult()` 将 `fullOutputPath` 与可选 `fullOutputError` 写入 `BashExecutionMessage`; `bashExecutionToText()` 在 `truncated` 时调用 `bashTruncationNote()` 把路径或失败原因放进 LLM context [E: packages/coding-agent/src/core/agent-session.ts:4170] [E: packages/coding-agent/src/core/agent-session.ts:4171] [E: packages/coding-agent/src/core/messages.ts:36] [E: packages/coding-agent/src/core/messages.ts:38] [E: packages/coding-agent/src/core/messages.ts:84] [E: packages/coding-agent/src/core/messages.ts:96] [E: packages/coding-agent/src/core/messages.ts:103]。

## Sources

- packages/coding-agent/src/core/tools/output-accumulator.ts
- packages/coding-agent/src/utils/output-files.ts
- packages/coding-agent/src/core/tools/truncate.ts
- packages/coding-agent/src/core/output-guard.ts
- packages/coding-agent/src/core/tools/bash.ts
- packages/coding-agent/src/core/tools/renderers/bash.ts
- packages/coding-agent/src/core/tools/grep.ts
- packages/coding-agent/src/core/tools/read.ts
- packages/coding-agent/src/core/tools/find.ts
- packages/coding-agent/src/core/tools/ls.ts
- packages/coding-agent/src/core/bash-executor.ts
- packages/coding-agent/src/extensions/codemode/execute.ts
- packages/coding-agent/src/extensions/mcp/tools.ts
- packages/coding-agent/src/core/messages.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/main.ts
- packages/coding-agent/src/modes/rpc/rpc-mode.ts
- packages/coding-agent/test/tools.test.ts

## 相关

- [surface.tools.bash](../../surface/tools/bash.md): bash tool 的 schema、execution backend、streaming updates、timeout 和 renderer。
- [surface.tools.grep](../../surface/tools/grep.md): grep tool 的 rg 调用、match/context formatting、match limit 和 line truncation 告警。
- [ref.tools-catalog](../../reference/tools-catalog.md): 内置工具全集、注册与 public tool helper exports。
- [subsys.coding-agent.bash-executor](bash-executor.md): direct bash helper 的 `createOutputFileStream("pi-bash", ".log")` 调用点。
- [subsys.coding-agent.codemode](codemode.md): `spillOutput()` / `saveImages()` 的 `writeOutputFile("pi-codemode", ...)` 调用点。
- [subsys.coding-agent.mcp](mcp.md): `saveToTempFile()` 的 `writeOutputFile("pi-mcp", ...)` 调用点。
