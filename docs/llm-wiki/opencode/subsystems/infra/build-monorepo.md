---
id: infra.build-monorepo
title: 构建与 Monorepo（Bun 1.4.4 + Turbo + oxlint + ast-grep）
kind: subsystem
tier: T2
v: na
source:
  - package.json
  - turbo.json
  - bunfig.toml
  - .oxlintrc.json
  - script/ast-grep/sgconfig.yml
  - AGENTS.md
symbols:
  - packageManager
  - workspaces.packages
  - workspaces.catalog
  - patchedDependencies
  - turbo.tasks
  - bunfig.install
related:
  - infra.native-binary-release
  - infra.ci-workflows
  - infra.nix
  - ref.package-index
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本节点描述 OpenCode `2.6.7` 仓库的根级工程底座：Bun `1.4.4` workspaces（36 个 JS/TS 包）与依赖 catalog、Effect `4.1.0`、TypeScript 6 / `@typescript/native` 7 双编译器、Turbo 任务图，以及 `oxlint` + `script/ast-grep/` Effect 规则门禁。

## 能回答的问题

- 根 `package.json` 的 `workspaces.packages` 展开出哪些 36 个 Bun workspace 包，与 Rust Cargo workspace 有何边界？
- `bun check`（TS 6 / native 7）与 CI 的 `typecheck:tsc` 在 `turbo.json` 中如何分工？
- `oxlint` 与 `script/ast-grep/` 强制检查哪些 Effect 与代码风格约束？
- `bunfig.toml` 如何配置 exact install 与最小发布冷却期（`minimumReleaseAge`）？
- 为什么根 `bun test` 会直接 exit 1？

## 工具链与 Workspace 布局

| 项目 | 固定版本 / 配置 | 证据 |
| --- | --- | --- |
| 仓库发布版本 | `2.6.7`（`private: true`, `type: "module"`） | [E: package.json:5] [E: package.json:6] [E: package.json:7] |
| 包管理器 | `bun@1.4.4` | [E: package.json:8] |
| 核心运行时 | `effect` `4.1.0`（含 `@effect/platform-node`、`@effect/sql-sqlite-{bun,node}`） | [E: package.json:45] [E: package.json:47] [E: package.json:78] |
| TypeScript 双编译器 | `typescript`: `npm:@typescript/typescript6@6.0.2`、`@typescript/native`: `npm:typescript@7.1.0-beta` | [E: package.json:89] [E: package.json:90] |
| 任务编排 / Lint | `turbo` `2.10.2`、`oxlint` `1.93.0`、`@ast-grep/cli` `0.44.0`、`prettier` `3.6.2` | [E: package.json:111] [E: package.json:122] [E: package.json:123] [E: package.json:125] |

`workspaces.packages` 包含 4 条 glob：`packages/*`、`packages/plugins/*`、`services/*`、`packages/data/*` [E: package.json:37] [E: package.json:38] [E: package.json:39] [E: package.json:40]，展开共 **36 个** 含 `package.json` 的 Bun workspace 包。仓库另有独立的 Rust Cargo workspace（`packages/ai-rs`、`packages/cli-rs`、`packages/desktop`、`packages/process-daemon`）与独立扩展 `sdks/vscode`。

## Turbo 任务图（`turbo.json`）

`turbo.json` 通过虚拟 `transit` 任务把所有上游 workspace 依赖折叠进下游缓存哈希，确保上游修改自动触发下游重检，而无需等待构建产物 [E: turbo.json:17] [E: turbo.json:49]：

- **`typecheck`**：本地运行 `bun turbo typecheck --concurrency=3`（底层调用 `bun check` 直接读源码） [E: package.json:22] [E: turbo.json:17]。
- **`typecheck:tsc`**：CI 使用官方编译器 `tsc`；`@opencode/{cli,sdk,server,simulation,tui}#typecheck:tsc` 额外显式依赖 `@opencode/core#typecheck:tsc` 生成声明文件 [E: package.json:23] [E: turbo.json:23] [E: turbo.json:26] [E: turbo.json:38]。
- **`build`**：输出 `dist/**` [E: turbo.json:41] [E: turbo.json:43]。
- **`test` 与 `test:tear`**：`outputs: []`，后者用于固定种子预算的 `@anomaly/tear` 模型化测试 [E: turbo.json:53] [E: turbo.json:58]。
- **`globalDependencies`**：覆盖 `patches/**`、`bunfig.toml`、`.npmrc`、`.github/actions/setup-bun/**`、`.github/workflows/check-test.yml` 与 `package.json`；全局环境变量透传 `CI` 与 `OPENCODE_DISABLE_SHARE` [E: turbo.json:3] [E: turbo.json:11] [E: turbo.json:12]。

