---
id: provider.catalog
title: Provider 内置目录（@opencode/ai 与 Core 插件）
kind: catalog
tier: T1
v: v2
source:
  - packages/core/src/provider-packages.generated.ts
  - packages/core/src/plugin/provider.ts
  - packages/core/src/plugin/provider/attribution.ts
  - packages/core/src/plugin/provider/local.ts
  - packages/ai/src/providers/assemblyai.ts
  - packages/ai/src/providers/cartesia.ts
  - packages/ai/src/providers/elevenlabs.ts
symbols:
  - GENERATED_PROVIDER_PACKAGES
  - ProviderPlugins
  - createLocalProviderPlugin
related:
  - provider.resolution
  - provider.snowflake-cortex
  - provider.claude-agent
  - ref.llm-provider-facade-catalog
  - model-layer.ai-multimodal
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# Provider 内置目录（@opencode/ai 与 Core 插件）

> OpenCode 2.x 的内置 Provider 目录由两层构成：`packages/ai/src/providers/` 提供原生多模态协议门面（**42** 个顶层 `.ts` 模块、**104** 个子路径文件，其中 **35** 个 Provider 的 **133** 个入口被生成进 `packages/core/src/provider-packages.generated.ts`），而 `packages/core/src/plugin/provider.ts` 在 Core 运行时挂载 **37** 个内置 Provider 插件（含归属请求头、本地服务发现、网关发现、OAuth 订阅、Console 与 Claude Agent 桥接）。

## 能回答的问题

- `packages/core/src/provider-packages.generated.ts` 究竟收录了多少个原生 Provider 与懒加载入口？各按 `kind` 与 `auth` 如何分布？
- 哪些 `packages/ai/src/providers/*.ts` 文件未进入 `GENERATED_PROVIDER_PACKAGES`？原因是什么？
- `packages/core/src/plugin/provider.ts` 的 `ProviderPlugins` 按什么顺序注册了哪些插件？
- 哪些 Provider 共享 `attribution.ts` 或 `local.ts` 工厂实现？

## 1. `@opencode/ai` 原生 Provider 包统计（`GENERATED_PROVIDER_PACKAGES`）

`packages/core/src/provider-packages.generated.ts` 共生成 **133** 个懒加载入口，覆盖 **35** 个唯一 `provider` ID；外加 `packages/core/src/provider-packages.ts` 中的 1 条历史别名 `@opencode/ai/providers/openai-compatible-responses` → `@opencode/ai/providers/openai-compatible/responses`，使 `ProviderPackages.all` 集合共 **134** 项 [E: packages/core/src/provider-packages.ts:18]。

- **按模型能力 `kind` 分布（合计 133）**：`language` 72 · `image` 17 · `decision` 13 · `embedding` 12 · `video` 7 · `transcription` 6 · `speech` 6。
- **按认证模式 `auth` 分布（合计 133）**：`api-key` 112 · `access-token` 14 · `sigv4` 5 · `auth-token` 2。

