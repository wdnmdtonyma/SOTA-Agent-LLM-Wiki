---
id: tool.execute
title: Execute / Code Mode 工具（含 agent() / llm() / structured_output）
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/codemode/tool.ts
  - packages/core/src/tool/plugin/codemode-agents.ts
  - packages/core/src/tool/plugin/codemode-worker.ts
  - packages/core/src/codemode/agents.ts
  - packages/core/src/tool.ts
  - packages/core/src/tool/runtime.ts
  - packages/core/src/tool/model-policy.ts
  - packages/schema/src/config/flag.ts
symbols: [CodeModeTool, CodeModeAgentsPlugin, CodeModeWorker, CodeModeAgents, FullInput, Parent, DirectOffers, suspend, suspendAll, discard, check, codeModeIdempotent, qualifiedName, catalog, inventoryTools]
related: [subsys.tools.v2, subsys.tools.codemode, subsys.tools.output-bounding, execution.background, execution.permissions-v2, session-v2.subagents-background, tool.subagent, tool.session-control, ref.tool-catalog, ref.permission-actions]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `execute` 是 OpenCode 2.x 在启用 Code Mode 时由 `Tool.snapshot` 动态合成的唯一沙箱脚本入口，负责在受限 JavaScript 运行时内编排 `tools.*`、`fetch`、可选 `path`/`Bun`（`full_codemode`）以及可选 `agent()`/`agent.start()`/`llm()`（`codemode_agents`），并配套注册仅对带 schema 的 `agent()` 子会话可见的 `structured_output` 工具。

## 能回答的问题

- `execute` 工具在什么条件下暴露给模型？与 `full_codemode`、`codemode_repl`、`codemode_agents`、`opencode_api` 四个 flag 的关系是什么？
- `execute` 的输入、freeform 模式、输出 schema 以及后台超时/挂起恢复（handoff snapshot）机制如何工作？
- `CodeModeTool` 如何把注册表工具映射到 `tools.<namespace>.<tool>`、处理 `durable` 与 `idempotent` 工具调用，并向 UI 上报节流进度行？
- `codemode_agents` 插件提供了哪些扩展原语？`structured_output` 工具如何做门控与 schema 校验？
- `CodeModeWorker` 如何串行化长生命周期 worker 的 `ask` / `stop` / `close` 操作？

## 1. Identity

| 属性 | `execute` | `structured_output` |
|---|---|---|
| Wire name | `execute` [E: packages/core/src/codemode/tool.ts:1093] | `structured_output` [E: packages/core/src/codemode/agents.ts:26] |
| Namespace | 无（顶层保留名；非 Code Mode 工具禁止使用 `execute`）[E: packages/core/src/tool.ts:958] | 无（顶层）[E: packages/core/src/tool/plugin/codemode-agents.ts:98] |
| Code Mode 位置 | 宿主入口本身（不在 `tools.*` 目录内） | `options.codemode: false`（直连，且禁在 `execute` 内调用）[E: packages/core/src/tool/plugin/codemode-agents.ts:99] |
| 注册来源 | `Tool.snapshot` 调用 `CodeModeTool.create` 动态合成 [E: packages/core/src/tool.ts:662] | `CodeModeAgentsPlugin`（id: `opencode.tool.codemode-agents`）[E: packages/core/src/tool/plugin/codemode-agents.ts:61] |
| 门控条件 | `codeModeAvailable(policy)` 即权限策略未 deny action `"execute"` [E: packages/core/src/tool.ts:934] | `Flag.enabled("codemode_agents")` 为真 [E: packages/core/src/tool/plugin/codemode-agents.ts:63]；且仅在会话 metadata 携带有效未关闭、`structured: true` 且 `schema` 非空的 marker 时留在 `event.tools` 中 [E: packages/core/src/tool/plugin/codemode-agents.ts:129] |
| Freeform 支持 | `{ type: "text", field: "code" }` [E: packages/core/src/codemode/tool.ts:1096] | 无 |

**关联 Feature Flags**（均定义于 `packages/schema/src/config/flag.ts` [E: packages/schema/src/config/flag.ts:10]）：

