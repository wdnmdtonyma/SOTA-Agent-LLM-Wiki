---
id: ref.ai.wire-protocol-catalog
title: wire 协议与客户端目录(11 chat + 3 image + 5 classifier)
kind: catalog
tier: T3
pkg: ai
source:
  - packages/ai/src/api/lazy.ts
  - packages/ai/src/api/pi-messages.lazy.ts
  - packages/ai/src/api/pi-messages.ts
  - packages/ai/src/api/google-interactions.lazy.ts
  - packages/ai/src/api/google-interactions.ts
  - packages/ai/src/api/openrouter-chat-images.lazy.ts
  - packages/ai/src/api/openrouter-chat-images.ts
  - packages/ai/src/api/openrouter-images.lazy.ts
  - packages/ai/src/api/openrouter-images.ts
  - packages/ai/src/api/pi-image.lazy.ts
  - packages/ai/src/api/pi-image.ts
  - packages/ai/src/api/typesafe-system-one.lazy.ts
  - packages/ai/src/api/cloudflare-workers-ai-system-one.lazy.ts
  - packages/ai/src/api/llama-cpp-classify.lazy.ts
  - packages/ai/src/api/openai-decisions.lazy.ts
  - packages/ai/src/api/openai-decisions.ts
  - packages/ai/src/api/pi-decision.lazy.ts
  - packages/ai/src/api/pi-decision.ts
  - packages/ai/src/api/json-request.ts
  - packages/ai/src/api/llama-cpp-classify.ts
  - packages/ai/src/types.ts
  - packages/ai/test/fetch-option.test.ts
symbols:
  - KnownApi
  - KnownImageApi
  - KnownClassifierApi
  - ProviderStreams
  - ProviderImages
  - ProviderClassifier
related:
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.google-interactions
  - subsys.ai.classifiers
  - subsys.ai.image-generation
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `ref.ai.wire-protocol-catalog` 逐实例列出 `pi-ai` 全部 **19** 个内置 wire API：chat/text streaming（`KnownApi`，**11** 个）、图像生成（`KnownImageApi`，**3** 个）和结构化分类/决策（`KnownClassifierApi`，**5** 个）。

## 能回答的问题

- `KnownApi`、`KnownImageApi`、`KnownClassifierApi` 当前分别包含哪些 key（合计 19）?
- 每个 key 对应哪个 `packages/ai/src/api/<name>.lazy.ts` wrapper 和 contract?
- `openrouter-chat-images`、`openrouter-images`、`pi-image` 三者endpoint有何区别?
- `google-interactions`、`openai-decisions`、`pi-decision` 分别对应哪条 wire 协议?
- `ProviderRequestOptions.fetch` 在各 wire adapter 上的支持情况如何?

## 统一覆盖口径

`KnownApi` 定义 **11** 个 chat/text API key（新增 `"google-interactions"`），`Api = KnownApi | (string & {})` 允许自定义字符串扩展 [E: packages/ai/src/types.ts:67] [E: packages/ai/src/types.ts:77] [E: packages/ai/src/types.ts:80]。chat/text wire module 统一实现 `ProviderStreams`（`stream`、`streamSimple` 以及可选 `fetchDeferred` / `cancelDeferred`）[E: packages/ai/src/types.ts:337] [E: packages/ai/src/types.ts:338] [E: packages/ai/src/types.ts:344] [E: packages/ai/src/types.ts:349]。

`lazyApi(load, capabilities?)` 把动态导入的 `ProviderStreams` module 包成同形 value：`stream` 与 `streamSimple` 经 `lazyStream` 延迟调用 `(await load()).stream(...)` 与 `(await load()).streamSimple(...)` [E: packages/ai/src/api/lazy.ts:105] [E: packages/ai/src/api/lazy.ts:107] [E: packages/ai/src/api/lazy.ts:109] [E: packages/ai/src/api/lazy.ts:112]。

