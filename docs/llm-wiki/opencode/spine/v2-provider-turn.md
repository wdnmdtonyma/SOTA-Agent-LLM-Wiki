---
id: spine.v2-provider-turn
title: 单 Step 与 Physical Attempt 执行循环
kind: flow
tier: T0
v: v2
source:
  - packages/core/src/session/runner/llm.ts
  - packages/core/src/session/runner/step.ts
  - packages/core/src/session/runner/index.ts
  - packages/core/src/session/runner/retry.ts
  - packages/core/src/session/model-request.ts
  - packages/core/src/session/model-transport.ts
  - packages/core/src/session/runner/publish-stream-event.ts
symbols: [SessionRunnerLLM, SessionStep, SessionRunner, SessionRunnerRetry, SessionModelRequest, SessionModelTransport]
related:
  - spine.v2-overview
  - spine.v2-context-epoch
  - spine.v2-coordinator
  - session-v2.llm-event-publisher
  - session-v2.model-resolution
  - session-v2.compaction
  - model-layer.llm-protocol-engine
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本节点沿用索引路径 `v2-provider-turn`，但在 OpenCode 2.6.7 术语中，一次逻辑模型调用严格称为 **Step**（`turn` 保留给从输入提升到空闲的完整回合）。`SessionRunnerLLM` 驱动无内存工具循环的外层 `drain → advanceToStep → runStep`，单次 **Physical Attempt** 由 `SessionStep.attempt` 执行 `llm.stream`、发布事件、并发调度本地工具并归类重试/媒体裁剪/签名/续传/溢出恢复。

## 能回答的问题

1. `SessionRunnerLLM.drain` 与 `advanceToStep` 如何在控制项、idle 钩子、指令同步与输入提升之间编排？
2. 一个逻辑 Step 为什么可能包含多次 Physical Attempt，各种恢复分支的触发条件是什么？
3. `SessionStep.attempt` 如何在 provider 流式输出的同时重叠启动 snapshot 捕获与本地工具？
4. `SessionModelRequest` 怎样构建请求、执行媒体预算裁剪并挂载 HTTP/WebSocket 插件钩子？
5. 用户拒绝工具权限、Location 关闭或 server handoff 时，运行中的 Step 怎样收尾？

## Step 与 Physical Attempt 循环图

```mermaid
flowchart TD
  Drain["SessionRunnerLLM.drain<br/>(settleStaleCompactions + settleStaleToolCalls)"]
  Advance["advanceToStep 循环<br/>检查 lifecycle.isClosed()"]
  Boundary{"SessionInbox.boundary(reach)"}
  Move["move 控制项:<br/>关闭 WS + 原子 Delivered+Moved → DrainResult.Moved"]
  Compact["manual compaction 控制项:<br/>预览历史并执行 compaction.compact"]
  IdleHook{"BetweenTurns 且无新输入?"}
  RunIdle["触发 experimental.idle<br/>若无新输入则 Complete"]
  Prep["prepareContext (plugins.awaitActivation<br/>→ select → InstructionState.prepare)<br/>→ recordStep → inbox.promote → loadContext"]
  AttemptLoop["runStep: Physical Attempt 循环"]
  AutoCmp{"auto compaction 触发?"}
  BuildReq["SessionModelRequest.primary()<br/>(hook / media budget / WebSocket)"]
  Stream["SessionStep.attempt<br/>llm.stream + 并发本地工具 + snapshot"]
  Outcome{"SessionStep.Outcome"}
  Retry["Retry (退避 + RetryScheduled)"]
  Trim["TrimMedia (最多 4 次) / RequireSignature / RecoverFull"]
  Overflow["Compacted (重建 Step, 同逻辑步号)"]
  Cont["OutputLimit/Empty<br/>(无工具续跑时最多续写 2 次)"]
  NextStep["needsContinuation=true → step++ 继续<br/>false → BetweenTurns"]

  Drain --> Advance --> Boundary
  Boundary -- move --> Move
  Boundary -- compaction --> Compact --> Advance
  Boundary -- 空/Parked --> IdleHook
  IdleHook -- 是 --> RunIdle
  IdleHook -- 否 --> Prep
  Boundary -- Promote/Forced --> Prep
  Prep --> AttemptLoop --> AutoCmp
  AutoCmp -- completed --> AttemptLoop
  AutoCmp -- skipped --> BuildReq --> Stream --> Outcome
  Outcome -- Retry --> Retry --> AttemptLoop
  Outcome -- Trim/Sig/Full --> Trim --> AttemptLoop
  Outcome -- Compacted --> Overflow --> AttemptLoop
  Outcome -- OutputLimit/Empty --> Cont --> AttemptLoop
  Outcome -- Completed --> NextStep --> Advance
```

