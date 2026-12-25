---
id: subsys.ai.model-discovery
title: 模型目录与发现
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/models.generated.ts
  - packages/ai/src/model-catalog.ts
  - packages/ai/src/models.ts
  - packages/ai/src/utils/model-operations.ts
  - packages/ai/src/providers/all.ts
  - packages/ai/src/providers/openai.models.ts
  - packages/ai/src/providers/baseten.models.ts
  - packages/ai/src/providers/openrouter.models.ts
  - packages/ai/src/providers/typesafe.models.ts
  - packages/ai/src/providers/radius.models.ts
  - packages/ai/src/providers/google-ai-ultra.models.ts
  - packages/ai/src/providers/radius.ts
  - packages/ai/src/types.ts
  - packages/ai/src/api/google-shared.ts
  - packages/ai/catalog/generate.ts
  - packages/ai/catalog/build.ts
  - packages/ai/catalog/define.ts
  - packages/ai/catalog/reasoning.ts
  - packages/ai/catalog/sources/index.ts
  - packages/ai/catalog/sources/openrouter.ts
  - packages/ai/catalog/sources/vercel-ai-gateway.ts
  - packages/ai/catalog/providers/anthropic.ts
  - packages/ai/catalog/providers/baseten.ts
  - packages/ai/catalog/providers/cloudflare-ai-gateway.ts
  - packages/ai/catalog/providers/cloudflare-workers-ai.ts
  - packages/ai/catalog/providers/deepseek.ts
  - packages/ai/catalog/providers/fireworks.ts
  - packages/ai/catalog/providers/github-copilot.ts
  - packages/ai/catalog/providers/google-ai-ultra.ts
  - packages/ai/catalog/providers/openai.ts
  - packages/ai/catalog/providers/openai-codex.ts
  - packages/ai/catalog/providers/opencode.ts
  - packages/ai/catalog/providers/opencode-go.ts
  - packages/ai/catalog/providers/openrouter.ts
  - packages/ai/catalog/providers/radius.ts
  - packages/ai/catalog/providers/typesafe.ts
  - packages/ai/catalog/providers/vercel-ai-gateway.ts
  - packages/ai/catalog/providers/xai.ts
  - packages/ai/catalog/families/google.ts
  - packages/ai/scripts/model-data.ts
  - packages/ai/scripts/check-model-data.ts
  - packages/ai/package.json
  - packages/ai/test/reasoning-options.test.ts
  - packages/ai/test/fireworks-models.test.ts
  - packages/ai/test/images-models.test.ts
  - packages/ai/test/classifier-models.test.ts
  - packages/ai/test/cloudflare-workers-ai-system-one.test.ts
symbols:
  - MODELS
  - IMAGE_MODELS
  - CLASSIFIER_MODELS
  - getBuiltinModel
  - getBuiltinImageModel
  - getBuiltinClassifierModel
  - getAllBuiltinModels
  - builtinProviders
  - builtinModels
  - calculateCost
  - flattenChatModelCatalog
  - buildCatalog
  - defineProvider
  - getEffortThinkingLevelMap
related:
  - subsys.ai.provider-registry
  - ref.ai.model-catalog
  - subsys.ai.image-generation
  - ref.ai.image-models
  - subsys.ai.classifiers
  - ref.ai.wire-protocol-catalog
  - subsys.ai.google-interactions
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `model-discovery` 是 `pi-ai` 的模型目录与生成边界：静态目录生成器已由旧单文件 `scripts/generate-models.ts` 迁入模块化的 `packages/ai/catalog/`（`generate.ts`、`build.ts`、`define.ts`、`reasoning.ts`、`providers/*`、`families/*`、`sources/*`）。generated `models.generated.ts` 聚合 **44** 个 `*.models.ts` 分片（`MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS`）；`builtinProviders()` 返回 **43** 个默认 provider（`google-ai-ultra` 需宿主显式注册）；本地 data schema 为 **v6**。

## 能回答的问题

- 新的 `packages/ai/catalog/` 四阶段构建管线（`sources/` → `providers/` → `families/` → `finalize`）如何取代旧脚本？
- `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` 44 个分片如何对齐，同一 upstream id 如何按 `type:id` 分组？
- 哪些 provider 的 classifier / image / chat 条目是硬编码或源自专属上游接口？
- `getBuiltinModel()` / `getBuiltinImageModel()` / `getBuiltinClassifierModel()` 与 runtime `Models` 的读取边界在哪？
- `calculateCost()` 如何处理阶梯定价、`cacheWrite1h`、`imageOutput` 与 `totalFromProvider`？

