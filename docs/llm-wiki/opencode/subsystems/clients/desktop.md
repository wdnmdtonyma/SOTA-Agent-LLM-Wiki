---
id: clients.desktop
title: OpenCode (Rune) 桌面与 WebGPU 客户端
kind: subsystem
tier: T2
v: na
source:
  - packages/desktop/AGENTS.md
  - packages/desktop/ARCHITECTURE.md
  - packages/desktop/Cargo.toml
  - packages/desktop/rust-toolchain.toml
  - packages/desktop/apps/desktop/Cargo.toml
  - packages/desktop/apps/desktop/src/main.rs
  - packages/desktop/apps/desktop/src/lib.rs
  - packages/desktop/apps/desktop/src/app.rs
  - packages/desktop/apps/desktop/src/kernel.rs
  - packages/desktop/apps/desktop-thin/Cargo.toml
  - packages/desktop/apps/desktop-thin/src/main.rs
  - packages/desktop/apps/desktop-library/Cargo.toml
  - packages/desktop/apps/desktop-library/src/lib.rs
  - packages/desktop/apps/web/Cargo.toml
  - packages/desktop/apps/installer/Cargo.toml
  - packages/desktop/apps/installer/src/main.rs
  - packages/desktop/scripts/guardrails.sh
  - packages/desktop/scripts/guardrails/run.mjs
  - packages/desktop/scripts/guardrails/arch-check.mjs
  - packages/desktop/scripts/arch-check.sh
symbols:
  - opencode-desktop
  - opencode_desktop
  - opencode-web
  - opencode-desktop-thin
  - opencode-desktop-library
  - opencode-rune-setup
  - App
  - run_native
  - opencode_desktop_run
related:
  - clients.rune-crates
  - clients.rune-features-plugins
  - clients.rune-engines
  - clients.ui
  - server.http-server
  - infra.native-binary-release
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode (Rune)（`packages/desktop/`）是 OpenCode 2.x 的 Rust/WebGPU 桌面与浏览器客户端 Cargo workspace，取代旧版 SolidJS/Electron 桌面壳，采用 4 层渐进式披露布局、显式状态机、零自动化测试约束与 14 项 `guardrails.sh` 静态门禁。

## 能回答的问题

- `packages/desktop/` 的 4 层渐进式披露架构如何划分 `plugins/`、`features/`、`crates/` 与 `apps/`？
- `apps/desktop`、`apps/web`、`apps/installer`、`apps/desktop-thin`、`apps/desktop-library` 各承担什么职责？
- 为什么 Windows 安装包把程序拆成薄启动器 `opencode-desktop.exe` 与 `opencode-desktop.dll`？
- `packages/desktop` 固定哪个 `anomalyco/rune` 提交，以及各平台如何选择内存分配器？
- 为什么该 workspace 严禁自动化测试，改用哪些 14 项 `guardrails.sh` 检查守护架构边界？

## 职责边界

`packages/desktop/` 是独立的 Rust Cargo workspace（`resolver = "3"`、`edition = "2024"`、`rust-toolchain.toml` 固定 Rust `1.99.1`），通过 git 依赖消费 `anomalyco/rune` [E: packages/desktop/Cargo.toml:2] [E: packages/desktop/Cargo.toml:84] [E: packages/desktop/rust-toolchain.toml:3]。它只负责原生桌面 GUI、WebGPU 浏览器前端（`wasm32`）、Windows 安装引导器与独立 sidecar 进程，不包含 OpenCode V2 session runtime 本体；运行时仍通过 HTTP/SSE/WS 连接本地或远端 server [E: packages/desktop/apps/desktop/Cargo.toml:4] [E: packages/desktop/apps/desktop/src/kernel.rs:14]。

workspace 共纳管 5 个 `apps/`、39 个 `features/` 与 32 个 `crates/`，另排除 4 个独立路径：`apps/browser-engine`、`apps/office-engine`、`crates/office-preview` 与 `tools/terminal-wasm` [E: packages/desktop/Cargo.toml:81]。整个 workspace 的 `anomalyco/rune` 依赖均固定在同一 commit `591bc516d500b169855c176a50eab40f38c11dec`，由 `arch-check` 强校验 [E: packages/desktop/Cargo.toml:130] [E: packages/desktop/scripts/guardrails/arch-check.mjs:170]。

### 4 层渐进式披露（Progressive Disclosure）

按 `packages/desktop/AGENTS.md` 与 `packages/desktop/ARCHITECTURE.md` 定义的 "Three-Lane Feature Rule"，新功能优先从上层切入：

