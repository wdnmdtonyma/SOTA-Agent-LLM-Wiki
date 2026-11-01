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
  - packages/coding-agent/src/core/models-store.ts
  - packages/coding-agent/src/core/provider-composer.ts
  - packages/coding-agent/src/core/runtime-credentials.ts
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
  - isVirtualModel
  - ModelConfig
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
updated: b9ab918c62
---

> `ModelRuntime` 是 coding-agent 的 canonical 模型/auth runtime；`ModelRegistry` 是面向 extension 的同步 facade。Virtual model 由 runtime 的 `virtualModels` map 持有，经 `withVirtualModels()` overlay 进 provider catalog；`registerToolRenderer()` 不在本节点。

## 能回答的问题

- built-in provider、`models.json`、extension provider 如何合成？
- `models.json` 的 `samplingParamsByThinkingLevel` 怎样并进 `Model`？
- `getModels()` 与 available snapshot 有什么差别？
- auth、动态 model refresh 和 request headers 在哪里接入？
- `refresh()` 的 `ModelsRefreshOptions` / `ModelsRefreshResult` 是什么, 并发 refresh 如何共享 in-flight catalog 拉取？
- runtime `--api-key` 如何影响 availability？
- `getModelsOfType` / `generateImages` / `classify` 怎样按 `chat` / `image` / `classifier` 分流？
- virtual model 怎样 overlay 进 provider catalog，为什么 `stream()` 不能直接打 `pi-virtual`？
- `registerToolRenderer()` 是不是 `ModelRegistry` 的职责？
- `ModelRegistry.stream` / `streamSimple` 怎样做 request-time auth,扩展能不能用它们打 `pi.registerProvider()` 的自定义 provider？

## Canonical runtime

`ModelRuntime` 自己持有 `pi-ai` `MutableModels`、`RuntimeCredentials`、built-in/native-extension/config extension provider maps、**virtual models map**、`ModelConfig` 与 availability snapshot [E: packages/coding-agent/src/core/model-runtime.ts:171] [E: packages/coding-agent/src/core/model-runtime.ts:172] [E: packages/coding-agent/src/core/model-runtime.ts:173] [E: packages/coding-agent/src/core/model-runtime.ts:175] [E: packages/coding-agent/src/core/model-runtime.ts:176] [E: packages/coding-agent/src/core/model-runtime.ts:177] [E: packages/coding-agent/src/core/model-runtime.ts:179] [E: packages/coding-agent/src/core/model-runtime.ts:183] [E: packages/coding-agent/src/core/model-runtime.ts:184]。constructor 用同一 credential overlay 创建 `pi-ai Models` collection，并立刻重建 provider 集 [E: packages/coding-agent/src/core/model-runtime.ts:211] [E: packages/coding-agent/src/core/model-runtime.ts:212]。

`create()` 默认从 `auth.json` 建 `AuthStorage`，再包成 `RuntimeCredentials`；默认读取 agent dir 下的 `models.json`，动态 catalog cache 使用相邻的 `models-store.json`。built-in providers 来自 `providers/all`，非 radius provider 会包装 remote catalog 能力 [E: packages/coding-agent/src/core/model-runtime.ts:216] [E: packages/coding-agent/src/core/model-runtime.ts:218] [E: packages/coding-agent/src/core/model-runtime.ts:220] [E: packages/coding-agent/src/core/model-runtime.ts:223] [E: packages/coding-agent/src/core/model-runtime.ts:226] [E: packages/coding-agent/src/core/model-runtime.ts:229]。初始化 refresh 只在 `options.modelRefreshTimeoutMs` 已设置时才启动 abort timer;默认 `create()` 没有 15s timer。15s timeout 在 `InteractiveMode.run()` 的 `refreshModelCatalogs()` 路径, 不是 `create()` 默认行为。`PI_OFFLINE` 会关闭默认网络刷新 [E: packages/coding-agent/src/core/model-runtime.ts:239] [E: packages/coding-agent/src/core/model-runtime.ts:243] [E: packages/coding-agent/src/core/model-runtime.ts:245] [E: packages/coding-agent/src/core/model-runtime.ts:253] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1141] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1143] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1144]。

