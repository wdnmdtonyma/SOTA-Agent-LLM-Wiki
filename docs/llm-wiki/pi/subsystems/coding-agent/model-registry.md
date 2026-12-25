---
id: subsys.coding-agent.model-registry
title: 模型运行时与兼容注册表
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/model-runtime.ts
  - packages/coding-agent/src/core/model-registry.ts
  - packages/coding-agent/src/core/virtual-models.ts
  - packages/coding-agent/src/core/model-config.ts
  - packages/coding-agent/src/core/pi-ai-schemas.ts
  - packages/coding-agent/src/core/models-store.ts
  - packages/coding-agent/src/core/remote-catalog-provider.ts
  - packages/coding-agent/src/core/provider-composer.ts
  - packages/coding-agent/src/core/runtime-credentials.ts
  - packages/coding-agent/src/core/client-identity.ts
  - packages/coding-agent/src/core/extensions/loader.ts
  - packages/coding-agent/src/modes/interactive/model-catalog-refresh.ts
  - packages/coding-agent/test/model-catalog-refresh.test.ts
  - packages/coding-agent/test/model-registry.test.ts
  - packages/coding-agent/test/suite/regressions/8964-extension-provider-streaming.test.ts
  - packages/coding-agent/docs/extensions.md
  - packages/ai/src/models.ts
  - packages/ai/src/providers/all.ts
symbols:
  - ModelRuntime
  - ModelRuntime.dispose
  - ModelRuntime.settleCredentialWrites
  - ModelRegistry
  - ModelRegistry.stream
  - ModelRegistry.streamSimple
  - ModelRegistry.getModelsOfType
  - ModelRegistry.generateImages
  - ModelRegistry.classify
  - ModelRegistry.registerVirtualModel
  - ModelRuntime.generateImages
  - ModelRuntime.classify
  - ModelRuntime.getModelsOfType
  - ModelRuntime.registerVirtualModel
  - ModelRuntime.resolveModel
  - ModelRuntime.streamSimple
  - withVirtualModels
  - withPersonalizedCatalog
  - isVirtualModel
  - ModelConfig
  - ModelsJsonSchemas
  - composeModelProvider
  - ProviderModelConfig
related:
  - subsys.coding-agent.model-resolver
  - subsys.coding-agent.virtual-models
  - subsys.coding-agent.auth-storage
  - subsys.ai.provider-registry
  - subsys.ai.model-discovery
  - surface.extensions.contribution-points
  - spine.extension-lifecycle
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `ModelRuntime` 是 coding-agent 的 canonical 模型/auth runtime(支持 `dispose()` 安全退役与 `google-ai-ultra` / OpenRouter 个性化目录); `ModelRegistry` 是面向 extension 的同步 facade。`models.json` 支持 `"type": "chat" | "image" | "classifier"` 及对应 override map, 其底层 schema 经 `pi-ai-schemas.ts` 复用 `pi-ai` 的 `pi-schema` 定义。

## 能回答的问题

- built-in provider(含 `google-ai-ultra`)、OpenRouter per-key 目录、`models.json` 与 extension provider 如何合成?
- `ModelRuntime.dispose()` 和 `settleCredentialWrites()` 如何防止会话切换或退出时丢失已轮换的 OAuth refresh token?
- `models.json` 如何声明 `"type": "classifier" | "image"` 条目及 `imageModelOverrides` / `classifierModelOverrides`?
- `pi-ai-schemas.ts` 与 `remote-catalog-provider.ts` 的 `withPersonalizedCatalog()` / `migrateOpenRouterChatImageApi()` 分别解决什么问题?
- `getModels()` 与 available snapshot 有什么差别, 失败的 `!command` 凭证如何影响 `getProviderAuthStatus()`?
- virtual model 怎样 overlay 进 provider catalog, 为什么 `stream()` 不能直接打 `pi-virtual`?
- `registerToolRenderer()` 是不是 `ModelRegistry` 的职责?

## Canonical runtime 与生命周期 (`dispose`)

`ModelRuntime` 持有 `pi-ai` `MutableModels`、`RuntimeCredentials`、built-in/native-extension/config extension provider maps、`virtualModels` map、`ModelConfig`、availability snapshot, 以及在 `dispose()` 时中止的 `lifetime: AbortController` [E: packages/coding-agent/src/core/model-runtime.ts:175] [E: packages/coding-agent/src/core/model-runtime.ts:176] [E: packages/coding-agent/src/core/model-runtime.ts:179] [E: packages/coding-agent/src/core/model-runtime.ts:183] [E: packages/coding-agent/src/core/model-runtime.ts:187] [E: packages/coding-agent/src/core/model-runtime.ts:201]。

