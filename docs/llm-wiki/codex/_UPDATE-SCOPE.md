# UPDATE SCOPE — Codex Wiki（1cc7e23612 → c38deaad74）

> 日期：2026-12-24
>
> **旧 Wiki 基线**：`1cc7e2361237ce7244430ee1d581c77f95c57ac8`
> **点时快照 target**：`c38deaad741577294d6fc4769532ec6c3d07dc79`（更新开始时的官方 `origin/main`；结束时未复拉）
> **跨度**：4198 commits · 8182 files changed · +1,193,632 / -286,654
> 节点模板与证据分级仍以 `conventions.md` 为准；本轮写作令见 `_staging/UPDATE-BRIEF-c38deaad74.md`。

复现：

```bash
git -C codex fetch origin main
git -C codex rev-list --count 1cc7e2361237ce7244430ee1d581c77f95c57ac8..c38deaad741577294d6fc4769532ec6c3d07dc79
git -C codex diff --shortstat 1cc7e2361237ce7244430ee1d581c77f95c57ac8 c38deaad741577294d6fc4769532ec6c3d07dc79
```

## 1. 影响分类

以基线 185 个节点为总体，按各页 `source:` 与 `[E:]` 引用的路径统计。

| 分类 | 节点数 | 判定 |
|---|---:|---|
| 有引用路径消失 | 27 | base 有、target 无（含移动与删除），共 45 个路径 |
| 重改动 | 116 | 引用路径合计 churn ≥ 2,000 行 |
| 轻改动 | 41 | 至少一个引用路径有改动 |
| 未改动 | 1 | 引用路径无改动 |

本轮分类口径包含 `[E:]` 路径，与上一轮只看 `source:` 的 A/B/C/D 不可直接比较。

机械 rebase（`tools/rebase-evidence.mjs --write --safe-only`）：181 files，18490 citations；逐字匹配 15411（实际改写 13413）；跳过低置信 2393（contextual / fuzzy）；unresolved 686。

## 2. 计数变化

| 面 | 1cc7e23612 | c38deaad74 |
|---|---:|---:|
| workspace members | 153 | 177 |
| `ext/` 目录 | 16 | 17 |
| Features | 152 | 266（新增 114，无删除） |
| `Op` | 29 | 34 |
| `EventMsg` | 83 | 88 |
| Slash 命令 | 62 | 68 |
| ConfigToml 顶层字段 | 104 | 109 |
| CLI 顶层子命令 | 30 | 29 |
| client requests | 170 | 200 |
| server notifications | 85 | 90 |
| server requests | 11 | 10 |
| RPC 合计 | 266 | 300 |

CLI root/global flag 条目本轮未重数，`group.cli` 因此不再记 `instance_count`。

## 3. 主要架构变化

- `SessionTask` / `TaskKind` / `RunningTask` 移除，改为 `TurnKind` + `ActiveTurn` 阶段机 + `RunningTurn`；turn input 与审批类回答走 core 内部 `SubmissionOp`。
- `codex cloud` / `apply` / `stdio-to-uds` 子命令与 `cloud-tasks*` crate 移除；云端改为 `--cloud` / `--env` flag 与 `codex-cloud-client`。
- patched zsh、`shell-escalation` crate、execve-wrapper 移除。
- Linux Landlock 文件系统 enforcement 移除，改用 bubblewrap。
- TypeScript SDK 从 `codex exec --experimental-json` 改为每个 turn 起一个 `codex app-server`。
- 新增 MultiAgent V3、Guardian V3、async speculative compaction（默认关）、TUI 多 backend。
- hooks 事件 12 → 14；`/status` 从 history 卡片改为 bottom-pane `StatusView`。
- `approval_policy = "untrusted"` 配置值被拒绝；`-c/--config` 标为 deprecated。

## 4. 执行

- feature-flags 页由脚本从 `FEATURES` 重生成。
- 其余 184 页分 16 批写作 subagent，同时最多 6 个，合计约 4.8M subagent tokens。
- 独立 L2：6 个 verifier（见第 5 节）；开始时同时 6 个，此后上限 2。
- 主会话：reconcile 同步 index、修 14 处重复 symbol 与 19 处落在空行/注释的锚点、更新 `README.md` / `llms.txt` / `index.json.groups`。

## 5. L2 证伪与验证边界

写作完成后，6 个独立 verifier 对照源码对 **30 / 185** 页做了证伪并就地修正（一轮，未做 L2b 复查）。

| 范围 | 页数 | 查出的代表性错误 |
|---|---:|---|
| thread-store、rollout-persistence | 2 | `thread/start`/`fork` 确实会 reserve thread id（原文称无调用方）；`StateDbOnly` 返回错误而非空页 |
| approval-guardian ×2、instruction-assembly、env-vars | 4 | workload identity 标记变量列错；Guardian 默认模式、结构体字段与类型写错；缺多个 env var |
| spine（两批） | 11 | 不存在的 `RegularTask` 类型；MCP/extension/dynamic 工具与 sandbox 的关系画错；full fork 的历史清理描述相反 |
| turn-engine、session-lifecycle、session-tasks、3 个协议 catalog | 6 | prompt 并非总带全部 tool specs；compaction 失败的返回值；Op 34、EventMsg 88 逐实例复核无误 |
| TS SDK、SDK 架构、exec-command、apply-patch、spawn-agent-v2 | 7 | role 不只能收紧父配置，还能覆盖 model 与 instructions |

被抽查的多数批次都查出了事实错误，**其余 155 页应按“可能含同类错误”对待**。

- 其余 155 页只有写作方自核；`status: verified` 在这些页上强度低于上一轮。
- 这 155 页的写作批次重点核对陈旧锚点与相关论断；未变化段落和逐字匹配的锚点大多没有逐条重读。
- 已证伪的 30 页也有未覆盖处：部分 payload 字段、`process-lifecycle` 多数只看引用行、env-vars 未穷尽测试与终端探测变量。
- `node tools/lint.mjs` 0 error；未运行任何 Rust / SDK 测试。

## 6. 节点集合与后续

节点集合仍为 185，无新增、无退役。两页改为移除说明：`subsystems/cloud/cloud-tasks.md`、`subsystems/exec-sandbox/shell-escalation.md`。`subsystems/cloud/cloud-task-api.md` 改写为 `codex-cloud-client`，路径和 id 沿用旧名。

尚无独立页面的候选：

- message board（`message-board*`、`agent-message-board-host`）
- Guardian V3、async compaction
- `stop_agent`、`list_agent_models` 工具
- plugin-host、Vertex AI provider、应用网络策略与 credential masking
- EMA / gateway OAuth
- TUI 多 backend 与 agents overview
- TS SDK app-server 传输层、responses-api-proxy 认证
- rollout 图片外置与 image DB

## 7. 状态

185 个节点 `updated: c38deaad74`。改动尚未提交（含父仓 `codex` gitlink）。
