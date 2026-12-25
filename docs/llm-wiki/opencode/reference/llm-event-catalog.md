---
id: ref.llm-event-catalog
title: "@opencode/ai StreamEvent、Usage、FinishDetails 与 AIErrorReason 目录"
kind: catalog
tier: T3
v: v2
source:
  - packages/ai/src/schema/events.ts
  - packages/ai/src/schema/errors.ts
  - packages/ai/src/schema/finish.ts
  - packages/ai/src/provider-error.ts
  - packages/ai/src/image.ts
  - packages/ai/src/video.ts
  - packages/ai/src/speech.ts
  - packages/ai/src/transcription.ts
  - packages/ai/src/generation.ts
  - packages/schema/src/llm.ts
symbols:
  - StreamEvent
  - Usage
  - FinishDetails
  - FinishReason
  - AIError
  - AIErrorReason
  - ToolFailure
  - classifyProviderFailure
  - ImageEvent
  - VideoEvent
  - SpeechEvent
  - TranscriptionEvent
related:
  - model-layer.llm-schema
  - model-layer.ai-multimodal
  - session-v2.llm-event-publisher
  - session-v2.usage-stats-errors
  - ref.events
  - ref.llm-protocol-catalog
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本目录完整列出 OpenCode 2.x `@opencode/ai` 的 **18** 种 `StreamEvent` 联合变体、4 类媒体流事件（`ImageEvent`/`VideoEvent`/`SpeechEvent`/`TranscriptionEvent`）、`Usage` 计量契约、`FinishDetails`/`FinishReason`、`AIError` 及其全部 **17** 个 `AIErrorReason` tagged error 类与分类管线。

## 能回答的问题

- `StreamEvent` 有哪些事件类型，各自携带什么关键字段和构造函数？
- 图像、视频、语音、转写四类多模态流式 API 各发出哪些事件？
- `Usage` 的 inclusive 总量与非重叠细分字段满足什么不变量，如何按模态计量？
- `AIErrorReason` 联合类型包含哪 17 个 tagged error，哪些默认 `isRetryable`？
- `classifyProviderFailure()` 按什么优先级把 HTTP 状态码、provider code 与响应文本映射到 `AIErrorReason`？

## 1. 语言模型 `StreamEvent`（18 种）

定义在 `packages/ai/src/schema/events.ts` [E: packages/ai/src/schema/events.ts:303] [E: packages/ai/src/schema/events.ts:333]，以 `type` 字段作为 tagged union 判别键。

