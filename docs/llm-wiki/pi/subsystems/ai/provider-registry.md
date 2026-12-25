---
id: subsys.ai.provider-registry
title: provider 注册中心
kind: subsystem
tier: T2
pkg: ai
source:
 - packages/ai/src/providers/all.ts
 - packages/ai/src/models.ts
 - packages/ai/src/providers/baseten.ts
 - packages/ai/src/providers/qwen-token-plan-individual.ts
 - packages/ai/src/providers/qwen-token-plan-individual-cn.ts
 - packages/ai/src/providers/radius.ts
 - packages/ai/src/providers/azure.ts
 - packages/ai/src/providers/google-ai-ultra.ts
 - packages/ai/src/providers/openai.ts
 - packages/ai/src/models.generated.ts
symbols:
 - builtinProviders
 - builtinModels
 - getBuiltinModel
 - googleAiUltraProvider
 - radiusProvider
related:
 - surface.providers.overview
 - ref.ai.provider-catalog
 - ref.ai.model-catalog
 - subsys.ai.pi-messages
 - subsys.ai.google-interactions
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.provider-registry` 描述 `pi-ai` 当前的 provider 装配与 runtime collection：`builtinProviders()` 返回 **43** 个 factory（新增 `qwen-token-plan-individual-cn`），`providers/all.ts` 另行单独导出 `googleAiUltraProvider(client)`（不进入 `builtinProviders()`）。静态 `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` 聚合了 **44** 个 `*.models.ts` 分片（含 `google-ai-ultra`、`qwen-token-plan-individual-cn` 与 `radius`）。

## 能回答的问题

- runtime `builtinProviders()`（43 个）与 generated `MODELS`（44 个）为何差一个 `google-ai-ultra`？
- `Models` 怎样存储 provider、恢复/刷新动态目录、检查认证并委派 stream / images / classify？
- `createProvider()` 的 static baseline、dynamic overlay 与 `ModelsStore` 是什么关系？
- Radius 怎样同时出现在 runtime array 和 generated `MODELS`，并支持 chat / classifier / image 三类模型？

## 两个 ground truth

runtime 默认成员以 `builtinProviders()` 为准：return array 从 `amazonBedrockProvider()` 到 `zaiCodingCnProvider()`，共 **43** 次 factory 调用，其中 `qwenTokenPlanIndividualCnProvider()` 位于 `qwenTokenPlanIndividualProvider()` 与 `radiusProvider()` 之间 [E: packages/ai/src/providers/all.ts:135] [E: packages/ai/src/providers/all.ts:137] [E: packages/ai/src/providers/all.ts:167] [E: packages/ai/src/providers/all.ts:168] [E: packages/ai/src/providers/all.ts:169] [E: packages/ai/src/providers/all.ts:179]。`azureProvider()` 内置 id 是 `azure`，绑定 `azure-openai-responses` 与 `openai-completions` 两条 chat API [E: packages/ai/src/providers/all.ts:140] [E: packages/ai/src/providers/azure.ts:46] [E: packages/ai/src/providers/azure.ts:51] [E: packages/ai/src/providers/azure.ts:52]。

`googleAiUltraProvider(client)` 从 `providers/all.ts` 与 `radiusProvider` 一并再导出，但**不**在 `builtinProviders()` 中：Google 按应用分别审批 `Desktop app` OAuth client，因此宿主必须自行传入 `GoogleAiUltraClient` 并注册 [E: packages/ai/src/providers/all.ts:49] [E: packages/ai/src/providers/all.ts:135] [E: packages/ai/src/providers/google-ai-ultra.ts:14]。

static catalog 来自 generated `MODELS`（共 **44** 个 bucket，含 `"google-ai-ultra"`、`"qwen-token-plan-individual-cn"` 与 `"radius"`）[E: packages/ai/src/models.generated.ts:49] [E: packages/ai/src/models.generated.ts:62] [E: packages/ai/src/models.generated.ts:82] [E: packages/ai/src/models.generated.ts:83] [E: packages/ai/src/models.generated.ts:128]。`BuiltinProvider = keyof typeof MODELS` [E: packages/ai/src/providers/all.ts:55]，`getBuiltinProviders()` 返回 `Object.keys(MODELS)` [E: packages/ai/src/providers/all.ts:96] [E: packages/ai/src/providers/all.ts:97]。`getBuiltinModel()` / `getBuiltinImageModel()` / `getBuiltinClassifierModel()` 均读取 generated 对象 [E: packages/ai/src/providers/all.ts:64] [E: packages/ai/src/providers/all.ts:74] [E: packages/ai/src/providers/all.ts:84]。`BuiltinProvider` 声明上方的注释仍旧把 `"radius"` 说成无 static catalog entry，与 `MODELS` 实际含 `"radius"` 键不一致 [E: packages/ai/src/providers/all.ts:55] [E: packages/ai/src/models.generated.ts:83] [E: packages/ai/src/models.generated.ts:128]。

Baseten 是 static builtin：factory 固定 `https://inference.baseten.co/v1`、`BASETEN_API_KEY`，chat 走 `openai-completions`，同时挂载 `BASETEN_CLASSIFIER_MODELS` 与 `classifiers: { "typesafe-system-one": typesafeSystemOneApi() }` [E: packages/ai/src/providers/baseten.ts:7] [E: packages/ai/src/providers/baseten.ts:11] [E: packages/ai/src/providers/baseten.ts:12] [E: packages/ai/src/providers/baseten.ts:13] [E: packages/ai/src/providers/baseten.ts:14] [E: packages/ai/src/providers/baseten.ts:16] [E: packages/ai/src/providers/all.ts:141]。

