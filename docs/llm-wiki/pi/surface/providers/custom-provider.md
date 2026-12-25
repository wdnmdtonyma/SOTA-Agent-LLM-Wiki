---
id: surface.providers.custom-provider
title: 自定义 provider(扩展与 models.json)
kind: surface
tier: T1
pkg: ai
source:
  - packages/coding-agent/docs/custom-provider.md
  - packages/coding-agent/docs/models-configuration.md
  - packages/coding-agent/docs/models.md
  - packages/coding-agent/docs/settings.md
  - packages/coding-agent/docs/extensions.md
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/model-config.ts
  - packages/coding-agent/src/core/provider-composer.ts
  - packages/coding-agent/src/core/model-registry.ts
  - packages/coding-agent/test/suite/regressions/8964-extension-provider-streaming.test.ts
  - packages/ai/src/types.ts
  - packages/ai/src/utils/transcript.ts
  - packages/ai/src/models.ts
symbols:
  - ProviderConfig
  - registerProvider
  - unregisterProvider
  - TranscriptContext
  - getCurrentSystemPrompt
  - getCurrentTools
related:
  - surface.extensions.contribution-points
  - subsys.coding-agent.model-registry
  - ref.ai.wire-protocol-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `surface.providers.custom-provider` 说明 Pi 暴露给用户的两条自定义 provider 路径：复用已有 wire 协议时编辑 `~/.pi/agent/models.json`（支持 chat / image / classifier 三类模型与对应 override 映射），需要自定义生命周期、OAuth 或新 streaming 实现时调用扩展 API `pi.registerProvider()`。

## 能回答的问题

- 自定义 provider 应该写 `models.json` 还是扩展 `pi.registerProvider()`?
- `models.json` 如何声明 `"type": "image" | "classifier"` 模型以及 `imageModelOverrides` / `classifierModelOverrides`?
- 自定义 streaming 为什么必须接收 `TranscriptContext` 并使用 `getCurrentSystemPrompt` / `getCurrentTools`?
- `onPayload`、`onResponse`、`onProviderStreamEvent` 在自定义 stream 里怎样调用?
- `ProviderConfig` 与 `ProviderChatModelConfig` / `ProviderImageModelConfig` / `ProviderClassifierModelConfig` 有哪些字段（含 `rank`、`label`、`samplingParamsByThinkingLevel`）?
- 覆盖内置 provider、跨类型 API 校验与注销语义是什么?

## 1 两条自定义路径

`models.json` 是配置型入口（完整 schema 文档见 `packages/coding-agent/docs/models-configuration.md`），适合复用现有 wire API 的 endpoint、proxies、Ollama、vLLM 与 LM Studio [E: packages/coding-agent/docs/models-configuration.md:5] [E: packages/coding-agent/docs/custom-provider.md:3]。

扩展型入口是 `pi.registerProvider()`，同时提供 native `Provider` 重载与 legacy `(name, ProviderConfig)` 重载 [E: packages/coding-agent/src/core/extensions/types.ts:1962] [E: packages/coding-agent/src/core/extensions/types.ts:1963]。Pi 会等待 async extension factory 完成，使动态注册的 provider 在启动选择和 `pi --list-models` 中立即可见 [E: packages/coding-agent/docs/custom-provider.md:21]。

## 2 自定义 stream 必须读 `TranscriptContext`

公开 `Models.stream` / `streamSimple` 仍接收 `Context`，在 dispatch 前通过 `normalizeContext()` 转为品牌化的 `TranscriptContext`：`systemPrompt` 与 `tools` 折叠进首条 `SystemMessage` 的 `content`、`sections` 与 `toolsAdded` / `toolsRemoved` [E: packages/ai/src/types.ts:825] [E: packages/ai/src/types.ts:839] [E: packages/ai/src/models.ts:972] [E: packages/ai/src/utils/transcript.ts:30]。

`ProviderConfig.streamSimple` 的签名接收 `context: TranscriptContext`；实现必须用 `getCurrentSystemPrompt(context.messages)` 与 `getCurrentTools(context.messages)` 读取当前 prompt 与 tools；模型不支持中途 system 消息时调用 `collapseSystemMessages(context)` [E: packages/coding-agent/src/core/extensions/types.ts:2054] [E: packages/coding-agent/docs/custom-provider.md:182] [E: packages/ai/src/utils/transcript.ts:58] [E: packages/ai/src/utils/transcript.ts:99] [E: packages/ai/src/utils/transcript.ts:108]。

