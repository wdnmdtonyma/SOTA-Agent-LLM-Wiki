---
id: surface.tools.bash
title: bash 执行工具
kind: tool
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/bash.ts
  - packages/coding-agent/src/core/tools/renderers/bash.ts
  - packages/coding-agent/src/core/tools/powershell.ts
  - packages/coding-agent/src/core/bash-executor.ts
  - packages/coding-agent/src/utils/output-files.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/agent-session.ts
symbols:
  - createBashTool
  - createBashToolDefinition
  - createShellToolDefinition
  - createLocalShellOperations
  - ShellToolConfig
  - BashToolInput
  - BashToolOutput
  - BashOperations
  - BashToolOptions
  - BashSpawnContext
related:
  - spine.tool-call-anatomy
  - surface.tools.powershell
  - subsys.coding-agent.bash-executor
  - subsys.coding-agent.output-truncation
  - ref.tools-catalog
  - ref.coding-agent.env-vars
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `bash` 是 pi-coding-agent 暴露给模型的 shell command tool: 它在当前工作目录执行命令, 合并 stdout/stderr, 流式更新 UI, 把过长输出裁成 tail preview 并落盘到临时完整日志文件, 同时向 programmatic 调用方返回 `structuredContent`。

## 能回答的问题

- `bash` tool 的 wire name、工厂函数、输入 schema 与 `outputSchema` 是什么?
- `timeout` 的单位、计时起点（`spawn()` 返回后）、后台进程保活超时消息是什么?
- bash 输出如何截断, 什么时候写 `fullOutputPath` 或报告 `fullOutputError` / `full_output_error`?
- Windows Git Bash / `bash.exe` 的 `commandTransport: "env"` 与 `SHELL_COMMAND_ENV_VAR` 如何工作?
- `executionMode` 是 sequential 还是 parallel, 这个结论来自哪里?
- `bash` 怎样从 `createAllToolDefinitions()` 装配进 `AgentSession._buildRuntime()`?
- 模型工具 `bash` 与 `AgentSession.executeBash()` 这条直接执行路径有什么区别?
- 子进程何时收到 `PI_SESSION_*` / `PI_MODEL` / `PI_PROVIDER` / `PI_REASONING_LEVEL`?

## 1 Identity

模型看到的 tool name 是 `bash`, UI label 也是 `bash`。这两个字段写在 `bashToolConfig: ShellToolConfig` 上, `createBashToolDefinition()` 调用 `createShellToolDefinition(cwd, bashToolConfig, options)` [E: packages/coding-agent/src/core/tools/bash.ts:487] [E: packages/coding-agent/src/core/tools/bash.ts:488] [E: packages/coding-agent/src/core/tools/bash.ts:489] [E: packages/coding-agent/src/core/tools/bash.ts:497] [E: packages/coding-agent/src/core/tools/bash.ts:501]。`createShellToolDefinition()` 按 `config.name` / `config.label` 填充 `ToolDefinition` [E: packages/coding-agent/src/core/tools/bash.ts:292] [E: packages/coding-agent/src/core/tools/bash.ts:302] [E: packages/coding-agent/src/core/tools/bash.ts:303]。`createBashTool(cwd, options)` 把该 `ToolDefinition` 交给 `wrapToolDefinition()`, 再用 `Object.assign` 挂上 `promptSnippet` / `promptGuidelines`, 返回 `TypeBoxAgentTool<typeof bashSchema>` [E: packages/coding-agent/src/core/tools/bash.ts:504] [E: packages/coding-agent/src/core/tools/bash.ts:506] [E: packages/coding-agent/src/core/tools/bash.ts:507]。`BashToolInput` 是 `bashSchema` 的 TypeBox static type [E: packages/coding-agent/src/core/tools/bash.ts:41] [E: packages/coding-agent/src/core/tools/bash.ts:51]。

