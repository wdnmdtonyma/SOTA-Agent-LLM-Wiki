---
id: ref.package-index
title: Monorepo Package Index
kind: catalog
tier: T3
v: na
source:
  - package.json
  - packages/ai-rs/Cargo.toml
  - packages/cli-rs/Cargo.toml
  - packages/cli-rs/crates/cli/Cargo.toml
  - packages/desktop/Cargo.toml
  - packages/process-daemon/Cargo.toml
  - sdks/vscode/package.json
symbols:
  - opencode-ai
  - opencode-cli
  - opencode-desktop
  - opencode-pty
related:
  - infra.build-monorepo
  - spine.overview
  - clients.desktop
  - tui.cli-rs
  - model-layer.ai-rs
  - peripheral.process-daemon
  - peripheral.data-platform
  - peripheral.service-site
  - peripheral.services-dist-legacy
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 根 `package.json`（版本 `2.6.7`）通过 4 条 workspace glob（`packages/*`、`packages/plugins/*`、`services/*`、`packages/data/*`）展开共 **36** 个 Bun workspace package；另有 **4** 个 Rust Cargo 根（其中 `packages/cli-rs` 同时身处 Bun workspace 与 Cargo workspace）、**2** 个非 workspace 辅助目录（`packages/identity`、`packages/effect-drizzle-sqlite`）以及 `sdks/vscode` 独立扩展包。

## 能回答的问题

- `opencode/` 根 `package.json` 的 36 个 Bun workspace package 各自的名称、版本、可见性与定位是什么？
- 哪些目录是 Rust Cargo workspace 或独立 crate，各自包含多少成员？
- 为什么 `packages/cli-rs` 同时出现在 Bun workspace 与 Cargo 列表中？
- `packages/identity`、`packages/effect-drizzle-sqlite` 与 `sdks/vscode` 属于什么性质？

## Bun Workspace Packages（共 36 个）

`workspaces.packages` 定义于根 `package.json` [E: package.json:36]；工具链版本：`bun@1.4.4` [E: package.json:8]、`effect` `4.1.0` [E: package.json:78]、`typescript` `npm:@typescript/typescript6@6.0.2` [E: package.json:89]、`@typescript/native` `npm:typescript@7.1.0-beta` [E: package.json:90]。

### `packages/*`（24 个）

