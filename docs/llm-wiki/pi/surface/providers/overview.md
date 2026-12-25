---
id: surface.providers.overview
title: provider 选择与配置
kind: surface
tier: T1
pkg: ai
source:
  - packages/ai/src/providers/all.ts
  - packages/ai/src/providers/baseten.ts
  - packages/ai/src/providers/kimi-coding.ts
  - packages/ai/src/providers/qwen-token-plan-individual.ts
  - packages/ai/src/providers/qwen-token-plan-individual-cn.ts
  - packages/ai/src/providers/google-ai-ultra.ts
  - packages/ai/src/providers/xai.ts
  - packages/ai/src/providers/meta.ts
  - packages/ai/src/providers/typesafe.ts
  - packages/ai/src/providers/radius.ts
  - packages/ai/src/providers/radius.models.ts
  - packages/ai/src/providers/openrouter.ts
  - packages/ai/src/providers/openrouter-user-models.ts
  - packages/ai/src/models.ts
  - packages/ai/src/models.generated.ts
  - packages/ai/src/env-api-keys.ts
  - packages/coding-agent/docs/providers.md
  - packages/coding-agent/docs/models-configuration.md
  - packages/coding-agent/src/core/model-resolver.ts
  - packages/coding-agent/src/core/model-runtime.ts
  - packages/coding-agent/src/core/billing.ts
symbols:
  - builtinProviders
  - googleAiUltraProvider
  - createProvider
  - Provider
  - metaProvider
  - typesafeProvider
related:
  - subsys.ai.provider-registry
  - surface.providers.auth
  - surface.providers.custom-provider
  - surface.providers.llama-cpp
  - ref.ai.provider-catalog
  - subsys.ai.google-interactions
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `surface.providers.overview` 是用户可见的 provider 心智模型：选择 provider/model 后，Pi 从 runtime `Models` collection 检查配置、筛选可用模型、解析 credential，再把请求交给 provider-owned wire implementation。

## 能回答的问题

- 内置 provider 集合现在有多少个，`google-ai-ultra` 与 `qwen-token-plan-individual-cn` 如何装配?
- `kimi-coding`、OpenRouter per-key 模型列表、Radius 计费与默认模型分别有哪些用户可见行为?
- `/login`、`pi auth login|logout`、环境变量、`auth.json` 与 CLI request override 怎样进入 provider?
- 动态 provider 的目录何时从 store 恢复、何时联网刷新?
- custom provider 应使用 `models.json`（含 `"type": "image" | "classifier"`）还是 extension?

## 用户入口

Provider 文档把配置分成 OAuth subscription 和 API key 两类：交互模式用 `/login` / `/logout`，命令行支持 `pi auth login` / `pi auth logout` / `pi auth check` / `pi auth print-*`；API-key provider 也可直接从环境变量启动 [E: packages/coding-agent/docs/providers.md:12] [E: packages/coding-agent/docs/providers.md:22] [E: packages/coding-agent/src/cli/auth-command.ts:40]。环境变量表已收录 `TYPESAFE_API_KEY`、`META_API_KEY`、`RADIUS_API_KEY` 以及四个 Qwen Token Plan 专用变量（`QWEN_TOKEN_PLAN_TEAM_API_KEY`、`QWEN_TOKEN_PLAN_TEAM_CN_API_KEY`、`QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY`、`QWEN_TOKEN_PLAN_INDIVIDUAL_CN_API_KEY`）[E: packages/coding-agent/docs/providers.md:51] [E: packages/coding-agent/docs/providers.md:52] [E: packages/coding-agent/docs/providers.md:62] [E: packages/coding-agent/docs/providers.md:65]。完整登录与 credential precedence 见 [surface.providers.auth](auth.md)。

## 内置集合与 static catalog

