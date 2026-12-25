---
id: subsys.ai.image-generation
title: 图像生成管线
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/images.ts
  - packages/ai/src/images-api-registry.ts
  - packages/ai/src/image-models.ts
  - packages/ai/src/models.ts
  - packages/ai/src/types.ts
  - packages/ai/src/utils/model-operations.ts
  - packages/ai/src/api/json-request.ts
  - packages/ai/src/api/openrouter-chat-images.ts
  - packages/ai/src/api/openrouter-chat-images.lazy.ts
  - packages/ai/src/api/openrouter-images.ts
  - packages/ai/src/api/openrouter-images.lazy.ts
  - packages/ai/src/api/openrouter-images-shared.ts
  - packages/ai/src/api/pi-image.ts
  - packages/ai/src/api/pi-image.lazy.ts
  - packages/ai/src/providers/images/register-builtins.ts
  - packages/ai/src/providers/openrouter.ts
  - packages/ai/src/providers/radius.ts
  - packages/ai/src/providers/radius-config.ts
  - packages/ai/src/providers/all.ts
  - packages/ai/catalog/sources/openrouter.ts
  - packages/ai/test/images-models.test.ts
  - packages/ai/test/classifier-models.test.ts
symbols:
  - KnownImageApi
  - ImageModel
  - ProviderImages
  - ImagesOptions
  - generateImages
  - registerImagesApiProvider
  - openrouterChatImagesApi
  - openrouterImagesApi
  - piImageApi
  - createProvider