`ModelRuntime.create()` 从 `auth.json` 建 `AuthStorage` 与 `RuntimeCredentials`, 读取 `models.json`, 动态 catalog cache 使用相邻 `models-store.json` (`FileModelsStore`) [E: packages/coding-agent/src/core/model-runtime.ts:225] [E: packages/coding-agent/src/core/model-runtime.ts:229] [E: packages/coding-agent/src/core/models-store.ts:47] [E: packages/coding-agent/src/core/models-store.ts:52]。providers 列表由 `builtinProviders()`(43 个 factory)加上独立导出的 `googleAiUltraProvider(PI_GOOGLE_AI_ULTRA_CLIENT)` 组成 [E: packages/coding-agent/src/core/model-runtime.ts:232] [E: packages/coding-agent/src/core/model-runtime.ts:233] [E: packages/coding-agent/src/core/model-runtime.ts:234] [E: packages/coding-agent/src/core/client-identity.ts:12] [E: packages/ai/src/providers/all.ts:49]:

- `radius`: 原样使用, 不套远程 catalog overlay [E: packages/coding-agent/src/core/model-runtime.ts:236]。
- `openrouter`: 使用 `withPersonalizedCatalog(provider, personalizeOpenRouterCatalog, ...)` 按用户 API key 拉取专属模型列表、限额与价格 [E: packages/coding-agent/src/core/model-runtime.ts:238] [E: packages/coding-agent/src/core/model-runtime.ts:239] [E: packages/coding-agent/src/core/remote-catalog-provider.ts:220]。
- 其余 provider: 使用 `withRemoteCatalog()`, 并标 `refreshModelsAuth: "configured"`, 让过期的 provider 登录不会阻塞 `pi.dev` 公共目录刷新 [E: packages/coding-agent/src/core/model-runtime.ts:246] [E: packages/coding-agent/src/core/remote-catalog-provider.ts:111] [E: packages/coding-agent/src/core/remote-catalog-provider.ts:128]。

`dispose()` 中止 `this.lifetime`, 阻止该已退役 runtime 的 `refresh()` 或 `getAuth()` 启动新的 OAuth 刷新, 并返回 `this.credentials.settled()` 等待已在途中的凭证写入完成 (`#11692`) [E: packages/coding-agent/src/core/model-runtime.ts:666] [E: packages/coding-agent/src/core/model-runtime.ts:676] [E: packages/coding-agent/src/core/model-runtime.ts:677] [E: packages/coding-agent/src/core/model-runtime.ts:678] [E: packages/coding-agent/src/core/model-runtime.ts:926] [E: packages/coding-agent/src/core/model-runtime.ts:927]。

## `remote-catalog-provider.ts` 与 `models-store.json` 迁移

`FileModelsStore` 复用 locked JSON backend 按 provider id 读写 `ModelsStoreEntry` [E: packages/coding-agent/src/core/models-store.ts:47] [E: packages/coding-agent/src/core/models-store.ts:120] [E: packages/coding-agent/src/core/models-store.ts:126]。`remote-catalog-provider.ts` 在恢复或合并 OpenRouter 目录时调用 `migrateOpenRouterChatImageApi()`: 针对 pi ≤1.7.0 保存的旧列表(含 `openrouter-images` 但不含 `openrouter-chat-images`), 自动将 `openrouter-images` 改写为 `openrouter-chat-images`, 避免 chat-only 图片模型被误发往 `POST /images` [E: packages/coding-agent/src/core/remote-catalog-provider.ts:204]。

`withPersonalizedCatalog()` 跳过了 refresh interval 与 etag 重新验证, 直接把个性化列表持久化到 `models-store.json` 并在离线时沿用; 列表为空时回退到内置模型 [E: packages/coding-agent/src/core/remote-catalog-provider.ts:220]。

## `models.json` 多类型模型与 `pi-ai-schemas.ts`

