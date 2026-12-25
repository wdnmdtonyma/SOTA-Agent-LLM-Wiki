---
id: tool.view-image
title: view_image 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/ext/guardian-reviewer/src/settings.rs, codex-rs/core/src/tools/handlers/view_image_spec.rs, codex-rs/core/src/tools/handlers/view_image.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/image_preparation.rs, codex-rs/tools/src/image_detail.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/tools/src/tool_spec.rs, codex-rs/protocol/src/models.rs, codex-rs/protocol/src/openai_models.rs, codex-rs/features/src/lib.rs]
symbols: [create_view_image_tool, ViewImageToolOptions, ViewImageHandler, ViewImageOutput, can_request_original_image_detail, unified_image_budget_enabled, VIEW_IMAGE_TOOL_NAME]
related: [subsys.core.tool-system, subsys.core.tool-router]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `view_image` 是 Codex 的本地图片读取 function tool：模型传本地 `path`，handler 按选中 environment cwd 读 metadata 和 file bytes，处理成 data URL，并把结果作为 Responses API `input_image` content item 返回给模型。[E: codex-rs/core/src/tools/handlers/view_image_spec.rs:39][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:45][E: codex-rs/core/src/tools/handlers/view_image.rs:147][E: codex-rs/core/src/tools/handlers/view_image.rs:157][E: codex-rs/core/src/tools/handlers/view_image.rs:181][E: codex-rs/core/src/tools/handlers/view_image.rs:208][E: codex-rs/core/src/tools/handlers/view_image.rs:260]

## 能回答的问题

- `view_image` 的 wire name、ToolSpec 类型和 schema 字段是什么?
- `detail` 字段何时出现在 schema 中，runtime 又接受哪些值?
- `unified_image_budget` 如何改变 schema、输出和 default detail?
- handler 如何检查模型 image input 能力和 original detail 能力?
- path 如何相对 environment cwd 解析并受 sandbox context 约束?
- Guardian reviewer 为什么也能看到它?
- 输出为什么是 `input_image` content item?
- 它是否支持 parallel tool calls?

## 1 Identity

| 项 | 值 |
|---|---|
| wire name | `ViewImageHandler::tool_name()` 返回 plain `"view_image"`；schema constructor 使用 `VIEW_IMAGE_TOOL_NAME`，协议常量值也是 `"view_image"`。[E: codex-rs/core/src/tools/handlers/view_image.rs:80][E: codex-rs/core/src/tools/handlers/view_image.rs:81][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:40][E: codex-rs/protocol/src/models.rs:1948] |
| concrete handler | `ViewImageHandler` 保存 `ViewImageToolOptions`；`spec()` 调用 `create_view_image_tool(self.options)`。[E: codex-rs/core/src/tools/handlers/view_image.rs:40][E: codex-rs/core/src/tools/handlers/view_image.rs:41][E: codex-rs/core/src/tools/handlers/view_image.rs:84][E: codex-rs/core/src/tools/handlers/view_image.rs:85] |
| ToolSpec | `create_view_image_tool` 返回 `ToolSpec::Function(ResponsesApiTool { ... })`，并声明 `output_schema: Some(view_image_output_schema(options))`。[E: codex-rs/core/src/tools/handlers/view_image_spec.rs:16][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:39][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:46] |
| handler exposure | handler 未覆盖 `exposure()`，因此使用 `ToolExecutor` 默认 Direct。[E: codex-rs/core/src/tools/handlers/view_image.rs:79][E: codex-rs/tools/src/tool_executor.rs:126][E: codex-rs/tools/src/tool_executor.rs:127] |

`ViewImageToolOptions` 有三个字段：`can_request_original_image_detail`、`unified_image_budget`、`environment_id_description: Option<&'static str>`。[E: codex-rs/core/src/tools/handlers/view_image_spec.rs:10][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:11][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:12][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:13]

## 2 用途定位

