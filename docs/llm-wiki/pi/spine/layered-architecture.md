---
id: spine.layered-architecture
title: 分层架构与包边界
kind: flow
tier: T0
pkg: cross
source:
  - package.json
  - pi-test.sh
  - scripts/publish.mjs
  - scripts/release-packages.mjs
  - packages/telemetry/package.json
  - packages/telemetry/src/index.ts
  - packages/schema/package.json
  - packages/schema/src/index.ts
  - packages/chord/package.json
  - packages/chord/src/index.ts
  - packages/tui/package.json
  - packages/codemode/package.json
  - packages/codemode/src/index.ts
  - packages/codemode/src/runtime/host.ts
  - packages/mcp/package.json
  - packages/mcp/src/index.ts
  - packages/mcp/src/client.ts
  - packages/mcp/src/testing/index.ts
  - packages/ai/package.json
  - packages/ai/src/index.ts
  - packages/ai/src/models.ts
  - packages/durable/package.json
  - packages/durable/src/index.ts
  - packages/durable/src/session/session.ts
  - packages/durable/src/tasks.ts
  - packages/durable/src/types.ts
  - packages/durable/src/harness/harness.ts
  - packages/durable/src/harness/define.ts
  - packages/durable/src/harness/registry.ts
  - packages/durable/src/tools/index.ts
  - packages/durable/src/storage/memory.ts
  - packages/durable/src/storage/sqlite/database.ts
  - packages/durable/src/storage/sqlite/node.ts
  - packages/env/package.json
  - packages/env/src/index.ts
  - packages/agent/package.json
  - packages/agent/src/index.ts
  - packages/agent/src/agent.ts
  - packages/coding-agent/package.json
  - packages/coding-agent/src/cli.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/session-manager.ts
  - packages/coding-agent/src/core/mcp-servers.ts
  - packages/coding-agent/src/extensions/index.ts
  - packages/evals/package.json
  - apps/roam/package.json
symbols:
  - Agent
  - AgentSession
  - ModelRuntime
  - Models
  - TelemetryContext
  - compile
  - Validator
  - createSession
  - MemoryStorage
  - Harness
  - McpClient
  - CodemodeSandbox
  - RemoteExecutionEnv
  - defineTask
  - defineTool
  - createRegistry
related:
  - spine.overview
  - spine.agent-loop
  - spine.session-state-model
  - subsys.schema.validator
  - subsys.env.remote-execution
  - subsys.chord.runtime
  - subsys.chord.delta
  - subsys.chord.plugins-surfaces
  - subsys.durable.runtime
  - subsys.durable.storage
  - subsys.durable.harness
  - surface.mcp.overview
  - surface.codemode.overview
  - subsys.mcp.client
  - subsys.codemode.runtime
  - subsys.coding-agent.mcp
  - subsys.coding-agent.codemode
  - subsys.coding-agent.agent-session
  - subsys.coding-agent.session-manager
  - subsys.telemetry.contracts
  - subsys.evals.pi-harness
  - surface.roam.overview
  - subsys.roam.architecture
  - ref.package-index
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> Pi **1.11.0**（wiki target `cd9c7cd4bc`）是分层 monorepo：`pi-telemetry` 与 `pi-schema` 是零 Pi 依赖底座；`@earendil-works/chord` v2 是跨进程 object runtime；`pi-codemode` 与 `pi-mcp` 是独立 sandbox 与 MCP client；`pi-ai` 提供 unified LLM / `Models`；`pi-durable` 是可复用 session / `Harness`（含 `./storage/sqlite`）；`pi-env` 提供基于 SSH 的远端执行环境；`pi-agent-core` 只提供可复用 `Agent` loop；`pi-coding-agent` 把 `Agent` 装配成 CLI 产品（**不再依赖 `chord`**，改依赖 `pi-schema`）；`apps/roam`、`apps/roam-mac`、`apps/roam-windows` 构成 Roam 应用层。一阶 `packages/*` 共 **12** 个；旧 `packages/protocol`、`packages/client`、`packages/server` 与 `coding-agent/src/{client,cli/experimental}` 已删除；`packages/coding-agent/src/experimental/source-resolver.ts` 仍保留并被 `pi-test.sh:84`、`packages/coding-agent/package.json:39-40` 及多处测试/脚本引用。[E: pi-test.sh:84] [E: packages/coding-agent/package.json:39] [E: packages/coding-agent/package.json:40]

