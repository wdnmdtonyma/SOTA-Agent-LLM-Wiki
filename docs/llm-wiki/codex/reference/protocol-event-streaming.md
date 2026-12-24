---
id: ref.protocol-event-streaming
title: Protocol EventMsg 流式内容事件索引
kind: reference
tier: T3
source: [codex-rs/protocol/src/protocol.rs, codex-rs/protocol/src/legacy_events.rs, codex-rs/protocol/src/dynamic_tools.rs, codex-rs/protocol/src/models.rs]
symbols: [RawResponseItemEvent, RawResponseCompletedEvent, ItemStartedEvent, ItemCompletedEvent, AgentMessageContentDeltaEvent, PlanDeltaEvent, ReasoningContentDeltaEvent, ReasoningRawContentDeltaEvent, ExecCommandBeginEvent, ExecCommandEndEvent, DynamicToolCallResponseEvent, PatchApplyBeginEvent, PatchApplyUpdatedEvent, PatchApplyEndEvent]
related: [spine.tool-call-anatomy, subsys.providers.sse-streaming, ref.protocol-event-lifecycle, ref.protocol-items]
evidence: explicit
status: verified
updated: c38deaad74
---

> `Event` 是 agent 发回客户端的 queue entry,用 `id` 关联 submission,用 `msg: EventMsg` 承载 payload；`EventMsg` 是 `serde(tag = "type", rename_all = "snake_case")` 的 agent response event enum，当前共 88 个变体，本页收录其中 32 个 streaming 变体。[E: codex-rs/protocol/src/protocol.rs:1527][E: codex-rs/protocol/src/protocol.rs:1531][E: codex-rs/protocol/src/protocol.rs:1545][E: codex-rs/protocol/src/protocol.rs:1789]

## 能回答的问题

- 哪些 `EventMsg` 承载 assistant/user/reasoning 内容?
- TurnItem v2 item stream 与 legacy begin/end events 的边界在哪里?
- shell / unified exec 的 begin/output/interaction/end payload 字段是什么?
- web search、image generation、MCP、dynamic tool 的 request/response events 是哪些?
- patch apply 过程中有哪些 progress event?

## Streaming 分类边界

本节点只覆盖内容片段、item/delta、tool execution、dynamic tool、provider raw item 与 patch apply progress。turn/session lifecycle、approval prompts、guardian lifecycle、auth recovery、collab/subagent orchestration 由 `ref.protocol-event-lifecycle` 或对应子系统节点承接。两页合计覆盖全部 88 个 `EventMsg` 变体。

## 内容与 item stream 事件

