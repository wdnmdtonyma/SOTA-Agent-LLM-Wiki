---
id: subsys.ai.classifiers
title: 结构化分类器（System One / OpenAI Decisions / Pi Decision / llama.cpp）
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/types.ts
  - packages/ai/src/models.ts
  - packages/ai/src/utils/model-operations.ts
  - packages/ai/src/api/classifier-shared.ts
  - packages/ai/src/api/json-request.ts
  - packages/ai/src/api/system-one-shared.ts
  - packages/ai/src/api/typesafe-system-one.ts
  - packages/ai/src/api/typesafe-system-one.lazy.ts
  - packages/ai/src/api/cloudflare-workers-ai-system-one.ts
  - packages/ai/src/api/cloudflare-workers-ai-system-one.lazy.ts
  - packages/ai/src/api/llama-cpp-classify.ts
  - packages/ai/src/api/llama-cpp-classify.lazy.ts
  - packages/ai/src/api/openai-decisions.ts
  - packages/ai/src/api/openai-decisions.lazy.ts
  - packages/ai/src/api/pi-decision.ts
  - packages/ai/src/api/pi-decision.lazy.ts
  - packages/ai/src/api/cloudflare.ts
  - packages/ai/src/utils/openrouter-cost.ts
  - packages/ai/src/providers/typesafe.ts
  - packages/ai/src/providers/typesafe.models.ts
  - packages/ai/src/providers/openrouter.ts
  - packages/ai/src/providers/opencode.ts
  - packages/ai/src/providers/opencode-go.ts
  - packages/ai/src/providers/baseten.ts
  - packages/ai/src/providers/openai.ts
  - packages/ai/src/providers/github-copilot.ts
  - packages/ai/src/providers/vercel-ai-gateway.ts
  - packages/ai/src/providers/cloudflare-workers-ai.ts
  - packages/ai/src/providers/cloudflare-stream.ts
  - packages/ai/src/providers/radius.ts
  - packages/ai/src/providers/classifiers/register-builtins.ts
  - packages/ai/src/providers/all.ts
  - packages/ai/src/models.generated.ts
  - packages/ai/catalog/providers/typesafe.ts
  - packages/ai/catalog/providers/baseten.ts
  - packages/ai/catalog/providers/opencode.ts
  - packages/ai/catalog/providers/opencode-go.ts
  - packages/ai/catalog/providers/openai.ts
  - packages/ai/catalog/providers/github-copilot.ts
  - packages/ai/catalog/providers/cloudflare-workers-ai.ts
  - packages/ai/catalog/sources/openrouter.ts
  - packages/ai/catalog/sources/vercel-ai-gateway.ts
  - packages/ai/test/classifier-models.test.ts
  - packages/ai/test/cloudflare-workers-ai-system-one.test.ts
  - packages/ai/test/llama-cpp-classify.test.ts
  - packages/coding-agent/src/extensions/llama/provider.ts
symbols:
  - KnownClassifierApi
  - ClassifierModel
  - ProviderClassifier
  - ClassifierContext
  - ClassifierResult
  - classifySystemOne
  - llamaCppClassifyApi
  - openAIDecisionsApi
  - piDecisionApi
  - typesafeProvider