- `full_codemode`：开启完整 Code Mode；增加 `path`/`Bun` 扩展、`timeout`/`background` 输入字段、`@input:` 多行输入块说明以及 durable/job 化运行与 handoff 挂起恢复 [E: packages/core/src/codemode/tool.ts:211]、[E: packages/core/src/codemode/tool.ts:286]、[E: packages/core/src/tool.ts:327]。开启时 `modelTools` 还会隐藏 `glob` 与 `grep` [E: packages/core/src/tool/model-policy.ts:3]、[E: packages/core/src/tool/model-policy.ts:18]。
- `codemode_repl`：依赖 `full_codemode`，使会话内顶层变量/函数/类跨 `execute` 调用持久化到 SQLite [E: packages/schema/src/config/flag.ts:23]、[E: packages/core/src/codemode/tool.ts:1058]。
- `codemode_agents`：加载 `CodeModeAgentsPlugin`，向脚本注入 `agent()`、`agent.start()`、`llm()` 扩展，注册 `structured_output` 工具及 `codemode-agents` skill [E: packages/core/src/tool/plugin/codemode-agents.ts:63]、[E: packages/core/src/tool/plugin/codemode-agents.ts:802]、[E: packages/core/src/tool/plugin/codemode-agents.ts:812]。
- `opencode_api`：`localOnly` flag，仅在 local/dev 构建允许通过 `fetch("opencode:///api/...")` 调用进程内 OpenCode HTTP API [E: packages/schema/src/config/flag.ts:32]、[E: packages/schema/src/config/flag.ts:57]。

## 2. 用途定位

- 模型通过 `execute` 提交纯 JavaScript（禁止 markdown 代码围栏或 JSON 包装），将多步工具调用、HTTP `fetch`、数据过滤与并发扇出合并为一次往返 [E: packages/core/src/codemode/tool.ts:255]。
- 注册表工具默认进入 Code Mode（`defaultCodeMode` 为 `tool.options?.codemode !== false`）[E: packages/core/src/tool/runtime.ts:414]；在脚本内按点分路径 `tools.<namespace>.<tool>` 调用（由 `qualifiedName` 生成）[E: packages/core/src/codemode/tool.ts:1496]。若工具名与命名空间重叠，`inventoryTools` 会同时挂接扁平路径键与嵌套命名空间 [E: packages/core/src/codemode/tool.ts:1400]。
- `structured_output` 专门用于 `agent()` / `worker.ask()` 传入输出 schema 的子会话把结构化结果直接交回宿主脚本，调用被接受后子会话 turn 立即结束 [E: packages/core/src/tool/plugin/codemode-agents.ts:98]。

## 3. 输入 Schema

### 3.1 `execute` 输入

普通模式使用 `CodeMode.Input`（只含 `code`）；`mode.full`（`full_codemode`）启用时切换为 `FullInput` [E: packages/core/src/codemode/tool.ts:286]、[E: packages/core/src/codemode/tool.ts:1095]：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `code` | `string` | 是 | — | 纯 JS 源码（支持 `// @input: <name> <<'TAG'` 块，经 `CodeModeInputBlocks.parse` 提取） | freeform 模式下可直接以文本传入 [E: packages/core/src/codemode/tool.ts:1096] |
| `timeout` | `PositiveInt` | 否 | `120000`（2 分钟） | 仅 `full_codemode` | 转为后台 job 前等待的毫秒数；超时后脚本继续在后台运行不会被中止 [E: packages/core/src/codemode/tool.ts:286] |
| `background` | `boolean` | 否 | `false` | 仅 `full_codemode` | 为 `true` 时立即在后台启动并返回 job ID |

### 3.2 `structured_output` 输入

注册时声明为占位 `{ type: "object" }`；`context` / `compaction` / `generate` hook 会动态将 `tool.input` 替换为该子会话 `codemodeAgent` metadata 中持久化的 JSON Schema [E: packages/core/src/tool/plugin/codemode-agents.ts:103]、[E: packages/core/src/tool/plugin/codemode-agents.ts:129]、[E: packages/core/src/codemode/agents.ts:23]。

## 4. 输出 & 大小/截断限制

`execute` 的 `ExecuteOutput` 结构如下 [E: packages/core/src/codemode/tool.ts:67]：

