---
id: ref.ai.provider-catalog
title: provider 完整目录(43 builtin + google-ai-ultra)
kind: catalog
tier: T3
pkg: ai
source:
  - packages/ai/src/providers/all.ts
  - packages/ai/src/models.ts
  - packages/ai/src/models.generated.ts
  - packages/ai/src/api/azure-openai-config.ts
  - packages/ai/catalog/providers/azure.ts
  - packages/ai/catalog/generate.ts
  - packages/ai/src/types.ts
  - packages/ai/src/auth/helpers.ts
  - packages/ai/src/env-api-keys.ts
  - packages/coding-agent/src/core/model-resolver.ts
  - packages/coding-agent/src/core/model-runtime.ts
  - packages/coding-agent/src/core/billing.ts
  - packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - packages/coding-agent/test/model-resolver.test.ts
  - packages/ai/src/providers/amazon-bedrock.ts
  - packages/ai/src/providers/ant-ling.ts
  - packages/ai/src/providers/anthropic.ts
  - packages/ai/src/providers/azure.ts
  - packages/ai/src/providers/baseten.ts
  - packages/ai/src/providers/cerebras.ts
  - packages/ai/src/providers/cloudflare-ai-gateway.ts
  - packages/ai/src/providers/cloudflare-auth.ts
  - packages/ai/src/providers/cloudflare-workers-ai.ts
  - packages/ai/src/providers/deepseek.ts
  - packages/ai/src/providers/fireworks.ts
  - packages/ai/src/providers/github-copilot.ts
  - packages/ai/src/providers/google.ts
  - packages/ai/src/providers/google-ai-ultra.ts
  - packages/ai/src/providers/google-vertex.ts
  - packages/ai/src/providers/groq.ts
  - packages/ai/src/providers/huggingface.ts
  - packages/ai/src/providers/kimi-coding.ts
  - packages/ai/src/providers/meta.ts
  - packages/ai/src/providers/minimax.ts
  - packages/ai/src/providers/minimax-cn.ts
  - packages/ai/src/providers/mistral.ts
  - packages/ai/src/providers/moonshotai.ts
  - packages/ai/src/providers/moonshotai-cn.ts
  - packages/ai/src/providers/nvidia.ts
  - packages/ai/src/providers/openai.ts
  - packages/ai/src/providers/openai-codex.ts
  - packages/ai/src/providers/opencode.ts
  - packages/ai/src/providers/opencode-go.ts
  - packages/ai/src/providers/opencode-headers.ts
  - packages/ai/test/opencode-provider-headers.test.ts
  - packages/ai/src/providers/openrouter.ts
  - packages/ai/src/providers/openrouter-user-models.ts
  - packages/ai/src/providers/qwen-token-plan.ts
  - packages/ai/src/providers/qwen-token-plan-cn.ts
  - packages/ai/src/providers/qwen-token-plan-individual.ts
  - packages/ai/src/providers/qwen-token-plan-individual-cn.ts
  - packages/ai/src/providers/radius.ts
  - packages/ai/src/providers/radius.models.ts
  - packages/ai/src/providers/radius-config.ts
  - packages/ai/src/providers/together.ts
  - packages/ai/src/providers/typesafe.ts
  - packages/ai/src/providers/vercel-ai-gateway.ts
  - packages/ai/src/providers/xai.ts
  - packages/ai/src/providers/xiaomi.ts
  - packages/ai/src/providers/xiaomi-token-plan-ams.ts
  - packages/ai/src/providers/xiaomi-token-plan-cn.ts
  - packages/ai/src/providers/xiaomi-token-plan-sgp.ts
  - packages/ai/src/providers/zai.ts
  - packages/ai/src/providers/zai-coding-cn.ts
symbols: [builtinProviders, googleAiUltraProvider, radiusProvider]
related: [subsys.ai.provider-registry, surface.providers.overview, ref.ai.model-catalog, subsys.coding-agent.model-resolver, surface.providers.auth, subsys.ai.classifiers, subsys.ai.google-interactions]
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `ref.ai.provider-catalog` 逐实例列出 `packages/ai/src/providers/all.ts` 中 `builtinProviders()` 当前返回的 **43** 个 runtime provider，以及额外导出但不进入 `builtinProviders()` 的 `googleAiUltraProvider(client)`：共 **44** 个静态 catalog bucket，涵盖 factory 函数、id、auth/env、api/wire、coding-agent 默认模型与 source 文件。

## 能回答的问题

- `builtinProviders()` 当前返回多少个内置 provider，为什么 `googleAiUltraProvider(client)` 不在其中?
- 43 个 builtin factory 与 44 个 `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` bucket 各自对应什么?
- `kimi-coding`、`qwen-token-plan-individual-cn`、`google-ai-ultra`、`radius`、`openrouter` 分别有哪些变更?
- 某个 provider id 用哪个 factory、哪组 auth/env、哪些 chat/image/classifier wire API，以及在 coding-agent 的默认模型是什么?
- `azure`、`meta`、`typesafe`、`baseten`、`github-copilot`、`openai` 与 `nvidia` 的特例如何实现?

## Provider 集合口径

`builtinProviders()` 的 return array 当前包含 **43** 次 factory 调用，每次构造 fresh provider object [E: packages/ai/src/providers/all.ts:135] [E: packages/ai/src/providers/all.ts:137] [E: packages/ai/src/providers/all.ts:179]。相比旧版 42 个，新增了 `qwenTokenPlanIndividualCnProvider()` [E: packages/ai/src/providers/all.ts:168]。`googleAiUltraProvider(client)` 由 `all.ts` 单独再导出，**不**在 `builtinProviders()` 内，因为 Google 要求每个应用单独注册自己的 `Desktop app` OAuth client；coding-agent 在 `ModelRuntime.create()` 中把 `googleAiUltraProvider(PI_GOOGLE_AI_ULTRA_CLIENT)` 一并注册 [E: packages/ai/src/providers/all.ts:49] [E: packages/ai/src/providers/google-ai-ultra.ts:14] [E: packages/coding-agent/src/core/model-runtime.ts:234]。

