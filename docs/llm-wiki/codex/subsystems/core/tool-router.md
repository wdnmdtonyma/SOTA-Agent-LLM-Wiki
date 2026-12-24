---
id: subsys.core.tool-router
title: Tool router 与并行执行
kind: subsystem
tier: T2
source: [codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/parallel.rs, codex-rs/core/src/tools/registry.rs, codex-rs/core/src/session/step_context.rs, codex-rs/tools/src/tool_spec.rs, codex-rs/tools/src/tool_payload.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/ext/guardian-reviewer/src/settings.rs]
symbols: [ToolRouter, ToolCall, ToolCallRuntime, ToolRegistry, RegisteredTool, build_tool_router, finalize_tool_router, build_model_visible_specs, register_code_mode_executors]
related: [spine.tool-call-anatomy, spine.extension-system, subsys.core.tool-system, subsys.core.turn-engine, subsys.core.unified-exec]
evidence: explicit
status: verified
updated: c38deaad74
---

> 当前 `build_tool_router` 先按 session/extension 的 `ToolPolicy` 建 `ToolRegistry`，装入 core、MCP、extension、dynamic runtimes，同时单独收集 hosted specs；`finalize_tool_router` 再做最终 exposure 覆盖、`tool_search` 与 code-mode 注册，最后由 `assemble_tool_router` 生成 model-visible surface。最终 router 挂在请求级 `StepContext` 上，执行期不会另存一份 router。[E: codex-rs/core/src/tools/spec_plan.rs:166][E: codex-rs/core/src/tools/spec_plan.rs:199][E: codex-rs/core/src/tools/spec_plan.rs:271][E: codex-rs/core/src/tools/spec_plan.rs:554][E: codex-rs/core/src/tools/spec_plan.rs:683][E: codex-rs/core/src/tools/spec_plan.rs:694][E: codex-rs/core/src/session/step_context.rs:46][E: codex-rs/core/src/session/step_context.rs:88][E: codex-rs/core/src/tools/parallel.rs:54]

## 能回答的问题

- 工具 runtime、hosted spec 与 model-visible spec 如何汇合？
- direct、deferred、direct-model-only、hidden exposure 在哪里兑现？
- model output 如何归一为 `ToolCall`？
- readiness、parallel gate 与 dispatch 的顺序是什么？
- `send_message_to_user_async` 与 `request_user_input_async` 如何进入 registry？旧名 `send_user_message_async` 指向谁？

## 装配与 finalize

`build_tool_router` 用收窄后的 policy（extension 的 host tool policy 可与 session policy 取交集）创建 `ToolRegistry`，先调用 `add_core_tool_sources`，然后依次注册 MCP、extension、dynamic runtimes；`hosted_model_tool_specs` 的返回值保留为独立 `Vec<ToolSpec>`，最后与 registry 一起传给 `finalize_tool_router`。`dynamic_tools_only` policy 是另一条短路径：只注册 dynamic tools，以 Direct 模式直接 assemble，且要求该选择在启动时就确定。[E: codex-rs/core/src/tools/spec_plan.rs:199][E: codex-rs/core/src/tools/spec_plan.rs:200][E: codex-rs/core/src/tools/spec_plan.rs:237][E: codex-rs/core/src/tools/spec_plan.rs:239][E: codex-rs/core/src/tools/spec_plan.rs:256][E: codex-rs/core/src/tools/spec_plan.rs:263][E: codex-rs/core/src/tools/spec_plan.rs:264][E: codex-rs/core/src/tools/spec_plan.rs:271]

`finalize_tool_router` 的顺序具有语义：先按 policy 过滤 hosted specs，应用 direct-model-only namespace override 与 strict third-party 限制；若要安装 code mode，先移除同名的 plain `exec`/`wait`；只有 registry 中确有带 `search_info()` 的 deferred runtime 才注册 `tool_search`，没有时把原本 deferred 的 request/resource 工具降回直接可见；随后注册 code-mode executors，再构造 model-visible specs。[E: codex-rs/core/src/tools/spec_plan.rs:566][E: codex-rs/core/src/tools/spec_plan.rs:567][E: codex-rs/core/src/tools/spec_plan.rs:568][E: codex-rs/core/src/tools/spec_plan.rs:573][E: codex-rs/core/src/tools/spec_plan.rs:595][E: codex-rs/core/src/tools/spec_plan.rs:621][E: codex-rs/core/src/tools/spec_plan.rs:669][E: codex-rs/core/src/tools/spec_plan.rs:682][E: codex-rs/core/src/tools/spec_plan.rs:683]

