---
id: clients.rune-crates
title: Rune Tier-3 共享 Crates
kind: subsystem
tier: T2
v: na
source:
  - packages/desktop/ARCHITECTURE.md
  - packages/desktop/Cargo.toml
  - packages/desktop/crates/opencode-kernel/src/lib.rs
  - packages/desktop/crates/opencode-runtime/src/lib.rs
  - packages/desktop/crates/opencode-ui/src/lib.rs
  - packages/desktop/crates/opencode-ui/src/dialog.rs
  - packages/desktop/crates/session-view/src/lib.rs
  - packages/desktop/crates/opencode-kit/src/lib.rs
  - packages/desktop/crates/opencode-servers/src/lib.rs
  - packages/desktop/crates/opencode-storage/src/lib.rs
  - packages/desktop/crates/opencode-i18n/src/lib.rs
  - packages/desktop/crates/net-trust/src/lib.rs
  - packages/desktop/crates/rune-parts/src/lib.rs
  - packages/desktop/crates/opencode-plugin-runtime/src/lib.rs
  - packages/desktop/crates/opencode-plugin-spec/src/lib.rs
symbols:
  - Kernel
  - KernelBuilder
  - StateSlots
  - Slot
  - OverlayDispatcher
  - LifecycleScheduler
  - CommandRegistry
  - DialogSize
  - opencode-kernel
  - opencode-runtime
  - opencode-ui
  - session-view
  - opencode-code-view
  - opencode-pickers
  - opencode-kit
  - opencode-servers
  - opencode-storage
  - opencode-search
  - opencode-i18n
  - net-trust
  - rune-parts
  - terminal
  - rune-drive
related:
  - clients.desktop
  - clients.rune-features-plugins
  - clients.rune-engines
  - peripheral.simulation
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/desktop/crates/` 是 OpenCode (Rune) 的 Tier-3 共享库层，共包含 **33 个 crate 目录**（32 个纳入 Cargo workspace，`office-preview` 作为独立 sidecar 依赖被排除），覆盖 shell kernel、无头状态机、设计系统、时间线、协议客户端、存储、国际化、TLS 根证书与可嵌入视图。

## 能回答的问题

- `packages/desktop/crates/` 下 33 个 crate 各自承担什么职责、哪些强制 `#![forbid(unsafe_code)]`？
- `opencode-kernel` 用哪 4 套注册表取代在 `struct App` 上加字段？
- `opencode-ui` 与 `session-view`、`opencode-code-view`、`opencode-pickers` 的依赖方向如何隔离？
- `net-trust` 如何保证原生 HTTPS 与 `wss://` 共享统一的 OS 根证书配置？
- `opencode-storage` 的内存读与分级写回策略如何工作？

## 职责边界与完整清单

Tier-3 crates 供 `apps/desktop`、`apps/web`、`features/*` 以及外部 Rune 应用通过 git 依赖直接嵌入。依赖严格向下流动，核心 crate 强制 `#![forbid(unsafe_code)]` [E: packages/desktop/scripts/guardrails/arch-check.mjs:31]；`opencode-search` 还被禁止间接依赖任何 `rune*` crate [E: packages/desktop/scripts/guardrails/arch-check.mjs:397]。

### 内核、无头状态机与服务层

