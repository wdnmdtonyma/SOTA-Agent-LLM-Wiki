---
id: session-v2.model-resolution
title: Runner 模型解析、请求构建、传输与重试
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/session/runner/model.ts
  - packages/core/src/session/model-request.ts
  - packages/core/src/session/model-transport.ts
  - packages/core/src/session/runner/retry.ts
  - packages/core/src/model-retry.ts
  - packages/core/src/session/affinity.ts
  - packages/core/src/model-resolver.ts
symbols:
  - SessionRunnerModel
  - SessionRunnerModel.Service
  - SessionRunnerModel.routeKey
  - SessionRunnerModel.resolved
  - ModelNotSelectedError
  - ModelUnavailableError
  - SessionModelRequest
  - SessionModelRequest.Service
  - SessionModelRequest.outputLimit
  - SessionModelRequest.replay
  - SessionModelRequest.baseTranscript
  - SessionModelRequest.unsupportedParts
  - SessionModelRequest.boundMedia
  - SessionModelRequest.measureMedia
  - SessionModelRequest.mediaBytes
  - SessionModelRequest.WINDOW_HEADROOM
  - SessionModelTransport
  - SessionModelTransport.Service
  - SessionModelTransport.IDLE_TIMEOUT_MS
  - SessionRunnerRetry
  - SessionRunnerRetry.policy
  - SessionRunnerRetry.make
  - ModelRetry
  - ModelRetry.policy
  - ModelRetry.retry
  - ModelRetry.retryOneShot
  - SessionAffinity
  - SessionAffinity.get
related:
  - spine.v2-provider-turn
  - session-v2.message-lowering
  - session-v2.compaction
  - session-v2.usage-stats-errors
  - session-v2.search-revert-transfer
  - model-layer.model-catalog-v2
  - model-layer.llm-protocols
  - provider.resolution
  - plugin-api.v2-hooks
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `SessionRunnerModel`、`SessionModelRequest`、`SessionModelTransport`、`SessionRunnerRetry`、`ModelRetry` 与 `SessionAffinity` 共同完成单次模型调用前后的选型、请求装配、多模态裁剪、WebSocket 复用与分级退避重试；底层 route 构造已委托给 Location-scoped `ModelResolver.Service`。

## 能回答的问题

- 会话没有显式 `session.model` 时，`SessionRunnerModel.select` 按什么优先级选出模型？
- `experimental.model.resolve` hook 允许改写哪些字段，为什么限制同一 provider？
- `SessionModelRequest` 怎样计算 `outputLimit`、清理不支持或超预算的多模态附件并应用插件 HTTP/WebSocket hook？
- `SessionModelTransport` 如何以全局 WebSocket 连接池复用会话级长连接并挂载单次请求拦截器？
- `ModelRetry` 对普通失败、网络不可达、证书错误、超时与 one-shot 请求分别采用什么预算？
- `SessionAffinity.get` 如何为父子会话与 fork 会话生成缓存路由键？

## 职责边界

