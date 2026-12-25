---
id: subsys.ai.google-generative-ai
title: Google Generative AI 协议
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/google-generative-ai.ts
  - packages/ai/src/api/google-shared.ts
  - packages/ai/src/api/google-model-id.ts
  - packages/ai/src/api/google-vertex.ts
  - packages/ai/src/api/google-generative-ai.lazy.ts
  - packages/ai/src/providers/google.ts
  - packages/ai/src/utils/identity.ts
  - packages/ai/src/utils/provider-retry.ts
  - packages/ai/src/providers/compat-schema.ts
  - packages/ai/catalog/families/google.ts
  - packages/ai/src/index.ts
  - packages/ai/test/google-raw-stop-reason.test.ts
symbols:
  - stream
  - streamSimple
  - GoogleOptions
  - GoogleApiThinkingLevel
  - ResolvedGoogleThinkingLevel
  - usesThinkingLevelById
  - isGemini3OrLaterById
  - getGeminiMajorVersion
related:
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.google-vertex
  - subsys.ai.google-interactions
  - subsys.ai.provider-retry
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.google-generative-ai` 描述 `pi-ai` 如何把统一 `TranscriptContext` 和 `GoogleOptions` 转成 Gemini Developer API `generateContentStream` 请求,并把 Google SDK stream 归一为 `AssistantMessageEventStream`。

## 能回答的问题

- `google-generative-ai` 的 `stream` 入口、`createClient` 与 `httpOptions.fetch` 如何工作?
- `google-model-id.ts` 与 `compat.supportsStrictMode` / `thinkingConfig` / `requiresToolCallId` 如何协作?
- `retryGoogleRequest` 如何在 4xx/5xx 失败尝试上触发 `onResponse`?
- `promptFeedback.blockReason`、`automaticContinuation: false` 与 `FinishReason.CONTINUATION` 如何处理?
- `rewriteConstAsEnum`、`thoughtSignature` 保留与 `MAX_TOKENS` + tool call 的 stop reason 规则是什么?
- Google Generative AI 与 Vertex AI 及 Interactions API 的边界在哪里?

## 职责边界

`packages/ai/src/api/google-generative-ai.ts` 导出 `GoogleOptions`、`stream` 与 `streamSimple`,使用 `@google/genai` 的 `GoogleGenAI` 调用 `client.models.generateContentStream(params)`。[E: packages/ai/src/api/google-generative-ai.ts:50] [E: packages/ai/src/api/google-generative-ai.ts:62] [E: packages/ai/src/api/google-generative-ai.ts:100] [E: packages/ai/src/api/google-generative-ai.ts:313] [E: packages/ai/src/api/google-generative-ai.ts:371]

内置 `google` provider id 为 `google`,默认 `baseUrl` 为 `https://generativelanguage.googleapis.com/v1beta`,认证源 `GEMINI_API_KEY`,通过 `googleGenerativeAIApi()` 懒加载本文件。[E: packages/ai/src/providers/google.ts:8] [E: packages/ai/src/providers/google.ts:10] [E: packages/ai/src/providers/google.ts:11] [E: packages/ai/src/providers/google.ts:13] [E: packages/ai/src/api/google-generative-ai.lazy.ts:4]

`GoogleOptions` 扩展 `StreamOptions`,增加 `toolChoice?: "auto" | "none" | "any"` 与 `thinking`(`enabled`、`budgetTokens`、`level?: GoogleApiThinkingLevel`)。`GoogleApiThinkingLevel` 包含 `THINKING_LEVEL_UNSPECIFIED | MINIMAL | LOW | MEDIUM | HIGH | XHIGH`;`ResolvedGoogleThinkingLevel` 为 `Exclude<ThinkingLevel, "max">`。`resolveGoogleThinkingLevel` 读取 `model.thinkingLevelMap?.[level]` 并校验为标准 Google 级别(不再将 `"off"` 映射到 `"high"`)。[E: packages/ai/src/api/google-generative-ai.ts:50] [E: packages/ai/src/api/google-shared.ts:40] [E: packages/ai/src/api/google-shared.ts:41] [E: packages/ai/src/api/google-shared.ts:54] [E: packages/ai/src/api/google-shared.ts:58] [E: packages/ai/src/index.ts:16]