| Provider | 入口数 | 入口路径（`kind` / `auth`） |
|---|---:|---|
| `alibaba` | 6 | `alibaba` (`language`/`api-key`), `alibaba/chat` (`language`/`api-key`), `alibaba/embeddings` (`embedding`/`api-key`), `alibaba/images` (`image`/`api-key`), `alibaba/messages` (`language`/`api-key`), `alibaba/responses` (`language`/`api-key`) |
| `amazon-bedrock` | 5 | `amazon-bedrock` (`language`/`sigv4`), `amazon-bedrock/mantle` (`language`/`sigv4`), `amazon-bedrock/mantle/chat` (`language`/`sigv4`), `amazon-bedrock/mantle/messages` (`language`/`sigv4`), `amazon-bedrock/mantle/responses` (`language`/`sigv4`) |
| `anthropic` | 1 | `anthropic` (`language`/`auth-token`) |
| `anthropic-compatible` | 1 | `anthropic-compatible` (`language`/`auth-token`) |
| `azure` | 7 | `azure` (`language`/`api-key`), `azure/chat` (`language`/`api-key`), `azure/decisions` (`decision`/`api-key`), `azure/embeddings` (`embedding`/`api-key`), `azure/images` (`image`/`api-key`), `azure/messages` (`language`/`api-key`), `azure/responses` (`language`/`api-key`) |
| `baseten` | 2 | `baseten` (`language`/`api-key`), `baseten/decisions` (`decision`/`api-key`) |
| `byteplus` | 1 | `byteplus/videos` (`video`/`api-key`) |
| `cerebras` | 1 | `cerebras` (`language`/`api-key`) |
| `cloudflare-ai-gateway` | 2 | `cloudflare-ai-gateway` (`language`/`api-key`), `cloudflare-ai-gateway/decisions` (`decision`/`api-key`) |
| `cloudflare-workers-ai` | 3 | `cloudflare-workers-ai` (`language`/`api-key`), `cloudflare-workers-ai/decisions` (`decision`/`api-key`), `cloudflare-workers-ai/images` (`image`/`api-key`) |
| `cohere` | 3 | `cohere` (`language`/`api-key`), `cohere/chat` (`language`/`api-key`), `cohere/embeddings` (`embedding`/`api-key`) |
| `deepgram` | 1 | `deepgram/transcriptions` (`transcription`/`api-key`) |
| `deepinfra` | 3 | `deepinfra` (`language`/`api-key`), `deepinfra/embeddings` (`embedding`/`api-key`), `deepinfra/images` (`image`/`api-key`) |
| `deepseek` | 1 | `deepseek` (`language`/`api-key`) |
| `digitalocean` | 5 | `digitalocean` (`language`/`api-key`), `digitalocean/decisions` (`decision`/`api-key`), `digitalocean/embeddings` (`embedding`/`api-key`), `digitalocean/images` (`image`/`api-key`), `digitalocean/responses` (`language`/`api-key`) |
| `fireworks` | 2 | `fireworks` (`language`/`api-key`), `fireworks/embeddings` (`embedding`/`api-key`) |
| `google` | 9 | `google` (`language`/`api-key`), `google/decisions` (`decision`/`api-key`), `google/embeddings` (`embedding`/`api-key`), `google/images` (`image`/`api-key`), `google/interactions` (`language`/`api-key`), `google/interactions-images` (`image`/`api-key`), `google/speech` (`speech`/`api-key`), `google/transcriptions` (`transcription`/`api-key`), `google/videos` (`video`/`api-key`) |
| `google-vertex` | 14 | `google-vertex`, `google-vertex-messages`, `google-vertex/chat`, `google-vertex/gemini`, `google-vertex/interactions`, `google-vertex/messages`, `google-vertex/mistral`, `google-vertex/responses` (`language`/`access-token`); `google-vertex/decisions` (`decision`); `google-vertex/embeddings` (`embedding`); `google-vertex/images`, `google-vertex/interactions-images` (`image`); `google-vertex/speech` (`speech`); `google-vertex/transcriptions` (`transcription`) — 全为 `access-token` |
| `groq` | 1 | `groq` (`language`/`api-key`) |
| `meta` | 6 | `meta` (`language`/`api-key`), `meta/chat` (`language`/`api-key`), `meta/images` (`image`/`api-key`), `meta/messages` (`language`/`api-key`), `meta/responses` (`language`/`api-key`), `meta/videos` (`video`/`api-key`) |
| `minimax` | 6 | `minimax` (`language`/`api-key`), `minimax/chat` (`language`/`api-key`), `minimax/images` (`image`/`api-key`), `minimax/messages` (`language`/`api-key`), `minimax/responses` (`language`/`api-key`), `minimax/videos` (`video`/`api-key`) |
| `mistral` | 1 | `mistral` (`language`/`api-key`) |
| `moonshotai` | 4 | `moonshot`, `moonshot/chat`, `moonshot/messages`, `moonshot/responses`（均为 `language`/`api-key`） |
| `openai` | 8 | `openai`, `openai/chat`, `openai/responses` (`language`); `openai/decisions` (`decision`); `openai/embeddings` (`embedding`); `openai/images` (`image`); `openai/speech` (`speech`); `openai/transcriptions` (`transcription`) — 全为 `api-key` |
| `openai-compatible` | 7 | `openai-compatible`, `openai-compatible/responses` (`language`); `openai-compatible/decisions` (`decision`); `openai-compatible/embeddings` (`embedding`); `openai-compatible/images` (`image`); `openai-compatible/speech` (`speech`); `openai-compatible/transcriptions` (`transcription`) — 全为 `api-key` |
| `opencode` | 4 | `opencode` (`language`), `opencode/decisions` (`decision`), `opencode/speech` (`speech`), `opencode/transcriptions` (`transcription`) — 全为 `api-key` |
| `openrouter` | 6 | `openrouter`, `openrouter/responses` (`language`); `openrouter/decisions` (`decision`); `openrouter/embeddings` (`embedding`); `openrouter/images` (`image`); `openrouter/videos` (`video`) — 全为 `api-key` |
| `togetherai` | 1 | `togetherai` (`language`/`api-key`) |
| `typesafe-ai` | 1 | `typesafe-ai/decisions` (`decision`/`api-key`) |
| `venice` | 2 | `venice`, `venice/responses`（均为 `language`/`api-key`） |
| `vercel-ai-gateway` | 7 | `vercel-ai-gateway`, `vercel-ai-gateway/chat`, `vercel-ai-gateway/messages`, `vercel-ai-gateway/responses` (`language`); `vercel-ai-gateway/decisions` (`decision`); `vercel-ai-gateway/embeddings` (`embedding`); `vercel-ai-gateway/images` (`image`) — 全为 `api-key` |
| `volcengine` | 1 | `volcengine/videos` (`video`/`api-key`) |
| `xai` | 4 | `xai` (`language`), `xai/images` (`image`), `xai/speech` (`speech`), `xai/videos` (`video`) — 全为 `api-key` |
| `zai` | 3 | `zai`, `zai/chat` (`language`); `zai/images` (`image`) — 全为 `api-key` |
| `zai-coding-plan` | 4 | `zai-coding-plan`, `zai-coding-plan/chat`, `zai-coding-plan/messages`, `zai-coding-plan/responses`（均为 `language`/`api-key`） |