runtime ground truth 由两部分组成：`builtinProviders()` 返回 **43** 个 provider objects（新增 `qwenTokenPlanIndividualCnProvider()`），`all.ts` 另外单独导出 `googleAiUltraProvider(client)`（因 Google 要求每个应用使用自己的 OAuth `Desktop app` client，coding-agent 在 `ModelRuntime.create()` 里注册 `googleAiUltraProvider(PI_GOOGLE_AI_ULTRA_CLIENT)`）[E: packages/ai/src/providers/all.ts:49] [E: packages/ai/src/providers/all.ts:135] [E: packages/ai/src/providers/all.ts:168] [E: packages/ai/src/providers/google-ai-ultra.ts:14] [E: packages/coding-agent/src/core/model-runtime.ts:234]。`builtinModels()` 只注册 `builtinProviders()` 的 43 个对象 [E: packages/ai/src/providers/all.ts:184] [E: packages/ai/src/providers/all.ts:186]。

generated `MODELS`、`IMAGE_MODELS`、`CLASSIFIER_MODELS` 与 `KnownProvider` 现均为 **44** 个 structural bucket（43 个 `builtinProviders()` + `google-ai-ultra`）：`BuiltinProvider = keyof typeof MODELS`，`getBuiltinProviders()` 返回 `Object.keys(MODELS)` [E: packages/ai/src/providers/all.ts:55] [E: packages/ai/src/providers/all.ts:96] [E: packages/ai/src/models.generated.ts:49] [E: packages/ai/src/models.generated.ts:62] [E: packages/ai/src/models.generated.ts:82] [E: packages/ai/src/models.generated.ts:83] [E: packages/ai/src/models.generated.ts:85] [E: packages/ai/src/providers/radius.models.ts:7]。`all.ts` 中 `BuiltinProvider` 上方注释仍称 Radius 无 static catalog，以 `MODELS["radius"]` 和 `radius.models.ts` 为准 [E: packages/ai/src/models.generated.ts:83] [I]。

关键 provider 特征：

- `kimi-coding`：已从 `anthropic-messages` 切换为 `openai-completions`，baseUrl 为 `https://api.kimi.com/coding/v1`，footer 仍标 `"(sub)"` [E: packages/ai/src/providers/kimi-coding.ts:7] [E: packages/ai/src/providers/kimi-coding.ts:11] [E: packages/ai/src/providers/kimi-coding.ts:22] [E: packages/coding-agent/src/core/billing.ts:28]。
- `google-ai-ultra`：仅支持 DPoP + PKCE Google OAuth，使用 `google-interactions` wire 协议，coding-agent 默认模型为 `gemini-helium` [E: packages/ai/src/providers/google-ai-ultra.ts:14] [E: packages/ai/src/providers/google-ai-ultra.ts:29] [E: packages/coding-agent/src/core/model-resolver.ts:31]。详见 [subsys.ai.google-interactions](../../subsystems/ai/google-interactions.md)。
- `qwen-token-plan-individual` / `qwen-token-plan-individual-cn`：优先读各自专用 env var，再回退到旧区域共享变量；coding-agent 默认均为 `qwen3.8-max` [E: packages/ai/src/providers/qwen-token-plan-individual.ts:12] [E: packages/ai/src/providers/qwen-token-plan-individual-cn.ts:12] [E: packages/coding-agent/src/core/model-resolver.ts:56] [E: packages/coding-agent/src/core/model-resolver.ts:57]。
- `baseten`：使用 `BASETEN_API_KEY`、`openai-completions` 与 `typesafe-system-one` classifier；默认模型 `zai-org/GLM-5.3` [E: packages/ai/src/providers/baseten.ts:11] [E: packages/ai/src/providers/baseten.ts:14] [E: packages/ai/src/providers/baseten.ts:16] [E: packages/coding-agent/src/core/model-resolver.ts:47]。
- `xai`：`Provider<"openai-responses">`，默认模型 `grok-4.7` [E: packages/ai/src/providers/xai.ts:7] [E: packages/ai/src/providers/xai.ts:22] [E: packages/coding-agent/src/core/model-resolver.ts:35]。
- `meta`：`Provider<"openai-responses">`，同时支持 `META_API_KEY` 与 Muse subscription OAuth，默认模型 `muse-spark-1.3` [E: packages/ai/src/providers/meta.ts:7] [E: packages/ai/src/providers/meta.ts:13] [E: packages/ai/src/providers/meta.ts:15] [E: packages/coding-agent/src/core/model-resolver.ts:51]。
- `typesafe`：classifier-only builtin（无 chat `api`），`classifiers: { "typesafe-system-one": typesafeSystemOneApi() }`，`createProvider` 允许只给 `images` / `classifiers` [E: packages/ai/src/providers/typesafe.ts:6] [E: packages/ai/src/providers/typesafe.ts:15] [E: packages/ai/src/models.ts:1133] [E: packages/ai/src/models.ts:1137]。
- `openrouter`：挂 chat（`anthropic-messages` / `openai-completions`）、images（`openrouter-chat-images` 与 `openrouter-images`）、classifier（`typesafe-system-one`）；coding-agent 经 `personalizeOpenRouterCatalog()` 调 `GET /models/user` 按 key 过滤 chat 模型并更新限额/价格（image 与 classifier 不过滤）[E: packages/ai/src/providers/openrouter.ts:36] [E: packages/ai/src/providers/openrouter.ts:37] [E: packages/ai/src/providers/openrouter.ts:38] [E: packages/ai/src/providers/openrouter.ts:41] [E: packages/ai/src/providers/openrouter-user-models.ts:25] [E: packages/coding-agent/docs/providers.md:126]。

