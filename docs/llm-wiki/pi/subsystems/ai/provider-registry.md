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
 - packages/ai/src/providers/radius.ts
 - packages/ai/src/providers/azure.ts
 - packages/ai/src/models.generated.ts
symbols:
 - builtinProviders
 - builtinModels
 - getBuiltinModel
related:
 - surface.providers.overview
 - ref.ai.provider-catalog
 - ref.ai.model-catalog
 - subsys.ai.pi-messages
evidence: explicit
status: verified
updated: b9ab918c62
---

> `subsys.ai.provider-registry` 描述 `pi-ai` 当前的 provider 装配与 runtime collection：`builtinProviders()` 的 42 次 factory 调用进入 `ModelsImpl`。generated `MODELS` 也是这 42 个 bucket，含 `radius`、`meta`、`typesafe` 与 `qwen-token-plan-individual`。`BuiltinProvider` 声明上方的注释仍说 Radius 没有 static catalog entry。

## 能回答的问题

- runtime `builtinProviders()` 与 generated `MODELS` 现在是不是同一组 id?
- `Models` 怎样存储 provider、恢复/刷新动态目录、检查认证并委派 stream?
- `createProvider()` 的 static baseline、dynamic overlay 与 `ModelsStore` 是什么关系?
- Radius 怎样同时出现在 runtime array 和 generated `MODELS`?

## 两个 ground truth

runtime membership 以 `builtinProviders()` 为准：return array 从 `amazonBedrockProvider()` 到 `zaiCodingCnProvider()`，共 42 次 factory 调用。`azureProvider()` 在 `anthropicProvider()` 与 `basetenProvider()` 之间，内置 id 是 `azure`；wire api id `azure-openai-responses` 仍是它的一条 chat API，另一条是 `openai-completions`。`qwenTokenPlanIndividualProvider()` 位于 CN Token Plan 与 `radiusProvider()` 之间，`radiusProvider()` 仍位于 Individual 与 `togetherProvider()` 之间 [E: packages/ai/src/providers/all.ts:136] [E: packages/ai/src/providers/all.ts:138] [E: packages/ai/src/providers/all.ts:141] [E: packages/ai/src/providers/all.ts:142] [E: packages/ai/src/providers/all.ts:168] [E: packages/ai/src/providers/all.ts:169] [E: packages/ai/src/providers/all.ts:170] [E: packages/ai/src/providers/all.ts:179] [E: packages/ai/src/providers/azure.ts:46] [E: packages/ai/src/providers/azure.ts:51] [E: packages/ai/src/providers/azure.ts:52]。

static catalog 来自 generated `MODELS`。`BuiltinProvider = keyof typeof MODELS` [E: packages/ai/src/providers/all.ts:53]，`getBuiltinProviders()` 返回 `Object.keys(MODELS)` [E: packages/ai/src/providers/all.ts:94] [E: packages/ai/src/providers/all.ts:95]。`"radius"` 是其中一键，所以 Radius 同时在 runtime array 和 structural catalog 里 [E: packages/ai/src/models.generated.ts:79] [E: packages/ai/src/models.generated.ts:122] [E: packages/ai/src/providers/all.ts:169]。`getBuiltinModel()` 与 `getBuiltinModels()` 读的是这个 generated object [E: packages/ai/src/providers/all.ts:66] [E: packages/ai/src/providers/all.ts:104]。`radiusProvider` 仍从 `all.ts` 再导出 [E: packages/ai/src/providers/all.ts:48]。类型别名上方的注释把 Radius 说成没有 static catalog entry，和 `MODELS` 的 `"radius"` 键不一致 [I]。

Baseten 是普通 static builtin：factory 固定 `https://inference.baseten.co/v1`、`BASETEN_API_KEY`、`openai-completions` 与 `BASETEN_MODELS`，并同时出现在 runtime array 和 generated catalog。[E: packages/ai/src/providers/baseten.ts:6] [E: packages/ai/src/providers/baseten.ts:10] [E: packages/ai/src/providers/baseten.ts:11] [E: packages/ai/src/providers/baseten.ts:12] [E: packages/ai/src/providers/baseten.ts:13] [E: packages/ai/src/providers/all.ts:142] [E: packages/ai/src/models.generated.ts:52]

Qwen Token Plan Individual 也是普通 static builtin：`qwenTokenPlanIndividualProvider()` 的 id 是 `qwen-token-plan-individual`，base URL 与国际 Token Plan 相同，auth 走 `envApiKeyAuth(..., ["QWEN_TOKEN_PLAN_API_KEY"])`，API 是 `openAICompletionsApi()`，models 来自 `QWEN_TOKEN_PLAN_INDIVIDUAL_MODELS` [E: packages/ai/src/providers/qwen-token-plan-individual.ts:6] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:8] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:10] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:11] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:12] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:13] [E: packages/ai/src/models.generated.ts:78]。它与 `qwen-token-plan` 共享同一 env key，但 runtime id 与 generated bucket 都独立。

