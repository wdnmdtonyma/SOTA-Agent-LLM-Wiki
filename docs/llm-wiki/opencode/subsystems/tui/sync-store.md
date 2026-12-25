---
id: tui.sync-store
title: TUI 响应式服务端状态同步
kind: subsystem
tier: T2
v: na
source:
  - packages/tui/src/context/client.tsx
  - packages/tui/src/context/data.tsx
  - packages/tui/src/context/location.tsx
  - packages/client/src/solid/index.ts
  - packages/client/src/solid/connection.ts
  - packages/client/src/solid/data.ts
  - packages/client/src/solid/retention.ts
  - packages/client/src/solid/usage.ts
  - packages/client/src/solid/pty.ts
symbols: [ClientProvider, useClient, DataProvider, useData, createClientConnection, createData, createSessionRetention, lastAssistantWithUsage, locationKey, settleMs]
related: [tui.architecture, tui.session-screen, spine.v2-event-sourcing, server-api.overview, sdk.overview, ref.events, tui.cli-rs]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode `2.6.7` 把客户端响应式状态缓存与 SSE 重连从 TUI 抽离至 `@opencode/client/solid`（核心 `createData()` 与 `createClientConnection()`）；`packages/tui/src/context/data.tsx` 在其上叠加 `media:<hash>` 引用改写、按需丢弃内联截图载荷以及标题生成 pending 状态 [E: packages/client/src/solid/index.ts:1] [E: packages/tui/src/context/data.tsx:14]。

## 能回答的问题

- `@opencode/client/solid` 提供哪五个共享模块，TUI 与其他 SolidJS 客户端如何复用它们？
- `createClientConnection()` 如何管理 SSE 事件流、10ms 批处理、45s 空闲看门狗与托管服务重连？
- `createData()` 的 SolidJS store 有哪些顶级域、分页大小与 `150ms` 防抖机制？
- 乐观发送（`outbox`、`sessionOutbox`、`sending` 串行链）与消息乱序合并（`mergeAssistant`）如何避免状态回退？
- `DataProvider` 为何把 `client.api` 包成 `withMediaRefs(client.api)` 并动态读取 `omitToolFileData`？

## 职责边界

- **所属层**：客户端连接与增量投影层（`v: na`）。底层服务端事件模型见 [spine.v2-event-sourcing](../../spine/v2-event-sourcing.md)，完整事件清单见 [ref.events](../../reference/events.md)。
- **TUI 与共享包的分工**：
  - `@opencode/client/solid` 负责协议无关的 SSE 连接状态机、Solid store 投影、会话淘汰策略、上下文用量计算与 PTY 消息 Schema，无 TUI 渲染依赖 [E: packages/client/src/solid/index.ts:1]。
  - `packages/tui/src/context/client.tsx` 把 `OpenCodeClient`、`createGlobalEmitter` 事件总线、`persistentPty` 客户端与 `media` 缓存绑定到 `ClientContext` [E: packages/tui/src/context/client.tsx:28]。
  - `packages/tui/src/context/data.tsx` 包装 `createData()`，确保结果严格满足 `Plugin.Context["data"]` 契约，并补充 `location.sync()` 级联刷新与 `session.title.generate()` [E: packages/tui/src/context/data.tsx:38]。
