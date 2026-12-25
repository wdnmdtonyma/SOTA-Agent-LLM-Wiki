---
id: clients.rune-features-plugins
title: Rune Tier-2 Feature Crates 与 Tier-1 Psychoscript 插件
kind: subsystem
tier: T2
v: na
source:
  - packages/desktop/ARCHITECTURE.md
  - packages/desktop/Cargo.toml
  - packages/desktop/scripts/guardrails/arch-check.mjs
  - packages/desktop/scripts/guardrails/plugin-props.mjs
  - packages/desktop/crates/opencode-plugin-spec/contract.json
  - packages/desktop/crates/opencode-plugin-spec/src/main.rs
  - packages/desktop/crates/opencode-plugin-spec/src/version.rs
  - packages/desktop/crates/opencode-plugin-spec/src/generated/registry.rs
  - packages/desktop/plugins/usage/plugin.toml
  - packages/desktop/plugins/browser/plugin.toml
  - packages/desktop/features/office/src/lib.rs
symbols:
  - ContractVersion
  - Compat
  - CONTRACT
  - CONTRACT_MAJOR
  - CONTRACT_MINOR
  - opencode-feature-*
  - opencode-plugin-spec
  - FEATURE_UNSAFE_ALLOWLIST
related:
  - clients.desktop
  - clients.rune-crates
  - clients.rune-engines
  - plugin-api.v2-hooks
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode (Rune) 将业务功能拆为两层：Tier-2 是 **39 个** 零交叉依赖的 `opencode-feature-*` Rust crate（`features/*`），Tier-1 是 **18 个** 可原地热重载的 CommonJS Psychoscript JS 插件（`plugins/*`），两者以 `opencode-plugin-spec` 的 `contract.json`（当前版本 `1.23`）作为引擎无关契约。

## 能回答的问题

- `packages/desktop/features/` 一共有多少个 `opencode-feature-*` crate，各自覆盖什么功能？
- 哪些 feature crate 被允许使用 `unsafe` 代码，其余如何保证安全？
- `packages/desktop/plugins/` 有多少个内置插件，为什么强制 CommonJS 且禁止 ESM `import`/`export`？
- `opencode-plugin-spec` 如何从 `contract.json` 生成 TypeScript `.d.ts`、JSON Schema 和 Rust 解码器，且如何校验向后兼容性？
- `plugin-props` guardrail 如何防止插件传入宿主不支持的 `ui.<node>` 属性？

## Tier-2：39 个解耦 Feature Crates（`features/*`）

所有 feature crate 位于平行层，严禁相互依赖，命名必须匹配 `opencode-feature-<dir>`，且由 `apps/desktop/src/{dialogs,surfaces,session,shell,workspace}/` 下的薄宿主适配器通过非泛型 `&dyn *Host` / `&mut dyn *Host` 注册进 `opencode-kernel` [E: packages/desktop/scripts/guardrails/arch-check.mjs:684] [E: packages/desktop/scripts/guardrails/arch-check.mjs:685]。

除 `FEATURE_UNSAFE_ALLOWLIST` 列出的 3 个 crate（`egg`、`office`、`open-in`）外，其余 36 个在 `src/lib.rs` 中强制 `#![forbid(unsafe_code)]`（`updater` 已委派给 `rune-update` 并声明 `forbid(unsafe_code)`） [E: packages/desktop/scripts/guardrails/arch-check.mjs:41]。每个手写 `.rs` 文件还受 800 行硬上限约束 [E: packages/desktop/scripts/guardrails/arch-check.mjs:29]。

