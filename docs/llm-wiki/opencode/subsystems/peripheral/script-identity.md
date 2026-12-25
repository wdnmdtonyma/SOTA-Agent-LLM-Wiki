---
id: peripheral.script-identity
title: 辅助工具包（`script`、`identity`、`util`、`httpapi-codegen`）与 VS Code 扩展
kind: subsystem
tier: T2
v: na
source:
  - packages/script/package.json
  - packages/script/src/index.ts
  - packages/util/package.json
  - packages/httpapi-codegen/package.json
  - packages/httpapi-codegen/src/index.ts
  - sdks/vscode/package.json
  - sdks/vscode/src/extension.ts
symbols:
  - "@opencode/script"
  - "@opencode/util"
  - "@opencode/httpapi-codegen"
  - Script
  - GenerationError
  - activate
related:
  - infra.build-monorepo
  - infra.native-binary-release
  - sdk.overview
  - server.http-server
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 本节点汇总仓库内 4 个横向支撑包——`packages/script`（构建期版本/渠道/团队元信息）、`packages/identity`（静态品牌 SVG/PNG 资产，无 `package.json`）、`packages/util`（40 个跨运行时通用工具模块）、`packages/httpapi-codegen`（Effect HttpApi → 客户端代码生成器）——以及 `sdks/vscode/`（VS Code 终端集成扩展）。

## 能回答的问题

- `@opencode/script` 如何计算构建渠道（`channel`）、版本号（`version`）并读取 `.github/TEAM_MEMBERS`？
- `packages/identity/` 为什么不在 Bun workspaces 中，里面放了什么资产？
- `@opencode/util` 如何通过 `imports` 字段在 `bun`、`node`、`workerd` 三套运行时切换实现？
- `@opencode/httpapi-codegen` 在 OpenCode 协议与 SDK 链路上承担什么角色？
- `sdks/vscode/` 注册了哪些命令、快捷键与 `@path#line` 引用行为？

## 总览表

| 路径 | npm 包名 | 发布 | 职责定位 |
| --- | --- | --- | --- |
| `packages/script/` | `@opencode/script` | 私有 | 构建/发布脚本元信息：`Script.{channel,version,preview,team}`、Bun 版本校验与 highlights 打包 [E: packages/script/package.json:3] [E: packages/script/src/index.ts:60] |
| `packages/identity/` | （无 `package.json`） | 否 | 纯静态品牌标志资产：`mark.svg`、`mark-light.svg` 与 `mark-{96x96,192x192,512x512,512x512-light}.png` `[I]` |
| `packages/util/` | `@opencode/util` | 公开 | 40 个顶层非测试 TS 工具模块（不含子目录），覆盖进程、文件锁、路径、归档、观测性、retry 与跨运行时适配 [E: packages/util/package.json:3] [E: packages/util/package.json:18] |
| `packages/httpapi-codegen/` | `@opencode/httpapi-codegen` | 私有 | 基于 Effect `HttpApi`/`SchemaRepresentation` 与 `prettier` 的客户端代码生成器（2,330 行单入口） [E: packages/httpapi-codegen/package.json:3] [E: packages/httpapi-codegen/src/index.ts:2] |
| `sdks/vscode/` | `opencode`（VS Code 扩展） | Marketplace（`sst-dev`） | 在分屏终端中打开 `opencode` 并支持插入 `@path#start-end` 文件引用 [E: sdks/vscode/package.json:2] [E: sdks/vscode/package.json:5] [E: sdks/vscode/src/extension.ts:8] |

## `@opencode/script`

- **Bun 版本门禁**：读取根 `package.json` 的 `packageManager`，强制当前 Bun 满足 `^<expectedBunVersion>`（Nix 构建期会将该行替换为 warning） [E: packages/script/src/index.ts:7] [E: packages/script/src/index.ts:14] [E: packages/script/src/index.ts:16]。
- **渠道与版本推导**：优先读取 `OPENCODE_CHANNEL` / `OPENCODE_VERSION`；非 `latest` 渠道视为 preview，缺省生成 `0.0.0-<channel>-<GITHUB_RUN_NUMBER|timestamp>` [E: packages/script/src/index.ts:24] [E: packages/script/src/index.ts:33] [E: packages/script/src/index.ts:36]。
- **团队名单**：读取 `.github/TEAM_MEMBERS` 并追加机器人账号 `actions-user`、`opencode`、`opencode-agent[bot]` [E: packages/script/src/index.ts:50] [E: packages/script/src/index.ts:51]。
- 导出 `.`、`./highlights` 与 `./pack` [E: packages/script/package.json:16] [E: packages/script/package.json:17] [E: packages/script/package.json:18]。

