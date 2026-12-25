---
id: tool.session-control
title: 会话控制工具集（cancel / interrupt / create / prompt / cd）
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/cancel.ts
  - packages/core/src/tool/plugin/session-interrupt.ts
  - packages/core/src/tool/plugin/cross-session.ts
  - packages/core/src/tool/plugin/cd.ts
  - packages/core/src/session/subagent-depth.ts
symbols: [CancelTool, SessionInterruptTool, CrossSessionTools, CdTool, originKey]
related: [subsys.tools.v2, execution.background, execution.machines-environments, execution.file-access-mutation, execution.permissions-v2, session-v2.subagents-background, session-v2.inbox, tool.subagent, tool.opencode, tool.machine, ref.permission-actions, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本页覆盖 5 个会话控制与跨会话协作工具：顶层直连的 `cancel`、命名空间 `opencode.session` 下的 `interrupt`/`create`/`prompt`，以及切换会话工作目录（含多机器路径）的 `cd`。

## 能回答的问题

- 这 5 个工具各自的 wire name、Code Mode 路径、默认 `codemode` 设置与启用条件（flag / `environment.local`）是什么？
- `cancel` 如何同时处理普通后台 job 与已经退表但仍有在途子任务的 subagent？
- `opencode.session.interrupt` 为什么禁止中断调用方自身及其祖先会话，以及为什么要调用两次 `jobs.cancelSession`？
- `opencode.session.create` / `opencode.session.prompt` 如何防止子会话递归越界、注入 `sessionOrigin` 来源提示？
- `cd` 如何处理 `local:` / `gpu:` / `wrk_…:` 前缀、延迟生效语义及外部目录授权？

## 1. Identity

| Wire name | Namespace | Code Mode 路径 | `codemode` | 插件 ID | 门控条件 |
|---|---|---|---|---|---|
| `cancel` | 无 | 直连 | `false` [E: packages/core/src/tool/plugin/cancel.ts:98] | `opencode.tool.cancel` [E: packages/core/src/tool/plugin/cancel.ts:34] | `flags.current().full_codemode.enabled` 为真 [E: packages/core/src/tool/plugin/cancel.ts:92] |
| `opencode_session_interrupt` | `opencode.session` | `tools.opencode.session.interrupt` | `true` [E: packages/core/src/tool/plugin/session-interrupt.ts:38] | `opencode.tool.session-interrupt` [E: packages/core/src/tool/plugin/session-interrupt.ts:15] | 始终注册 |
| `opencode_session_create` | `opencode.session` | `tools.opencode.session.create` | `{ pinned: true }` [E: packages/core/src/tool/plugin/cross-session.ts:96] | `opencode.tool.cross-session` [E: packages/core/src/tool/plugin/cross-session.ts:45] | `environment.local` 为真（工作区沙箱不注册）[E: packages/core/src/tool/plugin/cross-session.ts:89] |
| `opencode_session_prompt` | `opencode.session` | `tools.opencode.session.prompt` | `true` [E: packages/core/src/tool/plugin/cross-session.ts:136] | `opencode.tool.cross-session` [E: packages/core/src/tool/plugin/cross-session.ts:45] | `environment.local` 为真 [E: packages/core/src/tool/plugin/cross-session.ts:89] |
| `cd` | 无 | `tools.cd` | `true` [E: packages/core/src/tool/plugin/cd.ts:43] | `opencode.tool.cd` [E: packages/core/src/tool/plugin/cd.ts:26] | `Flag.enabled("machines")` 为真 [E: packages/core/src/tool/plugin/cd.ts:28] |

> 注：`opencode.session` 命名空间还包含 `rename`、`move`（见 [OpenCode 工具](./opencode.md)）与 `search`、`read`（见 [会话检索工具](./session-search.md)）。

## 2. 用途定位

- **`cancel`**：按 ID 静默取消本会话启动的后台 job 或直属普通 subagent（不发送 `<background-result>`，本次返回值就是最终结果）。
- **`opencode.session.interrupt`**：硬中断目标会话并递归停止其所有子会话及后台任务。
- **`opencode.session.create` / `prompt`**：仅在用户显式要求跨会话工作流时，在宿主机已有目录中创建独立会话或向其他独立会话发送消息（普通委派应使用 `subagent`）。
- **`cd`**：更改当前会话后续 step 的工作目录，支持跨机器/沙箱前缀与 `null` 重置。

## 3. 输入 Schema

### `cancel` [E: packages/core/src/tool/plugin/cancel.ts:16]

| 字段 | 类型 | 必填 | 约束 | 说明 |
|---|---|---|---|---|
| `ids` | `string[]` | 是 | `minLength(1)`（执行时自动去重） | 要取消的后台工作 ID（来自 `<background-result>` 或启动返回） |

### `opencode.session.interrupt` [E: packages/core/src/tool/plugin/session-interrupt.ts:10]

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `sessionID` | `Session.ID` | 是 | 目标会话 ID（不能是当前会话或其祖先会话） |

### `opencode.session.create` [E: packages/core/src/tool/plugin/cross-session.ts:25]

| 字段 | 类型 | 必填 | 约束 | 说明 |
|---|---|---|---|---|
| `title` | `string` | 否 | `minLength(1)` | 新会话标题 |
| `directory` | `string` | 否 | `minLength(1)` | 已存在目录（相对当前会话目录或绝对，支持 `~`）；默认 `.` |
| `agent` | `string` | 否 | `minLength(1)` | 不可为 `hidden` 或 `mode === "subagent"` |
| `model` | `string` | 否 | `providerID/modelID(#variant)` | 默认继承当前会话模型 |
| `prompt` | `string` | 否 | `minLength(1)` | 可选初始 prompt（附带 `sessionOrigin` metadata） |

### `opencode.session.prompt` [E: packages/core/src/tool/plugin/cross-session.ts:38]

| 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `sessionID` | `Session.ID` | 是 | — | 目标会话 ID |
| `text` | `string` | 是 | — | 非空消息内容 |
| `queue` | `boolean` | 否 | `false` | `true` 时使用 `delivery: "queue"` 等待目标完成当前工作；否则使用 `delivery: "steer"` 立即插入 [E: packages/core/src/tool/plugin/cross-session.ts:144] |

### `cd` [E: packages/core/src/tool/plugin/cd.ts:13]

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `path` | `string \| null` | 是 | 目标目录路径（纯路径按当前 cwd 环境解析；显式前缀如 `local:/path`、`gpu:/work/app`、`wrk_…:/workspace`），或 `null` 重置为会话默认目录 |

## 4. 输出 & 大小/截断限制

| 工具 | Output Schema | 备注 |
|---|---|---|
| `cancel` | `string` | 每个去重后的 ID 一行：`Cancelled <id>.` / `<id> had already finished.` / `No running background work with id <id>.` |
| `opencode.session.interrupt` | `string` | `Interrupted session <sessionID>.` |
| `opencode.session.create` | `{ sessionID: Session.ID, directory: AbsolutePath }` | `content` 附带是否投递初始 prompt |
| `opencode.session.prompt` | `{ delivered: boolean }` | `content`: `Prompt delivered to session <target.id>.` |
| `cd` | `{ cwd: string \| null, environment: Environment.ID \| null }` [E: packages/core/src/tool/plugin/cd.ts:20] | 重置时返回 `{ cwd: null, environment: null }`；文本明确提示从下一步生效 |

五个工具输出均极短，不触发截断。

## 5. 权限

- **`cancel`、`opencode.session.interrupt`、`opencode.session.create`、`opencode.session.prompt`**：执行器内部均未直接调用 `permission.assert`，仅依赖工具注册表默认的 whole-tool filtering（permission action 等于其 effective name）。
  - `create` 在继承权限时显式透传 `from.permissions`，防止受限会话创建无限制会话。
  - `create` 与 `prompt` 调用 `SubagentDepth.reached` 阻止达到 `experimental.subagent_depth` 上限的子会话触达其他会话 [E: packages/core/src/tool/plugin/cross-session.ts:77]。
- **`cd`**：当解析后的 `target.externalDirectory` 为真且不属于宿主机本项目的任何 worktree 时，在探测目标文件系统**之前**先调用 `access.authorizeExternal([target], context, { cd: true })`，避免被拒请求探测外部路径或冷启动懒加载沙箱 [E: packages/core/src/tool/plugin/cd.ts:66]。

## 6. `execute()` 走读

### 6.1 `cancel` [E: packages/core/src/tool/plugin/cancel.ts:39]

1. 逐 ID 查询 `jobs.backgroundJobs`，仅匹配 `job.sessionID === context.sessionID && job.status === "running"`（其他会话的 job 视为 missing）。
2. 非 `subagent` 类型 job 调用 `jobs.cancel(job.id, { quiet: true })`；若返回 `info?.quiet` 则报 `cancelled`，否则说明它先一步完成/开始汇报/被他人取消，报 `finished` [E: packages/core/src/tool/plugin/cancel.ts:43]。
3. 对 `subagent` job 或已不在运行表中的 ID，回退到 `stopSubagent`：校验必须是当前会话的直接子会话，且排除自动化运行会话（`Automation.isRunSession`）和 Code Mode `agent()` worker（`CodeModeAgents.sessionMarker !== undefined`）[E: packages/core/src/tool/plugin/cancel.ts:58]。
4. 判断是否 `busy`（活跃、`jobs.get` 运行中、`pendingInboxTree` 或 `SessionBackground.outstanding` 非空）；若空闲，检查父会话 inbox 是否已有 `childID` 的 synthetic 汇报（有则 `finished`，无则 `missing`）。
5. 忙碌时调用 `stopTree(child.id)` 递归停止整棵子树，再复查 inbox 是否已被汇报占位 [E: packages/core/src/tool/plugin/cancel.ts:86]。

### 6.2 `opencode.session.interrupt` [E: packages/core/src/tool/plugin/session-interrupt.ts:24]

1. 校验目标会话存在，然后沿 `context.sessionID` 的 `parentID` 链向上检查，拒绝中断自身或任何祖先会话。
2. 递归执行 `stop(sessionID)`：先 `jobs.cancelSession(sessionID)`（防止在途任务抢先发出完成通知唤醒会话），再 `sessions.interrupt(sessionID)`，然后再执行一次 `jobs.cancelSession(sessionID)`（清理最后一步刚启动的任务），最后递归所有 `parentID === sessionID` 的子会话（`limit: 1000`）[E: packages/core/src/tool/plugin/session-interrupt.ts:24]、[E: packages/core/src/tool/plugin/session-interrupt.ts:25]、[E: packages/core/src/tool/plugin/session-interrupt.ts:26]。

### 6.3 `opencode.session.create` / `prompt` [E: packages/core/src/tool/plugin/cross-session.ts:20]

1. `CrossSessionTools.Plugin` 注册 `context`/`compaction`/`generate` hook：扫描 user 消息 metadata 中的 `sessionOrigin`（`originKey = "sessionOrigin"`），在该消息前插入一条合成提示 `[From session <id> — respond normally here, do not reply back unless asked]`，防止接收会话把跨会话指令误当人类消息而相互回ping。
2. `create`：校验深度 → 解析并检查 `fs.isDir(directory)` → 校验 agent 非 hidden/subagent → 可选 `Model.resolveRef` → 调用 `sessions.create`（带 `Location.Ref` 与继承 `from.permissions`）→ 若传 `prompt` 则以 `metadata: { sessionOrigin: { sessionID: from.id } }` 投递。
3. `prompt`：校验深度 → 读取目标会话 → 按 `queue ? "queue" : "steer"` 投递消息并附加 `sessionOrigin` metadata。

### 6.4 `cd` [E: packages/core/src/tool/plugin/cd.ts:47]

1. `input.path === null` 时调用 `sessions.setCwd({ sessionID, cwd: undefined })` 重置。
2. 去除首尾空白并拒空串；调用 `access.resolve({ path: trimmed, kind: "directory" })`。
3. 必要时先做 `authorizeExternal(..., { cd: true })`。
4. 调用 `Environment.typeFollowing` 确认路径存在且为目录（跟随符号链接）[E: packages/core/src/tool/plugin/cd.ts:69]。
5. 调用 `sessions.setCwd` 写入 `{ absolute, environment: { id } }`，并通过 `SessionCwd.describe` 格式化返回值 [E: packages/core/src/tool/plugin/cd.ts:77]、[E: packages/core/src/tool/plugin/cd.ts:82]。

## 7. 设计动机、边缘情况与陷阱

- **`cd` 下一步生效**：同一步（step）内的其他工具调用仍使用旧工作目录；新目录的 `AGENTS.md` 会自动加载，但项目 `.opencode/` 插件仍归属会话原始 `Location`。
- **`cancel` 静默语义**：与 `subagent` job 默认取消可能留下 report 不同，`cancel` 工具传 `quiet: true`，并且针对已经从 `jobs.backgroundJobs` 退表但仍有后台子任务的 subagent 做了二次会话级查找，避免"取消时说找不到但之后又冒出报告"。
- **`cross-session` 的临时 metadata key**：源码注释指出 `sessionOrigin` 是等待 PR #67208（`metadata.origin`）合入前的过渡约定 `[I]`。
- **`create` 的目录校验与 `prompt` 的缺失校验**：`create` 校验目标目录必须已存在；`prompt` 不校验调用方与目标是否同项目，但受 `SubagentDepth.reached` 约束。
- **`interrupt` 子会话列表上限**：`sessions.list({ parentID: sessionID, limit: 1000 })` 硬编码 `limit: 1000`，超过 1000 个直接子会话时仅处理第一页 `[I]`。

## Sources

- `packages/core/src/tool/plugin/cancel.ts`
- `packages/core/src/tool/plugin/session-interrupt.ts`
- `packages/core/src/tool/plugin/cross-session.ts`
- `packages/core/src/tool/plugin/cd.ts`
- `packages/core/src/session/subagent-depth.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [后台任务执行](../../subsystems/execution/background.md)
- [机器与环境](../../subsystems/execution/machines-environments.md)
- [文件访问与变更](../../subsystems/execution/file-access-mutation.md)
- [权限子系统 V2](../../subsystems/execution/permissions-v2.md)
- [Subagent 与后台协同](../../subsystems/session-v2/subagents-background.md)
- [Session Inbox](../../subsystems/session-v2/inbox.md)
- [Subagent 工具](./subagent.md)
- [OpenCode 工具](./opencode.md)
- [Machine 工具](./machine.md)
- [权限动作参考](../../reference/permission-actions.md)
- [工具目录](../../reference/tool-catalog.md)