## Runtime provider contract

provider 必须提供 id/name、auth、同步 last-known `getModels()` 与 stream/streamSimple；多类型 provider 可提供 `getAllModels()`、`generateImages()`、`classify()`、`getDefaultModelId()`，动态 provider 实现 `refreshModels(context)` [E: packages/ai/src/models.ts:158] [E: packages/ai/src/models.ts:180] [E: packages/ai/src/models.ts:242]。

`Models` 提供 lookup、并行 refresh、auth check、`getAvailable()` / `getAllAvailable()`、login/logout、streaming、image 与 classifier 操作 [E: packages/ai/src/models.ts:290] [E: packages/ai/src/models.ts:320] [E: packages/ai/src/models.ts:323] [E: packages/ai/src/models.ts:326] [E: packages/ai/src/models.ts:387] [E: packages/ai/src/models.ts:394]。`Models.refresh({ allowNetwork, force, signal, providers })` 先 restore stored catalog，再在允许联网时 fetch，并把 per-provider error 收入 `ModelsRefreshResult` [E: packages/ai/src/models.ts:106] [E: packages/ai/src/models.ts:115] [E: packages/ai/src/models.ts:581] [E: packages/ai/src/models.ts:626] [E: packages/ai/src/models.ts:646]。

## Request auth 与委派

stream 先通过 `requireProvider()` 与 `applyAuth()` 调用 `getAuth()`，以 request options 的 apiKey/headers/env 覆盖 resolved auth，`transformHeaders` 最后运行，然后 `normalizeContext()` 把 `Context` 转为 `TranscriptContext` 后委派给 provider [E: packages/ai/src/models.ts:909] [E: packages/ai/src/models.ts:922] [E: packages/ai/src/models.ts:932] [E: packages/ai/src/models.ts:944] [E: packages/ai/src/models.ts:950] [E: packages/ai/src/models.ts:952] [E: packages/ai/src/models.ts:972] [E: packages/ai/src/models.ts:996]。

## Custom provider 的两条路

`models.json` 适合复用现有 wire protocol 的 base URL、headers、auth 与 model list，现已支持 `"type": "chat" | "image" | "classifier"` 条目以及 `modelOverrides` / `imageModelOverrides` / `classifierModelOverrides`（完整字段参考 `docs/models-configuration.md`）[E: packages/coding-agent/docs/models-configuration.md:30] [E: packages/coding-agent/docs/models-configuration.md:120]。需要新 stream/image/classifier 实现、OAuth 或自定义生命周期时使用 extension `pi.registerProvider()` [I]。`createProvider()` 支持 static baseline、`fetchModels()` overlay、credential filter 与单 API / API map；缺实现时返回 `ModelsError("stream", ...)` [E: packages/ai/src/models.ts:1101] [E: packages/ai/src/models.ts:1113] [E: packages/ai/src/models.ts:1118] [E: packages/ai/src/models.ts:1148] [E: packages/ai/src/models.ts:1207]。

## 两个动态特例

