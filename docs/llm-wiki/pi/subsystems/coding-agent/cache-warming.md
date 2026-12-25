---
id: subsys.coding-agent.cache-warming
title: 提示缓存预热
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/ai/src/cache-warming.ts
  - packages/coding-agent/src/core/cache-warmer.ts
  - packages/coding-agent/src/core/settings-defaults.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/extensions/runner.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/session-manager.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/test/cache-warmer.test.ts
  - packages/coding-agent/test/settings-manager.test.ts
symbols:
  - CacheWarmer
  - CacheWarmingMode
  - CacheWarmingDecision
  - CacheWarmingDecisionEvent
  - emitCacheWarmingDecision
  - getCacheWarmingDelayMs
  - evaluateCacheWarming
related:
  - spine.layered-architecture
  - ref.package-index
  - subsys.coding-agent.settings-manager
  - surface.extensions.events
  - ref.coding-agent.extension-events
  - subsys.coding-agent.extension-runner
  - subsys.ai.prompt-caching
  - subsys.coding-agent.agent-session
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `CacheWarmer` 消费 `packages/ai/src/cache-warming.ts` 的共享策略, 用成本阈值决定是否在 TTL 到期前重放上一轮 provider 请求(`maxTokens: 1`), 以保住 prompt cache; 模式分 `off` / `streaming` / `idle`, 默认已改为 `idle`(期望省钱时在空闲期最多保温 30 分钟), extension 可通过 `cache_warming_decision` 覆盖单次决策。

## 能回答的问题

- `cacheWarming` 三个 mode 的默认值是什么, 分别在什么时候发 refresh、什么时候停?
- `packages/ai/src/cache-warming.ts` 与 `packages/coding-agent/src/core/cache-warmer.ts` 各自负责什么?
- idle 与 tool-run(`streaming`)阶段的 continuation 概率和安全窗口有何不同?
- `cache_warming_decision` 能改什么、谁赢、失败会怎样?
- `/session` 与 transcript notice 显示哪些 cache-warming 诊断字段?
- 哪些请求不会被预热(无 TTL、不可 replay、经济学不够)?

## 职责边界

策略与数值计算下沉在 `packages/ai/src/cache-warming.ts`, 供 pi 的不同 host 复用: 它导出 `CACHE_WARMING_MAX_AGE_MS`(1 小时)、`CACHE_WARMING_MAX_IDLE_AGE_MS`(30 分钟)、`CACHE_WARMING_MINIMUM_EXPECTED_SAVINGS`(\$0.05)、`CACHE_WARMING_IDLE_CONTINUATION_PROBABILITY`(0.15)、`getCacheWarmingDelayMs()`、`getPromptCacheTtlMs()`、`isCacheWarmingReplayable()`、`getCacheWarmingRequestOptions()` 与 `evaluateCacheWarming()` [E: packages/ai/src/cache-warming.ts:31] [E: packages/ai/src/cache-warming.ts:34] [E: packages/ai/src/cache-warming.ts:37] [E: packages/ai/src/cache-warming.ts:43] [E: packages/ai/src/cache-warming.ts:46] [E: packages/ai/src/cache-warming.ts:55] [E: packages/ai/src/cache-warming.ts:69] [E: packages/ai/src/cache-warming.ts:78] [E: packages/ai/src/cache-warming.ts:83]。

`packages/coding-agent/src/core/cache-warmer.ts` 只负责调度与宿主集成: 它持有当前 `ActiveRun` timer、`AbortController` 和状态文本格式化, 成功 refresh 后把 usage 写成 `kind: "cache_warm"` 的 session entry, 不把 refresh 文本写入 LLM context [E: packages/coding-agent/src/core/cache-warmer.ts:89] [E: packages/coding-agent/src/core/cache-warmer.ts:265] [E: packages/coding-agent/src/core/cache-warmer.ts:272]。

provider 如何给请求打 cache 标记属于 [subsys.ai.prompt-caching](../ai/prompt-caching.md); 本节点只覆盖预热策略、调度、计价、`/session` 展示与 extension 决策 [I]。

## 关键文件

