---
id: subsys.ai.constrained-sampling
title: 工具约束采样
kind: subsystem
tier: T2
pkg: ai
source:
  - packages/ai/src/api/constrained-sampling.ts
  - packages/ai/src/api/strict-tool-rejections.ts
  - packages/ai/src/types.ts
  - packages/ai/src/api/openai-responses.ts
  - packages/ai/src/api/openai-responses-shared.ts
  - packages/ai/src/api/azure-openai-responses.ts
  - packages/ai/src/api/openai-codex-responses.ts
  - packages/ai/src/api/openai-completions.ts
  - packages/ai/src/api/anthropic-messages.ts
  - packages/ai/src/api/google-generative-ai.ts
  - packages/ai/src/api/google-shared.ts
  - packages/ai/src/api/google-vertex.ts
  - packages/ai/src/api/google-interactions.ts
  - packages/ai/src/api/mistral-conversations.ts
  - packages/ai/src/api/bedrock-converse-stream.ts
  - packages/ai/src/utils/validation.ts
  - packages/ai/test/validation.test.ts
  - packages/ai/test/constrained-sampling.test.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
  - packages/coding-agent/src/core/experimental.ts
  - packages/coding-agent/src/core/tools/read.ts
  - packages/coding-agent/src/core/tools/bash.ts
  - packages/coding-agent/src/core/tools/edit.ts
  - packages/coding-agent/src/core/tools/write.ts
  - packages/coding-agent/src/core/tools/powershell.ts
  - packages/coding-agent/test/builtin-tool-strict-mode.test.ts
symbols:
  - resolveJsonSchemaStrictSampling
  - resolveGrammarConstrainedSampling
  - appendGrammarToolInputJsonDelta
  - closeGrammarToolInputJson
  - makeStrictJsonSchema
  - strictToolRejectionReason
  - markStrictToolsRejected
  - haveStrictToolsBeenRejected
  - areExperimentalFeaturesEnabled
related:
  - subsys.ai.openai-responses
  - subsys.ai.openai-completions
  - subsys.ai.anthropic-messages
  - subsys.schema.validator
  - spine.tool-call-anatomy
  - subsys.coding-agent.tool-wrapper
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 约束采样把工具声明中的 JSON Schema strict 或 grammar 配置翻译成 provider wire 能力，并经 `strict-tool-rejections.ts` 记住 Claude 拒绝过 strict tools 的会话；响应侧工具参数校验已切换为 `@earendil-works/pi-schema` 无 `eval` 编译器。coding-agent 默认 `read` / `bash` / `powershell` / `edit` / `write` 带 `constrainedSampling: { type: "json_schema", strict: "prefer" }`。

## 两种约束

`resolveJsonSchemaStrictSampling()` 支持可选的 `isUnsupportedKeyword` 钩子：provider 支持 strict 时先 `makeStrictJsonSchema(tool.parameters, isUnsupportedKeyword)` 探活，成功返回 `true`；schema 无法转成 strict 子集且策略非 `require` 时返回 `undefined`（`prefer` 降级为普通 schema），`require` 则抛错；不支持 strict 且策略为 `require` 时也抛错 [E: packages/ai/src/api/constrained-sampling.ts:251] [E: packages/ai/src/api/constrained-sampling.ts:255] [E: packages/ai/src/api/constrained-sampling.ts:259] [E: packages/ai/src/api/constrained-sampling.ts:263] [E: packages/ai/src/api/constrained-sampling.ts:266] [E: packages/ai/src/api/constrained-sampling.ts:271]。

`makeStrictJsonSchema()` 把 object schema 改成 strict 子集（所有 property required、`additionalProperties: false`、可选且不容 null 的 property 包成 `anyOf: [原 schema, {type:"null"}]`），遇 `$ref`/`oneOf`/tuple/非 `false` `additionalProperties` 或命中 `isUnsupportedKeyword` 时抛 `UnsupportedStrictJsonSchemaError` [E: packages/ai/src/api/constrained-sampling.ts:10] [E: packages/ai/src/api/constrained-sampling.ts:15] [E: packages/ai/src/api/constrained-sampling.ts:122] [E: packages/ai/src/api/constrained-sampling.ts:127] [E: packages/ai/src/api/constrained-sampling.ts:128] [E: packages/ai/src/api/constrained-sampling.ts:132]。`getJsonSchemaToolParameters(tool, true)` 才执行转换 [E: packages/ai/src/api/constrained-sampling.ts:153] [E: packages/ai/src/api/constrained-sampling.ts:154]。

