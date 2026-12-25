---
id: subsys.ai.anthropic-messages
title: Anthropic Messages 协议
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/anthropic-messages.ts
  - packages/ai/src/api/openai-prompt-cache.ts
  - packages/ai/src/api/strict-tool-rejections.ts
  - packages/ai/src/utils/transcript.ts
  - packages/ai/src/utils/identity.ts
  - packages/ai/src/utils/provider-retry.ts
  - packages/ai/src/utils/sse.ts
  - packages/ai/src/utils/streaming-json.ts
  - packages/ai/src/types.ts
  - packages/ai/src/providers/compat-schema.ts
  - packages/ai/src/providers/fireworks.ts
  - packages/ai/catalog/providers/anthropic.ts
  - packages/ai/catalog/families/anthropic.ts
  - packages/ai/catalog/providers/fireworks.ts
  - packages/ai/catalog/providers/github-copilot.ts
  - packages/ai/catalog/providers/opencode.ts
  - packages/ai/test/transcript-tool-changes.test.ts
symbols:
  - stream
  - streamSimple
  - anthropicMessagesStreams
  - AnthropicOptions
  - AnthropicMessagesSettings
  - AnthropicEffort
  - AnthropicThinkingDisplay
related:
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.prompt-caching
  - subsys.ai.provider-retry
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.anthropic-messages` 描述 `pi-ai` 的 Anthropic Messages wire adapter:它把统一 `TranscriptContext` / `Message` / `Tool` 输入构造成 Anthropic Beta Messages (`client.beta.messages.create(..., stream: true)`) 请求,可选启用 stateful message threads 与 inline tool changes,再把 SSE 事件归一为 `AssistantMessageEventStream`。

## 能回答的问题

- `stream` 入口如何创建 `PiAnthropic` SDK client、构造 request params、处理重试与 `after_provider_response` (`onResponse`)?
- `AnthropicOptions` 与 `anthropicMessagesStreams()` 支持哪些 thinking、effort、display、tool choice、client 注入与 Claude Code 工具名改写选项?
- Anthropic message threads(`message-threads-2026-08-12`)如何做增量 `continue` 与全量 fallback?
- inline tool changes(`inline-tools-2026-09-15`)、`DEFERRED_TOOL_PLACEHOLDER` 与 Fireworks / GitHub Copilot / OpenCode 各自的行为边界是什么?
- `supportsMidConvoEffort` 与 `thinking.block_binding` 如何避免切换 thinking level 或改写前缀时的 400?
- Claude 5.6+ 严格工具拒收(`strict-tool-rejections.ts`、`schema_enforcement_failed`)如何触发 session 级降级?
- Anthropic SSE 事件、usage、fallback `responseModel` 与 stop reason 如何归一化?

## 职责边界

`stream` 是本 wire adapter 的权威入口:签名接收 `TranscriptContext`,同步返回 `AssistantMessageEventStream`。内部先 `resolveTranscript(context, compat.supportsMidConvoSystemMessages)`,再按 `getCurrentTools(normalizedContext.messages)` 获取当前工具集。[E: packages/ai/src/api/anthropic-messages.ts:710] [E: packages/ai/src/api/anthropic-messages.ts:715] [E: packages/ai/src/api/anthropic-messages.ts:717] [E: packages/ai/src/api/anthropic-messages.ts:718] [E: packages/ai/src/types.ts:839]

`AnthropicOptions` 扩展 `StreamOptions`,暴露 `thinkingEnabled`、`thinkingBudgetTokens`、`effort`、`thinkingDisplay`、`interleavedThinking`、`toolChoice`、预构造 `client` 注入点与 `claudeCodeToolNames`(默认 `true`,仅对 OAuth token 生效)。`anthropicMessagesStreams(settings)` 返回绑定默认 `claudeCodeToolNames` 的 `ProviderStreams`,单次请求 options 优先。[E: packages/ai/src/api/anthropic-messages.ts:474] [E: packages/ai/src/api/anthropic-messages.ts:482] [E: packages/ai/src/api/anthropic-messages.ts:488] [E: packages/ai/src/api/anthropic-messages.ts:501] [E: packages/ai/src/api/anthropic-messages.ts:514] [E: packages/ai/src/api/anthropic-messages.ts:521] [E: packages/ai/src/api/anthropic-messages.ts:527] [E: packages/ai/src/api/anthropic-messages.ts:533] [E: packages/ai/src/api/anthropic-messages.ts:539] [E: packages/ai/src/api/anthropic-messages.ts:1127] [E: packages/ai/src/api/anthropic-messages.ts:1146]

`streamSimple` 委托 `streamSimpleWith`:无 `reasoning` 时显式传 `thinkingEnabled: false`;`model.compat?.forceAdaptiveThinking === true` 时经 `mapThinkingLevelToEffort` 把 `reasoning` 映射成 `effort`;非 adaptive 模型通过 `adjustMaxTokensForThinking` 与 `clampMaxTokensToContext` 计算 `maxTokens` 与 `thinkingBudgetTokens`。[E: packages/ai/src/api/anthropic-messages.ts:1127] [E: packages/ai/src/api/anthropic-messages.ts:1141] [E: packages/ai/src/api/anthropic-messages.ts:1154] [E: packages/ai/src/api/anthropic-messages.ts:1171] [E: packages/ai/src/api/anthropic-messages.ts:1174] [E: packages/ai/src/api/anthropic-messages.ts:1182] [E: packages/ai/src/api/anthropic-messages.ts:1192] [E: packages/ai/src/api/anthropic-messages.ts:1199] [E: packages/ai/src/api/anthropic-messages.ts:1203]

## 客户端认证、Headers 与重试

`PiAnthropic` 继承 `Anthropic` 并覆写 `_shouldResolveDefaultCredentials()` 返回 `false`,防止 SDK 在 `apiKey: null, authToken: null` 的 header-owned 路径背后自行读取 `ANTHROPIC_PROFILE` 或 federation env。仅当 `model.provider === "anthropic"` 且无 key/auth header 时,`getAnthropicFederation` 才构造 `oidc_federation` 配置,并复用 `federationClient` 单例经 `withOptions()` 共享 token cache。[E: packages/ai/src/api/anthropic-messages.ts:583] [E: packages/ai/src/api/anthropic-messages.ts:583] [E: packages/ai/src/api/anthropic-messages.ts:597] [E: packages/ai/src/api/anthropic-messages.ts:600] [E: packages/ai/src/api/anthropic-messages.ts:625] [E: packages/ai/src/api/anthropic-messages.ts:629] [E: packages/ai/src/api/anthropic-messages.ts:636]

`createClient` 分三条路径:GitHub Copilot 走 Bearer `authToken` + `getIdentityHeaders` + `buildCopilotDynamicHeaders`;Anthropic OAuth(`sk-ant-oat`)走 Bearer `authToken` + `user-agent: claude-cli/${claudeCodeVersion}` 与 `x-app: cli`(不使用 `getIdentityHeaders`);普通 API key / header-owned / federation 路径走 `getIdentityHeaders`,并在存在 `sessionId` 且 `compat.sendSessionAffinityHeaders` 为真时写入 `x-session-id`(OpenRouter)或 `x-session-affinity`。[E: packages/ai/src/api/anthropic-messages.ts:1210] [E: packages/ai/src/api/anthropic-messages.ts:1222] [E: packages/ai/src/api/anthropic-messages.ts:1245] [E: packages/ai/src/api/anthropic-messages.ts:1252] [E: packages/ai/src/api/anthropic-messages.ts:1272] [E: packages/ai/src/api/anthropic-messages.ts:1276] [E: packages/ai/src/api/anthropic-messages.ts:1281] [E: packages/ai/src/utils/identity.ts:172]

`getAnthropicCompat` 默认 `supportsEagerToolInputStreaming: true`、`supportsLongCacheRetention: true`、`supportsCacheControlOnTools: true`、`supportsTemperature: true`、`allowEmptySignature: false`、`supportsStrictTools: false`、`supportsMidConvoSystemMessages: false`、`supportsMidConvoToolChanges: false`;`sendSessionAffinityHeaders` 默认仅对 OpenRouter 为 `true`;`supportsMessageThreads` 默认仅对 `baseUrl` 含 `api.anthropic.com` 为 `true`。[E: packages/ai/src/api/anthropic-messages.ts:235] [E: packages/ai/src/api/anthropic-messages.ts:235] [E: packages/ai/src/api/anthropic-messages.ts:237] [E: packages/ai/src/api/anthropic-messages.ts:241] [E: packages/ai/src/api/anthropic-messages.ts:243] [E: packages/ai/src/api/anthropic-messages.ts:246] [E: packages/ai/src/api/anthropic-messages.ts:251] [E: packages/ai/src/providers/compat-schema.ts:446]

HTTP 请求固定传 SDK `maxRetries: 0`,由 `retryProviderRequest` 接管可中断退避重试。`retryProviderRequest` 的 `onErrorResponse` 在每次返回 HTTP 状态码的 4xx/5xx 失败尝试上(重试判定之前)都会调用 `options?.onResponse?.(errorResponse, model)`;成功响应在消费 SSE 前也调用 `options?.onResponse`。因此宿主扩展的 `after_provider_response` 在 4xx/5xx 与每次重试均会触发。[E: packages/ai/src/api/anthropic-messages.ts:782] [E: packages/ai/src/api/anthropic-messages.ts:787] [E: packages/ai/src/api/anthropic-messages.ts:787] [E: packages/ai/src/api/anthropic-messages.ts:791] [E: packages/ai/src/api/anthropic-messages.ts:843] [E: packages/ai/src/utils/provider-retry.ts:129] [E: packages/ai/src/utils/provider-retry.ts:130]

## Anthropic Message Threads

`MESSAGE_THREADS_BETA = "message-threads-2026-08-12"`。当 `compat.supportsMessageThreads` 为真且 `cacheSessionId` 非空(`cacheRetention !== "none"`)时启用 `threadSessionId`;若本次未设 `options.disableContinuation`,则 `prepareThreadRequest` 按 session 查 `threadState`(上限 `MAX_THREAD_STATE_ENTRIES = 10_000`,并注册 `registerSessionResourceCleanup`)。[E: packages/ai/src/api/anthropic-messages.ts:214] [E: packages/ai/src/api/anthropic-messages.ts:276] [E: packages/ai/src/api/anthropic-messages.ts:276] [E: packages/ai/src/api/anthropic-messages.ts:306] [E: packages/ai/src/api/anthropic-messages.ts:749] [E: packages/ai/src/api/anthropic-messages.ts:813]

`hashThreadPrefix` 对 endpoint、固定请求字段(`model`/`system`/`tools`/`thinking`/`output_config`/`tool_choice`/`betas`/`fallbacks`)以及规范化消息(忽略移动的 `cache_control`,并把 string content 归一为单 text block 数组)做 `shortHash`。前缀匹配且有新消息时发出 `thread: { type: "continue", previous_message_id: state.replyId }` 并省略 `system` / `tools`;否则发 `thread: { type: "create" }` 全量请求。[E: packages/ai/src/api/anthropic-messages.ts:323] [E: packages/ai/src/api/anthropic-messages.ts:339] [E: packages/ai/src/api/anthropic-messages.ts:348] [E: packages/ai/src/api/anthropic-messages.ts:355] [E: packages/ai/src/api/anthropic-messages.ts:365] [E: packages/ai/src/api/anthropic-messages.ts:376] [E: packages/ai/src/api/anthropic-messages.ts:384]

`sendThreadRequest` 捕获 Anthropic 线程拒绝:错误码在 `NEW_THREAD_ERRORS`(`thread_not_found`、`thread_already_continued`、`thread_continue_in_flight`、`thread_fingerprint_mismatch`)中时,追加 `anthropic_thread_fallback` diagnostic 并以 `thread: { type: "create" }` 重发一次全量请求;若为 `thread_unsupported_request` 或 HTTP 400 消息含 `"thread"`(无错误码),追加诊断、去掉 `thread` 字段全量重发并把该 session 标记为 `"off"`。[E: packages/ai/src/api/anthropic-messages.ts:277] [E: packages/ai/src/api/anthropic-messages.ts:403] [E: packages/ai/src/api/anthropic-messages.ts:413] [E: packages/ai/src/api/anthropic-messages.ts:419] [E: packages/ai/src/api/anthropic-messages.ts:424] [E: packages/ai/src/api/anthropic-messages.ts:430] [E: packages/ai/src/api/anthropic-messages.ts:437]

流成功后,`recordThreadReply` 仅在 `output.responseId !== undefined && output.responseModel === undefined` 时记录下一轮可继续位置;服务端发生 fallback 模型代答时不写入,因为服务端不保存 fallback 回复。即使 session 处于 `"off"`,只要 `threadSessionId !== undefined` 仍会继续发送 `MESSAGE_THREADS_BETA`,使后续无 `thread` 的重发保持同一 beta 组合。[E: packages/ai/src/api/anthropic-messages.ts:447] [E: packages/ai/src/api/anthropic-messages.ts:454] [E: packages/ai/src/api/anthropic-messages.ts:749] [E: packages/ai/src/api/anthropic-messages.ts:1355]

## Inline Tool Changes 与 Beta Features

本 adapter 使用 `INLINE_TOOLS_BETA = "inline-tools-2026-09-15"` 与内联 `tool_definition`。当 `compat.supportsMidConvoSystemMessages && compat.supportsMidConvoToolChanges && initialTools.length > 0` 时开启 `nativeToolChanges`:请求顶层 `params.tools` 永远固定为 initial active tools(cache breakpoint 挂在最后一个 initial tool)加占位工具 `DEFERRED_TOOL_PLACEHOLDER`(`__pi_deferred_placeholder__`,`defer_loading: true`),后续工具新增与同名重定义均以 `tool_addition: { tool: { type: "tool_definition", definition } }` 写入 later system message,移除以 `tool_removal: { tool: { type: "tool_reference", name } }` 表达。[E: packages/ai/src/api/anthropic-messages.ts:214] [E: packages/ai/src/api/anthropic-messages.ts:224] [E: packages/ai/src/api/anthropic-messages.ts:1395] [E: packages/ai/src/api/anthropic-messages.ts:1466] [E: packages/ai/src/api/anthropic-messages.ts:1592] [E: packages/ai/src/api/anthropic-messages.ts:1599] [E: packages/ai/test/transcript-tool-changes.test.ts:164] [E: packages/ai/test/transcript-tool-changes.test.ts:176]

未开启 `nativeToolChanges` 时,`params.tools` 直接取 `getCurrentTools(context.messages)`。`hasToolRedefinitions` 在 `packages/ai/src/utils/transcript.ts` 已标记 `@deprecated`,不再阻断 native tool changes。[E: packages/ai/src/api/anthropic-messages.ts:1468] [E: packages/ai/src/utils/transcript.ts:186]

`getBetaFeatures` 若检测到 `model.headers` 或 `options.headers` 显式设置了 `anthropic-beta`,直接以其逗号列表为准(`null` 则清空);否则按需拼装 `claude-code-20250219`/`oauth-2025-04-20`、`fine-grained-tool-streaming-2025-05-14`、`interleaved-thinking-2025-05-14`、`server-side-fallback-2026-07-01`、`mid-conversation-output-config-2026-07-01` + `thinking-binding-controls-2026-08-01`、`inline-tools-2026-09-15` 与 `message-threads-2026-08-12`。[E: packages/ai/src/api/anthropic-messages.ts:209] [E: packages/ai/src/api/anthropic-messages.ts:211] [E: packages/ai/src/api/anthropic-messages.ts:1326] [E: packages/ai/src/api/anthropic-messages.ts:1340] [E: packages/ai/src/api/anthropic-messages.ts:1352] [E: packages/ai/src/api/anthropic-messages.ts:1354] [E: packages/ai/src/api/anthropic-messages.ts:1355]

## Adaptive Thinking、Mid-Convo Effort 与 Claude 5.x Catalog

`buildParams` 在 `model.compat?.supportsMidConvoEffort === true && !thinkingDisabled` 时启用 `effortMessages`:发送 `thinking: { type: "adaptive", display, block_binding: { prefix_mismatch_behavior: "drop_block" } }`,并把顶层 `output_config` 固定为 `{ effort: "low" }`(防止超过组织 effort 上限且保持 cached prefix 稳定),真正的每轮 effort 通过 `insertThinkingLevelMessages` 插入 `{ role: "system", content: [], output_config: { effort } }` 消息表达,并把当轮 `activeEffort` 记到 `output.providerThinkingLevel`。[E: packages/ai/src/api/anthropic-messages.ts:1400] [E: packages/ai/src/api/anthropic-messages.ts:1482] [E: packages/ai/src/api/anthropic-messages.ts:1484] [E: packages/ai/src/api/anthropic-messages.ts:1489] [E: packages/ai/src/api/anthropic-messages.ts:1510] [E: packages/ai/src/api/anthropic-messages.ts:1768]

若 `thinkingDisabled`(`model.reasoning && options?.thinkingEnabled === false && model.thinkingLevelMap?.off !== null`),发送 `thinking: { type: "disabled" }` 且不发 effort 或 `block_binding`。若非 `effortMessages` 且启用 thinking,`forceAdaptiveThinking` 模型发 `type: "adaptive"` + 可选 `output_config.effort`,旧模型发 `type: "enabled"` + `budget_tokens`。[E: packages/ai/src/api/anthropic-messages.ts:1397] [E: packages/ai/src/api/anthropic-messages.ts:1474] [E: packages/ai/src/api/anthropic-messages.ts:1477] [E: packages/ai/src/api/anthropic-messages.ts:1496] [E: packages/ai/src/api/anthropic-messages.ts:1503]

catalog 规则分布在 `packages/ai/catalog/families/anthropic.ts` 与各 provider 定义中:
- **Anthropic 官方**: `MODELS_55` 含 `claude-opus-5-5`、`claude-sonnet-5-5`、`claude-haiku-5-5`、`claude-opus-5-6`、`claude-sonnet-5-6`,并手补 `CLAUDE_FABLE_5_2`(`claude-fable-5-2`)与 `CLAUDE_SONNET_5_6`(`claude-sonnet-5-6`,二者 `thinkingLevelMap.off: null`)。`supportsClaudeMidConvoEffort` 与 `supportsClaudeMidConvoChanges` 覆盖 Opus 5/5.5/5.6(changes 含 4.8)、Sonnet 5.5/5.6、Haiku 5.5 及 Fable/Mythos 5.1/5.2;同时打开 `supportsStrictTools: true` 并写 `promptCache = { short: 300, long: 3600 }`。`ALLOWED_FALLBACK_MODELS` 覆盖 `claude-fable-5`、`claude-fable-5-2` 与 `claude-opus-5`。[E: packages/ai/catalog/providers/anthropic.ts:11] [E: packages/ai/catalog/providers/anthropic.ts:18] [E: packages/ai/catalog/providers/anthropic.ts:28] [E: packages/ai/catalog/providers/anthropic.ts:45] [E: packages/ai/catalog/providers/anthropic.ts:78] [E: packages/ai/catalog/providers/anthropic.ts:80] [E: packages/ai/catalog/providers/anthropic.ts:82] [E: packages/ai/catalog/providers/anthropic.ts:87] [E: packages/ai/catalog/families/anthropic.ts:14] [E: packages/ai/catalog/families/anthropic.ts:25] [E: packages/ai/catalog/families/anthropic.ts:138]
- **GitHub Copilot**: 转发 `supportsMidConvoEffort`、`supportsMidConvoSystemMessages`、`supportsMidConvoToolChanges`、`supportsStrictTools`,并注解 `promptCache = { short: 300, long: 3600 }`。[E: packages/ai/catalog/providers/github-copilot.ts:144] [E: packages/ai/catalog/providers/github-copilot.ts:157] [E: packages/ai/catalog/providers/github-copilot.ts:159] [E: packages/ai/catalog/providers/github-copilot.ts:163]
- **OpenCode Zen / Go**: Zen 只转发 `supportsMidConvoSystemMessages`,不发 `tool_addition`/`tool_removal`;Zen 与 Go 均启用 `supportsMidConvoEffort` 与 `block_binding`。[E: packages/ai/catalog/providers/opencode.ts:137] [E: packages/ai/catalog/providers/opencode.ts:138] [E: packages/ai/catalog/providers/opencode.ts:142]
- **Fireworks**: 非 GLM / 非 Kimi K3 的 Fireworks 模型仍走 `anthropic-messages`(`baseUrl: "https://api.fireworks.ai/inference"`),打开 `allowEmptySignature` 与 `sendSessionAffinityHeaders`,关闭 `supportsEagerToolInputStreaming`、`supportsCacheControlOnTools` 与 `supportsLongCacheRetention`;不设 `supportsMidConvoToolChanges`。[E: packages/ai/src/providers/fireworks.ts:7] [E: packages/ai/src/providers/fireworks.ts:15] [E: packages/ai/catalog/providers/fireworks.ts:10] [E: packages/ai/catalog/providers/fireworks.ts:42] [E: packages/ai/catalog/providers/fireworks.ts:44]

注:`kimi-coding` provider 已迁移至 `openai-completions`(`https://api.kimi.com/coding/v1`),不再走本 adapter。[E: packages/ai/src/providers/kimi-coding.ts:7] [E: packages/ai/src/providers/kimi-coding.ts:11]