## 能回答的问题

- 12 个一阶 `packages/*` 与 `apps/*` 如何分层？为什么 `pi-coding-agent` 不再依赖 `@earendil-works/chord`？
- 根 `build` 顺序为什么是 `telemetry → schema → chord → tui → codemode → mcp → ai → durable → env → agent → coding-agent`？
- `pi-schema` 与 `pi-env` 各自位于哪一层，被哪些包消费？
- `pi-durable` 与 coding-agent `SessionManager` JSONL、`pi-agent-core` `Agent` 之间的边界在哪里？
- `apps/roam`（`pi-roam`）、`apps/roam-mac`、`apps/roam-windows` 如何消费 monorepo 库？
- `pi-ai`、`pi-agent-core`、`pi-coding-agent`、`pi-codemode`、`pi-mcp` 与 `pi-evals` 的依赖方向如何？

```mermaid
flowchart TD
  subgraph base["Zero-Pi-dep base"]
    Telemetry["telemetry<br/>pi-telemetry"]
    Schema["schema<br/>pi-schema"]
    Tui["tui<br/>pi-tui"]
    Codemode["codemode<br/>pi-codemode"]
  end

  subgraph mid["Runtime & protocol layer"]
    Chord["chord<br/>@earendil-works/chord v2"]
    Mcp["mcp<br/>pi-mcp"]
    AI["ai<br/>pi-ai"]
    Durable["durable<br/>pi-durable"]
    Env["env<br/>pi-env"]
    Agent["agent<br/>pi-agent-core"]
  end

  subgraph apps["Products & consumers"]
    Coding["coding-agent<br/>pi CLI"]
    Roam["apps/roam<br/>pi-roam"]
    RoamNative["apps/roam-mac & roam-windows"]
    Evals["evals<br/>pi-evals private"]
  end

  Telemetry --> Chord
  Schema --> Chord
  Schema --> Mcp
  Schema --> AI
  Telemetry --> AI
  Schema --> Durable
  Telemetry --> Durable
  Chord --> Durable
  AI --> Durable
  Codemode --> Durable
  Chord --> Env
  Durable --> Env
  AI --> Agent
  Schema --> Agent

  Agent --> Coding
  AI --> Coding
  Codemode --> Coding
  Mcp --> Coding
  Schema --> Coding
  Tui --> Coding

  Chord --> Roam
  Durable --> Roam
  Env --> Roam
  AI --> Roam
  Codemode --> Roam
  Mcp --> Roam
  Schema --> Roam
  Telemetry -.->|devDependency| Roam
  RoamNative -.-> Roam

  Evals -.->|devDependency| Coding
  Evals -.->|devDependency| AI
```

```mermaid
flowchart LR
  telemetry --> schema --> chord --> tui --> codemode --> mcp --> ai --> durable --> env --> agent --> codingAgent["coding-agent"]
```

根 `build` 不编译 `evals` 与 `apps/roam`。SQLite 适配器属于 `pi-durable` 的 `./storage/sqlite` 子路径（复用 `@earendil-works/chord/sqlite`）。

## 分层总览

根 `workspaces` 收录 `packages/*`、`apps/*`，以及 3 个 extension examples（`with-deps`、`custom-provider-anthropic`、`gondolin`）。[E: package.json:6] [E: package.json:7] [E: package.json:8] [E: package.json:9] [E: package.json:10] 一阶 `packages/*` 共 **12** 个，公开包锁步版本为 **1.11.0**。

根 `build` / `build:offline` 顺序钉定为：**`telemetry → schema → chord → tui → codemode → mcp → ai → durable → env → agent → coding-agent`**。[E: package.json:14] [E: package.json:15] `evals` 是 `private: true`，不进发布与根构建。[E: packages/evals/package.json:4]