`qwenTokenPlanIndividualProvider()` 的 id 是 `qwen-token-plan-individual`，auth 优先读 `QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY`、回退 `QWEN_TOKEN_PLAN_API_KEY`；新增的 `qwenTokenPlanIndividualCnProvider()` 的 id 是 `qwen-token-plan-individual-cn`，base URL 为 `https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1`，auth 优先读 `QWEN_TOKEN_PLAN_INDIVIDUAL_CN_API_KEY`、回退 `QWEN_TOKEN_PLAN_CN_API_KEY`；二者均走 `openai-completions` [E: packages/ai/src/providers/qwen-token-plan-individual.ts:6] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:12] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:13] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:14] [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:6] [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:10] [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:12] [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:13] [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:14]。

`openaiProvider()` 现同时挂载 `OPENAI_MODELS` 与 `OPENAI_CLASSIFIER_MODELS`（`openai-decisions`），并通过 `filterAllModels` 在 OAuth（Sign in with ChatGPT）凭据下过滤掉 classifier 模型 [E: packages/ai/src/providers/openai.ts:23] [E: packages/ai/src/providers/openai.ts:24] [E: packages/ai/src/providers/openai.ts:28] [E: packages/ai/src/providers/openai.ts:32]。

`builtinModels(options)` 创建 collection，逐个 `setProvider()` 注册 `builtinProviders()` 的 43 个结果 [E: packages/ai/src/providers/all.ts:184] [E: packages/ai/src/providers/all.ts:185] [E: packages/ai/src/providers/all.ts:186] [E: packages/ai/src/providers/all.ts:189]。

## Provider 与 Models contract

`Provider` 必须提供 id/name、auth、同步 `getModels()`、`stream` 与 `streamSimple`；可选 `getAllModels()`、`getDefaultModelId()`、`refreshModels(context)`、`refreshModelsAuth`（`"credential" | "configured"`）、`filterModels` / `filterAllModels`、`chatApis` / `imageApis` / `classifierApis`、`generateImages` 与 `classify` [E: packages/ai/src/models.ts:158] [E: packages/ai/src/models.ts:180] [E: packages/ai/src/models.ts:188] [E: packages/ai/src/models.ts:194] [E: packages/ai/src/models.ts:202] [E: packages/ai/src/models.ts:210] [E: packages/ai/src/models.ts:217] [E: packages/ai/src/models.ts:224] [E: packages/ai/src/models.ts:233] [E: packages/ai/src/models.ts:258] [E: packages/ai/src/models.ts:271]。

`Models` 暴露同步 lookup（`getModels` / `getModel` 为 chat-only，`*OfType` 与 `getAllModels` 跨 type）、`refresh`、`checkAuth`、`getAvailable` / `getAvailableOfType` / `getAllAvailable`、`getAuth`、`login` / `logout`、`stream` / `complete` / `streamSimple` / `completeSimple`、`streamDeferred` / `fetchDeferred` / `cancelDeferred`、`generateImages` 与 `classify` [E: packages/ai/src/models.ts:290] [E: packages/ai/src/models.ts:298] [E: packages/ai/src/models.ts:304] [E: packages/ai/src/models.ts:307] [E: packages/ai/src/models.ts:310] [E: packages/ai/src/models.ts:313] [E: packages/ai/src/models.ts:320] [E: packages/ai/src/models.ts:323] [E: packages/ai/src/models.ts:326] [E: packages/ai/src/models.ts:329] [E: packages/ai/src/models.ts:336] [E: packages/ai/src/models.ts:356] [E: packages/ai/src/models.ts:387] [E: packages/ai/src/models.ts:394]。`MutableModels` 增加 `setProvider` / `deleteProvider` / `clearProviders` [E: packages/ai/src/models.ts:401] [E: packages/ai/src/models.ts:403] [E: packages/ai/src/models.ts:404] [E: packages/ai/src/models.ts:405]。

