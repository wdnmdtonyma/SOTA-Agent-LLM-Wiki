---
id: ref.ai.model-catalog
title: 模型结构目录(generated)
kind: catalog
tier: T3
pkg: ai
source:
  - packages/ai/src/models.generated.ts
  - packages/ai/src/model-catalog.ts
  - packages/ai/src/providers/amazon-bedrock.models.ts
  - packages/ai/src/providers/ant-ling.models.ts
  - packages/ai/src/providers/anthropic.models.ts
  - packages/ai/src/providers/azure.models.ts
  - packages/ai/src/providers/baseten.models.ts
  - packages/ai/src/providers/cerebras.models.ts
  - packages/ai/src/providers/cloudflare-ai-gateway.models.ts
  - packages/ai/src/providers/cloudflare-workers-ai.models.ts
  - packages/ai/src/providers/deepseek.models.ts
  - packages/ai/src/providers/fireworks.models.ts
  - packages/ai/src/providers/github-copilot.models.ts
  - packages/ai/src/providers/google.models.ts
  - packages/ai/src/providers/google-ai-ultra.models.ts
  - packages/ai/src/providers/google-vertex.models.ts
  - packages/ai/src/providers/groq.models.ts
  - packages/ai/src/providers/huggingface.models.ts
  - packages/ai/src/providers/kimi-coding.models.ts
  - packages/ai/src/providers/meta.models.ts
  - packages/ai/src/providers/minimax.models.ts
  - packages/ai/src/providers/minimax-cn.models.ts
  - packages/ai/src/providers/mistral.models.ts
  - packages/ai/src/providers/moonshotai.models.ts
  - packages/ai/src/providers/moonshotai-cn.models.ts
  - packages/ai/src/providers/nvidia.models.ts
  - packages/ai/src/providers/openai.models.ts
  - packages/ai/src/providers/openai-codex.models.ts
  - packages/ai/src/providers/opencode.models.ts
  - packages/ai/src/providers/opencode-go.models.ts
  - packages/ai/src/providers/openrouter.models.ts
  - packages/ai/src/providers/qwen-token-plan.models.ts
  - packages/ai/src/providers/qwen-token-plan-cn.models.ts
  - packages/ai/src/providers/qwen-token-plan-individual.models.ts
  - packages/ai/src/providers/qwen-token-plan-individual-cn.models.ts
  - packages/ai/src/providers/radius.models.ts
  - packages/ai/src/providers/together.models.ts
  - packages/ai/src/providers/typesafe.models.ts
  - packages/ai/src/providers/vercel-ai-gateway.models.ts
  - packages/ai/src/providers/xai.models.ts
  - packages/ai/src/providers/xiaomi.models.ts
  - packages/ai/src/providers/xiaomi-token-plan-ams.models.ts
  - packages/ai/src/providers/xiaomi-token-plan-cn.models.ts
  - packages/ai/src/providers/xiaomi-token-plan-sgp.models.ts
  - packages/ai/src/providers/zai.models.ts
  - packages/ai/src/providers/zai-coding-cn.models.ts
  - packages/ai/catalog/generate.ts
  - packages/ai/catalog/providers/qwen-token-plan.ts
  - packages/ai/catalog/providers/qwen-token-plan-individual.ts
  - packages/ai/catalog/providers/qwen-token-plan-individual-cn.ts
  - packages/ai/catalog/providers/deepseek.ts
  - packages/ai/catalog/providers/cloudflare-ai-gateway.ts
  - packages/ai/src/types.ts
symbols:
  - MODELS
  - IMAGE_MODELS
  - CLASSIFIER_MODELS
  - Model
related:
  - subsys.ai.model-discovery
  - subsys.ai.model-catalog-publication
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `ref.ai.model-catalog` 记录目标 commit 已提交的 generated model **结构**。完整模型值（name / cost / context / 逐 id 的 `Model.api`）位于 generated、gitignored 的 `src/providers/data/<provider>.json` [I]；本 catalog 只记录 bucket 成员与源码 `packages/ai/catalog/providers/*.ts` 中可直接证明的结构事实。

## 能回答的问题

- 当前提交的 `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` 有哪些 provider bucket?
- 为什么本页不再逐行枚举上千个 model id?
- `qwen-token-plan-individual` 与 `qwen-token-plan-individual-cn` 共用的 committed allowlist 有哪些 id?
- `google-ai-ultra` 为什么在 44 个静态 bucket 里但不在 `builtinProviders()` 里?
- model structure、gitignored JSON values 与远端发布 bundle 分别由哪一层负责?

