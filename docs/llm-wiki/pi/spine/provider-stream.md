---
id: spine.provider-stream
title: provider 流式调用(统一→wire→归一)
kind: flow
tier: T0
pkg: ai
source:
  - packages/ai/src/models.ts
  - packages/ai/src/types.ts
  - packages/ai/src/utils/transcript.ts
  - packages/ai/src/providers/all.ts
  - packages/ai/src/providers/openai.ts
  - packages/ai/src/providers/anthropic.ts
  - packages/ai/src/providers/github-copilot.ts
  - packages/ai/src/providers/opencode.ts
  - packages/ai/src/providers/opencode-go.ts
  - packages/ai/src/providers/opencode-headers.ts
  - packages/ai/src/api/lazy.ts
  - packages/ai/src/api/openai-responses.lazy.ts
  - packages/ai/src/api/anthropic-messages.lazy.ts
  - packages/ai/src/api/openai-completions.lazy.ts
  - packages/ai/src/api/google-interactions.lazy.ts
  - packages/ai/src/api/google-interactions.ts
  - packages/ai/src/api/openai-responses.ts
  - packages/ai/src/api/openai-responses-shared.ts
  - packages/ai/src/api/openai-completions.ts
  - packages/ai/src/api/anthropic-messages.ts
  - packages/ai/src/api/openai-codex-responses.ts
  - packages/ai/src/utils/event-stream.ts
  - packages/ai/src/api/transform-messages.ts
  - packages/ai/src/api/simple-options.ts
  - packages/ai/src/utils/provider-retry.ts
  - packages/coding-agent/src/core/model-runtime.ts
  - packages/coding-agent/src/core/sdk.ts
symbols:
  - Models.stream
  - streamSimple
  - ProviderStreams
  - TranscriptContext
  - TranscriptToolSupport
  - normalizeContext
  - resolveTranscriptTools
  - getCurrentTools
  - onProviderStreamEvent
  - AssistantMessageEventStream
  - transformMessages
  - ModelRuntime.streamSimple
  - ModelRuntime.dispose
  - googleAiUltraProvider
related:
  - spine.agent-loop
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.google-interactions
  - subsys.ai.event-stream
  - ref.ai.core-types
  - subsys.ai.provider-retry
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `spine.provider-stream` 描述 `pi-ai` 中一次 LLM provider streaming call 如何从统一 `Models.stream` / `streamSimple` 入口（`Context`）经 `normalizeContext()` 折成 `TranscriptContext`，经过 provider/API dispatch（**43** 个 `builtinProviders()` + 单独导出的 `googleAiUltraProvider(client)`、**11** 个 `KnownApi` 含 `google-interactions`）与 lazy loading，转成 wire payload，再归一为 `AssistantMessageEventStream`。产品侧 `ModelRuntime.streamSimple()`（含虚拟模型路由与 `dispose()` 生命周期）也经 `normalizeContext()` 与 `lazyStream()`，但直接走自身 `prepareRequest()`（不经过 `ModelsImpl.streamSimple` / `applyAuth`，不合并 `ClientIdentity`，`lazyStream` observer 传 `undefined` 而非 `observeModelRequest`），再直接调用 `prepared.provider.streamSimple`。

```mermaid
flowchart TD
  Caller["caller with Model + Context + options"] --> Models["Models.stream / Models.streamSimple"]
  Models --> Norm["normalizeContext → TranscriptContext"]
  Norm --> LazyOuter["lazyStream outer AssistantMessageEventStream (+ observer, signal)"]
  LazyOuter --> ProviderLookup["requireChatProvider"]
  ProviderLookup --> Auth["applyAuth: baseUrl, apiKey, headers, env, ClientIdentity"]
  Auth --> Provider["Provider.stream / Provider.streamSimple(TranscriptContext)"]
  Product["coding-agent streamFn"] --> MR["ModelRuntime.streamSimple"]
  MR --> MRNorm["normalizeContext -> lazyStream(observer=undefined)"]
  MRNorm --> MRPrep["prepareRequest (no applyAuth / ClientIdentity)"]
  MRPrep --> Provider
  Provider --> Dispatch["createProvider dispatch via single ProviderStreams or by model.api"]
  Dispatch --> LazyApi["lazyApi dynamic import of api/name.ts"]
  LazyApi --> Wire["wire module stream / streamSimple (11 KnownApi)"]
  Wire --> Tools["getCurrentSystemPrompt / getCurrentTools / resolveTranscriptTools"]
  Tools --> Transform["build params + transformMessages"]
  Transform --> Retry["retryProviderRequest (throw w/ status -> onErrorResponse if !aborted -> retry?)"]
  Retry --> Observe["onProviderStreamEvent before normalize"]
  Observe --> Normalize["provider wire events -> AssistantMessageEvent"]
  Normalize --> Result["done/error final AssistantMessage (+ responseModel, cost.totalFromProvider)"]
```