`KnownImageApi` 包含 **3** 个 key：原 chat completions 实现改名为 `"openrouter-chat-images"`，新的 `"openrouter-images"` 对应 `POST /api/v1/images`，另新增 Pi 原生协议 `"pi-image"`（`POST <baseUrl>/image`）[E: packages/ai/src/types.ts:82] [E: packages/ai/src/api/openrouter-chat-images.ts:37] [E: packages/ai/src/api/openrouter-images.ts:28] [E: packages/ai/src/api/pi-image.ts:86]。三者均实现 `ProviderImages.generateImages(...)`，不计入 11 个 chat API [E: packages/ai/src/types.ts:358] [E: packages/ai/src/types.ts:359]。

`KnownClassifierApi` 包含 **5** 个 key：`"typesafe-system-one"`、`"cloudflare-workers-ai-system-one"`、`"llama-cpp-classify"`、`"openai-decisions"`、`"pi-decision"` [E: packages/ai/src/types.ts:86] [E: packages/ai/src/types.ts:87] [E: packages/ai/src/types.ts:88] [E: packages/ai/src/types.ts:89] [E: packages/ai/src/types.ts:90] [E: packages/ai/src/types.ts:91]。五者均实现 `ProviderClassifier.classify(...)`，不计入 11 个 chat API [E: packages/ai/src/types.ts:367] [E: packages/ai/src/types.ts:368]。

`ProviderRequestOptions.fetch` 现由 Anthropic、OpenAI Completions / Responses / Azure Responses、Mistral、Codex Responses SSE、`pi-messages`、Google Generative AI、Google Vertex、`google-interactions`、`openrouter-chat-images` / `openrouter-images`、`pi-image`（经 `postJsonRequest`），以及全部 5 个 classifier API（`typesafe-system-one` / `cloudflare-workers-ai-system-one` / `openai-decisions` / `pi-decision` 经 `postClassifierRequest` → `postJsonRequest`，`llama-cpp-classify` 直接实现）透传（均使用 `options.fetch ?? globalThis.fetch`）；Amazon Bedrock 会显式报错拒绝 custom `fetch`（AWS SDK 无 fetch hook）[E: packages/ai/src/types.ts:177] [E: packages/ai/test/fetch-option.test.ts:65] [E: packages/ai/test/fetch-option.test.ts:75] [E: packages/ai/test/fetch-option.test.ts:105] [E: packages/ai/test/fetch-option.test.ts:127] [E: packages/ai/src/api/google-interactions.ts:136] [E: packages/ai/src/api/json-request.ts:57] [E: packages/ai/src/api/llama-cpp-classify.ts:235] [E: packages/ai/test/fetch-option.test.ts:170] [E: packages/ai/test/fetch-option.test.ts:209] [E: packages/ai/test/fetch-option.test.ts:216]。

## Chat wire protocol keys (`KnownApi`, 11)