| # | 路径 | 包名 | 版本 | 可见性 | 定位说明 |
|---|---|---|---|---|---|
| 1 | `packages/ai` | `@opencode/ai` | `2.6.7` | public | 多模态统一 LLM/媒体协议层 |
| 2 | `packages/cli` | `@opencode/cli` | `2.6.7` | public | 基于 `effect/cli` 的主 CLI 入口与打包产物 |
| 3 | `packages/cli-rs` | `@opencode/cli-rs` | — | private | Rust CLI/TUI workspace 的 Bun 脚本与 parity 宿主（同时为 Cargo 根） |
| 4 | `packages/client` | `@opencode/client` | `2.6.7` | public | 生成的 HTTP/SSE 客户端（Effect 与 Promise 形态） |
| 5 | `packages/codemode` | `@opencode/codemode` | `2.6.7` | public | Effect-native 受限代码执行与 OpenAPI 工具运行时 |
| 6 | `packages/core` | `@opencode/core` | `2.6.7` | public | 唯一活跑的 OpenCode 2.x 服务端核心运行时 |
| 7 | `packages/http-recorder` | `@opencode/http-recorder` | `2.6.7` | public | 确定性 cassette HTTP/WebSocket 录制与回放器 |
| 8 | `packages/httpapi-codegen` | `@opencode/httpapi-codegen` | `2.6.7` | private | 从 Effect HttpApi 生成客户端与类型的代码生成器 |
| 9 | `packages/latex` | `@opencode/latex` | `2.6.7` | private | 块级与行内 LaTeX 数学公式渲染及内置 TUI 插件 |
| 10 | `packages/locale` | `@opencode/locale` | `2.6.7` | private | 国际化文案包 |
| 11 | `packages/merman` | `@opencode/merman` | `2.6.7` | private | Mermaid 流程图渲染引擎及内置 TUI 插件 |
| 12 | `packages/nav-menus` | `@opencode/nav-menus` | `2.6.7` | private | 导航菜单共享包 |
| 13 | `packages/plugin` | `@opencode/plugin` | `2.6.7` | public | 服务端与 TUI 插件 SDK 契约（含 `@opencode/plugin/tui`） |
| 14 | `packages/plugin-browser` | `@opencode/plugin-browser` | `2.6.7` | public | 桌面端浏览器工具插件 |
| 15 | `packages/protocol` | `@opencode/protocol` | `2.6.7` | public | Effect `HttpApi` 路由组与 SSE `OpenCodeEvent` 协议定义 |
| 16 | `packages/schema` | `@opencode/schema` | `2.6.7` | public | 跨包共享领域模型与事件 Schema（含少量 `v1/` 兼容类型） |
| 17 | `packages/script` | `@opencode/script` | — | public | 仓库构建与发布辅助脚本包 |
| 18 | `packages/sdk` | `@opencode/sdk` | `2.6.7` | public | 对外 SDK 封装 |
| 19 | `packages/server` | `@opencode/server` | `2.6.7` | public | HTTP/SSE 服务器与 `EventFeed` 宿主 |
| 20 | `packages/simulation` | `@opencode/simulation` | `2.6.7` | public | 会话/运行时仿真测试包 |
| 21 | `packages/theme` | `@opencode/theme` | `2.6.7` | public | V2 主题 Schema、解析器与 V1 迁移器 |
| 22 | `packages/tui` | `@opencode/tui` | `2.6.7` | private | OpenTUI/Solid 交互式终端界面与 `mini` 界面 |
| 23 | `packages/ui` | `@opencode/ui` | `2.6.7` | public | Web UI 共享组件库 |
| 24 | `packages/util` | `@opencode/util` | `2.6.7` | public | 跨包 Effect/FS/Process/NPM 通用工具 |

### `packages/plugins/*`（4 个官方插件包）

| # | 路径 | 包名 | 版本 | 可见性 | 定位说明 |
|---|---|---|---|---|---|
| 25 | `packages/plugins/cloudflare-artifacts` | `@opencode/plugin-cloudflare-artifacts` | `2.6.7` | public | 发布 Artifact 至 Cloudflare Workers（D1/KV/R2/Cron Triggers） |
| 26 | `packages/plugins/figma` | `@opencode/plugin-figma` | `2.6.7` | public | Figma MCP 集成与官方 Figma skills |
| 27 | `packages/plugins/s3-artifacts` | `@opencode/plugin-s3-artifacts` | `2.6.7` | public | 发布 Artifact 至 S3 兼容对象存储 |
| 28 | `packages/plugins/vercel-artifacts` | `@opencode/plugin-vercel-artifacts` | `2.6.7` | public | 发布 Artifact 至 Vercel |

### `services/*`（5 个部署服务）

| # | 路径 | 包名 | 版本 | 可见性 | 定位说明 |
|---|---|---|---|---|---|
| 29 | `services/data` | `@opencode/data` | — | private | 数据平台部署服务 |
| 30 | `services/files` | `@opencode/files` | — | private | 静态文件/资产服务 |
| 31 | `services/legacy` | `@opencode/legacy` | — | private | 遗留兼容路由/服务 |
| 32 | `services/site` | `@opencode/site` | — | private | 官网与文档站服务 |
| 33 | `services/update` | `@opencode/update` | `2.6.7` | private | 自动更新元数据服务 |

### `packages/data/*`（3 个数据平台子包）

| # | 路径 | 包名 | 版本 | 可见性 | 定位说明 |
|---|---|---|---|---|---|
| 34 | `packages/data/app` | `@opencode/data-app` | `2.6.7` | private | 数据平台前端应用 |
| 35 | `packages/data/core` | `@opencode/data-core` | `2.6.7` | private | 数据平台核心逻辑 |
| 36 | `packages/data/server` | `@opencode/data-server` | `2.6.7` | private | 数据平台服务端 |

