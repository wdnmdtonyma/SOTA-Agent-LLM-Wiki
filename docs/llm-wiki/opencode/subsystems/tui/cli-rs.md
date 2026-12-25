---
id: tui.cli-rs
title: Rust 原生 CLI 与 OpenTUI 客户端（packages/cli-rs）
kind: subsystem
tier: T2
v: na
source:
  - packages/cli-rs/Cargo.toml
  - packages/cli-rs/AGENTS.md
  - packages/cli-rs/README.md
  - packages/cli-rs/docs/architecture.md
  - packages/cli-rs/docs/plugins.md
  - packages/cli-rs/docs/testing.md
  - packages/cli-rs/crates/cli/Cargo.toml
  - packages/cli-rs/crates/cli/src/main.rs
  - packages/cli-rs/crates/cli/src/commands/mod.rs
  - packages/cli-rs/crates/service/src/connect.rs
  - packages/cli-rs/crates/service/src/ensure.rs
  - packages/cli-rs/crates/service/src/ts_command.rs
  - packages/cli-rs/crates/store/src/lib.rs
  - packages/cli-rs/crates/plugin-abi/src/lib.rs
  - packages/cli-rs/crates/plugin/Cargo.toml
  - packages/cli-rs/crates/plugin/src/lib.rs
  - packages/cli-rs/crates/tui/src/app.rs
