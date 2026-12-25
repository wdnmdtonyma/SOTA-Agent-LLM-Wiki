---
id: ref.reasoning-variant-tables
title: 推理变体表与 Effort 更新机制
kind: catalog
tier: T3
v: v2
source:
  - packages/core/src/variant.ts
  - packages/ai/src/effort-updates.ts
  - packages/ai/src/protocols/anthropic-messages.ts
  - packages/ai/src/protocols/openai-responses.ts
  - packages/ai/src/protocols/open-responses.ts
  - packages/ai/src/schema/options.ts
symbols:
  - Variant.supports
  - Variant.resolve
  - Variant.persistent
  - effortUpdate
  - stripEffortUpdates
  - applyEffortUpdates
  - resolveEffortUpdates
  - ReasoningEfforts
related:
  - session-v2.model-resolution
  - model-layer.llm-protocols
  - model-layer.model-catalog-v2
  - ref.llm-protocol-catalog
  - ref.llm-provider-facade-catalog
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 在 `packages/core/src/variant.ts` 中依据模型的 `package`、`api`、`providerID` 与 models.dev v2 `capabilities.reasoning` 控件推导推理变体（effort/toggle/budget_tokens），并通过 `packages/ai/src/effort-updates.ts` 在支持原生轮次级 effort 更新的协议（Anthropic Messages、OpenAI Responses、Open Responses）上冻结顶层 effort 以保护提示词缓存。

## 能回答的问题

- `Variant.supports()` 与 `Variant.resolve()` 如何将 `effort`/`toggle`/`budget_tokens` 三类声明合成为去重变体列表？
- 10 条默认 `API_PROTOCOLS`、26 条 `PROVIDER_API_PROTOCOLS` 覆写、2 条 `PACKAGE_OVERRIDES` 和 AI SDK 协议映射各输出什么 `settings`/`body`？
- `Variant.persistent()` 变体对应什么参数？
- `effort-updates.ts` 如何决定保留或剥离 `Message.effort(...)` 系统标记，哪些模型默认启用 `supportsEffortUpdates`？

## 1. 通用变体解析与常量（`packages/core/src/variant.ts`）

- `ReasoningEfforts` 枚举：`["none", "minimal", "low", "medium", "high", "xhigh", "max"]` [E: packages/ai/src/schema/options.ts:321]。
- `Variant.supports(reasoning)` 将 models.dev v2 的 `ConfigProvider.Reasoning` 拆成 `toggle`、`effort`（过滤 `"default"`）和 `budget_tokens` [E: packages/core/src/variant.ts:15]。
- `Variant.resolve(model, supports)` 按 `effort > budget_tokens > toggle` 选择主变体，并把 `toggle` 产出的 `id: "none"` 前置合并再按 `id` 去重 [E: packages/core/src/variant.ts:31]。
- 常用常量 [E: packages/core/src/variant.ts:44]：
  - `EFFORTS = ["low", "medium", "high"]`
  - `ENCRYPTED_REASONING = ["reasoning.encrypted_content"]`
  - `ADAPTIVE_THINKING = { type: "adaptive", display: "summarized" }`
  - `ANTHROPIC_OUTPUT_TOKEN_MAX = 32_000`
  - `ALIBABA_THINKING_BUDGET_MAX = 64_000`
- `budgets()` 规则：`maximum = min(support.max ?? ceiling - 1, model.limit.output - 1, ceiling - 1)`，`high = clamp(floor((maximum + 1) / 2), support.min ?? 0, maximum)`，产出 `high` 与 `max` 两个变体 [E: packages/core/src/variant.ts:71]。
- `Variant.persistent()`：`{ id: "persistent", settings: { reasoningEffort: "disabled", reasoningSummary: "auto", include: ["reasoning.encrypted_content"] } }` [E: packages/core/src/variant.ts:123]。
- `protocolFor(specifier)` 查表优先级：`PACKAGE_OVERRIDES` → `PROVIDER_API_PROTOCOLS["${provider}:${api}"]` → `API_PROTOCOLS[api]` → `AISDK_PROTOCOLS` [E: packages/core/src/variant.ts:656]。

