# UPDATE SCOPE — opencode wiki 2.x 重整（7945de2089 → b1bb6ba41f）

> 更新日期：2026-12-25
>
> **base（上一轮 verified / v1.18.33）**：`7945de208964a49300d7f770d1a71d078db9a4c4`
>
> **target（官方 `anomalyco/opencode` `origin/dev`，已冻结快照 / v2.6.7）**：`b1bb6ba41f926619750a446c864d70b92dbdc26c`
>
> **跨度**：16,515 commits · 20,789 files changed · +4,145,325 / -1,278,673
>
> 工具链：`bun@1.4.4` · `effect` `4.1.0` · `typescript` `6.0.2` · `@typescript/native` `7.1.0-beta` · OpenTUI `0.9.18` · SolidJS `1.9.17`。

目标 checkout 在更新开始时冻结为 `b1bb6ba41f926619750a446c864d70b92dbdc26c`（结束时未复拉 `origin/dev`）。本轮仅更新父仓 `opencode` gitlink 与 `docs/llm-wiki/opencode/**`，未修改任何上游源码。

```bash
git -C opencode rev-list --count 7945de208964a49300d7f770d1a71d078db9a4c4..b1bb6ba41f926619750a446c864d70b92dbdc26c
git -C opencode diff --shortstat 7945de208964a49300d7f770d1a71d078db9a4c4 b1bb6ba41f926619750a446c864d70b92dbdc26c
```

## 1. 拓扑重整（189 → 180 节点，14 → 13 组）

由于上游已完成 V1→V2 彻底切换（`packages/opencode/`、`packages/app/`、`packages/console/`、`packages/web/`、`packages/stats/`、`packages/function/`、`packages/enterprise/`、`packages/slack/`、`packages/storybook/`、`packages/containers/` 与 `sst.config.ts`/`infra/` 全部移除），本轮按用户确认将 Wiki 重整为纯 OpenCode 2.x 拓扑：

| 项目 | 数量 | 说明 |
|---|---:|---|
| 旧基线节点 | 189 | `7945de2089`（v1.18.33） |
| 保留并重写为 2.x | 141 | 移除已删除的 V1 分叉与旧包描述，全部重写至 `b1bb6ba41f` |
| 退役节点 | 48 | 纯 V1 运行时/工具/路由/LSP/旧客户端/SST 等已删除面 |
| 新增节点 | 39 | 2.x 新工具、Session/Execution/Integration 子系统、`@opencode/ai-rs`、`cli-rs`、Rune 桌面端、`packages/data`、`services/*`、`process-daemon`、`simulation`、`plugin-api.official-plugins` 等 |
| 新 verified 节点总数 | **180** | T0 `13` + T1 `49` + T2 `92` + T3 `26`（`0 planned`） |
| grouped-catalog 组 | **13** | 移除 `group.lsp-servers`，其余 13 组全部对齐 2.x 源码与计数 |

同时升级 `tools/lint.mjs`（新增 `services/` 与 `CHANGELOG.md` 路径校验、顶层与节点 `updated` 一致性校验、frontmatter `related:` 存在性校验）与 `tools/reconcile.mjs`（扩展 `SYNC_KEYS`、自动裁剪已删除节点、同步 `index.json.updated` 至 `opencode` HEAD 10 位短 SHA）。

## 2. 主要架构变化与核定计数