## 端到端编号步骤

1. **Drain 启动与孤儿清理**（`packages/core/src/session/runner/llm.ts`）：`drain` 以 `{ root: true }` 开启独立 trace，先确认在未强制 `Fresh` 时确实存在可 drain 工作；随后 `yield* plugins.awaitActivation`，再按倒序清理遗留的 `running` compaction（`settleStaleCompactions`）和 `streaming`/`running` 工具调用及未闭合 assistant 行（`settleStaleToolCalls`），绝不盲目重放有副作用的工具 [E: packages/core/src/session/runner/llm.ts:97] [E: packages/core/src/session/runner/llm.ts:550] [E: packages/core/src/session/runner/llm.ts:580]。
2. **Boundary 决策与控制项执行**（`advanceToStep`）：每轮循环先检查 `lifecycle.isClosed()`（若已关闭则返回 `DrainResult.Reloaded` 交由外层重新路由）[E: packages/core/src/session/runner/llm.ts:119]。在 `inbox.serialized` 下读取 `SessionInbox.boundary(db, sessionID, reach(at, entering, promotable))` [E: packages/core/src/session/runner/llm.ts:124]：
   - 若为 `move`：关闭会话 WebSocket，同事务发布 `InboxDelivered` + `Moved`，返回 `DrainResult.Moved` [E: packages/core/src/session/runner/llm.ts:135]。
   - 若为 `compaction`：同事务发布 `InboxDelivered` + `Compaction.Started { reason: "manual" }`，预览历史并运行 `compaction.compact`，完成后清空 learned `mediaLimits` [E: packages/core/src/session/runner/llm.ts:130]。
   - 若为 `BetweenTurns` 且无新输入：触发插件 `session.experimental.idle` 钩子；若钩子未入箱新工作则返回 `DrainResult.Complete`（`Parked` 或非 `BetweenTurns` 的纯控制项 drain 会跳过该钩子直接返回）[E: packages/core/src/session/runner/llm.ts:211] [E: packages/core/src/session/runner/llm.ts:218]。