`builtinModels(options)` 创建 collection，逐个 `setProvider()` 注册 `builtinProviders()` 的结果 [E: packages/ai/src/providers/all.ts:184] [E: packages/ai/src/providers/all.ts:185] [E: packages/ai/src/providers/all.ts:186] [E: packages/ai/src/providers/all.ts:189]。源码里没有 `builtinImagesProviders()` / `builtinImagesModels()`；内置注册就是这一个循环。

## Provider 与 Models contract

`Provider` 必须提供 id/name、auth、同步 `getModels()`、stream 和 streamSimple；动态 provider 可提供 `refreshModels(context)`，并应保留 last-known list、遵守 shared abort signal [E: packages/ai/src/models.ts:149] [E: packages/ai/src/models.ts:163] [E: packages/ai/src/models.ts:171] [E: packages/ai/src/models.ts:187] [E: packages/ai/src/models.ts:207] [E: packages/ai/src/models.ts:149]。

`Models` 暴露同步 provider/model lookup、全体动态 provider refresh、auth check、available model 过滤、login/logout，以及 stream/complete convenience [E: packages/ai/src/models.ts:249] [E: packages/ai/src/models.ts:257] [E: packages/ai/src/models.ts:279] [E: packages/ai/src/models.ts:282] [E: packages/ai/src/models.ts:285] [E: packages/ai/src/models.ts:306] [E: packages/ai/src/models.ts:310] [E: packages/ai/src/models.ts:263] [E: packages/ai/src/models.ts:315] [E: packages/ai/src/models.ts:328]。`MutableModels` 只增加按 provider id 的 set/delete/clear [E: packages/ai/src/models.ts:360] [E: packages/ai/src/models.ts:364]。

`ModelsImpl` 内部维护 provider map、credential store、models store 与 auth context；默认分别使用 in-memory stores 和 default auth context [E: packages/ai/src/models.ts:389] [E: packages/ai/src/models.ts:401]。同步 model listing 是 best-effort：未知 provider 或 provider `getModels()` 抛错都会产出空结果 [E: packages/ai/src/models.ts:429] [E: packages/ai/src/models.ts:436] [E: packages/ai/src/models.ts:440] [E: packages/ai/src/models.ts:448]。

## 动态目录 refresh

`Models.refresh(options)` 并发刷新具有 `refreshModels` 的 provider；可用 `options.providers` 限制 id，并支持 `allowNetwork`、`force` 与 shared signal [E: packages/ai/src/models.ts:97] [E: packages/ai/src/models.ts:100] [E: packages/ai/src/models.ts:551] [E: packages/ai/src/models.ts:556] [E: packages/ai/src/models.ts:557]。每个 refresh 先用 `allowNetwork: false` 恢复 stored catalog，再在允许联网且 credential 就绪时做 network refresh [E: packages/ai/src/models.ts:540] [E: packages/ai/src/models.ts:541] [E: packages/ai/src/models.ts:576] [E: packages/ai/src/models.ts:582]。

失败不会 reject 整批 refresh：错误进入 `ModelsRefreshResult.errors`，返回值还带 `aborted` [E: packages/ai/src/models.ts:589] [E: packages/ai/src/models.ts:610]。过期 OAuth 调用 `refreshStoredOAuthCredential()`；未过期则直接返回 stored credential。API-key provider 调用自己的 `resolve()` 形成 refresh credential [E: packages/ai/src/models.ts:618] [E: packages/ai/src/models.ts:621] [E: packages/ai/src/models.ts:625] [E: packages/ai/src/models.ts:634] [E: packages/ai/src/models.ts:639]。

## `createProvider()` overlay

`CreateProviderOptions` 要求 static `models` 与 `auth`。chat `api` 在给了 `images` 或 `classifiers` 时可以不给。可选 `fetchModels(context)` 和 credential-specific `filterModels()`；input 上的动态目录入口是 `fetchModels`，不是 `refreshModels`。三个 implementation 都空着会被拒绝 [E: packages/ai/src/models.ts:994] [E: packages/ai/src/models.ts:1001] [E: packages/ai/src/models.ts:1006] [E: packages/ai/src/models.ts:1011] [E: packages/ai/src/models.ts:1013] [E: packages/ai/src/models.ts:1024] [E: packages/ai/src/models.ts:1050]。

factory 保存 immutable baseline 与 dynamic overlay；同 id dynamic model 替换 baseline，其它 dynamic model 追加 [E: packages/ai/src/models.ts:1039] [E: packages/ai/src/models.ts:1054] [E: packages/ai/src/models.ts:1063] [E: packages/ai/src/models.ts:1064] [E: packages/ai/src/models.ts:1066]。如果存在 `fetchModels`，生成的 provider refresh 会先恢复 stored overlay，再在允许 network 时 fetch、替换并持久化新目录；`publishProviderModels` 用 per-provider `publicationChains` 串行化同一 provider 的 publication [E: packages/ai/src/models.ts:1091] [E: packages/ai/src/models.ts:1093] [E: packages/ai/src/models.ts:1107] [E: packages/ai/src/models.ts:1111] [E: packages/ai/src/models.ts:503] [E: packages/ai/src/models.ts:509]。