## 能回答的问题

- `Models.stream` / `streamSimple` 在哪一层做 auth、合并 `ClientIdentity`、把 `Context` 收成 `TranscriptContext`？
- `pi-ai` 当前内置多少 provider（43 + `googleAiUltraProvider`）与 wire API（11 chat + 3 image + 5 classifier）？
- `resolveTranscriptTools(messages, support: TranscriptToolSupport)` 的 `"none" | "additions" | "changes"` 三档如何切分工具声明？
- `onResponse`（coding-agent 的 `after_provider_response`）与 `onProviderStreamEvent` 分别在何时触发，4xx/5xx 与重试是否也回调？
- `lazyStream` / `lazyApi` 如何同步返回 stream，并在 setup 失败或提前 abort 时编码为 `"error"` / `"aborted"`？
- `ModelRuntime.streamSimple()` 与 `Models.streamSimple()` 差在哪些产品能力？

## 端到端步骤

1. `ModelsImpl.stream(model, context, options?)` 先 `normalizeContext(context)`，再调用 `lazyStream(model, setup, observeModelRequest(...), options?.signal)` 同步返回 outer `AssistantMessageEventStream`；`complete()` 只是 `this.stream(...).result()`。[E: packages/ai/src/models.ts:972] [E: packages/ai/src/models.ts:973] [E: packages/ai/src/models.ts:993] [E: packages/ai/src/api/lazy.ts:65] [E: packages/ai/src/utils/transcript.ts:30]
2. `normalizeContext` 把 `Context.systemPrompt` / `Context.tools` 折成 leading system message（`toolsAdded`），产出带 brand 的 `TranscriptContext`；provider 与 wire module 只读 `messages`。[E: packages/ai/src/utils/transcript.ts:20] [E: packages/ai/src/utils/transcript.ts:30] [E: packages/ai/src/utils/transcript.ts:33] [E: packages/ai/src/types.ts:825] [E: packages/ai/src/types.ts:839]
3. setup 回调先 `requireChatProvider(model)`，再 `applyAuth(model, options)`，最后调 `provider.stream(...)`；`streamSimple` 走同样路径调用 `provider.streamSimple(...)`。[E: packages/ai/src/models.ts:976] [E: packages/ai/src/models.ts:977] [E: packages/ai/src/models.ts:981] [E: packages/ai/src/models.ts:996] [E: packages/ai/src/models.ts:997] [E: packages/ai/src/models.ts:1002] [E: packages/ai/src/models.ts:1003]
4. 产品侧 `pi-coding-agent` 把 loop `streamFn` 接到 `ModelRuntime.streamSimple()`：虚拟模型先 `resolveModel()` 并按目标模型输出上限裁剪 `maxTokens` 后递归调用（跨 provider 时丢弃原凭据）；普通 chat 模型直接走自身 `prepareRequest`（合并 OpenCode session header、auth headers 与 `transformHeaders`，不经 `ModelsImpl.streamSimple` / `applyAuth`，不合并 `ClientIdentity`，且传给 `lazyStream` 的 observer 为 `undefined` 而非 `observeModelRequest`）后调用 `prepared.provider.streamSimple`。[E: packages/coding-agent/src/core/sdk.ts:405] [E: packages/coding-agent/src/core/sdk.ts:415] [E: packages/coding-agent/src/core/model-runtime.ts:783] [E: packages/coding-agent/src/core/model-runtime.ts:784] [E: packages/coding-agent/src/core/model-runtime.ts:791] [E: packages/coding-agent/src/core/model-runtime.ts:804] [E: packages/coding-agent/src/core/model-runtime.ts:810] [E: packages/coding-agent/src/core/model-runtime.ts:814] [E: packages/coding-agent/src/core/model-runtime.ts:815] [E: packages/coding-agent/src/core/model-runtime.ts:817] [E: packages/coding-agent/src/core/model-runtime.ts:728] [E: packages/ai/src/models.ts:954] [E: packages/ai/src/models.ts:1005]
5. `applyAuth` 取回 provider/model auth，把 `auth.baseUrl` 写入 `requestModel`，合并 `getOpenCodeSessionHeaders`、`auth.headers`、`options.headers`、可选 `transformHeaders`、`env` 与 `mergeClientIdentity(this.identity, options?.identity)`。[E: packages/ai/src/models.ts:922] [E: packages/ai/src/models.ts:933] [E: packages/ai/src/models.ts:944] [E: packages/ai/src/models.ts:950] [E: packages/ai/src/models.ts:954]
6. `createProvider` 接收单一 `ProviderStreams` 或按 `model.api` 分派的 `api` map，并支持 `images` / `classifiers` map；找不到匹配的 chat API 时 `dispatch` 返回 `lazyStream`，在 setup 内抛 `ModelsError("stream", ...)` 变成 stream error。[E: packages/ai/src/models.ts:1135] [E: packages/ai/src/models.ts:1137] [E: packages/ai/src/models.ts:1148] [E: packages/ai/src/models.ts:1197] [E: packages/ai/src/models.ts:1204] [E: packages/ai/src/models.ts:1255] [E: packages/ai/src/models.ts:1257]
7. Wire API 共 **19** 个已知值：`KnownApi` **11** 个（含新增 `google-interactions`），`KnownImageApi` **3** 个（`openrouter-chat-images`、`openrouter-images`、`pi-image`），`KnownClassifierApi` **5** 个（`typesafe-system-one`、`cloudflare-workers-ai-system-one`、`llama-cpp-classify`、`openai-decisions`、`pi-decision`）。[E: packages/ai/src/types.ts:67] [E: packages/ai/src/types.ts:77] [E: packages/ai/src/types.ts:82] [E: packages/ai/src/types.ts:86] `models.json` 也支持 `"type": "classifier" | "image"` 及 `imageModelOverrides` / `classifierModelOverrides`。[E: packages/coding-agent/CHANGELOG.md:17]
8. `builtinProviders()` 构造 **43** 个 factory，`providers/all.ts:49` 同时再导出 `googleAiUltraProvider` 与 `radiusProvider`（`radiusProvider()` 已在 `builtinProviders()` 内；仅 `googleAiUltraProvider(client)` 使用调用方 Google client，走 `google-interactions`，不进 `builtinProviders()`）；静态 `*.models.ts` 分片共 **44** 个。[E: packages/ai/src/providers/all.ts:16] [E: packages/ai/src/providers/all.ts:49] [E: packages/ai/src/providers/all.ts:135] [E: packages/ai/src/providers/all.ts:169] [E: packages/ai/src/providers/all.ts:184] [E: packages/ai/src/providers/all.ts:187] 代表性接线：OpenAI → `openAIResponsesApi()`；Anthropic → `anthropicProvider(settings?)` / `anthropicMessagesApi(settings?)`；GitHub Copilot → 3 条 chat API map；OpenCode Zen 与 OpenCode Go **均为 4 条 chat API**（均含 `google-generative-ai` 并经 `withOpenCodeSessionHeader` 写入 `x-opencode-session`）加 `classifiers: { "typesafe-system-one": typesafeSystemOneApi() }`。[E: packages/ai/src/providers/openai.ts:9] [E: packages/ai/src/providers/openai.ts:30] [E: packages/ai/src/providers/anthropic.ts:76] [E: packages/ai/src/providers/anthropic.ts:90] [E: packages/ai/src/providers/github-copilot.ts:42] [E: packages/ai/src/providers/github-copilot.ts:66] [E: packages/ai/src/providers/github-copilot.ts:67] [E: packages/ai/src/providers/github-copilot.ts:68] [E: packages/ai/src/providers/opencode-headers.ts:11] [E: packages/ai/src/providers/opencode-headers.ts:19] [E: packages/ai/src/providers/opencode.ts:20] [E: packages/ai/src/providers/opencode.ts:21] [E: packages/ai/src/providers/opencode.ts:26] [E: packages/ai/src/providers/opencode-go.ts:20] [E: packages/ai/src/providers/opencode-go.ts:21] [E: packages/ai/src/providers/opencode-go.ts:26]
9. `lazyApi(load, capabilities?)` 把动态 `import("./<api>.ts")` 包成 `ProviderStreams`（含可选 `fetchDeferred` / `cancelDeferred`）；`anthropicMessagesApi(settings?)` 支持注入 `AnthropicMessagesSettings`；`googleInteractionsApi()` 懒加载 `./google-interactions.ts`（详见 [subsys.ai.google-interactions](../subsystems/ai/google-interactions.md)）。[E: packages/ai/src/api/lazy.ts:105] [E: packages/ai/src/api/lazy.ts:118] [E: packages/ai/src/api/lazy.ts:131] [E: packages/ai/src/api/openai-responses.lazy.ts:4] [E: packages/ai/src/api/openai-completions.lazy.ts:4] [E: packages/ai/src/api/anthropic-messages.lazy.ts:6] [E: packages/ai/src/api/anthropic-messages.lazy.ts:10] [E: packages/ai/src/api/google-interactions.lazy.ts:4] `lazyStream` 接收可选 `observer?: LazyStreamObserver` 与 `signal?: AbortSignal`，当 setup 失败且 `signal?.aborted` 时终止为 `reason: "aborted"`。[E: packages/ai/src/api/lazy.ts:37] [E: packages/ai/src/api/lazy.ts:65] [E: packages/ai/src/api/lazy.ts:84] [E: packages/ai/src/api/lazy.ts:86]
10. wire module 通过 `getCurrentSystemPrompt` / `getCurrentTools` / `resolveTranscriptTools(messages, support)` 读取 prompt 与工具。`TranscriptToolSupport` 分为三档：`"none"`（全部放顶层 `requestTools`）、`"additions"`（把最后一次删除/重定义前的 system messages 折叠进顶层，后续追加留在消息内）、`"changes"`（顶层留空，全部就地声明）；返回 `{ requestTools, foldedSystemMessages }`。[E: packages/ai/src/utils/transcript.ts:58] [E: packages/ai/src/utils/transcript.ts:99] [E: packages/ai/src/utils/transcript.ts:230] [E: packages/ai/src/utils/transcript.ts:252] [E: packages/ai/src/utils/transcript.ts:255] [E: packages/ai/src/utils/transcript.ts:262]
11. `streamSimple` 把统一 `reasoning` 收窄为 provider 专属参数（OpenAI Responses/Completions clamp 后传 `reasoningEffort`，Anthropic 无 reasoning 时传 `thinkingEnabled: false`）。[E: packages/ai/src/api/openai-responses.ts:282] [E: packages/ai/src/api/openai-responses.ts:283] [E: packages/ai/src/api/openai-completions.ts:663] [E: packages/ai/src/api/openai-completions.ts:664] [E: packages/ai/src/api/anthropic-messages.ts:1151]
12. `simple-options.ts` 透传 `onResponse`、`onProviderStreamEvent`、`maxRetries`、`maxRetryDelayMs`。[E: packages/ai/src/api/simple-options.ts:71] [E: packages/ai/src/api/simple-options.ts:72] [E: packages/ai/src/api/simple-options.ts:75] [E: packages/ai/src/api/simple-options.ts:76] `retryProviderRequest` 默认 `maxRetries = 0`，在每次失败尝试抛出带数字 HTTP `status` 的 provider 错误**之后**、进入重试判定**之前**调用 `onErrorResponse`（若 `options.signal?.aborted` 则跳过并直接抛 abort 错误），转发到 `options?.onResponse`（即 coding-agent 的 `after_provider_response` hook），所以非 aborted 的 4xx/5xx 与重试均会被观察到。[E: packages/ai/src/utils/provider-retry.ts:16] [E: packages/ai/src/utils/provider-retry.ts:115] [E: packages/ai/src/utils/provider-retry.ts:119] [E: packages/ai/src/utils/provider-retry.ts:127] [E: packages/ai/src/utils/provider-retry.ts:128] [E: packages/ai/src/utils/provider-retry.ts:129] [E: packages/ai/src/utils/provider-retry.ts:130] [E: packages/ai/src/utils/provider-retry.ts:137] [E: packages/ai/src/types.ts:235] [E: packages/ai/src/api/anthropic-messages.ts:792] [E: packages/ai/src/api/anthropic-messages.ts:848] [E: packages/ai/src/api/openai-completions.ts:302] [E: packages/ai/src/api/openai-completions.ts:305]