## Provider 合成与配置

参与合成的 provider id 是 built-ins、native extensions、`models.json`、config extensions 与 **已注册 virtual model 的 provider id** 的并集 [E: packages/coding-agent/src/core/model-runtime.ts:279] [E: packages/coding-agent/src/core/model-runtime.ts:281] [E: packages/coding-agent/src/core/model-runtime.ts:282] [E: packages/coding-agent/src/core/model-runtime.ts:283] [E: packages/coding-agent/src/core/model-runtime.ts:284] [E: packages/coding-agent/src/core/model-runtime.ts:285]。没有 overlay 的 built-in 原样进入 `pi-ai Models`；存在配置层时交给 `composeModelProvider()`，合成错误被记录，且有 base 时回退到 base provider [E: packages/coding-agent/src/core/model-runtime.ts:301] [E: packages/coding-agent/src/core/model-runtime.ts:303] [E: packages/coding-agent/src/core/model-runtime.ts:306] [E: packages/coding-agent/src/core/model-runtime.ts:309] [E: packages/coding-agent/src/core/model-runtime.ts:313] [E: packages/coding-agent/src/core/model-runtime.ts:314]。

`models.json` 的 provider schema 支持 name、baseUrl、apiKey、api、radius OAuth、headers、compat、authHeader、custom models 与 modelOverrides [E: packages/coding-agent/src/core/model-config.ts:242] [E: packages/coding-agent/src/core/model-config.ts:243] [E: packages/coding-agent/src/core/model-config.ts:244] [E: packages/coding-agent/src/core/model-config.ts:245] [E: packages/coding-agent/src/core/model-config.ts:246] [E: packages/coding-agent/src/core/model-config.ts:247] [E: packages/coding-agent/src/core/model-config.ts:248] [E: packages/coding-agent/src/core/model-config.ts:249] [E: packages/coding-agent/src/core/model-config.ts:250] [E: packages/coding-agent/src/core/model-config.ts:251] [E: packages/coding-agent/src/core/model-config.ts:252]。custom model 的 `id` 必填，其余 capability/cost/header/compat 字段可选；override 是 metadata/cost/header/compat/samplingParams/samplingParamsByThinkingLevel 的 partial layer [E: packages/coding-agent/src/core/model-config.ts:199] [E: packages/coding-agent/src/core/model-config.ts:200] [E: packages/coding-agent/src/core/model-config.ts:202] [E: packages/coding-agent/src/core/model-config.ts:203] [E: packages/coding-agent/src/core/model-config.ts:208] [E: packages/coding-agent/src/core/model-config.ts:218]。

`models.json` 的 custom model（`ModelDefinitionSchema`）和 `modelOverrides`（`ModelOverrideSchema`）都可选 `samplingParamsByThinkingLevel`。key 是 pi thinking level：`off`、`minimal`、`low`、`medium`、`high`、`xhigh`、`max`，值是任意 sampling record。字段名写在 `models.json` 的 model / modelOverride 上。[E: packages/coding-agent/src/core/model-config.ts:67] [E: packages/coding-agent/src/core/model-config.ts:68] [E: packages/coding-agent/src/core/model-config.ts:74] [E: packages/coding-agent/src/core/model-config.ts:213] [E: packages/coding-agent/src/core/model-config.ts:237]

新建 custom model 时 `modelFromJson` 原样拷贝 `samplingParams` 与 `samplingParamsByThinkingLevel`。[E: packages/coding-agent/src/core/provider-composer.ts:244] [E: packages/coding-agent/src/core/provider-composer.ts:245]

`modelOverrides` 在合成末层经 `applyModelOverride` 作用到 chat model。`samplingParams` 按 key 浅合并，override 覆盖 base，override 缺该字段则保留 base。`samplingParamsByThinkingLevel` 走 `mergeSamplingParamsByThinkingLevel`：override map 缺省则保留 base map；否则按上述 level 遍历，某个 level 在 override 里有 record 时，该 level 再按 key 浅合并（`{ ...base[level], ...override[level] }`），override 没写的 level 保留 base 的那一条。[E: packages/coding-agent/src/core/provider-composer.ts:199] [E: packages/coding-agent/src/core/provider-composer.ts:200] [E: packages/coding-agent/src/core/provider-composer.ts:202] [E: packages/coding-agent/src/core/provider-composer.ts:164] [E: packages/coding-agent/src/core/provider-composer.ts:168] [E: packages/coding-agent/src/core/provider-composer.ts:170] [E: packages/coding-agent/src/core/provider-composer.ts:172] [E: packages/coding-agent/src/core/provider-composer.ts:573]

