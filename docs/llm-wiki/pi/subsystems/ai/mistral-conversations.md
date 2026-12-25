---
id: subsys.ai.mistral-conversations
title: Mistral Conversations 协议
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/mistral-conversations.ts
  - packages/ai/src/utils/transcript.ts
  - packages/ai/src/utils/identity.ts
  - packages/ai/src/utils/sse.ts
  - packages/ai/src/utils/streaming-json.ts
  - packages/ai/test/mistral-http-transport.test.ts
  - packages/ai/test/mistral-reasoning-mode.test.ts
symbols:
  - stream
  - streamSimple
  - MistralOptions
related:
  - subsys.ai.wire-protocol-dispatch
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.mistral-conversations` 描述 `pi-ai` 的 Mistral Conversations wire 实现:不依赖 Mistral SDK,直接向 `POST {baseUrl}/v1/chat/completions` 发送 camelCase→snake_case 重映射后的 JSON 请求,通过 `SseDecoder` 与 `ToolCallArgumentsStream` 将流归一为 `AssistantMessageEventStream`。

## 能回答的问题

- `mistral-conversations` 如何构造原生 HTTP 请求、header 超时与 `onResponse` 回调?
- `streamSimple` 如何根据 `model.thinkingLevelMap` 在 `reasoning_effort` 与 `prompt_mode` 之间切换?
- `supportsStrictMode` 为什么默认为 `false`?
- `SseDecoder` 与 `ToolCallArgumentsStream` 如何管理 SSE 解析与流式工具参数?
- 空 content delta 为什么必须跳过(GLM)?
- Mistral usage、prompt cache、`x-affinity` 与 stop reason 如何映射?

## 职责边界

`packages/ai/src/api/mistral-conversations.ts` 导出 `MistralOptions`、`stream` 与 `streamSimple`。`MistralOptions` 扩展 `StreamOptions`,增加 `toolChoice`、`promptMode?: "reasoning"` 与 `reasoningEffort?: "none" | "low" | "medium" | "high" | "max"`。[E: packages/ai/src/api/mistral-conversations.ts:37] [E: packages/ai/src/api/mistral-conversations.ts:39] [E: packages/ai/src/api/mistral-conversations.ts:39] [E: packages/ai/src/api/mistral-conversations.ts:127] [E: packages/ai/src/api/mistral-conversations.ts:185]

`stream` 接收 `TranscriptContext`,先 `resolveTranscript(context, model.compat?.supportsMidConvoSystemMessages)`,检查 `options.apiKey`,转换消息、调用 `onPayload`,发起 native `fetch` SSE 请求并消费流。[E: packages/ai/src/api/mistral-conversations.ts:132] [E: packages/ai/src/api/mistral-conversations.ts:139] [E: packages/ai/src/api/mistral-conversations.ts:141] [E: packages/ai/src/api/mistral-conversations.ts:145] [E: packages/ai/src/api/mistral-conversations.ts:150]

## Native HTTP Transport、超时与 Headers

`requestMistralStream` 相对 `model.baseUrl` 解析 `v1/chat/completions`,使用 `options.fetch ?? globalThis.fetch` 发起 `POST`,body 为 `toMistralWirePayload(payload)`。`timeoutMs`(默认 `60_000`)仅覆盖等待响应头阶段,经 `combineAbortSignals` 与 `options.signal` 组合,不截断长思考流 body。[E: packages/ai/src/api/mistral-conversations.ts:297] [E: packages/ai/src/api/mistral-conversations.ts:303] [E: packages/ai/src/api/mistral-conversations.ts:305] [E: packages/ai/src/api/mistral-conversations.ts:309] [E: packages/ai/test/mistral-http-transport.test.ts:109]

`options.onResponse` 在 `fetch` 返回后、`if (!response.ok)` 检查**之前**立即调用,因此 4xx/5xx 响应也会上报 status 与 headers;本模块自身不包含 HTTP 重试循环。非 2xx 读出 body 后抛 `MistralHttpError`。[E: packages/ai/src/api/mistral-conversations.ts:323] [E: packages/ai/src/api/mistral-conversations.ts:325] [E: packages/ai/src/api/mistral-conversations.ts:327] [E: packages/ai/test/mistral-http-transport.test.ts:103]

`buildMistralHeaders` 先写入 `getIdentityHeaders(model, options?.identity)`、`accept: text/event-stream`、`authorization: Bearer ${apiKey}` 与 `content-type: application/json`,再通过 `applyMistralHeaderOverrides` 叠加 `model.headers` 与 `options.headers`(值为 `null` 时删除对应头)。启用 prompt caching(`cacheRetention !== "none" && !!sessionId`)且未显式覆盖 `x-affinity` 时写入 `x-affinity: sessionId`,同时在 body 写 `promptCacheKey`。[E: packages/ai/src/api/mistral-conversations.ts:348] [E: packages/ai/src/api/mistral-conversations.ts:352] [E: packages/ai/src/api/mistral-conversations.ts:358] [E: packages/ai/src/api/mistral-conversations.ts:367] [E: packages/ai/src/api/mistral-conversations.ts:523] [E: packages/ai/src/api/mistral-conversations.ts:526] [E: packages/ai/src/utils/identity.ts:172]

`toMistralWirePayload` 将 camelCase 字段重映射为 snake_case(`top_p`、`max_tokens`、`reasoning_effort`、`prompt_mode`、`tool_choice`、`prompt_cache_key` 等),并将 `responseFormat.jsonSchema.schemaDefinition` 映射为 `response_format.json_schema.schema`,消息侧重映射 `tool_calls`、`tool_call_id`、`image_url` 等。[E: packages/ai/src/api/mistral-conversations.ts:379] [E: packages/ai/src/api/mistral-conversations.ts:382] [E: packages/ai/src/api/mistral-conversations.ts:392] [E: packages/ai/src/api/mistral-conversations.ts:402] [E: packages/ai/src/api/mistral-conversations.ts:417] [E: packages/ai/test/mistral-http-transport.test.ts:125]

## `streamSimple` 与 Reasoning 模式

`streamSimple` 不再硬编码模型 ID 列表,而是根据 `model.reasoning ? model.thinkingLevelMap : undefined` 选择协议字段:存在 `thinkingLevelMap` 时发送 `reasoningEffort`(开启时取 `effortMap[reasoning] ?? "high"`,关闭时取 `effortMap.off ?? undefined`);无 `thinkingLevelMap` 且 `model.reasoning && reasoning` 时发送 `promptMode: "reasoning"`。两者互斥。[E: packages/ai/src/api/mistral-conversations.ts:199] [E: packages/ai/src/api/mistral-conversations.ts:202] [E: packages/ai/src/api/mistral-conversations.ts:203] [E: packages/ai/src/api/mistral-conversations.ts:210] [E: packages/ai/src/api/mistral-conversations.ts:211] [E: packages/ai/test/mistral-reasoning-mode.test.ts:89]

## Message、Strict Tools 与 Streaming 转换

`buildChatPayload` 传给 `toFunctionTools` 的 `supportsStrictMode` 默认为 `false`(`model.compat?.supportsStrictMode ?? false`),因 Mistral Large 4 开启 strict tool 可能静默数分钟(`#12148`)。`toFunctionTools` 经 `stripSymbolKeys` 去掉 symbol-keyed schema metadata。[E: packages/ai/src/api/mistral-conversations.ts:514] [E: packages/ai/src/api/mistral-conversations.ts:515] [E: packages/ai/src/api/mistral-conversations.ts:732] [E: packages/ai/src/api/mistral-conversations.ts:739] [E: packages/ai/src/api/mistral-conversations.ts:747]

