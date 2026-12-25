---
id: server-api.v2-routes-ext
title: V2 HTTP API 路由目录（Part 2：21 组扩展与实验端点）
kind: catalog
tier: T1
v: v2
source:
  - packages/protocol/src/groups/artifact.ts
  - packages/protocol/src/groups/automation.ts
  - packages/protocol/src/groups/blob.ts
  - packages/protocol/src/groups/experimental.ts
  - packages/protocol/src/groups/experimental/browser-tunnel.ts
  - packages/protocol/src/groups/fs.ts
  - packages/protocol/src/groups/job.ts
  - packages/protocol/src/groups/machine.ts
  - packages/protocol/src/groups/mcp.ts
  - packages/protocol/src/groups/media.ts
  - packages/protocol/src/groups/persistent-pty.ts
  - packages/protocol/src/groups/pty.ts
  - packages/protocol/src/groups/push.ts
  - packages/protocol/src/groups/rpc.ts
  - packages/protocol/src/groups/shell.ts
  - packages/protocol/src/groups/space.ts
  - packages/protocol/src/groups/usage.ts
  - packages/protocol/src/groups/vcs.ts
  - packages/protocol/src/groups/voice.ts
  - packages/protocol/src/groups/websearch.ts
  - packages/protocol/src/groups/worktree.ts
symbols:
  - ExperimentalGroup
  - ArtifactEndpoints
  - AutomationEndpoints
  - BlobEndpoints
  - BrowserTunnelEndpoint
  - FileSystemGroup
  - JobEndpoints
  - MachineEndpoints
  - makeMcpGroup
  - MediaGetEndpoint
  - PersistentPtyGroup
  - makePtyGroup
  - PushEndpoints
  - RpcGroup
  - ShellGroup
  - SpaceEndpoints
  - UsageGroup
  - VcsGroup
  - VoiceGroup
  - WebSearchGroup
  - WorktreeGroup
related:
  - server-api.overview
  - server-api.v2-routes
  - sdk.surface
  - integrations.artifacts-automations
  - integrations.push-voice
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# V2 HTTP API 路由目录（Part 2：21 组扩展与实验端点）

> 本页逐端点枚举 `@opencode/protocol` `HttpApi` 的 Part 2 扩展与实验路由组：共 **21** 个 group/endpoint 文件、**102** 个端点（与 [Part 1（22 组 / 111 端点）](v2-routes.md) 合计 **43** 个源文件、**213** 个端点）。其中 `experimental.ts` 是聚合外壳，自身定义 0 个新端点，将 `persistent-pty` 及 9 个子端点集统一并入 `server.experimental` 组。

## 能回答的问题

- `ExperimentalGroup`（`server.experimental`）实际汇聚了哪 10 个子模块（共 58 个端点）？
- `artifact`、`automation`、`blob`、`machine`、`mcp`、`persistent-pty`、`pty`、`push`、`space`、`vcs` 等扩展组的完整路由表是什么？
- 哪些端点使用常量路径升级为 WebSocket 或票据直读（如 `browser.tunnel`、`machine.link`、`machine.file.read`、`mcp.client`、`pty.connect`、`persistentPty.connect`）？

## 汇总表（Part 2：21 文件 / 102 端点）

| Group 文件 | 归属 Group | 端点数 | Handler 文件 |
|---|---|---:|---|
| `experimental.ts` | `server.experimental`（聚合壳） | 0 | —（转发至下述子模块） |
| `artifact.ts` | 并入 `server.experimental` | 7 | `packages/server/src/handlers/artifact.ts` |
| `automation.ts` | 并入 `server.experimental` | 8 | `packages/server/src/handlers/automation.ts` |
| `blob.ts` | 并入 `server.experimental` | 6 | `packages/server/src/handlers/blob.ts` |
| `experimental/browser-tunnel.ts` | 并入 `server.experimental` | 1 | `packages/server/src/handlers/experimental/browser-tunnel.ts` |
| `job.ts` | 并入 `server.experimental` | 2 | `packages/server/src/handlers/job.ts` |
| `machine.ts` | 并入 `server.experimental` | 8 | `packages/server/src/handlers/machine.ts` |
| `media.ts` | 并入 `server.experimental` | 1 | `packages/server/src/handlers/media.ts` |
| `persistent-pty.ts` | `server.experimental` 基底 | 11 | `packages/server/src/handlers/persistent-pty.ts` |
| `push.ts` | 并入 `server.experimental` | 9 | `packages/server/src/handlers/push.ts` |
| `space.ts` | 并入 `server.experimental` | 5 | `packages/server/src/handlers/space.ts` |
| `fs.ts` | `server.fs` | 6 | `packages/server/src/handlers/fs.ts` |
| `mcp.ts` | `server.mcp` | 10 | `packages/server/src/handlers/mcp.ts` |
| `pty.ts` | `server.pty` | 7 | `packages/server/src/handlers/pty.ts` |
| `rpc.ts` | `server.rpc` | 1 | `packages/server/src/handlers/rpc.ts` |
| `shell.ts` | `server.shell` | 5 | `packages/server/src/handlers/shell.ts` |
| `usage.ts` | `server.usage` | 1 | `packages/server/src/handlers/usage.ts` |
| `vcs.ts` | `server.vcs` | 6 | `packages/server/src/handlers/vcs.ts` |
| `voice.ts` | `server.voice` | 2 | `packages/server/src/handlers/voice.ts` |
| `websearch.ts` | `server.websearch` | 2 | `packages/server/src/handlers/websearch.ts` |
| `worktree.ts` | `server.worktree` | 4 | `packages/server/src/handlers/worktree.ts` |

