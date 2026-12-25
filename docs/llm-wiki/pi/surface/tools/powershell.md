---
id: surface.tools.powershell
title: powershell 执行工具
kind: tool
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/powershell.ts
  - packages/coding-agent/src/core/tools/bash.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/system-prompt.ts
  - packages/coding-agent/src/utils/shell.ts
  - packages/coding-agent/docs/windows.md
  - packages/coding-agent/docs/environment-variables.md
symbols:
  - createPowerShellTool
  - createPowerShellToolDefinition
  - createLocalPowerShellOperations
  - PowerShellToolInput
  - PowerShellOperations
  - PowerShellToolOptions
  - powershellToolSystemPromptContribution
related:
  - surface.tools.bash
  - spine.tool-call-anatomy
  - subsys.coding-agent.output-truncation
  - ref.tools-catalog
  - ref.coding-agent.env-vars
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `powershell` 是 pi-coding-agent 暴露给模型的可选 Windows PowerShell command tool: 它是 `bash.ts` shared shell factory 的薄封装, 本地 backend 会加 UTF-8 `OutputEncoding` prefix、Windows PowerShell 5.1 退出码 suffix, 并默认设置 `POWERSHELL_TELEMETRY_OPTOUT=1`。

## 能回答的问题

- `powershell` tool 的 wire name、工厂函数和 TypeBox 参数是什么?
- `powershell` 怎样复用 `createShellToolDefinition` / `createLocalShellOperations`, 哪些类型只是 `Bash*` 别名?
- 本地 backend 为什么加 UTF-8 prefix、`WINDOWS_POWERSHELL_EXIT_SUFFIX` 和 `POWERSHELL_TELEMETRY_OPTOUT=1`?
- `powershell` 在哪些 preset 和 `defaultTools` 路径里可用?
- `executionMode` 是 sequential 还是 parallel, 这个结论来自哪里?

## 1 Identity

模型看到的 tool name 与 UI label 都是 `powershell`; 这两个字段写在 `powershellToolConfig` 上, 再交给 `createShellToolDefinition()` [E: packages/coding-agent/src/core/tools/powershell.ts:64] [E: packages/coding-agent/src/core/tools/powershell.ts:65] [E: packages/coding-agent/src/core/tools/powershell.ts:66] [E: packages/coding-agent/src/core/tools/bash.ts:302] [E: packages/coding-agent/src/core/tools/bash.ts:303]。`createPowerShellToolDefinition(cwd, options)` 调用 `createShellToolDefinition(cwd, powershellToolConfig, { ...options, operations })` [E: packages/coding-agent/src/core/tools/powershell.ts:74] [E: packages/coding-agent/src/core/tools/powershell.ts:78]。`createPowerShellTool(cwd, options)` 将其交给 `wrapToolDefinition()`, 再 `Object.assign` 挂上 `promptSnippet` / `promptGuidelines` [E: packages/coding-agent/src/core/tools/powershell.ts:84] [E: packages/coding-agent/src/core/tools/powershell.ts:86] [E: packages/coding-agent/src/core/tools/powershell.ts:87]。

`PowerShellOperations`、`PowerShellSpawnContext`、`PowerShellSpawnHook`、`PowerShellToolDetails`、`PowerShellToolInput` 都是对应 `Bash*` 类型的别名 [E: packages/coding-agent/src/core/tools/powershell.ts:32] [E: packages/coding-agent/src/core/tools/powershell.ts:33] [E: packages/coding-agent/src/core/tools/powershell.ts:34] [E: packages/coding-agent/src/core/tools/powershell.ts:35] [E: packages/coding-agent/src/core/tools/powershell.ts:36]。`PowerShellToolOptions` 只 `Pick` `BashToolOptions` 的 `operations`、`exposeSessionEnvironment`、`spawnHook`, 不含 `commandPrefix` / `shellPath` [E: packages/coding-agent/src/core/tools/powershell.ts:38] [E: packages/coding-agent/src/core/tools/powershell.ts:39]。

## 2 用途定位

`powershell` 让模型在当前工作目录运行 PowerShell command, 返回合并后的 stdout/stderr; shared factory 的 description 写为 `Execute a PowerShell command...` 并说明按最后 `DEFAULT_MAX_LINES` 行或 `DEFAULT_MAX_BYTES / 1024` KB 截断 [E: packages/coding-agent/src/core/tools/powershell.ts:67] [E: packages/coding-agent/src/core/tools/bash.ts:304]。prompt snippet 是 `Execute PowerShell commands` [E: packages/coding-agent/src/core/tools/powershell.ts:28] [E: packages/coding-agent/src/core/tools/powershell.ts:69]。

