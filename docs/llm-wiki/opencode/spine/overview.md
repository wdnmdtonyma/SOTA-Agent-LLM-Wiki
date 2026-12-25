---
id: spine.overview
title: OpenCode 2.x Monorepo 全景
kind: flow
tier: T0
v: v2
source:
  - AGENTS.md
  - package.json
  - packages/core/src/plugin/internal.ts
  - packages/core/src/session.ts
  - packages/ai/AGENTS.md
  - packages/desktop/AGENTS.md
  - services/README.md
  - packages/protocol/src/api.ts
symbols: [PluginInternal, Api, Session]
related:
  - spine.boot
  - spine.cli-to-session
  - spine.v2-overview
  - ref.package-index
  - model-layer.ai-multimodal
  - model-layer.ai-rs
  - clients.desktop
  - tui.cli-rs
  - peripheral.process-daemon
  - peripheral.data-platform
  - peripheral.service-site
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode `2.6.7`（`b1bb6ba41f`）已完成 V1→V2 架构切换：`packages/core` 是唯一活跑运行时，monorepo 以 `schema → core / protocol → server → client / sdk / cli / tui` 的单向依赖分层，并配套多模态 `@opencode/ai` / `opencode-ai`（Rust）、`cli-rs`、Rust/Rune `packages/desktop`、常驻 PTY 守护进程 `packages/process-daemon` 以及独立部署的数据与站点服务 `services/*`。

## 能回答的问题

1. OpenCode 2.6.7 的 Bun workspace 与 Rust Cargo workspace 各包含哪些核心包？
2. 运行时依赖方向为什么严格限制为 `schema → core / protocol → server → client / sdk`？
3. `@opencode/ai` 与 `packages/ai-rs`、`packages/desktop`（Rune）及 `packages/cli` 如何协同？
4. 内置插件与核心服务在 `packages/core/src/plugin/internal.ts` 中如何装配？
5. `packages/data/*`、`packages/plugins/*` 与 `services/*` 各自承担什么职责？

## 架构与依赖拓扑

```mermaid
flowchart TD
  Schema["@opencode/schema<br/>(数据结构与事件契约)"]
  AI["@opencode/ai ↔ packages/ai-rs<br/>(多模态 LLM/Media SDK + 共享 cassettes)"]
  Util["@opencode/util / codemode / plugin"]
  Core["@opencode/core<br/>(唯一运行时: Session/Tool/MCP/DB)"]
  Protocol["@opencode/protocol<br/>(HttpApi 契约与中间件槽位)"]
  Server["@opencode/server<br/>(HttpApiBuilder + EventFeed + 认证)"]
  Client["@opencode/client & packages/cli-rs<br/>(生成的 TS/Rust HTTP+SSE 客户端)"]
  SDK["@opencode/sdk<br/>(组合 Client + Core + Server)"]
  CLI["@opencode/cli<br/>(CLI 命令/后台服务选举/run/acp)"]
  TUI["@opencode/tui<br/>(OpenTUI 终端界面)"]
  Desktop["packages/desktop<br/>(OpenCode Rune: Rust/WebGPU 桌面与 Web)"]
  Daemon["packages/process-daemon<br/>(opencode-pty 持久终端守护进程)"]
  Data["packages/data/* & services/*<br/>(data/files/site/update/legacy)"]

  Schema --> Core
  Schema --> Protocol
  AI --> Core
  Util --> Core
  Core --> Server
  Protocol --> Server
  Schema --> Client
  Protocol --> Client
  Server --> SDK
  Core --> SDK
  Client --> SDK
  Client --> CLI
  Server --> CLI
  Client --> TUI
  Daemon --> Core
  Client --> Desktop
  CLI -. "内嵌 Web bundle" .-> Desktop
  Data -. "独立部署" .-> CLI
```

## 端到端分层说明

