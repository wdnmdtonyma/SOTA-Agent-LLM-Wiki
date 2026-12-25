---
id: subsys.ai.provider-retry
title: Provider 请求重试
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/utils/provider-retry.ts
  - packages/ai/src/utils/retry.ts
  - packages/ai/src/utils/abort-signals.ts
  - packages/ai/src/api/strict-tool-rejections.ts
  - packages/ai/src/api/simple-options.ts
  - packages/ai/src/api/openai-responses.ts
  - packages/ai/src/api/azure-openai-responses.ts
  - packages/ai/src/api/openai-completions.ts
  - packages/ai/src/api/anthropic-messages.ts
  - packages/ai/src/api/openrouter-images.ts
  - packages/ai/src/api/json-request.ts
  - packages/ai/src/api/google-shared.ts
  - packages/ai/src/api/google-generative-ai.ts
  - packages/ai/src/api/google-vertex.ts
  - packages/ai/src/api/google-interactions.ts
  - packages/ai/src/api/llama-cpp-classify.ts
  - packages/ai/src/api/openai-codex-responses.ts
  - packages/ai/src/api/mistral-conversations.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/src/core/sdk.ts
symbols:
  - retryProviderRequest
  - retryAssistantCall
  - isRetryableAssistantError
  - RetryPolicy
  - retryDelayMs
  - DEFAULT_MAX_AGENT_RETRY_DELAY_MS
  - combineAbortSignals
related:
  - spine.provider-stream
  - subsys.ai.event-stream
  - ref.coding-agent.config-keys
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> Pi 有两层重试：provider request 层重建 HTTP/SDK 请求（并在每次 4xx/5xx 失败尝试上回调 `onErrorResponse` 透传 `after_provider_response`），assistant 层在一次完整 assistant message 失败后重启生成。两者的错误输入、预算和延迟上限不同。

## 能回答的问题

- provider request retry 和 assistant-level retry 各自消费什么错误、默认重试几次?
- 为什么 `after_provider_response` 现在在 4xx/5xx 与每次重试尝试上都会触发?
- `noRetryStatuses` 如何让特定 HTTP 状态跳过默认重试策略?
- `RetryPolicy.maxAgentDelayMs` 怎样封顶 agent-level 指数退避?
- `schema_enforcement_failed` 为什么同时出现在 assistant retry 模式与 `strict-tool-rejections.ts`?
- `combineAbortSignals` 在流式 header 超时与调用方 signal 合并中的边界是什么?

## Provider request 层

`retryProviderRequest()` 默认零次重试；调用方显式传入 `maxRetries` 后，它仅重试具有 status/Headers 形状的 provider error。`x-should-retry` 具有最高优先级，否则 408、409、429、5xx 和无 status 网络错误可重试；调用方还可通过 `noRetryStatuses` 强制某些 HTTP 状态立即失败而不重试。[E: packages/ai/src/utils/provider-retry.ts:11][E: packages/ai/src/utils/provider-retry.ts:24][E: packages/ai/src/utils/provider-retry.ts:33][E: packages/ai/src/utils/provider-retry.ts:34][E: packages/ai/src/utils/provider-retry.ts:38][E: packages/ai/src/utils/provider-retry.ts:115][E: packages/ai/src/utils/provider-retry.ts:119][E: packages/ai/src/utils/provider-retry.ts:133]

服务端 `retry-after-ms` / `retry-after` 优先于指数退避；默认拒绝超过 60 秒的服务端延迟（`DEFAULT_MAX_RETRY_DELAY_MS`），指数退避为 0.5s 起、8s 封顶并带 0–25% jitter。`abortableSleep` 在定时器完成时会 `removeEventListener` 清理监听，并监听同一 AbortSignal。[E: packages/ai/src/utils/provider-retry.ts:4][E: packages/ai/src/utils/provider-retry.ts:47][E: packages/ai/src/utils/provider-retry.ts:61][E: packages/ai/src/utils/provider-retry.ts:75][E: packages/ai/src/utils/provider-retry.ts:85][E: packages/ai/src/utils/provider-retry.ts:98][E: packages/ai/src/utils/provider-retry.ts:137]