## 职责边界

`packages/ai/src/models.generated.ts` 由 `catalog/generate.ts` 自动生成，聚合 **44** 个 `providers/<id>.models.ts` 分片（从 `amazon-bedrock` 到 `zai-coding-cn`，新增 `google-ai-ultra` 与 `qwen-token-plan-individual-cn`），并分别导出 `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` [E: packages/ai/src/models.generated.ts:4] [E: packages/ai/src/models.generated.ts:49] [E: packages/ai/src/models.generated.ts:62] [E: packages/ai/src/models.generated.ts:82] [E: packages/ai/src/models.generated.ts:141] [E: packages/ai/src/models.generated.ts:233]。每个 shard 只导入 gitignored `./data/<provider>.json`，再经 `flattenChatModelCatalog` / `flattenImageModelCatalog` / `flattenClassifierModelCatalog` 展平 [E: packages/ai/src/providers/baseten.models.ts:4] [E: packages/ai/src/providers/baseten.models.ts:7] [E: packages/ai/src/providers/openai.models.ts:4] [E: packages/ai/src/model-catalog.ts:62] [E: packages/ai/src/model-catalog.ts:69] [E: packages/ai/src/model-catalog.ts:76]。

旧生成器脚本 `packages/ai/scripts/generate-models.ts`、`models-dev-reasoning-options.ts`、`openrouter-catalog.ts`、`openrouter-reasoning-options.ts` 均已删除并重构为 `packages/ai/catalog/` 目录；`packages/ai/package.json` 的 `generate-models`、`hydrate-model-data`、`generate-model-catalog` 全部调用 `node catalog/generate.ts` [E: packages/ai/package.json:73] [E: packages/ai/package.json:74] [E: packages/ai/package.json:75]。

`packages/ai/src/providers/all.ts` 中，`BuiltinProvider = keyof typeof MODELS`（44 个静态 key），`getBuiltinModel` / `getBuiltinImageModel` / `getBuiltinClassifierModel` 读静态聚合对象，`getAllBuiltinModels` 拼接三者 [E: packages/ai/src/providers/all.ts:55] [E: packages/ai/src/providers/all.ts:64] [E: packages/ai/src/providers/all.ts:74] [E: packages/ai/src/providers/all.ts:84] [E: packages/ai/src/providers/all.ts:127]。`builtinProviders()` 构造 **43** 个默认 runtime provider（含 `qwenTokenPlanIndividualCnProvider()` 与 `radiusProvider()`，排除需宿主 client 的 `googleAiUltraProvider(client)`）[E: packages/ai/src/providers/all.ts:49] [E: packages/ai/src/providers/all.ts:135] [E: packages/ai/src/providers/all.ts:168] [E: packages/ai/src/providers/all.ts:169]。

`packages/ai/src/models.ts` 中，未限定 type 的 `getModels()` / `getModel()` 为 chat-only；`getModelsOfType` / `getModelOfType` / `getAllModels` 跨 type [E: packages/ai/src/models.ts:478] [E: packages/ai/src/models.ts:500] [E: packages/ai/src/models.ts:522] [E: packages/ai/src/models.ts:526] [E: packages/ai/src/models.ts:530]。

## 关键文件