- **Rust 对应实现**：`packages/cli-rs/crates/store` 以锁定 `State` + 256 条变更日志 `Changes` 移植了 `createData` 的语义，详见 [tui.cli-rs](./cli-rs.md)。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/client/src/solid/connection.ts` | 279 行 SSE 连接管理器：`createClientConnection()`、批处理队列、超时看门狗与 `resync()` [E: packages/client/src/solid/connection.ts:41] |
| `packages/client/src/solid/data.ts` | 2,865 行响应式 store 核心：`createData()`、`createSync()`、`mergeAssistant()`、`admitLocal()`、`retractLocal()` [E: packages/client/src/solid/data.ts:414] |
| `packages/client/src/solid/retention.ts` | `createSessionRetention()`：按最近访问与保留集合淘汰根会话树 [E: packages/client/src/solid/retention.ts:4] |
| `packages/client/src/solid/usage.ts` | `lastAssistantWithUsage()`：定位最近一次已完成 compaction 后、revert 边界前的 assistant token 用量 [E: packages/client/src/solid/usage.ts:8] |
| `packages/client/src/solid/pty.ts` | `PersistentPtyMessage` Effect Schema 与 WebSocket 持久终端客户端 [E: packages/client/src/solid/pty.ts:7] |
| `packages/tui/src/context/client.tsx` | 绑定 `api`、事件总线、`persistentPty`、`media` 缓存与托管服务 `reconnect`/`restart` [E: packages/tui/src/context/client.tsx:16] |
| `packages/tui/src/context/data.tsx` | TUI 定制层：`withMediaRefs`、`omitToolFileData` 开关、`restoreFiles()` 与标题生成状态 [E: packages/tui/src/context/data.tsx:14] |
| `packages/tui/src/context/location.tsx` | 追踪当前激活的 Location 引用并触发同步 [E: packages/tui/src/context/location.tsx:15] |

## 数据模型

### `createData()` Store 结构

Store 分五大根切片 [E: packages/client/src/solid/data.ts:130]：

- `session`：`info`（会话元数据）、`missing`、`family`（以根会话或已知最远祖先为键的平铺家族 ID 索引）、`active`（`"idle" | "running"`）、`message`（有序消息数组）、`messageCursor`、`messageLoading`、`pending`（未消费 inbox 项）、`permission`、`form`（以 sessionID 或临时 `"global"` 为键的待答表单）。
- `project`：`info` 与已保存权限 `permission`。
- `location`：按 `locationKey(location)`（`JSON.stringify([directory, workspaceID])`）索引的 `LocationData`，含 `info`、`vcs`、`agent`、`command`、`config`、`integration`、`mcpServer`、`mcpResource`、`model`、`provider`、`reference`、`websearch`、`usageLimits`、`shell`（仅运行中）、`skill` 与服务端下发的 `flags` [E: packages/client/src/solid/data.ts:106] [E: packages/client/src/solid/data.ts:160]。
- `job` / `jobTree`：按 job ID 索引的后台任务，以及按树根会话 ID 维护的所属 job ID 集合（因 `session.info` 仅达直接子会话，防止孙会话 job 丢失）[E: packages/client/src/solid/data.ts:157]。

关键常量：

| 常量 | 值 | 含义 |
| --- | --- | --- |
| `messagePageLimit` | `20` | 单页消息拉取条数 [E: packages/client/src/solid/data.ts:93] |
| `bridgePageLimits` | `[20, 40, 140]` | 重连或跳过事件导致最新页与已加载历史断开时的递增补洞分页上限 [E: packages/client/src/solid/data.ts:96] |
| `settleMs` | `150` | 同键事件突发时的尾部防抖重拉窗口 [E: packages/client/src/solid/data.ts:98] |
| `SEQUENCE_HANDOFF_MS` | `250` | 保持长连接的请求在 `sending` 链中释放下一请求的等待窗口 [E: packages/client/src/solid/data.ts:411] |
| `DELETED_SESSION_LIMIT` | `512` | 已删除会话记录上限 [E: packages/client/src/solid/data.ts:412] |
| `connectTimeout` / `defaultReconnectDelay` | `2_000` / `1_000` | SSE 连接建立超时与默认重连间隔（ms）[E: packages/client/src/solid/connection.ts:33] |
| `defaultIdleTimeout` | `45_000` | 静默断流检测阈值（服务端每 15s 发 keepalive）[E: packages/client/src/solid/connection.ts:26] [E: packages/client/src/solid/connection.ts:36] |
| `foregroundIdleThreshold` | `20_000` | 浏览器类页面切回前台时判定半开连接的静默阈值 [E: packages/client/src/solid/connection.ts:39] |

## 控制流

### 1. SSE 连接与批处理（`createClientConnection`）

1. 发起 `api.event.subscribe({ signal, onActivity: touch })`，校验首条事件必须是 `server.connected`，否则中止并重连 [E: packages/client/src/solid/connection.ts:99]。
2. 每次收到任意字节（包括 keepalive 注释）都会调用 `touch()` 重置 `45s` 空闲看门狗 [E: packages/client/src/solid/connection.ts:89]。
3. 非首条事件先推入 `pending` 队列，每 `flushInterval`（默认 `10ms`）在一个 SolidJS `batch()` 内批量派发给 `options.onEvent` [E: packages/client/src/solid/connection.ts:67]。
4. 断连后若提供 `options.reconnect`（托管背景服务模式），先尝试重新发现/拉起服务并热替换 `ClientProvider` 闭包中的 `api`、`url`、`headers` 与 `persistentPty`；第 1 次重连成功取得新端点时会立即跳过等待重试 [E: packages/client/src/solid/connection.ts:167] [E: packages/tui/src/context/client.tsx:38]。
5. 连接状态历史最多保留 `50` 条 `client.connection` 记录供调试面板读取 [E: packages/client/src/solid/connection.ts:35] [E: packages/client/src/solid/connection.ts:62]。

### 2. 串行重验证与防竞态合并

- **`createSync()`**：按 key 追踪加载状态（`true` 已新鲜、`Pending` 进行中）。若读请求在飞行途中发生 `invalidate(key)`，仅把已启动（`started: true`）的条目置 `invalidated = true`，后续 `run()` 会串联在前一次 `promise` 之后执行，确保旧响应绝不会覆盖新响应 [E: packages/client/src/solid/data.ts:332]。
- **`mergeAssistant()`**：当拉取快照与流式事件交错时，按 `tool:<id>` 或 `text:<ordinal>` / `reasoning:<ordinal>` 键逐 part 合并，保留更长的实时流文本或进行中的 tool metadata，同时不回退已完成状态 [E: packages/client/src/solid/data.ts:253]。
- **乐观发送与串行链**：`outbox` 跟踪等待 durable echo 的乐观 inbox ID；`sessionOutbox` / `creating` 保证对新建会话发出的 `prompt()` 等待创建请求完成；`sending` 按会话串行化 `prompt`、`compact` 与带 `sequence` 标记的请求 [E: packages/client/src/solid/data.ts:592]。
- **媒体引用与按需裁剪**：TUI `DataProvider` 仅给 transcript store 传入 `withMediaRefs(client.api)` 使媒体以 `media:<hash>` 存储，而插件与直调仍保留内联字节 [E: packages/tui/src/context/data.tsx:18]。当 `useTranscriptMedia()` 关闭时，`omitToolFileData` 把工具结果中的 `data:` URI 截空为 `data:<mime>;base64,` 以避免 V8 sliced string 锁住整张截图；重新开启时触发 `data.session.message.restoreFiles()` 回填 [E: packages/client/src/solid/data.ts:204] [E: packages/tui/src/context/data.tsx:26]。

## 设计动机与权衡

- **无全局后台轮询**：断连重连后 `createData` 只失效缓存，由当前活跃 UI 所有者（如会话路由、侧边栏）按需重新 `sync()`，避免大量历史标签页在重连瞬间掀起请求风暴 [E: packages/client/src/solid/data.ts:414]。
- **150ms 突发防抖**：目录/模型/技能等 `catalogEvents`（`provider.updated`、`model.updated`、`agent.updated`、`command.updated`、`skill.updated`）频繁连续到达时，通过 `settle()` 合并为单次刷新 [E: packages/client/src/solid/data.ts:164] [E: packages/client/src/solid/data.ts:449]。
- **断开的历史页保护**：`anchored` 集合区分“由分页读取或创建确立起点”的会话与“仅靠零散事件拼装”的会话；只有前者在刷新最新页时保留更早的历史页，并使用 `[20, 40, 140]` 递增窗口桥接缺口 [E: packages/client/src/solid/data.ts:96] [E: packages/client/src/solid/data.ts:498]。

## Gotcha

- `omitFileData()` 刻意用 `` `data:${item.mime};base64,` `` 重新拼接空字符串而不是 `.slice()`，因为 V8 sliced string 会让原大 base64 字符串继续驻留堆内存 [E: packages/client/src/solid/data.ts:204]。
- `global` MCP elicitation 表单暂未绑定真实会话 ID，`FormWithLocation` 必须额外附带 `event.location` 并在取消/提交时附带 `x-opencode-directory` 请求头 [E: packages/client/src/solid/data.ts:103] [E: packages/client/src/solid/data.ts:314]。
- `session.title.generate()` 在调用 `session.update({ sessionID, title: "" })` 后主动 `invalidate` 并 `sync`，以防 HTTP 响应先于重命名事件到达导致 shimmer 状态提前闪烁 [E: packages/tui/src/context/data.tsx:52]。

## Sources

- `packages/client/src/solid/index.ts`
- `packages/client/src/solid/connection.ts`
- `packages/client/src/solid/data.ts`
- `packages/client/src/solid/retention.ts`
- `packages/client/src/solid/usage.ts`
- `packages/client/src/solid/pty.ts`
- `packages/tui/src/context/client.tsx`
- `packages/tui/src/context/data.tsx`
- `packages/tui/src/context/location.tsx`

## 相关

- [tui.architecture](./architecture.md)
- [tui.session-screen](./session-screen.md)
- [spine.v2-event-sourcing](../../spine/v2-event-sourcing.md)
- [server-api.overview](../../surface/server-api/overview.md)
- [sdk.overview](../../surface/sdk/overview.md)
- [ref.events](../../reference/events.md)
- [tui.cli-rs](./cli-rs.md)
