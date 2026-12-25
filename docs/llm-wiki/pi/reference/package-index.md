---
id: ref.package-index
title: monorepo 包索引与工具链
kind: reference
tier: T3
pkg: cross
source:
  - package.json
  - README.md
  - scripts/publish.mjs
  - scripts/release-packages.mjs
  - scripts/local-release.mjs
  - packages/telemetry/package.json
  - packages/telemetry/src/index.ts
  - packages/schema/package.json
  - packages/schema/src/index.ts
  - packages/chord/package.json
  - packages/chord/src/index.ts
  - packages/tui/package.json
  - packages/tui/src/index.ts
  - packages/codemode/package.json
  - packages/codemode/src/index.ts
  - packages/mcp/package.json
  - packages/mcp/src/index.ts
  - packages/ai/package.json
  - packages/durable/package.json
  - packages/durable/src/index.ts
  - packages/env/package.json
  - packages/env/src/index.ts
  - packages/agent/package.json
  - packages/agent/src/index.ts
  - packages/coding-agent/package.json
  - packages/evals/package.json
  - apps/roam/package.json
  - packages/coding-agent/examples/extensions/with-deps/package.json
  - packages/coding-agent/examples/extensions/custom-provider-anthropic/package.json
  - packages/coding-agent/examples/extensions/custom-provider-gitlab-duo/package.json
  - packages/coding-agent/examples/extensions/gondolin/package.json
  - packages/coding-agent/install-lock/package.json
symbols:
  - telemetry
  - pi-schema
  - chord
  - pi-tui
  - CodemodeSandbox
  - McpClient
  - pi-ai
  - pi-durable
  - Harness
  - createSession
  - pi-env
  - RemoteExecutionEnv
  - pi-agent-core
  - Agent
  - pi-coding-agent
  - pi-evals
  - pi-roam
  - getPublicWorkspacePackages
evidence: explicit
status: verified
updated: cd9c7cd4bc
related:
  - spine.layered-architecture
  - spine.overview
  - subsys.chord.runtime
  - subsys.chord.plugins-surfaces
  - subsys.schema.validator
  - subsys.env.remote-execution
  - subsys.durable.runtime
  - subsys.durable.storage
  - subsys.durable.harness
  - subsys.mcp.client
  - subsys.codemode.runtime
  - subsys.telemetry.contracts
  - surface.roam.overview
  - subsys.roam.architecture
---

> `ref.package-index` 枚举 Pi monorepo 当前 workspace、公开 npm 包名、native app 与 build / publish 边界。一阶 `packages/*` 共 **12** 个源码包（新增 `schema`、`env`，已删除 `protocol`、`client`、`server`），公开包锁步版本 **1.11.0**；`apps/*` 新增 `roam`、`roam-mac`、`roam-windows`。

## 能回答的问题

- Pi 当前有多少个一阶 `packages/*` 目录和 `apps/*` 目录？哪些进入正式 publish pipeline？
- 根 `build` 顺序为什么是 `telemetry → schema → chord → tui → codemode → mcp → ai → durable → env → agent → coding-agent`？
- `@earendil-works/pi-schema` 与 `@earendil-works/pi-env` 分别导出什么，谁依赖它们？
- `pi-coding-agent` 在 v1.2.0 之后还依赖 `@earendil-works/chord` 吗？
- 哪些 extension examples 在根 `workspaces` 中，哪些仍在磁盘但不在 `workspaces` 中？
- 已删除的 `protocol`、`client`、`server`、`sandbox`、`pi-example-plugin` 去哪了？

## Workspace 与发布边界

根 `workspaces` 包含 `packages/*`、`apps/*`，以及 **3** 个 coding-agent extension examples（`with-deps`、`custom-provider-anthropic`、`gondolin`）[E: package.json:5] [E: package.json:6] [E: package.json:7] [E: package.json:8] [E: package.json:9] [E: package.json:10]。