- `packages/ai/catalog/generate.ts`: CLI 入口，拉取上游源、调用 `buildCatalog()`、暂存并校验 `src/providers/data/`、原子替换 `.models.ts` 分片与 `models.generated.ts`，或输出 `--json-only` bundle [E: packages/ai/catalog/generate.ts:99] [E: packages/ai/catalog/generate.ts:100] [E: packages/ai/catalog/generate.ts:167] [E: packages/ai/catalog/generate.ts:273]。
- `packages/ai/catalog/build.ts`: `buildCatalog()` 编排四阶段构建、models.dev effort 规则、family 规则与默认图片 resize [E: packages/ai/catalog/build.ts:85] [E: packages/ai/catalog/build.ts:140] [E: packages/ai/catalog/build.ts:144] [E: packages/ai/catalog/build.ts:154]。
- `packages/ai/catalog/define.ts`: `defineProvider()`、`modelsDevModels()`、`modelsDevClassifiers()`、`mergeCompat()`、`mergeThinking()`、`withInputLimits()`、`addMissing()` [E: packages/ai/catalog/define.ts:54] [E: packages/ai/catalog/define.ts:107] [E: packages/ai/catalog/define.ts:147]。
- `packages/ai/catalog/reasoning.ts`: `getEffortThinkingLevelMap()` 仅从 verified `effort` 值构建 `ThinkingLevelMap` [E: packages/ai/catalog/reasoning.ts:11] [E: packages/ai/catalog/reasoning.ts:12] [E: packages/ai/catalog/reasoning.ts:18]。
- `packages/ai/catalog/sources/{index,models-dev,openrouter,vercel-ai-gateway}.ts`: 拉取 models.dev v2、models.dev decisions、NVIDIA NIM、OpenRouter（含 image/decisions 列表）、Vercel AI Gateway 与 Radius `/v1/config` [E: packages/ai/catalog/sources/index.ts:72] [E: packages/ai/catalog/sources/index.ts:84] [E: packages/ai/catalog/sources/index.ts:89] [E: packages/ai/catalog/sources/index.ts:94] [E: packages/ai/catalog/sources/index.ts:98] [E: packages/ai/catalog/sources/index.ts:103] [E: packages/ai/catalog/sources/index.ts:104]。
- `packages/ai/scripts/model-data.ts`: `MODEL_DATA_SCHEMA_VERSION = 6`，以 `` `${model.type}:${model.id}` `` 按 `model.api` 分组并校验 manifest hash [E: packages/ai/scripts/model-data.ts:5] [E: packages/ai/scripts/model-data.ts:313] [E: packages/ai/scripts/model-data.ts:321]。
- `packages/ai/src/model-catalog.ts`: 按 API group 推导字面量类型并 flatten 回裸 model id map [E: packages/ai/src/model-catalog.ts:53] [E: packages/ai/src/model-catalog.ts:62] [E: packages/ai/src/model-catalog.ts:69] [E: packages/ai/src/model-catalog.ts:76]。

## 数据模型

`BaseModel` / `Model` / `ImageModel` / `ClassifierModel` 均定义在 `packages/ai/src/types.ts`：`Model.type` 可选（缺省视为 `"chat"`），`getModelType()` 返回 `model.type ?? "chat"`，`ImageModel` 强制 `type: "image"`，`ClassifierModel` 强制 `type: "classifier"` [E: packages/ai/src/types.ts:879] [E: packages/ai/src/types.ts:901] [E: packages/ai/src/types.ts:907] [E: packages/ai/src/types.ts:939] [E: packages/ai/src/types.ts:940] [E: packages/ai/src/types.ts:946] [E: packages/ai/src/types.ts:947] [E: packages/ai/src/utils/model-operations.ts:18] [E: packages/ai/src/utils/model-operations.ts:19]。

在 `src/providers/data/<provider>.json` 中，模型以 `` `${model.type}:${model.id}` `` 为键按 `model.api` 分组；展平到 `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` 时去掉 type 前缀，因此同一 upstream id 可在 chat 与 image/classifier 各自 bucket 中共存 [E: packages/ai/scripts/model-data.ts:321] [E: packages/ai/src/model-catalog.ts:56] [E: packages/ai/test/images-models.test.ts:409] [E: packages/ai/test/images-models.test.ts:410] [E: packages/ai/test/images-models.test.ts:412]。OpenRouter `google/gemini-3-pro-image` 的 image 行现为 `api: "openrouter-chat-images"` [E: packages/ai/test/images-models.test.ts:412]。

## 控制流

### 模块化生成管线（`catalog/build.ts`）