43 个 `builtinProviders()` factory 调用（对应下表 #1–#43）：`amazonBedrockProvider`、`antLingProvider`、`anthropicProvider`、`azureProvider`、`basetenProvider`、`cerebrasProvider`、`cloudflareAIGatewayProvider`、`cloudflareWorkersAIProvider`、`deepseekProvider`、`fireworksProvider`、`githubCopilotProvider`、`googleProvider`、`googleVertexProvider`、`groqProvider`、`huggingfaceProvider`、`kimiCodingProvider`、`metaProvider`、`minimaxProvider`、`minimaxCnProvider`、`mistralProvider`、`moonshotaiProvider`、`moonshotaiCnProvider`、`nvidiaProvider`、`openaiProvider`、`openaiCodexProvider`、`opencodeProvider`、`opencodeGoProvider`、`openrouterProvider`、`qwenTokenPlanProvider`、`qwenTokenPlanCnProvider`、`qwenTokenPlanIndividualProvider`、`qwenTokenPlanIndividualCnProvider`、`radiusProvider`、`togetherProvider`、`typesafeProvider`、`vercelAIGatewayProvider`、`xaiProvider`、`xiaomiProvider`、`xiaomiTokenPlanAmsProvider`、`xiaomiTokenPlanCnProvider`、`xiaomiTokenPlanSgpProvider`、`zaiProvider`、`zaiCodingCnProvider` [E: packages/ai/src/providers/all.ts:137] [E: packages/ai/src/providers/all.ts:179]。表末 #44 为单独导出的 `googleAiUltraProvider(client)` [E: packages/ai/src/providers/all.ts:49]。

`faux.ts` 的 `faux` provider 与 coding-agent 内置扩展注册的 `llama.cpp` **都不**在 `builtinProviders()` 里，也没有 static `*.models.ts` 分片。

generated `MODELS`、`IMAGE_MODELS`、`CLASSIFIER_MODELS` 以及 `KnownProvider` 现均为 **44** 个 static bucket（含 `"google-ai-ultra"` 与 `"qwen-token-plan-individual-cn"`，以及 `"meta"`、`"radius"`、`"typesafe"`）；`BuiltinProvider = keyof typeof MODELS` [E: packages/ai/src/providers/all.ts:55] [E: packages/ai/src/models.generated.ts:49] [E: packages/ai/src/models.generated.ts:62] [E: packages/ai/src/models.generated.ts:82] [E: packages/ai/src/models.generated.ts:83] [E: packages/ai/src/models.generated.ts:85] [E: packages/ai/src/models.generated.ts:141] [E: packages/ai/src/models.generated.ts:233] [E: packages/ai/src/types.ts:95] [E: packages/ai/src/types.ts:140]。模型目录现由 `packages/ai/catalog/**` 生成（入口 `packages/ai/catalog/generate.ts`），旧 `packages/ai/scripts/generate-models.ts` 已删除 [E: packages/ai/package.json:73] [E: packages/ai/catalog/generate.ts:98]。`all.ts` 中 `BuiltinProvider` 类型上方的注释仍将 Radius 描述为无 static catalog，实际 `MODELS["radius"]` 与 `radius.models.ts` 均存在 [E: packages/ai/src/models.generated.ts:83] [E: packages/ai/src/providers/radius.models.ts:7] [I]。

`defaultModelPerProvider` 定义在 coding-agent `packages/coding-agent/src/core/model-resolver.ts`，不是 `createProvider()` 字段 [E: packages/coding-agent/src/core/model-resolver.ts:19]。`typesafe` 是该 `Partial<Record<KnownProvider, string>>` 里唯一缺席的 `KnownProvider`（classifier-only，无 chat 默认模型），`test/model-resolver.test.ts` 对此做断言 [E: packages/ai/src/providers/typesafe.ts:13] [E: packages/coding-agent/test/model-resolver.test.ts:712]。

## 重点变更与特例

`azureProvider()`：id 为 `azure`，挂 `azure-openai-responses`（`azureOpenAIResponsesApi()`）与 `openai-completions`（`azureStreams(openAICompletionsApi())`）[E: packages/ai/src/providers/azure.ts:44] [E: packages/ai/src/providers/azure.ts:51] [E: packages/ai/src/providers/azure.ts:52]。`azureStreams()` 在 `lazyStream` 回调内调用 `resolveAzureBaseUrl` 与 `withDeploymentName` [E: packages/ai/src/providers/azure.ts:10] [E: packages/ai/src/providers/azure.ts:15] [E: packages/ai/src/providers/azure.ts:31] [E: packages/ai/src/api/azure-openai-config.ts:27] [E: packages/ai/src/api/azure-openai-config.ts:72]。目录定义已迁入 `packages/ai/catalog/providers/azure.ts`：筛选 OpenAI 的 `openai-responses` 模型转为 `azure-openai-responses`，并从 DeepSeek 引入 `deepseek-v4-pro` [E: packages/ai/catalog/providers/azure.ts:27] [E: packages/ai/catalog/providers/azure.ts:32] [E: packages/ai/catalog/providers/azure.ts:42] [E: packages/ai/catalog/providers/azure.ts:44] [E: packages/ai/catalog/providers/azure.ts:45]。

`kimi-coding`：已从 `anthropic-messages` 切换为 `openai-completions`，baseUrl 改为 `https://api.kimi.com/coding/v1` [E: packages/ai/src/providers/kimi-coding.ts:7] [E: packages/ai/src/providers/kimi-coding.ts:11] [E: packages/ai/src/providers/kimi-coding.ts:22]。coding-agent 的 `getBillingLabel()` 仍将其视为订阅计费并返回 `"(sub)"` [E: packages/coding-agent/src/core/billing.ts:28]。

Qwen Token Plan 四兄弟：国际版 `qwen-token-plan` / `qwen-token-plan-individual` 均指向 `https://token-plan.maas.qwencloudapi.com/compatible-mode/v1`；国内版 `qwen-token-plan-cn` / `qwen-token-plan-individual-cn` 均指向 `https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1`。各计划优先读取各自专用 env var，再回退到旧区域共享变量 [E: packages/ai/src/providers/qwen-token-plan.ts:10] [E: packages/ai/src/providers/qwen-token-plan.ts:12] [E: packages/ai/src/providers/qwen-token-plan-cn.ts:10] [E: packages/ai/src/providers/qwen-token-plan-cn.ts:12] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:10] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:12] [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:10] [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:12] [E: packages/ai/src/env-api-keys.ts:86]。

`openrouterProvider()`：同时暴露 chat（`anthropic-messages` / `openai-completions`）、images（`openrouter-chat-images` 与 `openrouter-images`）和 classifiers（`typesafe-system-one`）[E: packages/ai/src/providers/openrouter.ts:32] [E: packages/ai/src/providers/openrouter.ts:36] [E: packages/ai/src/providers/openrouter.ts:41]。另导出 `personalizeOpenRouterCatalog()`，按用户 key 调用 `GET /models/user` 收窄 chat 模型列表、上下文限制和价格（image 与 classifier 模型不受过滤）[E: packages/ai/src/providers/openrouter.ts:12] [E: packages/ai/src/providers/openrouter-user-models.ts:25] [E: packages/ai/src/providers/openrouter-user-models.ts:47]。

