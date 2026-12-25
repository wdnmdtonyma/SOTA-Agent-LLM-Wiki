---
id: session-v2.usage-stats-errors
title: 用量计费、统计聚合、标题生成与错误归一
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/session/usage.ts
  - packages/core/src/session/stats.ts
  - packages/core/src/session/title.ts
  - packages/core/src/session/error.ts
  - packages/core/src/session/to-session-error.ts
  - packages/core/src/usage-limits.ts
symbols:
  - SessionUsage
  - SessionUsage.tokens
  - SessionUsage.calculateCost
  - SessionUsage.record
  - SessionUsage.add
  - SessionStats
  - SessionStats.get
  - SessionStats.InvalidRangeError
  - SessionTitle
  - SessionTitle.Service
  - SessionTitle.isUntitled
  - SessionErrors
  - NotFoundError
  - FolderNotFoundError
  - InvalidListCursorError
  - MessageNotFoundError
  - ForkEmptyError
  - MessageDecodeError
  - AgentNotFoundError
  - StepFailedError
  - PromptConflictError
  - SyntheticConflictError
  - AttachmentError
  - CompactionConflictError
  - BusyError
  - InboxConflictError
  - ShellStartError
  - SkillNotFoundError
  - ClosedError
  - ToolFailureWithNote
  - toSessionError
  - legacyNames
  - contentFilterError
  - UsageLimits
  - UsageLimits.Service
  - UsageLimits.UnavailableError
related:
  - session-v2.model-resolution
  - session-v2.compaction
  - session-v2.projector
  - spine.v2-event-sourcing
  - model-layer.model-catalog-v2
  - execution.permissions-v2
  - execution.machines-environments
  - ref.events
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本节点汇总 OpenCode 2.x 的五组会话支撑模块：token 与费用归一（`usage`）、跨时间窗使用统计（`stats`）、防覆盖的自动标题生成（`title`）、会话错误模型与 `AIError` → `SessionError` 映射（`error` / `to-session-error`），以及 OpenCode Console 预算与 Go 配额查询（`usage-limits`）。

## 能回答的问题

- `SessionUsage.record` 在 provider 返回 `cost` 与 `contextTokens` 时如何计费和重缩放 token？
- `SessionStats.get` 如何分片扫描消息、工具调用与 compaction `UsageRecorded` 事件并避免 fork 重复计费？
- `SessionTitle.generate` 怎样过滤 Responses 的 `commentary` 阶段并防止覆盖并发手动重命名？
- `toSessionError` 如何把 ChatGPT token sharing、OpenCode Go、预算上限、证书错误和远端机器错误映射到稳定 `SessionError.Error`？
- `UsageLimits.get` 如何并行拉取 Console budgets 与 Go 配额并在首次发现 Go 时触发 provider 刷新？

## 职责边界

- `SessionUsage`：纯函数，把 `@opencode/ai` `Usage` 转为非负 `TokenUsage.Info` 与 `Money.USD`，支持分层上下文定价（`tier.type === "context"`）。[E: packages/core/src/session/usage.ts:11] [E: packages/core/src/session/usage.ts:22] [E: packages/core/src/session/usage.ts:57]
- `SessionStats`：按 31 天滚动窗口扫描 SQLite 会话、消息、工具（`session_part` 与内联 `$.content` 双路径）和 compaction 费用事件，支持 `tools: "none" | "summary" | "full"`。[E: packages/core/src/session/stats.ts:74] [E: packages/core/src/session/stats.ts:81] [E: packages/core/src/session/stats.ts:189] [E: packages/core/src/session/stats.ts:316]
- `SessionTitle`（Location-scoped `@opencode/SessionTitle`）：用首条用户消息或近期有界对话生成/重生标题（截断上限 100 字符），若主选模型失败则回落到会话主模型，并在提交前校验事件序号与并发 rename 标记。[E: packages/core/src/session/title.ts:21] [E: packages/core/src/session/title.ts:34] [E: packages/core/src/session/title.ts:177] [E: packages/core/src/session/title.ts:182]
- `SessionErrors`（`error.ts`）与 `to-session-error.ts`：前者定义 17 个会话层 tagged error；后者将 `AIError`、权限、工具、模型解析、认证与机器错误映射为模型/UI 统一的 `SessionError.Error`。[E: packages/core/src/session/error.ts:10] [E: packages/core/src/session/to-session-error.ts:58]
- `UsageLimits`（Location-scoped `@opencode/UsageLimits`）：查询当前 Location 绑定的 `opencode` Console 连接的预算策略与 Go 用量仪表盘。[E: packages/core/src/usage-limits.ts:28] [E: packages/core/src/usage-limits.ts:48]

