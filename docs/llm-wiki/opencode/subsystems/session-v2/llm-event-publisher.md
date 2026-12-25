---
id: session-v2.llm-event-publisher
title: Session V2 LLM 流式事件发布与实时叠加
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/session/runner/publish-stream-event.ts
  - packages/core/src/session/runner/live-text.ts
  - packages/core/src/session/runner/live-tool-metadata.ts
symbols:
  - createStreamEventPublisher
  - StepRecord
  - LiveText
  - LiveToolMetadata
related:
  - spine.v2-provider-turn
  - spine.trace-tool-call
  - session-v2.message-lowering
  - session-v2.history-selection
  - session-v2.projector
  - model-layer.llm-schema
  - ref.llm-event-catalog
  - ref.events
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 单步（Step）流式事件持久化适配器：由 `createStreamEventPublisher` 将 `@opencode/ai` 的 `StreamEvent` 流与本地工具执行结果安全写入 `Bus`，对 text/reasoning 增量做 100ms 批处理合并，并维护进程内 `LiveText` 与 `LiveToolMetadata` 叠加表，使客户端在流式过程中读取消息时能看到实时正文与工具进度。

## 能回答的问题

- `createStreamEventPublisher` 在 provider 循环与多个并发工具 fiber 之间靠哪两条不变量保证无需加锁？
- `fragments` 如何做到首片立即发出、后续 100ms 节流合并，且新 block 开始前不乱序？
- 工具参数损坏、超输出长度截断与未完成调用如何通过 `INPUT_FAILURES` 和 `StepRecord` 区分？
- `LiveText` 与 `LiveToolMetadata` 解决什么问题，它们的生命周期边界在哪里？

## 职责边界与关键文件

| 模块 | 职责 | 源文件 |
|---|---|---|
| `createStreamEventPublisher` | 持久化单个 Step 的流式事件、托管与本地工具终态、失败兜底与 `StepRecord` 快照；不执行工具也不启动下一步 | `packages/core/src/session/runner/publish-stream-event.ts` |
| `LiveText` | 进程内 `Map<messageID, string>`，缓存当前打开的 text 块已发布文本供消息读取叠加 | `packages/core/src/session/runner/live-text.ts` |
| `LiveToolMetadata` | 进程内 `Map<messageID, Map<callID, Tool.Metadata>>`，缓存运行中工具最新进度元数据供读取叠加 | `packages/core/src/session/runner/live-tool-metadata.ts` |

## 数据模型

### `StepRecord`（只读状态快照）

`record()` 返回当前 Step 已落盘事实的不可变视图 [E: packages/core/src/session/runner/publish-stream-event.ts:73] [E: packages/core/src/session/runner/publish-stream-event.ts:650]：

- `outputStarted`：模型是否已产生可见输出（禁止透明重试与溢出恢复）[E: packages/core/src/session/runner/publish-stream-event.ts:75]。
- `hasVisibleOutput`：`hasText || tools.size > 0`，其中 `hasText` 要求出现非空白字符 [E: packages/core/src/session/runner/publish-stream-event.ts:477] [E: packages/core/src/session/runner/publish-stream-event.ts:652]。
- `providerFailed` / `failure`：provider 级失败标记与首个记录的 `stepFailure`（如 `content-filter`）[E: packages/core/src/session/runner/publish-stream-event.ts:78] [E: packages/core/src/session/runner/publish-stream-event.ts:436] [E: packages/core/src/session/runner/publish-stream-event.ts:593]。
- `finish`：正常收到 `finish` 时的 `{ finish, rawFinish, native, usage }` [E: packages/core/src/session/runner/publish-stream-event.ts:82]。
- `needsContinuation`：是否存在任意非 `providerExecuted` 且状态为 `called || settled` 的工具调用 [E: packages/core/src/session/runner/publish-stream-event.ts:656]。

### 并发不变量

两条无锁安全规则 [I]：

1. **首个 await 前同步置位**：检查标记（如 `tool.settled`、`stepStarted`）与置位之间不得跨越 yield；`startAssistant` 在等待 `pendingSnapshot` 后再次检查 `if (stepStarted)` 再置 `true`，且 `publish` 整体包裹在 `Effect.uninterruptible` 中 [E: packages/core/src/session/runner/publish-stream-event.ts:140] [E: packages/core/src/session/runner/publish-stream-event.ts:144] [E: packages/core/src/session/runner/publish-stream-event.ts:600]。
2. **不依赖跨源全局顺序**：每个发布 fiber 自身串行，消费者按 `id`/`ordinal` 归并，而非依赖跨源事件到达顺序 [E: packages/core/src/session/runner/publish-stream-event.ts:175]。

## 控制流

### 1. 分片批处理与保序（`fragments`）

