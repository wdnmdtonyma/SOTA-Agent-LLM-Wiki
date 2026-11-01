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
updated: b9ab918c62
---

> `bash` 是 pi-coding-agent 暴露给模型的 shell command tool: 它在当前工作目录执行命令, 合并 stdout/stderr, 流式更新 UI, 并把过长输出裁成 tail preview 加临时完整日志文件。

## 能回答的问题

- `bash` tool 的 wire name、工厂函数和 TypeBox 参数是什么?
- `timeout` 的单位、默认行为和失败文本是什么?
- bash 输出如何截断, 什么时候写 `fullOutputPath`?
- `executionMode` 是 sequential 还是 parallel, 这个结论来自哪里?
- `bash` 怎样从 `createAllToolDefinitions()` 装配进 `AgentSession._buildRuntime()`?
- 模型工具 `bash` 与 `AgentSession.executeBash()` 这条直接执行路径有什么区别?
- 子进程何时收到 `PI_SESSION_*` / `PI_MODEL` / `PI_PROVIDER` / `PI_REASONING_LEVEL`?

## 1 Identity

模型看到的 tool name 是 `bash`, UI label 也是 `bash`。这两个字段写在 `bashToolConfig: ShellToolConfig` 上, `createBashToolDefinition()` 只是调用 `createShellToolDefinition(cwd, bashToolConfig, options)` [E: packages/coding-agent/src/core/tools/bash.ts:418] [E: packages/coding-agent/src/core/tools/bash.ts:419] [E: packages/coding-agent/src/core/tools/bash.ts:427] [E: packages/coding-agent/src/core/tools/bash.ts:431]。`createShellToolDefinition()` 按 `config.name` / `config.label` 填 `ToolDefinition` [E: packages/coding-agent/src/core/tools/bash.ts:233] [E: packages/coding-agent/src/core/tools/bash.ts:253] [E: packages/coding-agent/src/core/tools/bash.ts:254]。`createBashTool(cwd, options)` 是把该 `ToolDefinition` 交给 `wrapToolDefinition()` 后得到 agent-core `AgentTool` 的便捷工厂 [E: packages/coding-agent/src/core/tools/bash.ts:436]。`BashToolInput` 是 `bashSchema` 的 TypeBox static type, 所以它随 schema 自动约束输入形状 [E: packages/coding-agent/src/core/tools/bash.ts:40] [E: packages/coding-agent/src/core/tools/bash.ts:50]。

`createLocalBashOperations()` 现在是 `createLocalShellOperations("bash", () => getShellConfig(options?.shellPath))` 的薄包装 [E: packages/coding-agent/src/core/tools/bash.ts:174] [E: packages/coding-agent/src/core/tools/bash.ts:175]。`packages/coding-agent/src/core/tools/powershell.ts` 复用同一组 factory:`createPowerShellToolDefinition()` 调用 `createShellToolDefinition(cwd, powershellToolConfig, ...)`, 本地 backend 调用 `createLocalShellOperations("PowerShell", getPowerShellConfig)` [E: packages/coding-agent/src/core/tools/powershell.ts:33] [E: packages/coding-agent/src/core/tools/powershell.ts:53]。

`BashOperations` 是可插拔执行后端: `exec(command, cwd, options)` 接收 `onData`、`AbortSignal`、`timeout` 和可选 `env`, 返回 `{ exitCode: number | null }` [E: packages/coding-agent/src/core/tools/bash.ts:75] [E: packages/coding-agent/src/core/tools/bash.ts:84]。`BashToolOptions.operations` 可覆盖默认本地后端, 所以这个接口不是只绑定本机 shell [E: packages/coding-agent/src/core/tools/bash.ts:216] [E: packages/coding-agent/src/core/tools/bash.ts:248]。

## 2 用途定位

`bash` 用于让模型在当前工作目录运行 shell command, 返回合并后的 stdout 和 stderr; tool description 还明确说明输出会按最后 `DEFAULT_MAX_LINES` 行或 `DEFAULT_MAX_BYTES / 1024` KB 截断, 截断时完整输出保存到临时文件 [E: packages/coding-agent/src/core/tools/bash.ts:255]。默认截断常量是 2000 lines 和 50KB, 两个限制谁先命中谁生效 [E: packages/coding-agent/src/core/tools/truncate.ts:11] [E: packages/coding-agent/src/core/tools/truncate.ts:12]。

