---
id: server-api.v2-routes
title: V2 HTTP API 路由目录（Part 1：22 组核心端点）
kind: catalog
tier: T1
v: v2
source:
  - packages/protocol/src/groups/agent.ts
  - packages/protocol/src/groups/command.ts
  - packages/protocol/src/groups/config.ts
  - packages/protocol/src/groups/credential.ts
  - packages/protocol/src/groups/debug.ts
  - packages/protocol/src/groups/event.ts
  - packages/protocol/src/groups/flag.ts
  - packages/protocol/src/groups/form.ts
  - packages/protocol/src/groups/generate.ts
  - packages/protocol/src/groups/integration.ts
  - packages/protocol/src/groups/location.ts
  - packages/protocol/src/groups/message.ts
  - packages/protocol/src/groups/migration.ts
  - packages/protocol/src/groups/model.ts
  - packages/protocol/src/groups/permission.ts
  - packages/protocol/src/groups/plugin.ts
  - packages/protocol/src/groups/project.ts
  - packages/protocol/src/groups/provider.ts
  - packages/protocol/src/groups/reference.ts
  - packages/protocol/src/groups/server.ts
  - packages/protocol/src/groups/session.ts
  - packages/protocol/src/groups/skill.ts
symbols:
  - AgentGroup
  - CommandGroup
  - ConfigGroup
  - CredentialGroup
  - DebugGroup
  - EventGroup
  - FlagGroup
  - makeFormGroup
  - GenerateGroup
  - IntegrationGroup
  - makeLocationGroup
  - MessageGroup
  - MigrationGroup
  - ModelGroup
  - makePermissionGroup
  - PluginGroup
  - ProjectGroup
  - ProviderGroup
  - ReferenceGroup
  - ServerGroup
  - makeSessionGroup
  - SkillGroup
related:
  - server-api.overview
  - server-api.v2-routes-ext
  - sdk.surface
evidence: explicit
status: verified
updated: b1bb6ba41f
---

# V2 HTTP API 路由目录（Part 1：22 组核心端点）

> 本页逐端点枚举 `@opencode/protocol` `HttpApi` 的 Part 1 核心路由组：共 **22** 个组、**111** 个端点（全量合计 **43** 个组文件、**213** 个端点；其余 21 组见 [V2 HTTP API 路由目录（Part 2）](v2-routes-ext.md)）。每个端点均列出 HTTP 方法、完整路径、端点名、协议定义行号及对应的 `packages/server/src/handlers/*.ts` 处理器文件。

## 能回答的问题

- Part 1 的 22 个核心 `HttpApiGroup` 分别包含哪些具体路由、方法与端点名？
- `session` 组 46 个端点涵盖哪些会话、分叉、Inbox、回滚、上下文、表单与指令条目操作？
- `integration`、`credential`、`permission`、`generate` 与 `server` 组的完整接口清单是什么？

## 汇总表（Part 1：22 组 / 111 端点）

| Group 文件 | Group 名 | 端点数 | Handler 文件 |
|---|---|---:|---|
| `agent.ts` | `server.agent` | 2 | `packages/server/src/handlers/agent.ts` |
| `command.ts` | `server.command` | 1 | `packages/server/src/handlers/command.ts` |
| `config.ts` | `server.config` | 3 | `packages/server/src/handlers/config.ts` |
| `credential.ts` | `server.credential` | 5 | `packages/server/src/handlers/credential.ts` |
| `debug.ts` | `server.debug` | 3 | `packages/server/src/handlers/debug.ts` |
| `event.ts` | `server.event` | 1 | `packages/server/src/handlers/event.ts` |
| `flag.ts` | `server.flag` | 1 | `packages/server/src/handlers/flag.ts` |
| `form.ts` | `server.form` | 1 | `packages/server/src/handlers/form.ts` |
| `generate.ts` | `server.generate` | 8 | `packages/server/src/handlers/generate.ts` |
| `integration.ts` | `server.integration` | 12 | `packages/server/src/handlers/integration.ts` |
| `location.ts` | `server.location` | 2 | `packages/server/src/handlers/location.ts` |
| `message.ts` | `server.message` | 1 | `packages/server/src/handlers/message.ts` |
| `migration.ts` | `server.migration` | 1 | `packages/server/src/handlers/migration.ts` |
| `model.ts` | `server.model` | 2 | `packages/server/src/handlers/model.ts` |
| `permission.ts` | `server.permission` | 8 | `packages/server/src/handlers/permission.ts` |
| `plugin.ts` | `server.plugin` | 4 | `packages/server/src/handlers/plugin.ts` |
| `project.ts` | `server.project` | 2 | `packages/server/src/handlers/project.ts` |
| `provider.ts` | `server.provider` | 2 | `packages/server/src/handlers/provider.ts` |
| `reference.ts` | `server.reference` | 1 | `packages/server/src/handlers/reference.ts` |
| `server.ts` | `server.server` | 3 | `packages/server/src/handlers/server.ts` |
| `session.ts` | `server.session` | 46 | `packages/server/src/handlers/session.ts` |
| `skill.ts` | `server.skill` | 2 | `packages/server/src/handlers/skill.ts` |

