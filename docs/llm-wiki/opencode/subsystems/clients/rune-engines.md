---
id: clients.rune-engines
title: Rune 进程外 Sidecar 引擎（Browser 与 Office）
kind: subsystem
tier: T2
v: na
source:
  - packages/desktop/Cargo.toml
  - packages/desktop/apps/browser-engine/Cargo.toml
  - packages/desktop/apps/browser-engine/src/main.rs
  - packages/desktop/apps/browser-engine/src/lib.rs
  - packages/desktop/apps/office-engine/Cargo.toml
  - packages/desktop/apps/office-engine/src/main.rs
  - packages/desktop/crates/browser-pane/src/lib.rs
  - packages/desktop/crates/browser-pane/src/installer.rs
  - packages/desktop/crates/browser-pane/src/source.rs
  - packages/desktop/crates/browser-extensions/src/lib.rs
  - packages/desktop/crates/browser-policy/src/lib.rs
  - packages/desktop/crates/office-protocol/src/lib.rs
  - packages/desktop/crates/office-preview/src/lib.rs
  - packages/desktop/features/office/src/lib.rs
  - packages/desktop/features/office/src/engine/installer.rs
symbols:
  - opencode-browser-engine
  - opencode-office-engine
  - browser-pane
  - browser-extensions
  - browser-policy
  - office-protocol
  - office-preview
  - ENGINE_REVISION
  - OFFICE_ENGINE_REVISION
  - PROTOCOL_VERSION
  - Refusal
  - StoredExtension
related:
  - clients.desktop
  - clients.rune-crates
  - clients.rune-features-plugins
  - tool.browser
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 为保持 `OpenCode (Rune)` 主应用体积小且免于链接 C++/CEF 与 BetterOffice 重依赖，浏览器渲染与 Office 文档预览被拆成两个排除出 root Cargo workspace 的进程外 sidecar：`apps/browser-engine`（CEF）与 `apps/office-engine`（BetterOffice + Vello），分别通过共享策略/协议 crate 与桌面端通信。

## 能回答的问题

- `apps/browser-engine` 与 `apps/office-engine` 为什么被排除在 `packages/desktop/Cargo.toml` workspace 之外？
- Browser sidecar 如何传输 GPU 帧、校验来源信任、并利用 `browser-policy` 与 `browser-extensions` 收紧安全边界？
- Office sidecar 如何在不重装的情况下跨桌面端版本升级生存？
- `ENGINE_REVISION` 与 `OFFICE_ENGINE_REVISION` 分别是什么值，如何与 guardrails 联动？

## 排除出主 Workspace 的边界

`packages/desktop/Cargo.toml` 明确将 `apps/browser-engine`、`apps/office-engine` 与 `crates/office-preview` 排除在 workspace members 之外 [E: packages/desktop/Cargo.toml:81]。主应用仅按需通过 `opencode.ai/update` 或遗留索引懒下载对应平台的 sidecar 归档，校验信任规则后运行 [E: packages/desktop/crates/browser-pane/src/source.rs:53] [E: packages/desktop/features/office/src/lib.rs:22]。

## Browser Engine Sidecar

### 进程与依赖构成