`resolveGrammarConstrainedSampling()` 仅在 `supportsOpenAIGrammarTools` 为 true 时生效，优先 Lark 后退 regex，要求 object schema 且恰好一个 required string property [E: packages/ai/src/api/constrained-sampling.ts:228] [E: packages/ai/src/api/constrained-sampling.ts:233] [E: packages/ai/src/api/constrained-sampling.ts:277] [E: packages/ai/src/api/constrained-sampling.ts:286] [E: packages/ai/src/api/constrained-sampling.ts:290] [E: packages/ai/src/api/constrained-sampling.ts:300]。

配置经 `Tool.constrainedSampling` 进入 provider context [E: packages/ai/src/types.ts:812]。coding-agent extension `ToolDefinition` 暴露同一字段，正反 wrapper 原样保留 [E: packages/coding-agent/src/core/extensions/types.ts:637] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:37] [E: packages/coding-agent/src/core/tools/tool-definition-wrapper.ts:72]。

## 默认内置工具的 prefer-strict

`read` / `bash` / `edit` / `write` 以及共享 `createShellToolDefinition()` 的 `powershell` 均写死 `constrainedSampling: { type: "json_schema", strict: "prefer" }` [E: packages/coding-agent/src/core/tools/read.ts:247] [E: packages/coding-agent/src/core/tools/bash.ts:309] [E: packages/coding-agent/src/core/tools/edit.ts:155] [E: packages/coding-agent/src/core/tools/write.ts:56] [E: packages/coding-agent/src/core/tools/powershell.ts:74]。

该默认值不再受 `PI_EXPERIMENTAL` 门控：`packages/coding-agent/src/core/experimental.ts` 仅保留 `areExperimentalFeaturesEnabled()` [E: packages/coding-agent/src/core/experimental.ts:1] [E: packages/coding-agent/src/core/experimental.ts:2]。测试锁定 `PI_EXPERIMENTAL` 为 `undefined`/`"0"`/`"1"` 时五个工具均保持 prefer-strict，`grep`/`find`/`ls` 仍为 `undefined`，且扩展可通过 `constrainedSampling: false` 显式关闭 [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:18] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:23] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:27] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:38] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:68] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:91]。

## Provider / wire 映射

- **OpenAI Responses / Azure / Codex**: Responses 共享 `convertResponsesTools()` 按 `supportsOpenAIGrammarTools` 输出 `type: "custom"` grammar tool，并按 `supportsStrictMode` 解析 `strict`；Azure 与 Codex 均把自身 compat 开关传入 `prepareResponsesPrompt()` [E: packages/ai/src/api/openai-responses-shared.ts:481] [E: packages/ai/src/api/openai-responses-shared.ts:487] [E: packages/ai/src/api/openai-responses-shared.ts:490] [E: packages/ai/src/api/openai-responses-shared.ts:502] [E: packages/ai/src/api/azure-openai-responses.ts:174] [E: packages/ai/src/api/azure-openai-responses.ts:186] [E: packages/ai/src/api/azure-openai-responses.ts:187] [E: packages/ai/src/api/openai-codex-responses.ts:570] [E: packages/ai/src/api/openai-codex-responses.ts:571] [E: packages/ai/src/api/openai-codex-responses.ts:583]。
- **OpenAI Completions**: `convertTools()` 同理支持 grammar custom tool 与 `supportsStrictMode`（默认 `false`，打开时写 `strict: strict ?? false`）[E: packages/ai/src/api/openai-completions.ts:1425] [E: packages/ai/src/api/openai-completions.ts:1428] [E: packages/ai/src/api/openai-completions.ts:1443] [E: packages/ai/src/api/openai-completions.ts:1451] [E: packages/ai/src/api/openai-completions.ts:1621] [E: packages/ai/src/api/openai-completions.ts:1622]。
- **Anthropic Messages**: 仅在 `model.compat.supportsStrictTools` 打开时写 `strict: true`，并传入 `isAnthropicStrictUnsupportedKeyword` 拦截 Anthropic 不支持的 keyword（如非 `0`/`1` 的 `minItems` 与不支持的 `format`）[E: packages/ai/src/api/anthropic-messages.ts:245] [E: packages/ai/src/api/anthropic-messages.ts:1819] [E: packages/ai/src/api/anthropic-messages.ts:1840] [E: packages/ai/src/api/anthropic-messages.ts:1874]。
- **Bedrock Converse**: 由 `model.compat.supportsStrictMode ?? false` 决定是否在 `toolSpec` 写 `strict: true` [E: packages/ai/src/api/bedrock-converse-stream.ts:279] [E: packages/ai/src/api/bedrock-converse-stream.ts:1220] [E: packages/ai/src/api/bedrock-converse-stream.ts:1227]。
- **Google Generative AI / Vertex**: `supportsGoogleStrictToolSampling()` 优先读取 `model.compat?.supportsStrictMode`，缺省才回退 `isGemini3OrLaterById(model.id)`；存在 strict tool 且非 `none`/`any` 时把 function calling mode 提升为 `VALIDATED` [E: packages/ai/src/api/google-shared.ts:501] [E: packages/ai/src/api/google-shared.ts:502] [E: packages/ai/src/api/google-shared.ts:524] [E: packages/ai/src/api/google-shared.ts:529] [E: packages/ai/src/api/google-generative-ai.ts:395] [E: packages/ai/src/api/google-generative-ai.ts:398] [E: packages/ai/src/api/google-vertex.ts:505] [E: packages/ai/src/api/google-vertex.ts:508]。
- **Google Interactions**: `buildRequest()` 当前固定调用 `getJsonSchemaToolParameters(tool, false)`，不启用 strict [E: packages/ai/src/api/google-interactions.ts:235]。
- **Mistral Conversations**: 固定按 `supportsStrictMode` 解析并写 `strict: strict ?? false` [E: packages/ai/src/api/mistral-conversations.ts:734] [E: packages/ai/src/api/mistral-conversations.ts:741]。