`packages/coding-agent/src/core/pi-ai-schemas.ts` 把 `pi-ai` 中用 `pi-schema` 定义的 JSON Schema(`ProviderCompatSchema`、`SystemOneCompatSchema`、`ModelCostSchema`、`ModelInputLimitsSchema`、`ModelInputModalitySchema`、`ModelPromptCacheSchema`、`ModelThinkingLevelSchema`、`ThinkingLevelMapSchema`)包装为 TypeBox schema, 并生成全可选的 `PartialModelCostSchema` 供 override 使用 [E: packages/coding-agent/src/core/pi-ai-schemas.ts:28] [E: packages/coding-agent/src/core/pi-ai-schemas.ts:29] [E: packages/coding-agent/src/core/pi-ai-schemas.ts:30] [E: packages/coding-agent/src/core/pi-ai-schemas.ts:38]。

`model-config.ts` 中的 `ModelDefinitionSchema` 现为三种判别联合:

- `ChatModelDefinitionSchema`(`type?: "chat"`, 默认 `"chat"`): 支持 `reasoning`、`thinkingLevelMap`、`promptCache`、`contextWindow`、`maxTokens`、`samplingParams`、`samplingParamsByThinkingLevel`、`compat` [E: packages/coding-agent/src/core/model-config.ts:84] [E: packages/coding-agent/src/core/model-config.ts:85] [E: packages/coding-agent/src/core/model-config.ts:99]。
- `ImageModelDefinitionSchema`(`type: "image"`): 支持 `api`(`NonChatApiSchema`)与 `output`(须含 `"image"`, 默认 `["image"]`) [E: packages/coding-agent/src/core/model-config.ts:76] [E: packages/coding-agent/src/core/model-config.ts:103] [E: packages/coding-agent/src/core/model-config.ts:104] [E: packages/coding-agent/src/core/model-config.ts:108]。
- `ClassifierModelDefinitionSchema`(`type: "classifier"`): 要求 `contextWindow`, 支持 `api` 与 `SystemOneCompatSchema` [E: packages/coding-agent/src/core/model-config.ts:111] [E: packages/coding-agent/src/core/model-config.ts:112]。

`ProviderConfigSchema` 除 `modelOverrides` 外, 新增 `imageModelOverrides` 与 `classifierModelOverrides`, 并导出 `ModelsJsonSchemas` 供文档生成与 `ModelsConfigShapeSchema` 分类型报错 [E: packages/coding-agent/src/core/model-config.ts:153] [E: packages/coding-agent/src/core/model-config.ts:158] [E: packages/coding-agent/src/core/model-config.ts:193] [E: packages/coding-agent/src/core/model-config.ts:196] [E: packages/coding-agent/src/core/model-config.ts:197] [E: packages/coding-agent/src/core/model-config.ts:198] [E: packages/coding-agent/src/core/model-config.ts:211] [E: packages/coding-agent/src/core/model-config.ts:229]。`ModelConfig.load()` 接受带注释 JSON 与 BOM, 校验失败时按条目的 `type` 只报对应 schema 的错误, 成功后 clone 并 deep-freeze 存入 map [E: packages/coding-agent/src/core/model-config.ts:335] [E: packages/coding-agent/src/core/model-config.ts:343] [E: packages/coding-agent/src/core/model-config.ts:344] [E: packages/coding-agent/src/core/model-config.ts:350]。

## Provider 合成与配置

参与合成的 provider id 是 built-ins(含 `google-ai-ultra`)、native extensions、`models.json`、config extensions 与 `virtualModels` 的并集 [E: packages/coding-agent/src/core/model-runtime.ts:294] [E: packages/coding-agent/src/core/model-runtime.ts:296] [E: packages/coding-agent/src/core/model-runtime.ts:300]。无 overlay 时原样使用 base; 有 overlay 时交给 `composeModelProvider()` [E: packages/coding-agent/src/core/model-runtime.ts:316] [E: packages/coding-agent/src/core/model-runtime.ts:324]。