## Strict Tools 降级与 `schema_enforcement_failed`

`packages/ai/src/api/strict-tool-rejections.ts` 由 Anthropic 与 Bedrock 共享。`strictToolRejectionReason` 识别超出 strict 工具数量/union 参数限制(`strict_tool_limits_exceeded`)以及 Claude 5.6+ 拒绝非 JSON Schema 关键字(`strict_tool_schema_unsupported`,如 `nullable`、`x-order`)。[E: packages/ai/src/api/strict-tool-rejections.ts:4] [E: packages/ai/src/api/strict-tool-rejections.ts:16] [E: packages/ai/src/api/strict-tool-rejections.ts:25] [E: packages/ai/src/api/strict-tool-rejections.ts:28]

请求被 HTTP 400 `invalid_request_error` 拒绝且存在 `strict: "prefer"` 工具时,`stream` 内的循环调用 `markStrictToolsRejected(options?.sessionId)`、追加 `anthropic_strict_tools_fallback` diagnostic,并立刻重发非 strict 版本;若流已开始但返回 `stop_reason: "schema_enforcement_failed"`,同样标记 session 并追加诊断后以可重试 error 终止。[E: packages/ai/src/api/anthropic-messages.ts:708] [E: packages/ai/src/api/anthropic-messages.ts:822] [E: packages/ai/src/api/anthropic-messages.ts:832] [E: packages/ai/src/api/anthropic-messages.ts:834] [E: packages/ai/src/api/anthropic-messages.ts:1058] [E: packages/ai/src/api/anthropic-messages.ts:1061] [E: packages/ai/src/api/anthropic-messages.ts:1901]