`radiusProvider()`：手写 `Provider<"pi-messages">`（不走 `createProvider()`），同时实现 `chatApis: ["pi-messages"]`、`classifierApis: ["pi-decision"]`、`imageApis: ["pi-image"]` [E: packages/ai/src/providers/radius.ts:30] [E: packages/ai/src/providers/radius.ts:101] [E: packages/ai/src/providers/radius.ts:104] [E: packages/ai/src/providers/radius.ts:106]。默认 gateway `https://radius.pi.dev` 的 baseline 含 `RADIUS_MODELS` + `RADIUS_CLASSIFIER_MODELS` + `RADIUS_IMAGE_MODELS`；一旦拉到该账号的 gateway catalog，会**替换** shipped baseline（便于 org owner 禁用模型），并用 `getDefaultModelId()` 暴露 `config.defaultModel` [E: packages/ai/src/providers/radius.ts:38] [E: packages/ai/src/providers/radius.ts:41] [E: packages/ai/src/providers/radius.ts:42] [E: packages/ai/src/providers/radius.ts:43] [E: packages/ai/src/providers/radius.ts:64] [E: packages/ai/src/providers/radius.ts:97] [E: packages/ai/src/providers/radius-config.ts:5]。coding-agent 的默认回退模型为 `deepseek-v4.1-flash`，并在 footer 通过 `x-radius-credit-pool` 区分 `"(sub)"` 与 `"(payg)"` [E: packages/coding-agent/src/core/model-resolver.ts:26] [E: packages/coding-agent/src/core/billing.ts:20]。

`googleAiUltraProvider(client)`：`id: "google-ai-ultra"`，无 API key 项，仅挂 DPoP + PKCE lazy OAuth（`loginLabel: "Sign in with Google (AI Ultra)"`、`signedInLabel: "Google AI Ultra plan connected"`），wire 协议为 `google-interactions`，coding-agent 默认模型为 `gemini-helium` [E: packages/ai/src/providers/google-ai-ultra.ts:14] [E: packages/ai/src/providers/google-ai-ultra.ts:20] [E: packages/ai/src/providers/google-ai-ultra.ts:23] [E: packages/ai/src/providers/google-ai-ultra.ts:24] [E: packages/ai/src/providers/google-ai-ultra.ts:29] [E: packages/coding-agent/src/core/model-resolver.ts:31]。

`openaiProvider()` 与 `githubCopilotProvider()`：除 chat API 外均挂载 `openai-decisions` classifier；`openai` 在 ChatGPT OAuth 凭证下用 `filterAllModels` 隐藏 classifier 模型，`github-copilot` 另挂 `typesafe-system-one`（均经 `copilotV1` 补 `/v1` 前缀）并分别按 `availableModelIds` 与 `availableClassifierModelIds` 过滤 [E: packages/ai/src/providers/openai.ts:28] [E: packages/ai/src/providers/openai.ts:31] [E: packages/ai/src/providers/github-copilot.ts:20] [E: packages/ai/src/providers/github-copilot.ts:57] [E: packages/ai/src/providers/github-copilot.ts:70]。`baseten`、`opencode`、`opencode-go`、`vercel-ai-gateway` 同样挂载 `typesafe-system-one` [E: packages/ai/src/providers/baseten.ts:16] [E: packages/ai/src/providers/opencode.ts:26] [E: packages/ai/src/providers/opencode-go.ts:26] [E: packages/ai/src/providers/vercel-ai-gateway.ts:16]。

`opencode` 与 `opencode-go` 均暴露四条 chat API（含 `google-generative-ai`），并均由 `withOpenCodeSessionHeader()` 包装注入 `x-opencode-session` [E: packages/ai/src/providers/opencode-headers.ts:19] [E: packages/ai/src/providers/opencode.ts:20] [E: packages/ai/src/providers/opencode-go.ts:20] [E: packages/ai/src/providers/opencode-go.ts:21] [E: packages/ai/test/opencode-provider-headers.test.ts:58]。`nvidiaProvider()` 不含默认模型字段，coding-agent 默认写在 `defaultModelPerProvider.nvidia`（`nvidia/nemotron-3.5-super-vl-120b-a12b`）[E: packages/ai/src/providers/nvidia.ts:6] [E: packages/coding-agent/src/core/model-resolver.ts:27]。

## 内置 provider 逐实例目录（#1–#43 builtin + #44 独立导出）