产品文档将 `powershell` 定位为仅在原生 Windows 进程可用的可选 shell, 优先找 `pwsh.exe`（PATH 与 `%ProgramFiles%\PowerShell\7\pwsh.exe`）, 再回退 `powershell.exe`（PATH 与 `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`）, 启动参数为 `-NoProfile -NonInteractive -ExecutionPolicy Bypass -Command` [E: packages/coding-agent/docs/windows.md:37] [E: packages/coding-agent/docs/windows.md:41] [E: packages/coding-agent/docs/windows.md:44] [E: packages/coding-agent/src/utils/shell.ts:214] [E: packages/coding-agent/src/utils/shell.ts:222] [E: packages/coding-agent/src/utils/shell.ts:226] [E: packages/coding-agent/src/utils/shell.ts:230] [E: packages/coding-agent/src/utils/shell.ts:233]。`!` / `!!` 仍走 Bash, 不走本工具 [E: packages/coding-agent/docs/windows.md:56]。

`AgentSession.executeBash()` 是会话层直接 bash API, 没有对等的 `executePowerShell()`; 模型 tool call 进入 `createPowerShellToolDefinition().execute()` [E: packages/coding-agent/src/core/agent-session.ts:4124] [E: packages/coding-agent/src/core/tools/powershell.ts:78]。

## 3 输入 schema 表

`createShellToolDefinition()` 把 `parameters` 设为 `bashSchema`, `powershell` 与 `bash` 共用同一 TypeBox object [E: packages/coding-agent/src/core/tools/bash.ts:41] [E: packages/coding-agent/src/core/tools/bash.ts:307] [E: packages/coding-agent/src/core/tools/powershell.ts:78]。

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `command` | `string` | 是 | 无 | TypeBox `Type.String` | 要执行的 PowerShell command [E: packages/coding-agent/src/core/tools/bash.ts:42]。 |
| `timeout` | `number` | 否 | 无默认超时 | TypeBox `Type.Optional(Type.Number)`; local backend 要求 finite 且 `> 0`, 不超过 `MAX_TIMEOUT_MS` | 单位 seconds; `resolveTimeoutMs()` 转为毫秒并从 `spawn()` 返回时开始计时 [E: packages/coding-agent/src/core/tools/bash.ts:28] [E: packages/coding-agent/src/core/tools/bash.ts:30] [E: packages/coding-agent/src/core/tools/bash.ts:35] [E: packages/coding-agent/src/core/tools/bash.ts:43] [E: packages/coding-agent/src/core/tools/bash.ts:147]。 |

`commandPrefix` 不在 `PowerShellToolOptions` 或模型 schema 里 [E: packages/coding-agent/src/core/tools/powershell.ts:38] [E: packages/coding-agent/src/core/tools/powershell.ts:39]。本地 backend 在 `createLocalPowerShellOperations().exec` 中拼接 UTF-8 prefix 与可选 5.1 exit suffix [E: packages/coding-agent/src/core/tools/powershell.ts:56]。

### Session 环境与遥测退出

shared factory 默认 `exposeSessionEnvironment === true` [E: packages/coding-agent/src/core/tools/bash.ts:299]。`resolveSpawnContext()` 先清除旧 `PI_*` 变量, 再在 `exposeSessionEnvironment && ctx` 时重新写入 `PI_SESSION_ID`、`PI_SESSION_FILE`、`PI_PROVIDER`、`PI_MODEL`、`PI_REASONING_LEVEL` [E: packages/coding-agent/src/core/tools/bash.ts:243] [E: packages/coding-agent/src/core/tools/bash.ts:248] [E: packages/coding-agent/src/core/tools/bash.ts:250]。`powershell` 同样注入该 guideline, 环境变量文档也将这五个变量归给 `bash` 和 `powershell` 而非 `!`/`!!` [E: packages/coding-agent/src/core/tools/powershell.ts:29] [E: packages/coding-agent/docs/environment-variables.md:22] [E: packages/coding-agent/docs/environment-variables.md:49]。

