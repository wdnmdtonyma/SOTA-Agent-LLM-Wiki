---
id: ref.tools-catalog
title: 内置工具注册目录(8)
kind: catalog
tier: T3
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/tools/bash.ts
  - packages/coding-agent/src/core/tools/powershell.ts
  - packages/coding-agent/src/utils/shell.ts
  - packages/coding-agent/docs/windows.md
  - packages/coding-agent/src/core/tools/read.ts
  - packages/coding-agent/src/core/tools/edit.ts
  - packages/coding-agent/src/core/tools/write.ts
  - packages/coding-agent/src/core/tools/grep.ts
  - packages/coding-agent/src/core/tools/find.ts
  - packages/coding-agent/src/core/tools/ls.ts
  - packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
  - packages/coding-agent/src/core/experimental.ts
  - packages/coding-agent/test/builtin-tool-strict-mode.test.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/src/core/mcp-servers.ts
  - packages/coding-agent/src/cli/args.ts
  - packages/coding-agent/src/core/source-info.ts
  - packages/coding-agent/src/extensions/index.ts
  - packages/coding-agent/src/extensions/codemode/index.ts
  - packages/coding-agent/src/extensions/codemode/tool.ts
  - packages/coding-agent/src/extensions/tool-search/index.ts
  - packages/coding-agent/src/extensions/tool-search/tool.ts
  - packages/coding-agent/src/extensions/mcp/index.ts
  - packages/agent/src/types.ts
  - packages/agent/src/agent.ts
  - packages/durable/package.json
  - packages/durable/src/tools/index.ts
symbols:
  - ToolName
  - allToolNames
  - createAllToolDefinitions
  - createCodingToolDefinitions
  - createReadOnlyToolDefinitions
  - createAllTools
  - createCodingTools
  - createReadOnlyTools
  - createTool
  - createToolDefinition
evidence: explicit
status: verified
updated: cd9c7cd4bc
related:
  - surface.tools.bash
  - surface.tools.powershell
  - surface.tools.read
  - surface.tools.edit
  - surface.tools.write
  - surface.tools.grep
  - surface.tools.find
  - surface.tools.ls
  - subsys.coding-agent.tool-wrapper
  - subsys.durable.harness
---

> `ref.tools-catalog` 是 pi coding-agent 内置工具集的逐实例目录: 以 `packages/coding-agent/src/core/tools/index.ts` 为 ground truth, 列出 8 个 `ToolName`、preset、输入输出、`constrainedSampling`、`--tools`/`--exclude-tools` 通配与 `+name`/`-name` 增删语义, 以及与内置 replaceable 扩展和 `pi-durable` `./tools` 的边界。

## 能回答的问题

- pi 内置工具的完整 wire name 清单与 preset 矩阵是什么?
- 哪些工具默认带 `constrainedSampling` 与 `outputSchema`?
- `--tools` / `--exclude-tools` 的 `*` 通配与 `+name` / `-name` 增删规则如何工作?
- `ToolDefinition.reachesTools` 与 `directCallError` 如何影响工具目录与直接调用?
- `codemode`、`tool_search`、MCP 工具算不算 `ToolName`?
- `pi-durable` 的 `./tools`（含 `createPowerShellTool`）与 coding-agent 八工具 registry 是什么关系?

## Ground Truth

`ToolName` 是 `"read" | "bash" | "powershell" | "edit" | "write" | "grep" | "find" | "ls"`, `allToolNames` 是包含同一组 8 个 wire name 的 `Set<ToolName>` [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:96] [E: packages/coding-agent/src/core/tools/index.ts:99]。

- `constrainedSampling`: `read`、`bash`、`powershell`、`edit`、`write` 默认均为 `{ type: "json_schema", strict: "prefer" }`（无需 `PI_EXPERIMENTAL`, `experimental.ts` 仅剩 `areExperimentalFeaturesEnabled()`）; `grep`、`find`、`ls` 不设置该字段 [E: packages/coding-agent/src/core/tools/read.ts:247] [E: packages/coding-agent/src/core/tools/bash.ts:309] [E: packages/coding-agent/src/core/tools/powershell.ts:78] [E: packages/coding-agent/src/core/tools/edit.ts:155] [E: packages/coding-agent/src/core/tools/write.ts:56] [E: packages/coding-agent/src/core/experimental.ts:1] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:45] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:68] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:91]。
- `outputSchema`: `read`（`readOutputSchema`）、`bash` 与 `powershell`（共用 `bashOutputSchema`, 含 `full_output_path` / `full_output_error`）声明 `outputSchema`, 由 `wrapToolDefinition()` 原样转发 [E: packages/coding-agent/src/core/tools/read.ts:33] [E: packages/coding-agent/src/core/tools/read.ts:246] [E: packages/coding-agent/src/core/tools/bash.ts:57] [E: packages/coding-agent/src/core/tools/bash.ts:61] [E: packages/coding-agent/src/core/tools/bash.ts:308] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:36] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:37]。
- `executionMode`: 八个内置工具均未显式声明, 经 `wrapToolDefinition()` 原样转发并继承 agent-core 默认 `"parallel"` [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:39] [E: packages/agent/src/types.ts:517] [E: packages/agent/src/agent.ts:266]。

