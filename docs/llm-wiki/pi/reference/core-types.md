---
id: ref.ai.core-types
title: pi-ai 核心数据类型
kind: reference
tier: T3
pkg: ai
source:
  - packages/ai/src/types.ts
  - packages/ai/src/providers/compat-schema.ts
  - packages/ai/src/providers/model-schema.ts
  - packages/ai/src/utils/identity.ts
  - packages/ai/src/api/simple-options.ts
  - packages/ai/src/api/google-shared.ts
symbols:
  - Model
  - ImageModel
  - ClassifierModel
  - ModelType
  - SamplingParamsByThinkingLevel
  - Context
  - TranscriptContext
  - Message
  - AssistantMessage
  - AssistantMessageEvent
  - Usage
  - ClientIdentity
related:
  - subsys.ai.event-stream
  - subsys.ai.message-transform
  - ref.ai.auth-types
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `ref.ai.core-types` 是 `packages/ai/src/types.ts` 及其拆出 schema/utility 模块（`compat-schema.ts`、`model-schema.ts`、`identity.ts`）导出类型的字段级目录，并收录 `google-shared.ts` 的 `GoogleApiThinkingLevel` / `ResolvedGoogleThinkingLevel`。

## 能回答的问题

- `Usage.cost.totalFromProvider`、`Usage.imageOutput`、`AssistantMessage.responseModel` / `thinkingLevel` / `durationMs` 在哪里定义?
- `ModelType`、`BaseModel`、`Model`、`ImageModel`、`ClassifierModel`、`AnyModel` 的字段与区分规则是什么?
- `SystemMessage` 与 `TranscriptContext` 如何替代旧的 `ToolResultMessage.addedToolNames` 和裸 `Context`?
- `compat` 中的 `promptCacheKeyMode`、`requiresNonNullAssistantContent`、`supportsStrictMode`、`supportsMessageThreads`、`SystemOneCompat` 现定义在哪个文件?
- `ClientIdentity`、`UserAgentMode`、`ClientAttribution` 如何随 `ProviderRequestOptions.identity` 传递?
- `ImagesOptions` 的 `{ aspectRatio, size }` 与 `ClassifierOptions` / `ClassifierResult` 有哪些字段?

## 核心对话、消息与流类型

