---
id: model-layer.llm-protocol-engine
title: "@opencode/ai 协议引擎与双运行时架构"
kind: subsystem
tier: T2
v: v2
source:
  - packages/ai/AGENTS.md
  - packages/ai/src/index.ts
  - packages/ai/src/effect.ts
  - packages/ai/src/ai.ts
  - packages/ai/src/ai-service.ts
  - packages/ai/src/api.ts
  - packages/ai/src/apis.ts
  - packages/ai/src/effect-api.ts
  - packages/ai/src/promise-api.ts
  - packages/ai/src/promise-error.ts
  - packages/ai/src/promise-provider.ts
  - packages/ai/src/promise-schema.ts
  - packages/ai/src/promise-websocket.ts
  - packages/ai/src/promise-websocket-source.ts
  - packages/ai/src/fetch-middleware.ts
  - packages/ai/src/websocket.ts
  - packages/ai/src/route/client.ts
  - packages/ai/src/route/protocol.ts
  - packages/ai/src/route/endpoint.ts
  - packages/ai/src/route/auth.ts
  - packages/ai/src/route/send.ts
  - packages/ai/src/route/framing.ts
  - packages/ai/src/route/executor.ts
  - packages/ai/src/route/executor-service.ts
  - packages/ai/src/route/transport/http.ts
  - packages/ai/src/route/transport/websocket.ts
  - packages/ai/src/route/transport/websocket-channel.ts
  - packages/ai/src/route/transport/websocket-pool.ts
symbols: [ai, AI, AIService, Api, Protocol, RequestExecutor, RequestExecutorService, ClientMiddleware, CurrentMiddleware, CurrentTimeout, CurrentTls, withMiddleware, composeMiddleware, httpFailure, failedResponse, Framing, Endpoint, Auth, Send, HttpTransport, WebSocket, WebSocketPool, WebSocketTransport, FetchMiddleware, fromFetch, runWeb, toWebResponse, PromiseAIError, textOperations, compile, compileRequest, streamPrepared, generateWith]
related: [model-layer.llm-schema, model-layer.llm-protocols, model-layer.llm-tools, model-layer.ai-multimodal, model-layer.ai-rs, model-layer.auth, ref.llm-event-catalog, ref.llm-protocol-catalog, ref.llm-provider-facade-catalog, spine.v2-provider-turn]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `@opencode/ai`（`packages/ai`）是 OpenCode 2.x 独立于 Session 的多模态模型调用内核，通过 `Protocol`、`Endpoint`、`Auth`、`Framing`、`Transport` 与统一 `RequestExecutor` 管道驱动单次模型调用，并同时提供零 Effect 类型泄漏的 Promise 入口（`@opencode/ai`）与 Effect 入口（`@opencode/ai/effect`）。

## 能回答的问题

- `@opencode/ai` 的 Promise 入口与 Effect 入口如何共享同一运行时实现，又如何防止 Effect 类型泄漏到 Promise 表面？
- `RequestExecutor` 如何统一收敛 HTTP 执行、三层中间件组合、分阶段超时、mTLS 与错误分类？
- `Protocol` 与 `Api` 如何分离 wire 协议语义与部署层（URL、鉴权、Framing、Transport）？
- `compile` 到 `streamPrepared` 的单次语言请求管线经历了哪些变换与终端校验？
- `WebSocketPool` 与 `WebSocketTransport` 如何管理会话级长连接复用、轮换与 HTTP 回退？
- `FetchMiddleware` 与 `promise-api.ts` 如何把 Web `Request`/`Response` 流式桥接进 Effect `HttpClient`？

## 职责边界