## `onProviderStreamEvent`

`StreamOptions.onProviderStreamEvent` 在 adapter 把解析后的 provider 事件归一为 `AssistantMessageEvent` **之前**触发，数据由 adapter 持有且只读。[E: packages/ai/src/types.ts:241] 代表性调用点：Anthropic 在 `iterateAnthropicEvents` 循环内；OpenAI Completions 在 `for await (const chunk of openaiStream)` 内；OpenAI Responses shared processor 在 `for await (const event of openaiStream)` 内；Codex 在 `mapCodexEvents` yield 前。[E: packages/ai/src/api/anthropic-messages.ts:859] [E: packages/ai/src/api/openai-completions.ts:463] [E: packages/ai/src/api/openai-responses-shared.ts:715] [E: packages/ai/src/api/openai-codex-responses.ts:783]

## 统一消息到 wire payload

`transformMessages(messages, model, normalizeToolCallId?)` 把不支持的图片降级为文本占位、处理历史 thinking block（异源模型切换时丢弃不可复用的 thinking block）、重写 `toolCall.id` 与对应 `toolResult.toolCallId` 映射。[E: packages/ai/src/api/transform-messages.ts:63] [E: packages/ai/src/api/transform-messages.ts:91] [E: packages/ai/src/api/transform-messages.ts:97] [E: packages/ai/src/api/transform-messages.ts:128] OpenAI Responses、OpenAI Completions 与 Anthropic 在构建 wire payload 前均调用该函数。[E: packages/ai/src/api/openai-responses-shared.ts:253] [E: packages/ai/src/api/openai-completions.ts:1146] [E: packages/ai/src/api/anthropic-messages.ts:1369]

