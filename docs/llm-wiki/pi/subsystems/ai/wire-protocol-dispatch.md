---
id: subsys.ai.wire-protocol-dispatch
title: wire 协议调度层
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/models.ts
  - packages/ai/src/api/lazy.ts
  - packages/ai/src/types.ts
  - packages/ai/src/utils/transcript.ts
  - packages/ai/package.json
  - packages/ai/src/api/openai-responses.lazy.ts
  - packages/ai/src/api/anthropic-messages.lazy.ts
  - packages/ai/src/api/google-generative-ai.lazy.ts
  - packages/ai/src/api/google-interactions.lazy.ts
  - packages/ai/src/api/bedrock-converse-stream.lazy.ts
  - packages/ai/src/api/openrouter-chat-images.lazy.ts
  - packages/ai/src/api/openrouter-images.lazy.ts
  - packages/ai/src/api/pi-image.lazy.ts
  - packages/ai/src/api/openai-decisions.lazy.ts
  - packages/ai/src/api/pi-decision.lazy.ts
  - packages/ai/src/api/openai-responses.ts
  - packages/ai/src/api/openai-responses-shared.ts
  - packages/ai/src/api/anthropic-messages.ts
  - packages/ai/src/api/openai-completions.ts
  - packages/ai/src/api/transform-messages.ts
  - packages/ai/src/providers/github-copilot.ts
  - packages/ai/src/providers/images/register-builtins.ts
  - packages/ai/src/providers/classifiers/register-builtins.ts
symbols:
  - ProviderStreams
  - ProviderImages
  - ProviderClassifier
  - TranscriptContext
  - stream
  - streamSimple
  - normalizeContext
  - KnownApi
  - KnownImageApi
  - KnownClassifierApi