| 层级 | 目录 | 定位与编译成本 | 详情节点 |
| --- | --- | --- | --- |
| Tier 1 | `plugins/` | 默认通道（Lane A）：18 个内置 Psychoscript CommonJS 插件（含 `plugin.toml`），针对 `opencode-plugin-spec` 热重载，零 Rust 编译 | [Rune Feature 与插件](rune-features-plugins.md) |
| Tier 2 | `features/` | 解耦功能层（Lane B）：39 个 `opencode-feature-*` Rust crate，禁止跨 feature 依赖，通过非泛型 `&dyn *Host` / `&mut dyn *Host` 与 `opencode-kernel` 接入 | [Rune Feature 与插件](rune-features-plugins.md) |
| Tier 3 | `crates/` | 共享库层（Lane C）：33 个 crate 目录（含 `opencode-kernel`、`opencode-ui`、`opencode-runtime`、`session-view`、`opencode-kit` 等；`office-preview` 被 workspace 排除） | [Rune 共享 Crates](rune-crates.md) |
| Tier 4 | `apps/` | 宿主壳与独立 sidecar：5 个入库 app（`desktop`、`web`、`installer`、`desktop-thin`、`desktop-library`）及 2 个排除 sidecar（`browser-engine`、`office-engine`） | 本页与 [Rune Sidecar 引擎](rune-engines.md) |

## 五个 Workspace Apps

| 路径 | Crate 名 | 平台与职责 |
| --- | --- | --- |
| `apps/desktop` | `opencode-desktop` | 共享应用库 `opencode_desktop`（`src/lib.rs`）与薄原生入口（`src/main.rs`），默认开启 `embed-plugins`、`knobs`、`office`、`perf-monitor`、`stories` 五个 feature [E: packages/desktop/apps/desktop/Cargo.toml:20] |
| `apps/web` | `opencode-web` | 极薄 `wasm32`/WebGPU 浏览器入口（`cdylib` + `rlib`），直接依赖 `opencode-desktop`（关闭默认 feature、仅开 `embed-plugins`），禁止重复声明 `features/*` 依赖 [E: packages/desktop/apps/web/Cargo.toml:24] [E: packages/desktop/scripts/guardrails/arch-check.mjs:629] |
| `apps/installer` | `opencode-rune-setup` | Windows 单用户免管理员安装引导器，复用 `win-install` 与 `tar-zst`，支持 `/S`/`--silent`、`--stage` 与 `--updated` 配合自动更新 [E: packages/desktop/apps/installer/Cargo.toml:2] [E: packages/desktop/apps/installer/src/main.rs:42] |
| `apps/desktop-thin` | `opencode-desktop-thin` | Windows 打包版 `opencode-desktop.exe` 薄启动器；运行期加载同目录 `opencode-desktop.dll` 并调用 `opencode_desktop_run`，规避 Windows Defender 对新建大 exe 的首次启动扫描开销 [E: packages/desktop/apps/desktop-thin/Cargo.toml:2] [E: packages/desktop/apps/desktop-thin/src/main.rs:52] [E: packages/desktop/apps/desktop-thin/src/main.rs:54] |
| `apps/desktop-library` | `opencode-desktop-library` | 仅 Windows 编出的 `cdylib`（`opencode_desktop_app` / `opencode-desktop.dll`），导出 `opencode_desktop_run` 且排除 `stories` feature [E: packages/desktop/apps/desktop-library/Cargo.toml:19] [E: packages/desktop/apps/desktop-library/src/lib.rs:26] |

两个排除在 root workspace 之外的 sidecar（`apps/browser-engine` 与 `apps/office-engine`）详见 [Rune Sidecar 引擎](rune-engines.md)。

### `apps/desktop/src/` 结构与 `App` 棘轮

`apps/desktop/src/` 根级限制最多 10 个 `.rs` 文件，当前仅有 6 个：`app.rs`、`exports.rs`、`kernel.rs`、`lib.rs`、`main.rs`、`tick.rs` [E: packages/desktop/scripts/guardrails/arch-check.mjs:28]。领域模块拆至 `shell/`、`session/`、`workspace/`、`surfaces/`、`dialogs/`、`plugin_host/` 与 `stories/`。

`pub struct App` 的有效字段数（展开 `shell/app_state.rs` 等结构体中持有 `Tracked` 的子字段后）被棘轮上限锁在 **94**（`APP_FIELD_CEILING = 94`），只许降不许升；新增 feature 状态必须注册进 `opencode_kernel::StateSlots` [E: packages/desktop/apps/desktop/src/app.rs:80] [E: packages/desktop/scripts/guardrails/arch-check.mjs:27]。

