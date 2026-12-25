---
id: spine.tool-call-anatomy
title: 工具调用解剖
kind: flow
tier: T0
source: [codex-rs/core/src/session/turn.rs, codex-rs/core/src/session/step_context.rs, codex-rs/core/src/stream_events_utils.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/parallel.rs, codex-rs/core/src/tools/registry.rs, codex-rs/core/src/tools/handlers/extension_tools.rs, codex-rs/features/src/lib.rs]
symbols: [ToolRouter::build_tool_call, ToolCallRuntime::handle_tool_call_with_source, ToolRegistry::dispatch_any_with_state]
related: [spine.turn-end-to-end, spine.shell-exec-flow, spine.trace-apply-patch, spine.trace-mcp-call, spine.trace-subagent, subsys.core.tool-system]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 一次工具调用先在 sampling 前完成 router finalize，并把最终 router 固定到 `StepContext`；模型 output 再被归一为 `ToolCall`，执行器等待 runtime ready、通过当前 `ToolCallRuntime` 的 parallel gate，最后进入 registry dispatch。ground truth 仍是 `spec_plan.rs` 的 `add_core_tool_sources` → `finalize_tool_router`。[E: codex-rs/core/src/tools/spec_plan.rs:237][E: codex-rs/core/src/tools/spec_plan.rs:271][E: codex-rs/core/src/session/step_context.rs:88][E: codex-rs/core/src/tools/router.rs:303][E: codex-rs/core/src/tools/parallel.rs:191][E: codex-rs/core/src/tools/registry.rs:806]

```mermaid
flowchart TD
    TURN["run_sampling_request"] --> BUILD["build_tool_router"]
    BUILD --> CORE["add_core_tool_sources"]
    CORE --> REVIEW{"require_managed_sandbox?"}
    REVIEW -->|deny| GUARD["skip core sources"]
    REVIEW -->|ok| EXTRA["MCP / extension / dynamic runtimes"]
    BUILD --> HOSTED["hosted specs Vec"]
    EXTRA --> FINAL["finalize_tool_router"]
    HOSTED --> FINAL
    GUARD --> EXTRA
    FINAL --> STEP["StepContext.tool_router"]
    STEP --> PROMPT["model_visible_specs"]
    MODEL["ResponseItem"] --> CALL["ToolRouter::build_tool_call"]
    CALL --> READY["runtime.wait_until_ready"]
    READY --> GATE["parallel RwLock"]
    GATE --> DISPATCH["ToolRegistry dispatch"]
```

## 端到端步骤