## 逐组端点明细

### `agent`（2，Handler: `packages/server/src/handlers/agent.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/agent` | `agent.list` | [E: packages/protocol/src/groups/agent.ts:10] |
| GET | `/api/agent/:agentID` | `agent.get` | [E: packages/protocol/src/groups/agent.ts:24] |

### `command`（1，Handler: `packages/server/src/handlers/command.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/command` | `command.list` | [E: packages/protocol/src/groups/command.ts:9] |

### `config`（3，Handler: `packages/server/src/handlers/config.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/config` | `config.get` | [E: packages/protocol/src/groups/config.ts:9] |
| GET | `/api/config/shell` | `config.shells` | [E: packages/protocol/src/groups/config.ts:24] |
| PATCH | `/api/experimental/config` | `config.update` | [E: packages/protocol/src/groups/config.ts:35] |

### `credential`（5，Handler: `packages/server/src/handlers/credential.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/credential` | `credential.list` | [E: packages/protocol/src/groups/credential.ts:8] |
| POST | `/api/credential` | `credential.create` | [E: packages/protocol/src/groups/credential.ts:19] |
| PATCH | `/api/credential/:credentialID` | `credential.update` | [E: packages/protocol/src/groups/credential.ts:33] |
| POST | `/api/credential/:credentialID/activate` | `credential.activate` | [E: packages/protocol/src/groups/credential.ts:48] |
| DELETE | `/api/credential/:credentialID` | `credential.remove` | [E: packages/protocol/src/groups/credential.ts:61] |

### `debug`（3，Handler: `packages/server/src/handlers/debug.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| POST | `/api/debug/heap-dump` | `debug.heapDump` | [E: packages/protocol/src/groups/debug.ts:9] |
| GET | `/api/debug/location` | `debug.location` | [E: packages/protocol/src/groups/debug.ts:44] |
| DELETE | `/api/debug/location` | `debug.location.evict` | [E: packages/protocol/src/groups/debug.ts:55] |

### `event`（1，Handler: `packages/server/src/handlers/event.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/event` | `event.subscribe` | [E: packages/protocol/src/groups/event.ts:69] |

### `flag`（1，Handler: `packages/server/src/handlers/flag.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/flag` | `experimental.flag.get` | [E: packages/protocol/src/groups/flag.ts:8] |

### `form`（1，Handler: `packages/server/src/handlers/form.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/form` | `form.list` | [E: packages/protocol/src/groups/form.ts:12] |

### `generate`（8，Handler: `packages/server/src/handlers/generate.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| POST | `/api/experimental/generate/text` | `generate.text` | [E: packages/protocol/src/groups/generate.ts:39] |
| POST | `/api/experimental/generate` | `generate.textLegacy` | [E: packages/protocol/src/groups/generate.ts:50] |
| POST | `/api/experimental/generate/image` | `generate.image` | [E: packages/protocol/src/groups/generate.ts:60] |
| POST | `/api/experimental/generate/speech` | `generate.speech` | [E: packages/protocol/src/groups/generate.ts:75] |
| POST | `/api/experimental/generate/transcription` | `generate.transcription` | [E: packages/protocol/src/groups/generate.ts:89] |
| POST | `/api/experimental/generate/video` | `generate.video.create` | [E: packages/protocol/src/groups/generate.ts:105] |
| GET | `/api/experimental/generate/video/:id` | `generate.video.get` | [E: packages/protocol/src/groups/generate.ts:119] |
| POST | `/api/experimental/generate/decisions` | `generate.decisions` | [E: packages/protocol/src/groups/generate.ts:133] |