| 目录 | npm name | 分层角色 |
|---|---|---|
| `telemetry` | `@earendil-works/pi-telemetry` | vendor-neutral telemetry contracts，无 Pi 依赖 |
| `schema` | `@earendil-works/pi-schema` | 无 `eval` JSON Schema 校验器与 builders，无 Pi 依赖 |
| `chord` | `@earendil-works/chord` | v2 跨进程 object / document / store / plugin / surface runtime |
| `tui` | `@earendil-works/pi-tui` | 差分渲染 TUI 库，无 Pi 依赖 |
| `codemode` | `@earendil-works/pi-codemode` | QuickJS WASM sandbox，无 Pi 依赖 |
| `mcp` | `@earendil-works/pi-mcp` | 独立 MCP client，无官方 MCP SDK |
| `ai` | `@earendil-works/pi-ai` | unified LLM / `Models` / provider API |
| `durable` | `@earendil-works/pi-durable` | 可复用 session + `Harness`（含 Memory / JSONL / IndexedDB / Store / SQLite） |
| `env` | `@earendil-works/pi-env` | `pi-durable` 的 SSH 远端 daemon 与 `RemoteExecutionEnv` |
| `agent` | `@earendil-works/pi-agent-core` | 可复用 `Agent` loop（无 session/harness） |
| `coding-agent` | `@earendil-works/pi-coding-agent` | `pi` CLI 产品（不依赖 `chord` 或 `pi-durable`） |
| `evals` | `@earendil-works/pi-evals` | `private: true` 评测消费者 |
| `apps/roam` | `@earendil-works/pi-roam` | Roam server、`pi-roam` 命令与插件 API（Node `>=26.15.1`） |
| `apps/roam-mac` / `apps/roam-windows` | 原生桌面工程 | Swift (`PiKit`) / C# .NET (`Pi.Core`) 原生客户端 |

`scripts/release-packages.mjs` 的 `getPublicWorkspacePackages()` 只收集 `packages/*` 下 `private !== true` 的直接子目录；`scripts/publish.mjs` 消费该清单。[E: scripts/release-packages.mjs:9] [E: scripts/release-packages.mjs:18] [E: scripts/publish.mjs:6] 逐包 catalog 见 [ref.package-index](../reference/package-index.md)。

## 底座层：telemetry / schema / tui / codemode

`@earendil-works/pi-telemetry` 提供 `TelemetryContext` / `TelemetrySpan` 与 typed schema helpers，无 Pi 依赖。[E: packages/telemetry/package.json:2] [E: packages/telemetry/package.json:4] [E: packages/telemetry/src/index.ts:102]

`@earendil-works/pi-schema` 提供无 `eval` 的 JSON Schema 校验（draft 2020-12 与 draft-7）和类型化 builders，导出 `compile`、`Validator`、`CoercingValidator`。[E: packages/schema/package.json:2] [E: packages/schema/package.json:4] [E: packages/schema/src/index.ts:36] 几乎整个上层栈（`chord`、`mcp`、`ai`、`durable`、`agent`、`coding-agent`、`apps/roam`）都依赖 `pi-schema`。

`@earendil-works/pi-tui` 是差分渲染 TUI 库，运行依赖 `get-east-asian-width`、`marked`、`marked-cjk-friendly`，无 Pi workspace 依赖。[E: packages/tui/package.json:2] [E: packages/tui/package.json:55] [E: packages/tui/package.json:56] [E: packages/tui/package.json:57]

`@earendil-works/pi-codemode` 运行依赖只有 `quickjs-wasi`，根入口导出 `CodemodeSandbox` 与 `MAX_OUTPUT_CHARS` / `MAX_OUTPUT_ITEMS`；`CodemodeSandbox` 在独立 worker 线程和 QuickJS WASM VM 中执行脚本。[E: packages/codemode/package.json:2] [E: packages/codemode/package.json:80] [E: packages/codemode/src/index.ts:14] [E: packages/codemode/src/index.ts:21] [E: packages/codemode/src/index.ts:22] [E: packages/codemode/src/runtime/host.ts:84]

## 运行时层：chord / mcp / ai