`ModelsImpl` 默认使用 `InMemoryCredentialStore`、`InMemoryModelsStore` 与 `defaultAuthContext()`，并可选保存全局默认 `ClientIdentity` [E: packages/ai/src/models.ts:436] [E: packages/ai/src/models.ts:447] [E: packages/ai/src/models.ts:448] [E: packages/ai/src/models.ts:449] [E: packages/ai/src/models.ts:450]。同步 model listing 是 best-effort：未知 provider 或 `getModels()` 抛错均返回空结果 [E: packages/ai/src/models.ts:478] [E: packages/ai/src/models.ts:481] [E: packages/ai/src/models.ts:483] [E: packages/ai/src/models.ts:492]。

## 动态目录 refresh

`Models.refresh(options)` 并发刷新具有 `refreshModels` 的 provider；支持 `allowNetwork`、`providers`、`force` 与 shared `signal` [E: packages/ai/src/models.ts:106] [E: packages/ai/src/models.ts:107] [E: packages/ai/src/models.ts:109] [E: packages/ai/src/models.ts:111] [E: packages/ai/src/models.ts:112] [E: packages/ai/src/models.ts:601]。每个 refresh 先以 `allowNetwork: false` 恢复 stored catalog（过滤未知 model type），再在允许联网且 `resolveNetworkRefresh()` 通过时执行第二阶段（`refreshModelsAuth: "configured"` 时仅做 `checkProviderAuth` 而不触发 OAuth 刷新）[E: packages/ai/src/models.ts:140] [E: packages/ai/src/models.ts:592] [E: packages/ai/src/models.ts:671] [E: packages/ai/src/models.ts:683]。

单 provider 失败不会 reject 整批 refresh：错误写入 `ModelsRefreshResult.errors`，返回值附带 `aborted` [E: packages/ai/src/models.ts:646] [E: packages/ai/src/models.ts:667]。过期 OAuth 经 `refreshStoredOAuthCredential()` 刷新（启动后不受取消或新 refresh 抢占影响，保证轮换后的 refresh token 必被持久化）[E: packages/ai/src/models.ts:695]。

## `createProvider()` overlay

`CreateProviderOptions` 要求 `models` 与 `auth`，支持 `fetchModels`、`getDefaultModelId`、`filterModels`、`filterAllModels`、`api`、`images`、`classifiers`；三个 implementation map 全空会被拒绝 [E: packages/ai/src/models.ts:1101] [E: packages/ai/src/models.ts:1113] [E: packages/ai/src/models.ts:1118] [E: packages/ai/src/models.ts:1120] [E: packages/ai/src/models.ts:1122] [E: packages/ai/src/models.ts:1124] [E: packages/ai/src/models.ts:1133] [E: packages/ai/src/models.ts:1135] [E: packages/ai/src/models.ts:1137] [E: packages/ai/src/models.ts:1160]。

`setDynamicModels()` 预合并 baseline 与 dynamic overlay，key 为 `${getModelType(model)}\0${model.id}`，使同一 upstream id 可按 type 共存，并缓存 `allModels` / `chatModels` 避免 `getModels()` 热路径重复过滤 [E: packages/ai/src/models.ts:1172] [E: packages/ai/src/models.ts:1174] [E: packages/ai/src/models.ts:1177]。`publishProviderModels()` 以 per-provider `publicationChains` 串行化写入与内存更新 [E: packages/ai/src/models.ts:552] [E: packages/ai/src/models.ts:558]。

chat `api` 可以是单一 `ProviderStreams` 或按 `model.api` 映射；缺失 implementation 通过 `lazyStream` 产生 `ModelsError("stream", ...)` [E: packages/ai/src/models.ts:1148] [E: packages/ai/src/models.ts:1195] [E: packages/ai/src/models.ts:1197] [E: packages/ai/src/models.ts:1204]。

## Request auth 与 stream

