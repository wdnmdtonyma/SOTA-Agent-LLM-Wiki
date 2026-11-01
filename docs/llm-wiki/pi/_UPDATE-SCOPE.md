# UPDATE SCOPE — Pi Wiki（4c6fb7cfe8 → b9ab918c62）

> 开始日期：2026-10-05
>
> **base**（上一轮 verified）：`4c6fb7cfe8c538a668726f6f8b3554098c39faee`
>
> **target**（官方 `earendil-works/pi` `origin/main`）：`b9ab918c626ad3dd5edb58de037540f9467def88`（产品 **1.0.3** + `[Unreleased]`）
>
> 方法仍以 `RUN.md` 和 `conventions.md` 为准。本轮：影响分级 → 精确 `[E:]` rebase → 行为变更节点重写 → 独立 L2 → L3 → 复核 `l2_fixes_hold` → reconcile ×2 → lint。

## 1. 上游跨度

```text
30 commits
143 files changed
4870 insertions(+)
674 deletions(-)
```

上游 release：`v1.0.2` / `v1.0.3`。HEAD：`fix(coding-agent): keep syntax colors on multiline tokens`。`git diff --name-status`：**16 A / 2 D / 125 M**。删除的是 `packages/ai/src/providers/azure-openai-responses.ts` 与 `.models.ts`，由 `providers/azure.ts` 与 `azure.models.ts` 接上。没有包增减，节点数仍是 **195**。

## 2. 影响分级

对照基线 `index.json` 的 `source[]`（`_staging/impact-b9ab918c62.json`）：

| 分级 | 数量 | 处理 |
|---|---:|---|
| A-BROKEN | 2 | provider / model catalog 改到 `azure.ts` / `azure.models.ts` |
| B-HEAVY | 0 | — |
| C-DRIFT | 97 | 行为变更页重写；其余精确 rebase + SHA bump |
| D-CLEAN | 96 | SHA bump |

## 3. 必须覆盖的行为

| 主题 | 承载节点 |
|---|---|
| provider id `azure`；wire 仍有 `azure-openai-responses`，另加 `openai-completions` | `subsys.ai.azure-openai-responses`、`ref.ai.provider-catalog`、`ref.ai.model-catalog`、`surface.providers.overview` |
| `samplingParamsByThinkingLevel` | OpenAI Completions / Responses、`ref.ai.core-types`、`subsys.coding-agent.model-registry` |
| 取消中的 OAuth refresh 仍落盘 | `subsys.ai.auth-resolution`、`surface.providers.auth` |
| codemode `image()` 落盘；输出文件 `0o600` | `surface.codemode.overview`、`subsys.coding-agent.codemode`、output-truncation / mcp / bash |
| Home/End 留给 editor；transcript 用 Ctrl+Home/End；死终端不记 crash | interactive、keybinding catalogs、`subsys.coding-agent.theme-controller` |
| durable `openBinaryReader` / `watch` / progress / provider session UUID | `subsys.durable.runtime`、`subsys.durable.harness` |
| 公开包 **1.0.3** | spine、`ref.package-index`、README / llms.txt |

runtime providers **42**，static model buckets **42**，env **110**，keybindings **90**。builtin tools 仍是 8。

## 4. 证伪

独立 L2 覆盖 Azure / catalogs、采样、OAuth、durable、输出文件、键位与版本。L3 按报告收窄行号和过度概括。第二轮复核 `l2_fixes_hold=true`（`_staging/l2-b9ab918c62-confirm.md`）。报告：`_research/update-4c6fb7cfe8-b9ab918c62-l2.md`。

机械 SHA 页未逐页 L2。未安装 `node_modules`，未跑上游测试。`packages/ai/src/providers/data/azure.json` 被 gitignore，模型字段以生成器为准。

## 5. 最终验证

```bash
git -C pi rev-parse --short=10 HEAD   # b9ab918c62
node docs/llm-wiki/pi/tools/reconcile.mjs
node docs/llm-wiki/pi/tools/reconcile.mjs   # 第二次：0 节点更新
node docs/llm-wiki/pi/tools/lint.mjs
```

完成条件：195 verified / 0 planned；lint 0 error；二次 reconcile 幂等。父仓工作树里的 `pi` gitlink 指向 `b9ab918c626ad3dd5edb58de037540f9467def88`。
