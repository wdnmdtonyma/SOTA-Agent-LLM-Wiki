---
id: subsys.coding-agent.usage-accounting
title: 会话用量与成本归集
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/usage-totals.ts
  - packages/coding-agent/src/core/billing.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/extensions/loader.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/session-manager.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/src/modes/interactive/components/footer.ts
  - packages/coding-agent/src/core/settings-defaults.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/test/agent-session-stats.test.ts
  - packages/coding-agent/test/session-context-edit.test.ts
  - packages/agent/src/types.ts
  - packages/agent/src/agent-loop.ts
  - packages/ai/src/types.ts
  - packages/coding-agent/src/core/compaction/compaction.ts
  - packages/coding-agent/src/core/compaction/branch-summarization.ts
  - packages/coding-agent/src/core/cache-warmer.ts
  - packages/coding-agent/test/branch-summarization.test.ts
  - packages/coding-agent/CHANGELOG.md
symbols:
  - UsageTotals
  - combineUsage
  - getUsageCostBreakdown
  - getBillingLabel
  - handleBillingResponse
  - getSessionStats
  - addCompactionCostNotice
  - estimateProjectedContextTokens
related:
  - ref.coding-agent.session-format
  - subsys.agent-core.compaction
  - subsys.agent-core.branch-summary
  - surface.extensions.events
  - subsys.coding-agent.agent-session
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 会话统计归集 assistant、tool result、compaction、branch summary 与 `usage` entry(含 cache warming 及扩展通过 `pi.appendUsage()` 写入的记账); `combineUsage()` 现保留 `imageOutput` 并按全量合取传播 `Usage.cost.totalFromProvider`; footer 通过 `core/billing.ts` 显示 Radius `(sub)` / `(payg)` 或订阅标识。

## 归集模型

`UsageTotals` 累加 `input`、`output`、`cacheRead`、`cacheWrite` 与 `cost`; `getUsageCostBreakdown()` 用 `provider/(responseModel ?? model)` 聚合 assistant, 用 `provider/model` 聚合 `type: "usage"` entry, 用统一的 `Tools/summaries` 聚合带 usage 的 tool result、branch summary 和 compaction, 并按成本降序返回非空桶 [E: packages/coding-agent/src/core/usage-totals.ts:4] [E: packages/coding-agent/src/core/usage-totals.ts:22] [E: packages/coding-agent/src/core/usage-totals.ts:66] [E: packages/coding-agent/src/core/usage-totals.ts:72] [E: packages/coding-agent/src/core/usage-totals.ts:75] [E: packages/coding-agent/src/core/usage-totals.ts:78] [E: packages/coding-agent/src/core/usage-totals.ts:81] [E: packages/coding-agent/src/core/usage-totals.ts:95]。

`combineUsage()` 在合并两条 `Usage` 时保留可选的 `cacheWrite1h`、`reasoning` 和 `imageOutput` 分项; `cost.totalFromProvider` 仅当两方均为 `true` 时才置为 `true`, 确保汇总金额只有在所有组成部分都由 provider 实报时才标记为实报账单 [E: packages/coding-agent/src/core/usage-totals.ts:31] [E: packages/coding-agent/src/core/usage-totals.ts:43] [E: packages/coding-agent/src/core/usage-totals.ts:44] [E: packages/coding-agent/src/core/usage-totals.ts:54] [E: packages/ai/src/types.ts:503] [E: packages/ai/src/types.ts:517]。

usage 进入产品 session entry contract: `CompactionEntry` 与 `BranchSummaryEntry` 都有 optional `usage?: Usage` [E: packages/coding-agent/src/core/session-manager.ts:99] [E: packages/coding-agent/src/core/session-manager.ts:113]。独立的 `UsageEntry`(`type: "usage"`)携带 `kind` / `provider` / `model` / `usage` / 可选 `note`, 不参与 LLM context [E: packages/coding-agent/src/core/session-manager.ts:80] [E: packages/coding-agent/src/core/session-manager.ts:1287] [E: packages/coding-agent/src/core/session-manager.ts:465]。

扩展现可通过 `pi.appendUsage(record)` 写入 `type: "usage"` entry(如 `"subagent"` 等自定义来源): `extensions/loader.ts` 把调用转发到 `runtime.appendUsage()`, `AgentSession` 在 `_bindExtensionCore()` 里调 `this.sessionManager.appendUsage(kind, provider, model, usage, note)` 并发出 `entry_appended` 事件 [E: packages/coding-agent/src/core/extensions/types.ts:1839] [E: packages/coding-agent/src/core/extensions/types.ts:2177] [E: packages/coding-agent/src/core/extensions/loader.ts:420] [E: packages/coding-agent/src/core/extensions/loader.ts:422] [E: packages/coding-agent/src/core/agent-session.ts:3689] [E: packages/coding-agent/src/core/agent-session.ts:3690] [E: packages/coding-agent/src/core/agent-session.ts:3691]。