1. `build_tool_router` 先合并 session tool policy 与 host restriction 并创建带 policy 的 registry；`dynamic_tools_only` 时只装 client dynamic runtimes 并直接返回。普通路径依次 `add_core_tool_sources`、追加 MCP runtimes 并应用 MCP exposure policy、`append_extension_tool_executors`、dynamic runtimes；hosted specs 作为独立 `Vec<ToolSpec>` 收集，与 registry 分开传给 `finalize_tool_router`。[E: codex-rs/core/src/tools/spec_plan.rs:166][E: codex-rs/core/src/tools/spec_plan.rs:199][E: codex-rs/core/src/tools/spec_plan.rs:200][E: codex-rs/core/src/tools/spec_plan.rs:208][E: codex-rs/core/src/tools/spec_plan.rs:237][E: codex-rs/core/src/tools/spec_plan.rs:239][E: codex-rs/core/src/tools/spec_plan.rs:248][E: codex-rs/core/src/tools/spec_plan.rs:256][E: codex-rs/core/src/tools/spec_plan.rs:263][E: codex-rs/core/src/tools/spec_plan.rs:264][E: codex-rs/core/src/tools/spec_plan.rs:271]
2. `add_core_tool_sources` 在 `tool_policy.require_managed_sandbox` 且（turn permission profile 不是 `Managed`，**或**任一 selected environment 的 profile 不是 `Managed`）时提前返回（只读 session 元数据的 `EnvironmentInfoHandler` 在此之前已可能注册）。Guardian basic session 在 turn 层做 `check_pending_guardian_input`、跳过 plugin mention 并走 `admit_guardian_input`，不是 planner 里第二条独立工具面。[E: codex-rs/core/src/tools/spec_plan.rs:1467][E: codex-rs/core/src/tools/spec_plan.rs:1479][E: codex-rs/core/src/tools/spec_plan.rs:1490][E: codex-rs/core/src/session/turn.rs:326][E: codex-rs/core/src/session/turn.rs:408][E: codex-rs/core/src/session/turn.rs:489]
3. 普通 turn 的 `add_shell_tools` **不再注册 `shell_command`**。有 environment、`Feature::ShellTool` 打开且模型 `shell_type` 非 Disabled 时：`Feature::UnifiedExec` 开则 `registry.add(ExecCommandHandler::new)` + `WriteStdinHandler`；关则 `ExecCommandHandler::one_shot`，保留命令执行但不暴露 resumable process / `write_stdin`（policy 要求 `require_unified_exec` 时连 one-shot 也不注册）。`shell_command` 只作为 reserved name，阻止外部 runtime 占用。[E: codex-rs/core/src/tools/spec_plan.rs:1545][E: codex-rs/core/src/tools/spec_plan.rs:1548][E: codex-rs/core/src/tools/spec_plan.rs:1554][E: codex-rs/core/src/tools/spec_plan.rs:1571][E: codex-rs/core/src/tools/spec_plan.rs:1578][E: codex-rs/core/src/tools/registry.rs:72][E: codex-rs/features/src/lib.rs:1418]
4. `add_core_utility_tools` 把 `update_plan` 做成 opt-in：`if turn_context.config.update_plan_enabled { registry.add(PlanHandler) }`。阻塞版 `request_user_input` 要 `experimental_request_user_input_enabled`。questions-shaped `request_user_input_async`（`RequestUserInputAsyncHandler`）在 `experimental_request_user_input_enabled`、`!root_capabilities_restricted` 且模型 `experimental_supported_tools` 含 `"request_user_input_async"` **或旧名** `"send_user_message_async"` 时以 `model_only_message_exposure` 注册（通常 `DirectModelOnly`，可延迟时为 `DeferredModelOnly`）。message-shaped `send_message_to_user_async`（`SendMessageToUserAsyncHandler`）要 root 条件加 `Feature::SendMessageToUserAsync` 或同名 catalog 项，**或** 子 agent 且 `subagent_async_messages_enabled`。clock 要 `Feature::CurrentTimeReminder` 或模型含 `"clock"`。[E: codex-rs/core/src/tools/spec_plan.rs:1656][E: codex-rs/core/src/tools/spec_plan.rs:1668][E: codex-rs/core/src/tools/spec_plan.rs:1690][E: codex-rs/core/src/tools/spec_plan.rs:1691][E: codex-rs/core/src/tools/spec_plan.rs:1700][E: codex-rs/core/src/tools/spec_plan.rs:1705][E: codex-rs/core/src/tools/spec_plan.rs:1719][E: codex-rs/core/src/tools/spec_plan.rs:1737][E: codex-rs/core/src/tools/spec_plan.rs:1802][E: codex-rs/core/src/tools/spec_plan.rs:1807]
5. `finalize_tool_router` 先按 tool policy 过滤 hosted specs、应用 exposure override 与 strict third-party 限制；code mode 下移除占用 `exec` / `wait` 名字的其它 runtime；只有存在 deferred 且带 search info 的 runtime 时才加入 `tool_search`，然后注册 code-mode executors 并构造 model-visible specs。[E: codex-rs/core/src/tools/spec_plan.rs:554][E: codex-rs/core/src/tools/spec_plan.rs:566][E: codex-rs/core/src/tools/spec_plan.rs:567][E: codex-rs/core/src/tools/spec_plan.rs:571][E: codex-rs/core/src/tools/spec_plan.rs:595][E: codex-rs/core/src/tools/spec_plan.rs:670][E: codex-rs/core/src/tools/spec_plan.rs:682]
6. finalized router 作为该 sampling request 的精确工具计划存入请求级 `StepContext`；`ToolCallRuntime` 没有第二个 router 字段。[E: codex-rs/core/src/session/step_context.rs:46][E: codex-rs/core/src/session/step_context.rs:88][E: codex-rs/core/src/tools/parallel.rs:57]
7. prompt 的 `tools` 来自 `model_visible_specs`（`top_level_instructions` 为 `None` 时只保留其中的 `ToolSpec::WebSearch`）；registry 可同时保留 deferred、hidden 或 dispatch-only runtime。[E: codex-rs/core/src/tools/router.rs:172][E: codex-rs/core/src/session/turn.rs:2142][E: codex-rs/core/src/session/turn.rs:2148][E: codex-rs/core/src/session/turn.rs:2152]
8. `ToolRouter::build_tool_call`（现在是 router 的 `&self` 方法）把 Function、client ToolSearch、Custom 三类 item 分别归一成 `ToolPayload::Function`、`ToolSearch`、`Custom`；server-side tool-search 不走本地 dispatch。function call 的 namespace 解析失败时，可回退到另一个受信任注册项。[E: codex-rs/core/src/tools/router.rs:303][E: codex-rs/core/src/tools/router.rs:318][E: codex-rs/core/src/tools/router.rs:348][E: codex-rs/core/src/tools/router.rs:369][E: codex-rs/core/src/tools/router.rs:375][E: codex-rs/core/src/tools/router.rs:376]
9. function call 的 encrypted arguments 会随 `ToolCall` 保留；`collaboration` namespace 下的 `spawn_agent` / `send_message` / `followup_task` 在 encrypted args 为空数组时被识别为 `DirectPlaintextMessage`，日志里隐藏参数。[E: codex-rs/core/src/tools/router.rs:78][E: codex-rs/core/src/tools/router.rs:81][E: codex-rs/core/src/tools/router.rs:88][E: codex-rs/core/src/tools/router.rs:100]
10. output item 完成后，stream handler 记录 response item，构造 tool future，并标记需要 follow-up sampling；`AfterCompleteResponse` 模式下若用户已 steer，缓冲的调用以 aborted-before-dispatch 返回。[E: codex-rs/core/src/stream_events_utils.rs:361][E: codex-rs/core/src/stream_events_utils.rs:380][E: codex-rs/core/src/stream_events_utils.rs:387][E: codex-rs/core/src/stream_events_utils.rs:399][E: codex-rs/core/src/stream_events_utils.rs:414]
11. `ToolCallRuntime` 从 `step_context.tool_router` 取 runtime 与执行策略；它在拿 parallel lock 之前先等待 runtime readiness。[E: codex-rs/core/src/tools/parallel.rs:220][E: codex-rs/core/src/tools/parallel.rs:221][E: codex-rs/core/src/tools/parallel.rs:339][E: codex-rs/core/src/tools/parallel.rs:349]
12. parallel-safe runtime 取共享 read lock，其余 runtime 取独占 write lock；随后调用同一个 step router 的 dispatch。[E: codex-rs/core/src/tools/parallel.rs:349][E: codex-rs/core/src/tools/parallel.rs:355][E: codex-rs/core/src/tools/parallel.rs:400][E: codex-rs/core/src/tools/registry.rs:806]
13. registry dispatch 统一处理 unsupported tool、PreToolUse hook/input rewrite、handler 执行、PostToolUse hook/additional context 与 lifecycle completion。[E: codex-rs/core/src/tools/registry.rs:867][E: codex-rs/core/src/tools/registry.rs:955][E: codex-rs/core/src/tools/registry.rs:1095][E: codex-rs/core/src/tools/registry.rs:1135][E: codex-rs/core/src/tools/registry.rs:1142][E: codex-rs/core/src/tools/registry.rs:1327]

