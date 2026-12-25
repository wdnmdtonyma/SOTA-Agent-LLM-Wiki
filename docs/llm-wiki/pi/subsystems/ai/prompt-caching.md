---
id: subsys.ai.prompt-caching
title: 提示缓存策略
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/openai-prompt-cache.ts
  - packages/ai/src/api/anthropic-messages.ts
  - packages/ai/src/api/openai-responses.ts
  - packages/ai/src/api/azure-openai-responses.ts
  - packages/ai/src/api/openai-completions.ts
  - packages/ai/src/cache-warming.ts
  - packages/ai/catalog/providers/anthropic.ts
  - packages/ai/catalog/providers/github-copilot.ts
  - packages/ai/catalog/providers/openai.ts
  - packages/coding-agent/src/core/cache-warmer.ts
symbols:
  - clampOpenAIPromptCacheKey
  - OPENAI_PROMPT_CACHE_KEY_MAX_LENGTH
  - evaluateCacheWarming
  - getCacheWarmingDelayMs
  - getPromptCacheTtlMs
  - isCacheWarmingReplayable
  - getCacheWarmingRequestOptions
related:
  - subsys.ai.anthropic-messages
  - subsys.ai.openai-responses
  - subsys.ai.openai-completions
  - subsys.ai.openai-codex-responses
  - subsys.ai.azure-openai-responses
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.prompt-caching` 描述 `pi-ai` 的 prompt caching 边界:OpenAI family 的 `prompt_cache_key` / `promptCacheKeyMode` / `prompt_cache_options`、Anthropic Messages 的 `cache_control` / message threads、GitHub Copilot 跨 thinking level 的缓存保活,以及共享的 cache warming 经济性策略(`cache-warming.ts`)。

## 能回答的问题

- `clampOpenAIPromptCacheKey` 与 `compat.promptCacheKeyMode` 在 OpenAI Responses、Azure Responses、Chat Completions 中如何生效?
- OpenAI GPT-5.6+ 的 `prompt_cache_options` 与更早模型的 `prompt_cache_retention: "24h"` 有何区别?
- Anthropic Messages 的 `cache_control` 落点、inline tools 占位与 `message-threads-2026-08-12` 如何协作?
- GitHub Copilot 如何在切换 thinking level 时保留 prompt cache?
- `cacheRetention: "none"` 对请求体与 session affinity header 有何影响?
- idle cache warming 的策略模块与宿主调度入口在哪里?

## 职责边界

本节点聚合跨协议的 prompt caching 机制:
- `packages/ai/src/api/openai-prompt-cache.ts` 定义 `OPENAI_PROMPT_CACHE_KEY_MAX_LENGTH = 64` 与 `clampOpenAIPromptCacheKey`。[E: packages/ai/src/api/openai-prompt-cache.ts:1] [E: packages/ai/src/api/openai-prompt-cache.ts:3]
- `packages/ai/src/api/anthropic-messages.ts` 负责 Anthropic `cache_control`、session affinity header 与 message threads。[E: packages/ai/src/api/anthropic-messages.ts:84] [E: packages/ai/src/api/anthropic-messages.ts:94] [E: packages/ai/src/api/anthropic-messages.ts:251]
- `packages/ai/src/cache-warming.ts` 是跨宿主共享的 cache warming 策略纯函数(TTL、成本盈亏与可重放性),具体定时器与生命周期调度在宿主层 `packages/coding-agent/src/core/cache-warmer.ts`。[E: packages/ai/src/cache-warming.ts:55] [E: packages/ai/src/cache-warming.ts:31] [E: packages/ai/src/cache-warming.ts:34] [E: packages/coding-agent/src/core/cache-warmer.ts:180]

## OpenAI Prompt Cache Key 与 Retention

`clampOpenAIPromptCacheKey(key)` 对 `undefined` 原样返回 `undefined`;否则按 `Array.from(key)` 迭代单元计数(避免截断 surrogate pair),长度超过 64 时取前 64 个字符并 `join("")`。[E: packages/ai/src/api/openai-prompt-cache.ts:3] [E: packages/ai/src/api/openai-prompt-cache.ts:5] [E: packages/ai/src/api/openai-prompt-cache.ts:6] [E: packages/ai/src/api/openai-prompt-cache.ts:7]

`compat.promptCacheKeyMode`(`"auto" | "enabled" | "disabled"`,默认 `"auto"`)控制是否发送 `prompt_cache_key`:
- **OpenAI Responses**: `cacheRetention !== "none" && compat.promptCacheKeyMode !== "disabled"` 时写入 clamped `options.sessionId`。`supportsExplicitPromptCacheMode` 为真(GPT-5.6+ 有 `cacheWrite > 0`)时,`"none"` 发 `prompt_cache_options: { mode: "explicit" }`,`"long"` 且支持长缓存时发 `prompt_cache_options: { ttl: "30m" }`;否则 `"long"` 发 `prompt_cache_retention: "24h"`。Sign in with ChatGPT 会省略这些字段。[E: packages/ai/src/api/openai-responses.ts:91] [E: packages/ai/src/api/openai-responses.ts:125] [E: packages/ai/src/api/openai-responses.ts:132] [E: packages/ai/src/api/openai-responses.ts:357] [E: packages/ai/src/api/openai-responses.ts:363] [E: packages/ai/catalog/providers/openai.ts:119]
- **Azure OpenAI Responses**: `promptCacheKeyMode === "disabled"` 时置 `undefined`,否则写入 clamped `options.sessionId`;不发 `prompt_cache_retention` 与 `prompt_cache_options`。[E: packages/ai/src/api/azure-openai-responses.ts:196] [E: packages/ai/src/api/azure-openai-responses.ts:197]
- **OpenAI Chat Completions**: `promptCacheKeyMode === "enabled"` 总是开启;`"auto"` 仅在 `api.openai.com` 或 `cacheRetention === "long" && compat.supportsLongCacheRetention` 时开启;`"disabled"` 关闭。`cacheRetention === "none"` 时不发送 `prompt_cache_key`。[E: packages/ai/src/api/openai-completions.ts:740] [E: packages/ai/src/api/openai-completions.ts:741] [E: packages/ai/src/api/openai-completions.ts:743] [E: packages/ai/src/api/openai-completions.ts:751]

`packages/ai/catalog/providers/openai.ts` 刻意不设置 `model.promptCache`,因此 pi 不会对 OpenAI 发起 cache warming(GPT-5.6 起服务端默认 30 分钟生存期已不短于 pi 的 30 分钟 idle 窗口,更早模型为 best-effort 且无写入计费)。[E: packages/ai/catalog/providers/openai.ts:119] [I]

## Anthropic Cache Control 与 Message Threads

Anthropic retention 优先级为显式 `options.cacheRetention`,其次 `PI_CACHE_RETENTION=long`,默认 `"short"`。`getCacheControl` 在 `"none"` 时返回无 `cacheControl`;`"long"` 且 `compat.supportsLongCacheRetention` 为真时返回 `{ type: "ephemeral", ttl: "1h" }`;其它启用场景返回 `{ type: "ephemeral" }`。[E: packages/ai/src/api/anthropic-messages.ts:84] [E: packages/ai/src/api/anthropic-messages.ts:88] [E: packages/ai/src/api/anthropic-messages.ts:99] [E: packages/ai/src/api/anthropic-messages.ts:103] [E: packages/ai/src/api/anthropic-messages.ts:105]

`cache_control` 落点:
- `system`:OAuth 路径写在 Claude Code identity text block 与 initial system text block 上;非 OAuth 路径写在 initial system text block 上。[E: packages/ai/src/api/anthropic-messages.ts:1417] [E: packages/ai/src/api/anthropic-messages.ts:1424] [E: packages/ai/src/api/anthropic-messages.ts:1432]
- `tools`:开启 `nativeToolChanges` 时,`params.tools` 固定为 initial tools(仅最后一个 initial tool 挂 `cache_control`)加 `DEFERRED_TOOL_PLACEHOLDER`;后续工具变更走 `tool_addition` / `tool_removal`,使前置工具前缀免遭重写。未开启时挂在当前工具列表最后一个 tool 上(受 `compat.supportsCacheControlOnTools` 门控)。[E: packages/ai/src/api/anthropic-messages.ts:1460] [E: packages/ai/src/api/anthropic-messages.ts:1466] [E: packages/ai/src/api/anthropic-messages.ts:1866]
- `messages`:`convertMessages` 仅在最后一条转换后消息是 `user` 或 `system` 时,给最后一个 `text` / `image` / `tool_result` / `tool_addition` / `tool_removal` block 挂 `cache_control`(string content 会包成单 text block 数组)。[E: packages/ai/src/api/anthropic-messages.ts:1726] [E: packages/ai/src/api/anthropic-messages.ts:1734] [E: packages/ai/src/api/anthropic-messages.ts:1736] [E: packages/ai/src/api/anthropic-messages.ts:1742]

`cacheRetention === "none"` 时 `cacheSessionId` 为 `undefined`,因此既不会发 `x-session-id` / `x-session-affinity` header,也不会启用 Anthropic message threads。[E: packages/ai/src/api/anthropic-messages.ts:744] [E: packages/ai/src/api/anthropic-messages.ts:749]

Anthropic message threads(`message-threads-2026-08-12`,默认仅 `api.anthropic.com` 开启)让后续请求在前缀 hash 一致时只发送新增消息并附 `thread: { type: "continue", previous_message_id }`,省略 `system` / `tools`。`hashThreadPrefix` 会刻意忽略移动的 `cache_control` 并将 string content 归一化为单 text block 数组,避免末尾缓存标记前移误判为前缀变化。threads 失败会触发 `anthropic_thread_fallback` 诊断并回退为新建线程或全量普通请求;细节见 [subsys.ai.anthropic-messages](anthropic-messages.md)。[E: packages/ai/src/api/anthropic-messages.ts:215] [E: packages/ai/src/api/anthropic-messages.ts:251] [E: packages/ai/src/api/anthropic-messages.ts:345] [E: packages/ai/src/api/anthropic-messages.ts:355] [E: packages/ai/src/api/anthropic-messages.ts:376] [E: packages/ai/src/api/anthropic-messages.ts:424]

Anthropic 官方模型在 catalog 中注解 `promptCache = { short: 300, long: 3600 }`(5 分钟 / 1 小时)。`message_start` 与 `message_delta` 将 `cache_read_input_tokens` 记入 `usage.cacheRead`、`cache_creation_input_tokens` 记入 `usage.cacheWrite`、`ephemeral_1h_input_tokens` 记入 `usage.cacheWrite1h`。[E: packages/ai/catalog/providers/anthropic.ts:87] [E: packages/ai/src/api/anthropic-messages.ts:870] [E: packages/ai/src/api/anthropic-messages.ts:872] [E: packages/ai/src/api/anthropic-messages.ts:1012] [E: packages/ai/src/api/anthropic-messages.ts:1025]

## GitHub Copilot 跨 Thinking Level 缓存保活

`packages/ai/catalog/providers/github-copilot.ts` 对 Copilot 下的两族模型都启用了不破坏缓存前缀的 thinking level 切换:
- **Anthropic Messages 模型**:转发 `supportsMidConvoEffort`、`supportsMidConvoSystemMessages`、`supportsMidConvoToolChanges` 及其 betas(使 effort 变更走 effort-only system message + `thinking.block_binding: { prefix_mismatch_behavior: "drop_block" }`,顶层 `output_config.effort` 保持固定),并注解 `promptCache = { short: 300, long: 3600 }`。[E: packages/ai/catalog/providers/github-copilot.ts:157] [E: packages/ai/catalog/providers/github-copilot.ts:159] [E: packages/ai/catalog/providers/github-copilot.ts:163] [E: packages/ai/src/api/anthropic-messages.ts:1484] [E: packages/ai/src/api/anthropic-messages.ts:1489]
- **OpenAI Responses 模型**:对 `OPENAI_MID_CONVO_EFFORT_MODEL_IDS` 打开 `supportsMidConvoEffort: true`,使 thinking level 变更以 `configuration_update` input item 发出而不改写顶层 `reasoning.effort`,从而在切档时保留 prompt cache。[E: packages/ai/catalog/providers/github-copilot.ts:177] [E: packages/ai/catalog/providers/github-copilot.ts:178] [E: packages/ai/src/api/openai-responses.ts:388]

## Idle Cache Warming 策略指针

`packages/ai/src/cache-warming.ts` 提供宿主共享的预热计算:
- 窗口上限:streaming 阶段 `CACHE_WARMING_MAX_AGE_MS = 60 min`,idle 阶段 `CACHE_WARMING_MAX_IDLE_AGE_MS = 30 min`;idle 延续概率常量 `CACHE_WARMING_IDLE_CONTINUATION_PROBABILITY = 0.15`,预期节省阈值 `CACHE_WARMING_MINIMUM_EXPECTED_SAVINGS = 0.05` 美元。[E: packages/ai/src/cache-warming.ts:31] [E: packages/ai/src/cache-warming.ts:34] [E: packages/ai/src/cache-warming.ts:37] [E: packages/ai/src/cache-warming.ts:43]
- 触发时机与可重放性:`getCacheWarmingDelayMs(ttlMs)` 在 TTL 的 90% 且至少留出 10 秒余量时刷新;`getPromptCacheTtlMs` 读取 `model.promptCache[retention]`;`isCacheWarmingReplayable` 排除 Anthropic 非 adaptive budget-based thinking(因为 `maxTokens: 1` 会改变 `budget_tokens` 并打穿缓存)。[E: packages/ai/src/cache-warming.ts:46] [E: packages/ai/src/cache-warming.ts:55] [E: packages/ai/src/cache-warming.ts:69]
- 刷新选项:`getCacheWarmingRequestOptions` 设置 `maxTokens: 1`、`disableContinuation: true`(防止覆盖 Anthropic message thread 状态)、`maxRetries: 0`。[E: packages/ai/src/cache-warming.ts:78] [E: packages/ai/src/cache-warming.ts:79]
- 成本判定:`evaluateCacheWarming(model, promptTokens, phase)` 计算 `expectedSavings = continuationProbability * missCost - warmCost`。[E: packages/ai/src/cache-warming.ts:83] [E: packages/ai/src/cache-warming.ts:96]

`coding-agent` 在 `packages/coding-agent/src/core/cache-warmer.ts` 中使用这些函数调度 streaming 与 idle 阶段刷新,受设置项 `cache-warming-mode`(`"idle"` 等)控制。[E: packages/coding-agent/src/core/cache-warmer.ts:180] [E: packages/coding-agent/src/core/cache-warmer.ts:219] [E: packages/coding-agent/src/core/cache-warmer.ts:302]

## 跨包边界

- [subsys.ai.anthropic-messages](anthropic-messages.md) - Anthropic `cache_control`、inline tools 与 message threads 的完整协议细节。
- [subsys.ai.openai-responses](openai-responses.md) - `prompt_cache_options`、`configuration_update` 与 OpenAI Responses 请求构造。
- [subsys.ai.openai-codex-responses](openai-codex-responses.md) - Codex 对 leading developer item 与 `effortBaseline: "initial"` 的缓存友好处理。
- [subsys.ai.openai-completions](openai-completions.md) - `promptCacheKeyMode` 与 Anthropic 兼容 `cache_control` 注入。

## Sources

- packages/ai/src/api/openai-prompt-cache.ts
- packages/ai/src/api/anthropic-messages.ts
- packages/ai/src/api/openai-responses.ts
- packages/ai/src/api/azure-openai-responses.ts
- packages/ai/src/api/openai-completions.ts
- packages/ai/src/cache-warming.ts
- packages/ai/catalog/providers/anthropic.ts
- packages/ai/catalog/providers/github-copilot.ts
- packages/ai/catalog/providers/openai.ts
- packages/coding-agent/src/core/cache-warmer.ts

## 相关

- [subsys.ai.anthropic-messages](anthropic-messages.md) - Anthropic Messages wire adapter。
- [subsys.ai.openai-responses](openai-responses.md) - OpenAI Responses wire adapter。
- [subsys.ai.openai-completions](openai-completions.md) - OpenAI Chat Completions wire adapter。
- [subsys.ai.openai-codex-responses](openai-codex-responses.md) - OpenAI Codex Responses wire adapter。
- [subsys.ai.azure-openai-responses](azure-openai-responses.md) - Azure OpenAI Responses wire adapter。
