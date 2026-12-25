# pi 源码 LLM Wiki

一份给 **agent 检索/消费**(其次:可问答 → onboarding)的知识库,覆盖 **pi**(`pi/`)的真实源码——一个含 **12 个源码 package workspace + `apps/` 下 `roam`/`roam-mac`/`roam-windows` + 3 个 workspace extension-example** 的 TypeScript monorepo,一个**自扩展的编码 agent harness**:telemetry contracts + 无 eval JSON Schema 校验器(`pi-schema`) + 跨进程 object/plugin/surface runtime(`chord`) + 差分渲染 TUI + QuickJS WASM codemode sandbox + 独立 MCP client + 多 provider LLM 引擎 + durable conversation/document/Harness runtime + Rust daemon 远程/本地执行环境(`pi-env`) + 可复用 Agent loop + 交互式编码 agent CLI + 单人多会话应用 `pi-roam` + private eval harness。细到每个工具的字段与设计动机。

## 这是 LLM wiki,不是书

按 LLM-wiki 通行建议(DeepWiki / llms.txt / LLM 文档实践)+ 本项目方法论组织。四条支柱:

1. **机读入口** —— `llms.txt`(人机皆读)+ `index.json`(机读清单):列出每个节点 + 一句话 + 源文件。agent 先读它 / grep 定位,而非翻线性目录。
2. **自包含节点** —— 每页一个概念,**单独被检索出来也完整**;用**显式实体名**(写 `AgentSession`,不写"见上文那个 session");H2/H3 层级可预测。
3. **证据可机器校验** —— 每条非显然论断挂源码路径,分级 `[E]` explicit / `[I]` inferred / `[U]` unknown。
4. **分层 + 图** —— T0 脊柱 / T1 模型·用户·集成可见面 / T2 内部子系统 / T3 符号 catalog;架构与数据流用 mermaid。

> 消费模型:**读 md + grep,不建向量**。优化的是"一个概念一个文件、路径可预测、可 grep",而非向量 chunk 技巧。优先级:① agent 消费 ② 可问答 ③ onboarding。

## pi 的形态(决定本 wiki 的画像)

- **真源码**:pi 是公开真实工程,**git 仓 + 各包测试(`./test.sh`)+ 完整 `packages/coding-agent/docs/`(30 篇)**。证据以 `[E]` 为主;**staleness 用 pi git SHA**,节点 `updated:` 记 fill 时的 pi HEAD 10 位短 SHA。
- **TypeScript monorepo**:Node ≥22.19(`pi-roam` 需 Node ≥26.15.1)/ Bun 双运行时,Biome + TypeScript 7.1.1-rc。源路径一律相对 `pi/`(如 `packages/coding-agent/src/...`、`apps/roam/src/...`)。
- **★ 分层栈 = 全 wiki 的组织主线**:pi 把"可复用运行时"与"产品"分层:
  - **`@earendil-works/pi-telemetry`** = vendor-neutral telemetry contracts（`.` / `./render` / `./testing`）。
  - **`@earendil-works/pi-schema`** = 无 eval 的 JSON Schema Draft 2020-12 / 7 builders 与闭包编译校验器。
  - **`@earendil-works/chord`** = 跨进程 object / document / store / link / plugin / web & terminal surface runtime。
  - **`pi-tui`** = 独立可复用的差分渲染终端 UI 库(渲染循环、自适应帧率、编辑器、键盘协议、LaTeX、fullscreen search)。
  - **`pi-codemode`** = QuickJS WASM sandbox，跑模型写的工具脚本；**`pi-mcp`** = 独立 MCP client（stdio / Streamable HTTP / stateless `2026-07-28` / OAuth）。
  - **`pi-ai`** = 多 provider 统一 LLM API（43 `builtinProviders()` + 单独导出的 `googleAiUltraProvider`，44 个静态 `*.models.ts` 分片；11 chat wire API + 3 image API + 5 classifier API；`packages/ai/catalog/` 模块化生成）。完整模型值在 generated/gitignored JSON。
  - **`pi-durable`** = durable conversation / task / document runtime + 可复用 `Harness`（Memory / IndexedDB / JSONL / SQLite schema v3 / Chord Store + `./codemode` / `./tool-search` / `./images` / `./tools`）。**不是** coding-agent `SessionManager` JSONL 的替代。
  - **`pi-env`** = Rust `pi-env` daemon 与 Durable `RemoteExecutionEnv` / `LocalExecutionEnv` / `DaemonCommandsExecutionEnv`（SSH TOFU、PTY/kept terminals、HTTP）。
  - **`pi-agent-core`** = **可复用** Agent loop：`Agent`、turn → provider stream → 工具调用 → state、`finishTurn`/`prepareRequest`（依赖 `pi-ai` 与 `pi-schema`）。不再包含 session/harness/compaction/skills。
  - **`pi-coding-agent`** = **产品**:8 个内置工具(bash/read/edit/write/grep/find/ls + 可选 Windows `powershell`)、**扩展系统(自扩展招牌)**（含 replaceable `codemode` / `tool-search` / `mcp` 与不可替换 `llama.cpp`）、skills、slash 命令、三种模式(interactive TUI / RPC / print)、配置/信任/会话管理。1.2.0 起不再依赖 `chord`，install telemetry 已在 1.7.0 移除。
  - **`apps/roam`**（`@earendil-works/pi-roam`）= 基于 Chord + Durable + `pi-env` 的单人多会话 server/workers 与 44 个内置插件，配 `apps/roam-mac`（SwiftUI/`PiKit`）与 `apps/roam-windows`（WinUI 3/WebView2）。
  - **`pi-evals`** = private 行为评测 consumer。旧 `packages/protocol`、`packages/client`、`packages/server`、`packages/coding-agent/src/client`、`src/cli/experimental`、`src/experimental` 下的 server/worker 栈（仅保留 `source-resolver.ts`）与 `pi-session-backend-sqlite-node` 均已删除。
  - 根 build 顺序为 **telemetry → schema → chord → tui → codemode → mcp → ai → durable → env → agent → coding-agent**（`evals` 与 `apps/roam` 不在根 `build`）。
  - 每个节点 frontmatter 带 `pkg: telemetry | schema | chord | tui | codemode | mcp | ai | durable | env | agent | coding-agent | roam | evals | cross`,使分层可 grep。