`createLocalBashOperations()` 是 `createLocalShellOperations("bash", cacheShellConfig(() => getShellConfig(options?.shellPath)))` 的薄包装, 在 Windows 上缓存找到的 shell, 仅当该文件消失时才重新查找 [E: packages/coding-agent/src/core/tools/bash.ts:220] [E: packages/coding-agent/src/core/tools/bash.ts:223] [E: packages/coding-agent/src/utils/shell.ts:204] [E: packages/coding-agent/src/utils/shell.ts:209]。`packages/coding-agent/src/core/tools/powershell.ts` 复用同一组工厂: `createPowerShellToolDefinition()` 调用 `createShellToolDefinition(cwd, powershellToolConfig, ...)`, 本地 backend 调用 `createLocalShellOperations("PowerShell", () => shellConfig)` [E: packages/coding-agent/src/core/tools/powershell.ts:55] [E: packages/coding-agent/src/core/tools/powershell.ts:78]。

`BashOperations` 是可插拔执行后端: `exec(command, cwd, options)` 接收 `onData`、`AbortSignal`、`timeout` 和可选 `env`, 返回 `{ exitCode: number | null }`（信号终止约定上报 `128 + signal`, `null` 视作失败） [E: packages/coding-agent/src/core/tools/bash.ts:81] [E: packages/coding-agent/src/core/tools/bash.ts:90]。`BashToolOptions.operations` 可覆盖默认本地后端 [E: packages/coding-agent/src/core/tools/bash.ts:265] [E: packages/coding-agent/src/core/tools/bash.ts:297]。

## 2 用途定位

`bash` 用于让模型在当前工作目录运行 shell command, 返回合并后的 stdout 和 stderr; tool description 说明输出按最后 `DEFAULT_MAX_LINES` 行或 `DEFAULT_MAX_BYTES / 1024` KB 截断, 截断时完整输出保存到临时文件 [E: packages/coding-agent/src/core/tools/bash.ts:304]。默认截断常量是 2000 行和 50KB, 两者先命中者生效 [E: packages/coding-agent/src/core/tools/truncate.ts:11] [E: packages/coding-agent/src/core/tools/truncate.ts:12]。

本节点只把 `bash` 作为模型工具详写; `AgentSession.executeBash()` 是会话层可直接调用的命令执行 API, 它复用 `executeBashWithOperations()` 并把结果记入 session, 不经过 `createBashToolDefinition().execute()` [E: packages/coding-agent/src/core/agent-session.ts:4124] [E: packages/coding-agent/src/core/agent-session.ts:4138] [E: packages/coding-agent/src/core/agent-session.ts:4151]。

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `command` | `string` | 是 | 无 | TypeBox `Type.String` | 要执行的 shell command; schema description 是 `Shell command to execute`（与 `powershell` 共用 `bashSchema`） [E: packages/coding-agent/src/core/tools/bash.ts:41] [E: packages/coding-agent/src/core/tools/bash.ts:42]。 |
| `timeout` | `number` | 否 | 无默认超时 | TypeBox `Type.Optional(Type.Number)`; local backend 要求 finite 且 `> 0`, 并限制在 `MAX_TIMEOUT_MS`（2,147,483,647 ms）内 | 单位是 seconds; `resolveTimeoutMs()` 把秒转成毫秒, 非法值抛 `Invalid timeout...`, 合法值在 `spawn()` 返回后按剩余时间 `timeoutMs - (performance.now() - startedAt)` 传给 `setTimeout()` [E: packages/coding-agent/src/core/tools/bash.ts:23] [E: packages/coding-agent/src/core/tools/bash.ts:28] [E: packages/coding-agent/src/core/tools/bash.ts:30] [E: packages/coding-agent/src/core/tools/bash.ts:35] [E: packages/coding-agent/src/core/tools/bash.ts:43] [E: packages/coding-agent/src/core/tools/bash.ts:147] [E: packages/coding-agent/src/core/tools/bash.ts:167] [E: packages/coding-agent/src/core/tools/bash.ts:175]。 |

