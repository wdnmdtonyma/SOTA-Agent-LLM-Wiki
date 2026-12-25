---
id: model-layer.llm-protocols
title: "@opencode/ai 语言 Wire 协议家族与扩展机制"
kind: subsystem
tier: T2
v: v2
source:
  - packages/ai/AGENTS.md
  - packages/ai/src/route/protocol.ts
  - packages/ai/src/protocols/anthropic-messages.ts
  - packages/ai/src/protocols/openai-responses.ts
  - packages/ai/src/protocols/open-responses.ts
  - packages/ai/src/protocols/open-responses-channel.ts
  - packages/ai/src/protocols/open-responses-continuation.ts
  - packages/ai/src/protocols/openai-chat.ts
  - packages/ai/src/protocols/openai-freeform.ts
  - packages/ai/src/protocols/gemini.ts
  - packages/ai/src/protocols/google-interactions.ts
  - packages/ai/src/protocols/bedrock-converse.ts
  - packages/ai/src/protocols/bedrock-event-stream.ts
  - packages/ai/src/protocols/mistral-chat.ts
  - packages/ai/src/protocols/cohere-chat.ts
  - packages/ai/src/protocols/alibaba-chat.ts
  - packages/ai/src/protocols/alibaba-messages.ts
  - packages/ai/src/protocols/alibaba-responses.ts
  - packages/ai/src/protocols/meta-messages.ts
  - packages/ai/src/protocols/meta-responses.ts
  - packages/ai/src/protocols/venice-chat.ts
  - packages/ai/src/protocols/xai-responses.ts
  - packages/ai/src/protocols/zai-chat.ts
  - packages/ai/src/protocols/zai-messages.ts
  - packages/ai/src/protocols/utils/gateway-protocol.ts
  - packages/ai/src/protocols/utils/responses-compaction.ts
symbols: [AnthropicMessages, OpenAIResponses, OpenResponses, OpenResponsesChannel, OpenResponsesContinuation, OpenAIChat, OpenAIFreeform, Gemini, GoogleInteractions, BedrockConverse, BedrockEventStream, MistralChat, CohereChat, gatewayProtocol, MessagePhase]
related: [model-layer.llm-protocol-engine, model-layer.llm-schema, model-layer.llm-tools, model-layer.ai-multimodal, model-layer.ai-rs, ref.llm-protocol-catalog, ref.llm-provider-facade-catalog, ref.reasoning-variant-tables]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `packages/ai/src/protocols/` 承载 OpenCode 2.x 的全部模型 wire 协议实现：9 个核心语言协议（`anthropic-messages`、`openai-responses`、`open-responses`、`openai-chat`、`gemini`、`google-interactions`、`bedrock-converse`、`mistral-chat`、`cohere-chat`）、9 个厂商/区域衍生语言协议（Alibaba、Meta、Venice、xAI、Z.ai），以及 `Protocol.withNative` 透传契约、免费格式工具编码与少数刻意严格的响应解码器。

## 能回答的问题

- `@opencode/ai` 包含哪些核心语言 wire 协议与衍生厂商协议，各支持哪些能力标记（`toolUpdates`、`supportsEffortUpdates`、`asyncTools`、`namespaces`、`sanitizer`）？
- `Protocol.withNative` 如何区分已类型化的 `nativeKeys` 与透传的未知 `native` 键？
- 哪些响应解码器被标记为 `Intentionally strict`，为何不能随意放宽？
- `OpenAIResponses`、`OpenResponsesChannel` 与 `OpenResponsesContinuation` 如何协作支持 WebSocket 增量续传与 `/compact`？
- `BedrockConverse` 如何解码 AWS 二进制 event-stream 帧，并把未知 `native` 键合并进 `additionalModelRequestFields`？
- `OpenAIFreeform` 如何用 Lark grammar 与 `// @options:` 前缀把带选项参数的工具下沉为 custom tool？

## 职责边界