## 内置工具实例

| wire name | 工厂 / definition | preset | strict / outputSchema | 输入摘要 | 输出 details | 装配说明 | 源 path |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `read` | `createReadToolDefinition` / `createReadTool` [E: packages/coding-agent/src/core/tools/index.ts:121] [E: packages/coding-agent/src/core/tools/read.ts:232] [E: packages/coding-agent/src/core/tools/read.ts:371] | all / coding / read-only [E: packages/coding-agent/src/core/tools/index.ts:97] [E: packages/coding-agent/src/core/tools/index.ts:166] [E: packages/coding-agent/src/core/tools/index.ts:175] | `strict: "prefer"`, `readOutputSchema` [E: packages/coding-agent/src/core/tools/read.ts:246] [E: packages/coding-agent/src/core/tools/read.ts:247] | `path`（保留 `@` 与 Unicode 空格）、可选 `offset` / `limit`, 常规范围流式读取 [E: packages/coding-agent/src/core/tools/read.ts:14] [E: packages/coding-agent/src/core/tools/read.ts:271] [E: packages/coding-agent/src/core/tools/read.ts:311] | `truncation?`, `imageUnsupportedByModel?`; 图片 note 含文件名 [E: packages/coding-agent/src/core/tools/read.ts:40] [E: packages/coding-agent/src/core/tools/read.ts:46] [E: packages/coding-agent/src/core/tools/read.ts:296] | `_buildRuntime` 注入 `read: { autoResizeImages }` [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3902] | `packages/coding-agent/src/core/tools/read.ts` |
| `bash` | `createBashToolDefinition` / `createBashTool` [E: packages/coding-agent/src/core/tools/index.ts:123] [E: packages/coding-agent/src/core/tools/bash.ts:497] [E: packages/coding-agent/src/core/tools/bash.ts:504] | all / coding [E: packages/coding-agent/src/core/tools/index.ts:98] [E: packages/coding-agent/src/core/tools/index.ts:167] | `strict: "prefer"`, `bashOutputSchema` [E: packages/coding-agent/src/core/tools/bash.ts:308] [E: packages/coding-agent/src/core/tools/bash.ts:309] | `command`, 可选 `timeout` 秒（`spawn()` 返回后计时）; Windows Git Bash 用 `commandTransport: "env"` [E: packages/coding-agent/src/core/tools/bash.ts:41] [E: packages/coding-agent/src/core/tools/bash.ts:140] [E: packages/coding-agent/src/core/tools/bash.ts:147] | `truncation?`, `fullOutputPath?`, `fullOutputError?`; 非零返回 `isError: true` + `structuredContent` [E: packages/coding-agent/src/core/tools/bash.ts:70] [E: packages/coding-agent/src/core/tools/bash.ts:74] [E: packages/coding-agent/src/core/tools/bash.ts:463] | `_buildRuntime` 注入 `bash: { commandPrefix, shellPath }` [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3903] | `packages/coding-agent/src/core/tools/bash.ts` |
| `powershell` | `createPowerShellToolDefinition` / `createPowerShellTool` [E: packages/coding-agent/src/core/tools/index.ts:125] [E: packages/coding-agent/src/core/tools/powershell.ts:74] [E: packages/coding-agent/src/core/tools/powershell.ts:84] | all（不在 coding / read-only） [E: packages/coding-agent/src/core/tools/index.ts:99] [E: packages/coding-agent/src/core/tools/index.ts:186] | `strict: "prefer"`, `bashOutputSchema` [E: packages/coding-agent/src/core/tools/powershell.ts:78] [E: packages/coding-agent/src/core/tools/bash.ts:308] [E: packages/coding-agent/src/core/tools/bash.ts:309] | 与 `bash` 共用 schema; 本地加 UTF-8 prefix、5.1 exit suffix 与 `POWERSHELL_TELEMETRY_OPTOUT=1` [E: packages/coding-agent/src/core/tools/powershell.ts:17] [E: packages/coding-agent/src/core/tools/powershell.ts:49] [E: packages/coding-agent/src/core/tools/powershell.ts:58] | `PowerShellToolDetails` 即 `BashToolDetails`; temp prefix `"pi-powershell"` [E: packages/coding-agent/src/core/tools/powershell.ts:35] [E: packages/coding-agent/src/core/tools/powershell.ts:71] | 默认 active 不含, 仅原生 Windows 可用; 经 `defaultTools` 或 `--tools` 激活 [E: packages/coding-agent/src/core/agent-session.ts:3932] [E: packages/coding-agent/docs/windows.md:50] [E: packages/coding-agent/src/cli/args.ts:525] | `packages/coding-agent/src/core/tools/powershell.ts` |
| `edit` | `createEditToolDefinition` / `createEditTool` [E: packages/coding-agent/src/core/tools/index.ts:127] [E: packages/coding-agent/src/core/tools/edit.ts:142] [E: packages/coding-agent/src/core/tools/edit.ts:230] | all / coding [E: packages/coding-agent/src/core/tools/index.ts:100] [E: packages/coding-agent/src/core/tools/index.ts:168] | `strict: "prefer"`, 无 `outputSchema` [E: packages/coding-agent/src/core/tools/edit.ts:155] | `path`（`readCandidates` 入队 `withFileMutationQueues`）与 `edits[]` [E: packages/coding-agent/src/core/tools/edit.ts:30] [E: packages/coding-agent/src/core/tools/edit.ts:164] | `diff`, `patch`, `firstChangedLine?`（窗口化 diff, 保留未修改行换行符） [E: packages/coding-agent/src/core/tools/edit.ts:66] [E: packages/coding-agent/src/core/tools/edit.ts:203] [E: packages/coding-agent/src/core/tools/edit.ts:210] | `renderShell: "self"` 使用 `context.outputPad` [E: packages/coding-agent/src/core/tools/edit.ts:156] [E: packages/coding-agent/src/core/tools/renderers/edit.ts:202] | `packages/coding-agent/src/core/tools/edit.ts` |
| `write` | `createWriteToolDefinition` / `createWriteTool` [E: packages/coding-agent/src/core/tools/index.ts:129] [E: packages/coding-agent/src/core/tools/write.ts:43] [E: packages/coding-agent/src/core/tools/write.ts:94] | all / coding [E: packages/coding-agent/src/core/tools/index.ts:101] [E: packages/coding-agent/src/core/tools/index.ts:169] | `strict: "prefer"`, 无 `outputSchema` [E: packages/coding-agent/src/core/tools/write.ts:56] | `path`（原样 `resolveToCwd`）与 `content`, 经 `withFileMutationQueue` 建父目录并覆盖写 [E: packages/coding-agent/src/core/tools/write.ts:10] [E: packages/coding-agent/src/core/tools/write.ts:64] [E: packages/coding-agent/src/core/tools/write.ts:66] | `undefined` [E: packages/coding-agent/src/core/tools/write.ts:46] [E: packages/coding-agent/src/core/tools/write.ts:86] | 默认 active 包含 `"write"` [E: packages/coding-agent/src/core/agent-session.ts:3932] | `packages/coding-agent/src/core/tools/write.ts` |
| `grep` | `createGrepToolDefinition` / `createGrepTool` [E: packages/coding-agent/src/core/tools/index.ts:131] [E: packages/coding-agent/src/core/tools/grep.ts:85] [E: packages/coding-agent/src/core/tools/grep.ts:373] | all / read-only [E: packages/coding-agent/src/core/tools/index.ts:102] [E: packages/coding-agent/src/core/tools/index.ts:176] | unset / 无 `outputSchema` [E: packages/coding-agent/src/core/tools/grep.ts:90] | `pattern`, 可选 `path` / `glob` / `ignoreCase` / `literal` / `context` / `limit`; `rg --no-config --json --hidden --context` [E: packages/coding-agent/src/core/tools/grep.ts:20] [E: packages/coding-agent/src/core/tools/grep.ts:201] [E: packages/coding-agent/src/core/tools/grep.ts:207] | `truncation?`, `matchLimitReached?`, `linesTruncated?` [E: packages/coding-agent/src/core/tools/grep.ts:47] [E: packages/coding-agent/src/core/tools/grep.ts:50] | 默认 active 不含, read-only preset 包含 [E: packages/coding-agent/src/core/agent-session.ts:3932] | `packages/coding-agent/src/core/tools/grep.ts` |
| `find` | `createFindToolDefinition` / `createFindTool` [E: packages/coding-agent/src/core/tools/index.ts:133] [E: packages/coding-agent/src/core/tools/find.ts:71] [E: packages/coding-agent/src/core/tools/find.ts:380] | all / read-only [E: packages/coding-agent/src/core/tools/index.ts:103] [E: packages/coding-agent/src/core/tools/index.ts:177] | unset / 无 `outputSchema` [E: packages/coding-agent/src/core/tools/find.ts:76] | `pattern`, 可选 `path` / `limit`（默认 1000）; `fd`（Windows 路径模式用 `minimatch`） [E: packages/coding-agent/src/core/tools/find.ts:26] [E: packages/coding-agent/src/core/tools/find.ts:42] [E: packages/coding-agent/src/core/tools/find.ts:242] | `truncation?`, `resultLimitReached?` [E: packages/coding-agent/src/core/tools/find.ts:44] [E: packages/coding-agent/src/core/tools/find.ts:46] | 默认 active 不含, `customOps?.glob` 可替换 `fd` [E: packages/coding-agent/src/core/tools/find.ts:131] | `packages/coding-agent/src/core/tools/find.ts` |
| `ls` | `createLsToolDefinition` / `createLsTool` [E: packages/coding-agent/src/core/tools/index.ts:135] [E: packages/coding-agent/src/core/tools/ls.ts:53] [E: packages/coding-agent/src/core/tools/ls.ts:186] | all / read-only [E: packages/coding-agent/src/core/tools/index.ts:104] [E: packages/coding-agent/src/core/tools/index.ts:178] | unset / 无 `outputSchema` [E: packages/coding-agent/src/core/tools/ls.ts:58] | 可选 `path` / `limit`（默认 500, 下限 clamp 为 1） [E: packages/coding-agent/src/core/tools/ls.ts:10] [E: packages/coding-agent/src/core/tools/ls.ts:22] [E: packages/coding-agent/src/core/tools/ls.ts:95] | `truncation?`, `entryLimitReached?` [E: packages/coding-agent/src/core/tools/ls.ts:24] [E: packages/coding-agent/src/core/tools/ls.ts:26] | 默认 active 不含, read-only preset 包含 [E: packages/coding-agent/src/core/agent-session.ts:3932] | `packages/coding-agent/src/core/tools/ls.ts` |