这一层的 60s cap 是 **provider** `maxRetryDelayMs`，对应 coding-agent `retry.provider.maxRetryDelayMs`，不是 agent-level `retry.maxAgentDelayMs`。[E: packages/ai/src/utils/provider-retry.ts:4][E: packages/ai/src/api/simple-options.ts:76][I]

## `onErrorResponse` 与 `after_provider_response`

SDK 对非 2xx 响应会直接 reject，因此 `ProviderRetryOptions` 新增 `onErrorResponse?: (response: ProviderResponse) => void | Promise<void>`：在 `retryProviderRequest()` 的 `catch` 分支内（abort 判断之后、重试决策之前），只要 `isProviderError(error) && error.status !== undefined`，就把 `error.headers` 经 `headersToRecord` 转为普通对象（缺失时为 `{}`）并 `await options.onErrorResponse?.({ status, headers })`。[E: packages/ai/src/utils/provider-retry.ts:16][E: packages/ai/src/utils/provider-retry.ts:126][E: packages/ai/src/utils/provider-retry.ts:127][E: packages/ai/src/utils/provider-retry.ts:128][E: packages/ai/src/utils/provider-retry.ts:129][E: packages/ai/src/utils/provider-retry.ts:130]

因此无论是最终失败的 4xx/5xx 还是重试前的中间失败尝试，都会把 HTTP status/headers 送到 `options?.onResponse`：
- OpenAI Responses、Azure OpenAI Responses、OpenAI Completions、Anthropic Messages 与 `retryGoogleRequest()`（覆盖 Google Generative AI 与 Google Vertex）均已把 `onErrorResponse` 接到 `(errorResponse) => options?.onResponse?.(errorResponse, model)`。[E: packages/ai/src/api/openai-responses.ts:216][E: packages/ai/src/api/openai-responses.ts:222][E: packages/ai/src/api/azure-openai-responses.ts:86][E: packages/ai/src/api/azure-openai-responses.ts:92][E: packages/ai/src/api/openai-completions.ts:296][E: packages/ai/src/api/openai-completions.ts:302][E: packages/ai/src/api/anthropic-messages.ts:788][E: packages/ai/src/api/anthropic-messages.ts:792][E: packages/ai/src/api/google-shared.ts:602][E: packages/ai/src/api/google-shared.ts:622][E: packages/ai/src/api/google-generative-ai.ts:100][E: packages/ai/src/api/google-vertex.ts:116]
- 直接走 `fetch` 的 `google-interactions.ts`、`postJsonRequest()`（含 `openrouter-images.ts`）与 `llama-cpp-classify.ts` 在每次收到 `Response` 后（检查 `res.ok` 前）直接 `await options.onResponse(...)`，因此同样覆盖 4xx/5xx 与每次重试尝试。[E: packages/ai/src/api/google-interactions.ts:116][E: packages/ai/src/api/google-interactions.ts:149][E: packages/ai/src/api/json-request.ts:58][E: packages/ai/src/api/json-request.ts:79][E: packages/ai/src/api/json-request.ts:91][E: packages/ai/src/api/openrouter-images.ts:31][E: packages/ai/src/api/openrouter-images.ts:33][E: packages/ai/src/api/llama-cpp-classify.ts:246][E: packages/ai/src/api/llama-cpp-classify.ts:262]
- coding-agent `sdk.ts` 的 `handleProviderResponse` 把该回调接到 `handleBillingResponse` 与扩展事件 `after_provider_response`（携带 `status` 与 `headers`）。[E: packages/coding-agent/src/core/sdk.ts:370][E: packages/coding-agent/src/core/sdk.ts:374][E: packages/coding-agent/src/core/sdk.ts:376]

## Assistant message 层

`RetryPolicy` 描述 agent-level 有界重试：`enabled`、`maxRetries`、`baseDelayMs`，以及可选 `maxAgentDelayMs`。[E: packages/ai/src/utils/retry.ts:197][E: packages/ai/src/utils/retry.ts:198][E: packages/ai/src/utils/retry.ts:200][E: packages/ai/src/utils/retry.ts:202][E: packages/ai/src/utils/retry.ts:204] 字段名与 coding-agent `settings.retry` 对齐，由 `getRetrySettings()` 填入。[E: packages/coding-agent/src/core/settings-manager.ts:945][E: packages/coding-agent/src/core/settings-manager.ts:950]