| 组件 | 路径 | 职责与核心约束 |
| --- | --- | --- |
| Sidecar 进程 | `apps/browser-engine`（`opencode-browser-engine`） | 同时输出 `rlib`/`cdylib`、`opencode-browser-engine` 与 `opencode-browser-engine-helper`；固定 `cef = "=158.1.0"` 与 `cef-dll-sys = "=158.1.0"` [E: packages/desktop/apps/browser-engine/Cargo.toml:2] [E: packages/desktop/apps/browser-engine/Cargo.toml:24] |
| 宿主客户端 | `crates/browser-pane` | 纯 Rust Rune 客户端（`engine` feature 控制 sidecar 启动）；维护 `ENGINE_REVISION = 76` 与下载体积提示（Windows 142 MB / Linux 131 MB / macOS 128 MB），支持拆分包 `<os>-<arch>-cef` 与 `<os>-<arch>-wrapper` 独立更新 [E: packages/desktop/crates/browser-pane/src/installer.rs:26] [E: packages/desktop/crates/browser-pane/src/installer.rs:41] [E: packages/desktop/crates/browser-pane/src/source.rs:12] |
| 共享安全策略 | `crates/browser-policy` | 桌面端与 sidecar 共用的 URL 规则、工作区 `file://` 物理禁闭（防范 symlink/junction 逃逸）、本地路径校验、下载安全与 22 方法 CDP 白名单；定义 `Refusal` 枚举 [E: packages/desktop/crates/browser-policy/src/lib.rs:16] [E: packages/desktop/crates/browser-policy/src/lib.rs:57] |
| 扩展管理器 | `crates/browser-extensions` | 纯 Rust（`#![forbid(unsafe_code)]`）MV3 扩展验证器：CRX3 RSA-SHA256/ECDSA-P256-SHA256 验签、防 ZIP64/符号链接/Windows 设备名的安全解压、SHA-256 树摘要、权限审查与 `StoredExtension` 持久化 [E: packages/desktop/crates/browser-extensions/src/lib.rs:15] [E: packages/desktop/crates/browser-extensions/src/lib.rs:59] |

### 通信与帧传输机制

- **控制通道**：监听私有 Unix domain socket（Windows 亦用 `AF_UNIX`），文件名为 `browser-r{ENGINE_REVISION}-{uid}-{exe_tag}.sock`，保证不同安装与修订号互不串连 [E: packages/desktop/crates/browser-pane/src/installer.rs:740]。采用 `external_message_pump` 无轮询等待事件，UI 热重载提供 15s 重连宽限，0 标签空闲 300s 后退出 [E: packages/desktop/apps/browser-engine/src/lib.rs:10]。
- **零拷贝 GPU 帧**：macOS 通过 Mach port pipe 传递 2× Retina `IOSurface`，Windows 传递命名 D3D11 共享纹理，Linux 经 socket fd 传递 `dmabuf` 并保留 BGRA CPU 回退 [E: packages/desktop/crates/browser-pane/src/lib.rs:18]。
- **信任规则**：编译期环境变量 `OPENCODE_BROWSER_ENGINE_SOURCE`、`OPENCODE_BROWSER_ENGINE_TRUST`（`publisher:<name>`、`sha256:<hex>` 或 `local`）与 `OPENCODE_BROWSER_CEF_TRUST` 共同控制归档校验；归档上限 512 MiB，支持向后最多回溯 16 个历史 manifest [E: packages/desktop/crates/browser-pane/src/source.rs:24] [E: packages/desktop/crates/browser-pane/src/source.rs:32] [E: packages/desktop/crates/browser-pane/src/source.rs:48]。

> 源码差异提示：`apps/browser-engine/Cargo.toml` 固定 `cef = "=158.1.0"`，但 `apps/browser-engine/src/lib.rs`、`crates/browser-extensions/src/lib.rs` 与 `features/browser/src/lib.rs` 的文档注释仍保留 “CEF 156” 描述 [E: packages/desktop/apps/browser-engine/Cargo.toml:24] `[U]`。

## Office Engine Sidecar