related:
  - subsys.ai.model-discovery
  - subsys.ai.image-generation
  - subsys.ai.provider-registry
  - subsys.ai.pi-messages
  - ref.ai.model-catalog
  - ref.ai.wire-protocol-catalog
  - subsys.ai.lazy-loading
  - subsys.ai.wire-protocol-dispatch
  - subsys.coding-agent.model-registry
  - surface.providers.llama-cpp
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.classifiers` 描述 `pi-ai` 的结构化分类器 runtime：`ClassifierModel` 必有 `type: "classifier"`，经 `Models.classify()` 校验模型类型、图像输入能力与 provider auth 后按 `model.api` 分派。`KnownClassifierApi` 现含 **5** 个 key：`typesafe-system-one`、`cloudflare-workers-ai-system-one`、`llama-cpp-classify`、`openai-decisions` 与 `pi-decision`。

## 能回答的问题

- 5 个 `KnownClassifierApi` 各自对应的 wire 端点、问题映射与图像输入格式是什么？
- `ClassifierContext.images` 与 `ClassifierResult.responseId` / `usage.cost.totalFromProvider` 如何工作？
- OpenRouter / OpenCode Zen & Go / Baseten / Vercel AI Gateway / GitHub Copilot / Radius 各自绑定了哪些分类器协议？
- Cloudflare Workers AI 上 Clef（`clef-2` / `clef` / `clef-flash` / `clef-omni`）与 `typesafe/jev` / `typesafe/jev-1.14.0` 的信封及图像格式差在哪？
- `llama.cpp` 如何区分原生 decision 模型（走 `typesafe-system-one`）与普通 chat 模型回退（走 `llama-cpp-classify`）？

## 职责边界

`ClassifierModel` 扩展 `BaseModel`，强制 `type: "classifier"` 并带 `contextWindow` 与可选 `compat`（仅 `typesafe-system-one` / `cloudflare-workers-ai-system-one` 接受 `SystemOneCompat`）[E: packages/ai/src/types.ts:946] [E: packages/ai/src/types.ts:947] [E: packages/ai/src/types.ts:950]。

`KnownClassifierApi` 包含 5 个成员：`"typesafe-system-one" | "cloudflare-workers-ai-system-one" | "llama-cpp-classify" | "openai-decisions" | "pi-decision"`；开放类型 `ClassifierApi` 允许自定义字符串 [E: packages/ai/src/types.ts:86] [E: packages/ai/src/types.ts:93]。`registerBuiltInClassifierApiProviders()` 通过 `satisfies Record<KnownClassifierApi, ProviderClassifier>` 确保全部 5 个均在全局 registry 懒注册 [E: packages/ai/src/providers/classifiers/register-builtins.ts:10] [E: packages/ai/src/providers/classifiers/register-builtins.ts:16] [E: packages/ai/src/providers/classifiers/register-builtins.ts:18]。

`ProviderClassifier` 的唯一方法是 `classify(model, context, options?) => Promise<ClassifierResult>` [E: packages/ai/src/types.ts:367] [E: packages/ai/src/types.ts:368]。`ClassifierOptions` 支持 `temperature` 与 `sessionId` [E: packages/ai/src/types.ts:375] [E: packages/ai/src/types.ts:381] [E: packages/ai/src/types.ts:383]。

## 关键文件

- `packages/ai/src/types.ts`: `KnownClassifierApi`、`ClassifierContext`（含 `images`）、`ClassifierResult`（含 `responseId` / `usage`）、`ClassifierModel` [E: packages/ai/src/types.ts:86] [E: packages/ai/src/types.ts:734] [E: packages/ai/src/types.ts:740] [E: packages/ai/src/types.ts:765] [E: packages/ai/src/types.ts:776] [E: packages/ai/src/types.ts:946]。
- `packages/ai/src/models.ts`: `Models.classify()`（含 `assertClassifierInputSupported`）与 `createProvider({ classifiers })` [E: packages/ai/src/models.ts:394] [E: packages/ai/src/models.ts:1077] [E: packages/ai/src/models.ts:1083] [E: packages/ai/src/models.ts:1084] [E: packages/ai/src/models.ts:1306]。
- `packages/ai/src/api/classifier-shared.ts`: `postClassifierRequest()`（复用 `postJsonRequest`）、`parseClassifierUsage()`（拆出 `cached_tokens` 与 `cache_write_tokens`）[E: packages/ai/src/api/classifier-shared.ts:22] [E: packages/ai/src/api/classifier-shared.ts:43] [E: packages/ai/src/api/classifier-shared.ts:48]。
- `packages/ai/src/api/system-one-shared.ts`: `classifySystemOne()`、`bool`↔`noul` 映射、三种图像编码（`assets` / `images` / `state-image-urls`）、`responseId` 提取与 OpenRouter 真实账单计费 [E: packages/ai/src/api/system-one-shared.ts:53] [E: packages/ai/src/api/system-one-shared.ts:179] [E: packages/ai/src/api/system-one-shared.ts:192] [E: packages/ai/src/api/system-one-shared.ts:230] [E: packages/ai/src/api/system-one-shared.ts:235]。
- `packages/ai/src/api/typesafe-system-one.ts`: TypeSafe / OpenRouter / OpenCode Zen & Go / Baseten / Vercel AI Gateway / GitHub Copilot / llama.cpp 原生 decision 共用的 System One transport [E: packages/ai/src/api/typesafe-system-one.ts:16] [E: packages/ai/src/api/typesafe-system-one.ts:23]。
- `packages/ai/src/api/cloudflare-workers-ai-system-one.ts`: Workers AI REST envelope，同时解析 Jev run record 与 Clef 直出 [E: packages/ai/src/api/cloudflare-workers-ai-system-one.ts:31] [E: packages/ai/src/api/cloudflare-workers-ai-system-one.ts:45] [E: packages/ai/src/api/cloudflare-workers-ai-system-one.ts:46]。
- `packages/ai/src/api/openai-decisions.ts`: `POST /v1/decisions` 实现（`bool`→`predicate`、`input_image`、最多 128 图、HTTP 504 不重试）[E: packages/ai/src/api/openai-decisions.ts:33] [E: packages/ai/src/api/openai-decisions.ts:151] [E: packages/ai/src/api/openai-decisions.ts:162] [E: packages/ai/src/api/openai-decisions.ts:175]。
- `packages/ai/src/api/pi-decision.ts`: Pi 自有 `POST <baseUrl>/decision` 协议（Radius 使用），严格校验概率/置信度范围 `[0, 1]` 与 score 范围 [E: packages/ai/src/api/pi-decision.ts:47] [E: packages/ai/src/api/pi-decision.ts:111] [E: packages/ai/src/api/pi-decision.ts:127] [E: packages/ai/src/api/pi-decision.ts:139]。
- `packages/ai/src/api/llama-cpp-classify.ts`: llama-server `/tokenize` + `/apply-template` + `/completion` next-token 标签概率读出（不支持图像输入）[E: packages/ai/src/api/llama-cpp-classify.ts:427] [E: packages/ai/src/api/llama-cpp-classify.ts:439]。

## 数据模型

`ClassifierContext` 包含 `state: JsonObject`、可选 `images?: ImageContent[]`（仅 `model.input` 含 `"image"` 的模型接受）与 `questions: Record<string, ClassifierQuestion>` [E: packages/ai/src/types.ts:734] [E: packages/ai/src/types.ts:735] [E: packages/ai/src/types.ts:740] [E: packages/ai/src/types.ts:741]。三种问题为 `choice`、`score`、`bool` [E: packages/ai/src/types.ts:714] [E: packages/ai/src/types.ts:720] [E: packages/ai/src/types.ts:726] [E: packages/ai/src/types.ts:732]。

`ClassifierResult` 除 `answers`、`stopReason`（`"stop" | "error" | "aborted"`）、`errorMessage`、`timestamp` 外，还包含可选 `usage`（OpenRouter 报告真实费用时会设置 `cost.totalFromProvider = true`）与可选 `responseId`（如 OpenRouter 生成 ID 或 `pi-decision` 返回的 ID）[E: packages/ai/src/types.ts:765] [E: packages/ai/src/types.ts:774] [E: packages/ai/src/types.ts:776] [E: packages/ai/src/api/system-one-shared.ts:230] [E: packages/ai/src/api/system-one-shared.ts:235] [E: packages/ai/src/api/pi-decision.ts:139] [E: packages/ai/src/utils/openrouter-cost.ts:35]。

## 控制流

1. `Models.classify()` 先执行 `assertClassifierModel(model)` 与 `assertClassifierInputSupported(model, context)`；若传入非 classifier 模型或向不支持 `"image"` 的模型传入 `images`，均被捕获并返回 `stopReason: "error"` 的 `ClassifierResult`（never reject）[E: packages/ai/src/models.ts:1077] [E: packages/ai/src/models.ts:1083] [E: packages/ai/src/models.ts:1084] [E: packages/ai/src/models.ts:1092] [E: packages/ai/src/utils/model-operations.ts:39] [E: packages/ai/src/utils/model-operations.ts:46] [E: packages/ai/test/classifier-models.test.ts:197] [E: packages/ai/test/classifier-models.test.ts:253]。
2. `requireProvider(model)` 查找拥有方并验证 `provider.classify` 存在，`applyAuth()` 合并鉴权与 `baseUrl` [E: packages/ai/src/models.ts:1085] [E: packages/ai/src/models.ts:1089]。
3. `createProvider()` 若 `classifiers` map 非空则挂 `provider.classify`，按 `model.api` 派发，缺失实现返回 `classifierErrorResult` [E: packages/ai/src/models.ts:1306] [E: packages/ai/src/models.ts:1307] [E: packages/ai/src/models.ts:1309]。
4. System One、`openai-decisions` 与 `pi-decision` 均经 `postClassifierRequest()` → `postJsonRequest()` 发送带 bearer auth、`onPayload`、`onResponse`、`timeoutMs` 与 `retryProviderRequest` 的 JSON POST [E: packages/ai/src/api/classifier-shared.ts:22] [E: packages/ai/src/api/json-request.ts:44] [E: packages/ai/src/api/json-request.ts:75]。
5. `llama-cpp-classify` 不走 `postClassifierRequest()`：直接调用 llama-server 根路径的 `/tokenize`、`/apply-template`（`enable_thinking: false`）与 `/completion`（`n_predict: 1`、`post_sampling_probs: false`、`cache_prompt: true`），并仅在 `/completion` 触发 `onPayload` / `onResponse` [E: packages/ai/src/api/llama-cpp-classify.ts:96] [E: packages/ai/src/api/llama-cpp-classify.ts:231] [E: packages/ai/src/api/llama-cpp-classify.ts:290] [E: packages/ai/src/api/llama-cpp-classify.ts:349] [E: packages/ai/src/api/llama-cpp-classify.ts:373] [E: packages/ai/src/api/llama-cpp-classify.ts:375]。

## 协议与 provider 绑定全览

### `typesafe-system-one` 家族

`SystemOneCompat.imageInput` 支持三种 wire 形态，均集中处理于 `addImages()` [E: packages/ai/src/api/system-one-shared.ts:131] [E: packages/ai/src/api/system-one-shared.ts:146] [E: packages/ai/src/api/system-one-shared.ts:155] [E: packages/ai/src/api/system-one-shared.ts:166]：

- `assets`: TypeSafe 的 `assets` 映射（仅 PNG/JPEG），并把 `<image-n>` 名称前置到 `state` 数组；TypeSafe 直连默认需发送 `TypeSafe-Danger-Zone-Images: true` 请求头 [E: packages/ai/src/api/system-one-shared.ts:59] [E: packages/ai/src/api/typesafe-system-one.ts:22] [E: packages/ai/catalog/providers/typesafe.ts:28]。
- `state-image-urls`: 在 `state` 前置 `{ type: "image_url", image_url: { url } }` 数据 URL（OpenRouter 会静默丢弃 `assets`，必须用此形式）[E: packages/ai/src/api/system-one-shared.ts:155] [E: packages/ai/catalog/sources/openrouter.ts:129]。
- `images`: Clef 扩展字段 `images: string[]`（PNG/JPEG/WebP 数据 URL，受 `inputLimits.images.maxPerRequest` 限制）[E: packages/ai/src/api/system-one-shared.ts:142] [E: packages/ai/src/api/system-one-shared.ts:146]。

共享 `typesafe-system-one` 的 provider：

- **TypeSafe**: `typesafeProvider()` 仅挂 `TYPESAFE_CLASSIFIER_MODELS`（`jev-latest`，`input: ["text", "image"]`，`assets` + opt-in header）[E: packages/ai/src/providers/typesafe.ts:6] [E: packages/ai/src/providers/typesafe.ts:13] [E: packages/ai/catalog/providers/typesafe.ts:15] [E: packages/ai/catalog/providers/typesafe.ts:23]。
- **OpenRouter**: `OPENROUTER_CLASSIFIER_MODELS`（`?output_modalities=decisions`），显式 `imageInput: "state-image-urls"`，保留 `responseId` 与 OpenRouter 报告费用 [E: packages/ai/src/providers/openrouter.ts:41] [E: packages/ai/catalog/sources/openrouter.ts:129] [E: packages/ai/test/classifier-models.test.ts:457]。
- **OpenCode Zen / OpenCode Go**: 均通过 `opencodeClassifiers()` 从 models.dev `systemone` 生成，分别打向 `https://opencode.ai/inference/systemone/v1/systemone`（如 `jev-1.13`）与 `https://opencode.ai/inference/go/systemone/v1/systemone`（如 `jev-1.14`），采用 `state-image-urls` [E: packages/ai/src/providers/opencode.ts:26] [E: packages/ai/src/providers/opencode-go.ts:26] [E: packages/ai/catalog/providers/opencode.ts:162] [E: packages/ai/catalog/providers/opencode.ts:165] [E: packages/ai/test/classifier-models.test.ts:218] [E: packages/ai/test/classifier-models.test.ts:219]。
- **Baseten**: `basetenProvider()` 现挂载 `BASETEN_CLASSIFIER_MODELS` 至 `/v1/systemone`，采用 `state-image-urls` [E: packages/ai/src/providers/baseten.ts:13] [E: packages/ai/src/providers/baseten.ts:16] [E: packages/ai/catalog/providers/baseten.ts:89] [E: packages/ai/catalog/providers/baseten.ts:91]。
- **Vercel AI Gateway**: `type === "evaluation"` 条目指向 `https://ai-gateway.vercel.sh/typesafe/v1/systemone` [E: packages/ai/src/providers/vercel-ai-gateway.ts:13] [E: packages/ai/catalog/sources/vercel-ai-gateway.ts:102] [E: packages/ai/test/classifier-models.test.ts:217]。
- **GitHub Copilot**: 硬编码 `microsoft-decision-1`（`typesafe-system-one`，`contextWindow: 32768`），通过 `copilotV1()` 补齐账号 `baseUrl` 的 `/v1` 前缀，并由 `filterAllModels` 按 `availableClassifierModelIds` 过滤 [E: packages/ai/src/providers/github-copilot.ts:20] [E: packages/ai/src/providers/github-copilot.ts:57] [E: packages/ai/src/providers/github-copilot.ts:71] [E: packages/ai/catalog/providers/github-copilot.ts:83] [E: packages/ai/test/classifier-models.test.ts:346]。
- **llama.cpp 原生 decision 模型**: `coding-agent` 扩展 `createLlamaProvider()` 对 `isDecisionModel()` 命中的模型合成 `api: "typesafe-system-one"`、`baseUrl: llamaInferenceUrl(serverUrl)`（`/v1/systemone`），若支持图像则设 `imageInput: "images"` 与 `sendImageOptInHeader: false`；非 decision 的普通 chat 模型回退 `api: "llama-cpp-classify"` [E: packages/coding-agent/src/extensions/llama/provider.ts:138] [E: packages/coding-agent/src/extensions/llama/provider.ts:140] [E: packages/coding-agent/src/extensions/llama/provider.ts:146]。

