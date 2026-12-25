---
id: persistence.installation
title: 安装、版本、升级、卸载与更新服务（Updater / install / services/update）
kind: subsystem
tier: T2
v: v2
source:
  - packages/cli/src/version.ts
  - packages/cli/src/commands/handlers/upgrade.ts
  - packages/cli/src/commands/handlers/uninstall.ts
  - packages/cli/src/services/updater.ts
  - packages/cli/src/services/updater-action.ts
  - install
  - services/update/src/index.ts
  - services/update/README.md
symbols:
  - OPENCODE_VERSION
  - OPENCODE_CHANNEL
  - OPENCODE_ARTIFACT
  - OPENCODE_HIGHLIGHTS
  - OPENCODE_LOCAL
  - Updater.Service
  - Updater.methods
  - Updater.UpgradeError
  - Updater.decodePolicy
  - action
  - parseReleaseVersion
related:
  - infra.native-binary-release
  - cli.commands
  - cli.lildax-framework
  - config.v2-schema
  - ref.env-vars
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的安装与升级链路由四部分组成：CLI 编译期版本常量（`version.ts`）、CLI 侧 `Updater.Service`（支持 8 种安装方式的探测/升级/卸载与 `Volta`/`mise` 托管识别）、根目录 `install` 脚本（`https://opencode.ai/v2/install`）以及 Cloudflare Worker 更新服务 `services/update`（分阶段灰度 rollout 与 `minimum` 最低兼容版本）。

## 能回答的问题

- `Updater.Service` 如何识别 `curl`、`brew`、`winget`、`npm`、`pnpm`、`bun`、`yarn`、`vp` 这 8 种安装方式以及 `Volta`/`mise` 托管安装？
- `opencode upgrade` 与自动更新如何从 `services/update` 获取目标版本，哪些策略和环境变量可以禁用更新？
- `opencode uninstall` 为何只删 `global.cache` 而不删 `global.data`/`config`/`state`？在 Windows 上如何处理正在运行的可执行文件？
- `services/update` 如何实现按 IP 哈希的灰度发布（rollout）与 `latest` 频道的 `minimum` 版本兜底？

## 职责边界

- CLI 层拥有完整的检测、检查、升级、卸载实现（`packages/cli/src/services/updater.ts` 与 `commands/handlers/{upgrade,uninstall}.ts`）；`packages/core/` 不再承担 CLI 自升级。
- `install` 脚本负责从 npm registry（默认 `https://registry.npmjs.org`）或本地 `--binary` 安装到 `$HOME/.opencode/bin` 并配置 shell `PATH` [E: install:5] [E: install:70] [E: install:201]。
- `services/update` 是运行在 `opencode.ai/update/*` 与 `dev.opencode.ai/update/*` 下的 Cloudflare Worker，存储于 D1，为 CLI 和桌面端提供版本选择与下载重定向 [E: services/update/src/index.ts:38]。打包与发布流水线见 [infra.native-binary-release](../infra/native-binary-release.md)。

## 编译期版本常量（`packages/cli/src/version.ts`）

- 依赖构建时注入的四个全局常量：`OPENCODE_VERSION`（回退 `"local"`）、`OPENCODE_CHANNEL`（回退 `"local"`）、`OPENCODE_ARTIFACT`（回退 `"cli"`）与 `OPENCODE_RELEASE_HIGHLIGHTS`（仅稳定版嵌入 JSON 数组，解码失败回退 `[]`） [E: packages/cli/src/version.ts:3]。
- `OPENCODE_LOCAL` 定义为 `channel === "local"`；源码运行环境下 `Updater.check` 返回 `unavailable` 而 `inspect` 直接跳过 [E: packages/cli/src/version.ts:28] [E: packages/cli/src/services/updater.ts:617] [E: packages/cli/src/services/updater.ts:670]。

## CLI `Updater.Service`

### 1. 安装方式与托管工具探测（`method()`）

`Updater.methods` 为 `["curl", "npm", "pnpm", "bun", "yarn", "vp", "brew", "winget"]` [E: packages/cli/src/services/updater.ts:14]。

1. 先对 `process.execPath` 取 `realPath`；定位 `package.json` 仅匹配 `/^@opencode(?:-ai)?\/cli(?:-node)?$/` 且 `bin` 指向当前可执行文件（或同目录 `opencode-server`）的包，避免把运行源码的 Bun/Node 本体误认作 npm 包 [E: packages/cli/src/services/updater.ts:148]。
2. **直判路径**：
   - 位于 `~/.opencode/bin/{opencode,opencode-server}[.exe]` → `"curl"` [E: packages/cli/src/services/updater.ts:231] [E: packages/cli/src/services/updater.ts:260]。
   - 包含 `/Cellar/{opencode,opencode-beta,opencode-v2}/` → `"brew"` [E: packages/cli/src/services/updater.ts:166] [E: packages/cli/src/services/updater.ts:261]。
   - 匹配 `/winget/packages/anomaly.opencode_/i` → `"winget"` [E: packages/cli/src/services/updater.ts:169] [E: packages/cli/src/services/updater.ts:262]。
   - 若位于 `tools/image/packages/`（Volta）或 `installs/npm-<name>/`（mise npm 后端），置 `installedOwner` 并让 `method()` 返回 `undefined`，由 `managed()` 提示用户用原工具升级（避免破坏其版本台账） [E: packages/cli/src/services/updater.ts:173] [E: packages/cli/src/services/updater.ts:263] [E: packages/cli/src/services/updater.ts:423]。
