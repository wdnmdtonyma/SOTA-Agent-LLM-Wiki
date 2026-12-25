---
id: subsys.ai.openai-responses
title: OpenAI Responses 协议
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/openai-responses.ts
  - packages/ai/src/api/openai-responses-shared.ts
  - packages/ai/src/utils/transcript.ts
  - packages/ai/src/utils/identity.ts
  - packages/ai/src/utils/provider-retry.ts
  - packages/ai/src/api/constrained-sampling.ts
  - packages/ai/src/api/simple-options.ts
  - packages/ai/src/types.ts
  - packages/ai/src/providers/compat-schema.ts
  - packages/ai/src/models.ts
  - packages/ai/src/api/azure-openai-responses.ts
  - packages/ai/src/api/openai-codex-responses.ts
  - packages/ai/src/providers/xai.ts
  - packages/ai/catalog/providers/openai.ts
  - packages/ai/catalog/families/openai.ts
  - packages/ai/test/openai-responses-namespace.test.ts
  - packages/ai/test/transcript-tool-changes.test.ts
symbols:
  - stream
  - streamSimple
  - OpenAIResponsesOptions
  - prepareResponsesPrompt
  - convertResponsesMessages
  - convertResponsesTools
  - getResponsesToolSupport
  - processResponsesStream
related:
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.openai-completions
  - subsys.ai.prompt-caching
  - subsys.ai.provider-retry
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.openai-responses` 描述 `pi-ai` 的 OpenAI Responses API wire 入口:把统一 `Model + TranscriptContext + StreamOptions` 经 `prepareResponsesPrompt` 转成 `client.responses.create(..., stream: true)` 请求,再经 `processResponsesStream` 归一成 `AssistantMessageEventStream`。

## 能回答的问题

- `openai-responses` 的 `stream` 如何建立 OpenAI client、处理 `isChatGPTSignIn`、重试并在错误/重试时触发 `onResponse`?
- `prepareResponsesPrompt` 与 `getResponsesToolSupport` 如何处理 `additional_tools` 与 `tool_search_*`?
- `supportsMidConvoEffort` 如何以 `configuration_update` 保持缓存?
- `input_transformations` 的 reasoning item 移除诊断(`prefix_mismatch`)与工具调用 `status: "completed"` 回放修复了什么?
- `promptCacheKeyMode`、`prompt_cache_retention` 与 GPT-5.6+ `prompt_cache_options` 如何交互?
- `gpt-6.3-astra`、`gpt-6.2-*`、`gpt-6.1-terra` 在 catalog 中编码了哪些约束?
- `samplingParams` 与 `samplingParamsByThinkingLevel` 的合并顺序是什么?

## 职责边界

`packages/ai/src/api/openai-responses.ts` 导出 `OpenAIResponsesOptions`、`stream`、`streamSimple`。`stream` 接收 `TranscriptContext`,调用 `resolveTranscript(context, getCompat(model).supportsMidConvoSystemMessages)`,创建 OpenAI SDK client,组装 `ResponseCreateParamsStreaming`,以 `maxRetries: 0` 交由 `retryProviderRequest` 调用 `client.responses.create(params, requestOptions).withResponse()`。[E: packages/ai/src/api/openai-responses.ts:150] [E: packages/ai/src/api/openai-responses.ts:154] [E: packages/ai/src/api/openai-responses.ts:156] [E: packages/ai/src/api/openai-responses.ts:212] [E: packages/ai/src/api/openai-responses.ts:216] [E: packages/ai/src/api/openai-responses.ts:220]

`packages/ai/src/api/openai-responses-shared.ts` 是 Responses family 共用转换与流解析层,导出 `getResponsesToolSupport`、`convertResponsesMessages`、`prepareResponsesPrompt`、`convertResponsesTools`、`processResponsesStream`。[E: packages/ai/src/api/openai-responses-shared.ts:168] [E: packages/ai/src/api/openai-responses-shared.ts:194] [E: packages/ai/src/api/openai-responses-shared.ts:204] [E: packages/ai/src/api/openai-responses-shared.ts:481] [E: packages/ai/src/api/openai-responses-shared.ts:541]

公开 `Models.stream` / `complete` 在 dispatch 前执行 `normalizeContext()`,本 adapter 只接收 `TranscriptContext`。[E: packages/ai/src/models.ts:967] [E: packages/ai/src/models.ts:972] [E: packages/ai/src/models.ts:993] [E: packages/ai/src/utils/transcript.ts:30]

## 数据模型与 Compat 默认值

`OpenAIResponsesOptions` 扩展 `StreamOptions`,增加 `reasoningEffort`、`reasoningSummary`、`serviceTier` 与 `toolChoice`。[E: packages/ai/src/api/openai-responses.ts:140] [E: packages/ai/src/api/openai-responses.ts:140] [E: packages/ai/src/api/openai-responses.ts:141] [E: packages/ai/src/api/openai-responses.ts:142] [E: packages/ai/src/api/openai-responses.ts:143]

`getCompat` 默认值:`supportsDeveloperRole: true`、`supportsMidConvoSystemMessages: false`、`promptCacheKeyMode: "auto"`、`supportsLongCacheRetention: true`、`supportsStrictMode: false`、`supportsOpenAIGrammarTools: false`、`supportsAdditionalTools: false`、`supportsToolSearch: false`、`supportsExplicitPromptCacheMode: false`、`supportsMaxOutputTokens: true`、`supportsMidConvoEffort: false`。[E: packages/ai/src/api/openai-responses.ts:86] [E: packages/ai/src/api/openai-responses.ts:91] [E: packages/ai/src/api/openai-responses.ts:93] [E: packages/ai/src/api/openai-responses.ts:95] [E: packages/ai/src/api/openai-responses.ts:96] [E: packages/ai/src/api/openai-responses.ts:97] [E: packages/ai/src/api/openai-responses.ts:99] [E: packages/ai/src/providers/compat-schema.ts:376]

`isChatGPTSignIn` 判定直连 `https://api.openai.com/v1` 且凭证不以 `sk-` 开头时,会省略 `prompt_cache_retention`、`prompt_cache_options`、`max_output_tokens`、`temperature`,并禁用 `configuration_update` items;出错时针对 `subscription_sharing_usage_limit_exceeded` 与 `subscription_sharing_workplace_individual_usage_limit_exceeded` 追加使用限制提示。[E: packages/ai/src/api/openai-responses.ts:44] [E: packages/ai/src/api/openai-responses.ts:113] [E: packages/ai/src/api/openai-responses.ts:256] [E: packages/ai/src/api/openai-responses.ts:257] [E: packages/ai/src/api/openai-responses.ts:359] [E: packages/ai/src/api/openai-responses.ts:365] [E: packages/ai/src/api/openai-responses.ts:371]