## 证据边界

目标 commit 提交了 **44** 个 provider structural shard（相对 `b9ab918c62` 新增 `google-ai-ultra.models.ts` 与 `qwen-token-plan-individual-cn.models.ts`）。每个 shard 导入 `./data/<provider>.json` 并分别调用 `flattenChatModelCatalog` / `flattenImageModelCatalog` / `flattenClassifierModelCatalog`；实际 id/api/cost 等值不在 git tree [E: packages/ai/src/providers/qwen-token-plan-individual.models.ts:4] [E: packages/ai/src/providers/qwen-token-plan-individual.models.ts:8] [E: packages/ai/src/providers/amazon-bedrock.models.ts:4] [E: packages/ai/src/providers/amazon-bedrock.models.ts:8] [E: packages/ai/src/model-catalog.ts:62] [E: packages/ai/src/model-catalog.ts:69] [E: packages/ai/src/model-catalog.ts:76]。

`models.generated.ts` 把这 44 个 shard 聚合为并行的 `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS`，其中包含 `qwen-token-plan-individual`、`qwen-token-plan-individual-cn` 与 `google-ai-ultra` [E: packages/ai/src/models.generated.ts:35] [E: packages/ai/src/models.generated.ts:81] [E: packages/ai/src/models.generated.ts:62] [E: packages/ai/src/models.generated.ts:126] [E: packages/ai/src/models.generated.ts:141] [E: packages/ai/src/models.generated.ts:233]。同一 upstream id 可按 chat/image/classifier 分行。

模型生成器已从旧 `packages/ai/scripts/generate-models.ts` 迁入模块化 `packages/ai/catalog/`：`packages/ai/catalog/generate.ts` 先在暂存目录写出并校验 gitignored `src/providers/data/*.json`，再写 structural `.models.ts` 与 `models.generated.ts`，最后原子替换 `src/providers/data/` [E: packages/ai/catalog/generate.ts:200] [E: packages/ai/catalog/generate.ts:203] [E: packages/ai/catalog/generate.ts:210] [E: packages/ai/catalog/generate.ts:245]。因此 checkout 可复现的是 **44 个 bucket 结构**，不是 flattened model 总数。

`tools/generate-model-catalog.mjs` 按 `flattenChatModelCatalog` shard + `packages/ai/catalog/providers/*.ts` 硬编码定义生成本页。[I]

## Provider 覆盖摘要