- **单一 2.x 运行时**：`packages/core` 为唯一活跑运行时；原 V1/V2 双代共存与 `packages/opencode` 已彻底结束。Session 改为原子 `session_inbox` + 4 态 `SessionDoorbell`、`SessionRunCoordinator`（`interruptEpoch` / `recheck` / `silenceIdle` / `SessionStopTree`）、默认 `partRowWrites`（`session_part` 分表投影）、`EventFeed` 单次编码 + 每连接 `Queue.dropping(4096)`、后台 `precompute` 压缩与溢出收缩。
- **双语言多模态模型层**：`@opencode/ai`（Effect + 零 Effect Promise 双 API）与 Rust `opencode-ai`（`packages/ai-rs`，3 个 workspace crate + excluded fuzz）通过共享 HTTP cassettes 与 models.dev catalog JSON 同步；**57 个顶层协议文件（18 语言 + 34 非语言 + 5 shared/helper）+ 23 个 `protocols/utils/*.ts`**；**35 个生成 provider 包 / 133 入口**（+1 别名）；**18 个 `StreamEvent` / 17 个 `AIErrorReason`**。
- **工具体系**：内置工具迁移为 Location-scoped 插件（`packages/core/src/plugin/internal.ts`），**96 个静态声明工具**（1 `execute` + 47 `core/src/tool/plugin/*.ts` + 4 `console_watch.*` + 44 `browser.*`）+ 动态 MCP 工具；5 个显式描述顶层命名空间（`automation`、`machine`、`opencode`、`console_watch`、`browser`）；原 `bash`→`shell`、`apply_patch`→`patch`，`todowrite` 受 `optInOnly` flag `todo` 门控，`PlanPlugin`/`GoalPlugin` 不注册 wire 工具。
- **CLI、守护进程与 API**：`packages/cli` 直接封装 `effect/cli`（不再依赖 `lildax`），共 **54 个 `Spec.make` 节点**（47 handlers）；新增 `packages/process-daemon`（`opencode-pty`）与实验性 Rust TUI `packages/cli-rs`（17 个 `opencode-*` crate）。HTTP 服务为单个 Effect `HttpApi`：**33 个顶层 `HttpApiGroup` 槽位 / 43 个分组文件 / 213 个端点**；客户端为 **208 Promise / 203 Effect** 规范方法；`@opencode/plugin` 提供 **13 个 `transform` 域 / 23 个 typed hook** + 5 个官方插件。
- **存储、事件与配置**：SQLite Drizzle **33 张表 / 80 个迁移**（含运行时 FTS5）；**121 个 schema 事件**（50 durable + 71 ephemeral）+ 4 个内部 `Bus.ephemeral` 事件；**32 个顶层 `Config.Info` 字段 / 21 个 `ConfigFlag` / 62 个 `OPENCODE_*` token**；**26 个内置 formatter**；**253 个 `TuiKeybind.Definitions`**；**2 个 V2 主题 + 32 个 V1 `DEFAULT_THEMES`**；**39 个 TUI dialog 组件 / 10 个 `SlotPath`**。
- **Rune 桌面与独立服务**：`packages/desktop` 重写为 Rust/WebGPU Rune（**76 个 Cargo workspace members**：5 apps + 32 crates + 39 features，外加 3 个 excluded 目录/sidecar，18 个内置 Psychoscript JS 插件）；Bun workspace 共 **36 个包**（24 `packages/*` + 4 `packages/plugins/*` + 5 `services/*` + 3 `packages/data/*`）+ **4 个 Cargo workspace 根**（`ai-rs`、`cli-rs`、`desktop`、`process-daemon`）+ `sdks/vscode`。

## 3. 执行方式与交叉校验

- 全量 179 个内容节点（+1 自动生成 `ref.uncertainty`）分 3 波、16 个互不重叠的 `self` subagent 批次并发重写。
- 汇总阶段核对并修正了 2 处跨批次口径差异：`TuiKeybind.Definitions` 确认为 **253**（修正 `subsystems/tui/keybindings.md`）；`packages/tui/src/feature-plugins/prompt/goal.tsx` 实际被 `prompt/footer.tsx:8` 导入（修正 `reference/tui-slots.md`）。

## 4. 独立 L2 源码证伪（40 / 180 核心页面）