`view_image` 用于图片已经存在于可访问文件系统上、需要视觉检查的场景。它不是简单返回路径或文本摘要，而是把图片编码进 `FunctionCallOutputContentItem::InputImage`，让下一步模型直接接收视觉输入。[E: codex-rs/core/src/tools/handlers/view_image_spec.rs:41][E: codex-rs/core/src/tools/handlers/view_image.rs:258][E: codex-rs/core/src/tools/handlers/view_image.rs:260][E: codex-rs/protocol/src/models.rs:2282][E: codex-rs/protocol/src/models.rs:2111][E: codex-rs/protocol/src/models.rs:2287]

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 默认 | 说明 | 校验/运行时 |
|---|---|---:|---|---|---|
| `path` | string | 是 | 无 | schema 固定包含 `path`，required 只包含 `path`。[E: codex-rs/core/src/tools/handlers/view_image_spec.rs:18][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:19][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:45] | handler 将 `path` join 到选中 environment cwd，再通过 environment filesystem 读取 metadata 与 bytes。[E: codex-rs/core/src/tools/handlers/view_image.rs:147][E: codex-rs/core/src/tools/handlers/view_image.rs:147][E: codex-rs/core/src/tools/handlers/view_image.rs:157][E: codex-rs/core/src/tools/handlers/view_image.rs:181] |
| `detail` | enum string | 否 | `high` | 只有 `can_request_original_image_detail && !unified_image_budget` 时 schema 才插入；schema enum 是 `high` 和 `original`。[E: codex-rs/core/src/tools/handlers/view_image_spec.rs:21][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:23][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:25] | runtime 仍显式接受省略、`high`、`original`，即使 schema 已隐藏该字段；其它字符串报错。unified budget 开启时直接使用 Original。[E: codex-rs/core/src/tools/handlers/view_image.rs:135][E: codex-rs/core/src/tools/handlers/view_image.rs:137][E: codex-rs/core/src/tools/handlers/view_image.rs:138][E: codex-rs/core/src/tools/handlers/view_image.rs:198][E: codex-rs/core/src/tools/handlers/view_image.rs:199] |
| `environment_id` | string | 否 | primary environment | `environment_id_description` 为 `Some` 时 schema 插入该字段：开启 `PerEnvironmentContext` 或处于 multiple environment 时给出。[E: codex-rs/core/src/tools/handlers/view_image_spec.rs:32][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:33][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:35][E: codex-rs/core/src/tools/spec_plan.rs:150][E: codex-rs/core/src/tools/spec_plan.rs:153][E: codex-rs/core/src/tools/spec_plan.rs:158][E: codex-rs/core/src/tools/spec_plan.rs:160][E: codex-rs/core/src/tools/spec_plan.rs:1880] | 环境解析在 runtime 层完成（`environments_for_input`），handler 用 `selected_executor` 取得唯一 executor。[E: codex-rs/core/src/tools/handlers/view_image.rs:146][E: codex-rs/core/src/tools/handlers/view_image.rs:231][E: codex-rs/core/src/tools/handlers/view_image.rs:235][E: codex-rs/core/src/tools/handlers/mod.rs:209][E: codex-rs/core/src/tools/handlers/mod.rs:214][E: codex-rs/core/src/tools/handlers/mod.rs:216] |

`parameters` 关闭 additional properties；`output_schema` 的 object 也关闭 additional properties。[E: codex-rs/core/src/tools/handlers/view_image_spec.rs:45][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:60]

## 4 输出

默认 output schema 只有 required `image_url`。`unified_image_budget` 关闭时才追加 required `detail` enum `high` / `original`。[E: codex-rs/core/src/tools/handlers/view_image_spec.rs:51][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:59][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:62][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:64][E: codex-rs/core/src/tools/handlers/view_image_spec.rs:68]