| Crate | `unsafe` | 职责 |
| --- | --- | --- |
| `opencode-kernel` | forbid | 轻量 shell kernel：`StateSlots`/`Slot`、`OverlayStack`/`OverlayDispatcher`、`LifecycleScheduler`、`CommandRegistry` 与 `Feature<S>` [E: packages/desktop/crates/opencode-kernel/src/lib.rs:10] [E: packages/desktop/crates/opencode-kernel/src/lib.rs:58] |
| `opencode-runtime` | forbid | 无头领域原语与显式状态机（`catalog`、`composer_mode`、`detail`、`draft`、`idle`、`machines`、`pairing`、`pins`、`recent_page`、`saved_list`、`sections`、`server_machine`、`session_cost`、`transcript_edits`、`window`），零 UI/存储依赖 [E: packages/desktop/crates/opencode-runtime/src/lib.rs:7] [E: packages/desktop/crates/opencode-runtime/src/lib.rs:9] |
| `opencode-servers` | forbid | 多服务器桌面壳状态机、注册表、tab schema 与旧持久化迁移（`controllers`、`health`、`home`、`home_load`、`migration`、`plugin_server`、`registry`、`settings`、`sidecar`、`tabs`） [E: packages/desktop/crates/opencode-servers/src/lib.rs:18] [E: packages/desktop/crates/opencode-servers/src/lib.rs:20] |
| `opencode-kit` | 允许（默认） | 可复用 OpenCode HTTP/SSE/WS 客户端、本地 `service.json` 发现、会话/transcript 模型及 `browser_rpc`/`client_mcp`（`wasm32` 下以 `ureq-web` 别名替换 `ureq`） [E: packages/desktop/crates/opencode-kit/src/lib.rs:6] [E: packages/desktop/crates/opencode-kit/src/lib.rs:11] |
| `opencode-storage` | 允许（默认） | 统一持久化：原生单 SQLite（内存读 + 写后异步刷盘 + draft journal），`wasm32` 走 `localStorage`/IndexedDB；outbox 与插件信任属 Tier 0 `synchronous = FULL` [E: packages/desktop/crates/opencode-storage/src/lib.rs:15] [E: packages/desktop/crates/opencode-storage/src/lib.rs:25] |
| `opencode-search` | forbid | 无头全文检索、fuzzysort、模型搜索、路径索引与分词，零 Rune/UI 依赖 [E: packages/desktop/ARCHITECTURE.md:84] |
| `opencode-platform` | forbid | 跨平台宿主原语：`wall`、`telemetry`、`askpass`、`web_fetch`、`host`、`storage` 端口（不依赖 `opencode-storage`） [E: packages/desktop/ARCHITECTURE.md:80] |
| `opencode-i18n` | forbid | 编译期校验消息键的静态多语言目录（`t!`、`plural!`、`date`），按 `official` < `fill` < `rune` 分层覆盖 [E: packages/desktop/crates/opencode-i18n/src/lib.rs:22] [E: packages/desktop/crates/opencode-i18n/src/lib.rs:58] |

### UI 基础与可嵌入视图