## Client 构造、Fetch 与重试

`createClient` 始终向 `httpOptions.fetch` 传入 `fetch ?? globalThis.fetch`,防止 `@google/genai` 注入自定义 dispatcher 绕过全局 undici header/body idle timeout。当 `model.baseUrl` 非空时设置 `httpOptions.baseUrl` 并清空 `apiVersion`;请求头按 `getIdentityHeaders(model, identity)` → `model.headers` → `optionsHeaders` 合并写入 `httpOptions.headers`。[E: packages/ai/src/api/google-generative-ai.ts:356] [E: packages/ai/src/api/google-generative-ai.ts:360] [E: packages/ai/src/api/google-generative-ai.ts:362] [E: packages/ai/src/api/google-generative-ai.ts:365] [E: packages/ai/src/utils/identity.ts:172]

`generateContentStream` 建流调用经 `retryGoogleRequest` 接入 `retryProviderRequest`:因为 Google SDK 的 `ApiError` 含 `status` 但缺 `headers`,包装器在重抛前补 `headers: undefined`,使 408/409/429/5xx 退避重试生效,并在每个返回 HTTP status 的失败尝试上通过 `onErrorResponse` 调用 `options?.onResponse?.(errorResponse, model)`(附空 headers)。成功的 `generateContentStream` 不回调 `onResponse`,且中途流中断不重试。[E: packages/ai/src/api/google-generative-ai.ts:100] [E: packages/ai/src/api/google-shared.ts:602] [E: packages/ai/src/api/google-shared.ts:611] [E: packages/ai/src/api/google-shared.ts:620] [E: packages/ai/src/utils/provider-retry.ts:130]

## `google-model-id.ts` 与 Compat Flags

`packages/ai/src/api/google-model-id.ts` 提供无依赖的模型 ID 探测函数供 catalog 生成器与运行时回退共用:
- `usesThinkingLevelById`:匹配 Gemini 3 Pro/Flash、Gemini 4+、`gemini-flash-latest`、`gemini-flash-lite-latest` 及 Gemma 4(`gemma-?4`)。[E: packages/ai/src/api/google-model-id.ts:9] [E: packages/ai/src/api/google-model-id.ts:14] [E: packages/ai/src/api/google-model-id.ts:16] [E: packages/ai/src/api/google-model-id.ts:20]
- `isGemini3OrLaterById` 与 `getGeminiMajorVersion`:非锚定匹配 `gemini(?:-live)?-(\d+)`,支持主机前缀模型名。[E: packages/ai/src/api/google-model-id.ts:25] [E: packages/ai/src/api/google-model-id.ts:30] [E: packages/ai/src/api/google-model-id.ts:32]

`packages/ai/catalog/families/google.ts` 的 `applyGoogleFamilyRules` 结合 models.dev thinking levels 与 ID 探测,显式写入 `GoogleCompat` 三项标志:`thinkingConfig`(`"level" | "budget"`)、`requiresToolCallId` 与 `supportsStrictMode`,覆盖无版本号模型(如 `gemini-helium`)。运行时优先读 `model.compat.*`,缺失时才回退 `google-model-id.ts`:`usesGoogleThinkingLevel`、`requiresToolCallId`、`supportsGoogleStrictToolSampling`。[E: packages/ai/catalog/families/google.ts:36] [E: packages/ai/catalog/families/google.ts:40] [E: packages/ai/catalog/families/google.ts:43] [E: packages/ai/src/providers/compat-schema.ts:575] [E: packages/ai/src/api/google-shared.ts:79] [E: packages/ai/src/api/google-shared.ts:211] [E: packages/ai/src/api/google-shared.ts:501]