## Preset Matrix

| preset / API | 返回形态 | 工具 |
| --- | --- | --- |
| `allToolNames` | `Set<ToolName>` | `read`, `bash`, `powershell`, `edit`, `write`, `grep`, `find`, `ls` [E: packages/coding-agent/src/core/tools/index.ts:96] [E: packages/coding-agent/src/core/tools/index.ts:99] |
| `createCodingToolDefinitions` / `createCodingTools` | `ToolDef[]` / `AgentTool[]` | `read`, `bash`, `edit`, `write` [E: packages/coding-agent/src/core/tools/index.ts:164] [E: packages/coding-agent/src/core/tools/index.ts:195] |
| `createReadOnlyToolDefinitions` / `createReadOnlyTools` | `ToolDef[]` / `AgentTool[]` | `read`, `grep`, `find`, `ls` [E: packages/coding-agent/src/core/tools/index.ts:173] [E: packages/coding-agent/src/core/tools/index.ts:204] |
| `createAllToolDefinitions` / `createAllTools` | `Record<ToolName, ToolDef \| AgentTool>` | 全部 8 个工具 [E: packages/coding-agent/src/core/tools/index.ts:182] [E: packages/coding-agent/src/core/tools/index.ts:213] |

## 装配与 `--tools` / `--exclude-tools` 匹配规则

