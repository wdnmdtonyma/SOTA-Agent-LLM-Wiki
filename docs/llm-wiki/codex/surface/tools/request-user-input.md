---
id: tool.request-user-input
title: request_user_input 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/request_user_input_spec.rs, codex-rs/core/src/tools/handlers/request_user_input.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/config/mod.rs, codex-rs/tools/src/tool_config.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/protocol/src/request_user_input.rs, codex-rs/core/src/session/prompts.rs, codex-rs/core/src/session/retained_context.rs]
symbols: [RequestUserInputToolArgs, RequestUserInputHandler, normalize_request_user_input_tool_args, RequestUserInputArgs, RequestUserInputEvent]
related: [spine.tool-call-anatomy, subsys.core.tool-system, subsys.core.collaboration-modes]
evidence: explicit
status: verified
updated: c38deaad74
---

> `message_user.request_user_input` 的模型输入只有 `questions`。`isBlocking` 与 deprecated `autoResolutionMs` 属于 core→client protocol event,不是 model-call schema:handler 按 collaboration mode 设置 blocking,并把 auto resolution 设为 `None`。不阻塞 turn 的异步提问走 `request_user_input_async`,异步消息走 `send_message_to_user_async`。[E: codex-rs/core/src/tools/handlers/request_user_input.rs:28][E: codex-rs/core/src/tools/handlers/request_user_input.rs:78][E: codex-rs/core/src/tools/handlers/request_user_input.rs:79][E: codex-rs/core/src/tools/handlers/request_user_input.rs:80][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:111]

## Identity 与 exposure

wire name 是 namespace `message_user` 下的 `request_user_input`;底层 function 为 non-strict,`output_schema` 为 `None`。[E: codex-rs/core/src/tools/handlers/request_user_input.rs:28][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:12][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:13][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:39][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:114][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:116][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:123] planner 用 `exposure_when_discoverable`:exec 可用且未被排除时 `Deferred`,否则非 `CodeModeOnly` 且可 defer 时 `DeferredModelOnly`,其余 `DirectModelOnly`。[E: codex-rs/core/src/tools/spec_plan.rs:1672][E: codex-rs/core/src/tools/spec_plan.rs:1673][E: codex-rs/core/src/tools/spec_plan.rs:141][E: codex-rs/core/src/tools/spec_plan.rs:143][E: codex-rs/core/src/tools/spec_plan.rs:146]

handler 在 `turn.root_capabilities_restricted` 时拒绝(错误文本为只能由 root thread 使用),并检查当前 collaboration mode 是否在 available modes 中;`DefaultModeRequestUserInput` feature 可把 Default mode 加入。它没有覆写 parallel contract,默认不并行。[E: codex-rs/core/src/tools/handlers/request_user_input.rs:63][E: codex-rs/core/src/tools/handlers/request_user_input.rs:65][E: codex-rs/core/src/tools/handlers/request_user_input.rs:69][E: codex-rs/core/src/tools/handlers/request_user_input.rs:70][E: codex-rs/tools/src/tool_config.rs:6][E: codex-rs/tools/src/tool_config.rs:10][E: codex-rs/tools/src/tool_config.rs:11][E: codex-rs/tools/src/tool_executor.rs:135]

`add_core_utility_tools` 只在 `config.experimental_request_user_input_enabled` 为真时注册;`tools.experimental_request_user_input` 未配置时默认 **true**。[E: codex-rs/core/src/tools/spec_plan.rs:1668][E: codex-rs/core/src/config/mod.rs:3100][E: codex-rs/core/src/config/mod.rs:3105]

## 模型输入 schema

顶层只有必填字段 `questions`,additional properties 关闭;schema 文案建议 1 个问题、不超过 3 个,runtime 没有数量 clamp。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:108][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:111][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:120][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:121]