composer 的 `ProviderChatModelConfig` 有可选 `samplingParamsByThinkingLevel`。`extensionModelFromDefinition` 展开 definition，因此带这个字段的 composer model config 会拷到 `Model` 上。[E: packages/coding-agent/src/core/provider-composer.ts:72] [E: packages/coding-agent/src/core/provider-composer.ts:297]

OpenAI Completions compat schema 现在接受 `thinkingFormat: "baseten"` 与 `chatTemplateArgs` record；`mergeCompat()` 将它与 `chatTemplateKwargs` 一样作为 nested object 合并，避免 model override 整体丢掉 base 的 template args。[E: packages/coding-agent/src/core/model-config.ts:95] [E: packages/coding-agent/src/core/model-config.ts:100] [E: packages/coding-agent/src/core/model-config.ts:110] [E: packages/coding-agent/src/core/model-config.ts:111] [E: packages/coding-agent/src/core/provider-composer.ts:122] [E: packages/coding-agent/src/core/provider-composer.ts:131] [E: packages/coding-agent/src/core/provider-composer.ts:138]

`ModelConfig.load()` 接受带注释的 JSON，缺文件返回空配置，parse/schema 错误保存在 config error 中；成功后每个 provider config 会 clone、deep-freeze 后存入 map [E: packages/coding-agent/src/core/model-config.ts:294] [E: packages/coding-agent/src/core/model-config.ts:295] [E: packages/coding-agent/src/core/model-config.ts:299] [E: packages/coding-agent/src/core/model-config.ts:301] [E: packages/coding-agent/src/core/model-config.ts:310] [E: packages/coding-agent/src/core/model-config.ts:318] [E: packages/coding-agent/src/core/model-config.ts:329] [E: packages/coding-agent/src/core/model-config.ts:330]。

`composeModelProvider()` 的层次顺序是 built-in → `models.json` custom/upsert → extension model replacement → `models.json` modelOverrides；它还合成 API-key/OAuth auth，并选择 built-in、extension 或 compat API stream implementation [E: packages/coding-agent/src/core/provider-composer.ts:542] [E: packages/coding-agent/src/core/provider-composer.ts:548] [E: packages/coding-agent/src/core/provider-composer.ts:556] [E: packages/coding-agent/src/core/provider-composer.ts:571] [E: packages/coding-agent/src/core/provider-composer.ts:578] [E: packages/coding-agent/src/core/provider-composer.ts:579] [E: packages/coding-agent/src/core/provider-composer.ts:590] [E: packages/coding-agent/src/core/provider-composer.ts:593] [E: packages/coding-agent/src/core/provider-composer.ts:598]。

## Virtual models overlay

Virtual model 不是 `composeModelProvider()` 的一层，也不走 `models.json`。`ModelRuntime` 把它们单独放在 `virtualModels: Map<providerId, Map<modelId, RegisteredVirtualModel>>`；`recomposeProvider()` 先得到不含 virtual 的物理 provider，再在有 virtual 条目时调用 `withVirtualModels(providerId, provider, virtualModels)` 写进 `pi-ai Models` [E: packages/coding-agent/src/core/model-runtime.ts:179] [E: packages/coding-agent/src/core/model-runtime.ts:290] [E: packages/coding-agent/src/core/model-runtime.ts:291] [E: packages/coding-agent/src/core/model-runtime.ts:292] [E: packages/coding-agent/src/core/model-runtime.ts:293]。没有物理 provider、只剩 virtual 条目时，`withVirtualModels()` 会造一个 keyless provider（`auth.apiKey.resolve` 返回 `{ auth: {}, source: "virtual" }`）[E: packages/coding-agent/src/core/virtual-models.ts:206] [E: packages/coding-agent/src/core/virtual-models.ts:210]。

