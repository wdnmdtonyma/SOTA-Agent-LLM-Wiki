---
id: subsys.ai.openai-codex-responses
title: OpenAI Codex(WebSocket)协议
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/openai-codex-responses.ts
  - packages/ai/src/api/openai-responses.ts
  - packages/ai/src/api/openai-responses-shared.ts
  - packages/ai/src/utils/transcript.ts
  - packages/ai/src/utils/identity.ts
  - packages/ai/src/utils/sse.ts
  - packages/ai/src/api/simple-options.ts
  - packages/ai/src/types.ts
  - packages/ai/src/models.ts
  - packages/ai/src/api/azure-openai-responses.ts
  - packages/ai/src/api/openai-completions.ts
  - packages/ai/catalog/providers/openai-codex.ts
  - packages/ai/catalog/families/openai.ts
symbols:
  - stream
  - streamSimple
  - OpenAICodexResponsesOptions
  - closeOpenAICodexWebSocketSessions
related:
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.session-resources
  - subsys.ai.openai-responses
  - subsys.ai.prompt-caching
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `openai-codex-responses.ts` 是 `pi-ai` 调 ChatGPT Codex Responses backend 的 wire 入口:优先走 WebSocket streaming(支持 `previous_response_id` 增量续传),必要时降级为 zstd/JSON SSE,复用 `openai-responses-shared.ts` 输出 `AssistantMessageEventStream`。

## 能回答的问题

- `openai-codex-responses` 的 `stream()` 如何把 system prompt 放进 leading developer item 而非顶层 `instructions`?
- `supportsMidConvoEffort` 与 `effortBaseline: "initial"` 怎样兼顾缓存复用与 Codex effort 语义?
- WebSocket 45 分钟最大连接时长、`requestBodyWithoutInput` 剔除 `max_output_tokens` 与 `status: "completed"` 工具调用回放解决了什么?
- Codex SSE 重试循环如何在 4xx/5xx 与每次重试触发 `onResponse`?
- `gpt-6.3-astra`、`gpt-6.2-*`、`gpt-6.1-terra` 在 Codex catalog 中有哪些约束?
- `samplingParams` 是否写入 Codex body?

## 职责边界

`stream` 接收 `TranscriptContext`,先 `resolveTranscript(context, model.compat?.supportsMidConvoSystemMessages)`,校验 `apiKey`,从 JWT 提取 `chatgpt_account_id`,调用 `buildRequestBody`,组装 SSE/WebSocket headers,再按 `transport` 决定先走 WebSocket 还是直接 SSE。[E: packages/ai/src/api/openai-codex-responses.ts:237] [E: packages/ai/src/api/openai-codex-responses.ts:243] [E: packages/ai/src/api/openai-codex-responses.ts:268] [E: packages/ai/src/api/openai-codex-responses.ts:272] [E: packages/ai/src/api/openai-codex-responses.ts:279] [E: packages/ai/src/api/openai-codex-responses.ts:293] [E: packages/ai/src/api/openai-codex-responses.ts:313]

`OpenAICodexResponsesOptions` 扩展 `StreamOptions`,增加 `reasoningEffort`、`reasoningSummary`、`serviceTier`、`textVerbosity`、`toolChoice`。[E: packages/ai/src/api/openai-codex-responses.ts:74]

`packages/ai/src/api/openai-responses-shared.ts` 为 Codex 提供 `prepareResponsesPrompt`、`convertResponsesMessages` 与 `processResponsesStream`;`packages/ai/src/session-resources.ts` 管理 `closeOpenAICodexWebSocketSessions` 清理注册。[E: packages/ai/src/api/openai-codex-responses.ts:9] [E: packages/ai/src/api/openai-codex-responses.ts:38] [E: packages/ai/src/api/openai-codex-responses.ts:969]

## 请求构造与缓存友好 Effort

`RequestBody` 保留 Responses 字段(`model`、`store`、`stream`、`previous_response_id`、`input`、`max_output_tokens`、`tools`、`tool_choice`、`parallel_tool_calls`、`reasoning`、`service_tier`、`text`、`include`、`prompt_cache_key`),已移除顶层 `instructions` 字段。[E: packages/ai/src/api/openai-codex-responses.ts:84] [E: packages/ai/src/api/openai-codex-responses.ts:88] [E: packages/ai/src/api/openai-codex-responses.ts:90] [E: packages/ai/src/api/openai-codex-responses.ts:99]