### `cloudflare-workers-ai-system-one`

`cloudflareWorkersAIProvider()` 经 `cloudflareClassifier()` 替换 `{CLOUDFLARE_ACCOUNT_ID}` 后打向 `POST .../ai/run`（`{ model, input }`）[E: packages/ai/src/providers/cloudflare-workers-ai.ts:22] [E: packages/ai/src/providers/cloudflare-stream.ts:31] [E: packages/ai/src/api/cloudflare-workers-ai-system-one.ts:38] [E: packages/ai/src/api/cloudflare-workers-ai-system-one.ts:39]。

- Clef 系列由 `modelsDevClassifiers()`（`protocol: "workers-ai-run"`）生成，`compat: { imageInput: "images" }`，并按表限定单次最多图片数：`@cf/cloudflare/clef-2`（32）、`@cf/cloudflare/clef`（4）、`@cf/cloudflare/clef-flash`（4）、`@cf/cloudflare/clef-omni`（4，`contextWindow: 64000`）[E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:34] [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:35] [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:36] [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:37] [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:43] [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:52] [E: packages/ai/test/cloudflare-workers-ai-system-one.test.ts:192]。响应直出 `{ result: { model, answers, usage } }`（判定 `"answers" in result`）[E: packages/ai/src/api/cloudflare-workers-ai-system-one.ts:45]。
- Jev 硬编码 `typesafe/jev` 与 `typesafe/jev-1.14.0`（`input: ["text", "image"]`、`cost.input: 0.042`、`compat: { imageInput: "assets" }`），响应带第三方 run record `{ state: "Completed", result }` [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:17] [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:24] [E: packages/ai/catalog/providers/cloudflare-workers-ai.ts:26] [E: packages/ai/src/api/cloudflare-workers-ai-system-one.ts:46]。