## 逐组端点明细

### `experimental`（0，聚合壳）

`ExperimentalGroup` 以 `PersistentPtyGroup` 为基底，调用 `.add(...)` 挂入 `MediaGetEndpoint`、`BlobEndpoints`、`BrowserTunnelEndpoint`、`AutomationEndpoints`、`ArtifactEndpoints`、`JobEndpoints`、`MachineEndpoints`、`PushEndpoints`、`SpaceEndpoints`（共 58 个端点） [E: packages/protocol/src/groups/experimental.ts:13]。

### `artifact`（7，Handler: `packages/server/src/handlers/artifact.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/artifacts/providers` | `artifacts.providers` | [E: packages/protocol/src/groups/artifact.ts:42] |
| GET | `/api/experimental/artifacts` | `artifacts.list` | [E: packages/protocol/src/groups/artifact.ts:49] |
| POST | `/api/experimental/artifacts` | `artifacts.create` | [E: packages/protocol/src/groups/artifact.ts:56] |
| GET | `/api/experimental/artifacts/:artifactID` | `artifacts.get` | [E: packages/protocol/src/groups/artifact.ts:70] |
| PATCH | `/api/experimental/artifacts/:artifactID` | `artifacts.update` | [E: packages/protocol/src/groups/artifact.ts:78] |
| DELETE | `/api/experimental/artifacts/:artifactID` | `artifacts.delete` | [E: packages/protocol/src/groups/artifact.ts:87] |
| GET | `/api/experimental/artifacts/:artifactID/view/*` | `artifacts.view` | [E: packages/protocol/src/groups/artifact.ts:95] |

### `automation`（8，Handler: `packages/server/src/handlers/automation.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| POST | `/api/experimental/automation` | `automation.create` | [E: packages/protocol/src/groups/automation.ts:36] |
| GET | `/api/experimental/automation` | `automation.list` | [E: packages/protocol/src/groups/automation.ts:47] |
| GET | `/api/experimental/automation/:automationID` | `automation.get` | [E: packages/protocol/src/groups/automation.ts:52] |
| PATCH | `/api/experimental/automation/:automationID` | `automation.update` | [E: packages/protocol/src/groups/automation.ts:57] |
| POST | `/api/experimental/automation/:automationID/pause` | `automation.pause` | [E: packages/protocol/src/groups/automation.ts:69] |
| POST | `/api/experimental/automation/:automationID/resume` | `automation.resume` | [E: packages/protocol/src/groups/automation.ts:74] |
| POST | `/api/experimental/automation/:automationID/run` | `automation.run` | [E: packages/protocol/src/groups/automation.ts:85] |
| DELETE | `/api/experimental/automation/:automationID` | `automation.delete` | [E: packages/protocol/src/groups/automation.ts:96] |

### `blob`（6，Handler: `packages/server/src/handlers/blob.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/blob` | `blob.list` | [E: packages/protocol/src/groups/blob.ts:62] |
| POST | `/api/experimental/blob` | `blob.create` | [E: packages/protocol/src/groups/blob.ts:80] |
| GET | `/api/experimental/blob/:blobID` | `blob.get` | [E: packages/protocol/src/groups/blob.ts:92] |
| GET | `/api/experimental/blob/:blobID/content` | `blob.content` | [E: packages/protocol/src/groups/blob.ts:98] |
| PATCH | `/api/experimental/blob/:blobID` | `blob.update` | [E: packages/protocol/src/groups/blob.ts:109] |
| DELETE | `/api/experimental/blob/:blobID` | `blob.remove` | [E: packages/protocol/src/groups/blob.ts:121] |