`commandPrefix`、`operations`、`shellPath`、`exposeSessionEnvironment`、`spawnHook` 都属于 `BashToolOptions`, 不进入模型 schema; `execute()` 运行前把 `commandPrefix` 与 `command` 用换行拼接 [E: packages/coding-agent/src/core/tools/bash.ts:263] [E: packages/coding-agent/src/core/tools/bash.ts:267] [E: packages/coding-agent/src/core/tools/bash.ts:273] [E: packages/coding-agent/src/core/tools/bash.ts:317]。

### Session 环境注入

模型 `bash` tool 默认把当前 session/model metadata 暴露给子进程。`resolveSpawnContext()` 先从 `getShellEnv()` 副本中无条件删除 `PI_SESSION_ID`、`PI_SESSION_FILE`、`PI_PROVIDER`、`PI_MODEL`、`PI_REASONING_LEVEL`, 避免继承陈旧或伪造值 [E: packages/coding-agent/src/core/tools/bash.ts:242] [E: packages/coding-agent/src/core/tools/bash.ts:243] [E: packages/coding-agent/src/core/tools/bash.ts:244] [E: packages/coding-agent/src/core/tools/bash.ts:245] [E: packages/coding-agent/src/core/tools/bash.ts:246] [E: packages/coding-agent/src/core/tools/bash.ts:247]。仅当 `exposeSessionEnvironment && ctx` 时才重新写入 session id、可选 session file、当前 model provider/id 与非空 thinking level [E: packages/coding-agent/src/core/tools/bash.ts:248] [E: packages/coding-agent/src/core/tools/bash.ts:250] [E: packages/coding-agent/src/core/tools/bash.ts:257]。

`exposeSessionEnvironment` 默认 `true` [E: packages/coding-agent/src/core/tools/bash.ts:271] [E: packages/coding-agent/src/core/tools/bash.ts:299]; 关闭时这些变量保持删除状态, tool prompt 也不再附带检查 `PI_*` 的 guideline [E: packages/coding-agent/src/core/tools/bash.ts:306]。`spawnHook` 在清理/注入之后收到 `{ command, cwd, env }` [E: packages/coding-agent/src/core/tools/bash.ts:259] [E: packages/coding-agent/src/core/tools/bash.ts:260]。

反证边界: `AgentSession.executeBash()` 直接调用 `executeBashWithOperations()`, 不经过 `resolveSpawnContext()`, 因此 `!` / `!!` 与 direct RPC bash 命令不会收到这五个 `PI_*` 变量 [E: packages/coding-agent/src/core/agent-session.ts:4124] [E: packages/coding-agent/src/core/agent-session.ts:4138]。

## 4 输出 & 截断 & `structuredContent`

成功时 `execute()` 返回单个 text content block; 空输出显示 `(no output)` [E: packages/coding-agent/src/core/tools/bash.ts:387] [E: packages/coding-agent/src/core/tools/bash.ts:471]。非零 exit 返回 `isError: true` 的 tool result, content 追加 `Command exited with code N`, 并仍附带 `structuredContent`, 不 throw [E: packages/coding-agent/src/core/tools/bash.ts:463] [E: packages/coding-agent/src/core/tools/bash.ts:465] [E: packages/coding-agent/src/core/tools/bash.ts:467] [E: packages/coding-agent/src/core/tools/bash.ts:468]。`exitCode === null` 抛 `Command terminated without an exit code` [E: packages/coding-agent/src/core/tools/bash.ts:446] [E: packages/coding-agent/src/core/tools/bash.ts:447]。