`registerVirtualModel()` 拒绝空 provider/id，也拒绝与该 provider 已有**物理**模型同 id 的注册；同 provider+id 再注册会替换。只有 virtual、尚无 configured auth 的 provider 会被立刻标成 `source: "virtual"`，让 session restore 不必等后续 refresh [E: packages/coding-agent/src/core/model-runtime.ts:955] [E: packages/coding-agent/src/core/model-runtime.ts:957] [E: packages/coding-agent/src/core/model-runtime.ts:959] [E: packages/coding-agent/src/core/model-runtime.ts:965] [E: packages/coding-agent/src/core/model-runtime.ts:968] [E: packages/coding-agent/src/core/model-runtime.ts:968]。`unregisterVirtualModel()` 删空 map 后同样 `recomposeProvider()` [E: packages/coding-agent/src/core/model-runtime.ts:976] [E: packages/coding-agent/src/core/model-runtime.ts:979] [E: packages/coding-agent/src/core/model-runtime.ts:980]。

`withVirtualModels()` 把 virtual id 从物理 **chat** catalog 里藏掉；`stream` / `streamSimple` 遇到 `isVirtualModel(model)` 时走 `unroutedStream`，抛 `must be routed before streaming` [E: packages/coding-agent/src/core/virtual-models.ts:192] [E: packages/coding-agent/src/core/virtual-models.ts:218] [E: packages/coding-agent/src/core/virtual-models.ts:224] [E: packages/coding-agent/src/core/virtual-models.ts:233] [E: packages/coding-agent/src/core/virtual-models.ts:235]。因此 `ModelRuntime.stream()` 不会路由 virtual model。`streamSimple()` 在 `isVirtualModel(model)` 时先 `resolveModel(..., reason: "direct")`，再对流向物理模型的 `streamSimple()` 递归；跨 provider 时丢掉 caller 的 `apiKey`/`headers`/`env`，避免把虚拟 provider 的凭证发给另一家 [E: packages/coding-agent/src/core/model-runtime.ts:717] [E: packages/coding-agent/src/core/model-runtime.ts:721] [E: packages/coding-agent/src/core/model-runtime.ts:731] [E: packages/coding-agent/src/core/model-runtime.ts:732] [E: packages/coding-agent/src/core/model-runtime.ts:733]。`resolveModel()` 要求 router 返回有凭证的物理 chat model，并 clamp thinking level [E: packages/coding-agent/src/core/model-runtime.ts:994] [E: packages/coding-agent/src/core/model-runtime.ts:1020] [E: packages/coding-agent/src/core/model-runtime.ts:1022] [E: packages/coding-agent/src/core/model-runtime.ts:1023] [E: packages/coding-agent/src/core/model-runtime.ts:1024]。

agent-loop 内的 per-request 路由、session branch state、`model_change` 恢复不在本节点；那是 [subsys.coding-agent.virtual-models](virtual-models.md) 的权威范围。本节点只负责 catalog overlay 与 runtime 入口。

`registerToolRenderer()` **不是** `ModelRuntime` / `ModelRegistry` 的方法。它属于 extension factory：`createExtensionAPI` 把它写进 `extension.toolRenderers`，由 [surface.extensions.contribution-points](../../surface/extensions/contribution-points.md) 与 [spine.extension-lifecycle](../../spine/extension-lifecycle.md) 覆盖。不要把 MCP 工具渲染器注册和 virtual model overlay 混在这个文件里。[E: packages/coding-agent/src/core/extensions/loader.ts:367] [I]

## Inventory 与 availability

