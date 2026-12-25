# opencode 源码 LLM Wiki

一份给 **agent 检索/消费**（其次：可问答 → onboarding）的知识库，覆盖 Anomaly **opencode**（`opencode/`）的真实源码——**OpenCode `2.6.7`**（`b1bb6ba41f`），一个 **36 个 Bun workspace package + 4 个 Rust Cargo workspace 根** 的 monorepo，核心运行时完全建立在 **Effect `4.1.0`** 与 **Bun `1.4.4`** 之上。

## 这是 LLM wiki，不是书

按 LLM-wiki 通行建议（DeepWiki / llms.txt / LLM 文档实践）+ 本项目方法论组织。四条支柱：

1. **机读入口** —— `llms.txt`（人机皆读）+ `index.json`（机读清单）：列出每个节点 + 一句话 + 源文件。agent 先读它 / grep 定位，而非翻线性目录。
2. **自包含节点** —— 每页一个概念，**单独被检索出来也完整**；用**显式实体名**（写 `SessionDoorbell`，不写“见上文那个 doorbell”）；H2/H3 层级可预测。
3. **证据可机器校验** —— 每条非显然论断挂源码路径，分级 `[E]` explicit / `[I]` inferred / `[U]` unknown。
4. **分层 + 图** —— T0 脊柱 / T1 模型·用户·集成可见面 / T2 内部子系统 / T3 符号 catalog；架构与数据流用 mermaid。

> 消费模型：**读 md + grep，不建向量**。优化的是“一个概念一个文件、路径可预测、可 grep”，而非向量 chunk 技巧。优先级：① agent 消费 ② 可问答 ③ onboarding。

## OpenCode 2.x 的形态（决定本 wiki 的画像）

- **真源码**：opencode 是公开真实工程，**git 仓 + `specs/v2/` + 各包测试**。证据以 `[E]` 为主；**staleness 用 opencode git SHA**，节点 `updated:` 与 `index.json.updated` 记录 fill 时的 opencode HEAD 10 位短 SHA（当前 `b1bb6ba41f`）。
- **单向分层 Effect monorepo**：`workspaces.packages`（`packages/*`、`packages/plugins/*`、`services/*`、`packages/data/*`）展开为 **36 个 Bun workspace package**，核心运行时依赖方向严格为 `schema → core / protocol → server → client / sdk / cli / tui`。根 `bun@1.4.4`，`effect` `4.1.0`，`typescript` `6.0.2` / `@typescript/native` `7.1.0-beta`。
- **V1→V2 切换已完成**：原 `packages/opencode/`（Vercel AI SDK 旧运行时、yargs CLI、V1 server 路由、V1 工具与 LSP）已彻底删除。
  - **`packages/core/`** = 唯一活跑运行时（Location-scoped Effect 服务、`Session` / `SessionInbox` / `SessionDoorbell` / `SessionRunCoordinator` / `SessionRunner` / `SessionProjector`、`EventFeed`、内置 `PluginInternal` 与 96 个静态声明工具）。
  - **`packages/ai/` + `packages/ai-rs/`** = 多模态协议引擎 `@opencode/ai`（Effect 与零 Effect Promise 双 API，57 个顶层协议 + 23 个 utils，35 个生成 provider 包 / 133 入口）及其通过共享 HTTP cassette 同步的 Rust 孪生 `opencode-ai`（3 个 workspace crate + fuzz）。
  - **`packages/cli/` + `packages/process-daemon/` + `packages/cli-rs/`** = 基于 `effect/cli` 的主 CLI / 后台服务选举与 `opencode-pty` 守护进程，外加实验性 Rust TUI 客户端 `opencode-native`（17 个 `opencode-*` crate）。
  - **`packages/desktop/`（OpenCode Rune）** = 自包含 Rust/WebGPU Cargo workspace（76 个 workspace members + 3 个独立/sidecar 目录），替代原 Electron + `packages/app`。
  - **`packages/data/*` + `services/{site,data,update,files,legacy}`** = 替代原 `packages/{console,web,stats,function,enterprise,slack}` 与 `sst.config.ts`/`infra/` 的数据平台、站点、更新分发与遗留兼容服务。