### `integration`（12，Handler: `packages/server/src/handlers/integration.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/integration` | `integration.list` | [E: packages/protocol/src/groups/integration.ts:16] |
| GET | `/api/integration/:integrationID` | `integration.get` | [E: packages/protocol/src/groups/integration.ts:30] |
| POST | `/api/experimental/integration/wellknown` | `integration.wellknown.add` | [E: packages/protocol/src/groups/integration.ts:46] |
| POST | `/api/integration/:integrationID/connect/key` | `integration.connect.key` | [E: packages/protocol/src/groups/integration.ts:62] |
| POST | `/api/integration/:integrationID/connect/external` | `integration.connect.external` | [E: packages/protocol/src/groups/integration.ts:83] |
| POST | `/api/integration/:integrationID/connect/oauth` | `integration.oauth.connect` | [E: packages/protocol/src/groups/integration.ts:104] |
| GET | `/api/integration/:integrationID/connect/oauth/:attemptID` | `integration.oauth.status` | [E: packages/protocol/src/groups/integration.ts:125] |
| POST | `/api/integration/:integrationID/connect/oauth/:attemptID/complete` | `integration.oauth.complete` | [E: packages/protocol/src/groups/integration.ts:141] |
| DELETE | `/api/integration/:integrationID/connect/oauth/:attemptID` | `integration.oauth.cancel` | [E: packages/protocol/src/groups/integration.ts:163] |
| POST | `/api/integration/:integrationID/connect/command` | `integration.command.connect` | [E: packages/protocol/src/groups/integration.ts:178] |
| GET | `/api/integration/:integrationID/connect/command/:attemptID` | `integration.command.status` | [E: packages/protocol/src/groups/integration.ts:198] |
| DELETE | `/api/integration/:integrationID/connect/command/:attemptID` | `integration.command.cancel` | [E: packages/protocol/src/groups/integration.ts:214] |

### `location`（2，Handler: `packages/server/src/handlers/location.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/location` | `location.get` | [E: packages/protocol/src/groups/location.ts:39] |
| POST | `/api/location/reload` | `location.reload` | [E: packages/protocol/src/groups/location.ts:54] |

### `message`（1，Handler: `packages/server/src/handlers/message.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/session/:sessionID/message` | `session.messages` | [E: packages/protocol/src/groups/message.ts:102] |

### `migration`（1，Handler: `packages/server/src/handlers/migration.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/experimental/migration/v1` | `migration.v1.status` | [E: packages/protocol/src/groups/migration.ts:18] |

### `model`（2，Handler: `packages/server/src/handlers/model.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/model` | `model.list` | [E: packages/protocol/src/groups/model.ts:17] |
| GET | `/api/model/default` | `model.default` | [E: packages/protocol/src/groups/model.ts:33] |

### `permission`（8，Handler: `packages/server/src/handlers/permission.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/permission/request` | `permission.request.list` | [E: packages/protocol/src/groups/permission.ts:29] |
| GET | `/api/permission/saved` | `permission.saved.list` | [E: packages/protocol/src/groups/permission.ts:44] |
| PATCH | `/api/permission/saved/:id` | `permission.saved.update` | [E: packages/protocol/src/groups/permission.ts:62] |
| DELETE | `/api/permission/saved/:id` | `permission.saved.remove` | [E: packages/protocol/src/groups/permission.ts:80] |
| POST | `/api/session/:sessionID/permission` | `session.permission.create` | [E: packages/protocol/src/groups/permission.ts:92] |
| GET | `/api/session/:sessionID/permission` | `session.permission.list` | [E: packages/protocol/src/groups/permission.ts:118] |
| GET | `/api/session/:sessionID/permission/:requestID` | `session.permission.get` | [E: packages/protocol/src/groups/permission.ts:131] |
| POST | `/api/session/:sessionID/permission/:requestID/reply` | `session.permission.reply` | [E: packages/protocol/src/groups/permission.ts:146] |

### `plugin`（4，Handler: `packages/server/src/handlers/plugin.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/plugin` | `plugin.list` | [E: packages/protocol/src/groups/plugin.ts:11] |
| GET | `/api/plugin/gui` | `plugin.gui` | [E: packages/protocol/src/groups/plugin.ts:25] |
| POST | `/api/plugin/check` | `plugin.check` | [E: packages/protocol/src/groups/plugin.ts:46] |
| POST | `/api/plugin/update` | `plugin.update` | [E: packages/protocol/src/groups/plugin.ts:62] |

### `project`（2，Handler: `packages/server/src/handlers/project.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/project` | `project.list` | [E: packages/protocol/src/groups/project.ts:17] |
| PATCH | `/api/project/:projectID` | `project.update` | [E: packages/protocol/src/groups/project.ts:33] |

