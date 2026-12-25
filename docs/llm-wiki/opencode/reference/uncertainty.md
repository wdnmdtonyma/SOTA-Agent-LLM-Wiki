---
id: ref.uncertainty
title: 不确定项日志([U] 汇总)
kind: reference
tier: T3
v: na
source: []
symbols: []
related: []
evidence: unknown
status: verified
updated: b1bb6ba41f
---

# 不确定项日志([U] 汇总)

> 本文件由 tools/reconcile.mjs 从 _staging/uncertainty-*.md 自动合并生成,请勿手改。

## 2x-batch-04-tools-subsys-ref

# Uncertainty Ledger — batch-04-tools-subsys-ref (`b1bb6ba41f`)

| 节点 | 条目 | 类型 | 依据与边界 |
|---|---|---|---|
| `subsys.tools.codemode` | `psychoscript/effect` 内部字节码引擎的堆内存上限、指令超时颗粒度与快照二进制序列化格式 | `[U]` | 外部 npm 依赖，不在 `opencode/` 源码树内；仅已核实 `packages/codemode/src/codemode/codemode.ts` 传入的 `maxValueDepth: 256`、`typescript: true`、`translate` 与 `ExecutionLimits` |

## 2x-batch-10-execution

# Uncertainty Ledger — Wave 2 `batch-10-execution` (`b1bb6ba41f`)

1. **`execution.pty` / `opencode-pty` Rust daemon internals**: `packages/core/src/persistent-pty/index.ts` and `daemon.ts` specify the TypeScript client and protocol version 9 framing, ownership (`own`), `pipe` mode, and `prepare_handoff` RPCs, but the Rust daemon implementation in `packages/process-daemon` is outside `batch-10-execution`'s assigned files. Server-side ring-buffer sizing, ConPTY internals, and crash behavior should be confirmed in `peripheral.process-daemon`.
2. **`execution.file-access-mutation` / Deferred mutation capabilities**: `packages/core/src/file-mutation.ts:183-194` lists explicit `TODO`s for watcher/file-edit event publishing, snapshot/undo hooks, LSP diagnostic collection, atomic multi-file rollback in `patch`, and crash idempotency between `Tool.Called` and durable settlement.
3. **`execution.worktree` / Workspace janitor and cold-wake races**: `packages/core/src/workspace.ts:818-825` lists `TODO(workspace-plan)` items for a boot janitor, ~23h safety snapshot rotation, interruptible cold wake with a re-pin loop against janitor races, and consolidating keyed shared-attempt helpers.
4. **`execution.core-shell-v2` / Static shell scanner runtime blind spot**: `packages/core/src/shell/scan.ts` explicitly notes in `bashEvaluatesExpansion` comments that text reaching arithmetic evaluation solely at runtime (through environment variables, function arguments, or command substitution outputs fed into a later binding) cannot be statically detected.
5. **`execution.machines-environments` / Multi-process machine table visibility**: `packages/core/src/machine/machines.ts:242-244` notes that `MachineTable` rows are read once per process; additions or removals performed by another process against the shared database are not visible until restart.
6. **`execution.shell-v2` / Hook environment switching**: `packages/core/src/tool/plugin/shell.ts:624` notes that the target environment is locked from the requested `workdir` before `shell.create.before` hooks execute; a hook that moves `cwd` cannot switch execution environments today.

## 2x-batch-11-integrations-server

# Uncertainty Ledger — `batch-11-integrations-server` (`b1bb6ba41f`)

