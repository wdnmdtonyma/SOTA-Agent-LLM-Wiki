---
id: ref.tool-catalog
title: 内置与官方插件工具全量目录
kind: catalog
tier: T3
v: v2
source:
  - packages/core/src/plugin/internal.ts
  - packages/core/src/codemode/tool.ts
  - packages/core/src/tool/mcp.ts
  - packages/core/src/plugin/plan.ts
  - packages/core/src/plugin/goal.ts
  - packages/core/src/plugin/provider/opencode-watches.ts
  - packages/core/src/tool/plugin/
  - packages/plugin-browser/src/tools.ts
  - packages/plugin-browser/src/rpc.ts
symbols:
  - PluginInternal.list
  - CodeModeTool.create
  - BrowserTools.register
  - Browser.Operations
  - OpenCodeTools.Plugin
  - ArtifactTools.Plugin
  - AutomationTools.Plugin
  - MachineTools.Plugin
  - CrossSessionTools.Plugin
  - SessionSearchTools.Plugin
  - SessionInterruptTool.Plugin
  - McpEventTools.Plugin
  - McpResourceTools.Plugin
  - ReadTool.Plugin
  - EditTool.Plugin
  - WriteTool.Plugin
  - PatchTool.Plugin
  - ShellTool.Plugin
  - GlobTool.Plugin
  - GrepTool.Plugin
  - QuestionTool.Plugin
  - SkillTool.Plugin
  - SubagentTool.Plugin
  - TodoTool.Plugin
  - WebSearchTool.Plugin
  - CancelTool.Plugin
  - CdTool.Plugin
  - ClassifyTool.Plugin
  - ImageGenerateTool.Plugin
  - VideoGenerateTool.Plugin
  - CodeModeAgentsPlugin.Plugin
related:
  - subsys.tools.v2
  - subsys.tools.codemode
  - ref.tool-interface
  - ref.permission-actions
  - tool.execute
  - tool.browser
  - tool.mcp-tools
  - tool.opencode
  - tool.plan-goal
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本目录逐项枚举 OpenCode `b1bb6ba41f`（v2.6.7）所有静态声明的内置工具、内部 Provider 插件工具与官方浏览器插件工具，共计 **96** 个工具（`1` 个动态 `execute` + `47` 个 `core/src/tool/plugin/` 工具 + `4` 个 `console_watch.*` 工具 + `44` 个 `browser.*` 操作），外加运行时动态发现的 MCP 工具；同时确认 `PlanPlugin` 与 `GoalPlugin` 注册 **0** 个工具。

## 能回答的问题

- OpenCode 2.6.7 一共有多少个内置工具、多少个命名空间与多少个浏览器操作？
- 每个工具的有效直调名（`effectiveName`）、Code Mode 路径、权限动作（`permission`）、`codemode` 配置、门控条件与核心输入/输出字段是什么？
- `PlanPlugin`、`GoalPlugin` 与 `CodeModeAgentsPlugin` 分别注册了哪些工具？

## 总量统计

| 来源 | 工具数 | 命名空间描述注册 |
|---|---|---|
| `packages/core/src/codemode/tool.ts`（动态 `execute` 编排器） | **1** | — |
| `packages/core/src/tool/plugin/*.ts`（由 `PluginInternal` `pre` 挂载） | **47** | `automation`、`machine`、`opencode` |
| `packages/core/src/plugin/provider/opencode-watches.ts`（由 `ProviderPlugins` 挂载） | **4** | `console_watch` |
| `packages/plugin-browser/src/tools.ts` + `rpc.ts`（由 `PluginInternal` `post` 挂载） | **44** | `browser` |
| `packages/core/src/plugin/plan.ts`（`PlanPlugin`） | **0** | 仅更新 `plan` Agent 与挂 `execute.after` 钩子 [E: packages/core/src/plugin/plan.ts:27-47] |
| `packages/core/src/plugin/goal.ts`（`GoalPlugin`） | **0** | 仅注册 `/goal` 斜杠命令与挂 `experimental.{idle,step}` 钩子 [E: packages/core/src/plugin/goal.ts:420-423] |
| `packages/core/src/tool/mcp.ts`（动态 MCP 工具） | **N**（运行时发现） | 命名空间 = `normalizedName(server)` [E: packages/core/src/tool/mcp.ts:28-30] |
| **静态声明合计** | **96** | **5 个显式描述的顶层命名空间**（另有嵌套 `opencode.session` 及 `browser.{tabs,files,network,trace,cpu,heap}` 子路径） |