- **范围**:**全 monorepo 同深度**——含 TUI 渲染细节、实验性 server,均逐子系统覆盖。

## 结构

```
llms.txt          入口索引(agent 从这里定位;人也能读)
index.json        机读节点清单(nodes[] 具体节点 + groups[] grouped-catalog)
README.md         本文件:向导 + 四支柱 + 证据图例 + pi 画像
conventions.md    节点模板 + frontmatter schema(含 pkg)+ 证据分级 + L1 lint 规则 + pi ground-truth 约定
RUN.md            填充令(给 codex 执行者):读序 / 填序 / L1→L2→L3 循环 / 工具与 provider ground truth
spine/            T0 端到端"怎么跑"(mermaid 先行,自包含)+ worked traces
surface/          T1 可见面:tools/ cli/ modes/ config/ providers/ extensions/ skills/ prompts/ commands/ sdk/ sessions/ trust/ misc/
subsystems/       T2 内部子系统:chord/ ai/ durable/ agent-core/ protocol/ client/ coding-agent/ tui/ server/ session-backends/ telemetry/ evals/
reference/        T3 符号·类型·catalog(provider/model/wire/config/slash/keybinding/rpc/extension-event/env…)· glossary · 不确定项 · package 索引
tools/            lint/reconcile + 默认 dry-run 的 evidence rebase 工具
_staging/         并发填充时各批次的 uncertainty-<batch>.md 暂存
_fill-prompts.md  并发填充的批次清单(给 codex 的分批令)
```

## 证据图例

- `[E]` explicit —— 源码直证,尽量带路径:`[E: packages/agent/src/agent-loop.ts:304]`(相对 `pi/`)
- `[I]` inferred —— 基于代码的合理推断,未完全证实
- `[U]` unknown —— 待查 / 待证实(汇总进 `reference/uncertainty.md`)

每个节点 frontmatter 带页级 `evidence:` 主导级。校验时独立 subagent 逐条对照源码证伪 `[E]`。

## 约定 / 前提

- **语言**:中文讲解;代码 / 字段 / 类型 / 包名 / 文件路径 / 协议方法名一律保留英文。
- **源路径基准**:一律相对 `pi/`(monorepo 根),如 `packages/coding-agent/src/...`、`packages/ai/src/...`、`packages/coding-agent/docs/rpc.md`。本 wiki 目录下源码在 `../../../pi/`。
- **工具 / provider / 命令 ground truth**:见 `conventions.md` 第 7 节(`core/tools/index.ts` / `providers/all.ts` / `slash-commands.ts` / `rpc-types.ts` …)。不以 survey 清单为准。
- **写作/机读/lint 规范**:见 `conventions.md`。

## 方法 & 状态

逐节点循环:**影响重算 → 读源码更新 → 独立 L2 证伪 → 修复 → reconcile/lint**。当前 **190 个节点全部 verified 于 pi `cd9c7cd4bc`**。本轮从 `b9ab918c62` 覆盖上游 **v1.0.4–v1.11.0 + Unreleased**（9,423 commits：移除 `protocol`/`client`/`server` 与 `coding-agent` experimental 树及 install telemetry；新增 `pi-schema`、`pi-env`、`apps/roam*`、Chord v2 重写、`google-interactions` / `google-ai-ultra`、MCP `2026-07-28`、模块化 `packages/ai/catalog/`、`models.json` image/classifier、`ModelRuntime.dispose()`、OSC 7501/7577 与自适应帧率）。审计见 `_UPDATE-SCOPE.md`。

| Tier | 范围 | 节点数 | 状态 |
|---|---|---|---|
| T0 spine | 端到端脊柱(9)+ worked traces(3) | 12 | ✅ 完成 |
| T1 surface | tools、CLI、modes、config、providers、extensions、MCP、codemode、roam 与其它用户可见面 | 37 | ✅ 完成 |
| T2 subsystems | telemetry(1)+ schema(1)+ chord(3)+ tui(22)+ codemode(1)+ mcp(1)+ ai(30)+ durable(3)+ env(1)+ agent(6)+ coding-agent(38)+ roam(1)+ evals(2) | 110 | ✅ 完成 |
| T3 reference | ai(6)+ agent(5)+ coding-agent(14)+ tui(3)+ cross(3) | 31 | ✅ 完成 |

后续更新以 `RUN.md` 的 L1→L2→L3 流程、`index.json.updated` 与节点 `updated` 为 staleness 门槛。