`@earendil-works/chord`（v2）描述为跨进程应用 object runtime，覆盖 contracts、documents、store、links、热重载 plugins、HTTP、web 与 terminal clients；运行依赖 `@earendil-works/pi-schema` 与 `@earendil-works/pi-telemetry`。[E: packages/chord/package.json:2] [E: packages/chord/package.json:4] [E: packages/chord/package.json:163] [E: packages/chord/package.json:164] 根入口 re-export `contracts`、`data`、`documents`、`host`、`jobs`、`link`、`registries`、`state`、`store`、`surfaces` 与 `CHORD_TELEMETRY_SCHEMA`。[E: packages/chord/src/index.ts:5] [E: packages/chord/src/index.ts:7] [E: packages/chord/src/index.ts:8] [E: packages/chord/src/index.ts:51] [E: packages/chord/src/index.ts:52] 深挖见 [subsys.chord.runtime](../subsystems/chord/runtime.md)、[subsys.chord.delta](../subsystems/chord/delta.md)、[subsys.chord.plugins-surfaces](../subsystems/chord/plugins-surfaces.md)。

`@earendil-works/pi-mcp` 是独立 MCP client，运行依赖 `@earendil-works/pi-schema` 与 `cross-spawn`，不依赖官方 MCP SDK。[E: packages/mcp/package.json:2] [E: packages/mcp/package.json:4] [E: packages/mcp/package.json:59] [E: packages/mcp/package.json:60] 根入口导出 `McpClient`、`StdioTransport`、`StreamableHttpTransport`；in-memory transport 在 `./testing`。[E: packages/mcp/src/index.ts:3] [E: packages/mcp/src/index.ts:95] [E: packages/mcp/src/index.ts:100] [E: packages/mcp/src/client.ts:267] [E: packages/mcp/src/testing/index.ts:1]

`@earendil-works/pi-ai` 是 unified LLM API 与模型发现层，运行依赖含 `@earendil-works/pi-schema` 与 `@earendil-works/pi-telemetry`。[E: packages/ai/package.json:2] [E: packages/ai/package.json:86] [E: packages/ai/package.json:87] 根入口导出 lazy API loader、auth helpers、`models.ts` 等，`Models` 接口定义 provider / chat / image / classifier 读取面，不含 `AgentSession` 或 CLI 工具逻辑。[E: packages/ai/src/index.ts:18] [E: packages/ai/src/index.ts:39] [E: packages/ai/src/models.ts:290]

## Durable 与远端执行层：pi-durable / pi-env

`@earendil-works/pi-durable` 是可复用 conversation / task / document runtime，运行依赖 `chord`、`pi-ai`、`pi-codemode`、`@earendil-works/pi-images`、`pi-schema`、`pi-telemetry`、`@silvia-odwyer/photon`、`diff`。[E: packages/durable/package.json:2] [E: packages/durable/package.json:186] [E: packages/durable/package.json:187] [E: packages/durable/package.json:188] [E: packages/durable/package.json:189] [E: packages/durable/package.json:190] [E: packages/durable/package.json:191] [E: packages/durable/package.json:192] [E: packages/durable/package.json:193] 根入口导出 `Harness`、`createSession`、`MemoryStorage`、`defineTask`、`defineTool`、`createRegistry`、`ROOT_CONVERSATION_ID`。[E: packages/durable/src/index.ts:34] [E: packages/durable/src/index.ts:41] [E: packages/durable/src/index.ts:56] [E: packages/durable/src/index.ts:150] [E: packages/durable/src/index.ts:160] [E: packages/durable/src/index.ts:161] [E: packages/durable/src/index.ts:256]

`createSession()` 打开 durable `Session` kernel，`Harness.open()` 在同一份 `Storage` 上打开可复用 agent harness；`createRegistry()` 创建含内置 Generation/Tool/Compaction tasks 的 registry。[E: packages/durable/src/session/session.ts:143] [E: packages/durable/src/harness/harness.ts:635] [E: packages/durable/src/tasks.ts:5] [E: packages/durable/src/harness/define.ts:22] [E: packages/durable/src/harness/registry.ts:119]