本地 backend 还会设置 `POWERSHELL_TELEMETRY_OPTOUT: env.POWERSHELL_TELEMETRY_OPTOUT ?? "1"`, 让 PowerShell 7 (`pwsh`) 跳过启动遥测（节省每条命令约 25ms）; 若用户环境或 `spawnHook` 已显式设定则保留其值 [E: packages/coding-agent/src/core/tools/powershell.ts:54] [E: packages/coding-agent/src/core/tools/powershell.ts:58]。

## 4 输出 & 截断

成功、非零 exit（`isError: true` + `structuredContent`）、abort、timeout（含 `ShellTimeoutError.shellExit` 后台进程提示）全部复用 `createShellToolDefinition().execute()` [E: packages/coding-agent/src/core/tools/bash.ts:387] [E: packages/coding-agent/src/core/tools/bash.ts:428] [E: packages/coding-agent/src/core/tools/bash.ts:434] [E: packages/coding-agent/src/core/tools/bash.ts:463]。`outputSchema` 是 `bashOutputSchema`（含 `full_output_path` / `full_output_error`） [E: packages/coding-agent/src/core/tools/bash.ts:57] [E: packages/coding-agent/src/core/tools/bash.ts:308]。`PowerShellToolDetails` 是 `BashToolDetails`, 含可选 `truncation`、`fullOutputPath` 与 `fullOutputError` [E: packages/coding-agent/src/core/tools/powershell.ts:35] [E: packages/coding-agent/src/core/tools/bash.ts:70] [E: packages/coding-agent/src/core/tools/bash.ts:74]。

`powershell` 的 temp file prefix 是 `"pi-powershell"` [E: packages/coding-agent/src/core/tools/powershell.ts:71] [E: packages/coding-agent/src/core/tools/bash.ts:325]。截断常量为 2000 行 / 50KB, 三种 footer 与 100ms UI throttle 全部与 `bash` 共享 [E: packages/coding-agent/src/core/tools/truncate.ts:11] [E: packages/coding-agent/src/core/tools/truncate.ts:12] [E: packages/coding-agent/src/core/tools/bash.ts:355] [E: packages/coding-agent/src/core/tools/bash.ts:400]。TUI call 行提示符为 `PS>` [E: packages/coding-agent/src/core/tools/powershell.ts:68] [E: packages/coding-agent/src/core/tools/bash.ts:491]。

## 5 执行模式

`createShellToolDefinition()` 返回对象含 `outputSchema` 与 `constrainedSampling: { type: "json_schema", strict: "prefer" }`, 未设置 `executionMode` [E: packages/coding-agent/src/core/tools/bash.ts:301] [E: packages/coding-agent/src/core/tools/bash.ts:308] [E: packages/coding-agent/src/core/tools/bash.ts:309]。`wrapToolDefinition()` 原样转发 `executionMode` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:39]。agent-core `Agent` 默认 `toolExecution` 为 `"parallel"`, 仅在全局或单工具显式 `"sequential"` 时串行 [E: packages/agent/src/types.ts:517] [E: packages/agent/src/agent.ts:266] [E: packages/agent/src/agent-loop.ts:527]。因此 `powershell` 继承默认 parallel [I]。

## 6 注册与装配

在 `packages/coding-agent/src/core/tools/index.ts` 中, `ToolName` union 与 `allToolNames` 均包含 `"powershell"`, `ToolsOptions` 有 `powershell?: PowerShellToolOptions`, `createToolDefinition("powershell", ...)` / `createTool("powershell", ...)` 分别派发到对应工厂 [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:99] [E: packages/coding-agent/src/core/tools/index.ts:110] [E: packages/coding-agent/src/core/tools/index.ts:124] [E: packages/coding-agent/src/core/tools/index.ts:147]。

`createCodingToolDefinitions()` / `createCodingTools()` 只含 read/bash/edit/write, `createReadOnlyToolDefinitions()` / `createReadOnlyTools()` 只含 read/grep/find/ls, 均不含 `powershell` [E: packages/coding-agent/src/core/tools/index.ts:166] [E: packages/coding-agent/src/core/tools/index.ts:175] [E: packages/coding-agent/src/core/tools/index.ts:197] [E: packages/coding-agent/src/core/tools/index.ts:206]。`createAllToolDefinitions()` 与 `createAllTools()` 包含 `powershell` [E: packages/coding-agent/src/core/tools/index.ts:186] [E: packages/coding-agent/src/core/tools/index.ts:217]。

