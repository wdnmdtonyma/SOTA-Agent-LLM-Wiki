---
id: subsys.ai.google-interactions
title: Google Interactions 协议与 AI Ultra 订阅 provider
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/google-interactions.ts
  - packages/ai/src/api/google-interactions.lazy.ts
  - packages/ai/src/api/google-interactions-errors.ts
  - packages/ai/src/providers/google-ai-ultra.ts
  - packages/ai/src/providers/google-ai-ultra.models.ts
  - packages/ai/src/auth/oauth/google-ai-ultra.ts
  - packages/ai/src/auth/oauth/load.ts
  - packages/ai/src/providers/all.ts
  - packages/ai/catalog/providers/google-ai-ultra.ts
  - packages/ai/src/types.ts
symbols:
  - googleInteractionsApi
  - googleAiUltraProvider
  - GoogleAiUltraClient
  - createGoogleAiUltraOAuth
  - classifyGoogleInteractionsError
  - GoogleInteractionsOptions
related:
  - subsys.ai.provider-registry
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.auth-resolution
  - subsys.ai.constrained-sampling
  - ref.ai.wire-protocol-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.google-interactions` 描述 `pi-ai` 的无状态 Google Interactions 协议（`KnownApi` 成员 `"google-interactions"`）及其订阅制载体 `googleAiUltraProvider(client)`：每次请求向 `POST <baseUrl>/interactions:createPerUserQuota` 发送 `store: false` 的完整 step transcript，消费 `step.start` / `step.delta` / `step.stop` 与 `interaction.completed` SSE 流。该 provider 不在 `builtinProviders()` 内，由宿主应用传入自有 Google Desktop OAuth client 后显式注册。

## 能回答的问题

- `"google-interactions"` 与 `google-generative-ai` / `google-vertex` 的 wire 协议和鉴权边界有何不同？
- 为什么 `googleAiUltraProvider(client)` 有静态 `*.models.ts` 分片，却不进入 `builtinProviders()`？
- Google AI Ultra OAuth 登录为什么需要 PKCE + DPoP（RFC 9449），而模型推理请求又如何使用 access token？
- `StepConverter` 怎样处理 `thought_signature`、切换模型后的 `SKIP_THOUGHT_SIGNATURE` 以及中断的 SSE 流？
- `classifyGoogleInteractionsError()` 如何区分可重试的每分钟 429 与不可重试的月度额度耗尽 / 非套餐模型？

## 职责边界

`"google-interactions"` 是 `KnownApi` 11 个成员之一，对应 `GoogleInteractionsOptions`（含 `toolChoice` 与 `thinkingLevel`）[E: packages/ai/src/types.ts:77] [E: packages/ai/src/types.ts:315] [E: packages/ai/src/api/google-interactions.ts:46]。懒加载入口 `googleInteractionsApi()` 经 `lazyApi()` 首次调用时动态导入实现模块 [E: packages/ai/src/api/google-interactions.lazy.ts:4]。

`googleAiUltraProvider(client)` 由 `packages/ai/src/providers/all.ts` 单独再导出，**不包含在** `builtinProviders()` 的 43 个 factory 列表中：Google 要求每个应用单独注册并获批自己的 `Desktop app` OAuth client（`GoogleAiUltraClient` 含 `clientId` / `clientSecret`），`pi-ai` 不内置共享 client [E: packages/ai/src/providers/all.ts:49] [E: packages/ai/src/providers/all.ts:135] [E: packages/ai/src/providers/google-ai-ultra.ts:14] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:24]。

该 provider 固定使用 `id: "google-ai-ultra"`、`baseUrl: "https://generativelanguage.googleapis.com/v1beta"`，auth 仅含 `lazyOAuth`（`isSubscription: true`），模型来自静态生成的 `GOOGLE_AI_ULTRA_MODELS` [E: packages/ai/src/providers/google-ai-ultra.ts:15] [E: packages/ai/src/providers/google-ai-ultra.ts:18] [E: packages/ai/src/providers/google-ai-ultra.ts:20] [E: packages/ai/src/providers/google-ai-ultra.ts:28]。由于 Ultra 套餐没有 model list 接口，catalog 定义文件固定了 5 个模型（均 `contextWindow: 1048576`、`maxTokens: 65536`、`cost` 全 0、请求上限 100 MB / 3,600 图）：`gemini-helium`、`gemini-4-hydrogen`、`gemini-4-neon`、`gemini-4-carbon`、`gemini-3.5-flash-lite` [E: packages/ai/catalog/providers/google-ai-ultra.ts:46] [E: packages/ai/catalog/providers/google-ai-ultra.ts:47] [E: packages/ai/catalog/providers/google-ai-ultra.ts:48] [E: packages/ai/catalog/providers/google-ai-ultra.ts:49] [E: packages/ai/catalog/providers/google-ai-ultra.ts:50] [E: packages/ai/catalog/providers/google-ai-ultra.ts:68] [E: packages/ai/catalog/providers/google-ai-ultra.ts:75]。

## 关键文件

- `packages/ai/src/api/google-interactions.ts`: `stream()`、`streamSimple()`、`buildRequest()`、`convertMessages()`、`StepConverter` 与 `readSseEvents()` [E: packages/ai/src/api/google-interactions.ts:80] [E: packages/ai/src/api/google-interactions.ts:197] [E: packages/ai/src/api/google-interactions.ts:209] [E: packages/ai/src/api/google-interactions.ts:321]。
- `packages/ai/src/api/google-interactions.lazy.ts`: `googleInteractionsApi()` 懒加载包装 [E: packages/ai/src/api/google-interactions.lazy.ts:4]。
- `packages/ai/src/api/google-interactions-errors.ts`: `classifyGoogleInteractionsError()` 解析 JSON 对象、`google.rpc.Status` 数组与 SSE error 帧，产出 `{ message, final }` [E: packages/ai/src/api/google-interactions-errors.ts:41] [E: packages/ai/src/api/google-interactions-errors.ts:148]。
- `packages/ai/src/providers/google-ai-ultra.ts`: `googleAiUltraProvider(client)` 工厂 [E: packages/ai/src/providers/google-ai-ultra.ts:14]。
- `packages/ai/src/auth/oauth/google-ai-ultra.ts`: `createGoogleAiUltraOAuth(client)` 实现 loopback PKCE、DPoP key 生成/签名、nonce/时钟偏移重试与 ID token 校验 [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:138] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:155] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:251] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:314]。
- `packages/ai/src/auth/oauth/load.ts`: `loadGoogleAiUltraOAuth(client)` 延迟导入 OAuth 模块 [E: packages/ai/src/auth/oauth/load.ts:59]。
- `packages/ai/catalog/providers/google-ai-ultra.ts`: 5 个套餐模型及 `thinkingLevelMap`、`inputLimits` 定义 [E: packages/ai/catalog/providers/google-ai-ultra.ts:45] [E: packages/ai/catalog/providers/google-ai-ultra.ts:75]。

## 请求与消息模型

1. `stream()` 要求 `options.headers` 含 `authorization`（大小写不敏感），否则直接以 `No credentials for provider` 结束为错误事件 [E: packages/ai/src/api/google-interactions.ts:107] [E: packages/ai/src/api/google-interactions.ts:110]。URL 拼装为 `${baseUrl}/interactions:createPerUserQuota`（去除尾部斜杠）[E: packages/ai/src/api/google-interactions.ts:111]。
2. `buildRequest()` 折叠 system messages 后提取首条 `system_instruction` 与 `getCurrentTools()`，工具参数经 `getJsonSchemaToolParameters(tool, false)` 序列化（不启用 strict 改写）；请求固定携带 `store: false` 与 `stream: true` [E: packages/ai/src/api/google-interactions.ts:214] [E: packages/ai/src/api/google-interactions.ts:216] [E: packages/ai/src/api/google-interactions.ts:227] [E: packages/ai/src/api/google-interactions.ts:228] [E: packages/ai/src/api/google-interactions.ts:237]。
3. `streamSimple()` 调用 `clampThinkingLevel(model, options?.reasoning ?? "off")`（Gemini 4 无法关闭思考，`off` 会夹逼到最低支持档位），非 `off` 时通过 `resolveGoogleThinkingLevel()` 写入 `generation_config.thinking_level` 并开启 `thinking_summaries: "auto"` [E: packages/ai/src/api/google-interactions.ts:202] [E: packages/ai/src/api/google-interactions.ts:220] [E: packages/ai/src/api/google-interactions.ts:221]。
4. `convertMessages()` 先调用 `transformMessages(withoutInitialSystemMessage(context.messages), model)` 剥离异源模型的 thinking 与签名，再映射为 `user_input`、`thought`、`model_output`、`function_call`、`function_result` steps [E: packages/ai/src/api/google-interactions.ts:249] [E: packages/ai/src/api/google-interactions.ts:250] [E: packages/ai/src/api/google-interactions.ts:254] [E: packages/ai/src/api/google-interactions.ts:263] [E: packages/ai/src/api/google-interactions.ts:276] [E: packages/ai/src/api/google-interactions.ts:292]。若当前 assistant 回合含 `function_call` 但之前没有带签名的 `thought` step（例如工具循环中途切换了模型），会插入签名值为 `"skip_thought_signature_validator"` 的哨兵 `thought` step [E: packages/ai/src/api/google-interactions.ts:246] [E: packages/ai/src/api/google-interactions.ts:283]。
5. `timeoutMs` 仅限定等待响应头的超时时间，流 body 传输交由 HTTP 客户端空闲超时与调用方 `signal` 控制 [E: packages/ai/src/api/google-interactions.ts:121] [E: packages/ai/src/api/google-interactions.ts:127] [E: packages/ai/src/api/google-interactions.ts:132]。`onResponse` 在状态检查前调用，`onProviderStreamEvent` 在 `StepConverter.handle()` 前逐事件回调 [E: packages/ai/src/api/google-interactions.ts:149] [E: packages/ai/src/api/google-interactions.ts:169]。

## SSE 流转换与终态语义

`StepConverter` 按 wire step index 映射到 `output.content` 下标 [E: packages/ai/src/api/google-interactions.ts:328]：

- `step.start`: 支持 `thought`、`model_output`、`function_call` 三种 step；服务端工具 step（代码执行、URL 上下文、搜索）当前被忽略（见 `google-interactions.ts:380` 注释）[E: packages/ai/src/api/google-interactions.ts:343] [E: packages/ai/src/api/google-interactions.ts:366] [E: packages/ai/src/api/google-interactions.ts:370] [E: packages/ai/src/api/google-interactions.ts:374]。
- `step.delta`: 分别处理 `text`、`thought_summary`、`thought_signature` 与 `arguments_delta`（通过 `ToolCallArgumentsStream` 增量解析）[E: packages/ai/src/api/google-interactions.ts:388] [E: packages/ai/src/api/google-interactions.ts:391] [E: packages/ai/src/api/google-interactions.ts:396] [E: packages/ai/src/api/google-interactions.ts:398]。
- `step.stop`: 关闭对应块并在 `toolCall` 上用 `parseToolCallArguments()` 定稿参数 [E: packages/ai/src/api/google-interactions.ts:411] [E: packages/ai/src/api/google-interactions.ts:414] [E: packages/ai/src/api/google-interactions.ts:418]。
- `interaction.completed`: 记录 `responseId`、调用 `setUsage()`（`input = total_input_tokens - cached`，`output = total_output_tokens + thought`，并经 `calculateCost()` 计价），同时保存终态 `status` [E: packages/ai/src/api/google-interactions.ts:353] [E: packages/ai/src/api/google-interactions.ts:424] [E: packages/ai/src/api/google-interactions.ts:427] [E: packages/ai/src/api/google-interactions.ts:434]。
- `error`: 直接抛错进入流错误分支 [E: packages/ai/src/api/google-interactions.ts:359]。

`readSseEvents()` 使用 `SseDecoder` 解析并忽略 Google 在 `interaction.completed` 后发送的 `[DONE]` [E: packages/ai/src/api/google-interactions.ts:459]。若流在收到 `interaction.completed` 之前关闭，会显式报错 `"Google stream ended before interaction.completed"` 而不视为正常短回答 [E: packages/ai/src/api/google-interactions.ts:178]。`mapStatus()` 把 `completed` → `stop`、`requires_action` → `toolUse`、`incomplete` → `length`，其余映射为 `error` [E: packages/ai/src/api/google-interactions.ts:441] [E: packages/ai/src/api/google-interactions.ts:443] [E: packages/ai/src/api/google-interactions.ts:445] [E: packages/ai/src/api/google-interactions.ts:447]。

## 错误分类与重试策略

`classifyGoogleInteractionsError()` 始终保留 Google 原始错误文本，并在需要时追加引导提示 [E: packages/ai/src/api/google-interactions-errors.ts:41] [E: packages/ai/src/api/google-interactions-errors.ts:49]。仅 HTTP `429` 需要区分 `final`：

- `per-minute`: 抛 `GoogleInteractionsResponseError`，交由 `retryProviderRequest()` 按 `status` / `headers` 重试 [E: packages/ai/src/api/google-interactions-errors.ts:54] [E: packages/ai/src/api/google-interactions.ts:160]。
- `not-on-plan`: 匹配 limit 为 0 的配额错误或无重试时间的 tier upgrade 文案，标 `final: true` 并抛普通 `Error` 立刻失败 [E: packages/ai/src/api/google-interactions-errors.ts:56] [E: packages/ai/src/api/google-interactions-errors.ts:87] [E: packages/ai/src/api/google-interactions.ts:158]。
- `allowance`: 匹配月度/日度配额耗尽文案、`QuotaFailure` 周期规则（`Month` / `Per30Days` / `Week` / `PerDay`）或 `retry-after >= 300` 秒，标 `final: true`，不推荐切模型或升级链接（套餐所有模型共享同一额度池）[E: packages/ai/src/api/google-interactions-errors.ts:38] [E: packages/ai/src/api/google-interactions-errors.ts:58] [E: packages/ai/src/api/google-interactions-errors.ts:94] [E: packages/ai/src/api/google-interactions-errors.ts:171] [E: packages/ai/src/api/google-interactions-errors.ts:172]。

其他常见状态：`400` 且文案表明 per-user quota 不支持时提示更换模型；`401` 或 `ACCESS_TOKEN_SCOPE_INSUFFICIENT` 提示重新登录；`SERVICE_DISABLED` / 客户端未授权提示当前不可用；其余 `402`/`403` 提示账号无合格 AI Ultra 套餐 [E: packages/ai/src/api/google-interactions-errors.ts:104] [E: packages/ai/src/api/google-interactions-errors.ts:106] [E: packages/ai/src/api/google-interactions-errors.ts:109] [E: packages/ai/src/api/google-interactions-errors.ts:111] [E: packages/ai/src/api/google-interactions-errors.ts:114] [E: packages/ai/src/api/google-interactions-errors.ts:115] [E: packages/ai/src/api/google-interactions-errors.ts:121] [E: packages/ai/src/api/google-interactions-errors.ts:122] [E: packages/ai/src/api/google-interactions-errors.ts:126]。

## OAuth 与 DPoP 流程

`createGoogleAiUltraOAuth(client)` 仅通过 `loadGoogleAiUltraOAuth()` 懒加载（内部依赖 `node:http` callback server，避免进入浏览器入口）[E: packages/ai/src/auth/oauth/google-ai-ultra.ts:17] [E: packages/ai/src/auth/oauth/load.ts:59]。

- 登录在 `127.0.0.1` 随机端口启动 `/oauth2callback` 回调（超时 10 分钟），使用 PKCE `S256`、`state`、`nonce` 与新生成的 P-256 ECDSA DPoP 密钥对，并同时支持远程机器粘贴回调 URL [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:32] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:34] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:164] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:183] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:197]。
- 授权码兑换时 DPoP proof 的 `jti` 必须为授权码的 SHA-256 base64url（随机 `jti` 会导致兑换失败并作废单次授权码）；随后验证返回的 scope 含 `generative-language.peruserquota` 并校验 ID token 的 `iss`/`aud`/`nonce`/`exp` [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:30] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:213] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:221] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:231] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:237] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:240]。
- 刷新令牌时携带已缓存的 `dpopNonce`；遇 `use_dpop_nonce` 或时钟超前导致的 `invalid_dpop_proof` 时各最多自动重试一次（后者采用响应 `Date` 头作为 `iat`）；遇 `invalid_grant` / `unauthorized_client` 直接要求重新登录 [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:251] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:258] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:265] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:267] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:278]。
- `toAuth()` 仅返回普通 `Authorization: Bearer <access>`；模型推理请求不附带 DPoP 头 [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:322] [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:323]。

## Gotcha

- 静态 `MODELS` 有 `"google-ai-ultra"` bucket（共 44 个 `*.models.ts` 分片），但 `builtinProviders()` 只有 43 个 factory，宿主不显式调用 `googleAiUltraProvider(client)` 并 `setProvider()` 就不会在运行时出现 [E: packages/ai/src/models.generated.ts:62] [E: packages/ai/src/providers/all.ts:49] [E: packages/ai/src/providers/all.ts:135]。
- DPoP JWK 头只能包含公开字段 `kty`/`crv`/`x`/`y`；WebCrypto 导出的 `ext` / `key_ops` 会被 Google 拒绝 [E: packages/ai/src/auth/oauth/google-ai-ultra.ts:93]。
- `GoogleInteractionsResponseError` 故意不挂载 `body` 属性，防止 `normalizeProviderError()` 把可读提示覆盖成原始 JSON/HTML 响应体 [E: packages/ai/src/api/google-interactions.ts:68] [E: packages/ai/src/api/google-interactions.ts:74]。
- `buildRequest()` 对所有工具传 `getJsonSchemaToolParameters(tool, false)`，当前不向 Interactions API 发送 strict schema [E: packages/ai/src/api/google-interactions.ts:237]。

## 跨包边界

[subsys.ai.provider-registry](provider-registry.md) 说明 `builtinProviders()` 43 个内置 factory 与单独导出的 `googleAiUltraProvider(client)` 的关系。

[subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) 覆盖 `"google-interactions"` 如何经 `ProviderStreams` 与 `lazyApi()` 被 `Models.stream()` / `streamSimple()` 分派。

[subsys.ai.auth-resolution](auth-resolution.md) 覆盖 `resolveProviderAuth()` 与提前 5 分钟刷新 OAuth token 的通用规则；本节点只记录 Ultra 专属的 PKCE/DPoP 登录与刷新协议。

[subsys.ai.constrained-sampling](constrained-sampling.md) 说明工具 strict schema 在各 adapter 的映射；本协议目前固定传非 strict schema。

## Sources

- packages/ai/src/api/google-interactions.ts
- packages/ai/src/api/google-interactions.lazy.ts
- packages/ai/src/api/google-interactions-errors.ts
- packages/ai/src/providers/google-ai-ultra.ts
- packages/ai/src/providers/google-ai-ultra.models.ts
- packages/ai/src/auth/oauth/google-ai-ultra.ts
- packages/ai/src/auth/oauth/load.ts
- packages/ai/src/providers/all.ts
- packages/ai/catalog/providers/google-ai-ultra.ts
- packages/ai/src/types.ts

## 相关

- [subsys.ai.provider-registry](provider-registry.md): `builtinProviders()` 43 个 factory 与单独导出的 `googleAiUltraProvider(client)`。
- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md): `KnownApi` 11 个成员与 `lazyApi()` 调度。
- [subsys.ai.auth-resolution](auth-resolution.md): OAuth 提前刷新与请求鉴权解析。
- [subsys.ai.constrained-sampling](constrained-sampling.md): 工具 JSON Schema strict 与 grammar 约束映射。
- [ref.ai.wire-protocol-catalog](../../reference/wire-protocol-catalog.md): wire 协议逐实例目录。