### `openai-decisions`

`POST <baseUrl>/decisions`（`{ model, input, questions }`），把 `bool` 译为 `predicate`（并将 `criteria.true` / `false` 附加到 `instructions`），`choice` 映射为 `{ value, description? }`，`score` 映射为 `{ label }[]` [E: packages/ai/src/api/openai-decisions.ts:44] [E: packages/ai/src/api/openai-decisions.ts:51] [E: packages/ai/src/api/openai-decisions.ts:62] [E: packages/ai/src/api/openai-decisions.ts:70] [E: packages/ai/src/api/openai-decisions.ts:175]。无图像时 `input` 为 JSON 字符串；有图像（上限 128 张）时包装为单条 `user` 消息（`input_text` + `input_image` data URL）[E: packages/ai/src/api/openai-decisions.ts:33] [E: packages/ai/src/api/openai-decisions.ts:75] [E: packages/ai/src/api/openai-decisions.ts:80]。

HTTP `504` 列入 `NO_RETRY_STATUSES`（约 600K+ token 超大输入会触发 Cloudflare 5 秒网关超时，重试无益）；解析 answers 前先记录 `usage`，避免拒绝或异常响应漏计费 [E: packages/ai/src/api/openai-decisions.ts:151] [E: packages/ai/src/api/openai-decisions.ts:187] [E: packages/ai/src/api/openai-decisions.ts:188]。

