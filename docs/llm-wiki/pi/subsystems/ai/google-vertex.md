---
id: subsys.ai.google-vertex
title: Google Vertex AI 协议
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/google-vertex.ts
  - packages/ai/src/api/google-shared.ts
  - packages/ai/src/api/google-model-id.ts
  - packages/ai/src/utils/identity.ts
  - packages/ai/src/utils/provider-retry.ts
  - packages/ai/src/providers/compat-schema.ts
  - packages/ai/catalog/families/google.ts
symbols:
  - stream
  - streamSimple
  - GoogleVertexOptions
related:
  - subsys.ai.google-generative-ai
  - subsys.ai.google-interactions
  - subsys.ai.env-api-keys
  - subsys.ai.provider-retry
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.google-vertex` 描述 `pi-ai` 的 `google-vertex` wire 入口:使用 `@google/genai` 的 Vertex 模式(API key 或 ADC + project/location)构造客户端,将 `TranscriptContext` 转成 Gemini `GenerateContentParameters`,再把流 chunk 归一为 `AssistantMessageEventStream`。

## 能回答的问题

- `google-vertex` 如何选择 API key 模式与 ADC(project/location)模式?
- `httpOptions` 如何合并 `getIdentityHeaders`、`fetch` 与 custom `baseUrl`?
- `compat.supportsStrictMode`、`google-model-id.ts` 与 `retryGoogleRequest`(`onResponse`)在 Vertex 如何生效?
- `promptFeedback.blockReason`、`automaticContinuation: false` 与 `CONTINUATION` stop reason 如何处理?
- Vertex 与 Google Generative AI 及 Google Interactions 的边界在哪里?

## 职责边界

`GoogleVertexOptions` 扩展 `StreamOptions`,包含 `toolChoice`、`thinking`(`enabled`、`budgetTokens`、`level?: GoogleApiThinkingLevel`)以及 Vertex 专属的 `project` 与 `location`。[E: packages/ai/src/api/google-vertex.ts:53] [E: packages/ai/src/api/google-vertex.ts:60] [E: packages/ai/src/api/google-vertex.ts:61]

`stream` 输出固定 `api: "google-vertex"`,在开头调 `collapseSystemMessages(context)` 折叠后续 system 消息,并复用 `google-shared.ts` 的 `convertMessages`、`convertTools`、`resolveGoogleFunctionCallingMode`、`supportsGoogleStrictToolSampling`、`retryGoogleRequest` 等共享 helper。[E: packages/ai/src/api/google-vertex.ts:34] [E: packages/ai/src/api/google-vertex.ts:46] [E: packages/ai/src/api/google-vertex.ts:70] [E: packages/ai/src/api/google-vertex.ts:76] [E: packages/ai/src/api/google-vertex.ts:82]

`GCP_VERTEX_CREDENTIALS_MARKER = "gcp-vertex-credentials"`;`resolveApiKey` 将空字符串、该 marker 及 `<...>` 占位符视为无 API key,从而切到 ADC 分支。[E: packages/ai/src/api/google-vertex.ts:65] [E: packages/ai/src/api/google-vertex.ts:98] [E: packages/ai/src/api/google-vertex.ts:456] [E: packages/ai/src/api/google-vertex.ts:464]

## Client 构造、Fetch 与 Headers

1. 存在有效 `apiKey` 时调 `createClientWithApiKey(model, apiKey, options?.headers, options?.identity, options?.fetch)`,构造 `new GoogleGenAI({ vertexai: true, apiKey, apiVersion: "v1", httpOptions })`。[E: packages/ai/src/api/google-vertex.ts:100] [E: packages/ai/src/api/google-vertex.ts:101] [E: packages/ai/src/api/google-vertex.ts:392] [E: packages/ai/src/api/google-vertex.ts:400]
2. 否则调 `createClient`,通过 `resolveProject`(`options.project` → `GOOGLE_CLOUD_PROJECT` → `GCLOUD_PROJECT`)与 `resolveLocation`(`options.location` → `GOOGLE_CLOUD_LOCATION`)解析目标,若设置 `GOOGLE_APPLICATION_CREDENTIALS` 则附 `googleAuthOptions: { keyFilename }`。[E: packages/ai/src/api/google-vertex.ts:102] [E: packages/ai/src/api/google-vertex.ts:372] [E: packages/ai/src/api/google-vertex.ts:382] [E: packages/ai/src/api/google-vertex.ts:451] [E: packages/ai/src/api/google-vertex.ts:469] [E: packages/ai/src/api/google-vertex.ts:482]
3. `buildHttpOptions` 始终设置 `fetch: fetch ?? globalThis.fetch`(防止 `@google/genai` 禁用 undici 的 header/body idle timeout),再经 `providerHeadersToRecord(getIdentityHeaders(model, identity), model.headers, optionsHeaders)` 合并请求头。[E: packages/ai/src/api/google-vertex.ts:408] [E: packages/ai/src/api/google-vertex.ts:415] [E: packages/ai/src/api/google-vertex.ts:425] [E: packages/ai/src/utils/identity.ts:172]
4. `resolveCustomBaseUrl` 忽略空串或含 `{location}` 的 baseUrl;非空自定义 URL 会设 `baseUrlResourceScope: ResourceScope.COLLECTION`,若 path 已含版本号(`v1`、`v1beta` 等)则清空 `apiVersion`。[E: packages/ai/src/api/google-vertex.ts:417] [E: packages/ai/src/api/google-vertex.ts:419] [E: packages/ai/src/api/google-vertex.ts:420] [E: packages/ai/src/api/google-vertex.ts:433] [E: packages/ai/src/api/google-vertex.ts:441]

## 重试、`onResponse` 与 `google-model-id.ts`

`generateContentStream` 建流调用经 `retryGoogleRequest` 接入 `retryProviderRequest`:对缺少 `headers` 属性的 Google SDK `ApiError` 补 `headers: undefined`,在 408/409/429/5xx 退避重试的同时,通过 `onErrorResponse` 在每次失败尝试上触发 `options?.onResponse?.(errorResponse, model)`(附空 headers)。成功建流不触发 `onResponse`,流中途失败不重试。[E: packages/ai/src/api/google-vertex.ts:116] [E: packages/ai/src/api/google-shared.ts:602] [E: packages/ai/src/api/google-shared.ts:611] [E: packages/ai/src/api/google-shared.ts:620] [E: packages/ai/src/utils/provider-retry.ts:130]

`buildParams` 通过 `supportsGoogleStrictToolSampling(model)` 读取 `model.compat?.supportsStrictMode`(缺失时回退 `isGemini3OrLaterById(model.id)`),传给 `resolveGoogleFunctionCallingMode` 与 `convertTools`,并显式设置 `automaticContinuation: false`。`packages/ai/catalog/families/google.ts` 在生成期已对 Gemini/Vertex 模型写入 `thinkingConfig`、`requiresToolCallId` 与 `supportsStrictMode`。[E: packages/ai/src/api/google-vertex.ts:491] [E: packages/ai/src/api/google-vertex.ts:506] [E: packages/ai/src/api/google-vertex.ts:508] [E: packages/ai/src/api/google-vertex.ts:515] [E: packages/ai/src/api/google-vertex.ts:522] [E: packages/ai/src/api/google-model-id.ts:9] [E: packages/ai/src/api/google-model-id.ts:25] [E: packages/ai/catalog/families/google.ts:36] [E: packages/ai/src/providers/compat-schema.ts:575]

`streamSimple` 在 `!options?.reasoning` 或 `clampedReasoning === "off"` 时传 `thinking: { enabled: false }`;启用时经 `resolveGoogleThinkingLevel` 与 `usesGoogleThinkingLevel(model)` 选择 `level` 或 `budgetTokens`。`buildParams` 通过 `toGoogleSdkThinkingLevel` 将 `GoogleApiThinkingLevel`(含 `XHIGH`)转为 SDK `ThinkingLevel` enum,关闭时调用 `getDisabledGoogleThinkingConfig(model)`。[E: packages/ai/src/api/google-vertex.ts:328] [E: packages/ai/src/api/google-vertex.ts:344] [E: packages/ai/src/api/google-vertex.ts:353] [E: packages/ai/src/api/google-vertex.ts:526] [E: packages/ai/src/api/google-vertex.ts:528] [E: packages/ai/src/api/google-vertex.ts:534] [E: packages/ai/src/api/google-shared.ts:41] [E: packages/ai/src/api/google-shared.ts:54] [E: packages/ai/src/api/google-shared.ts:147]

## Streaming Event、Usage 与 Prompt Block

stream 循环逐 chunk 先调用 `onProviderStreamEvent`,捕获 `chunk.promptFeedback?.blockReason`(经 `formatGooglePromptBlockError` 格式化,在流无 finish reason 时作为报错信息),按 `isThinkingPart` 拆分 `thinking_*` / `text_*`,并保留 block 内最近非空 `thoughtSignature`。[E: packages/ai/src/api/google-vertex.ts:129] [E: packages/ai/src/api/google-vertex.ts:132] [E: packages/ai/src/api/google-vertex.ts:141] [E: packages/ai/src/api/google-vertex.ts:176] [E: packages/ai/src/api/google-vertex.ts:302]

`mapStopReason` 映射 `STOP` → `stop`、`MAX_TOKENS` / `CONTINUATION` → `length`,其余 listed 原因 → `error`;仅在 mapped stop reason 为 `"stop"` 且含 `toolCall` 时改为 `"toolUse"`。usage 扣除 `cachedContentTokenCount`,并将 `thoughtsTokenCount` 并入 `output` 同时单独写入 `reasoning`。[E: packages/ai/src/api/google-vertex.ts:251] [E: packages/ai/src/api/google-vertex.ts:253] [E: packages/ai/src/api/google-vertex.ts:260] [E: packages/ai/src/api/google-vertex.ts:266] [E: packages/ai/src/api/google-shared.ts:555]

`buildParams` 在 `options.signal.aborted` 时直接抛错,否则设置 `config.abortSignal`;catch 路径输出 `aborted` 或 `error` 事件并经 `formatProviderError(normalizeProviderError(error))` 格式化 `errorMessage`。[E: packages/ai/src/api/google-vertex.ts:538] [E: packages/ai/src/api/google-vertex.ts:541] [E: packages/ai/src/api/google-vertex.ts:318] [E: packages/ai/src/api/google-vertex.ts:320]

## 跨包边界

- [subsys.ai.google-generative-ai](google-generative-ai.md) - Gemini Developer API sibling 实现(仅 API key 模式,共享 `google-shared.ts`)。
- [subsys.ai.google-interactions](google-interactions.md) - Google Interactions API(`"google-interactions"`),也纳入 `GoogleApiType`。
- [subsys.ai.env-api-keys](env-api-keys.md) - `GOOGLE_CLOUD_*` 与 ADC 环境发现。
- [subsys.ai.provider-retry](provider-retry.md) - `retryGoogleRequest` 复用的退避重试与错误响应回调语义。

## Sources

- packages/ai/src/api/google-vertex.ts
- packages/ai/src/api/google-shared.ts
- packages/ai/src/api/google-model-id.ts
- packages/ai/src/utils/identity.ts
- packages/ai/src/utils/provider-retry.ts
- packages/ai/src/providers/compat-schema.ts
- packages/ai/catalog/families/google.ts

## 相关

- [subsys.ai.google-generative-ai](google-generative-ai.md) - 共享 `google-shared.ts` 的 Gemini Developer API 实现。
- [subsys.ai.google-interactions](google-interactions.md) - Google Interactions API wire 实现。
- [subsys.ai.env-api-keys](env-api-keys.md) - Vertex 凭证与环境变量发现。
- [subsys.ai.provider-retry](provider-retry.md) - 统一 retry 与 `onErrorResponse` 语义。