- **只负责单次模型调用**：Auth 账号管理、权限、插件与会话编排均归属 `packages/core`；`ai.stream` / `ai.generate` 只执行单次调用 [E: packages/ai/AGENTS.md:25]。
- **多模态与语言并列**：`AIService` 在顶层暴露文本操作 `TextOperations`（`stream`、`generate`、`compact`），并以子客户端分组挂接 `image`、`video`、`speech`、`transcription`、`decision` 与 `embedding` [E: packages/ai/src/ai-service.ts:12]。
- **与 Rust 端同步**：`packages/ai` 与 `packages/ai-rs`（`opencode-ai`）共享同一套 cassette（`packages/ai/test/fixtures/recordings/`）及 models.dev 目录生成流程（详见 [ai-rs.md](./ai-rs.md)）[E: packages/ai/AGENTS.md:5]。
- **规范化模型由 Provider 产出**：`Api.KindMap` 统一索引 `language`、`image`、`speech`、`transcription`、`video`、`decision`、`embedding` 七种模型类型与访问器名称，其中 `language` 对应 `model` 访问器 [E: packages/ai/src/api.ts:42]。

## 双运行时表面：Effect 与零 Effect Promise

`packages/ai` 遵循“一套 API，两种运行时”原则：Promise 面向入口（`@opencode/ai`、`@opencode/ai/apis`、`@opencode/ai/providers`、`@opencode/ai/providers/*`）暴露的方法与 `@opencode/ai/effect` 同名、同重载，但不得在公共类型签名中命名任何 Effect 类型 [E: packages/ai/AGENTS.md:28]。

| 维度 | Effect 入口（`src/effect.ts`） | Promise 入口（`src/index.ts`） |
|---|---|---|
| 导出对象 | `ai`（返回 `Effect` / `Stream`）、`AI`、`WebSocket`、`Media`、`Api`、`Provider`、`AIService`、`ToolRuntime` [E: packages/ai/src/effect.ts:11] | `ai`（默认无状态客户端）、`AI.make`（独立 `ManagedRuntime`）、`WebSocket`、`Media`、`Api`、`Provider`、`AIError` [E: packages/ai/src/index.ts:539] |
| 时间参数 | `Duration.Input`（数字视为毫秒） | 毫秒数字（`HttpOptionTypes<number>`）[E: packages/ai/src/index.ts:105] |
| HTTP 钩子 | `AI.layerMiddleware` / `AI.withMiddleware`（`HttpMiddleware`） | `AI.make({ middleware })` / 调用项 `{ middleware, signal }`（`FetchMiddleware`）[E: packages/ai/src/index.ts:73] |
| 自定义 API | `Api.make` 接收 Effect `Stream` 与 `HttpClient`；`Api.with` 允许延迟的 `Effect` `baseURL` [E: packages/ai/src/effect-api.ts:22] | `promise-api.ts` 的 `Api.make` 接收返回 `AsyncIterable<StreamEvent>` 的函数与 web `fetch`、`AbortSignal` [E: packages/ai/src/promise-api.ts:39] |
| Schema / 错误包装 | 直接导出 Effect `Schema.TaggedError` 与 `Schema.Class` 构造器 | `promise-error.ts` 剥离 `YieldableError` 成员后以 `PromiseAIError` 导出同一运行时类（保持跨入口 `instanceof AIError` 成立）[E: packages/ai/src/promise-error.ts:59]；`promise-schema.ts` 剥离 `.ast`/`.pipe` 等 Schema 方法 [E: packages/ai/src/promise-schema.ts:30] |
| WebSocket 适配 | `websocket.ts` 直接暴露 `WebSocketPool.Service` / `pool` / `layer` [E: packages/ai/src/websocket.ts:23] | `promise-websocket.ts` 与 `promise-websocket-source.ts` 用 `poolKey` Symbol 封装底层 `WebSocketPool.Pool` 并把钩子提升为 `Effect.promise` [E: packages/ai/src/promise-websocket-source.ts:41] |