- `packages/ai/src/cache-warming.ts`: 共享策略模块(常量、延迟、TTL、可重放性、请求选项和 `evaluateCacheWarming`)。
- `packages/coding-agent/src/core/cache-warmer.ts`: `CacheWarmer`、`CacheWarmingDecisionEvent`、`CacheWarmingStatus`、`formatCacheWarmingStatus`、`formatCacheWarmingUsage`。
- `packages/coding-agent/src/core/settings-defaults.ts` 与 `settings-manager.ts`: `CACHE_WARMING_MODES`、默认 `"idle"` 与只读 global `cacheWarming`。
- `packages/coding-agent/src/core/sdk.ts`: 在 session-id 匹配的 `streamFn` 上调用 `cacheWarmer.start()`, 并把 `emitCacheWarmingDecision` 接到 runner。
- `packages/coding-agent/src/core/agent-session.ts`: `cacheWarmingStatus`、`setCacheWarmingMode()`、settled 时 `onAgentSettled()`。
- `packages/coding-agent/src/modes/interactive/interactive-mode.ts`: `/session` 诊断与受 `notices.cacheWarming` 控制的 transcript usage 行。

## 数据模型

`CacheWarmingMode` 是 `"off" | "streaming" | "idle"`, 默认值在 `SETTINGS_DEFAULTS.cacheWarming` 中为 `"idle"` [E: packages/coding-agent/src/core/settings-manager.ts:56] [E: packages/coding-agent/src/core/settings-defaults.ts:66]。getter 只读 `globalSettings.cacheWarming`, 非法值回退到 `SETTINGS_DEFAULTS.cacheWarming`, project `.pi/settings.json` 中的同名键被忽略 [E: packages/coding-agent/src/core/settings-manager.ts:968] [E: packages/coding-agent/src/core/settings-manager.ts:969] [E: packages/coding-agent/src/core/settings-manager.ts:970] [E: packages/coding-agent/test/settings-manager.test.ts:498]。

`CacheWarmingDecision` 来自 `packages/ai/src/cache-warming.ts`: 包含 `phase`(`"streaming" | "idle"`)、`warmCost`、`missCost`、`continuationProbability`、`expectedSavings`、`economicsAvailable` 与 `action`(`"warm" | "stop"`) [E: packages/ai/src/cache-warming.ts:14] [E: packages/ai/src/cache-warming.ts:27]。

`CacheWarmingDecisionEvent` 是 extension 看到的子集: `type: "cache_warming_decision"` 加上 `warmCost` / `missCost` / `continuationProbability` / `action` [E: packages/coding-agent/src/core/cache-warmer.ts:39] [E: packages/coding-agent/src/core/cache-warmer.ts:40] [E: packages/coding-agent/src/core/cache-warmer.ts:41]。handler 可返回 `{ action?: "warm" | "stop" }` [E: packages/coding-agent/src/core/cache-warmer.ts:44] [E: packages/coding-agent/src/core/cache-warmer.ts:46]。

`CacheWarmingStatus` 的 `state` 是 `"inactive" | "scheduled" | "refreshing"`, 可带 `reason`、`nextWarmAt`、`decision`、`extensionOverride` [E: packages/coding-agent/src/core/cache-warmer.ts:49] [E: packages/coding-agent/src/core/cache-warmer.ts:51] [E: packages/coding-agent/src/core/cache-warmer.ts:54] [E: packages/coding-agent/src/core/cache-warmer.ts:58]。

## 控制流