- `SessionRunnerModel`（Location-scoped `@opencode/SessionRunnerModel`）：根据会话、Agent、历史最近模型与 fallback 选出 `Model.Info`，触发 `experimental.model.resolve` hook，再委托 `ModelResolver.Service` 得到可执行 `Resolved` 对象，不直接维护 catalog 或凭据。[E: packages/core/src/session/runner/model.ts:57] [E: packages/core/src/session/runner/model.ts:100] [E: packages/core/src/session/runner/model.ts:155]
- `SessionModelRequest`（Location-scoped `@opencode/SessionModelRequest`）：把消息历史、系统提示、工具定义、输出上限、多模态过滤/预算、affine header、`model.request` / `http.*` / `experimental.ws.*` hooks 与交互错误捕获封装为 `Prepared`。[E: packages/core/src/session/model-request.ts:469] [E: packages/core/src/session/model-request.ts:488] [E: packages/core/src/session/model-request.ts:646]
- `SessionModelTransport`（Global-scoped `@opencode/SessionModelTransport`）：持有进程级 `WebSocket.pool`，通过 `Context.Reference` `CurrentInterceptor` 把单次调用的 `handshake` / `send` / `receive` 钩子路由到当前 fiber。[E: packages/core/src/session/model-transport.ts:34] [E: packages/core/src/session/model-transport.ts:45] [E: packages/core/src/session/model-transport.ts:91]
- `ModelRetry` 与 `SessionRunnerRetry`：`ModelRetry` 定义无状态/单次调用的通用退避策略与错误分类；`SessionRunnerRetry` 叠加插件 `session.retry` hook 与 `SessionEvent.RetryScheduled` 持久化事件发布。[E: packages/core/src/model-retry.ts:75] [E: packages/core/src/session/runner/retry.ts:30] [E: packages/core/src/session/runner/retry.ts:55]
- `SessionAffinity`：纯函数，决定请求用于 provider prompt cache 亲和路由的会话键。[E: packages/core/src/session/affinity.ts:7]

## 关键文件与服务作用域

| 模块 | 文件 | 作用域 / 服务 Tag | 核心职责 |
|---|---|---|---|
| `SessionRunnerModel` | `packages/core/src/session/runner/model.ts` | Location (`@opencode/SessionRunnerModel`) | `select` / `resolve` 模型选型与 `experimental.model.resolve` 改写 |
| `ModelResolver` | `packages/core/src/model-resolver.ts` | Location（由 `SessionRunnerModel.node` 依赖） | 具体 route 构造与变体/包/配置/初始化错误（保留 `SessionRunnerModel.*` 错误 tag） |
| `SessionModelRequest` | `packages/core/src/session/model-request.ts` | Location (`@opencode/SessionModelRequest`) | `primary` / `compaction` / `generate` / `title` / `provider` 五类请求装配 |
| `SessionModelTransport` | `packages/core/src/session/model-transport.ts` | Global (`@opencode/SessionModelTransport`) | 会话级 WebSocket 连接池、指标 `opencode_session_websocket_events_total` 与关闭 |
| `SessionRunnerRetry` | `packages/core/src/session/runner/retry.ts` | 纯函数模块 | 封装 `ModelRetry.policy`、`session.retry` hook 与 `RetryScheduled` 事件 |
| `ModelRetry` | `packages/core/src/model-retry.ts` | 纯函数模块 | 常规/不可达/超时/one-shot 退避调度与证书错误短路 |
| `SessionAffinity` | `packages/core/src/session/affinity.ts` | 纯函数模块 | `parentID ?? fork?.sessionID ?? id` |

## 数据模型与核心常量

### 错误与返回值

- `ModelNotSelectedError`（tag `SessionRunnerModel.ModelNotSelectedError`）与 `ModelUnavailableError`（tag `SessionRunnerModel.ModelUnavailableError`）在 `runner/model.ts` 定义，后者对已废弃的 `azure-cognitive-services` 与 `google-vertex-anthropic` 给出迁移提示。[E: packages/core/src/session/runner/model.ts:17] [E: packages/core/src/session/runner/model.ts:26] [E: packages/core/src/session/runner/model.ts:31] [E: packages/core/src/session/runner/model.ts:33]
- `ModelResolver` 仍沿用 `SessionRunnerModel.*` 前缀的 tagged error（`VariantUnavailableError`、`UnsupportedPackageError`、`ModelConfigurationError`、`ModelInitializationError`、`UnresolvedProviderVariablesError`、`UnsupportedCompactionError`）。[E: packages/core/src/model-resolver.ts:30] [E: packages/core/src/model-resolver.ts:43] [E: packages/core/src/model-resolver.ts:60] [E: packages/core/src/model-resolver.ts:75] [E: packages/core/src/model-resolver.ts:90] [E: packages/core/src/model-resolver.ts:103]
- `SessionRunnerModel.routeKey(resolved)` 返回 `${providerID}/${id}/${baseURL}`，使同一路由下的学习状态（如限额）可跨会话共享；`SessionRunnerModel.resolved(model, options)` 为测试与嵌入场景构造 `Resolved`。[E: packages/core/src/session/runner/model.ts:60] [E: packages/core/src/session/runner/model.ts:64]
- `SessionModelRequest.Prepared<Event>` 返回 `event`、`request`、`options`、可选 `context`（WebSocket 连接池与拦截器）、`retry` 触发函数及带交互错误解包的 `executeTool`。[E: packages/core/src/session/model-request.ts:83]