abort 和 timeout 会在 catch 里先 `await finishOutput()`, 再分别抛 `Command aborted` 或 `Command timed out after N seconds` [E: packages/coding-agent/src/core/tools/bash.ts:426] [E: packages/coding-agent/src/core/tools/bash.ts:428] [E: packages/coding-agent/src/core/tools/bash.ts:429] [E: packages/coding-agent/src/core/tools/bash.ts:431] [E: packages/coding-agent/src/core/tools/bash.ts:433]。若捕获的是 `ShellTimeoutError` 且 `shellExit` 有值（shell 本身已在 deadline 前退出, 只是后台进程继续占着 stdout/stderr pipe）, 状态文本会追加退出码和运行时长（`#11613`）, 且 `startedAt` 取自 `spawn()` 刚返回时而不是 setup 完成后 [E: packages/coding-agent/src/core/tools/bash.ts:107] [E: packages/coding-agent/src/core/tools/bash.ts:147] [E: packages/coding-agent/src/core/tools/bash.ts:154] [E: packages/coding-agent/src/core/tools/bash.ts:197] [E: packages/coding-agent/src/core/tools/bash.ts:434] [E: packages/coding-agent/src/core/tools/bash.ts:437]。

`outputSchema` 是 `bashOutputSchema`, 类型为 `BashToolOutput`: 含 `output`、`truncated`、可选 `full_output_path`、可选 `full_output_error`、`exit_code`、`wall_time_seconds` [E: packages/coding-agent/src/core/tools/bash.ts:57] [E: packages/coding-agent/src/core/tools/bash.ts:60] [E: packages/coding-agent/src/core/tools/bash.ts:61] [E: packages/coding-agent/src/core/tools/bash.ts:64] [E: packages/coding-agent/src/core/tools/bash.ts:65] [E: packages/coding-agent/src/core/tools/bash.ts:68] [E: packages/coding-agent/src/core/tools/bash.ts:308]。`structuredContent.output` 通过 `output.readFullOutput(STRUCTURED_OUTPUT_MAX_BYTES)` 读取, 上限是 1 MiB（`1024 * 1024`） [E: packages/coding-agent/src/core/tools/bash.ts:25] [E: packages/coding-agent/src/core/tools/bash.ts:450]。当 `fullOutput.truncated` 为真时, 只有文件状态为 `saved` 才写 `full_output_path`, 状态为 `failed` 则写 `full_output_error` [E: packages/coding-agent/src/core/tools/bash.ts:454] [E: packages/coding-agent/src/core/tools/bash.ts:457]。

`BashToolDetails` 包含可选 `truncation`、`fullOutputPath` 和 `fullOutputError`（临时文件无法保存时的原因） [E: packages/coding-agent/src/core/tools/bash.ts:70] [E: packages/coding-agent/src/core/tools/bash.ts:71] [E: packages/coding-agent/src/core/tools/bash.ts:72] [E: packages/coding-agent/src/core/tools/bash.ts:74]。`outputFileDetails()` 把 `OutputSnapshot.fullOutputFile` 映射为二者之一 [E: packages/coding-agent/src/core/tools/bash.ts:481] [E: packages/coding-agent/src/core/tools/bash.ts:484]。模型可见文本在 `fullOutputFile.kind === "failed"` 时写 `Could not save the full output: <error>`, 成功时写 `Full output: <path>` [E: packages/coding-agent/src/core/tools/bash.ts:394] [E: packages/coding-agent/src/core/tools/bash.ts:396] [E: packages/coding-agent/src/core/tools/bash.ts:397]。

输出由 `OutputAccumulator({ tempFilePrefix: config.tempFilePrefix })` 收集; `bashToolConfig.tempFilePrefix` 是 `"pi-bash"` [E: packages/coding-agent/src/core/tools/bash.ts:325] [E: packages/coding-agent/src/core/tools/bash.ts:494]。`OutputAccumulator` 使用 streaming UTF-8 decoder, 维护 bounded tail, 在触发阈值时经 `createOutputFileStream(prefix, ".log")` 打开 temp file [E: packages/coding-agent/src/core/tools/output-accumulator.ts:40] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:249] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:257]。该 helper 把文件放在 OS temp 目录, mode `0o600`, `flags: "wx"`, 打开或写入失败不 throw, 而是在 `close()` 完成后把 `result` 置为 `{ kind: "failed", error }` 并删除半成品文件 [E: packages/coding-agent/src/utils/output-files.ts:15] [E: packages/coding-agent/src/utils/output-files.ts:19] [E: packages/coding-agent/src/utils/output-files.ts:47] [E: packages/coding-agent/src/utils/output-files.ts:49] [E: packages/coding-agent/src/utils/output-files.ts:56] [E: packages/coding-agent/src/utils/output-files.ts:60]。因此 `finishOutput()` 必须在 `snapshot()` 前 `await output.closeTempFile()` [E: packages/coding-agent/src/core/tools/bash.ts:383] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:116]。