1. `SettingsManager.getCacheWarmingMode@packages/coding-agent/src/core/settings-manager.ts:968` 只读 global settings; 缺省或非法值返回 `SETTINGS_DEFAULTS.cacheWarming`(`"idle"`) [E: packages/coding-agent/src/core/settings-manager.ts:969] [E: packages/coding-agent/src/core/settings-defaults.ts:66] [E: packages/coding-agent/test/settings-manager.test.ts:504]。
2. `createAgentSession@packages/coding-agent/src/core/sdk.ts:325` 构造 `CacheWarmer(modelRuntime, sessionManager, getMode, decide)`; `decide` 把 event 交给 `extensionRunnerRef.current?.emitCacheWarmingDecision`, 没有 runner 时沿用 `event.action` [E: packages/coding-agent/src/core/sdk.ts:325] [E: packages/coding-agent/src/core/sdk.ts:328] [E: packages/coding-agent/src/core/sdk.ts:329]。
3. Agent `streamFn` 仅当 `options?.sessionId === sessionManager.getSessionId()` 时调用 `cacheWarmer.start({ model, context, options: requestOptions }, cacheContextIsCurrent(model))`, 避免 compaction/summary 覆盖当前 cache entry [E: packages/coding-agent/src/core/sdk.ts:412] [E: packages/coding-agent/src/core/sdk.ts:413]。`cacheContextIsCurrent` 比较 provider/id 且要求当前 messages 仍以请求时的消息为前缀 [E: packages/coding-agent/src/core/sdk.ts:352] [E: packages/coding-agent/src/core/sdk.ts:358] [E: packages/coding-agent/src/core/sdk.ts:361]。
4. `CacheWarmer.start@packages/coding-agent/src/core/cache-warmer.ts:132` 清除旧 run。`mode === "off"` 直接 stop; `isCacheWarmingReplayable()` 拒绝开启推理但未设 `compat.forceAdaptiveThinking` 的 `anthropic-messages` 模型; `getPromptCacheTtlMs()` 无 TTL 或 `cacheRetention === "none"` 时 stop; `getCacheWarmingDelayMs()` 在 TTL ≤ 10s 时返回 `undefined`, 否则取 `Math.max(1, Math.floor(Math.min(ttl * 0.9, ttl - 10_000)))` [E: packages/coding-agent/src/core/cache-warmer.ts:133] [E: packages/coding-agent/src/core/cache-warmer.ts:135] [E: packages/coding-agent/src/core/cache-warmer.ts:139] [E: packages/coding-agent/src/core/cache-warmer.ts:143] [E: packages/coding-agent/src/core/cache-warmer.ts:152] [E: packages/ai/src/cache-warming.ts:47] [E: packages/ai/src/cache-warming.ts:48] [E: packages/ai/src/cache-warming.ts:70] [E: packages/ai/src/cache-warming.ts:71]。
5. 通过门控后, run 的 `phase` 从 `"streaming"` 开始并进入 `schedule()` [E: packages/coding-agent/src/core/cache-warmer.ts:165] [E: packages/coding-agent/src/core/cache-warmer.ts:169]。`schedule()` 设置 `nextWarmAt` 与 `refreshDeadlineAt`(保留一半原始到期裕量); streaming 安全窗为 `startedAt + 1h`, idle 为 `startedAt + 30min`, 超窗即 stop [E: packages/coding-agent/src/core/cache-warmer.ts:213] [E: packages/coding-agent/src/core/cache-warmer.ts:217] [E: packages/coding-agent/src/core/cache-warmer.ts:219] [E: packages/coding-agent/src/core/cache-warmer.ts:221]。
6. Timer 到期进入 `refresh@packages/coding-agent/src/core/cache-warmer.ts:228`: 先校验 `validateRun(run)` 与 `refreshDeadlineMissed(run)`; 错过 deadline 则 stop(`"cache refresh deadline missed"`) [E: packages/coding-agent/src/core/cache-warmer.ts:230] [E: packages/coding-agent/src/core/cache-warmer.ts:231] [E: packages/coding-agent/src/core/cache-warmer.ts:281] [E: packages/coding-agent/src/core/cache-warmer.ts:282] [E: packages/coding-agent/test/cache-warmer.test.ts:204]。
7. `evaluate()` 取当前 branch 最近一条 assistant 的 `input + cacheRead + cacheWrite` 作为 prompt size, 委托 `evaluateCacheWarming()` [E: packages/coding-agent/src/core/cache-warmer.ts:24] [E: packages/coding-agent/src/core/cache-warmer.ts:29] [E: packages/coding-agent/src/core/cache-warmer.ts:301] [E: packages/coding-agent/src/core/cache-warmer.ts:302]。`warmCost` = cacheRead(prompt)+1 output token; `missCost` = max(0, cacheWrite或input − cacheHit); `continuationProbability` 在 streaming 为 `1`, 在 idle 为 `0.15`; 仅当 `expectedSavings >= 0.05` 时 `action` 为 `"warm"` [E: packages/ai/src/cache-warming.ts:88] [E: packages/ai/src/cache-warming.ts:93] [E: packages/ai/src/cache-warming.ts:94] [E: packages/ai/src/cache-warming.ts:95] [E: packages/ai/src/cache-warming.ts:97] [E: packages/ai/src/cache-warming.ts:105]。
8. `decide()` 发出 `cache_warming_decision`; runner 的 `emitCacheWarmingDecision()` 从自带 `action` 起步, 最后一个返回 `result.action` 的 handler 获胜, warmer 侧抛错则回退到 pi 自身决策 [E: packages/coding-agent/src/core/extensions/runner.ts:1141] [E: packages/coding-agent/src/core/cache-warmer.ts:236] [E: packages/coding-agent/src/core/cache-warmer.ts:243] [E: packages/coding-agent/test/cache-warmer.test.ts:373]。extension 返回后再一次检查 `validateRun` 与 `refreshDeadlineMissed` [E: packages/coding-agent/src/core/cache-warmer.ts:246] [E: packages/coding-agent/test/cache-warmer.test.ts:224]。
9. `action === "stop"` 时 stop 并区分 `"stopped by extension"` / `"expected savings below threshold"` / `"cache economics unavailable"` [E: packages/coding-agent/src/core/cache-warmer.ts:248] [E: packages/coding-agent/src/core/cache-warmer.ts:250] [E: packages/coding-agent/src/core/cache-warmer.ts:252]。`"warm"` 时使用 `getCacheWarmingRequestOptions()` 设置 `{ maxTokens: 1, disableContinuation: true, maxRetries: 0, signal }` 发起 `streamSimple()` [E: packages/ai/src/cache-warming.ts:79] [E: packages/coding-agent/src/core/cache-warmer.ts:260] [E: packages/coding-agent/src/core/cache-warmer.ts:261]; 成功且非 error/aborted 时调用 `appendUsage("cache_warm", message.provider, message.responseModel ?? message.model, message.usage, extensionOverride ? "extension override" : undefined)` 并触发 `onWarmed` [E: packages/coding-agent/src/core/cache-warmer.ts:264] [E: packages/coding-agent/src/core/cache-warmer.ts:265] [E: packages/coding-agent/src/core/cache-warmer.ts:268] [E: packages/coding-agent/src/core/cache-warmer.ts:272]。
10. `AgentSession._emitAgentSettled()` 先调 `cacheWarmer.onAgentSettled()`: `"streaming"` 模式在此停止(`"agent run settled"`); `"idle"` 模式把 `phase` 切换为 `"idle"` 并套用 30 分钟窗 [E: packages/coding-agent/src/core/agent-session.ts:1195] [E: packages/coding-agent/src/core/cache-warmer.ts:172] [E: packages/coding-agent/src/core/cache-warmer.ts:175] [E: packages/coding-agent/src/core/cache-warmer.ts:179] [E: packages/coding-agent/src/core/cache-warmer.ts:180] [E: packages/coding-agent/src/core/cache-warmer.ts:182] [E: packages/coding-agent/test/cache-warmer.test.ts:289]。`setCacheWarmingMode()` 写入 global settings 后立即调 `onModeChanged()` [E: packages/coding-agent/src/core/agent-session.ts:1575] [E: packages/coding-agent/src/core/agent-session.ts:1576] [E: packages/coding-agent/src/core/agent-session.ts:1577]。