`exports` 提供 `./env`、`./env/node`、`./codemode`、`./tool-search`、`./tools`（`createCodingTools()` / `CodingTools`，不自动安装）、`./images/*`、`./storage/memory`、`./storage/indexeddb`、`./storage/jsonl`、`./storage/jsonl/node`、`./storage/store`、`./storage/sqlite`、`./storage/sqlite/cloudflare`、`./storage/sqlite/node` 与 `./testing`。[E: packages/durable/package.json:16] [E: packages/durable/package.json:22] [E: packages/durable/package.json:34] [E: packages/durable/package.json:100] [E: packages/durable/package.json:112] [E: packages/durable/package.json:124] [E: packages/durable/src/tools/index.ts:34] [E: packages/durable/src/tools/index.ts:46] SQLite 接口类型 `SqliteDatabase` / `SqliteExecutor` / `SqliteValue` 直接从 `@earendil-works/chord/sqlite` re-export；Node 适配器为 `openNodeSqliteStorage()`；`MemoryStorage` 实现同一 `Storage` 契约。[E: packages/durable/src/storage/sqlite/database.ts:1] [E: packages/durable/src/storage/sqlite/node.ts:15] [E: packages/durable/src/storage/memory.ts:239]

`@earendil-works/pi-env` 为 `pi-durable` 提供 SSH 部署的远端 daemon 与 `RemoteExecutionEnv` 客户端，运行依赖 `@earendil-works/chord` 与 `@earendil-works/pi-durable`。[E: packages/env/package.json:2] [E: packages/env/package.json:4] [E: packages/env/package.json:49] [E: packages/env/package.json:50] [E: packages/env/src/index.ts:18] 深挖见 [subsys.env.remote-execution](../subsystems/env/remote-execution.md)。

## 可复用 loop 层：pi-agent-core

`@earendil-works/pi-agent-core` 的 `exports` 只有 `.` 与 `./package.json`；运行依赖是 `@earendil-works/pi-ai` 与 `@earendil-works/pi-schema`（无 `chord`、`telemetry` 或 `durable`）。[E: packages/agent/package.json:2] [E: packages/agent/package.json:9] [E: packages/agent/package.json:13] [E: packages/agent/package.json:26] [E: packages/agent/package.json:27] 入口只导出 `agent.ts`、`agent-loop.ts`、`proxy.ts`、`setDefaultStreamFn` 与 `types.ts`。[E: packages/agent/src/index.ts:1] [E: packages/agent/src/index.ts:2] [E: packages/agent/src/index.ts:3] [E: packages/agent/src/index.ts:4] [E: packages/agent/src/index.ts:5] `Agent` 负责 transcript、生命周期事件、工具执行与 steer / follow-up 队列，不是 session/harness 包。[E: packages/agent/src/agent.ts:196]

## 产品层：pi-coding-agent

`@earendil-works/pi-coding-agent` 是 `pi` CLI 产品，`bin.pi` 为 `dist/bundle/cli.js`，`exports` 只有 `.` 与 `./rpc-entry`。[E: packages/coding-agent/package.json:2] [E: packages/coding-agent/package.json:9] [E: packages/coding-agent/package.json:14] 运行依赖为 `pi-agent-core`、`pi-ai`、`pi-codemode`、`pi-mcp`、`pi-schema`、`pi-tui`，**不再依赖 `chord` 或 `pi-durable`**。[E: packages/coding-agent/package.json:44] [E: packages/coding-agent/package.json:45] [E: packages/coding-agent/package.json:46] [E: packages/coding-agent/package.json:47] [E: packages/coding-agent/package.json:48] [E: packages/coding-agent/package.json:49] 默认 CLI 从 `cli.ts` 进入 `main()`。[E: packages/coding-agent/src/cli.ts:6]

`AgentSessionConfig` 把 core `Agent`、`SessionManager`、`SettingsManager`、`ResourceLoader`、SDK custom tools 与 `ModelRuntime` 聚在一个产品会话配置中。[E: packages/coding-agent/src/core/agent-session.ts:267] [E: packages/coding-agent/src/core/agent-session.ts:268] [E: packages/coding-agent/src/core/agent-session.ts:279] 内置扩展含不可替换 `llama.cpp` 与 replaceable `codemode`、`tool-search`、`mcp`；MCP 默认 exposure 为 `"codemode"`，接受 `"codemode-deferred"` 别名。[E: packages/coding-agent/src/extensions/index.ts:8] [E: packages/coding-agent/src/extensions/index.ts:11] [E: packages/coding-agent/src/extensions/index.ts:12] [E: packages/coding-agent/src/extensions/index.ts:13] [E: packages/coding-agent/src/core/mcp-servers.ts:51] [E: packages/coding-agent/src/core/mcp-servers.ts:65] [E: packages/coding-agent/src/core/mcp-servers.ts:131]