## 会话级 strict 拒绝回退（`strict-tool-rejections.ts`）

Anthropic 与 Bedrock 共用 `packages/ai/src/api/strict-tool-rejections.ts` 记住拒绝过 strict tools 的 `sessionId`（上限 `MAX_SESSIONS_WITH_REJECTED_STRICT_TOOLS = 10_000`，并注册 `registerSessionResourceCleanup()` 在会话结束时清理）[E: packages/ai/src/api/strict-tool-rejections.ts:42] [E: packages/ai/src/api/strict-tool-rejections.ts:43] [E: packages/ai/src/api/strict-tool-rejections.ts:66]。

`strictToolRejectionReason()` 识别两类请求错误：`strict_tool_limits_exceeded`（如超过 20 个 strict tools 或超过 16 个 optional/union 参数）与 `strict_tool_schema_unsupported`（Claude 5.6+ 拒绝非 JSON Schema 关键字），另有 `schema_enforcement_failed` 表示回复无法满足 strict schema [E: packages/ai/src/api/strict-tool-rejections.ts:4] [E: packages/ai/src/api/strict-tool-rejections.ts:6] [E: packages/ai/src/api/strict-tool-rejections.ts:8] [E: packages/ai/src/api/strict-tool-rejections.ts:10] [E: packages/ai/src/api/strict-tool-rejections.ts:28]。命中后 `markStrictToolsRejected(sessionId)` 标记该会话，后续请求经 `haveStrictToolsBeenRejected(sessionId)` 直接把 `strict: "prefer"` 工具降级为非 strict，避免重复失败与破坏 prompt cache [E: packages/ai/src/api/strict-tool-rejections.ts:52] [E: packages/ai/src/api/strict-tool-rejections.ts:62] [E: packages/ai/src/api/anthropic-messages.ts:794] [E: packages/ai/src/api/anthropic-messages.ts:836] [E: packages/ai/src/api/anthropic-messages.ts:839] [E: packages/ai/src/api/anthropic-messages.ts:1058] [E: packages/ai/src/api/bedrock-converse-stream.ts:295] [E: packages/ai/src/api/bedrock-converse-stream.ts:334] [E: packages/ai/src/api/bedrock-converse-stream.ts:337]。

## 增量参数与响应侧校验

