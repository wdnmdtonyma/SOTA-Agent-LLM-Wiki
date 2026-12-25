---
id: peripheral.process-daemon
title: 持久化 PTY 守护进程（`packages/process-daemon` / `@opencode/pty`）
kind: subsystem
tier: T2
v: na
source:
  - packages/process-daemon/README.md
  - packages/process-daemon/Cargo.toml
  - packages/process-daemon/rust-toolchain.toml
  - packages/process-daemon/src/protocol.rs
  - packages/process-daemon/npm/package.json
symbols:
  - opencode-pty
  - "@opencode/pty"
  - PROTOCOL_VERSION
  - FEATURES
  - MAX_FRAME_BYTES
  - AttachmentRole
related:
  - execution.pty
  - infra.ci-workflows
  - infra.native-binary-release
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/process-daemon/` 是从 `anomalyco/opencode-pty`（v0.3.1）迁入 monorepo 的 Rust 后台 PTY 守护进程（`opencode-pty` `0.6.1`，协议版本 `9`）及其 npm 分发壳 `@opencode/pty`，基于 `portable-pty` 与 `libghostty-vt` 为 OpenCode 提供隔离线程、可无损交接（handoff）的持久化终端服务。

## 能回答的问题

- `opencode-pty` 为什么采用独立守护进程并引入 `libghostty-vt`？
- 所有权（`own`）与热交接（`prepare_handoff`）协议如何避免宿主重启时误杀终端？
- Unix socket 与 Windows named pipe 在本地传输边界上如何保障安全与唤醒？
- `npm/` 目录如何通过 `optionalDependencies` 分发 8 个平台的预编译二进制？

## 包结构与技术栈

- **Rust crate（`packages/process-daemon/Cargo.toml`）**：包名 `opencode-pty` `0.6.1`，`edition = "2024"`、`rust-toolchain.toml` 固定 Rust `1.90.0`，`links = "ghostty-vt"` [E: packages/process-daemon/Cargo.toml:2] [E: packages/process-daemon/Cargo.toml:3] [E: packages/process-daemon/Cargo.toml:9] [E: packages/process-daemon/rust-toolchain.toml:2]。核心依赖 `portable-pty` `0.9.0`、`crossbeam-channel`、`fs2`、`serde`/`serde_json`、`shell-words` [E: packages/process-daemon/Cargo.toml:14] [E: packages/process-daemon/Cargo.toml:16]。
- **Release 构建配置**：`codegen-units = 1`、`lto = "thin"`、`strip = "symbols"` [E: packages/process-daemon/Cargo.toml:45] [E: packages/process-daemon/Cargo.toml:46] [E: packages/process-daemon/Cargo.toml:47]。
- **模块布局（`src/`）**：`client.rs`、`daemon/{control,server,sweep,unix,windows}.rs`、`ghostty/{effects,ffi,mod}.rs`、`ownership.rs`、`protocol.rs`、`service/{pipe,windows}.rs`、`transport/{mod,retained,unix,windows}.rs`、`musl.rs`。
- **npm 壳（`packages/process-daemon/npm/`）**：发布包名 `@opencode/pty` `0.6.1`（bin 为 `opencode-pty`），通过 `optionalDependencies` 挂载 8 个平台子包：`darwin-{arm64,x64}`、`linux-{arm64,x64}-{gnu,musl}`、`win32-{arm64,x64}` [E: packages/process-daemon/npm/package.json:2] [E: packages/process-daemon/npm/package.json:17] [E: packages/process-daemon/npm/package.json:25] [E: packages/process-daemon/npm/package.json:33]。

## 协议 9 与所有权/热交接模型

`packages/process-daemon/src/protocol.rs` 固定 `PROTOCOL_VERSION = 9`、`MAX_FRAME_BYTES = 8 * 1024 * 1024`（8 MiB），并定义 `FEATURES` 与 `AttachmentRole` [E: packages/process-daemon/src/protocol.rs:12] [E: packages/process-daemon/src/protocol.rs:15] [E: packages/process-daemon/src/protocol.rs:20] [E: packages/process-daemon/src/protocol.rs:25]。

据 `packages/process-daemon/README.md`，守护进程启动后（`opencode-pty daemon --name NAME [--runtime-dir DIR]`）：

1. **5 秒认领窗口**：服务端必须在 5 秒内携带私有注册文件（`service.json`）中的 `token` 与 `instance_id` 发送 `{"op":"own","instance_id":"..."}`，该连接保持打开作为唯一 owner。
2. **热交接（`prepare_handoff`）**：owner 断开默认会停止守护进程及其所有终端；若需重启交接，先发 `prepare_handoff` 获取 120 秒有效的一次性 `ticket`（窗口内重复调用返回同一票据）。新进程携票据调用 `own` 原子接管后，旧连接即失去控制权且断开不影响新 owner。
3. **运行时目录与清理**：默认运行时目录 `${XDG_STATE_HOME:-~/.local/state}/opencode/pty/<NAME>`（存 `service.json` 与 `service.lock`）；停止时清理自身目录，启动时回收超过 10 分钟的遗留兄弟目录。

## 跨平台本地传输（`src/transport/`）

- **Unix**：socket 默认落在 `/tmp/opencode-pty-<uid>/`（可用绝对路径环境变量 `OPENCODE_PTY_SOCKET_DIR` 覆盖，强制权限 `0700` 与属主/符号链接检查）；主循环阻塞在 `poll(2)` 监听 listener 与私有 wake socket pair 上，并保留 half-close 防止 macOS 丢弃订阅末尾帧。
- **Windows**：使用当前用户 ACL、独占首实例并拒绝远端客户端的命名管道 `\\.\pipe\opencode-pty-<instance_id>`，单次重叠读写上限 64 KiB，当前以 25 ms 轮询 accept。

## Gotcha

- 该 crate 独立维护自己的 `Cargo.lock` 与 `rust-toolchain.toml`（`1.90.0`），CI 检查与发布分别走 `.github/workflows/check-process-daemon.yml` 与 `release-process-daemon.yml`。
- `packages/cli` 依赖 `@opencode/pty` `0.6.1`，与 `packages/process-daemon/npm/package.json` 版本同步 [E: packages/cli/package.json:37] [E: packages/process-daemon/npm/package.json:3]。

## Sources

- `packages/process-daemon/README.md`
- `packages/process-daemon/Cargo.toml`
- `packages/process-daemon/rust-toolchain.toml`
- `packages/process-daemon/src/protocol.rs`
- `packages/process-daemon/npm/package.json`
- `packages/cli/package.json`

## 相关

- [PTY 执行子系统](../execution/pty.md)
- [CI 工作流](../infra/ci-workflows.md)
- [原生二进制与发布](../infra/native-binary-release.md)