### 请求与重试阈值常量

| 常量 | 值 | 定义位置 | 用途 |
|---|---|---|---|
| `IMAGE_BYTES_TRIGGER` / `TARGET` | 25 MiB / 15 MiB | `model-request.ts:58` | 内联图片 base64 长度超过 trigger 时从最旧裁到 target |
| `AUDIO_VIDEO_TRIGGER` / `TARGET` | 60 MiB / 4 个；30 MiB / 2 个 | `model-request.ts:62` | 音视频联合预算，与图片叠加后低于 Gemini 100 MB 内联上限 |
| `OUTPUT_TOKEN_FALLBACK` / `MAX` / `MIN` | `32_000` / `256_000` / `1_024` | `model-request.ts:67` | `outputLimit` 的缺省、封顶与最小下限 |
| `ESTIMATE_ERROR` / `WINDOW_HEADROOM` | `0.15` / `0.01` | `model-request.ts:71` | 估算误差余量与普通回合预留窗口比例 |
| `IDLE_TIMEOUT_MS` | `30 * 60 * 1000` | `model-transport.ts:15` | 推理模型长静默期间的 WebSocket 空闲超时 |
| `RETRY_AFTER_MAX` | `15 minutes` | `model-retry.ts:12` | 截断 provider 返回的 `retryAfterMs` |
| `UNREACHABLE_WINDOW` / `GAP_MAX` | `1 hour` / `30_000 ms` | `model-retry.ts:44` | 断网/DNS 类故障独立重试窗口与最大间隔 |
| `MAX_TIMEOUT_RETRIES` / `ONE_SHOT_RETRIES` | `3` / `3` | `model-retry.ts:73`, `model-retry.ts:115` | 超时重试上限与 one-shot 计费请求重试上限 |

## 控制流

### 1. 模型选型与解析（`SessionRunnerModel`）

1. `select` 惰性调用 `available()`，按四级顺序查找模型：显式 `session.model` → 当前 `agents.select(session.agent).info?.model` → `store.lastModel(session.id)`（防止全局默认切换导致进行中会话中途换模）→ `resolver.fallback()`；均无结果时抛出 `ModelNotSelectedError`。[E: packages/core/src/session/runner/model.ts:100] [E: packages/core/src/session/runner/model.ts:108] [E: packages/core/src/session/runner/model.ts:117] [E: packages/core/src/session/runner/model.ts:122] [E: packages/core/src/session/runner/model.ts:125] [E: packages/core/src/session/runner/model.ts:127]
2. 若显式 `session.model` 未出现在 `available()` 中，且该 provider 配置了 `experimental.identity`，则先调用 `identities.token(named)` 以触发登录授权错误（映射为 `Integration.AuthorizationError`），否则抛出 `ModelUnavailableError`。[E: packages/core/src/session/runner/model.ts:112] [E: packages/core/src/session/runner/model.ts:114] [E: packages/core/src/session/runner/model.ts:115]
3. `resolve` 触发 `hooks.trigger("session", "experimental.model.resolve", ...)`；若引用未变化则直接调用 `resolver.resolveModel(selected.info, selected.variant)`，若发生改写则**仅允许同 provider** 调用 `resolver.resolve(model)`（底层 `ModelResolver.Error` 照常上抛），跨 provider 或 `resolve` 返回 `undefined` 时报 `ModelUnavailableError`。[E: packages/core/src/session/runner/model.ts:138] [E: packages/core/src/session/runner/model.ts:145] [E: packages/core/src/session/runner/model.ts:147] [E: packages/core/src/session/runner/model.ts:149]