`truncateTail()` 保留末尾输出, `formatOutput()` 按 `lastLinePartial`、`truncatedBy === "lines"` 或字节上限生成三种 footer [E: packages/coding-agent/src/core/tools/truncate.ts:172] [E: packages/coding-agent/src/core/tools/bash.ts:400] [E: packages/coding-agent/src/core/tools/bash.ts:403] [E: packages/coding-agent/src/core/tools/bash.ts:406]。测试覆盖了 4000 行输出保留最后 2000 行、footer 指向完整文件、以及写临时文件失败时设置 `details.fullOutputError` 与 `structured.full_output_error` [E: packages/coding-agent/test/tools.test.ts:836] [E: packages/coding-agent/test/tools.test.ts:847] [E: packages/coding-agent/test/tools.test.ts:851] [E: packages/coding-agent/test/output-file-failures.test.ts:199] [E: packages/coding-agent/test/output-file-failures.test.ts:203]。

流式 UI 更新受 `BASH_UPDATE_THROTTLE_MS`（100ms）节流; `scheduleOutputUpdate()` 根据距上次更新的间隔决定立即 emit 或 `setTimeout` [E: packages/coding-agent/src/core/tools/renderers/bash.ts:19] [E: packages/coding-agent/src/core/tools/bash.ts:352] [E: packages/coding-agent/src/core/tools/bash.ts:355] [E: packages/coding-agent/src/core/tools/bash.ts:361]。

## 5 执行模式

`createShellToolDefinition()` 返回的 `ToolDefinition` 包含 `name`、`label`、`description`、`promptSnippet`、`promptGuidelines`、`parameters`、`outputSchema`、`constrainedSampling: { type: "json_schema", strict: "prefer" }`、`execute` 和 renderer, 没有声明 `executionMode` [E: packages/coding-agent/src/core/tools/bash.ts:301] [E: packages/coding-agent/src/core/tools/bash.ts:302] [E: packages/coding-agent/src/core/tools/bash.ts:307] [E: packages/coding-agent/src/core/tools/bash.ts:308] [E: packages/coding-agent/src/core/tools/bash.ts:309]。agent-core 的 `Agent` 默认 `toolExecution` 为 `"parallel"`, 仅在全局 sequential 或批次中某个工具显式 `executionMode === "sequential"` 时整批串行 [E: packages/agent/src/agent.ts:266] [E: packages/agent/src/agent-loop.ts:527]。因此 `bash` 继承默认 parallel executionMode, 不内建 per-command 串行化 [I]。

## 6 注册与装配

内置工具集 ground truth 在 `packages/coding-agent/src/core/tools/index.ts`: `ToolName` union 与 `allToolNames` 都包含 `"bash"` [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:98]。`createToolDefinition("bash", ...)` 分派到 `createBashToolDefinition`, `createTool("bash", ...)` 分派到 `createBashTool` [E: packages/coding-agent/src/core/tools/index.ts:122] [E: packages/coding-agent/src/core/tools/index.ts:145]。`createCodingToolDefinitions()` 包含 read/bash/edit/write, `createReadOnlyToolDefinitions()` 不含 bash, 二者均不含 `powershell`; `createAllToolDefinitions()` 同时装入 `bash` 与 `powershell` [E: packages/coding-agent/src/core/tools/index.ts:166] [E: packages/coding-agent/src/core/tools/index.ts:167] [E: packages/coding-agent/src/core/tools/index.ts:175] [E: packages/coding-agent/src/core/tools/index.ts:185] [E: packages/coding-agent/src/core/tools/index.ts:186]。