- **客户端生命周期**：`AI.make(options)` 按需构建单个 `ManagedRuntime`，支持 `fetch`、`middleware` 及 `webSocket: true | WebSocket.Pool | WebSocket.Connector`；传入 `webSocket: true` 时需通过 `dispose()` 或 `await using`（`Symbol.asyncDispose`）释放连接池 [E: packages/ai/src/index.ts:487]。
- **内置公共 Wire API**：`src/apis.ts` 以 `Api.Public<...>` 隐藏内部编码细节，重新导出 11 个可配置 API：`ChatCompletions`、`Responses`、`Messages`、`Gemini`、`Interactions`、`Converse`、`CohereChat`、`MistralChat`、`OpenAIImages`、`OpenAIEmbeddings` 与 `SystemOne` [E: packages/ai/src/apis.ts:15]。
- **Promise 文件系统懒加载**：`src/index.ts` 在首次调用 `file`/`write` 时才加载 `node:fs/promises`，避免模块导入阶段强依赖 Node 内建模块 [E: packages/ai/src/index.ts:73]。
- **仅 Promise 文件允许使用原生 Promise**：`packages/ai/AGENTS.md` 规定仅 `src/index.ts`、`src/promise-*.ts` 与 `src/fetch-middleware.ts` 可直接编写 Promise 代码，核心代码统一使用 `HttpClient`、`Stream` 与 `Schema` [E: packages/ai/AGENTS.md:35]。

## 架构分层：`route/` 子系统

`packages/ai/src/route/` 把模型调用拆解为可正交组合的 6 个构件：

1. **`Protocol`（`route/protocol.ts`）**：语义层契约，拥有 `id`、`body.from`、`stream.{event, initial, step, terminal, onHalt}` 及能力标记（`supportsEffortUpdates`、`toolUpdates`、`asyncTools`、`namespaces`、`sanitizer`、`nativeKeys`、`nativeField`）。不持有 URL、Header 或鉴权逻辑，因此 DeepSeek、TogetherAI 等可复用 `OpenAIChat.protocol` [E: packages/ai/src/route/protocol.ts:44]。
   - `Protocol.make` 在 `namespaces` 未开启时自动包裹 `flattenRequest`，并用 `WeakMap` 记录未展平的原始 `from` 函数 [E: packages/ai/src/route/protocol.ts:99]。
   - `Protocol.extend` 从现有协议派生新协议时转发能力标记、追加 `nativeKeys`，且确保命名空间展平最多发生一次 [E: packages/ai/src/route/protocol.ts:111]。
   - `Protocol.withNative` 过滤掉 `nativeKeys` 中已显式类型化的键，将剩余未知 `native` 键合并到 body（或 `nativeField` 指定的子对象）**底层**，让 `body.from` 映射的显式字段在冲突时胜出 [E: packages/ai/src/route/protocol.ts:143]。
2. **`Endpoint`（`route/endpoint.ts`）**：声明式 URL 构造，支持静态字符串或 `(input) => string` 函数（如按模型名或区域拼路径的 Gemini/Bedrock）。`baseURL` 可为字符串或延迟读取的 `Effect<string, AIError>`；`applyQuery` 支持数组参数重复追加 [E: packages/ai/src/route/endpoint.ts:75]。
3. **`Auth`（`route/auth.ts`）**：提供 `Credential` 与 `Definition` 组合子（`bearer`、`header`、`config`、`optional`、`effect`、`none`、`remove`、`custom`、`andThen`、`orElse`、`apiKey`）。通过 `WeakSet`（`bodyless`）追踪无需读取请求体的内置鉴权实现，对 `Auth.custom`、外部对象或拷贝对象采用 fail-closed 策略以决定是否提前序列化 body [E: packages/ai/src/route/auth.ts:57]。
4. **`Framing`（`route/framing.ts`）**：字节流到协议帧的转换器，内置 `sse`（默认丢弃 `[DONE]`、空事件、`data: null` 及 Vertex 的 `: keepalive`）、`sseWithDone`（保留 `[DONE]`）、`sseEvents`（按事件名白名单过滤）、`lines`（NDJSON）与 `document`（整段读取）[E: packages/ai/src/route/framing.ts:39]。SSE 解析错误统一封装为 `AIError.InvalidOutput`（`route: "sse"`）[E: packages/ai/src/route/framing.ts:75]。
5. **`Send` 与 `HttpTransport`（`route/send.ts`、`route/transport/http.ts`）**：`Send.jsonParts` 执行 `Endpoint.render`、合并 `http.body` 覆盖层、按 `Auth.needsBody` 延迟或即时序列化 JSON 并计算鉴权头；`HttpTransport.httpJson` 返回帧流与 `HttpContext` [E: packages/ai/src/route/send.ts:21]。
6. **`RequestExecutor`（`route/executor.ts`、`route/executor-service.ts`）**：全包唯一允许直接导入 `HttpClient` 发送请求的出口 [E: packages/ai/AGENTS.md:29]。Service tag 独立放在 `executor-service.ts` 以打破 `Media.Asset` 与 schema barrel 的循环依赖 [E: packages/ai/src/route/executor-service.ts:8]。