## 2. 默认 `API_PROTOCOLS`（10 项）

定义位于 [E: packages/core/src/variant.ts:594]：

| API 名称 | 实现函数 | `effort` 默认 / 映射 | `toggle` 映射 | `budget_tokens` 映射 |
|---|---|---|---|---|
| `chat-completions` | `openaiChat` | `["low","medium","high"]` → `settings.reasoningEffort` | — | — |
| `responses` | `openaiResponses` | `["none","minimal","low","medium","high","xhigh"]` → `reasoningEffort` + `reasoningSummary: "auto"` + `include: ["reasoning.encrypted_content"]`（`"disabled"` → `persistent()`） | — | — |
| `messages` | `anthropicMessages` | Claude 3.7 / 4.0–4.5（不含 Opus 4.5）退回 `budget_tokens(min: 1024)`；Opus 4.5 用 `manualThinking`（≤16k）；其余默认 4.6 用 `[low,medium,high,max]`、其他用 `[low,medium,high,xhigh,max]` + `ADAPTIVE_THINKING`；`fable`/`mythos` 过滤 `"none"` | `thinking.type: "disabled"` / `ADAPTIVE_THINKING`（或 `manualThinking`） | ceiling `32_000` |
| `generate-content` | `gemini` | `settings.thinkingConfig: { includeThoughts: true, thinkingLevel }` | `off`: `{ includeThoughts: false, thinkingBudget: 0 }`; `on`: `{ includeThoughts: true, thinkingBudget: -1 }` | `thinkingBudget: tokens` |
| `google-images` | `gemini` | 同 `generate-content` | 同 `generate-content` | 同 `generate-content` |
| `interactions` | `googleInteractions` | `settings: { thinkingLevel, thinkingSummaries: "auto" }` | 仅纯 toggle 时：`minimal` / `high` + `thinkingSummaries: "auto"` | — |
| `interactions-images` | `googleInteractionsImages` | `settings.generation_config.thinking_level` | 仅纯 toggle 时：`minimal` / `high` | — |
| `mistral-chat` | `openaiChat` | 同 `chat-completions` | — | — |
| `converse` | `bedrockConverse` | 写 `body.additionalModelRequestFields`：Claude 用 `output_config.effort`（非 manual 加 `ADAPTIVE_THINKING`）；`openai.gpt-oss` 用 `reasoning_effort`；`openai.`/`xai.` 用 `reasoning.effort`；其余用 `reasoningConfig: { type: "enabled", maxReasoningEffort }` | Claude: `thinking`; 其余: `reasoningConfig` | Claude ceiling `32_000`（typed `settings.thinking`）；其余 `reasoningConfig.budgetTokens` |
| `cohere-chat` | `cohere` | — | `thinking.type: "disabled" / "enabled"` | `thinking: { type: "enabled", tokenBudget }` |

## 3. `PROVIDER_API_PROTOCOLS` 覆写（26 项）

定义位于 [E: packages/core/src/variant.ts:608]：

