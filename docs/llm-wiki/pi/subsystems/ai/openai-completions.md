---
id: subsys.ai.openai-completions
title: OpenAI Completions 协议
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/openai-completions.ts
  - packages/ai/src/api/openai-completions-reasoning.ts
  - packages/ai/src/api/openai-responses-shared.ts
  - packages/ai/src/api/simple-options.ts
  - packages/ai/src/utils/transcript.ts
  - packages/ai/src/utils/identity.ts
  - packages/ai/src/utils/provider-retry.ts
  - packages/ai/src/types.ts
  - packages/ai/src/providers/compat-schema.ts
  - packages/ai/src/providers/kimi-coding.ts
  - packages/ai/catalog/providers/kimi-coding.ts
  - packages/ai/catalog/families/kimi.ts
  - packages/ai/src/models.ts
  - packages/ai/test/openai-completions-tool-result-images.test.ts
symbols:
  - stream
  - streamSimple
  - convertMessages
  - OpenAICompletionsOptions
  - decodeThinkingSignature
  - encodeThinkingSignature
  - appendOpenAIReasoningDetail
  - parseOpenAIReasoningDetail
  - decodeLegacyToolCallReasoningDetail
related:
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.openai-responses
  - subsys.ai.prompt-caching
  - subsys.ai.provider-retry
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.openai-completions` 是 `pi-ai` 的 OpenAI Chat Completions wire 实现:把 `TranscriptContext` 转成 `client.chat.completions.create(..., { stream: true })`,把 reasoning replay 元数据拆分进 `openai-completions-reasoning.ts`,并支持 `kimi-coding`(`/coding/v1`)、Copilot `reasoning_opaque`、OpenRouter 计费与原生 finish reason。

## 能回答的问题

- `openai-completions` 的 `stream` 入口如何建立 client、构造 payload、处理重试与 `onResponse`?
- `openai-completions-reasoning.ts` 如何编解码 `field`、`details`、`opaque` 三种 `thinkingSignature`?
- `compat.promptCacheKeyMode`、`compat.requiresNonNullAssistantContent`、`compat.vllmPriority` 与 `compat.supportsMidConvoToolAdditions` 如何工作?
- `kimi-coding` 切换至 OpenAI Chat Completions(`/coding/v1`)后使用了哪些 compat 配置?
- streaming chunk 的 text、reasoning、tool call、usage、OpenRouter `native_finish_reason` 与 finish reason 如何归一?
- `samplingParams` 与 `thinkingTokenBudgetField` 怎样进入 payload?

## 职责边界

`packages/ai/src/api/openai-completions.ts` 完整实现 Chat Completions 请求构造、重试(`retryProviderRequest`)、chunk 解析、`convertMessages`、`convertTools`、`parseChunkUsage`、`mapStopReason`、`detectCompat` 与 `getCompat`。[E: packages/ai/src/api/openai-completions.ts:213] [E: packages/ai/src/api/openai-completions.ts:297] [E: packages/ai/src/api/openai-completions.ts:719] [E: packages/ai/src/api/openai-completions.ts:1111] [E: packages/ai/src/api/openai-completions.ts:1420] [E: packages/ai/src/api/openai-completions.ts:1537] [E: packages/ai/src/api/openai-completions.ts:1642]

`packages/ai/src/api/openai-completions-reasoning.ts` 独立管理 reasoning replay 格式:`OPENAI_COMPLETIONS_REASONING_FIELDS`(`reasoning_content`, `reasoning`, `reasoning_text`)、三态 `CompletionsThinkingSignature`(`field` / `details` / `opaque`)、`decodeThinkingSignature`、`encodeThinkingSignature`、`parseOpenAIReasoningDetail`、`appendOpenAIReasoningDetail` 与 `decodeLegacyToolCallReasoningDetail`。[E: packages/ai/src/api/openai-completions-reasoning.ts:6] [E: packages/ai/src/api/openai-completions-reasoning.ts:46] [E: packages/ai/src/api/openai-completions-reasoning.ts:49] [E: packages/ai/src/api/openai-completions-reasoning.ts:68] [E: packages/ai/src/api/openai-completions-reasoning.ts:134] [E: packages/ai/src/api/openai-completions-reasoning.ts:162] [E: packages/ai/src/api/openai-completions-reasoning.ts:187]

`OpenAICompletionsOptions` 扩展 `StreamOptions`,增加 `toolChoice`、`reasoningEffort` 与 `thinkingBudgets`。[E: packages/ai/src/api/openai-completions.ts:145] [E: packages/ai/src/api/openai-completions.ts:145] [E: packages/ai/src/api/openai-completions.ts:146] [E: packages/ai/src/api/openai-completions.ts:149] `openai-responses-shared.ts` 专用于 Responses 协议,不被本文件导入。[E: packages/ai/src/api/openai-completions.ts:1] [E: packages/ai/src/api/openai-responses-shared.ts:204]

## 控制流、Headers 与重试

1. `stream` 同步返回 `AssistantMessageEventStream`,异步 IIFE 先解析 `apiKey`、`compat`、`cacheRetention`(`cacheRetention === "none"` 时 `cacheSessionId` 为 `undefined`),再调 `createClient`。[E: packages/ai/src/api/openai-completions.ts:213] [E: packages/ai/src/api/openai-completions.ts:260] [E: packages/ai/src/api/openai-completions.ts:267] [E: packages/ai/src/api/openai-completions.ts:268]
2. `createClient` 先写 `getIdentityHeaders(model, identity)`,叠加 `model.headers`、Copilot 动态头(当 `provider === "github-copilot"`),并在 `sessionId && compat.sendSessionAffinityHeaders` 时按 `sessionAffinityFormat` 注入 `x-session-id`(OpenRouter)或 `x-client-request-id` + `x-session-affinity`(以及 `openai` 格式下的 `session_id`),最后叠加 `optionsHeaders`。[E: packages/ai/src/api/openai-completions.ts:681] [E: packages/ai/src/api/openai-completions.ts:683] [E: packages/ai/src/api/openai-completions.ts:693] [E: packages/ai/src/api/openai-completions.ts:694] [E: packages/ai/src/api/openai-completions.ts:697] [E: packages/ai/src/api/openai-completions.ts:701] [E: packages/ai/src/utils/identity.ts:172]
3. `retryProviderRequest` 以 SDK `maxRetries: 0` 包裹 `client.chat.completions.create(params, requestOptions).withResponse()`,通过 `onErrorResponse` 在每次 4xx/5xx 与重试尝试上触发 `options?.onResponse`;成功后在 push `start` 前再次调用 `options?.onResponse`。[E: packages/ai/src/api/openai-completions.ts:292] [E: packages/ai/src/api/openai-completions.ts:297] [E: packages/ai/src/api/openai-completions.ts:302] [E: packages/ai/src/api/openai-completions.ts:305] [E: packages/ai/src/utils/provider-retry.ts:130]
4. 流内每个 tool call 的 `ToolCallArgumentsStream` / `GrammarToolInputJsonBuffer` 状态放在局部 `toolCallStates` Map 中,不污染 `output.content`。[E: packages/ai/src/api/openai-completions.ts:313] [E: packages/ai/src/api/openai-completions.ts:331] [E: packages/ai/src/api/openai-completions.ts:362]

## 请求字段与 Compat 开关

`buildParams` 构造基础 payload:
- `compat.promptCacheKeyMode`(`"auto" | "enabled" | "disabled"`,默认 `"auto"`):`"enabled"` 总是允许发送 `prompt_cache_key`;`"auto"` 仅在 `api.openai.com` 或 `cacheRetention === "long" && compat.supportsLongCacheRetention` 时允许;`"disabled"` 绝不发送。`cacheRetention === "none"` 时也不发送。[E: packages/ai/src/api/openai-completions.ts:740] [E: packages/ai/src/api/openai-completions.ts:741] [E: packages/ai/src/api/openai-completions.ts:743] [E: packages/ai/src/api/openai-completions.ts:751] [E: packages/ai/src/providers/compat-schema.ts:352]
- `compat.supportsDeveloperRole`:`detectCompat` 仅对 `provider === "openai"` 或 `api.openai.com` 默认为 `true`,其余主机默认使用 `"system"` role(`#10741`)。[E: packages/ai/src/api/openai-completions.ts:1581] [E: packages/ai/src/api/openai-completions.ts:1587]
- `compat.requiresNonNullAssistantContent`:默认 `false`;设为 `true`(如 Cloudflare Workers AI)时,无文本的回放 assistant 消息(如仅 tool_calls)发送 `""` 而非 `null`。[E: packages/ai/src/api/openai-completions.ts:1217] [E: packages/ai/src/api/openai-completions.ts:1599] [E: packages/ai/src/api/openai-completions.ts:1656] [E: packages/ai/src/providers/compat-schema.ts:242]
- `compat.supportsMidConvoToolAdditions`:与 `supportsMidConvoSystemMessages` 同为 `true` 时,`resolveTranscriptTools` 使用 `"additions"`,后续 system 消息新增工具作为 `{ role: "system", tools }`(`KimiToolSystemMessageParam`)消息就地发送。[E: packages/ai/src/api/openai-completions.ts:184] [E: packages/ai/src/api/openai-completions.ts:730] [E: packages/ai/src/api/openai-completions.ts:1169] [E: packages/ai/src/api/openai-completions.ts:1172]
- `compat.vllmPriority`:定义时写入 `params.priority`。[E: packages/ai/src/api/openai-completions.ts:796] [E: packages/ai/src/api/openai-completions.ts:797]
- `compat.thinkingFormat`:支持 `openai`、`openrouter`、`deepseek`(废弃别名 `"ant-ling"` 在 `getCompat` 中归一为 `"deepseek"`)、`together`、`baseten`、`zai`、`qwen`、`qwen-chat-template`、`chat-template`、`string-thinking`。[E: packages/ai/src/api/openai-completions.ts:803] [E: packages/ai/src/api/openai-completions.ts:851] [E: packages/ai/src/api/openai-completions.ts:1661] [E: packages/ai/src/providers/compat-schema.ts:265]
- `thinkingTokenBudgetField` / `supportsThinkingTokenBudget`:独立于 `thinkingFormat`,经 `resolveClampedThinkingBudget` 预留至少 1024 回答 token 后写入顶层字段;`chat-template` / `baseten` 的 `{ "$var": "thinking.budget" }` 复用同一预算。[E: packages/ai/src/api/openai-completions.ts:800] [E: packages/ai/src/api/openai-completions.ts:901] [E: packages/ai/src/api/openai-completions.ts:930] [E: packages/ai/src/api/openai-completions.ts:938]
- `resolveSamplingParams`:在具名字段之后按 `model.samplingParams`、`samplingParamsByThinkingLevel[level]`、request `samplingParams` 合并并 `Object.assign`。[E: packages/ai/src/api/openai-completions.ts:922] [E: packages/ai/src/api/openai-completions.ts:924] [E: packages/ai/src/api/simple-options.ts:44]
- `detectCompat` 对未知端点默认 `supportsStrictMode: false`,仅 `compat.supportsStrictMode !== false` 时在 function tool 上写入 `strict`。[E: packages/ai/src/api/openai-completions.ts:1443] [E: packages/ai/src/api/openai-completions.ts:1451] [E: packages/ai/src/api/openai-completions.ts:1621]