> 注：`packages/core/src/tool/plugin/codemode-agents.ts:813` 注册的是名为 `Code Mode agents` 的 **Skill**（`skills.transform`），不是工具；`packages/core/src/tool/plugin/automation.ts:192` 注册的是 `/automation` **Command**，不是工具。

## 1. Code Mode 编排工具（1）

| 有效名 / 路径 | 权限 | Freeform | 输入字段 | 输出字段 | 门控与说明 | 源 |
|---|---|---|---|---|---|---|
| `execute` | `execute` | `{ type: "text", field: "code" }` | `code`（必填）；`full_codemode` 追加 `timeout?`、`background?` | `{ output, toolCalls[], error?, files[] }` | `PermissionPolicy` 允许 `"execute"` 时动态构造并挂在直调工具表末尾 | [E: packages/core/src/codemode/tool.ts:67-72] [E: packages/core/src/codemode/tool.ts:286-295] [E: packages/core/src/codemode/tool.ts:1092-1104] |

## 2. Core 内置工具插件（47）

### 2.1 文件与代码操作（6）

| 有效名 | Code Mode | 权限 | Freeform | 门控 / 隐藏策略 | 输入字段 | 输出类型 | 源 |
|---|---|---|---|---|---|---|---|
| `read` | `full_codemode`: `{ pinned: true, idempotent: true }`；否则 `false` | `read`（默认） | — | 无 | `path`, `offset?`, `limit?` | `ReadToolFileSystem.Output` | [E: packages/core/src/tool/plugin/read.ts:19-28] [E: packages/core/src/tool/plugin/read.ts:59-66] |
| `edit` | `full_codemode`: `{ pinned: true }`；否则 `false` | `"edit"` | — | `usesPatch(model)` 时隐藏 | `path`, `oldString`, `newString`, `replaceAll?` | `Schema.String` | [E: packages/core/src/tool/plugin/edit.ts:22-34] [E: packages/core/src/tool/plugin/edit.ts:292-307] |
| `write` | `full_codemode`: `{ pinned: true }`；否则 `false` | `"edit"` | — | `usesPatch(model)` 时隐藏 | `path`, `content` | `Schema.String` | [E: packages/core/src/tool/plugin/write.ts:18-25] [E: packages/core/src/tool/plugin/write.ts:41-56] |
| `patch` | `full_codemode`: `{ pinned: true }`；否则 `false` | `"edit"` | `{ type: "lark", grammar: GRAMMAR }` | 非 `usesPatch(model)` 时隐藏 | `patchText` | `Record<string, never>` | [E: packages/core/src/tool/plugin/patch.ts:23-29] [E: packages/core/src/tool/plugin/patch.ts:62-77] |
| `glob` | `false` | `glob`（默认） | — | `fullCodeMode` 时隐藏 | `pattern`, `path?`, `hidden?`, `limit?` | `FileSystem.Entry[]` | [E: packages/core/src/tool/plugin/glob.ts:18-31] [E: packages/core/src/tool/plugin/glob.ts:56] |
| `grep` | `false` | `grep`（默认） | — | `fullCodeMode` 时隐藏 | `pattern`, `path?`, `include?`, `literal?`, `caseSensitive?`, `limit?` | `FileSystem.Match[]` | [E: packages/core/src/tool/plugin/grep.ts:19-43] [E: packages/core/src/tool/plugin/grep.ts:93] |

### 2.2 Shell、环境、检索与交互（9）