| 字段 | 必填 | 说明 |
|---|---:|---|
| `questions[].id` | 是 | stable snake_case answer key。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:77][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:79][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:101] |
| `questions[].header` | 是 | UI 短标题,建议不超过 12 字符。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:83][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:85][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:102] |
| `questions[].question` | 是 | 单句用户提示。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:89][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:91][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:103] |
| `questions[].options` | 是 | 建议 2–3 个互斥选项,推荐项第一且 label 后缀 `(Recommended)`,不要添加 Other。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:66][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:71][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:104] |
| `questions[].options[].label` | 是 | 1–5 words 的 label。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:55][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:56][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:68] |
| `questions[].options[].description` | 是 | 一句 impact/tradeoff 说明。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:59][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:61][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:68] |

normalization 要求每个问题 options 非空,然后把 `is_other` 设为 true,让客户端提供 free-form Other;`isOther`/`isSecret` 不在模型 schema 中。[E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:147][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:149][E: codex-rs/core/src/tools/handlers/request_user_input_spec.rs:153][E: codex-rs/protocol/src/request_user_input.rs:22][E: codex-rs/protocol/src/request_user_input.rs:26]

## Protocol event 与 blocking

Plan mode 设置 `is_blocking=true`,其他获准 mode 为 false;`auto_resolution_ms` 固定 `None`。[E: codex-rs/core/src/tools/handlers/request_user_input.rs:69][E: codex-rs/core/src/tools/handlers/request_user_input.rs:79][E: codex-rs/core/src/tools/handlers/request_user_input.rs:80]

protocol 保留 deprecated `autoResolutionMs` 字段;`RequestUserInputEvent` 缺少 `isBlocking` 时反序列化为 true,这不意味着模型可提交这两个字段。[E: codex-rs/protocol/src/request_user_input.rs:39][E: codex-rs/protocol/src/request_user_input.rs:41][E: codex-rs/protocol/src/request_user_input.rs:73][E: codex-rs/protocol/src/request_user_input.rs:75][E: codex-rs/protocol/src/request_user_input.rs:101]

`Session::prompt_user` 注册 pending prompt、发出带 `reply_id` 的 `RequestUserInputEvent` 并等待回应;回应经 `answer_question` 唤醒 handler,handler 序列化为成功 JSON tool output,取消时返回 model error。[E: codex-rs/core/src/tools/handlers/request_user_input.rs:84][E: codex-rs/core/src/tools/handlers/request_user_input.rs:85][E: codex-rs/core/src/tools/handlers/request_user_input.rs:93][E: codex-rs/core/src/session/mod.rs:4199][E: codex-rs/core/src/session/mod.rs:4219][E: codex-rs/core/src/session/mod.rs:4235][E: codex-rs/core/src/session/mod.rs:4236][E: codex-rs/core/src/session/mod.rs:4238][E: codex-rs/core/src/session/mod.rs:4253]

`Feature::GuardianApproval` 开启时 handler 传 `verify=true`,答案被整理成 `RetainedContextEvent::VerifiedAnswer` 写入 retained context。[E: codex-rs/core/src/tools/handlers/request_user_input.rs:83][E: codex-rs/core/src/session/mod.rs:4217][E: codex-rs/core/src/session/mod.rs:4243][E: codex-rs/core/src/session/mod.rs:4244][E: codex-rs/core/src/session/retained_context.rs:55][E: codex-rs/core/src/session/retained_context.rs:89]

`CoreToolRuntime::is_builtin_control_tool()` 返回 `true`。[E: codex-rs/core/src/tools/handlers/request_user_input.rs:106][E: codex-rs/core/src/tools/handlers/request_user_input.rs:107]

## Sources

- codex-rs/core/src/session/retained_context.rs
- codex-rs/core/src/session/prompts.rs
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/handlers/request_user_input_spec.rs`
- `codex-rs/core/src/tools/handlers/request_user_input.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/config/mod.rs`
- `codex-rs/tools/src/tool_config.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/protocol/src/request_user_input.rs`

## 相关

- [工具调用解剖](../../spine/tool-call-anatomy.md)
- [工具系统机制](../../subsystems/core/tool-system.md)
- [协作模式](../../subsystems/core/collaboration-modes.md)