`composeModelProvider()` 按 built-in → `models.json` custom/upsert(`modelFromJson` 分发 `nonChatModelFromJson` 处理 `image`/`classifier`)→ extension model replacement → `models.json` 对应类型 override(`applyModelOverrides()` 按 `imageModelOverrides` / `classifierModelOverrides` / `modelOverrides` 分流)合成 [E: packages/coding-agent/src/core/provider-composer.ts:219] [E: packages/coding-agent/src/core/provider-composer.ts:296] [E: packages/coding-agent/src/core/provider-composer.ts:340] [E: packages/coding-agent/src/core/provider-composer.ts:732] [E: packages/coding-agent/src/core/provider-composer.ts:746] [E: packages/coding-agent/src/core/provider-composer.ts:761]。`samplingParamsByThinkingLevel` 通过 `mergeSamplingParamsByThinkingLevel()` 按 thinking level 浅合并; `mergeCompat()` 将 `openRouterRouting`、`vercelGatewayRouting`、`chatTemplateKwargs`、`chatTemplateArgs` 嵌套合并 [E: packages/coding-agent/src/core/provider-composer.ts:160] [E: packages/coding-agent/src/core/provider-composer.ts:169] [E: packages/coding-agent/src/core/provider-composer.ts:202] [E: packages/coding-agent/src/core/provider-composer.ts:287]。

`composeModelProvider()` 透传并优先使用扩展的 `getDefaultModelId()`, 扩展抛出时回退 `base?.getDefaultModelId?.()`; 对 `generateImages` / `classify`, 按扩展实现 → base provider(若 `baseImplements(model)`)→ `pi-ai` 内置 `getImagesApiProvider` / `getClassifierApiProvider` 派发 [E: packages/coding-agent/src/core/provider-composer.ts:813] [E: packages/coding-agent/src/core/provider-composer.ts:879] [E: packages/coding-agent/src/core/provider-composer.ts:882] [E: packages/coding-agent/src/core/provider-composer.ts:895] [E: packages/coding-agent/src/core/provider-composer.ts:897]。

## Virtual models overlay

`ModelRuntime` 将 virtual models 独立保存在 `virtualModels`, 在 `recomposeProvider()` 中经 `withVirtualModels()` 叠进 `pi-ai Models` [E: packages/coding-agent/src/core/model-runtime.ts:183] [E: packages/coding-agent/src/core/model-runtime.ts:305] [E: packages/coding-agent/src/core/model-runtime.ts:308]。`registerVirtualModel()` 拒绝与已有物理模型冲突; `streamSimple()` 对 virtual model 先执行 `reason: "direct"` 路由并跨 provider 剥离 caller 凭证, `stream()` 不路由 virtual model [E: packages/coding-agent/src/core/model-runtime.ts:760] [E: packages/coding-agent/src/core/model-runtime.ts:785] [E: packages/coding-agent/src/core/model-runtime.ts:802] [E: packages/coding-agent/src/core/model-runtime.ts:1044] [E: packages/coding-agent/src/core/model-runtime.ts:1048] [E: packages/coding-agent/src/core/model-runtime.ts:1083]。详细路由与 branch state 见 [subsys.coding-agent.virtual-models](virtual-models.md)。

`registerToolRenderer()` **不是** `ModelRuntime` / `ModelRegistry` 的方法, 而属于 extension factory(`extensions/loader.ts`) [E: packages/coding-agent/src/core/extensions/loader.ts:391] [I]。

## Inventory、Auth 与请求

`getModels()` / `getModel()` 为 chat-only 同步读取; `getModelsOfType()` / `getModelOfType()` / `getAllModels()` 覆盖 `chat` / `image` / `classifier` [E: packages/coding-agent/src/core/model-runtime.ts:468] [E: packages/coding-agent/src/core/model-runtime.ts:472] [E: packages/coding-agent/src/core/model-runtime.ts:476] [E: packages/coding-agent/src/core/model-runtime.ts:480] [E: packages/coding-agent/src/core/model-runtime.ts:488]。

`getProviderAuthStatus()` 对存在 stored credential 的 provider 改为返回 `{ configured: this.snapshot.configuredProviders.has(providerId), source: "stored" }`, 避免失败的 `!command` key 被误报为已配置 (`#12164`) [E: packages/coding-agent/src/core/model-runtime.ts:689] [E: packages/coding-agent/src/core/model-runtime.ts:694] [E: packages/coding-agent/src/core/model-runtime.ts:695]。`prepareRequest()` 合并 `getOpenCodeSessionHeaders()`、`resolution.auth.headers` 与调用方 `headers` [E: packages/coding-agent/src/core/model-runtime.ts:706] [E: packages/coding-agent/src/core/model-runtime.ts:733] [E: packages/coding-agent/src/core/model-runtime.ts:734]。