`buildRequestBody` 调用 `prepareResponsesPrompt(..., { configurationUpdateEffort, effortBaseline: "initial" })`:
- system prompt 保留在 leading `developer` item 中而不放到顶层 `instructions`,避免 GPT-6.2+ 把 `instructions` 拼在 `input` 后导致跨轮次缓存失效(`#12273`)。[E: packages/ai/src/api/openai-codex-responses.ts:578] [E: packages/ai/src/api/openai-codex-responses.ts:578]
- `effortBaseline: "initial"` 将首次 effort 固定在顶层 `reasoning.effort` 而非 `"medium"`,规避 Codex 后端 `medium + high update` 推理少于请求级 `high` 的缺陷(`#12361`),后续切换才发 `configuration_update`。[E: packages/ai/src/api/openai-codex-responses.ts:588] [E: packages/ai/src/api/openai-codex-responses.ts:617] [E: packages/ai/src/api/openai-responses-shared.ts:299]
- `streamSimple` 在 `clampedReasoning === "off"` 且 `model.reasoning` 为真时发送 `reasoningEffort: "none"`,使开启 `configuration_update` 的模型切往/切离 Off 时仍保留 prompt cache。[E: packages/ai/src/api/openai-codex-responses.ts:530] [E: packages/ai/src/api/openai-codex-responses.ts:545]
- `max_output_tokens` 受 `model.compat?.supportsMaxOutputTokens ?? true` 门控,下限 `MIN_OUTPUT_TOKENS = 16`。[E: packages/ai/src/api/openai-codex-responses.ts:59] [E: packages/ai/src/api/openai-codex-responses.ts:605] [E: packages/ai/src/api/openai-codex-responses.ts:605]

`buildRequestBody` 不调用 `resolveSamplingParams`,因此 `samplingParams` 与 `samplingParamsByThinkingLevel` 不会写入 Codex 请求体(与 OpenAI Responses、Azure Responses、Completions 不同)。[E: packages/ai/src/api/openai-codex-responses.ts:593] [E: packages/ai/src/api/openai-codex-responses.ts:628] [E: packages/ai/src/api/openai-responses.ts:409] [E: packages/ai/src/api/azure-openai-responses.ts:235]

## Codex Catalog 与 GPT-6.x 约束

`packages/ai/catalog/providers/openai-codex.ts` 显式列出 `gpt-6.3-astra`、`gpt-6.2-astra`、`gpt-6.2-sol`、`gpt-6.1-sol`、`gpt-6.1-terra`、`gpt-6-{astra,sol,luna}`、`gpt-5.6-{luna,sol,terra}`,均为这些模型开启 `supportsToolSearch` 与 `supportsAdditionalTools`;`gpt-6.x` 系列开启 `supportsMidConvoEffort: true`。[E: packages/ai/catalog/providers/openai-codex.ts:19] [E: packages/ai/catalog/providers/openai-codex.ts:33] [E: packages/ai/catalog/providers/openai-codex.ts:68] [E: packages/ai/catalog/providers/openai-codex.ts:75]

`catalog/families/openai.ts` 对 GPT-6 系列禁止 `"minimal"`,并对 `GPT_6_NO_NONE_EFFORT_MODEL_IDS`(`gpt-6-astra`、`gpt-6.1-sol`、`gpt-6.2-astra`、`gpt-6.2-sol`、`gpt-6.3-astra`)禁用 `off: null`。[E: packages/ai/catalog/families/openai.ts:132] [E: packages/ai/catalog/families/openai.ts:145]

## Headers 与 Transport 控制流

1. 默认身份头为 `{ originator: "pi", ...getIdentityHeaders(model, options?.identity) }`,先于 `model.headers` 与 `options.headers` 写入,使模型/调用方头可覆盖默认值;`Authorization` 与 `chatgpt-account-id` 最后强制设置。[E: packages/ai/src/api/openai-codex-responses.ts:293] [E: packages/ai/src/api/openai-codex-responses.ts:1664] [E: packages/ai/src/api/openai-codex-responses.ts:1672] [E: packages/ai/src/api/openai-codex-responses.ts:1683] [E: packages/ai/src/api/openai-codex-responses.ts:1684]
2. `transport !== "sse"` 且 session 未回退 SSE 时先调 `processWebSocketStream`;首事件前遇到可降级传输错误或连接限制时可重试或退回 SSE。`ProviderStreamEventCallbackError` 隔离了 `onProviderStreamEvent` 异常,避免误触发 WebSocket 重试/降级。[E: packages/ai/src/api/openai-codex-responses.ts:322] [E: packages/ai/src/api/openai-codex-responses.ts:368] [E: packages/ai/src/api/openai-codex-responses.ts:739] [E: packages/ai/src/api/openai-codex-responses.ts:749]
3. SSE 路径尝试 `compressRequestBodyZstd`(返回独立 `ArrayBuffer`-backed `Uint8Array<ArrayBuffer>`)并设 `content-encoding: zstd`,不可用时发 JSON 字符串。自定义 `options.fetch` 仅作用于 SSE 路径。[E: packages/ai/src/api/openai-codex-responses.ts:217] [E: packages/ai/src/api/openai-codex-responses.ts:227] [E: packages/ai/src/api/openai-codex-responses.ts:398] [E: packages/ai/src/api/openai-codex-responses.ts:419]
4. SSE 重试循环在每次 `fetch` 返回后立即调用 `options?.onResponse?.({ status, headers }, model)`——**先于** `if (response.ok)` 与重试退避,因此 4xx/5xx 与每次重试均会上报 `after_provider_response`。[E: packages/ai/src/api/openai-codex-responses.ts:433] [E: packages/ai/src/api/openai-codex-responses.ts:438] [E: packages/ai/src/api/openai-codex-responses.ts:442]
5. `parseSSE` 复用 `packages/ai/src/utils/sse.ts` 的 `SseDecoder`,经 `mapCodexEvents`(写入 `output.endTurn`,将 `response.done`/`response.completed`/`response.incomplete` 归一为 `response.completed`)再交给 `processResponsesStream`。[E: packages/ai/src/api/openai-codex-responses.ts:692] [E: packages/ai/src/api/openai-codex-responses.ts:775] [E: packages/ai/src/api/openai-codex-responses.ts:806] [E: packages/ai/src/api/openai-codex-responses.ts:831]