| 有效名 | Code Mode | 门控条件 | 输入字段 | 输出类型 | 源 |
|---|---|---|---|---|---|
| `shell` | `full_codemode`: `{ pinned: true, input: CodeModePersistentInput }`；否则 `false` | 无 | `command`, `workdir?`, `timeout?`, `background?`（及 persistent marker） | `StructuredOutput`（含可选 `shellID`） | [E: packages/core/src/tool/plugin/shell.ts:75-103] [E: packages/core/src/tool/plugin/shell.ts:905-920] |
| `cd` | `true` | `Flag.enabled("machines")` | `path: string \| null` | `{ cwd, environment }` | [E: packages/core/src/tool/plugin/cd.ts:13-28] [E: packages/core/src/tool/plugin/cd.ts:35-43] |
| `cancel` | `false` | `flags.current().full_codemode.enabled` | `ids: string[]`（非空） | `Schema.String` | [E: packages/core/src/tool/plugin/cancel.ts:16-19] [E: packages/core/src/tool/plugin/cancel.ts:92-98] |
| `question` | `false` | 无 | `questions: Question.Prompt[]`（非空） | `{ answers: Question.Answer[] }` | [E: packages/core/src/tool/plugin/question.ts:24-28] [E: packages/core/src/tool/plugin/question.ts:57-62] |
| `skill` | `false` | 无 | `id: Skill.ID` | `{ directory, content }` | [E: packages/core/src/tool/plugin/skill.ts:12-16] [E: packages/core/src/tool/plugin/skill.ts:39-44] |
| `subagent` | `false` | 无 | `agent`, `description`, `prompt`, `model?`, `sessionID?` | `{ sessionID, status: "running", output }` | [E: packages/core/src/tool/plugin/subagent.ts:31-50] [E: packages/core/src/tool/plugin/subagent.ts:75-80] |
| `todowrite` | `false` | `flags.current().todo.enabled` | `todos: { content, status }[]` | `{ todos }` | [E: packages/core/src/tool/plugin/todo.ts:12-25] [E: packages/core/src/tool/plugin/todo.ts:47-57] |
| `websearch` | `full_codemode`: `{ pinned: true, idempotent: true }`；否则 `false` | `!input.websearch` 时隐藏 | `query` | `{ url, title, published, content }[]` | [E: packages/core/src/tool/plugin/websearch.ts:27-36] [E: packages/core/src/tool/plugin/websearch.ts:49-57] |
| `structured_output` | `false` | `Flag.enabled("codemode_agents")`（且仅向带 schema 的 `agent()` 子会话暴露） | `{ type: "object" }`（运行时校验子会话 schema） | — | [E: packages/core/src/tool/plugin/codemode-agents.ts:63] [E: packages/core/src/tool/plugin/codemode-agents.ts:97-103] [E: packages/core/src/tool/plugin/codemode-agents.ts:131-135] |

### 2.3 多模态与分类（3）

| 有效名 | Code Mode | 门控条件 | 输入字段 | 输出类型 | 源 |
|---|---|---|---|---|---|
| `classify` | `true` | `MediaModel.observeAvailability`（存在 `decision` 模型） | `input`, `questions[]`, `model?` | `Record<string, Answer>` | [E: packages/core/src/tool/plugin/classify.ts:48-95] [E: packages/core/src/tool/plugin/classify.ts:121-131] |
| `generate_image` | `{ pinned: true }` | 存在 `image` 模型且配置 `imageGenerate !== false` | `Input`（提示词、尺寸/模型/路径等） | `Schema.String` | [E: packages/core/src/tool/plugin/image-generate.ts:29] [E: packages/core/src/tool/plugin/image-generate.ts:216-226] |
| `generate_video` | `{ pinned: true }` | 存在 `video` 模型且配置 `videoGenerate !== false` | `Input`（提示词、aspect/duration/model/path 等） | `Schema.String` | [E: packages/core/src/tool/plugin/video-generate.ts:25] [E: packages/core/src/tool/plugin/video-generate.ts:307-317] |