### `provider`（2，Handler: `packages/server/src/handlers/provider.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/provider` | `provider.list` | [E: packages/protocol/src/groups/provider.ts:10] |
| GET | `/api/provider/:providerID` | `provider.get` | [E: packages/protocol/src/groups/provider.ts:25] |

### `reference`（1，Handler: `packages/server/src/handlers/reference.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/reference` | `reference.list` | [E: packages/protocol/src/groups/reference.ts:24] |

### `server`（3，Handler: `packages/server/src/handlers/server.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/info` | `server.info` | [E: packages/protocol/src/groups/server.ts:45] |
| POST | `/api/pair` | `server.pair` | [E: packages/protocol/src/groups/server.ts:56] |
| GET | `/auth/connect/:code` | `server.connect` | [E: packages/protocol/src/groups/server.ts:68] |

### `session`（46，Handler: `packages/server/src/handlers/session.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/session` | `session.list` | [E: packages/protocol/src/groups/session.ts:147] |
| GET | `/api/experimental/session/stats` | `session.stats` | [E: packages/protocol/src/groups/session.ts:167] |
| POST | `/api/session` | `session.create` | [E: packages/protocol/src/groups/session.ts:196] |
| POST | `/api/experimental/session/import` | `session.import` | [E: packages/protocol/src/groups/session.ts:231] |
| GET | `/api/experimental/session/:sessionID/export` | `session.export` | [E: packages/protocol/src/groups/session.ts:249] |
| GET | `/api/session/active` | `session.active` | [E: packages/protocol/src/groups/session.ts:267] |
| GET | `/api/session/:sessionID` | `session.get` | [E: packages/protocol/src/groups/session.ts:279] |
| DELETE | `/api/session/:sessionID` | `session.remove` | [E: packages/protocol/src/groups/session.ts:292] |
| POST | `/api/session/:sessionID/fork` | `session.fork` | [E: packages/protocol/src/groups/session.ts:305] |
| POST | `/api/session/:sessionID/agent` | `session.switchAgent` | [E: packages/protocol/src/groups/session.ts:320] |
| POST | `/api/session/:sessionID/model` | `session.switchModel` | [E: packages/protocol/src/groups/session.ts:334] |
| PATCH | `/api/session/:sessionID` | `session.update` | [E: packages/protocol/src/groups/session.ts:348] |
| POST | `/api/session/:sessionID/move` | `session.move` | [E: packages/protocol/src/groups/session.ts:370] |
| POST | `/api/session/:sessionID/prompt` | `session.prompt` | [E: packages/protocol/src/groups/session.ts:384] |
| POST | `/api/session/:sessionID/command` | `session.command` | [E: packages/protocol/src/groups/session.ts:417] |
| POST | `/api/experimental/session/:sessionID/skill` | `session.skill` | [E: packages/protocol/src/groups/session.ts:441] |
| POST | `/api/session/:sessionID/synthetic` | `session.synthetic` | [E: packages/protocol/src/groups/session.ts:460] |
| POST | `/api/session/:sessionID/shell` | `session.shell` | [E: packages/protocol/src/groups/session.ts:494] |
| POST | `/api/session/:sessionID/compact` | `session.compact` | [E: packages/protocol/src/groups/session.ts:514] |
| POST | `/api/experimental/session/:sessionID/wait` | `session.wait` | [E: packages/protocol/src/groups/session.ts:532] |
| POST | `/api/session/:sessionID/revert/stage` | `session.revert.stage` | [E: packages/protocol/src/groups/session.ts:546] |
| DELETE | `/api/session/:sessionID/revert` | `session.revert.clear` | [E: packages/protocol/src/groups/session.ts:562] |
| POST | `/api/session/:sessionID/revert/commit` | `session.revert.commit` | [E: packages/protocol/src/groups/session.ts:571] |
| GET | `/api/experimental/session/:sessionID/context/usage` | `session.contextUsage` | [E: packages/protocol/src/groups/session.ts:578] |
| GET | `/api/experimental/session/:sessionID/context/raw` | `session.contextRaw` | [E: packages/protocol/src/groups/session.ts:607] |
| GET | `/api/experimental/session/:sessionID/asset` | `session.asset` | [E: packages/protocol/src/groups/session.ts:627] |
| GET | `/api/session/:sessionID/context` | `session.context` | [E: packages/protocol/src/groups/session.ts:670] |
| GET | `/api/session/:sessionID/diff` | `session.diff` | [E: packages/protocol/src/groups/session.ts:683] |
| GET | `/api/session/:sessionID/inbox` | `session.inbox.list` | [E: packages/protocol/src/groups/session.ts:708] |
| DELETE | `/api/session/:sessionID/inbox/:inboxID` | `session.inbox.cancel` | [E: packages/protocol/src/groups/session.ts:722] |
| PATCH | `/api/session/:sessionID/inbox/:inboxID` | `session.inbox.update` | [E: packages/protocol/src/groups/session.ts:735] |
| GET | `/api/experimental/session/:sessionID/instructions/entries` | `session.instructions.entry.list` | [E: packages/protocol/src/groups/session.ts:749] |
| PUT | `/api/experimental/session/:sessionID/instructions/entries/:key` | `session.instructions.entry.put` | [E: packages/protocol/src/groups/session.ts:766] |
| DELETE | `/api/experimental/session/:sessionID/instructions/entries/:key` | `session.instructions.entry.remove` | [E: packages/protocol/src/groups/session.ts:785] |
| POST | `/api/session/:sessionID/generate` | `session.generate` | [E: packages/protocol/src/groups/session.ts:802] |
| GET | `/api/experimental/session/:sessionID/log` | `session.log` | [E: packages/protocol/src/groups/session.ts:826] |
| POST | `/api/session/:sessionID/interrupt` | `session.interrupt` | [E: packages/protocol/src/groups/session.ts:850] |
| POST | `/api/session/:sessionID/background` | `session.background` | [E: packages/protocol/src/groups/session.ts:874] |
| GET | `/api/session/:sessionID/message/:messageID` | `session.message` | [E: packages/protocol/src/groups/session.ts:888] |
| GET | `/api/session/:sessionID/form` | `session.form.list` | [E: packages/protocol/src/groups/session.ts:901] |
| POST | `/api/session/:sessionID/form` | `session.form.create` | [E: packages/protocol/src/groups/session.ts:916] |
| GET | `/api/session/:sessionID/form/:formID` | `session.form.get` | [E: packages/protocol/src/groups/session.ts:932] |
| POST | `/api/session/:sessionID/form/:formID/reply` | `session.form.reply` | [E: packages/protocol/src/groups/session.ts:947] |
| DELETE | `/api/session/:sessionID/form/:formID` | `session.form.cancel` | [E: packages/protocol/src/groups/session.ts:963] |
| PUT | `/api/session/:sessionID/environment` | `session.environment` | [E: packages/protocol/src/groups/session.ts:983] |
| POST | `/api/session/:sessionID/view` | `session.view` | [E: packages/protocol/src/groups/session.ts:997] |