## Message 与 Tool 转换

`buildParams` 调用 `transformMessages(context.messages, model, normalizeToolCallId)` 后去掉 leading system message 再交给 `convertMessages`。`normalizeToolCallId` 将非 `[A-Za-z0-9_-]` 字符替换为 `_` 并截断到 64 字符。[E: packages/ai/src/api/anthropic-messages.ts:1369] [E: packages/ai/src/api/anthropic-messages.ts:1370] [E: packages/ai/src/api/anthropic-messages.ts:1519] [E: packages/ai/src/api/anthropic-messages.ts:1520]

later system messages 在 `nativeToolChanges` 下生成 `tool_removal` 与 `tool_addition`,并暂存在 `pendingSystemMessages` 直到下一条非空 assistant 消息前(或末尾)再 flush,防止插在 `tool_use` 与 `tool_result` 之间。[E: packages/ai/src/api/anthropic-messages.ts:1559] [E: packages/ai/src/api/anthropic-messages.ts:1577] [E: packages/ai/src/api/anthropic-messages.ts:1591] [E: packages/ai/src/api/anthropic-messages.ts:1599] [E: packages/ai/src/api/anthropic-messages.ts:1718]

连续 `toolResult` 合并进单个 user message 的多个 `tool_result` blocks。因 Anthropic 拒绝包含非文本内容的错误 `tool_result`,`splitErrorToolResultImages` 会把错误工具结果中的图片拆出,紧随所有 `tool_result` block 之后追加为 caption + base64 `image` blocks。[E: packages/ai/src/api/anthropic-messages.ts:1693] [E: packages/ai/src/api/anthropic-messages.ts:1704] [E: packages/ai/src/api/anthropic-messages.ts:1713] [E: packages/ai/src/api/anthropic-messages.ts:1712]

