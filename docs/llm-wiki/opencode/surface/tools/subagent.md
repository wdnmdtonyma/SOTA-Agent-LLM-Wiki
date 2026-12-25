---
id: tool.subagent
title: Subagent 工具
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/subagent.ts
  - packages/core/src/session/subagent-job.ts
  - packages/core/src/session/subagent-depth.ts
  - packages/core/src/codemode/agents.ts
symbols: [SubagentTool, SubagentJob, SubagentDepth, backgroundResult, resolveModelRef, rehydrate]
related: [subsys.tools.v2, session-v2.subagents-background, execution.background, execution.permissions-v2, session-v2.model-resolution, tool.execute, tool.session-control, ref.permission-actions, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `subagent` 工具在独立子会话中以后台模式派生或续接专门 agent，立即返回 `sessionID` 与 `status: "running"`，并通过 `SubagentJob` 持久化持有后台任务直到子会话空闲并投递 `<background-result kind="subagent">` 回执。

## 能回答的问题

- `subagent` 工具为什么总是后台执行、为什么强制 `codemode: false`？
- 如何通过 `sessionID` 续接子会话，以及为什么不能续接已关闭的 Code Mode `agent()` 子会话？
- 嵌套深度限制（`experimental.subagent_depth`）、模型继承（含 `persistent` variant 剥离）与 `execute.before` 空字符串清洗怎么工作？
- `SubagentJob` 如何在进程重启后通过 `rehydrate` 恢复未认领的子会话任务，以及取消空闲子会话与取消活跃子会话的差异？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | `subagent` [E: packages/core/src/tool/plugin/subagent.ts:18] |
| Namespace | 无（顶层） |
| Code Mode | `codemode: false`（直连工具）[E: packages/core/src/tool/plugin/subagent.ts:77] |
| 插件 ID | `opencode.tool.subagent` [E: packages/core/src/tool/plugin/subagent.ts:61] |
| 门控条件 | 始终注册；可用子 agent 列表由 `context`/`compaction`/`generate` hook 按调用方权限动态注入到工具 `description` 末尾（过滤掉 `mode === "primary"`、`hidden` 及被 `Permission.evaluate("subagent", agent.id, ...)` deny 的 agent）[E: packages/core/src/tool/plugin/subagent.ts:252] |

## 2. 用途定位

- 用于将可并行的探索、研究或子任务委派给专门的 subagent 子会话。与同步阻塞的 Code Mode `agent()` 不同，`subagent` **始终异步后台运行**：立即返回 `sessionID`，子会话空闲后由系统向父会话投递 `<background-result kind="subagent">` 消息 [E: packages/core/src/tool/plugin/subagent.ts:20]、[E: packages/core/src/tool/plugin/subagent.ts:52]。
- 传入已有的 `sessionID` 可向同一子会话发送后续指令；若子会话仍在运行，追问会加入其当前 run [E: packages/core/src/tool/plugin/subagent.ts:52]。

## 3. 输入 Schema

定义于 `SubagentTool.Input` [E: packages/core/src/tool/plugin/subagent.ts:31]：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `agent` | `string` | 是 | — | 非 `primary` 的已注册 agent ID | 专职 agent 类型；若用户指定的是模型名而非 agent 名，应选合适 agent 并改传 `model` |
| `description` | `string` | 是 | — | 3–5 词短标签 | 显示给用户的任务标题（新建子会话的 `title`） |
| `prompt` | `string` | 是 | — | — | 子会话任务说明；新建会话时会前置 `"You are a subagent spawned by another session."` |
| `model` | `string` | 否 | — | `"providerID/modelID"` 或 `"providerID/modelID#variant"`，须为 chat 模型 | 仅在用户显式要求特定模型或变体时设置 |
| `sessionID` | `SessionSchema.ID` | 否 | — | 必须是当前会话的直接子会话，且非已关闭/停止中的 Code Mode worker | 续接已有子会话；省略则新建子会话 |

`execute.before` hook 会自动剥离输入中的空字符串 `model: ""` 与 `sessionID: ""`，避免模型传空串导致校验或解析失败 [E: packages/core/src/tool/plugin/subagent.ts:223]。

## 4. 输出 & 大小/截断限制

定义于 `SubagentTool.Output` 与 `backgroundResult` [E: packages/core/src/tool/plugin/subagent.ts:20]、[E: packages/core/src/tool/plugin/subagent.ts:47]：

| 字段 | 类型 | 说明 |
|---|---|---|
| `sessionID` | `SessionSchema.ID` | 子会话 ID |
| `status` | `"running"` | 固定为 `"running"` |
| `output` | `string` | 指导文本，提醒模型不要 sleep/poll、继续做不重叠任务或结束回复等待 `<background-result kind="subagent">`，并说明如何用该 `sessionID` 追问 |

同时回传 `metadata: { sessionID, status }`。输出长度固定极短，不会触发截断。

## 5. 权限

- 调用 `permission.assert({ action: "subagent", resources: [agent.id], save: [agent.id], ...Permission.invocation(context) })` [E: packages/core/src/tool/plugin/subagent.ts:105]。
- 目标 agent 必须存在且 `agent.mode !== "primary"`；若不存在或为 `primary`，在权限断言之前即失败为 `ToolFailure`。
- 续接已有子会话时强制检查 `existing.parentID === context.sessionID`，拒绝跨会话劫持。

## 6. `execute()` 走读

1. **深度检查**：读取父会话后调用 `SubagentDepth.reached(parent, sessions, config)`，默认上限为 `2`（可通过 `experimental.subagent_depth` 调整）[E: packages/core/src/tool/plugin/subagent.ts:90]、[E: packages/core/src/session/subagent-depth.ts:8]、[E: packages/core/src/session/subagent-depth.ts:13]。
2. **Agent 解析与权限断言**：解析 `input.agent`，拒绝 `primary`，断言 `subagent` 权限 [E: packages/core/src/tool/plugin/subagent.ts:105]。
3. **续接校验与关闭守卫**：若传 `input.sessionID`，确认存在且归属当前父会话；检查 `CodeModeAgents.isClosedWorker` 与 `CodeModeAgents.isStopping`，拒绝续接已关闭的 Code Mode `agent()` 子会话（并在切换 agent/model 之前拦截，避免篡改历史子会话）[E: packages/core/src/codemode/agents.ts:86]。
4. **模型解析与切换**：`resolveModelRef` 调用 `Model.resolveRef` 校验 `providerID/modelID(#variant)` 为可用 chat 模型 [E: packages/core/src/tool/plugin/subagent.ts:266]。续接且切换了 agent 或传入了 `model` 时并行执行 `sessions.switchAgent` / `sessions.switchModel`；新建时模型优先级为 `override ?? agent.model ?? inherited`，且 `inherited` 会刻意剥离父会话的 `variant === "persistent"` 避免隐式继承持久推理模式。
5. **创建与进度上报**：新建或复用子会话，调用 `context.progress({ sessionID: child.id, status: "running" })`。
6. **入队 prompt**：检查子会话是否已在运行（`sessions.active` 或 `jobs.get(id)?.status === "running"`）。未在运行时传 `resume: false`，把启动权交给后续的 `SubagentJob.start`，避免子会话在 job 边界注册前抢跑。
7. **启动持有型后台 Job**：调用 `subagents.start({ kind: "subagent", parentSessionID, childSessionID, agent: agent.name, description })` [E: packages/core/src/tool/plugin/subagent.ts:210]。
   - `SubagentJob` 是 Global 级服务（`@opencode/SubagentJob`），通过 `Effect.context<never>()` 捕获全局上下文而非插件所在 Location，使 job 的生命周期能超出发起插件 [E: packages/core/src/session/subagent-job.ts:20]、[E: packages/core/src/session/subagent-job.ts:145]。
   - `SubagentJob.start` 以 `id: recovery.childSessionID`、`type: "subagent"`、`background: true` 启动 job，先 `execution.resume(id, { continued })`，再 `jobs.awaitHeld(id)` 跨空闲轮次持续持有，直到回执被确认或被取消 [E: packages/core/src/session/subagent-job.ts:68]、[E: packages/core/src/session/subagent-job.ts:77]、[E: packages/core/src/session/subagent-job.ts:99]。
   - `cancelHook` 区分活跃与空闲：活跃子会话通过 `interruptOnCancel` 在中断时调用 `execution.interrupt(id)`；空闲被持有的子会话则停掉其整棵子树（若 `CodeModeAgents.isStopping(id)` 为真则跳过，否则调用 `stopTree` 或 `jobs.cancelSession`），仅对非 `quiet` 的调用方取消生成 cancelled 回执 [E: packages/core/src/session/subagent-job.ts:22]、[E: packages/core/src/session/subagent-job.ts:33]、[E: packages/core/src/session/subagent-job.ts:73]。
   - 进程重启时，`SubagentJob.rehydrate` 以 `held: true` 与原有 `notificationID` 恢复未认领的 subagent job，仅执行 `jobs.awaitHeld(id)` [E: packages/core/src/session/subagent-job.ts:107]、[E: packages/core/src/session/subagent-job.ts:121]、[E: packages/core/src/session/subagent-job.ts:125]。

## 7. 设计动机、边缘情况与陷阱

- **为什么保留直连（`codemode: false`）**：子会话派生是高频顶层协作原语且依赖 `description` 动态列出可用子 agent，放在顶层比要求模型进 `execute` 搜索更直观；程序化扇出/结构化汇总则由 `codemode_agents` 的 `agent()` / `agent.start()` 承担。
- **`resume: false` 竞态防护**：如果先 `prompt` 并立即唤醒子会话再启动 `SubagentJob`，极快的子会话可能在 job 注册前就已经完成，导致回执与取消边界错位；因此在非运行态下必须先 `resume: false` 入队再由 `SubagentJob.start` 接管执行。
- **Worker 与 Subagent 隔离**：`SubagentTool` 与 `CancelTool` 都通过 `CodeModeAgents.sessionMarker` / `isClosedWorker` 把 Code Mode `agent()` 子会话与普通 `subagent` 子会话隔离开，防止父模型直接续接或误删受脚本托管的子会话。
- **恢复字段差异**：`recovery.agent` 记录的是 `agent.name`（显示名）而非 `agent.id`。

## Sources

- `packages/core/src/tool/plugin/subagent.ts`
- `packages/core/src/session/subagent-job.ts`
- `packages/core/src/session/subagent-depth.ts`
- `packages/core/src/codemode/agents.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Subagent 与后台协同](../../subsystems/session-v2/subagents-background.md)
- [后台任务执行](../../subsystems/execution/background.md)
- [权限子系统 V2](../../subsystems/execution/permissions-v2.md)
- [模型解析](../../subsystems/session-v2/model-resolution.md)
- [Execute / Code Mode 工具](./execute.md)
- [会话控制工具](./session-control.md)
- [权限动作参考](../../reference/permission-actions.md)
- [工具目录](../../reference/tool-catalog.md)
