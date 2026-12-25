---
id: ref.ai.image-models
title: 图像模型与 provider 目录
kind: catalog
tier: T3
pkg: ai
source:
  - packages/ai/src/models.generated.ts
  - packages/ai/src/types.ts
  - packages/ai/src/api/openrouter-chat-images.ts
  - packages/ai/src/api/openrouter-images.ts
  - packages/ai/src/api/openrouter-images-shared.ts
  - packages/ai/src/api/pi-image.ts
  - packages/ai/src/model-catalog.ts
  - packages/ai/src/image-models.ts
  - packages/ai/src/providers/openrouter.models.ts
  - packages/ai/src/providers/openrouter.ts
  - packages/ai/src/providers/openrouter-api.ts
  - packages/ai/src/providers/radius.ts
  - packages/ai/src/providers/radius.models.ts
  - packages/ai/src/providers/radius-config.ts
  - packages/ai/src/providers/all.ts
  - packages/ai/catalog/generate.ts
  - packages/ai/catalog/build.ts
  - packages/ai/catalog/sources/openrouter.ts
  - packages/ai/scripts/model-data.ts
  - packages/ai/package.json
  - packages/ai/test/images-models.test.ts
  - packages/coding-agent/src/core/model-config.ts
  - packages/coding-agent/docs/models-configuration.md
symbols:
  - IMAGE_MODELS
  - ImageModel
  - KnownImageApi
  - flattenImageModelCatalog
  - getBuiltinImageModel
related:
  - subsys.ai.image-generation
  - subsys.ai.model-discovery
  - ref.ai.model-catalog
  - ref.ai.wire-protocol-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `ref.ai.image-models` 是 `IMAGE_MODELS` 的**结构** catalog：记录 **44** 个 generated bucket、`ImageModel` 字段、**3** 个 `KnownImageApi`（`openrouter-chat-images`、`openrouter-images`、`pi-image`）、`packages/ai/catalog/**` 生成规则、Radius 动态图像模型以及 `models.json` 的 `"type": "image"` / `imageModelOverrides` 扩展点。

## 能回答的问题

- `IMAGE_MODELS` 顶层有多少个 provider bucket，如何从 `packages/ai/catalog/**` 生成?
- `openrouter-chat-images`、`openrouter-images`、`pi-image` 三条图像协议有什么区别，各自怎样消费 `{ aspectRatio, size }`?
- OpenRouter 如何决定某模型挂 `openrouter-images`（`POST /images`）还是 `openrouter-chat-images`（`POST /chat/completions`）?
- Radius 图像模型如何通过 `RADIUS_IMAGE_MODELS` 与 gateway config 进入 runtime?
- 如何在 `models.json` 添加 `"type": "image"` 模型或用 `imageModelOverrides` 覆盖已有图像模型?

## Ground Truth

`IMAGE_MODELS` 由 `packages/ai/src/models.generated.ts` 与 `MODELS` / `CLASSIFIER_MODELS` 一同导出；type 面与 value 面均为同一组 **44** 个 provider bucket（43 个 `builtinProviders()` + 单独导出的 `google-ai-ultra`），从 `"amazon-bedrock"` 到 `"zai-coding-cn"`，含 `openrouter`、`radius`、`typesafe`、`meta`、`qwen-token-plan-individual-cn` [E: packages/ai/src/models.generated.ts:141] [E: packages/ai/src/models.generated.ts:154] [E: packages/ai/src/models.generated.ts:174] [E: packages/ai/src/models.generated.ts:175] [E: packages/ai/src/models.generated.ts:185]。

每个 structural shard（如 `openrouter.models.ts`、`radius.models.ts`）从 `./data/<provider>.json` 分别调用 `flattenChatModelCatalog`、`flattenImageModelCatalog`、`flattenClassifierModelCatalog` [E: packages/ai/src/providers/openrouter.models.ts:4] [E: packages/ai/src/providers/openrouter.models.ts:7] [E: packages/ai/src/providers/openrouter.models.ts:10] [E: packages/ai/src/providers/openrouter.models.ts:13] [E: packages/ai/src/providers/radius.models.ts:10]。`flattenImageModelCatalog` 过滤 `type === "image"` 并按 `model.id` 建 map [E: packages/ai/src/model-catalog.ts:53] [E: packages/ai/src/model-catalog.ts:57] [E: packages/ai/src/model-catalog.ts:69]。manifest `schemaVersion` 为 `MODEL_DATA_SCHEMA_VERSION = 6` [E: packages/ai/scripts/model-data.ts:5] [E: packages/ai/scripts/model-data.ts:225]。具体模型列表在 gitignored `src/providers/data/*.json`；本页不虚构未提交 JSON 里的全量 ID [I]。