3. **包管理器并发探测**：对 `npm`、`pnpm`、`bun`、`yarn`、`vp` 并发执行全局列表查询（按路径特征排序优先命中）；`npm` 在 POSIX 上尽量锁定 owning `<prefix>/bin/npm` 并把 `<prefix>/bin` 放到 `PATH` 最前；`vp` 通过 JSON 解码校验包名匹配以防子串误报 [E: packages/cli/src/services/updater.ts:183] [E: packages/cli/src/services/updater.ts:211] [E: packages/cli/src/services/updater.ts:265]。

### 2. 版本查询与策略决策

- `release(method)` 请求 `https://opencode.ai/update/api/<channel>/<artifact>/<distribution>?current=<OPENCODE_VERSION>`（10 秒超时），`distribution` 在 `brew` 下为 `homebrew`、其余为 `npm`；但 Homebrew Core 公式 `"opencode"` 改查 `https://formulae.brew.sh/api/formula/opencode.json` [E: packages/cli/src/services/updater.ts:320]。
- `winget` 直接执行 `winget search --id Anomaly.OpenCode --exact --source winget ...` 解析版本列 [E: packages/cli/src/services/updater.ts:62] [E: packages/cli/src/services/updater.ts:379]。
- `decodePolicy` 从全局 `config.json`、`opencode.json`、`opencode.jsonc` 读取最后一个 `update`（或遗留 `autoupdate`），映射为 `"disable" | "notify" | "auto"`（默认 `"notify"`）；环境变量 `OPENCODE_DISABLE_AUTOUPDATE=1|true` 也会关闭自动检查 [E: packages/cli/src/services/updater.ts:127] [E: packages/cli/src/services/updater.ts:199] [E: packages/cli/src/services/updater.ts:617]。
- `action(current, latest, policy)` 用 `parseReleaseVersion` 做安全版本解析（长度 ≤ 256、分量 ≤ `9007199254740991`、禁止前导零），若版本相同或策略为 `disable` 则返回 `"none"`，否则返回 `policy` [E: packages/cli/src/services/updater-action.ts:4]。

### 3. 升级执行（`upgrade`）与 CLI 命令

- **跨进程锁**：升级全程持有 `EffectFlock` 锁 `"cli-upgrade"`（等待超时 15 分钟） [E: packages/cli/src/services/updater.ts:522]。
- **Windows 运行中替换**：通过 `RetainedImage.retain` 在 `global.cache`（卸载时为 `global.tmp`）保留硬链接，确保正在运行的二进制可以被安装器覆盖或删除 [E: packages/cli/src/services/updater.ts:439]。
- **各方法策略**：
  - `curl`：下载 `https://opencode.ai/v2/install` 到临时目录，Windows 下通过 `OPENCODE_GIT_BASH_PATH` 或 `git --exec-path` 查找 Git Bash，执行 `--version <version> --no-modify-path` [E: packages/cli/src/services/updater.ts:238] [E: packages/cli/src/services/updater.ts:536]。
  - `bun`：使用临时 `--cache-dir` 与 `--trust`，避免 Bun 共享缓存堆积旧版本 [E: packages/cli/src/services/updater.ts:523]。
  - `npm`/`pnpm`/`yarn`/`vp`/`brew`/`winget`：各自调用对应全局升级命令；`npm`/`pnpm` 携带 `--allow-scripts` / `--allow-build`，跨包名迁移（如 `@opencode-ai/cli` → `@opencode/cli`）在 `pnpm`/`yarn` 下要求用户手动重装；`npm`/`bun`/`yarn` 升级后重新校验运行副本目录的 `package.json` 版本确实变为目标版本 [E: packages/cli/src/services/updater.ts:494] [E: packages/cli/src/services/updater.ts:593]。
- `commands/handlers/upgrade.ts`：未传 `--method` 时自动探测并在失败时调用 `updater.managed()`；跳过已安装的相同版本；将 `Updater.UpgradeError` 格式化为带 `Command`/`Retry` 对齐字段的可读报告 [E: packages/cli/src/commands/handlers/upgrade.ts:10] [E: packages/cli/src/commands/handlers/upgrade.ts:52]。

### 4. 卸载（`commands/handlers/uninstall.ts`）