| 类型名 | 字段/签名 | 语义 | 谁消费 | 源码证据 |
| --- | --- | --- | --- | --- |
| `TextSignatureV1` | `{ v: 1; id: string; phase?: "commentary" \| "final_answer" }` | text block metadata 结构化签名载体 | `TextContent.textSignature` 可保存 legacy string 或该 JSON 序列化形态 | [E: packages/ai/src/types.ts:442] [E: packages/ai/src/types.ts:445] |
| `TextContent` | `{ type: "text"; text: string; textSignature?: string }` | 统一文本 content part | system、user、assistant、toolResult 与 image input/output 复用 | [E: packages/ai/src/types.ts:448] [E: packages/ai/src/types.ts:451] |
| `ThinkingContent` | `{ type: "thinking"; thinking: string; thinkingSignature?: string; redacted?: boolean }` | assistant reasoning/thinking content part；`redacted` 表示被安全过滤、加密载荷在 `thinkingSignature` | `AssistantMessage.content` 与 thinking 事件 | [E: packages/ai/src/types.ts:454] [E: packages/ai/src/types.ts:457] [E: packages/ai/src/types.ts:461] |
| `ImageContent` | `{ type: "image"; data: string; mimeType: string }` | base64 image content part 与 MIME type | user、toolResult、classifier、image input/output | [E: packages/ai/src/types.ts:464] [E: packages/ai/src/types.ts:466] [E: packages/ai/src/types.ts:467] |
| `ToolCall` | `{ type: "toolCall"; id: string; name: string; arguments: JsonObject; thoughtSignature?: string; namespace?: string; argumentsError?: string }` | assistant 发出的工具调用 block；`argumentsError` 记录非合法 JSON object 参数错误 | `AssistantMessage.content` 与 `toolcall_end` 事件 | [E: packages/ai/src/types.ts:470] [E: packages/ai/src/types.ts:475] [E: packages/ai/src/types.ts:477] [E: packages/ai/src/types.ts:482] |
| `Usage` | `input` / `output` / `cacheRead` / `cacheWrite` / `cacheWrite1h?` / `reasoning?` / `imageOutput?` / `totalTokens` / `cost: { input, output, cacheRead, cacheWrite, total, totalFromProvider? }` | `reasoning` 与 `imageOutput` 均为 `output` 子集；`cost.totalFromProvider?: boolean` 为 `true` 时表示 `cost.total` 来自 provider 账单金额而非 catalog 估算 | `AssistantMessage.usage` 必填，`AssistantImages.usage` 与 `ClassifierResult.usage` 可选 | [E: packages/ai/src/types.ts:485] [E: packages/ai/src/types.ts:487] [E: packages/ai/src/types.ts:503] [E: packages/ai/src/types.ts:517] |
| `StopReason` | `"pending" \| "stop" \| "length" \| "toolUse" \| "error" \| "aborted" \| "deferred"` | `pending` 仅用于未终止 partial；`deferred` 表示返回了 `DeferredHandle` | `AssistantMessage.stopReason` 与 `AssistantMessageEvent` 终态 | [E: packages/ai/src/types.ts:521] |
| `DeferredHandle` | `{ provider; modelId; api; id; expiresAt?; pollAfterMs?; data?: JsonValue }` | 异步/deferred 响应句柄 | `ProviderStreams.fetchDeferred` / `cancelDeferred`、`AssistantMessage.deferred` | [E: packages/ai/src/types.ts:571] |
| `SystemMessage` | `{ role: "system"; content: string \| TextContent[]; sections?: Record<string, string \| null>; toolsAdded?: Tool[]; toolsRemoved?: ToolReference[]; timestamp }` | transcript 中某个时间点的 system prompt、命名 section 增删与工具增删 | `Message` union 成员；由 `normalizeContext()` 从 `Context.systemPrompt`/`tools` 折出首条 | [E: packages/ai/src/types.ts:593] [E: packages/ai/src/types.ts:605] [E: packages/ai/src/types.ts:607] |
| `UserMessage` | `{ role: "user"; content: string \| (TextContent \| ImageContent)[]; timestamp }` | 用户回合 | `Message` union | [E: packages/ai/src/types.ts:611] |
| `AssistantMessage` | `role`, `content`, `api`, `provider`, `model`, `responseModel?`, `responseId?`, `providerThinkingLevel?`, `thinkingLevel?`, `diagnostics?`, `usage`, `stopReason`, `deferred?`, `errorMessage?`, `rawStopReason?`, `endTurn?`, `timestamp`, `durationMs?` | `responseModel` 为上游回报的具体模型名；`thinkingLevel` 为 agent loop 请求的 pi level；`providerThinkingLevel` 为 provider-native effort；`durationMs` 为单调时钟耗时 | `Message` union 与流事件 | [E: packages/ai/src/types.ts:617] [E: packages/ai/src/types.ts:623] [E: packages/ai/src/types.ts:628] [E: packages/ai/src/types.ts:647] |
| `NestedToolCalls` / `NestedToolCallRecord` | `{ calls: NestedToolCallRecord[]; complete: boolean }` | 工具内部发起的嵌套工具调用记录（如 codemode），不发送给模型 | `ToolResultMessage.nestedCalls` | [E: packages/ai/src/types.ts:651] [E: packages/ai/src/types.ts:666] |
| `ToolResultMessage<TDetails = JsonValue>` | `role: "toolResult"`, `toolCallId`, `toolName`, `content`, `details?: JsonRepresentation<TDetails>`, `usage?`, `nestedCalls?`, `isError`, `timestamp`, `durationMs?` | `TDetails` 经 `IsJsonCompatible` 约束；旧 `addedToolNames` 已迁至 `SystemMessage.toolsAdded` | `Message` union | [E: packages/ai/src/types.ts:672] |
| `Message` | `SystemMessage \| UserMessage \| AssistantMessage \| ToolResultMessage` | 对话历史统一消息 union | `Context.messages`、`TranscriptContext.messages` | [E: packages/ai/src/types.ts:691] |
| `Tool<TParameters extends object = object>` / `ToolReference` | `{ name; description; parameters: TParameters; constrainedSampling?: false \| ConstrainedSamplingConfig }` | 接受 `@earendil-works/pi-schema` builder、TypeBox 或任意 JSON Schema 对象；`ToolReference` 仅含 `{ name }` | `Context.tools`、`SystemMessage.toolsAdded` / `toolsRemoved` | [E: packages/ai/src/types.ts:808] [E: packages/ai/src/types.ts:815] |
| `Context` / `TranscriptContext` | `Context`: `{ systemPrompt?; messages; tools? }`；`TranscriptContext`: branded `{ messages }` | 公开入口接收 `Context`，`normalizeContext()` 后变为品牌化的 `TranscriptContext` 传给 provider | `Models.stream*` 吃 `Context`；`Provider.stream*` 与 `ProviderStreams` 吃 `TranscriptContext` | [E: packages/ai/src/types.ts:825] [E: packages/ai/src/types.ts:839] |
| `AssistantMessageEvent` | `start`、`text_*`、`thinking_*`、`toolcall_*`、`done`（`stop \| length \| toolUse \| deferred`）、`error`（`aborted \| error`） | `partial` 为共享的实时累积对象；消费者以终态判别字段为准 | `AssistantMessageEventStream` | [E: packages/ai/src/types.ts:860] |
| `AssistantMessageEventStream` | re-export 自 `./utils/event-stream.ts` | async iterable + `result()` 终态 Promise | `StreamFunction` 与 `ProviderStreams` 返回类型 | [E: packages/ai/src/types.ts:33] [E: packages/ai/src/types.ts:65] |