## ImageModel 与三条 `KnownImageApi`

`ImageModel` 继承 `BaseModel`（`id` / `name` / `api` / `provider` / `baseUrl` / `input` / `inputLimits?` / `cost` / `headers?` / `rank?` / `label?`），专用字段为 `type: "image"` 与 `output: ("text" | "image")[]`（恒含 `"image"`）[E: packages/ai/src/types.ts:879] [E: packages/ai/src/types.ts:939] [E: packages/ai/src/types.ts:942]。校验器要求 `type === "image"` 必须带含 `"image"` 的 `output`，其余类型不允许带 `output` [E: packages/ai/scripts/model-data.ts:159] [E: packages/ai/scripts/model-data.ts:160] [E: packages/ai/scripts/model-data.ts:163]。

`KnownImageApi` 现有 **3** 个取值 [E: packages/ai/src/types.ts:82]；`ImagesOptions` 新增 `{ aspectRatio?, size?, sessionId?, metadata? }` [E: packages/ai/src/types.ts:386] [E: packages/ai/src/types.ts:388] [E: packages/ai/src/types.ts:390]：

| API key | 实现文件与端点 | `{ aspectRatio, size }` 映射 | 账单/输出特点 |
| --- | --- | --- | --- |
| `openrouter-chat-images` | `packages/ai/src/api/openrouter-chat-images.ts` → `POST <baseUrl>/chat/completions` [E: packages/ai/src/api/openrouter-chat-images.ts:37] | `image_config: { aspect_ratio, image_size }` [E: packages/ai/src/api/openrouter-chat-images.ts:59] [E: packages/ai/src/api/openrouter-chat-images.ts:60] | 原 `openrouter-images` 改名；`modalities` 依 `model.output.includes("text")` 取 `["image","text"]` 或 `["image"]`；默认 `maxRetries: 0` [E: packages/ai/src/api/openrouter-chat-images.ts:42] [E: packages/ai/src/api/openrouter-chat-images.ts:66] |
| `openrouter-images` | `packages/ai/src/api/openrouter-images.ts` → `POST <baseUrl>/images` [E: packages/ai/src/api/openrouter-images.ts:28] | 顶层 `aspect_ratio`、`resolution`（`input_references` 承载参考图）[E: packages/ai/src/api/openrouter-images.ts:64] [E: packages/ai/src/api/openrouter-images.ts:65] [E: packages/ai/src/api/openrouter-images.ts:66] | 新专用图像端点；要求非空文本 prompt；默认 `maxRetries: 0`；无 `media_type` 时拒绝猜测 MIME [E: packages/ai/src/api/openrouter-images.ts:33] [E: packages/ai/src/api/openrouter-images.ts:58] [E: packages/ai/src/api/openrouter-images.ts:93] |
| `pi-image` | `packages/ai/src/api/pi-image.ts` → `POST <baseUrl>/image` [E: packages/ai/src/api/pi-image.ts:86] | `options: { aspectRatio, size, sessionId?, metadata? }` [E: packages/ai/src/api/pi-image.ts:88] [E: packages/ai/src/api/pi-image.ts:89] [E: packages/ai/src/api/pi-image.ts:90] | Pi 原生协议；若输入含图片而 `model.input` 不含 `"image"` 则报错；解析 `parsePiUsage` [E: packages/ai/src/api/pi-image.ts:83] [E: packages/ai/src/api/pi-image.ts:101] |

OpenRouter 共享解析逻辑在 `packages/ai/src/api/openrouter-images-shared.ts`，会把 `imageOutput` 写入 `usage` 并在上游回报账单成本时置 `usage.cost.totalFromProvider = true` [E: packages/ai/src/api/openrouter-images-shared.ts:33] [E: packages/ai/src/api/openrouter-images-shared.ts:58] [E: packages/ai/src/api/openrouter-images-shared.ts:74]。