API 可以是单一 `ProviderStreams`，也可以按 `model.api` 映射。缺失 implementation 会生成 `ModelsError("stream", ...)`；成功路径把 stream/streamSimple 委派给选中的 implementation [E: packages/ai/src/models.ts:1040] [E: packages/ai/src/models.ts:1068] [E: packages/ai/src/models.ts:1074] [E: packages/ai/src/models.ts:1077] [E: packages/ai/src/models.ts:1121] [E: packages/ai/src/models.ts:1123]。

## Request auth 与 stream

stream path 先按 `model.provider` require provider，再用 `getAuth()` 解析 credential；explicit request apiKey/headers/env 覆盖 resolved auth，同步应用可选 header transform [E: packages/ai/src/models.ts:852] [E: packages/ai/src/models.ts:853] [E: packages/ai/src/models.ts:864] [E: packages/ai/src/models.ts:865] [E: packages/ai/src/models.ts:866] [E: packages/ai/src/models.ts:867]。`stream()` 和 `streamSimple()` 都通过 `lazyStream` 包住 async auth/setup，然后调用 provider-owned stream implementation [E: packages/ai/src/models.ts:876] [E: packages/ai/src/models.ts:882] [E: packages/ai/src/models.ts:888] [E: packages/ai/src/models.ts:900] [E: packages/ai/src/models.ts:902] [E: packages/ai/src/models.ts:905]。

## Radius 的特殊位置

`radiusProvider()` 返回 `Provider<"pi-messages">`。默认 gateway 用 `Object.values(RADIUS_MODELS)` 作 baseline，自定义 gateway 的 baseline 为空。`dynamicModels` 初值是 `getRadiusModels(id, undefined)`，`getModels()` 按 id 把 overlay 盖到 baseline 上 [E: packages/ai/src/providers/radius.ts:22] [E: packages/ai/src/providers/radius.ts:26] [E: packages/ai/src/providers/radius.ts:28] [E: packages/ai/src/providers/radius.ts:30] [E: packages/ai/src/providers/radius.ts:40]。refresh 在有 stored catalog 时先恢复；没有 stored 且 credential 是 OAuth 时，再用 `getRadiusModels(id, credential)` 迁移旧目录。允许联网时从 gateway config 拉新目录并 publish [E: packages/ai/src/providers/radius.ts:49] [E: packages/ai/src/providers/radius.ts:50] [E: packages/ai/src/providers/radius.ts:65] [E: packages/ai/src/providers/radius.ts:66] [E: packages/ai/src/providers/radius.ts:81] [E: packages/ai/src/providers/radius.ts:83]。因此 Radius 同时在 `builtinProviders()` 和 generated `MODELS` 的 `"radius"` 键里 [E: packages/ai/src/providers/all.ts:169] [E: packages/ai/src/models.generated.ts:122]。

## Gotcha

- `getBuiltinProviders()` 与 `builtinProviders()` 现在都覆盖同一组 42 个 id（含 radius / meta / typesafe）。前者是 `Object.keys(MODELS)`，后者是 fresh provider objects [E: packages/ai/src/providers/all.ts:53] [E: packages/ai/src/providers/all.ts:95] [E: packages/ai/src/providers/all.ts:136] [E: packages/ai/src/models.generated.ts:79]。
- `Models.refresh()` 默认刷新全部动态 provider，可用 `options.providers` 限制集合；失败集中返回，不是旧版的 `refresh(provider)` throw-on-one-provider contract [E: packages/ai/src/models.ts:279] [E: packages/ai/src/models.ts:551] [E: packages/ai/src/models.ts:556] [E: packages/ai/src/models.ts:610]。
- `getModels()` 是 last-known synchronous read；是否 configured/available 要看 `checkAuth()`/`getAvailable()` [E: packages/ai/src/models.ts:171] [E: packages/ai/src/models.ts:187] [E: packages/ai/src/models.ts:282] [E: packages/ai/src/models.ts:285]。

## Sources

- packages/ai/src/providers/all.ts
- packages/ai/src/models.ts
- packages/ai/src/providers/baseten.ts
- packages/ai/src/providers/qwen-token-plan-individual.ts
- packages/ai/src/providers/radius.ts
- packages/ai/src/providers/azure.ts
- packages/ai/src/models.generated.ts

## 相关

- [surface.providers.overview](../../surface/providers/overview.md): 用户可见的 provider 选择、配置与 custom provider。
- [ref.ai.provider-catalog](../../reference/provider-catalog.md): 42 个 runtime built-in provider 逐实例目录。
- [ref.ai.model-catalog](../../reference/model-catalog.md): generated `MODELS` 的 42 个 structural provider buckets。
- [subsys.ai.pi-messages](pi-messages.md): Radius 使用的动态 wire protocol。
