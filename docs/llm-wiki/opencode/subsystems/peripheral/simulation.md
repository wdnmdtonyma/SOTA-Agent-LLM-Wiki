---
id: peripheral.simulation
title: OpenCode Drive 仿真测试框架（`packages/simulation`）
kind: subsystem
tier: T2
v: na
source:
  - packages/simulation/package.json
  - packages/simulation/src/protocol/index.ts
  - packages/simulation/src/backend/index.ts
  - packages/simulation/src/frontend/simulation.ts
symbols:
  - "@opencode/simulation"
  - SimulationProtocol
  - simulationReplacements
  - Drive
related:
  - clients.rune-crates
  - infra.build-monorepo
  - peripheral.http-recorder
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/simulation/`（`@opencode/simulation` `2.6.7`）是 OpenCode Drive 端到端仿真框架，通过替换服务端出站 HTTP 层与驱动前段 UI WebSocket 端点，让 OpenCode 后端、TUI（OpenTUI）及 Rune 客户端（配合 `crates/rune-drive`）可在完全隔离的确定性环境中被外部 driver 操控和录制。

## 能回答的问题

- `@opencode/simulation` 提供哪四个导出子路径，如何衔接 backend、frontend 与协议层？
- `simulationReplacements` 如何拦截服务端所有出站 HTTP 并注入模拟 OpenAI provider？
- `Drive.create` 如何在 `visible` 与 `headless` 渲染模式间切换并暴露 WebSocket 控制端点？
- Rune 桌面端如何接入同一套 `OPENCODE_DRIVE` 仿真协议？

## 包结构与导出

`@opencode/simulation` 是公开 workspace 包，导出 4 个入口 [E: packages/simulation/package.json:2] [E: packages/simulation/package.json:18] [E: packages/simulation/package.json:22]：

| 导出路径 | 源码文件 | 作用 |
| --- | --- | --- |
| `./backend`（及 `./backend/*`） | `src/backend/{index,network,openai,simulated-provider}.ts` | 服务端 `LayerNode.Replacements` 替换出站 `HttpClient`，屏蔽未登记外网请求 [E: packages/simulation/src/backend/index.ts:24] |
| `./frontend`（及 `./frontend/*`） | `src/frontend/{simulation,actions,renderer,semantics,server}.ts` | OpenTUI Drive 渲染器（可见/headless）与控制 WebSocket 服务器 [E: packages/simulation/src/frontend/simulation.ts:10] |
| `./protocol` | `src/protocol/index.ts` | 转导出 `@opencode/protocol/simulation` 的 `Backend`、`Frontend`、`Handshake`、`JsonRpc`、`UiRpcs`、`Terminal`、`Image` [E: packages/simulation/src/protocol/index.ts:1] [E: packages/simulation/src/protocol/index.ts:10] |
| `./recording` | `src/recording.ts` | 录制相关辅助逻辑 |

依赖包括 `@opencode/core`、`@opencode/ai`、`@opencode/plugin`、`@opencode/protocol`、`@opencode/util`、`@opentui/core`、`effect` 与 `ws` [E: packages/simulation/package.json:33] [E: packages/simulation/package.json:38]。

## 后端隔离（`simulationReplacements`）

- 服务端仅在启用仿真模式时通过动态 import 合并 `simulationReplacements`，常规启动零开销 [E: packages/simulation/src/backend/index.ts:24]。
- 预置空响应路由拦截 `https://models.opencode.ai/experimental/v2.0/api.json`，防止 `ModelsDev` 因目录拉取失败而 `die`；其余未登记目标一律拒绝 [E: packages/simulation/src/backend/index.ts:30] [E: packages/simulation/src/backend/index.ts:32]。
- 若设置了 `OPENCODE_DRIVE`，会解析 `DriveManifest` 并将 `SimulationOpenAI.route(provider)` 接至 `manifest.endpoints.backend`，由外部 driver 应答模型请求 [E: packages/simulation/src/backend/index.ts:31] [E: packages/simulation/src/backend/index.ts:34] [E: packages/simulation/src/backend/index.ts:44]。

## 前端驱动（`Drive.create` 与 `rune-drive`）

- **OpenTUI 侧**：`Drive.create` 读取 `OPENCODE_DRIVE_RENDERER`（默认 `visible`；设为 `headless` 时启用 `SimulationRenderer`），按 `manifest.viewport` 调整尺寸，并启动 `SimulationServer` 将 `ui.*` WebSocket URL 输出到 stderr [E: packages/simulation/src/frontend/simulation.ts:11] [E: packages/simulation/src/frontend/simulation.ts:15] [E: packages/simulation/src/frontend/simulation.ts:26] [E: packages/simulation/src/frontend/simulation.ts:31]。
- **Rune 桌面侧**：`packages/desktop/crates/rune-drive` 为任意 `rune::Runtime` 实现同一套 `OPENCODE_DRIVE` 前端协议（headless wall-clock、元素树 `ui.state`/`ui.snapshot`、离屏像素 `ui.captureImage` 以及 MP4 录制 `ui.recording.finish`） [E: packages/desktop/ARCHITECTURE.md:90]。

## Gotcha

- 在 `turbo.json` 中，`@opencode/simulation#typecheck:tsc` 显式依赖 `@opencode/core#typecheck:tsc` [E: turbo.json:33]。
- `script/pack.ts` 已把 `simulation` 列入 15 个发布打包的 npm 包之一 [E: script/pack.ts:37]。

## Sources

- `packages/simulation/package.json`
- `packages/simulation/src/protocol/index.ts`
- `packages/simulation/src/backend/index.ts`
- `packages/simulation/src/frontend/simulation.ts`
- `packages/desktop/ARCHITECTURE.md`
- `turbo.json`
- `script/pack.ts`

## 相关

- [Rune Tier-3 共享 Crates](../clients/rune-crates.md)
- [构建与 Monorepo](../infra/build-monorepo.md)
- [HTTP / WebSocket 录制回放](http-recorder.md)