`convertTools` 过滤 Anthropic strict 模式不支持的 schema 关键字/格式,支持 `eager_input_streaming: true` 与 `strict: true`,并仅在 `cacheControl` 传入时给该次列表最后一个 tool 挂 `cache_control`。[E: packages/ai/src/api/anthropic-messages.ts:1793] [E: packages/ai/src/api/anthropic-messages.ts:1815] [E: packages/ai/src/api/anthropic-messages.ts:1862] [E: packages/ai/src/api/anthropic-messages.ts:1863] [E: packages/ai/src/api/anthropic-messages.ts:1866]

## Streaming Event 转换

`iterateSseMessages` 复用 `packages/ai/src/utils/sse.ts` 的 `SseDecoder` 解码 SSE 字节流;`iterateAnthropicEvents` 仅放行 `ANTHROPIC_MESSAGE_EVENTS`,遇 `error` 事件直接 throw,并在见过 `message_start` 却缺失 `message_stop` 时抛错。[E: packages/ai/src/api/anthropic-messages.ts:638] [E: packages/ai/src/api/anthropic-messages.ts:643] [E: packages/ai/src/api/anthropic-messages.ts:664] [E: packages/ai/src/api/anthropic-messages.ts:675] [E: packages/ai/src/api/anthropic-messages.ts:699] [E: packages/ai/src/utils/sse.ts:13]