`DEFAULT_MAX_AGENT_RETRY_DELAY_MS = 60_000`。[E: packages/ai/src/utils/retry.ts:207] `retryDelayMs(policy, attempt)` 计算 `baseDelayMs * 2^(attempt-1)`（`attempt-1` 下限 0），再 `Math.min(safeDelay, policy.maxAgentDelayMs ?? DEFAULT_MAX_AGENT_RETRY_DELAY_MS)`。[E: packages/ai/src/utils/retry.ts:209][E: packages/ai/src/utils/retry.ts:210][E: packages/ai/src/utils/retry.ts:212]

`retryAssistantCall()` 接收已经标准化为 `AssistantMessage` 的错误，根据 `RetryPolicy` 做完整生成重试并触发 scheduled/start/finished callbacks；配额、budget、billing 等确定性错误被分类为不可重试。[E: packages/ai/src/utils/retry.ts:272][E: packages/ai/src/utils/retry.ts:278][E: packages/ai/src/utils/retry.ts:306][E: packages/ai/src/utils/retry.ts:320][E: packages/ai/src/utils/retry.ts:333][E: packages/ai/src/utils/retry.ts:336] `RETRYABLE_PROVIDER_ERROR_PATTERN` 除原有 HTTP/连接模式外，已涵盖 `connection.?closed`、裸 socket 错误码（`ECONNRESET`/`ECONNABORTED`/`ECONNREFUSED`/`ETIMEDOUT`/`EPIPE`）、`websocket.?connection.?limit.?reached`、各类中途断流/空响应（含 `provider finish_reason: error`、`provider stopped with: error`、`provider stopped with: malformed_response`、`pending stream has been canceled` 等）、`repeat the request later` 以及 `schema_enforcement_failed`。[E: packages/ai/src/utils/retry.ts:125][E: packages/ai/src/utils/retry.ts:132][E: packages/ai/src/utils/retry.ts:143][E: packages/ai/src/utils/retry.ts:146][E: packages/ai/src/utils/retry.ts:149][E: packages/ai/src/utils/retry.ts:152][E: packages/ai/src/utils/retry.ts:167]

`schema_enforcement_failed` 与 `packages/ai/src/api/strict-tool-rejections.ts` 配合：当 Claude 对严格工具 schema 拒绝或无法生成合规输出时，adapter 标记该会话（经 `markStrictToolsRejected` / `haveStrictToolsBeenRejected`，并在 `cleanupSessionResources` 时清理），后续重试与同会话请求会直接把 `strict: "prefer"` 工具降级为 non-strict；`strictToolRejectionReason()` 负责识别 `strict_tool_limits_exceeded` 与 `strict_tool_schema_unsupported`。[E: packages/ai/src/api/strict-tool-rejections.ts:4][E: packages/ai/src/api/strict-tool-rejections.ts:28][E: packages/ai/src/api/strict-tool-rejections.ts:52][E: packages/ai/src/api/strict-tool-rejections.ts:62][E: packages/ai/src/api/strict-tool-rejections.ts:66]

`SimpleStreamOptions` 的 `maxRetries` 与 `maxRetryDelayMs` 会被转入底层 `StreamOptions`，供 **provider request** 层使用，不是 `RetryPolicy.maxAgentDelayMs`。[E: packages/ai/src/api/simple-options.ts:75][E: packages/ai/src/api/simple-options.ts:76]

## Signal 合并 helper (`abort-signals.ts`)