## 1. 用量与费用归一（`SessionUsage`）

- `tokens` 对 `nonCachedInputTokens`、`Usage.visibleOutputTokens`、`reasoningTokens`、`cacheReadInputTokens`、`cacheWriteInputTokens` 做有限数与非负夹紧。[E: packages/core/src/session/usage.ts:11]
- `calculateCost` 优先匹配满足 `context > cost.tier.size` 的**最大** `context` 分层单价，否则回落到无 `tier` 默认项；按百万 token 计算，`(output + reasoning)` 共同按 `cost.output` 计价。[E: packages/core/src/session/usage.ts:22] [E: packages/core/src/session/usage.ts:25] [E: packages/core/src/session/usage.ts:31]
- `record` 在 `usage.cost.source === "provider"` 时**无条件采信** provider 上报金额（包括 0）；同时通过 `contextSizedTokens` 把 `tokens` 的 prompt 部分（`input + cache.read + cache.write`）调整为 `usage.contextTokens`（偏大时补进 `input`，偏小时按比例缩减缓存读写并用余数保底 `input`），但**费用仍按原始 `billed` 计费**。[E: packages/core/src/session/usage.ts:43] [E: packages/core/src/session/usage.ts:57] [E: packages/core/src/session/usage.ts:65]

## 2. 统计聚合（`SessionStats`）

1. 默认 `to = Date.now()`，未传 `from` 时查最早一条有效 `user`/`assistant` 消息时间；所有查询均过滤 `(session.fork_session_id IS NULL OR message.time_created >= session.time_created)`，避免把 fork 继承的源历史重复计入。[E: packages/core/src/session/stats.ts:83] [E: packages/core/src/session/stats.ts:97]
2. 按 `Window = 31 * 24 * 60 * 60 * 1_000` 串行分窗（`concurrency: 1`）扫描 `user`/`assistant` 消息，累计根会话/子代理数、根会话 `prompts`、总 `steps`、按时区 `Intl.DateTimeFormat` 归桶的每日活跃度、连续活跃天数 `streak` 及按 `providerID/modelID#variant` 聚合的模型明细。[E: packages/core/src/session/stats.ts:74] [E: packages/core/src/session/stats.ts:120] [E: packages/core/src/session/stats.ts:153] [E: packages/core/src/session/stats.ts:167]
3. `toolMode !== "none"` 时通过 `UNION ALL` 同时扫描 `session_part` 表与旧格式内联 `json_each(message.data, '$.content')` 中的 `tool` 条目；`full` 模式额外计算每个工具的耗时中位数 `durationP50`（`completed - coalesce(ran, created)`）。[E: packages/core/src/session/stats.ts:189] [E: packages/core/src/session/stats.ts:193] [E: packages/core/src/session/stats.ts:208] [E: packages/core/src/session/stats.ts:374]
4. 最后批量查询 `EventTable` 中版本化的 `SessionEvent.UsageRecorded` 且 `$.source = 'compaction'` 的事件，并入总 `tokens` 与 `cost`（不计入 `models` 或 `steps`）。[E: packages/core/src/session/stats.ts:316] [E: packages/core/src/session/stats.ts:331] [E: packages/core/src/session/stats.ts:333] [E: packages/core/src/session/stats.ts:345]

## 3. 自动标题生成（`SessionTitle`）