`applyAuth()` 先 `requireProvider(model)` 再 `getAuth()`，合并 OpenCode session header、auth headers 与请求 headers（case-insensitive），执行可选 `transformHeaders` 并合并 `env` / `identity` [E: packages/ai/src/models.ts:922] [E: packages/ai/src/models.ts:948] [E: packages/ai/src/models.ts:949] [E: packages/ai/src/models.ts:952] [E: packages/ai/src/models.ts:954] [E: packages/ai/src/models.ts:955]。`stream()` 与 `streamSimple()` 均经 `normalizeContext()` 与 `lazyStream` 包装异步 setup，再委派给 provider [E: packages/ai/src/models.ts:967] [E: packages/ai/src/models.ts:973] [E: packages/ai/src/models.ts:996] [E: packages/ai/src/models.ts:998]。

## Radius 的特殊位置

`radiusProvider()` 返回 `Provider<"pi-messages">`，同时声明 `chatApis: ["pi-messages"]`、`classifierApis: ["pi-decision"]`、`imageApis: ["pi-image"]` 与 `getDefaultModelId()` [E: packages/ai/src/providers/radius.ts:30] [E: packages/ai/src/providers/radius.ts:64] [E: packages/ai/src/providers/radius.ts:101] [E: packages/ai/src/providers/radius.ts:104] [E: packages/ai/src/providers/radius.ts:106]。默认 gateway 使用 `RADIUS_MODELS`、`RADIUS_CLASSIFIER_MODELS`、`RADIUS_IMAGE_MODELS` 作为 `baselineModels`（自定义 gateway 为空）；一旦拉取到账号目录，`dynamicModels` **完全替换** baseline（以便尊重组织禁用模型）[E: packages/ai/src/providers/radius.ts:38] [E: packages/ai/src/providers/radius.ts:40] [E: packages/ai/src/providers/radius.ts:48] [E: packages/ai/src/providers/radius.ts:62]。refresh 时按 `context.stored?.source === origin` 校验缓存来源并调用 `assertRadiusCredentialGateway()` 防止跨 gateway 泄露 bearer token，且仅在在线认证刷新成功后才更新 `defaultModelId` [E: packages/ai/src/providers/radius.ts:66] [E: packages/ai/src/providers/radius.ts:76] [E: packages/ai/src/providers/radius.ts:83] [E: packages/ai/src/providers/radius.ts:90] [E: packages/ai/src/providers/radius.ts:94] [E: packages/ai/src/providers/radius.ts:97]。

## Gotcha

- `getBuiltinProviders()` 返回 **44** 个键（含 `google-ai-ultra`），而 `builtinProviders()` 仅构造 **43** 个默认 provider [E: packages/ai/src/providers/all.ts:96] [E: packages/ai/src/providers/all.ts:135] [E: packages/ai/src/models.generated.ts:62]。
- `Models.refresh()` 默认刷新全部动态 provider，失败集中放入 `errors` map 而非 throw [E: packages/ai/src/models.ts:320] [E: packages/ai/src/models.ts:601] [E: packages/ai/src/models.ts:646]。
- `getModels()` 是 last-known synchronous read；配置状态与过滤后可用模型需查 `checkAuth()` / `getAvailable()` / `getAllAvailable()` [E: packages/ai/src/models.ts:180] [E: packages/ai/src/models.ts:323] [E: packages/ai/src/models.ts:326] [E: packages/ai/src/models.ts:336]。

## Sources

- packages/ai/src/providers/all.ts
- packages/ai/src/models.ts
- packages/ai/src/providers/baseten.ts
- packages/ai/src/providers/qwen-token-plan-individual.ts
- packages/ai/src/providers/qwen-token-plan-individual-cn.ts
- packages/ai/src/providers/radius.ts
- packages/ai/src/providers/azure.ts
- packages/ai/src/providers/google-ai-ultra.ts
- packages/ai/src/providers/openai.ts
- packages/ai/src/models.generated.ts

## 相关

- [surface.providers.overview](../../surface/providers/overview.md): 用户可见的 provider 选择、配置与 custom provider。
- [ref.ai.provider-catalog](../../reference/provider-catalog.md): built-in provider 逐实例目录。
- [ref.ai.model-catalog](../../reference/model-catalog.md): generated `MODELS` 结构 catalog。
- [subsys.ai.pi-messages](pi-messages.md): Radius 使用的 chat wire protocol。
- [subsys.ai.google-interactions](google-interactions.md): 单独导出的 `googleAiUltraProvider(client)` 与 Interactions 协议。