## 应用与评测层：apps/roam 与 pi-evals

`apps/roam`（`@earendil-works/pi-roam` `1.11.0`，Node `>=26.15.1`）消费 `chord`、`pi-ai`、`pi-codemode`、`pi-durable`、`pi-env`、`pi-mcp`、`pi-schema`（`devDependencies` 另含 `@earendil-works/pi-telemetry`），提供 Roam server、`pi-roam` 命令和插件 API。[E: apps/roam/package.json:2] [E: apps/roam/package.json:4] [E: apps/roam/package.json:129] [E: apps/roam/package.json:139] [E: apps/roam/package.json:146] [E: apps/roam/package.json:147] [E: apps/roam/package.json:148] [E: apps/roam/package.json:149] [E: apps/roam/package.json:151] [E: apps/roam/package.json:152] [E: apps/roam/package.json:177] 原生客户端分别位于 `apps/roam-mac`（Swift/`PiKit`）与 `apps/roam-windows`（C#/.NET/`Pi.Core`）。深挖见 [surface.roam.overview](../surface/roam/overview.md) 与 [subsys.roam.architecture](../subsystems/roam/architecture.md)。

`@earendil-works/pi-evals` 是 `private: true` 评测消费者，通过 devDependencies 引用 `pi-ai` 与 `pi-coding-agent`。[E: packages/evals/package.json:2] [E: packages/evals/package.json:4] [E: packages/evals/package.json:15] [E: packages/evals/package.json:16] 深挖见 [subsys.evals.pi-harness](../subsystems/evals/pi-harness.md)。

## agent vs coding-agent vs durable harness

1. **`pi-agent-core` = 可复用 loop。** 导出 `Agent`、loop、proxy stream 与 types，没有 session 文件、`Harness`、内置工具或 compaction。产品层通过 `AgentSessionConfig.agent` 注入已构造的 `Agent`。[E: packages/agent/src/index.ts:1] [E: packages/coding-agent/src/core/agent-session.ts:268] [E: packages/coding-agent/src/core/agent-session.ts:546]
2. **`pi-durable` = 可复用 session/harness。** `createSession` + `Harness.open` + `defineTask` / `defineTool` / `./tools` / Memory·JSONL·IndexedDB·Store·SQLite `Storage`，独立运行 generation / tool / compaction tasks，不依赖 `pi-agent-core`。[E: packages/durable/src/harness/harness.ts:635] [E: packages/durable/package.json:186]
3. **`pi-coding-agent` = CLI 产品外壳。** `AgentSession` 持有 `Agent` 与 `SessionManager`（`CURRENT_SESSION_VERSION = 3`）JSONL，在产品层实现 settings、extensions、8 工具 registry、auto-compaction 与 retry。[E: packages/coding-agent/src/core/session-manager.ts:41] [E: packages/coding-agent/src/core/agent-session.ts:432] [E: packages/coding-agent/src/core/agent-session.ts:553]

`AgentSession` 构造器订阅 core `Agent` 事件并调用 `_buildRuntime()`。[E: packages/coding-agent/src/core/agent-session.ts:573] [E: packages/coding-agent/src/core/agent-session.ts:581] 用户输入在 `AgentSession.prompt()` 处理 extension command / input hook 后，通过 `this.agent.prompt()` / `this.agent.continue()` 进入 loop。[E: packages/coding-agent/src/core/agent-session.ts:2257] [E: packages/coding-agent/src/core/agent-session.ts:2322] [E: packages/coding-agent/src/core/agent-session.ts:2063] [E: packages/coding-agent/src/core/agent-session.ts:2067] core event 回到 `AgentSession` 后经 `appendCustomMessageEntry` / `appendMessage` 落盘；JSONL 文件在首条 user 或 assistant 消息时才创建。[E: packages/coding-agent/src/core/agent-session.ts:1272] [E: packages/coding-agent/src/core/agent-session.ts:1285] [E: packages/coding-agent/src/core/session-manager.ts:1196] [E: packages/coding-agent/src/core/session-manager.ts:1206]

## 工具与扩展装配