每个 open content block 的流状态(`contentIndex` 与 `ToolCallArgumentsStream`)存放在局部 `openBlocks` Map 中,不挂在 `output.content` 对象上,避免 scratch 状态泄漏到 partial message。[E: packages/ai/src/api/anthropic-messages.ts:848] [E: packages/ai/src/api/anthropic-messages.ts:914] [E: packages/ai/src/api/anthropic-messages.ts:942] [E: packages/ai/src/api/anthropic-messages.ts:968]

`message_start` 记录 `responseId`、`input_transformations`、与请求不同的 `responseModel`(并按 `allowedFallbackModels` 查本地 fallback 价格覆盖 `usageModel`),以及 `input`/`output`/`cacheRead`/`cacheWrite`/`cacheWrite1h`。[E: packages/ai/src/api/anthropic-messages.ts:855] [E: packages/ai/src/api/anthropic-messages.ts:858] [E: packages/ai/src/api/anthropic-messages.ts:859] [E: packages/ai/src/api/anthropic-messages.ts:861] [E: packages/ai/src/api/anthropic-messages.ts:870] [E: packages/ai/src/api/anthropic-messages.ts:875] [E: packages/ai/src/api/anthropic-messages.ts:875]

`message_delta` 合并非空 usage 字段(含 Vercel AI Gateway 放进 delta 的 `cache_creation.ephemeral_1h_input_tokens` 与 `output_tokens_details.thinking_tokens` → `output.usage.reasoning`),并在 OpenRouter 模型上调用 `applyOpenRouterReportedCost` 写入服务端实付总价。若返回非空 `input_transformations`,流结束时追加 `anthropic_input_transformations` diagnostic。[E: packages/ai/src/api/anthropic-messages.ts:996] [E: packages/ai/src/api/anthropic-messages.ts:1007] [E: packages/ai/src/api/anthropic-messages.ts:1012] [E: packages/ai/src/api/anthropic-messages.ts:1022] [E: packages/ai/src/api/anthropic-messages.ts:1030] [E: packages/ai/src/api/anthropic-messages.ts:1071]

