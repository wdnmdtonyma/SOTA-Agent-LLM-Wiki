---
id: subsys.ai.azure-openai-responses
title: Azure OpenAI Responses 协议
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/azure-openai-responses.ts
  - packages/ai/src/api/azure-openai-config.ts
  - packages/ai/src/api/azure-openai-responses.lazy.ts
  - packages/ai/src/api/openai-completions.ts
  - packages/ai/src/api/openai-completions.lazy.ts
  - packages/ai/src/api/openai-responses.ts
  - packages/ai/src/api/openai-responses-shared.ts
  - packages/ai/src/api/simple-options.ts
  - packages/ai/src/api/lazy.ts
  - packages/ai/src/providers/azure.ts
  - packages/ai/src/providers/azure.models.ts
  - packages/ai/src/providers/all.ts
  - packages/ai/src/models.ts
  - packages/ai/src/models.generated.ts
  - packages/ai/src/types.ts
  - packages/ai/src/utils/identity.ts
  - packages/ai/src/utils/provider-env.ts
  - packages/ai/src/utils/provider-retry.ts
  - packages/ai/src/auth/helpers.ts
  - packages/ai/catalog/providers/azure.ts
  - packages/ai/catalog/providers/deepseek.ts
  - packages/ai/catalog/families/deepseek.ts
  - packages/ai/test/azure-openai-base-url.test.ts
  - packages/ai/test/azure-openai-completions.test.ts
  - packages/ai/CHANGELOG.md
  - .gitignore
symbols:
  - stream
  - streamSimple
  - AzureOpenAIResponsesOptions
  - AzureEndpointOptions
  - azureProvider
  - resolveAzureConfig
  - resolveAzureBaseUrl
  - resolveDeploymentName
related:
  - subsys.ai.openai-responses
  - subsys.ai.openai-completions
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.provider-registry
  - subsys.ai.prompt-caching
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `azure-openai-responses` 是 pi-ai 的 Azure Responses wire id。当前 provider 工厂 `azureProvider()` 的 id 为 `"azure"`,同时注册 `azure-openai-responses` 与 `openai-completions`。endpoint/deployment 解析在 `azure-openai-config.ts`;Responses builder 把 deployment 名写入 `params.model`,再复用 `openai-responses-shared.ts` 产出 `AssistantMessageEventStream`。

## 能回答的问题

- `azureProvider()` 的 id 是什么,两条 wire API 如何注册与按 `model.api` 分派?
- Azure endpoint、resource name、deployment name 与 api-version 的优先级是什么?
- deployment 名在 Responses 与 Chat Completions 中分别在哪里写入请求?
- Azure Responses 在 `promptCacheKeyMode`、`onResponse`、`supportsStrictMode` 与 reasoning 回放上有哪些行为?
- `deepseek-v4-pro` 与 GPT-6.x 在 `packages/ai/catalog/providers/azure.ts` 中如何定义?

## 职责边界

`azureProvider()` 返回 `id: "azure"`、`name: "Azure"`,在 `builtinProviders()` 中注册,认证使用 `envApiKeyAuth("Azure OpenAI API key", ["AZURE_OPENAI_API_KEY"])`,模型来自 `Object.values(AZURE_MODELS)`(摊平 gitignored 的 `./data/azure.json`,在 `models.generated.ts` 挂到 `MODELS["azure"]`)。[E: packages/ai/src/providers/azure.ts:44] [E: packages/ai/src/providers/azure.ts:46] [E: packages/ai/src/providers/azure.ts:48] [E: packages/ai/src/providers/azure.ts:49] [E: packages/ai/src/providers/all.ts:7] [E: packages/ai/src/providers/all.ts:140] [E: packages/ai/src/providers/azure.models.ts:7] [E: packages/ai/src/models.generated.ts:7] [E: packages/ai/src/models.generated.ts:53] [E: packages/ai/CHANGELOG.md:448]

`api` map 有两项:`"azure-openai-responses"` → `azureOpenAIResponsesApi()`,以及 `"openai-completions"` → `azureStreams(openAICompletionsApi())`。`createProvider()` 按 `model.api` 经 `apiFor()` 查找实现。[E: packages/ai/src/providers/azure.ts:50] [E: packages/ai/src/providers/azure.ts:51] [E: packages/ai/src/providers/azure.ts:52] [E: packages/ai/src/models.ts:1148] [E: packages/ai/src/models.ts:1195] [E: packages/ai/src/models.ts:1202]