`AgentSession._buildRuntime()` 调用 `createAllToolDefinitions()` 时未传 `powershell` key, 默认 active set 为 `["read", "bash", "edit", "write"]` [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3903] [E: packages/coding-agent/src/core/agent-session.ts:3932]。`createAgentSession()` 回落 `DEFAULT_TOOL_NAMES`（同样不含 `powershell`）, 若 `settingsManager.getDefaultTools()` 配置了 `["read", "powershell", "edit", "write"]` 或 `["-bash", "+powershell"]` 则按该配置激活 [E: packages/coding-agent/src/core/sdk.ts:273] [E: packages/coding-agent/src/core/settings-manager.ts:87] [E: packages/coding-agent/src/core/settings-manager.ts:141] [E: packages/coding-agent/docs/windows.md:50] [E: packages/coding-agent/docs/windows.md:54]。

测试验证 `defaultTools: ["read", "powershell", "edit", "write"]` 会让 `getActiveToolNames()` 等于该列表且 system prompt 含 `- powershell: Execute PowerShell commands`, 而即使 active set 只有 `grep`/`find`, `getAllTools()` 仍列出 `powershell` [E: packages/coding-agent/test/default-tools-setting.test.ts:66] [E: packages/coding-agent/test/default-tools-setting.test.ts:73] [E: packages/coding-agent/test/default-tools-setting.test.ts:76] [E: packages/coding-agent/test/default-tools-setting.test.ts:77]。`buildSystemPrompt()` 依据 `selectedTools.includes("powershell")` 计算 `hasPowerShell` 写入文件操作指引 [E: packages/coding-agent/src/core/system-prompt.ts:116] [E: packages/coding-agent/src/core/system-prompt.ts:121] [E: packages/coding-agent/src/core/system-prompt.ts:122] [E: packages/coding-agent/src/core/system-prompt.ts:124]。CLI help 亦列出 `powershell` [E: packages/coding-agent/src/cli/args.ts:525]。

## 7 execute() 走读

1. 工厂优先使用 `options.operations`, 否则 `createLocalPowerShellOperations()` [E: packages/coding-agent/src/core/tools/powershell.ts:80]。
2. `createLocalPowerShellOperations()` 用 `cacheShellConfig(getPowerShellConfig)` 缓存找到的 PowerShell 可执行文件, 仅在文件消失后重新查找 [E: packages/coding-agent/src/core/tools/powershell.ts:43] [E: packages/coding-agent/src/utils/shell.ts:204]。
3. 对 Windows PowerShell 5.1（basename 为 `powershell.exe`）且命令不以反引号 `` ` `` 结尾时, 附加 `WINDOWS_POWERSHELL_EXIT_SUFFIX`, 避免重定向原生命令 stderr 产生的 `NativeCommandError*` 记录把 `exit 0` 变成 `exit 1`（`#8842`） [E: packages/coding-agent/src/core/tools/powershell.ts:24] [E: packages/coding-agent/src/core/tools/powershell.ts:48] [E: packages/coding-agent/src/core/tools/powershell.ts:49] [E: packages/coding-agent/src/core/tools/powershell.ts:50]。
4. 调用 `createLocalShellOperations("PowerShell", () => shellConfig).exec(...)`, 传入 `` `${UTF8_OUTPUT_PREFIX}${command}${suffix}` `` 以及默认注入 `POWERSHELL_TELEMETRY_OPTOUT="1"` 的 `env` [E: packages/coding-agent/src/core/tools/powershell.ts:17] [E: packages/coding-agent/src/core/tools/powershell.ts:55] [E: packages/coding-agent/src/core/tools/powershell.ts:56] [E: packages/coding-agent/src/core/tools/powershell.ts:58]。
5. `getPowerShellConfig()` 在非 Windows 上立即抛 `The powershell tool is only available on Windows.`; 在 Windows 上按 `pwsh.exe`（PATH → `%ProgramFiles%\PowerShell\7`）→ `powershell.exe`（PATH → `%SystemRoot%\System32\WindowsPowerShell\v1.0`）解析, 返回 `{ shell, args: [...POWERSHELL_ARGS] }` [E: packages/coding-agent/src/utils/shell.ts:218] [E: packages/coding-agent/src/utils/shell.ts:219] [E: packages/coding-agent/src/utils/shell.ts:222] [E: packages/coding-agent/src/utils/shell.ts:226] [E: packages/coding-agent/src/utils/shell.ts:230] [E: packages/coding-agent/src/utils/shell.ts:233] [E: packages/coding-agent/src/utils/shell.ts:241]。
6. `createLocalShellOperations()` 执行 `spawn()`, 合并 stdout/stderr, 并在超时/abort 时清理进程树 [E: packages/coding-agent/src/core/tools/bash.ts:134] [E: packages/coding-agent/src/core/tools/bash.ts:179] [E: packages/coding-agent/src/core/tools/bash.ts:180] [E: packages/coding-agent/src/core/tools/bash.ts:161]。