`mapStopReason` 把 `end_turn`/`pause_turn`/`stop_sequence` 映射为 `stop`,`max_tokens` 为 `length`,`tool_use` 为 `toolUse`,`refusal`/`sensitive`/`schema_enforcement_failed` 为 `error`,未知值抛错。[E: packages/ai/src/api/anthropic-messages.ts:1871] [E: packages/ai/src/api/anthropic-messages.ts:1876] [E: packages/ai/src/api/anthropic-messages.ts:1881] [E: packages/ai/src/api/anthropic-messages.ts:1881] [E: packages/ai/src/api/anthropic-messages.ts:1882] [E: packages/ai/src/api/anthropic-messages.ts:1901] [E: packages/ai/src/api/anthropic-messages.ts:1910]

## Prompt Caching 交互

`resolveCacheRetention` 优先读 `options.cacheRetention`,其次 `PI_CACHE_RETENTION=long`,默认 `"short"`;`getCacheControl` 在 `"none"` 时省略 `cache_control`,在 `"long"` 且 `compat.supportsLongCacheRetention` 为真时写 `{ type: "ephemeral", ttl: "1h" }`,其余启用场景写 `{ type: "ephemeral" }`。`cache_control` 挂在 system text、最后一个 user/system 消息(含 `tool_addition`/`tool_removal`)与最后一个 initial tool 上。[E: packages/ai/src/api/anthropic-messages.ts:84] [E: packages/ai/src/api/anthropic-messages.ts:94] [E: packages/ai/src/api/anthropic-messages.ts:103] [E: packages/ai/src/api/anthropic-messages.ts:1417] [E: packages/ai/src/api/anthropic-messages.ts:1726] [E: packages/ai/src/api/anthropic-messages.ts:1734] [E: packages/ai/src/api/anthropic-messages.ts:1866]