普通 tool response item 是 `FunctionCallOutputBody::ContentItems(vec![InputImage { image_url, detail }])`，外层 success 为 true；code-mode nested result 在 unified budget 下只返回 `{ image_url }`，否则返回 `{ image_url, detail }`。[E: codex-rs/core/src/tools/handlers/view_image.rs:258][E: codex-rs/core/src/tools/handlers/view_image.rs:260][E: codex-rs/core/src/tools/handlers/view_image.rs:264][E: codex-rs/core/src/tools/handlers/view_image.rs:268][E: codex-rs/core/src/tools/handlers/view_image.rs:258][E: codex-rs/core/src/tools/handlers/view_image.rs:279][E: codex-rs/core/src/tools/handlers/view_image.rs:282]

## 5 注册与门控

`add_core_utility_tools` 在 `Feature::ViewImage` 开启时注册 `ViewImageHandler`，注册本身不再要求 turn 有 environment。`Feature::ViewImage` 是 Stable，默认开启。[E: codex-rs/core/src/tools/spec_plan.rs:1871][E: codex-rs/core/src/tools/spec_plan.rs:1872][E: codex-rs/features/src/lib.rs:1383][E: codex-rs/features/src/lib.rs:1387]

Guardian reviewer 的 `reviewer_tool_policy()` 把 `view_image` 列入 allowed tools，并要求 Managed sandbox。通过 `add_core_tool_sources` 后，`Feature::ViewImage` 开启时注册同一个 handler。[E: codex-rs/ext/guardian-reviewer/src/settings.rs:43][E: codex-rs/ext/guardian-reviewer/src/settings.rs:50][E: codex-rs/ext/guardian-reviewer/src/settings.rs:58][E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/tools/spec_plan.rs:1871][E: codex-rs/core/src/tools/spec_plan.rs:1872]

environment id 描述由 `executor_environment_id_description()` 决定。[E: codex-rs/core/src/tools/spec_plan.rs:150][E: codex-rs/core/src/tools/spec_plan.rs:151][E: codex-rs/core/src/tools/spec_plan.rs:1880]

`unified_image_budget` 来自 `unified_image_budget_enabled`：需要 `Feature::UnifiedImageBudget`，并且模型是 responses lite 或支持 original detail。[E: codex-rs/core/src/image_preparation.rs:83][E: codex-rs/core/src/image_preparation.rs:87][E: codex-rs/core/src/image_preparation.rs:88][E: codex-rs/core/src/tools/spec_plan.rs:1876][E: codex-rs/features/src/lib.rs:2606][E: codex-rs/features/src/lib.rs:2617]

original detail 能力来自 `can_request_original_image_detail(&turn_context.model_info)`，该 helper 当前直接读取 `ModelInfo.supports_image_detail_original`。[E: codex-rs/core/src/tools/spec_plan.rs:1873][E: codex-rs/tools/src/image_detail.rs:6][E: codex-rs/tools/src/image_detail.rs:7][E: codex-rs/protocol/src/openai_models.rs:496]

handler 还有 runtime gate：当前模型的 `input_modalities` 必须包含 `InputModality::Image`，否则直接拒绝。[E: codex-rs/core/src/tools/handlers/view_image.rs:102][E: codex-rs/core/src/tools/handlers/view_image.rs:107][E: codex-rs/core/src/tools/handlers/view_image.rs:109]

## 6 parallel support

`ViewImageHandler::supports_parallel_tool_calls()` 返回 true，因此 router 可把它视为 parallel-safe。[E: codex-rs/core/src/tools/handlers/view_image.rs:88][E: codex-rs/core/src/tools/handlers/view_image.rs:89][E: codex-rs/core/src/tools/router.rs:292][E: codex-rs/core/src/tools/router.rs:294]

## 7 handler 走读