| `${provider}:${api}` | 协议函数 | 与默认方言的关键差异 |
|---|---|---|
| `alibaba:chat-completions` | `alibabaChat` | `-thinking`/`qwq`/`deepseek-r1`/`minimax-m2` 默认空；`glm`/`deepseek` 默认 `["high","max"]`，其余 `["low","medium","xhigh"]`；写 `settings.enableThinking` + `reasoningEffort`；budget 上限 `64_000` |
| `alibaba:messages` | `alibabaMessages` | `none` → `thinking.disabled`；否则 `thinking.enabled` + `effort`；budget 上限 `64_000` |
| `baseten:chat-completions` | `basetenChat` | `reasoningEffort` + `glm-5.2` 附 `chat_template_args.enable_thinking` + `deepseek-v4-pro-0813` 附 `body.thinking.type: "enabled"` |
| `cloudflare-ai-gateway:chat-completions` | `cloudflareAIGateway` | `openai/` 转 `openaiResponses`；`anthropic/` 转 `anthropicMessages`；其余 `openaiChat` |
| `cloudflare-workers-ai:chat-completions` | `workersAIChat` | `none` 与 toggle 同时写 `chat_template_kwargs: { enable_thinking, thinking }` |
| `deepinfra:chat-completions` | `deepinfraChat` | `kimi-k2.7-code` 返回空；toggle 写 `body.reasoning.enabled` |
| `deepseek:chat-completions` | `deepseekChat` | 默认 `["low","high","max"]`，`none` → `body.thinking.type: "disabled"`，其余带 `reasoningEffort` + `body.thinking.type: "enabled"` |
| `digitalocean:responses` | `openResponses` | 默认仅 `["low","medium","high"]` |
| `google-vertex:chat-completions` | `vertexChat` | toggle 通过 `chat_template_kwargs`：DeepSeek 用 `thinking`，GLM/Gemma 用 `enable_thinking` |
| `google-vertex:responses` | `openResponses` | 默认 `["low","medium","high"]` |
| `minimax:messages` | `minimaxMessages` | `minimax-m2` 返回空；其余仅 toggle `thinking: disabled / adaptive` |
| `moonshotai:chat-completions` | `moonshotChat` | `k2-thinking`/`k2.7-code` 空；`k2.5`/`k2.6` 仅 toggle `thinking`；其余 `["low","high","max"]` |
| `moonshotai:messages` | `moonshotMessages` | `kimi-k2` 空；其余 `["low","high","max"]` → `settings.effort` |
| `openai-compatible:chat-completions` | `openaiCompatible` | `providerID === "nvidia"` 转 `nvidiaChat`（覆盖 DeepSeek-v4、Kimi-k2.6/k3、MiniMax-m3、GLM、Qwen/Gemma/Nemotron），否则 `openaiChat` |
| `openai-compatible:responses` | `openResponses` | 默认 `["low","medium","high"]` |
| `openrouter:chat-completions` | `openrouter` | `settings.reasoning: { effort }` / `{ enabled }` / `{ max_tokens }` |
| `openrouter:responses` | `openrouter` | 同 `openrouter` |
| `venice:chat-completions` | `veniceChat` | effort 写 `reasoningEffort`；toggle 写 `settings.reasoning.enabled` |
| `venice:responses` | `openResponses` | 默认 `["low","medium","high"]` |
| `vercel-ai-gateway:chat-completions` | `vercelChat` | toggle 为 `disabled`/`adaptive`；`alibaba/` budget 上限 `64_000` |
| `vercel-ai-gateway:messages` | `vercelMessages` | `anthropic/` 转 `anthropicMessages`，其余 `vercelChat` |
| `vercel-ai-gateway:responses` | `vercelResponses` | `openai/gpt-` 转 `openaiResponses`，其余 `openResponses` |
| `xai:responses` | `openResponses` | 默认 `["low","medium","high"]` |
| `zai:chat-completions` | `zaiChat` | GLM ≥5.3 默认 `["low","high","max"]`；5.2 用 `["high","max"]`；更早版本 toggle `clear_thinking: false` |
| `zai-coding-plan:chat-completions` | `zaiChat` | 强制 `latest` 分支（默认 `["low","high","max"]`） |
| `zai-coding-plan:messages` | `zaiMessages` | GLM 5.3 强制开启（无 toggle），默认 `["low","high","max"]`；其余 `["high","max"]` |

## 4. `PACKAGE_OVERRIDES` 与 `AISDK_PROTOCOLS`