绑定 provider：

- **OpenAI**: `gpt-6-luna`（`contextWindow: 922000`、`input: ["text", "image"]`）；`openaiProvider().filterAllModels` 在 `oauth` 凭据下过滤全部 classifier，因为 ChatGPT 订阅 token 被 `/v1/decisions` 拒绝 [E: packages/ai/catalog/providers/openai.ts:66] [E: packages/ai/src/providers/openai.ts:28] [E: packages/ai/src/providers/openai.ts:32] [E: packages/ai/test/classifier-models.test.ts:291]。
- **GitHub Copilot**: `gpt-6-luna-decisions`（`contextWindow: 872000`、`input: ["text", "image"]`，经 `copilotV1()` 指向账号 `/v1/decisions`）[E: packages/ai/catalog/providers/github-copilot.ts:99] [E: packages/ai/src/providers/github-copilot.ts:70] [E: packages/ai/test/classifier-models.test.ts:377] [E: packages/ai/test/classifier-models.test.ts:390]。

### `pi-decision`

Pi 自有决策协议，由 `radiusProvider()`（`classifierApis: ["pi-decision"]`）使用：向 `POST <baseUrl>/decision` 发送 `{ model, context: { state, images?, questions }, options?: { sessionId } }`，返回 `{ answers, usage?, responseId? }` [E: packages/ai/src/api/pi-decision.ts:127] [E: packages/ai/src/api/pi-decision.ts:128] [E: packages/ai/src/api/pi-decision.ts:135] [E: packages/ai/src/providers/radius.ts:104]。usage 通过 `parsePiUsage()` 解析（信任后端传入的 `cost.total` 及 `totalFromProvider`，否则回退目录计价）；答案校验会强制 `choice` 属于 `criteria` 键、概率与置信度在 `[0, 1]`、score 在 `[0, maxScore]` [E: packages/ai/src/api/json-request.ts:100] [E: packages/ai/src/api/json-request.ts:135] [E: packages/ai/src/api/pi-decision.ts:47] [E: packages/ai/src/api/pi-decision.ts:60] [E: packages/ai/src/api/pi-decision.ts:87]。