`stream_options: { include_usage: true }` 在未禁用时默认附带;`store: false` 在 `compat.supportsStore` 为真时写入;`maxTokensField` 对 DeepSeek/Moonshot/Z.ai/Together/NVIDIA/Ant Ling/chutes/CF AI Gateway 默认 `"max_tokens"`,其余 `"max_completion_tokens"`。[E: packages/ai/src/api/openai-completions.ts:758] [E: packages/ai/src/api/openai-completions.ts:762] [E: packages/ai/src/api/openai-completions.ts:766] [E: packages/ai/src/api/openai-completions.ts:1569] [E: packages/ai/src/api/openai-completions.ts:1591]

## `kimi-coding` Chat Completions 迁移

`kimi-coding` provider 已切到 OpenAI Chat Completions(`baseUrl: "https://api.kimi.com/coding/v1"`),API 指向 `openAICompletionsApi()`。[E: packages/ai/src/providers/kimi-coding.ts:7] [E: packages/ai/src/providers/kimi-coding.ts:11] [E: packages/ai/src/providers/kimi-coding.ts:22]

`packages/ai/catalog/providers/kimi-coding.ts` 从 `models.dev` 的 `kimi-code-plan-global` 生成模型:K3 风格模型(声明 `effort`)套用 `KIMI_K3_OPENAI_COMPAT`(`requiresReasoningContentOnAssistantMessages: true`, `thinkingFormat: "openai"`, `supportsReasoningEffort: true`)并开启 `supportsMidConvoToolAdditions: true`;其它模型套用 `KIMI_OPENAI_COMPAT`(`thinkingFormat: "deepseek"`, `supportsReasoningEffort: false`);所有模型均开启 `supportsMidConvoSystemMessages: true` 且 `thinkingLevelMap.off: null`,provider 级 `compat` 设为 `supportsStrictMode: true`。[E: packages/ai/catalog/providers/kimi-coding.ts:21] [E: packages/ai/catalog/providers/kimi-coding.ts:30] [E: packages/ai/catalog/providers/kimi-coding.ts:37] [E: packages/ai/catalog/providers/kimi-coding.ts:41] [E: packages/ai/catalog/providers/kimi-coding.ts:50] [E: packages/ai/catalog/providers/kimi-coding.ts:54] [E: packages/ai/catalog/families/kimi.ts:23] [E: packages/ai/catalog/families/kimi.ts:32]