3. **准备上下文与提升输入**：调用 `prepareContext`（等待插件激活 → `context.select` → `InstructionState.prepare` 提交本轮指令基线/增量），随后调用 `recordStep` 触发 `session.experimental.step`（若产出消息则直写历史），再调用 `inbox.promote` [E: packages/core/src/session/runner/llm.ts:235] [E: packages/core/src/session/runner/llm.ts:269] [E: packages/core/src/session/runner/llm.ts:282]。若准备期间有新控制项插入（`promoted === undefined`），退回循环顶部先处理控制项；若 `promoted > 0`，将 `step` 重置为 `1` 并在无父会话且无标题时异步 fork `title.generate` [E: packages/core/src/session/runner/llm.ts:244] [E: packages/core/src/session/runner/llm.ts:247]。`loadContext` 加载模型与活跃历史，并在需要时补写 `CodeModeRepl.EMPTY_NOTICE` [E: packages/core/src/session/runner/llm.ts:291]。
4. **Auto Compaction 与请求装配**（`runStep`）：在每次 Physical Attempt 开始前先运行 `compaction.compact({ reason: "auto" })`；若触发了压缩则更换 `assistantMessageID` 并重新进入循环 [E: packages/core/src/session/runner/llm.ts:308] [E: packages/core/src/session/runner/llm.ts:333] [E: packages/core/src/session/runner/llm.ts:335]。若通过，触发异步 `compaction.precompute` 预计算检查 [E: packages/core/src/session/runner/llm.ts:348]。若达到 `agent.info.steps` 上限，会在消息末尾追加 `MAX_STEPS_PROMPT`（对于结构化 `codemode_agents` 则要求只调用 `endsTurnTool`）[E: packages/core/src/session/runner/llm.ts:349]。
5. **`SessionModelRequest` 装配与媒体/传输处理**（`packages/core/src/session/model-request.ts`）：
   - 先运行对应钩子（`context` / `compaction` / `generate` / `title`），通过对象身份保留工具改名 [E: packages/core/src/session/model-request.ts:488]。
   - 若启用 `full_codemode` 且包含 `execute`，把系统提示中的并行调用说明替换为 Code Mode 批处理脚本说明 [E: packages/core/src/session/model-request.ts:535]。
   - `unsupportedParts` 过滤模型/API 不支持的音频/视频/图片格式与加密 PDF [E: packages/core/src/session/model-request.ts:337]；`boundMedia` 按触发/目标双阈值（图片 `25 MiB → 15 MiB`，音视频 `60 MiB / 4 个 → 30 MiB / 2 个`）从最旧媒体裁剪，维持前缀提示缓存稳定 [E: packages/core/src/session/model-request.ts:58] [E: packages/core/src/session/model-request.ts:62] [E: packages/core/src/session/model-request.ts:382]。
   - 注入 `x-opencode-session-id`、`x-session-affinity` 等亲和头，以及 `session.model.request`、`http.request`/`http.response` 钩子 [E: packages/core/src/session/model-request.ts:550] [E: packages/core/src/session/model-request.ts:646]。若 `model.transport === "websocket"` 且请求传入 `webSocket: "session"`（primary 请求由 `SessionRunnerLLM` 传入），经 `SessionModelTransport`（`model.chunkTimeout ?? IDLE_TIMEOUT_MS`，默认 `30 min`）复用会话 WebSocket 并挂载 `experimental.ws.handshake`/`experimental.ws.send`/`experimental.ws.receive` 拦截器 [E: packages/core/src/session/model-request.ts:585] [E: packages/core/src/session/model-transport.ts:15]。
6. **单次 Physical Attempt 执行**（`SessionStep.attempt@packages/core/src/session/runner/step.ts`）：
   - 后台立即 fork `snapshots.capture()`，让起始快照与 provider 请求并行完成，仅在发布 `Step.Started` 前等待 [E: packages/core/src/session/runner/step.ts:85] [E: packages/core/src/session/runner/step.ts:153]。
   - `llm.stream` 在 `LLM.stream` span 内逐事件交给 `createStreamEventPublisher` 落盘与广播；每收到一个非 `providerExecuted` 的 `tool-call` 且 `Tool.Called` 落盘后，立即 fork 工具执行 fiber（先 `executeTool`，再 `toolOutput.truncate`，再经 `publisher.toolExecution` 或 `failTool` 发布终态）[E: packages/core/src/session/runner/step.ts:146] [E: packages/core/src/session/runner/step.ts:163] [E: packages/core/src/session/runner/step.ts:166]。
   - 等待所有工具 fiber 时采用 `raceAll`：任意非 handoff 中断的工具失败会立刻触发 `stopTools`（对用户停止给支持协同取消的工具 `5 seconds` 窗口）[E: packages/core/src/session/runner/step.ts:117] [E: packages/core/src/session/runner/step.ts:206] [E: packages/core/src/session/runner/step.ts:484]。
   - 若正在进行 daemon/Code Mode handoff 且不是用户停止、无交互拒绝，则直接中断退出并保留未结算调用交由新服务端接管 [E: packages/core/src/session/runner/step.ts:218]。