## 内存分配器与性能约束

- **Windows 与 macOS**：`apps/desktop/src/main.rs` 与 `apps/desktop-library/src/lib.rs` 均采用 `procwatch::alloc::Counting<OomGuard<std::alloc::System>>`（Windows 依托 `app.manifest` 启用 `SegmentHeap`，macOS 共享 `libmalloc`/`xzone_malloc`） [E: packages/desktop/apps/desktop/src/main.rs:24] [E: packages/desktop/apps/desktop-library/src/lib.rs:19]。
- **Linux / 其他 Unix**：使用打过补丁的 `vendor/libmimalloc-sys`（`mimalloc` v3.3，关闭 per-VMA THP 并开启 `mi_option_page_commit_on_demand = 1` 与 `mi_option_purge_delay = 250` ms） [E: packages/desktop/apps/desktop/src/main.rs:34] [E: packages/desktop/apps/desktop/src/lib.rs:31] [E: packages/desktop/apps/desktop/src/lib.rs:32]。
- **工作线程空闲回收**：`on_worker_idle` 释放线程本地 libzstd 上下文并回收 Linux mimalloc 堆 [E: packages/desktop/apps/desktop/src/lib.rs:50]。

## 显式状态机与零自动化测试规范

- **显式状态机**：`packages/desktop/AGENTS.md` 规定所有含模式/阶段的行为（生命周期、重连、流式、排队、拖拽、弹窗、焦点、退出、更新、动画、重试）都必须写成单一 `enum State` + `step(&mut State, Event) -> Effects` 纯转换函数，禁止用多个 `bool`/`Option`/时间戳拼接隐式状态。
- **零自动化测试（No tests）**：该 workspace 不保留也不新增任何 `#[test]`、`#[cfg(test)]`、`tests.rs`、`*_tests.rs`、mock、fuzzer 或快照文件，由 `arch-check` Rule 7 静态强制执行 [E: packages/desktop/scripts/guardrails/arch-check.mjs:519]；变更通过构建运行、`--fixture` 与 `stories` 视觉验证。

## 14 项 `guardrails.sh` 检查

`scripts/guardrails.sh` 调度 `scripts/guardrails/run.mjs`，在有界工作池中并发运行 14 项轻量静态检查（不依赖 Python，支持 Bun 或 Node ≥ 18），并将 6 个扫描 `.rs` 文件的检查合并进 `rs-batch` 单次读取 [E: packages/desktop/scripts/guardrails/run.mjs:20] [E: packages/desktop/scripts/guardrails/run.mjs:36]：

1. `arch-check`：11 组结构规则（向下分层与无环图、零跨 feature 依赖、核心 crate 隔离、`forbid(unsafe_code)`、`apps/desktop/src/` ≤ 10 根文件、`App` ≤ 94 有效字段、`apps/web` 无重复 `features/*`、零自动化测试、桌面/feature/手写 crate 800 行硬上限、禁 `use crate::*;`、`opencode-feature-*` 命名 + manifest 完备 + 单一 `anomalyco/rune` rev + CommonJS 插件）[E: packages/desktop/scripts/guardrails/run.mjs:20] [E: packages/desktop/scripts/guardrails/arch-check.mjs:29]。
2. `file-size`：全仓 tracked `.rs` 行数棘轮（> 800 warn，> 1500 error 除非列于 `scripts/file-size-exceptions.txt`） [E: packages/desktop/scripts/guardrails/run.mjs:21]。
3. `folder-shape`：前缀家族子目录与目录宽度检查 [E: packages/desktop/scripts/guardrails/run.mjs:22]。
4. `dialog-size`：强制所有对话框使用 `opencode_ui::dialog::DialogSize` 预设尺寸 [E: packages/desktop/scripts/guardrails/run.mjs:23]。
5. `tables-check`：校验 `stories/order.rs`、`commands/order.rs`、`opencode-i18n` 覆盖率及 `opencode-plugin-spec --check` [E: packages/desktop/scripts/guardrails/run.mjs:24]。
6. `plugin-props`：校验 `plugins/**/*.js` 所有 `ui.<node>(...)` props 均存在于 `contract.json` [E: packages/desktop/scripts/guardrails/run.mjs:25] [E: packages/desktop/scripts/guardrails/plugin-props.mjs:17]。
7. `external-open`：外部链接/文件打开必须经过 `harness_log` [E: packages/desktop/scripts/guardrails/run.mjs:26]。
8. `net-trust`：原生 HTTPS 与 `wss://` 必须经过 `crates/net-trust` 信任 OS 根证书 [E: packages/desktop/scripts/guardrails/run.mjs:27]。
9. `engine-revision`：browser engine 输入变更必须同步递增 `ENGINE_REVISION` [E: packages/desktop/scripts/guardrails/run.mjs:28]。
10. `office-engine-revision`：office engine 输入变更必须同步递增 `OFFICE_ENGINE_REVISION` [E: packages/desktop/scripts/guardrails/run.mjs:29]。
11. `cursor-allow`：逐项核对 `.cursor(...)`、`.link`、`.selectable` 与 `scripts/cursor-allow.txt` [E: packages/desktop/scripts/guardrails/run.mjs:30]。
12. `text-clip`：禁止可能裁切字母下伸部的文本布局 [E: packages/desktop/scripts/guardrails/run.mjs:31]。
13. `private-strings`：禁止在脚本与配置中泄露私有域名、CGNAT IP 或个人路径 [E: packages/desktop/scripts/guardrails/run.mjs:32]。
14. `motion-check`：`crates/session-view/src/` 折叠与动效结构不变量静态检查 [E: packages/desktop/scripts/guardrails/run.mjs:33]。

