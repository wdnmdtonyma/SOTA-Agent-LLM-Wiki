---
id: tool.classify
title: Classify 分类与决策工具
kind: tool
tier: T1
v: v2
source:
  - packages/core/src/tool/plugin/classify.ts
  - packages/core/src/tool/plugin/media-model.ts
symbols: [ClassifyTool, name, description, Input, Output, Plugin]
related: [subsys.tools.v2, model-layer.ai-multimodal, model-layer.model-catalog-v2, tool.media-generate, tool.opencode, ref.tool-catalog]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `classify` 是共享 `MediaModel` 可用性观测逻辑的轻量级结构化分类工具，仅在当前目录存在 `decision` 类型模型时注册，支持对文本、多模态/结构化部件或单个 JSON 对象批量执行 `predicate`、`choice`、`score` 三类概率判断。

## 能回答的问题

- `classify` 的注册门控、模型选择规则与 `codemode` 设置是什么？
- `input` 字段如何兼容纯文本、部件数组与单个 JSON 对象三种传入形态？
- `predicate`、`choice`（含数字自动转字符串）、`score` 三种题型的输出结构以及直连模式下的单行摘要格式是什么？

## 1. Identity

| 属性 | 值 |
|---|---|
| Wire name | `classify` [E: packages/core/src/tool/plugin/classify.ts:23] |
| Namespace | 无（顶层） |
| Code Mode | `true`（`tools.classify`）[E: packages/core/src/tool/plugin/classify.ts:128] |
| 插件 ID | `opencode.tool.classify` [E: packages/core/src/tool/plugin/classify.ts:100] |
| 门控条件 | `ctx.model.list({ types: ["decision"] })` 非空时注册，通过 `MediaModel.observeAvailability` 监听 `model.updated` 动态 reload [E: packages/core/src/tool/plugin/classify.ts:121] |

## 2. 用途定位

- 使用无法推理/写作的专用决策模型（`decision`）输出校准概率，适合批量打标、过滤、打分和 yes/no 校验，避免浪费主对话模型 token [E: packages/core/src/tool/plugin/classify.ts:25]。
- 推荐将模糊判断拆分为多个可检验的小问题并在一次调用中并行询问（不同输入之间则并行多次调用）。

## 3. 输入 Schema

定义于 `ClassifyTool.Input` [E: packages/core/src/tool/plugin/classify.ts:48]：

| 字段 | 类型 | 必填 | 默认 | 约束 | 说明 |
|---|---|---|---|---|---|
| `input` | `string \| Part[] \| Record<string, Json>` | 是 | — | 非空部件数组 | 解码规则：字符串包装为 `[{ type: "text", text }]`；数组保持原样；对象若本身符合 `{ type: "text"\|"json", ... }` 则单元素包装，否则包装为 `{ type: "json", value: obj }` |
| `questions` | `Question[]` | 是 | — | `minLength(1)`，题目 `name` 唯一 | 三种题型：`predicate`（陈述句成立概率）、`choice`（固定集合多选一，数字选项经 `Schema.decodeTo` 转为字符串）、`score`（有序等级，最低分在前）；schema 经 `withoutDescriptions` 压缩长度 |
| `model` | `string` | 否 | 自动选择 | `"providerID/modelID"`（**不支持** `#variant`） | 仅在用户显式指定决策模型时传入 |

## 4. 输出 & 大小/截断限制

- **`Output`**：`Record<string, PredicateAnswer | ChoiceAnswer | ScoreAnswer | ErrorAnswer>`（按题目 `name` 为键，并省略每个 answer 对象内部重复的 `name` 字段）[E: packages/core/src/tool/plugin/classify.ts:88]。
- **直连文本 `content`**：每题一行摘要，概率四舍五入至 2 位小数：
  - `error`：`<name>: error <reason>[: <message>]`
  - `predicate`：`<name>: <true|false> <max(p, 1-p)>`
  - `choice` / `score`：`<name>: <top> <p> [(<runnerUp> <p>, ...)]`（仅列出概率 ≥ `0.1` 的次高竞争项）。
- **Metadata**：附带 `{ model: ref, cost?, tokens? }`。
- 无自定义截断限制。

## 5. 权限

执行器内部不调用 `permission.assert`，仅依赖工具注册表默认的 whole-tool filtering（action: `"classify"`）。

## 6. `execute()` 走读

1. **解析模型**：`resolveModel` 调用 `MediaModel.resolveModel`（`kind: "decision"`），先选会话同 provider 最新决策模型，否则选第一个可用决策模型；拒绝 `#variant` 格式。
2. **调用决策 API**：调用 `ctx.experimental.generate.decisions({ model, input, questions })` [E: packages/core/src/tool/plugin/classify.ts:137]。
3. **整形输出**：将 `result.answers` 转换为以 `name` 为键的 `output` 字典，同时为直连调用生成单行 `content` 与携带 `cost`/`tokens` 的 `metadata`；预期外错误由 `toolFailure("Unable to classify")` 封装。

## 7. 设计动机、边缘情况与陷阱

- **数字 choice 兼容**：模型经常把 1–5 评分传成数字而非字符串，schema 通过 `Schema.decodeTo` 在解码时统一转字符串、编码时转回数字。
- **双通道返回**：Code Mode 脚本读取结构化 `output` 方便直接 `if (res.bug.probability > 0.8)`，而直连调用读取紧凑单行文本 `content` 节省上下文。
- **Schema 瘦身**：`Input` 与 `Output` 都使用 `withoutDescriptions(...)` 去除底层 `@opencode/schema/generate` 类型的冗余描述字段，缩短工具定义提示。

## Sources

- `packages/core/src/tool/plugin/classify.ts`
- `packages/core/src/tool/plugin/media-model.ts`

## 相关

- [工具子系统 V2](../../subsystems/tools/v2.md)
- [多模态 AI 子系统](../../subsystems/model-layer/ai-multimodal.md)
- [模型目录 V2](../../subsystems/model-layer/model-catalog-v2.md)
- [媒体生成工具](./media-generate.md)
- [OpenCode 工具](./opencode.md)
- [工具目录](../../reference/tool-catalog.md)