7. **Attempt 恢复与结算顺序**（`packages/core/src/session/runner/step.ts`）：
   - **未开始输出前（`!recorded.outputStarted`，涵盖 `text-start`/`reasoning-start`/`tool-input-start`/`tool-input-error`/`tool-call`）**：依次尝试 `TrimMedia`（`MediaLimit`/`PayloadTooLarge`，最多 `MAX_MEDIA_RECOVERIES = 4` 次）、`Compacted`（`ContextOverflow`/`PayloadTooLarge` 单次溢出压缩）、`RequireSignature`（`InvalidReasoning` 且含空 thinking 签名）、`RecoverFull`（网络 `retry-full` / `rotate-and-retry-full` 单次全量重建）[E: packages/core/src/session/runner/publish-stream-event.ts:39] [E: packages/core/src/session/runner/step.ts:246] [E: packages/core/src/session/runner/step.ts:262] [E: packages/core/src/session/runner/step.ts:277] [E: packages/core/src/session/runner/step.ts:327] [E: packages/core/src/session/runner/llm.ts:46]。
   - **通用重试**（`SessionRunnerRetry`）：对可重试错误或已输出后的中断流，经 `ModelRetry.policy` 与 `session.retry` 钩子决定退避；发布 `SessionEvent.RetryScheduled` 后 sleep [E: packages/core/src/session/runner/retry.ts:30] [E: packages/core/src/session/runner/retry.ts:65]。未输出前复用同一 `assistantMessageID`；已输出后保留失败片段并切换新 `assistantMessageID` [E: packages/core/src/session/runner/llm.ts:476] [E: packages/core/src/session/runner/step.ts:331]。
   - **终态落盘**：捕获结束快照与变更文件列表，计算费用 `SessionUsage.record`，发布 `Step.Failed` 或 `Step.Ended` [E: packages/core/src/session/runner/step.ts:391]。
   - **结果分派**：`content-filter` 直接终态失败；用户拒绝权限/问题则调 `stopReason("user")` 并中断；`finish === "length"`（无工具续跑时；若 `needsContinuation` 为真则先继续执行工具）或无可见输出（`hasVisibleOutput` 为假）的 `stop` 各最多自动续写 2 次（连续 3 条则报 `output-limit` / `empty-response`）[E: packages/core/src/session/runner/llm.ts:478] [E: packages/core/src/session/runner/llm.ts:496] [E: packages/core/src/session/runner/step.ts:408] [E: packages/core/src/session/runner/step.ts:422]。成功且有本地工具调用时返回 `needsContinuation = true`（除非触发 `endsTurnTool` 或 `lastStep`），递增 `step` 后进入下一轮 `advanceToStep`。

## 关键决策点

- **为什么 `advanceToStep` 与 `runStep` 不直接写 `while` 工具循环**：任何本地工具产出都必须先持久投影进 SQLite，下一 Step 从 `context.load` 重建请求，保证恢复、压缩、steer 注入与权限策略对每一步一致。
- **为什么 `boundMedia` 采用双阈值而非每新增一张就裁**：只有总大小越过 `trigger` 才一次性裁回 `target`，把前缀改动限制在间隔发生的批处理边界，显著提高提示缓存命中率 [E: packages/core/src/session/model-request.ts:433]。
- **为什么 `http.request` 钩子保留原对象引用时跳过克隆 body**：避免为未改请求的插件在内存中复制一份包含多张截图的完整请求体 [E: packages/core/src/session/model-request.ts:682]。

## 深入阅读

- 上下文与指令生命周期：[v2-context-epoch.md](./v2-context-epoch.md)
- 流事件发布器：[llm-event-publisher.md](../subsystems/session-v2/llm-event-publisher.md)
- 模型解析：[model-resolution.md](../subsystems/session-v2/model-resolution.md)
- 压缩子系统：[compaction.md](../subsystems/session-v2/compaction.md)
- LLM 协议引擎：[llm-protocol-engine.md](../subsystems/model-layer/llm-protocol-engine.md)

## Sources

- `packages/core/src/session/runner/llm.ts`
- `packages/core/src/session/runner/step.ts`
- `packages/core/src/session/runner/index.ts`
- `packages/core/src/session/runner/retry.ts`
- `packages/core/src/session/runner/publish-stream-event.ts`
- `packages/core/src/session/model-request.ts`
- `packages/core/src/session/model-transport.ts`
- `AGENTS.md`

## 相关

- [v2-overview.md](./v2-overview.md)
- [v2-context-epoch.md](./v2-context-epoch.md)
- [v2-coordinator.md](./v2-coordinator.md)
- [llm-event-publisher.md](../subsystems/session-v2/llm-event-publisher.md)
- [model-resolution.md](../subsystems/session-v2/model-resolution.md)
- [compaction.md](../subsystems/session-v2/compaction.md)
- [llm-protocol-engine.md](../subsystems/model-layer/llm-protocol-engine.md)