## 消息转换、Reasoning Replay 与 Usage

`convertMessages` 保留 pipe 分隔的 Responses id 为 sanitization 后的 `callId_itemId`(超过 40 字符取 `prefix_8charHash`),仅对 OpenAI provider 的非 pipe id 截断 40 字符。多模态 user 消息过滤掉空 text part(`#9797`)。[E: packages/ai/src/api/openai-completions.ts:1120] [E: packages/ai/src/api/openai-completions.ts:1133] [E: packages/ai/src/api/openai-completions.ts:1146] [E: packages/ai/src/api/openai-completions.ts:1190] [E: packages/ai/test/openai-completions-tool-result-images.test.ts:78]

stream 中 `reasoning_details` 与 Copilot `reasoning_opaque` 作为 replay 元数据保存在内存变量中,在 thinking block 结束(或 catch 异常)时经 `encodeThinkingSignature` 写入 `thinkingSignature`。[E: packages/ai/src/api/openai-completions.ts:242] [E: packages/ai/src/api/openai-completions.ts:249] [E: packages/ai/src/api/openai-completions.ts:538] [E: packages/ai/src/api/openai-completions.ts:541] [E: packages/ai/src/api/openai-completions.ts:635]

回放时 `resolveReasoningReplay` 按固定优先级选择:`reasoning_details` → 旧版工具调用 `thoughtSignature` 中内嵌的加密 `reasoning_details` → 最新一条 Copilot `reasoning_opaque` → 首个非空 thinking block 的 `field`。[E: packages/ai/src/api/openai-completions.ts:1403] [E: packages/ai/src/api/openai-completions.ts:1407] [E: packages/ai/src/api/openai-completions.ts:1412] [E: packages/ai/src/api/openai-completions.ts:1415]