## `additional_tools` 与 Tool Search

`getResponsesToolSupport` 返回三态 `TranscriptToolSupport`:
- `supportsMidConvoSystemMessages && supportsAdditionalTools` 时返回 `"changes"`:`resolveTranscriptTools` 使顶层 `tools` 为空,所有工具(含初始工具)都在 `input` 中以 `{ type: "additional_tools", role: "developer", tools }` 声明;后续批次前附 `renderIncrementalToolsNotice`(列出仍不可用工具),真移除工具以 `renderToolRemovalNotice` 文本公告。[E: packages/ai/src/api/openai-responses-shared.ts:168] [E: packages/ai/src/api/openai-responses-shared.ts:171] [E: packages/ai/src/api/openai-responses-shared.ts:183] [E: packages/ai/src/api/openai-responses-shared.ts:189] [E: packages/ai/src/api/openai-responses-shared.ts:261] [E: packages/ai/src/api/openai-responses-shared.ts:267]
- 否则若 `supportsToolSearch` 为真,返回 `"additions"`:后续新增工具编为 completed `tool_search_call` + `tool_search_output`,output tools 经 `convertResponsesTools(..., { toolSearchResult: true })` 带 `defer_loading: true`。[E: packages/ai/src/api/openai-responses-shared.ts:172] [E: packages/ai/src/api/openai-responses-shared.ts:276] [E: packages/ai/src/api/openai-responses-shared.ts:283] [E: packages/ai/src/api/openai-responses-shared.ts:496] [E: packages/ai/test/transcript-tool-changes.test.ts:370]
- 否则返回 `"none"`:顶层 `params.tools` 放置完整当前工具列表。[E: packages/ai/src/api/openai-responses-shared.ts:172] [E: packages/ai/src/api/openai-responses.ts:382]

## 缓存友好的 Thinking Level 变更与 GPT-6.x 约束