`packages/*` 下一层共 **12** 个一阶源码目录：`agent`、`ai`、`chord`、`codemode`、`coding-agent`、`durable`、`env`、`evals`、`mcp`、`schema`、`telemetry`、`tui`。旧的 `packages/protocol`、`packages/client`、`packages/server` 与 `packages/session-backends` 均已删除。

`apps/*` 包含 **3** 个应用目录：
- `apps/roam`：`@earendil-works/pi-roam`（`1.11.0`，省略 `"private"` 字段，按 `pkg.private !== true` 可发布，要求 Node `>=26.15.1`）[E: apps/roam/package.json:2] [E: apps/roam/package.json:3] [E: apps/roam/package.json:129]
- `apps/roam-mac`：Swift/PiKit 原生 macOS 客户端（无 `package.json`）
- `apps/roam-windows`：C#/.NET 原生 Windows 客户端（无 `package.json`）

根 `build` / `build:offline` 顺序是 **`telemetry → schema → chord → tui → codemode → mcp → ai → durable → env → agent → coding-agent`**；`evals` 与 `apps/roam` 不在根 build 链中 [E: package.json:14] [E: package.json:15]。

`scripts/publish.mjs` 调用 `getPublicWorkspacePackages()`：只扫描 `root`（默认 `"packages"`）下一层含 `package.json` 的目录，过滤 `private !== true` 后发布，不再递归搜索嵌套目录（避免误扫 `packages/coding-agent/binaries/<platform>`）[E: scripts/publish.mjs:6] [E: scripts/release-packages.mjs:9] [E: scripts/release-packages.mjs:18]。因此正式 `packages/` publish 清单共 **11** 个公开包（不含 `private: true` 的 `pi-evals`），版本锁步 **1.11.0** [E: packages/evals/package.json:4]。`apps/roam` 同样是 `1.11.0` 且未标 `private`，但不在默认 `getPublicWorkspacePackages("packages")` 扫描范围内。

`scripts/local-release.mjs` 通过 `produceArtifactSet()` 打包可发布包并生成本地隔离安装验证目录 [E: scripts/local-release.mjs:9] [E: scripts/local-release.mjs:100] [E: scripts/local-release.mjs:140]。

## Package catalog (12 `packages/*` + `apps/*`)