1. `loadCatalogSources(strict)` 顶层按顺序 `await load(...)` 拉取 models.dev v2、models.dev decisions、NVIDIA NIM、OpenRouter（默认列表 + `?output_modalities=image` + `?output_modalities=decisions`，OpenRouter 内部三列表经 `Promise.all` 并行拉取）、Vercel AI Gateway 与 Radius 公共配置 [E: packages/ai/catalog/sources/index.ts:72] [E: packages/ai/catalog/sources/index.ts:84] [E: packages/ai/catalog/sources/index.ts:89] [E: packages/ai/catalog/sources/index.ts:95] [E: packages/ai/catalog/sources/index.ts:97] [E: packages/ai/catalog/sources/index.ts:103] [E: packages/ai/catalog/sources/index.ts:104] [E: packages/ai/catalog/sources/openrouter.ts:144] [E: packages/ai/catalog/sources/openrouter.ts:145] [E: packages/ai/catalog/sources/openrouter.ts:146] [E: packages/ai/catalog/sources/openrouter.ts:147] [E: packages/ai/catalog/sources/openrouter.ts:148]。
2. 第一阶段：对每个 `ProviderDefinition` 运行 `models(ctx)`（可经 `ctx.providerModels(id)` 派生自其他 provider 并做循环依赖检测），按 `id` 去重（首个源胜出）[E: packages/ai/catalog/build.ts:96] [E: packages/ai/catalog/build.ts:110] [E: packages/ai/catalog/build.ts:129]。
3. 第二阶段：合并 `definition.compat` 默认值、DeepSeek compat 规则、`applyModelsDevEffort()`（仅对原生传 effort 的 adapter：Anthropic `forceAdaptiveThinking`、OpenAI/Azure/Codex Responses、OpenAI-thinkingFormat Completions），以及 `families/{openai,anthropic,deepseek,google}.ts` 共享规则 [E: packages/ai/catalog/build.ts:53] [E: packages/ai/catalog/build.ts:57] [E: packages/ai/catalog/build.ts:64] [E: packages/ai/catalog/build.ts:140] [E: packages/ai/catalog/build.ts:141] [E: packages/ai/catalog/build.ts:142]。
4. 第三阶段：运行 `definition.finalize(model, ctx)`（provider 专属覆盖优先于共享规则），删除空 `compat`，并为含 `"image"` 输入的模型填充默认 resize 限额（2000×2000 / 4.5 MiB / jpeg 80）[E: packages/ai/catalog/build.ts:31] [E: packages/ai/catalog/build.ts:35] [E: packages/ai/catalog/build.ts:149] [E: packages/ai/catalog/build.ts:152]。
5. 第四阶段：运行 `definition.finalizeAll(chat, ctx)`（如 Anthropic `allowedFallbackModels`），并分别调用 `definition.images?.(ctx)`（同样补默认 resize）与 `definition.classifiers?.(ctx)` [E: packages/ai/catalog/build.ts:154] [E: packages/ai/catalog/build.ts:156] [E: packages/ai/catalog/build.ts:158]。
6. `catalog/generate.ts` 暂存并按 Schema v6 校验 `src/providers/data/`，写入 `.models.ts` 分片与 `models.generated.ts`，再原子替换数据目录；失败时回滚 [E: packages/ai/catalog/generate.ts:167] [E: packages/ai/catalog/generate.ts:245] [E: packages/ai/catalog/generate.ts:252]。

### 关键 provider 规则（`catalog/providers/*.ts`）