静态读取函数：`getBuiltinImageModel(provider, modelId)` / `getBuiltinImageModels(provider)` 读 `IMAGE_MODELS`，`getAllBuiltinModels` 拼接 chat + image + classifier [E: packages/ai/src/providers/all.ts:74] [E: packages/ai/src/providers/all.ts:107] [E: packages/ai/src/providers/all.ts:127]。`image-models.ts` 的 `getImageModel` 仍可用但已 deprecated [E: packages/ai/src/image-models.ts:32]。

## `packages/ai/catalog/**` 生成与装配（OpenRouter + Radius）

旧 `packages/ai/scripts/openrouter-catalog.ts` 与 `packages/ai/scripts/generate-models.ts` 已删除，迁入 `packages/ai/catalog/**`；更新入口仍是 `npm run generate-models`（执行 `node catalog/generate.ts --strict`）[E: packages/ai/package.json:71] [E: packages/ai/catalog/generate.ts:98]。

`fetchOpenRouterCatalog()` 并行拉取默认列表、`?output_modalities=image`、`?output_modalities=decisions` [E: packages/ai/catalog/sources/openrouter.ts:146] [E: packages/ai/catalog/sources/openrouter.ts:147] [E: packages/ai/catalog/sources/openrouter.ts:148]。`buildOpenRouterCatalog()` 对 image listing 去重并要求 `output_modalities` 含 `"image"`；当 `endpoints` 含 `"/api/v1/images"` 且不含 `"/api/v1/chat/completions"` 时设为 `"openrouter-images"`，否则设为 `"openrouter-chat-images"` [E: packages/ai/catalog/sources/openrouter.ts:92] [E: packages/ai/catalog/sources/openrouter.ts:94] [E: packages/ai/catalog/sources/openrouter.ts:96] [E: packages/ai/catalog/sources/openrouter.ts:102]。定价走 `openRouterImageCost()`，除换算 `$/1M` 外还将 `pricing.image_output` 映射为 `cost.imageOutput` [E: packages/ai/catalog/sources/openrouter.ts:107] [E: packages/ai/src/providers/openrouter-api.ts:85] [E: packages/ai/src/providers/openrouter-api.ts:89]。`buildCatalog()` 会对所有含 `"image"` 输入的模型应用默认 resize profile（2000×2000 / 4.5 MiB / JPEG 80）[E: packages/ai/catalog/build.ts:31] [E: packages/ai/catalog/build.ts:75] [E: packages/ai/catalog/build.ts:157]。

`openrouterProvider()` 将 `OPENROUTER_IMAGE_MODELS` 加入 `models`，并在 `images` map 同时挂载 `"openrouter-chat-images"` 与 `"openrouter-images"` [E: packages/ai/src/providers/openrouter.ts:29] [E: packages/ai/src/providers/openrouter.ts:36] [E: packages/ai/src/providers/openrouter.ts:37] [E: packages/ai/src/providers/openrouter.ts:38]。

Radius 同时支持图像模型：`radiusProvider()` 在默认 gateway baseline 中收入 `RADIUS_IMAGE_MODELS`，刷新时经 `getRadiusImageModelsFromConfig()` 转为 `type: "image"` / `api: "pi-image"`，并暴露 `imageApis: ["pi-image"]` 与 `generateImages` [E: packages/ai/src/providers/radius.ts:43] [E: packages/ai/src/providers/radius.ts:70] [E: packages/ai/src/providers/radius.ts:106] [E: packages/ai/src/providers/radius.ts:107] [E: packages/ai/src/providers/radius-config.ts:152] [E: packages/ai/src/providers/radius-config.ts:159]。

## `models.json` 配置扩展