`toChatMessages` 处理 `system`(首条 `getSystemMessageText`,后续 `renderSystemMessageUpdate`)、`user`(无图支持时写省略占位)、`assistant`(`prefix: false`,拆 text/thinking/toolCalls)与 `toolResult`(经 `buildToolResultText` 加 `[tool error] ` 前缀或占位)。工具调用 ID 经双向 Map 与 `deriveMistralToolCallId` 规范化为 9 位字母数字串。[E: packages/ai/src/api/mistral-conversations.ts:236] [E: packages/ai/src/api/mistral-conversations.ts:258] [E: packages/ai/src/api/mistral-conversations.ts:763] [E: packages/ai/src/api/mistral-conversations.ts:766] [E: packages/ai/src/api/mistral-conversations.ts:806] [E: packages/ai/src/api/mistral-conversations.ts:823] [E: packages/ai/src/api/mistral-conversations.ts:857]

`readMistralEvents` 复用 `packages/ai/src/utils/sse.ts` 的 `SseDecoder`,遇到 `data: [DONE]` 结束迭代,其余 JSON 必须含 `choices` 数组。[E: packages/ai/src/api/mistral-conversations.ts:452] [E: packages/ai/src/api/mistral-conversations.ts:456] [E: packages/ai/src/api/mistral-conversations.ts:489] [E: packages/ai/src/api/mistral-conversations.ts:491] [E: packages/ai/src/utils/sse.ts:13]

`consumeChatStream` 仅读取 `chunk.choices[0]`,在 `sanitizeSurrogates` 后跳过空 string content delta(防止 GLM 在 thinking/tool call 周围发空串导致 thinking 拆块被拒)。每个 tool call 的 `ToolCallArgumentsStream` 存放在局部 `toolCallsByKey` Map 中,不挂在 `output.content` 块上;流结束时调用 `open.arguments.finish()` 并发出 `toolcall_end`。[E: packages/ai/src/api/mistral-conversations.ts:562] [E: packages/ai/src/api/mistral-conversations.ts:606] [E: packages/ai/src/api/mistral-conversations.ts:623] [E: packages/ai/src/api/mistral-conversations.ts:626] [E: packages/ai/src/api/mistral-conversations.ts:696] [E: packages/ai/src/api/mistral-conversations.ts:719] [E: packages/ai/src/api/mistral-conversations.ts:721]

`getMistralCachedPromptTokens` 兼容 6 种 cached token 字段命名并钳位到 `[0, promptTokens]`;`mapChatStopReason` 将 `null`/`stop` → `stop`、`length`/`model_length` → `length`、`tool_calls` → `toolUse`,其余 → `error`。流结束仍为 `pending` 时抛 `"Mistral stream ended without a finish reason"`;error body 截断上限 `4000` 字符。[E: packages/ai/src/api/mistral-conversations.ts:32] [E: packages/ai/src/api/mistral-conversations.ts:162] [E: packages/ai/src/api/mistral-conversations.ts:172] [E: packages/ai/src/api/mistral-conversations.ts:531] [E: packages/ai/src/api/mistral-conversations.ts:547] [E: packages/ai/src/api/mistral-conversations.ts:891] [E: packages/ai/src/api/mistral-conversations.ts:896] [E: packages/ai/src/api/mistral-conversations.ts:901]

## 跨包边界

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `Models.stream`、lazy API 与按 `model.api` 分派到本模块的路径。

## Sources

- packages/ai/src/api/mistral-conversations.ts
- packages/ai/src/utils/transcript.ts
- packages/ai/src/utils/identity.ts
- packages/ai/src/utils/sse.ts
- packages/ai/src/utils/streaming-json.ts
- packages/ai/test/mistral-http-transport.test.ts
- packages/ai/test/mistral-reasoning-mode.test.ts

## 相关

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `Models.stream`、lazy API 与 `model.api` 分派边界。