| pkg | package / directory | version | 角色与公开面 | 关键依赖与发布事实 |
|---|---|---|---|---|
| `telemetry` | `@earendil-works/pi-telemetry` / `packages/telemetry` | 1.11.0 | vendor-neutral telemetry contracts；导出 `.`、`./render`、`./testing`，含 `NOOP_TELEMETRY_CONTEXT` 与 `InMemoryTelemetryContext`。[E: packages/telemetry/package.json:2] [E: packages/telemetry/package.json:3] [E: packages/telemetry/package.json:8] [E: packages/telemetry/src/index.ts:130] [E: packages/telemetry/src/index.ts:469] | 无运行时依赖；被 `chord`、`pi-ai`、`pi-durable` 消费。 |
| `schema` | `@earendil-works/pi-schema` / `packages/schema` | 1.11.0 | 无 `eval` JSON Schema builders 与 validator；导出 `.`、`./formats`，根入口含 `compile`、`Validator`、`CoercingValidator`、`equal`。[E: packages/schema/package.json:2] [E: packages/schema/package.json:3] [E: packages/schema/package.json:8] [E: packages/schema/src/index.ts:34] [E: packages/schema/src/index.ts:36] | 无运行时依赖；被 `chord`、`pi-mcp`、`pi-ai`、`pi-durable`、`pi-agent-core`、`pi-coding-agent`、`pi-roam` 消费。 |
| `chord` | `@earendil-works/chord` / `packages/chord` | 1.11.0 | Chord v2 跨进程 object/plugin/surface runtime；导出 `.`、`./context`、`./delta`、`./json`、`./watch`、`./output`、`./sqlite*`、`./telemetry-*`、`./http`、`./files`、`./workers`、`./compression`、`./plugins*`、`./web`、`./surfaces`、`./react`、`./tui*`、`./sync`、`./package.json`。[E: packages/chord/package.json:2] [E: packages/chord/package.json:3] [E: packages/chord/package.json:8] [E: packages/chord/package.json:129] [E: packages/chord/src/index.ts:5] [E: packages/chord/src/index.ts:51] | 依赖 `pi-schema`、`pi-telemetry`；v1.2.0 起不再被 `pi-coding-agent` 依赖。[E: packages/chord/package.json:163] [E: packages/chord/package.json:164] |
| `tui` | `@earendil-works/pi-tui` / `packages/tui` | 1.11.0 | 差分终端 UI（无 `exports` map，经 `main: dist/index.js`）；导出 `TUI_KEYBINDINGS`、`TuiAltScreen`、`TuiMainScreen` 等。[E: packages/tui/package.json:2] [E: packages/tui/package.json:3] [E: packages/tui/src/index.ts:95] [E: packages/tui/src/index.ts:194] [E: packages/tui/src/index.ts:195] | 依赖 `get-east-asian-width`、`marked`、`marked-cjk-friendly`；无 Pi workspace 依赖。 |
| `codemode` | `@earendil-works/pi-codemode` / `packages/codemode` | 1.11.0 | QuickJS WASM sandbox；导出 `.`、`./declarations`、`./names`、`./discovery`、`./source`、`./portable`、`./cloudflare`、`./worker`，含 `CodemodeSandbox`、`toCodemodeIdentifier`、`loadQuickJSWasm`。[E: packages/codemode/package.json:2] [E: packages/codemode/package.json:3] [E: packages/codemode/package.json:8] [E: packages/codemode/src/index.ts:12] [E: packages/codemode/src/index.ts:14] [E: packages/codemode/src/index.ts:67] | 运行依赖 `quickjs-wasi`；无其它 Pi workspace 依赖；被 `pi-durable`、`pi-coding-agent`、`pi-roam` 消费。 |
| `mcp` | `@earendil-works/pi-mcp` / `packages/mcp` | 1.11.0 | 独立 MCP client（支持 `2026-07-28` 无状态修订）；导出 `.`、`./config-schema`、`./oauth`、`./testing`。[E: packages/mcp/package.json:2] [E: packages/mcp/package.json:3] [E: packages/mcp/package.json:8] [E: packages/mcp/src/index.ts:21] [E: packages/mcp/src/index.ts:95] | 依赖 `pi-schema` 与 `cross-spawn`；被 `pi-coding-agent`、`pi-roam` 消费。[E: packages/mcp/package.json:59] |
| `ai` | `@earendil-works/pi-ai` / `packages/ai` | 1.11.0 | 统一多 provider LLM API；导出 `.`、`./models`、`./session-resources`、`./compat`、`./providers/*`、`./api/*`、`./utils/*`、`./oauth`、`./bedrock-provider`、`./bun-oauth`、`./lazy-*`，提供 `pi-ai` binary。[E: packages/ai/package.json:2] [E: packages/ai/package.json:3] [E: packages/ai/package.json:14] | 依赖 `pi-schema`、`pi-telemetry` 与各家 SDK。[E: packages/ai/package.json:86] [E: packages/ai/package.json:87] |
| `durable` | `@earendil-works/pi-durable` / `packages/durable` | 1.11.0 | 可复用 conversation/task/document runtime 与 `Harness`；导出 `.`、`./env*`、`./codemode`、`./tool-search`、`./tools`、`./images*`、`./storage/{memory,indexeddb,jsonl,store,sqlite}*`、`./testing`、`./package.json`。[E: packages/durable/package.json:2] [E: packages/durable/package.json:3] [E: packages/durable/package.json:8] [E: packages/durable/package.json:141] [E: packages/durable/src/index.ts:41] [E: packages/durable/src/index.ts:150] [E: packages/durable/src/index.ts:160] [E: packages/durable/src/index.ts:256] | 依赖 `chord`、`pi-ai`、`pi-codemode`、`pi-images`、`pi-schema`、`pi-telemetry`。[E: packages/durable/package.json:186] [E: packages/durable/package.json:187] [E: packages/durable/package.json:188] [E: packages/durable/package.json:190] [E: packages/durable/package.json:191] |
| `env` | `@earendil-works/pi-env` / `packages/env` | 1.11.0 | Rust daemon 与远程/本地执行环境抽象；导出 `RemoteExecutionEnv`、`LocalExecutionEnv`、`DaemonCommandsExecutionEnv`、`openHttp`、`openProcess`、`RemoteWatcher`。[E: packages/env/package.json:2] [E: packages/env/package.json:3] [E: packages/env/package.json:8] [E: packages/env/src/index.ts:13] [E: packages/env/src/index.ts:15] [E: packages/env/src/index.ts:18] [E: packages/env/src/index.ts:51] | 依赖 `chord`、`pi-durable`；被 `pi-roam` 消费。[E: packages/env/package.json:49] [E: packages/env/package.json:50] |
| `agent` | `@earendil-works/pi-agent-core` / `packages/agent` | 1.11.0 | 精简 `Agent` / loop / proxy / types；`exports` 仅 `.` 与 `./package.json`。[E: packages/agent/package.json:2] [E: packages/agent/package.json:3] [E: packages/agent/package.json:8] [E: packages/agent/src/index.ts:1] [E: packages/agent/src/index.ts:4] | 依赖 `pi-ai`、`pi-schema`；不再包含 session/harness。[E: packages/agent/package.json:26] [E: packages/agent/package.json:27] |
| `coding-agent` | `@earendil-works/pi-coding-agent` / `packages/coding-agent` | 1.11.0 | `pi` CLI、SDK、extension 与 RPC 入口；`bin.pi` 与 `./rpc-entry` 指向 bundled 输出。[E: packages/coding-agent/package.json:2] [E: packages/coding-agent/package.json:3] [E: packages/coding-agent/package.json:14] | 依赖 `pi-agent-core`、`pi-ai`、`pi-codemode`、`pi-mcp`、`pi-schema`、`pi-tui`；**已移除 `@earendil-works/chord` 依赖**，不依赖 `pi-durable`。[E: packages/coding-agent/package.json:44] [E: packages/coding-agent/package.json:45] [E: packages/coding-agent/package.json:46] [E: packages/coding-agent/package.json:47] [E: packages/coding-agent/package.json:48] [E: packages/coding-agent/package.json:49] |
| `evals` | `@earendil-works/pi-evals` / `packages/evals` | 1.11.0 | 私有行为评测 harness，`private: true`，不发布。[E: packages/evals/package.json:2] [E: packages/evals/package.json:3] [E: packages/evals/package.json:4] | devDependencies 消费 `pi-ai`、`pi-coding-agent`。[E: packages/evals/package.json:15] [E: packages/evals/package.json:16] |
| `roam` | `@earendil-works/pi-roam` / `apps/roam` | 1.11.0 | Pi Roam 宿主应用与插件 SDK；`bin.pi-roam`，导出 `./v1*` 与 plugin config，要求 Node `>=26.15.1`。[E: apps/roam/package.json:2] [E: apps/roam/package.json:3] [E: apps/roam/package.json:14] [E: apps/roam/package.json:129] | 依赖 `chord`、`pi-ai`、`pi-codemode`、`pi-durable`、`pi-env`、`pi-images`、`pi-mcp`、`pi-schema` 及 elanor UI 包；`devDependencies` 含 `@earendil-works/pi-telemetry`。[E: apps/roam/package.json:139] [E: apps/roam/package.json:146] [E: apps/roam/package.json:149] [E: apps/roam/package.json:152] [E: apps/roam/package.json:177] |
| `roam-mac` | `apps/roam-mac` | native | Swift/PiKit 原生 macOS 应用（无 npm `package.json`）。 | 独立 Xcode 工程（`Pi.xcodeproj`、`PiKit`）。 |
| `roam-windows` | `apps/roam-windows` | native | C#/.NET 原生 Windows 应用（无 npm `package.json`）。 | 独立 `.slnx` 工程（`Pi.slnx`、`Pi.Core`）。 |

