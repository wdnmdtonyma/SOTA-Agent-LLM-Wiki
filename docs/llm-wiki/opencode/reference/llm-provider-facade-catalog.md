---
id: ref.llm-provider-facade-catalog
title: "@opencode/ai Provider Facade 与生成包目录"
kind: catalog
tier: T3
v: v2
source:
  - packages/ai/src/providers
  - packages/ai/src/providers/catalog
  - packages/core/src/provider-packages.generated.ts
symbols:
  - GENERATED_PROVIDER_PACKAGES
  - GeneratedProviderPackage
  - AuthKind
  - PackageKind
related:
  - provider.catalog
  - provider.resolution
  - model-layer.llm-protocols
  - model-layer.ai-multimodal
  - ref.llm-protocol-catalog
  - ref.reasoning-variant-tables
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/ai/src/providers/` 组织 OpenCode 2.x 的全部 Provider Facade（**42** 个顶层 `.ts` 文件与 **29** 个子目录，其中 **28** 个为 provider 子路径目录、`catalog/` 含 3 个内置 JSON 目录），并在 `packages/core/src/provider-packages.generated.ts` 自动生成 **133** 条 `@opencode/ai/providers/*` 动态加载注册项，覆盖 **35** 个 provider 与 **37** 种 `api` 名称。

## 能回答的问题

- `packages/ai/src/providers/` 下有哪些顶层 `.ts` 文件与子目录（包括共享 helper 与 `catalog/*.json`）？
- `GENERATED_PROVIDER_PACKAGES` 一共登记了多少个动态入口，按 `kind` 和 `auth` 类型如何分布？
- 哪些 provider 在子目录下提供多协议或多模态入口（如 `google-vertex/` 12 个、`google/` 8 个、`openai/` 7 个、`azure/` 6 个）？
- `packages/ai/src/providers/google-vertex-messages.ts` 等兼容别名入口指向哪里？

## 1. `GENERATED_PROVIDER_PACKAGES` 统计

定义位于 `packages/core/src/provider-packages.generated.ts` [E: packages/core/src/provider-packages.generated.ts:4] [E: packages/core/src/provider-packages.generated.ts:15]。

- **总注册项**: **133**（全部为 `@opencode/ai/providers/<name>` 或子路径入口）
- **去重 `provider` 数**: **35**
- **去重 `api` 数**: **37**

| 按 `PackageKind` 分布 | 数量 | 按 `AuthKind` 分布 | 数量 |
|---|---:|---|---:|
| `language` | 72 | `api-key` | 112 |
| `image` | 17 | `access-token` | 14 |
| `decision` | 13 | `sigv4` | 5 |
| `embedding` | 12 | `auth-token` | 2 |
| `video` | 7 | | |
| `speech` | 6 | | |
| `transcription` | 6 | | |
| **合计** | **133** | **合计** | **133** |

37 种 `api` 名称全集：
`alibaba-images`、`baseten-system-one`、`chat-completions`、`cloudflare-run-decisions`、`cloudflare-workers-ai-images`、`cohere-chat`、`converse`、`deepgram-transcription`、`generate-content`、`google-decisions`、`google-embed-content`、`google-images`、`google-interactions-video`、`google-speech`、`google-transcription`、`google-vertex-predict-embeddings`、`interactions`、`interactions-images`、`messages`、`meta-images`、`meta-video`、`minimax-images`、`minimax-video`、`mistral-chat`、`openai-decisions`、`openai-embeddings`、`openai-images`、`openai-speech`、`openai-transcription`、`openrouter-video`、`responses`、`seedance-video`、`system-one`、`xai-images`、`xai-speech`、`xai-video`、`zai-images`。

## 2. 顶层 `packages/ai/src/providers/*.ts`（42 个）

其中 3 个为共享 options/helper（`cloudflare-shared.ts`、`open-responses-options.ts`、`openai-options.ts`），1 个为单行重导出别名（`google-vertex-messages.ts`）[E: packages/ai/src/providers/google-vertex-messages.ts:1]，其余 38 个为 provider 主入口。

| 文件 | 行数 | 主要导出（含行号） | 同名子目录入口 |
|---|---:|---|---|
| `alibaba.ts` | 98 | `alibaba` [E: packages/ai/src/providers/alibaba.ts:37], `model`, `webSearch`, `webExtractor`, `codeInterpreter` | `alibaba/` (5): `chat`, `embeddings`, `images`, `messages`, `responses` |
| `amazon-bedrock.ts` | 147 | `amazonBedrock` [E: packages/ai/src/providers/amazon-bedrock.ts:41], `model` | `amazon-bedrock/` (2): `mantle.ts`, `mantle/` |
| `anthropic-compatible.ts` | 30 | `anthropicCompatible` [E: packages/ai/src/providers/anthropic-compatible.ts:9], `model` | — |
| `anthropic.ts` | 26 | `anthropic` [E: packages/ai/src/providers/anthropic.ts:10], `model` | — |
| `assemblyai.ts` | 17 | `assemblyai` [E: packages/ai/src/providers/assemblyai.ts:7] | — |
| `azure.ts` | 133 | `azure` [E: packages/ai/src/providers/azure.ts:56], `model` | `azure/` (6): `chat`, `decisions`, `embeddings`, `images`, `messages`, `responses` |
| `baseten.ts` | 46 | `baseten` [E: packages/ai/src/providers/baseten.ts:27], `model` | `baseten/` (1): `decisions` |
| `byteplus.ts` | 15 | `byteplus` [E: packages/ai/src/providers/byteplus.ts:6] | `byteplus/` (1): `videos` |
| `cartesia.ts` | 15 | `cartesia` [E: packages/ai/src/providers/cartesia.ts:6] | — |
| `cerebras.ts` | 21 | `cerebras` [E: packages/ai/src/providers/cerebras.ts:5], `model` | — |
| `cloudflare-ai-gateway.ts` | 127 | `cloudflareAIGateway` [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:23], `model` | `cloudflare-ai-gateway/` (1): `decisions` |
| `cloudflare-shared.ts` | 54 | `gatewayAuthEnvVars` [E: packages/ai/src/providers/cloudflare-shared.ts:9], `workersAIAuthEnvVars`, `accountId`, `baseURL`, `runBaseURL` | 共享 helper |
| `cloudflare-workers-ai.ts` | 47 | `cloudflareWorkersAI` [E: packages/ai/src/providers/cloudflare-workers-ai.ts:20], `model` | `cloudflare-workers-ai/` (2): `decisions`, `images` |
| `cohere.ts` | 34 | `cohere` [E: packages/ai/src/providers/cohere.ts:12], `model` | `cohere/` (2): `chat`, `embeddings` |
| `deepgram.ts` | 17 | `deepgram` [E: packages/ai/src/providers/deepgram.ts:8] | `deepgram/` (1): `transcriptions` |
| `deepinfra.ts` | 32 | `deepinfra` [E: packages/ai/src/providers/deepinfra.ts:9], `model` | `deepinfra/` (2): `embeddings`, `images` |
| `deepseek.ts` | 18 | `deepseek` [E: packages/ai/src/providers/deepseek.ts:5], `model` | — |
| `digitalocean.ts` | 32 | `digitalocean` [E: packages/ai/src/providers/digitalocean.ts:10], `model` | `digitalocean/` (4): `decisions`, `embeddings`, `images`, `responses` |
| `elevenlabs.ts` | 17 | `elevenlabs` [E: packages/ai/src/providers/elevenlabs.ts:8] | — |
| `fireworks.ts` | 20 | `fireworks` [E: packages/ai/src/providers/fireworks.ts:6], `model` | `fireworks/` (1): `embeddings` |
| `google-vertex-messages.ts` | 1 | 重导出 `./google-vertex/messages.js` 的 `model`, `Settings` | 兼容别名 |
| `google-vertex.ts` | 349 | `googleVertex` [E: packages/ai/src/providers/google-vertex.ts:187], `model` | `google-vertex/` (12): `chat`, `decisions`, `embeddings`, `gemini`, `images`, `interactions-images`, `interactions`, `messages`, `mistral`, `responses`, `speech`, `transcriptions` |
| `google.ts` | 54 | `google` [E: packages/ai/src/providers/google.ts:30], `model` | `google/` (8): `decisions`, `embeddings`, `images`, `interactions-images`, `interactions`, `speech`, `transcriptions`, `videos` |
| `groq.ts` | 52 | `groq` [E: packages/ai/src/providers/groq.ts:41], `model` | — |
| `meta.ts` | 96 | `webSearch` [E: packages/ai/src/providers/meta.ts:30], `imageGeneration`, `meta`, `model` | `meta/` (5): `chat`, `images`, `messages`, `responses`, `videos` |
| `minimax.ts` | 76 | `minimax` [E: packages/ai/src/providers/minimax.ts:51], `model` | `minimax/` (5): `chat`, `images`, `messages`, `responses`, `videos` |
| `mistral.ts` | 17 | `mistral` [E: packages/ai/src/providers/mistral.ts:6], `model` | — |
| `moonshot.ts` | 69 | `moonshot` [E: packages/ai/src/providers/moonshot.ts:45], `model` | `moonshot/` (3): `chat`, `messages`, `responses` |
| `open-responses-options.ts` | 10 | `statelessResponses` [E: packages/ai/src/providers/open-responses-options.ts:8] | 共享 options |
| `openai-compatible.ts` | 46 | `openaiCompatible` [E: packages/ai/src/providers/openai-compatible.ts:15], `model` | `openai-compatible/` (6): `decisions`, `embeddings`, `images`, `responses`, `speech`, `transcriptions` |
| `openai-options.ts` | 56 | `gpt5DefaultOptions` [E: packages/ai/src/providers/openai-options.ts:45], `openAIDefaultOptions` [E: packages/ai/src/providers/openai-options.ts:55] | 共享 options |
| `openai.ts` | 127 | `imageGeneration` [E: packages/ai/src/providers/openai.ts:34], `videoRead`, `openai`, `model` | `openai/` (7): `chat`, `decisions`, `embeddings`, `images`, `responses`, `speech`, `transcriptions` |
| `opencode.ts` | 103 | `opencode` [E: packages/ai/src/providers/opencode.ts:43], `model` | `opencode/` (3): `decisions`, `speech`, `transcriptions` |
| `openrouter.ts` | 221 | `openrouter` [E: packages/ai/src/providers/openrouter.ts:193], `model` | `openrouter/` (5): `decisions`, `embeddings`, `images`, `responses`, `videos` |
| `togetherai.ts` | 21 | `togetherai` [E: packages/ai/src/providers/togetherai.ts:5], `model` | — |
| `typesafe-ai.ts` | 15 | `typesafeAI` [E: packages/ai/src/providers/typesafe-ai.ts:4] | `typesafe-ai/` (1): `decisions` |
| `venice.ts` | 28 | `venice` [E: packages/ai/src/providers/venice.ts:8], `model` | `venice/` (1): `responses` |
| `vercel-ai-gateway.ts` | 236 | `vercelAIGateway` [E: packages/ai/src/providers/vercel-ai-gateway.ts:182], `model` | `vercel-ai-gateway/` (6): `chat`, `decisions`, `embeddings`, `images`, `messages`, `responses` |
| `volcengine.ts` | 15 | `volcengine` [E: packages/ai/src/providers/volcengine.ts:6] | `volcengine/` (1): `videos` |
| `xai.ts` | 41 | `xai` [E: packages/ai/src/providers/xai.ts:18], `model` | `xai/` (3): `images`, `speech`, `videos` |
| `zai-coding-plan.ts` | 33 | `zaiCodingPlan` [E: packages/ai/src/providers/zai-coding-plan.ts:10], `model` | `zai-coding-plan/` (3): `chat`, `messages`, `responses` |
| `zai.ts` | 23 | `zai` [E: packages/ai/src/providers/zai.ts:9], `model` | `zai/` (2): `chat`, `images` |

`packages/ai/src/providers/catalog/` 内含 3 个静态 JSON 目录：`anthropic.json`（键 `messages`）、`openai.json`（键 `responses`、`chat-completions`）、`opencode.json`（含 `chat-completions`、`messages` 等）。

## 3. 133 条生成包完整清单（`@opencode/ai/providers/<spec>`）

| 序号 / Specifier 后缀 | `kind` | 源码行 |
|---|---|---:|
| `alibaba` / `alibaba/chat` / `alibaba/messages` / `alibaba/responses` | `language` | [E: packages/core/src/provider-packages.generated.ts:16] · 23 · 44 · 51 |
| `alibaba/embeddings` · `alibaba/images` | `embedding` · `image` | [E: packages/core/src/provider-packages.generated.ts:30] · 37 |
| `amazon-bedrock` / `amazon-bedrock/mantle` / `mantle/chat` / `mantle/messages` / `mantle/responses` | `language` | [E: packages/core/src/provider-packages.generated.ts:58] · 65 · 72 · 79 · 86 |
| `anthropic` · `anthropic-compatible` | `language` | [E: packages/core/src/provider-packages.generated.ts:93] · 100 |
| `azure` / `azure/chat` / `azure/messages` / `azure/responses` | `language` | [E: packages/core/src/provider-packages.generated.ts:107] · 114 · 142 · 149 |
| `azure/decisions` · `azure/embeddings` · `azure/images` | `decision` · `embedding` · `image` | [E: packages/core/src/provider-packages.generated.ts:121] · 128 · 135 |
| `baseten` · `baseten/decisions` | `language` · `decision` | [E: packages/core/src/provider-packages.generated.ts:156] · 163 |
| `byteplus/videos` | `video` | [E: packages/core/src/provider-packages.generated.ts:170] |
| `cerebras` | `language` | [E: packages/core/src/provider-packages.generated.ts:177] |
| `cloudflare-ai-gateway` · `cloudflare-ai-gateway/decisions` | `language` · `decision` | [E: packages/core/src/provider-packages.generated.ts:184] · 191 |
| `cloudflare-workers-ai` · `cloudflare-workers-ai/decisions` · `cloudflare-workers-ai/images` | `language` · `decision` · `image` | [E: packages/core/src/provider-packages.generated.ts:198] · 205 · 212 |
| `cohere` · `cohere/chat` · `cohere/embeddings` | `language` · `language` · `embedding` | [E: packages/core/src/provider-packages.generated.ts:219] · 226 · 233 |
| `deepgram/transcriptions` | `transcription` | [E: packages/core/src/provider-packages.generated.ts:240] |
| `deepinfra` · `deepinfra/embeddings` · `deepinfra/images` | `language` · `embedding` · `image` | [E: packages/core/src/provider-packages.generated.ts:247] · 254 · 261 |
| `deepseek` | `language` | [E: packages/core/src/provider-packages.generated.ts:268] |
| `digitalocean` · `digitalocean/responses` · `digitalocean/decisions` · `digitalocean/embeddings` · `digitalocean/images` | `language`×2 · `decision` · `embedding` · `image` | [E: packages/core/src/provider-packages.generated.ts:275] · 303 · 282 · 289 · 296 |
| `fireworks` · `fireworks/embeddings` | `language` · `embedding` | [E: packages/core/src/provider-packages.generated.ts:310] · 317 |
| `google` · `google/interactions` · `google/decisions` · `google/embeddings` · `google/images` · `google/interactions-images` · `google/speech` · `google/transcriptions` · `google/videos` | `language`×2 · `decision` · `embedding` · `image`×2 · `speech` · `transcription` · `video` | [E: packages/core/src/provider-packages.generated.ts:324] · 450 · 429 · 436 · 443 · 457 · 464 · 471 · 478 |
| `google-vertex` · `google-vertex-messages` · `chat` · `gemini` · `interactions` · `messages` · `mistral` · `responses` | `language`×8 | [E: packages/core/src/provider-packages.generated.ts:331] · 338 · 345 · 366 · 380 · 394 · 401 · 408 |
| `google-vertex/decisions` · `embeddings` · `images` · `interactions-images` · `speech` · `transcriptions` | `decision` · `embedding` · `image`×2 · `speech` · `transcription` | [E: packages/core/src/provider-packages.generated.ts:352] · 359 · 373 · 387 · 415 · 422 |
| `groq` | `language` | [E: packages/core/src/provider-packages.generated.ts:485] |
| `meta` · `meta/chat` · `meta/messages` · `meta/responses` · `meta/images` · `meta/videos` | `language`×4 · `image` · `video` | [E: packages/core/src/provider-packages.generated.ts:492] · 499 · 513 · 520 · 506 · 527 |
| `minimax` · `minimax/chat` · `minimax/messages` · `minimax/responses` · `minimax/images` · `minimax/videos` | `language`×4 · `image` · `video` | [E: packages/core/src/provider-packages.generated.ts:534] · 541 · 555 · 562 · 548 · 569 |
| `mistral` | `language` | [E: packages/core/src/provider-packages.generated.ts:576] |
| `moonshot` · `moonshot/chat` · `moonshot/messages` · `moonshot/responses` | `language`×4 | [E: packages/core/src/provider-packages.generated.ts:583] · 590 · 597 · 604 |
| `openai` · `openai/chat` · `openai/responses` · `openai/decisions` · `openai/embeddings` · `openai/images` · `openai/speech` · `openai/transcriptions` | `language`×3 · `decision` · `embedding` · `image` · `speech` · `transcription` | [E: packages/core/src/provider-packages.generated.ts:611] · 667 · 695 · 674 · 681 · 688 · 702 · 709 |
| `openai-compatible` · `responses` · `decisions` · `embeddings` · `images` · `speech` · `transcriptions` | `language`×2 · `decision` · `embedding` · `image` · `speech` · `transcription` | [E: packages/core/src/provider-packages.generated.ts:618] · 646 · 625 · 632 · 639 · 653 · 660 |
| `opencode` · `opencode/decisions` · `opencode/speech` · `opencode/transcriptions` | `language` · `decision` · `speech` · `transcription` | [E: packages/core/src/provider-packages.generated.ts:716] · 723 · 730 · 737 |
| `openrouter` · `openrouter/responses` · `openrouter/decisions` · `openrouter/embeddings` · `openrouter/images` · `openrouter/videos` | `language`×2 · `decision` · `embedding` · `image` · `video` | [E: packages/core/src/provider-packages.generated.ts:744] · 772 · 751 · 758 · 765 · 779 |
| `togetherai` | `language` | [E: packages/core/src/provider-packages.generated.ts:786] |
| `typesafe-ai/decisions` | `decision` | [E: packages/core/src/provider-packages.generated.ts:793] |
| `venice` · `venice/responses` | `language`×2 | [E: packages/core/src/provider-packages.generated.ts:800] · 807 |
| `vercel-ai-gateway` · `chat` · `messages` · `responses` · `decisions` · `embeddings` · `images` | `language`×4 · `decision` · `embedding` · `image` | [E: packages/core/src/provider-packages.generated.ts:814] · 821 · 849 · 856 · 828 · 835 · 842 |
| `volcengine/videos` | `video` | [E: packages/core/src/provider-packages.generated.ts:863] |
| `xai` · `xai/images` · `xai/speech` · `xai/videos` | `language` · `image` · `speech` · `video` | [E: packages/core/src/provider-packages.generated.ts:870] · 877 · 884 · 891 |
| `zai` · `zai/chat` · `zai/images` | `language`×2 · `image` | [E: packages/core/src/provider-packages.generated.ts:898] · 933 · 940 |
| `zai-coding-plan` · `chat` · `messages` · `responses` | `language`×4 | [E: packages/core/src/provider-packages.generated.ts:905] · 912 · 919 · 926 |

> 注意：`GENERATED_PROVIDER_PACKAGES` 中 133 条明细按字母序分布在 16–940 行（每项 7 行），`assemblyai`、`cartesia`、`elevenlabs` 有顶层 facade 但未出现在 `GENERATED_PROVIDER_PACKAGES` 中，因为其音频入口由插件直接引用或按需配置。

## Sources

- `packages/ai/src/providers/`（42 个顶层 `.ts`、29 个子目录）
- `packages/ai/src/providers/catalog/`（`anthropic.json`、`openai.json`、`opencode.json`）
- `packages/core/src/provider-packages.generated.ts`

## 相关

- [Provider 目录](../surface/providers/catalog.md)
- [Provider 解析](../surface/providers/resolution.md)
- [LLM 协议适配层](../subsystems/model-layer/llm-protocols.md)
- [`@opencode/ai` 多模态接口](../subsystems/model-layer/ai-multimodal.md)
- [`@opencode/ai` 协议模块目录](./llm-protocol-catalog.md)
- [推理变体表与 Effort 更新机制](./reasoning-variant-tables.md)