`getConfigurationUpdateEffort` 在 `compat.supportsMidConvoEffort` 为真、存在 `options.reasoningEffort` 且非 `isChatGPTSignIn` 时启用:顶层 `params.reasoning.effort` 固定为 `CONFIGURATION_UPDATE_REQUEST_EFFORT = "medium"`,实际级别记入 `output.providerThinkingLevel`,并由 `renderResponsesTranscript` 在历史同模型 assistant 消息前(有 `providerThinkingLevel`)与请求末尾插入 `{ type: "configuration_update", reasoning: { effort } }`,避免改写顶层 `reasoning.effort` 打穿缓存。[E: packages/ai/src/api/openai-responses.ts:38] [E: packages/ai/src/api/openai-responses.ts:104] [E: packages/ai/src/api/openai-responses.ts:166] [E: packages/ai/src/api/openai-responses.ts:392] [E: packages/ai/src/api/openai-responses-shared.ts:299] [E: packages/ai/src/api/openai-responses-shared.ts:443] [E: packages/ai/src/api/openai-responses-shared.ts:472]

`packages/ai/catalog/families/openai.ts` 与 `catalog/providers/openai.ts` 对 GPT-5.6 / GPT-6.x 编码了以下约束:
- `OPENAI_TOOL_SEARCH_MODEL_IDS` 覆盖 `gpt-5.6-{sol,terra,luna}`、`gpt-6-{astra,sol,luna}`、`gpt-6.1-{sol,terra}`、`gpt-6.2-{astra,sol}`、`gpt-6.3-astra`。[E: packages/ai/catalog/families/openai.ts:64] [E: packages/ai/catalog/families/openai.ts:69] [E: packages/ai/catalog/families/openai.ts:72] [E: packages/ai/catalog/providers/openai.ts:112]
- `OPENAI_MID_CONVO_EFFORT_MODEL_IDS` 覆盖 `gpt-6-{astra,sol,luna}`、`gpt-6.1-{sol,terra}`、`gpt-6.2-{astra,sol}`、`gpt-6.3-astra`,在 OpenAI catalog 中启用 `supportsMidConvoEffort: true`。[E: packages/ai/catalog/families/openai.ts:81] [E: packages/ai/catalog/families/openai.ts:86] [E: packages/ai/catalog/providers/openai.ts:125]
- `GPT_6_MODEL_IDS` 均拒绝 `"minimal"`(`minimal: null`);其中 `GPT_6_NO_NONE_EFFORT_MODEL_IDS`(`gpt-6-astra`、`gpt-6.1-sol`、`gpt-6.2-astra`、`gpt-6.2-sol`、`gpt-6.3-astra`)还拒绝 `reasoning.effort: "none"`(`off: null`)。[E: packages/ai/catalog/families/openai.ts:129] [E: packages/ai/catalog/families/openai.ts:132] [E: packages/ai/catalog/families/openai.ts:139] [E: packages/ai/catalog/families/openai.ts:145]
- `SHORT_CONTEXT_CAPPED_MODEL_IDS` 将上述直连 OpenAI 模型默认 context window 限制在 `272000`(`maxTokens: 128000`)并附超过 272K 的阶梯价格。[E: packages/ai/catalog/providers/openai.ts:28] [E: packages/ai/catalog/providers/openai.ts:39] [E: packages/ai/catalog/providers/openai.ts:82] [E: packages/ai/catalog/providers/openai.ts:86]

## 控制流、重试与 `onResponse`