## Extension-example 与其它嵌套 `package.json`

根 `workspaces` 仅列 **3** 个 extension examples（均为 `private: true`，版本 `1.5.2`）[E: package.json:8] [E: package.json:9] [E: package.json:10]：

| workspace 目录 | package name | version | 在根 `workspaces` 中 |
|---|---|---|---|
| `packages/coding-agent/examples/extensions/with-deps` | `pi-extension-with-deps` | 1.5.2 | 是 [E: packages/coding-agent/examples/extensions/with-deps/package.json:2] [E: packages/coding-agent/examples/extensions/with-deps/package.json:3] [E: packages/coding-agent/examples/extensions/with-deps/package.json:4] |
| `packages/coding-agent/examples/extensions/custom-provider-anthropic` | `pi-extension-custom-provider-anthropic` | 1.5.2 | 是 [E: packages/coding-agent/examples/extensions/custom-provider-anthropic/package.json:2] [E: packages/coding-agent/examples/extensions/custom-provider-anthropic/package.json:3] [E: packages/coding-agent/examples/extensions/custom-provider-anthropic/package.json:4] |
| `packages/coding-agent/examples/extensions/gondolin` | `pi-extension-gondolin` | 1.5.2 | 是 [E: packages/coding-agent/examples/extensions/gondolin/package.json:2] [E: packages/coding-agent/examples/extensions/gondolin/package.json:3] [E: packages/coding-agent/examples/extensions/gondolin/package.json:4] |
| `packages/coding-agent/examples/extensions/custom-provider-gitlab-duo` | `pi-extension-custom-provider-gitlab-duo` | 1.5.2 | **否**（仍在磁盘）[E: packages/coding-agent/examples/extensions/custom-provider-gitlab-duo/package.json:2] [E: packages/coding-agent/examples/extensions/custom-provider-gitlab-duo/package.json:3] [E: packages/coding-agent/examples/extensions/custom-provider-gitlab-duo/package.json:4] |