| provider | structural shard | MODELS value bucket | committed per-model ids |
|---|---|---|---|
| `amazon-bedrock` | `packages/ai/src/providers/amazon-bedrock.models.ts` | [E: packages/ai/src/models.generated.ts:95] | gitignored JSON only [I] |
| `ant-ling` | `packages/ai/src/providers/ant-ling.models.ts` | [E: packages/ai/src/models.generated.ts:96] | gitignored JSON only [I] |
| `anthropic` | `packages/ai/src/providers/anthropic.models.ts` | [E: packages/ai/src/models.generated.ts:97] | gitignored JSON only [I] |
| `azure` | `packages/ai/src/providers/azure.models.ts` | [E: packages/ai/src/models.generated.ts:98] | gitignored JSON only [I] |
| `baseten` | `packages/ai/src/providers/baseten.models.ts` | [E: packages/ai/src/models.generated.ts:99] | gitignored JSON only [I] |
| `cerebras` | `packages/ai/src/providers/cerebras.models.ts` | [E: packages/ai/src/models.generated.ts:100] | gitignored JSON only [I] |
| `cloudflare-ai-gateway` | `packages/ai/src/providers/cloudflare-ai-gateway.models.ts` | [E: packages/ai/src/models.generated.ts:101] | gitignored JSON only [I] |
| `cloudflare-workers-ai` | `packages/ai/src/providers/cloudflare-workers-ai.models.ts` | [E: packages/ai/src/models.generated.ts:102] | gitignored JSON only [I] |
| `deepseek` | `packages/ai/src/providers/deepseek.models.ts` | [E: packages/ai/src/models.generated.ts:103] | gitignored JSON only [I] |
| `fireworks` | `packages/ai/src/providers/fireworks.models.ts` | [E: packages/ai/src/models.generated.ts:104] | gitignored JSON only [I] |
| `github-copilot` | `packages/ai/src/providers/github-copilot.models.ts` | [E: packages/ai/src/models.generated.ts:105] | gitignored JSON only [I] |
| `google` | `packages/ai/src/providers/google.models.ts` | [E: packages/ai/src/models.generated.ts:106] | gitignored JSON only [I] |
| `google-ai-ultra` | `packages/ai/src/providers/google-ai-ultra.models.ts` | [E: packages/ai/src/models.generated.ts:107] | gitignored JSON only（不在 `builtinProviders()` 内，见 `subsys.ai.google-interactions`）[I] |
| `google-vertex` | `packages/ai/src/providers/google-vertex.models.ts` | [E: packages/ai/src/models.generated.ts:108] | gitignored JSON only [I] |
| `groq` | `packages/ai/src/providers/groq.models.ts` | [E: packages/ai/src/models.generated.ts:109] | gitignored JSON only [I] |
| `huggingface` | `packages/ai/src/providers/huggingface.models.ts` | [E: packages/ai/src/models.generated.ts:110] | gitignored JSON only [I] |
| `kimi-coding` | `packages/ai/src/providers/kimi-coding.models.ts` | [E: packages/ai/src/models.generated.ts:111] | gitignored JSON only [I] |
| `meta` | `packages/ai/src/providers/meta.models.ts` | [E: packages/ai/src/models.generated.ts:112] | gitignored JSON only [I] |
| `minimax` | `packages/ai/src/providers/minimax.models.ts` | [E: packages/ai/src/models.generated.ts:113] | gitignored JSON only [I] |
| `minimax-cn` | `packages/ai/src/providers/minimax-cn.models.ts` | [E: packages/ai/src/models.generated.ts:114] | gitignored JSON only [I] |
| `mistral` | `packages/ai/src/providers/mistral.models.ts` | [E: packages/ai/src/models.generated.ts:115] | gitignored JSON only [I] |
| `moonshotai` | `packages/ai/src/providers/moonshotai.models.ts` | [E: packages/ai/src/models.generated.ts:116] | gitignored JSON only [I] |
| `moonshotai-cn` | `packages/ai/src/providers/moonshotai-cn.models.ts` | [E: packages/ai/src/models.generated.ts:117] | gitignored JSON only [I] |
| `nvidia` | `packages/ai/src/providers/nvidia.models.ts` | [E: packages/ai/src/models.generated.ts:118] | gitignored JSON only [I] |
| `openai` | `packages/ai/src/providers/openai.models.ts` | [E: packages/ai/src/models.generated.ts:119] | gitignored JSON only [I] |
| `openai-codex` | `packages/ai/src/providers/openai-codex.models.ts` | [E: packages/ai/src/models.generated.ts:120] | gitignored JSON only [I] |
| `opencode` | `packages/ai/src/providers/opencode.models.ts` | [E: packages/ai/src/models.generated.ts:121] | gitignored JSON only [I] |
| `opencode-go` | `packages/ai/src/providers/opencode-go.models.ts` | [E: packages/ai/src/models.generated.ts:122] | gitignored JSON only [I] |
| `openrouter` | `packages/ai/src/providers/openrouter.models.ts` | [E: packages/ai/src/models.generated.ts:123] | gitignored JSON only [I] |
| `qwen-token-plan` | `packages/ai/src/providers/qwen-token-plan.models.ts` | [E: packages/ai/src/models.generated.ts:124] | gitignored JSON only [I] |
| `qwen-token-plan-cn` | `packages/ai/src/providers/qwen-token-plan-cn.models.ts` | [E: packages/ai/src/models.generated.ts:125] | gitignored JSON only [I] |
| `qwen-token-plan-individual` | `packages/ai/src/providers/qwen-token-plan-individual.models.ts` | [E: packages/ai/src/models.generated.ts:126] | generator allowlist 13 ids（见下表） [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `qwen-token-plan-individual-cn` | `packages/ai/src/providers/qwen-token-plan-individual-cn.models.ts` | [E: packages/ai/src/models.generated.ts:127] | 复用 `INDIVIDUAL_MODEL_IDS` 13 ids（见下表） [E: packages/ai/catalog/providers/qwen-token-plan-individual-cn.ts:8] |
| `radius` | `packages/ai/src/providers/radius.models.ts` | [E: packages/ai/src/models.generated.ts:128] | gitignored JSON only [I] |
| `together` | `packages/ai/src/providers/together.models.ts` | [E: packages/ai/src/models.generated.ts:129] | gitignored JSON only [I] |
| `typesafe` | `packages/ai/src/providers/typesafe.models.ts` | [E: packages/ai/src/models.generated.ts:130] | gitignored JSON only [I] |
| `vercel-ai-gateway` | `packages/ai/src/providers/vercel-ai-gateway.models.ts` | [E: packages/ai/src/models.generated.ts:131] | gitignored JSON only [I] |
| `xai` | `packages/ai/src/providers/xai.models.ts` | [E: packages/ai/src/models.generated.ts:132] | gitignored JSON only [I] |
| `xiaomi` | `packages/ai/src/providers/xiaomi.models.ts` | [E: packages/ai/src/models.generated.ts:133] | gitignored JSON only [I] |
| `xiaomi-token-plan-ams` | `packages/ai/src/providers/xiaomi-token-plan-ams.models.ts` | [E: packages/ai/src/models.generated.ts:134] | gitignored JSON only [I] |
| `xiaomi-token-plan-cn` | `packages/ai/src/providers/xiaomi-token-plan-cn.models.ts` | [E: packages/ai/src/models.generated.ts:135] | gitignored JSON only [I] |
| `xiaomi-token-plan-sgp` | `packages/ai/src/providers/xiaomi-token-plan-sgp.models.ts` | [E: packages/ai/src/models.generated.ts:136] | gitignored JSON only [I] |
| `zai` | `packages/ai/src/providers/zai.models.ts` | [E: packages/ai/src/models.generated.ts:137] | gitignored JSON only [I] |
| `zai-coding-cn` | `packages/ai/src/providers/zai-coding-cn.models.ts` | [E: packages/ai/src/models.generated.ts:138] | gitignored JSON only [I] |

共 44 个 structural provider bucket。

## 本轮可从源码证明的 model id

`qwen-token-plan-individual`（国际）与 `qwen-token-plan-individual-cn`（中国）共用 `INDIVIDUAL_MODEL_IDS` allowlist（共 13 个 id），经 `qwenTokenPlanModels()` 固定 `api: "openai-completions"` 并启用 `skipDeprecated: true` 过滤已废弃条目 [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:26] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:27] [E: packages/ai/catalog/providers/qwen-token-plan-individual-cn.ts:7] [E: packages/ai/catalog/providers/qwen-token-plan-individual-cn.ts:8] [E: packages/ai/catalog/providers/qwen-token-plan.ts:31] [E: packages/ai/catalog/providers/qwen-token-plan.ts:36]。最终 JSON 是否包含这 13 个 id 仍取决于生成时的远端 catalog，因此下表是 **generator allowlist**，不是 gitignored JSON 的 membership 证明 [I]。

