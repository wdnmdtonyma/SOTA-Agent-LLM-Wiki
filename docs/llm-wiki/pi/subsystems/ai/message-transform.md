---
id: subsys.ai.message-transform
title: 消息归一化
kind: subsystem
tier: T2
pkg: ai
source:
 - packages/ai/src/api/transform-messages.ts
 - packages/ai/src/api/openai-responses-shared.ts
 - packages/ai/src/api/openai-completions.ts
 - packages/ai/src/api/anthropic-messages.ts
 - packages/ai/src/api/google-shared.ts
 - packages/ai/src/api/google-interactions.ts
 - packages/ai/src/api/bedrock-converse-stream.ts
 - packages/ai/src/api/mistral-conversations.ts
symbols:
 - transformMessages
 - splitErrorToolResultImages
 - SplitErrorToolResult
related:
 - subsys.ai.wire-protocol-dispatch
 - ref.ai.core-types
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.ai.message-transform` 描述 `transformMessages` 如何在 provider-specific wire payload 构造前,把历史 `Message[]` 归一成更适合目标 `Model` replay 的 `Message[]`,以及 `splitErrorToolResultImages` 如何拆分错误工具结果里的图片。

## 能回答的问题

- `transformMessages(messages, model, normalizeToolCallId?)` 的输入和输出模型是什么?
- 不支持图片输入的目标模型会怎样处理 user / toolResult 里的 image content part?
- assistant 历史消息里的 thinking、text、toolCall content part 在同模型和跨模型 replay 时有什么差异?
- `system` 消息穿插在 toolCall 与 toolResult 之间时如何避免破坏 pending toolCall 闭合?
- tool call id normalization 如何同步影响 assistant toolCall 和后续 toolResult?
- 为什么会插入合成 toolResult,插入时机在哪里?
- `splitErrorToolResultImages` 为哪些 API 拆分错误工具结果中的图片?

## 职责边界

`transformMessages` 的输入是统一 `Message[]`、目标 `Model<TApi>`、以及可选 `normalizeToolCallId(id, model, source)` 回调;输出仍是统一 `Message[]`,不是 OpenAI、Anthropic、Google、Bedrock 或 Mistral 的 wire payload。[E: packages/ai/src/api/transform-messages.ts:91][E: packages/ai/src/api/transform-messages.ts:92][E: packages/ai/src/api/transform-messages.ts:93][E: packages/ai/src/api/transform-messages.ts:94][E: packages/ai/src/api/transform-messages.ts:255]

这个 subsystem 覆盖 replay normalization,不覆盖 `Context.systemPrompt` 的 provider-specific role 选择;`transformMessages` 只接收 `messages: Message[]`,源码没有读取 system prompt 的参数或分支。[E: packages/ai/src/api/transform-messages.ts:91][E: packages/ai/src/api/transform-messages.ts:92][I]

`transformMessages` 通常由 provider-specific serializer 在构造 wire payload 前调用;OpenAI Responses、OpenAI Completions、Anthropic Messages、Google shared、Google Interactions、Bedrock Converse 和 Mistral Conversations 都在各自 serializer 内调用它。[E: packages/ai/src/api/openai-responses-shared.ts:253][E: packages/ai/src/api/openai-completions.ts:1146][E: packages/ai/src/api/anthropic-messages.ts:1369][E: packages/ai/src/api/google-shared.ts:237][E: packages/ai/src/api/google-interactions.ts:250][E: packages/ai/src/api/bedrock-converse-stream.ts:1041][E: packages/ai/src/api/mistral-conversations.ts:145]

## 关键文件

- `packages/ai/src/api/transform-messages.ts`:定义 non-vision / error tool image placeholder、`splitErrorToolResultImages`、图片降级 helper、`transformMessages` 两段处理流程、tool call id map、`heldSystemMessages` 透明暂存与合成 toolResult 插入逻辑。[E: packages/ai/src/api/transform-messages.ts:12][E: packages/ai/src/api/transform-messages.ts:13][E: packages/ai/src/api/transform-messages.ts:14][E: packages/ai/src/api/transform-messages.ts:31][E: packages/ai/src/api/transform-messages.ts:42][E: packages/ai/src/api/transform-messages.ts:62][E: packages/ai/src/api/transform-messages.ts:91][E: packages/ai/src/api/transform-messages.ts:97][E: packages/ai/src/api/transform-messages.ts:187]

## 数据模型

`Message` 在本函数里先做 `msg.content == null` 到 `[]` 的防御性归一,再按 `role` 分为 `system`、`user`、`assistant`、`toolResult` 处理:第一段 map 对 `system`/`user` 直接返回,对 `toolResult` 只可能重写 `toolCallId`,对 `assistant` 遍历 `content` blocks;第二段再按 role 处理 assistant/toolResult/system/user 的工具调用连续性。[E: packages/ai/src/api/transform-messages.ts:100][E: packages/ai/src/api/transform-messages.ts:106][E: packages/ai/src/api/transform-messages.ts:107][E: packages/ai/src/api/transform-messages.ts:111][E: packages/ai/src/api/transform-messages.ts:112][E: packages/ai/src/api/transform-messages.ts:120][E: packages/ai/src/api/transform-messages.ts:127][E: packages/ai/src/api/transform-messages.ts:212][E: packages/ai/src/api/transform-messages.ts:234][E: packages/ai/src/api/transform-messages.ts:237][E: packages/ai/src/api/transform-messages.ts:243]

user content 的字符串形态不被本函数改写;只有当 user `content` 是 content part array 时,`downgradeUnsupportedImages` 才会处理其中的 image blocks。[E: packages/ai/src/api/transform-messages.ts:67][E: packages/ai/src/api/transform-messages.ts:68][E: packages/ai/src/api/transform-messages.ts:71]

toolResult content 在类型上也被当作 content part array 处理;目标模型不支持 image input 时,toolResult 的 image blocks 会被替换为 tool 专用文本 placeholder。[E: packages/ai/src/api/transform-messages.ts:75][E: packages/ai/src/api/transform-messages.ts:78]

`SplitErrorToolResult` 把 `isError` 且含图片的 `ToolResultMessage` 拆成 `content: TextContent[]`（每段连续图片折叠为 `"(image attached after the tool results)"`）、`caption` 字符串与 `images: ImageContent[]`,供拒绝在 error tool result 内嵌图片的 API（如 Anthropic 及 Bedrock 上的 Claude）把图片放到同轮 tool results 之后的 user message 里。[E: packages/ai/src/api/transform-messages.ts:14][E: packages/ai/src/api/transform-messages.ts:17][E: packages/ai/src/api/transform-messages.ts:31][E: packages/ai/src/api/transform-messages.ts:32][E: packages/ai/src/api/transform-messages.ts:34][E: packages/ai/src/api/transform-messages.ts:36][E: packages/ai/src/api/transform-messages.ts:37][E: packages/ai/src/api/transform-messages.ts:38]

assistant content part 的显式处理分支是 `thinking`、`text`、`toolCall`;其它 block 类型如果未来出现在 assistant content 中,当前函数会落到默认 `return block` 路径。[E: packages/ai/src/api/transform-messages.ts:127][E: packages/ai/src/api/transform-messages.ts:128][E: packages/ai/src/api/transform-messages.ts:140][E: packages/ai/src/api/transform-messages.ts:148][E: packages/ai/src/api/transform-messages.ts:168]

## 控制流

1. `transformMessages@packages/ai/src/api/transform-messages.ts:91` 先建立 `toolCallIdMap`,把 `msg.content == null` 的非类型化消息归一为空数组 `[]`,再调用 `downgradeUnsupportedImages`。[E: packages/ai/src/api/transform-messages.ts:97][E: packages/ai/src/api/transform-messages.ts:100][E: packages/ai/src/api/transform-messages.ts:101]
2. `downgradeUnsupportedImages@packages/ai/src/api/transform-messages.ts:62` 先检查 `model.input.includes("image")`;支持 image 的模型直接返回原 messages,不支持 image 的模型才遍历消息降级图片。[E: packages/ai/src/api/transform-messages.ts:62][E: packages/ai/src/api/transform-messages.ts:63][E: packages/ai/src/api/transform-messages.ts:64][E: packages/ai/src/api/transform-messages.ts:67]
3. `replaceImagesWithPlaceholder@packages/ai/src/api/transform-messages.ts:42` 把 image block 替换成 `{ type: "text", text: placeholder }`,并用 `previousWasPlaceholder` 折叠连续图片,避免同一段连续图片生成多个相同 placeholder。[E: packages/ai/src/api/transform-messages.ts:42][E: packages/ai/src/api/transform-messages.ts:44][E: packages/ai/src/api/transform-messages.ts:47][E: packages/ai/src/api/transform-messages.ts:48][E: packages/ai/src/api/transform-messages.ts:49][E: packages/ai/src/api/transform-messages.ts:51][E: packages/ai/src/api/transform-messages.ts:56]
4. 第一段 map 对 `system` 与 `user` 原样返回,对 `toolResult` 按 `toolCallIdMap` 重写 `toolCallId`,对 `assistant` 用 `provider`、`api`、`model` 三个字段判断是否来自同一个目标模型。[E: packages/ai/src/api/transform-messages.ts:104][E: packages/ai/src/api/transform-messages.ts:106][E: packages/ai/src/api/transform-messages.ts:107][E: packages/ai/src/api/transform-messages.ts:111][E: packages/ai/src/api/transform-messages.ts:112][E: packages/ai/src/api/transform-messages.ts:114][E: packages/ai/src/api/transform-messages.ts:122][E: packages/ai/src/api/transform-messages.ts:123][E: packages/ai/src/api/transform-messages.ts:124][E: packages/ai/src/api/transform-messages.ts:125]
5. `thinking` block 只要 `!isSameModel` 一律直接丢弃（不再转成 plain text）;同模型时,带 `redacted` 或 `thinkingSignature` 的 block 即使 `thinking` 为空也保留（如 OpenAI encrypted reasoning）,否则丢弃空或纯空白 `thinking`,仅保留非空 thinking block。[E: packages/ai/src/api/transform-messages.ts:128][E: packages/ai/src/api/transform-messages.ts:132][E: packages/ai/src/api/transform-messages.ts:135][E: packages/ai/src/api/transform-messages.ts:136][E: packages/ai/src/api/transform-messages.ts:137]
6. `text` block 同模型 replay 原样保留;跨模型 replay 只保留 `type: "text"` 和 `text`,因此会丢掉 text block 上的额外 metadata。[E: packages/ai/src/api/transform-messages.ts:140][E: packages/ai/src/api/transform-messages.ts:141][E: packages/ai/src/api/transform-messages.ts:142][E: packages/ai/src/api/transform-messages.ts:144]
7. `toolCall` block 跨模型 replay 时会删除 `thoughtSignature` metadata;如果提供了 `normalizeToolCallId`,还会把旧 id 映射到新 id 并写回 toolCall,供后续 `toolResult` 在第一段 map 中同步改写。[E: packages/ai/src/api/transform-messages.ts:148][E: packages/ai/src/api/transform-messages.ts:152][E: packages/ai/src/api/transform-messages.ts:154][E: packages/ai/src/api/transform-messages.ts:157][E: packages/ai/src/api/transform-messages.ts:158][E: packages/ai/src/api/transform-messages.ts:160][E: packages/ai/src/api/transform-messages.ts:161]
8. 第二段遍历会跳过 `stopReason` 为 `"error"` 或 `"aborted"` 的 assistant 消息,因为这些 turn 被视为不应 replay 的不完整 assistant 输出。[E: packages/ai/src/api/transform-messages.ts:221][E: packages/ai/src/api/transform-messages.ts:222][E: packages/ai/src/api/transform-messages.ts:223]
9. 第二段记录 `pendingToolCalls` 并收集后续 `toolResult` id;当 `system` 消息出现在有 `pendingToolCalls` 的 toolCall 与结果之间时,它会被暂存到 `heldSystemMessages`,待 `closePendingToolCalls()` 在补齐缺失结果的合成 `toolResult`（`isError: true`、文本 `"No result provided"`）之后统一放出,从而对 tool-call 会计透明。[E: packages/ai/src/api/transform-messages.ts:181][E: packages/ai/src/api/transform-messages.ts:187][E: packages/ai/src/api/transform-messages.ts:188][E: packages/ai/src/api/transform-messages.ts:191][E: packages/ai/src/api/transform-messages.ts:196][E: packages/ai/src/api/transform-messages.ts:197][E: packages/ai/src/api/transform-messages.ts:205][E: packages/ai/src/api/transform-messages.ts:206][E: packages/ai/src/api/transform-messages.ts:227][E: packages/ai/src/api/transform-messages.ts:229][E: packages/ai/src/api/transform-messages.ts:234][E: packages/ai/src/api/transform-messages.ts:235][E: packages/ai/src/api/transform-messages.ts:237][E: packages/ai/src/api/transform-messages.ts:238][E: packages/ai/src/api/transform-messages.ts:239][E: packages/ai/src/api/transform-messages.ts:243][E: packages/ai/src/api/transform-messages.ts:245][E: packages/ai/src/api/transform-messages.ts:253]

## 设计动机与权衡

图片降级发生在通用 message 层,这样 provider-specific serializers 可以继续按 text/image content part 写转换逻辑;非 vision target 看到的是显式 placeholder 文本,而不是静默丢图。[E: packages/ai/src/api/transform-messages.ts:12][E: packages/ai/src/api/transform-messages.ts:13][E: packages/ai/src/api/transform-messages.ts:49][E: packages/ai/src/api/transform-messages.ts:71][E: packages/ai/src/api/transform-messages.ts:78][I]

跨模型 replay 现已直接丢弃异源模型产生的 `thinking` block（无论是否 redacted 或有文本）:签名与加密推理只对原模型有效,而把可读 thinking 降级成普通 text 会让新模型把它误当成可见回复的一部分。[E: packages/ai/src/api/transform-messages.ts:122][E: packages/ai/src/api/transform-messages.ts:128][E: packages/ai/src/api/transform-messages.ts:132][I]

tool call id normalization 由 caller 注入,因为各 wire API 的 id 规则不同;本函数只保证 assistant toolCall 与 toolResult 使用同一映射。[E: packages/ai/src/api/transform-messages.ts:94][E: packages/ai/src/api/transform-messages.ts:157][E: packages/ai/src/api/transform-messages.ts:160][E: packages/ai/src/api/transform-messages.ts:161][E: packages/ai/src/api/transform-messages.ts:112][E: packages/ai/src/api/transform-messages.ts:114][I]

合成 toolResult 的权衡是优先满足 provider replay 对 tool-use adjacency/completeness 的要求,即使真实工具结果缺失也用 error toolResult 显式闭合 pending toolCall;暂存 `heldSystemMessages` 避免中途插入的 system 消息触发重复合成结果。[E: packages/ai/src/api/transform-messages.ts:187][E: packages/ai/src/api/transform-messages.ts:188][E: packages/ai/src/api/transform-messages.ts:191][E: packages/ai/src/api/transform-messages.ts:196][E: packages/ai/src/api/transform-messages.ts:197][E: packages/ai/src/api/transform-messages.ts:205][I]

## gotcha

`transformMessages` 不会把 user string content 转成 text content part array;这种 wire shape 转换留给 provider serializer,例如 OpenAI Responses 的 `convertResponsesMessages` 在遍历 transformed messages 后才把 user string 转成 `input_text`。[E: packages/ai/src/api/transform-messages.ts:106][E: packages/ai/src/api/transform-messages.ts:107][E: packages/ai/src/api/openai-responses-shared.ts:194][E: packages/ai/src/api/openai-responses-shared.ts:335][E: packages/ai/src/api/openai-responses-shared.ts:338]

合成 toolResult 的 `timestamp` 使用 `Date.now()`,所以 `transformMessages` 不是纯粹的结构性 map;如果输入有 orphaned toolCall,输出会包含调用时刻生成的新时间戳。[E: packages/ai/src/api/transform-messages.ts:198]

同模型判定要求 `provider`、`api`、`model` 三者都相等;只换同 provider 的 model id 也会进入跨模型路径并丢弃旧消息里的 thinking block。[E: packages/ai/src/api/transform-messages.ts:122][E: packages/ai/src/api/transform-messages.ts:123][E: packages/ai/src/api/transform-messages.ts:124][E: packages/ai/src/api/transform-messages.ts:125][E: packages/ai/src/api/transform-messages.ts:132]

## 跨包边界

`subsys.ai.wire-protocol-dispatch` 覆盖 `Model.api` 如何选择 `ProviderStreams` implementation;本节点只覆盖已经进入 provider-specific serializer 后、wire payload 构造前的 message normalization。[E: packages/ai/src/api/openai-responses-shared.ts:253][E: packages/ai/src/api/openai-completions.ts:1146][I]

`ref.ai.core-types` 应覆盖 `Message`、`AssistantMessage`、`ToolResultMessage`、`TextContent`、`ImageContent`、`ThinkingContent`、`ToolCall` 和 `Model` 的字段级定义;本节点只描述这些类型在 `transformMessages` 与 `splitErrorToolResultImages` 中被读取或改写的行为。[E: packages/ai/src/api/transform-messages.ts:1][E: packages/ai/src/api/transform-messages.ts:10][I]

## Sources

- packages/ai/src/api/transform-messages.ts
- packages/ai/src/api/openai-responses-shared.ts
- packages/ai/src/api/openai-completions.ts
- packages/ai/src/api/anthropic-messages.ts
- packages/ai/src/api/google-shared.ts
- packages/ai/src/api/google-interactions.ts
- packages/ai/src/api/bedrock-converse-stream.ts
- packages/ai/src/api/mistral-conversations.ts

## 相关

- [subsys.ai.wire-protocol-dispatch](wire-protocol-dispatch.md) - `Model.api` 到 provider wire implementation 的 dispatch 层。
- [ref.ai.core-types](../../reference/core-types.md) - `Message`、content part、`Model` 与 stream 相关核心类型的字段级定义。