symbols: [opencode-native, Tui, RouteView, Data, ABI_MAJOR, ABI_MINOR, TsCommand, resolve, ensure, Host, SCRIPT_TYPES]
related: [tui.architecture, tui.sync-store, tui.theming, tui.keybindings, tui.feature-plugins, tui.runtime-hosting, clients.rich-renderers, infra.ci-workflows, ref.package-index]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/cli-rs/` 是基于 OpenTUI Rust crate（`opentui = "=0.9.18"`）重写的独立 Cargo workspace，产出 `opencode-native` 二进制（尚未正式发布），共包含 `17` 个 `opencode-*` crate；它仍以 TypeScript `opencode` 作为后端 HTTP/SSE 服务端，并共享会话、背景服务与 `cli.json`/锁文件，通过 `opencode-plugin-abi` 2.0 统一驱动内置 Rust、受限 JS（psychoscript）与 Bun pipe 三类插件，且由 9 组 parity 测试套件与 `165` 条 deviation 记录逐格对齐 TypeScript 客户端 [E: packages/cli-rs/Cargo.toml:2] [E: packages/cli-rs/README.md:3] [E: packages/cli-rs/crates/plugin-abi/src/lib.rs:71]。

## 能回答的问题

- `packages/cli-rs` 包含哪 `17` 个 crate，各自依赖分层和职责是什么？
- `opencode-native` 的服务端发现与替换策略（`S03-never-replace`）与 TypeScript CLI 有何关键差异？
- `opencode-plugin-abi` 2.0 与 `opencode-plugin` 如何通过 Linked Rust、Script（psychoscript）和 Pipe（Bun JS host）三个 carrier 运行插件？
- Rust TUI 如何处理非 `Send` 的 OpenTUI 句柄、有界队列与 `Changes::everything()` 增量刷新？
- `parity/` 目录包含哪些对比套件（P-ORACLE / P-COMP / P-APP / P-FILE / P-CLI / P-PTY / P-TUI / P-WIRE）、场景规模与 `check:drift` 门禁？

## 职责边界

- **所属层**：客户端原生实现（`v: na`）。独立 Cargo workspace（`resolver = "3"`、`edition = "2024"`），强制 `unsafe_code = "deny"`、`unsafe_op_in_unsafe_fn = "deny"`、`await_holding_lock = "deny"` 与 `undocumented_unsafe_blocks = "deny"` [E: packages/cli-rs/Cargo.toml:2]。
- **与服务端关系**：不重写 `packages/core`；`serve`、`uninstall` 及非脚本版 `plugin` 子命令直接委托给 TypeScript `opencode` 二进制执行（`crates/service/src/delegate.rs`），`cli-rs` 仅接管 `plugin types` 与 `plugin check` [E: packages/cli-rs/docs/architecture.md:42]。
- **构建入口**：必须通过 `bun run --cwd packages/cli-rs cargo ...` 执行，以先安装 OpenTUI 原生库并读取 `packages/cli-rs/.cargo/config.toml` [E: packages/cli-rs/AGENTS.md:8]。
- **命名约定**：面向用户的名称用 `"native"`；crate、目录和环境变量（如 `OPENCODE_RS_BIN`、`OPENCODE_RS_REQUIRE_TS`）用 `"rs"` [E: packages/cli-rs/AGENTS.md:3]。

## 17 个 Workspace Crates 分层

按 `packages/cli-rs/docs/architecture.md` 规定的严格单向依赖顺序 [E: packages/cli-rs/docs/architecture.md:11]：

| # | Crate | 目录 | 职责 |
| --- | --- | --- | --- |
| 1 | `opencode-util` | `crates/util` | 临时目录、`dlopen`、进程作业、时间、哈希、分配器调优（`memory::tune`）[E: packages/cli-rs/crates/cli/src/main.rs:25] |
| 2 | `opencode-api-types` | `crates/api-types` | 由 `script/gen/api.ts` 生成的无传输 API 类型与 `Call<T>` 请求构建器（插件 SDK 复用）[E: packages/cli-rs/docs/architecture.md:50] |
| 3 | `opencode-api` | `crates/api` | `reqwest`（rustls + ring、HTTP/1.1）传输、`/api/event` SSE 流、WebSocket 与测试用 `memory` 传输 [E: packages/cli-rs/Cargo.toml:78] [E: packages/cli-rs/docs/architecture.md:59] |
| 4 | `opencode-local` | `crates/local` | 与 TS 共享的 XDG 路径、channel、JSONC 保真编辑、`Flock` 兼容锁、TUI storage 与 JSONL [E: packages/cli-rs/docs/architecture.md:105] |
| 5 | `opencode-service` | `crates/service` | 服务发现、探测、启动、停机、handoff 与 TS 命令委托 [E: packages/cli-rs/crates/service/src/connect.rs:27] [E: packages/cli-rs/crates/service/src/ensure.rs:22] |
| 6 | `opencode-store` | `crates/store` | 移植 `createData`：锁定 `State` + 保留最近 256 个 flush 的 `Changes` 变更日志 [E: packages/cli-rs/crates/store/src/lib.rs:3] [E: packages/cli-rs/docs/architecture.md:122] |
| 7 | `opencode-plugin-abi` | `crates/plugin-abi` | ABI `2.0` 契约、`schema/v2.json` 与 built-in Rust SDK [E: packages/cli-rs/crates/plugin-abi/src/lib.rs:71] |
| 8 | `opencode-tui-ui` | `crates/ui` | 主题、keymap、对话框、Toast、Markdown/Code/Diff、静态链接的 tree-sitter grammars [E: packages/cli-rs/Cargo.toml:39] [E: packages/cli-rs/docs/architecture.md:139] |
| 9 | `opencode-plugin` | `crates/plugin` | 插件注册表、加载器、三个 carrier（`Builtin`、`script`、`pipe`）与表面协调器 [E: packages/cli-rs/crates/plugin/src/lib.rs:3] |
| 10 | `opencode-latex` | `crates/latex` | 独立 built-in 插件 `opencode.latex`（移植 `packages/latex`）[E: packages/cli-rs/docs/architecture.md:256] |
| 11 | `opencode-mermaid` | `crates/mermaid` | 独立 built-in 插件 `opencode.merman`（移植 `packages/merman`）[E: packages/cli-rs/docs/architecture.md:260] |
| 12 | `opencode-tui` | `crates/tui` | 全屏 TUI（`app::run` / `app::mount`、`Tui` 上下文、`RouteView`、`tabs`、`panel`、`prompt`）[E: packages/cli-rs/crates/tui/src/app.rs:55] |
| 13 | `opencode-mini` | `crates/mini` | 主屏 scrollback + 底部 footer 的 `mini` 客户端 [E: packages/cli-rs/docs/architecture.md:266] |
| 14 | `opencode-acp` | `crates/acp` | `opencode-native acp` stdio JSON-RPC ACP 代理 [E: packages/cli-rs/docs/architecture.md:268] |
| 15 | `opencode-drive` | `crates/drive` | `OPENCODE_DRIVE` 无头仿真 WebSocket 端点 [E: packages/cli-rs/docs/architecture.md:270] |
| 16 | `opencode-parity` | `crates/parity` | 单元格 fixture 读写与对比库（仅测试用）[E: packages/cli-rs/docs/architecture.md:24] |
| 17 | `opencode-cli` | `crates/cli` | `opencode-native` 与调试用 `opencode-prompt-demo` 二进制，CLI 解析与子命令分发 [E: packages/cli-rs/crates/cli/Cargo.toml:9] [E: packages/cli-rs/crates/cli/src/commands/mod.rs:38] |

## 关键机制

### 1. 服务端发现与保守替换策略

`connect::resolve()`（`crates/service/src/connect.rs`）按 `--server` → `--standalone` / `disabled: true` → `discover` 现有注册 → `ensure` 启动 `<opencode> serve --service` 解析后端 [E: packages/cli-rs/crates/service/src/connect.rs:27] [E: packages/cli-rs/docs/architecture.md:75]。`<opencode>` 查找顺序：`OPENCODE_TS_BIN` → 同目录 `opencode` → `PATH` 中的 `opencode` [E: packages/cli-rs/crates/service/src/ts_command.rs:35] [E: packages/cli-rs/docs/architecture.md:82]。

与 TS CLI（[tui.runtime-hosting](./runtime-hosting.md)）不同，Rust 端遵循 **S03-never-replace** 原则 [E: packages/cli-rs/docs/architecture.md:85]：

- 仅当无服务运行时才启动；无响应的服务不会被自动杀死（连续 3 次探测失败后报错）。
- 唯一替换例外：TUI 与 `mini` 会重启本通道内**比解析到的 `<opencode>` 更旧**的注册服务（带终端 `handoff`）；同版或新版服务直接复用，`opencode-native` 自身版本不参与比较。

### 2. 插件 ABI 2.0 与三载体架构

`opencode-plugin-abi` 导出 `ABI_MAJOR = 2`、`ABI_MINOR = 0`（Schema 位于 `crates/plugin-abi/schema/v2.json`），默认开启 `ts` 与 `script` 两个 Cargo feature（分别可用运行时变量 `OPENCODE_PLUGIN_JS=0`、`OPENCODE_PLUGIN_SCRIPT=0` 或 `--no-plugins` 关闭）[E: packages/cli-rs/crates/plugin-abi/src/lib.rs:71] [E: packages/cli-rs/crates/cli/Cargo.toml:55] [E: packages/cli-rs/crates/plugin/Cargo.toml:34]：

| Carrier | 源码 | 运行方式 | 线程/延迟 |
| --- | --- | --- | --- |
| Linked Rust | `Builtin`（`crates/plugin/src/lib.rs`） | 编译进二进制的内置插件（含 `opencode-latex`、`opencode-mermaid`、diff viewer、`/plugins`） | UI 线程同步，帧内完成 |
| Script | `crates/plugin/src/script/` | 目录内 `plugin.toml` + `init.js`/`init.ts`，运行在 **psychoscript**（受限 JS VM）+ **oxc** 加载期正则检查 | UI 线程同步，帧内完成 [E: packages/cli-rs/Cargo.toml:62] |
| Pipe | `crates/plugin/src/pipe/` | 所有未修改的 TS TUI 插件共享一个 Bun 子进程（JS host，`host.ts` + 生成的 `compat.js`），通过帧协议交换节点树 | 异步进程通信，延迟 ≥1 帧 |

原生动态库（`plugin.so`/`.dylib`/`.dll`）明确**不加载**，会在插件列表中标记为 skipped [E: packages/cli-rs/docs/plugins.md:32]。

### 3. 单线程 UI 模型与增量 `Changes`

OpenTUI Rust 句柄不是 `Send`，因此所有 widget 归 UI 线程独有；网络请求在 tokio 运行时执行，后台 `pump` 任务通过有界队列只向 UI 线程投递单个合并的 `DataChanged` 信号 [E: packages/cli-rs/AGENTS.md:38] [E: packages/cli-rs/docs/architecture.md:156]。`Tui` 以 `Rc<Tui>` 持有共享状态（回调持 `Weak<Tui>`），各路由实现 `RouteView`（`root`、`sync(&Tui, &Changes)`、`focus_target`、`restyle`）；若某次刷新落后超过 256 个 flush，`changes_since()` 返回 `Changes::everything()` 触发全量重同步 [E: packages/cli-rs/docs/architecture.md:138] [E: packages/cli-rs/docs/architecture.md:164]。

### 4. Parity 测试矩阵与漂移门禁

`packages/cli-rs/parity/` 维持 `165` 个偏差说明文件（`parity/deviations/*.md`）、`29` 个 `parity/oracle/` 脚本、`24` 个 `parity/component/` 组件对比脚本，以及按后缀自动发现的 `95` 个 `.app.ts` 内存全量场景、`203` 个 `.cli.ts` 命令场景、`144` 个 `.pty.ts` 伪终端场景和 `19` 个 `.sim.ts` 仿真场景 [E: packages/cli-rs/docs/testing.md:10] [E: packages/cli-rs/docs/testing.md:66]。

- **CI 门禁（`.github/workflows/check-cli-rs.yml`）**：`fmt --check`、`clippy --locked --workspace --all-targets -- -D warnings`、`cargo test --locked --workspace --no-fail-fast`、`bun run check:drift`（校验 `script/gen/` 代码生成产物与 `parity/fixtures/`）[E: packages/cli-rs/AGENTS.md:17] [E: packages/cli-rs/docs/architecture.md:275]。
- **本地额外验证**：`OPENCODE_RS_REQUIRE_TS=1 bun run cargo test ...`（不跳过 TS 互操作测试）与 `bun run parity:machines`（刻意不放在 `package.json` 的 `test` 脚本中以免 turbo 并行拖慢 CI）[E: packages/cli-rs/AGENTS.md:26]。

## 设计动机与权衡

- **无 `unsafe` 与最小依赖**：根 `Cargo.toml` 强制 `unsafe_code = "deny"`，并用 `idna_adapter = "=1.0.0"` 桩替代 ICU4X（偏差 `A10-ascii-hosts`），`flate2` 用纯 Rust backend 避免 C 依赖与外部 `tar` 程序 [E: packages/cli-rs/Cargo.toml:12] [E: packages/cli-rs/Cargo.toml:52]。
- **单集成测试二进制**：`opencode-tui` 与 `opencode-tui-ui` 因静态链接 OpenTUI 库，各自收拢到单一 `tests/all/main.rs` 集成测试二进制以避免重复链接耗时 [E: packages/cli-rs/AGENTS.md:30]。
- **TS 与 RS 可并行混用**：`crates/local/src/jsonc.rs` 按字节保真移植了 `jsonc-parser` 语义，保证两个客户端读写同一 `cli.json`、`service.json` 与 `prompt-stash.jsonl` 时不破坏注释与排版 [E: packages/cli-rs/docs/architecture.md:116]。

## Gotcha

- 在仓根目录运行 `cargo` 不会读取 `packages/cli-rs/.cargo/config.toml` 或触发 OpenTUI 原生库下载，必须经 `bun run --cwd packages/cli-rs cargo ...` 执行 [E: packages/cli-rs/AGENTS.md:8]。
- 与 TypeScript `flexGrow` 对应的 OpenTUI Rust 布局必须写 `grow().basis(Length::Auto)`；单独写 `grow()` 会把 basis 置 `0` 导致布局偏差 [E: packages/cli-rs/AGENTS.md:42]。
- `opencode-tui-ui` 的 tree-sitter `grammars` feature 未静态链接 Kotlin、OCaml、F# 与 Swift（见偏差 `H06-highlight-queries.md`）[E: packages/cli-rs/docs/architecture.md:145]。
- `packages/cli-rs` 的 `opencode-native` 尚未发布到正式发行渠道，任何与 TS 行为的刻意差异都必须在 `parity/deviations/` 中建档，否则 parity 测试直接失败 [E: packages/cli-rs/README.md:4] [E: packages/cli-rs/AGENTS.md:36]。

## Sources

- `packages/cli-rs/Cargo.toml`
- `packages/cli-rs/AGENTS.md`
- `packages/cli-rs/README.md`
- `packages/cli-rs/docs/architecture.md`
- `packages/cli-rs/docs/plugins.md`
- `packages/cli-rs/docs/testing.md`
- `packages/cli-rs/crates/cli/Cargo.toml`
- `packages/cli-rs/crates/cli/src/main.rs`
- `packages/cli-rs/crates/cli/src/commands/mod.rs`
- `packages/cli-rs/crates/service/src/connect.rs`
- `packages/cli-rs/crates/service/src/ensure.rs`
- `packages/cli-rs/crates/service/src/ts_command.rs`
- `packages/cli-rs/crates/store/src/lib.rs`
- `packages/cli-rs/crates/plugin-abi/src/lib.rs`
- `packages/cli-rs/crates/plugin/Cargo.toml`
- `packages/cli-rs/crates/plugin/src/lib.rs`
- `packages/cli-rs/crates/tui/src/app.rs`

## 相关

- [tui.architecture](./architecture.md)
- [tui.sync-store](./sync-store.md)
- [tui.theming](./theming.md)
- [tui.keybindings](./keybindings.md)
- [tui.feature-plugins](./feature-plugins.md)
- [tui.runtime-hosting](./runtime-hosting.md)
- [clients.rich-renderers](../clients/rich-renderers.md)
- [infra.ci-workflows](../infra/ci-workflows.md)
- [ref.package-index](../../reference/package-index.md)