1. `getClientApiKey` 接受显式 `apiKey`,或在已有 `authorization` / `cf-aig-authorization` header 时返回 `"unused"` 占位符。[E: packages/ai/src/api/openai-responses.ts:62] [E: packages/ai/src/api/openai-responses.ts:64]
2. `createClient` 先应用 `getIdentityHeaders(model, identity)`,再叠加 `model.headers`、Copilot 动态头(如为 `github-copilot`)、session affinity header(`openrouter` 用 `x-session-id`,`openai` 用 `session-id` + `x-client-request-id`,`openai-nosession` 仅后者)和 `optionsHeaders`。`xai` provider 只挂本 API。[E: packages/ai/src/api/openai-responses.ts:299] [E: packages/ai/src/api/openai-responses.ts:311] [E: packages/ai/src/api/openai-responses.ts:313] [E: packages/ai/src/api/openai-responses.ts:323] [E: packages/ai/src/providers/xai.ts:7] [E: packages/ai/src/providers/xai.ts:22]
3. `buildParams` 调 `prepareResponsesPrompt`,写 `prompt_cache_key` / `prompt_cache_retention` / `prompt_cache_options` / `store: false`,按条件追加 `max_output_tokens`(下限 16)、`temperature`、`service_tier`、`tools`、`tool_choice`、`reasoning` 与 `include`,最后 `resolveSamplingParams` 并 `Object.assign` 覆盖同名字段。[E: packages/ai/src/api/openai-responses.ts:339] [E: packages/ai/src/api/openai-responses.ts:357] [E: packages/ai/src/api/openai-responses.ts:360] [E: packages/ai/src/api/openai-responses.ts:370] [E: packages/ai/src/api/openai-responses.ts:402] [E: packages/ai/src/api/openai-responses.ts:409] [E: packages/ai/src/api/openai-responses.ts:409]
4. `retryProviderRequest` 包裹 `client.responses.create(params, requestOptions).withResponse()`,在每个返回 HTTP 状态码的 4xx/5xx 失败尝试上经 `onErrorResponse` 调用 `options?.onResponse`;成功后在 push `start` 前再次调用 `options?.onResponse`。[E: packages/ai/src/api/openai-responses.ts:216] [E: packages/ai/src/api/openai-responses.ts:222] [E: packages/ai/src/api/openai-responses.ts:225] [E: packages/ai/src/utils/provider-retry.ts:130]
5. `processResponsesStream` 逐事件先 `await onProviderStreamEvent?.(event, model)`,缺少终端事件(`response.completed` / `response.incomplete`)时抛错,且在 `output.stopReason === "toolUse"` 时拒绝返回尚未收到 `output_item.done` 的工具调用。[E: packages/ai/src/api/openai-responses-shared.ts:716] [E: packages/ai/src/api/openai-responses-shared.ts:864] [E: packages/ai/src/api/openai-responses-shared.ts:867]

## `samplingParams` 与 Thinking-Level Map

`resolveSamplingParams` 先 `clampThinkingLevel`,再按 `model.samplingParams`、`model.samplingParamsByThinkingLevel[level]`、request `samplingParams` 顺序合并。`buildParams` 在具名字段之后调用它并 `Object.assign`;direct `stream` / `complete` 的 level 实参取局部变量 `reasoningEffort`(缺省 `options.reasoningEffort` 且 `options.reasoningSummary` 为 truthy 时为 `"medium"`,否则 `"off"`)。`streamSimple` 先通过 `buildBaseOptions` 合并一次,再把 clamped reasoning(除 `"off"` 变 `undefined`)交给 `stream`。[E: packages/ai/src/api/simple-options.ts:37] [E: packages/ai/src/api/simple-options.ts:44] [E: packages/ai/src/api/simple-options.ts:55] [E: packages/ai/src/api/openai-responses.ts:274] [E: packages/ai/src/api/openai-responses.ts:281] [E: packages/ai/src/api/openai-responses.ts:388] [E: packages/ai/src/api/openai-responses.ts:409]

Azure Responses 的 `buildParams` 用同一合并逻辑;Codex `buildRequestBody` 不调用 `resolveSamplingParams`。[E: packages/ai/src/api/azure-openai-responses.ts:233] [E: packages/ai/src/api/azure-openai-responses.ts:235] [E: packages/ai/src/api/openai-codex-responses.ts:562]

## Reasoning Items 被丢弃诊断与回放规范

`finalizeResponse` 调用 `appendReasoningRemovals(output, response.input_transformations)`:记录 API 扣留未送给模型的 reasoning items(`type === "reasoning" && action === "removed"`),但过滤掉 `reason === "turn_boundary"`(GPT-5.6 之前的模型每轮都会上报历史轮次边界移除,以免会话二次方膨胀)。从 GPT-6.2 起,改动前置输入触发的 `prefix_mismatch` 及跨组织/用户/模型移除会写入 `openai_input_transformations` diagnostic。[E: packages/ai/src/api/openai-responses-shared.ts:671] [E: packages/ai/src/api/openai-responses-shared.ts:887] [E: packages/ai/src/api/openai-responses-shared.ts:893] [E: packages/ai/src/api/openai-responses-shared.ts:897]