`build_model_visible_specs` 读取每个 `RegisteredTool` 的有效 exposure：direct 工具可见；被 code-mode-only 隐藏的 direct 工具不进入 prompt；hosted specs 在末尾追加，再按 namespace 合并。registry 因而可以包含模型不可见但仍可 dispatch 的 runtime。[E: codex-rs/core/src/tools/spec_plan.rs:893][E: codex-rs/core/src/tools/spec_plan.rs:1181][E: codex-rs/core/src/tools/spec_plan.rs:941][E: codex-rs/core/src/tools/spec_plan.rs:950]

code-mode 注册遍历已经 finalize 到此阶段的 registry，把可嵌套 runtime 规范化为 JS 名称。最后把 code-mode `wait`、`exec` 依次 prepend，保证两者成为直接模型工具，而被包裹工具只在 cell 内可调用。[E: codex-rs/core/src/tools/spec_plan.rs:1380][E: codex-rs/core/src/tools/spec_plan.rs:1384]

## Registry 与名字规则

`ToolRegistry` 用保序 `IndexMap<ToolName, RegisteredTool>` 保存 runtime、effective exposure 等注册信息。trusted/core 重名是错误；外部 plain tool 若占用保留 shell 名（`exec_command` / `shell_command`）或与现有 tool 重名则被跳过，避免 extension/MCP 覆盖 core 行为。[E: codex-rs/core/src/tools/registry.rs:72][E: codex-rs/core/src/tools/registry.rs:634][E: codex-rs/core/src/tools/registry.rs:646][E: codex-rs/core/src/tools/registry.rs:653]

`ToolExecutor` 默认 exposure 是 `Direct`，默认不支持 parallel；`CoreToolRuntime` 在此 contract 上增加 readiness、payload kind、cancellation、telemetry、hooks 与 streamed argument diff 能力。[E: codex-rs/tools/src/tool_executor.rs:126][E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/core/src/tools/registry.rs:78][E: codex-rs/core/src/tools/registry.rs:111]

## 输出归一与执行

`ToolRouter::build_tool_call` 把 function call 转为 canonical `ToolName` + `ToolPayload::Function`（若该名未注册而对应的 request/MCP-resource namespace 别名是 trusted 工具，则改用别名），把 client-side tool-search call 转为 plain `tool_search` + `ToolPayload::ToolSearch`，把 custom call 转为 `ToolPayload::Custom`；server-side tool-search 及无关 response item 不生成本地调用。[E: codex-rs/core/src/tools/router.rs:303][E: codex-rs/core/src/tools/router.rs:308][E: codex-rs/core/src/tools/router.rs:318][E: codex-rs/core/src/tools/router.rs:332][E: codex-rs/core/src/tools/router.rs:355][E: codex-rs/core/src/tools/router.rs:374][E: codex-rs/core/src/tools/router.rs:375]

function call 还可携带 `encrypted_function_args`；只有 `collaboration` namespace 下 `spawn_agent`、`send_message`、`followup_task` 且该列表为空时，`direct_source()` 才返回 `DirectPlaintextMessage`，其他情况是 `Direct`。[E: codex-rs/core/src/tools/router.rs:77][E: codex-rs/core/src/tools/router.rs:78][E: codex-rs/core/src/tools/router.rs:81][E: codex-rs/core/src/tools/router.rs:86][E: codex-rs/core/src/tools/router.rs:88]