| api key | lazy module | stream/simple support | 对应节点 | 源码证据 |
|---|---|---|---|---|
| `openai-completions` | `packages/ai/src/api/openai-completions.lazy.ts` -> `openAICompletionsApi()` -> `import("./openai-completions.ts")` | `stream` + `streamSimple` via `ProviderStreams` / `lazyApi` | [subsys.ai.openai-completions](../subsystems/ai/openai-completions.md) | [E: packages/ai/src/types.ts:68] [E: packages/ai/src/api/openai-completions.lazy.ts:4] [E: packages/ai/src/api/lazy.ts:107] |
| `mistral-conversations` | `packages/ai/src/api/mistral-conversations.lazy.ts` -> `mistralConversationsApi()` -> `import("./mistral-conversations.ts")` | `stream` + `streamSimple` via `ProviderStreams` / `lazyApi` | [subsys.ai.mistral-conversations](../subsystems/ai/mistral-conversations.md) | [E: packages/ai/src/types.ts:69] [E: packages/ai/src/api/mistral-conversations.lazy.ts:4] [E: packages/ai/src/api/lazy.ts:107] |
| `openai-responses` | `packages/ai/src/api/openai-responses.lazy.ts` -> `openAIResponsesApi()` -> `import("./openai-responses.ts")` | `stream` + `streamSimple` via `ProviderStreams` / `lazyApi` | [subsys.ai.openai-responses](../subsystems/ai/openai-responses.md) | [E: packages/ai/src/types.ts:70] [E: packages/ai/src/api/openai-responses.lazy.ts:4] [E: packages/ai/src/api/lazy.ts:107] |
| `azure-openai-responses` | `packages/ai/src/api/azure-openai-responses.lazy.ts` -> `azureOpenAIResponsesApi()` -> `import("./azure-openai-responses.ts")` | `stream` + `streamSimple` via `ProviderStreams` / `lazyApi` | [subsys.ai.azure-openai-responses](../subsystems/ai/azure-openai-responses.md) | [E: packages/ai/src/types.ts:71] [E: packages/ai/src/api/azure-openai-responses.lazy.ts:4] [E: packages/ai/src/api/lazy.ts:107] |
| `openai-codex-responses` | `packages/ai/src/api/openai-codex-responses.lazy.ts` -> `openAICodexResponsesApi()` -> `import("./openai-codex-responses.ts")` | `stream` + `streamSimple` via `ProviderStreams` / `lazyApi` | [subsys.ai.openai-codex-responses](../subsystems/ai/openai-codex-responses.md) | [E: packages/ai/src/types.ts:72] [E: packages/ai/src/api/openai-codex-responses.lazy.ts:4] [E: packages/ai/src/api/lazy.ts:107] |
| `anthropic-messages` | `packages/ai/src/api/anthropic-messages.lazy.ts` -> `anthropicMessagesApi(settings?)` -> `import("./anthropic-messages.ts")` | `stream` + `streamSimple` via `ProviderStreams` / `lazyApi`；支持可选 `AnthropicMessagesSettings` | [subsys.ai.anthropic-messages](../subsystems/ai/anthropic-messages.md) | [E: packages/ai/src/types.ts:73] [E: packages/ai/src/api/anthropic-messages.lazy.ts:6] [E: packages/ai/src/api/anthropic-messages.lazy.ts:10] |
| `bedrock-converse-stream` | `packages/ai/src/api/bedrock-converse-stream.lazy.ts` -> `bedrockConverseStreamApi()` -> `importNodeOnlyApi` 或 loader override | `stream` + `streamSimple` via `ProviderStreams` / `lazyApi`；Node-only AWS SDK 隔离加载 | [subsys.ai.bedrock-converse](../subsystems/ai/bedrock-converse.md) | [E: packages/ai/src/types.ts:74] [E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:12] [E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:24] [E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:34] [E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:38] |
| `google-generative-ai` | `packages/ai/src/api/google-generative-ai.lazy.ts` -> `googleGenerativeAIApi()` -> `import("./google-generative-ai.ts")` | `stream` + `streamSimple` via `ProviderStreams` / `lazyApi` | [subsys.ai.google-generative-ai](../subsystems/ai/google-generative-ai.md) | [E: packages/ai/src/types.ts:75] [E: packages/ai/src/api/google-generative-ai.lazy.ts:4] [E: packages/ai/src/api/lazy.ts:107] |
| `google-vertex` | `packages/ai/src/api/google-vertex.lazy.ts` -> `googleVertexApi()` -> `import("./google-vertex.ts")` | `stream` + `streamSimple` via `ProviderStreams` / `lazyApi` | [subsys.ai.google-vertex](../subsystems/ai/google-vertex.md) | [E: packages/ai/src/types.ts:76] [E: packages/ai/src/api/google-vertex.lazy.ts:4] [E: packages/ai/src/api/lazy.ts:107] |
| `google-interactions` | `packages/ai/src/api/google-interactions.lazy.ts` -> `googleInteractionsApi()` -> `import("./google-interactions.ts")` | `stream` + `streamSimple` via `ProviderStreams` / `lazyApi`；`google-ai-ultra` 使用该协议 | [subsys.ai.google-interactions](../subsystems/ai/google-interactions.md) | [E: packages/ai/src/types.ts:77] [E: packages/ai/src/api/google-interactions.lazy.ts:4] [E: packages/ai/src/api/google-interactions.ts:80] [E: packages/ai/src/api/google-interactions.ts:197] |
| `pi-messages` | `packages/ai/src/api/pi-messages.lazy.ts` -> `piMessagesApi()` -> `import("./pi-messages.ts")` | `stream` + `streamSimple`；POST Pi context/options 并消费 Pi-native SSE events | [subsys.ai.pi-messages](../subsystems/ai/pi-messages.md) | [E: packages/ai/src/types.ts:78] [E: packages/ai/src/api/pi-messages.lazy.ts:4] [E: packages/ai/src/api/pi-messages.ts:353] [E: packages/ai/src/api/pi-messages.ts:433] |