tool usage 的 carrier chain 是 `AgentToolResult.usage` → `afterToolCall` 保留或覆盖 → `ToolResultMessage.usage` → session message entry; 源码不会另行估算缺失的 tool usage [E: packages/agent/src/types.ts:442] [E: packages/agent/src/types.ts:98] [E: packages/agent/src/agent-loop.ts:894] [E: packages/agent/src/agent-loop.ts:942] [E: packages/coding-agent/src/core/agent-session.ts:816] [E: packages/coding-agent/src/core/agent-session.ts:838]。Nested tool calls 通过 `ctx.executeTool()` 产生的 usage 也会在 `message_start` 时经 `combineUsage()` 并入父 `toolResult.usage` [E: packages/coding-agent/src/core/agent-session.ts:1225] [E: packages/coding-agent/src/core/agent-session.ts:1229] [E: packages/coding-agent/src/core/agent-session.ts:1230]。

`getSessionStats()` 遍历 `sessionManager.getEntries()` 的完整集合, 累加 `usage` entries、summary entries、tool-result messages 与 assistant messages 的 usage; 因此 totals 反映整个会话实际记账, 包括已被压缩掉或被 `context_edit` 省略的历史 [E: packages/coding-agent/src/core/agent-session.ts:4457] [E: packages/coding-agent/src/core/agent-session.ts:4465] [E: packages/coding-agent/src/core/agent-session.ts:4466] [E: packages/coding-agent/src/core/agent-session.ts:4468] [E: packages/coding-agent/src/core/agent-session.ts:4478] [E: packages/coding-agent/src/core/agent-session.ts:4487]。cache warming 成功后 `appendUsage("cache_warm", ...)` 写入的 entry 也走这条累加 [E: packages/coding-agent/src/core/cache-warmer.ts:265]。

产品 `SessionManager.forkFrom()` 复制源会话全部 non-header entries, 包括 `type: "usage"`; 不会在 fork 时丢弃 usage 记录 [E: packages/coding-agent/src/core/session-manager.ts:1863] [E: packages/coding-agent/src/core/session-manager.ts:1909] [E: packages/coding-agent/src/core/session-manager.ts:1910]。

## 计费标识与响应告警 (`core/billing.ts`)

`packages/coding-agent/src/core/billing.ts` 提供两个计费辅助函数:

- `handleBillingResponse(session, model, response)`: 在 HTTP 2xx 响应到达时(无需等流结束)调用 `handleRadiusBillingResponse()`, 由 `sdk.ts` 的 `onResponse` 触发并通过 UI `notify(..., "warning")` 提示计费警告 [E: packages/coding-agent/src/core/billing.ts:6] [E: packages/coding-agent/src/core/billing.ts:11] [E: packages/coding-agent/src/core/billing.ts:12] [E: packages/coding-agent/src/core/sdk.ts:371] [E: packages/coding-agent/src/core/sdk.ts:373]。
- `getBillingLabel(session)`: 返回当前所选模型的计费标签(不是整个会话总计的拆分)。对 Radius 模型按 `getRadiusCreditPool()` 返回 `"(sub)"`(`"plan"`)或 `"(payg)"`(`"payg"`); `kimi-coding`(虽然用 API key 认证但属订阅)及 `modelRuntime.isUsingSubscription(model.provider)` 为真时返回 `"(sub)"` [E: packages/coding-agent/src/core/billing.ts:16] [E: packages/coding-agent/src/core/billing.ts:20] [E: packages/coding-agent/src/core/billing.ts:22] [E: packages/coding-agent/src/core/billing.ts:24] [E: packages/coding-agent/src/core/billing.ts:28] [E: packages/coding-agent/src/core/billing.ts:29]。interactive footer 将其追加在费用数字后 [E: packages/coding-agent/src/modes/interactive/components/footer.ts:190] [E: packages/coding-agent/src/modes/interactive/components/footer.ts:192]。

## Transcript usage notices

旧的单一 `showCacheMissNotices` 设置已迁移为分项 `notices` 对象(`cacheMisses`、`cacheWarming`、`compactionCosts`、`reasoningDrops`), 默认全为 `false`; 迁移时 `notices` 中已显式配置的键优先 [E: packages/coding-agent/src/core/settings-manager.ts:413] [E: packages/coding-agent/src/core/settings-manager.ts:416] [E: packages/coding-agent/src/core/settings-defaults.ts:56] [E: packages/coding-agent/src/core/settings-defaults.ts:58] [E: packages/coding-agent/src/core/settings-defaults.ts:59]。