### RequestExecutor 中间件、超时与错误分类

- **中间件嵌套顺序**：`composeMiddleware(outer, inner)` 使外层先见请求、后见响应；`RequestExecutor.execute` 组合为 `ClientMiddleware` → `CurrentMiddleware` → 传入的 `next`（如 per-call `http.fetch`）[E: packages/ai/src/route/executor.ts:295]。执行单次请求时清空 `CurrentMiddleware` 并重置 `CurrentTimeout`，避免中间件内部发起的辅助请求被重复包裹 [E: packages/ai/src/route/executor.ts:298]。
- **三阶段超时**：默认 `headers` = `300_000ms`、`chunk` = `900_000ms`、`total` = `Infinity` [E: packages/ai/src/schema/options.ts:67]。响应头阶段取 `min(headers, total)`；响应体通过 `withBodyTimeouts` 重新包装为带 `Stream.timeoutOrElse`（chunk）和 `Stream.interruptWhen`（total）的 `ReadableStream`，从而保证 `stream`/`text`/`json`/`formData` 任何读取方式都会在停滞时抛出 `BodyTimeoutError`（状态 `101`/`204`/`205`/`304` 跳过）[E: packages/ai/src/route/executor.ts:200]。
- **mTLS 与重定向控制**：`withTls` 仅在发送 provider 请求时注入 `CurrentTls`，确保下载 `url` 资源时不会泄露客户端证书 [E: packages/ai/src/route/executor.ts:374]；`withoutRedirects` 设置 `redirect: "manual"` 由调用方决定每跳携带哪些 Header [E: packages/ai/src/route/executor.ts:416]。
- **统一错误分类**：非 2xx/3xx 响应经 `failedResponse` 读取文本并调用 `httpFailure`，解析 `retry-after-ms`、`retry-after`（秒数或 HTTP 日期）、OpenAI `x-ratelimit-*` 与 Anthropic `anthropic-ratelimit-*` 头，再委托 `classifyProviderFailure` 生成带 `HttpContext` 的 `AIError` [E: packages/ai/src/route/executor.ts:127]。

## Fetch 桥接：`fetch-middleware.ts` 与 `promise-api.ts`

- **`fromFetch`**：将 `HttpClientRequest` 转为带组合 `AbortSignal` 的 Web `Request` 交给 `FetchMiddleware`。若中间件原样透传 `web.body`，则保留原 `HttpBody`；若替换了 body，则读取为 `Uint8Array` 以支持重发 [E: packages/ai/src/fetch-middleware.ts:46]。
- **Cause 无损透传**：`runWeb` 在 `failures` `Map` 中记录 `Cause.squash(exit.cause)` 到完整 `Cause` 的映射；中间件若将 `next()` 抛出的异常直接向上抛出，`fromFetch` 还原原始 `Cause`（保留 `AIError`、defect 或中断语义）[E: packages/ai/src/fetch-middleware.ts:57]。
- **零缓冲响应转换**：`toWebResponse` 对 `204`/`205`/`304` 状态码强制传 `null` body（否则 Web `Response` 构造函数报错），其余状态通过 `Stream.toReadableStreamWith` 流式转换 [E: packages/ai/src/fetch-middleware.ts:85]。
- **`promise-api.ts` 的 `Api.make`**：向用户异步生成器提供封装后的 `context.fetch` 与 `context.signal`；捕获异常时按优先级还原 `failures` 中的完整 `Cause`、原样透传 `AIError`、将 `>=400` 的 `Response` 交给 `RequestExecutor.failedResponse` 分类，或识别 `ECONNRESET` 等网络码并映射为 `AIError.Network`（按 `reading.started` 区分 `request` vs `read` 阶段）[E: packages/ai/src/promise-api.ts:126]。

## 控制流：单次语言请求管线（`route/client.ts`）