1. `deltaBatchInterval = 100` ms [E: packages/core/src/session/runner/publish-stream-event.ts:114]。
2. `text` 与 `reasoning` 均以 `single = true` 创建，禁止在同一时刻打开多个同类块；`toolInput` 不传 `delta` 发射器且允许并发多个工具参数流 [E: packages/core/src/session/runner/publish-stream-event.ts:292] [E: packages/core/src/session/runner/publish-stream-event.ts:293] [E: packages/core/src/session/runner/publish-stream-event.ts:294]。
3. `append` 在 `current.pending` 首次非空且无活跃定时器时，**立即发出首片** `publishDelta(id)`（本身 `Effect.uninterruptible`），然后启动子 fiber（`Effect.forkChild({ startImmediately: true })`）每 100ms 刷新后续累积增量 [E: packages/core/src/session/runner/publish-stream-event.ts:198] [E: packages/core/src/session/runner/publish-stream-event.ts:208] [E: packages/core/src/session/runner/publish-stream-event.ts:231]。
4. 每当打开新的 `text-start`、`reasoning-start` 或 `tool-input-start` 时，先调用 `publishPendingDeltas()` 强刷 text/reasoning 的待发批次，确保事件流顺序与模型生成顺序一致 [E: packages/core/src/session/runner/publish-stream-event.ts:311] [E: packages/core/src/session/runner/publish-stream-event.ts:345] [E: packages/core/src/session/runner/publish-stream-event.ts:468] [E: packages/core/src/session/runner/publish-stream-event.ts:488]。
5. `end` 会中断定时器 fiber、刷空残余 delta、再发布包含全文与合并 `native` 的 `Ended` 事件并移除分片记录 [E: packages/core/src/session/runner/publish-stream-event.ts:236]。

### 2. `StreamEvent` 分发与首 Token / 快照启动

- `beginsOutput` 匹配 `text-start | reasoning-start | tool-input-start | tool-input-error | tool-call`，首次命中即发布 `SessionEvent.Step.FirstToken` [E: packages/core/src/session/runner/publish-stream-event.ts:39] [E: packages/core/src/session/runner/publish-stream-event.ts:463]。
- `startAssistant` 首次调用时等待可选的 `pendingSnapshot`（使快照捕获能与 provider 请求并行重叠），然后发布 `SessionEvent.Step.Started` [E: packages/core/src/session/runner/publish-stream-event.ts:140] [E: packages/core/src/session/runner/publish-stream-event.ts:146]。
- `finish` 刷空所有分片并记录 `stepSettlement`；若 `event.reason === "content-filter"`，置 `providerFailed = true` 并调用 `failAssistant(contentFilterError(...))` [E: packages/core/src/session/runner/publish-stream-event.ts:583] [E: packages/core/src/session/runner/publish-stream-event.ts:593]。

### 3. 工具调用状态机与输入失败恢复

- **`startToolInput`**：允许中继服务在未收到任何参数 delta 前重复发送相同的 `tool-input-start`（`!open.received && toolInput.has(event.id)`），其余重复或工具名漂移一律 `Effect.die` [E: packages/core/src/session/runner/publish-stream-event.ts:333]。
- **`tool-call`**：若缺少前置 `start` 则自动补开；若仍处于打开的 `toolInput` 则先收尾；置 `tool.called = true` 并发布 `SessionEvent.Tool.Called`（非对象参数通过 `asRecord` 包成 `{ value }`）[E: packages/core/src/session/runner/publish-stream-event.ts:36] [E: packages/core/src/session/runner/publish-stream-event.ts:523]。
- **`tool-result`（provider 托管工具）**：校验 `tool.called`；若已结算，迟到的 `error` 结果静默忽略，迟到的成功结果视为双执行并 `Effect.die` [E: packages/core/src/session/runner/publish-stream-event.ts:542] [E: packages/core/src/session/runner/publish-stream-event.ts:551]。当托管工具返回 `type === "json"` 时，向 `native` 写入内部标记 `HOSTED_JSON_RESULT_KEY`（`$opencodeJsonResult: true`），供 `to-llm-message` 原样还原 JSON 回放 [E: packages/core/src/session/runner/publish-stream-event.ts:578]。
- **`toolExecution`（本地工具成功）**：同样校验 `called`、名一致与未结算，强制 `isReadonlyArrayNonEmpty(result.content)` 后发布 `SessionEvent.Tool.Success` [E: packages/core/src/session/runner/publish-stream-event.ts:616] [E: packages/core/src/session/runner/publish-stream-event.ts:625]。
- **输入解析失败**：`INPUT_FAILURES` 区分 `"malformed"`（`tool.input-json`）、`"length"`（`stepSettlement?.finish === "length"` 时的 `tool.input-incomplete`）与 `"incomplete"`，并在错误消息中附带最多 `INPUT_EXCERPT_LIMIT = 2048` 字符的输入摘录 [E: packages/core/src/session/runner/publish-stream-event.ts:46] [E: packages/core/src/session/runner/publish-stream-event.ts:55] [E: packages/core/src/session/runner/publish-stream-event.ts:383] [E: packages/core/src/session/runner/publish-stream-event.ts:670]。
- **错误结算与进度保留**：`failTool` 通过 `failureSnapshot` 将 `tool.progress` 与终态 `metadata` 合并；若是 `subagent` 的 `aborted` 错误且 `progress.sessionID` 为字符串，会在错误文本末尾追加 `(sessionID: ...)` [E: packages/core/src/session/runner/publish-stream-event.ts:127] [E: packages/core/src/session/runner/publish-stream-event.ts:396] [E: packages/core/src/session/runner/publish-stream-event.ts:407]。`failUnsettledTools` 支持 `"hosted" | "all" | "uncalled"` 三种清理范围 [E: packages/core/src/session/runner/publish-stream-event.ts:458]。