### 2.4 `opencode` 与 `opencode.session` 命名空间（18）

命名空间 `opencode` 在 `packages/core/src/tool/plugin/opencode.ts:121` 注册描述。

| 有效名 | Code Mode 路径 | Code Mode 配置 | 权限 | 门控条件 | 输入 / 输出摘要 | 源 |
|---|---|---|---|---|---|---|
| `opencode_artifact_create` | `tools.opencode.artifact_create` | `true` | 默认 | `flags.current().artifacts.enabled` | `title`, `files`/`directory` → `Artifact.Info` | [E: packages/core/src/tool/plugin/artifact.ts:205-212] |
| `opencode_artifact_read` | `tools.opencode.artifact_read` | `{ idempotent: true }` | 默认 | `flags.current().artifacts.enabled` | `id` → `Artifact.Content` | [E: packages/core/src/tool/plugin/artifact.ts:239-245] |
| `opencode_artifact_update` | `tools.opencode.artifact_update` | `true` | 默认 | `flags.current().artifacts.enabled` | `id`, `title?`, `files`/`directory` → `Artifact.Info` | [E: packages/core/src/tool/plugin/artifact.ts:261-267] |
| `opencode_artifact_delete` | `tools.opencode.artifact_delete` | `true` | 默认 | `flags.current().artifacts.enabled` | `id` → `{ id, deleted }` | [E: packages/core/src/tool/plugin/artifact.ts:288-293] |
| `opencode_list_mcp_events` | `tools.opencode.list_mcp_events` | `{ idempotent: true }` | 默认 | 无 | `Input` → `{ events: EventType[] }` | [E: packages/core/src/tool/plugin/mcp-events.ts:33-40] |
| `opencode_list_mcp_resources` | `tools.opencode.list_mcp_resources` | `{ idempotent: true }` | 默认 | 无 | `Input` → resources 列表 | [E: packages/core/src/tool/plugin/mcp-resource.ts:21-31] |
| `opencode_read_mcp_resource` | `tools.opencode.read_mcp_resource` | `{ idempotent: true }` | 默认 | 无 | `Input` → `Mcp.ResourceContent` | [E: packages/core/src/tool/plugin/mcp-resource.ts:58-71] |
| `opencode_worktree_create` | `tools.opencode.worktree_create` | `{ pinned: true }` | 默认 | `environment.local` | `name` → `Worktree.Info` | [E: packages/core/src/tool/plugin/opencode.ts:148] [E: packages/core/src/tool/plugin/opencode.ts:188-193] |
| `opencode_worktree_list` | `tools.opencode.worktree_list` | `{ pinned: true, idempotent: true }` | 默认 | `environment.local` | `{}` → `{ worktrees }` | [E: packages/core/src/tool/plugin/opencode.ts:202-207] |
| `opencode_worktree_remove` | `tools.opencode.worktree_remove` | `{ pinned: true }` | `"edit"` | `environment.local` | `directory`, `force?` → `{ directory, removed }` | [E: packages/core/src/tool/plugin/opencode.ts:217-223] |
| `opencode_models` | `tools.opencode.models` | `{ idempotent: true }` | 默认 | 无 | `query?`, `provider?`, `type?`, `all?`, `limit?`, `offset?` → `{ total, next, providers }` | [E: packages/core/src/tool/plugin/opencode.ts:49-96] [E: packages/core/src/tool/plugin/opencode.ts:251-257] |
| `opencode_session_rename` | `tools.opencode.session.rename` | `true` | 默认 | 无 | `sessionID?`, `title` → `{ sessionID, title }` | [E: packages/core/src/tool/plugin/opencode.ts:18-23] [E: packages/core/src/tool/plugin/opencode.ts:126-132] |
| `opencode_session_move` | `tools.opencode.session.move` | `{ pinned: true }` | 默认 | `environment.local` | `sessionID?`, `directory` → `{ sessionID, directory }` | [E: packages/core/src/tool/plugin/opencode.ts:25-32] [E: packages/core/src/tool/plugin/opencode.ts:149-155] |
| `opencode_session_create` | `tools.opencode.session.create` | `{ pinned: true }` | 默认 | `environment.local` | `title?`, `directory?`, `agent?`, `model?`, `prompt?` → `{ sessionID, directory }` | [E: packages/core/src/tool/plugin/cross-session.ts:25-36] [E: packages/core/src/tool/plugin/cross-session.ts:89-96] |
| `opencode_session_prompt` | `tools.opencode.session.prompt` | `true` | 默认 | `environment.local` | `sessionID`, `text`, `queue?` → `{ delivered }` | [E: packages/core/src/tool/plugin/cross-session.ts:38-42] [E: packages/core/src/tool/plugin/cross-session.ts:130-136] |
| `opencode_session_interrupt` | `tools.opencode.session.interrupt` | `true` | 默认 | 无 | `sessionID` → `Schema.String` | [E: packages/core/src/tool/plugin/session-interrupt.ts:10] [E: packages/core/src/tool/plugin/session-interrupt.ts:33-38] |
| `opencode_session_search` | `tools.opencode.session.search` | `{ idempotent: true }` | 默认 | `flags.current().sqlite_fts.enabled` | `query?`, `scope?`, ... → `SessionSearch.SearchOutput` | [E: packages/core/src/tool/plugin/session-search.ts:66-78] |
| `opencode_session_read` | `tools.opencode.session.read` | `{ idempotent: true }` | 默认 | `flags.current().sqlite_fts.enabled` | `sessionID`, `messageID?`, ... → `SessionSearch.ReadOutput` | [E: packages/core/src/tool/plugin/session-search.ts:87-93] |