`combineAbortSignals(signals)` 把多个可选 `AbortSignal` 合并成一个 `CombinedAbortSignal`（返回 `{ signal?, cleanup }`）：0 个或 1 个有效信号时直接透传且 `cleanup` 为空操作；多个信号时创建 `AbortController` 监听 `abort` 并传播 `signal.reason`，由调用方在请求结束后调 `cleanup()` 移除监听避免泄漏。[E: packages/ai/src/utils/abort-signals.ts:6][E: packages/ai/src/utils/abort-signals.ts:7][E: packages/ai/src/utils/abort-signals.ts:8][E: packages/ai/src/utils/abort-signals.ts:11][E: packages/ai/src/utils/abort-signals.ts:15][E: packages/ai/src/utils/abort-signals.ts:34] 该 helper 当前由 `openai-codex-responses.ts` 与 `mistral-conversations.ts` 用于合并调用方 `signal` 与 header 超时信号。[E: packages/ai/src/api/openai-codex-responses.ts:22][E: packages/ai/src/api/mistral-conversations.ts:16]

## 边界与 gotcha

- `openrouter-images.ts` 不再直接调 `retryProviderRequest()`, 而是走 `postJsonRequest()` 并默认 `maxRetries: options?.maxRetries ?? 0`（生图按张计费，避免默认自动重试）；而 `postJsonRequest()` 本身默认 `maxRetries: options.maxRetries ?? 2`。[E: packages/ai/src/api/openrouter-images.ts:31][E: packages/ai/src/api/openrouter-images.ts:33][E: packages/ai/src/api/json-request.ts:88]
- Google SDK error 有 `status` 但通常没有 `headers`；`retryGoogleRequest()` 只在确有 `status` 且缺少 `headers` 时补 `headers: undefined`，因此这些失败尝试到达 `onResponse` 时 `headers` 为 `{}`。[E: packages/ai/src/api/google-shared.ts:602][E: packages/ai/src/api/google-shared.ts:613][E: packages/ai/src/api/google-shared.ts:622][E: packages/ai/src/utils/provider-retry.ts:128]
- assistant retry 消费 error message 文本而非 HTTP response；provider request retry 消费 status/headers error，不能把一层的分类表当作另一层的契约。[E: packages/ai/src/utils/provider-retry.ts:24][E: packages/ai/src/utils/provider-retry.ts:33][E: packages/ai/src/utils/provider-retry.ts:132][E: packages/ai/src/utils/retry.ts:333][E: packages/ai/src/utils/retry.ts:335][E: packages/ai/src/utils/retry.ts:337]
- assistant `onRetryFinished` 只会在至少安排过一次 retry 后触发；scheduled callback 在 sleep 前，attempt-start 在 sleep 后。backoff 期间 abort 会先发 finished(false)，再把原 error message 归一成 `stopReason: "aborted"` 且清掉 `errorMessage`。[E: packages/ai/src/utils/retry.ts:287][E: packages/ai/src/utils/retry.ts:293][E: packages/ai/src/utils/retry.ts:299][E: packages/ai/src/utils/retry.ts:306][E: packages/ai/src/utils/retry.ts:313][E: packages/ai/src/utils/retry.ts:316]

## Sources

- packages/ai/src/utils/provider-retry.ts
- packages/ai/src/utils/retry.ts
- packages/ai/src/utils/abort-signals.ts
- packages/ai/src/api/strict-tool-rejections.ts
- packages/ai/src/api/simple-options.ts
- packages/ai/src/api/openai-responses.ts
- packages/ai/src/api/azure-openai-responses.ts
- packages/ai/src/api/openai-completions.ts
- packages/ai/src/api/anthropic-messages.ts
- packages/ai/src/api/openrouter-images.ts
- packages/ai/src/api/json-request.ts
- packages/ai/src/api/google-shared.ts
- packages/ai/src/api/google-generative-ai.ts
- packages/ai/src/api/google-vertex.ts
- packages/ai/src/api/google-interactions.ts
- packages/ai/src/api/llama-cpp-classify.ts
- packages/ai/src/api/openai-codex-responses.ts
- packages/ai/src/api/mistral-conversations.ts
- packages/coding-agent/src/core/settings-manager.ts
- packages/coding-agent/src/core/sdk.ts

## 相关

- [spine.provider-stream](../../spine/provider-stream.md): retry 位于统一 API 与 provider wire request 之间的位置。
- [subsys.ai.event-stream](event-stream.md): assistant message 错误如何成为高层 retry 输入。
- [ref.coding-agent.config-keys](../../reference/config-keys.md): coding-agent 暴露的 retry 配置项。