1. **`executeOptions`**：若请求指定 `webSocket: { session }`，从 Effect 上下文解析 `WebSocketPool.Service` 并构建 `WebSocketChannelExecutor`；缺失时直接报 `InvalidRequest` [E: packages/ai/src/route/client.ts:66]。
2. **`compile` 校验与预处理**：
   - 拒绝包含 `file:` 本地引用的媒体/工具结果（要求先用 `ai.file(path)` 读取）[E: packages/ai/src/route/client.ts:382]。
   - 校验强制 `toolChoice: { type: "tool", name }` 是否存在于顶层工具、系统消息 `tools.add` 追加的工具或命名空间路径（支持 `crm.lookup` 与展平名 `crm_lookup`）[E: packages/ai/src/route/client.ts:399]。
   - `prepareRequest` 依次执行：`resolveRequestOptions`（折叠 async 工具、规范化工具历史、合并选项并按 `capabilities.{temperature, topP, topK} === false` 剔除不支持的采样参数）→ `sanitizeSurrogates` 清理孤立代理项并 `restoreClasses` 还原 Schema 类实例 → 同级工具去重与 `ToolSchemaProjection.tools` → `planToolUpdates` → `applyCachePolicy` → `applyEffortUpdates` → `mapToolUpdates` → 叠加 API 级 `headers` [E: packages/ai/src/route/client.ts:344]。
   - 若为内置 HTTP API，调用 `api.protocol.body.from(resolved)` 并经 `Protocol.withNative` 合并未知 `native` 键，再由 `prepareTransport` 准备传输请求 [E: packages/ai/src/route/client.ts:392]。
3. **`streamPrepared` 解码与终态校验**：
   - 经 `api.transport.execute` 取得帧流后，逐帧调用 `Schema.decodeUnknownEffect(protocol.stream.event)` 解码，解码失败转换为带原始帧 `body` 的 `InvalidOutput` [E: packages/ai/src/route/client.ts:268]。
   - 若协议声明 `terminal`，使用 `Stream.takeUntil` 在终态帧处截断 [E: packages/ai/src/route/client.ts:301]。
   - 用 `Stream.mapAccumEffect` 驱动 `protocol.stream.step(state, event)`；当 `includeRaw` 为真且帧为普通对象、数组或原始值（含 `null`）时，在解析出的事件前插入 `StreamEvent.raw` [E: packages/ai/src/route/client.ts:303]。
   - 流结束后若存在 `onHalt` 则追加冲刷事件 [E: packages/ai/src/route/client.ts:322]。
   - `requireTerminalEvent` 强制规定：终态 `finish` 后禁止再出现非 `raw` 事件，流结束前未收到 `finish` 则失败为 `incomplete-stream` [E: packages/ai/src/route/client.ts:194]。
4. **费用估算注入**：`streamRequestWith` 若模型携带 `cost` 且 `step-finish`/`finish` 的 `usage.cost` 缺省，调用 `estimateCost` 填入 `source: "estimate"`（供应商报告值始终优先）[E: packages/ai/src/route/client.ts:442]。
5. **`generateWith`**：用 `ResponseFold` 归约事件流；出错时将已到达的文本挂入 `AIError.partial` [E: packages/ai/src/route/client.ts:455]。

## WebSocket 长连接与会话池