### 2.5 `automation` 命名空间（6）

命名空间 `automation` 在 `packages/core/src/tool/plugin/automation.ts:91` 注册；整体受 `environment.id === Environment.localID` 与配置 `automations !== false` 门控 [E: packages/core/src/tool/plugin/automation.ts:56] [E: packages/core/src/tool/plugin/automation.ts:67] [E: packages/core/src/tool/plugin/automation.ts:90]。

| 有效名 | Code Mode 路径 | Code Mode 配置 | 输入 / 输出摘要 | 源 |
|---|---|---|---|---|
| `automation_create` | `tools.automation.create` | `true` | `Automation.Request` → `View` | [E: packages/core/src/tool/plugin/automation.ts:96-102] |
| `automation_update` | `tools.automation.update` | `true` | `{ id, ...Automation.Update }` → `View` | [E: packages/core/src/tool/plugin/automation.ts:108-113] |
| `automation_list` | `tools.automation.list` | `{ idempotent: true }` | `{}` → `{ now, automations }` | [E: packages/core/src/tool/plugin/automation.ts:130-135] |
| `automation_pause` | `tools.automation.pause` | `true` | `{ id }` → `View` | [E: packages/core/src/tool/plugin/automation.ts:147-152] |
| `automation_resume` | `tools.automation.resume` | `true` | `{ id }` → `View` | [E: packages/core/src/tool/plugin/automation.ts:160-166] |
| `automation_delete` | `tools.automation.delete` | `true` | `{ id }` → `{ id, removed }` | [E: packages/core/src/tool/plugin/automation.ts:174-179] |

### 2.6 `machine` 命名空间（5）

命名空间 `machine` 在 `packages/core/src/tool/plugin/machine.ts:196` 注册；整体受 `Flag.enabled("machines") && environment.id === Environment.localID` 门控 [E: packages/core/src/tool/plugin/machine.ts:51]。