自定义 stream 须兑现 `SimpleStreamOptions` 的观测钩子：发送前调用 `options.onPayload` 并使用返回对象；收到 HTTP 响应（含 4xx/5xx 与重试）时消费 body 前调用 `options.onResponse`；归一化每个事件前 `await options.onProviderStreamEvent?.(providerEvent, model)`；透传 abort signal 与 provider-scoped env [E: packages/coding-agent/docs/custom-provider.md:199] [E: packages/coding-agent/docs/custom-provider.md:200] [E: packages/coding-agent/docs/custom-provider.md:201]。扩展自身发起请求应走 `ctx.modelRegistry.stream()` / `streamSimple()` [E: packages/coding-agent/src/core/model-registry.ts:134] [E: packages/coding-agent/src/core/model-registry.ts:138] [E: packages/coding-agent/test/suite/regressions/8964-extension-provider-streaming.test.ts:7]。

## 3 `models.json` 配置面（含 image / classifier 与 overrides）

`models.json` 的 provider 对象支持 `name`、`baseUrl`、`apiKey`、`api`、`oauth`（`"radius"`，需 `baseUrl`）、`headers`、`compat`、`authHeader`、`models`、`modelOverrides`、`imageModelOverrides`、`classifierModelOverrides` [E: packages/coding-agent/src/core/model-config.ts:189] [E: packages/coding-agent/docs/models-configuration.md:13]。

- `models` 支持三种 `type`：省略或 `"chat"`（`ChatModelDefinitionSchema`）、`"image"`（`ImageModelDefinitionSchema`，`output` 默认 `["image"]` 且必须含 `"image"`）、`"classifier"`（`ClassifierModelDefinitionSchema`，必填 `contextWindow`，可选 `SystemOneCompat`）。provider 的 `api` 仅用于 chat 模型；image 与 classifier 除非替换同 type 同 id 已有模型，否则必须显式写 `api` [E: packages/coding-agent/src/core/model-config.ts:84] [E: packages/coding-agent/src/core/model-config.ts:103] [E: packages/coding-agent/src/core/model-config.ts:111] [E: packages/coding-agent/docs/models-configuration.md:34] [E: packages/coding-agent/docs/models-configuration.md:67] [E: packages/coding-agent/docs/models-configuration.md:93]。
- 三套 override 映射按模型类型分治：`modelOverrides`（chat）、`imageModelOverrides`（image）、`classifierModelOverrides`（classifier），使同 id 的 chat 与 image/decision 模型可独立覆盖 [E: packages/coding-agent/src/core/model-config.ts:135] [E: packages/coding-agent/src/core/model-config.ts:153] [E: packages/coding-agent/src/core/model-config.ts:158] [E: packages/coding-agent/docs/models-configuration.md:120] [E: packages/coding-agent/docs/models-configuration.md:151] [E: packages/coding-agent/docs/models-configuration.md:175] [E: packages/coding-agent/src/core/provider-composer.ts:254] [E: packages/coding-agent/src/core/provider-composer.ts:261]。注意不要与 `settings.json` 的 `compaction.modelOverrides` 混淆 [E: packages/coding-agent/docs/settings.md:79]。
- `samplingParamsByThinkingLevel` 可写在 `models` 或 `modelOverrides` 中，经 `mergeSamplingParamsByThinkingLevel()` 按 thinking level 浅合并 [E: packages/coding-agent/src/core/model-config.ts:99] [E: packages/coding-agent/src/core/model-config.ts:148] [E: packages/coding-agent/src/core/provider-composer.ts:202]。
- `checkApiType()` 会拒绝把另一模型类型的内置 API 误填到当前模型（如给 `"type": "image"` 填 `"typesafe-system-one"`）[E: packages/coding-agent/src/core/provider-composer.ts:408] [E: packages/coding-agent/src/core/provider-composer.ts:296] [E: packages/coding-agent/src/core/provider-composer.ts:340]。

## 4 扩展 API：`ProviderConfig` 与三类模型配置

`ExtensionAPI.registerProvider` 与 `unregisterProvider` 声明在 `packages/coding-agent/src/core/extensions/types.ts` [E: packages/coding-agent/src/core/extensions/types.ts:1962] [E: packages/coding-agent/src/core/extensions/types.ts:1963] [E: packages/coding-agent/src/core/extensions/types.ts:1978]。`ProviderConfig` 暴露 `name`、`baseUrl`、`apiKey`、`api`、`streamSimple`、`images`、`classifiers`、`headers`、`authHeader`、`models`、`refreshModels`、`getDefaultModelId` 与 `oauth` [E: packages/coding-agent/src/core/extensions/types.ts:2035] [E: packages/coding-agent/src/core/extensions/types.ts:2054]。