`models.json` 的 `models` 数组现支持 `"type": "image"` 条目（必填 `id`，`api` 除非替换同 type 同 id 的已有模型否则必填，`output` 默认 `["image"]` 且必须含 `"image"`），同时新增 `imageModelOverrides` 映射表用于按 id 覆盖已有图像模型的 `name`、`input`、`inputLimits`、`cost`（含 `imageOutput`）、`headers`、`output` [E: packages/coding-agent/src/core/model-config.ts:103] [E: packages/coding-agent/src/core/model-config.ts:153] [E: packages/coding-agent/src/core/model-config.ts:197] [E: packages/coding-agent/docs/models-configuration.md:67] [E: packages/coding-agent/docs/models-configuration.md:151]。

## 本轮可从测试证明的实例

| 可证事实 | 含义 | 证据 |
| --- | --- | --- |
| `getBuiltinImageModel("openrouter", "black-forest-labs/flux.2-pro").type === "image"` | 该 id 在 `IMAGE_MODELS.openrouter` 中且 discriminant 正确 | [E: packages/ai/test/images-models.test.ts:386] |
| `google/gemini-3-pro-image` 同时有 chat 与 image 行 | chat `api: "openai-completions"`；image `api: "openrouter-chat-images"`（已从旧名切换） | [E: packages/ai/test/images-models.test.ts:409] [E: packages/ai/test/images-models.test.ts:410] [E: packages/ai/test/images-models.test.ts:411] [E: packages/ai/test/images-models.test.ts:412] |
| OpenRouter image 行 `api` 均为 `openrouter-chat-images` 或 `openrouter-images` | 与 `KnownImageApi` 一致 | [E: packages/ai/test/images-models.test.ts:398] [E: packages/ai/src/types.ts:82] |
| `getBuiltinModels("openrouter")` 全是 chat；`compat getModels` 等于 chat | 未限定 type 的读取仍 chat-only | [E: packages/ai/test/images-models.test.ts:380] [E: packages/ai/test/images-models.test.ts:383] |
| `chat.length + images.length + getBuiltinClassifierModels("openrouter").length === all.length` | 三分 catalog 互斥拼接 | [E: packages/ai/test/images-models.test.ts:385] |

## Gotcha

- `models.generated.ts` 与各 `providers/<id>.models.ts` 由 `catalog/generate.ts` 写出，勿手改 [E: packages/ai/src/models.generated.ts:141] [E: packages/ai/package.json:71]。
- `getBuiltinImageModel` TypeScript 返回类型不含 `undefined`，但运行时缺失 key 会返回 `undefined` [E: packages/ai/src/providers/all.ts:74] [E: packages/ai/src/providers/all.ts:78] [I]。
- OpenRouter per-key 模型过滤（`personalizeOpenRouterCatalog`）只过滤 chat 模型，image 与 classifier 原样保留 [E: packages/ai/src/providers/openrouter-user-models.ts:47]。

## Sources

- packages/ai/src/models.generated.ts
- packages/ai/src/types.ts
- packages/ai/src/api/openrouter-chat-images.ts
- packages/ai/src/api/openrouter-images.ts
- packages/ai/src/api/openrouter-images-shared.ts
- packages/ai/src/api/pi-image.ts
- packages/ai/src/model-catalog.ts
- packages/ai/src/image-models.ts
- packages/ai/src/providers/openrouter.models.ts
- packages/ai/src/providers/openrouter.ts
- packages/ai/src/providers/openrouter-api.ts
- packages/ai/src/providers/radius.ts
- packages/ai/src/providers/radius.models.ts
- packages/ai/src/providers/radius-config.ts
- packages/ai/src/providers/all.ts
- packages/ai/catalog/generate.ts
- packages/ai/catalog/build.ts
- packages/ai/catalog/sources/openrouter.ts
- packages/ai/scripts/model-data.ts
- packages/ai/package.json
- packages/ai/test/images-models.test.ts
- packages/coding-agent/src/core/model-config.ts
- packages/coding-agent/docs/models-configuration.md

## 相关

- [subsys.ai.image-generation](../subsystems/ai/image-generation.md): 图像生成 runtime、auth 与三条图像协议。
- [subsys.ai.model-discovery](../subsystems/ai/model-discovery.md): `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` 与 chat-only 默认读取。
- [ref.ai.model-catalog](model-catalog.md): 44 个 structural shard 与 chat catalog 边界。
- [ref.ai.wire-protocol-catalog](wire-protocol-catalog.md): 11 chat + 3 image + 5 classifier API 目录。