| 有效名 | Code Mode 路径 | Code Mode 配置 | 输入 / 输出摘要 | 源 |
|---|---|---|---|---|
| `machine_list` | `tools.machine.list` | `{ idempotent: true }` | `{}` → `{ machines }` | [E: packages/core/src/tool/plugin/machine.ts:201] |
| `machine_copy` | `tools.machine.copy` | `true` | `{ from, to }` → `{ from, to }` | [E: packages/core/src/tool/plugin/machine.ts:210] |
| `machine_move` | `tools.machine.move` | `true` | `{ from, to }` → `{ from, to }` | [E: packages/core/src/tool/plugin/machine.ts:219] |
| `machine_forward` | `tools.machine.forward` | `true` | `{ from: Port, to: Port }` → `{ id }` | [E: packages/core/src/tool/plugin/machine.ts:228] |
| `machine_unforward` | `tools.machine.unforward` | `true` | `{ id }` → `{ removed }` | [E: packages/core/src/tool/plugin/machine.ts:252] |

## 3. Provider 插件工具：`console_watch` 命名空间（4）

由 `packages/core/src/plugin/provider/opencode-watches.ts` 注册（挂载于 `OpencodePlugin` / `ProviderPlugins`）；仅在连接了 OpenCode Console 账号（`current` 存在）时暴露，命名空间 `console_watch` [E: packages/core/src/plugin/provider/opencode-watches.ts:49] [E: packages/core/src/plugin/provider/opencode-watches.ts:284-295]。

| 有效名 | Code Mode 路径 | Code Mode 配置 | 输入 / 输出摘要 | 源 |
|---|---|---|---|---|
| `console_watch_watch` | `tools.console_watch.watch` | `{ pinned: true }` | `target?` / (`server`, `event`, `arguments?`), `minutes?`, `unattended?` → `Watch` | [E: packages/core/src/plugin/provider/opencode-watches.ts:297-331] |
| `console_watch_unwatch` | `tools.console_watch.unwatch` | `true` | `{ id }` → `{ id, removed }` | [E: packages/core/src/plugin/provider/opencode-watches.ts:356-362] |
| `console_watch_watches` | `tools.console_watch.watches` | `true` | `{}` → `{ watches }` | [E: packages/core/src/plugin/provider/opencode-watches.ts:373-379] |
| `console_watch_events` | `tools.console_watch.events` | `true` | `{}` → `{ types }` | [E: packages/core/src/plugin/provider/opencode-watches.ts:393-399] |

## 4. 官方浏览器插件：`browser` 命名空间（44）

`packages/plugin-browser/src/tools.ts` 遍历 `Browser.Operations`（定义于 `packages/plugin-browser/src/rpc.ts:292`），统一设置 `permission: "browser"` 与 `codemode: true`；含 `.` 的操作名拆为 `browser.<subns>` 命名空间与末尾名 [E: packages/plugin-browser/src/tools.ts:200-223]。