| `type` / Schema | 核心字段 | 构造函数 / 说明 | 源码 |
|---|---|---|---|
| `compaction` (`CompactionPart`) | `CompactionPart` 字段 | `StreamEvent.compaction` | [E: packages/ai/src/schema/events.ts:304] |
| `step-start` (`StepStart`) | `index` | `StreamEvent.stepStart`；步骤起点，不标记 `state.output = true` | [E: packages/ai/src/schema/events.ts:155] |
| `text-start` (`TextStart`) | `id: ContentBlockID`, `native?` | `StreamEvent.textStart` | [E: packages/ai/src/schema/events.ts:161] |
| `text-delta` (`TextDelta`) | `id`, `text`, `native?` | `StreamEvent.textDelta` | [E: packages/ai/src/schema/events.ts:168] |
| `text-end` (`TextEnd`) | `id`, `text?`, `native?` | `StreamEvent.textEnd`；带 `text` 时权威覆盖累积 delta | [E: packages/ai/src/schema/events.ts:176] |
| `reasoning-start` (`ReasoningStart`) | `id: ContentBlockID`, `native?` | `StreamEvent.reasoningStart` | [E: packages/ai/src/schema/events.ts:185] |
| `reasoning-delta` (`ReasoningDelta`) | `id`, `text`, `native?` | `StreamEvent.reasoningDelta` | [E: packages/ai/src/schema/events.ts:192] |
| `reasoning-end` (`ReasoningEnd`) | `id`, `text?`, `native?` | `StreamEvent.reasoningEnd`；带 `text` 时权威覆盖累积 delta | [E: packages/ai/src/schema/events.ts:200] |
| `tool-input-start` (`ToolInputStart`) | `id: ToolCallID`, `name`, `namespace?`, `providerExecuted?`, `native?` | `StreamEvent.toolInputStart` | [E: packages/ai/src/schema/events.ts:209] |
| `tool-input-delta` (`ToolInputDelta`) | `id`, `name`, `namespace?`, `text` | `StreamEvent.toolInputDelta` | [E: packages/ai/src/schema/events.ts:219] |
| `tool-input-end` (`ToolInputEnd`) | `id`, `name`, `namespace?`, `native?` | `StreamEvent.toolInputEnd` | [E: packages/ai/src/schema/events.ts:228] |
| `tool-input-error` (`ToolInputError`) | `id`, `name`, `namespace?`, `raw` | `StreamEvent.toolInputError`；最终 JSON 无法解码 | [E: packages/ai/src/schema/events.ts:238] |
| `tool-call` (`ToolCall`) | `id`, `name`, `namespace?`, `input`, `providerExecuted?`, `native?` | `StreamEvent.toolCall` / `toolCallText`（空文本按 `{}` 解码） | [E: packages/ai/src/schema/events.ts:247] |
| `tool-result` (`ToolResult`) | `id`, `name`, `namespace?`, `result: ToolResultValue`, `providerExecuted?`, `native?` | `StreamEvent.toolResult` | [E: packages/ai/src/schema/events.ts:258] |
| `media` (`MediaEvent`) | `media: Media.AssetSchema`, `native?` | `StreamEvent.media`；模型直接产出的图像/音频等资产 | [E: packages/ai/src/schema/events.ts:289] |
| `step-finish` (`StepFinish`) | `index`, `...FinishDetails.fields`, `usage?`, `native?` | `StreamEvent.stepFinish` | [E: packages/ai/src/schema/events.ts:269] |
| `finish` (`Finish`) | `...FinishDetails.fields`, `usage?`, `message?: AssistantMessage`, `native?` | `StreamEvent.finish`；`message` 由 `ai.stream`/`ai.loop` 填充 | [E: packages/ai/src/schema/events.ts:278] |
| `raw` (`RawEvent`) | `data: unknown` | `StreamEvent.raw`；仅 `includeRaw` 时在解析前发射 | [E: packages/ai/src/schema/events.ts:297] |

另导出 `CompactionResponse`（`replacement`, `usage?`）与 `CompactionCheckpointResponse`（`checkpoint`, `responseID`, `usage?`） [E: packages/ai/src/schema/events.ts:141] [E: packages/ai/src/schema/events.ts:147]，以及包内折叠器 `ResponseFold` [E: packages/ai/src/schema/events.ts:546]。

## 2. 多模态媒体流事件

四类媒体 API 均复用 `generation.ts` 的 `ProgressEvent`（`type: "generation-progress"`） [E: packages/ai/src/generation.ts:102]：

| 联合类型 | 成员事件 `type` | 源码 |
|---|---|---|
| `ImageEvent` | `generation-progress`, `image-partial`, `image`, `finish` | [E: packages/ai/src/image.ts:91] · [E: packages/ai/src/image.ts:110] |
| `VideoEvent` | `generation-progress`, `video`, `finish` | [E: packages/ai/src/video.ts:94] · [E: packages/ai/src/video.ts:106] |
| `SpeechEvent` | `generation-progress`, `audio-delta` (`chunk: Uint8Array`), `timestamps` (`items`), `finish` (`audio` 聚合全段 PCM/音频) | [E: packages/ai/src/speech.ts:88] · [E: packages/ai/src/speech.ts:106] |
| `TranscriptionEvent` | `generation-progress`, `text-delta`, `segment`, `finish`（含 `text`, `segments?`, `words?`, `language?`, `durationSeconds?`） | [E: packages/ai/src/transcription.ts:111] · [E: packages/ai/src/transcription.ts:127] |

## 3. `Usage` 与 `FinishDetails`

### `Usage`（`AI.Usage`）