related:
  - ref.ai.image-models
  - subsys.ai.model-discovery
  - surface.misc.images
  - subsys.ai.provider-registry
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.pi-messages
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.image-generation` 描述 `pi-ai` 统一在 `Models` 下的图像生成管线：`KnownImageApi` 现含 **3** 个成员——`openrouter-chat-images`（由原 chat-completions 版破坏性更名）、`openrouter-images`（新增 `POST /api/v1/images`）与 `pi-image`（Radius `POST <baseUrl>/image`）。`ImagesOptions` 新增 `{ aspectRatio, size, sessionId }`。

## 能回答的问题

- `openrouter-images` 更名为 `openrouter-chat-images` 后，三条 `KnownImageApi` 各自打向什么端点和请求体？
- `ImagesOptions.aspectRatio` 与 `size` 在三个协议里分别映射成哪些 wire 字段？
- OpenRouter 与 Radius 如何同时在同一 provider 下承载 chat / image / classifier 并共用鉴权？
- `Models.generateImages()`（never reject）与全局 `images.ts` `generateImages()` 的差异在哪？
- 为什么 `openrouter-chat-images` / `openrouter-images` 默认 `maxRetries: 0`？

## 职责边界

`ImageModel<TApi>` 扩展 `BaseModel`，强制 `type: "image"`，`output` 必含 `"image"`、可选 `"text"` [E: packages/ai/src/types.ts:939] [E: packages/ai/src/types.ts:940] [E: packages/ai/src/types.ts:942]。`KnownImageApi` 为 `"openrouter-chat-images" | "openrouter-images" | "pi-image"` [E: packages/ai/src/types.ts:82]。`ProviderImages.generateImages()` 返回 `Promise<AssistantImages>` [E: packages/ai/src/types.ts:358] [E: packages/ai/src/types.ts:359]。

`openrouter-chat-images` 对应原 chat-completions 图像生成 API（更名导致 `MINIMUM_PI_VERSION` 升至 `1.7.1`）；新的 `openrouter-images` 专门对接 OpenRouter `POST /api/v1/images`；`pi-image` 是 Pi 自有 `POST <baseUrl>/image` 协议 [E: packages/ai/src/api/openrouter-chat-images.ts:22] [E: packages/ai/src/api/openrouter-images.ts:13] [E: packages/ai/src/api/pi-image.ts:70]。

## 关键文件

- `packages/ai/src/types.ts`: `KnownImageApi`、`ImagesOptions`（含 `aspectRatio`、`size`、`sessionId`、`metadata`）、`ImagesContext`、`AssistantImages` [E: packages/ai/src/types.ts:82] [E: packages/ai/src/types.ts:386] [E: packages/ai/src/types.ts:388] [E: packages/ai/src/types.ts:390] [E: packages/ai/src/types.ts:392] [E: packages/ai/src/types.ts:397] [E: packages/ai/src/types.ts:696] [E: packages/ai/src/types.ts:702]。
- `packages/ai/src/models.ts`: `Models.generateImages()` 与 `createProvider({ images })` [E: packages/ai/src/models.ts:387] [E: packages/ai/src/models.ts:1059] [E: packages/ai/src/models.ts:1135] [E: packages/ai/src/models.ts:1291]。
- `packages/ai/src/images.ts` 与 `images-api-registry.ts`: 兼容全局入口与 API registry 包装 [E: packages/ai/src/images.ts:1] [E: packages/ai/src/images.ts:19] [E: packages/ai/src/images-api-registry.ts:38] [E: packages/ai/src/images-api-registry.ts:51]。
- `packages/ai/src/providers/images/register-builtins.ts`: 注册全部 3 个内置 image API（`openrouter-chat-images`、`openrouter-images`、`pi-image`）[E: packages/ai/src/providers/images/register-builtins.ts:77] [E: packages/ai/src/providers/images/register-builtins.ts:79] [E: packages/ai/src/providers/images/register-builtins.ts:83] [E: packages/ai/src/providers/images/register-builtins.ts:86]。
- `packages/ai/src/api/openrouter-chat-images.ts` 与 `.lazy.ts`: OpenRouter `chat/completions` 图像生成 [E: packages/ai/src/api/openrouter-chat-images.ts:22] [E: packages/ai/src/api/openrouter-chat-images.lazy.ts:3]。
- `packages/ai/src/api/openrouter-images.ts` 与 `.lazy.ts`: OpenRouter `POST /api/v1/images` 图像生成 [E: packages/ai/src/api/openrouter-images.ts:13] [E: packages/ai/src/api/openrouter-images.lazy.ts:3]。
- `packages/ai/src/api/openrouter-images-shared.ts`: 共用 `parseDataUrl()`、`parseOpenRouterError()` 与 `parseOpenRouterImageUsage()`（支持 `imageOutput` 拆分与 `allowDirectCostWithoutByok`）[E: packages/ai/src/api/openrouter-images-shared.ts:27] [E: packages/ai/src/api/openrouter-images-shared.ts:33] [E: packages/ai/src/api/openrouter-images-shared.ts:57] [E: packages/ai/src/api/openrouter-images-shared.ts:67]。
- `packages/ai/src/api/pi-image.ts` 与 `.lazy.ts`: `POST <baseUrl>/image` 实现 [E: packages/ai/src/api/pi-image.ts:70] [E: packages/ai/src/api/pi-image.lazy.ts:3]。
- `packages/ai/src/providers/openrouter.ts` 与 `radius.ts`: 分别注册两个 OpenRouter image API 与 Radius 的 `pi-image` [E: packages/ai/src/providers/openrouter.ts:36] [E: packages/ai/src/providers/openrouter.ts:37] [E: packages/ai/src/providers/openrouter.ts:38] [E: packages/ai/src/providers/radius.ts:106] [E: packages/ai/src/providers/radius.ts:107]。

## 数据模型

`ImagesContext` 含 `input: (TextContent | ImageContent)[]` [E: packages/ai/src/types.ts:696] [E: packages/ai/src/types.ts:697]。`AssistantImages` 含 `api`、`provider`、`model`、`output`、可选 `responseId` / `usage`、`stopReason: "stop" | "error" | "aborted"`、`errorMessage`、`timestamp` [E: packages/ai/src/types.ts:702] [E: packages/ai/src/types.ts:707] [E: packages/ai/src/types.ts:709]。

`ImagesOptions` 在 `ProviderRequestOptions` 基础上增加 `aspectRatio`（原样透传如 `"16:9"`）、`size`（如 `"2K"`）、`sessionId` 与 `metadata` [E: packages/ai/src/types.ts:386] [E: packages/ai/src/types.ts:388] [E: packages/ai/src/types.ts:390] [E: packages/ai/src/types.ts:392] [E: packages/ai/src/types.ts:397]。

## 控制流

1. `Models.generateImages()` 调用 `assertImageModel(model)`、`requireProvider(model)` 与 `applyAuth()`；任何异常均捕获并转为 `imageErrorResult`（never reject）[E: packages/ai/src/models.ts:1059] [E: packages/ai/src/models.ts:1065] [E: packages/ai/src/models.ts:1066] [E: packages/ai/src/models.ts:1070] [E: packages/ai/src/models.ts:1073] [E: packages/ai/src/utils/model-operations.ts:33] [E: packages/ai/src/utils/model-operations.ts:55]。
2. `createProvider()` 在 `images` map 非空时挂 `generateImages`，按 `model.api` 派发，缺失实现返回 `imageErrorResult` [E: packages/ai/src/models.ts:1291] [E: packages/ai/src/models.ts:1292] [E: packages/ai/src/models.ts:1294]。
3. 全局 `images.ts` 的 `generateImages()` side-effect 导入 `register-builtins.ts` 后查 `getImagesApiProvider(model.api)`；缺失 API provider 直接 throw（不做 collection 级 catch）[E: packages/ai/src/images.ts:1] [E: packages/ai/src/images.ts:7] [E: packages/ai/src/images.ts:19] [E: packages/ai/src/images-api-registry.ts:26]。
4. 三个内置实现均经 `postJsonRequest()` 发送带 bearer auth、`onPayload`、`onResponse` 与 `timeoutMs` 的 HTTP POST [E: packages/ai/src/api/json-request.ts:44] [E: packages/ai/src/api/openrouter-chat-images.ts:40] [E: packages/ai/src/api/openrouter-images.ts:31] [E: packages/ai/src/api/pi-image.ts:98]。

## 三条 wire 协议对比

| API | Endpoint | 输入与选项映射 | 响应与计费 | 重试默认 |
| --- | --- | --- | --- | --- |
| `openrouter-chat-images` | `POST <baseUrl>/chat/completions` [E: packages/ai/src/api/openrouter-chat-images.ts:37] | 单条 `user` 消息（`text` + `image_url` data URL）、`modalities: ["image", "text"] \| ["image"]`、`image_config: { aspect_ratio?, image_size? }` [E: packages/ai/src/api/openrouter-chat-images.ts:58] [E: packages/ai/src/api/openrouter-chat-images.ts:59] [E: packages/ai/src/api/openrouter-chat-images.ts:60] [E: packages/ai/src/api/openrouter-chat-images.ts:66] | `choices[0].message.content` + `message.images[].image_url` data URL；检查 `finish_reason` 与 `native_finish_reason`；usage 经 `parseOpenRouterImageUsage` [E: packages/ai/src/api/openrouter-chat-images.ts:77] [E: packages/ai/src/api/openrouter-chat-images.ts:90] [E: packages/ai/src/api/openrouter-chat-images.ts:101] [E: packages/ai/src/api/openrouter-chat-images.ts:106] | `0`（按张计费）[E: packages/ai/src/api/openrouter-chat-images.ts:42] |
| `openrouter-images` | `POST <baseUrl>/images` [E: packages/ai/src/api/openrouter-images.ts:28] | 必填文本 `prompt`、`response_format: "b64_json"`、`aspect_ratio?`、`resolution?`（对应 `options.size`）、`input_references?`（data URL 数组）[E: packages/ai/src/api/openrouter-images.ts:56] [E: packages/ai/src/api/openrouter-images.ts:61] [E: packages/ai/src/api/openrouter-images.ts:62] [E: packages/ai/src/api/openrouter-images.ts:63] [E: packages/ai/src/api/openrouter-images.ts:64] [E: packages/ai/src/api/openrouter-images.ts:65] | `body.data[].b64_json`（可为 data URL 或搭配必填 `media_type`）；`allowDirectCostWithoutByok: true` 支持无 `is_byok` 时直接信任 `usage.cost` [E: packages/ai/src/api/openrouter-images.ts:73] [E: packages/ai/src/api/openrouter-images.ts:84] [E: packages/ai/src/api/openrouter-images.ts:92] [E: packages/ai/src/api/openrouter-images-shared.ts:67] | `0`（按张计费）[E: packages/ai/src/api/openrouter-images.ts:33] |
| `pi-image` | `POST <baseUrl>/image` [E: packages/ai/src/api/pi-image.ts:86] | `{ model, context: { input }, options?: { aspectRatio?, size?, sessionId?, metadata? } }`；提前拒绝不支持 `"image"` 输入的模型 [E: packages/ai/src/api/pi-image.ts:83] [E: packages/ai/src/api/pi-image.ts:88] [E: packages/ai/src/api/pi-image.ts:93] | `{ output, usage?, responseId? }`；严格校验 text/image block，usage 经 `parsePiUsage()` 解析 [E: packages/ai/src/api/pi-image.ts:49] [E: packages/ai/src/api/pi-image.ts:100] [E: packages/ai/src/api/pi-image.ts:101] [E: packages/ai/src/api/pi-image.ts:103] | `postJsonRequest` 默认 `2` [E: packages/ai/src/api/json-request.ts:88] |

## Provider 绑定

- **OpenRouter**: `openrouterProvider()` 同时挂 `OPENROUTER_MODELS`、`OPENROUTER_IMAGE_MODELS`、`OPENROUTER_CLASSIFIER_MODELS`，并在 `images` map 中注册 `openrouter-chat-images` 与 `openrouter-images` [E: packages/ai/src/providers/openrouter.ts:27] [E: packages/ai/src/providers/openrouter.ts:28] [E: packages/ai/src/providers/openrouter.ts:29] [E: packages/ai/src/providers/openrouter.ts:36] [E: packages/ai/src/providers/openrouter.ts:37] [E: packages/ai/src/providers/openrouter.ts:38]。catalog 构建器按 `endpoints` 分流：仅列出 `/api/v1/images` 而不含 `/api/v1/chat/completions` 的模型使用 `openrouter-images`，其余使用 `openrouter-chat-images`（如 `google/gemini-3-pro-image`）[E: packages/ai/catalog/sources/openrouter.ts:96] [E: packages/ai/catalog/sources/openrouter.ts:102] [E: packages/ai/test/images-models.test.ts:412]。
- **Radius**: `radiusProvider()` 从 `/v1/config` 读取 `images` 数组并注入 `type: "image"`、`api: "pi-image"`，在 `imageApis: ["pi-image"]` 与 `generateImages` 中委托 `piImageApi()` [E: packages/ai/src/providers/radius-config.ts:156] [E: packages/ai/src/providers/radius-config.ts:163] [E: packages/ai/src/providers/radius.ts:52] [E: packages/ai/src/providers/radius.ts:106] [E: packages/ai/src/providers/radius.ts:107]。

## gotcha

- **破坏性更名**: 旧 `openrouter-images` 语义已迁至 `openrouter-chat-images`，`openrouter-images` 现专指 `POST /api/v1/images`；测试断言 `builtinModels()` 中的 OpenRouter image 行只使用这两个 api [E: packages/ai/test/images-models.test.ts:398] [E: packages/ai/test/images-models.test.ts:404] [E: packages/ai/test/classifier-models.test.ts:134]。
- `openrouter-images` 要求 `context.input` 中必有非空文本 prompt（否则报错），且若响应既非 data URL 又缺 `media_type` 会拒绝猜测 MIME 类型 [E: packages/ai/src/api/openrouter-images.ts:56] [E: packages/ai/src/api/openrouter-images.ts:92]。
- `openrouter-images` 里 `options.size` 映射到 wire 字段 `resolution`，而 `openrouter-chat-images` 映射到 `image_config.image_size` [E: packages/ai/src/api/openrouter-images.ts:65] [E: packages/ai/src/api/openrouter-chat-images.ts:60]。
- `hasApi()` 对 image 模型永远返回 `false`；`image-models.ts` 的 `getImageModel` / `getImageModels` / `getImageProviders` 仍标 `@deprecated` [E: packages/ai/src/models.ts:1333] [E: packages/ai/test/images-models.test.ts:138] [E: packages/ai/src/image-models.ts:32] [E: packages/ai/src/image-models.ts:40] [E: packages/ai/src/image-models.ts:45]。

## 跨包边界

[ref.ai.image-models](../../reference/image-models.md) 覆盖 `IMAGE_MODELS` 结构；[subsys.ai.pi-messages](pi-messages.md) 说明与 `pi-image` 同源的 Pi chat wire 协议；[surface.misc.images](../../surface/misc/images.md) 覆盖用户输入图像与终端显示，而非图像生成。

## Sources

- packages/ai/src/images.ts
- packages/ai/src/images-api-registry.ts
- packages/ai/src/image-models.ts
- packages/ai/src/models.ts
- packages/ai/src/types.ts
- packages/ai/src/utils/model-operations.ts
- packages/ai/src/api/json-request.ts
- packages/ai/src/api/openrouter-chat-images.ts
- packages/ai/src/api/openrouter-chat-images.lazy.ts
- packages/ai/src/api/openrouter-images.ts
- packages/ai/src/api/openrouter-images.lazy.ts
- packages/ai/src/api/openrouter-images-shared.ts
- packages/ai/src/api/pi-image.ts
- packages/ai/src/api/pi-image.lazy.ts
- packages/ai/src/providers/images/register-builtins.ts
- packages/ai/src/providers/openrouter.ts
- packages/ai/src/providers/radius.ts
- packages/ai/src/providers/radius-config.ts
- packages/ai/src/providers/all.ts
- packages/ai/catalog/sources/openrouter.ts
- packages/ai/test/images-models.test.ts
- packages/ai/test/classifier-models.test.ts

## 相关

- [ref.ai.image-models](../../reference/image-models.md): `IMAGE_MODELS` 结构 catalog。
- [subsys.ai.model-discovery](model-discovery.md): 三分 catalog 与 chat-only 默认读取。
- [surface.misc.images](../../surface/misc/images.md): 输入图像与终端渲染。
- [subsys.ai.provider-registry](provider-registry.md): `openrouterProvider()` 与 `radiusProvider()` 注册。
- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md): chat `ProviderStreams` 调度边界。
- [subsys.ai.pi-messages](pi-messages.md): 与 `pi-image` 同源的 Pi chat wire 协议。
