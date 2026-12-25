---
id: ref.events
title: Events Catalog (Durable, Bus & EventFeed Wire)
kind: catalog
tier: T3
v: v2
source:
  - packages/schema/src/event.ts
  - packages/schema/src/event-manifest.ts
  - packages/schema/src/durable-event-manifest.ts
  - packages/schema/src/session-event.ts
  - packages/schema/src/space.ts
  - packages/protocol/src/groups/event.ts
  - packages/core/src/bus.ts
  - packages/server/src/event-feed.ts
symbols:
  - Event
  - EventManifest
  - DurableEventManifest
  - OpenCodeEvent
  - EventFeed
  - Bus
  - SessionEvent
related:
  - persistence.eventing
  - spine.v2-event-sourcing
  - server.http-server
  - ref.data-model
  - ref.id-prefixes
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 在 `packages/schema/src/` 共定义 **121** 个 Schema 事件（**50** 个 `durable` + **71** 个 `ephemeral`），外加 `packages/core/src/` 中 **4** 个内部 `Bus.ephemeral` 事件；`EventManifest.ServerDefinitions` 收录 **104** 个公开事件，`EventManifest.Definitions` 收录 **116** 个，`DurableEventManifest.Durable` 收录 **50** 个持久事件；`OpenCodeEvent` SSE 线格式在 `ServerDefinitions` 基础上追加 **3** 个 `Space.Event`、`V2Event.rpc`（`rpc.*`）与合成的 `server.connected`，合计 **109** 个联合变体。

## 能回答的问题

- `Event.durable` 与 `Event.ephemeral` 信封结构有何区别，`Event.ID` 前缀是什么？
- `EventManifest.ServerDefinitions`（104）、`EventManifest.Definitions`（116）、`DurableEventManifest.Durable`（50）与 `OpenCodeEvent`（109）之间的精确包含关系是什么？
- 哪些事件属于 `SessionEvent` 的内部/重放专用持久事件，不出现在公开清单中？
- `EventFeed` 如何将 `Bus` 事件封装为 SSE `data:` 帧、处理慢消费者溢出与挂载扩展流（`Space.Event`）？

## 事件信封与清单层级

- **信封基础字段**（`packages/schema/src/event.ts`）：`Event.ID` 前缀为 `"evt_"`、`Event.Seq` 为 `>= 0` 品牌整数、`Event.Version` 为 `>= 1` 品牌整数 [E: packages/schema/src/event.ts:9]；`durable` 额外携带 `durable: { aggregateID, seq, version }` [E: packages/schema/src/event.ts:34]。
- **`DurableEventManifest.Durable`（50 个）**：由 `SessionEvent.DurableDefinitions`（**49** 个，含 47 个 `SessionEvent.Definitions` 持久项 + 2 个内部项 `session.usage.recorded` / `session.message.content.updated`）与 `Worktree.Event.Resolved`（**1** 个）组成，按 `"<type>.<version>"` 建立只读映射 [E: packages/schema/src/durable-event-manifest.ts:7]。
- **`EventManifest.ServerDefinitions`（104 个）**：`foundationDefinitions`（61）+ `featureDefinitions`（31）+ `SessionStatusEvent`（2）+ `TuiEvent`（4）+ `InstallationEvent`（2）+ `VcsEvent`（1）+ `McpEvent.{StatusChanged, ResourcesChanged, ExperimentalEvent}`（3）[E: packages/schema/src/event-manifest.ts:78]。
- **`EventManifest.Definitions`（116 个）**：在 `ServerDefinitions` 外追加 12 个事件：`lsp.updated`、`mcp.tools.changed`、`experimental.mcp.subscription.changed`、`command.executed`（V1 legacy）、`file.edited`（V1 filesystem）、`workspace.{ready,failed,status}`、`worktree.{ready,failed}`、`server.connected`、`global.disposed` [E: packages/schema/src/event-manifest.ts:94]。
- **SSE 线格式 `OpenCodeEvent`（`packages/protocol/src/groups/event.ts`）**：`GET /api/event` 输出 `StreamSse`，联合 `EventManifest.ServerDefinitions`（104）+ `Space.Event.Definitions`（3）+ `V2Event.rpc`（`rpc.*`，1）+ 合成的 `V2Event.server.connected`（1）= **109** 个成员 [E: packages/protocol/src/groups/event.ts:24]。
- **`EventFeed`（`packages/server/src/event-feed.ts`）**：默认单订阅队列容量 `SubscriberCapacity = 4_096`，以 `Queue.dropping` 建队列，满载即触发 `SubscriberOverflowError` 断流 [E: packages/server/src/event-feed.ts:8]；`frame()` 输出 ``data: ${JSON.stringify(event)}\n\n`` [E: packages/server/src/event-feed.ts:43]；`Extension.open(stream, send)` 允许外部（如 `Space` 订阅）向特定流注入不经过 `Bus` 的事件 [E: packages/server/src/event-feed.ts:34]。
- **`Bus`（`packages/core/src/bus.ts`）**：`latestSequence()` 对 Session 聚合会同时取 `event_sequence`、`event`、`session_message`、`session_inbox` 四表最大 `seq`，避免事件未落盘时序号回绕冲突 [E: packages/core/src/bus.ts:35]；`publish()` 在同一 SQLite `immediate` 事务内执行投影器（`project()`）与本地 `commit` 钩子 [E: packages/core/src/bus.ts:460]。