不变量：`nonCachedInputTokens + cacheReadInputTokens + cacheWriteInputTokens = inputTokens`，且 `reasoningTokens ≤ outputTokens`；唯一内置减法 helper 为 `Usage.visibleOutputTokens(usage)`（夹逼到 ≥0） [E: packages/ai/src/schema/events.ts:91] [E: packages/ai/src/schema/events.ts:129]。

| 字段 | 类型 | 含义 |
|---|---|---|
| `contextTokens` | `number?` | 末次消息迭代的有效输入规模（非计费总计） |
| `inputTokens` / `outputTokens` / `totalTokens` | `number?` | Inclusive 总量（`inputTokens` 含缓存读写，`outputTokens` 含 reasoning） |
| `nonCachedInputTokens` / `cacheReadInputTokens` / `cacheWriteInputTokens` | `number?` | 非重叠输入细分 |
| `reasoningTokens` | `number?` | 隐藏推理消耗的 token（`outputTokens` 子集） |
| `webSearches` | `number?` | provider 内建搜索次数 |
| `image` / `audio` / `video` | `{ input?, output? }` | 使用 `ImageMeter`（`tokens`/`images`/`megapixels`）、`AudioMeter`/`VideoMeter`（`tokens`/`seconds`） [E: packages/ai/src/schema/events.ts:19] |
| `experimental` | `{ inputCharacters?, planCredits? }` | 字符计费与非 USD 计划点数 |
| `cost` | `{ usd, source: "provider" \| "estimate" }` | 供应商账单优先于本地估算 |
| `native` | `NativeMetadata?` | 按 provider key 保存原始 usage 载荷 |

### `FinishDetails`、`FinishReason` 与 `PartialResponse`

- `FinishReason` 复用 `@opencode/schema/llm` 的 6 项枚举：`"stop" | "length" | "tool-calls" | "content-filter" | "error" | "unknown"` [E: packages/schema/src/llm.ts:5]。
- `FinishDetails`：`{ reason, detail?, raw? }` [E: packages/ai/src/schema/finish.ts:8]。
- `PartialResponse`：`{ text: string }`，挂在 `AIError.partial` 上保存失败前已到达文本 [E: packages/ai/src/schema/finish.ts:20]。

## 4. `AIError` 与 17 个 `AIErrorReason` tagged error

`AIError`（`_tag: "AI.Error"`）封装 `{ reason: AIErrorReason, partial?: PartialResponse }`，并把 17 个 reason 类作为静态属性挂载 [E: packages/ai/src/schema/errors.ts:302]；工具执行错误则单独使用 `ToolFailure extends Tool.Error` [E: packages/ai/src/schema/errors.ts:411]。

所有 reason 共享 `ReasonFields`（`message`, `body?`, `http?: HttpContext`, `cause?`）；provider 上报类另加 `code?: string`（`ProviderReportFields`） [E: packages/ai/src/schema/errors.ts:20] [E: packages/ai/src/schema/errors.ts:29]。`retryHint(http)` 仅在 `http.status >= 400` 时采纳响应头 `x-should-retry` [E: packages/ai/src/schema/errors.ts:39]。