### `experimental/browser-tunnel`（1，Handler: `packages/server/src/handlers/experimental/browser-tunnel.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/browser/tunnel` | `browser.tunnel`（WebSocket 升级） | [E: packages/protocol/src/groups/experimental/browser-tunnel.ts:30] |

### `fs`（6，Handler: `packages/server/src/handlers/fs.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/fs/read/*` | `fs.read` | [E: packages/protocol/src/groups/fs.ts:37] |
| GET | `/api/fs/list` | `fs.list` | [E: packages/protocol/src/groups/fs.ts:53] |
| GET | `/api/fs/find` | `fs.find` | [E: packages/protocol/src/groups/fs.ts:69] |
| POST | `/api/experimental/fs/write` | `fs.write` | [E: packages/protocol/src/groups/fs.ts:84] |
| POST | `/api/experimental/fs/watch` | `fs.watch` | [E: packages/protocol/src/groups/fs.ts:101] |
| DELETE | `/api/experimental/fs/watch` | `fs.unwatch` | [E: packages/protocol/src/groups/fs.ts:118] |

### `job`（2，Handler: `packages/server/src/handlers/job.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/job` | `job.list` | [E: packages/protocol/src/groups/job.ts:39] |
| POST | `/api/experimental/job/:id/cancel` | `job.cancel` | [E: packages/protocol/src/groups/job.ts:52] |

### `machine`（8，Handler: `packages/server/src/handlers/machine.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/machine/link` | `machine.link`（WebSocket 升级） | [E: packages/protocol/src/groups/machine.ts:61] |
| GET | `/api/experimental/machine` | `machine.list` | [E: packages/protocol/src/groups/machine.ts:113] |
| POST | `/api/experimental/machine` | `machine.add` | [E: packages/protocol/src/groups/machine.ts:117] |
| DELETE | `/api/experimental/machine/:name` | `machine.remove` | [E: packages/protocol/src/groups/machine.ts:128] |
| POST | `/api/experimental/machine/:name/update` | `machine.update` | [E: packages/protocol/src/groups/machine.ts:135] |
| POST | `/api/experimental/machine/file/ticket` | `machine.file.ticket` | [E: packages/protocol/src/groups/machine.ts:147] |
| GET | `/api/experimental/machine/file/read` | `machine.file.read`（票据直读） | [E: packages/protocol/src/groups/machine.ts:158] |
| GET | `/api/experimental/machine/file/list` | `machine.file.list` | [E: packages/protocol/src/groups/machine.ts:169] |

### `mcp`（10，Handler: `packages/server/src/handlers/mcp.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/mcp` | `mcp.list` | [E: packages/protocol/src/groups/mcp.ts:29] |
| PUT | `/api/experimental/mcp/:server` | `mcp.add` | [E: packages/protocol/src/groups/mcp.ts:43] |
| DELETE | `/api/experimental/mcp/:server` | `mcp.remove` | [E: packages/protocol/src/groups/mcp.ts:61] |
| POST | `/api/experimental/mcp/:server/connect` | `mcp.connect` | [E: packages/protocol/src/groups/mcp.ts:77] |
| POST | `/api/experimental/mcp/:server/disconnect` | `mcp.disconnect` | [E: packages/protocol/src/groups/mcp.ts:93] |
| GET | `/api/mcp/resource` | `mcp.resource.catalog` | [E: packages/protocol/src/groups/mcp.ts:109] |
| POST | `/api/experimental/mcp/:server/app/resource` | `mcp.app.resource` | [E: packages/protocol/src/groups/mcp.ts:123] |
| POST | `/api/experimental/mcp/:server/app/call` | `mcp.app.call` | [E: packages/protocol/src/groups/mcp.ts:144] |
| POST | `/api/experimental/client-mcp/token` | `mcp.clientToken` | [E: packages/protocol/src/groups/mcp.ts:166] |
| GET | `/api/experimental/client-mcp` | `mcp.client`（ticket WebSocket） | [E: packages/protocol/src/groups/mcp.ts:189] |

### `media`（1，Handler: `packages/server/src/handlers/media.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/media/:hash` | `media.get` | [E: packages/protocol/src/groups/media.ts:10] |