### `llama-cpp-classify`

针对不支持原生 System One 的 llama.cpp chat 模型：逐题将 `state` + 全部问题概览 + 再次 `state`（prompt repetition 共享前缀缓存）+ 单 token 标签（choice `A–Z a–z 0–9` 2–62 项、score `0–9` 2–10 级、bool `Yes`/`No`）渲染为 prompt，读 `/completion` pre-sampling `top_logprobs`（深度按 `max(256, 16 * labels)` → `4096` → `32768` 递增），经 `temperature` 缩放后 softmax 算出概率与 TypeSafe 风格置信度 `(n * peak - 1) / (n - 1)` [E: packages/ai/src/api/llama-cpp-classify.ts:40] [E: packages/ai/src/api/llama-cpp-classify.ts:45] [E: packages/ai/src/api/llama-cpp-classify.ts:48] [E: packages/ai/src/api/llama-cpp-classify.ts:171] [E: packages/ai/src/api/llama-cpp-classify.ts:181] [E: packages/ai/src/api/llama-cpp-classify.ts:190] [E: packages/ai/src/api/llama-cpp-classify.ts:407]。传入 `images` 直接返回 error result [E: packages/ai/src/api/llama-cpp-classify.ts:439]。

## Gotcha

- 未限定 type 的 `getBuiltinModel()` / `Models.getModel()` 始终为 chat-only，读取分类器必须用 `getBuiltinClassifierModel()` 或 `getModelOfType("classifier", ...)` [E: packages/ai/src/providers/all.ts:84] [E: packages/ai/src/models.ts:530] [E: packages/ai/test/classifier-models.test.ts:212]。
- `openai-decisions` 与 `typesafe-system-one` 均在解析答案**之前**把 `usage` 写入 `output`，避免服务端已计费但返回 refusal/异常结构时丢失用量 [E: packages/ai/src/api/openai-decisions.ts:187] [E: packages/ai/src/api/system-one-shared.ts:232]。
- OpenRouter 经 `typesafe-system-one` 必须设置 `compat.imageInput: "state-image-urls"`；若经代理隐藏了 `openrouter` provider id 或 host 且未显式设置该 compat，默认会发送被 OpenRouter 静默丢弃的 `assets` [E: packages/ai/src/api/typesafe-system-one.ts:19] [E: packages/ai/catalog/sources/openrouter.ts:129]。
- `llama.cpp` 的原生 decision 模型走 `typesafe-system-one`（`/v1/systemone`）且允许图像，而普通 chat 回退走 `llama-cpp-classify`（server root）且拒绝图像 [E: packages/coding-agent/src/extensions/llama/provider.ts:138] [E: packages/coding-agent/src/extensions/llama/provider.ts:140] [E: packages/ai/src/api/llama-cpp-classify.ts:439]。

