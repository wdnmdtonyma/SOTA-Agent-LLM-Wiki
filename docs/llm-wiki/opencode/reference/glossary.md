---
id: ref.glossary
title: OpenCode 2.x Glossary & Codenames
kind: reference
tier: T3
v: v2
source:
  - AGENTS.md
  - package.json
  - packages/core/src/location.ts
  - packages/core/src/session/inbox.ts
  - packages/core/src/session/doorbell.ts
  - packages/core/src/session/projector.ts
  - packages/core/src/codemode/tool.ts
  - packages/cli/src/framework/runtime.ts
  - packages/cli/src/framework/spec.ts
  - packages/desktop/README.md
  - packages/cli-rs/crates/plugin/src/lib.rs
  - packages/schema/src/space.ts
  - packages/schema/src/artifact.ts
  - packages/schema/src/machine.ts
symbols:
  - Location
  - SessionInbox
  - SessionDoorbell
  - SessionProjector
  - CodeModeTool
  - Space
  - Artifact
  - Machine
related:
  - spine.overview
  - spine.v2-overview
  - spine.v2-admission
  - spine.v2-event-sourcing
  - subsys.tools.codemode
  - clients.desktop
  - cli.lildax-framework
  - ref.package-index
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 收录 OpenCode 2.x（`2.6.7`，`b1bb6ba41f`）的核心架构术语、内部代号及工具链演进对照，帮助跨 TS/Rust 子系统快速对齐语义。

## 能回答的问题

- `Location`、`Inbox`、`Doorbell`、`Projector` 在 OpenCode 2.x 会话引擎中各自承担什么职责？
- `CodeMode`、`Psychoscript`、`Rune`、`Tear` 分别指代什么技术组件？
- `Space`、`Artifact`、`Machine` 这三个 2.x 新领域概念的边界是什么？
- 原先基于 `lildax` 的 CLI 框架在当前快照中演进成了什么？

## 核心术语与代号表

| 术语 / 代号 | 定义与职责 | 权威位置 / 证据 |
|---|---|---|
| **Location** | 绑定的工作目录上下文 `{ directory, workspaceID? }`，是 `makeLocationNode` DI 作用域与 `Bus` 事件路由过滤的基本单位。公开 wire 形态 `Location.PublicRef` 省略内部 `workspaceID`。 | `packages/core/src/location.ts` [E: packages/core/src/location.ts:17]、`packages/schema/src/location.ts` [E: packages/schema/src/location.ts:15] |
| **Inbox** (`SessionInbox`) | 尚未晋升为消息历史的会话入站队列（`session_inbox` SQL 表），支持 `user`、`synthetic`、`compaction`、`move` 4 种条目类型与 `steer`（中途插队）/ `queue`（完成后逐条）两种投递语义。 | `packages/core/src/session/inbox.ts` [E: packages/core/src/session/inbox.ts:150]、`packages/schema/src/session-inbox.ts` [E: packages/schema/src/session-inbox.ts:11] |
| **Doorbell** (`SessionDoorbell`) | 持久化在 `session` 表 `(time_suspended, doorbell)` 双列上的“排空触发器”：`(NULL, false)` 空闲、`(NULL, true)` 响铃待认领、`(set, false)` 排空中、`(set, true)` 排空中且合并了一次额外唤醒。所有写入锁定 `time_updated` 不扰动会话列表排序；staged `revert` 会静默响铃。 | `packages/core/src/session/doorbell.ts` [E: packages/core/src/session/doorbell.ts:44] |
| **Projector** (`SessionProjector`) | 与 `Bus` 持久事件同事务执行的物化投影器：把 `session.*` 持久事件归约为 `session`、`session_message`、`session_part` 等可查询 SQL 表与 `Session.Info` 状态，配合 Immer `produce` 增量更新。 | `packages/core/src/session/projector.ts` [E: packages/core/src/session/projector.ts:1] |
| **CodeMode** | 受限沙箱内的代码执行模式（`execute` 工具），把已注册工具以 Schema 驱动的函数/命名空间形式暴露给脚本；支持 `Tool.idempotent()` 与 `Tool.durable({ start, wait, cancel })` 在 suspend/resume 时断点续跑（快照格式常量 `RUN_STATE_FORMAT = "run-state/1"`）。 | `packages/codemode/`、`packages/core/src/codemode/tool.ts` [E: packages/core/src/codemode/tool.ts:388] |
| **Psychoscript** | OpenCode 2.x 用于受限脚本与热重载 UI 插件的轻量 JS 运行时与环境类型契约：既在服务端 CodeMode（`packages/core/src/codemode/bun.ts`）中出现，也用于 `packages/desktop` 的 Tier 1 热重载插件（`--plugin-hot`）及 `packages/cli-rs/crates/plugin`（内置 `script/psychoscript.d.ts`）。 | `packages/cli-rs/crates/plugin/src/lib.rs` [E: packages/cli-rs/crates/plugin/src/lib.rs:44]、`packages/core/src/codemode/bun.ts` [E: packages/core/src/codemode/bun.ts:138] |
| **Rune** / **OpenCode (Rune)** | 新一代原生桌面端引擎与产品代号：替代原 Electron + Web 前端方案，使用 Rust + GPU（Metal / DX12 / Vulkan / WebGPU）重写的独立 Cargo workspace（`packages/desktop`，共 76 个成员，包含 Windfoil GPU 矢量文字、Ghostty-VT 终端、按需下载的 CEF 浏览器 sidecar 与 `apps/web` wasm32 目标）。 | `AGENTS.md` [E: AGENTS.md:17]、`packages/desktop/README.md` |
| **Space** | 面向客户端的通用 KV 命名空间同步原语（实验性）：`Name` 1–128 字符，每条写操作最多 `1024` 项变更、总值上限 `1 MiB` UTF-8，按 `Space.Revision` 与 `Epoch` 增量同步（Snapshot/Delta），并通过 `EventFeed` 扩展流下发 `experimental.space.{resync,updated,deleted}`（不经 `Bus`）。 | `packages/schema/src/space.ts` [E: packages/schema/src/space.ts:23] |
| **Artifact** | 由 `art_` 前缀标识的可发布部署产物（静态站、SPA、服务端代码、SQLite/KV/Blob 绑定、Cron），支持 `local` / `private` / `public` 三种可见性，由 `packages/plugins/{cloudflare,s3,vercel}-artifacts` 官方插件实现多云发布。 | `packages/schema/src/artifact.ts` [E: packages/schema/src/artifact.ts:9] |
| **Machine** | 远程计算节点抽象（实验性，受 machines flag 门控）：路径格式 `<machine>:/work`（禁止 `local`），通过 WebSocket 或 Iroh（直连/中继）连接远端 worker，支持一次性 join invite 与 `drain` / `force` 在线升级。 | `packages/schema/src/machine.ts` [E: packages/schema/src/machine.ts:16] |
| **Tear** (`@anomaly/tear` / `tear-pbt`) | 仓库选用的属性/状态机模型测试框架：TS 侧 `@anomaly/tear`（`0.3.1`）及 `@anomaly/tear-browser`（`0.3.1`）用于有状态并发、重启与生命周期模型（`packages/core/models/*.tear.ts` 与 `prompt-cache.tear.ts`）；Rust 侧 `packages/ai-rs` 通过 `tear-pbt` git 依赖保持同类模型测试。 | `package.json` [E: package.json:25]、`packages/core/package.json`、`packages/ai-rs/Cargo.toml` [E: packages/ai-rs/Cargo.toml:34] |
| **`effect/cli` 框架（替代 `lildax`）** | 原先文档中常称 `lildax` 的 CLI 框架在当前快照中已完全不存在（源码 0 命中），由 `effect/cli`（`effect` `4.1.0`）直接承载：`packages/cli/src/framework/{spec,runtime,flag}.ts` 提供 `Spec.make()`、`handler()` / `handlers()`、`run()` 薄封装，`packages/cli/src/commands/commands.ts` 声明完整命令树。 | `packages/cli/src/framework/spec.ts` [E: packages/cli/src/framework/spec.ts:27]、`packages/cli/src/framework/runtime.ts` [E: packages/cli/src/framework/runtime.ts:84]、`packages/cli/src/commands/commands.ts` [E: packages/cli/src/commands/commands.ts:1] |