| # | id / name | auth/env | api/wire（chat / images / classifiers） | 默认模型 | source |
|---:|---|---|---|---|---|
| 1 | `amazon-bedrock` / `Amazon Bedrock` | `bedrockAuth`：stored bearer，或 `AWS_BEARER_TOKEN_BEDROCK` / `AWS_PROFILE` / access-key pair / ECS / IRSA [E: packages/ai/src/providers/amazon-bedrock.ts:11] [E: packages/ai/src/providers/amazon-bedrock.ts:64] [E: packages/ai/src/providers/amazon-bedrock.ts:77] | `bedrock-converse-stream` [E: packages/ai/src/providers/amazon-bedrock.ts:88] | `us.anthropic.claude-opus-5-5` [E: packages/coding-agent/src/core/model-resolver.ts:20] | `packages/ai/src/providers/amazon-bedrock.ts` [E: packages/ai/src/providers/all.ts:137] |
| 2 | `ant-ling` / `Ant Ling` | `ANT_LING_API_KEY`；base `https://api.ant-ling.com/v1` [E: packages/ai/src/providers/ant-ling.ts:10] [E: packages/ai/src/providers/ant-ling.ts:11] | `openai-completions` [E: packages/ai/src/providers/ant-ling.ts:13] | `Ling-3.1-flash` [E: packages/coding-agent/src/core/model-resolver.ts:21] | `packages/ai/src/providers/ant-ling.ts` [E: packages/ai/src/providers/all.ts:138] |
| 3 | `anthropic` / `Anthropic` | stored key → `ANTHROPIC_AUTH_TOKEN` Bearer → `ANTHROPIC_OAUTH_TOKEN` / `ANTHROPIC_API_KEY` → workload identity federation；lazy OAuth `Anthropic (Claude Pro/Max)`；base `https://api.anthropic.com` [E: packages/ai/src/providers/anthropic.ts:31] [E: packages/ai/src/providers/anthropic.ts:35] [E: packages/ai/src/providers/anthropic.ts:44] [E: packages/ai/src/providers/anthropic.ts:70] [E: packages/ai/src/providers/anthropic.ts:83] | `anthropic-messages` [E: packages/ai/src/providers/anthropic.ts:90] | `claude-opus-5-5` [E: packages/coding-agent/src/core/model-resolver.ts:22] | `packages/ai/src/providers/anthropic.ts` [E: packages/ai/src/providers/all.ts:139] |
| 4 | `azure` / `Azure` | `AZURE_OPENAI_API_KEY` [E: packages/ai/src/providers/azure.ts:48] [E: packages/ai/src/env-api-keys.ts:92] | `azure-openai-responses`、`openai-completions`（`azureStreams`）[E: packages/ai/src/providers/azure.ts:51] [E: packages/ai/src/providers/azure.ts:52] | `gpt-6.2-sol` [E: packages/coding-agent/src/core/model-resolver.ts:24] | `packages/ai/src/providers/azure.ts` [E: packages/ai/src/providers/all.ts:140] |
| 5 | `baseten` / `Baseten` | `BASETEN_API_KEY`；base `https://inference.baseten.co/v1` [E: packages/ai/src/providers/baseten.ts:11] [E: packages/ai/src/providers/baseten.ts:12] | chat `openai-completions`；classifier `typesafe-system-one` [E: packages/ai/src/providers/baseten.ts:14] [E: packages/ai/src/providers/baseten.ts:16] | `zai-org/GLM-5.3` [E: packages/coding-agent/src/core/model-resolver.ts:48] | `packages/ai/src/providers/baseten.ts` [E: packages/ai/src/providers/all.ts:141] |
| 6 | `cerebras` / `Cerebras` | `CEREBRAS_API_KEY`；base `https://api.cerebras.ai/v1` [E: packages/ai/src/providers/cerebras.ts:10] [E: packages/ai/src/providers/cerebras.ts:11] | `openai-completions` [E: packages/ai/src/providers/cerebras.ts:13] | `gpt-oss-120b` [E: packages/coding-agent/src/core/model-resolver.ts:37] | `packages/ai/src/providers/cerebras.ts` [E: packages/ai/src/providers/all.ts:142] |
| 7 | `cloudflare-ai-gateway` / `Cloudflare AI Gateway` | `cloudflareAIGatewayAuth()`：`CLOUDFLARE_API_KEY` + account/gateway env [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:19] [E: packages/ai/src/env-api-keys.ts:121] | `anthropic-messages` / `openai-completions` / `openai-responses`（`cloudflareStreams`）[E: packages/ai/src/providers/cloudflare-ai-gateway.ts:22] [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:23] [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:24] | `workers-ai/@cf/zai-org/glm-5.3` [E: packages/coding-agent/src/core/model-resolver.ts:54] | `packages/ai/src/providers/cloudflare-ai-gateway.ts` [E: packages/ai/src/providers/all.ts:143] |
| 8 | `cloudflare-workers-ai` / `Cloudflare Workers AI` | `cloudflareWorkersAIAuth()`：`CLOUDFLARE_API_KEY` + account env [E: packages/ai/src/providers/cloudflare-workers-ai.ts:15] [E: packages/ai/src/env-api-keys.ts:120] | chat `openai-completions`（`cloudflareStreams`）；classifier `cloudflare-workers-ai-system-one`（`cloudflareClassifier`）[E: packages/ai/src/providers/cloudflare-workers-ai.ts:20] [E: packages/ai/src/providers/cloudflare-workers-ai.ts:22] | `@cf/zai-org/glm-5.3` [E: packages/coding-agent/src/core/model-resolver.ts:53] | `packages/ai/src/providers/cloudflare-workers-ai.ts` [E: packages/ai/src/providers/all.ts:144] |
| 9 | `deepseek` / `DeepSeek` | `DEEPSEEK_API_KEY`；base `https://api.deepseek.com` [E: packages/ai/src/providers/deepseek.ts:10] [E: packages/ai/src/providers/deepseek.ts:11] | `openai-completions` [E: packages/ai/src/providers/deepseek.ts:13] | `deepseek-v4-pro` [E: packages/coding-agent/src/core/model-resolver.ts:28] | `packages/ai/src/providers/deepseek.ts` [E: packages/ai/src/providers/all.ts:145] |
| 10 | `fireworks` / `Fireworks` | `FIREWORKS_API_KEY`；base `https://api.fireworks.ai/inference` [E: packages/ai/src/providers/fireworks.ts:11] [E: packages/ai/src/providers/fireworks.ts:12] | `anthropic-messages` / `openai-completions` [E: packages/ai/src/providers/fireworks.ts:15] [E: packages/ai/src/providers/fireworks.ts:16] | `accounts/fireworks/models/kimi-k3` [E: packages/coding-agent/src/core/model-resolver.ts:46] | `packages/ai/src/providers/fireworks.ts` [E: packages/ai/src/providers/all.ts:146] |
| 11 | `github-copilot` / `GitHub Copilot` | `COPILOT_GITHUB_TOKEN` + lazy OAuth `GitHub Copilot`；base `https://api.individual.githubcopilot.com`；`filterAllModels` 按 `availableModelIds` / `availableClassifierModelIds` 过滤 [E: packages/ai/src/providers/github-copilot.ts:46] [E: packages/ai/src/providers/github-copilot.ts:48] [E: packages/ai/src/providers/github-copilot.ts:49] [E: packages/ai/src/providers/github-copilot.ts:57] | chat `anthropic-messages` / `openai-completions` / `openai-responses`；classifiers `openai-decisions`、`typesafe-system-one`（经 `copilotV1`）[E: packages/ai/src/providers/github-copilot.ts:66] [E: packages/ai/src/providers/github-copilot.ts:68] [E: packages/ai/src/providers/github-copilot.ts:71] [E: packages/ai/src/providers/github-copilot.ts:72] | `gpt-6.1-sol` [E: packages/coding-agent/src/core/model-resolver.ts:32] | `packages/ai/src/providers/github-copilot.ts` [E: packages/ai/src/providers/all.ts:147] |
| 12 | `google` / `Google` | `GEMINI_API_KEY`；base `https://generativelanguage.googleapis.com/v1beta` [E: packages/ai/src/providers/google.ts:10] [E: packages/ai/src/providers/google.ts:11] | `google-generative-ai` [E: packages/ai/src/providers/google.ts:13] | `gemini-4-argon` [E: packages/coding-agent/src/core/model-resolver.ts:29] | `packages/ai/src/providers/google.ts` [E: packages/ai/src/providers/all.ts:148] |
| 13 | `google-vertex` / `Google Vertex AI` | `GOOGLE_CLOUD_API_KEY`，或 ADC / service-account 文件 + project/location env [E: packages/ai/src/providers/google-vertex.ts:13] [E: packages/ai/src/providers/google-vertex.ts:71] [E: packages/ai/src/env-api-keys.ts:96] | `google-vertex` [E: packages/ai/src/providers/google-vertex.ts:98] | `gemini-4-argon` [E: packages/coding-agent/src/core/model-resolver.ts:30] | `packages/ai/src/providers/google-vertex.ts` [E: packages/ai/src/providers/all.ts:149] |
| 14 | `groq` / `Groq` | `GROQ_API_KEY`；base `https://api.groq.com/openai/v1` [E: packages/ai/src/providers/groq.ts:10] [E: packages/ai/src/providers/groq.ts:11] | `openai-completions` [E: packages/ai/src/providers/groq.ts:13] | `openai/gpt-oss-120b` [E: packages/coding-agent/src/core/model-resolver.ts:36] | `packages/ai/src/providers/groq.ts` [E: packages/ai/src/providers/all.ts:150] |
| 15 | `huggingface` / `Hugging Face` | `HF_TOKEN`；base `https://router.huggingface.co/v1` [E: packages/ai/src/providers/huggingface.ts:10] [E: packages/ai/src/providers/huggingface.ts:11] | `openai-completions` [E: packages/ai/src/providers/huggingface.ts:13] | `moonshotai/Kimi-K2.7-Code` [E: packages/coding-agent/src/core/model-resolver.ts:45] | `packages/ai/src/providers/huggingface.ts` [E: packages/ai/src/providers/all.ts:151] |
| 16 | `kimi-coding` / `Kimi For Coding` | `KIMI_API_KEY` 或 lazy OAuth `Kimi Code (subscription)`；base `https://api.kimi.com/coding/v1` [E: packages/ai/src/providers/kimi-coding.ts:11] [E: packages/ai/src/providers/kimi-coding.ts:13] [E: packages/ai/src/providers/kimi-coding.ts:15] | `openai-completions`（已从 `anthropic-messages` 切换）[E: packages/ai/src/providers/kimi-coding.ts:7] [E: packages/ai/src/providers/kimi-coding.ts:22] | `kimi-for-coding` [E: packages/coding-agent/src/core/model-resolver.ts:51] | `packages/ai/src/providers/kimi-coding.ts` [E: packages/ai/src/providers/all.ts:152] |
| 17 | `meta` / `Meta` | `META_API_KEY` 或 lazy OAuth `Meta (Muse subscription)`；base `https://api.meta.ai/v1` [E: packages/ai/src/providers/meta.ts:11] [E: packages/ai/src/providers/meta.ts:13] [E: packages/ai/src/providers/meta.ts:15] | `openai-responses` [E: packages/ai/src/providers/meta.ts:7] [E: packages/ai/src/providers/meta.ts:22] | `muse-spark-1.3` [E: packages/coding-agent/src/core/model-resolver.ts:52] | `packages/ai/src/providers/meta.ts` [E: packages/ai/src/providers/all.ts:153] |
| 18 | `minimax` / `MiniMax` | `MINIMAX_API_KEY`；base `https://api.minimax.io/anthropic` [E: packages/ai/src/providers/minimax.ts:10] [E: packages/ai/src/providers/minimax.ts:11] | `anthropic-messages` [E: packages/ai/src/providers/minimax.ts:13] | `MiniMax-M3` [E: packages/coding-agent/src/core/model-resolver.ts:41] | `packages/ai/src/providers/minimax.ts` [E: packages/ai/src/providers/all.ts:154] |
| 19 | `minimax-cn` / `MiniMax CN` | `MINIMAX_CN_API_KEY`；base `https://api.minimaxi.com/anthropic` [E: packages/ai/src/providers/minimax-cn.ts:10] [E: packages/ai/src/providers/minimax-cn.ts:11] | `anthropic-messages` [E: packages/ai/src/providers/minimax-cn.ts:13] | `MiniMax-M3` [E: packages/coding-agent/src/core/model-resolver.ts:42] | `packages/ai/src/providers/minimax-cn.ts` [E: packages/ai/src/providers/all.ts:155] |
| 20 | `mistral` / `Mistral` | `MISTRAL_API_KEY`；base `https://api.mistral.ai` [E: packages/ai/src/providers/mistral.ts:10] [E: packages/ai/src/providers/mistral.ts:11] | `mistral-conversations` [E: packages/ai/src/providers/mistral.ts:13] | `mistral-medium-latest` [E: packages/coding-agent/src/core/model-resolver.ts:40] | `packages/ai/src/providers/mistral.ts` [E: packages/ai/src/providers/all.ts:156] |
| 21 | `moonshotai` / `Moonshot AI` | `MOONSHOT_API_KEY`；base `https://api.moonshot.ai/v1` [E: packages/ai/src/providers/moonshotai.ts:10] [E: packages/ai/src/providers/moonshotai.ts:11] | `openai-completions` [E: packages/ai/src/providers/moonshotai.ts:13] | `kimi-k2.7-code` [E: packages/coding-agent/src/core/model-resolver.ts:43] | `packages/ai/src/providers/moonshotai.ts` [E: packages/ai/src/providers/all.ts:157] |
| 22 | `moonshotai-cn` / `Moonshot AI CN` | 共享 `MOONSHOT_API_KEY`；base `https://api.moonshot.cn/v1` [E: packages/ai/src/providers/moonshotai-cn.ts:10] [E: packages/ai/src/providers/moonshotai-cn.ts:11] | `openai-completions` [E: packages/ai/src/providers/moonshotai-cn.ts:13] | `kimi-k2.7-code` [E: packages/coding-agent/src/core/model-resolver.ts:44] | `packages/ai/src/providers/moonshotai-cn.ts` [E: packages/ai/src/providers/all.ts:158] |
| 23 | `nvidia` / `NVIDIA` | `NVIDIA_API_KEY`；base `https://integrate.api.nvidia.com/v1` [E: packages/ai/src/providers/nvidia.ts:10] [E: packages/ai/src/providers/nvidia.ts:11] | `openai-completions` [E: packages/ai/src/providers/nvidia.ts:13] | `nvidia/nemotron-3.5-super-vl-120b-a12b`（在 `defaultModelPerProvider`）[E: packages/coding-agent/src/core/model-resolver.ts:27] | `packages/ai/src/providers/nvidia.ts` [E: packages/ai/src/providers/all.ts:159] |
| 24 | `openai` / `OpenAI` | `OPENAI_API_KEY` + lazy OAuth `OpenAI (ChatGPT subscription)` / `Sign in with ChatGPT`；base `https://api.openai.com/v1` [E: packages/ai/src/providers/openai.ts:13] [E: packages/ai/src/providers/openai.ts:15] [E: packages/ai/src/providers/openai.ts:19] | chat `openai-responses`；classifier `openai-decisions`（OAuth 下隐藏）[E: packages/ai/src/providers/openai.ts:28] [E: packages/ai/src/providers/openai.ts:30] [E: packages/ai/src/providers/openai.ts:32] | `gpt-6.2-sol` [E: packages/coding-agent/src/core/model-resolver.ts:23] | `packages/ai/src/providers/openai.ts` [E: packages/ai/src/providers/all.ts:160] |
| 25 | `openai-codex` / `OpenAI Codex` | 仅 lazy OAuth `OpenAI (ChatGPT Plus/Pro)`；base `https://chatgpt.com/backend-api` [E: packages/ai/src/providers/openai-codex.ts:10] [E: packages/ai/src/providers/openai-codex.ts:11] [E: packages/ai/src/providers/openai-codex.ts:14] | `openai-codex-responses` [E: packages/ai/src/providers/openai-codex.ts:20] | `gpt-6.2-sol` [E: packages/coding-agent/src/core/model-resolver.ts:25] | `packages/ai/src/providers/openai-codex.ts` [E: packages/ai/src/providers/all.ts:161] |
| 26 | `opencode` / `OpenCode Zen` | `OPENCODE_API_KEY` [E: packages/ai/src/providers/opencode.ts:17] | chat `anthropic-messages` / `google-generative-ai` / `openai-completions` / `openai-responses`（`withOpenCodeSessionHeader`）；classifier `typesafe-system-one` [E: packages/ai/src/providers/opencode.ts:20] [E: packages/ai/src/providers/opencode.ts:23] [E: packages/ai/src/providers/opencode.ts:26] | `kimi-k3.1-pro` [E: packages/coding-agent/src/core/model-resolver.ts:49] | `packages/ai/src/providers/opencode.ts` [E: packages/ai/src/providers/all.ts:162] |
| 27 | `opencode-go` / `OpenCode Go` | 共享 `OPENCODE_API_KEY` [E: packages/ai/src/providers/opencode-go.ts:17] | chat `anthropic-messages` / `google-generative-ai` / `openai-completions` / `openai-responses`（`withOpenCodeSessionHeader`）；classifier `typesafe-system-one` [E: packages/ai/src/providers/opencode-go.ts:20] [E: packages/ai/src/providers/opencode-go.ts:21] [E: packages/ai/src/providers/opencode-go.ts:26] | `kimi-k3.1-pro` [E: packages/coding-agent/src/core/model-resolver.ts:50] | `packages/ai/src/providers/opencode-go.ts` [E: packages/ai/src/providers/all.ts:163] |
| 28 | `openrouter` / `OpenRouter` | `OPENROUTER_API_KEY` 或 lazy `OpenRouter OAuth`；base `https://openrouter.ai/api/v1`；`personalizeOpenRouterCatalog` 按 key 过滤 chat [E: packages/ai/src/providers/openrouter.ts:12] [E: packages/ai/src/providers/openrouter.ts:18] [E: packages/ai/src/providers/openrouter-user-models.ts:10] [E: packages/ai/src/providers/openrouter.ts:20] [E: packages/ai/src/providers/openrouter.ts:22] | chat `anthropic-messages` / `openai-completions`；images `openrouter-chat-images` / `openrouter-images`；classifier `typesafe-system-one` [E: packages/ai/src/providers/openrouter.ts:33] [E: packages/ai/src/providers/openrouter.ts:37] [E: packages/ai/src/providers/openrouter.ts:38] [E: packages/ai/src/providers/openrouter.ts:41] | `moonshotai/kimi-k2.7-code` [E: packages/coding-agent/src/core/model-resolver.ts:33] | `packages/ai/src/providers/openrouter.ts` [E: packages/ai/src/providers/all.ts:164] |
| 29 | `qwen-token-plan` / `Qwen Token Plan Team` | `QWEN_TOKEN_PLAN_TEAM_API_KEY` → `QWEN_TOKEN_PLAN_API_KEY`；base `https://token-plan.maas.qwencloudapi.com/compatible-mode/v1` [E: packages/ai/src/providers/qwen-token-plan.ts:10] [E: packages/ai/src/providers/qwen-token-plan.ts:13] [E: packages/ai/src/providers/qwen-token-plan.ts:14] | `openai-completions` [E: packages/ai/src/providers/qwen-token-plan.ts:18] | `qwen3.8-max` [E: packages/coding-agent/src/core/model-resolver.ts:55] | `packages/ai/src/providers/qwen-token-plan.ts` [E: packages/ai/src/providers/all.ts:165] |
| 30 | `qwen-token-plan-cn` / `Qwen Token Plan Team CN` | `QWEN_TOKEN_PLAN_TEAM_CN_API_KEY` → `QWEN_TOKEN_PLAN_CN_API_KEY`；base `https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1` [E: packages/ai/src/providers/qwen-token-plan-cn.ts:10] [E: packages/ai/src/providers/qwen-token-plan-cn.ts:13] [E: packages/ai/src/providers/qwen-token-plan-cn.ts:14] | `openai-completions` [E: packages/ai/src/providers/qwen-token-plan-cn.ts:18] | `qwen3.8-max` [E: packages/coding-agent/src/core/model-resolver.ts:56] | `packages/ai/src/providers/qwen-token-plan-cn.ts` [E: packages/ai/src/providers/all.ts:166] |
| 31 | `qwen-token-plan-individual` / `Qwen Token Plan Individual` | `QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY` → `QWEN_TOKEN_PLAN_API_KEY`；base `https://token-plan.maas.qwencloudapi.com/compatible-mode/v1` [E: packages/ai/src/providers/qwen-token-plan-individual.ts:10] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:13] [E: packages/ai/src/providers/qwen-token-plan-individual.ts:14] | `openai-completions` [E: packages/ai/src/providers/qwen-token-plan-individual.ts:18] | `qwen3.8-max` [E: packages/coding-agent/src/core/model-resolver.ts:57] | `packages/ai/src/providers/qwen-token-plan-individual.ts` [E: packages/ai/src/providers/all.ts:167] |
| 32 | `qwen-token-plan-individual-cn` / `Qwen Token Plan Individual CN` | `QWEN_TOKEN_PLAN_INDIVIDUAL_CN_API_KEY` → `QWEN_TOKEN_PLAN_CN_API_KEY`；base `https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1` [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:10] [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:13] [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:14] | `openai-completions` [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:18] | `qwen3.8-max` [E: packages/coding-agent/src/core/model-resolver.ts:58] | `packages/ai/src/providers/qwen-token-plan-individual-cn.ts` [E: packages/ai/src/providers/all.ts:168] |
| 33 | `radius` / `Radius` | `RADIUS_API_KEY` 或 Radius OAuth；默认 gateway `https://radius.pi.dev`；拉取 catalog 后替换 shipped baseline [E: packages/ai/src/providers/radius.ts:58] [E: packages/ai/src/providers/radius.ts:59] [E: packages/ai/src/providers/radius.ts:92] [E: packages/ai/src/providers/radius-config.ts:5] | chat `pi-messages`；classifier `pi-decision`；image `pi-image`（手写 `Provider`）[E: packages/ai/src/providers/radius.ts:101] [E: packages/ai/src/providers/radius.ts:104] [E: packages/ai/src/providers/radius.ts:106] | `deepseek-v4.1-flash`；刷新后优先 `getDefaultModelId()` [E: packages/coding-agent/src/core/model-resolver.ts:26] [E: packages/ai/src/providers/radius.ts:64] | `packages/ai/src/providers/radius.ts` [E: packages/ai/src/providers/all.ts:169] |
| 34 | `together` / `Together` | `TOGETHER_API_KEY`；base `https://api.together.ai/v1` [E: packages/ai/src/providers/together.ts:10] [E: packages/ai/src/providers/together.ts:11] | `openai-completions` [E: packages/ai/src/providers/together.ts:13] | `moonshotai/Kimi-K3` [E: packages/coding-agent/src/core/model-resolver.ts:47] | `packages/ai/src/providers/together.ts` [E: packages/ai/src/providers/all.ts:170] |
| 35 | `typesafe` / `TypeSafe` | `TYPESAFE_API_KEY` [E: packages/ai/src/providers/typesafe.ts:11] [E: packages/ai/src/env-api-keys.ts:100] | classifier-only：`typesafe-system-one`（无 chat `api`）[E: packages/ai/src/providers/typesafe.ts:13] [E: packages/ai/src/providers/typesafe.ts:15] | unset（无 chat catalog）[E: packages/coding-agent/test/model-resolver.test.ts:712] | `packages/ai/src/providers/typesafe.ts` [E: packages/ai/src/providers/all.ts:171] |
| 36 | `vercel-ai-gateway` / `Vercel AI Gateway` | `AI_GATEWAY_API_KEY`；base `https://ai-gateway.vercel.sh` [E: packages/ai/src/providers/vercel-ai-gateway.ts:11] [E: packages/ai/src/providers/vercel-ai-gateway.ts:12] | chat `anthropic-messages`；classifier `typesafe-system-one` [E: packages/ai/src/providers/vercel-ai-gateway.ts:14] [E: packages/ai/src/providers/vercel-ai-gateway.ts:16] | `zai/glm-5.3` [E: packages/coding-agent/src/core/model-resolver.ts:34] | `packages/ai/src/providers/vercel-ai-gateway.ts` [E: packages/ai/src/providers/all.ts:172] |
| 37 | `xai` / `xAI` | `XAI_API_KEY` 或 lazy OAuth `xAI (Grok/X subscription)`；base `https://api.x.ai/v1` [E: packages/ai/src/providers/xai.ts:11] [E: packages/ai/src/providers/xai.ts:13] [E: packages/ai/src/providers/xai.ts:15] | `openai-responses` [E: packages/ai/src/providers/xai.ts:22] | `grok-4.7` [E: packages/coding-agent/src/core/model-resolver.ts:35] | `packages/ai/src/providers/xai.ts` [E: packages/ai/src/providers/all.ts:173] |
| 38 | `xiaomi` / `Xiaomi` | `XIAOMI_API_KEY`；base `https://api.xiaomimimo.com/v1` [E: packages/ai/src/providers/xiaomi.ts:10] [E: packages/ai/src/providers/xiaomi.ts:11] | `openai-completions` [E: packages/ai/src/providers/xiaomi.ts:13] | `mimo-v2.6-pro` [E: packages/coding-agent/src/core/model-resolver.ts:59] | `packages/ai/src/providers/xiaomi.ts` [E: packages/ai/src/providers/all.ts:174] |
| 39 | `xiaomi-token-plan-ams` / `Xiaomi Token Plan AMS` | `XIAOMI_TOKEN_PLAN_AMS_API_KEY`；base `https://token-plan-ams.xiaomimimo.com/v1` [E: packages/ai/src/providers/xiaomi-token-plan-ams.ts:10] [E: packages/ai/src/providers/xiaomi-token-plan-ams.ts:11] | `openai-completions` [E: packages/ai/src/providers/xiaomi-token-plan-ams.ts:13] | `mimo-v2.6-pro` [E: packages/coding-agent/src/core/model-resolver.ts:61] | `packages/ai/src/providers/xiaomi-token-plan-ams.ts` [E: packages/ai/src/providers/all.ts:175] |
| 40 | `xiaomi-token-plan-cn` / `Xiaomi Token Plan CN` | `XIAOMI_TOKEN_PLAN_CN_API_KEY`；base `https://token-plan-cn.xiaomimimo.com/v1` [E: packages/ai/src/providers/xiaomi-token-plan-cn.ts:10] [E: packages/ai/src/providers/xiaomi-token-plan-cn.ts:11] | `openai-completions` [E: packages/ai/src/providers/xiaomi-token-plan-cn.ts:13] | `mimo-v2.6-pro` [E: packages/coding-agent/src/core/model-resolver.ts:60] | `packages/ai/src/providers/xiaomi-token-plan-cn.ts` [E: packages/ai/src/providers/all.ts:176] |
| 41 | `xiaomi-token-plan-sgp` / `Xiaomi Token Plan SGP` | `XIAOMI_TOKEN_PLAN_SGP_API_KEY`；base `https://token-plan-sgp.xiaomimimo.com/v1` [E: packages/ai/src/providers/xiaomi-token-plan-sgp.ts:10] [E: packages/ai/src/providers/xiaomi-token-plan-sgp.ts:11] | `openai-completions` [E: packages/ai/src/providers/xiaomi-token-plan-sgp.ts:13] | `mimo-v2.6-pro` [E: packages/coding-agent/src/core/model-resolver.ts:62] | `packages/ai/src/providers/xiaomi-token-plan-sgp.ts` [E: packages/ai/src/providers/all.ts:177] |
| 42 | `zai` / `Z.AI` | `ZAI_API_KEY`；base `https://api.z.ai/api/coding/paas/v4` [E: packages/ai/src/providers/zai.ts:10] [E: packages/ai/src/providers/zai.ts:11] | `openai-completions` [E: packages/ai/src/providers/zai.ts:13] | `glm-5.3` [E: packages/coding-agent/src/core/model-resolver.ts:38] | `packages/ai/src/providers/zai.ts` [E: packages/ai/src/providers/all.ts:178] |
| 43 | `zai-coding-cn` / `Z.AI Coding CN` | `ZAI_CODING_CN_API_KEY`；base `https://open.bigmodel.cn/api/coding/paas/v4` [E: packages/ai/src/providers/zai-coding-cn.ts:10] [E: packages/ai/src/providers/zai-coding-cn.ts:11] | `openai-completions` [E: packages/ai/src/providers/zai-coding-cn.ts:13] | `glm-5.3` [E: packages/coding-agent/src/core/model-resolver.ts:39] | `packages/ai/src/providers/zai-coding-cn.ts` [E: packages/ai/src/providers/all.ts:179] |
| 44 | `google-ai-ultra` / `Google AI Ultra plan`（独立导出，非 `builtinProviders()` 成员） | 仅 lazy OAuth `Google AI Ultra plan`，由应用传入 `GoogleAiUltraClient`；base `https://generativelanguage.googleapis.com/v1beta` [E: packages/ai/src/providers/google-ai-ultra.ts:14] [E: packages/ai/src/providers/google-ai-ultra.ts:18] [E: packages/ai/src/providers/google-ai-ultra.ts:20] | `google-interactions` [E: packages/ai/src/providers/google-ai-ultra.ts:29] | `gemini-helium` [E: packages/coding-agent/src/core/model-resolver.ts:31] | `packages/ai/src/providers/google-ai-ultra.ts` [E: packages/ai/src/providers/all.ts:49] |