## API、请求选项、Identity 与模型类型

| 类型名 | 字段/签名 | 语义 | 谁消费 | 源码证据 |
| --- | --- | --- | --- | --- |
| `KnownApi` / `Api` | 11 个内置 chat API key（新增 `"google-interactions"`）；`Api = KnownApi \| (string & {})` | chat/text wire implementation id 清单与开放扩展类型 | `Model<TApi>`、`ApiOptionsMap`、`ApiStreamOptions` | [E: packages/ai/src/types.ts:67] [E: packages/ai/src/types.ts:77] [E: packages/ai/src/types.ts:80] |
| `KnownImageApi` / `ImageApi` | `"openrouter-chat-images" \| "openrouter-images" \| "pi-image"` | 3 个内置图像生成 API key | `ImageModel<TApi>`、`AssistantImages.api` | [E: packages/ai/src/types.ts:82] [E: packages/ai/src/types.ts:84] |
| `KnownClassifierApi` / `ClassifierApi` | `"typesafe-system-one" \| "cloudflare-workers-ai-system-one" \| "llama-cpp-classify" \| "openai-decisions" \| "pi-decision"` | 5 个内置结构化分类/决策 API key | `ClassifierModel<TApi>`、`ClassifierResult.api` | [E: packages/ai/src/types.ts:86] [E: packages/ai/src/types.ts:93] |
| `KnownProvider` / `ProviderId` | 44 个内置 provider id（含 `"google-ai-ultra"`、`"qwen-token-plan-individual-cn"`）；`ProviderId = KnownProvider \| string` | 与 `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` 44 个 bucket 完全一致 | `BaseModel.provider`、`AssistantMessage.provider` | [E: packages/ai/src/types.ts:95] [E: packages/ai/src/types.ts:140] |
| `ThinkingLevel` / `ModelThinkingLevel` / `ThinkingLevelMap` | `minimal \| low \| medium \| high \| xhigh \| max`；`ModelThinkingLevel` 加 `"off"`；`Partial<Record<ModelThinkingLevel, string \| null>>` | 从 `model-schema.ts` re-export | `SimpleStreamOptions.reasoning`、`Model.thinkingLevelMap` | [E: packages/ai/src/providers/model-schema.ts:16] [E: packages/ai/src/providers/model-schema.ts:17] [E: packages/ai/src/providers/model-schema.ts:28] [E: packages/ai/src/types.ts:52] |
| `GoogleApiThinkingLevel` / `ResolvedGoogleThinkingLevel` | `"THINKING_LEVEL_UNSPECIFIED" \| "MINIMAL" \| "LOW" \| "MEDIUM" \| "HIGH" \| "XHIGH"`；`Exclude<ThinkingLevel, "max">` | Google API 离散 thinking level 枚举，已扩展至 `XHIGH` | `resolveGoogleThinkingLevel()` / `toGoogleThinkingLevel()` | [E: packages/ai/src/api/google-shared.ts:40] [E: packages/ai/src/api/google-shared.ts:41] [E: packages/ai/src/api/google-shared.ts:53] |
| `SamplingParamsByThinkingLevel` | `Partial<Record<ModelThinkingLevel, SamplingParams>>` | `resolveSamplingParams` 按 `model.samplingParams` → 当前 level 的 record → request `samplingParams` 顺序叠加 | `Model.samplingParamsByThinkingLevel` | [E: packages/ai/src/types.ts:143] [E: packages/ai/src/types.ts:144] [E: packages/ai/src/api/simple-options.ts:42] |
| `ClientIdentity` / `UserAgentMode` / `ClientAttribution` | `userAgent?: "short" \| "detailed" \| { custom }`; `attribution?: { name; url; categories? } \| null`; `version?`; `client?` | 描述调用方身份；`client` 仅发给 `pi.dev` 及其子域（如 Radius），第三⽅请求不附带 | `ProviderRequestOptions.identity`、`getIdentityHeaders()`、`withClientIdentity()` | [E: packages/ai/src/utils/identity.ts:14] [E: packages/ai/src/utils/identity.ts:17] [E: packages/ai/src/utils/identity.ts:33] [E: packages/ai/src/utils/identity.ts:172] [E: packages/ai/src/types.ts:208] |
| `ProviderRequestOptions<TModel>` | `signal?`, `telemetry?`, `apiKey?`, `fetch?`, `env?`, `onPayload?`, `onResponse?`, `headers?`, `identity?`, `timeoutMs?`, `maxRetries?`, `maxRetryDelayMs?` | chat、image、classifier 与 deferred 共用的基础请求选项；`onResponse` 在每次响应（含 4xx/5xx 与重试）触发 | `StreamOptions`、`ImagesOptions`、`ClassifierOptions`、`DeferredFetchOptions` | [E: packages/ai/src/types.ts:167] [E: packages/ai/src/types.ts:177] [E: packages/ai/src/types.ts:194] [E: packages/ai/src/types.ts:208] |
| `StreamOptions` / `SimpleStreamOptions` | `StreamOptions` 增 `onProviderStreamEvent?`、`disableContinuation?`（跳过服务端续接状态如 Anthropic message threads）；`SimpleStreamOptions` 增 `toolChoice?`、`reasoning?`、`deferred?`、`thinkingBudgets?` | chat 流选项与 simple reasoning/deferred 选项 | `ProviderStreams.stream` / `streamSimple`、`ApiOptionsMap`（11 个 key） | [E: packages/ai/src/types.ts:229] [E: packages/ai/src/types.ts:241] [E: packages/ai/src/types.ts:274] [E: packages/ai/src/types.ts:307] [E: packages/ai/src/types.ts:403] |
| `ImagesOptions` / `ImagesContext` / `AssistantImages` | `ImagesOptions` 含 `aspectRatio?`、`size?`、`sessionId?`、`metadata?`；`ImagesContext` `{ input }`；`AssistantImages` `{ api, provider, model, output, responseId?, usage?, stopReason, errorMessage?, timestamp }` | 图像生成请求选项、上下文与结果 | `ProviderImages.generateImages`、`ImagesFunction` | [E: packages/ai/src/types.ts:358] [E: packages/ai/src/types.ts:386] [E: packages/ai/src/types.ts:388] [E: packages/ai/src/types.ts:390] [E: packages/ai/src/types.ts:696] [E: packages/ai/src/types.ts:702] |
| `ClassifierOptions` / `ClassifierContext` / `ClassifierResult` | `ClassifierOptions` 含 `temperature?`、`sessionId?`；`ClassifierContext` 含 `state`、`images?`、`questions`；`ClassifierResult` 含 `answers`、`usage?`、`responseId?`、`stopReason` | 决策/分类请求选项（`temperature` 除 logit）、上下文（可选 `images`）与结果（含可选 `responseId` 与账单 `usage`） | `ProviderClassifier.classify`、`ClassifierFunction` | [E: packages/ai/src/types.ts:367] [E: packages/ai/src/types.ts:375] [E: packages/ai/src/types.ts:734] [E: packages/ai/src/types.ts:765] |
| `ModelCost` / `ModelCostTier` | 四个 per-1M 费率 + 可选 `imageOutput?` + `tiers?: { inputTokensAbove, ...rates }[]` | 图像输出 token 可独立定价；最高匹配 `inputTokensAbove` 阶梯作用于整次请求 | `BaseModel.cost`、`calculateCost()` | [E: packages/ai/src/providers/model-schema.ts:62] [E: packages/ai/src/providers/model-schema.ts:69] [E: packages/ai/src/providers/model-schema.ts:75] |
| `BaseModel<TApi>` | `id`, `name`, `api`, `provider`, `baseUrl`, `input`, `inputLimits?`, `cost`, `headers?`, `rank?`, `label?` | 三类模型共用字段；`rank` 全局跨 provider 排序权重（低者靠前，默认 0），`label` 为列表短备注（如 `"preset"` / `"hf cache"`） | `Model`、`ImageModel`、`ClassifierModel` 继承 | [E: packages/ai/src/types.ts:879] [E: packages/ai/src/types.ts:895] [E: packages/ai/src/types.ts:897] |
| `Model<TApi>` | extends `BaseModel<TApi>`；`type?: "chat"`, `reasoning`, `thinkingLevelMap?`, `promptCache?`, `contextWindow`, `maxTokens`, `samplingParams?`, `samplingParamsByThinkingLevel?`, `compat?` | chat 模型；`compat` 按 `TApi` 条件选择 6 套 chat compat 类型 | `ProviderStreams`、`Models.stream*` | [E: packages/ai/src/types.ts:901] |
| `ImageModel<TApi>` | extends `BaseModel<TApi>`；`type: "image"`, `output: ("text" \| "image")[]` | 仅用于 `generateImages()`；`output` 恒含 `"image"` | `ProviderImages.generateImages` | [E: packages/ai/src/types.ts:939] [E: packages/ai/src/types.ts:942] |
| `ClassifierModel<TApi>` | extends `BaseModel<TApi>`；`type: "classifier"`, `contextWindow: number`, `compat?: SystemOneCompat`（仅 System One API） | 仅用于 `classify()` | `ProviderClassifier.classify` | [E: packages/ai/src/types.ts:946] [E: packages/ai/src/types.ts:950] |
| `ModelTypeMap` / `ModelType` / `AnyModel` | `ModelTypeMap`: `{ chat: Model<Api>; image: ImageModel<ImageApi>; classifier: ClassifierModel<ClassifierApi> }`；`ModelType = keyof ModelTypeMap` | 统一三类模型判别与泛型查询；使用 `isModelType()` 收窄，而非直接比较 `.type` | `Models.getModelsOfType`、`getModelOfType`、`getAllModels` | [E: packages/ai/src/types.ts:954] [E: packages/ai/src/types.ts:961] [E: packages/ai/src/types.ts:964] |