- **OpenRouter**: `buildOpenRouterCatalog()` 对 image 列表依据 `endpoints` 区分 `openrouter-images`（含 `/api/v1/images` 且不含 `/api/v1/chat/completions`）与 `openrouter-chat-images`；`decisionListed` 生成 `typesafe-system-one` 且显式 `compat: { imageInput: "state-image-urls", sendImageOptInHeader: false }`；`getOpenRouterThinkingLevelMap()` 复用 `getEffortThinkingLevelMap()`，在 `mandatory === true` 时置 `off: null`，否则（`mandatory !== true`）置 `off: "none"` [E: packages/ai/catalog/sources/openrouter.ts:15] [E: packages/ai/catalog/sources/openrouter.ts:23] [E: packages/ai/catalog/sources/openrouter.ts:25] [E: packages/ai/catalog/sources/openrouter.ts:96] [E: packages/ai/catalog/sources/openrouter.ts:102] [E: packages/ai/catalog/sources/openrouter.ts:129]。
- **Google family**: `googleThinkingLevels()` 在无 effort map 时为 Gemma 4 提供 `{ off: null, minimal: "MINIMAL", low: null, medium: null, high: "HIGH" }`；`applyGoogleFamilyRules()` 推导 `thinkingConfig`、`requiresToolCallId` 与 `supportsStrictMode` [E: packages/ai/catalog/families/google.ts:17] [E: packages/ai/catalog/families/google.ts:23] [E: packages/ai/catalog/families/google.ts:36] [E: packages/ai/catalog/families/google.ts:41] [E: packages/ai/catalog/families/google.ts:43]。
- **Google AI Ultra**: 固定 5 个 `google-interactions` 模型（`gemini-helium`、`gemini-4-hydrogen`、`gemini-4-neon`、`gemini-4-carbon`、`gemini-3.5-flash-lite`），无模型列表接口 [E: packages/ai/catalog/providers/google-ai-ultra.ts:46] [E: packages/ai/catalog/providers/google-ai-ultra.ts:50]。
- **xAI**: 走 `openai-responses` 并排除 `grok-4.20-0309-non-reasoning` / `grok-4.20-0309-reasoning`；无 verified effort map 时将 `off` / `minimal` 设为 `null` [E: packages/ai/catalog/providers/xai.ts:4] [E: packages/ai/catalog/providers/xai.ts:10] [E: packages/ai/catalog/providers/xai.ts:19]。
- **Cloudflare AI Gateway**: `workers-ai` 上游保留 `workers-ai/${modelId}` 并镜像 `cloudflare-workers-ai` 补齐缺失行，走 `openai-completions` + `sendSessionAffinityHeaders: true` [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:41] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:62] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:65]。
- **Cloudflare Workers AI classifiers**: Clef 系列（`clef-2`、`clef`、`clef-flash`、`clef-omni`）现由 `modelsDevClassifiers()` 拉取（`protocol: "workers-ai-run"`，`compat: { imageInput: "images" }`，并按表补充 `maxPerRequest`）；`typesafe/jev` 与 `typesafe/jev-1.14.0` 仍硬编码（`input: ["text", "image"]`、`cost.input: 0.042`、`compat: { imageInput: "assets" }`）[E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:10] [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:24] [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:34] [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:43] [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:48]。
- **Anthropic**: `ALLOWED_FALLBACK_MODELS` 映射 `claude-fable-5` / `claude-fable-5-2` → `["claude-opus-4-8", "claude-opus-5"]` 与 `claude-opus-5` → `["claude-opus-4-8"]`，在 `finalizeAll` 写入 `compat.allowedFallbackModels` [E: packages/ai/catalog/providers/anthropic.ts:11] [E: packages/ai/catalog/providers/anthropic.ts:12] [E: packages/ai/catalog/providers/anthropic.ts:13] [E: packages/ai/catalog/providers/anthropic.ts:14] [E: packages/ai/catalog/providers/anthropic.ts:95]。
- **Fireworks**: id 含 `glm-` 或 `kimi-k3` 的走 `openai-completions`，其余走 `anthropic-messages`；effort 模型与 fallback 集合（`qwen3p8-max`、`qwen3p8-2p4t-a95b`）设 `forceAdaptiveThinking: true`；`glm-5p2` 去掉 `minimal`/`low`/`medium`，`kimi-k3` 去掉 `medium` [E: packages/ai/catalog/providers/fireworks.ts:31] [E: packages/ai/catalog/providers/fireworks.ts:44] [E: packages/ai/catalog/providers/fireworks.ts:54] [E: packages/ai/catalog/providers/fireworks.ts:78] [E: packages/ai/catalog/providers/fireworks.ts:81]。
- **GitHub Copilot**: Claude 4.x/5.x 走 `anthropic-messages`，`gpt-*` / `grok-` / `oswe` / `mai-` 走 `openai-responses`，其余走 `openai-completions`；classifiers 硬编码 `gpt-6-luna-decisions`（`openai-decisions`）与 `microsoft-decision-1`（`typesafe-system-one`）[E: packages/ai/catalog/providers/github-copilot.ts:59] [E: packages/ai/catalog/providers/github-copilot.ts:60] [E: packages/ai/catalog/providers/github-copilot.ts:83] [E: packages/ai/catalog/providers/github-copilot.ts:99] [E: packages/ai/catalog/providers/github-copilot.ts:139]。
- **DeepSeek**: 硬编码 `deepseek-flash`（DeepSeek V4.1 Flash，`input: ["text", "image"]`，cost 0.3/1.2/0.006）与 `deepseek-v4-pro`（text-only，cost 1.32/3.96/0.044）[E: packages/ai/catalog/providers/deepseek.ts:10] [E: packages/ai/catalog/providers/deepseek.ts:24]。
- **OpenAI / OpenAI Codex**: OpenAI 硬编码 `gpt-6-luna`（`openai-decisions`，`contextWindow: 922000`）；Codex 显式数组含 11 个 `openai-codex-responses` 模型（`gpt-6.3-astra` 至 `gpt-5.6-terra`，已无 `gpt-5.5` 与 `gpt-5.3-codex-spark`）[E: packages/ai/catalog/providers/openai.ts:66] [E: packages/ai/catalog/providers/openai-codex.ts:16] [E: packages/ai/catalog/providers/openai-codex.ts:19] [E: packages/ai/catalog/providers/openai-codex.ts:29]。
- **TypeSafe / Baseten / OpenCode / OpenCode Go / Vercel AI Gateway / Radius**: TypeSafe 读 `modelsDevDecisions["typesafe/jev-latest"]` 并设 `input: ["text", "image"]`、`compat: { imageInput: "assets", sendImageOptInHeader: true }` [E: packages/ai/catalog/providers/typesafe.ts:7] [E: packages/ai/catalog/providers/typesafe.ts:23] [E: packages/ai/catalog/providers/typesafe.ts:28]；Baseten、OpenCode Zen、OpenCode Go 均经 `modelsDevClassifiers(..., { protocol: "systemone", compat: { imageInput: "state-image-urls", sendImageOptInHeader: false } })` [E: packages/ai/catalog/providers/baseten.ts:89] [E: packages/ai/catalog/providers/opencode.ts:162] [E: packages/ai/catalog/providers/opencode-go.ts:7]；Vercel AI Gateway 将 `type === "evaluation"` 映射为 `typesafe-system-one` [E: packages/ai/catalog/sources/vercel-ai-gateway.ts:102]；Radius 拉取公共 `/v1/config` 填充三类模型 [E: packages/ai/catalog/providers/radius.ts:4] [E: packages/ai/catalog/providers/radius.ts:6]。