## 请求构造与转换(`google-shared.ts`)

`google-shared.ts` 服务 `GoogleApiType = "google-generative-ai" | "google-vertex" | "google-interactions"`。[E: packages/ai/src/api/google-shared.ts:34]

`buildParams` 先折叠 system 消息并提取 `initialSystemMessage` 与 `currentTools`,计算 `supportsStrictMode = supportsGoogleStrictToolSampling(model)`,再用 `resolveGoogleFunctionCallingMode` 决定 `functionCallingConfig.mode`(任一 tool 启用 strict 时若 `toolChoice` 非 `none`/`any` 则设为 `VALIDATED`),并显式设置 `automaticContinuation: false`(避免 SDK 内部静默发续传请求)。[E: packages/ai/src/api/google-generative-ai.ts:68] [E: packages/ai/src/api/google-generative-ai.ts:378] [E: packages/ai/src/api/google-generative-ai.ts:388] [E: packages/ai/src/api/google-generative-ai.ts:391] [E: packages/ai/src/api/google-generative-ai.ts:407] [E: packages/ai/src/api/google-shared.ts:519]

`convertTools` 默认写 `parametersJsonSchema`,并调用 `rewriteConstAsEnum` 将字符串与数字 `const` 重写为单值 `enum`(Gemini 会忽略 `parametersJsonSchema` 中的 `const`);仅在 `useParameters = true` 时使用 `sanitizeForOpenApi` 生成 legacy `parameters`。[E: packages/ai/src/api/google-shared.ts:443] [E: packages/ai/src/api/google-shared.ts:474] [E: packages/ai/src/api/google-shared.ts:487]

`convertMessages` 保留同 provider/model 且合法 base64 的 `thoughtSignature`(即使 text/thinking 文本为空,只要带有效 signature 也不丢弃),非同源 thinking 降级为普通 text;连续 `toolResult` 合并进同一个 user `functionResponse` turn,Gemini 3+ 图片内嵌在 `functionResponse.parts`,Gemini < 3 追加独立 user image turn。[E: packages/ai/src/api/google-shared.ts:203] [E: packages/ai/src/api/google-shared.ts:230] [E: packages/ai/src/api/google-shared.ts:277] [E: packages/ai/src/api/google-shared.ts:289] [E: packages/ai/src/api/google-shared.ts:352] [E: packages/ai/src/api/google-shared.ts:360] [E: packages/ai/src/api/google-shared.ts:370]

`streamSimple` 在 `!options?.reasoning` 或 `clampedReasoning === "off"` 时传 `thinking: { enabled: false }`;启用时若 `usesGoogleThinkingLevel(model)` 为真则写 `level`,否则写 `getGoogleBudget` 计算的 `budgetTokens`。当 `model.reasoning && !options.thinking.enabled` 时,`buildParams` 调用 `getDisabledGoogleThinkingConfig(model)`:non-level 模型返回 `{ thinkingBudget: 0 }`,level 模型用 `clampThinkingLevel(model, "off")` 回落级别。[E: packages/ai/src/api/google-generative-ai.ts:323] [E: packages/ai/src/api/google-generative-ai.ts:328] [E: packages/ai/src/api/google-generative-ai.ts:333] [E: packages/ai/src/api/google-generative-ai.ts:418] [E: packages/ai/src/api/google-shared.ts:147]

## Streaming Event、Stop Reason 与 Prompt Block