1. 通过 `bus.project(SessionEvent.Renamed, ...)` 维护内存 `inFlight` 集合：生成期间只要提交过任意重命名（即使文本相同），对应 `watch.renamed` 即置 `true`。[E: packages/core/src/session/title.ts:60] [E: packages/core/src/session/title.ts:62] [E: packages/core/src/session/title.ts:65]
2. 若当前已有非兜底标题（`!isUntitled(session)`），则取首条用户消息前 2000 字符与近期对话尾部拼入总长 `MAX_CONTEXT_LENGTH = 8_000` 的重生提示；否则仅用首条用户消息。[E: packages/core/src/session/title.ts:22] [E: packages/core/src/session/title.ts:150] [E: packages/core/src/session/title.ts:154] [E: packages/core/src/session/title.ts:166]
3. `attempt` 先调用 `context.request.title`（若 `title` hook 直接给了 `event.result` 则短路）；流式读取期间追踪 `event.native?.[metadataKey]?.phase`，将 `commentary` 块加入黑名单过滤，只取最终文本的第一条非空行；无论成功、失败或被中断均上报 `UsageRecorded(source: "title")`。[E: packages/core/src/session/title.ts:71] [E: packages/core/src/session/title.ts:97] [E: packages/core/src/session/title.ts:104] [E: packages/core/src/session/title.ts:119] [E: packages/core/src/session/title.ts:121]
4. 若 `selection.selected` 失败且与 `selection.primary` 不同，则再回落 `primary` 尝试一次；提交前比较 `latestSequence + 1`、`!watch.renamed` 与当前标题未变，并在 `commit` 回调中用 `TitleChanged` 乐观锁阻止并发抢写。[E: packages/core/src/session/title.ts:177] [E: packages/core/src/session/title.ts:182] [E: packages/core/src/session/title.ts:192]

## 4. 错误体系与映射（`error.ts` / `to-session-error.ts`）

### `SessionErrors` 17 个 TaggedError

`NotFoundError`、`FolderNotFoundError`、`InvalidListCursorError`、`MessageNotFoundError`、`ForkEmptyError`、`MessageDecodeError`、`AgentNotFoundError`、`StepFailedError`、`PromptConflictError`、`SyntheticConflictError`、`AttachmentError`、`CompactionConflictError`、`BusyError`、`InboxConflictError`、`ShellStartError`、`SkillNotFoundError`、`ClosedError`。[E: packages/core/src/session/error.ts:10] [E: packages/core/src/session/error.ts:53] [E: packages/core/src/session/error.ts:115]

### `toSessionError` 与 `legacyNames` 关键映射规则

| 输入原因 / 体征 | 映射 `SessionError.type` | 说明 |
|---|---|---|
| `ToolFailureWithNote` | 复用 `cause.sessionError` | 保留底层 typed cause 同时在 message 前附注提示 [E: packages/core/src/session/to-session-error.ts:47] [E: packages/core/src/session/to-session-error.ts:59] |
| body 含 `subscription_sharing_*usage_limit_exceeded` | `provider.chatgpt-limit` / `provider.chatgpt-workspace-limit` | 优先于通用 reason，覆盖 HTTP 与 stream 错误 [E: packages/core/src/session/to-session-error.ts:62] |
| `Authentication` 403 + `GoRefusal.decode` 命中 | `provider.go-access` | 表示 Go 订阅过期/暂停，不误导用户更换凭据 [E: packages/core/src/session/to-session-error.ts:70] |
| `QuotaExceeded` body 关键词 | `provider.go-active` / `provider.free-limit` / `provider.budget-limit` / `provider.model-budget-limit` / `provider.go-limit` | 识别 Console 各类配额与免费额度错误 [E: packages/core/src/session/to-session-error.ts:74] [E: packages/core/src/session/to-session-error.ts:189] [E: packages/core/src/session/to-session-error.ts:196] |
| `Network` 且 `ModelRetry.isUnreachable` | `provider.transport` | 改写为可定位主机的 `Can't reach <host>` 文案 [E: packages/core/src/session/to-session-error.ts:87] [E: packages/core/src/session/to-session-error.ts:205] |
| 证书校验失败（`ModelRetry.isCertificateFailure`） | 原类型 + `CERTIFICATE_HINT` | 附加 `opencode service set env NODE_EXTRA_CA_CERTS` 提示 [E: packages/core/src/session/to-session-error.ts:219] |
| `Permission.BlockedError` / `CorrectedError` | `permission.rejected` | 透传 message 或 feedback [E: packages/core/src/session/to-session-error.ts:90] |
| `ToolFailure` / `Tool.Error` | `tool.execution` 或解包原因 | 优先递归提取 `machineMessage`；子错误消息为空时保底外层消息 [E: packages/core/src/session/to-session-error.ts:92] [E: packages/core/src/session/to-session-error.ts:230] |
| `SessionRunnerModel` / `ModelResolver` 路由错误 | `provider.no-route`（`UnsupportedCompactionError` → `provider.unsupported-operation`） | `Integration.AuthorizationError` → `provider.auth` [E: packages/core/src/session/to-session-error.ts:103] [E: packages/core/src/session/to-session-error.ts:107] [E: packages/core/src/session/to-session-error.ts:116] |