`getModels()`/`getModel()` 是 last-known catalog 的同步读取；`getAvailable()` 在未指定 provider 时会等待正在进行的 availability refresh，并以 auth check 结果过滤 provider [E: packages/coding-agent/src/core/model-runtime.ts:441] [E: packages/coding-agent/src/core/model-runtime.ts:445] [E: packages/coding-agent/src/core/model-runtime.ts:481] [E: packages/coding-agent/src/core/model-runtime.ts:495] [E: packages/coding-agent/src/core/model-runtime.ts:496]。`getAvailableSnapshot()` 只读当前 snapshot，不等 refresh [E: packages/coding-agent/src/core/model-runtime.ts:499]。refresh 同时取 available models、每个 provider 的 auth check 和 credential metadata，生成 `all`、`available`、configured/stored provider sets 与 auth map [E: packages/coding-agent/src/core/model-runtime.ts:336] [E: packages/coding-agent/src/core/model-runtime.ts:337] [E: packages/coding-agent/src/core/model-runtime.ts:346] [E: packages/coding-agent/src/core/model-runtime.ts:355] [E: packages/coding-agent/src/core/model-runtime.ts:357] [E: packages/coding-agent/src/core/model-runtime.ts:358] [E: packages/coding-agent/src/core/model-runtime.ts:359] [E: packages/coding-agent/src/core/model-runtime.ts:360]。

动态 catalog 的 `FileModelsStore` 复用 locked JSON backend，以 provider id 为 key 读写 `ModelsStoreEntry` [E: packages/coding-agent/src/core/models-store.ts:47] [E: packages/coding-agent/src/core/models-store.ts:52] [E: packages/coding-agent/src/core/models-store.ts:120] [E: packages/coding-agent/src/core/models-store.ts:127] [E: packages/coding-agent/src/core/models-store.ts:130]。`pi-ai Models.refresh()` 总是先跑 cache-only `refreshModels` phase (`allowNetwork: false`), 然后在 `allowNetwork` 为真时再跑 networked phase;这不是失败后的 fallback [E: packages/ai/src/models.ts:551] [E: packages/ai/src/models.ts:576] [E: packages/ai/src/models.ts:578] [E: packages/ai/src/models.ts:582]。provider error 汇总返回 [E: packages/ai/src/models.ts:585] [E: packages/ai/src/models.ts:589] [E: packages/ai/src/models.ts:610]。

## Auth 与请求

runtime auth 状态按 runtime override、stored credential、`models.json`/extension configured key、ambient auth check 的顺序呈现 [E: packages/coding-agent/src/core/model-runtime.ts:638] [E: packages/coding-agent/src/core/model-runtime.ts:639] [E: packages/coding-agent/src/core/model-runtime.ts:640] [E: packages/coding-agent/src/core/model-runtime.ts:641] [E: packages/coding-agent/src/core/model-runtime.ts:645] [E: packages/coding-agent/src/core/model-runtime.ts:646] [E: packages/coding-agent/src/core/model-runtime.ts:647]。`setRuntimeApiKey()` 更新 credential overlay 后 `synchronizeCredentialState()`，因此首次 `--api-key` 不需要写入 `auth.json` [E: packages/coding-agent/src/core/model-runtime.ts:613] [E: packages/coding-agent/src/core/model-runtime.ts:616] [E: packages/coding-agent/src/core/model-runtime.ts:617] [E: packages/coding-agent/src/core/runtime-credentials.ts:12]。

请求前 `prepareRequest()` 要求 provider 与 resolved auth 都存在；resolved baseUrl 覆盖 request model，显式 request API key 胜过 resolved key，headers/env 按字段合并 [E: packages/coding-agent/src/core/model-runtime.ts:650] [E: packages/coding-agent/src/core/model-runtime.ts:661] [E: packages/coding-agent/src/core/model-runtime.ts:662] [E: packages/coding-agent/src/core/model-runtime.ts:668] [E: packages/coding-agent/src/core/model-runtime.ts:672] [E: packages/coding-agent/src/core/model-runtime.ts:678] [E: packages/coding-agent/src/core/model-runtime.ts:684]。`stream`/`streamSimple` 都延迟执行这一步，再委托拥有该 model 的 provider；virtual model 只在 `streamSimple` 里先 route [E: packages/coding-agent/src/core/model-runtime.ts:691] [E: packages/coding-agent/src/core/model-runtime.ts:699] [E: packages/coding-agent/src/core/model-runtime.ts:703] [E: packages/coding-agent/src/core/model-runtime.ts:715] [E: packages/coding-agent/src/core/model-runtime.ts:717] [E: packages/coding-agent/src/core/model-runtime.ts:738]。