另起 6 个干净 verifier subagent（不读 `_staging/UPDATE-INSTRUCTIONS.md`，仅信 `opencode/` 源码）对 **40 个核心页面** 执行独立证伪并就地修正；详细逐页记录见 `_staging/l2-b1bb6ba41f-*.md`：

| L2 批次 | 页数 | 核验锚点数 | 修复概要 |
|---|---:|---:|---|
| `l2-01-spine` | 7 | 244 | 修复 16 处（`v2-overview` 0 问题）：`/api/info` 与 `unavailable` 分支、`api.ts` middleware 行号、`admitCompaction` `wake ?? true`、`SessionMove.move` 直迁、`OutputLimit` 续跑条件、`log.synced` |
| `l2-02-tools` | 8 | 317 | 修复 23 处（`apply-patch` 0 问题）：`edit.ts` `preview` 复用 OR→AND 与 `missHint` 规则、`resolveOutput` 1 MiB 上限、`structured_output` 门控、`isStopping`、多处行号修正 |
| `l2-03-tool-subsys` | 6 | 422 | 复核 96 静态工具 / 5 顶层命名空间准确；驳倒并移除 `usesPatch` 重复判断误报（同步清理 `_staging/uncertainty-2x-batch-04-tools-subsys-ref.md`）；修正 8 项 `browser.*` `limit?`、`browser_find`、`opencode_session_create/prompt`、`codemode` 缓存归属及多处行号 |
| `l2-04-session` | 7 | 602 | 修复 21 处：`selectTitle` 无 fallthrough、`compaction.failed` 元数据不合并、audio/video token 估算公式、`recordSubagentReport` 与 `deliverReport` 等锚点 |
| `l2-05-ai-providers` | 6 | 250 | 协议/crate/allowlist 计数全部核准；修复 44 处（主要是 `resolution.md` 与 `llm-protocol-engine.md` 的行号漂移及少量表述收窄） |
| `l2-06-api-catalogs` | 6 | 290 | `v2-routes.md`（22 组 / 111 端点）0 问题；`db-schema.md`（33 表 / 80 迁移）准确；修复 28 处（`env-vars.md` 复核 `OPENCODE_*` 为 **62** 并同步更新 `index.json` `group.env-vars`、`package-index` 补 `desktop` 4 项 exclude、`overview` 13 处行号/措辞） |

## 5. 验证边界与残余 `[U]`

- **独立 L2 覆盖边界**：40 / 180 个核心页面完成了独立 L2 源码证伪与就地修正；其余 **140 个页面** 由各自写作批次完成源码自核并通过全仓 L1 机械校验（`tools/lint.mjs` 0 error / 0 warning），**未**逐页经过第二名独立 verifier 复查，应按该强度边界理解其 `status: verified` 标记。
- **测试边界**：本轮未安装上游 `node_modules`，未运行 Bun / Rust Cargo 运行时测试套件，不宣称任何上游测试通过。
- **残余 `[U]`**：完整清单见 `reference/uncertainty.md`（由 `_staging/uncertainty-2x-*.md` 合并），主要涵盖外部依赖 `psychoscript` 内部实现、workerd SQLite 未文档化错误码后缀、Rust `opencode-pty` 与源码 `TODO`/`HACK`、CEF 156/158 文档注释滞后、`core/src/database/drizzle/README.md` 导出路径与 `services/README.md` 目录名滞后等。

## 6. 终验状态

- `node tools/reconcile.mjs` 连续两次运行幂等（第二次 `0 节点更新, 0 新节点登记, 0 节点移除`）。
- `node tools/lint.mjs` 通过：`0 error(s), 0 warning(s) · 180 nodes, 180 non-planned`。
- `opencode/` 子模块干净锁定在 `b1bb6ba41f926619750a446c864d70b92dbdc26c`；父仓 `git diff --check` 无空白/冲突错误。
- 已准备按 `docs(opencode): update wiki to b1bb6ba41f` 提交 `opencode` gitlink 与 `docs/llm-wiki/opencode/`。