stream 循环对每个 chunk 先调 `onProviderStreamEvent`,记录 `chunk.promptFeedback?.blockReason`(经 `formatGooglePromptBlockError` 格式化,在流无 finish reason 结束时作为报错信息),按 `isThinkingPart`(`part.thought === true`)拆分 `thinking_*` 与 `text_*`,并用 `retainThoughtSignature` 保留 block 内最近非空 signature。[E: packages/ai/src/api/google-generative-ai.ts:112] [E: packages/ai/src/api/google-generative-ai.ts:114] [E: packages/ai/src/api/google-generative-ai.ts:124] [E: packages/ai/src/api/google-generative-ai.ts:159] [E: packages/ai/src/api/google-generative-ai.ts:288] [E: packages/ai/src/api/google-shared.ts:173] [E: packages/ai/src/api/google-shared.ts:185]

`mapStopReason` 把 `STOP` → `stop`、`MAX_TOKENS` 与 `CONTINUATION` → `length`,其余 listed 枚举 → `error`。仅当 mapped stop reason 为 `"stop"` 且含 `toolCall` 时才改写为 `"toolUse"`,`MAX_TOKENS` 带 tool call 仍保持 `"length"`。[E: packages/ai/src/api/google-generative-ai.ts:234] [E: packages/ai/src/api/google-generative-ai.ts:236] [E: packages/ai/src/api/google-shared.ts:555] [E: packages/ai/src/api/google-shared.ts:556] [E: packages/ai/src/api/google-shared.ts:558] [E: packages/ai/test/google-raw-stop-reason.test.ts:200]

usage 映射:`input = promptTokenCount - cachedContentTokenCount`,`output = candidatesTokenCount + thoughtsTokenCount`,`cacheRead = cachedContentTokenCount`,`reasoning = thoughtsTokenCount`。[E: packages/ai/src/api/google-generative-ai.ts:242] [E: packages/ai/src/api/google-generative-ai.ts:245] [E: packages/ai/src/api/google-generative-ai.ts:248]

## 与 Vertex 和 Interactions 的边界

- **Google Vertex AI**([subsys.ai.google-vertex](google-vertex.md)):共享 `google-shared.ts` 全部转换与 retry helper,差异在 ADC/project/location/API key 双模客户端、`apiVersion: "v1"` 与 `ResourceScope.COLLECTION`。[E: packages/ai/src/api/google-vertex.ts:98] [E: packages/ai/src/api/google-vertex.ts:116] [E: packages/ai/src/api/google-vertex.ts:415]
- **Google Interactions**([subsys.ai.google-interactions](google-interactions.md)):独立的新 wire API(`"google-interactions"`),也纳入 `GoogleApiType` 复用部分 `google-shared.ts` 工具。[E: packages/ai/src/api/google-shared.ts:34]

## 跨包边界

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api === "google-generative-ai"` 分派入口。
- [subsys.ai.google-vertex](google-vertex.md) - Vertex AI 双模鉴权与 endpoint 差异。
- [subsys.ai.google-interactions](google-interactions.md) - Gemini Interactions API sibling 实现。
- [subsys.ai.provider-retry](provider-retry.md) - `retryProviderRequest` 的退避重试与错误响应回调语义。

## Sources

- packages/ai/src/api/google-generative-ai.ts
- packages/ai/src/api/google-shared.ts
- packages/ai/src/api/google-model-id.ts
- packages/ai/src/api/google-vertex.ts
- packages/ai/src/api/google-generative-ai.lazy.ts
- packages/ai/src/providers/google.ts
- packages/ai/src/utils/identity.ts
- packages/ai/src/utils/provider-retry.ts
- packages/ai/src/providers/compat-schema.ts
- packages/ai/catalog/families/google.ts
- packages/ai/src/index.ts
- packages/ai/test/google-raw-stop-reason.test.ts

## 相关

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api` 到 lazy `ProviderStreams` 实现的分派层。
- [subsys.ai.google-vertex](google-vertex.md) - 共享 Gemini serializer 的 Vertex AI 入口。
- [subsys.ai.google-interactions](google-interactions.md) - Google Interactions API wire 实现。
- [subsys.ai.provider-retry](provider-retry.md) - `retryGoogleRequest` 复用的统一重试辅助函数。