`getModels()` / `getModel()` 仍是 chat-only 同步读取;`getModelsOfType(type)` / `getModelOfType(type, ...)` / `getAllModels()` 才覆盖 `chat` / `image` / `classifier`。[E: packages/coding-agent/src/core/model-runtime.ts:441] [E: packages/coding-agent/src/core/model-runtime.ts:449] [E: packages/coding-agent/src/core/model-runtime.ts:453] [E: packages/coding-agent/src/core/model-runtime.ts:461] `generateImages()` / `classify()` 各自 `assertImageModel` / `assertClassifierModel`,再 `prepareRequest()` 做同一套 request-time auth,最后要求 provider 实现对应方法;失败返回 `imageErrorResult` / `classifierErrorResult` 而不是抛给调用方。[E: packages/coding-agent/src/core/model-runtime.ts:783] [E: packages/coding-agent/src/core/model-runtime.ts:789] [E: packages/coding-agent/src/core/model-runtime.ts:791] [E: packages/coding-agent/src/core/model-runtime.ts:794] [E: packages/coding-agent/src/core/model-runtime.ts:796] [E: packages/coding-agent/src/core/model-runtime.ts:800] [E: packages/coding-agent/src/core/model-runtime.ts:806] [E: packages/coding-agent/src/core/model-runtime.ts:808] [E: packages/coding-agent/src/core/model-runtime.ts:811] [E: packages/coding-agent/src/core/model-runtime.ts:813]

`composeModelProvider()` 的 type overlay:`getModels()` 仍 filter `isModelType(..., "chat")`,`getAllModels()` 保留全部 type。extension `ProviderModelConfig` 是 `chat` | `image` | `classifier` 判别联合,`extensionModelFromDefinition()` 按 `definition.type` 填对应 api;extension `images` / `classifiers` map 按 `model.api` 覆盖 base `generateImages` / `classify`。`models.json` custom models 仍走 chat `modelFromJson`;`modelOverrides` 也只 apply 到 chat。[E: packages/coding-agent/src/core/provider-composer.ts:88] [E: packages/coding-agent/src/core/provider-composer.ts:281] [E: packages/coding-agent/src/core/provider-composer.ts:291] [E: packages/coding-agent/src/core/provider-composer.ts:294] [E: packages/coding-agent/src/core/provider-composer.ts:571] [E: packages/coding-agent/src/core/provider-composer.ts:611] [E: packages/coding-agent/src/core/provider-composer.ts:654] [E: packages/coding-agent/src/core/provider-composer.ts:657] [E: packages/coding-agent/src/core/provider-composer.ts:666] [E: packages/coding-agent/src/core/provider-composer.ts:669]

login/logout 委托 `pi-ai Models`，随后 `synchronizeCredentialState()` 重组 provider 并 refresh availability [E: packages/coding-agent/src/core/model-runtime.ts:817] [E: packages/coding-agent/src/core/model-runtime.ts:825] [E: packages/coding-agent/src/core/model-runtime.ts:826] [E: packages/coding-agent/src/core/model-runtime.ts:831] [E: packages/coding-agent/src/core/model-runtime.ts:834] [E: packages/coding-agent/src/core/model-runtime.ts:835]。runtime `refresh()` 先 reload `models.json` 并 `configureRadiusProviders()`，再按 `providers` 局部 recompose 或全量 rebuild [E: packages/coding-agent/src/core/model-runtime.ts:839] [E: packages/coding-agent/src/core/model-runtime.ts:840] [E: packages/coding-agent/src/core/model-runtime.ts:841] [E: packages/coding-agent/src/core/model-runtime.ts:843] [E: packages/coding-agent/src/core/model-runtime.ts:846]。

## Extension 注册与兼容 facade

native `Provider` 与旧式 `ProviderConfigInput` 都可注册；旧式注册先验证，再把非 `undefined` 字段合并到上次 registration，重组单个 provider 并异步无网络 refresh [E: packages/coding-agent/src/core/model-runtime.ts:882] [E: packages/coding-agent/src/core/model-runtime.ts:919] [E: packages/coding-agent/src/core/model-runtime.ts:922] [E: packages/coding-agent/src/core/model-runtime.ts:926] [E: packages/coding-agent/src/core/model-runtime.ts:929] [E: packages/coding-agent/src/core/model-runtime.ts:932] [E: packages/coding-agent/src/core/model-runtime.ts:939]。