### 1.1 未直接进入 `GENERATED_PROVIDER_PACKAGES` 的 10 个顶层 `.ts` 文件

`packages/ai/src/providers/` 共有 **42** 个顶层 `.ts` 文件（另有 `catalog/{anthropic,openai,opencode}.json` 与 101 个子路径 `.ts` 实现文件，子目录文件合计 **104**）。除 32 个直接对应生成键的文件外，其余 10 个为：

- **共享选项/辅助模块（3）**：`cloudflare-shared.ts`、`open-responses-options.ts`、`openai-options.ts`。
- **仅以子路径注册的 Provider 门面（4）**：`byteplus.ts`（`byteplus/videos`）、`deepgram.ts`（`deepgram/transcriptions`）、`typesafe-ai.ts`（`typesafe-ai/decisions`）、`volcengine.ts`（`volcengine/videos`）。
- **语音/转写门面（3，未在 Core 生成表中注册）**：`assemblyai.ts`（`ASSEMBLYAI_API_KEY`，无 scheme 前缀转写）[E: packages/ai/src/providers/assemblyai.ts:7]、`cartesia.ts`（`CARTESIA_API_KEY` 语音合成）[E: packages/ai/src/providers/cartesia.ts:6]、`elevenlabs.ts`（`ELEVENLABS_API_KEY` / `xi-api-key` 语音与转写）[E: packages/ai/src/providers/elevenlabs.ts:8]。

## 2. Core 内置 Provider 插件目录（`ProviderPlugins`，共 37 个）

`packages/core/src/plugin/provider.ts` 按固定顺序导出 **37** 个 `InternalPlugin`（由 `packages/core/src/plugin/internal.ts` 挂入 `pre` 阶段）[E: packages/core/src/plugin/provider.ts:42]。此外 `internal.ts` 还在 `post` 阶段挂载 `GatewayDiscoveryPlugin` 与 `DynamicProviderPlugin` [E: packages/core/src/plugin/internal.ts:294]。