| Crate | `unsafe` | 职责 |
| --- | --- | --- |
| `opencode-ui` | forbid | 底层设计系统：`palette`、`themes`、`style`、`dialog`、`focus`、`scroller`、`odometer`、`sheet`、`popover`、`popup`、`portal`、`keymap`、`widgets`、`panel_chrome`、`toast` 与后台释放队列 `drop_off_ui`；零 `session-view` 依赖 [E: packages/desktop/crates/opencode-ui/src/lib.rs:9] [E: packages/desktop/crates/opencode-ui/src/lib.rs:52] |
| `session-view` | forbid | 可嵌入虚拟化会话时间线（基于 `opencode-ui`），渲染 `opencode_kit::model::Transcript`、Markdown、Mermaid、`genui`、思维链、工具组、子代理卡片，提供活跃/休眠 TLS 缓存裁剪接口；不含桌面壳假设 [E: packages/desktop/crates/session-view/src/lib.rs:10] [E: packages/desktop/crates/session-view/src/lib.rs:66] |
| `opencode-code-view` | forbid | 虚拟化语法高亮代码与 diff 视图、表格与查找数据模型（基于 `opencode-ui`，零 `session-view` 依赖） [E: packages/desktop/ARCHITECTURE.md:75] |
| `opencode-pickers` | forbid | 可嵌入 composer 的 agent/model/preset/effort/speed/project 选择器、`PickerHost` 与目录流式缓存（零 `session-view`/`rune-parts` 依赖） [E: packages/desktop/ARCHITECTURE.md:79] |
| `rune-parts` | forbid | 生成式 UI（```` ```ui ````）大纲解析器、校验器、目录与可选 `view` 渲染器；关闭 `view` 后为纯 Rust [E: packages/desktop/crates/rune-parts/src/lib.rs:21] [E: packages/desktop/crates/rune-parts/src/lib.rs:28] |
| `terminal` | forbid | 基于 Ghostty-VT（`libghostty-vt`）的终端核心与 OpenCode PTY WebSocket worker [E: packages/desktop/ARCHITECTURE.md:94] |
| `project-icon` | forbid | CPU 过程式渲染项目图标与自定义图标加载器 [E: packages/desktop/ARCHITECTURE.md:89] |

### 插件契约与运行时

| Crate | `unsafe` | 职责 |
| --- | --- | --- |
| `opencode-plugin-spec` | forbid | 与引擎无关的插件契约（`contract.json` 当前为 `1.23`）、`--write`/`--check` 代码生成（`.d.ts`、`plugin.schema.json`、`api.md`、Rust 解码器）与宽松反序列化 [E: packages/desktop/crates/opencode-plugin-spec/src/lib.rs:15] [E: packages/desktop/crates/opencode-plugin-spec/src/generated/registry.rs:7] |
| `opencode-plugin-runtime` | 允许（默认） | 独立于 `App` 的 Psychoscript JS 运行时原语（`boot`、`hot`、`dormant`、`watcher`、`contribs`、`ui_nodes`、`secrets`、`server_sources`、`power`、`process`、`qr` 等） [E: packages/desktop/crates/opencode-plugin-runtime/src/lib.rs:8] |

### 网络、安全、安装、Sidecar 协议与工具

| Crate | `unsafe` | 职责 |
| --- | --- | --- |
| `net-trust` | forbid | 合并内置 Mozilla 根（`webpki-roots`）与 OS 系统证书库（`rustls-native-certs`），供 `ureq` 与 `tungstenite` 共享单个 `Arc<rustls::ClientConfig>`；`wasm32` 下退化为浏览器栈透传 [E: packages/desktop/crates/net-trust/src/lib.rs:21] [E: packages/desktop/crates/net-trust/src/lib.rs:39] |
| `ureq-web` | forbid | `wasm32` 下兼容 `ureq` API 的浏览器 `fetch` 适配层 [E: packages/desktop/crates/opencode-kit/src/lib.rs:6] |
| `tar-zst` | forbid | 纯 Rust 流式 `.tar.zst` 解包器（8 MiB zstd 窗口限制、路径穿越与符号链接链防逃逸），供 updater、安装器与 sidecar 复用 [E: packages/desktop/ARCHITECTURE.md:93] |
| `update-delta` | forbid | `ocpatch-v1`/`rnpatch-v1` 增量补丁应用器（及 `--features cli` 生成器） [E: packages/desktop/ARCHITECTURE.md:95] |
| `win-install` | deny | Windows 单用户安装身份、快捷方式、卸载与 URL scheme 注册、exe 资源嵌入 [E: packages/desktop/ARCHITECTURE.md:97] |
| `authenticode` | forbid | Windows Authenticode 签名验证（`WinVerifyTrust`）与 Anomaly 发布者白名单 [E: packages/desktop/ARCHITECTURE.md:67] |
| `leveldb-ro` | forbid | 纯 Rust 只读 Chromium LevelDB 快照读取器（`.ldb`/`.sst` + Snappy + `.log` WAL 回放） [E: packages/desktop/ARCHITECTURE.md:72] |
| `harness-log` | forbid | 外部打开记录器（`HARNESS_OPEN_EXTERNAL_LOG`），仅宿主侧链接 [E: packages/desktop/ARCHITECTURE.md:88] |
| `hex-client` | 允许（默认） | 驱动 Hex 语音听写的本地 HTTP 客户端 [E: packages/desktop/ARCHITECTURE.md:71] |
| `otlp-lite` | 允许（默认） | 轻量 OTLP/HTTP trace 与日志导出器 [E: packages/desktop/ARCHITECTURE.md:88] |
| `rune-drive` | forbid | OpenCode Drive 仿真前端端点（`OPENCODE_DRIVE`），在 headless wall-clock 下暴露 WebSocket `ui.*`、`ui.captureImage` 与 MP4 录制 [E: packages/desktop/ARCHITECTURE.md:90] |
| `browser-pane` | 允许（默认） | CEF sidecar 纯 Rust 客户端（`engine` feature），详见 [Rune Sidecar 引擎](rune-engines.md) |
| `browser-extensions` | forbid | MV3 扩展 CRX3 验签、安全 ZIP 解包、兼容性分类与权限审查，详见 [Rune Sidecar 引擎](rune-engines.md) |
| `browser-policy` | forbid | 共享浏览器 URL、工作区 `file://` 物理禁闭与 CDP 白名单策略，详见 [Rune Sidecar 引擎](rune-engines.md) |
| `office-protocol` | forbid | `opencode-feature-office` 与 `opencode-office-engine` 间带版本号二进制帧 stdio 协议（注：macOS 下为 `deny(unsafe_code)`），详见 [Rune Sidecar 引擎](rune-engines.md) |
| `office-preview` | forbid | **已排除出 root workspace**，仅被 `apps/office-engine` 依赖的 BetterOffice + Vello 只读渲染引擎，详见 [Rune Sidecar 引擎](rune-engines.md) |

## `opencode-kernel` 四大解耦注册表