### Runtime 查找与计费

`calculateCost(model, usage)` 依据 `input + cacheRead + cacheWrite` 选择最高命中 `inputTokensAbove` 的定价档位，处理 Anthropic 2x `cacheWrite1h` 与 image 模型 `imageOutput` 计价（缺失 `imageOutput` 拆分时保守按全部 `output` 计入图像价），最终置 `usage.cost.totalFromProvider = false` [E: packages/ai/src/models.ts:1337] [E: packages/ai/src/models.ts:1353] [E: packages/ai/src/models.ts:1354] [E: packages/ai/src/models.ts:1360]。

`hasApi(model, api)` 仅对 chat 模型且 `model.api === api` 返回 `true` [E: packages/ai/src/models.ts:1333] [E: packages/ai/src/models.ts:1334]。`getSupportedThinkingLevels()` 仅在 `thinkingLevelMap` 显式提供映射时报告 `xhigh` / `max` [E: packages/ai/src/models.ts:1364] [E: packages/ai/src/models.ts:1366] [E: packages/ai/src/models.ts:1369]。

## 设计动机与权衡

- 模块化 `catalog/` 将"上游来源拉取"（`sources/`）、"provider 映射"（`providers/`）与"跨 host 模型家族事实"（`families/`）解耦，替代数千行单文件脚本 [E: packages/ai/catalog/build.ts:85]。
- 未限定 type 的读取保持 chat-only，防止 `type: "image"` / `"classifier"` 混入对话选择器 [E: packages/ai/src/models.ts:478] [E: packages/ai/test/images-models.test.ts:375] [E: packages/ai/test/classifier-models.test.ts:212]。
- `getEffortThinkingLevelMap()` 仅认 verified `effort` 值，不从裸 `toggle` / `budget_tokens` / `null` / `"default"` 推导级别表 [E: packages/ai/catalog/reasoning.ts:12] [E: packages/ai/test/reasoning-options.test.ts:32] [E: packages/ai/test/reasoning-options.test.ts:33] [E: packages/ai/test/reasoning-options.test.ts:34]。

## Gotcha

