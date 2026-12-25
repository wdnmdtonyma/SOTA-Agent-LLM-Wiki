---
id: infra.native-binary-release
title: 原生二进制构建、Rune Web 内嵌与发布流水线
kind: subsystem
tier: T2
v: na
source:
  - packages/cli/package.json
  - packages/cli/script/build.ts
  - packages/cli/script/build-node.ts
  - packages/cli/script/app-assets.ts
  - script/pack.ts
  - install
  - .github/release/README.md
  - .github/workflows/release.yml
symbols:
  - "@opencode/cli"
  - buildAppArchive
  - allTargets
  - appAssetsPlugin
  - pluginRuntimePlugin
  - Script
related:
  - infra.build-monorepo
  - infra.ci-workflows
  - infra.nix
  - clients.desktop
  - persistence.installation
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本节点描述 `@opencode/cli` 的 12 目标原生单文件构建（并内嵌 Brotli 压缩的 Rune Web 浏览器包）、Node SEA 构建、`script/pack.ts` 全量 npm 打包、`install` 一键安装脚本，以及 `.github/release/` 发布编排。

## 能回答的问题

- `packages/cli/script/build.ts` 如何把 `packages/desktop/target/web` 的 Rune Web 产物打包进 `opencode` 单文件二进制？
- `build.ts` 支持哪 12 个平台/架构/ABI 目标，以及如何处理 Bun 1.4.4 的 musl 依赖？
- `script/pack.ts` 按什么顺序将 15 个 npm 包同步版本号并打包？
- `install` 脚本如何下载安装二进制、支持 Rosetta 2 检测与本地 `--binary` 覆盖？
- `.github/release/` 与 `release.yml` 如何协作完成签名、校验、增量补丁与多渠道分发？

## `@opencode/cli` 原生构建（`packages/cli/script/build.ts`）

`@opencode/cli`（版本 `2.6.7`，二进制入口 `opencode` / `opencode2`）的 `build` 脚本调用 `packages/cli/script/build.ts` [E: packages/cli/package.json:3] [E: packages/cli/package.json:7] [E: packages/cli/package.json:19]。

### 12 目标矩阵（`allTargets`）

`allTargets` 覆盖 Linux（glibc / musl × arm64 / x64 / x64-baseline）、macOS（arm64 / x64 / x64-baseline）和 Windows（arm64 / x64 / x64-baseline），共 **12 个构建目标** [E: packages/cli/script/build.ts:43] [E: packages/cli/script/build.ts:49]。支持 `--single`、`--baseline`、`OPENCODE_TARGET`、`--skip-install`、`--skip-web-ui`、`--skip-ripgrep` 与 `--outdir=` [E: packages/cli/script/build.ts:24] [E: packages/cli/script/build.ts:31] [E: packages/cli/script/build.ts:37]。

由于 Bun 1.4.4 默认跳过异种 libc 的原生包，非 `--skip-install` 时脚本会显式安装全平台 `@opentui/core` 与 `@opencode/pty` [E: packages/cli/script/build.ts:77] [E: packages/cli/script/build.ts:78]。

### 内嵌 Rune Web Bundle（`app-assets.ts`）

`buildAppArchive` 负责将 Rune Web 构建输出（默认 `packages/desktop/target/web`，可用 `OPENCODE_WEB_DIR` 覆盖）打包为 `virtual:opencode-app-assets` 模块 [E: packages/cli/script/app-assets.ts:8] [E: packages/cli/script/app-assets.ts:13] [E: packages/cli/script/build.ts:84]：

1. 校验 `index.html`、`boot.js`、`app.js`、`app_bg.wasm` 四个必需文件均存在；传 `--skip-web-ui`（例如 Nix 无头构建）时编码为空归档 [E: packages/cli/script/app-assets.ts:9] [E: packages/cli/script/app-assets.ts:12] [E: packages/cli/script/app-assets.ts:20]。
2. 过滤 `.br`、`.map` 与 `SHA256SUMS` 避免双重压缩 [E: packages/cli/script/app-assets.ts:31]。
3. 对每个文件独立执行 Brotli 压缩（`channel === "latest"` 用质量 11，其余渠道用质量 6），让服务端仅按需解压浏览器请求到的资产 [E: packages/cli/script/app-assets.ts:36] [E: packages/cli/script/app-assets.ts:47]。
4. `build.ts` 将归档写入 `.cache/bun-app-archive.bin`，并通过 `import archive ... with { type: "file" }` 原始嵌入二进制，避免字符串编码膨胀 [E: packages/cli/script/build.ts:79] [E: packages/cli/script/build.ts:92]。