## Image API keys (`KnownImageApi`, 3)

| api key | lazy module | 协议 / 端点 | 对应节点 | 源码证据 |
|---|---|---|---|---|
| `openrouter-chat-images` | `packages/ai/src/api/openrouter-chat-images.lazy.ts` -> `openrouterChatImagesApi()` | `ProviderImages.generateImages`；原 `openrouter-images` 改名，走 `POST /chat/completions` | [subsys.ai.image-generation](../subsystems/ai/image-generation.md) | [E: packages/ai/src/types.ts:82] [E: packages/ai/src/api/openrouter-chat-images.lazy.ts:3] [E: packages/ai/src/api/openrouter-chat-images.ts:37] |
| `openrouter-images` | `packages/ai/src/api/openrouter-images.lazy.ts` -> `openrouterImagesApi()` | `ProviderImages.generateImages`；走 OpenRouter 专用 `POST /images` 端点 | [subsys.ai.image-generation](../subsystems/ai/image-generation.md) | [E: packages/ai/src/types.ts:82] [E: packages/ai/src/api/openrouter-images.lazy.ts:3] [E: packages/ai/src/api/openrouter-images.ts:28] |
| `pi-image` | `packages/ai/src/api/pi-image.lazy.ts` -> `piImageApi()` | `ProviderImages.generateImages`；Pi 原生 `POST <baseUrl>/image`（`{ model, context, options }`），Radius 使用 | [subsys.ai.image-generation](../subsystems/ai/image-generation.md) | [E: packages/ai/src/types.ts:82] [E: packages/ai/src/api/pi-image.lazy.ts:3] [E: packages/ai/src/api/pi-image.ts:70] [E: packages/ai/src/api/pi-image.ts:86] |

## Classifier API keys (`KnownClassifierApi`, 5)

| api key | lazy module | 协议 / 挂载方 | 对应节点 | 源码证据 |
|---|---|---|---|---|
| `typesafe-system-one` | `packages/ai/src/api/typesafe-system-one.lazy.ts` -> `typesafeSystemOneApi()` | `ProviderClassifier.classify`；`typesafe`、`openrouter`、`opencode`、`opencode-go`、`vercel-ai-gateway`、`baseten`、`github-copilot`、`llama.cpp` 原生决策模型 | [subsys.ai.classifiers](../subsystems/ai/classifiers.md) | [E: packages/ai/src/types.ts:87] [E: packages/ai/src/api/typesafe-system-one.lazy.ts:3] [E: packages/ai/src/api/typesafe-system-one.ts:32] |
| `cloudflare-workers-ai-system-one` | `packages/ai/src/api/cloudflare-workers-ai-system-one.lazy.ts` -> `cloudflareWorkersAISystemOneApi()` | `ProviderClassifier.classify`；`cloudflare-workers-ai` | [subsys.ai.classifiers](../subsystems/ai/classifiers.md) | [E: packages/ai/src/types.ts:88] [E: packages/ai/src/api/cloudflare-workers-ai-system-one.lazy.ts:3] [E: packages/ai/src/api/cloudflare-workers-ai-system-one.ts:55] |
| `llama-cpp-classify` | `packages/ai/src/api/llama-cpp-classify.lazy.ts` -> `llamaCppClassifyApi()` | `ProviderClassifier.classify`；由 `llama.cpp` 扩展为 chat 模型合成（读 next-token log-prob），无 generated shard | [subsys.ai.classifiers](../subsystems/ai/classifiers.md) | [E: packages/ai/src/types.ts:89] [E: packages/ai/src/api/llama-cpp-classify.lazy.ts:3] [E: packages/ai/src/api/llama-cpp-classify.ts:427] |
| `openai-decisions` | `packages/ai/src/api/openai-decisions.lazy.ts` -> `openAIDecisionsApi()` | `ProviderClassifier.classify`；`POST /v1/decisions`（`openai` API key、`github-copilot` `/v1/decisions`）；拒绝 ChatGPT OAuth token | [subsys.ai.classifiers](../subsystems/ai/classifiers.md) | [E: packages/ai/src/types.ts:90] [E: packages/ai/src/api/openai-decisions.lazy.ts:3] [E: packages/ai/src/api/openai-decisions.ts:30] [E: packages/ai/src/api/openai-decisions.ts:161] |
| `pi-decision` | `packages/ai/src/api/pi-decision.lazy.ts` -> `piDecisionApi()` | `ProviderClassifier.classify`；Pi 原生 `POST <baseUrl>/decision`（`{ model, context, options }`），Radius 使用 | [subsys.ai.classifiers](../subsystems/ai/classifiers.md) | [E: packages/ai/src/types.ts:91] [E: packages/ai/src/api/pi-decision.lazy.ts:3] [E: packages/ai/src/api/pi-decision.ts:111] [E: packages/ai/src/api/pi-decision.ts:127] |