`AgentSession._buildRuntime()` 默认调用 `createAllToolDefinitions()` 创建 8 个 built-in definitions, 标上 `builtin:` 前缀（`BUILTIN_PATH_PREFIX`）, 并由 `wrapRegisteredTools()` 包装进 `_toolRegistry`; 无 override 时默认 active 为 `["read", "bash", "edit", "write"]` [E: packages/coding-agent/src/core/agent-session.ts:3799] [E: packages/coding-agent/src/core/agent-session.ts:3828] [E: packages/coding-agent/src/core/agent-session.ts:3840] [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3932] [E: packages/coding-agent/src/core/source-info.ts:29]。

CLI `--tools`（`-t`）/ SDK `options.tools` 与 `--exclude-tools`（`-xt`）/ SDK `options.excludeTools` 支持 `*` 通配与 `+name`/`-name` 增删 [E: packages/coding-agent/src/cli/args.ts:195] [E: packages/coding-agent/src/cli/args.ts:206] [E: packages/coding-agent/src/cli/args.ts:371] [E: packages/coding-agent/src/cli/args.ts:373] [E: packages/coding-agent/src/cli/args.ts:374] [E: packages/coding-agent/src/cli/args.ts:457] [E: packages/coding-agent/src/cli/args.ts:460] [E: packages/coding-agent/src/cli/args.ts:463]:

1. `getToolListError()` 禁止混用普通名与 `+name`/`-name`, 且 `+name`/`-name` 只接受精确工具名（不接受 `*`） [E: packages/coding-agent/src/core/settings-manager.ts:90] [E: packages/coding-agent/src/core/settings-manager.ts:99] [E: packages/coding-agent/src/core/sdk.ts:271]。
2. 全为 `+name`/`-name` 时**不是** allowlist（`allowedToolNames` 保持 `undefined`, 除非 `noTools === "all"`）, 而是经 `applyToolModifiers()` 在 `defaultToolNames`（`defaultTools` 设置或 `DEFAULT_TOOL_NAMES`）上按序增删 [E: packages/coding-agent/src/core/settings-manager.ts:87] [E: packages/coding-agent/src/core/settings-manager.ts:112] [E: packages/coding-agent/src/core/sdk.ts:273] [E: packages/coding-agent/src/core/sdk.ts:276] [E: packages/coding-agent/src/core/sdk.ts:277] [E: packages/coding-agent/src/core/sdk.ts:278]。
3. 普通列表作为 allowlist, 经 `createToolNameMatcher()` 支持精确名与 `*` 通配（如 `mcp__radius__*`）; 若不含 `mcp__` 条目且非空, MCP 工具继续保持注册供 `codemode` / `tool_search` 调用 [E: packages/coding-agent/src/core/mcp-servers.ts:28] [E: packages/coding-agent/src/core/sdk.ts:88] [E: packages/coding-agent/src/core/agent-session.ts:563] [E: packages/coding-agent/src/core/agent-session.ts:1704]。
4. `excludeTools` / `--exclude-tools` 同样经 `createToolNameMatcher()` 支持 `*` 通配, 在最终结果上过滤（包含 MCP 工具） [E: packages/coding-agent/src/core/sdk.ts:93] [E: packages/coding-agent/src/core/sdk.ts:283] [E: packages/coding-agent/src/core/sdk.ts:284] [E: packages/coding-agent/src/core/sdk.ts:285] [E: packages/coding-agent/src/core/agent-session.ts:567] [E: packages/coding-agent/src/core/agent-session.ts:1702]。
5. `defaultTools` 设置也支持跨层合并与 `+name`/`-name` 修改（`mergeDefaultTools` / `resolveDefaultTools`） [E: packages/coding-agent/src/core/settings-manager.ts:128] [E: packages/coding-agent/src/core/settings-manager.ts:139] [E: packages/coding-agent/src/core/settings-manager.ts:145] [E: packages/coding-agent/src/core/settings-manager.ts:1363]。

此外, `ToolDefinition` 新增两个影响目录与调用路由的可选元数据: `reachesTools(input)`（透传至 `AgentSession.getAllTools()`）与 `directCallError(toolName, loadout)`（挂接至 `this.agent.missingToolError`） [E: packages/coding-agent/src/core/extensions/types.ts:667] [E: packages/coding-agent/src/core/extensions/types.ts:693] [E: packages/coding-agent/src/core/agent-session.ts:743] [E: packages/coding-agent/src/core/agent-session.ts:1663]。

## 内置 replaceable 扩展(不在 `ToolName`)