1. **工具链与 workspace 规模**：根 `package.json` 锁定版本为 `2.6.7` [E: package.json:5]、`bun@1.4.4` [E: package.json:8]、`effect` `4.1.0` [E: package.json:78]、`typescript` `6.0.2` [E: package.json:89] 与 `@typescript/native` `7.1.0-beta` [E: package.json:90]。`workspaces.packages` 声明 `packages/*`、`packages/plugins/*`、`services/*`、`packages/data/*` [E: package.json:37]，共展开为 36 个 Bun workspace 包；另有独立的 Rust Cargo workspace：`packages/ai-rs`、`packages/cli-rs`（同时属于 Bun workspace）、`packages/desktop`、`packages/process-daemon`。
2. **严格单向依赖**：仓库约定运行时依赖从 `schema` 流向 `core` 和 `protocol`，再由 `core` 和 `protocol` 流向 `server`；`client` 运行时代码只能依赖 `schema` 和 `protocol`，严禁依赖 `core` 或 `server`；`sdk` 组合 `client`、`core` 与 `server` [E: AGENTS.md:4]。`protocol` 的 `makeApiFromGroup` 只定义中间件槽位，由 `server` 注入具体服务键以保持 `core` 身份留在下游 [E: packages/protocol/src/api.ts:147]。
3. **代码生成链路**：变更 `protocol` 或 `server` 的公开 `HttpApi` 后，从 `packages/client` 运行 `bun run generate` 会同步重新生成 TS 客户端和 `packages/cli-rs` 的 Rust API 文件 [E: AGENTS.md:1]。面向 Code Mode `opencode://` 的白名单路由集中在 `CodeModeApi.allowed` (`packages/core/src/codemode/api.ts`)，修改后需重新生成 API skill [E: AGENTS.md:2]。
4. **双语言 AI 模型层**：`@opencode/ai`（`packages/ai`）与 Rust `opencode-ai`（`packages/ai-rs`）必须保持能力、wire 行为与默认项同步 [E: packages/ai/AGENTS.md:5]。双方共享 models.dev 生成的 catalog JSON，并原地回放 `packages/ai/test/fixtures/recordings/` 中的 HTTP cassettes [E: packages/ai/AGENTS.md:10]。每个请求统一通过 `RequestExecutor` 发送，严禁绕过执行器直接调用 `fetch` [E: packages/ai/AGENTS.md:29]。
5. **Core 唯一运行时与内置插件**：`PluginInternal` 在 `packages/core/src/plugin/internal.ts` 中将核心服务节点（`Agent`、`Model`、`Provider`、`Config`、`Database`、`Bus`、`Session`、`SessionCompaction`、`SessionContext`、`SessionInstructions`、`Tool`、`Mcp`、`Worktree` 等）组合为 `requirements` [E: packages/core/src/plugin/internal.ts:217]，并通过 `pre` [E: packages/core/src/plugin/internal.ts:223] 与 `post` [E: packages/core/src/plugin/internal.ts:274] 两组内置插件完成工具、provider、websearch、VCS、browser、config observer 与 policy 插件装配。仓库配置无法关闭受保护的 `OpencodePlugin` 与 `ConfigPolicyPlugin` [E: packages/core/src/plugin/internal.ts:303]。
6. **Rust/Rune 桌面与 Web 客户端**：`packages/desktop` 是自包含的 Rust/Rune Cargo workspace，包含 `apps/desktop`（`opencode-desktop` 原生桌面）、`apps/web`（`wasm32`/WebGPU 浏览器入口）、`apps/installer`、`apps/desktop-thin` + `apps/desktop-library`，以及独立 sidecar `apps/browser-engine` 与 `apps/office-engine` [E: packages/desktop/AGENTS.md:13]。编译 `packages/cli` 时默认将 `packages/desktop/target/web` 的 Rune Web bundle 内嵌到 CLI 产物中 [E: AGENTS.md:20]。
7. **常驻 PTY 守护进程**：`packages/process-daemon` 提供 `opencode-pty` 二进制 [E: packages/process-daemon/src/main.rs:2]，为持久终端与跨服务端重启 handoff 提供独立于 Node/Bun 进程的生命周期。
8. **外围数据平台、官方插件与独立服务**：`packages/data/{app,core,server}` 承接数据站应用与同步；`packages/plugins/{cloudflare-artifacts,figma,s3-artifacts,vercel-artifacts}` 提供独立官方插件；`services/` 下有 `site`（官网与 V2 文档）、`data`（`/data` 站点与同步）、`updates`（发布元数据，目录名 `services/update`、`package.json` 为 `@opencode/update`）、`files`（`/files/*` 分发）和 `legacy`（废弃的 `opncd.ai`/`api.opencode.ai` 兼容）[E: services/README.md:8] [E: services/README.md:9] [E: services/README.md:10] [E: services/README.md:11] [E: services/README.md:12]。