image 与 classifier 的 lazy wrapper 都不走 `ProviderStreams` / `lazyApi()`，而是直接返回 `{ generateImages }` 或 `{ classify }` 并在调用时动态 `import()` [E: packages/ai/src/api/openrouter-images.lazy.ts:3] [E: packages/ai/src/api/pi-image.lazy.ts:3] [E: packages/ai/src/api/openai-decisions.lazy.ts:3] [E: packages/ai/src/api/pi-decision.lazy.ts:3]。

## Sources

- packages/ai/src/api/lazy.ts
- packages/ai/src/api/pi-messages.lazy.ts
- packages/ai/src/api/pi-messages.ts
- packages/ai/src/api/google-interactions.lazy.ts
- packages/ai/src/api/google-interactions.ts
- packages/ai/src/api/openrouter-chat-images.lazy.ts
- packages/ai/src/api/openrouter-chat-images.ts
- packages/ai/src/api/openrouter-images.lazy.ts
- packages/ai/src/api/openrouter-images.ts
- packages/ai/src/api/pi-image.lazy.ts
- packages/ai/src/api/pi-image.ts
- packages/ai/src/api/typesafe-system-one.lazy.ts
- packages/ai/src/api/cloudflare-workers-ai-system-one.lazy.ts
- packages/ai/src/api/llama-cpp-classify.lazy.ts
- packages/ai/src/api/openai-decisions.lazy.ts
- packages/ai/src/api/openai-decisions.ts
- packages/ai/src/api/pi-decision.lazy.ts
- packages/ai/src/api/pi-decision.ts
- packages/ai/src/api/json-request.ts
- packages/ai/src/api/llama-cpp-classify.ts
- packages/ai/src/types.ts
- packages/ai/test/fetch-option.test.ts

## 相关

- [subsys.ai.wire-protocol-dispatch](../subsystems/ai/wire-protocol-dispatch.md): 解释 `Model.api` 如何选择 `ProviderStreams`，以及缺失 implementation 时如何转成 stream error。
- [subsys.ai.google-interactions](../subsystems/ai/google-interactions.md): `google-interactions` chat wire 实现（`google-ai-ultra` 使用）。
- [subsys.ai.classifiers](../subsystems/ai/classifiers.md): 五个 `KnownClassifierApi` 的 payload 与归一化规则。
- [subsys.ai.image-generation](../subsystems/ai/image-generation.md): 三个 `KnownImageApi`（`openrouter-chat-images`、`openrouter-images`、`pi-image`）。