- `models.generated.ts`、`*.models.ts` 与 ignored `src/providers/data/*.json` 是耦合产物；`build:offline` 先跑 `check:model-data` 再把 `src/providers/data` 复制进 `dist` [E: packages/ai/package.json:76] [E: packages/ai/package.json:78]。
- `getBuiltinModel()` / `getBuiltinImageModel()` / `getBuiltinClassifierModel()` 的 TypeScript 返回类型不含 `undefined`，但实现是可选下标加 cast [E: packages/ai/src/providers/all.ts:68] [E: packages/ai/src/providers/all.ts:78] [E: packages/ai/src/providers/all.ts:91]。
- `llama-cpp-classify` 不进入 44 个静态 shard，由 coding-agent llama.cpp 扩展在运行时动态合成 [E: packages/ai/src/types.ts:89] [E: packages/ai/src/models.generated.ts:277]。
- gitignored JSON 不在仓库 checkout 中，具体展平后的模型数量需绑定发布制品与生成快照，不能仅靠 44 个 bucket 推断 [I]。

## 跨包边界

[subsys.ai.provider-registry](provider-registry.md) 负责 runtime provider membership（43 个默认 + `googleAiUltraProvider`）；[subsys.ai.model-catalog-publication](model-catalog-publication.md) 负责生成 JSON bundle、兼容版本检查、R2 发布与 Nix catalog pin。

[subsys.ai.image-generation](image-generation.md) 与 [subsys.ai.classifiers](classifiers.md) 分别覆盖 `generateImages()` 与 `classify()` 协议实现。

## Sources

- packages/ai/src/models.generated.ts
- packages/ai/src/model-catalog.ts
- packages/ai/src/models.ts
- packages/ai/src/utils/model-operations.ts
- packages/ai/src/providers/all.ts
- packages/ai/src/providers/openai.models.ts
- packages/ai/src/providers/baseten.models.ts
- packages/ai/src/providers/openrouter.models.ts
- packages/ai/src/providers/typesafe.models.ts
- packages/ai/src/providers/radius.models.ts
- packages/ai/src/providers/google-ai-ultra.models.ts
- packages/ai/src/providers/radius.ts
- packages/ai/src/types.ts
- packages/ai/src/api/google-shared.ts
- packages/ai/catalog/generate.ts
- packages/ai/catalog/build.ts
- packages/ai/catalog/define.ts
- packages/ai/catalog/reasoning.ts
- packages/ai/catalog/sources/index.ts
- packages/ai/catalog/sources/openrouter.ts
- packages/ai/catalog/sources/vercel-ai-gateway.ts
- packages/ai/catalog/providers/anthropic.ts
- packages/ai/catalog/providers/baseten.ts
- packages/ai/catalog/providers/cloudflare-ai-gateway.ts
- packages/ai/catalog/providers/cloudflare-workers-ai.ts
- packages/ai/catalog/providers/deepseek.ts
- packages/ai/catalog/providers/fireworks.ts
- packages/ai/catalog/providers/github-copilot.ts
- packages/ai/catalog/providers/google-ai-ultra.ts
- packages/ai/catalog/providers/openai.ts
- packages/ai/catalog/providers/openai-codex.ts
- packages/ai/catalog/providers/opencode.ts
- packages/ai/catalog/providers/opencode-go.ts
- packages/ai/catalog/providers/openrouter.ts
- packages/ai/catalog/providers/radius.ts
- packages/ai/catalog/providers/typesafe.ts
- packages/ai/catalog/providers/vercel-ai-gateway.ts
- packages/ai/catalog/providers/xai.ts
- packages/ai/catalog/families/google.ts
- packages/ai/scripts/model-data.ts
- packages/ai/scripts/check-model-data.ts
- packages/ai/package.json
- packages/ai/test/reasoning-options.test.ts
- packages/ai/test/fireworks-models.test.ts
- packages/ai/test/images-models.test.ts
- packages/ai/test/classifier-models.test.ts
- packages/ai/test/cloudflare-workers-ai-system-one.test.ts

## 相关

- [subsys.ai.provider-registry](provider-registry.md): provider factory registry 与 runtime membership。
- [ref.ai.model-catalog](../../reference/model-catalog.md): generated chat catalog 结构。
- [subsys.ai.image-generation](image-generation.md): `Models.generateImages()` 与 `type: "image"`。
- [ref.ai.image-models](../../reference/image-models.md): `IMAGE_MODELS` 结构 catalog。
- [subsys.ai.classifiers](classifiers.md): 5 个 `KnownClassifierApi` 与 `classify()` 分派。
- [ref.ai.wire-protocol-catalog](../../reference/wire-protocol-catalog.md): 19 个 wire 协议 key。
- [subsys.ai.google-interactions](google-interactions.md): Google AI Ultra 与 `google-interactions` 协议。