### `persistent-pty`（11，Handler: `packages/server/src/handlers/persistent-pty.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/session/:sessionID/terminal/read` | `persistentPty.read` | [E: packages/protocol/src/groups/persistent-pty.ts:31] |
| GET | `/api/experimental/session/:sessionID/terminal` | `persistentPty.list` | [E: packages/protocol/src/groups/persistent-pty.ts:51] |
| POST | `/api/experimental/session/:sessionID/terminal` | `persistentPty.create` | [E: packages/protocol/src/groups/persistent-pty.ts:58] |
| POST | `/api/experimental/persistent-pty/shutdown` | `persistentPty.shutdown` | [E: packages/protocol/src/groups/persistent-pty.ts:66] |
| POST | `/api/experimental/persistent-pty/handoff` | `persistentPty.handoff` | [E: packages/protocol/src/groups/persistent-pty.ts:72] |
| GET | `/api/experimental/persistent-pty/:ptyID` | `persistentPty.get` | [E: packages/protocol/src/groups/persistent-pty.ts:78] |
| PUT | `/api/experimental/persistent-pty/:ptyID` | `persistentPty.update` | [E: packages/protocol/src/groups/persistent-pty.ts:85] |
| GET | `/api/experimental/persistent-pty/:ptyID/snapshot` | `persistentPty.snapshot` | [E: packages/protocol/src/groups/persistent-pty.ts:99] |
| DELETE | `/api/experimental/persistent-pty/:ptyID` | `persistentPty.remove` | [E: packages/protocol/src/groups/persistent-pty.ts:106] |
| POST | `/api/experimental/persistent-pty/:ptyID/connect-token` | `persistentPty.connectToken` | [E: packages/protocol/src/groups/persistent-pty.ts:113] |
| GET | `/api/experimental/persistent-pty/:ptyID/connect` | `persistentPty.connect`（WebSocket 升级） | [E: packages/protocol/src/groups/persistent-pty.ts:125] |

### `pty`（7，Handler: `packages/server/src/handlers/pty.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/pty` | `pty.list` | [E: packages/protocol/src/groups/pty.ts:25] |
| POST | `/api/pty` | `pty.create` | [E: packages/protocol/src/groups/pty.ts:39] |
| GET | `/api/pty/:ptyID` | `pty.get` | [E: packages/protocol/src/groups/pty.ts:55] |
| PUT | `/api/pty/:ptyID` | `pty.update` | [E: packages/protocol/src/groups/pty.ts:71] |
| DELETE | `/api/pty/:ptyID` | `pty.remove` | [E: packages/protocol/src/groups/pty.ts:88] |
| POST | `/api/pty/:ptyID/connect-token` | `pty.connectToken` | [E: packages/protocol/src/groups/pty.ts:104] |
| GET | `/api/pty/:ptyID/connect` | `pty.connect`（WebSocket 升级） | [E: packages/protocol/src/groups/pty.ts:127] |

### `push`（9，Handler: `packages/server/src/handlers/push.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/push` | `push.get` | [E: packages/protocol/src/groups/push.ts:19] |
| PUT | `/api/experimental/push/device/:deviceID` | `push.device.register` | [E: packages/protocol/src/groups/push.ts:28] |
| DELETE | `/api/experimental/push/device/:deviceID` | `push.device.remove` | [E: packages/protocol/src/groups/push.ts:40] |
| PATCH | `/api/experimental/push/device/:deviceID` | `push.device.update` | [E: packages/protocol/src/groups/push.ts:44] |
| PUT | `/api/experimental/push/device/:deviceID/session/:sessionID` | `push.device.session.set` | [E: packages/protocol/src/groups/push.ts:56] |
| DELETE | `/api/experimental/push/device/:deviceID/session/:sessionID` | `push.device.session.remove` | [E: packages/protocol/src/groups/push.ts:64] |
| PUT | `/api/experimental/push/session/:sessionID` | `push.session.set` | [E: packages/protocol/src/groups/push.ts:75] |
| DELETE | `/api/experimental/push/session/:sessionID` | `push.session.remove` | [E: packages/protocol/src/groups/push.ts:81] |
| PUT | `/api/experimental/push/settings` | `push.settings.set` | [E: packages/protocol/src/groups/push.ts:87] |

### `rpc`（1，Handler: `packages/server/src/handlers/rpc.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| POST | `/api/rpc/:rpcID/:method` | `rpc.call` | [E: packages/protocol/src/groups/rpc.ts:14] |

### `shell`（5，Handler: `packages/server/src/handlers/shell.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/shell` | `shell.list` | [E: packages/protocol/src/groups/shell.ts:10] |
| POST | `/api/shell` | `shell.create` | [E: packages/protocol/src/groups/shell.ts:24] |
| GET | `/api/shell/:id` | `shell.get` | [E: packages/protocol/src/groups/shell.ts:41] |
| GET | `/api/shell/:id/output` | `shell.output` | [E: packages/protocol/src/groups/shell.ts:57] |
| DELETE | `/api/shell/:id` | `shell.remove` | [E: packages/protocol/src/groups/shell.ts:73] |