这个节点只把 `bash` 作为模型工具详写; `AgentSession.executeBash()` 是会话层可直接调用的命令执行 API, 它复用 `executeBashWithOperations()` 并把结果记入 session, 但它不是模型通过 tool call 进入的 `createBashToolDefinition().execute()` 主路径 [E: packages/coding-agent/src/core/agent-session.ts:3792] [E: packages/coding-agent/src/core/agent-session.ts:3806] [E: packages/coding-agent/src/core/agent-session.ts:3819] [I]。

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `command` | `string` | 是 | 无 | TypeBox `Type.String` | 要执行的 shell command; schema description 是 `Shell command to execute`(与 `powershell` 共用 `bashSchema`) [E: packages/coding-agent/src/core/tools/bash.ts:40] [E: packages/coding-agent/src/core/tools/bash.ts:41]。 |
| `timeout` | `number` | 否 | 无默认超时 | TypeBox `Type.Optional(Type.Number)`; local backend 要求 finite 且 `> 0`,并限制在 Node timer 上限内 | 单位是 seconds; schema description 写着 `Timeout in seconds (optional, no default timeout)` [E: packages/coding-agent/src/core/tools/bash.ts:42], local backend 通过 `resolveTimeoutMs()` 把秒转换成毫秒,非法值抛 `Invalid timeout...`,合法值传给 `setTimeout()` [E: packages/coding-agent/src/core/tools/bash.ts:27] [E: packages/coding-agent/src/core/tools/bash.ts:29] [E: packages/coding-agent/src/core/tools/bash.ts:33] [E: packages/coding-agent/src/core/tools/bash.ts:34] [E: packages/coding-agent/src/core/tools/bash.ts:37] [E: packages/coding-agent/src/core/tools/bash.ts:132] [E: packages/coding-agent/src/core/tools/bash.ts:136]。 |

`commandPrefix` 不是模型输入字段, 而是 `BashToolOptions` 上的产品配置: `execute()` 会在运行前把 prefix 和模型传入的 command 用换行拼接 [E: packages/coding-agent/src/core/tools/bash.ts:218] [E: packages/coding-agent/src/core/tools/bash.ts:268]。`operations`、`shellPath`、`exposeSessionEnvironment`、`spawnHook` 也都属于 `BashToolOptions`, 不进入模型 schema [E: packages/coding-agent/src/core/tools/bash.ts:214] [E: packages/coding-agent/src/core/tools/bash.ts:224]。

### Session 环境注入

模型 `bash` tool 默认把当前 session/model metadata 暴露给子进程。`resolveSpawnContext()` 先从 shell env 副本中无条件删除 `PI_SESSION_ID`、`PI_SESSION_FILE`、`PI_PROVIDER`、`PI_MODEL`、`PI_REASONING_LEVEL`，避免继承到调用 Pi 进程的陈旧或伪造值 [E: packages/coding-agent/src/core/tools/bash.ts:194] [E: packages/coding-agent/src/core/tools/bash.ts:195] [E: packages/coding-agent/src/core/tools/bash.ts:196] [E: packages/coding-agent/src/core/tools/bash.ts:197] [E: packages/coding-agent/src/core/tools/bash.ts:198]。只有 `exposeSessionEnvironment` 为真且存在 extension context 时，才重新写入当前 session id、可选 session file、当前 model provider/id 与非空 thinking level [E: packages/coding-agent/src/core/tools/bash.ts:199] [E: packages/coding-agent/src/core/tools/bash.ts:201] [E: packages/coding-agent/src/core/tools/bash.ts:208]。