### 2. 请求构建与多模态治理（`SessionModelRequest`）

1. `replay` 调用 `toLLMMessages` 降低历史消息，保留存储的 `metadata` 供 hook 读取，并通过 `SessionProjectFallback.attachFiles` 把用户 `file://` 附件挂到 WeakMap 中；`baseTranscript` 在此基础上组装 agent/默认系统提示与渲染后的 `initial` instructions。[E: packages/core/src/session/model-request.ts:126] [E: packages/core/src/session/model-request.ts:136] [E: packages/core/src/session/model-request.ts:144] [E: packages/core/src/session/model-request.ts:154]
2. `prepare` 为工具定义做深拷贝并记录对象身份到原始 `Tool` 的映射（hook 通过搬移定义对象到新键名来重命名工具，未匹配到身份或原始键名的新造条目会被丢弃）。[E: packages/core/src/session/model-request.ts:502] [E: packages/core/src/session/model-request.ts:529]
3. 仅当存在对应 provider 的 `context` / `compaction` / `generate` / `title` hook 时才把消息转换成 hook 形状；默认 `maxTokens` 对 `primary`/`generate` 传入 `WINDOW_HEADROOM`（1%），对 `compaction` 传入 0 headroom，对 `title` 留空交由 provider 决定。[E: packages/core/src/session/model-request.ts:508] [E: packages/core/src/session/model-request.ts:518] [E: packages/core/src/session/model-request.ts:520] [E: packages/core/src/session/model-request.ts:521]
4. 当 `full_codemode` flag 开启且最终工具集包含 `execute` 时，将 `system[0]` 中的 `PARALLEL_TOOLS_LINE` 替换为 `CODEMODE_PARALLEL_LINE`。[E: packages/core/src/session/model-request.ts:471] [E: packages/core/src/session/model-request.ts:535]
5. 使用 `GenerationOptions.fields` 把 `shaped.options` 拆分为标准生成参数与 `native` 透传参数，计算 `SessionAffinity.get(session)` 并写入 `x-opencode-session-id`、`x-session-affinity`、`X-Session-Id`、`x-opencode-session` 及可选父会话头；满足 `/^ses_[0-9a-f]{64}$/` 时剥离 `ses_` 前缀作为 `request.affinity`。[E: packages/core/src/session/model-request.ts:542] [E: packages/core/src/session/model-request.ts:545] [E: packages/core/src/session/model-request.ts:550] [E: packages/core/src/session/model-request.ts:560]
6. 在发送前剥离消息的 `metadata`，依次执行 `unsupportedParts`（校验 base64 合法性、嗅探真实 MIME 并修复、拦截 `xai` 非 PNG/JPEG/WEBP 图片、按 `AUDIO_APIS`/`VIDEO_APIS` 校验协议能力、拦截加密 PDF）与 `boundMedia`（先应用默认图片/音视频预算，再叠加 `MediaLimit.Service` 按会话与模型学习到的计数和总字节上限）。[E: packages/core/src/session/model-request.ts:206] [E: packages/core/src/session/model-request.ts:210] [E: packages/core/src/session/model-request.ts:218] [E: packages/core/src/session/model-request.ts:225] [E: packages/core/src/session/model-request.ts:229] [E: packages/core/src/session/model-request.ts:382] [E: packages/core/src/session/model-request.ts:564] [E: packages/core/src/session/model-request.ts:574]
7. `provider` 先通过 `SessionProjectFallback.resolve` 推断 `x-opencode-project`，再触发 `model.request` hook（允许改写 `baseURL` 与 `headers`）；若注册了 `http.request` 或 `http.response` hook，则包装 `StreamOptions.http`（若 hook 未替换 `Request` 实例，直接复用原始 body 以免内存中复制整批截图）。[E: packages/core/src/session/model-request.ts:581] [E: packages/core/src/session/model-request.ts:648] [E: packages/core/src/session/model-request.ts:666] [E: packages/core/src/session/model-request.ts:682]
8. 仅当调用方传入 `webSocket: "session"` 且 `model.transport === "websocket"` 时挂载 `experimental.ws.handshake` / `send` / `receive` 拦截器并注入 `options.webSocket`。[E: packages/core/src/session/model-request.ts:586] [E: packages/core/src/session/model-request.ts:590] [E: packages/core/src/session/model-request.ts:614]
9. `executeTool` 使用 `Effect.catchCauseFilter` 从 defect 或 `Tool.Error.error` 中提取 `Permission.DeclinedError`、`Permission.CancelledError`、`QuestionTool.CancelledError` 并提升为 typed failure，以便中断当前步骤而不被插件误吞。[E: packages/core/src/session/model-request.ts:626] [E: packages/core/src/session/model-request.ts:628] [E: packages/core/src/session/model-request.ts:634]