`ModelRegistry` constructor 只保存一个 `ModelRuntime`；`getAll`、`getAvailable`、`find`、auth 查询、provider registration、`stream` / `streamSimple` / `complete`、以及 `getModelsOfType` / `classify` / `generateImages` / `registerVirtualModel` 全部委托 runtime [E: packages/coding-agent/src/core/model-registry.ts:48] [E: packages/coding-agent/src/core/model-registry.ts:51] [E: packages/coding-agent/src/core/model-registry.ts:64] [E: packages/coding-agent/src/core/model-registry.ts:68] [E: packages/coding-agent/src/core/model-registry.ts:72] [E: packages/coding-agent/src/core/model-registry.ts:129] [E: packages/coding-agent/src/core/model-registry.ts:138] [E: packages/coding-agent/src/core/model-registry.ts:151] [E: packages/coding-agent/src/core/model-registry.ts:173] [E: packages/coding-agent/src/core/model-registry.ts:182] [E: packages/coding-agent/src/core/model-registry.ts:225]。facade 的 `getAvailable()` 读的是 `getAvailableSnapshot()`，**不等** in-flight availability refresh [E: packages/coding-agent/src/core/model-registry.ts:68] [E: packages/coding-agent/src/core/model-registry.ts:69]。这个文件仍是 extension API 的兼容面，不是核心 state owner [I]。

`ModelRegistry.stream()` / `streamSimple()` 在 request-time 走 `ModelRuntime.prepareRequest()`(解析 auth、headers、baseUrl)再调用拥有该 model 的 provider；`streamSimple` 还会对 virtual model 做 `direct` 路由。[E: packages/coding-agent/src/core/model-registry.ts:129] [E: packages/coding-agent/src/core/model-registry.ts:138] [E: packages/coding-agent/src/core/model-runtime.ts:691] [E: packages/coding-agent/src/core/model-runtime.ts:715] [E: packages/coding-agent/src/core/model-runtime.ts:717] 扩展应通过 `ctx.modelRegistry.stream` / `streamSimple` 调用 `pi.registerProvider()` 注册的自定义 provider; `#8964` 回归测试断言这些 facade 能带上 extension `apiKey`,而 `pi-ai/compat` 的 `getApiProvider()` 看不到该 registration。 [E: packages/coding-agent/test/suite/regressions/8964-extension-provider-streaming.test.ts:7] [E: packages/coding-agent/test/suite/regressions/8964-extension-provider-streaming.test.ts:36] [E: packages/coding-agent/test/suite/regressions/8964-extension-provider-streaming.test.ts:52]

`ModelRegistry.refresh(options?)` 和 `ModelRuntime.refresh(options)` 都接受 `ModelsRefreshOptions` 并返回 `ModelsRefreshResult`: options 含 `allowNetwork`、`providers`、`force`、`signal`;result 含 `aborted` 和 per-provider `errors` map [E: packages/coding-agent/src/core/model-registry.ts:56] [E: packages/coding-agent/src/core/model-runtime.ts:839] [E: packages/ai/src/models.ts:97] [E: packages/ai/src/models.ts:98] [E: packages/ai/src/models.ts:100] [E: packages/ai/src/models.ts:102] [E: packages/ai/src/models.ts:106] [E: packages/ai/src/models.ts:107] [E: packages/ai/src/models.ts:108]。runtime refresh 把 `allowNetwork` 默认成 `modelNetworkEnabled`，最后 refresh provider availability [E: packages/coding-agent/src/core/model-runtime.ts:848] [E: packages/coding-agent/src/core/model-runtime.ts:850] [E: packages/coding-agent/src/core/model-runtime.ts:874]。