`AgentSession._buildRuntime()` 读取 settings，无 `baseToolsOverride` 时调用 `createAllToolDefinitions()` 创建 8 个内置工具定义（`read`、`bash`、`powershell`、`edit`、`write`、`grep`、`find`、`ls`），创建带 `ModelRegistry(this._modelRuntime)` compatibility facade 的 `ExtensionRunner`，再经 `_refreshToolRegistry()` 合并内置工具、扩展工具与 SDK custom tools，最终由 `_setActiveTools()` / `_applyToolLoadout()` 写入 `this.agent.state.tools`。[E: packages/coding-agent/src/core/agent-session.ts:3886] [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3917] [E: packages/coding-agent/src/core/agent-session.ts:3922] [E: packages/coding-agent/src/core/agent-session.ts:3775] [E: packages/coding-agent/src/core/agent-session.ts:3844] [E: packages/coding-agent/src/core/agent-session.ts:1691] [E: packages/coding-agent/src/core/agent-session.ts:1754] [E: packages/coding-agent/src/core/agent-session.ts:1792] [E: packages/coding-agent/src/core/tools/index.ts:95]

`createCodingToolDefinitions()` 与 `createReadOnlyToolDefinitions()` 不含 `powershell`，只有 `createAllToolDefinitions()` 含全部 8 个。[E: packages/coding-agent/src/core/tools/index.ts:164] [E: packages/coding-agent/src/core/tools/index.ts:173] [E: packages/coding-agent/src/core/tools/index.ts:182] durable `./tools` 是另一套 `CodingTools`（需显式安装）。[E: packages/durable/src/tools/index.ts:46]

## 关键决策点

- 只需要 LLM provider / model / auth / stream 能力时依赖 `pi-ai`。[E: packages/ai/src/models.ts:290] [I]
- 只需要 agent loop 与内存消息状态时依赖 `pi-agent-core`，避免引入 CLI 产品层。[E: packages/agent/src/agent.ts:196] [I]
- 需要可复用 durable session / harness 或远端 SSH 执行环境时依赖 `pi-durable` 与 `pi-env`，不要从 `pi-coding-agent` 或 `pi-agent-core` 找 durable harness。[E: packages/durable/src/harness/harness.ts:635] [E: packages/env/src/index.ts:18] [I]
- 需要无 `eval` JSON Schema 编译/校验时统一依赖 `pi-schema`；`coding-agent` 已与 `chord` 解耦，仅在 `pi-durable` / `pi-env` / `apps/roam` 侧使用 `chord`。[E: packages/schema/src/index.ts:36] [E: packages/coding-agent/package.json:43] [I]
- `CodemodeSandbox` 与 `McpClient` 是独立包，产品层的 `/mcp`、`.pi/mcp.json` 与 replaceable 内置扩展属于 `pi-coding-agent`。[E: packages/codemode/src/runtime/host.ts:84] [E: packages/mcp/src/client.ts:267] [E: packages/coding-agent/src/extensions/index.ts:11] [E: packages/coding-agent/src/extensions/index.ts:13] [I]

## 指向 T1/T2 深挖

- `spine.overview`：一屏总览与端到端主路径。
- `spine.agent-loop`：core `Agent.prompt()` / `Agent.continue()` 回合控制。
- `spine.session-state-model`：产品 `SessionManager` JSONL 与 durable `Session` 对照。
- `subsys.schema.validator`：`pi-schema` 无 `eval` 闭包编译器。
- `subsys.env.remote-execution`：`pi-env` SSH daemon 与 `RemoteExecutionEnv`。
- `subsys.chord.runtime` / `subsys.chord.delta` / `subsys.chord.plugins-surfaces`：Chord v2 runtime、delta 与 plugins/surfaces。
- `subsys.durable.runtime` / `subsys.durable.storage` / `subsys.durable.harness`：`pi-durable` kernel、storage 与 harness。
- `surface.roam.overview` / `subsys.roam.architecture`：Roam 应用与服务端架构。
- `ref.package-index`：12 个源码包与 `apps/*` 逐包索引。[I]

## Sources