### 3. WebSocket 连接池与传输拦截（`SessionModelTransport`）

`layer` 调用 `WebSocket.pool` 并把 `onEvent` 上报为递增计数器 `opencode_session_websocket_events_total`（事件名与 `reason` 中的 `-` 统一转为 `_`）。`onHandshake`、`onSend`、`onReceive` 从当前 fiber 的 `CurrentInterceptor` 读取回调；`context(interceptor)` 同时注入 `WebSocket.Service` 与 `CurrentInterceptor`。[E: packages/core/src/session/model-transport.ts:9] [E: packages/core/src/session/model-transport.ts:50] [E: packages/core/src/session/model-transport.ts:56] [E: packages/core/src/session/model-transport.ts:65] [E: packages/core/src/session/model-transport.ts:83]

### 4. 分级重试策略（`ModelRetry` / `SessionRunnerRetry`）

1. `isCertificateFailure` 命中常见 TLS/证书校验正则的 `Network` 错误时直接返回 `undefined`，终止重试。[E: packages/core/src/model-retry.ts:56] [E: packages/core/src/model-retry.ts:82]
2. `isUnreachable` 匹配 `ENOTFOUND`、`EAI_AGAIN`、`ENETUNREACH`、`EHOSTUNREACH`、`ENETDOWN`（刻意排除 `ECONNREFUSED`），走独立的 `unreachableSchedule`（2s 起指数退避、单次封顶 30s、持续 1h、含 jitter 后再次封顶 30s），不消耗常规预算。[E: packages/core/src/model-retry.ts:43] [E: packages/core/src/model-retry.ts:48] [E: packages/core/src/model-retry.ts:59] [E: packages/core/src/model-retry.ts:85]
3. 常规 `schedule` 从 2s 指数退避、单次封顶 10s、最多 10 次（无 jitter 时约 84s），含 jitter 并取与 `retryAfterMs`（封顶 15 分钟）的较大值；`Timeout` 次数超过 `MAX_TIMEOUT_RETRIES`（3）后停止重试。[E: packages/core/src/model-retry.ts:16] [E: packages/core/src/model-retry.ts:25] [E: packages/core/src/model-retry.ts:32] [E: packages/core/src/model-retry.ts:91] [E: packages/core/src/model-retry.ts:95]
4. `retryOneShot` 仅在 `notRun` 判定请求明显未被 provider 执行时重试（最多 3 次）：尊重 `x-should-retry` 响应头，跳过 `ContentFilter`，接受 `RateLimit`、`Provider` 503/529、`delivery === "not-sent"` 或 `NOT_SENT_CODES`（`ECONNREFUSED`/`ENOTFOUND`/`EAI_AGAIN`）。[E: packages/core/src/model-retry.ts:115] [E: packages/core/src/model-retry.ts:117] [E: packages/core/src/model-retry.ts:119] [E: packages/core/src/model-retry.ts:122] [E: packages/core/src/model-retry.ts:134]
5. `SessionRunnerRetry.policy` 在 `ModelRetry.policy` 之后触发 `session.retry` hook，允许插件否决重试或改写延迟（非有限或负值回落原延迟）；`make().wait` 先发布 `SessionEvent.RetryScheduled`（携带 `at = scheduled + delay`），再按扣除发布耗时后的剩余毫秒 sleep。[E: packages/core/src/session/runner/retry.ts:37] [E: packages/core/src/session/runner/retry.ts:48] [E: packages/core/src/session/runner/retry.ts:65] [E: packages/core/src/session/runner/retry.ts:73]