`parseChunkUsage` 从 `prompt_tokens` 扣除 `cached_tokens`(`prompt_tokens_details.cached_tokens` / `prompt_cache_hit_tokens` / 顶层 `cached_tokens`)与 `cache_write_tokens` 后写 `input`,OpenRouter 模型再调用 `applyOpenRouterReportedCost` 填入服务端实付总价。流解析中 OpenRouter 另读 `native_finish_reason` 并经 `applyOpenRouterNativeFinishReason` / `flagOpenRouterEmptyStop` 修正空停止原因。[E: packages/ai/src/api/openai-completions.ts:482] [E: packages/ai/src/api/openai-completions.ts:494] [E: packages/ai/src/api/openai-completions.ts:616] [E: packages/ai/src/api/openai-completions.ts:1473] [E: packages/ai/src/api/openai-completions.ts:1487] [E: packages/ai/src/api/openai-completions.ts:1503]

`mapStopReason` 映射 `null`/`stop`/`end` → `stop`、`length` → `length`、`function_call`/`tool_calls` → `toolUse`,其余 → `error`。当 `compat.supportsFinishReason` 为 `false` 且流结束未见 `finish_reason` 时,按是否存在 toolCall 推断 `toolUse` 或 `stop`;否则抛错。[E: packages/ai/src/api/openai-completions.ts:611] [E: packages/ai/src/api/openai-completions.ts:622] [E: packages/ai/src/api/openai-completions.ts:1510] [E: packages/ai/src/api/openai-completions.ts:1520]

## 跨包边界

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api === "openai-completions"` 分派入口。
- [subsys.ai.openai-responses](openai-responses.md) - Responses sibling adapter(`openai-responses-shared.ts` 主使用方)。
- [subsys.ai.prompt-caching](prompt-caching.md) - `promptCacheKeyMode`、`clampOpenAIPromptCacheKey` 与 Anthropic 兼容 `cache_control`。
- [subsys.ai.provider-retry](provider-retry.md) - `retryProviderRequest` 的重试与错误响应回调语义。

## Sources

- packages/ai/src/api/openai-completions.ts
- packages/ai/src/api/openai-completions-reasoning.ts
- packages/ai/src/api/openai-responses-shared.ts
- packages/ai/src/api/simple-options.ts
- packages/ai/src/utils/transcript.ts
- packages/ai/src/utils/identity.ts
- packages/ai/src/utils/provider-retry.ts
- packages/ai/src/types.ts
- packages/ai/src/providers/compat-schema.ts
- packages/ai/src/providers/kimi-coding.ts
- packages/ai/catalog/providers/kimi-coding.ts
- packages/ai/catalog/families/kimi.ts
- packages/ai/src/models.ts
- packages/ai/test/openai-completions-tool-result-images.test.ts

## 相关

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api` 到 `api/<name>.ts` 实现的派发边界。
- [subsys.ai.openai-responses](openai-responses.md) - OpenAI Responses wire 协议 sibling 实现。
- [subsys.ai.prompt-caching](prompt-caching.md) - 跨协议缓存控制与 `promptCacheKeyMode`。
- [subsys.ai.provider-retry](provider-retry.md) - `retryProviderRequest` 在 4xx/5xx 与重试上的 `onResponse` 行为。