## 关键决策点

- **单一 `core` 运行时**：彻底移除了旧的 V1 运行时包，所有会话、权限、工具、插件与 SQLite 投影集中在 `packages/core/`。
- **插件异步加载**：服务端 handler 绝不等待 `Plugin.awaitActivation`，冷 Location 查询直接返回当前已加载子集；长驻客户端订阅 `*.updated` 事件，一次性客户端在调用端等待所需插件就绪 [E: AGENTS.md:221]。
- **功能旗标治理**：未成熟或高风险能力通过 `packages/schema/src/config/flag.ts` 注册并以 `Flag.enabled("<key>")` 控制，默认在 dev 构建开启、release 构建关闭（`optInOnly` 例外）[E: AGENTS.md:195]。
- **桌面端零自动化测试**：`packages/desktop` 遵循应用代码即真相原则，不保留单元测试，改用 `scripts/guardrails.sh`、story 与 `--fixture` 校验 [E: packages/desktop/AGENTS.md:24] [E: packages/desktop/AGENTS.md:32]。
- **会话与事件解耦**：Session 执行属进程本地（process-local），事件回放归属与执行归属分离，为未来聚类执行预留边界 [E: AGENTS.md:234] [E: AGENTS.md:237]。

## 深入阅读

- 启动与后台服务选举：[boot.md](./boot.md)
- CLI 到 Session 请求流转：[cli-to-session.md](./cli-to-session.md)
- Session Core 架构总览：[v2-overview.md](./v2-overview.md)
- 完整包索引：[package-index.md](../reference/package-index.md)
- 多模态 AI SDK：[ai-multimodal.md](../subsystems/model-layer/ai-multimodal.md)、[ai-rs.md](../subsystems/model-layer/ai-rs.md)
- Rune 桌面端：[desktop.md](../subsystems/clients/desktop.md)
- Rust CLI 客户端：[cli-rs.md](../subsystems/tui/cli-rs.md)
- 持久终端守护进程：[process-daemon.md](../subsystems/peripheral/process-daemon.md)
- 数据平台与站点服务：[data-platform.md](../subsystems/peripheral/data-platform.md)、[service-site.md](../subsystems/peripheral/service-site.md)

## Sources

- `AGENTS.md`
- `package.json`
- `packages/core/src/plugin/internal.ts`
- `packages/core/src/session.ts`
- `packages/protocol/src/api.ts`
- `packages/ai/AGENTS.md`
- `packages/desktop/AGENTS.md`
- `packages/process-daemon/src/main.rs`
- `services/README.md`

## 相关

- [boot.md](./boot.md)
- [cli-to-session.md](./cli-to-session.md)
- [v2-overview.md](./v2-overview.md)
- [package-index.md](../reference/package-index.md)
- [ai-multimodal.md](../subsystems/model-layer/ai-multimodal.md)
- [ai-rs.md](../subsystems/model-layer/ai-rs.md)
- [desktop.md](../subsystems/clients/desktop.md)
- [cli-rs.md](../subsystems/tui/cli-rs.md)
- [process-daemon.md](../subsystems/peripheral/process-daemon.md)
- [data-platform.md](../subsystems/peripheral/data-platform.md)
- [service-site.md](../subsystems/peripheral/service-site.md)