`AzureOpenAIResponsesOptions` 扩展 `AzureEndpointOptions`,增加 `reasoningEffort`、`toolChoice`、`reasoningSummary`;`AzureEndpointOptions` 定义 `azureApiVersion`、`azureResourceName`、`azureBaseUrl`、`azureDeploymentName`。[E: packages/ai/src/api/azure-openai-responses.ts:26] [E: packages/ai/src/api/azure-openai-responses.ts:27] [E: packages/ai/src/api/azure-openai-config.ts:7] [E: packages/ai/src/api/azure-openai-config.ts:8] [E: packages/ai/src/types.ts:312]

## 配置解析与 Deployment 注入

`resolveDeploymentName` 优先级:`options.azureDeploymentName` → `AZURE_OPENAI_DEPLOYMENT_NAME_MAP`(逗号分隔 `modelId=deploymentName`)→ `model.id`。[E: packages/ai/src/api/azure-openai-config.ts:14] [E: packages/ai/src/api/azure-openai-config.ts:27] [E: packages/ai/src/api/azure-openai-config.ts:28] [E: packages/ai/src/api/azure-openai-config.ts:32] [E: packages/ai/src/api/azure-openai-config.ts:34]

`resolveAzureBaseUrl` 优先级:`options.azureBaseUrl` → `AZURE_OPENAI_BASE_URL` → 由 `options.azureResourceName` / `AZURE_OPENAI_RESOURCE_NAME` 拼出的 ``https://${resourceName}.openai.azure.com/openai/v1`` → `model.baseUrl`;全空时抛错。`normalizeAzureBaseUrl` 仅对 `.openai.azure.com` / `.cognitiveservices.azure.com` / `.ai.azure.com` 的空、`/`、`/openai`、`/openai/v1/responses` 归一化为 `/openai/v1` 并清空 query,非 Azure proxy URL 保留 path 与 query。[E: packages/ai/src/api/azure-openai-config.ts:37] [E: packages/ai/src/api/azure-openai-config.ts:46] [E: packages/ai/src/api/azure-openai-config.ts:55] [E: packages/ai/src/api/azure-openai-config.ts:68] [E: packages/ai/src/api/azure-openai-config.ts:72] [E: packages/ai/src/api/azure-openai-config.ts:88] [E: packages/ai/test/azure-openai-base-url.test.ts:122] [E: packages/ai/test/azure-openai-base-url.test.ts:174]

`resolveAzureConfig` 返回 `{ baseUrl, apiVersion }`,`apiVersion` 默认 `"v1"`。所有环境变量读取均经 `getProviderEnvValue(name, options?.env)`。[E: packages/ai/src/api/azure-openai-config.ts:4] [E: packages/ai/src/api/azure-openai-config.ts:96] [E: packages/ai/src/api/azure-openai-config.ts:102] [E: packages/ai/src/utils/provider-env.ts:45]

deployment 名写入位置:
- **Responses**: `buildParams` 直接将 `deploymentName` 写入 `params.model`,assistant message 的 `model` 仍保留 catalog `model.id`。[E: packages/ai/src/api/azure-openai-responses.ts:45] [E: packages/ai/src/api/azure-openai-responses.ts:52] [E: packages/ai/src/api/azure-openai-responses.ts:193]
- **Chat Completions**: `azureStreams` 在 `lazyStream` 内先 `resolveAzureModel` 再用 `withDeploymentName` 包一层 `onPayload`,把 payload 的 `model` 改为 `deploymentName`(仅当与 `model.id` 不同时),再交给调用方的 `onPayload`。[E: packages/ai/src/providers/azure.ts:10] [E: packages/ai/src/providers/azure.ts:15] [E: packages/ai/src/providers/azure.ts:21] [E: packages/ai/src/providers/azure.ts:31] [E: packages/ai/src/api/lazy.ts:65] [E: packages/ai/test/azure-openai-completions.test.ts:229] [E: packages/ai/test/azure-openai-completions.test.ts:241]

## Catalog 规则(`catalog/providers/azure.ts`)

`packages/ai/catalog/providers/azure.ts` 通过 `ctx.providerModels("openai")` 将 `openai-responses` 模型克隆成 `api: "azure-openai-responses"`、`provider: "azure"`、`baseUrl: ""`,并用 `CONTEXT_WINDOW_OVERRIDES` 把 `gpt-5.4`、`gpt-5.5`、`gpt-5.6-{luna,sol,terra}`、`gpt-6-{astra,luna,sol}`、`gpt-6.1-{sol,terra}`、`gpt-6.2-{astra,sol}` 的 context window 覆盖为 `1050000`。[E: packages/ai/catalog/providers/azure.ts:7] [E: packages/ai/catalog/providers/azure.ts:18] [E: packages/ai/catalog/providers/azure.ts:19] [E: packages/ai/catalog/providers/azure.ts:27] [E: packages/ai/catalog/providers/azure.ts:32] [E: packages/ai/catalog/providers/azure.ts:34]