- **协议 vs 部署分离**：协议模块仅负责 `LLMRequest` ↔ 厂商请求体与帧流 ↔ `StreamEvent` 转换，不包含具体宿主域名或凭据（由 `providers/*` 经 `api.with(...)` 绑定）[E: packages/ai/src/route/protocol.ts:44]。
- **多模态与媒体协议并存**：`packages/ai/src/protocols/` 除语言协议外还包含图像、视频、语音、转写、嵌入与决策协议（详见 [ai-multimodal.md](./ai-multimodal.md)）。
- **与 Rust 端严格对齐**：每个语言协议在 `packages/ai-rs` 中都有对应实现并重放同一份 cassette（详见 [ai-rs.md](./ai-rs.md)）[E: packages/ai/AGENTS.md:7]。

## 核心语言协议矩阵（9 个）

| 协议 ID | 文件 | 帧 / 传输 | `nativeField` | 特殊能力标记 |
|---|---|---|---|---|
| `anthropic-messages` | `protocols/anthropic-messages.ts` | SSE（动态注入 `anthropic-beta`） [E: packages/ai/src/protocols/anthropic-messages.ts:1596] | 顶层 | `supportsEffortUpdates`（Opus >=5 / Claude >=5.1）、`toolUpdates`（`add`/`remove`/`replace`，需满足消息位置约束） [E: packages/ai/src/protocols/anthropic-messages.ts:904] |
| `openai-responses` | `protocols/openai-responses.ts` | SSE 或 WebSocket 信道（55m 轮换） [E: packages/ai/src/protocols/openai-responses.ts:497] | 顶层 | `supportsEffortUpdates`（GPT >=6）、`toolUpdates`（`additional_tools` 语义）、`namespaces: true`、`asyncTools: true`、`/compact` [E: packages/ai/src/protocols/openai-responses.ts:478] |
| `open-responses` | `protocols/open-responses.ts` | SSE | 顶层 | `supportsEffortUpdates`（仅模型显式开启 `capabilities.reasoning.updates === true`） [E: packages/ai/src/protocols/open-responses.ts:1718] |
| `openai-chat` | `protocols/openai-chat.ts` | SSE（支持 `OpenAIFreeform` custom calls） [E: packages/ai/src/protocols/openai-chat.ts:1500] | 顶层 | `requireFinishReason` 兼容默认 `true` [E: packages/ai/src/protocols/openai-chat.ts:1523] |
| `gemini` | `protocols/gemini.ts` | SSE（路径 `/models/{id}:streamGenerateContent?alt=sse`） [E: packages/ai/src/protocols/gemini.ts:881] | `generationConfig` [E: packages/ai/src/protocols/gemini.ts:862] | `sanitizer: "gemini"` [E: packages/ai/src/protocols/gemini.ts:864] |
| `google-interactions` | `protocols/google-interactions.ts` | 自定义流事件（支持 `NextRequest` 续传帧） [E: packages/ai/src/protocols/google-interactions.ts:964] | 顶层 | `sanitizer: "gemini"` [E: packages/ai/src/protocols/google-interactions.ts:959]、`toolUpdates`（`add`/`remove`/`replace`，仅限普通函数工具） [E: packages/ai/src/protocols/google-interactions.ts:439] |
| `bedrock-converse` | `protocols/bedrock-converse.ts` | AWS 二进制 event-stream（`BedrockEventStream.Frame`） [E: packages/ai/src/protocols/bedrock-converse.ts:946] | `additionalModelRequestFields` [E: packages/ai/src/protocols/bedrock-converse.ts:944] | `onHalt` 冲刷末帧 [E: packages/ai/src/protocols/bedrock-converse.ts:959] |
| `mistral-chat` | `protocols/mistral-chat.ts` | `Framing.sseWithDone`（`[DONE]` 终态） [E: packages/ai/src/protocols/mistral-chat.ts:743] | 顶层 | `terminal: (event) => event === DONE` + `onHalt: finishEvents` [E: packages/ai/src/protocols/mistral-chat.ts:738] |
| `cohere-chat` | `protocols/cohere-chat.ts` | SSE [E: packages/ai/src/protocols/cohere-chat.ts:343] | 顶层 | `terminal: (event) => event.type === "message-end"` [E: packages/ai/src/protocols/cohere-chat.ts:333] |