`addCompactionCostNotice()` 受 `settingsManager.getNotices().compactionCosts` 门控, 在 `compaction` / `branch_summary` 带 `usage` 时渲染 `Compaction` 或 `Branch summary` 的 billed tokens(成本 ≥ \$0.01 时附美元) [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:4467] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:4468] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:4471] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:4473]。cache warming 提示单独受 `settingsManager.getNotices().cacheWarming` 门控 [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:4429]。

截断 summary 不会落盘, 因此也不会带 usage notice; `getSummarizationFailure` 在 `stopReason === "length"` 时拒绝 persist [E: packages/coding-agent/src/core/compaction/compaction.ts:587] [E: packages/coding-agent/src/core/compaction/compaction.ts:591] [I]。

## 边界与注意事项

- 只有 entry 实际携带 usage 才会计入; 旧 session 与未报告 usage 的 extension/tool 不会被估算补齐 [E: packages/coding-agent/src/core/usage-totals.ts:78] [E: packages/coding-agent/src/core/usage-totals.ts:81] [E: packages/coding-agent/src/core/usage-totals.ts:85]。
- `Tools/summaries` 是展示分桶, 不能据此区分某个具体 tool、compaction 或 branch summary 的成本来源 [E: packages/coding-agent/src/core/usage-totals.ts:79] [E: packages/coding-agent/src/core/usage-totals.ts:82]。
- assistant 分桶优先实际 `responseModel`, 因此请求 model 与服务端响应 model 不一致时, 成本会归到后者 [E: packages/coding-agent/src/core/usage-totals.ts:72] [E: packages/coding-agent/src/core/usage-totals.ts:73]。
- context-edit 后有两条口径: session totals 仍读 raw entries(省略一条 assistant 不会拿掉 billed usage); 投影侧 `_checkCompaction` 在投影含 `context_edit` 时改用 `estimateProjectedContextTokens()`, 丢弃 edit 前或 compaction 前的旧 usage [E: packages/coding-agent/src/core/agent-session.ts:4465] [E: packages/coding-agent/src/core/agent-session.ts:3330] [E: packages/coding-agent/src/core/agent-session.ts:3333] [E: packages/coding-agent/test/session-context-edit.test.ts:215] [E: packages/coding-agent/test/session-context-edit.test.ts:230]。
- `totalFromProvider` 在 `combineUsage()` 里是严格合取(`&&`): 只要任一子项是估算成本而非 provider 实报, 合并结果就不再标记 `totalFromProvider: true` [E: packages/coding-agent/src/core/usage-totals.ts:54]。
- `agent-session-stats` 测试分别锁定 tool-result usage 进入总量, 以及 tool/summary usage 聚合成 `Tools/summaries` 桶 [E: packages/coding-agent/test/agent-session-stats.test.ts:244] [E: packages/coding-agent/test/agent-session-stats.test.ts:268]。

## Sources

- packages/coding-agent/src/core/usage-totals.ts
- packages/coding-agent/src/core/billing.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/extensions/loader.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/session-manager.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/src/modes/interactive/components/footer.ts
- packages/coding-agent/src/core/settings-defaults.ts
- packages/coding-agent/src/core/settings-manager.ts
- packages/coding-agent/test/agent-session-stats.test.ts
- packages/coding-agent/test/session-context-edit.test.ts
- packages/agent/src/types.ts
- packages/agent/src/agent-loop.ts
- packages/ai/src/types.ts
- packages/coding-agent/src/core/compaction/compaction.ts
- packages/coding-agent/src/core/compaction/branch-summarization.ts
- packages/coding-agent/src/core/cache-warmer.ts
- packages/coding-agent/test/branch-summarization.test.ts
- packages/coding-agent/CHANGELOG.md

## 相关

- [ref.coding-agent.session-format](../../reference/session-format.md): coding-agent JSONL 中的 compaction/branch-summary/`usage` 字段。
- [subsys.agent-core.compaction](../agent-core/compaction.md): summary usage 的产生和 split-turn 合并。
- [subsys.agent-core.branch-summary](../agent-core/branch-summary.md): branch-summary provider usage。
- [subsys.coding-agent.agent-session](agent-session.md): mid-run compaction、truncated-summary 拒绝落盘、`pi.appendUsage()` 以及 context-edit 后的 threshold 估算。
- [surface.extensions.events](../../surface/extensions/events.md): extension 对 tool-result 与 summary usage 的注入点。