### `skill`（2，Handler: `packages/server/src/handlers/skill.ts`）

| 方法 | 路径 | 端点名 | 定义位置 |
|---|---|---|---|
| GET | `/api/skill` | `skill.list` | [E: packages/protocol/src/groups/skill.ts:10] |
| GET | `/api/experimental/skill/:skillID/file/*` | `skill.file` | [E: packages/protocol/src/groups/skill.ts:24] |

## Sources

- `packages/protocol/src/groups/agent.ts`
- `packages/protocol/src/groups/command.ts`
- `packages/protocol/src/groups/config.ts`
- `packages/protocol/src/groups/credential.ts`
- `packages/protocol/src/groups/debug.ts`
- `packages/protocol/src/groups/event.ts`
- `packages/protocol/src/groups/flag.ts`
- `packages/protocol/src/groups/form.ts`
- `packages/protocol/src/groups/generate.ts`
- `packages/protocol/src/groups/integration.ts`
- `packages/protocol/src/groups/location.ts`
- `packages/protocol/src/groups/message.ts`
- `packages/protocol/src/groups/migration.ts`
- `packages/protocol/src/groups/model.ts`
- `packages/protocol/src/groups/permission.ts`
- `packages/protocol/src/groups/plugin.ts`
- `packages/protocol/src/groups/project.ts`
- `packages/protocol/src/groups/provider.ts`
- `packages/protocol/src/groups/reference.ts`
- `packages/protocol/src/groups/server.ts`
- `packages/protocol/src/groups/session.ts`
- `packages/protocol/src/groups/skill.ts`

## 相关

- [Server HTTP API 总览](overview.md) (`server-api.overview`)
- [V2 路由目录 Part 2（扩展与实验组）](v2-routes-ext.md) (`server-api.v2-routes-ext`)
- [SDK 与 Client 方法面](../sdk/surface.md) (`sdk.surface`)