| # | 目录（`features/<id>`） | Crate 作用 | `unsafe` |
| --- | --- | --- | --- |
| 1 | `annotations` | 时间线/终端引用工具条、composer 评论卡、行级代码/diff 评论 | forbid |
| 2 | `automations` | Automations 界面、多服务器轮询与变更源、编辑/删除弹窗与调度格式化 | forbid |
| 3 | `browser` | 内嵌 Chromium 浏览器窗格状态、链接路由、持久化、预览、扩展与 `experimental.browser` RPC | forbid |
| 4 | `cold-pack` | 冷却期冷分块 transcript 增量打包与近顶部自动解包状态机 | forbid |
| 5 | `composer-input` | composer 附件、远端上传、拖放遮罩、建议菜单、历史弹窗与斜杠命令 | forbid |
| 6 | `connect` | Provider 与集成连接弹窗、目录同步、选择器缓存与 ChatGPT plan 引导 | forbid |
| 7 | `diag` | 隐私安全 `.runecap` v1 诊断采集、离线时间旅行查看器与动效日志 | forbid |
| 8 | `dictation` | Hex 语音听写状态机、在线状态监听与 composer 按钮 | forbid |
| 9 | `egg` | 新会话页字标彩蛋（3D 钉板、打砖块、合成音效） | allowlist |
| 10 | `export-logs` | 匿名化诊断归档导出、日志/trace 脱敏与 PKZIP 写入 | forbid |
| 11 | `files` | 工作区文件树、文件查看器、Markdown/HTML/表格/Mermaid/音视频预览 | forbid |
| 12 | `find` | 会话时间线查找（`Cmd/Ctrl+F`）状态机、增量索引与高亮 | forbid |
| 13 | `history` | 消息跳转弹窗、回滚（`/undo`、`/redo`）与 Fork 弹窗 | forbid |
| 14 | `inbox` | 提示词队列条、拖拽/编辑/重写状态机、持久化 outbox 与送达确认 | forbid |
| 15 | `mcp` | MCP server 开关状态机、MCPs 弹窗与浏览器 OAuth 登录 | forbid |
| 16 | `mcp-apps` | 实验性 MCP Apps（`io.modelcontextprotocol/ui`）沙箱回环宿主与 JSON-RPC 2.0 桥 | forbid |
| 17 | `mentions` | composer `@` 提及弹窗、搜索状态机、徽章、会话 chip 与编码 | forbid |
| 18 | `narrow` | 窄窗口（`< 768` px）布局模式、视图切换与抽屉/底部表单 | forbid |
| 19 | `notifications` | 系统通知、可交互权限/问题 toast 与激活辅助 | forbid |
| 20 | `office` | Word/Excel/PowerPoint 预览、懒下载 `opencode-office-engine` sidecar 与 WGPU 位图合成 [E: packages/desktop/features/office/src/lib.rs:22] | allowlist |
| 21 | `open-in` | 外部编辑器/终端检测与启动、偏好持久化与 URL 打开 | allowlist |
| 22 | `panels` | 会话侧栏、分屏与底栏面板、拖拽/缩放/关闭状态机与启动器 | forbid |
| 23 | `plugin-boot` | 分阶段插件启动、按需延迟采纳、`wasm32` 单飞 pacing 与插件根目录监听 | forbid |
| 24 | `plugin-dormancy` | 插件休眠生命周期、贡献记录匹配、活跃窗口回收扫描与按页唤醒 | forbid |
| 25 | `projects` | 项目追踪、跨服 Home、JSON 导入、侧栏分组与远端目录选择器 | forbid |
| 26 | `restore` | 窗口状态恢复、草稿、附件 blob、时间线位置与离线 transcript 副本 | forbid |
| 27 | `review` | Review 变更引擎、未跟踪文件夹加载、窄屏 Changes 视图与焦点锚定 | forbid |
| 28 | `session-menu` | 会话右键菜单、原地/弹窗重命名、可撤销删除、导出与已读/静音/隐藏 | forbid |
| 29 | `settings` | 双栏设置页壳、偏好持久化、搜索索引与内置设置页 | forbid |
| 30 | `subagents` | 运行中活动胶囊、后台 shell 状态机与输出追踪、子代理回复栏 | forbid |
| 31 | `switcher` | 命令/文件/会话/项目/工作树/分支全局切换面板与共享索引 | forbid |
| 32 | `tab-preview` | 会话标签悬停预览卡与原生 `PopupHost` 桥接（`wasm32` 为零尺寸桩） | forbid |
| 33 | `terminal-surface` | Ghostty-VT 终端窗格、标签持久化、shell 集成、查找、链接与粘贴防护 | forbid |
| 34 | `tick-cadence` | 每窗口轮询节奏状态机、跳过分类与前置缓存 | forbid |
| 35 | `timeline-extras` | Todo 胶囊/列表、权限/问题回复状态机、实时子代理步骤与自动接受 | forbid |
| 36 | `tips` | 按节奏一次性提示队列状态机与持久化 | forbid |
| 37 | `updater` | 发布 feed 校验与基于 `rune-update` 的三平台更新适配器 | forbid |
| 38 | `windows` | 窗口注册表、位置与 Wayland 缩放适配、重开归档与任务栏状态机 | forbid |
| 39 | `workspace-tools` | 新工作树分支选择、每目录 `rune` client MCP hub 与本地 SQLite 全文检索 | forbid |