同时从 `ctx.providerModels("deepseek")` 克隆 `deepseek-v4-pro`,设为 `provider: "azure"`、`baseUrl: ""`、`cost: DEEPSEEK_V4_PRO_COST`(`input: 1.925, output: 3.828, cacheRead: 0.165, cacheWrite: 0`)。provider 级 `compat` 为 `openai-completions` 打开 `supportsStrictMode: true`,`finalize` 调用 `enableOpenAiGrammarTools` 并对 `openai-completions` 设置 `supportsMidConvoSystemMessages: true`、`thinkingFormat: "openai"`、`supportsLongCacheRetention: false`。[E: packages/ai/catalog/providers/azure.ts:24] [E: packages/ai/catalog/providers/azure.ts:44] [E: packages/ai/catalog/providers/azure.ts:45] [E: packages/ai/catalog/providers/azure.ts:48] [E: packages/ai/catalog/providers/azure.ts:50] [E: packages/ai/catalog/providers/azure.ts:54]

`packages/ai/catalog/families/deepseek.ts` 在 `provider === "azure"` 且 `deepseek-v4` 无自定义 `thinkingLevelMap` 时套用 `AZURE_DEEPSEEK_V4_THINKING_LEVEL_MAP`(`minimal/xhigh/max: null`,保留 `low/medium/high`)。[E: packages/ai/catalog/families/deepseek.ts:23] [E: packages/ai/catalog/families/deepseek.ts:62] [E: packages/ai/catalog/providers/deepseek.ts:24]

[U] 本 checkout 不含 `packages/ai/src/providers/data/azure.json`(被 `.gitignore` 忽略),因此逐模型生成的运行时 JSON 条目未直接核对,规则以 `packages/ai/catalog/providers/azure.ts` 与 `catalog/families/deepseek.ts` 为准。[E: .gitignore:11]

## 控制流与复用层差异

1. `stream` 同步创建 `AssistantMessageEventStream`,在 async IIFE 内解析 deployment 与 `apiKey`,创建 `new AzureOpenAI({ apiKey, apiVersion, dangerouslyAllowBrowser: true, fetch: options?.fetch, defaultHeaders: headers, baseURL: baseUrl })`。默认头来自 `getIdentityHeaders(model, options?.identity)`,随后叠加 `model.headers` 与 `options.headers`。[E: packages/ai/src/api/azure-openai-responses.ts:35] [E: packages/ai/src/api/azure-openai-responses.ts:67] [E: packages/ai/src/api/azure-openai-responses.ts:151] [E: packages/ai/src/api/azure-openai-responses.ts:159]
2. `buildParams` 以 `AZURE_TOOL_CALL_PROVIDERS`(`"openai"`, `"openai-codex"`, `"opencode"`, `"azure"`)调用 `prepareResponsesPrompt`,其中 `supportsStrictMode` 默认 `true`。`prompt_cache_key` 仅在 `model.compat?.promptCacheKeyMode !== "disabled"` 时写入 `clampOpenAIPromptCacheKey(options?.sessionId)`,`store` 固定 `false`。[E: packages/ai/src/api/azure-openai-responses.ts:17] [E: packages/ai/src/api/azure-openai-responses.ts:181] [E: packages/ai/src/api/azure-openai-responses.ts:187] [E: packages/ai/src/api/azure-openai-responses.ts:196] [E: packages/ai/src/api/azure-openai-responses.ts:197] [E: packages/ai/src/api/azure-openai-responses.ts:198] [E: packages/ai/test/azure-openai-base-url.test.ts:177]
3. `buildParams` 在具名字段(`max_output_tokens` 下限 16、`temperature`、`tools`、`tool_choice`、`reasoning` 与 `include: ["reasoning.encrypted_content"]`)之后调用 `resolveSamplingParams(model, reasoningEffort ?? "off", options?.samplingParams)` 并 `Object.assign`。[E: packages/ai/src/api/azure-openai-responses.ts:19] [E: packages/ai/src/api/azure-openai-responses.ts:201] [E: packages/ai/src/api/azure-openai-responses.ts:214] [E: packages/ai/src/api/azure-openai-responses.ts:224] [E: packages/ai/src/api/azure-openai-responses.ts:233] [E: packages/ai/src/api/azure-openai-responses.ts:235]
4. `retryProviderRequest` 以 `maxRetries: 0` 包裹 `client.responses.create(params, requestOptions).withResponse()`,通过 `onErrorResponse` 在 4xx/5xx 与每次重试尝试上触发 `options?.onResponse`;成功后在 push `start` 前再次调用 `options?.onResponse`。[E: packages/ai/src/api/azure-openai-responses.ts:84] [E: packages/ai/src/api/azure-openai-responses.ts:86] [E: packages/ai/src/api/azure-openai-responses.ts:92] [E: packages/ai/src/api/azure-openai-responses.ts:95] [E: packages/ai/src/utils/provider-retry.ts:130]
5. `processResponsesStream` 解析流事件,并在复用层中回填 Azure 可能延后至 `response.completed.response.output` 才出现的 `reasoning.encrypted_content`,记录非 `turn_boundary` 的 reasoning 移除诊断(`openai_input_transformations`),并在回放工具调用时携带 `status: "completed"`。[E: packages/ai/src/api/openai-responses-shared.ts:419] [E: packages/ai/src/api/openai-responses-shared.ts:652] [E: packages/ai/src/api/openai-responses-shared.ts:671] [E: packages/ai/src/api/openai-responses-shared.ts:864]