`legacyNames(reason)` 维护了全量穷尽映射，保持 `span error.type`（`tag`）、日志分类（`kind`）与 `SessionError.type` 向后兼容（例如 `Timeout` 仅 `scope === "poll"` 归为 `provider.timeout`，HTTP 超时归为 `provider.transport`；`Incomplete` 按 `finish.reason` 分流）。[E: packages/core/src/session/to-session-error.ts:125] [E: packages/core/src/session/to-session-error.ts:153] [E: packages/core/src/session/to-session-error.ts:175]

## 5. Console 预算与 Go 配额（`UsageLimits`）

- 仅当当前 Location 存在活跃的非 `external` `opencode` 集成凭据且 `metadata.orgID` 为字符串时查询，否则返回 `undefined`。[E: packages/core/src/usage-limits.ts:49] [E: packages/core/src/usage-limits.ts:55]
- 在 15s 总超时下并发请求 `GET ${server}/api/policies/current-budgets`（403 视为服务账号无预算返回 `[]`）与 `GET ${origin}/zen/go/v1/usage`（带 `x-opencode-org-id`，403 视为未订阅返回 `undefined`）。[E: packages/core/src/usage-limits.ts:59] [E: packages/core/src/usage-limits.ts:63] [E: packages/core/src/usage-limits.ts:120] [E: packages/core/src/usage-limits.ts:126] [E: packages/core/src/usage-limits.ts:166] [E: packages/core/src/usage-limits.ts:174]
- 首次读到 `go !== undefined` 时调用 `refreshes.request("opencode")` 刷新 provider 插件以拉入 Go 模型，并以每 workspace 1 分钟节流防止结账轮询风暴。[E: packages/core/src/usage-limits.ts:39] [E: packages/core/src/usage-limits.ts:67]

## 设计动机与权衡

- **费用与上下文大小分离**：provider 返回 `contextTokens` 与计费维度可能不一致（例如长上下文折算或缓存计价口径差异），`SessionUsage.record` 分别保留计费精度与窗口占比准确性。[E: packages/core/src/session/usage.ts:57]
- **稳定遥测命名**：`legacyNames` 把新版细分 `AIError` reason（如 `InvalidReasoning`、`MediaLimit`）折叠回既有事件/span/日志枚举，避免破坏监控面板与告警查询。[E: packages/core/src/session/to-session-error.ts:125]
- **标题乐观锁防竞态**：同时使用 `watch.renamed` 内存投影与 DB 序列号 `expectedSequence` 双保险，确保生成耗时期间用户的重命名永不被覆盖。[E: packages/core/src/session/title.ts:182]

## gotcha

- `SessionStats.get` 中的历史行可能包含旧版未夹紧的负 token 值，因此 `rowTokens` 在 SQL 聚合前再次执行 `Math.max(0, value ?? 0)`。[E: packages/core/src/session/stats.ts:394]
- `SessionTitle.attempt` 对 `event.native?.[metadataKey]?.phase` 的判断是动态切换的（`final_answer` 或 `null` 会移出 `commentary`），因为 Responses API 可能在文本块结束时才回填阶段。[E: packages/core/src/session/title.ts:104]
- `SessionStats.get` 的 `compaction` 费用来自 `EventTable` 而非 `SessionMessageTable`，且只并入顶层 `totals.tokens`/`totals.cost`，不计入 `models` 分布。[E: packages/core/src/session/stats.ts:331] [E: packages/core/src/session/stats.ts:345]
- `UsageLimits` 的 `announce` 节流 map 仅驻留内存，Location 重建或进程重启后首次读到 Go 会再次请求一次刷新。[E: packages/core/src/usage-limits.ts:39]

## Sources

- `packages/core/src/session/usage.ts`
- `packages/core/src/session/stats.ts`
- `packages/core/src/session/title.ts`
- `packages/core/src/session/error.ts`
- `packages/core/src/session/to-session-error.ts`
- `packages/core/src/usage-limits.ts`

## 相关

- [Runner 模型解析、请求构建、传输与重试](./model-resolution.md)
- [V2 自动/溢出与后台压缩](./compaction.md)
- [Session Projector](./projector.md)
- [V2 事件溯源](../../spine/v2-event-sourcing.md)
- [V2 模型目录](../model-layer/model-catalog-v2.md)
- [V2 权限引擎](../execution/permissions-v2.md)
- [远程机器与环境](../execution/machines-environments.md)
- [事件参考](../../reference/events.md)