- `PACKAGE_OVERRIDES` [E: packages/core/src/variant.ts:638]：
  - `@opencode/ai/providers/vercel-ai-gateway` → `vercelGateway`（`openai/gpt-` 走 `openaiResponses`，`spacexai/grok-` 走 `openResponses`，其余走 `vercelMessages`）
  - `@opencode/ai/providers/opencode` → `undefined`（变体由目录下发而非硬编码推导）
- `AISDK_PROTOCOLS` [E: packages/core/src/variant.ts:644]：
  - `venice-ai-sdk-provider` → `veniceChat`
  - `@ai-sdk/gateway` → `vercelGateway`
  - `AISDKNative.SAP_AI_CORE_PACKAGES` → `sapAICore`（写入 `settings.modelParams`）
  - `gitlab-ai-provider` → `gitlab`（`duo-workflow` 空；Claude 转 `gitlabAnthropic`；`gpt`/`codex` 转 `openaiChat`）

## 5. 缓存友好 Effort 更新（`packages/ai/src/effort-updates.ts`）

直接修改请求顶层 `reasoningEffort` 会使供应商 prompt cache 失效。支持轮次级更新的协议保留顶层字段不变，改用单 part 的 system `Message.effort(...)` 标记下发 [E: packages/ai/src/effort-updates.ts:6]：

- `effortUpdate(message)`：仅识别 `role === "system"` 且 `content.length === 1` 且 `content[0].type === "effort"` [E: packages/ai/src/effort-updates.ts:6]。
- `stripEffortUpdates(request)`：移除全部 effort 标记 [E: packages/ai/src/effort-updates.ts:12]。
- `applyEffortUpdates(request)`：检查 `httpApi(request.model)?.protocol.supportsEffortUpdates?.(request)`；不支持时自动剥离标记 [E: packages/ai/src/effort-updates.ts:17]。
- `resolveEffortUpdates(request, current)`：若历史因 revert/fork 导致末尾标记与 `current` 不一致，剥离标记并回退到 `current`；一致时返回 `{ request, effort: updates[0]?.previous }` 作为冻结的初始顶层值 [E: packages/ai/src/effort-updates.ts:21]。

### 3 个实现 `supportsEffortUpdates` 的协议

| 协议 | 默认开启条件 | 强制关闭条件 / 覆写 | 源码 |
|---|---|---|---|
| `anthropic-messages.ts` | Claude Opus 5+，或任意家族 `major > 5` / `major === 5 && minor >= 1` | `thinking` 关闭时 `false`；尊重 `model.capabilities.reasoning.updates` | [E: packages/ai/src/protocols/anthropic-messages.ts:904] |
| `openai-responses.ts` | 模型 ID 匹配 `gpt-<n>` 且 `n >= 6` | `contextManagement`、`persistentReasoning`、`reasoningMode === "pro"` 或 `body.reasoning.mode === "pro"` 时 `false`；尊重 `capabilities.reasoning.updates` | [E: packages/ai/src/protocols/openai-responses.ts:191] |
| `open-responses.ts` | 仅显式配置 | `request.model.capabilities?.reasoning?.updates === true` | [E: packages/ai/src/protocols/open-responses.ts:1718] |

## Sources

- `packages/core/src/variant.ts`
- `packages/ai/src/effort-updates.ts`
- `packages/ai/src/protocols/anthropic-messages.ts`
- `packages/ai/src/protocols/openai-responses.ts`
- `packages/ai/src/protocols/open-responses.ts`
- `packages/ai/src/schema/options.ts`

## 相关

- [Session V2 模型解析](../subsystems/session-v2/model-resolution.md)
- [LLM 协议适配层](../subsystems/model-layer/llm-protocols.md)
- [模型目录 V2](../subsystems/model-layer/model-catalog-v2.md)
- [`@opencode/ai` 协议模块目录](./llm-protocol-catalog.md)
- [Provider Facade 与生成包清单目录](./llm-provider-facade-catalog.md)