- **传输层（`route/transport/websocket.ts`）**：定义 `Handshake`、`Channel`、`Connector` 契约，单帧上限 `MAX_FRAME_BYTES = 16 MiB` [E: packages/ai/src/route/transport/websocket.ts:32]，默认空闲超时 `IDLE_TIMEOUT = 30m` [E: packages/ai/src/route/transport/websocket.ts:34]。`waitOpen` 在握手中止时挂一次性空 `error` 监听器防止 Node `ws` 抛出未捕获 `EventEmitter` 异常 [E: packages/ai/src/route/transport/websocket.ts:116]。
- **信道契约（`route/transport/websocket-channel.ts`）**：将协议驱动逻辑抽象为 `WebSocketChannelDriver.{create, observe}`，使上层池可区分 `frame`、`completed`（可附带 `ChannelCheckpoint`）、`incomplete`、`provider-failure` 与 `rejected`（`retry-full` / `rotate-and-retry-full`）[E: packages/ai/src/route/transport/websocket-channel.ts:41]。
- **会话池（`route/transport/websocket-pool.ts`）**：按 `session` 维护一条序列化加锁的 socket（`Semaphore`），支持 `fallback: "sticky" | "request" | "never"`（默认 `"sticky"`）[E: packages/ai/src/route/transport/websocket-pool.ts:143]。默认建连超时 `15s`、连接轮换周期 `55m`（接近 OpenAI Realtime/Responses 1 小时上限）、连续失败 `MAX_STREAM_FAILURES = 5` 次后 `"sticky"` 模式固定回退到 HTTP [E: packages/ai/src/route/transport/websocket-pool.ts:97]。提供 `onEvent`、`onHandshake`、`onSend`、`onReceive` 钩子；`onHandshake` 返回的 headers 构成 `affinity` 键，变化时自动重开连接 [E: packages/ai/src/route/transport/websocket-pool.ts:68]。

## 设计动机与常见 Gotcha

- **严禁绕过 `RequestExecutor`**：lint 会拒绝在 `route/executor.ts` 之外直接调用 `fetch` 或导入 `HttpClient` [E: packages/ai/AGENTS.md:29]。
- **压缩与 `http.body` 叠加顺序**：`Send.jsonParts` 先做 `http.body` 深合并，再按 `Auth.needsBody` 决定是否在鉴权前序列化；签名鉴权（如 Bedrock SigV4）会自动触发提前序列化，保证签名覆盖最终覆盖后的 JSON 字节 [E: packages/ai/src/route/send.ts:32]。
- **`custom` API 不支持 compaction**：`textOperations().compact` 对 `Api.make` 创建的自定义 API 直接返回 `Unsupported` [E: packages/ai/src/route/client.ts:483]。
- **模型必须来自 Provider**：`packages/ai` 不导出独立的模型构造器或 `update` 方法，改动模型参数只能用对象展开（spread）复制 [E: packages/ai/AGENTS.md:22]。

## Sources

- `packages/ai/AGENTS.md`
- `packages/ai/src/index.ts`
- `packages/ai/src/effect.ts`
- `packages/ai/src/ai.ts`
- `packages/ai/src/ai-service.ts`
- `packages/ai/src/api.ts`
- `packages/ai/src/apis.ts`
- `packages/ai/src/effect-api.ts`
- `packages/ai/src/promise-api.ts`
- `packages/ai/src/promise-error.ts`
- `packages/ai/src/promise-provider.ts`
- `packages/ai/src/promise-schema.ts`
- `packages/ai/src/promise-websocket.ts`
- `packages/ai/src/promise-websocket-source.ts`
- `packages/ai/src/fetch-middleware.ts`
- `packages/ai/src/websocket.ts`
- `packages/ai/src/route/client.ts`
- `packages/ai/src/route/protocol.ts`
- `packages/ai/src/route/endpoint.ts`
- `packages/ai/src/route/auth.ts`
- `packages/ai/src/route/send.ts`
- `packages/ai/src/route/framing.ts`
- `packages/ai/src/route/executor.ts`
- `packages/ai/src/route/executor-service.ts`
- `packages/ai/src/route/transport/http.ts`
- `packages/ai/src/route/transport/websocket.ts`
- `packages/ai/src/route/transport/websocket-channel.ts`
- `packages/ai/src/route/transport/websocket-pool.ts`

## 相关

- [llm-schema.md](./llm-schema.md)
- [llm-protocols.md](./llm-protocols.md)
- [llm-tools.md](./llm-tools.md)
- [ai-multimodal.md](./ai-multimodal.md)
- [ai-rs.md](./ai-rs.md)
- [auth.md](./auth.md)
- [llm-event-catalog.md](../../reference/llm-event-catalog.md)
- [llm-protocol-catalog.md](../../reference/llm-protocol-catalog.md)
- [llm-provider-facade-catalog.md](../../reference/llm-provider-facade-catalog.md)
- [v2-provider-turn.md](../../spine/v2-provider-turn.md)