## Compatibility 类型（`packages/ai/src/providers/compat-schema.ts`）

所有 compat schema 现统一由 `@earendil-works/pi-schema` 在 `packages/ai/src/providers/compat-schema.ts` 定义，并由 `packages/ai/src/types.ts` re-export [E: packages/ai/src/types.ts:36] [E: packages/ai/src/types.ts:50]。

| 类型名 | 关键新增/高频字段 | 语义 | 源码证据 |
| --- | --- | --- | --- |
| `OpenAICompletionsCompat` | `requiresNonNullAssistantContent`、`requiresToolsWithToolHistory`、`promptCacheKeyMode`（`"auto" \| "enabled" \| "disabled"`）、`supportsStrictMode`、`supportsMidConvoSystemMessages`、`supportsMidConvoToolAdditions`、`supportsOpenAIGrammarTools`、`thinkingFormat`（含 `"string-thinking"` 与 deprecated `"ant-ling"`）、`thinkingTokenBudgetField`、`vllmPriority` | 控制空文本 assistant 回放是否发 `""` 而非 `null`、是否发送 `prompt_cache_key`、是否发 `strict` 工具字段及各类 reasoning/template 协议 | [E: packages/ai/src/providers/compat-schema.ts:239] [E: packages/ai/src/providers/compat-schema.ts:245] [E: packages/ai/src/providers/compat-schema.ts:263] [E: packages/ai/src/providers/compat-schema.ts:305] [E: packages/ai/src/providers/compat-schema.ts:335] [E: packages/ai/src/providers/compat-schema.ts:354] [E: packages/ai/src/providers/compat-schema.ts:362] [E: packages/ai/src/providers/compat-schema.ts:742] |
| `OpenAIResponsesCompat` | `promptCacheKeyMode`（`"auto" \| "enabled" \| "disabled"`）、`supportsStrictMode`、`supportsMidConvoEffort`、`supportsMidConvoSystemMessages`、`supportsOpenAIGrammarTools`、`supportsAdditionalTools`、`supportsToolSearch`、`supportsExplicitPromptCacheMode`、`supportsMaxOutputTokens` | 兼容 proxy 可将 `promptCacheKeyMode` 设为 `"disabled"` 省略 `prompt_cache_key`；支持 `configuration_update` 与 strict tools | [E: packages/ai/src/providers/compat-schema.ts:381] [E: packages/ai/src/providers/compat-schema.ts:390] [E: packages/ai/src/providers/compat-schema.ts:399] [E: packages/ai/src/providers/compat-schema.ts:426] [E: packages/ai/src/providers/compat-schema.ts:433] [E: packages/ai/src/providers/compat-schema.ts:744] |
| `AnthropicMessagesCompat` | `supportsMessageThreads`、`supportsMidConvoEffort`、`supportsMidConvoSystemMessages`、`supportsMidConvoToolChanges`、`supportsTemperature`、`supportsStrictTools`、`allowedFallbackModels` | `supportsMessageThreads` 默认对 `api.anthropic.com` 为 true；`allowedFallbackModels` 最多 3 项服务端 refusal fallback | [E: packages/ai/src/providers/compat-schema.ts:474] [E: packages/ai/src/providers/compat-schema.ts:494] [E: packages/ai/src/providers/compat-schema.ts:501] [E: packages/ai/src/providers/compat-schema.ts:520] [E: packages/ai/src/providers/compat-schema.ts:524] [E: packages/ai/src/providers/compat-schema.ts:746] |
| `BedrockCompat` | `supportsStrictMode`、`supportsReasoningReplay` | 控制 Bedrock strict 工具 schema 与历史 reasoning block 回放 | [E: packages/ai/src/providers/compat-schema.ts:539] [E: packages/ai/src/providers/compat-schema.ts:543] [E: packages/ai/src/providers/compat-schema.ts:748] |
| `MistralConversationsCompat` | `supportsMidConvoSystemMessages`、`supportsStrictMode` | 控制 Mistral 中途系统消息与 strict 工具 | [E: packages/ai/src/providers/compat-schema.ts:556] [E: packages/ai/src/providers/compat-schema.ts:561] [E: packages/ai/src/providers/compat-schema.ts:750] |
| `GoogleCompat` | `supportsStrictMode`、`thinkingConfig`（`"level" \| "budget"`）、`requiresToolCallId` | 控制 Gemini `VALIDATED` 模式、thinking 格式及 tool call ID | [E: packages/ai/src/providers/compat-schema.ts:573] [E: packages/ai/src/providers/compat-schema.ts:577] [E: packages/ai/src/providers/compat-schema.ts:583] [E: packages/ai/src/providers/compat-schema.ts:752] |
| `SystemOneCompat` | `imageInput`（`"assets" \| "images" \| "state-image-urls"`）、`sendImageOptInHeader` | 区分 TypeSafe `assets`、Cloudflare Clef / llama.cpp `images`、OpenRouter `state-image-urls` | [E: packages/ai/src/providers/compat-schema.ts:595] [E: packages/ai/src/providers/compat-schema.ts:601] [E: packages/ai/src/providers/compat-schema.ts:754] |