模型配置接口现统一定义在 `provider-composer.ts` 并由 `extensions/types.ts` re-export：`ProviderChatModelConfig`（含 `samplingParamsByThinkingLevel`、`rank`、`label`）、`ProviderImageModelConfig`（`type: "image"`, `output`）、`ProviderClassifierModelConfig`（`type: "classifier"`, `contextWindow`, `compat`）[E: packages/coding-agent/src/core/provider-composer.ts:83] [E: packages/coding-agent/src/core/provider-composer.ts:85] [E: packages/coding-agent/src/core/provider-composer.ts:89] [E: packages/coding-agent/src/core/provider-composer.ts:103] [E: packages/coding-agent/src/core/provider-composer.ts:109] [E: packages/coding-agent/src/core/provider-composer.ts:116]。`rank` 为全局跨 provider 排序权重（低者优先，默认 0），`label` 在 `/model` 与搜索中显示 [E: packages/coding-agent/docs/custom-provider.md:151] [E: packages/coding-agent/docs/custom-provider.md:153]。

`apiKey` 与自定义 headers 复用 config value 语法：`$ENV_VAR` / `${ENV_VAR}` 或前导 `!command` [E: packages/coding-agent/src/core/extensions/types.ts:2041]。

## 5 注册、注销与替换语义

仅提供 `baseUrl` / `headers` 而不提供 `models` 时保留内置模型（含 chat/image/classifier）；提供 `models` 会替换该 provider 全部现有模型 [E: packages/coding-agent/docs/custom-provider.md:30] [E: packages/coding-agent/src/core/extensions/types.ts:2068]。`pi.unregisterProvider(name)` 移除动态注册并恢复被覆盖的内置 provider [E: packages/coding-agent/src/core/extensions/types.ts:1978]。

`ExtensionRuntimeState` 维护 `pendingProviderRegistrations` 与 `pendingNativeProviderRegistrations`，并暴露 `registerProvider` / `unregisterProvider` [E: packages/coding-agent/src/core/extensions/types.ts:2220] [E: packages/coding-agent/src/core/extensions/types.ts:2223] [E: packages/coding-agent/src/core/extensions/types.ts:2225] [E: packages/coding-agent/src/core/extensions/types.ts:2247] [E: packages/coding-agent/src/core/extensions/types.ts:2249]。

## 6 OAuth 与错误归一化

`ProviderConfig.oauth` 需提供 `name`、`login()`、`refreshToken()`、`getApiKey()`，可选 `isSubscription` 与 `modifyModels()`（`usesCallbackServer` 已 deprecated）[E: packages/coding-agent/src/core/extensions/types.ts:2080] [E: packages/coding-agent/src/core/provider-composer.ts:53]。若自定义服务使用未知的上下文溢出报错，可在受保护的 `message_end` handler 中归一化为 `context_length_exceeded` [E: packages/coding-agent/docs/custom-provider.md:210]。

## Gotcha

- `TranscriptContext` 不含 `systemPrompt` / `tools` 字段，必须用 `getCurrentSystemPrompt` / `getCurrentTools` 读取 [E: packages/ai/src/types.ts:839] [E: packages/ai/src/utils/transcript.ts:30]。
- `models.json` 里 `"type": "image"` 与 `"type": "classifier"` 条目不会继承 provider 级 chat `api`；新模型必须显式指定自身 `api` [E: packages/coding-agent/docs/models-configuration.md:34]。
- 逐 key 的 wire 协议目录在 [ref.ai.wire-protocol-catalog](../../reference/wire-protocol-catalog.md)（11 chat + 3 image + 5 classifier）。

## Sources

- packages/coding-agent/docs/custom-provider.md
- packages/coding-agent/docs/models-configuration.md
- packages/coding-agent/docs/models.md
- packages/coding-agent/docs/settings.md
- packages/coding-agent/docs/extensions.md
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/model-config.ts
- packages/coding-agent/src/core/provider-composer.ts
- packages/coding-agent/src/core/model-registry.ts
- packages/coding-agent/test/suite/regressions/8964-extension-provider-streaming.test.ts
- packages/ai/src/types.ts
- packages/ai/src/utils/transcript.ts
- packages/ai/src/models.ts

## 相关

- [surface.extensions.contribution-points](../extensions/contribution-points.md): 扩展贡献点总览。
- [subsys.coding-agent.model-registry](../../subsystems/coding-agent/model-registry.md): `ModelRegistry` 如何加载、合并、过滤和认证模型。
- [ref.ai.wire-protocol-catalog](../../reference/wire-protocol-catalog.md): 全部 19 个 wire API key 与 lazy wrapper。