- **节点 `v:` 标签**：`v2`（OpenCode 2.x 活跑运行时/工具/catalog）、`shared`（V1→V2 迁移与 legacy 服务：`config.v1-core`、`config.migration`、`peripheral.services-dist-legacy`）、`na`（TUI/Rune 客户端、Rust 孪生、infra、services/data、TUI reference、`ref.package-index`、`ref.uncertainty`）。

## 结构

```text
llms.txt          入口索引（agent 从这里定位；人也能读）
index.json        机读节点清单（nodes[] 180 节点 + groups[] 13 组）
README.md         本文件：向导 + 四支柱 + 证据图例 + OpenCode 2.x 画像
conventions.md    节点模板 + frontmatter schema + 证据分级 + L1 lint 规则
spine/            T0 端到端脊柱（mermaid 先行，自包含）+ 4 个 worked traces
surface/          T1 可见面：tools/ agents/ prompts/ cli/ config/ providers/ server-api/ sdk/ plugin-api/
subsystems/       T2 内部子系统：tools/ session-v2/ model-layer/ execution/ integrations/ persistence/ tui/ server/ clients/ infra/ peripheral/
reference/        T3 符号·类型·catalog · glossary · 不确定项 · package 索引
tools/            lint.mjs（L1 机械校验）· reconcile.mjs（frontmatter→index.json 同步、裁剪与 _staging 合并）
_staging/         各批次更新指令、uncertainty-2x-*.md 与 L2 核验报告
```

## 证据图例

- `[E]` explicit —— 源码直证，尽量带路径与精准行号：`[E: packages/core/src/plugin/internal.ts:217]`（相对 `opencode/`）
- `[I]` inferred —— 基于代码的合理推断，或路径含 `[` / `]` 的路由文件（受 lint 正则限制不挂 `[E:]`）
- `[U]` unknown —— 待查 / 待证实（汇总进 `reference/uncertainty.md`）

每个节点 frontmatter 带页级 `evidence:` 主导级。

## 约定 / 前提

- **语言**：中文讲解；代码 / 字段 / 类型 / 包名 / 文件路径 / 协议方法名一律保留英文。
- **源路径基准**：一律相对 `opencode/`（monorepo 根），如 `packages/core/src/...`、`packages/ai/src/...`、`services/data/...`、`specs/v2/session.md`。本 wiki 目录下源码在 `../../../opencode/`。
- **工具 ground truth**：以 `packages/core/src/plugin/internal.ts`、`packages/core/src/codemode/tool.ts`、`packages/core/src/plugin/provider/opencode-watches.ts` 与 `packages/plugin-browser/src/rpc.ts` 的注册为准（共 96 个静态声明工具 + 动态 MCP 工具）。
- **设计动机权威来源**：`specs/v2/*.md`（`session`、`tools`、`push`、`event-stream-architecture`、`provider-policy`、`gateway-model-discovery`、`identities`、`catalog-config-plugin-lifecycle`）、根 `AGENTS.md` 及各包 `AGENTS.md` / `README.md`。
- **写作/机读/lint 规范**：见 `conventions.md`。

## 方法 & 状态

本轮重整自 `7945de2089`（v1.18.33）升级至 **`b1bb6ba41f`**（OpenCode `2.6.7`，官方 `dev`，16,515 commits / 20,789 files），退役 48 个已删除 V1/旧包节点，保留并按 2.x 重写 141 个节点，新增 39 个 2.x 工具/子系统/服务节点，共 **180 个 verified 节点 + 13 个 grouped-catalog 组**。

| Tier | 范围 | 节点数 | 状态 |
|---|---|---:|---|
| T0 spine | 端到端脊柱（9）+ worked traces（4） | 13 | verified |
| T1 surface | tools（25）+ agents/prompts/cli/config/providers/server-api/sdk/plugin-api（24） | 49 | verified |
| T2 subsystems | tools/session-v2/model-layer/execution/integrations/persistence/tui/server/clients/infra/peripheral | 92 | verified |
| T3 reference | tool/ai/config/env/db/id/formatter/tui catalog + events/glossary/package-index/data-model/uncertainty | 26 | verified |

更新入口以 `index.json.updated` 与各节点 `updated` 为准；`tools/reconcile.mjs` 负责 frontmatter→`index.json` 同步、退役裁剪及 `_staging/uncertainty-*.md` 合并，`tools/lint.mjs` 负责结构、引用与证据锚点机械校验。