| id | provider | api/wire | committed evidence |
|---|---|---|---|
| `deepseek-v4-flash-0731` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:10] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `deepseek-v4-pro` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:11] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `deepseek-v4-pro-0813` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:12] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `deepseek-v4.1-flash` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:13] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `deepseek-v4.1-flash-1017` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:14] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `glm-5.2` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:15] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `glm-5.3` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:16] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `qwen3.6-flash` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:17] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `qwen3.7-max` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:18] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `qwen3.7-plus` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:19] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `qwen3.8-flash` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:20] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `qwen3.8-max` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:21] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |
| `qwen4-max` | `qwen-token-plan-individual` / `qwen-token-plan-individual-cn` | `openai-completions` | [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:22] [E: packages/ai/catalog/providers/qwen-token-plan-individual.ts:9] |

DeepSeek 官方 bucket 在 `packages/ai/catalog/providers/deepseek.ts` 硬编码两条 V4 行，不依赖外部 catalog：`deepseek-flash`（DeepSeek V4.1 Flash，`openai-completions`，`input: ["text", "image"]`）与 `deepseek-v4-pro`（`openai-completions`） [E: packages/ai/catalog/providers/deepseek.ts:10] [E: packages/ai/catalog/providers/deepseek.ts:11] [E: packages/ai/catalog/providers/deepseek.ts:12] [E: packages/ai/catalog/providers/deepseek.ts:17] [E: packages/ai/catalog/providers/deepseek.ts:24] [E: packages/ai/catalog/providers/deepseek.ts:26]。

`cloudflare-ai-gateway` bucket 在 `packages/ai/catalog/providers/cloudflare-ai-gateway.ts` 将 `openai/*` 路由到 `openai-responses`、`anthropic/*` 路由到 `anthropic-messages`、`workers-ai/*` 保持 `openai-completions` 并补镜像 `cloudflare-workers-ai`（前缀 `workers-ai/${model.id}`）以防上游偶发丢项；具体 id 仍在 gitignored JSON [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:16] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:27] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:41] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:60] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:61] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:65] [I]。