`exposeSessionEnvironment` 默认 `true` [E: packages/coding-agent/src/core/tools/bash.ts:222] [E: packages/coding-agent/src/core/tools/bash.ts:250]；关闭时这些变量保持删除状态，并且 tool prompt 不再提示模型检查 `PI_*` [E: packages/coding-agent/src/core/tools/bash.ts:257]。`spawnHook` 在清理/注入之后收到 `{ command, cwd, env }`，所以调用方仍能最终调整环境 [E: packages/coding-agent/src/core/tools/bash.ts:210] [E: packages/coding-agent/src/core/tools/bash.ts:211]。

L2 反证边界：`AgentSession.executeBash()` 的 direct RPC/interactive helper 直接调用 `executeBashWithOperations()`，没有经过 `resolveSpawnContext()`；不能从模型 tool 的默认注入推断 direct bash command 也收到这五个变量 [E: packages/coding-agent/src/core/agent-session.ts:3792] [E: packages/coding-agent/src/core/agent-session.ts:3806] [E: packages/coding-agent/src/core/agent-session.ts:3802]。

## 4 输出 & 截断

成功时 `execute()` 返回一个 text content block; 空输出会显示 `(no output)` [E: packages/coding-agent/src/core/tools/bash.ts:338] [E: packages/coding-agent/src/core/tools/bash.ts:385]。非零 exit 返回 `isError: true` 的 tool result, content 追加 `Command exited with code N`, 不 throw [E: packages/coding-agent/src/core/tools/bash.ts:400] [E: packages/coding-agent/src/core/tools/bash.ts:402] [E: packages/coding-agent/src/core/tools/bash.ts:405]。abort 和 timeout 会先在 catch 里 `finishOutput()`, 再分别抛出 `Command aborted` 或 `Command timed out after N seconds` [E: packages/coding-agent/src/core/tools/bash.ts:372] [E: packages/coding-agent/src/core/tools/bash.ts:375] [E: packages/coding-agent/src/core/tools/bash.ts:379]。

输出由 `OutputAccumulator({ tempFilePrefix: config.tempFilePrefix })` 收集; `bashToolConfig.tempFilePrefix` 是 `"pi-bash"` [E: packages/coding-agent/src/core/tools/bash.ts:276] [E: packages/coding-agent/src/core/tools/bash.ts:424]。`OutputAccumulator` 使用 streaming UTF-8 decoder, 保存 bounded tail, 并在需要保留完整输出时经 `createOutputFileStream(prefix, ".log")` 打开 temp file [E: packages/coding-agent/src/core/tools/output-accumulator.ts:40] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:70] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:189] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:192] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:249]。该 helper 把文件放在 OS temp 目录, mode `0o600`, `flags: "wx"`, 不跟随已存在链接 [E: packages/coding-agent/src/utils/output-files.ts:15] [E: packages/coding-agent/src/utils/output-files.ts:19] [E: packages/coding-agent/src/utils/output-files.ts:33]。它的 `snapshot({ persistIfTruncated: true })` 在截断时调用 `ensureTempFile()`, 返回 `content`、`truncation` 和 `fullOutputPath` [E: packages/coding-agent/src/core/tools/output-accumulator.ts:91] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:110] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:115] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:116] [E: packages/coding-agent/src/core/tools/output-accumulator.ts:117]。

bash 截断保留 tail; `truncateTail()` 从末尾向前收集输出行, 适合看命令结尾的错误或最终结果 [E: packages/coding-agent/src/core/tools/truncate.ts:168] [E: packages/coding-agent/src/core/tools/truncate.ts:199] [E: packages/coding-agent/src/core/tools/truncate.ts:216] [I]。最终文本会按 `truncatedBy` 生成三种 footer: 行数截断、字节截断、或者最后一行本身超过 byte limit 的 partial-line case [E: packages/coding-agent/src/core/tools/bash.ts:348] [E: packages/coding-agent/src/core/tools/bash.ts:350] [E: packages/coding-agent/src/core/tools/bash.ts:352]。测试覆盖了 4000 行输出只返回 2000 行、footer 指向完整输出路径、且不会把 trailing newline 算作额外一行 [E: packages/coding-agent/test/tools.test.ts:767] [E: packages/coding-agent/test/tools.test.ts:768] [E: packages/coding-agent/test/tools.test.ts:778] [E: packages/coding-agent/test/tools.test.ts:779] [E: packages/coding-agent/test/tools.test.ts:782]。

