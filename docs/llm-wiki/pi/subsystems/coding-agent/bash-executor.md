---
id: subsys.coding-agent.bash-executor
title: bash 执行(流式/取消)
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/bash-executor.ts
  - packages/coding-agent/src/utils/output-files.ts
  - packages/coding-agent/src/core/exec.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/modes/rpc/rpc-mode.ts
symbols:
  - executeBashWithOperations
  - execCommand
  - BashResult
  - AgentSession.executeBash
related:
  - surface.tools.bash
  - subsys.coding-agent.output-truncation
  - subsys.durable.runtime
  - ref.coding-agent.json-events
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `bash-executor` 是 pi-coding-agent 的命令执行子系统: `executeBashWithOperations()` 负责 bash 风格命令的流式输出、取消、ANSI 跨块剥离与 tail 截断, `execCommand()` 负责扩展/custom tool runtime 里的 argv 进程执行。

## 能回答的问题

- `executeBashWithOperations()` 返回的 `BashResult` 有哪些字段, 哪些字段表示取消、截断与落盘失败?
- bash 执行如何把 stdout/stderr chunk 流式传给 UI 或 RPC 调用方并避免跨块损坏 ANSI 转义序列?
- 大输出什么时候写入 `pi-bash-*.log`, 写入失败时 `fullOutputError` 如何上报?
- `AbortSignal` 取消和 `execCommand()` timeout / `maxBuffer` 分别在哪里处理?
- 这个子系统有没有自己分配 PTY, 与模型可见的 `bash` tool 是什么关系?
- `execCommand()` 和 `executeBashWithOperations()` 的职责为什么不合并?

## 职责边界

`packages/coding-agent/src/core/bash-executor.ts` 只定义 direct bash helper: 它接受命令、cwd、可插拔 `BashOperations` 和可选 `onChunk`/`AbortSignal`, 返回 `Promise<BashResult>` [E: packages/coding-agent/src/core/bash-executor.ts:49] [E: packages/coding-agent/src/core/bash-executor.ts:50] [E: packages/coding-agent/src/core/bash-executor.ts:52] [E: packages/coding-agent/src/core/bash-executor.ts:53] [E: packages/coding-agent/src/core/bash-executor.ts:54]。

`packages/coding-agent/src/core/exec.ts` 是更小的 argv 进程执行 helper: `execCommand(command, args, cwd, options)` 以 `spawn(command, args, { cwd, shell: false, stdio: ["ignore", "pipe", "pipe"] })` 运行非 shell 进程, 保留分离的 stdout/stderr, 支持 `timeout`、`signal` 与 `maxBuffer`, 适合扩展运行时而非模型 `bash` tool [E: packages/coding-agent/src/core/exec.ts:49] [E: packages/coding-agent/src/core/exec.ts:60] [E: packages/coding-agent/src/core/exec.ts:62] [E: packages/coding-agent/src/core/exec.ts:63]。

模型可见 `bash` tool 的 schema、renderer 与 `structuredContent` 归属 [surface.tools.bash](../../surface/tools/bash.md); 本节点只记录 direct execution helper 与 `execCommand()`。

## 关键文件

- `packages/coding-agent/src/core/bash-executor.ts`: `BashExecutorOptions`、`BashResult` 和 `executeBashWithOperations()` [E: packages/coding-agent/src/core/bash-executor.ts:19] [E: packages/coding-agent/src/core/bash-executor.ts:26] [E: packages/coding-agent/src/core/bash-executor.ts:49]。
- `packages/coding-agent/src/core/exec.ts`: `ExecOptions`、`ExecResult` 和 `execCommand()` [E: packages/coding-agent/src/core/exec.ts:17] [E: packages/coding-agent/src/core/exec.ts:34] [E: packages/coding-agent/src/core/exec.ts:49]。
- `packages/coding-agent/src/core/agent-session.ts`: `AgentSession.executeBash()` 注入 prefix/shellPath, 将每个 chunk 发出为 `bash_execution_update`, 并调用 `recordBashResult()` 写入 `BashExecutionMessage`（透传可选 `fullOutputError`） [E: packages/coding-agent/src/core/agent-session.ts:4124] [E: packages/coding-agent/src/core/agent-session.ts:4138] [E: packages/coding-agent/src/core/agent-session.ts:4145] [E: packages/coding-agent/src/core/agent-session.ts:4151] [E: packages/coding-agent/src/core/agent-session.ts:4162] [E: packages/coding-agent/src/core/agent-session.ts:4171]。
- `packages/coding-agent/src/modes/rpc/rpc-mode.ts`: RPC `"bash"` 先 `emitUserBash`; 若 handler 返回 result 则直接记录, 否则调用 `session.executeBash(..., { operations: eventResult?.operations })` [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:580] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:594]。
- `packages/coding-agent/src/core/extensions/loader.ts`: extension runtime 的 `exec()` 包装 `execCommand()` [E: packages/coding-agent/src/core/extensions/loader.ts:442]。

