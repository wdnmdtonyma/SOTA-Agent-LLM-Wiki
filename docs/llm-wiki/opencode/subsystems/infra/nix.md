---
id: infra.nix
title: Nix Flake 构建与桌面端打包
kind: subsystem
tier: T2
v: na
source:
  - flake.nix
  - nix/opencode.nix
  - nix/desktop.nix
  - nix/node_modules.nix
  - nix/hashes.json
symbols:
  - devShells
  - overlays.default
  - packages.opencode
  - packages.desktop
  - packages.opencode-desktop
  - node_modules_updater
related:
  - infra.build-monorepo
  - infra.native-binary-release
  - infra.ci-workflows
  - clients.desktop
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `flake.nix` 与 `nix/` 为 `aarch64-linux`、`x86_64-linux`、`aarch64-darwin` 三个平台提供 OpenCode CLI 与 OpenCode (Rune) 桌面端的可复现 Nix 构建、开发 shell 与 overlay，并借助 `nix/hashes.json` 管理固定输出推导式（FOD）哈希。

## 能回答的问题

- `flake.nix` 支持哪些系统架构，导出了哪些 package、overlay 与 devShell？
- `nix/opencode.nix` 为什么在离线构建中传递 `--skip-web-ui`？
- `nix/node_modules.nix` 如何构建 Bun 依赖并排除 `packages/desktop`？
- `nix/desktop.nix` 如何从 Rust 构建脚本中读取 Ghostty-VT 与 Zig 版本以预取源码？

## Flake 输出总览（`flake.nix`）

`flake.nix` 跟踪 `nixpkgs-unstable`，面向 3 个目标平台：`aarch64-linux`、`x86_64-linux`、`aarch64-darwin` [E: flake.nix:5] [E: flake.nix:11]：

- **`devShells.default`**：预装 `bun`、`nodejs`、`pkg-config`、`openssl`、`git`，在 Linux 上补充 `stdenv.cc.cc` 的 `LD_LIBRARY_PATH` 以支持 `@parcel/watcher` 原生绑定 [E: flake.nix:20] [E: flake.nix:30]。
- **`overlays.default`**：暴露 `opencode`（CLI）与 `opencode-desktop`（Rune 桌面端） [E: flake.nix:36] [E: flake.nix:45] [E: flake.nix:48]。
- **`packages.<system>`**：导出 `default`（同 `opencode`）、`opencode`、`desktop`、`opencode-desktop` 与 `node_modules_updater`（传入 `lib.fakeHash` 触发报错揭示新哈希） [E: flake.nix:62] [E: flake.nix:69] [E: flake.nix:72]。

## `nix/node_modules.nix`：固定输出依赖树

`opencode-node_modules` 是一个 recursive SHA-256 FOD，哈希按平台保存在 `nix/hashes.json` [E: nix/node_modules.nix:8] [E: nix/node_modules.nix:78]：

- `fileset` 显式剔除 `packages/desktop`，仅纳入其余 JS/TS 包、`services`、`bun.lock`、`package.json`、`patches`、`install`、`.github/TEAM_MEMBERS`（`@opencode/script` 需要）及 `script` [E: nix/node_modules.nix:28] [E: nix/node_modules.nix:34]。
- 仅运行 `bun install --filter './' --filter './packages/cli' --frozen-lockfile --ignore-scripts`，再依次调用 `nix/scripts/canonicalize-node-modules.ts` 与 `normalize-bun-binaries.ts` 保证可复现性 [E: nix/node_modules.nix:52] [E: nix/node_modules.nix:59] [E: nix/node_modules.nix:60]。

## `nix/opencode.nix`：无头 CLI 构建

`nix/opencode.nix` 在离线沙箱中打包 `packages/cli`：

1. 将 `packages/script/src/index.ts` 中对 Bun 版本的硬报错降级为 `console.warn` [E: nix/opencode.nix:34]。
2. 通过 `env.MODELS_DEV_API_JSON` 注入 `models-dev` 包产物，并设置 `OPENCODE_DISABLE_MODELS_FETCH = true` [E: nix/opencode.nix:49] [E: nix/opencode.nix:50]。
3. 执行 `bun --bun ./script/build.ts --single --skip-install --skip-ripgrep --skip-web-ui`，当前产出无内嵌 Web UI 的 headless CLI [E: nix/opencode.nix:60]。
4. 使用 `wrapProgram` 补充 `ripgrep`（macOS 加 `sysctl`）和 Linux 下的 `wayland`、`stdenv.cc.cc` 动态库路径，同时创建 `opencode2` 软链接并生成 bash/zsh/fish 补全（改用全局 `--completions` 旗标） [E: nix/opencode.nix:71] [E: nix/opencode.nix:84] [E: nix/opencode.nix:93]。

## `nix/desktop.nix`：Rune 桌面端打包

`nix/desktop.nix` 直接用 Nix 表达式解析 `packages/desktop/crates/terminal/build_support.rs` 与 `build.rs` 中的 `GHOSTTY_VERSION`、`GHOSTTY_TARBALL_URL`、`GHOSTTY_TARBALL_SHA256`、`ZIG_VERSION` 与 `AROCC_GITHUB`，以保证 Nix 预取的 Ghostty-VT/Zig tarball 与 Cargo 构建脚本严格同步 [E: nix/desktop.nix:63] [E: nix/desktop.nix:83] [E: nix/desktop.nix:86]。

其 `desktopHashes` 从 `nix/hashes.json` 读取，对应的 FOD 更新推导式挂在 `desktop.passthru.updaters` 下以保持 `packages.<system>` 顶层扁平 [E: flake.nix:69] [E: nix/desktop.nix:49]。哈希刷新与校验分别由 `.github/workflows/bot-nix-hashes.yml` 与 `check-nix.yml` 维护。

## Gotcha

- `nix/opencode.nix` 暂时传了 `--skip-web-ui`，因为目前尚无单独构建 `packages/desktop/apps/web` wasm 包的 Nix derivation [E: nix/opencode.nix:60]。
- `packages/cli` 的 `completion` 子命令在 2.x 中已改为全局 `--completions` 旗标，Nix `postInstall` 依此生成三套 shell 补全 [E: nix/opencode.nix:93]。

## Sources

- `flake.nix`
- `nix/opencode.nix`
- `nix/desktop.nix`
- `nix/node_modules.nix`
- `nix/hashes.json`

## 相关

- [构建与 Monorepo](build-monorepo.md)
- [原生二进制与发布](native-binary-release.md)
- [CI 工作流](ci-workflows.md)
- [OpenCode (Rune) 桌面与 WebGPU 客户端](../clients/desktop.md)