## `SessionEvent` 事件表（55 个）

| 事件 `type` | 持久性 / 版本 / 聚合 | 清单归属 | 源码 |
|---|---|---|---|
| `session.created` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:39] |
| `session.agent.selected` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:60] |
| `session.model.selected` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:71] |
| `session.moved` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:82] |
| `session.renamed` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:92] |
| `session.metadata.updated` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:102] |
| `session.permissions` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:112] |
| `session.viewed` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:122] |
| `session.archived` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:133] |
| `session.unarchived` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:140] |
| `session.message.content.updated` | durable v1 (`sessionID`) | 仅 `Durable`（内部/重放） | [E: packages/schema/src/session-event.ts:148] |
| `session.usage.recorded` | durable v1 (`sessionID`) | 仅 `Durable`（内部/重放） | [E: packages/schema/src/session-event.ts:160] |
| `session.usage.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:172] |
| `session.deleted` | durable v2 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:182] |
| `session.forked` | durable v2 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:192] |
| `session.inbox.delivered` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:213] |
| `session.inbox.enqueued` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:220] |
| `session.inbox.cancelled` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:230] |
| `session.inbox.delivery.changed` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:237] |
| `session.execution.started` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:245] |
| `session.execution.succeeded` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:248] |
| `session.execution.failed` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:251] |
| `session.execution.interrupted` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:258] |
| `session.instructions.updated` | durable v2 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:266] |
| `session.synthetic` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:284] |
| `session.skill.activated` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:297] |
| `session.shell.started` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:311] |
| `session.shell.ended` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:321] |
| `session.step.started` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:334] |
| `session.step.first-token` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:351] |
| `session.step.streamed` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:362] |
| `session.step.ended` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:372] |
| `session.step.failed` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:389] |
| `session.text.started` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:409] |
| `session.text.delta` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:421] |
| `session.text.ended` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:432] |
| `session.reasoning.started` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:447] |
| `session.reasoning.delta` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:460] |
| `session.reasoning.ended` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:471] |
| `session.tool.input.started` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:493] |
| `session.tool.input.delta` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:504] |
| `session.tool.input.ended` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:513] |
| `session.tool.called` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:524] |
| `session.tool.durable` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:540] |
| `session.tool.progress` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:551] |
| `session.tool.success` | durable v2 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:561] |
| `session.tool.failed` | durable v2 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:582] |
| `session.retry.scheduled` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:600] |
| `session.compaction.started` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:614] |
| `session.compaction.delta` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:625] |
| `session.compaction.ended` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:634] |
| `session.compaction.failed` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:652] |
| `session.revert.staged` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:668] |
| `session.revert.cleared` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:673] |
| `session.revert.committed` | durable v1 (`sessionID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-event.ts:674] |

## 其他 Schema 模块事件表（66 个）