## 数据模型

`BashExecutorOptions` 有两个可选字段: `onChunk?: (chunk: string) => void`（接收已 sanitize 的流式文本）和 `signal?: AbortSignal` [E: packages/coding-agent/src/core/bash-executor.ts:19] [E: packages/coding-agent/src/core/bash-executor.ts:21] [E: packages/coding-agent/src/core/bash-executor.ts:23]。

`BashResult` 包含 `output`、`exitCode`（killed/cancelled 时为 `undefined`）、`cancelled`、`truncated`、可选 `fullOutputPath`（落盘成功时）和可选 `fullOutputError`（输出被截断且临时文件无法保存时的错误原因） [E: packages/coding-agent/src/core/bash-executor.ts:26] [E: packages/coding-agent/src/core/bash-executor.ts:28] [E: packages/coding-agent/src/core/bash-executor.ts:30] [E: packages/coding-agent/src/core/bash-executor.ts:32] [E: packages/coding-agent/src/core/bash-executor.ts:34] [E: packages/coding-agent/src/core/bash-executor.ts:36] [E: packages/coding-agent/src/core/bash-executor.ts:38]。

`ExecOptions` 支持 `signal`、毫秒级 `timeout`、可选 `cwd` 与 `maxBuffer`（默认 256 MiB, 受 `bufferConstants.MAX_STRING_LENGTH` 上限约束） [E: packages/coding-agent/src/core/exec.ts:17] [E: packages/coding-agent/src/core/exec.ts:19] [E: packages/coding-agent/src/core/exec.ts:21] [E: packages/coding-agent/src/core/exec.ts:23] [E: packages/coding-agent/src/core/exec.ts:28]。`ExecResult` 保留分离的 `stdout`、`stderr`、`code`（信号终止时为 `128 + signal`, 例如 SIGTERM 为 143）、`killed` 和 `truncated`（超过 `maxBuffer` 时为真且 `code` 必非零） [E: packages/coding-agent/src/core/exec.ts:34] [E: packages/coding-agent/src/core/exec.ts:35] [E: packages/coding-agent/src/core/exec.ts:36] [E: packages/coding-agent/src/core/exec.ts:38] [E: packages/coding-agent/src/core/exec.ts:40] [E: packages/coding-agent/src/core/exec.ts:42] [E: packages/coding-agent/src/core/exec.ts:153] [E: packages/coding-agent/src/core/exec.ts:158]。

## 控制流