## 关系边界

[subsys.ai.event-stream](../subsystems/ai/event-stream.md) 覆盖 `AssistantMessageEventStream` 的队列、async iterator 与 `result()` 收敛；本节点只定义事件与终态消息字段 [I]。

[subsys.ai.message-transform](../subsystems/ai/message-transform.md) 覆盖 `Message[]` replay 归一化；本节点只定义 `SystemMessage` / `UserMessage` / `AssistantMessage` / `ToolResultMessage` 与 `Model` 字段 [I]。

## Sources

- packages/ai/src/types.ts
- packages/ai/src/providers/compat-schema.ts
- packages/ai/src/providers/model-schema.ts
- packages/ai/src/utils/identity.ts
- packages/ai/src/api/simple-options.ts
- packages/ai/src/api/google-shared.ts

## 相关

- [subsys.ai.event-stream](../subsystems/ai/event-stream.md): `AssistantMessageEventStream` 如何把 `done` / `error` 转成 final `AssistantMessage`。
- [subsys.ai.message-transform](../subsystems/ai/message-transform.md): `Message[]` 在 provider wire payload 前如何归一化。
- [ref.ai.auth-types](auth-types.md): `Credential`、`ModelAuth`、`AuthInteraction` 与 `LoginOptions` 等认证类型。