### `space`（5，Handler: `packages/server/src/handlers/space.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| POST | `/api/experimental/space/write` | `space.write` | [E: packages/protocol/src/groups/space.ts:18] |
| POST | `/api/experimental/space/sync` | `space.sync` | [E: packages/protocol/src/groups/space.ts:39] |
| POST | `/api/experimental/space/subscribe` | `space.subscribe` | [E: packages/protocol/src/groups/space.ts:60] |
| POST | `/api/experimental/space/unsubscribe` | `space.unsubscribe` | [E: packages/protocol/src/groups/space.ts:77] |
| POST | `/api/experimental/space/reset` | `space.reset` | [E: packages/protocol/src/groups/space.ts:91] |

### `usage`（1，Handler: `packages/server/src/handlers/usage.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/usage/limits` | `usage.limits` | [E: packages/protocol/src/groups/usage.ts:10] |

### `vcs`（6，Handler: `packages/server/src/handlers/vcs.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| POST | `/api/vcs/init` | `vcs.init` | [E: packages/protocol/src/groups/vcs.ts:37] |
| GET | `/api/vcs` | `vcs.get` | [E: packages/protocol/src/groups/vcs.ts:53] |
| GET | `/api/vcs/base` | `vcs.base` | [E: packages/protocol/src/groups/vcs.ts:67] |
| GET | `/api/vcs/status` | `vcs.status` | [E: packages/protocol/src/groups/vcs.ts:83] |
| GET | `/api/vcs/branch` | `vcs.branch.list` | [E: packages/protocol/src/groups/vcs.ts:97] |
| GET | `/api/vcs/diff` | `vcs.diff` | [E: packages/protocol/src/groups/vcs.ts:111] |

### `voice`（2，Handler: `packages/server/src/handlers/voice.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/voice/models` | `voice.models` | [E: packages/protocol/src/groups/voice.ts:52] |
| POST | `/api/experimental/voice/session` | `voice.session` | [E: packages/protocol/src/groups/voice.ts:70] |

### `websearch`（2，Handler: `packages/server/src/handlers/websearch.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/websearch/provider` | `websearch.providers` | [E: packages/protocol/src/groups/websearch.ts:10] |
| POST | `/api/websearch` | `websearch.query` | [E: packages/protocol/src/groups/websearch.ts:25] |

### `worktree`（4，Handler: `packages/server/src/handlers/worktree.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/worktree` | `worktree.list` | [E: packages/protocol/src/groups/worktree.ts:23] |
| POST | `/api/worktree` | `worktree.create` | [E: packages/protocol/src/groups/worktree.ts:37] |
| DELETE | `/api/worktree` | `worktree.remove` | [E: packages/protocol/src/groups/worktree.ts:51] |
| POST | `/api/worktree/refresh` | `worktree.refresh` | [E: packages/protocol/src/groups/worktree.ts:65] |

## Sources

- `packages/protocol/src/groups/artifact.ts`
- `packages/protocol/src/groups/automation.ts`
- `packages/protocol/src/groups/blob.ts`
- `packages/protocol/src/groups/experimental.ts`
- `packages/protocol/src/groups/experimental/browser-tunnel.ts`
- `packages/protocol/src/groups/fs.ts`
- `packages/protocol/src/groups/job.ts`
- `packages/protocol/src/groups/machine.ts`
- `packages/protocol/src/groups/mcp.ts`
- `packages/protocol/src/groups/media.ts`
- `packages/protocol/src/groups/persistent-pty.ts`
- `packages/protocol/src/groups/pty.ts`
- `packages/protocol/src/groups/push.ts`
- `packages/protocol/src/groups/rpc.ts`
- `packages/protocol/src/groups/shell.ts`
- `packages/protocol/src/groups/space.ts`
- `packages/protocol/src/groups/usage.ts`
- `packages/protocol/src/groups/vcs.ts`
- `packages/protocol/src/groups/voice.ts`
- `packages/protocol/src/groups/websearch.ts`
- `packages/protocol/src/groups/worktree.ts`

## 相关

- [Server HTTP API 总览](overview.md) (`server-api.overview`)
- [V2 路由目录 Part 1（核心组）](v2-routes.md) (`server-api.v2-routes`)
- [SDK 与 Client 方法面](../sdk/surface.md) (`sdk.surface`)
- [Artifacts 与 Automations](../../subsystems/integrations/artifacts-automations.md) (`integrations.artifacts-automations`)
- [Push 与 Voice 集成](../../subsystems/integrations/push-voice.md) (`integrations.push-voice`)