此外，`pluginRuntimePlugin` 将运行时模块表静态注入 `plugin/src/runtime-modules.ts`，并把 Scalar/Swagger UI 静态资源替换为轻量提示桩 [E: packages/cli/script/build.ts:108] [E: packages/cli/script/build.ts:115]。

### Node SEA 构建（`build-node.ts`）

`packages/cli/script/build-node.ts` 固定 `NODE_VERSION = "26.4.0"`，复用 `buildAppArchive` 打包并输出 Node.js 单可执行应用产物（支持 `--bundle-only`、`--single`、`--skip-install`、`--skip-web-ui`、`--app-archive-only`） [E: packages/cli/script/build-node.ts:20] [E: packages/cli/script/build-node.ts:30]。

## 全量 npm 打包（`script/pack.ts`）

根 `script/pack.ts` 先清空 `dist/npm` 与 `dist/archives`，将仓内所有非 `node_modules`/`dist` 的 `package.json` 版本号统一替换为 `Script.version`，再执行 `bun install`，随后按依赖顺序依次打包 **15 个** npm 包 [E: script/pack.ts:14] [E: script/pack.ts:17] [E: script/pack.ts:24]：

`schema` → `codemode` → `theme` → `ai` → `util` → `protocol` → `client` → `plugin` → `plugin-browser` → `core` → `simulation` → `server` → `sdk` → `ui` → `cli` [E: script/pack.ts:26] [E: script/pack.ts:42]。

## 安装脚本（`install`）

根 `install` 脚本将二进制安装至 `$HOME/.opencode/bin`，支持 `--version`/`VERSION`、`--binary`（跳过下载使用本地文件）和 `--no-modify-path` [E: install:19] [E: install:70] [E: install:74]。在 macOS `x64` 上会检查 `sysctl.proc_translated`，处于 Rosetta 2 转译时自动切换到 `arm64` [E: install:97] [E: install:98] [E: install:100]。

## 发布流水线（`.github/release/` 与 `release.yml`）

`.github/workflows/release.yml`（1,630 行）由 `schedule` 与 `workflow_dispatch` 触发，串联 `plan` → `verify` / `verify-cli-rs` → `plan-engines` → `tag` → `models-catalog` → `build-windows-helpers` / `build-web` / `build-cli` / `build-node` / `build-engines` / `build-desktop-{macos,windows,linux}` → 各平台签名（`sign-*`）→ `pack-windows` / `verify-desktop` / `desktop-deltas` → `publish-{docker,cli,engines,desktop,homebrew,aur}` 等阶段 [E: .github/workflows/release.yml:15] [E: .github/workflows/release.yml:67] [E: .github/workflows/release.yml:1227]。

`.github/release/` 收拢了可独立审计的发布脚本：签名（`sign-cli-macos.sh`、`sign-macos-bundle.sh`、`sign-windows-archive.ps1`）、增量补丁（`generate-desktop-deltas.sh`）、校验（`verify-artifacts.sh`、`verify-engine-runtime.sh`、`verify-signatures-windows.sh`）、渠道发布（`publish-{npm,cli,desktop,docker,homebrew,aur,process-daemon,github-release,discord}.sh`）以及 5 个服务部署脚本（`deploy-{data,files,legacy,site,update}.sh`）。

## Gotcha

- 若直接运行 `packages/cli/script/build.ts` 而未提前构建 `packages/desktop/target/web`（也没有传 `--skip-web-ui` 或设置 `OPENCODE_WEB_DIR`），`buildAppArchive` 会立即报错退出 [E: packages/cli/script/app-assets.ts:15]。
- `script/pack.ts` 会原地重写工作树中所有 `package.json` 的 `"version"` 字段，切勿在未准备好的本地分支直接执行 [E: script/pack.ts:22]。

## Sources

- `packages/cli/package.json`
- `packages/cli/script/build.ts`
- `packages/cli/script/build-node.ts`
- `packages/cli/script/app-assets.ts`
- `script/pack.ts`
- `install`
- `.github/release/README.md`
- `.github/workflows/release.yml`

## 相关

- [构建与 Monorepo](build-monorepo.md)
- [CI 工作流](ci-workflows.md)
- [Nix 构建](nix.md)
- [OpenCode (Rune) 桌面与 WebGPU 客户端](../clients/desktop.md)
- [安装与升级](../persistence/installation.md)