`openai-prompt-cache.ts` 只负责 OpenAI `prompt_cache_key` 64 字符截断,不参与 Anthropic 请求构造。[E: packages/ai/src/api/openai-prompt-cache.ts:1] [E: packages/ai/src/api/openai-prompt-cache.ts:3]

## 跨包边界

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api === "anthropic-messages"` 经懒加载分派进入本模块。
- [subsys.ai.prompt-caching](prompt-caching.md) - 跨 API 缓存策略、`promptCache` TTL、Copilot 切档保缓存与 idle cache warming。
- [subsys.ai.provider-retry](provider-retry.md) - `retryProviderRequest` 的退避重试与 `onErrorResponse` 语义。

## Sources

- packages/ai/src/api/anthropic-messages.ts
- packages/ai/src/api/openai-prompt-cache.ts
- packages/ai/src/api/strict-tool-rejections.ts
- packages/ai/src/utils/transcript.ts
- packages/ai/src/utils/identity.ts
- packages/ai/src/utils/provider-retry.ts
- packages/ai/src/utils/sse.ts
- packages/ai/src/utils/streaming-json.ts
- packages/ai/src/types.ts
- packages/ai/src/providers/compat-schema.ts
- packages/ai/src/providers/fireworks.ts
- packages/ai/catalog/providers/anthropic.ts
- packages/ai/catalog/families/anthropic.ts
- packages/ai/catalog/providers/fireworks.ts
- packages/ai/catalog/providers/github-copilot.ts
- packages/ai/catalog/providers/opencode.ts
- packages/ai/test/transcript-tool-changes.test.ts

## 相关

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `model.api` 到 `anthropic-messages` 实现的分派入口。
- [subsys.ai.prompt-caching](prompt-caching.md) - Anthropic `cache_control`、message threads、Copilot 缓存保活与 OpenAI cache key 的统一视图。
- [subsys.ai.provider-retry](provider-retry.md) - `retryProviderRequest` 如何在 4xx/5xx 与重试尝试上触发 `onResponse`。