## 跨包边界

[subsys.ai.model-discovery](model-discovery.md) 管理 `CLASSIFIER_MODELS` 静态分片生成；[subsys.ai.pi-messages](pi-messages.md) 描述同属于 Pi 原生协议族的 chat SSE 协议；[subsys.ai.image-generation](image-generation.md) 是对称的 `type: "image"` 管线。

[subsys.coding-agent.model-registry](../coding-agent/model-registry.md) 在产品层对 `ModelRuntime.classify()` 补包 `prepareRequest`；[surface.providers.llama-cpp](../../surface/providers/llama-cpp.md) 描述 llama.cpp 动态 provider 如何装配原生 decision 与回退分类器。

## Sources

- packages/ai/src/types.ts
- packages/ai/src/models.ts
- packages/ai/src/utils/model-operations.ts
- packages/ai/src/api/classifier-shared.ts
- packages/ai/src/api/json-request.ts
- packages/ai/src/api/system-one-shared.ts
- packages/ai/src/api/typesafe-system-one.ts
- packages/ai/src/api/typesafe-system-one.lazy.ts
- packages/ai/src/api/cloudflare-workers-ai-system-one.ts
- packages/ai/src/api/cloudflare-workers-ai-system-one.lazy.ts
- packages/ai/src/api/llama-cpp-classify.ts
- packages/ai/src/api/llama-cpp-classify.lazy.ts
- packages/ai/src/api/openai-decisions.ts
- packages/ai/src/api/openai-decisions.lazy.ts
- packages/ai/src/api/pi-decision.ts
- packages/ai/src/api/pi-decision.lazy.ts
- packages/ai/src/api/cloudflare.ts
- packages/ai/src/utils/openrouter-cost.ts
- packages/ai/src/providers/typesafe.ts
- packages/ai/src/providers/typesafe.models.ts
- packages/ai/src/providers/openrouter.ts
- packages/ai/src/providers/opencode.ts
- packages/ai/src/providers/opencode-go.ts
- packages/ai/src/providers/baseten.ts
- packages/ai/src/providers/openai.ts
- packages/ai/src/providers/github-copilot.ts
- packages/ai/src/providers/vercel-ai-gateway.ts
- packages/ai/src/providers/cloudflare-workers-ai.ts
- packages/ai/src/providers/cloudflare-stream.ts
- packages/ai/src/providers/radius.ts
- packages/ai/src/providers/classifiers/register-builtins.ts
- packages/ai/src/providers/all.ts
- packages/ai/src/models.generated.ts
- packages/ai/catalog/providers/typesafe.ts
- packages/ai/catalog/providers/baseten.ts
- packages/ai/catalog/providers/opencode.ts
- packages/ai/catalog/providers/opencode-go.ts
- packages/ai/catalog/providers/openai.ts
- packages/ai/catalog/providers/github-copilot.ts
- packages/ai/catalog/providers/cloudflare-workers-ai.ts
- packages/ai/catalog/sources/openrouter.ts
- packages/ai/catalog/sources/vercel-ai-gateway.ts
- packages/ai/test/classifier-models.test.ts
- packages/ai/test/cloudflare-workers-ai-system-one.test.ts
- packages/ai/test/llama-cpp-classify.test.ts
- packages/coding-agent/src/extensions/llama/provider.ts