## WebSocket 缓存与 Reasoning Removals

WebSocket 连接按 `sessionId` 复用:`SESSION_WEBSOCKET_CACHE_TTL_MS = 5 min`(空闲过期),`SESSION_WEBSOCKET_MAX_AGE_MS = 45 min`(提前 15 分钟新建连接,避开服务端 60 分钟强关)。[E: packages/ai/src/api/openai-codex-responses.ts:884] [E: packages/ai/src/api/openai-codex-responses.ts:887]

`requestBodyWithoutInput` 在比较增量续传基线时除了 `input` 与 `previous_response_id`,还会剔除 `max_output_tokens`,避免上下文窗口钳位值随输入增长变化影响续传(`#12444`)。[E: packages/ai/src/api/openai-codex-responses.ts:1447] [E: packages/ai/src/api/openai-codex-responses.ts:1451]

通过复用 `processResponsesStream` 与 `renderResponsesTranscript`,Codex 同步继承了两项关键行为:
- 工具调用回放带 `status: "completed"`,修复 WebSocket 空闲断开重发全量历史时 GPT-6.2+ 抛 `prefix_mismatch` 丢弃 reasoning(`#12367`)。[E: packages/ai/src/api/openai-responses-shared.ts:419] [E: packages/ai/src/api/openai-responses-shared.ts:419]
- `response.input_transformations` 中非 `turn_boundary` 的 reasoning 移除(含 `prefix_mismatch`)会写入 `openai_input_transformations` diagnostic。[E: packages/ai/src/api/openai-responses-shared.ts:671] [E: packages/ai/src/api/openai-responses-shared.ts:893] [E: packages/ai/src/api/openai-responses-shared.ts:897]

流式工具调用参数状态保存在 `processResponsesStream` 内部的 `outputSlots` Map 中,content block 不带 `partialJson` scratch 字段。[E: packages/ai/src/api/openai-responses-shared.ts:528] [E: packages/ai/src/api/openai-responses-shared.ts:547]

## 跨包边界

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api === "openai-codex-responses"` 的分派边界。
- [subsys.ai.session-resources](session-resources.md) - `closeOpenAICodexWebSocketSessions` 注册与释放机制。
- [subsys.ai.openai-responses](openai-responses.md) - 共享的 `openai-responses-shared.ts` 与标准 OpenAI Responses 差异。
- [subsys.ai.prompt-caching](prompt-caching.md) - 缓存策略与 `prompt_cache_key` 截断规则。

## Sources

- packages/ai/src/api/openai-codex-responses.ts
- packages/ai/src/api/openai-responses.ts
- packages/ai/src/api/openai-responses-shared.ts
- packages/ai/src/utils/transcript.ts
- packages/ai/src/utils/identity.ts
- packages/ai/src/utils/sse.ts
- packages/ai/src/api/simple-options.ts
- packages/ai/src/types.ts
- packages/ai/src/models.ts
- packages/ai/src/api/azure-openai-responses.ts
- packages/ai/src/api/openai-completions.ts
- packages/ai/catalog/providers/openai-codex.ts
- packages/ai/catalog/families/openai.ts

## 相关

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - provider `api` map 派发到 Codex wire 模块的路径。
- [subsys.ai.session-resources](session-resources.md) - session 清理注册表与 WebSocket 连接回收。
- [subsys.ai.openai-responses](openai-responses.md) - 共享 Responses 转换与流解析层。
- [subsys.ai.prompt-caching](prompt-caching.md) - 跨协议缓存策略视图。