## Sources

- packages/ai/src/providers/all.ts
- packages/ai/src/models.ts
- packages/ai/src/models.generated.ts
- packages/ai/src/api/azure-openai-config.ts
- packages/ai/catalog/providers/azure.ts
- packages/ai/catalog/generate.ts
- packages/ai/src/types.ts
- packages/ai/src/auth/helpers.ts
- packages/ai/src/env-api-keys.ts
- packages/coding-agent/src/core/model-resolver.ts
- packages/coding-agent/src/core/model-runtime.ts
- packages/coding-agent/src/core/billing.ts
- packages/coding-agent/src/modes/interactive/interactive-mode.ts
- packages/coding-agent/test/model-resolver.test.ts
- packages/ai/src/providers/amazon-bedrock.ts
- packages/ai/src/providers/ant-ling.ts
- packages/ai/src/providers/anthropic.ts
- packages/ai/src/providers/azure.ts
- packages/ai/src/providers/baseten.ts
- packages/ai/src/providers/cerebras.ts
- packages/ai/src/providers/cloudflare-ai-gateway.ts
- packages/ai/src/providers/cloudflare-auth.ts
- packages/ai/src/providers/cloudflare-workers-ai.ts
- packages/ai/src/providers/deepseek.ts
- packages/ai/src/providers/fireworks.ts
- packages/ai/src/providers/github-copilot.ts
- packages/ai/src/providers/google.ts
- packages/ai/src/providers/google-ai-ultra.ts
- packages/ai/src/providers/google-vertex.ts
- packages/ai/src/providers/groq.ts
- packages/ai/src/providers/huggingface.ts
- packages/ai/src/providers/kimi-coding.ts
- packages/ai/src/providers/meta.ts
- packages/ai/src/providers/minimax.ts
- packages/ai/src/providers/minimax-cn.ts
- packages/ai/src/providers/mistral.ts
- packages/ai/src/providers/moonshotai.ts
- packages/ai/src/providers/moonshotai-cn.ts
- packages/ai/src/providers/nvidia.ts
- packages/ai/src/providers/openai.ts
- packages/ai/src/providers/openai-codex.ts
- packages/ai/src/providers/opencode.ts
- packages/ai/src/providers/opencode-go.ts
- packages/ai/src/providers/opencode-headers.ts
- packages/ai/test/opencode-provider-headers.test.ts
- packages/ai/src/providers/openrouter.ts
- packages/ai/src/providers/openrouter-user-models.ts
- packages/ai/src/providers/qwen-token-plan.ts
- packages/ai/src/providers/qwen-token-plan-cn.ts
- packages/ai/src/providers/qwen-token-plan-individual.ts
- packages/ai/src/providers/qwen-token-plan-individual-cn.ts
- packages/ai/src/providers/radius.ts
- packages/ai/src/providers/radius.models.ts
- packages/ai/src/providers/radius-config.ts
- packages/ai/src/providers/together.ts
- packages/ai/src/providers/typesafe.ts
- packages/ai/src/providers/vercel-ai-gateway.ts
- packages/ai/src/providers/xai.ts
- packages/ai/src/providers/xiaomi.ts
- packages/ai/src/providers/xiaomi-token-plan-ams.ts
- packages/ai/src/providers/xiaomi-token-plan-cn.ts
- packages/ai/src/providers/xiaomi-token-plan-sgp.ts
- packages/ai/src/providers/zai.ts
- packages/ai/src/providers/zai-coding-cn.ts

## 相关

- [subsys.ai.provider-registry](../subsystems/ai/provider-registry.md): provider registry 说明 `builtinProviders()` 如何进入 `builtinModels()` 和 runtime `Models` collection。
- [surface.providers.overview](../surface/providers/overview.md): provider 选择与配置的用户可见面入口。
- [ref.ai.model-catalog](model-catalog.md): 44 个 generated `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` structural shard。
- [subsys.coding-agent.model-resolver](../subsystems/coding-agent/model-resolver.md): `defaultModelPerProvider` 与初始模型选择。
- [surface.providers.auth](../surface/providers/auth.md): OAuth / api-key 登录、`/login google-ai-ultra`、`pi auth login|logout` 与 credential 解析。
- [subsys.ai.classifiers](../subsystems/ai/classifiers.md): `typesafe-system-one` / Cloudflare Clef / `llama-cpp-classify` / `openai-decisions` / `pi-decision`。
- [subsys.ai.google-interactions](../subsystems/ai/google-interactions.md): `google-ai-ultra` 使用的 `google-interactions` 协议实现。