| # | 操作名（`browser.<op>`） | 有效名 | 关键输入 | 源 |
|---|---|---|---|---|
| 1 | `tabs.list` | `browser_tabs_list` | `{}`（未连接时返回 `connected: false`） | [E: packages/plugin-browser/src/rpc.ts:293] [E: packages/plugin-browser/src/tools.ts:178] |
| 2 | `tabs.open` | `browser_tabs_open` | `url?`, `path?`, `focus?` | [E: packages/plugin-browser/src/rpc.ts:299] |
| 3 | `tabs.focus` | `browser_tabs_focus` | `tabID` | [E: packages/plugin-browser/src/rpc.ts:306] |
| 4 | `tabs.close` | `browser_tabs_close` | `tabID` | [E: packages/plugin-browser/src/rpc.ts:312] |
| 5 | `navigate` | `browser_navigate` | `tabID`, `url?`, `path?` | [E: packages/plugin-browser/src/rpc.ts:318] |
| 6 | `back` | `browser_back` | `tabID` | [E: packages/plugin-browser/src/rpc.ts:325] |
| 7 | `forward` | `browser_forward` | `tabID` | [E: packages/plugin-browser/src/rpc.ts:326] |
| 8 | `reload` | `browser_reload` | `tabID`, `ignoreCache?` | [E: packages/plugin-browser/src/rpc.ts:327] |
| 9 | `stop` | `browser_stop` | `tabID` | [E: packages/plugin-browser/src/rpc.ts:333] |
| 10 | `frames` | `browser_frames` | `tabID` | [E: packages/plugin-browser/src/rpc.ts:334] |
| 11 | `snapshot` | `browser_snapshot` | `tabID`, `frameID?`, `ref?`, `depth?`, `boxes?`, `interactive?`, `maxLines?`, `maxChars?` | [E: packages/plugin-browser/src/rpc.ts:343] |
| 12 | `find` | `browser_find` | `tabID`, `frameID?`, `text?` / `query?`, `interactive?`, `maxLines?`, `maxChars?` | [E: packages/plugin-browser/src/rpc.ts:356] |
| 13 | `evaluate` | `browser_evaluate` | `tabID`, `frameID?`, `ref?`, `script?` / `expression?` / `code?` | [E: packages/plugin-browser/src/rpc.ts:363] |
| 14 | `click` | `browser_click` | `tabID`, `ref`, `button?`, `count?`, `modifiers?` | [E: packages/plugin-browser/src/rpc.ts:379] |
| 15 | `hover` | `browser_hover` | `tabID`, `ref` | [E: packages/plugin-browser/src/rpc.ts:390] |
| 16 | `drag` | `browser_drag` | `tabID`, `from`, `to` | [E: packages/plugin-browser/src/rpc.ts:391] |
| 17 | `fill` | `browser_fill` | `tabID`, `ref`, `text?` / `value?` | [E: packages/plugin-browser/src/rpc.ts:392] |
| 18 | `fill_form` | `browser_fill_form` | `tabID`, `fields[]`（≤100） | [E: packages/plugin-browser/src/rpc.ts:399] |
| 19 | `select` | `browser_select` | `tabID`, `ref`, `values[]`（1–100） | [E: packages/plugin-browser/src/rpc.ts:414] |
| 20 | `check` | `browser_check` | `tabID`, `ref`, `checked` | [E: packages/plugin-browser/src/rpc.ts:420] |
| 21 | `press` | `browser_press` | `tabID`, `key` | [E: packages/plugin-browser/src/rpc.ts:426] |
| 22 | `scroll` | `browser_scroll` | `tabID`, `deltaX?`, `deltaY`（±10,000） | [E: packages/plugin-browser/src/rpc.ts:432] |
| 23 | `wait` | `browser_wait` | `tabID`, `frameID?`, `condition?`, `text?`, `textGone?`, `selector?`, `ref?`, `state?`, `url?`, `delayMs?`, `time?`, `ms?`, `timeoutMs?`, `timeout?` | [E: packages/plugin-browser/src/rpc.ts:442] |
| 24 | `screenshot` | `browser_screenshot` | `tabID`, `ref?`, `fullPage?`, `format?`, `quality?`, `maxWidth?`（上限 16 MP / 16384 px） | [E: packages/plugin-browser/src/rpc.ts:485] |
| 25 | `dialog` | `browser_dialog` | `tabID`, `action`（`get`/`accept`/`dismiss`）, `promptText?` | [E: packages/plugin-browser/src/rpc.ts:498] |
| 26 | `files.upload` | `browser_files_upload` | `tabID`, `ref`, `paths[]`（1–8，≤5 MiB） | [E: packages/plugin-browser/src/rpc.ts:507] |
| 27 | `files.drop` | `browser_files_drop` | `tabID`, `ref`, `paths[]`（1–8，≤5 MiB） | [E: packages/plugin-browser/src/rpc.ts:513] |
| 28 | `files.list` | `browser_files_list` | `tabID` | [E: packages/plugin-browser/src/rpc.ts:519] |
| 29 | `files.get` | `browser_files_get` | `tabID`, `fileID?` / `id?`（≤5 MiB） | [E: packages/plugin-browser/src/rpc.ts:536] |
| 30 | `console` | `browser_console` | `tabID`, `level?`, `limit?` | [E: packages/plugin-browser/src/rpc.ts:543] |
| 31 | `network.list` | `browser_network_list` | `tabID`, `urlContains?`, `resourceType?`, `limit?` | [E: packages/plugin-browser/src/rpc.ts:549] |
| 32 | `network.get` | `browser_network_get` | `tabID`, `id?` / `requestID?`, `includeBody?`, `includeResponseBody?`, `maxBodyChars?` | [E: packages/plugin-browser/src/rpc.ts:555] |
| 33 | `trace.start` | `browser_trace_start` | `tabID`, `durationMs?`（1,000–30,000） | [E: packages/plugin-browser/src/rpc.ts:574] |
| 34 | `trace.stop` | `browser_trace_stop` | `tabID` | [E: packages/plugin-browser/src/rpc.ts:580] |
| 35 | `trace.analyze` | `browser_trace_analyze` | `tabID`, `fileID`, `limit?` | [E: packages/plugin-browser/src/rpc.ts:586] |
| 36 | `cpu.start` | `browser_cpu_start` | `tabID` | [E: packages/plugin-browser/src/rpc.ts:597] |
| 37 | `cpu.stop` | `browser_cpu_stop` | `tabID` | [E: packages/plugin-browser/src/rpc.ts:603] |
| 38 | `cpu.analyze` | `browser_cpu_analyze` | `tabID`, `fileID`, `limit?` | [E: packages/plugin-browser/src/rpc.ts:604] |
| 39 | `heap.snapshot` | `browser_heap_snapshot` | `tabID`（压缩后 ≤5 MiB） | [E: packages/plugin-browser/src/rpc.ts:614] |
| 40 | `heap.summary` | `browser_heap_summary` | `tabID`, `fileID`, `limit?` | [E: packages/plugin-browser/src/rpc.ts:620] |
| 41 | `heap.query` | `browser_heap_query` | `tabID`, `fileID`, `name?`, `limit?` | [E: packages/plugin-browser/src/rpc.ts:626] |
| 42 | `heap.object` | `browser_heap_object` | `tabID`, `fileID`, `id`, `limit?` | [E: packages/plugin-browser/src/rpc.ts:632] |
| 43 | `heap.compare` | `browser_heap_compare` | `tabID`, `before`, `after`, `limit?` | [E: packages/plugin-browser/src/rpc.ts:644] |
| 44 | `lighthouse` | `browser_lighthouse` | `tabID` | [E: packages/plugin-browser/src/rpc.ts:653] |