## wire 到归一化事件

`AssistantMessageEventStream` 把 `done.message` 或 `error.error` 解析为 `.result()`；最终 `AssistantMessage` 可带 `responseModel`（provider 实际回报的模型名），`Usage.cost` 可带 `totalFromProvider`（标识账单金额是否由 provider 直接回报）。[E: packages/ai/src/utils/event-stream.ts:97] [E: packages/ai/src/utils/event-stream.ts:103] [E: packages/ai/src/utils/event-stream.ts:105] [E: packages/ai/src/utils/event-stream.ts:108] [E: packages/ai/src/types.ts:517] [E: packages/ai/src/types.ts:623]

`AssistantMessageEvent` 定义 start/text/thinking/toolcall/done/error 事件集合，`StreamFunction` 以 `TranscriptContext` 为输入并返回 `AssistantMessageEventStream`。[E: packages/ai/src/types.ts:338] [E: packages/ai/src/types.ts:339] [E: packages/ai/src/types.ts:424] [E: packages/ai/src/types.ts:426] [E: packages/ai/src/types.ts:860] OpenAI Responses 与 Anthropic Messages 均先 push `start` 再按各自事件流映射 delta 与结束事件。[E: packages/ai/src/api/openai-responses.ts:150] [E: packages/ai/src/api/openai-responses.ts:226] [E: packages/ai/src/api/openai-responses.ts:228] [E: packages/ai/src/api/openai-responses-shared.ts:545] [E: packages/ai/src/api/anthropic-messages.ts:710] [E: packages/ai/src/api/anthropic-messages.ts:718] [E: packages/ai/src/api/anthropic-messages.ts:884]