`AgentSession._buildRuntime()` 读取 `imageAutoResize`、`shellCommandPrefix` 和 `shellPath`, 调用 `createAllToolDefinitions(this._cwd, { read: { autoResizeImages }, bash: { commandPrefix: shellCommandPrefix, shellPath } })` [E: packages/coding-agent/src/core/agent-session.ts:3891] [E: packages/coding-agent/src/core/agent-session.ts:3892] [E: packages/coding-agent/src/core/agent-session.ts:3893] [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3903]。默认 active tools 是 `["read", "bash", "edit", "write"]`, `_refreshToolRegistry()` 经 `wrapRegisteredTools()` 转为 `AgentTool` 放入 `_toolRegistry` [E: packages/coding-agent/src/core/agent-session.ts:3828] [E: packages/coding-agent/src/core/agent-session.ts:3844] [E: packages/coding-agent/src/core/agent-session.ts:3932]。`wrapToolDefinition()` 复制 `outputSchema`、`constrainedSampling`、`prepareArguments`、`executionMode` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:36] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:37] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:38] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:39]。

## 7 execute() 走读

1. 工厂阶段选择执行后端: `options.operations` 优先, 否则 `createLocalBashOperations({ shellPath: options?.shellPath })` [E: packages/coding-agent/src/core/tools/bash.ts:297] [E: packages/coding-agent/src/core/tools/bash.ts:220]。
2. 执行开始时拼接 `commandPrefix`, 再经 `resolveSpawnContext(resolvedCommand, ctx?.cwd || cwd, spawnHook, exposeSessionEnvironment, ctx)` 清理/注入 `PI_*` 并运行 `spawnHook` [E: packages/coding-agent/src/core/tools/bash.ts:317] [E: packages/coding-agent/src/core/tools/bash.ts:318]。
3. `handleData()` 在 `acceptingOutput` 为真时把 chunks 交给 `OutputAccumulator` 并节流刷新 UI; 结束后迟到的 `onData` 被忽略 [E: packages/coding-agent/src/core/tools/bash.ts:371] [E: packages/coding-agent/src/core/tools/bash.ts:372]。
4. `ops.exec()` 接收 command、cwd、`onData`、`signal`、`timeout` 和 resolved env [E: packages/coding-agent/src/core/tools/bash.ts:418] [E: packages/coding-agent/src/core/tools/bash.ts:419] [E: packages/coding-agent/src/core/tools/bash.ts:422]。
5. local backend 的 `createLocalShellOperations()` 解析 shell config、检查 cwd 存在、根据 `shellConfig.commandTransport`（默认 `"argv"`, 旧 WSL `"stdin"`, Windows Git Bash/`bash.exe` 为 `"env"`）启动子进程 [E: packages/coding-agent/src/core/tools/bash.ts:124] [E: packages/coding-agent/src/core/tools/bash.ts:126] [E: packages/coding-agent/src/core/tools/bash.ts:131] [E: packages/coding-agent/src/core/tools/bash.ts:134] [E: packages/coding-agent/src/core/tools/bash.ts:140]。
6. `spawn()` 返回后立刻记录 `startedAt = performance.now()`, 绑定 `exit` 事件记录 `shellExitedAfterMs`, 设置剩余超时定时器并监听 stdout/stderr 到同一 `onData` [E: packages/coding-agent/src/core/tools/bash.ts:147] [E: packages/coding-agent/src/core/tools/bash.ts:154] [E: packages/coding-agent/src/core/tools/bash.ts:167] [E: packages/coding-agent/src/core/tools/bash.ts:175] [E: packages/coding-agent/src/core/tools/bash.ts:179] [E: packages/coding-agent/src/core/tools/bash.ts:180]。
7. `waitForChildProcess(child)` 返回后, 若信号终止则把 exit code 转为 `128 + signal`（否则 `1`）; 若已超时则抛 `ShellTimeoutError`（附可选 `shellExit`） [E: packages/coding-agent/src/core/tools/bash.ts:188] [E: packages/coding-agent/src/core/tools/bash.ts:195] [E: packages/coding-agent/src/core/tools/bash.ts:197]。
8. `finishOutput()` 关停接收、finish decoder、flush pending update、`await output.closeTempFile()` 并生成最终 snapshot [E: packages/coding-agent/src/core/tools/bash.ts:377] [E: packages/coding-agent/src/core/tools/bash.ts:383] [E: packages/coding-agent/src/core/tools/bash.ts:384]。
9. 读取 `output.readFullOutput(STRUCTURED_OUTPUT_MAX_BYTES)` 组装 `structuredContent`, 非零退出返回 `isError: true`, 零退出返回正常结果 [E: packages/coding-agent/src/core/tools/bash.ts:450] [E: packages/coding-agent/src/core/tools/bash.ts:463] [E: packages/coding-agent/src/core/tools/bash.ts:471]。