- package.json
- pi-test.sh
- scripts/publish.mjs
- scripts/release-packages.mjs
- packages/telemetry/package.json
- packages/telemetry/src/index.ts
- packages/schema/package.json
- packages/schema/src/index.ts
- packages/chord/package.json
- packages/chord/src/index.ts
- packages/tui/package.json
- packages/codemode/package.json
- packages/codemode/src/index.ts
- packages/codemode/src/runtime/host.ts
- packages/mcp/package.json
- packages/mcp/src/index.ts
- packages/mcp/src/client.ts
- packages/mcp/src/testing/index.ts
- packages/ai/package.json
- packages/ai/src/index.ts
- packages/ai/src/models.ts
- packages/durable/package.json
- packages/durable/src/index.ts
- packages/durable/src/session/session.ts
- packages/durable/src/tasks.ts
- packages/durable/src/types.ts
- packages/durable/src/harness/harness.ts
- packages/durable/src/harness/define.ts
- packages/durable/src/harness/registry.ts
- packages/durable/src/tools/index.ts
- packages/durable/src/storage/memory.ts
- packages/durable/src/storage/sqlite/database.ts
- packages/durable/src/storage/sqlite/node.ts
- packages/env/package.json
- packages/env/src/index.ts
- packages/agent/package.json
- packages/agent/src/index.ts
- packages/agent/src/agent.ts
- packages/coding-agent/package.json
- packages/coding-agent/src/cli.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/session-manager.ts
- packages/coding-agent/src/core/mcp-servers.ts
- packages/coding-agent/src/extensions/index.ts
- packages/evals/package.json
- apps/roam/package.json

## 相关

- [spine.overview](overview.md) - Pi repo 总览，把本分层图嵌入全仓库地图。
- [spine.agent-loop](agent-loop.md) - agent turn / tool loop 走读。
- [spine.session-state-model](session-state-model.md) - durable Session 与产品 SessionManager。
- [subsys.schema.validator](../subsystems/schema/validator.md) - 无 eval JSON Schema 校验器。
- [subsys.env.remote-execution](../subsystems/env/remote-execution.md) - SSH 远端执行 daemon 与 `RemoteExecutionEnv`。
- [subsys.chord.runtime](../subsystems/chord/runtime.md) - Chord v2 contracts / documents / store / host。
- [subsys.chord.delta](../subsystems/chord/delta.md) - delta tracking。
- [subsys.chord.plugins-surfaces](../subsystems/chord/plugins-surfaces.md) - Chord plugins 与 client surfaces。
- [subsys.durable.runtime](../subsystems/durable/runtime.md) - `createSession` / document tokens。
- [subsys.durable.storage](../subsystems/durable/storage.md) - Memory / JSONL / IndexedDB / Store / SQLite backends。
- [subsys.durable.harness](../subsystems/durable/harness.md) - 可复用 `Harness` / tasks / `./tools`。
- [surface.mcp.overview](../surface/mcp/overview.md) - 用户可见 MCP：`/mcp`、`.pi/mcp.json`、exposure。
- [surface.codemode.overview](../surface/codemode/overview.md) - 用户可见 codemode 工具与 settings。
- [subsys.mcp.client](../subsystems/mcp/client.md) - 独立 `@earendil-works/pi-mcp` client / transports / OAuth。
- [subsys.codemode.runtime](../subsystems/codemode/runtime.md) - 独立 `@earendil-works/pi-codemode` QuickJS WASM sandbox。
- [subsys.coding-agent.mcp](../subsystems/coding-agent/mcp.md) - 内置 replaceable `mcp` 扩展。
- [subsys.coding-agent.codemode](../subsystems/coding-agent/codemode.md) - 内置 replaceable `codemode` 与 `tool-search`。
- [subsys.coding-agent.agent-session](../subsystems/coding-agent/agent-session.md) - `AgentSession` 产品外壳。
- [subsys.coding-agent.session-manager](../subsystems/coding-agent/session-manager.md) - 产品 JSONL `SessionManager`。
- [subsys.telemetry.contracts](../subsystems/telemetry/contracts.md) - vendor-neutral telemetry contracts。
- [subsys.evals.pi-harness](../subsystems/evals/pi-harness.md) - private eval consumer。
- [surface.roam.overview](../surface/roam/overview.md) - Pi Roam 产品面与原生桌面端。
- [subsys.roam.architecture](../subsystems/roam/architecture.md) - Pi Roam 服务端与插件架构。
- [ref.package-index](../reference/package-index.md) - 逐包 catalog。