## 厂商与区域衍生语言协议（9 个）

衍生协议通过 `Protocol.extend(...)` 复用基础协议并追加自身 `nativeKeys`（或用 `Protocol.make` 深度定制），同时借助 `WeakMap` 确保命名空间展平最多发生一次 [E: packages/ai/src/route/protocol.ts:111]：

| 协议 ID | 基协议 | 文件 | 关键差异 |
|---|---|---|---|
| `alibaba-chat` | `OpenAIChat.protocol` | `protocols/alibaba-chat.ts` | 增加 `enableThinking`、`thinkingBudget`、`preserveThinking`、`clearThinking`、`toolStream` 等选项 [E: packages/ai/src/protocols/alibaba-chat.ts:52] |
| `alibaba-messages` | `AnthropicMessages.protocol` | `protocols/alibaba-messages.ts` | 允许不带 Anthropic 强制 `budget_tokens` 的 `enabled` thinking [E: packages/ai/src/protocols/alibaba-messages.ts:18] |
| `alibaba-responses` | `OpenResponses.protocol` | `protocols/alibaba-responses.ts` | 支持 `web_search`、`web_extractor`、`code_interpreter` 托管工具项 [E: packages/ai/src/protocols/alibaba-responses.ts:40] |
| `meta-messages` | `AnthropicMessages.protocol` | `protocols/meta-messages.ts` | 将 `tool_result` 中的 `video` 块抽提到同条 `user` 消息顶层 [E: packages/ai/src/protocols/meta-messages.ts:44] |
| `meta-responses` | `OpenResponses.protocol` | `protocols/meta-responses.ts` | 扩展 Meta Responses 托管 `web_search` 与参数映射 [E: packages/ai/src/protocols/meta-responses.ts:208] |
| `venice-chat` | `OpenAIChat.protocol`（独立 `Protocol.make`） | `protocols/venice-chat.ts` | 合并 `OpenAIChat.nativeKeys` 与 `enableWebSearch`、`enableWebScraping` 等参数并自定义失败分类 [E: packages/ai/src/protocols/venice-chat.ts:303] |
| `xai-responses` | `OpenResponses.protocol` | `protocols/xai-responses.ts` | 支持 `x_search_call` 托管工具、`contextManagement` 与 `/compact` [E: packages/ai/src/protocols/xai-responses.ts:88] |
| `zai-chat` | `OpenAIChat.protocol` | `protocols/zai-chat.ts` | 增加 `thinking.clear_thinking`、`toolStream`、`doSample`、`requestID`、`userID` [E: packages/ai/src/protocols/zai-chat.ts:59] |
| `zai-messages` | `AnthropicMessages.protocol` | `protocols/zai-messages.ts` | 允许不带强制 `budget_tokens` 的 Z.ai `thinking` 开关 [E: packages/ai/src/protocols/zai-messages.ts:14] |

此外，`protocols/utils/gateway-protocol.ts` 提供 `gatewayProtocol(...)` 包装器，在保留内层协议的同时提取 `provider_metadata.gateway`（顶层、`response` 或 `choices[].delta`）并在 `finish` 事件上附加 `native.gateway` [E: packages/ai/src/protocols/utils/gateway-protocol.ts:40]。

## `Protocol.withNative` 与前向兼容