`ARCHITECTURE.md` 中的表格清单与实际 `features/` 目录一一对应（39 个），全部纳入 `packages/desktop/Cargo.toml` [E: packages/desktop/Cargo.toml:9] [E: packages/desktop/Cargo.toml:47]。

## Tier-1：18 个 Built-in Psychoscript 插件（`plugins/*`）

`plugins/` 下包含 **18 个含 `plugin.toml` 的内置插件目录**，外加生成目录 `types/` 与根文件 `opencode.d.ts`（14,867 行）、`plugin.schema.json`（178 行）和 `tsconfig.json`。`apps/desktop/build.rs` 在开启 `embed-plugins` 时预编译为 `.psbc` 字节码；本地调试可热重载修改，无需重编 Rust [E: packages/desktop/apps/desktop/Cargo.toml:25]。

`arch-check` Rule 11d 强制所有含 `plugin.toml` 的插件 JS 文件使用 **CommonJS**（`require` / `module.exports`），检测到顶层 ESM `import`/`export` 直接报错 [E: packages/desktop/scripts/guardrails/arch-check.mjs:703] [E: packages/desktop/scripts/guardrails/arch-check.mjs:746]。

| # | 插件 ID | 目标 `contract` | 职责摘要 |
| --- | --- | --- | --- |
| 1 | `browser` | `1.13` | 侧栏浏览器标签、地址栏、设备工具栏、扩展、历史与 agent browser 工具 [E: packages/desktop/plugins/browser/plugin.toml:5] |
| 2 | `btw` | `1.0` | `/btw` 旁路单次提问独立标签页，不污染主会话 |
| 3 | `context` | `1.15` | 上下文窗口比例图、增长曲线与明细台账 |
| 4 | `debug` | `1.0` | 调试栏：最近轮次耗时/吞吐、动效工具、内存诊断与控制台 |
| 5 | `details` | `1.0` | 会话头部详情弹窗：MCP 开关、插件与自动化列表 |
| 6 | `file` | `1.14` | 工作区 Files 标签、目录树、文件打开与窄屏 File 视图 |
| 7 | `goal` | `1.6` | composer 上方的 `/goal` 目标状态条 |
| 8 | `media` | `1.23` | 打开会话媒体文件并按分组标题跳转到对应轮次 |
| 9 | `microsoft-office` | `1.0` | Word/Excel/PowerPoint 只读预览 UI |
| 10 | `pairing` | `1.0` | Settings › Pairing：QR 码配对、后台服务远端访问 |
| 11 | `review` | `1.1` | Review 变更树、单文件 diff 与窄屏 Changes 视图 |
| 12 | `rune-ui` | `1.0` | 将回复中的 ```` ```ui ```` 大纲渲染为原生框架/行/聊天/状态组件 |
| 13 | `sources` | `1.0` | 实验性 Sources 标签，展示轮次内网页搜索与打开的页面 |
| 14 | `ssh` | `1.1` | 通过 SSH 隧道连接远端 OpenCode 服务器 |
| 15 | `terminal` | `1.0` | 终端标签、Toggle/New terminal 与 `+` 菜单入口 |
| 16 | `updater` | `1.11` | 标题栏 Update 胶囊、Settings › Updates 与 What's new |
| 17 | `usage` | `1.5` | OpenCode Go 额度与 Console 预算查看弹窗 [E: packages/desktop/plugins/usage/plugin.toml:5] |
| 18 | `wsl` | `1.1` | WSL 发行版中的 OpenCode 服务器发现、启动与监控 |

## `opencode-plugin-spec` 契约与代码生成

`crates/opencode-plugin-spec/contract.json` 是单一事实来源（当前版本 **`1.23`**），包含 **56** 个 tokens、**88** 个 enums、**317** 个 types、**20** 个 contributions、**44** 个 services、**2** 个 events 与 **63** 个 `ui.*` nodes [E: packages/desktop/crates/opencode-plugin-spec/contract.json:3] [E: packages/desktop/crates/opencode-plugin-spec/src/generated/registry.rs:7]。

- **产物生成与漂移检查**：运行 `cargo run -p opencode-plugin-spec -- --write` 生成 `plugins/opencode.d.ts`、`plugins/types/*.d.ts`、`plugins/tsconfig.json`、`plugins/plugin.schema.json`、API 文档及 `crates/opencode-plugin-runtime/src/generated` 等；`tables-check` 以 `--check` 检测漂移与陈旧文件 [E: packages/desktop/crates/opencode-plugin-spec/src/main.rs:14] [E: packages/desktop/crates/opencode-plugin-spec/src/main.rs:43]。
- **版本兼容语义**：`ContractVersion` 按 `MAJOR.MINOR` 比较，Minor 版本在 `1.x` 内仅允许增补；同 Major 但更高 Minor 返回 `Compat::NewerMinor`（照常加载并打一次 warning），不同 Major 返回 `Compat::Unsupported` 拒绝加载 [E: packages/desktop/crates/opencode-plugin-spec/src/version.rs:14] [E: packages/desktop/crates/opencode-plugin-spec/src/version.rs:19]。
- **契约收敛原则**：`contract.json` 禁止为薄壳 Rust 引擎继续新增专属 `ui.*` 节点或 1 对 1 包装服务；新引擎级 UI 应直接落在 Tier-2 `features/<id>/`。
- **Props 静态校验**：`scripts/guardrails/plugin-props.mjs` 会剥离 JS 注释与字符串，校验每个 `ui.<node>(...)` 调用的对象字面量键是否属于 `contract.json` 该节点 props（含 `extends` 继承链） [E: packages/desktop/scripts/guardrails/plugin-props.mjs:16] [E: packages/desktop/scripts/guardrails/plugin-props.mjs:24]。

## Gotcha

- `plugins/types/` 不含 `plugin.toml`，它是代码生成产物目录，不应计入 18 个内置插件。
- 休眠插件 VM 不会在渲染常驻 chrome、打开命令面板或输入 `/` 时被唤醒；仅按需与事件触发启动，避免推高驻留内存。
- `features/office` 虽然在 `FEATURE_UNSAFE_ALLOWLIST` 中，但 `packages/desktop/apps/desktop/Cargo.toml` 仍将其设为可选 feature `office`，关闭时 Office 文件退化为二进制显示 [E: packages/desktop/apps/desktop/Cargo.toml:28]。

## Sources

- `packages/desktop/ARCHITECTURE.md`
- `packages/desktop/Cargo.toml`
- `packages/desktop/apps/desktop/Cargo.toml`
- `packages/desktop/scripts/guardrails/arch-check.mjs`
- `packages/desktop/scripts/guardrails/plugin-props.mjs`
- `packages/desktop/crates/opencode-plugin-spec/contract.json`
- `packages/desktop/crates/opencode-plugin-spec/src/main.rs`
- `packages/desktop/crates/opencode-plugin-spec/src/version.rs`
- `packages/desktop/crates/opencode-plugin-spec/src/generated/registry.rs`
- `packages/desktop/features/office/src/lib.rs`
- `packages/desktop/plugins/browser/plugin.toml`
- `packages/desktop/plugins/usage/plugin.toml`

## 相关

- [OpenCode (Rune) 桌面与 WebGPU 客户端](desktop.md)
- [Rune Tier-3 共享 Crates](rune-crates.md)
- [Rune Sidecar 引擎](rune-engines.md)
- [Plugin API V2 Hooks](../../surface/plugin-api/v2-hooks.md)