| # | 导出符号 | Plugin ID | 源文件 | 类别 |
|---:|---|---|---|---|
| 1 | `AmazonBedrockPlugin` | `opencode.provider.amazon.bedrock` | `plugin/provider/amazon-bedrock.ts` | 云端（AWS Profile / SigV4） |
| 2 | `AzurePlugin` | `opencode.provider.azure` | `plugin/provider/azure.ts` | 云端（Azure / Entra ID） |
| 3 | `BifrostPlugin` | `opencode.provider.bifrost` | `plugin/provider/bifrost.ts` | 网关发现 |
| 4 | `CerebrasPlugin` | `opencode.provider.cerebras` | `plugin/provider/attribution.ts` | 归属请求头 |
| 5 | `CloudflareAIGatewayPlugin` | `opencode.provider.cloudflare.ai.gateway` | `plugin/provider/cloudflare-ai-gateway.ts` | 云端/网关 |
| 6 | `CloudflareWorkersAIPlugin` | `opencode.provider.cloudflare.workers.ai` | `plugin/provider/cloudflare-workers-ai.ts` | 云端 |
| 7 | `DatabricksPlugin` | `opencode.provider.databricks` | `plugin/provider/databricks.ts` | 云端 |
| 8 | `DigitalOceanPlugin` | `opencode.provider.digitalocean` | `plugin/provider/digitalocean.ts` | 云端 |
| 9 | `GithubCopilotPlugin` | `opencode.provider.github.copilot` | `plugin/provider/github-copilot.ts` | OAuth 订阅 |
| 10 | `GitLabPlugin` | `opencode.provider.gitlab` | `plugin/provider/gitlab.ts` | OAuth / 企业 |
| 11 | `GoogleAIPlanPlugin` | `opencode.provider.google-ai-plan` | `plugin/provider/google-ai-plan.ts` | OAuth 订阅（DPoP） |
| 12 | `GoogleVertexPlugin` | `opencode.provider.google.vertex` | `plugin/provider/google-vertex.ts` | 云端（GCP / Access Token） |
| 13 | `KiloPlugin` | `opencode.provider.kilo` | `plugin/provider/attribution.ts` | 归属请求头 |
| 14 | `KongPlugin` | `opencode.provider.kong` | `plugin/provider/kong.ts` | 网关发现 |
| 15 | `LiteLLMPlugin` | `opencode.provider.litellm` | `plugin/provider/litellm.ts` | 网关发现 + OAuth |
| 16 | `LLMGatewayPlugin` | `opencode.provider.llmgateway` | `plugin/provider/attribution.ts` | 归属请求头 |
| 17 | `LMStudioPlugin` | `opencode.provider.lmstudio` | `plugin/provider/lmstudio.ts` | 本地发现（`local.ts`） |
| 18 | `ModalPlugin` | `opencode.provider.modal` | `plugin/provider/modal.ts` | 云端 |
| 19 | `NeonPlugin` | `opencode.provider.neon` | `plugin/provider/neon.ts` | 云端 |
| 20 | `NvidiaPlugin` | `opencode.provider.nvidia` | `plugin/provider/attribution.ts` | 归属请求头 |
| 21 | `OllamaPlugin` | `opencode.provider.ollama` | `plugin/provider/ollama.ts` | 本地发现（`local.ts`） |
| 22 | `OpencodePlugin` | `opencode.provider.opencode` | `plugin/provider/opencode.ts` | OpenCode Console（受保护） |
| 23 | `SnowflakeCortexPlugin` | `opencode.provider.snowflake.cortex` | `plugin/provider/snowflake-cortex.ts` | 云端 + OAuth |
| 24 | `OpenAIPlugin` | `opencode.provider.openai` | `plugin/provider/openai.ts` | OpenAI / Codex OAuth |
| 25 | `ChatGPTPlugin` | `opencode.provider.chatgpt` | `plugin/provider/chatgpt.ts` | ChatGPT Token Sharing OAuth（排在 `OpenAIPlugin` 之后） |
| 26 | `PersistentPlugin` | `opencode.provider.openai.persistent-reminders` | `plugin/persistent.ts` | OpenAI 持久化提醒 |
| 27 | `OpenAIContextCapsPlugin` | `opencode.provider.openai-context-caps` | `plugin/provider/openai-context-caps.ts` | 模型上下文上限修剪 |
| 28 | `OpenRouterPlugin` | `opencode.provider.openrouter` | `plugin/provider/openrouter.ts` | 聚合网关 |
| 29 | `PoePlugin` | `opencode.provider.poe` | `plugin/provider/poe.ts` | 聚合网关 |
| 30 | `PortkeyPlugin` | `opencode.provider.portkey` | `plugin/provider/portkey.ts` | 网关发现 |
| 31 | `PromptCacheKeyPlugin` | `opencode.provider.prompt-cache-key` | `plugin/provider/prompt-cache-key.ts` | Prompt Cache Key 注入 |
| 32 | `SapAICorePlugin` | `opencode.provider.sap.ai.core` | `plugin/provider/sap-ai-core.ts` | 云端 |
| 33 | `VLLMPlugin` | `opencode.provider.vllm` | `plugin/provider/vllm.ts` | 本地发现（`local.ts`，默认 `http://127.0.0.1:8000`） |
| 34 | `XAIPlugin` | `opencode.provider.xai` | `plugin/provider/xai.ts` | 原生云端 |
| 35 | `ZenmuxPlugin` | `opencode.provider.zenmux` | `plugin/provider/attribution.ts` | 归属请求头 |
| 36 | `ClaudeContextCapsPlugin` | `opencode.provider.claude-context-caps` | `plugin/provider/claude-context-caps.ts` | 模型上下文上限修剪 |
| 37 | `ClaudeAgentPlugin` | `opencode.provider.claude-agent` | `plugin/provider/claude-agent/index.ts` | Claude Agent SDK 桥接 |