测试断言 `POWERSHELL_ARGS` 精确等于那五个参数, 并在 `win32` 上验证 UTF-8 输出 `héllo €` 与 `Bypass` 策略 [E: packages/coding-agent/test/powershell-tool.test.ts:83] [E: packages/coding-agent/test/powershell-tool.test.ts:84] [E: packages/coding-agent/test/powershell-tool.test.ts:93] [E: packages/coding-agent/test/powershell-tool.test.ts:97] [E: packages/coding-agent/test/powershell-tool.test.ts:98]。

## 8 设计动机·edge

- Thin wrapper: `powershell.ts` 只负责 config、UTF-8 prefix、5.1 exit suffix、`POWERSHELL_TELEMETRY_OPTOUT` 与 Windows shell resolver; 执行、截断、`structuredContent` 和 renderer 全部在 `bash.ts` [E: packages/coding-agent/src/core/tools/powershell.ts:64] [E: packages/coding-agent/src/core/tools/powershell.ts:78] [E: packages/coding-agent/src/core/tools/bash.ts:292]。
- 自定义 `operations` 不经过 `createLocalPowerShellOperations()`, 因此不会自动加 UTF-8 prefix、5.1 exit suffix 或 `POWERSHELL_TELEMETRY_OPTOUT=1` [E: packages/coding-agent/src/core/tools/powershell.ts:56] [E: packages/coding-agent/src/core/tools/powershell.ts:80]。
- Platform gate 在 `getPowerShellConfig()`, 不在 registry: 非 Windows 仍创建 `powershell` definition, 真正 `exec` 时才报错 [E: packages/coding-agent/src/core/tools/index.ts:186] [E: packages/coding-agent/src/utils/shell.ts:218]。
- Windows 查找缓存同样接受 Microsoft Store (MSIX) 应用执行别名, 因为 `shellPathExists()` 用 `accessSync(F_OK)` 而非 `existsSync()` [E: packages/coding-agent/src/utils/shell.ts:61] [E: packages/coding-agent/src/utils/shell.ts:63] [E: packages/coding-agent/src/utils/shell.ts:204]。
- Extension 事件有独立 `PowerShellToolCallEvent` / `PowerShellToolResultEvent`, `toolName` 字面量为 `"powershell"` [E: packages/coding-agent/src/core/extensions/types.ts:1268] [E: packages/coding-agent/src/core/extensions/types.ts:1348]。

## Sources

- packages/coding-agent/src/core/tools/powershell.ts
- packages/coding-agent/src/core/tools/bash.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/system-prompt.ts
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/core/settings-manager.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/core/tools/truncate.ts
- packages/coding-agent/src/utils/shell.ts
- packages/coding-agent/src/cli/args.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/docs/windows.md
- packages/coding-agent/docs/environment-variables.md
- packages/agent/src/agent.ts
- packages/agent/src/agent-loop.ts
- packages/agent/src/types.ts
- packages/coding-agent/test/powershell-tool.test.ts
- packages/coding-agent/test/default-tools-setting.test.ts

## 相关

- [surface.tools.bash](./bash.md): shared shell factory (`createShellToolDefinition` / `createLocalShellOperations` / `ShellToolConfig`) 的权威节点。
- [spine.tool-call-anatomy](../../spine/tool-call-anatomy.md): agent-core 如何准备、执行和回填 tool call。
- [subsys.coding-agent.output-truncation](../../subsystems/coding-agent/output-truncation.md): `OutputAccumulator`、`truncateTail()` 和 `output-files.ts` 共享截断机制。
- [ref.tools-catalog](../../reference/tools-catalog.md): 内置工具 ground truth catalog。
- [ref.coding-agent.env-vars](../../reference/env-vars.md): `PI_SESSION_*` 与模型环境变量目录。