流式 UI 更新被 100ms throttle: `BASH_UPDATE_THROTTLE_MS` 为 100, 定义在 renderer 文件并由 `execute()` 的 `scheduleOutputUpdate()` 按距离上次更新时间决定立即 emit 或 setTimeout [E: packages/coding-agent/src/core/tools/renderers/bash.ts:19] [E: packages/coding-agent/src/core/tools/bash.ts:18] [E: packages/coding-agent/src/core/tools/bash.ts:306] [E: packages/coding-agent/src/core/tools/bash.ts:309] [E: packages/coding-agent/src/core/tools/bash.ts:312]。chatty output 的测试期望 5000 行输出时 updates 少于 25 次, 说明该 throttle 是可观察行为 [E: packages/coding-agent/test/tools.test.ts:747] [E: packages/coding-agent/test/tools.test.ts:748] [E: packages/coding-agent/test/tools.test.ts:760]。

## 5 执行模式

`createShellToolDefinition()` 返回的 `ToolDefinition` 没有设置 `executionMode` 字段: 返回对象包含 `name`、`label`、`description`、`promptSnippet`、`promptGuidelines`、`parameters`、`constrainedSampling: { type: "json_schema", strict: "prefer" }`、`execute` 和 renderer, 但没有 `executionMode` property [E: packages/coding-agent/src/core/tools/bash.ts:252] [E: packages/coding-agent/src/core/tools/bash.ts:253] [E: packages/coding-agent/src/core/tools/bash.ts:257] [E: packages/coding-agent/src/core/tools/bash.ts:258] [E: packages/coding-agent/src/core/tools/bash.ts:260] [I]。`createBashToolDefinition()` 经该 factory 带上同一组字段 [E: packages/coding-agent/src/core/tools/bash.ts:431]。agent-core 的 `ToolExecutionMode` 默认是 `parallel`, per-tool `executionMode` 只有显式写 `"sequential"` 时才让整批 tool calls 走 sequential 分支 [E: packages/agent/src/agent.ts:253] [E: packages/agent/src/agent-loop.ts:517] [E: packages/agent/src/agent-loop.ts:519]。因此 `bash` 继承默认 parallel executionMode, 除非外层 agent config 把整轮工具执行改为 sequential [I]。

这个设计意味着多个 tool call 可以并发执行, 但 `bash` 本身没有像 file mutation tool 那样在 tool definition 上声明强制串行 [I]。如果一个命令会修改共享文件或依赖另一个工具结果, 顺序性需要由模型或更高层流程约束, 当前 `bash` tool definition 没有内建 per-command serialization [I]。

## 6 注册与装配

内置工具集的 ground truth 在 `packages/coding-agent/src/core/tools/index.ts`: `ToolName` union 包含 `"bash"`, `allToolNames` 也包含 `"bash"` [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:98]。`createToolDefinition("bash", cwd, options)` 分派到 `createBashToolDefinition(cwd, options?.bash)`, `createTool("bash", ...)` 分派到 `createBashTool(cwd, options?.bash)` [E: packages/coding-agent/src/core/tools/index.ts:123] [E: packages/coding-agent/src/core/tools/index.ts:146]。`createCodingToolDefinitions()` 的默认 coding preset 包含 read/bash/edit/write, 而 read-only preset 不含 bash;这两个 preset 都不含 `powershell` [E: packages/coding-agent/src/core/tools/index.ts:166] [E: packages/coding-agent/src/core/tools/index.ts:167] [E: packages/coding-agent/src/core/tools/index.ts:168] [E: packages/coding-agent/src/core/tools/index.ts:169] [E: packages/coding-agent/src/core/tools/index.ts:175] [E: packages/coding-agent/src/core/tools/index.ts:176] [E: packages/coding-agent/src/core/tools/index.ts:177] [E: packages/coding-agent/src/core/tools/index.ts:178]。`createAllToolDefinitions()` 在 `bash` 旁边还装入 `powershell` [E: packages/coding-agent/src/core/tools/index.ts:185] [E: packages/coding-agent/src/core/tools/index.ts:186]。