| `_tag` | 专有字段 | 默认 `isRetryable` | 源码 |
|---|---|---|---|
| `RateLimit` | `code?`, `retryAfterMs?`, `rateLimit?: HttpRateLimitDetails` | `retryHint ?? true` | [E: packages/ai/src/schema/errors.ts:48] |
| `QuotaExceeded` | `code?`, `retryAfterMs?` | `body` 含 `FreeLimitGoActiveError` 时恒 `false`，否则 `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:60] |
| `ContextOverflow` | `code?` | `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:72] |
| `PayloadTooLarge` | `code?` | `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:82] |
| `MediaLimit` | `code?` | `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:92] |
| `InvalidReasoning` | `code?` | `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:102] |
| `InvalidRequest` | `code?`, `parameter?` | `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:112] |
| `Authentication` | `code?` | `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:122] |
| `ContentFilter` | `code?` | `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:132] |
| `Provider` | `code?`, `problem: "internal" \| "incomplete-stream" \| "unknown"`, `retryAfterMs?` | `retryHint ?? true` | [E: packages/ai/src/schema/errors.ts:145] |
| `InvalidOutput` | `code?`, `route?` | `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:158] |
| `Timeout` | `scope?: "headers" \| "chunk" \| "total" \| "poll"`, `timeoutMs?`, `operation?`, `url?` | `retryHint ?? (scope !== "poll")` | [E: packages/ai/src/schema/errors.ts:181] |
| `Network` | `code?`, `transport: "http" \| "websocket"`, `operation`, `url?`, `phase?`, `delivery?`, `recovery?` | `retryHint ?? (delivery !== "rejected" && (delivery !== "accepted" \|\| operation === "read"))` | [E: packages/ai/src/schema/errors.ts:196] |
| `Unsupported` | `operation`, `provider?`, `route?` | `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:225] |
| `ProviderConfiguration` | `provider: ProviderID` | 恒 `false` | [E: packages/ai/src/schema/errors.ts:240] |
| `Incomplete` | `finish: FinishDetails` | `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:257] |
| `JobIncomplete` | `state: "running" \| "cancelled" \| "expired"`, `jobId` | `retryHint ?? false` | [E: packages/ai/src/schema/errors.ts:267] |

## 5. `classifyProviderFailure()` 判定顺序

`packages/ai/src/provider-error.ts` 的 `classifyProviderFailure` [E: packages/ai/src/provider-error.ts:243] 按以下确定性顺序分类（排除 `throttlingexception` 与 429 误判）：

1. **`MediaLimit`**：status 缺省或 400/413/422 且命中 `MEDIA_LIMIT_CODES` 或 `isMediaLimit` 文本。
2. **`PayloadTooLarge`（显式体积）**：非 429 且命中 `request_too_large` / `user_request_timeout` / `payloadPatterns`（优先于 `ContextOverflow` 处理网关封装的 413 体积上限）。
3. **`ContextOverflow`**：4xx/无状态码，命中 `context_length_exceeded` / `model_context_window_exceeded` 或（非 429 且非节流时）`isContextOverflowMessage`。
4. **裸 413 → `PayloadTooLarge`**。
5. **`InvalidReasoning`**：4xx/无状态码（非 429）且命中 `THINKING_SIGNATURE_TEXT`。
6. **`ContentFilter`**：命中 `CONTENT_POLICY_CODES` 或 4xx/无状态码命中 `CONTENT_POLICY_TEXT`。
7. **`QuotaExceeded`**：402、`QUOTA_CODES` 或 429 下命中 `QUOTA_TEXT`。
8. **`Authentication`**：401/403、`AUTH_CODES` 或 400 下命中 `AUTH_TEXT`。
9. **`RateLimit`**：429、`rate_limit`/`too_many_requests`/`throttlingexception` 或 `RATE_LIMIT_TEXT`。
10. **`Provider(problem: "internal")`**：408/409/5xx，或无 4xx 冲突时命中 `SERVER_ERROR_TEXT` / `SERVER_CODES`。
11. **`InvalidRequest`**：命中 `INVALID_REQUEST_CODES` 或剩余任意 4xx。
12. **兜底 `Provider(problem: "unknown")`**：保持可重试。

## Sources

- `packages/ai/src/schema/events.ts`
- `packages/ai/src/schema/errors.ts`
- `packages/ai/src/schema/finish.ts`
- `packages/ai/src/provider-error.ts`
- `packages/ai/src/image.ts`
- `packages/ai/src/video.ts`
- `packages/ai/src/speech.ts`
- `packages/ai/src/transcription.ts`
- `packages/ai/src/generation.ts`
- `packages/schema/src/llm.ts`

## 相关

- [`@opencode/ai` Schema 与消息契约](../subsystems/model-layer/llm-schema.md)
- [`@opencode/ai` 多模态接口](../subsystems/model-layer/ai-multimodal.md)
- [Session V2 LLM 事件发布器](../subsystems/session-v2/llm-event-publisher.md)
- [Session V2 用量统计与错误分类](../subsystems/session-v2/usage-stats-errors.md)
- [总线事件目录](./events.md)
- [`@opencode/ai` 协议模块目录](./llm-protocol-catalog.md)