- **`integrations.commands`**：`packages/core/src/plugin/command/automation.txt` 存在于源码目录中，但 `CommandPlugin`（`packages/core/src/plugin/command.ts:30-33`）仅注册了 `init` 与 `review` 两个内置模板命令；未在本批次文件范围内确认 `automation.txt` 是否由其它模块引用或属于历史遗留。
- **`server.http-server`**：`ServerAuth.verifySession()`（`packages/server/src/auth.ts:52-64`）仅校验 `<seconds>.<mac>` 格式与 HMAC 签名而未拦截过期时间戳（注释称保留未来时间戳格式以兼容回滚到仍检查过期的旧版本）；是否在网关/上游另行施加过期吊销策略超出本批次源码范围。
- **`server.plugin-system`**：`PersistentPlugin`（`packages/core/src/plugin/persistent.ts:19-20`、`packages/core/src/plugin/persistent.ts:86-87`）在源码中标注了临时 `HACK`（通过 `synthetic` 消息与直接读取 `Session.Service` 维持 24 小时预算与时钟状态），后续版本可能替换为正式历史读取 API。
- **`integrations.artifacts-automations`**：`Artifact.Service` 在 `BlobStore.unsupportedLayer`（如 Cloudflare Durable Object）环境中是否由上层配置禁用 `artifacts` flag，不在本批次核心源码内体现。

## 2x-batch-12-persistence

# Uncertainty ledger — batch-12-persistence (`b1bb6ba41f`)

| Node | Claim | Reason | Source |
| --- | --- | --- | --- |
| `persistence.database` | `packages/core/src/database/drizzle/` fork 的原始上游 Drizzle ORM revision 未知 | 上游 README 明确写明复制 provenance 未知，且当前 `drizzle-orm` 依赖版本不代表复制来源 | `packages/core/src/database/drizzle/README.md:14` |
| `persistence.database` | Cloudflare Durable Object SQLite 错误码提取依赖未文档化的 `: (SQLITE_\w+)` 消息后缀 | 源码注释明确标注该后缀未文档化，若 workerd 变更格式则 `resultCode` 返回 `undefined` 且 `StorageFailure` 无法识别存储故障 | `packages/core/src/database/sqlite.workerd.ts:227-249` |

## 2x-batch-14-clients-infra-periph

# Uncertainty Ledger — Wave 3 `batch-14-clients-infra-periph`

记录本批次核对 `opencode/`（HEAD `b1bb6ba41f`）时发现的源码注释/文档与实际配置不一致或待核实项：

1. **`clients.rune-engines` — CEF 版本号注释滞后**
   - `packages/desktop/apps/browser-engine/Cargo.toml:24` 固定 `cef = "=158.1.0"` 与 `cef-dll-sys = "=158.1.0"`，但 `packages/desktop/apps/browser-engine/src/lib.rs:1`、`packages/desktop/crates/browser-extensions/src/lib.rs:5` 与 `packages/desktop/features/browser/src/lib.rs` 文档注释仍写 “CEF 156”。待确认是注释未随升级更新还是特定平台仍沿用旧表述。

2. **`peripheral.effect-sqlite` — `README.md` 声称的包导出路径未出现在 `packages/core/package.json`**
   - `packages/core/src/database/drizzle/README.md:19` 声称受支持入口为 `@opencode/core/database/drizzle`，但 `packages/core/package.json` 的 `exports` 字段未列出 `./database/drizzle`（仅导出 `./database/sqlite.{workerd,bun,node}` 与 `./database/v1-migration.*`）。目前仅包内 `packages/core/src/database/database.ts` 通过相对路径 `./drizzle.js` 消费。

3. **`peripheral.services-dist-legacy` & `infra.ci-workflows` — `services/README.md` 目录与工作流名称滞后**
   - `services/README.md:11` 将更新服务目录写为 `updates` 并指向 `release.yml`，实际目录为 `services/update/`，并由独立工作流 `.github/workflows/deploy-update.yml` 部署。

## 2x-l2-03-tool-subsys

# Uncertainty Log — L2-03 Tool Subsystems (`b1bb6ba41f`)

- `[U]` `subsystems/tools/codemode.md` — `psychoscript` 内部字节码执行、堆内存上限与挂起序列化算法属于外部 npm 依赖（`opencode/packages/` 下无对应源码），无法从本仓源码验证。

## 2x-overview

# OpenCode 2.x 增量重整不确定项说明

本文件汇总 OpenCode 2.x 重整期间各批次与独立 L2 核验新增的 `[U]` 条目。原 v1.18.33 (`7945de2089`) 阶段的旧 `_staging/uncertainty-*.md` 已随 48 个退役节点与 V1 架构切换清理；若仍有跨版本遗留问题，会在对应 2.x 批次中重新对照当前源码记录。