`createAllToolDefinitions()` 返回 record 时把 key `bash` 绑定到 `createBashToolDefinition(cwd, options?.bash)` [E: packages/coding-agent/src/core/tools/index.ts:182] [E: packages/coding-agent/src/core/tools/index.ts:185]。`AgentSession._buildRuntime()` 读取 settings 里的 `imageAutoResize`、`shellCommandPrefix` 和 `shellPath`, 然后调用 `createAllToolDefinitions(this._cwd, { read: { autoResizeImages }, bash: { commandPrefix: shellCommandPrefix, shellPath } })` [E: packages/coding-agent/src/core/agent-session.ts:3563] [E: packages/coding-agent/src/core/agent-session.ts:3564] [E: packages/coding-agent/src/core/agent-session.ts:3565] [E: packages/coding-agent/src/core/agent-session.ts:3573] [E: packages/coding-agent/src/core/agent-session.ts:3575]。

`_buildRuntime()` 默认 active tools 是 `["read", "bash", "edit", "write"]`, 然后 `_refreshToolRegistry()` 会把 built-in tool definitions 通过 `wrapRegisteredTools()` 转成 agent-core `AgentTool` 并写入 `_toolRegistry` [E: packages/coding-agent/src/core/agent-session.ts:3604] [E: packages/coding-agent/src/core/agent-session.ts:3606] [E: packages/coding-agent/src/core/agent-session.ts:3501] [E: packages/coding-agent/src/core/agent-session.ts:3517]。`wrapRegisteredTools()` 最终复用 `wrapToolDefinition()`, 后者把 `name`、`description`、`parameters`、`executionMode` 和 `execute` 映射成 core runtime 的 `AgentTool` shape [E: packages/coding-agent/src/core/extensions/wrapper.ts:28] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:13] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:15] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:16] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:20] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:17]。

## 7 execute() 走读

1. 工厂阶段选择执行后端: `options.operations` 优先, 否则使用 `createLocalBashOperations({ shellPath: options?.shellPath })`;后者再调用共享的 `createLocalShellOperations("bash", ...)` [E: packages/coding-agent/src/core/tools/bash.ts:248] [E: packages/coding-agent/src/core/tools/bash.ts:175]。
2. 执行开始时把 `commandPrefix` 拼到 command 前面, 再通过 `resolveSpawnContext(resolvedCommand, cwd, spawnHook, exposeSessionEnvironment, ctx)` 清理/注入 session env 并允许调用方最终调整 command/cwd/env [E: packages/coding-agent/src/core/tools/bash.ts:268] [E: packages/coding-agent/src/core/tools/bash.ts:269]。
3. `OutputAccumulator` 接收每个 `onData` buffer; 如果 `acceptingOutput` 已经关闭, late callbacks 会被忽略 [E: packages/coding-agent/src/core/tools/bash.ts:322] [E: packages/coding-agent/src/core/tools/bash.ts:323]。回归测试确认 operations resolve 之后再触发的 `onData("late")` 不会进入最终结果 [E: packages/coding-agent/test/suite/regressions/5208-late-bash-output.test.ts:16] [E: packages/coding-agent/test/suite/regressions/5208-late-bash-output.test.ts:18] [E: packages/coding-agent/test/suite/regressions/5208-late-bash-output.test.ts:27]。
4. `ops.exec()` 接收 command、cwd、`onData`、`signal`、`timeout` 和 resolved env, 返回 exit code [E: packages/coding-agent/src/core/tools/bash.ts:364] [E: packages/coding-agent/src/core/tools/bash.ts:365] [E: packages/coding-agent/src/core/tools/bash.ts:366] [E: packages/coding-agent/src/core/tools/bash.ts:367] [E: packages/coding-agent/src/core/tools/bash.ts:368]。
5. 成功结束后 `finishOutput()` 停止接收输出、flush 最后一次 partial update、snapshot 并关闭 temp file [E: packages/coding-agent/src/core/tools/bash.ts:329] [E: packages/coding-agent/src/core/tools/bash.ts:332] [E: packages/coding-agent/src/core/tools/bash.ts:333] [E: packages/coding-agent/src/core/tools/bash.ts:334]。
6. `exitCode === null` 抛出 `Command terminated without an exit code` [E: packages/coding-agent/src/core/tools/bash.ts:386] [E: packages/coding-agent/src/core/tools/bash.ts:387]; 非零 exit 返回 `isError: true`, content 追加 `Command exited with code N`, 不 throw [E: packages/coding-agent/src/core/tools/bash.ts:400] [E: packages/coding-agent/src/core/tools/bash.ts:402] [E: packages/coding-agent/src/core/tools/bash.ts:405]; `exitCode === 0` 返回 text result [E: packages/coding-agent/src/core/tools/bash.ts:408]。

