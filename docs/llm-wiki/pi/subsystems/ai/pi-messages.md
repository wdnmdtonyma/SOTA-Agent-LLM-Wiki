---
id: subsys.ai.pi-messages
title: Pi Messages 协议
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/pi-messages.ts
  - packages/ai/src/api/pi-messages.lazy.ts
  - packages/ai/src/api/pi-image.ts
  - packages/ai/src/api/pi-decision.ts
  - packages/ai/src/api/json-request.ts
  - packages/ai/src/providers/radius.ts
  - packages/ai/src/providers/radius-config.ts
  - packages/ai/src/types.ts
symbols:
  - stream
  - streamSimple
  - PiMessagesEvent
  - PiMessagesResponseError
related:
  - subsys.ai.wire-protocol-dispatch
  - subsys.ai.provider-registry
  - subsys.ai.image-generation
  - subsys.ai.classifiers
  - ref.ai.wire-protocol-catalog
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.pi-messages` 描述 Pi 自有的 chat HTTP/SSE wire 协议：client 向 `<baseUrl>/messages` POST `{ model, context, options }`，再把 SSE 事件还原为 `AssistantMessageEventStream`（支持 `responseModel`、`providerThinkingLevel` 与 `Usage.cost.totalFromProvider`）。图像与分类器走平行的 `pi-image`（`/image`）与 `pi-decision`（`/decision`）JSON 协议，不要混用。

## 能回答的问题

- `pi-messages` 的 request、SSE event 和 terminal contract（含 `responseModel` / `Usage.cost.totalFromProvider`）是什么？
- `pi-messages` 与 `pi-image`、`pi-decision` 三个 Pi 原生协议有何区分？
- Radius 怎样把 `/v1/config` 中的三类模型分别绑定到 `pi-messages`、`pi-decision`、`pi-image`？
- 服务端 rewrite、HTTP failure、abort、非法 `contentIndex` 和缺失 terminal event 怎样回到 Pi diagnostics？

## 协议边界与 `pi-image` / `pi-decision` 区分

`"pi-messages"` 是 `KnownApi` 11 个 chat 成员之一，lazy wrapper 经 `lazyApi()` 首次调用导入实现 [E: packages/ai/src/types.ts:67] [E: packages/ai/src/types.ts:78] [E: packages/ai/src/api/pi-messages.lazy.ts:1] [E: packages/ai/src/api/pi-messages.lazy.ts:4]。

Pi 原生协议族包含三个独立 wire key，均使用 `{ model, context, options }` 请求体、bearer auth 与 `{ error: { message, code?, details? } }` 非 2xx 错误信封，但端点与返回形态不同：

- **`pi-messages`**（`KnownApi`）: `POST <baseUrl>/messages`，返回 SSE 流（`AssistantMessageEventStream`），服务 chat 模型 [E: packages/ai/src/api/pi-messages.ts:368] [E: packages/ai/src/api/pi-messages.ts:390]。
- **`pi-image`**（`KnownImageApi`）: `POST <baseUrl>/image`，返回一次性 `{ output, usage?, responseId? }` JSON，服务图像生成模型 [E: packages/ai/src/api/pi-image.ts:70] [E: packages/ai/src/api/pi-image.ts:86]。
- **`pi-decision`**（`KnownClassifierApi`）: `POST <baseUrl>/decision`，返回一次性 `{ answers, usage?, responseId? }` JSON，服务结构化分类器模型 [E: packages/ai/src/api/pi-decision.ts:111] [E: packages/ai/src/api/pi-decision.ts:127]。

## Request

`stream()` 要求 `options.apiKey` 非空，把 URL 规范为 `<model.baseUrl>/messages`，`debug` 选项追加 `?debug=1` [E: packages/ai/src/api/pi-messages.ts:362] [E: packages/ai/src/api/pi-messages.ts:363] [E: packages/ai/src/api/pi-messages.ts:368] [E: packages/ai/src/api/pi-messages.ts:369]。POST body 为 `{ model, context, options }`，options 投影 `temperature`、`maxTokens`、`reasoning`、`cacheRetention`、`sessionId`、`toolChoice`，并允许 `onPayload` 替换完整 payload [E: packages/ai/src/api/pi-messages.ts:373] [E: packages/ai/src/api/pi-messages.ts:382] [E: packages/ai/src/api/pi-messages.ts:385]。

HTTP POST 使用 `options?.fetch ?? globalThis.fetch`，携带 bearer auth、`accept: text/event-stream`、`content-type: application/json`、`getIdentityHeaders()` 与 `options?.headers`，并在状态检查前触发 `onResponse` [E: packages/ai/src/api/pi-messages.ts:390] [E: packages/ai/src/api/pi-messages.ts:393] [E: packages/ai/src/api/pi-messages.ts:395] [E: packages/ai/src/api/pi-messages.ts:402] [E: packages/ai/src/api/pi-messages.ts:405]。未显式传 `cacheRetention` 时仅把 `PI_CACHE_RETENTION=long` 映射为 `"long"` [E: packages/ai/src/api/pi-messages.ts:345] [E: packages/ai/src/api/pi-messages.ts:350]。

## SSE、`responseModel` 与 `Usage.cost.totalFromProvider`

client 用 `SseDecoder` 读取 `data:` 行，忽略空文本和 `[DONE]` [E: packages/ai/src/api/pi-messages.ts:295] [E: packages/ai/src/api/pi-messages.ts:302] [E: packages/ai/src/api/pi-messages.ts:304] [E: packages/ai/src/api/pi-messages.ts:306]。`createEventConverter()` 将 `partial.stopReason` 初始化为 `"pending"`，并对带 `contentIndex` 的事件校验非负整数及边界（防止 `__proto__` 或超大稀疏数组）[E: packages/ai/src/api/pi-messages.ts:193] [E: packages/ai/src/api/pi-messages.ts:199] [E: packages/ai/src/api/pi-messages.ts:204]。

`PiMessagesEvent` 的终态 `done` / `error` 事件可携带 `usage`、`responseId`、`responseModel`、`providerThinkingLevel` 与 `rewrite` [E: packages/ai/src/api/pi-messages.ts:75] [E: packages/ai/src/api/pi-messages.ts:79] [E: packages/ai/src/api/pi-messages.ts:80] [E: packages/ai/src/api/pi-messages.ts:84] [E: packages/ai/src/api/pi-messages.ts:89] [E: packages/ai/src/api/pi-messages.ts:90]：

- **`responseModel`**: 记录网关/provider 实际服务的具体模型名（可能与请求的 `model` 别名不同），converter 在 `done` 与 `error` 分支仅当 `event.responseModel !== undefined` 时写入 `partial.responseModel` [E: packages/ai/src/types.ts:623] [E: packages/ai/src/api/pi-messages.ts:215] [E: packages/ai/src/api/pi-messages.ts:216] [E: packages/ai/src/api/pi-messages.ts:230] [E: packages/ai/src/api/pi-messages.ts:231]。
- **`Usage.cost.totalFromProvider`**: `pi-messages` 直接透传服务端序列化的 `event.usage` [E: packages/ai/src/api/pi-messages.ts:212] [E: packages/ai/src/api/pi-messages.ts:226]。按 `Usage` 契约，`cost.totalFromProvider === true` 表示 `cost.total` 是后端上报的真实账单金额，`false` 或缺省表示本地目录估算 [E: packages/ai/src/types.ts:517]。在 `pi-image` / `pi-decision` 中，`parsePiUsage()` 同样在后端返回 `cost.total` 时保留布尔字段 `totalFromProvider`，缺失时回退 `calculateCost()`（置 `false`）[E: packages/ai/src/api/json-request.ts:100] [E: packages/ai/src/api/json-request.ts:135] [E: packages/ai/src/api/json-request.ts:138]。

tool delta 经 `ToolCallArgumentsStream` 增量解析为 partial arguments；`rewrite` 作为 `pi_messages_rewrite` diagnostic 附加而不改写客户端已还原的内容 [E: packages/ai/src/api/pi-messages.ts:174] [E: packages/ai/src/api/pi-messages.ts:178] [E: packages/ai/src/api/pi-messages.ts:272] [E: packages/ai/src/api/pi-messages.ts:274]。

## 错误语义

非 2xx 响应解析 `{ error: { message, code?, details? } }` 构造 `PiMessagesResponseError` 并附加 `pi_messages_response_failure` diagnostic；abort 使用 `aborted` reason 且不附加响应失败 diagnostic [E: packages/ai/src/api/pi-messages.ts:142] [E: packages/ai/src/api/pi-messages.ts:149] [E: packages/ai/src/api/pi-messages.ts:321] [E: packages/ai/src/api/pi-messages.ts:335] [E: packages/ai/src/api/pi-messages.ts:338] [E: packages/ai/src/api/pi-messages.ts:407] [E: packages/ai/src/api/pi-messages.ts:409]。SSE EOF 之前未收到 `done` 或 `error` 时抛出 `"stream ended without a terminal event"` [E: packages/ai/src/api/pi-messages.ts:415] [E: packages/ai/src/api/pi-messages.ts:419] [E: packages/ai/src/api/pi-messages.ts:424]。

`streamSimple()` 复用 `stream()`，透传 `reasoning`、`toolChoice` 与扩展 `debug` [E: packages/ai/src/api/pi-messages.ts:433] [E: packages/ai/src/api/pi-messages.ts:438] [E: packages/ai/src/api/pi-messages.ts:439] [E: packages/ai/src/api/pi-messages.ts:443]。

## Radius binding

`radiusProvider()` 返回 `Provider<"pi-messages">`，同时声明 `chatApis: ["pi-messages"]`、`classifierApis: ["pi-decision"]` 与 `imageApis: ["pi-image"]`，auth 支持 `RADIUS_API_KEY` 与 lazy Radius OAuth [E: packages/ai/src/providers/radius.ts:30] [E: packages/ai/src/providers/radius.ts:58] [E: packages/ai/src/providers/radius.ts:59] [E: packages/ai/src/providers/radius.ts:101] [E: packages/ai/src/providers/radius.ts:104] [E: packages/ai/src/providers/radius.ts:106]。

refresh 按 `context.stored?.source === origin` 校验缓存来源并调用 `assertRadiusCredentialGateway()` 防止跨 gateway 使用 OAuth token；允许联网时拉取 `/v1/config`，经 `getRadiusAllModelsFromConfig()` 一次性生成 `pi-messages`、`pi-decision`、`pi-image` 三类模型并覆盖 `dynamicModels`（及在线刷新后的 `defaultModelId`）[E: packages/ai/src/providers/radius.ts:66] [E: packages/ai/src/providers/radius.ts:76] [E: packages/ai/src/providers/radius.ts:83] [E: packages/ai/src/providers/radius.ts:90] [E: packages/ai/src/providers/radius.ts:92] [E: packages/ai/src/providers/radius.ts:97] [E: packages/ai/src/providers/radius-config.ts:134] [E: packages/ai/src/providers/radius-config.ts:143] [E: packages/ai/src/providers/radius-config.ts:156] [E: packages/ai/src/providers/radius-config.ts:169]。

## Gotcha

- `pi-messages` 不同于 session JSONL 或 RPC stdin/stdout 协议，也不同于 `pi-image` / `pi-decision` 的非流式 JSON 端点 [I]。
- bearer key 必填；缺 key 会在流内报 `No API key provided for provider` [E: packages/ai/src/api/pi-messages.ts:363] [E: packages/ai/src/api/pi-messages.ts:365]。
- Radius 默认 gateway 虽带静态 `RADIUS_MODELS` / `RADIUS_CLASSIFIER_MODELS` / `RADIUS_IMAGE_MODELS` baseline，但一旦拉取到账号目录就会整体替换（以便隐藏组织禁用的模型）[E: packages/ai/src/providers/radius.ts:38] [E: packages/ai/src/providers/radius.ts:48] [E: packages/ai/src/providers/radius.ts:62]。
- `pi-messages` 仅在 `done`/`error` 时透传 `event.usage`，不会像其他直连 SDK adapter 那样在客户端强制调用 `calculateCost()` 覆盖 `totalFromProvider` [E: packages/ai/src/api/pi-messages.ts:212] [E: packages/ai/src/api/pi-messages.ts:226]。

## Sources

- packages/ai/src/api/pi-messages.ts
- packages/ai/src/api/pi-messages.lazy.ts
- packages/ai/src/api/pi-image.ts
- packages/ai/src/api/pi-decision.ts
- packages/ai/src/api/json-request.ts
- packages/ai/src/providers/radius.ts
- packages/ai/src/providers/radius-config.ts
- packages/ai/src/types.ts

## 相关

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md): `model.api` 到 lazy `ProviderStreams` 的统一 dispatch。
- [subsys.ai.provider-registry](provider-registry.md): Radius 的 runtime built-in registration 与 `source` origin 隔离。
- [subsys.ai.image-generation](image-generation.md): 平行的 `pi-image`（`POST <baseUrl>/image`）图像生成协议。
- [subsys.ai.classifiers](classifiers.md): 平行的 `pi-decision`（`POST <baseUrl>/decision`）分类器协议。
- [ref.ai.wire-protocol-catalog](../../reference/wire-protocol-catalog.md): 19 个 wire 协议 key 的逐实例目录。