- **未知 `native` 键原样透传**：每个语言协议把显式类型化并由自身 `body.from` 映射/丢弃的键名写入 `nativeKeys`；`compile` 随后调用 `Protocol.withNative(protocol, resolved, body)`，将未列入 `nativeKeys` 且值非 `undefined` 的键合并在生成体**底层**（若协议设置了 `nativeField` 则合并进该字段，如 Gemini 的 `generationConfig` 与 Bedrock 的 `additionalModelRequestFields`）[E: packages/ai/src/route/protocol.ts:143]。
- **连接/鉴权设置禁止进入 `native`**：provider 级路由、鉴权或连接参数在进入 `native` 前会被取出；原始请求体覆盖始终使用 `http.body` [E: packages/ai/AGENTS.md:18]。

## 刻意严格的响应解码器（`Intentionally strict`）

`@opencode/ai` 默认容忍未知事件、状态和枚举值，仅在以下 3 处标记为 `Intentionally strict` 的解码器上拒绝未知字面量（未经 owner 确认不得放宽）[E: packages/ai/AGENTS.md:20]：

1. **`OpenResponses.MessagePhase`**：`Schema.NullOr(Schema.Literals(["commentary", "final_answer"]))` [E: packages/ai/src/protocols/open-responses.ts:76]。
2. **`responses-compaction.ts` 中的 `MessageFields.phase`**：复用 `OpenResponses.MessagePhase` [E: packages/ai/src/protocols/utils/responses-compaction.ts:64]。
3. **`Gemini` 候选响应 `role`**：`optionalNull(Schema.Literals(["user", "model"]))` [E: packages/ai/src/protocols/gemini.ts:115]。

## 关键协议机制

### 1. OpenAI Freeform 工具（`protocols/openai-freeform.ts`）

- 当工具声明 `freeform` 且模型 `capabilities.tools.freeform` 接受对应格式（`text`、`lark`、`regex`）时，wire 上下沉为 OpenAI custom tool，回调时仍还原为标准对象输入 `{ [field]: raw }` [E: packages/ai/src/protocols/openai-freeform.ts:47]。
- 若工具除必填 string 主参数外还含其他选项字段，则约定首行前缀 `// @options:`（JSON 对象形式）承载选项参数，并可在模型支持 Lark 时生成合成 grammar `lineGrammar`（把用户自定义 grammar 的 `start` 重命名为 `fb_start`）[E: packages/ai/src/protocols/openai-freeform.ts:40]。

### 2. Responses WebSocket 信道与增量续传

- **`open-responses-channel.ts`**：把 `body` 剥离 `stream`、`stream_options`、`background` 后包成 `{ type: "response.create", ... }` 帧 [E: packages/ai/src/protocols/open-responses-channel.ts:44]；`observer` 校验 `response.created` 的 `id` 唯一性、拦截终态后多余事件，并区分 `provider-failure` 与可重试/需轮换的 `rejected`。
- **`open-responses-continuation.ts`**：使用版本化协议标识 `"open-responses.websocket.v1"` 维护 `CheckpointValue`（`responseID`、上轮 `request` 与 `output`），通过无字符串分配的 `equal` 深比较决定发送 `previous_response_id` 增量请求还是全量重发 [E: packages/ai/src/protocols/open-responses-continuation.ts:12]。

### 3. AWS Bedrock 二进制 Event-Stream（`protocols/bedrock-event-stream.ts`）

- 每帧遵循 `[length:4][headers-length:4][prelude-crc:4][headers][payload][crc:4]` 二进制格式，借助 `@smithy/eventstream-codec` 校验长度与 CRC [E: packages/ai/src/protocols/bedrock-event-stream.ts:12]。
- 使用基于 `subarray` 的游标压缩缓冲区（增长上界为单次网络分片），并在流结束仍有残留字节时抛出 `incomplete-stream`；原始 headers/payload 存放在 `WeakMap`（`rawBodies`）中，避免热路径对每帧执行多余的 JSON 编码 [E: packages/ai/src/protocols/bedrock-event-stream.ts:29]。

### 4. Anthropic Messages 动态 Beta 头与增量约束