related:
  - spine.provider-stream
  - ref.ai.wire-protocol-catalog
  - subsys.ai.message-transform
  - subsys.ai.google-interactions
  - subsys.ai.image-generation
  - subsys.ai.classifiers
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.wire-protocol-dispatch` 说明 `pi-ai` 如何把统一的 `Model` + `Context` streaming 请求先 `normalizeContext()` 成 `TranscriptContext`，再按 `Model.api` 派发到 `packages/ai/src/api/<name>.ts` 的 `stream` / `streamSimple`；同时列出全部 **19** 个内置 wire API 枚举（**11** `KnownApi` + **3** `KnownImageApi` + **5** `KnownClassifierApi`）与内置默认注册的 `sideEffects` 边界。

## 能回答的问题

- `KnownApi`、`KnownImageApi` 与 `KnownClassifierApi` 当前分别有哪些成员？
- `ProviderStreams`、`ProviderImages`、`ProviderClassifier` 的 contract 各自是什么？
- `Models.stream` 和 `Models.streamSimple` 如何把 `Context` 收成 `TranscriptContext` 并经 `lazyStream` 派发？
- `createProvider` 如何在单一 API implementation 与 `model.api` map 之间选择？
- `<name>.lazy.ts` 与 `packages/ai/package.json` 的 `sideEffects` 在默认注册中承担什么角色？
- 缺失 `model.api` implementation 时，错误为什么表现为 stream error 而不是同步 throw？

## 19 个内置 Wire API 枚举

`packages/ai/src/types.ts` 定义了三组互不混用的 wire API 枚举：

- **`KnownApi`（11 个 chat/text API）**: `openai-completions`、`mistral-conversations`、`openai-responses`、`azure-openai-responses`、`openai-codex-responses`、`anthropic-messages`、`bedrock-converse-stream`、`google-generative-ai`、`google-vertex`、`google-interactions`（新增）、`pi-messages` [E: packages/ai/src/types.ts:67] [E: packages/ai/src/types.ts:77] [E: packages/ai/src/types.ts:78]。
- **`KnownImageApi`（3 个图像生成 API）**: `openrouter-chat-images`（由原 chat-completions 版更名）、`openrouter-images`（新增 `POST /api/v1/images`）、`pi-image` [E: packages/ai/src/types.ts:82]。
- **`KnownClassifierApi`（5 个结构化分类器 API）**: `typesafe-system-one`、`cloudflare-workers-ai-system-one`、`llama-cpp-classify`、`openai-decisions`、`pi-decision` [E: packages/ai/src/types.ts:86] [E: packages/ai/src/types.ts:87] [E: packages/ai/src/types.ts:90] [E: packages/ai/src/types.ts:91]。

三个开放类型 `Api`、`ImageApi`、`ClassifierApi` 分别通过 `| (string & {})` 允许自定义字符串 [E: packages/ai/src/types.ts:80] [E: packages/ai/src/types.ts:84] [E: packages/ai/src/types.ts:93]。

## 职责边界

chat 调度层的运行时 contract 是 `ProviderStreams`：必选 `stream` 与 `streamSimple`（接收 `TranscriptContext`，返回 `AssistantMessageEventStream`），可选 `fetchDeferred` / `cancelDeferred` [E: packages/ai/src/types.ts:337] [E: packages/ai/src/types.ts:338] [E: packages/ai/src/types.ts:339] [E: packages/ai/src/types.ts:344] [E: packages/ai/src/types.ts:349]。`ProviderImages` 与 `ProviderClassifier` 是平行的 Promise contract（`generateImages` / `classify`），不走 `ProviderStreams` [E: packages/ai/src/types.ts:358] [E: packages/ai/src/types.ts:359] [E: packages/ai/src/types.ts:367] [E: packages/ai/src/types.ts:368]。

内置全局 registry 路径通过 `packages/ai/package.json` 的 `sideEffects` 保留自动注册入口：`./dist/compat.js`、`./dist/images.js`、`./dist/providers/classifiers/register-builtins.js` 与 `./dist/providers/images/register-builtins.js` [E: packages/ai/package.json:8] [E: packages/ai/package.json:9] [E: packages/ai/package.json:10] [E: packages/ai/package.json:11] [E: packages/ai/package.json:12]。`registerBuiltInImagesApiProviders()` 注册全部 3 个 image API；`registerBuiltInClassifierApiProviders()` 以 `satisfies Record<KnownClassifierApi, ProviderClassifier>` 注册全部 5 个 classifier API [E: packages/ai/src/providers/images/register-builtins.ts:77] [E: packages/ai/src/providers/images/register-builtins.ts:79] [E: packages/ai/src/providers/images/register-builtins.ts:83] [E: packages/ai/src/providers/images/register-builtins.ts:86] [E: packages/ai/src/providers/classifiers/register-builtins.ts:10] [E: packages/ai/src/providers/classifiers/register-builtins.ts:16] [E: packages/ai/src/providers/classifiers/register-builtins.ts:18]。

## 关键文件

- `packages/ai/src/types.ts`: `KnownApi` / `KnownImageApi` / `KnownClassifierApi`、`ApiOptionsMap` / `ApiStreamOptions`、`ProviderStreams` / `ProviderImages` / `ProviderClassifier`、`StreamFunction`、`onProviderStreamEvent` [E: packages/ai/src/types.ts:67] [E: packages/ai/src/types.ts:82] [E: packages/ai/src/types.ts:86] [E: packages/ai/src/types.ts:307] [E: packages/ai/src/types.ts:337] [E: packages/ai/src/types.ts:241] [E: packages/ai/src/types.ts:424]。
- `packages/ai/src/models.ts`: `ModelsImpl.stream` / `streamSimple` 与 `createProvider` 单 API / by-API map dispatch [E: packages/ai/src/models.ts:967] [E: packages/ai/src/models.ts:996] [E: packages/ai/src/models.ts:1148] [E: packages/ai/src/models.ts:1195] [E: packages/ai/src/models.ts:1197]。
- `packages/ai/src/utils/transcript.ts`: `normalizeContext` / `getCurrentSystemPrompt` / `getCurrentTools` / `resolveTranscript` / `resolveTranscriptTools` [E: packages/ai/src/utils/transcript.ts:30] [E: packages/ai/src/utils/transcript.ts:58] [E: packages/ai/src/utils/transcript.ts:99] [E: packages/ai/src/utils/transcript.ts:115] [E: packages/ai/src/utils/transcript.ts:252]。
- `packages/ai/src/api/lazy.ts`: `lazyStream` 与 `lazyApi`（按 `LazyApiCapabilities` 转发 deferred 方法）[E: packages/ai/src/api/lazy.ts:65] [E: packages/ai/src/api/lazy.ts:82] [E: packages/ai/src/api/lazy.ts:100] [E: packages/ai/src/api/lazy.ts:105]。
- `packages/ai/src/api/<name>.lazy.ts`: chat 懒包装调用 `lazyApi(() => import("./<name>.ts"))`；`anthropicMessagesApi(settings?)` 支持可选配置闭包缓存；`googleInteractionsApi()` 包装 `google-interactions.ts` [E: packages/ai/src/api/openai-responses.lazy.ts:4] [E: packages/ai/src/api/anthropic-messages.lazy.ts:6] [E: packages/ai/src/api/anthropic-messages.lazy.ts:7] [E: packages/ai/src/api/google-generative-ai.lazy.ts:4] [E: packages/ai/src/api/google-interactions.lazy.ts:4]。
- `packages/ai/src/api/openrouter-chat-images.lazy.ts`、`openrouter-images.lazy.ts`、`pi-image.lazy.ts`: 返回 `ProviderImages` [E: packages/ai/src/api/openrouter-chat-images.lazy.ts:3] [E: packages/ai/src/api/openrouter-images.lazy.ts:3] [E: packages/ai/src/api/pi-image.lazy.ts:3]。
- `packages/ai/src/api/openai-decisions.lazy.ts`、`pi-decision.lazy.ts`: 返回 `ProviderClassifier` [E: packages/ai/src/api/openai-decisions.lazy.ts:3] [E: packages/ai/src/api/pi-decision.lazy.ts:3]。

## 数据模型

`TranscriptContext` 仅携带 `messages`，prompt 与 tool 变更位于 system messages；`Context` 是公开调用入口的简写 [E: packages/ai/src/types.ts:825] [E: packages/ai/src/types.ts:839]。`ApiOptionsMap` 把全部 11 个 `KnownApi` 映射到具体 options 类型（含 `"google-interactions": GoogleInteractionsOptions`），未知字符串回退到 `StreamOptions & Record<string, unknown>` [E: packages/ai/src/types.ts:307] [E: packages/ai/src/types.ts:315] [E: packages/ai/src/types.ts:325]。`onProviderStreamEvent` 位于 `StreamOptions` 上，dispatch 层原样透传不改写 [E: packages/ai/src/types.ts:241]。

`CreateProviderOptions.api` 接受单一 `ProviderStreams` 或 `Partial<Record<TApi, ProviderStreams>>`；若提供 `images` 或 `classifiers`，chat `api` 可省略，但三者至少需要一个非空实现 [E: packages/ai/src/models.ts:1133] [E: packages/ai/src/models.ts:1137] [E: packages/ai/src/models.ts:1160]。

`SimpleStreamOptions` 在 `StreamOptions` 上叠加 `toolChoice`、`reasoning`、`deferred` 与 `thinkingBudgets` [E: packages/ai/src/types.ts:403] [E: packages/ai/src/types.ts:405] [E: packages/ai/src/types.ts:406] [E: packages/ai/src/types.ts:408] [E: packages/ai/src/types.ts:410]。

## 控制流

1. `ModelsImpl.stream` 先调用 `normalizeContext(context)`，再以 `lazyStream(model, async () => ...)` 立即返回 `AssistantMessageEventStream` [E: packages/ai/src/models.ts:967] [E: packages/ai/src/models.ts:973] [E: packages/ai/src/api/lazy.ts:65] [E: packages/ai/src/api/lazy.ts:92]。
2. 异步 setup 依次执行 `requireChatProvider(model)` 与 `applyAuth(model, options)`，再调用 `provider.stream(requestModel, transcript, requestOptions)`；`streamSimple` 对称调用 `provider.streamSimple(...)` [E: packages/ai/src/models.ts:918] [E: packages/ai/src/models.ts:922] [E: packages/ai/src/models.ts:996] [E: packages/ai/src/models.ts:998]。
3. `applyAuth()` 把 resolved auth 的 `baseUrl` 写入 `requestModel`，并按大小写不敏感规则合并 `apiKey`、`headers`、`env`、`identity` 与 `transformHeaders` [E: packages/ai/src/models.ts:922] [E: packages/ai/src/models.ts:948] [E: packages/ai/src/models.ts:952] [E: packages/ai/src/models.ts:954]。
4. `createProvider()` 检查 `typeof input.api.stream === "function"` 区分单实现与 by-API map [E: packages/ai/src/models.ts:1148] [E: packages/ai/src/models.ts:1150]。
5. `apiFor(model)` 返回 `single ?? byApi?.[model.api]`；这就是按 `Model.api` 派发的核心路径 [E: packages/ai/src/models.ts:1195]。
6. `dispatch()` 在 `apiFor(model)` 返回 `undefined` 时通过 `lazyStream` 抛出 `ModelsError("stream", ...)`，使缺失实现转为流错误事件而非同步抛异常 [E: packages/ai/src/models.ts:1197] [E: packages/ai/src/models.ts:1204] [E: packages/ai/src/api/lazy.ts:82]。
7. `lazyApi(load, capabilities?)` 首次调用时执行 `load()` 并转发同一个 `TranscriptContext` [E: packages/ai/src/api/lazy.ts:105] [E: packages/ai/src/api/lazy.ts:107] [E: packages/ai/src/api/lazy.ts:108]。
8. `lazyStream()` 的 `.catch` 构造 `error` / `aborted` 终态消息，推送 `{ type: "error", ... }` 并 `end(message)` [E: packages/ai/src/api/lazy.ts:82] [E: packages/ai/src/api/lazy.ts:84] [E: packages/ai/src/api/lazy.ts:88]。

## 设计动机与权衡

GitHub Copilot 是典型的 mixed-API provider：它在 `api` map 中绑定 `anthropic-messages`、`openai-completions`、`openai-responses`，并在 `classifiers` map 中绑定 `openai-decisions` 与 `typesafe-system-one`（经 `copilotV1()` 补齐 `/v1` 前缀）[E: packages/ai/src/providers/github-copilot.ts:65] [E: packages/ai/src/providers/github-copilot.ts:66] [E: packages/ai/src/providers/github-copilot.ts:67] [E: packages/ai/src/providers/github-copilot.ts:70] [E: packages/ai/src/providers/github-copilot.ts:71]。

`streamSimple()` 把统一 `reasoning` 等参数留给各 wire module 自行翻译：OpenAI Responses 经 `clampThinkingLevel` 产出 `reasoningEffort`；Anthropic Messages 在禁用、adaptive thinking 与 budget thinking 三路分流 [E: packages/ai/src/api/openai-responses.ts:271] [E: packages/ai/src/api/openai-responses.ts:272] [E: packages/ai/src/api/anthropic-messages.ts:1160] [E: packages/ai/src/api/anthropic-messages.ts:1172]。

所有 wire 实现必须从 `TranscriptContext.messages` 读取 prompt/tools（例如 Anthropic 调用 `getCurrentTools()`，Completions 调用 `resolveTranscriptTools()`）[E: packages/ai/src/api/anthropic-messages.ts:718] [E: packages/ai/src/api/openai-completions.ts:730]。

## gotcha

- `bedrock-converse-stream.lazy.ts` 是特例：使用变量 specifier 动态导入 Node-only AWS SDK，并提供 `setBedrockProviderModule()`（Bun 单文件构建）与 `setBedrockProviderLoader()`（Node bundle 分块）[E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:12] [E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:24] [E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:34] [E: packages/ai/src/api/bedrock-converse-stream.lazy.ts:38]。
- `anthropic-messages.lazy.ts` 可接收 `AnthropicMessagesSettings`，在传入 `settings` 时把创建的 `streams` 缓存在闭包里，而不是直接无参 `lazyApi()` [E: packages/ai/src/api/anthropic-messages.lazy.ts:6] [E: packages/ai/src/api/anthropic-messages.lazy.ts:9] [E: packages/ai/src/api/anthropic-messages.lazy.ts:10]。
- `sideEffects` 仅保护兼容全局注册表路径（`compat.js`、`images.js` 与两个 `register-builtins.js`）；`Models` 集合路径直接通过 provider 工厂传懒加载函数 [E: packages/ai/package.json:8] [E: packages/ai/package.json:11] [E: packages/ai/package.json:12]。

## 跨包边界

[spine.provider-stream](../../spine/provider-stream.md) 覆盖端到端 streaming 主路径；[subsys.ai.message-transform](message-transform.md) 覆盖 wire payload 前的 `transformMessages()` 归一化（由各 adapter 内部调用）[E: packages/ai/src/api/transform-messages.ts:91] [E: packages/ai/src/api/openai-responses-shared.ts:253] [E: packages/ai/src/api/anthropic-messages.ts:1369]。

[subsys.ai.google-interactions](google-interactions.md) 展开新增的第 11 个 chat API；[subsys.ai.image-generation](image-generation.md) 展开 3 个 `KnownImageApi`；[subsys.ai.classifiers](classifiers.md) 展开 5 个 `KnownClassifierApi`；[ref.ai.wire-protocol-catalog](../../reference/wire-protocol-catalog.md) 枚举全部 19 个 wire 协议绑定。

## Sources

- packages/ai/src/models.ts
- packages/ai/src/api/lazy.ts
- packages/ai/src/types.ts
- packages/ai/src/utils/transcript.ts
- packages/ai/package.json
- packages/ai/src/api/openai-responses.lazy.ts
- packages/ai/src/api/anthropic-messages.lazy.ts
- packages/ai/src/api/google-generative-ai.lazy.ts
- packages/ai/src/api/google-interactions.lazy.ts
- packages/ai/src/api/bedrock-converse-stream.lazy.ts
- packages/ai/src/api/openrouter-chat-images.lazy.ts
- packages/ai/src/api/openrouter-images.lazy.ts
- packages/ai/src/api/pi-image.lazy.ts
- packages/ai/src/api/openai-decisions.lazy.ts
- packages/ai/src/api/pi-decision.lazy.ts
- packages/ai/src/api/openai-responses.ts
- packages/ai/src/api/openai-responses-shared.ts
- packages/ai/src/api/anthropic-messages.ts
- packages/ai/src/api/openai-completions.ts
- packages/ai/src/api/transform-messages.ts
- packages/ai/src/providers/github-copilot.ts
- packages/ai/src/providers/images/register-builtins.ts
- packages/ai/src/providers/classifiers/register-builtins.ts

## 相关

- [spine.provider-stream](../../spine/provider-stream.md): `Models.stream` 到 normalized assistant event stream 的端到端主路径。
- [ref.ai.wire-protocol-catalog](../../reference/wire-protocol-catalog.md): 19 个 wire 协议的逐实例目录。
- [subsys.ai.message-transform](message-transform.md): payload 构造前的消息归一化规则。
- [subsys.ai.google-interactions](google-interactions.md): Google Interactions API 与 AI Ultra OAuth。
- [subsys.ai.image-generation](image-generation.md): 3 个 `KnownImageApi` 的图像生成管线。
- [subsys.ai.classifiers](classifiers.md): 5 个 `KnownClassifierApi` 的分类器管线。
