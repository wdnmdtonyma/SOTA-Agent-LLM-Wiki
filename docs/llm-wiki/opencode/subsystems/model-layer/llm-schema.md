---
id: model-layer.llm-schema
title: "@opencode/ai 统一 Schema、模型、计价、缓存策略与错误分类"
kind: subsystem
tier: T2
v: v2
source:
  - packages/ai/src/schema/index.ts
  - packages/ai/src/schema/ids.ts
  - packages/ai/src/schema/messages.ts
  - packages/ai/src/schema/tools.ts
  - packages/ai/src/schema/options.ts
  - packages/ai/src/schema/events.ts
  - packages/ai/src/schema/finish.ts
  - packages/ai/src/schema/errors.ts
  - packages/ai/src/model.ts
  - packages/ai/src/cost.ts
  - packages/ai/src/cache-policy.ts
  - packages/ai/src/provider-error.ts
symbols: [Model, isModel, LLMRequest, Message, SystemMessage, UserMessage, AssistantMessage, ToolMessage, ContentPart, TextPart, MediaPart, ReasoningPart, ToolCallPart, ToolResultPart, CompactionPart, EffortPart, ToolDefinition, ToolNamespace, ToolEntry, ToolResultValue, ToolChoice, StreamEvent, Usage, ResponseFold, FinishReason, FinishDetails, PartialResponse, AIError, AIErrorReason, HttpContext, HttpRateLimitDetails, ToolFailure, isRetryable, isContextOverflow, withContext, withPartial, Capabilities, LanguageModelCompatibility, Cost, CachePolicy, CacheHint, RequestTimeout, Timeouts, parseTimeouts, estimateCost, costFacts, applyCachePolicy, explicitCache, gatewayCache, classifyProviderFailure, providerErrorMessage, isContextOverflowMessage]
related: [model-layer.llm-protocol-engine, model-layer.llm-protocols, model-layer.llm-tools, model-layer.ai-rs, ref.llm-event-catalog, session-v2.usage-stats-errors, spine.v2-provider-turn]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/ai/src/schema/` 是 `@opencode/ai` 唯一规范的数据模型，搭配 `model.ts`、`cost.ts`、`cache-policy.ts` 与 `provider-error.ts`，共同定义请求/消息/事件/用量/计价/缓存断点与 17 种强类型错误原因（`AIErrorReason`）。

## 能回答的问题

- `Model<K>` 是类还是普通对象？它包含哪些字段？
- `Message` 与 `ContentPart` 支持哪些变体，如何兼容已弃用的 `providerMetadata` 字段？
- `Usage` 的 inclusive totals 与 non-overlapping breakdown 不变量是什么？
- `estimateCost` 如何依据 models.dev v2 计价规则（overrides、multipliers、TTL、reasoning、media）计算 USD 成本？
- `applyCachePolicy` 如何在默认 `"auto"` 策略下插入缓存断点并受模型 `maxBreakpoints` / `targets` 约束？
- `AIError` 包含哪 17 种 `AIErrorReason`，`classifyProviderFailure` 按什么优先级判定？

## 规范数据模型（`src/schema/`）

`packages/ai/AGENTS.md` 规定 `src/schema/` 中的 Schema 类是唯一数据模型，禁止引入并行结构或第二套构造路径 [E: packages/ai/AGENTS.md:23]。

### ID 与模型记录（`schema/ids.ts`、`model.ts`）

- **品牌化 ID**：`ModelID` 与 `ProviderID` 使用品牌字符串（`~brand`）并带 `.make()` 静态构造器；`ProtocolID`、`RouteID`、`ResponseID`、`ContentBlockID`、`ToolCallID` 为字符串别名 [E: packages/ai/src/schema/ids.ts:19]。
- **纯数据 `Model<K>`**：`Model` 是按 `Api.Kind` 判别的只读 plain record，不提供类构造或 `update` 方法，仅由 provider 构建 [E: packages/ai/src/model.ts:22]。公共字段为 `kind`、`id`、`provider`、`auth: AuthSource` 及纯类型标记 `~options`。
  - `language` 分支额外携带 `api`、`options?: RequestOptions`、`capabilities?: Capabilities`、`compatibility?: LanguageModelCompatibility`、`limits?: Limits`、`cost?: Cost`、`modalities?: Modalities` [E: packages/ai/src/model.ts:39]。
  - 媒体/决策/向量分支共享 `Deployment<K>`（`api` 与 `options?: ModelOptions`），其中 `decision` 额外包含 `compatibility?: DecisionModelCompatibility` [E: packages/ai/src/model.ts:53]。

### 消息与内容块（`schema/messages.ts`、`schema/tools.ts`）

- **4 类消息**：`SystemMessage`（允许 `TextPart | EffortPart` 及可选 `tools: ToolChanges`）、`UserMessage`（`TextPart | MediaPart`）、`AssistantMessage`（`TextPart | ReasoningPart | ToolCallPart | ToolResultPart | MediaPart | CompactionPart`）与 `ToolMessage`（`ToolResultPart[]`）[E: packages/ai/src/schema/messages.ts:272]。
- **7 类 `ContentPart`**：`text`、`media`、`tool-call`、`tool-result`、`reasoning`、`compaction`、`effort` [E: packages/ai/src/schema/messages.ts:239]。
  - `CompactionPart` 使用互斥 union 防止非法双态：`EncryptedCompactionPart`（必填 `encrypted`，禁 `text`）或 summary 变体（`text: string | null`，禁 `encrypted`；`null` 表示提供商未能生成摘要，需保留前序历史）[E: packages/ai/src/schema/messages.ts:193]。
  - `ToolResultPart` 支持可选 `running: true` 标记异步工具的进行中中间结果 [E: packages/ai/src/schema/messages.ts:138]。
  - `EffortPart` 与 `Message.effort(...)` / `Message.tools(...)` 均为携带在 `system` 消息上的时间线变更标记 [E: packages/ai/src/schema/messages.ts:441]。
- **弃用兼容**：`decodesProviderMetadata` 在解码与构造时接受旧名 `providerMetadata` 并映射到 `native`（二者并存时 `native` 优先），编码输出只写 `native` [E: packages/ai/src/schema/messages.ts:34]。
- **工具定义与结果（`schema/tools.ts`）**：`ToolEntry` 为 `ToolDefinition | ToolNamespace`（递归支持嵌套命名空间）[E: packages/ai/src/schema/tools.ts:123]。`ToolDefinition` 支持 `freeform`（原文传输）、`cache: CacheHint`、`native` 与 `async?: boolean`；`ToolDefinition.freeformField` 校验目标参数是否为唯一或指定名称的必填 string 字段 [E: packages/ai/src/schema/tools.ts:84]。`ToolResultValue` 含 `json`、`text`、`error`、`content` 四种判别变体 [E: packages/ai/src/schema/tools.ts:7]。
- **`ToolChoice` 与 `LLMRequest`**：`ToolChoice` 支持 `auto`、`none`、`required` 与 `{ type: "tool", name }`，四者均带可选 `disableParallelToolUse` [E: packages/ai/src/schema/messages.ts:459]。`LLMRequest` 继承 `BaseRequest` 与 `GenerationOptionsFields`，追加 `system`、`messages`、`tools`、`toolChoice`、`cache`、`affinity` 与 `includeRaw` [E: packages/ai/src/schema/messages.ts:476]。

### 选项、能力与兼容性（`schema/options.ts`）

- **前向兼容枚举**：`OpenString<Known>` 为 `Known | (string & {})`，`ReasoningEfforts` 默认提供 `none`、`minimal`、`low`、`medium`、`high`、`xhigh`、`max`，但解码接受任意字符串 [E: packages/ai/src/schema/options.ts:319]。
- **HTTP 与超时**：默认 `DEFAULT_HTTP_TIMEOUT_MS = 300_000`、`DEFAULT_CHUNK_TIMEOUT_MS = 900_000`（考虑到 DeepSeek 等推理模型可能静默思考数分钟），`total` 默认无上限 [E: packages/ai/src/schema/options.ts:67]。`RequestEncoding` 支持 `zstd | gzip | none`；`ClientTls` 承载 PEM mTLS 配置 [E: packages/ai/src/schema/options.ts:80]。
- **模型 `Capabilities`**：对应 models.dev v2 的 camelCase 结构，涵盖 `tools.{supported, strict, choice, search, freeform, updates, async}`、`reasoning.{supported, default, toggle, effort, budget, updates, blockBinding}`、`cache.{implicit, affinity, explicit}`、`structuredOutput`、`temperature`、`topP`、`topK`、`systemUpdates`、`store`、`streamUsage` 与 `serviceTier` [E: packages/ai/src/schema/options.ts:350]。`mergeCapabilities` 按一层深度合并 [E: packages/ai/src/schema/options.ts:429]。
- **`LanguageModelCompatibility`**：控制协议级 wire 适配，包括 `sanitizer`（`"gemini" | "moonshot" | "none"`）、`reasoningField`、`requireReasoning`、`maxTokensField`、`requireFinishReason`、`requireAssistantAfterTool`、`requireAssistantContent`、`zaiToolStream` 与 `requireSignature` [E: packages/ai/src/schema/options.ts:332]。

### 事件、用量与归约器（`schema/events.ts`、`schema/finish.ts`）

- **18 种 `StreamEvent`**：`compaction`、`step-start`、`text-start/delta/end`、`reasoning-start/delta/end`、`tool-input-start/delta/end/error`、`tool-call`、`tool-result`、`media`、`step-finish`、`finish` 与 `raw` [E: packages/ai/src/schema/events.ts:294]。`StreamEvent.toolCallText` 将 JSON 文本解析为 `tool-call`（空串视为 `{}`），解析失败转为携带 `raw` 的 `tool-input-error` [E: packages/ai/src/schema/events.ts:346]。
- **`Usage` 双口径不变量**：`inputTokens`/`outputTokens` 为 inclusive total，`nonCachedInputTokens + cacheReadInputTokens + cacheWriteInputTokens = inputTokens`，且 `reasoningTokens ≤ outputTokens` [E: packages/ai/src/schema/events.ts:91]。OpenAI/Gemini 报告总量，mapper 减去细分；Anthropic/Bedrock 报告非缓存输入，mapper 相加得到总量。`Usage` 同时覆盖 `image`/`audio`/`video` 多模态计量、`webSearches`、`experimental.{inputCharacters, planCredits}` 以及 `cost: { usd, source: "provider" | "estimate" }` [E: packages/ai/src/schema/events.ts:95]。`Usage.visibleOutputTokens` 是契约中唯一做钳位减法（`Math.max(0, output - reasoning)`）的入口 [E: packages/ai/src/schema/events.ts:129]。
- **`ResponseFold`**：内部单所有权原地归约器（`chunks` 数组延迟拼接以降低长流复制开销），将事件流折叠为 `TextResponse` 或在异常时提取 `PartialResponse`（当前已到达的 answer text）[E: packages/ai/src/schema/events.ts:403]。`CompactionResponse` 返回替换上下文窗口 `replacement`，`CompactionCheckpointResponse` 仅返回 `checkpoint` 与 `responseID` [E: packages/ai/src/schema/events.ts:138]。

## 计价引擎（`cost.ts`）

`estimateCost(cost, usage, facts)` 实现 models.dev v2 计价规则 [E: packages/ai/src/cost.ts:16]：

1. **条件匹配（`matches` / `holds`）**：支持 `all`、`any`、`not` 布尔组合及 `equals`、`in`、`gt`、`gte`、`lt`、`lte` 比较。若规则引用的键在 `facts` 中缺失，则返回 `undefined` 跳过该规则（三值逻辑避免误判）[E: packages/ai/src/cost.ts:124]。
2. **覆盖与倍率**：各模态的 `overrides` 按顺序深合并（`merge`），随后所有匹配的 `multipliers` 连乘缩放单价（数字缩放全局，对象按路径定位如 `["webSearch", "price"]`）[E: packages/ai/src/cost.ts:17]。
3. **单位与防重复计费**：`token`/`character` 按百万计价，`image`/`megapixel`/`second`/`minute` 按单位计价；已在独立模态按 `token` 计费的 token 会从 text 计数中扣减（`pricedElsewhere`）[E: packages/ai/src/cost.ts:23]。
4. **缓存与推理细分**：输出端优先使用 `reasoning` 专价，缺省回退 `price`；输入端按 `cacheTTL` 匹配 `write` 映射表，未命中则回退首个列出的 lifetime [E: packages/ai/src/cost.ts:75]。
5. **事实提取（`costFacts`）**：从请求体（并考虑未拷贝的 `http.body` 覆盖层 `service_tier`/`speed`）、用量 `contextTokens`、UTC 日期/星期/时刻构建 `Facts` [E: packages/ai/src/cost.ts:168]。

## 缓存断点策略（`cache-policy.ts`）

`applyCachePolicy` 在协议 body builder 之前运行，将 `LLMRequest.cache` 翻译为内联 `CacheHint` 标记 [E: packages/ai/src/cache-policy.ts:208]：

- **默认策略**：`undefined` 与 `"auto"` 启用 `{ tools: true, system: true, messages: { tail: 1 } }`；`"none"` 关闭自动插入但保留手动标记；对象形式只覆写显式给出的键 [E: packages/ai/src/cache-policy.ts:32]。
- **模型能力门控**：仅当 `model.capabilities.cache.explicit` 开启时运行；若未开启（如 OpenAI 隐式缓存、Gemini out-of-band 缓存），整趟跳过。`targets` 限定允许标注的位置（`tools`、`system`、`messages`），`maxBreakpoints` 默认为 `4`（手动标记计入预算）[E: packages/ai/src/cache-policy.ts:212]。
- **网关判断（`gatewayCache`）**：去掉前缀 `~` 后，`anthropic/` 返回 `true`，`qwen/` 与 `alibaba/qwen` 返回 `QWEN`（`{ targets: ["system", "messages"] }`，因为 Qwen 忽略工具定义上的断点），其余返回 `undefined` [E: packages/ai/src/cache-policy.ts:70]。
- **定位细节**：`markLastTool` 递归穿透命名空间标记最后一个工具；`markSystemBoundaries` 标注首尾系统块；`markMessages` 支持 `"latest-user-message"`、`"latest-assistant"` 与 `{ tail: N }`（倒数计数时跳过 `effort`/`tools` 更新标记），且每条消息优先标注最后一个 `text` 块，无文本时退回最后一个非 `compaction`/`effort` 的内容块 [E: packages/ai/src/cache-policy.ts:132]。

## 错误体系与分类器（`schema/errors.ts`、`provider-error.ts`）

`AIError` 是全包唯一错误类，携带强类型 `reason: AIErrorReason` 与可选 `partial: PartialResponse`，并提供 `status`、`code`、`retryAfterMs` 与 `isRetryable` 快捷 getter [E: packages/ai/src/schema/errors.ts:305]。另有 `ToolFailure` 供工具 handler 抛出可自愈错误（其余异常视为 defect）[E: packages/ai/src/schema/errors.ts:411]。

`AIErrorReason` 共 **17** 个 TaggedError 分支 [E: packages/ai/src/schema/errors.ts:283]：

| Reason `_tag` | 默认 `isRetryable` | 关键专属字段 / 语义 |
|---|---|---|
| `RateLimit` | `true` | `retryAfterMs`、`rateLimit`；429/限流码或文本 |
| `QuotaExceeded` | `false`（`FreeLimitGoActiveError` 强制不可重试） | `retryAfterMs`；402/配额码或 429 配额文本 |
| `ContextOverflow` | `false` | token 上下文窗口溢出 |
| `PayloadTooLarge` | `false` | 字节级请求体超限（如 413、64 MiB 上限） |
| `MediaLimit` | `false` | 图片/PDF/音频/视频数量超限 |
| `InvalidReasoning` | `false` | thinking signature 无效等推理状态被拒 |
| `InvalidRequest` | `false` | `parameter`；其余 4xx 或本地前置校验失败 |
| `Authentication` | `false` | 401/403、鉴权错误码或凭据缺失 |
| `ContentFilter` | `false` | 内容审核/安全策略拒绝 |
| `Provider` | `true` | `problem: "internal" | "incomplete-stream" | "unknown"`、`retryAfterMs` |
| `InvalidOutput` | `false` | `route`；SSE/协议事件解码失败 |
| `Timeout` | `scope !== "poll"` | `scope: "headers" | "chunk" | "total" | "poll"`、`timeoutMs`、`operation`、`url` |
| `Network` | `delivery !== "rejected"` 且（非 `"accepted"` 或 `operation === "read"`） | `code`、`transport`、`operation`、`phase`、`delivery`、`recovery` |
| `Unsupported` | `false` | `operation`、`provider`、`route`；本地检测到路由不支持 |
| `ProviderConfiguration` | `false` | `provider`；provider facade 配置缺失/冲突 |
| `Incomplete` | `false` | `finish: FinishDetails`；要求完整值的调用未以 `stop` 结束 |
| `JobIncomplete` | `false` | `state: "running" | "cancelled" | "expired"`、`jobId` |

所有来自失败 HTTP 响应的 reason 的 `isRetryable` 均优先尊重 `status >= 400` 响应上的 `x-should-retry` header（忽略成功响应上的该 header，防止流中断被误判）[E: packages/ai/src/schema/errors.ts:39]。

**`classifyProviderFailure` 判定顺序**（避免误分类的刻意排序）[E: packages/ai/src/provider-error.ts:243]：
1. `MediaLimit`（非 `throttlingexception`，且状态为缺省/400/413/422）
2. `PayloadTooLarge`（显式字节超限在 `ContextOverflow` 之前判定，防止 Console 64 MiB 413 被误走压缩）
3. `ContextOverflow`（排除 429 与 `throttlingexception`，以及 `max_tokens must be less than` / `too many tokens, please wait`）
4. 裸 HTTP `413` → `PayloadTooLarge`
5. `InvalidReasoning` → `ContentFilter` → `QuotaExceeded` → `Authentication` → `RateLimit`
6. `408`/`409`/`>=500` 或无矛盾 4xx 的服务端错误码/文本 → `Provider(internal)`
7. `INVALID_REQUEST_CODES` 或其余 4xx → `InvalidRequest`
8. 未识别失败兜底 → `Provider(unknown)`（默认可重试，因为瞬态故障常以非预期格式出现）[E: packages/ai/src/provider-error.ts:336]。

## 设计动机与常见 Gotcha

- **不能在 `AIErrorReason` 添加兜底 `details` 字典**：包级规范要求为每种失败语义显式新增 reason 类或字段，并保持 `test/error-reason.types.ts` 通过 [E: packages/ai/AGENTS.md:26]。
- **与 `body`/`http` 更新配套的 `withContext`**：由于对象展开会丢失类 getter，`withContext` 必须调用 `AIErrorReason.make(...)` 重建实例，并在缺失 `code` 时从新的 `body`/`http` 补提取错误码 [E: packages/ai/src/schema/errors.ts:397]。
- **`providerErrorMessage` 的 JSON 解析顺序**：依次尝试 `{ error: { message } }`、`[{ error: { message } }]`（Google/Vertex 流数组包裹）、`{ error: string }`、`{ message }`、`{ Message }`（AWS）、`{ detail }`（RFC 9457）及 `{ errors: [{ message }] }` [E: packages/ai/src/provider-error.ts:207]。

## Sources

- `packages/ai/AGENTS.md`
- `packages/ai/src/schema/index.ts`
- `packages/ai/src/schema/ids.ts`
- `packages/ai/src/schema/messages.ts`
- `packages/ai/src/schema/tools.ts`
- `packages/ai/src/schema/options.ts`
- `packages/ai/src/schema/events.ts`
- `packages/ai/src/schema/finish.ts`
- `packages/ai/src/schema/errors.ts`
- `packages/ai/src/model.ts`
- `packages/ai/src/cost.ts`
- `packages/ai/src/cache-policy.ts`
- `packages/ai/src/provider-error.ts`

## 相关

- [llm-protocol-engine.md](./llm-protocol-engine.md)
- [llm-protocols.md](./llm-protocols.md)
- [llm-tools.md](./llm-tools.md)
- [ai-rs.md](./ai-rs.md)
- [llm-event-catalog.md](../../reference/llm-event-catalog.md)
- [usage-stats-errors.md](../session-v2/usage-stats-errors.md)
- [v2-provider-turn.md](../../spine/v2-provider-turn.md)