1. **`StateSlots` / `Slot<T>`**：静态类型句柄按密集整数下标 O(1) 索引 `rune::Tracked<T>`，读写订阅语义与 `App` 字段一致，零哈希开销 [E: packages/desktop/crates/opencode-kernel/src/slots.rs:69] [E: packages/desktop/crates/opencode-kernel/src/slots.rs:284]。
2. **`OverlayStack` / `OverlayDispatcher<S>`**：在启动期用 Kahn 算法一次性排序渲染层（`OverlayLayer`）、按键带（`KeyBand`）与页面 Escape 带（`EscapeBand`），零每帧排序 [E: packages/desktop/crates/opencode-kernel/src/overlay/dispatcher.rs:35] [E: packages/desktop/crates/opencode-kernel/src/overlay/dispatcher.rs:404]。
3. **`LifecycleScheduler<S>`**：按 `Phase::Ingest` → `Derive` → `React` → `Persist` 四阶段与命名 `Stage` 屏障拓扑排序，支持 `.per_server(...)` 在非活跃服务器半态上自动派生子调度 [E: packages/desktop/crates/opencode-kernel/src/scheduler/types.rs:6] [E: packages/desktop/crates/opencode-kernel/src/scheduler/mod.rs:122]。
4. **`CommandRegistry<S>`**：统一收拢命令面板与 `/slash` 命令及默认快捷键，由 `apps/desktop/src/shell/commands/mod.rs` 与插件命令按 `order` 合并 [E: packages/desktop/crates/opencode-kernel/src/commands.rs:48] [E: packages/desktop/crates/opencode-kernel/src/commands.rs:275]。

## 设计细节与 Gotcha

- **`DialogSize` 预设尺寸**：`opencode_ui::dialog::DialogSize` 锁死 `Normal`（480×368）、`Tall`（480×600）、`Large`（680×600）、`XLarge`（880×680）及 `Fullscreen`，`scripts/dialog-size.sh` 禁止业务弹窗写死任意宽高 [E: packages/desktop/crates/opencode-ui/src/dialog.rs:28] [E: packages/desktop/crates/opencode-ui/src/dialog.rs:41] [E: packages/desktop/crates/opencode-ui/src/dialog.rs:52]。
- **后台异步释放**：`opencode_ui::drop_off_ui` 把大缓冲区投递到串行后台任务队列（`bg-drop`），避免 UI 线程在切换时执行与数据规模成正比的析构 [E: packages/desktop/crates/opencode-ui/src/lib.rs:52] [E: packages/desktop/crates/opencode-ui/src/lib.rs:57]。
- **`office-preview` 的归属**：虽然目录在 `packages/desktop/crates/office-preview/` 下，但它在 `packages/desktop/Cargo.toml` 的 `exclude` 列表中，不随桌面主二进制编译 [E: packages/desktop/Cargo.toml:81]。
- **`opencode-kit` 的 `serde_json` 顺序**：workspace 开启 `preserve_order` 与 `raw_value`，保证工具参数键序与 JS 端一致 [E: packages/desktop/Cargo.toml:159]。

## Sources

- `packages/desktop/ARCHITECTURE.md`
- `packages/desktop/Cargo.toml`
- `packages/desktop/scripts/guardrails/arch-check.mjs`
- `packages/desktop/crates/opencode-kernel/src/lib.rs`
- `packages/desktop/crates/opencode-kernel/src/slots.rs`
- `packages/desktop/crates/opencode-kernel/src/commands.rs`
- `packages/desktop/crates/opencode-kernel/src/overlay/dispatcher.rs`
- `packages/desktop/crates/opencode-kernel/src/scheduler/types.rs`
- `packages/desktop/crates/opencode-kernel/src/scheduler/mod.rs`
- `packages/desktop/crates/opencode-runtime/src/lib.rs`
- `packages/desktop/crates/opencode-ui/src/lib.rs`
- `packages/desktop/crates/opencode-ui/src/dialog.rs`
- `packages/desktop/crates/session-view/src/lib.rs`
- `packages/desktop/crates/opencode-kit/src/lib.rs`
- `packages/desktop/crates/opencode-servers/src/lib.rs`
- `packages/desktop/crates/opencode-storage/src/lib.rs`
- `packages/desktop/crates/opencode-i18n/src/lib.rs`
- `packages/desktop/crates/net-trust/src/lib.rs`
- `packages/desktop/crates/rune-parts/src/lib.rs`
- `packages/desktop/crates/opencode-plugin-runtime/src/lib.rs`
- `packages/desktop/crates/opencode-plugin-spec/src/lib.rs`
- `packages/desktop/crates/opencode-plugin-spec/src/generated/registry.rs`

## 相关

- [OpenCode (Rune) 桌面与 WebGPU 客户端](desktop.md)
- [Rune Feature 与插件](rune-features-plugins.md)
- [Rune Sidecar 引擎](rune-engines.md)
- [Simulation 仿真测试框架](../peripheral/simulation.md)