## 关键决策点

- `Models.stream` / `streamSimple` 是统一入口、auth / `ClientIdentity` 边界与 `Context` → `TranscriptContext` 归一边界。[E: packages/ai/src/models.ts:972] [E: packages/ai/src/models.ts:996] [E: packages/ai/src/types.ts:839]
- 产品 `ModelRuntime.streamSimple` 不走 `ModelsImpl.streamSimple` / `applyAuth`，而是自行实现虚拟模型路由与 `prepareRequest`（不合并 `ClientIdentity`，`lazyStream` observer 为 `undefined`），会话替换时由 `ModelRuntime.dispose()` 终止刷新并等待凭据写入完成。[E: packages/coding-agent/src/core/model-runtime.ts:676] [E: packages/coding-agent/src/core/model-runtime.ts:783] [E: packages/coding-agent/src/core/model-runtime.ts:817] [E: packages/coding-agent/src/core/sdk.ts:415]
- `resolveTranscriptTools` 的三档 `TranscriptToolSupport` 避免工具删除或重定义后反复失效整段前缀缓存。[E: packages/ai/src/utils/transcript.ts:230] [E: packages/ai/src/utils/transcript.ts:252]
- `onResponse` 借助 `retryProviderRequest` 的 `onErrorResponse` 覆盖 4xx/5xx 与每次重试尝试。[E: packages/ai/src/utils/provider-retry.ts:16] [E: packages/ai/src/types.ts:235]