`ToolCallRuntime` 保存 session、`StepContext`、diff tracker、一个 `RwLock<()>` 和可选的 direct-tool timing；它从 `step_context.tool_router` 查询 runtime 与 parallel 策略，先等待 runtime readiness，再让 parallel-safe 调用取 read lock、其余调用取 write lock，取锁后复查账户额度（`tool_start_denial`），最后经同一个 router dispatch。[E: codex-rs/core/src/tools/parallel.rs:54][E: codex-rs/core/src/tools/parallel.rs:57][E: codex-rs/core/src/tools/parallel.rs:59][E: codex-rs/core/src/tools/parallel.rs:60][E: codex-rs/core/src/tools/parallel.rs:219][E: codex-rs/core/src/tools/parallel.rs:220][E: codex-rs/core/src/tools/parallel.rs:339][E: codex-rs/core/src/tools/parallel.rs:349][E: codex-rs/core/src/tools/parallel.rs:355][E: codex-rs/core/src/tools/parallel.rs:366][E: codex-rs/core/src/tools/parallel.rs:400]

hidden runtime 在 registry 查询中强制报告不支持 parallel；dispatch 仍把 invocation 的 `cancellation_token` 传给底层 runtime。[E: codex-rs/core/src/tools/registry.rs:797][E: codex-rs/core/src/tools/registry.rs:799][E: codex-rs/core/src/tools/parallel.rs:403]

## Tool source gates

Guardian reviewer 通过 `reviewer_tool_policy()` 限制 `allowed_tools` 并要求 Managed sandbox + UnifiedExec；`add_core_tool_sources` 在 `require_managed_sandbox` 失败时 return，否则仍调用 shell / MCP resource / utility / collaboration families，由 policy 过滤。[E: codex-rs/ext/guardian-reviewer/src/settings.rs:43][E: codex-rs/core/src/tools/spec_plan.rs:1481][E: codex-rs/core/src/tools/spec_plan.rs:1494] `require_unified_exec` 且 UnifiedExec 关闭时 `add_shell_tools` 直接 return，不会注册 one-shot `exec_command`。[E: codex-rs/core/src/tools/spec_plan.rs:1554]

shell family 首先要求 `Feature::ShellTool` 和未 Disabled 的模型 shell type。**`shell_command` 不再注册**。UnifiedExec 注册 `exec_command`/`write_stdin`；关闭 UnifiedExec 时只注册 `ExecCommandHandler::one_shot`。`shell_command` 仍是 reserved name。[E: codex-rs/core/src/tools/spec_plan.rs:1545][E: codex-rs/core/src/tools/spec_plan.rs:1549][E: codex-rs/core/src/tools/spec_plan.rs:1571][E: codex-rs/core/src/tools/spec_plan.rs:1578][E: codex-rs/core/src/tools/registry.rs:72]

`update_plan` 仅在 `update_plan_enabled` 时加入。`request_user_input_async` 要求 `experimental_request_user_input_enabled`、非 `root_capabilities_restricted`，且模型 experimental tool 列表含 `"request_user_input_async"` 或旧名 `"send_user_message_async"`。`send_message_to_user_async` 对未受限的 root（`Feature::SendMessageToUserAsync` 或列表含该名）开放，也对开启 `subagent_async_messages_enabled` 的子 agent 开放。两者默认 `DirectModelOnly`；catalog 声明 `deferred_message_user_tools` 且开启 `DeferAsyncUserMessaging` 时可改为 deferred。[E: codex-rs/core/src/tools/spec_plan.rs:1656][E: codex-rs/core/src/tools/spec_plan.rs:1676][E: codex-rs/core/src/tools/spec_plan.rs:1687][E: codex-rs/core/src/tools/spec_plan.rs:1697][E: codex-rs/core/src/tools/spec_plan.rs:1700][E: codex-rs/core/src/tools/spec_plan.rs:1718][E: codex-rs/core/src/tools/spec_plan.rs:1719][E: codex-rs/core/src/tools/spec_plan.rs:1727][E: codex-rs/core/src/tools/spec_plan.rs:1731]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/tools/parallel.rs`
- `codex-rs/core/src/tools/registry.rs`
- `codex-rs/core/src/session/step_context.rs`
- `codex-rs/tools/src/tool_spec.rs`
- `codex-rs/tools/src/tool_payload.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/ext/guardian-reviewer/src/settings.rs`

## 相关

- [工具调用解剖](../../spine/tool-call-anatomy.md)
- [工具系统机制](tool-system.md)
- [Turn 引擎](turn-engine.md)