| 字段 | 类型 | 说明 |
|---|---|---|
| `output` | `string` | 成功时为紧凑 JSON 或字符串值，附加可选 `Warnings:` 与 `Logs:`；失败时含诊断消息、建议、单个失败调用摘要（`Failed call:`，仅 `error.kind === "ToolFailure"`、总调用数 ≥ 2 且失败数 = 1）以及已执行调用清单（`The following tool calls already ran`） |
| `toolCalls` | `ExecuteCall[]` | `{ tool, status: "running" \| "completed" \| "error" \| "interrupted", input?, metadata? }`；模型输出侧剥离 `metadata`，完整 `metadata` 留在 tool result 的 `metadata.toolCalls` 供 UI 展示 MCP App 等视图 [E: packages/core/src/codemode/tool.ts:57] |
| `error` | `true`（可选） | 脚本执行失败时置位 |
| `files` | `ExecuteFile[]` | 嵌套调用返回的 `data:` URI 文件部件 `{ data, mime, name? }`，按调用顺序收集并同时作为模型 `content` 的 `file` 部件透出 |

**展示与截断预算**：

- UI 进度行节流：每 100 ms 最多推送一次，末尾通过 trailing timer 补发最新状态 [E: packages/core/src/codemode/tool.ts:746]。
- 进度行输入字符串上限：`ROW_STRING_CHARS = 16_000`；整段脚本所有行的累计预算 `ROW_BUDGET_CHARS = 1_000_000`，超预算后字符串缩减为 `ROW_PREVIEW_CHARS = 200` 且不再挂载行级 `metadata` [E: packages/core/src/codemode/tool.ts:1520]、[E: packages/core/src/codemode/tool.ts:1521]、[E: packages/core/src/codemode/tool.ts:1522]。
- 失败时最多列出最近 `RAN_CALLS_SHOWN = 10` 条已完成或被中断的调用 [E: packages/core/src/codemode/tool.ts:1568]。
- `execute` 本身不做通用截断，由 Session runner 统一施加输出边界控制。

## 5. 权限

- **Whole-tool 门控**：`Tool.snapshot` 与 `Tool.check` 均用 `PermissionPolicy.isActionDenied(policy, "execute")` 决定是否暴露/允许 Code Mode [E: packages/core/src/tool.ts:817]、[E: packages/core/src/tool.ts:934]。
- **嵌套工具与权限归属**：脚本每次调用子工具都会分配独立 `call_<ascending>` ID 并调用 `permission.nested(id, context.id)`，使子工具的权限询问挂到外层 `execute` 调用行上，同时通过 `Parent` Context Reference 记录外层 callID [E: packages/core/src/codemode/tool.ts:142]、[E: packages/core/src/codemode/tool.ts:790]。
- **`agent()` / `agent.start()`**：在 `prepareChild` 中先校验 `SubagentDepth.reached`，再断言 `action: "subagent"`、`resources: [info.id]`、`save: [info.id]` [E: packages/core/src/tool/plugin/codemode-agents.ts:395]。创建带输出 schema 的子会话时，会额外附带 `{ action: "structured_output", resource: "*", effect: "allow" }` 规则，确保如 `explore` 这类默认 deny 的子 agent 也能回传结果 [E: packages/core/src/tool/plugin/codemode-agents.ts:439]。
- **`fetch` / `Bun` / `path`**：各自的权限校验由对应扩展在执行前向 `Permission.Service` 断言，本文件通过 `executionServices` 注入会话的 `Permission.Service`、`Location.Service`、`FileAccess/Mutation/Write` 及可选 `Environment.Service` [E: packages/core/src/codemode/tool.ts:193]。

## 6. `execute()` 走读

### 6.1 `execute` 生命周期（`phases` durable 协议）

