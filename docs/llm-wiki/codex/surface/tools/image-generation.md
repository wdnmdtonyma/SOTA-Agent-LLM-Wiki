---
id: tool.image-generation
title: image_gen.imagegen 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/extension_tools.rs, codex-rs/core/src/image_preparation.rs, codex-rs/ext/image-generation/src/extension.rs, codex-rs/ext/image-generation/src/tool.rs, codex-rs/ext/image-generation/src/backend.rs, codex-rs/ext/image-generation/src/artifact.rs, codex-rs/ext/items/src/image_generation.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/protocol/src/openai_models.rs, codex-rs/model-provider/src/provider.rs, codex-rs/features/src/lib.rs, codex-rs/core/src/config/mod.rs, codex-rs/core/src/session/mod.rs]
symbols: [ImageGenerationExtension, ImageGenerationTool, ImagegenArgs, imagegen_tool_spec, GeneratedImageOutput, image_generation_artifact_path, image_generation_output_hint, image_generation_available]
related: [spine.extension-system, tool.view-image, tool.web-search, subsys.providers.responses-api, subsys.core.tool-system, subsys.config-auth.auth-flows]
evidence: explicit
status: verified
updated: f8cc658d46
---

> `image_gen.imagegen` 是 image-generation extension 提供的 namespace function tool，既能按 prompt 生成新图，也能用本地路径或 recent conversation images 做编辑。[E: codex-rs/ext/image-generation/src/extension.rs:56][E: codex-rs/ext/image-generation/src/extension.rs:87][E: codex-rs/ext/image-generation/src/tool.rs:221][E: codex-rs/ext/image-generation/src/tool.rs:705][E: codex-rs/ext/image-generation/src/tool.rs:757]

## 能回答的问题

- `image_gen.imagegen` 的 namespace、function schema 和输入字段是什么？
- auth、provider capability、image modality 和 feature 如何共同门控？
- generate 与 edit 怎样由 `referenced_image_paths` / `num_last_images_to_include` 选择？
- GIF 动画、延迟暴露和 prompt guidance 由哪些开关控制？
- 输出图片如何保存并返回？

## 1 Identity

| 项 | 值 | 证据 |
|---|---|---|
| wire name | namespace `image_gen` / function `imagegen` | executor 返回 `ToolName::namespaced(IMAGE_GEN_NAMESPACE, IMAGEGEN_TOOL_NAME)`。[E: codex-rs/ext/image-generation/src/tool.rs:221] |
| runtime | `ImageGenerationTool` | extension 的 `ToolContributor::tools_for_step` 按 step 构造一个 image tool。[E: codex-rs/ext/image-generation/src/extension.rs:56][E: codex-rs/ext/image-generation/src/extension.rs:87] |
| ToolSpec | `ToolSpec::Namespace` 内一个 Function | `strict=false`、`defer_loading=None`，output schema 是 `{ image_url, output_hint? }`。[E: codex-rs/ext/image-generation/src/tool.rs:934][E: codex-rs/ext/image-generation/src/tool.rs:938][E: codex-rs/ext/image-generation/src/tool.rs:940][E: codex-rs/ext/image-generation/src/tool.rs:943][E: codex-rs/ext/image-generation/src/tool.rs:951] |
| exposure | `Direct` 或 `Deferred` | `settings.deferred` 为 true 时 `Deferred`；该值来自 `defer_image_generation`（UnderDevelopment，默认关），且 `image_gen` 不在 code-mode excluded namespaces。[E: codex-rs/ext/image-generation/src/extension.rs:82][E: codex-rs/ext/image-generation/src/extension.rs:83][E: codex-rs/ext/image-generation/src/tool.rs:260][E: codex-rs/ext/image-generation/src/tool.rs:261][E: codex-rs/core/src/config/mod.rs:1645][E: codex-rs/core/src/config/mod.rs:1646][E: codex-rs/features/src/lib.rs:2552][E: codex-rs/features/src/lib.rs:2554] |
| parallel-safe | `false` | `ImageGenerationTool` 未覆写 `supports_parallel_tool_calls`，trait 默认返回 false。[E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/tools/src/tool_executor.rs:136] |

## 2 输入 schema