## Rust Cargo 根（4 个）

| 路径 | 类型 / 版本 | 成员统计 | 关键说明 |
|---|---|---|---|
| `packages/ai-rs` | Cargo workspace（`0.1.1`，edition `2024`） | **3** crates：`opencode-ai`、`opencode-ai-bench`、`opencode-ai-replay`（排除 `fuzz`） | 与 `@opencode/ai` 共享 cassette 校验行为一致 [E: packages/ai-rs/Cargo.toml:2] |
| `packages/cli-rs` | Cargo workspace（`0.1.0`，edition `2024`）+ Bun workspace 包 | **17** crates：`acp`、`api`、`api-types`、`cli`、`drive`、`latex`、`local`、`mermaid`、`mini`、`parity`、`plugin`、`plugin-abi`、`service`、`store`、`tui`、`ui`、`util` | Rust 版 CLI/TUI（crate `opencode-cli`，主 bin `opencode-native`，另有未发布的 `opencode-prompt-demo`）[E: packages/cli-rs/Cargo.toml:2] [E: packages/cli-rs/crates/cli/Cargo.toml:9] |
| `packages/desktop` | 独立 Cargo workspace（edition `2024`） | **76** members：`apps/` 5、`features/` 39、`crates/` 32（另排除 `apps/browser-engine`、`apps/office-engine`、`crates/office-preview`、`tools/terminal-wasm` 共 4 项） | OpenCode (Rune) 原生桌面与 wasm32/WebGPU 应用 [E: packages/desktop/Cargo.toml:3] [E: packages/desktop/Cargo.toml:81] |
| `packages/process-daemon` | 单 crate（`opencode-pty` `0.6.1`，edition `2024`） | 1 crate（链接 `ghostty-vt`） | 跨平台持久化 PTY 守护进程 [E: packages/process-daemon/Cargo.toml:2] |

## 其他非 Workspace 根与资源目录

| 路径 | 形态 | 说明 |
|---|---|---|
| `sdks/vscode` | 独立 npm 包（`opencode` `2.6.7`） | VS Code 扩展，提供 `opencode.openTerminal`、`opencode.openNewTerminal`、`opencode.addFilepathToTerminal` [E: sdks/vscode/package.json:2] |
| `packages/identity` | 纯静态资产目录（无 `package.json`） | 品牌徽标 PNG/SVG（`mark-96x96.png`、`mark-192x192.png`、`mark-512x512.png`、`mark-512x512-light.png`、`mark.svg`、`mark-light.svg`） |
| `packages/effect-drizzle-sqlite` | 非 workspace 遗留示例目录（无 `package.json`） | 当前仅含 `examples/migrations/20240101000000_create_users/migration.sql` |

## Sources

- `package.json`
- `packages/ai-rs/Cargo.toml`
- `packages/cli-rs/Cargo.toml`
- `packages/cli-rs/crates/cli/Cargo.toml`
- `packages/cli-rs/package.json`
- `packages/desktop/Cargo.toml`
- `packages/process-daemon/Cargo.toml`
- `sdks/vscode/package.json`

## 相关

- [infra.build-monorepo](../subsystems/infra/build-monorepo.md) — Monorepo 构建脚本与工具链
- [spine.overview](../spine/overview.md) — 系统全局拓扑
- [clients.desktop](../subsystems/clients/desktop.md) — OpenCode (Rune) 桌面端
- [tui.cli-rs](../subsystems/tui/cli-rs.md) — Rust CLI/TUI 实现
- [model-layer.ai-rs](../subsystems/model-layer/ai-rs.md) — Rust LLM 层
- [peripheral.process-daemon](../subsystems/peripheral/process-daemon.md) — 持久化 PTY 守护进程
- [peripheral.data-platform](../subsystems/peripheral/data-platform.md) — `packages/data/*` 与 `services/data`
- [peripheral.service-site](../subsystems/peripheral/service-site.md) — `services/site`
- [peripheral.services-dist-legacy](../subsystems/peripheral/services-dist-legacy.md) — `services/{files,legacy,update}`