direct bash helper `executeBashWithOperations()` 也在 `core/bash-executor.ts` 里接收 `BashOperations`, 它会剥离 ANSI（含跨 chunk 的不完整转义序列）、清理二进制垃圾、去掉 `\r`, 再 `truncateTail()` 产出 `BashResult`（同样含可选 `fullOutputError`） [E: packages/coding-agent/src/core/bash-executor.ts:38] [E: packages/coding-agent/src/core/bash-executor.ts:49] [E: packages/coding-agent/src/core/bash-executor.ts:81] [E: packages/coding-agent/src/core/bash-executor.ts:113] [E: packages/coding-agent/src/core/bash-executor.ts:142]。

## 8 设计动机·edge

- Windows `commandTransport: "env"`（breaking change）: Cygwin 运行时（Git Bash、MSYS2、Cygwin）会把约 8 KB 后的引用参数静默截断并在换行处拆分未引用参数（`#12340`）, 因此 `getShellConfig()` 在 Windows 上对非 `WindowsApps` 路径的 `bash.exe` / `bash` 返回 `commandTransport: "env"` 与 `args: ["-c", WINDOWS_ENV_COMMAND_RUNNER]`, `createLocalShellOperations()` 通过 `SHELL_COMMAND_ENV_VAR`（`"PI_BASH_COMMAND"`）传入完整命令, runner 在 `eval` 前 `unset` 该变量以防子进程继承; 旧 WSL `System32`/`Sysnative\bash.exe` 仍走 `"stdin"`, 而 `WindowsApps` WSL 别名保留 `"argv"` [E: packages/coding-agent/src/utils/shell.ts:10] [E: packages/coding-agent/src/utils/shell.ts:14] [E: packages/coding-agent/src/utils/shell.ts:39] [E: packages/coding-agent/src/utils/shell.ts:42] [E: packages/coding-agent/src/utils/shell.ts:43] [E: packages/coding-agent/src/utils/shell.ts:51] [E: packages/coding-agent/src/utils/shell.ts:54] [E: packages/coding-agent/src/core/tools/bash.ts:140]。
- Shell resolution 与缓存: `getShellConfig()` 顺序为 custom `shellPath` → Windows `%ProgramFiles%\Git\bin\bash.exe` 与 `%ProgramFiles(x86)%\Git\bin\bash.exe` → PATH 上 `git.exe` 的 `git var GIT_SHELL_PATH` → PATH 上 `bash.exe` → Unix `/bin/bash` → PATH 上 `bash` → `sh` [E: packages/coding-agent/src/utils/shell.ts:137] [E: packages/coding-agent/src/utils/shell.ts:149] [E: packages/coding-agent/src/utils/shell.ts:153] [E: packages/coding-agent/src/utils/shell.ts:164] [E: packages/coding-agent/src/utils/shell.ts:170] [E: packages/coding-agent/src/utils/shell.ts:186] [E: packages/coding-agent/src/utils/shell.ts:190] [E: packages/coding-agent/src/utils/shell.ts:195]。`cacheShellConfig()` 在 Windows 缓存结果, 避免每次命令同步调用 `where.exe`/`git`（~100-250ms） [E: packages/coding-agent/src/utils/shell.ts:204] [E: packages/coding-agent/src/utils/shell.ts:209]。
- Process lifetime: 非 Windows 使用 `detached: true` 启动进程组; macOS 的 `killProcessTree()` 在 `SIGKILL` 前先最佳努力发 `SIGSTOP` 以减轻 `#11252` 竞态; Windows 退出清理 `killTrackedDetachedChildren()` 会同步等待 `taskkill /F /T` [E: packages/coding-agent/src/core/tools/bash.ts:139] [E: packages/coding-agent/src/utils/shell.ts:284] [E: packages/coding-agent/src/utils/shell.ts:291] [E: packages/coding-agent/src/utils/shell.ts:326] [E: packages/coding-agent/src/utils/shell.ts:334] [E: packages/coding-agent/src/utils/shell.ts:341]。`waitForChildProcess()` 在 child exit 后等待 pipe idle, 防止被后台后代占住句柄导致挂起 [E: packages/coding-agent/src/utils/child-process.ts:49] [E: packages/coding-agent/src/utils/child-process.ts:96] [E: packages/coding-agent/src/utils/child-process.ts:121]。
- Renderer edge: 非 expanded 只展示末尾 `BASH_PREVIEW_LINES`（5）条 visual lines; 最终渲染会剥掉正文里重复的 full-output/error footer（`footerMarker = fullOutputPath ?? fullOutputError`）, 改为在 warning 行统一渲染 `Full output:` 或 `Could not save the full output:` 与截断摘要, 并经 `startToolTimer` / `toolTimerText` 显示耗时 [E: packages/coding-agent/src/core/tools/renderers/bash.ts:18] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:42] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:44] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:45] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:58] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:63] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:78] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:80] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:101] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:107]。