另外 `packages/coding-agent/install-lock`（`@earendil-works/pi-coding-agent-install`、`1.11.0`、`private: true`）用于 installer/updater 钉 lockfile [E: packages/coding-agent/install-lock/package.json:2] [E: packages/coding-agent/install-lock/package.json:3] [E: packages/coding-agent/install-lock/package.json:4]。`packages/coding-agent/examples/extensions/sandbox` 与 `packages/coding-agent/examples/plugins/pi-example-plugin` 已删除。

## 分层依赖图

```mermaid
flowchart TB
  Tel["pi-telemetry"]
  Sch["pi-schema"]
  Chord["chord (v2)"]
  TUI["pi-tui"]
  CM["pi-codemode"]
  MCP["pi-mcp"]
  AI["pi-ai"]
  Dur["pi-durable: Harness + storage"]
  Env["pi-env: RemoteExecutionEnv + daemon"]
  Ag["pi-agent-core: Agent / loop / proxy"]
  CA["pi-coding-agent (no chord dep)"]
  Roam["apps/roam (pi-roam)"]
  Tel --> Chord
  Sch --> Chord
  Sch --> MCP
  Tel --> AI
  Sch --> AI
  Chord --> Dur
  AI --> Dur
  CM --> Dur
  Sch --> Dur
  Tel --> Dur
  Chord --> Env
  Dur --> Env
  AI --> Ag
  Sch --> Ag
  Ag --> CA
  AI --> CA
  CM --> CA
  MCP --> CA
  Sch --> CA
  TUI --> CA
  Chord --> Roam
  Dur --> Roam
  Env --> Roam
  AI --> Roam
  CM --> Roam
  MCP --> Roam
  Sch --> Roam
  Tel -.->|devDependency| Roam
```

## 根工具链