| # | Variant | Payload | 流式含义 | 定义锚 |
|---:|---|---|---|---|
| 1 | `RealtimeConversationRealtime` | `RealtimeConversationRealtimeEvent` | realtime conversation streaming payload。[E: codex-rs/protocol/src/protocol.rs:1566] | `protocol.rs:1566` |
| 2 | `RealtimeConversationSdp` | `RealtimeConversationSdpEvent` | realtime session description protocol payload。[E: codex-rs/protocol/src/protocol.rs:1572] | `protocol.rs:1572` |
| 3 | `AgentMessage` | `AgentMessageEvent` | assistant text output message。[E: codex-rs/protocol/src/protocol.rs:1612] | `protocol.rs:1612` |
| 4 | `UserMessage` | `UserMessageEvent` | 发送给模型的 user/system input message。[E: codex-rs/protocol/src/protocol.rs:1615] | `protocol.rs:1615` |
| 5 | `AgentReasoning` | `AgentReasoningEvent` | agent reasoning text event。[E: codex-rs/protocol/src/protocol.rs:1618] | `protocol.rs:1618` |
| 6 | `AgentReasoningRawContent` | `AgentReasoningRawContentEvent` | raw reasoning content event。[E: codex-rs/protocol/src/protocol.rs:1621] | `protocol.rs:1621` |
| 7 | `AgentReasoningSectionBreak` | `AgentReasoningSectionBreakEvent` | reasoning summary section boundary。[E: codex-rs/protocol/src/protocol.rs:1624] | `protocol.rs:1624` |
| 8 | `RawResponseItem` | `RawResponseItemEvent` | 原始 Responses API item wrapper,字段是 `item: ResponseItem`。[E: codex-rs/protocol/src/protocol.rs:1748] | `protocol.rs:1748` |
| 9 | `RawResponseCompleted` | `RawResponseCompletedEvent` | 一次 provider response 完整结束。[E: codex-rs/protocol/src/protocol.rs:1749] | `protocol.rs:1749` |
| 10 | `ItemStarted` | `ItemStartedEvent` | v2 turn item start。[E: codex-rs/protocol/src/protocol.rs:1757] | `protocol.rs:1757` |
| 11 | `ItemCompleted` | `ItemCompletedEvent` | v2 turn item completion。[E: codex-rs/protocol/src/protocol.rs:1758] | `protocol.rs:1758` |
| 12 | `AgentMessageContentDelta` | `AgentMessageContentDeltaEvent` | assistant message content delta。[E: codex-rs/protocol/src/protocol.rs:1762] | `protocol.rs:1762` |
| 13 | `PlanDelta` | `PlanDeltaEvent` | plan item delta。[E: codex-rs/protocol/src/protocol.rs:1763] | `protocol.rs:1763` |
| 14 | `ReasoningContentDelta` | `ReasoningContentDeltaEvent` | reasoning summary/content delta。[E: codex-rs/protocol/src/protocol.rs:1764] | `protocol.rs:1764` |
| 15 | `ReasoningRawContentDelta` | `ReasoningRawContentDeltaEvent` | raw reasoning content delta。[E: codex-rs/protocol/src/protocol.rs:1765] | `protocol.rs:1765` |

## Tool execution 与 hosted-tool events

| # | Variant | Payload | 流式含义 | 定义锚 |
|---:|---|---|---|---|
| 1 | `McpToolCallBegin` | `McpToolCallBeginEvent` | MCP tool call begin。[E: codex-rs/protocol/src/protocol.rs:1647] | `protocol.rs:1647` |
| 2 | `McpToolCallEnd` | `McpToolCallEndEvent` | MCP tool call end。[E: codex-rs/protocol/src/protocol.rs:1652] | `protocol.rs:1652` |
| 3 | `WebSearchBegin` | `WebSearchBeginEvent` | hosted web search begin。[E: codex-rs/protocol/src/protocol.rs:1654] | `protocol.rs:1654` |
| 4 | `WebSearchEnd` | `WebSearchEndEvent` | web search end。[E: codex-rs/protocol/src/protocol.rs:1656] | `protocol.rs:1656` |
| 5 | `ImageGenerationBegin` | `ImageGenerationBeginEvent` | hosted image generation begin。[E: codex-rs/protocol/src/protocol.rs:1658] | `protocol.rs:1658` |
| 6 | `ImageGenerationEnd` | `ImageGenerationEndEvent` | hosted image generation end。[E: codex-rs/protocol/src/protocol.rs:1660] | `protocol.rs:1660` |
| 7 | `ExecCommandBegin` | `ExecCommandBeginEvent` | command execution begin。[E: codex-rs/protocol/src/protocol.rs:1663] | `protocol.rs:1663` |
| 8 | `ExecCommandOutputDelta` | `ExecCommandOutputDeltaEvent` | command output delta。[E: codex-rs/protocol/src/protocol.rs:1666] | `protocol.rs:1666` |
| 9 | `TerminalInteraction` | `TerminalInteractionEvent` | running command 的 terminal interaction。[E: codex-rs/protocol/src/protocol.rs:1669] | `protocol.rs:1669` |
| 10 | `ExecCommandEnd` | `ExecCommandEndEvent` | command execution end。[E: codex-rs/protocol/src/protocol.rs:1671] | `protocol.rs:1671` |
| 11 | `ViewImageToolCall` | `ViewImageToolCallEvent` | `view_image` tool 附加 local image。[E: codex-rs/protocol/src/protocol.rs:1674] | `protocol.rs:1674` |
| 12 | `DynamicToolCallRequest` | `DynamicToolCallRequest` | dynamic tool call request。[E: codex-rs/protocol/src/protocol.rs:1698] | `protocol.rs:1698` |
| 13 | `DynamicToolCallResponse` | `DynamicToolCallResponseEvent` | dynamic tool call response。[E: codex-rs/protocol/src/protocol.rs:1700] | `protocol.rs:1700` |
| 14 | `McpToolCallProgress` | `McpToolCallProgressEvent` | 既有 MCP tool call 的 transient progress。[E: codex-rs/protocol/src/protocol.rs:1650] | `protocol.rs:1650` |

