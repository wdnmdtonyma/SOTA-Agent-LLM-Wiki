---
id: subsys.ai.cloudflare-gateway-binding
title: Cloudflare Workers AI binding fetch
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/cloudflare-ai-binding.ts
  - packages/ai/test/cloudflare-ai-binding.test.ts
  - packages/ai/src/providers/cloudflare-auth.ts
  - packages/ai/src/providers/cloudflare-ai-gateway.ts
  - packages/ai/src/providers/cloudflare-stream.ts
  - packages/ai/catalog/providers/cloudflare-ai-gateway.ts
  - packages/ai/src/api/cloudflare.ts
  - packages/ai/src/api/openai-completions.ts
  - packages/ai/src/api/anthropic-messages.ts
  - packages/ai/src/compat.ts
  - packages/ai/src/types.ts
  - packages/ai/package.json
  - packages/ai/CHANGELOG.md
  - packages/coding-agent/CHANGELOG.md
symbols:
  - createAiBindingFetch
  - CLOUDFLARE_GATEWAY_BINDING_AUTH_SENTINEL
  - AiBinding
related:
  - subsys.ai.auth-resolution
  - subsys.ai.openai-completions
  - subsys.ai.openai-responses
  - subsys.ai.anthropic-messages
  - subsys.ai.provider-registry
  - surface.providers.auth
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.cloudflare-gateway-binding` 覆盖 `createAiBindingFetch(binding)`：一个把请求原样交给 Workers AI binding `env.AI.fetch()` 的 `FetchFunction`，不再把 HTTPS gateway URL 翻译成 `gateway().run()`。节点 id 保留旧名，实现文件是 `cloudflare-ai-binding.ts`；`cloudflare-ai-gateway` 的 `workers-ai/*` catalog 规则已迁入 `packages/ai/catalog/providers/cloudflare-ai-gateway.ts`。

## 能回答的问题

- `createAiBindingFetch()` 对 URL / method / headers / body 做什么？
- 为什么还要传 `cf-aig-authorization: Bearer cloudflare-gateway-binding`？
- 缺 `fetch()` 的 binding 在什么时候失败？
- 这个 shim 和 `cloudflareAIGatewayAuth()` / `cloudflare-ai-gateway` provider 的边界在哪？
- `pi-ai` 默认入口会不会导出或自动装配这个 fetch？
- `catalog/providers/cloudflare-ai-gateway.ts` 如何写入 `workers-ai/*` Completions passthrough？

## 职责边界

pi 的 Cloudflare AI Gateway **默认运输仍是 HTTPS**：`gateway.ai.cloudflare.com/v1/{account}/{gateway}/{provider}/...`（常量在 `api/cloudflare.ts`），需要 Cloudflare API token [E: packages/ai/src/api/cloudflare.ts:10] [E: packages/ai/src/api/cloudflare.ts:14] [E: packages/ai/src/api/cloudflare.ts:18]。

`createAiBindingFetch(binding)` 返回的是 **plain binding fetch**：构造时检查 `binding.fetch` 是函数，然后 `bind` 后原样转发 `(input, init)`，不改写、不缓冲、不重编码 method、headers、query string 与 body stream [E: packages/ai/src/api/cloudflare-ai-binding.ts:80] [E: packages/ai/src/api/cloudflare-ai-binding.ts:83] [E: packages/ai/src/api/cloudflare-ai-binding.ts:88]。旧符号 `createGatewayBindingFetch` 已删除 [E: packages/ai/CHANGELOG.md:652]。

本模块不依赖 `@cloudflare/workers-types` [I]；`AiBinding` 是 structural type，`aiGatewayLogId: string | null` 钉住真实 `Ai` binding，`fetch` 标为 optional（构造时做运行时检查）[E: packages/ai/src/api/cloudflare-ai-binding.ts:42] [E: packages/ai/src/api/cloudflare-ai-binding.ts:43] [E: packages/ai/src/api/cloudflare-ai-binding.ts:44]。

`createAiBindingFetch` 不在 `packages/ai/src/index.ts` 中导出；调用方经 `package.json` 的 `./api/*` export 引入 `@earendil-works/pi-ai/api/cloudflare-ai-binding`，再传入 `ProviderRequestOptions.fetch` [E: packages/ai/package.json:33] [E: packages/ai/src/types.ts:177]。`cloudflare-ai-gateway` provider 与 `cloudflareAIGatewayAuth()` 均不引用该模块 [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:11] [E: packages/ai/src/providers/cloudflare-auth.ts:74]。

本仓库测试仅使用 fake `binding.fetch()`，没有 Cloudflare Workers runtime 实测证明 [E: packages/ai/test/cloudflare-ai-binding.test.ts:25] [U]。

## 关键文件

- `packages/ai/src/api/cloudflare-ai-binding.ts`: 权威实现 `createAiBindingFetch`、sentinel、`AiBinding` 与构造期 `fetch()` 检查 [E: packages/ai/src/api/cloudflare-ai-binding.ts:57] [E: packages/ai/src/api/cloudflare-ai-binding.ts:80]。
- `packages/ai/test/cloudflare-ai-binding.test.ts`: passthrough identity、构造期拒绝与 OpenAI Completions null-auth 组合 [E: packages/ai/test/cloudflare-ai-binding.test.ts:38] [E: packages/ai/test/cloudflare-ai-binding.test.ts:60] [E: packages/ai/test/cloudflare-ai-binding.test.ts:67] [E: packages/ai/test/cloudflare-ai-binding.test.ts:95]。
- `packages/ai/src/api/cloudflare.ts`: Workers AI 与 AI Gateway 的 HTTPS base URL 模板 [E: packages/ai/src/api/cloudflare.ts:2] [E: packages/ai/src/api/cloudflare.ts:6] [E: packages/ai/src/api/cloudflare.ts:10]。
- `packages/ai/src/providers/cloudflare-auth.ts`: `cloudflareAIGatewayAuth()` 解析 `CLOUDFLARE_API_KEY` + account + gateway id 并写出 `cf-aig-authorization: Bearer ${apiKey}` [E: packages/ai/src/providers/cloudflare-auth.ts:74] [E: packages/ai/src/providers/cloudflare-auth.ts:88] [E: packages/ai/src/providers/cloudflare-auth.ts:93]。
- `packages/ai/src/providers/cloudflare-ai-gateway.ts`: 固定挂 `anthropic-messages`、`openai-completions`、`openai-responses` 三条 `cloudflareStreams()` [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:11] [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:22] [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:23] [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:24]。
- `packages/ai/catalog/providers/cloudflare-ai-gateway.ts`: 将 `workers-ai` 上游路由为 `openai-completions` + `workers-ai/${modelId}` 并镜像 `cloudflare-workers-ai` 补齐缺失行 [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:41] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:59] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:62] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:65]。

## 数据模型

`createAiBindingFetch` 只收一个 `AiBinding`，无 `baseUrl` / `gateway` 选项 [E: packages/ai/src/api/cloudflare-ai-binding.ts:80]。

| 字段 | 含义 |
| --- | --- |
| `aiGatewayLogId` | 钉住 `Ai` binding 的特征成员，避免误收任意 `{ fetch }` 对象 |
| `fetch?` | 运行时必有；类型上 optional，构造时检查 |

[E: packages/ai/src/api/cloudflare-ai-binding.ts:43] [E: packages/ai/src/api/cloudflare-ai-binding.ts:44]

`CLOUDFLARE_GATEWAY_BINDING_AUTH_SENTINEL` 字面量为 `"cloudflare-gateway-binding"` [E: packages/ai/src/api/cloudflare-ai-binding.ts:57]。它不是平台 token：Completions 的 `getClientApiKey()` 接受 `apiKey`、`authorization` 或 `cf-aig-authorization`（单独 `x-api-key` 会抛错）；Anthropic `assertRequestAuth()` 也接受 `cf-aig-authorization` [E: packages/ai/src/api/openai-completions.ts:109] [E: packages/ai/src/api/openai-completions.ts:111] [E: packages/ai/src/api/anthropic-messages.ts:573]。shim 不剥离任何 header [E: packages/ai/test/cloudflare-ai-binding.test.ts:56]。

## 控制流

1. `createAiBindingFetch()` 若 `typeof binding.fetch !== "function"` 立即抛 `TypeError`（构造期失败，非首次请求时）[E: packages/ai/src/api/cloudflare-ai-binding.ts:83] [E: packages/ai/test/cloudflare-ai-binding.test.ts:67]。
2. `const bindingFetch = binding.fetch.bind(binding)` 后返回 `(input, init) => bindingFetch(input, init)` [E: packages/ai/src/api/cloudflare-ai-binding.ts:88]。
3. `Response` 原样交回（`expect(response).toBe(bindingResponse)`）[E: packages/ai/test/cloudflare-ai-binding.test.ts:60]。

样例 URL（由调用方写入 model `baseUrl`，shim 不改写 URL）：

| 请求 URL | 到达 `binding.fetch` 的 URL |
| --- | --- |
| `https://workers-binding.ai/ai-gateway/gateways/my-gateway/anthropic/v1/messages?beta=true` | 原样 |
| `https://workers-binding.ai/ai-gateway/gateways/my-gateway/openai/chat/completions` | 原样 |

[E: packages/ai/test/cloudflare-ai-binding.test.ts:11] [E: packages/ai/test/cloudflare-ai-binding.test.ts:95]

## Auth sentinel 与 HTTPS auth 的边界

HTTPS `cloudflare-ai-gateway` 路径中，`cloudflareAIGatewayAuth().resolve()` 同时要求 `CLOUDFLARE_API_KEY`、`CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_GATEWAY_ID`，写出 `cf-aig-authorization: Bearer ${resolved.apiKey}` 并把 `Authorization` 与 `x-api-key` 置 `null` 以删除 SDK 占位头 [E: packages/ai/src/providers/cloudflare-auth.ts:88] [E: packages/ai/src/providers/cloudflare-auth.ts:93] [E: packages/ai/src/providers/cloudflare-auth.ts:94]。

Binding 测试同样传递 `Authorization: null`、`x-api-key: null` 与 sentinel `cf-aig-authorization`，到达 `binding.fetch` 时占位头被 SDK 删除而 sentinel 保留 [E: packages/ai/test/cloudflare-ai-binding.test.ts:95] [E: packages/ai/test/cloudflare-ai-binding.test.ts:97] [E: packages/ai/test/cloudflare-ai-binding.test.ts:108] [E: packages/ai/test/cloudflare-ai-binding.test.ts:109]。

`compat.ts` 的 `hasResolvedCloudflareAuth()` 认可字符串型 `headers["cf-aig-authorization"]`，因此 sentinel header 也能通过 compat 层鉴权检查 [E: packages/ai/src/compat.ts:240] [E: packages/ai/src/compat.ts:266] [E: packages/ai/src/compat.ts:292]。`cloudflareStreams()` 仅替换 `{CLOUDFLARE_ACCOUNT_ID}` / `{CLOUDFLARE_GATEWAY_ID}` 占位符，不选择 fetch 实现 [E: packages/ai/src/providers/cloudflare-stream.ts:12] [E: packages/ai/src/providers/cloudflare-stream.ts:13] [E: packages/ai/src/providers/cloudflare-stream.ts:21]。

## 设计动机与权衡

现行 Workers AI binding `fetch()` 已直接接受与 HTTPS 同形的 `workers-binding.ai` URL，因此移除旧 `createGatewayBindingFetch()` 的 URL 翻译与 JSON-only `gateway().run()` 包装，只保留结构类型和构造期校验 [E: packages/ai/src/api/cloudflare-ai-binding.ts:80] [E: packages/ai/CHANGELOG.md:652]。

## Gotcha

- 调用方须自行把 model `baseUrl` 配为 `https://workers-binding.ai/ai-gateway/gateways/${gateway}/...`；shim 不改写 `gateway.ai.cloudflare.com/...` [E: packages/ai/src/api/cloudflare-ai-binding.ts:80]。
- `pi-coding-agent` 源码未引用 `createAiBindingFetch`；其 `CHANGELOG.md` 仍保留旧名 `createGatewayBindingFetch` 的历史条目 [E: packages/coding-agent/CHANGELOG.md:1556] [U]。
- “无需 API token” 仅指 Worker 内已持有 `env.AI` binding 并显式注入该 fetch 的调用方；默认 `cloudflare-ai-gateway` provider 仍走 HTTPS + `CLOUDFLARE_API_KEY` [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:19] [E: packages/ai/src/providers/cloudflare-auth.ts:37]。

## 跨包边界

[subsys.ai.auth-resolution](auth-resolution.md) / [surface.providers.auth](../../surface/providers/auth.md) 覆盖 HTTPS `cloudflareAIGatewayAuth()`；[subsys.ai.openai-completions](openai-completions.md)、[subsys.ai.openai-responses](openai-responses.md)、[subsys.ai.anthropic-messages](anthropic-messages.md) 是三条被替换传输层的 wire。

## Catalog `workers-ai/*` passthrough

`packages/ai/catalog/providers/cloudflare-ai-gateway.ts`（取代已删除的 `packages/ai/scripts/generate-models.ts`）按 upstream 分流：`openai` → `openai-responses`（`OPENAI_STANDARD_COSTS` 长上下文定价），`anthropic` → `anthropic-messages`（点号转短横线 + `sendSessionAffinityHeaders: true`），`workers-ai` → `openai-completions` + `CLOUDFLARE_AI_GATEWAY_COMPAT_BASE_URL` + `sendSessionAffinityHeaders: true` [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:16] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:19] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:27] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:32] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:41] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:42]。

当 models.dev 的 gateway 列表省略部分 `workers-ai/*` 模型时，`models()` 会镜像 `cloudflare-workers-ai` 源中尚未出现的条目，以 `workers-ai/${model.id}` 补齐 [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:59] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:62] [E: packages/ai/catalog/providers/cloudflare-ai-gateway.ts:65]。`cloudflareAIGatewayProvider()` 也因此显式固定三条 `api` map，防止上游临时下线 `workers-ai/*` 时拒绝注册 [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:16] [E: packages/ai/src/providers/cloudflare-ai-gateway.ts:23]。

## Sources

- packages/ai/src/api/cloudflare-ai-binding.ts
- packages/ai/test/cloudflare-ai-binding.test.ts
- packages/ai/src/providers/cloudflare-auth.ts
- packages/ai/src/providers/cloudflare-ai-gateway.ts
- packages/ai/src/providers/cloudflare-stream.ts
- packages/ai/catalog/providers/cloudflare-ai-gateway.ts
- packages/ai/src/api/cloudflare.ts
- packages/ai/src/api/openai-completions.ts
- packages/ai/src/api/anthropic-messages.ts
- packages/ai/src/compat.ts
- packages/ai/src/types.ts
- packages/ai/package.json
- packages/ai/CHANGELOG.md
- packages/coding-agent/CHANGELOG.md

## 相关

- [subsys.ai.auth-resolution](auth-resolution.md): HTTPS 路径 Cloudflare API key / env 解析顺序。
- [subsys.ai.openai-completions](openai-completions.md): Completions wire；识别 `cf-aig-authorization`。
- [subsys.ai.openai-responses](openai-responses.md): Responses wire。
- [subsys.ai.anthropic-messages](anthropic-messages.md): Anthropic wire；`assertRequestAuth()` 接受 `cf-aig-authorization`。
- [subsys.ai.provider-registry](provider-registry.md): `cloudflareAIGatewayProvider()` 是 HTTPS builtin provider。
- [surface.providers.auth](../../surface/providers/auth.md): 用户可见的 Cloudflare 登录 / env 入口。