根 `bun run test` 故意打印 `'do not run tests from root'` 并 `exit 1`，`bunfig.toml` 也将 `[test].root` 指向 `./do-not-run-tests-from-root` [E: package.json:33] [E: bunfig.toml:8]。

## `oxlint` 与 `script/ast-grep/` 规则

根 `bun run lint` 串联 5 项检查：`oxlint`、`ast-grep scan --rule script/ast-grep/dialog-size.yml packages`、`script/check-greys.ts`、`packages/ai` 的 `providers.ts --check` 以及 `packages/core` 的 `provider-packages.ts --check` [E: package.json:16]。

- **`.oxlintrc.json`**：加载自定义 JS 插件 `anti-slop` 与 `anti-slop-effect`；全局禁用 `Reflect`；在 `packages/ai/src/**` 中禁止直接调用 `fetch` 或导入 `HttpClient`/`FetchHttpClient`（仅 `route/executor.ts` 例外，以保障 HTTP middleware 钩子不被绕过）；在 `packages/tui/src/**` 中限制从 `@opentui/solid` 直接导入 `useTerminalDimensions`/`onResize`；在 `packages/ui/**` 中启用 18 条 `anti-slop/*` 与 `oxc/no-accumulating-spread` 警告 [E: .oxlintrc.json:4] [E: .oxlintrc.json:17] [E: .oxlintrc.json:27] [E: .oxlintrc.json:61] [E: .oxlintrc.json:85]。
- **`script/ast-grep/`（Effect 模式规则）**：`lint:effect-patterns` 扫描 `packages/{util,core,server,protocol,cli}/src`，规则集 `script/ast-grep/rules/` 含 **6 条规则**：`no-drizzle-column-name.yml`、`no-effect-die-string.yml`、`no-import-alias.yml`、`no-json-parse-cast.yml`、`no-nested-effect-service-yield.yml`、`no-star-import.yml` [E: package.json:18] [E: script/ast-grep/sgconfig.yml:1]。另有 `effect-simplifications/rules/` **10 条规则**（5 组 TS/TSX 成对：`no-effect-and-then-succeed-undefined`、`no-effect-catch-fail`、`no-effect-catch-succeed`、`no-effect-flat-map-suspend`、`no-identity-pipe`） [E: package.json:19]。

## 依赖供应链与补丁（`bunfig.toml` & `package.json`）

- **`bunfig.toml`**：开启 `exact = true` 与 `minimumReleaseAge = 259200`（3 天发布冷却期），同时把快速迭代的 AI SDK、OpenTUI、Tear、Strobe、Electron、TextJS、Psychoscript 等包列入 `minimumReleaseAgeExcludes` [E: bunfig.toml:2] [E: bunfig.toml:4] [E: bunfig.toml:5]。
- **`trustedDependencies`**：仅放行 `esbuild`、`node-pty`、`protobufjs` [E: package.json:142] [E: package.json:143] [E: package.json:144]。
- **`patchedDependencies`**：维护 14 个 `patches/*.patch` 补丁，涵盖 `solid-js@1.9.17`、`vite@8.2.4`、`@kobalte/core@0.13.13`、`@modelcontextprotocol/client@2.4.0`、`bun-pty@0.4.11` 与若干 AI SDK provider [E: package.json:163] [E: package.json:169] [E: package.json:171] [E: package.json:172]。
- **`overrides`**：统一强制 `@opentui/*`、`@effect/platform-node-shared`、`effect`、`solid-js`、`bun-types: 1.4.4` 与 `open: 11.0.4` [E: package.json:146] [E: package.json:153] [E: package.json:155]。

## Gotcha

- `postinstall` 会运行 `bun run --cwd packages/core fix-node-pty` [E: package.json:29]。
- `packages/desktop` 与 `packages/process-daemon` 等 Rust workspace 不由 Bun `workspaces.packages` 发现，需分别通过 Cargo 或 `dev:desktop` 脚本运行 [E: package.json:14]。
- `packages/cli-rs` 虽然出现在 `workspaces.packages` 解析结果中（含 `package.json`），但其主体实现仍为 Rust Cargo workspace `[I]`。

## Sources

- `package.json`
- `turbo.json`
- `bunfig.toml`
- `.oxlintrc.json`
- `script/ast-grep/sgconfig.yml`
- `AGENTS.md`

## 相关

- [原生二进制与发布](native-binary-release.md)
- [CI 工作流](ci-workflows.md)
- [Nix 构建](nix.md)
- [包索引](../../reference/package-index.md)