| 组件 | 路径 | 职责与核心约束 |
| --- | --- | --- |
| Sidecar 二进制 | `apps/office-engine`（`opencode-office-engine` `0.5.1`） | 独立 BetterOffice + Vello 进程（`--version`、`--self-check`、`--stdio`），启用 `unsafe_code = "deny"` 并 patch `yrs` 至 `openooxml/y-crdt` 分叉；release profile 使用 `opt-level = "s"` + `lto = "thin"` [E: packages/desktop/apps/office-engine/Cargo.toml:3] [E: packages/desktop/apps/office-engine/Cargo.toml:57] [E: packages/desktop/apps/office-engine/Cargo.toml:68] [E: packages/desktop/apps/office-engine/src/main.rs:27] |
| 布局与向量引擎 | `crates/office-preview`（`0.1.0`） | `#![forbid(unsafe_code)]`，使用 BetterOffice 解析 `.docx`/`.xlsx`/`.pptx`（`Kind::of`）并产出 Vello 矢量场景；每文档独占线程以隔离测量字体状态 [E: packages/desktop/crates/office-preview/src/lib.rs:10] [E: packages/desktop/crates/office-preview/src/lib.rs:36] [E: packages/desktop/crates/office-preview/src/lib.rs:69] |
| 协议 crate | `crates/office-protocol`（`0.1.0`） | 跨桌面更新保持二进制无关的 stdio JSON + 原始字节帧协议：`PROTOCOL_VERSION = 1`，单帧 JSON 上限 16 MiB、二进制上限 512 MiB，含 `gpu`（`GpuLaneOffer` 等）与 `links` 模块；仅 macOS 放宽至 `deny(unsafe_code)`（Mach IPC） [E: packages/desktop/crates/office-protocol/src/lib.rs:8] [E: packages/desktop/crates/office-protocol/src/lib.rs:33] [E: packages/desktop/crates/office-protocol/src/lib.rs:36] [E: packages/desktop/crates/office-protocol/src/lib.rs:38] |
| 桌面宿主 | `features/office` | 维护 `OFFICE_ENGINE_REVISION = 15`，负责按需下载、管理 sidecar 生命周期并把渲染好的 RGBA8 位图上传至 WGPU `OfficeCompositor` [E: packages/desktop/features/office/src/engine/installer.rs:22] [E: packages/desktop/features/office/src/lib.rs:22] |

## 修订号 Guardrails 与 Gotcha

- **修订号联动**：`scripts/guardrails/engine-revision.mjs` 与 `office-engine-revision.mjs` 分别检查 `scripts/guardrails/engine-inputs.txt` 与 `office-engine-inputs.txt` 列出路径的改动，若未同步递增 `ENGINE_REVISION` 或 `OFFICE_ENGINE_REVISION` 则门禁失败 [E: packages/desktop/scripts/guardrails/run.mjs:30] [E: packages/desktop/scripts/guardrails/run.mjs:31]。
- **独立输出线程防死锁**：`opencode-office-engine` 将 stdout 写入放在独立 `office-stdout` 线程中；遇到超限 `Response::Copied` 会降级返回错误字符串，管道断开时退出进程避免宿主挂起 [E: packages/desktop/apps/office-engine/src/main.rs:85] [E: packages/desktop/apps/office-engine/src/main.rs:94]。
- **Windows CEF 启动器**：Windows 上实际分发的 `opencode-browser-engine.exe` 是重命名后的 CEF `bootstrap.exe`，它加载 `opencode-browser-engine.dll` 并调用带沙箱信息的 `RunWinMain`；`apps/browser-engine/src/main.rs` 主要服务于 macOS 与 Linux [E: packages/desktop/apps/browser-engine/src/main.rs:4] [E: packages/desktop/apps/browser-engine/src/main.rs:6]。
- **CI 独立构建**：两个 sidecar 由 `.github/workflows/_build-engines.yml` 独立构建，桌面端构建不会拉取 CEF 或 BetterOffice。

## Sources

- `packages/desktop/Cargo.toml`
- `packages/desktop/apps/browser-engine/Cargo.toml`
- `packages/desktop/apps/browser-engine/src/main.rs`
- `packages/desktop/apps/browser-engine/src/lib.rs`
- `packages/desktop/apps/office-engine/Cargo.toml`
- `packages/desktop/apps/office-engine/src/main.rs`
- `packages/desktop/crates/browser-pane/src/lib.rs`
- `packages/desktop/crates/browser-pane/src/installer.rs`
- `packages/desktop/crates/browser-pane/src/source.rs`
- `packages/desktop/crates/browser-extensions/src/lib.rs`
- `packages/desktop/crates/browser-policy/src/lib.rs`
- `packages/desktop/crates/office-protocol/src/lib.rs`
- `packages/desktop/crates/office-preview/src/lib.rs`
- `packages/desktop/features/office/src/lib.rs`
- `packages/desktop/features/office/src/engine/installer.rs`
- `packages/desktop/scripts/guardrails/run.mjs`

## 相关

- [OpenCode (Rune) 桌面与 WebGPU 客户端](desktop.md)
- [Rune Tier-3 共享 Crates](rune-crates.md)
- [Rune Feature 与插件](rune-features-plugins.md)
- [Browser 工具](../../surface/tools/browser.md)