local backend `createLocalBashOperations()` 先解析 shell config, 检查 cwd 是否存在, 再用 `spawn()` 启动 shell [E: packages/coding-agent/src/core/tools/bash.ts:104] [E: packages/coding-agent/src/core/tools/bash.ts:106] [E: packages/coding-agent/src/core/tools/bash.ts:112]。它把 stdout 和 stderr 都绑定到同一个 `onData`, 所以 tool 输出是 combined output [E: packages/coding-agent/src/core/tools/bash.ts:139] [E: packages/coding-agent/src/core/tools/bash.ts:140]。timeout 和 abort 都会 kill process tree; timeout 抛 `timeout:N`, abort 在等待后抛 `aborted` [E: packages/coding-agent/src/core/tools/bash.ts:127] [E: packages/coding-agent/src/core/tools/bash.ts:135] [E: packages/coding-agent/src/core/tools/bash.ts:150] [E: packages/coding-agent/src/core/tools/bash.ts:153]。

`executeBashWithOperations()` 是 direct bash execution helper: 它也接收 `BashOperations`, 会 strip ANSI、sanitize binary output、normalize `\r`, 然后用 `truncateTail()` 产出 `BashResult` [E: packages/coding-agent/src/core/bash-executor.ts:48] [E: packages/coding-agent/src/core/bash-executor.ts:78] [E: packages/coding-agent/src/core/bash-executor.ts:110]。它自己的 full-output 文件走 `createOutputFileStream("pi-bash", ".log")`, 同样是 `0o600` 与 `wx` [E: packages/coding-agent/src/core/bash-executor.ts:66] [E: packages/coding-agent/src/utils/output-files.ts:33]。`AgentSession.executeBash()` 使用这条 helper, 并通过 `recordBashResult()` 写入 `bashExecution` message; streaming 期间记录会先进入 pending queue, 避免破坏 tool_use/tool_result ordering [E: packages/coding-agent/src/core/agent-session.ts:3819] [E: packages/coding-agent/src/core/agent-session.ts:3832] [E: packages/coding-agent/src/core/agent-session.ts:3844] [E: packages/coding-agent/src/core/agent-session.ts:3846]。

## 8 设计动机·edge