## 架构代际说明

- 当前快照 `b1bb6ba41f`（发布版本 `2.6.7`）已完成 V1 → V2 运行时收敛：`packages/core` 为唯一活跑运行时，`packages/ai` 为多模态统一模型层（与 Rust `packages/ai-rs` 共享录制 cassette 保持行为一致），`packages/cli-rs` 为并行 Rust CLI/TUI 实现。
- `packages/schema` 中保留了少数 `v1/` 兼容类型（`v1/session.ts`、`v1/permission.ts`、`v1/filesystem.ts`、`v1/legacy-event.ts`）供迁移与旧客户端解析使用。

## Sources

- `AGENTS.md`
- `package.json`
- `packages/core/package.json`
- `packages/core/src/location.ts`
- `packages/core/src/session/inbox.ts`
- `packages/core/src/session/doorbell.ts`
- `packages/core/src/session/projector.ts`
- `packages/core/src/codemode/tool.ts`
- `packages/core/src/codemode/bun.ts`
- `packages/cli/src/framework/spec.ts`
- `packages/cli/src/framework/runtime.ts`
- `packages/cli/src/commands/commands.ts`
- `packages/cli-rs/crates/plugin/src/lib.rs`
- `packages/desktop/README.md`
- `packages/ai-rs/Cargo.toml`
- `packages/schema/src/location.ts`
- `packages/schema/src/session-inbox.ts`
- `packages/schema/src/space.ts`
- `packages/schema/src/artifact.ts`
- `packages/schema/src/machine.ts`

## 相关

- [spine.overview](../spine/overview.md) — 全局架构总览
- [spine.v2-overview](../spine/v2-overview.md) — 2.x 运行时概览
- [spine.v2-admission](../spine/v2-admission.md) — Inbox 与 Doorbell 入站流程
- [spine.v2-event-sourcing](../spine/v2-event-sourcing.md) — 事件溯源与 Projector 机制
- [subsys.tools.codemode](../subsystems/tools/codemode.md) — CodeMode 沙箱与执行器
- [clients.desktop](../subsystems/clients/desktop.md) — OpenCode (Rune) 桌面端
- [cli.lildax-framework](../surface/cli/lildax-framework.md) — CLI 框架节点（历史 slug 保留，现为 `effect/cli`）
- [ref.package-index](package-index.md) — 36 个 Bun workspace 包与 Cargo 根索引