## 设计动机与权衡

- **滞回裁剪保护 Prompt Cache**：`bound` 只在累计内联大小或数量突破 `trigger` 时才将最旧前缀裁至 `target`，而非每次新增附件就滑动截断点，从而在 `(trigger - target)` 间隔内保持前缀稳定以复用 provider prompt cache。[E: packages/core/src/session/model-request.ts:433]
- **保持工具对象身份**：`prepare` 深拷贝工具 schema 给 hook，防止跨会话/跨步污染，同时允许 hook 安全重命名工具而不丢失真实执行目标。[E: packages/core/src/session/model-request.ts:502]
- **不可达与常规故障分池**：断网、VPN 切换期间每次尝试都失败在本地网络栈，独立 1 小时预算避免在恢复前耗尽常规 10 次重试额度。[E: packages/core/src/model-retry.ts:85]
- **单向请求复用体优化**：HTTP hook 若不更换 `Request` 对象，跳过 `clone().arrayBuffer()`，避免大截图双倍驻留内存。[E: packages/core/src/session/model-request.ts:682]

## gotcha

- `SessionAffinity.get` 目前只取一级 `parentID ?? fork?.sessionID ?? id`；多层嵌套 fork 并未持久化根缓存谱系（源码标注了待办注释），且 `model.request` hook 也尚未直接暴露 affinity 字段。[E: packages/core/src/session/affinity.ts:7] [E: packages/core/src/session/model-request.ts:560]
- `ModelResolver` 的多个错误类仍保留 `"SessionRunnerModel.*"` tag 字符串，按 `_tag` 或日志查询时不要假设它们叫 `ModelResolver.*`。[E: packages/core/src/model-resolver.ts:30]
- `SessionRunnerModel.resolve` 中 hook 若改写到另一个 `providerID`，即使目标模型存在于 catalog 也会直接抛出 `ModelUnavailableError`，因为凭据与 hook 作用域绑定在初次选中的 provider 上。[E: packages/core/src/session/runner/model.ts:147]
- `AUDIO_APIS` 仅允许 `generate-content`、`interactions`、`responses`，`VIDEO_APIS` 仅允许 `generate-content`、`interactions`；即使模型声明了音频/视频模态，走 Chat Completions 兼容端点仍会被替换为 `ERROR: Cannot read ...` 文本。[E: packages/core/src/session/model-request.ts:179] [E: packages/core/src/session/model-request.ts:180] [E: packages/core/src/session/model-request.ts:225]

## Sources

- `packages/core/src/session/runner/model.ts`
- `packages/core/src/session/model-request.ts`
- `packages/core/src/session/model-transport.ts`
- `packages/core/src/session/runner/retry.ts`
- `packages/core/src/model-retry.ts`
- `packages/core/src/session/affinity.ts`
- `packages/core/src/model-resolver.ts`

## 相关

- [V2 Provider Turn 流程](../../spine/v2-provider-turn.md)
- [Message Lowering](./message-lowering.md)
- [V2 自动/溢出与后台压缩](./compaction.md)
- [用量、统计、标题与错误归一](./usage-stats-errors.md)
- [搜索、回滚、移动与传输](./search-revert-transfer.md)
- [V2 模型目录](../model-layer/model-catalog-v2.md)
- [LLM 协议适配](../model-layer/llm-protocols.md)
- [Provider 解析](../../surface/providers/resolution.md)
- [V2 插件 Hooks](../../surface/plugin-api/v2-hooks.md)