1. `executeBashWithOperations()` 初始化滚动 `outputChunks`、`discardedOutput` 标志、`acceptingOutput = true`, 内存保留上限为 `DEFAULT_MAX_BYTES * 2` [E: packages/coding-agent/src/core/bash-executor.ts:55] [E: packages/coding-agent/src/core/bash-executor.ts:57] [E: packages/coding-agent/src/core/bash-executor.ts:58] [E: packages/coding-agent/src/core/bash-executor.ts:63]。
2. `ensureTempFile()` 调用 `createOutputFileStream("pi-bash", ".log")` 创建 `<tmpdir>/pi-bash-<16hex>.log`（mode `0o600`, `flags: "wx"`）, 并将已有内存 chunks 写入该 `OutputFileStream` [E: packages/coding-agent/src/core/bash-executor.ts:65] [E: packages/coding-agent/src/core/bash-executor.ts:69] [E: packages/coding-agent/src/utils/output-files.ts:15] [E: packages/coding-agent/src/utils/output-files.ts:19] [E: packages/coding-agent/src/utils/output-files.ts:49]。
3. `onData()` 忽略 `acceptingOutput === false` 之后的迟到数据; 先累加 `totalBytes`, 使用 `TextDecoder` streaming decode + `splitIncompleteAnsiSuffix()` 缓存跨 chunk 未完结的 ANSI 转义后缀, 再交给 `appendText()` [E: packages/coding-agent/src/core/bash-executor.ts:75] [E: packages/coding-agent/src/core/bash-executor.ts:77] [E: packages/coding-agent/src/core/bash-executor.ts:108] [E: packages/coding-agent/src/core/bash-executor.ts:109] [E: packages/coding-agent/src/core/bash-executor.ts:112] [E: packages/coding-agent/src/core/bash-executor.ts:113]。
4. `appendText()` 执行 `sanitizeBinaryOutput(stripAnsi(rawText)).replace(/\r/g, "")`, 在 `totalBytes > DEFAULT_MAX_BYTES` 时调用 `ensureTempFile()`, 写入 `tempFile`, 维护滚动内存 buffer（淘汰旧块时置 `discardedOutput = true`）, 并触发 `options.onChunk(text)` [E: packages/coding-agent/src/core/bash-executor.ts:79] [E: packages/coding-agent/src/core/bash-executor.ts:81] [E: packages/coding-agent/src/core/bash-executor.ts:87] [E: packages/coding-agent/src/core/bash-executor.ts:91] [E: packages/coding-agent/src/core/bash-executor.ts:96] [E: packages/coding-agent/src/core/bash-executor.ts:99] [E: packages/coding-agent/src/core/bash-executor.ts:104]。
5. `operations.exec()` 仅接收 `{ onData, signal }`, 不注入 timeout [E: packages/coding-agent/src/core/bash-executor.ts:126]。若抛错且 `signal.aborted` 为假, 关闭 `tempFile` 并原样重抛; 若已 abort, 仍继续收尾返回已有输出和 `cancelled: true` [E: packages/coding-agent/src/core/bash-executor.ts:129] [E: packages/coding-agent/src/core/bash-executor.ts:130] [E: packages/coding-agent/src/core/bash-executor.ts:131] [E: packages/coding-agent/src/core/bash-executor.ts:132]。
6. 命令结束后立刻冻结 `acceptingOutput = false` 与 `cancelled`, 调用 `flushOutput()` 刷出残留 decoder / ANSI 缓冲, 执行 `truncateTail(fullOutput)`, 若截断则调用 `ensureTempFile()`, 等待 `const saved = await tempFile?.close()` [E: packages/coding-agent/src/core/bash-executor.ts:137] [E: packages/coding-agent/src/core/bash-executor.ts:138] [E: packages/coding-agent/src/core/bash-executor.ts:140] [E: packages/coding-agent/src/core/bash-executor.ts:142] [E: packages/coding-agent/src/core/bash-executor.ts:143] [E: packages/coding-agent/src/core/bash-executor.ts:147]。
7. `truncated = discardedOutput || truncationResult.truncated`; 仅当 `saved?.kind === "saved"` 时设置 `fullOutputPath`, 仅当 `truncated && saved?.kind === "failed"` 时设置 `fullOutputError`（防止仅因 ANSI/CR 未剥离前 raw bytes 触发建文件却最终未截断而误报缺失） [E: packages/coding-agent/src/core/bash-executor.ts:148] [E: packages/coding-agent/src/core/bash-executor.ts:155] [E: packages/coding-agent/src/core/bash-executor.ts:158]。
8. `AgentSession.executeBash()` 将 `onChunk` 转发给调用方并 emit `{ type: "bash_execution_update", id: options?.id, delta }`, 再通过 `recordBashResult()` 将 `fullOutputPath` 与可选 `fullOutputError` 持久化进 `BashExecutionMessage` [E: packages/coding-agent/src/core/agent-session.ts:4145] [E: packages/coding-agent/src/core/agent-session.ts:4170] [E: packages/coding-agent/src/core/agent-session.ts:4171]。
9. `execCommand()` 使用 `spawn(..., { shell: false, stdio: ["ignore", "pipe", "pipe"] })`, 用 `StringDecoder("utf8")` 跨 chunk 解码（`#11312`）, 经 `takeWithinCap()` 强制 `maxBuffer`（溢出时销毁 stdout/stderr 并 `killProcess()`）, 在 abort 或 timeout 时先发 `SIGTERM` 并在 5s 后按 `proc.exitCode === null && proc.signalCode === null` 补发 `SIGKILL` [E: packages/coding-agent/src/core/exec.ts:60] [E: packages/coding-agent/src/core/exec.ts:70] [E: packages/coding-agent/src/core/exec.ts:78] [E: packages/coding-agent/src/core/exec.ts:81] [E: packages/coding-agent/src/core/exec.ts:84] [E: packages/coding-agent/src/core/exec.ts:85] [E: packages/coding-agent/src/core/exec.ts:105] [E: packages/coding-agent/src/core/exec.ts:112] [E: packages/coding-agent/src/core/exec.ts:115]。
10. `waitForChildProcess(proc)` 完成后清理定时器与 listener; 未截断时 flush `StringDecoder`; 信号终止按 `128 + signal` 折算退出码（`#12088`）, 且截断时绝不返回 `code: 0` [E: packages/coding-agent/src/core/exec.ts:132] [E: packages/coding-agent/src/core/exec.ts:146] [E: packages/coding-agent/src/core/exec.ts:153] [E: packages/coding-agent/src/core/exec.ts:158]。

## 设计动机与权衡