## `/session` 诊断与 transcript notice

`/session` 固定打出 `Cache Warming` 块: `Mode` 来自 `getCacheWarmingMode()`, `Status` 来自 `formatCacheWarmingStatus(session.cacheWarmingStatus)`, 不可用时显示 `Inactive (cache warming unavailable)` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:7131] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:7132] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:7167]。若 `decision.economicsAvailable`, 追加 `Cache miss penalty` 和 `Refresh cost` [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:7169] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:7170] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:7171]。

`formatCacheWarmingStatus()` 将状态格式化为 `Decision in …` / `Decision now`、`Warming cache (…)` 或 `Stopped (…)` [E: packages/coding-agent/src/core/cache-warmer.ts:336] [E: packages/coding-agent/src/core/cache-warmer.ts:346] [E: packages/coding-agent/src/core/cache-warmer.ts:347] [E: packages/coding-agent/src/core/cache-warmer.ts:348]。连续预热的 transcript 提示受 `settingsManager.getNotices().cacheWarming`(默认 false)控制, 由 `formatCacheWarmingUsage()` 生成 `Cache warmed…: $…` [E: packages/coding-agent/src/core/settings-defaults.ts:58] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:4429] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:4438] [E: packages/coding-agent/src/core/cache-warmer.ts:352] [E: packages/coding-agent/src/core/cache-warmer.ts:355]。

## 设计动机与权衡