## 设计动机与 gotcha

- `*.models.ts` 是 TypeScript structure/type surface，不是完整 metadata snapshot；把发布 bundle 的逐 id 表硬写进 wiki 会冒充当前 checkout 可核的 `[E]`。[I]
- structural shard 的 bucket count（44）是静态 checkout 可复现的数量，且大于 `builtinProviders()` 的 runtime factory 数（43），因为 `google-ai-ultra` 需要应用自行传入 OAuth client 才会注册。[I]
- `MODELS` / `IMAGE_MODELS` / `CLASSIFIER_MODELS` 提供 typed built-in catalog aggregation；运行时 dynamic refresh 与远端 overlay 属于 `subsys.ai.model-discovery`，不由本引用页展开。[I]

## Sources

- packages/ai/src/models.generated.ts
- packages/ai/src/model-catalog.ts
- packages/ai/src/providers/amazon-bedrock.models.ts
- packages/ai/src/providers/ant-ling.models.ts
- packages/ai/src/providers/anthropic.models.ts
- packages/ai/src/providers/azure.models.ts
- packages/ai/src/providers/baseten.models.ts
- packages/ai/src/providers/cerebras.models.ts
- packages/ai/src/providers/cloudflare-ai-gateway.models.ts
- packages/ai/src/providers/cloudflare-workers-ai.models.ts
- packages/ai/src/providers/deepseek.models.ts
- packages/ai/src/providers/fireworks.models.ts
- packages/ai/src/providers/github-copilot.models.ts
- packages/ai/src/providers/google.models.ts
- packages/ai/src/providers/google-ai-ultra.models.ts
- packages/ai/src/providers/google-vertex.models.ts
- packages/ai/src/providers/groq.models.ts
- packages/ai/src/providers/huggingface.models.ts
- packages/ai/src/providers/kimi-coding.models.ts
- packages/ai/src/providers/meta.models.ts
- packages/ai/src/providers/minimax.models.ts
- packages/ai/src/providers/minimax-cn.models.ts
- packages/ai/src/providers/mistral.models.ts
- packages/ai/src/providers/moonshotai.models.ts
- packages/ai/src/providers/moonshotai-cn.models.ts
- packages/ai/src/providers/nvidia.models.ts
- packages/ai/src/providers/openai.models.ts
- packages/ai/src/providers/openai-codex.models.ts
- packages/ai/src/providers/opencode.models.ts
- packages/ai/src/providers/opencode-go.models.ts
- packages/ai/src/providers/openrouter.models.ts
- packages/ai/src/providers/qwen-token-plan.models.ts
- packages/ai/src/providers/qwen-token-plan-cn.models.ts
- packages/ai/src/providers/qwen-token-plan-individual.models.ts
- packages/ai/src/providers/qwen-token-plan-individual-cn.models.ts
- packages/ai/src/providers/radius.models.ts
- packages/ai/src/providers/together.models.ts
- packages/ai/src/providers/typesafe.models.ts
- packages/ai/src/providers/vercel-ai-gateway.models.ts
- packages/ai/src/providers/xai.models.ts
- packages/ai/src/providers/xiaomi.models.ts
- packages/ai/src/providers/xiaomi-token-plan-ams.models.ts
- packages/ai/src/providers/xiaomi-token-plan-cn.models.ts
- packages/ai/src/providers/xiaomi-token-plan-sgp.models.ts
- packages/ai/src/providers/zai.models.ts
- packages/ai/src/providers/zai-coding-cn.models.ts
- packages/ai/catalog/generate.ts
- packages/ai/catalog/providers/qwen-token-plan.ts
- packages/ai/catalog/providers/qwen-token-plan-individual.ts
- packages/ai/catalog/providers/qwen-token-plan-individual-cn.ts
- packages/ai/catalog/providers/deepseek.ts
- packages/ai/catalog/providers/cloudflare-ai-gateway.ts
- packages/ai/src/types.ts

## 相关

- [subsys.ai.model-discovery](../subsystems/ai/model-discovery.md): provider catalog 装配、查询与动态刷新。
- [subsys.ai.model-catalog-publication](../subsystems/ai/model-catalog-publication.md): JSON bundle 生成、校验、版本化发布与 CI 门控。