| 字段 | 类型 | 必填 | 约束与用途 |
|---|---|---|---|
| `prompt` | string | 是 | 生成或编辑说明。[E: codex-rs/ext/image-generation/src/tool.rs:148] |
| `gif` | object | 否 | 生成 2–16 帧的循环 GIF；仅在 `image_generation_animation`（默认关）开启时出现在 schema，否则被移除且调用时报错。[E: codex-rs/ext/image-generation/src/tool.rs:148][E: codex-rs/ext/image-generation/src/tool.rs:150][E: codex-rs/ext/image-generation/src/tool.rs:300][E: codex-rs/ext/image-generation/src/tool.rs:925][E: codex-rs/ext/image-generation/src/tool.rs:926][E: codex-rs/features/src/lib.rs:2573][E: codex-rs/features/src/lib.rs:2575] |
| `transparent_background` | bool | 否 | 默认 false；true 映射 `ImageBackground::Transparent`，否则 `Opaque`。[E: codex-rs/ext/image-generation/src/tool.rs:153][E: codex-rs/ext/image-generation/src/tool.rs:699][E: codex-rs/ext/image-generation/src/tool.rs:702] |
| `referenced_image_paths` | path array | 否 | 最多 5 个。开启 `per_environment_context` 时元素是 `{ environment_id?, path }` 对象，否则是绝对路径。[E: codex-rs/ext/image-generation/src/tool.rs:81][E: codex-rs/ext/image-generation/src/tool.rs:154][E: codex-rs/ext/image-generation/src/tool.rs:155][E: codex-rs/ext/image-generation/src/tool.rs:910][E: codex-rs/ext/image-generation/src/tool.rs:913] |
| `num_last_images_to_include` | integer | 否 | 1–5；从 conversation history 提取最近图片。[E: codex-rs/ext/image-generation/src/tool.rs:156][E: codex-rs/ext/image-generation/src/tool.rs:157][E: codex-rs/ext/image-generation/src/tool.rs:745][E: codex-rs/ext/image-generation/src/tool.rs:753] |

两个 image-source 字段互斥；两者都省略时创建 generate request，只给一个时创建 edit request。两类请求都固定 model `gpt-image-2`，`quality`/`size` 为 auto。[E: codex-rs/ext/image-generation/src/tool.rs:80][E: codex-rs/ext/image-generation/src/tool.rs:707][E: codex-rs/ext/image-generation/src/tool.rs:757][E: codex-rs/ext/image-generation/src/tool.rs:713][E: codex-rs/ext/image-generation/src/tool.rs:715][E: codex-rs/ext/image-generation/src/tool.rs:716]

工具描述取自 `imagegen_description.md`。只有 exposure 为 `Deferred` 且 prompt guidance 非 Control 时才追加 guidance 文本；GIF 开启时再追加 GIF 说明。guidance 由 `image_generation_prompt_guidance` 与 `image_generation_minimal_rewrite` 两个默认关闭的 feature 选择。[E: codex-rs/ext/image-generation/src/tool.rs:85][E: codex-rs/ext/image-generation/src/tool.rs:899][E: codex-rs/ext/image-generation/src/tool.rs:908][E: codex-rs/core/src/config/mod.rs:1636][E: codex-rs/core/src/config/mod.rs:1639]

## 3 注册与门控

extension 在 thread start 和 config change 时把 settings 与 save root 写入 thread store；`tools_for_step` 在没有该 config，或 provider 既不是 OpenAI、不要求 OpenAI auth、也不用 actor authorization 时返回空列表。[E: codex-rs/ext/image-generation/src/extension.rs:37][E: codex-rs/ext/image-generation/src/extension.rs:50][E: codex-rs/ext/image-generation/src/extension.rs:62][E: codex-rs/ext/image-generation/src/extension.rs:67][E: codex-rs/ext/image-generation/src/extension.rs:69]

core publication 还有更严格的 model-visible gate `image_generation_available`：

| gate | 要求 | 证据 |
|---|---|---|
| feature | `Feature::ImageGeneration` 开启；key `image_generation`，Stable，默认开启 | [E: codex-rs/core/src/tools/spec_plan.rs:1120][E: codex-rs/features/src/lib.rs:2545][E: codex-rs/features/src/lib.rs:2546][E: codex-rs/features/src/lib.rs:2547] |
| account plan | 当前 auth 的 account plan 不是 `Free` | [E: codex-rs/core/src/tools/spec_plan.rs:1130] |
| provider | `capabilities().image_generation` | [E: codex-rs/core/src/tools/spec_plan.rs:1135] |
| model | input modalities 含 `Image` | [E: codex-rs/core/src/tools/spec_plan.rs:1139] |
| auth | provider 使用 OpenAI actor authorization，或要求 OpenAI auth 且当前 auth 使用 Codex backend | [E: codex-rs/core/src/tools/spec_plan.rs:1144][E: codex-rs/core/src/tools/spec_plan.rs:1145][E: codex-rs/core/src/tools/spec_plan.rs:1149] |

`append_extension_tool_executors` 对 `image_gen.imagegen` 应用该 gate；未满足就跳过，通过后包装为 extension adapter 并作为 external runtime 注册。[E: codex-rs/core/src/tools/spec_plan.rs:2203][E: codex-rs/core/src/tools/spec_plan.rs:2204][E: codex-rs/core/src/tools/spec_plan.rs:2208][E: codex-rs/core/src/tools/spec_plan.rs:2209]