| 事件 `type` | 持久性 / 版本 / 聚合 | 清单归属 | 源码 |
|---|---|---|---|
| `agent.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/agent.ts:11] |
| `artifact.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/artifact.ts:131] |
| `command.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/command.ts:7] |
| `config.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/config.ts:157] |
| `credential.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/credential.ts:18] |
| `credential.switched` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/credential.ts:22] |
| `filesystem.changed` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/filesystem.ts:8] |
| `form.created` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/form.ts:173] |
| `form.replied` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/form.ts:174] |
| `form.cancelled` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/form.ts:175] |
| `installation.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/installation-event.ts:6] |
| `installation.update-available` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/installation-event.ts:13] |
| `integration.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/integration.ts:61] |
| `experimental.job.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/job.ts:103] |
| `location.shutdown` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/location-event.ts:6] |
| `lsp.updated` | ephemeral | 仅 `Definitions`（非 `ServerDefinitions`） | [E: packages/schema/src/lsp-event.ts:5] |
| `mcp.tools.changed` | ephemeral | 仅 `Definitions`（非 `ServerDefinitions`） | [E: packages/schema/src/mcp-event.ts:6] |
| `mcp.resources.changed` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/mcp-event.ts:13] |
| `mcp.status.changed` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/mcp-event.ts:22] |
| `experimental.mcp.event` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/mcp-event.ts:32] |
| `experimental.mcp.subscription.changed` | ephemeral | 仅 `Definitions`（非 `ServerDefinitions`） | [E: packages/schema/src/mcp-event.ts:50] |
| `model.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/model.ts:14] |
| `models-dev.refreshed` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/models-dev.ts:5] |
| `permission.asked` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/permission.ts:45] |
| `permission.replied` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/permission.ts:46] |
| `persistent-pty.added` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/persistent-pty.ts:70] |
| `persistent-pty.removed` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/persistent-pty.ts:71] |
| `persistent-pty.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/persistent-pty.ts:72] |
| `plugin.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/plugin.ts:73] |
| `project.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/project.ts:61] |
| `provider.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/provider.ts:29] |
| `pty.created` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/pty.ts:37] |
| `pty.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/pty.ts:38] |
| `pty.exited` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/pty.ts:39] |
| `pty.deleted` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/pty.ts:40] |
| `experimental.push.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/push.ts:138] |
| `reference.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/reference.ts:8] |
| `server.connected` | ephemeral | `Definitions` + `OpenCodeEvent` 合成 | [E: packages/schema/src/server-event.ts:5] |
| `global.disposed` | ephemeral | 仅 `Definitions`（非 `ServerDefinitions`） | [E: packages/schema/src/server-event.ts:6] |
| `session.asset.added` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-asset.ts:96] |
| `session.asset.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-asset.ts:97] |
| `session.asset.removed` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-asset.ts:98] |
| `session.status` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-status-event.ts:35] |
| `session.idle` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/session-status-event.ts:46] |
| `shell.created` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/shell.ts:58] |
| `shell.exited` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/shell.ts:59] |
| `shell.deleted` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/shell.ts:60] |
| `skill.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/skill.ts:38] |
| `experimental.space.resync` | ephemeral | `EventFeed` 扩展流（不经 `Bus`） | [E: packages/schema/src/space.ts:81] |
| `experimental.space.updated` | ephemeral | `EventFeed` 扩展流（不经 `Bus`） | [E: packages/schema/src/space.ts:82] |
| `experimental.space.deleted` | ephemeral | `EventFeed` 扩展流（不经 `Bus`） | [E: packages/schema/src/space.ts:86] |
| `tui.prompt.append` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/tui-event.ts:11] |
| `tui.command.execute` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/tui-event.ts:13] |
| `tui.toast.show` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/tui-event.ts:40] |
| `tui.session.select` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/tui-event.ts:52] |
| `file.edited` | ephemeral | 仅 `Definitions`（非 `ServerDefinitions`） | [E: packages/schema/src/v1/filesystem.ts:6] |
| `command.executed` | ephemeral | 仅 `Definitions`（非 `ServerDefinitions`） | [E: packages/schema/src/v1/legacy-event.ts:8] |
| `vcs.branch.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/vcs-event.ts:7] |
| `websearch.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/websearch.ts:40] |
| `workspace.ready` | ephemeral | 仅 `Definitions`（非 `ServerDefinitions`） | [E: packages/schema/src/workspace-event.ts:13] |
| `workspace.failed` | ephemeral | 仅 `Definitions`（非 `ServerDefinitions`） | [E: packages/schema/src/workspace-event.ts:20] |
| `workspace.status` | ephemeral | 仅 `Definitions`（非 `ServerDefinitions`） | [E: packages/schema/src/workspace-event.ts:27] |
| `worktree.ready` | ephemeral | 仅 `Definitions`（非 `ServerDefinitions`） | [E: packages/schema/src/worktree-event.ts:7] |
| `worktree.failed` | ephemeral | 仅 `Definitions`（非 `ServerDefinitions`） | [E: packages/schema/src/worktree-event.ts:15] |
| `worktree.updated` | ephemeral | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/worktree.ts:55] |
| `worktree.resolved` | durable v1 (`projectID`) | `ServerDefinitions` + `Definitions` | [E: packages/schema/src/worktree.ts:60] |

## `packages/core` 内部事件（4 个）

| 事件 `type` | 持久性 | 归属 | 源码 |
|---|---|---|---|
| `instruction-discovery.updated` | ephemeral（`Bus.ephemeral`） | `packages/core` 内部 | [E: packages/core/src/instruction-discovery.ts:20] |
| `sdk.plugin.updated` | ephemeral（`Bus.ephemeral`） | `packages/core` 内部 | [E: packages/core/src/plugin/sdk.ts:9] |
| `shell-select.updated` | ephemeral（`Bus.ephemeral`） | `packages/core` 内部 | [E: packages/core/src/shell/select.ts:58] |
| `wellknown.updated` | ephemeral（`Bus.ephemeral`） | `packages/core` 内部 | [E: packages/core/src/wellknown.ts:62] |

## Sources

- `packages/schema/src/event.ts`
- `packages/schema/src/event-manifest.ts`
- `packages/schema/src/durable-event-manifest.ts`
- `packages/schema/src/session-event.ts`
- `packages/schema/src/space.ts`
- `packages/protocol/src/groups/event.ts`
- `packages/core/src/bus.ts`
- `packages/server/src/event-feed.ts`
- `packages/core/src/instruction-discovery.ts`
- `packages/core/src/plugin/sdk.ts`
- `packages/core/src/shell/select.ts`
- `packages/core/src/wellknown.ts`

## 相关

- [persistence.eventing](../subsystems/persistence/eventing.md) — `Bus` 与事件日志持久化机制
- [spine.v2-event-sourcing](../spine/v2-event-sourcing.md) — 2.x 事件溯源主线
- [server.http-server](../subsystems/server/http-server.md) — `GET /api/event` SSE 端点装配
- [ref.data-model](data-model.md) — 共享领域模型
- [ref.id-prefixes](id-prefixes.md) — `evt_` 等 ID 前缀表