- 默认模式为 `"idle"`, 让符合成本阈值(\$0.05 期望节省)的会话缓存能在空闲期最多保温 30 分钟, 同时在工具调用期(streaming)以概率 1 评估续命, 最多 1 小时 [E: packages/coding-agent/src/core/settings-defaults.ts:66] [E: packages/ai/src/cache-warming.ts:31] [E: packages/ai/src/cache-warming.ts:34] [E: packages/ai/src/cache-warming.ts:95]。
- 迟到 timer 宁可放弃: 半窗 deadline 之后的 refresh 更可能变成全价 cache write [E: packages/coding-agent/src/core/cache-warmer.ts:217] [E: packages/coding-agent/src/core/cache-warmer.ts:281] [I]。
- `getCacheWarmingRequestOptions()` 设置 `disableContinuation: true`, 避免重放请求覆盖 provider 侧会话线程状态(如 Anthropic message threads) [E: packages/ai/src/cache-warming.ts:78] [E: packages/ai/src/cache-warming.ts:79]。
- `cacheWarming` 只允许 global 设置, 因为每次 refresh 都会产生真实费用 [E: packages/coding-agent/src/core/settings-manager.ts:968] [E: packages/coding-agent/src/core/settings-manager.ts:969]。

## Gotcha

- Anthropic 非 adaptive thinking 的 replay 会改变 `budget_tokens`(message cache key 的一部分), 因此 `isCacheWarmingReplayable()` 直接返回 false [E: packages/ai/src/cache-warming.ts:69] [E: packages/ai/src/cache-warming.ts:70] [E: packages/ai/src/cache-warming.ts:71]。
- prompt tokens 为 0 或价格全 0 时 `economicsAvailable` 为 false, status 显示 `cache economics unavailable`, 不会发 refresh [E: packages/ai/src/cache-warming.ts:96] [E: packages/coding-agent/src/core/cache-warmer.ts:121] [E: packages/coding-agent/test/cache-warmer.test.ts:256]。
- `start()` 会替换并 abort 上一次 run 的 in-flight refresh; 失败或 aborted 的 refresh 不调用 `appendUsage()` [E: packages/coding-agent/src/core/cache-warmer.ts:133] [E: packages/coding-agent/src/core/cache-warmer.ts:203] [E: packages/coding-agent/src/core/cache-warmer.ts:264] [E: packages/coding-agent/test/cache-warmer.test.ts:313]。
- 成功记录的 `usage` entry 优先使用 `message.responseModel ?? message.model`, 与 `getUsageCostBreakdown()` 的模型归桶口径一致 [E: packages/coding-agent/src/core/cache-warmer.ts:268]。

## 跨包边界

[subsys.ai.prompt-caching](../ai/prompt-caching.md) 解释 provider 如何把 `cacheRetention` 变成 Anthropic `cache_control` 或 OpenAI cache key; 本节点依赖 `packages/ai/src/cache-warming.ts` 的共享策略、`Model.promptCache` 秒数与 `calculateCost` [I]。

[surface.extensions.events](../../surface/extensions/events.md) / [ref.coding-agent.extension-events](../../reference/extension-events.md) 与 [subsys.coding-agent.extension-runner](extension-runner.md) 覆盖 `cache_warming_decision` 的事件面与 last-action-wins 分发; [subsys.coding-agent.agent-session](agent-session.md) 在 settled / mode change 时驱动 warmer [I]。

## Sources

- packages/ai/src/cache-warming.ts
- packages/coding-agent/src/core/cache-warmer.ts
- packages/coding-agent/src/core/settings-defaults.ts
- packages/coding-agent/src/core/settings-manager.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/extensions/runner.ts
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/session-manager.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/test/cache-warmer.test.ts
- packages/coding-agent/test/settings-manager.test.ts

## 相关

- [spine.layered-architecture](../../spine/layered-architecture.md): coding-agent 产品层如何叠在 agent / ai 之上。
- [ref.package-index](../../reference/package-index.md): `@earendil-works/pi-coding-agent` 包边界。
- [subsys.coding-agent.settings-manager](settings-manager.md): global `cacheWarming` 与 `notices.*` 读写。
- [surface.extensions.events](../../surface/extensions/events.md): `cache_warming_decision` 在 hook 面中的位置。
- [ref.coding-agent.extension-events](../../reference/extension-events.md): 该事件的 catalog 行。
- [subsys.coding-agent.extension-runner](extension-runner.md): last-override 分发。
- [subsys.ai.prompt-caching](../ai/prompt-caching.md): provider 侧 cache 标记。
- [subsys.coding-agent.agent-session](agent-session.md): session 级 status 与 settled 回调。