耗时较长的编译级检查（`scripts/clippy.sh`、`cargo check -p session-view --examples`、`pwsh scripts/web.ps1 -Check`）独立在 `guardrails.sh` 之外运行 [E: packages/desktop/scripts/guardrails/run.mjs:19]。

## 构建 Profile 与 Gotcha

- `[profile.dev]` 使用 `debug = "line-tables-only"`，`build-override` 与部分 proc-macro/冷 crate 设 `opt-level = 0` 以规避 rustc 1.99.1 在 AArch64 上 `-O1` 的误编译；外部依赖默认 `opt-level = 2` 与 `codegen-units = 32` [E: packages/desktop/Cargo.toml:171] [E: packages/desktop/Cargo.toml:195] [E: packages/desktop/Cargo.toml:198]。
- `[profile.release]` 使用 `lto = "fat"` 与 `codegen-units = 1`；日常测速/开发可用 `release-quick`、`release-thin`、`dev-fast` 或 `perf` [E: packages/desktop/Cargo.toml:404] [E: packages/desktop/Cargo.toml:413] [E: packages/desktop/Cargo.toml:424] [E: packages/desktop/Cargo.toml:432]。
- `packages/desktop` 是 `v: na`：虽然仓库在 `2.6.7`，桌面端通过 `opencode-kit` 协议层对接 OpenCode 2.x 服务端。
- `opencode-desktop` 的 `embed-plugins` feature 在构建期把 `plugins/` 编译成 `.psbc` 字节码；本地调试可传 `--no-default-features` 跳过主机侧编译器构建并直接从磁盘加载 JS [E: packages/desktop/apps/desktop/Cargo.toml:25]。

## Sources

- `packages/desktop/AGENTS.md`
- `packages/desktop/ARCHITECTURE.md`
- `packages/desktop/Cargo.toml`
- `packages/desktop/rust-toolchain.toml`
- `packages/desktop/apps/desktop/Cargo.toml`
- `packages/desktop/apps/desktop/src/main.rs`
- `packages/desktop/apps/desktop/src/lib.rs`
- `packages/desktop/apps/desktop/src/app.rs`
- `packages/desktop/apps/desktop/src/kernel.rs`
- `packages/desktop/apps/desktop-thin/Cargo.toml`
- `packages/desktop/apps/desktop-thin/src/main.rs`
- `packages/desktop/apps/desktop-library/Cargo.toml`
- `packages/desktop/apps/desktop-library/src/lib.rs`
- `packages/desktop/apps/web/Cargo.toml`
- `packages/desktop/apps/installer/Cargo.toml`
- `packages/desktop/apps/installer/src/main.rs`
- `packages/desktop/scripts/guardrails.sh`
- `packages/desktop/scripts/guardrails/run.mjs`
- `packages/desktop/scripts/guardrails/arch-check.mjs`
- `packages/desktop/scripts/guardrails/plugin-props.mjs`
- `packages/desktop/scripts/arch-check.sh`

## 相关

- [Rune 共享 Crates](rune-crates.md)
- [Rune Feature 与插件](rune-features-plugins.md)
- [Rune Sidecar 引擎](rune-engines.md)
- [Web 共享 UI、主题与本地化](ui.md)
- [HTTP 服务](../server/http-server.md)
- [原生二进制与发布](../infra/native-binary-release.md)