### 4. `LiveText` 与 `LiveToolMetadata` 叠加

由于 `Text.Delta` 与 `Tool.Progress` 是 ephemeral 事件不落库，客户端在流式过程中调用 `SessionStore.{messages,messagesWithRefs,message,messageWithRefs}` 时会依次套用 `LiveText.overlay(LiveToolMetadata.overlay(message))`：

- **`LiveText`**：在 `text-start` 置 `""` [E: packages/core/src/session/runner/publish-stream-event.ts:474]，在每次 `Text.Delta` 发布完成后 `append` [E: packages/core/src/session/runner/publish-stream-event.ts:292]，在 `text-end` 与 `flush` 时 `clear` [E: packages/core/src/session/runner/publish-stream-event.ts:388] [E: packages/core/src/session/runner/publish-stream-event.ts:483]。`overlay` 只替换 assistant 的最后一个 `text` part [E: packages/core/src/session/runner/live-text.ts:29]。
- **`LiveToolMetadata`**：在 `progress()` 中 `set` [E: packages/core/src/session/runner/publish-stream-event.ts:606]，在 `failTool`、托管 `tool-result` 与本地 `toolExecution` 时 `clear` [E: packages/core/src/session/runner/publish-stream-event.ts:400] [E: packages/core/src/session/runner/publish-stream-event.ts:555] [E: packages/core/src/session/runner/publish-stream-event.ts:623]。`overlay` 仅向 `status === "running"` 的工具 part 浅合并元数据 [E: packages/core/src/session/runner/live-tool-metadata.ts:37]。

## 设计动机与 gotcha

- **批处理与叠加延迟**：`LiveText.append` 挂在 `contentFragments` 的 delta 回调内部，因此除首片外，后续文本随 100ms 批次刷新进入 `LiveText`（而非逐 token），避免高频率广播压垮 SQLite/SSE 消费者 [E: packages/core/src/session/runner/publish-stream-event.ts:282] [E: packages/core/src/session/runner/publish-stream-event.ts:292]。
- **进程内局限**：`LiveText` 与 `LiveToolMetadata` 均为模块级内存 `Map`，仅覆盖本进程正在执行的步骤；跨进程崩溃恢复后依赖 `Step.Ended`/`Step.Failed` 或已落盘终态事件 [E: packages/core/src/session/runner/live-text.ts:11] [E: packages/core/src/session/runner/live-tool-metadata.ts:11]。
- **托管 JSON 标记不泄漏**：`publish-stream-event` 写入 `HOSTED_JSON_RESULT_KEY` 标记，而 `to-llm-message` 负责在回传 provider 前剥离该内部键 [E: packages/core/src/session/runner/publish-stream-event.ts:578]。
- **错误详情区分**：`publishStepFailure` 仅在 `stepSettlement?.finish === "content-filter"` 时把 `finish` 透传进 `Step.Failed`，避免把普通传输中断标成内容过滤 [E: packages/core/src/session/runner/publish-stream-event.ts:439] [E: packages/core/src/session/runner/publish-stream-event.ts:451]。

## Sources

- `packages/core/src/session/runner/publish-stream-event.ts`
- `packages/core/src/session/runner/live-text.ts`
- `packages/core/src/session/runner/live-tool-metadata.ts`

## 相关

- [V2 Provider 回合](../../spine/v2-provider-turn.md)
- [工具调用追踪](../../spine/trace-tool-call.md)
- [Message Lowering 与媒体子系统](./message-lowering.md)
- [历史选择与存储](./history-selection.md)
- [Projector](./projector.md)
- [LLM Schema](../model-layer/llm-schema.md)
- [LLM 事件目录参考](../../reference/llm-event-catalog.md)
- [事件清单参考](../../reference/events.md)