与 OpenAI Responses 的关键差异:Azure 必须显式提供 `options.apiKey`(不支持 header-only `"unused"` 占位),不发送 `prompt_cache_retention` / `prompt_cache_options` / `service_tier`,不执行 `configuration_update` effort 改写,且 `supportsStrictMode` 默认 `true`(OpenAI Responses 默认 `false`)。[E: packages/ai/src/api/azure-openai-responses.ts:67] [E: packages/ai/src/api/azure-openai-responses.ts:187] [E: packages/ai/src/api/azure-openai-responses.ts:192] [E: packages/ai/src/api/openai-responses.ts:64] [E: packages/ai/src/api/openai-responses.ts:93] [E: packages/ai/src/api/openai-responses.ts:357]

流式工具调用参数保存在 `processResponsesStream` 局部 `outputSlots` Map 中,catch 路径不再需要删除 `partialJson` 或 `customInput`。[E: packages/ai/src/api/azure-openai-responses.ts:116] [E: packages/ai/src/api/openai-responses-shared.ts:528]

## 跨包边界

- [subsys.ai.openai-responses](openai-responses.md) - 共享 `openai-responses-shared.ts` 的原生 OpenAI Responses 实现。
- [subsys.ai.openai-completions](openai-completions.md) - Azure `openai-completions` 复用的 Chat Completions builder。
- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `Models`、`ProviderStreams`、`lazyApi` 与 `model.api` 分派入口。
- [subsys.ai.provider-registry](provider-registry.md) - `builtinProviders()` 注册 `azureProvider()`。
- [subsys.ai.prompt-caching](prompt-caching.md) - `promptCacheKeyMode` 与 `clampOpenAIPromptCacheKey` 规则。

## Sources

- packages/ai/src/api/azure-openai-responses.ts
- packages/ai/src/api/azure-openai-config.ts
- packages/ai/src/api/azure-openai-responses.lazy.ts
- packages/ai/src/api/openai-completions.ts
- packages/ai/src/api/openai-completions.lazy.ts
- packages/ai/src/api/openai-responses.ts
- packages/ai/src/api/openai-responses-shared.ts
- packages/ai/src/api/simple-options.ts
- packages/ai/src/api/lazy.ts
- packages/ai/src/providers/azure.ts
- packages/ai/src/providers/azure.models.ts
- packages/ai/src/providers/all.ts
- packages/ai/src/models.ts
- packages/ai/src/models.generated.ts
- packages/ai/src/types.ts
- packages/ai/src/utils/identity.ts
- packages/ai/src/utils/provider-env.ts
- packages/ai/src/utils/provider-retry.ts
- packages/ai/src/auth/helpers.ts
- packages/ai/catalog/providers/azure.ts
- packages/ai/catalog/providers/deepseek.ts
- packages/ai/catalog/families/deepseek.ts
- packages/ai/test/azure-openai-base-url.test.ts
- packages/ai/test/azure-openai-completions.test.ts
- packages/ai/CHANGELOG.md
- .gitignore

## 相关

- [subsys.ai.openai-responses](openai-responses.md) - OpenAI Responses 原生入口。
- [subsys.ai.openai-completions](openai-completions.md) - Azure `openai-completions` 复用的 Chat Completions 实现。
- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api` 分派与懒加载。
- [subsys.ai.provider-registry](provider-registry.md) - `builtinProviders()` 注册清单。
- [subsys.ai.prompt-caching](prompt-caching.md) - `promptCacheKeyMode` 与跨协议缓存策略。