`packages/coding-agent/src/extensions/index.ts` 的 `builtInExtensions` 注册 `llama.cpp`（不可替换）及三个 `replaceable: true` 内置扩展: `codemode`（`CODEMODE_TOOL_NAME = "codemode"`, `defaultActive: false`）、`tool-search`（`TOOL_SEARCH_TOOL_NAME = "tool_search"`, `defaultActive: false`）、`mcp`（动态注册 server 与资源工具） [E: packages/coding-agent/src/extensions/index.ts:7] [E: packages/coding-agent/src/extensions/index.ts:8] [E: packages/coding-agent/src/extensions/index.ts:11] [E: packages/coding-agent/src/extensions/index.ts:12] [E: packages/coding-agent/src/extensions/index.ts:13] [E: packages/coding-agent/src/extensions/codemode/index.ts:42] [E: packages/coding-agent/src/extensions/codemode/index.ts:53] [E: packages/coding-agent/src/extensions/codemode/tool.ts:48] [E: packages/coding-agent/src/extensions/tool-search/index.ts:14] [E: packages/coding-agent/src/extensions/tool-search/tool.ts:17] [E: packages/coding-agent/src/extensions/mcp/index.ts:475]。

## 与 durable `./tools` 的边界

`@earendil-works/pi-durable` 通过 package export `./tools`（`packages/durable/src/tools/index.ts`）导出另一套面向 Harness 执行环境的可复用工具工厂 [E: packages/durable/package.json:39] [E: packages/durable/src/tools/index.ts:1]:

- 导出工厂: `createReadTool`、`createWriteTool`、`createEditTool`、`createBashTool`、`createPowerShellTool`（现已包含 PowerShell 工厂与 `PowerShellToolInput` / `PowerShellToolOptions`）、以及图片处理工具 `DEFAULT_IMAGE_LIMITS` / `imageLimits` [E: packages/durable/src/tools/index.ts:12] [E: packages/durable/src/tools/index.ts:13] [E: packages/durable/src/tools/index.ts:14] [E: packages/durable/src/tools/index.ts:15] [E: packages/durable/src/tools/index.ts:18] [E: packages/durable/src/tools/index.ts:20] [E: packages/durable/src/tools/index.ts:23] [E: packages/durable/src/tools/index.ts:26] [E: packages/durable/src/tools/index.ts:27]。
- `createCodingTools(options)` 与预建常量 `CodingTools` 仍仅安装 `read`、`write`、`edit`、`bash` 四个工具（`powershell` 需显式通过 `createPowerShellTool()` 添加）, 也不包含 `grep` / `find` / `ls`, 且不会自动安装 [E: packages/durable/src/tools/index.ts:34] [E: packages/durable/src/tools/index.ts:41] [E: packages/durable/src/tools/index.ts:46]。

## Sources

- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/tools/bash.ts
- packages/coding-agent/src/core/tools/powershell.ts
- packages/coding-agent/src/utils/shell.ts
- packages/coding-agent/docs/windows.md
- packages/coding-agent/src/core/tools/read.ts
- packages/coding-agent/src/core/tools/edit.ts
- packages/coding-agent/src/core/tools/write.ts
- packages/coding-agent/src/core/tools/grep.ts
- packages/coding-agent/src/core/tools/find.ts
- packages/coding-agent/src/core/tools/ls.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/core/experimental.ts
- packages/coding-agent/test/builtin-tool-strict-mode.test.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/core/settings-manager.ts
- packages/coding-agent/src/core/mcp-servers.ts
- packages/coding-agent/src/cli/args.ts
- packages/coding-agent/src/core/source-info.ts
- packages/coding-agent/src/extensions/index.ts
- packages/coding-agent/src/extensions/codemode/index.ts
- packages/coding-agent/src/extensions/codemode/tool.ts
- packages/coding-agent/src/extensions/tool-search/index.ts
- packages/coding-agent/src/extensions/tool-search/tool.ts
- packages/coding-agent/src/extensions/mcp/index.ts
- packages/agent/src/types.ts
- packages/agent/src/agent.ts
- packages/durable/package.json
- packages/durable/src/tools/index.ts

## 相关

- [surface.tools.bash](../surface/tools/bash.md): bash 单工具节点。
- [surface.tools.powershell](../surface/tools/powershell.md): powershell 单工具节点。
- [surface.tools.read](../surface/tools/read.md): read 单工具节点。
- [surface.tools.edit](../surface/tools/edit.md): edit 单工具节点。
- [surface.tools.write](../surface/tools/write.md): write 单工具节点。
- [surface.tools.grep](../surface/tools/grep.md): grep 单工具节点。
- [surface.tools.find](../surface/tools/find.md): find 单工具节点。
- [surface.tools.ls](../surface/tools/ls.md): ls 单工具节点。
- [subsys.coding-agent.tool-wrapper](../subsystems/coding-agent/tool-wrapper.md): `ToolDefinition` 与 `AgentTool` 的适配子系统。
- [subsys.durable.harness](../subsystems/durable/harness.md): `pi-durable` Harness 与 `./tools` 可复用执行层。