interactive 全 catalog refresh 不直接并发打 `modelRuntime.refresh()`; `refreshModelCatalogs()` 按 runtime WeakMap 共享同一个 in-flight refresh, 每个 caller 用自己的 `AbortSignal` wait。一个 waiter abort 只减少 waiters;最后一个 waiter 离开才 abort 共享 operation [E: packages/coding-agent/src/modes/interactive/model-catalog-refresh.ts:16] [E: packages/coding-agent/src/modes/interactive/model-catalog-refresh.ts:18] [E: packages/coding-agent/src/modes/interactive/model-catalog-refresh.ts:19] [E: packages/coding-agent/src/modes/interactive/model-catalog-refresh.ts:33] [E: packages/coding-agent/src/modes/interactive/model-catalog-refresh.ts:36] [E: packages/coding-agent/src/modes/interactive/model-catalog-refresh.ts:37] [E: packages/coding-agent/test/model-catalog-refresh.test.ts:23] [E: packages/coding-agent/test/model-catalog-refresh.test.ts:32] [E: packages/coding-agent/test/model-catalog-refresh.test.ts:38] [E: packages/coding-agent/test/model-catalog-refresh.test.ts:54]。`InteractiveMode.run()` 在非 `PI_OFFLINE` 时用这条 shared path, 15s timeout [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1141] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1143] [E: packages/coding-agent/src/modes/interactive/interactive-mode.ts:1144]。

`getApiKeyAndHeaders()` 的 success shape 现在把 headers 定义为 `ProviderHeaders`，并原样返回 compatibility 或 resolved auth headers；不再过滤值为 `null` 的 entries。[E: packages/coding-agent/src/core/model-registry.ts:33] [E: packages/coding-agent/src/core/model-registry.ts:37] [E: packages/coding-agent/src/core/model-registry.ts:91] [E: packages/coding-agent/src/core/model-registry.ts:99] [E: packages/coding-agent/src/core/model-registry.ts:102] `null` 是 header deletion marker，不是空 header value；Cloudflare regression test 要求 facade 保留 `Authorization: null` 与 `x-api-key: null`，同时保留实际 `cf-aig-authorization`。[E: packages/coding-agent/test/model-registry.test.ts:1253] [E: packages/coding-agent/test/model-registry.test.ts:1255] [E: packages/coding-agent/test/model-registry.test.ts:1258] [E: packages/coding-agent/test/model-registry.test.ts:1260] [E: packages/coding-agent/test/model-registry.test.ts:1261] [E: packages/coding-agent/test/model-registry.test.ts:1262]

## Sources

- `packages/coding-agent/src/core/model-runtime.ts`
- `packages/coding-agent/src/core/model-registry.ts`
- `packages/coding-agent/src/core/virtual-models.ts`
- `packages/coding-agent/test/model-registry.test.ts`
- `packages/coding-agent/test/suite/regressions/8964-extension-provider-streaming.test.ts`
- `packages/coding-agent/docs/extensions.md`
- `packages/coding-agent/src/modes/interactive/model-catalog-refresh.ts`
- `packages/coding-agent/test/model-catalog-refresh.test.ts`
- `packages/coding-agent/src/core/model-config.ts`
- `packages/coding-agent/src/core/models-store.ts`
- `packages/coding-agent/src/core/provider-composer.ts`
- `packages/coding-agent/src/core/runtime-credentials.ts`
- `packages/coding-agent/src/core/extensions/loader.ts`
- `packages/ai/src/models.ts`
- `packages/ai/src/providers/all.ts`

## 相关

- [subsys.coding-agent.virtual-models](virtual-models.md) - `pi-virtual` 路由、session branch state、`model_change` 恢复；本节点只做 catalog overlay。
- [subsys.coding-agent.model-resolver](model-resolver.md) - CLI 与 scope 如何从 runtime inventory 选择具体 model。
- [subsys.coding-agent.auth-storage](auth-storage.md) - persisted credential 与 runtime key overlay。
- [subsys.ai.provider-registry](../ai/provider-registry.md) - `pi-ai` provider/Models collection 的底层契约。
- [subsys.ai.model-discovery](../ai/model-discovery.md) - 动态 provider catalog refresh 与 cache restore。
- [surface.extensions.contribution-points](../../surface/extensions/contribution-points.md) - `registerToolRenderer()` 等贡献点；不在 ModelRegistry。
- [spine.extension-lifecycle](../../spine/extension-lifecycle.md) - factory 注册阶段（含 `registerToolRenderer`）。