1. **启动与拒绝检查**：`full_codemode` 开启且 `handoff.active() === true` 时立即以 `ServerHandoff.REFUSED` 拒绝启动新脚本 [E: packages/core/src/tool.ts:736]、[E: packages/core/src/codemode/tool.ts:1046]。
2. **输入块与编译**：解析 `runID`（在 Code Mode job 内复用 job ID，否则生成 `cmr_<ascending>`）；`CodeModeInputBlocks.parse(code)` 提取 `// @input:` 块；REPL 模式交给 `options.repl.program(...)`，否则 `prepareSource` 编译脚本。解析/编译失败时直接返回 `{ runID, failed }`，不创建后台 fiber [E: packages/core/src/codemode/tool.ts:170]、[E: packages/core/src/codemode/tool.ts:1058]。
3. **预热与启动**：首次运行执行 `CodeMode.warmup`；`launch` 创建独立 Scope 并 `Effect.forkDetach` 后台 fiber，把 `{ status: "live", ... }` 存入进程级 `runs` Map [E: packages/core/src/codemode/tool.ts:707]、[E: packages/core/src/codemode/tool.ts:950]。
4. **嵌套工具桥接**：`adaptTool` 将每个注册表工具包装为 `Tool.durable`（若有 `durablePhases`）、`Tool.idempotent`（若 `isIdempotent` 或 `options.codemode.idempotent === true`）或普通函数 [E: packages/core/src/codemode/tool.ts:1359]。对于 `idempotent` 调用，若 `tool.execute.before` 的输出可无损 JSON 序列化，则记录到 `beforeCalls`，挂起恢复重跑时复用该结果而不重复触发 before hook [E: packages/core/src/codemode/tool.ts:810]。
5. **等待与挂起恢复**：`runDurable` 在 `start` 成功后发布 `SessionEvent.Tool.Durable` 把 `runID` 落盘到运行中的 tool part [E: packages/core/src/tool.ts:338]。planned handoff 调用 `suspendAll`（总预算 `SUSPEND_BUDGET = 1_500ms`），通过 `program.suspend()` 序列化 VM 状态与 `RUN_STATE_FORMAT = "run-state/1"` 的 `RunState` 写入快照存储 [E: packages/core/src/codemode/tool.ts:388]、[E: packages/core/src/codemode/tool.ts:528]、[E: packages/core/src/codemode/tool.ts:612]、[E: packages/core/src/codemode/tool.ts:619]。新进程通过 `waitSaved` 校验 `runID`、`sessionID`、`fingerprint` 后恢复执行并删除已消费快照 [E: packages/core/src/codemode/tool.ts:975]、[E: packages/core/src/codemode/tool.ts:1025]。
6. **取消与清理**：普通中断或失败触发 `discard`，停止 live fiber、清理 REPL 恢复状态、调用 `cancelWork` 取消所有已启动的嵌套 durable 调用并删除快照 [E: packages/core/src/codemode/tool.ts:471]。若因 handoff 挂起导致 waiter 分离（写入 `detached` WeakSet），取消 waiter 会保留快照供后续进程恢复 [E: packages/core/src/codemode/tool.ts:345]。若 handoff 失败，`discardSaved` 取消已保存 run 并释放 `parkSaved` [E: packages/core/src/codemode/tool.ts:632]、[E: packages/core/src/codemode/tool.ts:640]。
7. **无模型校验入口**：`CodeModeTool.check` 暴露给自动化等场景，在指定工具子集与 `limits` 下直接执行一次脚本并回收资源 [E: packages/core/src/codemode/tool.ts:1309]。

### 6.2 `CodeModeAgentsPlugin` 与 `CodeModeWorker`

1. **`agent()`（durable）**：`startAgent` 默认使用 `"general"` agent（拒绝 `mode === "primary"`），在子会话 metadata 写入 `codemodeAgent` marker（`kind: "agent"`、`runID`、可选 `schema`/`wrapped`）并发送带 framing 的任务提示 [E: packages/core/src/tool/plugin/codemode-agents.ts:44]、[E: packages/core/src/tool/plugin/codemode-agents.ts:406]。`waitAgent` 恢复执行并等待 `awaitQuiescence`（所有非持久化后台 job、pending inbox 与活跃后代收敛）；若要求 schema 且未调用 `structured_output`，追加一次 `REMINDER_PROMPT` 重试；失败（非限流、非 `aborted`）在 `retries` 预算内于同一子会话重发任务，终态时 `closeAgent` 标记关闭并 `stopTree` [E: packages/core/src/tool/plugin/codemode-agents.ts:46]、[E: packages/core/src/tool/plugin/codemode-agents.ts:342]、[E: packages/core/src/tool/plugin/codemode-agents.ts:449]。
2. **`agent.start()`（worker 句柄）**：创建 `kind: "worker"` 的子会话并交给 `CodeModeWorker.make`。`CodeModeWorker` 用单 fiber + `Queue.unbounded` 将 `ask`、`stop`、`close` 按 JS 调用顺序严格串行化，用 `epoch` 与 `Effect.raceFirst` 取消陈旧或被 `stop`/`close` 抢占的轮次，并在关闭时通过 `markStopping` / `unmarkStopping` 协调子会话停机 [E: packages/core/src/tool/plugin/codemode-worker.ts:44]、[E: packages/core/src/tool/plugin/codemode-worker.ts:45]、[E: packages/core/src/tool/plugin/codemode-worker.ts:98]、[E: packages/core/src/tool/plugin/codemode-worker.ts:173]、[E: packages/core/src/tool/plugin/codemode-worker.ts:187]。
3. **`llm()`**：在未显式指定 `#variant` 时，通过 `lowVariant` 自动倾向选择 `low` / `minimal` / `none` 变体以降低推理开销，调用 `Generate.text` 并在最多 `LLM_ATTEMPTS = 3` 次尝试内附带 schema 校验错误信息重试，同时发布 `SessionEvent.UsageRecorded` [E: packages/core/src/tool/plugin/codemode-agents.ts:45]、[E: packages/core/src/tool/plugin/codemode-agents.ts:745]、[E: packages/core/src/tool/plugin/codemode-agents.ts:827]。
4. **Skills 注册**：插件同时向 `Skill.Service` 注册 `codemode-agents` 指南（内容来自 `packages/core/src/tool/plugin/codemode-agents.md`）[E: packages/core/src/tool/plugin/codemode-agents.ts:57]、[E: packages/core/src/tool/plugin/codemode-agents.ts:812]。