## `@opencode/util`

通过 Node/Bun 条件导出与私有 `imports` 适配多运行时：

- `#global-roots`：在 `workerd` 切换至 `./src/global-roots.workerd.ts`，其余走 `./src/global-roots.ts` [E: packages/util/package.json:22] [E: packages/util/package.json:23]。
- `#runtime-import`：在 `workerd` / `bun` / `node` 三套运行时切换动态加载实现 [E: packages/util/package.json:27] [E: packages/util/package.json:29]。
- 代表模块：`abort`、`activity-calendar`、`artifact`、`base64`、`binary`、`bom`、`cross-spawn-spawner`、`duration`、`effect-flock`、`encode`、`execute-output`、`flock`、`fs-util`、`glob`、`global`、`go-models`、`hash`、`heap-snapshot`、`media`、`no-timeout-fetch`、`npm-config`、`npm`、`observability`（及子目录 `logging`/`otlp`/`tracing`）、`open`、`patch`、`path`、`process-signal`、`process`、`qr`、`record`、`retry`、`runtime-import`、`session-mention`、`session-title-fallback`、`session-turn`、`teardown`、`text-boundary`、`uuid`。

## `@opencode/httpapi-codegen`

将 Effect `HttpApi` 合约描述（`groups`、`aliases`、`Endpoint`、`EffectTypeReference`）编译为带强类型的操作列表与格式化后的文件集 `Output` [E: packages/httpapi-codegen/src/index.ts:26] [E: packages/httpapi-codegen/src/index.ts:34] [E: packages/httpapi-codegen/src/index.ts:64]，仅依赖 `effect` 与 `prettier` `3.6.2` [E: packages/httpapi-codegen/package.json:15]。

## `sdks/vscode/` 扩展

版本号与根仓库同步为 `2.6.7`，兼容 VS Code `^1.94.0`，使用独立 `bun.lock` 与 `esbuild.js` 打包（不纳入根 Bun workspaces） [E: sdks/vscode/package.json:5] [E: sdks/vscode/package.json:17] [E: sdks/vscode/package.json:23]：

- `opencode.openTerminal`（`cmd+escape` / `ctrl+escape`）：复用名为 `opencode` 的现有终端，否则在右侧分屏新建并发送 `opencode`（携带 `OPENCODE_CALLER: "vscode"`） [E: sdks/vscode/package.json:61] [E: sdks/vscode/src/extension.ts:13] [E: sdks/vscode/src/extension.ts:56]。
- `opencode.openNewTerminal`（`cmd+shift+escape` / `ctrl+shift+escape`，亦挂载 `editor/title` 导航栏）：始终新建终端 [E: sdks/vscode/package.json:47] [E: sdks/vscode/package.json:64] [E: sdks/vscode/src/extension.ts:9]。
- `opencode.addFilepathToTerminal`（`cmd+alt+k` / `ctrl+alt+K`）：将当前编辑器相对路径及 1-based 选区行号格式化为 `@relative/path`、`@path#line` 或 `@path#start-end` 填入终端 [E: sdks/vscode/package.json:72] [E: sdks/vscode/src/extension.ts:77] [E: sdks/vscode/src/extension.ts:91] [E: sdks/vscode/src/extension.ts:94]。

## Gotcha

- `sdks/vscode/package.json` 的 `publisher` 仍为历史值 `sst-dev`，`repository.url` 仍指向 `https://github.com/sst/opencode` [E: sdks/vscode/package.json:6] [E: sdks/vscode/package.json:9]。
- `packages/identity/` 没有 `package.json`，不能通过 Bun workspace 名导入，仅供资产拷贝与引用。

## Sources

- `packages/script/package.json`
- `packages/script/src/index.ts`
- `packages/util/package.json`
- `packages/httpapi-codegen/package.json`
- `packages/httpapi-codegen/src/index.ts`
- `sdks/vscode/package.json`
- `sdks/vscode/src/extension.ts`

## 相关

- [构建与 Monorepo](../infra/build-monorepo.md)
- [原生二进制与发布](../infra/native-binary-release.md)
- [SDK 总览](../../surface/sdk/overview.md)
- [HTTP 服务](../server/http-server.md)