## Patch apply progress

| # | Variant | Payload | 流式含义 | 定义锚 |
|---:|---|---|---|---|
| 1 | `PatchApplyBegin` | `PatchApplyBeginEvent` | apply code patch 的 begin progress event。[E: codex-rs/protocol/src/protocol.rs:1722] | `protocol.rs:1722` |
| 2 | `PatchApplyUpdated` | `PatchApplyUpdatedEvent` | apply_patch input 生成过程中最新 structured file changes。[E: codex-rs/protocol/src/protocol.rs:1725] | `protocol.rs:1725` |
| 3 | `PatchApplyEnd` | `PatchApplyEndEvent` | patch application finished。[E: codex-rs/protocol/src/protocol.rs:1728] | `protocol.rs:1728` |

## Raw response item boundary

`RawResponseItemEvent` 包装 `ResponseItem`，而 `ResponseItem` 自身是 `serde(tag = "type", rename_all = "snake_case")` enum。[E: codex-rs/protocol/src/protocol.rs:1748][E: codex-rs/protocol/src/models.rs:1149][E: codex-rs/protocol/src/models.rs:1150] `FunctionCall` 仍可带 optional `encrypted_function_args`；可携 metadata 的 response items 复用 `InternalChatMessageMetadataPassthrough`，其中 `executed_tool_calls` 是 warehouse-only，跳过 deserialize/public schema/TS。[E: codex-rs/protocol/src/models.rs:1248][E: codex-rs/protocol/src/models.rs:1084][E: codex-rs/protocol/src/models.rs:1123]

## 设计动机速记

- v2 item stream (`ItemStarted` / `ItemCompleted` / delta events) 与 legacy hosted/tool begin/end events 并存；兼容转换已集中到 `legacy_events.rs` 的 `HasLegacyEvent`。[E: codex-rs/protocol/src/protocol.rs:1757][E: codex-rs/protocol/src/protocol.rs:1758][E: codex-rs/protocol/src/legacy_events.rs:72]
- command execution 流拆成 begin、output delta、terminal interaction 与 end。[E: codex-rs/protocol/src/protocol.rs:1663][E: codex-rs/protocol/src/protocol.rs:1666][E: codex-rs/protocol/src/protocol.rs:1669][E: codex-rs/protocol/src/protocol.rs:1671]
- dynamic tool request 与 response 是 protocol event,而客户端对 dynamic tool 的 answer 回到 submission side 的 `Op::DynamicToolResponse`。[E: codex-rs/protocol/src/protocol.rs:1698][E: codex-rs/protocol/src/protocol.rs:1700][E: codex-rs/protocol/src/protocol.rs:865]

## Sources

- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/protocol/src/legacy_events.rs`
- `codex-rs/protocol/src/dynamic_tools.rs`
- `codex-rs/protocol/src/models.rs`

## 相关

- [spine.tool-call-anatomy](../spine/tool-call-anatomy.md)
- [subsys.providers.sse-streaming](../subsystems/providers/sse-streaming.md)
- [ref.protocol-event-lifecycle](protocol-event-lifecycle.md)
- [ref.protocol-items](protocol-items.md)