- Remote execution hook: `BashOperations` 和 `spawnHook` 让调用方可以替换执行后端或重写 spawn context; SSH、container 或自定义环境属于这两个接口可支持的执行目标 [E: packages/coding-agent/src/core/tools/bash.ts:216] [E: packages/coding-agent/src/core/tools/bash.ts:224] [E: packages/coding-agent/src/core/tools/bash.ts:248] [E: packages/coding-agent/src/core/tools/bash.ts:269] [I]。
- Shell resolution: `getShellConfig()` 的顺序是 custom `shellPath`, Windows Git Bash/`bash.exe` on PATH, Unix `/bin/bash`/PATH bash, 最后 fallback `sh` [E: packages/coding-agent/src/utils/shell.ts:69] [E: packages/coding-agent/src/utils/shell.ts:88] [E: packages/coding-agent/src/utils/shell.ts:95] [E: packages/coding-agent/src/utils/shell.ts:110] [E: packages/coding-agent/src/utils/shell.ts:114] [E: packages/coding-agent/src/utils/shell.ts:119]。旧 WSL `C:\Windows\System32\bash.exe` 会使用 stdin transport 而不是 argv `-c` [E: packages/coding-agent/src/utils/shell.ts:17] [E: packages/coding-agent/src/utils/shell.ts:21]。
- Process lifetime: local backend 在非 Windows 上用 detached process group, abort/timeout 通过 `killProcessTree()` 清理整棵进程树 [E: packages/coding-agent/src/core/tools/bash.ts:114] [E: packages/coding-agent/src/core/tools/bash.ts:127] [E: packages/coding-agent/src/core/tools/bash.ts:135] [E: packages/coding-agent/src/utils/shell.ts:187] [E: packages/coding-agent/src/utils/shell.ts:208]。`waitForChildProcess()` 在 child exit 后继续等 stdout/stderr idle, 避免 descendant 仍在写 pipe 时过早销毁 stream [E: packages/coding-agent/src/utils/child-process.ts:116] [E: packages/coding-agent/src/utils/child-process.ts:121] [E: packages/coding-agent/src/utils/child-process.ts:93] [E: packages/coding-agent/src/utils/child-process.ts:96] [E: packages/coding-agent/src/utils/child-process.ts:76] [E: packages/coding-agent/src/utils/child-process.ts:77]。
- Full-output spillover: `OutputAccumulator.shouldUseTempFile()` 在 raw bytes、decoded bytes 或 line count 超限时启用 temp file [E: packages/coding-agent/src/core/tools/output-accumulator.ts:241]。测试覆盖了按行截断时 `fullOutputPath` 存在, 且完整文件包含开头和结尾输出 [E: packages/coding-agent/test/tools.test.ts:826] [E: packages/coding-agent/test/tools.test.ts:842] [E: packages/coding-agent/test/tools.test.ts:845] [E: packages/coding-agent/test/tools.test.ts:846]。
- Renderer edge: 非 expanded 状态只展示最近 `BASH_PREVIEW_LINES`（5）条 visual lines 并显示 skipped hint; expanded 状态展示完整当前 text preview [E: packages/coding-agent/src/core/tools/renderers/bash.ts:18] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:67] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:86] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:91] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:78]。最终渲染会剥掉正文里重复的 full-output footer, 再在 warning 行显示 `Full output` 和 truncation summary [E: packages/coding-agent/src/core/tools/renderers/bash.ts:54] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:57] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:84] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:87] [E: packages/coding-agent/src/core/tools/renderers/bash.ts:98]。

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
- packages/coding-agent/src/core/extensions/wrapper.ts
- packages/coding-agent/src/utils/shell.ts
- packages/coding-agent/src/utils/child-process.ts
- packages/agent/src/agent.ts
- packages/agent/src/types.ts
- packages/agent/src/agent-loop.ts
- packages/coding-agent/test/tools.test.ts
- packages/coding-agent/test/tool-execution-component.test.ts
- packages/coding-agent/test/suite/regressions/5208-late-bash-output.test.ts
- packages/coding-agent/test/suite/agent-session-bash-persistence.test.ts

## 相关

- [spine.tool-call-anatomy](../../spine/tool-call-anatomy.md): agent-core 如何准备、执行和回填 tool call; `bash` 通过 `AgentTool` shape 进入这条 loop。
- [subsys.coding-agent.bash-executor](../../subsystems/coding-agent/bash-executor.md): `executeBashWithOperations()` 直接执行路径, 也是 `AgentSession.executeBash()` 的核心 helper。
- [subsys.coding-agent.output-truncation](../../subsystems/coding-agent/output-truncation.md): `OutputAccumulator`、`truncateTail()` 和 `fullOutputPath` 的共享截断机制。
- [surface.tools.powershell](./powershell.md): Windows 可选 `powershell` tool,复用本节点的 `createShellToolDefinition` / `createLocalShellOperations`,并在本地 backend 加 UTF-8 prefix。
- [ref.tools-catalog](../../reference/tools-catalog.md): 内置工具 ground truth catalog, 覆盖八个 `ToolName`、presets 和 registry。
- [ref.coding-agent.env-vars](../../reference/env-vars.md): `PI_SESSION_*`、model/provider/reasoning 子进程变量的逐实例目录。