## 7. 设计动机、边缘情况与陷阱

- **顶层工具误调用兜底**：如果模型在启用了 Code Mode 的请求里直接把某个 Code Mode 内工具当顶层工具调用（或被插件重定向），`Tool.snapshot.execute` 会通过 `CodeModeTool.find` 在 inventory 中找回它并按 `codemode: true` 执行（仅当 `execute` 本身被提供时）[E: packages/core/src/tool.ts:730]、[E: packages/core/src/codemode/tool.ts:1486]。
- **目录与 `DirectOffers` 隔离**：`unlisted` 允许调用注册表中未进入当前 inventory 的工具，但其 `offered` 谓词受 `DirectOffers` 覆盖（例如 session context hook 移除某直连工具后，脚本也不能绕过它调用）[E: packages/core/src/codemode/tool.ts:147]、[E: packages/core/src/codemode/tool.ts:1272]、[E: packages/core/src/codemode/tool.ts:1285]。
- **REPL 组挂起原子性**：多个活跃 run 共享同一 REPL 会话时，`suspend` 会把所有 sibling run 标记为同一 `saving` Deferred；若任一快照写入失败，会回滚已写入的快照文件并返回 `false` [E: packages/core/src/codemode/tool.ts:538]、[E: packages/core/src/codemode/tool.ts:583]。
- **中断隔离**：`waitAgent` 与 `awaitQuiescence` 通过 `resumeSession` 等待子会话时把外部 interrupt 转为单个 `CallError`（`worker.drainTurn` 则直接调用 `sessions.resume` 并在 `onInterrupt` 中停止子会话），避免单个子会话被 `opencode.session.interrupt` 打断时掀翻整个脚本和兄弟 `agent()` [E: packages/core/src/tool/plugin/codemode-agents.ts:205]。
- **Diff 归属**：仅当脚本调用的工具名本身匹配 `edit`/`write` 等时 `CodeModeDiffs.around` 才记录 diff，避免命名空间下同名工具污染 `files` 列表 [E: packages/core/src/codemode/tool.ts:816]。
- **格式升级契约**：修改 `RunState`、`AgentData` 或任意 durable tool 的 start 数据格式时必须递增 `RUN_STATE_FORMAT`；`cancel` 仍需尽量兼容上一格式以便丢弃旧快照的在途任务 [E: packages/core/src/codemode/tool.ts:388]。

## Sources

- `packages/core/src/codemode/tool.ts`
- `packages/core/src/tool/plugin/codemode-agents.ts`
- `packages/core/src/tool/plugin/codemode-agents.md`
- `packages/core/src/tool/plugin/codemode-worker.ts`
- `packages/core/src/codemode/agents.ts`
- `packages/core/src/tool.ts`
- `packages/core/src/tool/runtime.ts`
- `packages/core/src/tool/model-policy.ts`
- `packages/schema/src/config/flag.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [Code Mode 子系统](../../subsystems/tools/codemode.md)
- [工具输出边界控制](../../subsystems/tools/output-bounding.md)
- [后台任务执行](../../subsystems/execution/background.md)
- [权限子系统 V2](../../subsystems/execution/permissions-v2.md)
- [Subagent 与后台协同](../../subsystems/session-v2/subagents-background.md)
- [Subagent 工具](./subagent.md)
- [会话控制工具](./session-control.md)
- [工具目录](../../reference/tool-catalog.md)
- [权限动作参考](../../reference/permission-actions.md)