`image_resize_notice` 与 `unified_image_budget` 不参与 imagegen 的注册或 schema。前者 UnderDevelopment、默认关闭；后者现在是 Stable、默认开启，并只在模型使用 Responses Lite 或支持 original detail 时生效。工具输出图片仍可能经过 session 级 image preparation 与 resize notice。[E: codex-rs/features/src/lib.rs:2603][E: codex-rs/features/src/lib.rs:2609][E: codex-rs/features/src/lib.rs:2610][E: codex-rs/core/src/image_preparation.rs:87][E: codex-rs/core/src/image_preparation.rs:88][E: codex-rs/core/src/image_preparation.rs:328]

## 4 Handler 走读

1. `handle_call` 解析参数（per-environment 模式下把限定路径拆回普通路径），对给出单一编辑来源的调用记录 `codex.image_gen.edit.call` metric，再构造 generate/edit request。[E: codex-rs/ext/image-generation/src/tool.rs:275][E: codex-rs/ext/image-generation/src/tool.rs:276][E: codex-rs/ext/image-generation/src/tool.rs:295][E: codex-rs/ext/image-generation/src/tool.rs:305]
2. 执行前发布 `ImageGenerationItem { status: in_progress }`，并附带 legacy `ImageGenerationBegin`。[E: codex-rs/ext/image-generation/src/tool.rs:311][E: codex-rs/ext/image-generation/src/tool.rs:315][E: codex-rs/ext/image-generation/src/tool.rs:328]
3. generate/edit 走 backend；失败时发布 `status: failed` item（usage-limit 信息进 `failure`）并返回错误。[E: codex-rs/ext/image-generation/src/tool.rs:333][E: codex-rs/ext/image-generation/src/tool.rs:336][E: codex-rs/ext/image-generation/src/tool.rs:345][E: codex-rs/ext/image-generation/src/tool.rs:373][E: codex-rs/ext/image-generation/src/tool.rs:384][E: codex-rs/ext/image-generation/src/tool.rs:388]
4. 成功后保存图片，并尝试上传到 attachment store，UI item 持有 file 引用或 inline 数据。[E: codex-rs/ext/image-generation/src/tool.rs:391][E: codex-rs/ext/image-generation/src/tool.rs:410][E: codex-rs/ext/image-generation/src/tool.rs:424]
5. 有 `save_root` 时路径为 `generated_images/<sanitized-session>/<sanitized-call>.<png|gif>`；没有时写到默认 environment cwd 下的 `generated_images`，上限 32 MiB。[E: codex-rs/ext/image-generation/src/artifact.rs:58][E: codex-rs/ext/image-generation/src/artifact.rs:63][E: codex-rs/ext/image-generation/src/artifact.rs:64][E: codex-rs/ext/image-generation/src/artifact.rs:64][E: codex-rs/ext/image-generation/src/tool.rs:82][E: codex-rs/ext/image-generation/src/tool.rs:587][E: codex-rs/ext/image-generation/src/tool.rs:590]

## 5 输出与事件

direct tool output 是 data URL 形式的 `InputImage`（MIME 按内容判定 PNG 或 GIF），有 output hint 时再附一段文本。hint 超过 1,024 bytes 时省略。[E: codex-rs/ext/image-generation/src/tool.rs:1000][E: codex-rs/ext/image-generation/src/tool.rs:1001][E: codex-rs/ext/image-generation/src/tool.rs:1007][E: codex-rs/ext/image-generation/src/artifact.rs:6][E: codex-rs/ext/image-generation/src/artifact.rs:17][E: codex-rs/ext/image-generation/src/artifact.rs:74]

extension-owned item `ImageGenerationItem` 含 `id`、`status`、`revised_prompt`、flatten 的 `image`、`transparent_background`、`failure` 以及保存路径、输入图片、request/generation id 与 image metadata。[E: codex-rs/ext/items/src/image_generation.rs:47][E: codex-rs/ext/items/src/image_generation.rs:52][E: codex-rs/ext/items/src/image_generation.rs:57][E: codex-rs/ext/image-generation/src/tool.rs:450][E: codex-rs/ext/image-generation/src/tool.rs:468]

## Sources

- codex-rs/core/src/session/mod.rs
- codex-rs/core/src/config/mod.rs
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/handlers/extension_tools.rs`
- `codex-rs/core/src/image_preparation.rs`
- `codex-rs/ext/image-generation/src/extension.rs`
- `codex-rs/ext/image-generation/src/tool.rs`
- `codex-rs/ext/image-generation/src/backend.rs`
- `codex-rs/ext/image-generation/src/artifact.rs`
- `codex-rs/ext/items/src/image_generation.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/protocol/src/openai_models.rs`
- `codex-rs/model-provider/src/provider.rs`
- `codex-rs/features/src/lib.rs`

## 相关

- [Ext 扩展插件系统](../../spine/extension-system.md)
- [view_image 工具](view-image.md)
- [web_search 工具](web-search.md)
- [Responses API](../../subsystems/providers/responses-api.md)
- [工具系统机制](../../subsystems/core/tool-system.md)