## Sources

- packages/coding-agent/src/core/tools/bash.ts
- packages/coding-agent/src/core/tools/renderers/bash.ts
- packages/coding-agent/src/core/tools/powershell.ts
- packages/coding-agent/src/core/bash-executor.ts
- packages/coding-agent/src/utils/output-files.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/tools/output-accumulator.ts
- packages/coding-agent/src/core/tools/truncate.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/utils/shell.ts
- packages/coding-agent/src/utils/child-process.ts
- packages/agent/src/agent.ts
- packages/agent/src/agent-loop.ts
- packages/coding-agent/test/tools.test.ts
- packages/coding-agent/test/output-file-failures.test.ts

## 相关

- [spine.tool-call-anatomy](../../spine/tool-call-anatomy.md): agent-core 如何准备、执行和回填 tool call; `bash` 通过 `AgentTool` shape 进入这条 loop。
- [subsys.coding-agent.bash-executor](../../subsystems/coding-agent/bash-executor.md): `executeBashWithOperations()` 直接执行路径, 也是 `AgentSession.executeBash()` 的核心 helper。
- [subsys.coding-agent.output-truncation](../../subsystems/coding-agent/output-truncation.md): `OutputAccumulator`、`truncateTail()` 和 `output-files.ts` 的共享截断机制。
- [surface.tools.powershell](./powershell.md): Windows 可选 `powershell` tool, 复用本节点的 `createShellToolDefinition` / `createLocalShellOperations`。
- [ref.tools-catalog](../../reference/tools-catalog.md): 内置工具 ground truth catalog, 覆盖八个 `ToolName`、presets 和 registry。
- [ref.coding-agent.env-vars](../../reference/env-vars.md): `PI_SESSION_*`、model/provider/reasoning 子进程变量的逐实例目录。