1. handler 先检查模型是否支持 image input；不支持时返回固定 unsupported message。[E: codex-rs/core/src/tools/handlers/view_image.rs:102][E: codex-rs/core/src/tools/handlers/view_image.rs:109]
2. 它只接受 `ToolPayload::Function { arguments }`，然后解析成 `ViewImageArgs { path, detail }`；`environment_id` 由 `ToolEnvironmentArgs` 单独解析。[E: codex-rs/core/src/tools/handlers/view_image.rs:124][E: codex-rs/core/src/tools/handlers/view_image.rs:125][E: codex-rs/core/src/tools/handlers/view_image.rs:133][E: codex-rs/core/src/tools/handlers/view_image.rs:235]
3. detail parsing 允许省略、`high` 和 `original`，其它字符串会返回 model-facing error。[E: codex-rs/core/src/tools/handlers/view_image.rs:135][E: codex-rs/core/src/tools/handlers/view_image.rs:137][E: codex-rs/core/src/tools/handlers/view_image.rs:138][E: codex-rs/core/src/tools/handlers/view_image.rs:140]
4. 它取得 selected executor，将 `path` 相对 environment cwd 解析为 `PathUri`，构造 sandbox context 后读取 metadata；非文件 path 会被拒绝。[E: codex-rs/core/src/tools/handlers/view_image.rs:146][E: codex-rs/core/src/tools/handlers/view_image.rs:147][E: codex-rs/core/src/tools/handlers/view_image.rs:154][E: codex-rs/core/src/tools/handlers/view_image.rs:157][E: codex-rs/core/src/tools/handlers/view_image.rs:166]
5. 处理模式来自 `ImagePreparationMode::for_model`。非 sanitizer 模式用 `image::load_from_memory` 拒绝非图片；sanitizer 模式限制文件大小（`MAX_SANITIZED_IMAGE_BYTES`）并用 `resize_image` 预检。之后生成 `application/octet-stream` data URL。[E: codex-rs/core/src/tools/handlers/view_image.rs:171][E: codex-rs/core/src/tools/handlers/view_image.rs:175][E: codex-rs/core/src/tools/handlers/view_image.rs:178][E: codex-rs/core/src/tools/handlers/view_image.rs:181][E: codex-rs/core/src/tools/handlers/view_image.rs:191][E: codex-rs/core/src/tools/handlers/view_image.rs:192][E: codex-rs/core/src/tools/handlers/view_image.rs:208][E: codex-rs/core/src/tools/handlers/view_image.rs:209][E: codex-rs/core/src/tools/handlers/view_image.rs:211]
6. default detail 是协议常量 `ImageDetail::High`；unified budget 开启，或 original 能力和请求同时满足时，输出 detail 才是 `ImageDetail::Original`。[E: codex-rs/protocol/src/models.rs:1058][E: codex-rs/core/src/tools/handlers/view_image.rs:198][E: codex-rs/core/src/tools/handlers/view_image.rs:200][E: codex-rs/core/src/tools/handlers/view_image.rs:203]
7. handler 发出 `ImageViewItem` 的 started/completed events，然后返回 `ViewImageOutput`。[E: codex-rs/core/src/tools/handlers/view_image.rs:214][E: codex-rs/core/src/tools/handlers/view_image.rs:219][E: codex-rs/core/src/tools/handlers/view_image.rs:220][E: codex-rs/core/src/tools/handlers/view_image.rs:222]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/ext/guardian-reviewer/src/settings.rs`
- `codex-rs/core/src/tools/handlers/view_image_spec.rs`
- `codex-rs/core/src/tools/handlers/view_image.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/image_preparation.rs`
- `codex-rs/tools/src/image_detail.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/tools/src/tool_spec.rs`
- `codex-rs/protocol/src/models.rs`
- `codex-rs/protocol/src/openai_models.rs`
- `codex-rs/features/src/lib.rs`

## 相关

- [工具系统](../../subsystems/core/tool-system.md) — ToolSpec 与 handler runtime 注册。
- [工具路由](../../subsystems/core/tool-router.md) — function payload、parallel support 和 response item 路由。