## 相关

- [subsys.ai.model-discovery](model-discovery.md): `CLASSIFIER_MODELS` 生成与 `getBuiltinClassifierModel()`。
- [subsys.ai.image-generation](image-generation.md): 对称的 `Models.generateImages()` / `type: "image"` 管线。
- [subsys.ai.provider-registry](provider-registry.md): `builtinProviders()` 含 OpenAI / GitHub Copilot / Baseten / OpenCode / Radius 等分类器承载方。
- [subsys.ai.pi-messages](pi-messages.md): 与 `pi-decision` 同源的 Pi chat wire 协议。
- [ref.ai.model-catalog](../../reference/model-catalog.md): 静态结构分片目录。
- [ref.ai.wire-protocol-catalog](../../reference/wire-protocol-catalog.md): 19 个 wire 协议 key。
- [subsys.ai.lazy-loading](lazy-loading.md): classifier lazy wrapper 动态 `import()` 模式。
- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md): chat `ProviderStreams` 调度边界。
- [subsys.coding-agent.model-registry](../coding-agent/model-registry.md): 产品层 `ModelRuntime.classify()` 包装。
- [surface.providers.llama-cpp](../../surface/providers/llama-cpp.md): llama.cpp 动态 provider 的原生 decision 与回退分类器装配。