- 根 `devDependencies.typescript` 为 **`7.1.1-rc`**，`engines.node` 为 **`>=22.19.0`**（`apps/roam` 单独要求 `>=26.15.1`），根自身 `version` 仍为 `0.0.3`（与公开包锁步 `1.11.0` 独立）[E: package.json:68] [E: package.json:71] [E: package.json:74] [E: apps/roam/package.json:129]。
- `npm run check` 执行 `node scripts/check.mjs`，`npm test` 执行 `node scripts/test-all.mjs`，`npm run eval` 转发至 `@earendil-works/pi-evals` [E: package.json:19] [E: package.json:35] [E: package.json:40]。
- README 的公开产品短表列出 `chord`、`pi-telemetry`、`pi-ai`、`pi-durable`、`pi-agent-core`、`pi-coding-agent`、`pi-tui`；`pi-schema`、`pi-codemode`、`pi-mcp`、`pi-env`、`pi-evals` 与 `apps/roam` 不在该短表内 [E: README.md:78] [E: README.md:79] [E: README.md:80] [E: README.md:81] [E: README.md:82] [E: README.md:83] [E: README.md:84]。

## Sources

- `package.json`
- `README.md`
- `scripts/publish.mjs`
- `scripts/release-packages.mjs`
- `scripts/local-release.mjs`
- `packages/telemetry/package.json`
- `packages/telemetry/src/index.ts`
- `packages/schema/package.json`
- `packages/schema/src/index.ts`
- `packages/chord/package.json`
- `packages/chord/src/index.ts`
- `packages/tui/package.json`
- `packages/tui/src/index.ts`
- `packages/codemode/package.json`
- `packages/codemode/src/index.ts`
- `packages/mcp/package.json`
- `packages/mcp/src/index.ts`
- `packages/ai/package.json`
- `packages/durable/package.json`
- `packages/durable/src/index.ts`
- `packages/env/package.json`
- `packages/env/src/index.ts`
- `packages/agent/package.json`
- `packages/agent/src/index.ts`
- `packages/coding-agent/package.json`
- `packages/evals/package.json`
- `apps/roam/package.json`
- `packages/coding-agent/examples/extensions/with-deps/package.json`
- `packages/coding-agent/examples/extensions/custom-provider-anthropic/package.json`
- `packages/coding-agent/examples/extensions/custom-provider-gitlab-duo/package.json`
- `packages/coding-agent/examples/extensions/gondolin/package.json`
- `packages/coding-agent/install-lock/package.json`

## 相关

- [spine.layered-architecture](../spine/layered-architecture.md) - 分层架构与包边界。
- [spine.overview](../spine/overview.md) - CLI、agent loop、provider、TUI、durable 与 Roam 总览。
- [subsys.schema.validator](../subsystems/schema/validator.md) - `@earendil-works/pi-schema` 无 eval JSON Schema validator。
- [subsys.env.remote-execution](../subsystems/env/remote-execution.md) - `@earendil-works/pi-env` Rust daemon 与 `RemoteExecutionEnv`。
- [subsys.chord.runtime](../subsystems/chord/runtime.md) - Chord v2 runtime。
- [subsys.chord.plugins-surfaces](../subsystems/chord/plugins-surfaces.md) - Chord v2 plugins、documents 与 surfaces。
- [subsys.durable.runtime](../subsystems/durable/runtime.md) - `createSession` / document tokens。
- [subsys.durable.storage](../subsystems/durable/storage.md) - Memory / JSONL / SQLite / IndexedDB storage。
- [subsys.durable.harness](../subsystems/durable/harness.md) - 可复用 `Harness` / tasks / tools。
- [subsys.mcp.client](../subsystems/mcp/client.md) - `@earendil-works/pi-mcp` client / transports / OAuth。
- [subsys.codemode.runtime](../subsystems/codemode/runtime.md) - `@earendil-works/pi-codemode` QuickJS WASM sandbox。
- [subsys.telemetry.contracts](../subsystems/telemetry/contracts.md) - vendor-neutral telemetry contracts。
- [surface.roam.overview](../surface/roam/overview.md) - Pi Roam 宿主与原生客户端入口。
- [subsys.roam.architecture](../subsystems/roam/architecture.md) - Pi Roam 内部架构。