`appendGrammarToolInputJsonDelta()` 线性时间把原始 grammar 字符串片段追加为单属性 JSON delta，`closeGrammarToolInputJson()` 校验单调性与关闭后不可修改，`getGrammarToolInput()` 在完成时确认目标属性为字符串 [E: packages/ai/src/api/constrained-sampling.ts:169] [E: packages/ai/src/api/constrained-sampling.ts:187] [E: packages/ai/src/api/constrained-sampling.ts:206] [E: packages/ai/src/api/constrained-sampling.ts:212]。

响应侧工具参数校验已由旧 TypeBox 转换迁入 **`@earendil-works/pi-schema`**：`packages/ai/src/utils/validation.ts` 使用 `WeakMap<object, CoercingValidator>` 缓存 `compile(schema, { formats, coerce: true, unresolvedRefs: "reject" })` 编译产物；`validateToolArguments()` 对 `toolCall.arguments` 做 `structuredClone()` 后调用 `validator.parse()`，出错时将 JSON Pointer 格式化为点分路径（如 `edits.0.oldText`）[E: packages/ai/src/utils/validation.ts:1] [E: packages/ai/src/utils/validation.ts:6] [E: packages/ai/src/utils/validation.ts:15] [E: packages/ai/src/utils/validation.ts:21] [E: packages/ai/src/utils/validation.ts:54] [E: packages/ai/src/utils/validation.ts:59]。

## L2 证伪与边界

- grammar 配置在 `supportsOpenAIGrammarTools === false` 时直接返回 `undefined`，不会在本地执行 grammar 校验 [E: packages/ai/src/api/constrained-sampling.ts:286] [E: packages/ai/test/constrained-sampling.test.ts:119] [E: packages/ai/test/constrained-sampling.test.ts:123]。
- `strict-tool-rejections.ts` 仅降级 `strict: "prefer"` 工具，`strict: "require"` 仍保持 strict [E: packages/ai/src/api/anthropic-messages.ts:1838] [E: packages/ai/src/api/bedrock-converse-stream.ts:1218]。
- `pi-schema` `unresolvedRefs: "reject"` 使 MCP schema 中悬空的 `$ref` 只在命中该字段时报错，而不是导致整个工具无法编译 [E: packages/ai/src/utils/validation.ts:15]。

## Sources

- packages/ai/src/api/constrained-sampling.ts
- packages/ai/src/api/strict-tool-rejections.ts
- packages/ai/src/types.ts
- packages/ai/src/api/openai-responses.ts
- packages/ai/src/api/openai-responses-shared.ts
- packages/ai/src/api/azure-openai-responses.ts
- packages/ai/src/api/openai-codex-responses.ts
- packages/ai/src/api/openai-completions.ts
- packages/ai/src/api/anthropic-messages.ts
- packages/ai/src/api/google-generative-ai.ts
- packages/ai/src/api/google-shared.ts
- packages/ai/src/api/google-vertex.ts
- packages/ai/src/api/google-interactions.ts
- packages/ai/src/api/mistral-conversations.ts
- packages/ai/src/api/bedrock-converse-stream.ts
- packages/ai/src/utils/validation.ts
- packages/ai/test/validation.test.ts
- packages/ai/test/constrained-sampling.test.ts
- packages/coding-agent/src/core/extensions/types.ts
- packages/coding-agent/src/core/tools/tool-definition-wrapper.ts
- packages/coding-agent/src/core/experimental.ts
- packages/coding-agent/src/core/tools/read.ts
- packages/coding-agent/src/core/tools/bash.ts
- packages/coding-agent/src/core/tools/edit.ts
- packages/coding-agent/src/core/tools/write.ts
- packages/coding-agent/src/core/tools/powershell.ts
- packages/coding-agent/test/builtin-tool-strict-mode.test.ts

## 相关

- [subsys.ai.openai-responses](openai-responses.md): OpenAI Responses 的 strict/grammar wire 映射。
- [subsys.ai.openai-completions](openai-completions.md): OpenAI-compatible completions 映射。
- [subsys.ai.anthropic-messages](anthropic-messages.md): Anthropic strict tool 能力与会话级拒绝回退。
- [subsys.schema.validator](../schema/validator.md): `@earendil-works/pi-schema` 无 `eval` JSON Schema 编译与 coercion 校验。
- [spine.tool-call-anatomy](../../spine/tool-call-anatomy.md): 约束配置随 tool definition 进入执行链的位置。
- [subsys.coding-agent.tool-wrapper](../coding-agent/tool-wrapper.md): extension definition 与 core tool 的双向适配。