## 关键边界

- direct visibility 与 dispatchability 不是同一集合；registry exposure 决定模型能否直接看到工具。[E: codex-rs/core/src/tools/router.rs:172][E: codex-rs/core/src/tools/spec_plan.rs:408][E: codex-rs/core/src/tools/spec_plan.rs:922]
- readiness 发生在 parallel gate 前，因此等待外部 runtime 启动不会占用当前 `ToolCallRuntime` 的 read/write lock；两段等待都可取消。[E: codex-rs/core/src/tools/parallel.rs:339][E: codex-rs/core/src/tools/parallel.rs:349]
- Guardian basic session 不走独立 planner：turn 层单独处理；planner 只按 `tool_policy.require_managed_sandbox` 裁剪 core sources。[E: codex-rs/core/src/session/turn.rs:326][E: codex-rs/core/src/session/turn.rs:408][E: codex-rs/core/src/tools/spec_plan.rs:1479]
- UnifiedExec 默认开启（`default_enabled: true`），因此模型默认看到 `exec_command`/`write_stdin`。`shell_command` 不再是可注册 core handler；关闭 UnifiedExec 时也只走 `ExecCommandHandler::one_shot`。[E: codex-rs/features/src/lib.rs:1418][E: codex-rs/core/src/tools/spec_plan.rs:1571][E: codex-rs/core/src/tools/spec_plan.rs:1578]
- `update_plan` 不是默认始终开启；它走 `update_plan_enabled` opt-in。[E: codex-rs/core/src/tools/spec_plan.rs:1656]
- 旧 catalog 名 `send_user_message_async` 现在（仍需 `experimental_request_user_input_enabled` 且 root 能力未受限）把 `RequestUserInputAsyncHandler` 注册进 registry；message-shaped 工具的 live wire name 是 `send_message_to_user_async`。[E: codex-rs/core/src/tools/spec_plan.rs:1690][E: codex-rs/core/src/tools/spec_plan.rs:1691][E: codex-rs/core/src/tools/spec_plan.rs:1700][E: codex-rs/core/src/tools/spec_plan.rs:1719][E: codex-rs/core/src/tools/spec_plan.rs:1724]

## Sources

- `codex-rs/core/src/session/step_context.rs`
- `codex-rs/core/src/session/turn.rs`
- `codex-rs/core/src/stream_events_utils.rs`
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/tools/parallel.rs`
- `codex-rs/core/src/tools/registry.rs`
- `codex-rs/core/src/tools/handlers/extension_tools.rs`
- `codex-rs/features/src/lib.rs`

## 相关

- [一次 turn 端到端](turn-end-to-end.md)
- [trace: apply_patch](trace-apply-patch.md)
- [trace: subagent](trace-subagent.md)
- [工具系统机制](../subsystems/core/tool-system.md)