## 指向 T1/T2 深挖

- `subsys.ai.wire-protocol-dispatch`：展开所有 `api/<name>.lazy.ts` 与 provider `api` map。
- `subsys.ai.google-interactions`：Google AI Ultra 所用的 stateless `google-interactions` SSE adapter。
- `subsys.ai.event-stream`：`EventStream` queue/waiter/result 语义。
- `ref.ai.core-types`：`Model`、`Context`、`TranscriptContext`、`Message`、`AssistantMessageEvent` 字段参考。
- `subsys.ai.provider-retry`：request-level retry 与 assistant-call retry 的触发与 backoff。
- `spine.agent-loop`：上游 `pi-agent-core` 如何消费 `AssistantMessageEventStream`。

## Sources

- packages/ai/src/models.ts
- packages/ai/src/types.ts
- packages/ai/src/utils/transcript.ts
- packages/ai/src/providers/all.ts
- packages/ai/src/providers/openai.ts
- packages/ai/src/providers/anthropic.ts
- packages/ai/src/providers/github-copilot.ts
- packages/ai/src/providers/opencode.ts
- packages/ai/src/providers/opencode-go.ts
- packages/ai/src/providers/opencode-headers.ts
- packages/ai/src/api/lazy.ts
- packages/ai/src/api/openai-responses.lazy.ts
- packages/ai/src/api/anthropic-messages.lazy.ts
- packages/ai/src/api/openai-completions.lazy.ts
- packages/ai/src/api/google-interactions.lazy.ts
- packages/ai/src/api/google-interactions.ts
- packages/ai/src/api/openai-responses.ts
- packages/ai/src/api/openai-responses-shared.ts
- packages/ai/src/api/openai-completions.ts
- packages/ai/src/api/anthropic-messages.ts
- packages/ai/src/api/openai-codex-responses.ts
- packages/ai/src/utils/event-stream.ts
- packages/ai/src/api/transform-messages.ts
- packages/ai/src/api/simple-options.ts
- packages/ai/src/utils/provider-retry.ts
- packages/coding-agent/src/core/model-runtime.ts
- packages/coding-agent/src/core/sdk.ts

## 相关

- [spine.agent-loop](../spine/agent-loop.md) - `pi-agent-core` 如何消费 normalized assistant stream 并推进 agent loop。
- [subsys.ai.wire-protocol-dispatch](../subsystems/ai/wire-protocol-dispatch.md) - `model.api` 到 `api/<name>.ts` implementation 的完整派发表。
- [subsys.ai.google-interactions](../subsystems/ai/google-interactions.md) - Google Interactions API adapter。
- [subsys.ai.event-stream](../subsystems/ai/event-stream.md) - `EventStream` / `AssistantMessageEventStream` 的数据结构和消费语义。
- [ref.ai.core-types](../reference/core-types.md) - `Model`、`Context`、`TranscriptContext`、`Message`、`AssistantMessageEvent` 等核心类型清单。
- [subsys.ai.provider-retry](../subsystems/ai/provider-retry.md) - provider request 与 assistant message 两层 retry 的触发、预算和 backoff。