- 刻意**只删除 `global.cache`**，保留持有会话、凭据、设置与历史的 `data`/`config`/`state` [E: packages/cli/src/commands/handlers/uninstall.ts:22]。
- 卸载前扫描 `global.state` 下的 `service(?:-.*)?\.json`（直接读目录而非 `ServiceConfig.options()` 以免 dry-run 触发迁移），先停止后台服务与持久化 PTY [E: packages/cli/src/commands/handlers/uninstall.ts:26] [E: packages/cli/src/commands/handlers/uninstall.ts:58]。
- Windows 上先调 `RetainedImage.relocate(global.cache, global.tmp)`；删除 `global.cache` 时对 Windows `Busy` 错误最多重试 40 次（间隔 250ms） [E: packages/cli/src/commands/handlers/uninstall.ts:74]。
- 对 `curl` 安装仅在 `~/.opencode/bin` 无其它二进制时清理 shell 配置中的 `.opencode/bin` PATH 行，并打印手动删除当前二进制的 `rm` 命令（因不直接自删） [E: packages/cli/src/commands/handlers/uninstall.ts:111]。

## 安装脚本（`install`）

- 支持 `-v/--version`（或 `VERSION` 环境变量）、`-b/--binary <path>` 与 `--no-modify-path` [E: install:19]。
- 未指定版本时查询 `https://opencode.ai/update/api/latest/cli/npm`；识别 1.x / 0.x 版本号以切换到旧包名 `opencode-<target>`，2.x 包名 404 时可回退探测 `@opencode-ai/cli-<target>` [E: install:201]。
- 检测 Linux musl（忽略 `ldd --version` 退出码 1）并安装到 `$HOME/.opencode/bin` [E: install:70] [E: install:130]。

## 更新服务 Worker（`services/update`）

- **路由**：仅响应 `opencode.ai/update/*` 与 `dev.opencode.ai/update/*`；公开只读（含 `HEAD`）路径支持 `/api/<channel>`、`/api/<channel>/<name>`、`/api/<channel>/<name>/<distribution>` 与 `/api/<channel>/<name>/<distribution>/<filename>`；历史频道 `next` 透明别名至 `beta` [E: services/update/src/index.ts:39] [E: services/update/src/index.ts:88] [E: services/update/src/index.ts:624]。
- **桌面清单与直链下载**：`name === "desktop"` 的 `latest*.yml` 现生成 YAML 响应，其它文件以 `302` 重定向至 `metadata.files[manifest].url` [E: services/update/src/index.ts:172]。
- **分阶段 Rollout**：按 `SHA-256("${channel}:${CF-Connecting-IP}")` 取 uint32 映射 `[0, duration)`（缺失 IP 需等满窗口）；未达标客户端回退至窗口内已达标的上一版本 [E: services/update/src/index.ts:110] [E: services/update/src/index.ts:227]。
- **最低兼容版本（`minimum`）**：仅 `latest` 频道支持；从 `?current=` 或 `User-Agent: opencode/<channel>/<version>/cli` 解析调用方版本，低于或无法解析时返回 `minimum` 制品（绕过 rollout），不同频道的请求不套用 `minimum` [E: services/update/src/index.ts:104] [E: services/update/src/index.ts:216]。
- **缓存与发布鉴权**：每个 isolate 对无调用方依赖的 D1 读缓存 60 秒（上限 1,000 条，仅缓存已 settled 结果规避 Workers 跨请求 I/O 错误），但 HTTP 响应始终 `Cache-Control: no-store` [E: services/update/src/index.ts:47] [E: services/update/src/index.ts:628] [E: services/update/src/index.ts:690]。`POST /api/publish` 校验 GitHub Actions OIDC JWT（仅 `anomalyco/opencode` `release.yml` 与 `release` environment，且仅 `dev` 分支的 `workflow_dispatch` 可发布 `latest`）；`/admin*` 校验 Cloudflare Access JWT [E: services/update/src/index.ts:42] [E: services/update/src/index.ts:595]。
- **请求日志**：每次请求在 `waitUntil` 中向 Cloudflare Pipelines `EVENTS` 发送 `{ source: "update", type: "request", ... }`（不含 query/body/cookie/auth） [E: services/update/src/index.ts:57]。

## Sources

- `packages/cli/src/version.ts`
- `packages/cli/src/commands/handlers/upgrade.ts`
- `packages/cli/src/commands/handlers/uninstall.ts`
- `packages/cli/src/services/updater.ts`
- `packages/cli/src/services/updater-action.ts`
- `install`
- `services/update/src/index.ts`
- `services/update/README.md`

## 相关

- [infra.native-binary-release](../infra/native-binary-release.md)
- [cli.commands](../../surface/cli/commands.md)
- [cli.lildax-framework](../../surface/cli/lildax-framework.md)
- [config.v2-schema](../../surface/config/v2-schema.md)
- [ref.env-vars](../../reference/env-vars.md)