`classify()` 在 `assertClassifierModel(model)` 后新增 `assertClassifierInputSupported(model, context)` 校验输入模态; `generateImages()` 与 `classify()` 均在异常时返回 `imageErrorResult` / `classifierErrorResult` [E: packages/coding-agent/src/core/model-runtime.ts:873] [E: packages/coding-agent/src/core/model-runtime.ts:880] [E: packages/coding-agent/src/core/model-runtime.ts:890] [E: packages/coding-agent/src/core/model-runtime.ts:891] [E: packages/coding-agent/src/core/model-runtime.ts:898]。

`refresh()` 总是把 `this.lifetime.signal` 合并进 `options.signal`, 使用 `filteredCatalog()` 按 provider+id 保留可用资格而不是按对象引用 [E: packages/coding-agent/src/core/model-runtime.ts:402] [E: packages/coding-agent/src/core/model-runtime.ts:924] [E: packages/coding-agent/src/core/model-runtime.ts:926] [E: packages/coding-agent/src/core/model-runtime.ts:948]。

## Extension 注册与兼容 facade

`registerNativeProvider()` 与 `registerProvider()` 注册并异步无网络刷新 [E: packages/coding-agent/src/core/model-runtime.ts:971] [E: packages/coding-agent/src/core/model-runtime.ts:1008]。`ModelRegistry` 仅保存一个 `ModelRuntime` 引用并把查询、流式调用、`generateImages` / `classify` / `registerVirtualModel` 全部委托过去; `getAvailable()` 读取 `getAvailableSnapshot()` 不等 refresh; `getApiKeyAndHeaders()` 保留 `null` header deletion markers [E: packages/coding-agent/src/core/model-registry.ts:48] [E: packages/coding-agent/src/core/model-registry.ts:56] [E: packages/coding-agent/src/core/model-registry.ts:68] [E: packages/coding-agent/src/core/model-registry.ts:89] [E: packages/coding-agent/src/core/model-registry.ts:138] [E: packages/coding-agent/src/core/model-registry.ts:225] [E: packages/coding-agent/test/model-registry.test.ts:1291]。

`InteractiveMode.run()` 在非 `PI_OFFLINE` 时经 `refreshModelCatalogs()` 共享单个 in-flight catalog refresh(15s timeout) [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1320] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1322] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1323] [E: packages/coding-agent/src/modes/interactive/model-catalog-refresh.ts:16]。

## Sources

- packages/coding-agent/src/core/model-runtime.ts
- packages/coding-agent/src/core/model-registry.ts
- packages/coding-agent/src/core/virtual-models.ts
- packages/coding-agent/src/core/model-config.ts
- packages/coding-agent/src/core/pi-ai-schemas.ts
- packages/coding-agent/src/core/models-store.ts
- packages/coding-agent/src/core/remote-catalog-provider.ts
- packages/coding-agent/src/core/provider-composer.ts
- packages/coding-agent/src/core/runtime-credentials.ts
- packages/coding-agent/src/core/client-identity.ts
- packages/coding-agent/src/core/extensions/loader.ts
- packages/coding-agent/src/modes/interactive/model-catalog-refresh.ts
- packages/coding-agent/test/model-catalog-refresh.test.ts
- packages/coding-agent/test/model-registry.test.ts
- packages/coding-agent/test/suite/regressions/8964-extension-provider-streaming.test.ts
- packages/coding-agent/docs/extensions.md
- packages/ai/src/models.ts
- packages/ai/src/providers/all.ts

## 相关

- [subsys.coding-agent.virtual-models](virtual-models.md) - `pi-virtual` 路由、session branch state、`model_change` 恢复; 本节点只做 catalog overlay。
- [subsys.coding-agent.model-resolver](model-resolver.md) - CLI 与 scope 如何从 runtime inventory 选择具体 model 与动态推荐。
- [subsys.coding-agent.auth-storage](auth-storage.md) - persisted credential 与 runtime key overlay。
- [subsys.ai.provider-registry](../ai/provider-registry.md) - `pi-ai` provider/Models collection 的底层契约。
- [subsys.ai.model-discovery](../ai/model-discovery.md) - 动态 provider catalog refresh 与 cache restore。
- [surface.extensions.contribution-points](../../surface/extensions/contribution-points.md) - `registerToolRenderer()` 等贡献点; 不在 `ModelRegistry`。
- [spine.extension-lifecycle](../../spine/extension-lifecycle.md) - factory 注册阶段。