- `anthropic-messages.ts` 的 `transport` 在 `prepare` 阶段检查 `body` 中的 `messages`、`context_management`、`thinking` 与 `speed`，按需向 `anthropic-beta` header 追加并去重必需的 beta 标记 [E: packages/ai/src/protocols/anthropic-messages.ts:1596]。
- `toolUpdates` 要求原位工具变更必须满足 `supportsNativeSystemUpdates`，且落点前最近一条非 system 消息的角色只能是 `user` 或 `tool`；否则退回顶层 `tools` 折叠 [E: packages/ai/src/protocols/anthropic-messages.ts:917]。
- `applyThinkingBindingDefault` 在模型支持 `blockBinding` 且 thinking 未关闭时，默认注入 `block_binding: { prefix_mismatch_behavior: "drop_block" }` [E: packages/ai/src/protocols/anthropic-messages.ts:929]。

## 设计动机与常见 Gotcha

- **OpenAI Responses 的 `additional_tools` 不可撤回**：一旦模型开启 `tools.updates: ["add"]`，所有非托管工具都通过 `additional_tools` 声明（Hosted 工具留在顶层 `tools`）；`remove` 无法在协议层撤销声明，只能发 developer 文本通告，因此 `capabilities.tools.updates` 应谨慎列出 `"remove"` [E: packages/ai/src/protocols/openai-responses.ts:209]。
- **自动 `context_management` 与原位更新互斥**：`openai-responses.ts` 在请求携带 `native.contextManagement` 时强制关闭 `supportsEffortUpdates` 与 `declaresInPlace`（因为服务端压缩可能丢弃承载通知的 developer 消息）[E: packages/ai/src/protocols/openai-responses.ts:192]。
- **provider 复用优先于复制**：各厂商变体应通过 `api.with(...)` 或 `Protocol.extend(...)` 共享协议，而非克隆整份协议实现 [E: packages/ai/AGENTS.md:27]。

## Sources

- `packages/ai/AGENTS.md`
- `packages/ai/src/route/protocol.ts`
- `packages/ai/src/protocols/anthropic-messages.ts`
- `packages/ai/src/protocols/openai-responses.ts`
- `packages/ai/src/protocols/open-responses.ts`
- `packages/ai/src/protocols/open-responses-channel.ts`
- `packages/ai/src/protocols/open-responses-continuation.ts`
- `packages/ai/src/protocols/openai-chat.ts`
- `packages/ai/src/protocols/openai-freeform.ts`
- `packages/ai/src/protocols/gemini.ts`
- `packages/ai/src/protocols/google-interactions.ts`
- `packages/ai/src/protocols/bedrock-converse.ts`
- `packages/ai/src/protocols/bedrock-event-stream.ts`
- `packages/ai/src/protocols/mistral-chat.ts`
- `packages/ai/src/protocols/cohere-chat.ts`
- `packages/ai/src/protocols/alibaba-chat.ts`
- `packages/ai/src/protocols/alibaba-messages.ts`
- `packages/ai/src/protocols/alibaba-responses.ts`
- `packages/ai/src/protocols/meta-messages.ts`
- `packages/ai/src/protocols/meta-responses.ts`
- `packages/ai/src/protocols/venice-chat.ts`
- `packages/ai/src/protocols/xai-responses.ts`
- `packages/ai/src/protocols/zai-chat.ts`
- `packages/ai/src/protocols/zai-messages.ts`
- `packages/ai/src/protocols/utils/gateway-protocol.ts`
- `packages/ai/src/protocols/utils/responses-compaction.ts`

## 相关

- [llm-protocol-engine.md](./llm-protocol-engine.md)
- [llm-schema.md](./llm-schema.md)
- [llm-tools.md](./llm-tools.md)
- [ai-multimodal.md](./ai-multimodal.md)
- [ai-rs.md](./ai-rs.md)
- [llm-protocol-catalog.md](../../reference/llm-protocol-catalog.md)
- [llm-provider-facade-catalog.md](../../reference/llm-provider-facade-catalog.md)
- [reasoning-variant-tables.md](../../reference/reasoning-variant-tables.md)