回放历史工具调用时,`renderResponsesTranscript` 显式携带 `status: "completed"`,防止 Codex WebSocket 空闲断开后重发全量历史与服务端缓存不匹配,从而避免 GPT-6.2+ 丢弃后续 reasoning(`prefix_mismatch`)。`ToolCall.namespace` 仅在 `isSameModel` 时写回,流解析在 `added` 与 `done` 均会复制 `item.namespace`。[E: packages/ai/src/api/openai-responses-shared.ts:419] [E: packages/ai/src/api/openai-responses-shared.ts:419] [E: packages/ai/src/api/openai-responses-shared.ts:606] [E: packages/ai/src/api/openai-responses-shared.ts:822] [E: packages/ai/test/openai-responses-namespace.test.ts:64]

## 流式状态、Cache 与 Service Tier

open output slot 的 `ToolCallArgumentsStream` 或 `CustomInput` buffer 存放在局部 `outputSlots` Map 中,不挂在 content block 上,因此 partial message 中不存在 `partialJson` 或 `customInput` scratch 字段。[E: packages/ai/src/api/openai-responses-shared.ts:528] [E: packages/ai/src/api/openai-responses-shared.ts:547] [E: packages/ai/src/api/openai-responses-shared.ts:600] [E: packages/ai/src/api/openai-responses-shared.ts:821]

`cacheRetention` 默认读 `options.cacheRetention`,其次 `PI_CACHE_RETENTION=long`,否则 `"short"`。`prompt_cache_key` 经 `clampOpenAIPromptCacheKey` 截断到 64 字符,且受 `cacheRetention !== "none" && compat.promptCacheKeyMode !== "disabled"` 门控;`prompt_cache_options` 在 GPT-5.6+(`supportsExplicitPromptCacheMode`)上发 `{ mode: "explicit" }` 或 `{ ttl: "30m" }`,更早模型在 long retention 下发 `prompt_cache_retention: "24h"`。[E: packages/ai/src/api/openai-responses.ts:76] [E: packages/ai/src/api/openai-responses.ts:120] [E: packages/ai/src/api/openai-responses.ts:129] [E: packages/ai/src/api/openai-responses.ts:357]

`serviceTier` 本地计费乘数:`flex` 乘 `0.5`,`priority` 与 `fast` 在 `gpt-5.5` 乘 `2.5`、其余乘 `2`,默认 `1`。[E: packages/ai/src/api/openai-responses.ts:417] [E: packages/ai/src/api/openai-responses.ts:420] [E: packages/ai/src/api/openai-responses.ts:422] [E: packages/ai/src/api/openai-responses.ts:424]

`xai` 模型在 `model.reasoning` 为真时固定请求 `include: ["reasoning.encrypted_content"]`。[E: packages/ai/src/api/openai-responses.ts:402]

## 跨包边界

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api === "openai-responses"` 的分派与懒加载。
- [subsys.ai.openai-completions](openai-completions.md) - Chat Completions sibling wire adapter。
- [subsys.ai.prompt-caching](prompt-caching.md) - `clampOpenAIPromptCacheKey`、`promptCacheKeyMode` 与跨协议缓存策略。
- [subsys.ai.provider-retry](provider-retry.md) - `retryProviderRequest` 的重试与错误响应回调语义。

## Sources

- packages/ai/src/api/openai-responses.ts
- packages/ai/src/api/openai-responses-shared.ts
- packages/ai/src/utils/transcript.ts
- packages/ai/src/utils/identity.ts
- packages/ai/src/utils/provider-retry.ts
- packages/ai/src/api/constrained-sampling.ts
- packages/ai/src/api/simple-options.ts
- packages/ai/src/types.ts
- packages/ai/src/providers/compat-schema.ts
- packages/ai/src/models.ts
- packages/ai/src/api/azure-openai-responses.ts
- packages/ai/src/api/openai-codex-responses.ts
- packages/ai/src/providers/xai.ts
- packages/ai/catalog/providers/openai.ts
- packages/ai/catalog/families/openai.ts
- packages/ai/test/openai-responses-namespace.test.ts
- packages/ai/test/transcript-tool-changes.test.ts

## 相关

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api` 到 provider wire implementation 的分派边界。
- [subsys.ai.openai-completions](openai-completions.md) - Chat Completions wire 协议 sibling 实现。
- [subsys.ai.prompt-caching](prompt-caching.md) - `promptCacheKeyMode` 与跨协议缓存策略。
- [subsys.ai.provider-retry](provider-retry.md) - `retryProviderRequest` 在 4xx/5xx 与重试上的 `onResponse` 行为。