## 5. 动态工具：MCP（`packages/core/src/tool/mcp.ts`）

MCP 通过单一稳定 `tools.transform` 动态注册 `mcp.tools()` 返回的工具（MCP Apps 中 `visibility` 不包含 `"model"` 的工具不注册）；命名空间为 `normalizedName(server)`，权限动作等同 `effectiveName`，`codemode` 选项为：`tool.codemode === false ? false : (readOnlyHint || idempotentHint ? { idempotent: true } : true)` [E: packages/core/src/tool/mcp.ts:28-30] [E: packages/core/src/tool/mcp.ts:83-102]。

## Sources

- `packages/core/src/plugin/internal.ts`
- `packages/core/src/codemode/tool.ts`
- `packages/core/src/tool/mcp.ts`
- `packages/core/src/plugin/plan.ts`
- `packages/core/src/plugin/goal.ts`
- `packages/core/src/plugin/provider/opencode-watches.ts`
- `packages/core/src/tool/plugin/`
- `packages/plugin-browser/src/tools.ts`
- `packages/plugin-browser/src/rpc.ts`

## 相关

- [Tool 注册与执行子系统（V2）](../subsystems/tools/v2.md)
- [Code Mode 子系统](../subsystems/tools/codemode.md)
- [工具接口参考](./tool-interface.md)
- [权限动作参考](./permission-actions.md)
- [Execute 工具](../surface/tools/execute.md)
- [Browser 工具](../surface/tools/browser.md)
- [MCP 工具](../surface/tools/mcp-tools.md)
- [OpenCode 工具](../surface/tools/opencode.md)
- [Plan / Goal](../surface/tools/plan-goal.md)