- **共享工厂说明**：`attribution.ts` 用声明表统一生成 `kilo`、`zenmux`、`nvidia`、`cerebras`、`llmgateway` 5 个归属请求头插件（控制 `HTTP-Referer`、`X-Title`、`X-BILLING-INVOKE-ORIGIN`、`X-Cerebras-3rd-Party-Integration`、`X-Source` 及 `userWins`/`configuredOnly`/`activeOnly` 规则） [E: packages/core/src/plugin/provider/attribution.ts:25]。`local.ts` 的 `createLocalProviderPlugin` 统一驱动 `ollama`、`lmstudio`、`vllm` 的本地发现（默认 30s 轮询、15s 请求超时；当 `Environment.Service.local === false` 时禁用默认回环地址，防止远端环境误扫本地端口） [E: packages/core/src/plugin/provider/local.ts:28]。
- **受保护插件**：`PluginInternal.guarded` 包含 `OpencodePlugin.id` 与 `ConfigPolicyPlugin.Plugin.id`，仓库配置不能卸载它们 [E: packages/core/src/plugin/internal.ts:303]。

## Sources

- `packages/core/src/provider-packages.generated.ts`
- `packages/core/src/provider-packages.ts`
- `packages/core/src/plugin/provider.ts`
- `packages/core/src/plugin/internal.ts`
- `packages/core/src/plugin/provider/attribution.ts`
- `packages/core/src/plugin/provider/local.ts`
- `packages/ai/src/providers/assemblyai.ts`
- `packages/ai/src/providers/cartesia.ts`
- `packages/ai/src/providers/elevenlabs.ts`

## 相关

- [Provider 与模型解析管线](resolution.md) (`provider.resolution`)
- [Snowflake Cortex Provider](snowflake-cortex.md) (`provider.snowflake-cortex`)
- [Claude Agent、ChatGPT 与 OpenCode Console 插件](claude-agent.md) (`provider.claude-agent`)
- [LLM Provider 门面目录](../../reference/llm-provider-facade-catalog.md) (`ref.llm-provider-facade-catalog`)
- [AI 多模态包](../../subsystems/model-layer/ai-multimodal.md) (`model-layer.ai-multimodal`)