`executeBashWithOperations()` 接收 `BashOperations` 而不是直接 `spawn()`, 让 interactive/RPC 与模型 `bash` tool 复用同一后端契约 [E: packages/coding-agent/src/core/bash-executor.ts:52] [E: packages/coding-agent/src/core/bash-executor.ts:126]。双轨 rolling buffer + temp file 兼顾流式回显与大输出保真; `tools.test.ts` 与 `output-file-failures.test.ts` 分别覆盖 `seq 3000` 截断落盘与 temp 文件写入失败时返回 `fullOutputError` [E: packages/coding-agent/test/tools.test.ts:963] [E: packages/coding-agent/test/output-file-failures.test.ts:260] [E: packages/coding-agent/test/output-file-failures.test.ts:293]。

`execCommand()` 保持非 shell 的 argv 语义、独立 stdout/stderr 与显式 `maxBuffer`, 避免 bash tool 的 shell 语义和 tail 截断策略泄漏到所有扩展子进程 [E: packages/coding-agent/src/core/exec.ts:62] [E: packages/coding-agent/src/core/exec.ts:105] [I]。

本子系统不在 `bash-executor.ts` 或 `exec.ts` 分配 PTY, 只处理 pipe/Buffer 流 [E: packages/coding-agent/src/core/exec.ts:63] [E: packages/coding-agent/src/core/bash-executor.ts:108]。

## Gotcha

- `BashExecutorOptions` 没有 `timeout`, direct helper 只管 `AbortSignal` [E: packages/coding-agent/src/core/bash-executor.ts:19] [E: packages/coding-agent/src/core/bash-executor.ts:23]。
- `exitCode` 在取消分支为 `undefined`, 调用方不能视作成功码 `0` [E: packages/coding-agent/src/core/bash-executor.ts:30] [E: packages/coding-agent/src/core/bash-executor.ts:152]。
- `executeBashWithOperations()` 的临时文件保存的是 sanitized 文本（已剥离 ANSI、二进制垃圾与 `\r`）, 与模型 `bash` tool 里 `OutputAccumulator` 写的 raw bytes 不同 [E: packages/coding-agent/src/core/bash-executor.ts:81] [E: packages/coding-agent/src/core/bash-executor.ts:91] [E: packages/coding-agent/src/utils/output-files.ts:49]。
- `execCommand()` 检查 `proc.exitCode === null && proc.signalCode === null`（因为 `proc.killed` 仅代表信号已发出）决定是否补发 `SIGKILL` [E: packages/coding-agent/src/core/exec.ts:84]。
- Windows close/hang 回归测试确认 shell 退出后即便后代仍持有继承句柄, `executeBashWithOperations()` 与 `bash` tool 都会正常 resolve [E: packages/coding-agent/test/bash-close-hang-windows.test.ts:84] [E: packages/coding-agent/test/bash-close-hang-windows.test.ts:91] [E: packages/coding-agent/test/bash-close-hang-windows.test.ts:109]。

## 跨包边界

[surface.tools.bash](../../surface/tools/bash.md) 覆盖模型工具面（schema、timeout、renderer、`structuredContent`）; 本节点只覆盖 `executeBashWithOperations()` 与 `execCommand()` [E: packages/coding-agent/src/core/bash-executor.ts:49] [E: packages/coding-agent/src/core/exec.ts:49]。

[subsys.coding-agent.output-truncation](output-truncation.md) 权威覆盖 `DEFAULT_MAX_BYTES`、`truncateTail()`、`OutputAccumulator` 与 `output-files.ts` [E: packages/coding-agent/src/core/bash-executor.ts:58] [E: packages/coding-agent/src/core/bash-executor.ts:142]。

[subsys.durable.runtime](../durable/runtime.md) 属于 `pi-durable` 运行时边界, 与 `pi-coding-agent` extension loader 暴露的 `execCommand()` 不同层 [E: packages/coding-agent/src/core/extensions/loader.ts:442]。

## Sources

- packages/coding-agent/src/core/bash-executor.ts
- packages/coding-agent/src/utils/output-files.ts
- packages/coding-agent/src/core/exec.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/modes/rpc/rpc-mode.ts
- packages/coding-agent/src/core/extensions/loader.ts
- packages/coding-agent/test/tools.test.ts
- packages/coding-agent/test/output-file-failures.test.ts
- packages/coding-agent/test/bash-close-hang-windows.test.ts

## 相关

- [surface.tools.bash](../../surface/tools/bash.md): 模型可见 `bash` tool 的 schema、注册、renderer、local shell backend 与 tool-call 行为。
- [subsys.coding-agent.output-truncation](output-truncation.md): `DEFAULT_MAX_BYTES`、`truncateTail()`、tail preview 和完整输出临时文件策略。
- [subsys.durable.runtime](../durable/runtime.md): `pi-durable` 层的执行环境边界。
- [ref.coding-agent.json-events](../../reference/json-events.md): `bash_execution_update` 的 JSONL payload 与 RPC correlation 语义。