- **Radius**：属于 43 个 `builtinProviders()` 之一，手写 `Provider<"pi-messages">` 并同时实现 `pi-decision` 与 `pi-image`；默认 gateway `https://radius.pi.dev` 以 `RADIUS_MODELS` / `RADIUS_CLASSIFIER_MODELS` / `RADIUS_IMAGE_MODELS` 为 baseline，刷新到账号 catalog 后**替换** baseline 并通过 `getDefaultModelId()` 暴露推荐模型；coding-agent 依 HTTP 响应头 `x-radius-credit-pool` 在 footer 显示 `"(sub)"` 或 `"(payg)"` [E: packages/ai/src/providers/radius.ts:30] [E: packages/ai/src/providers/radius.ts:41] [E: packages/ai/src/providers/radius.ts:64] [E: packages/ai/src/providers/radius.ts:101] [E: packages/ai/src/providers/radius.ts:104] [E: packages/ai/src/providers/radius.ts:106] [E: packages/coding-agent/src/core/billing.ts:20]。
- **llama.cpp**：不在 `pi-ai` 静态目录中，由 coding-agent 内置扩展注册，支持 loaded/sleeping 及 autoload 下的 unloaded 模型、原生决策模型（`typesafe-system-one`）与 chat 模型合成的 `llama-cpp-classify`。详见 [surface.providers.llama-cpp](llama-cpp.md)。

## Gotcha

- `getBuiltinProviders()` 现返回 **44** 个 key（含 `google-ai-ultra`），而 `builtinProviders()` 仅返回 **43** 个 runtime factory（不含 `google-ai-ultra`）[E: packages/ai/src/providers/all.ts:96] [E: packages/ai/src/providers/all.ts:135] [E: packages/ai/src/providers/all.ts:49]。
- `getModels()` 是 last-known sync catalog（仅 chat）：未知 provider 或实现抛错时返回 `[]`；空列表不等于未配置，配置状态应看 `getAvailable()` / `checkAuth()` [E: packages/ai/src/models.ts:180] [E: packages/ai/src/models.ts:478]。
- `setProvider()` 以 `provider.id` upsert 替换 [E: packages/ai/src/models.ts:403] [E: packages/ai/src/models.ts:453]。
- TypeSafe 无 chat stream，调用 `Models.stream` 会得到缺失 API 实现错误 [E: packages/ai/src/providers/typesafe.ts:15] [E: packages/ai/src/models.ts:1207] [I]。

## Sources

- packages/ai/src/providers/all.ts
- packages/ai/src/providers/baseten.ts
- packages/ai/src/providers/kimi-coding.ts
- packages/ai/src/providers/qwen-token-plan-individual.ts
- packages/ai/src/providers/qwen-token-plan-individual-cn.ts
- packages/ai/src/providers/google-ai-ultra.ts
- packages/ai/src/providers/xai.ts
- packages/ai/src/providers/meta.ts
- packages/ai/src/providers/typesafe.ts
- packages/ai/src/providers/radius.ts
- packages/ai/src/providers/radius.models.ts
- packages/ai/src/providers/openrouter.ts
- packages/ai/src/providers/openrouter-user-models.ts
- packages/ai/src/models.ts
- packages/ai/src/models.generated.ts
- packages/ai/src/env-api-keys.ts
- packages/coding-agent/docs/providers.md
- packages/coding-agent/docs/models-configuration.md
- packages/coding-agent/src/core/model-resolver.ts
- packages/coding-agent/src/core/model-runtime.ts
- packages/coding-agent/src/core/billing.ts

## 相关

- [subsys.ai.provider-registry](../../subsystems/ai/provider-registry.md): runtime registry、dynamic refresh 与 static catalog 边界。
- [surface.providers.auth](auth.md): `/login`、`/login google-ai-ultra`、`pi auth login|logout|check` 与 credential resolution。
- [surface.providers.custom-provider](custom-provider.md): `models.json` 与 extension provider 配置细节。
- [surface.providers.llama-cpp](llama-cpp.md): llama.cpp router 与 Hugging Face GGUF 管理。
- [ref.ai.provider-catalog](../../reference/provider-catalog.md): 43 个 builtin + `google-ai-ultra` 完整目录。
- [subsys.ai.google-interactions](../../subsystems/ai/google-interactions.md): `google-ai-ultra` 使用的 `google-interactions` 协议。
