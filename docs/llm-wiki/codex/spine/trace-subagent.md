---
id: spine.trace-subagent
title: trace: subagent
kind: flow
tier: T0
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/handlers/multi_agents/spawn.rs, codex-rs/core/src/tools/handlers/multi_agents_v2.rs, codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs, codex-rs/core/src/tools/handlers/multi_agents_v2/send_message.rs, codex-rs/core/src/tools/handlers/multi_agents_v2/followup_task.rs, codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs, codex-rs/core/src/tools/handlers/multi_agents_common.rs, codex-rs/core/src/agent/role.rs, codex-rs/agent-roles/src/loader.rs, codex-rs/core/src/agent/control.rs, codex-rs/core/src/agent/control/spawn.rs, codex-rs/core/src/agent/registry.rs, codex-rs/core/src/session/input_queue.rs, codex-rs/core/src/session/multi_agents.rs, codex-rs/core/src/compact_remote_v2.rs, codex-rs/core/src/context/inter_agent_message.rs, codex-rs/protocol/src/protocol.rs, codex-rs/core/src/session/submission.rs, codex-rs/core/src/thread_spawn.rs, codex-rs/core/src/thread_manager.rs, codex-rs/core/src/agent/history.rs, codex-rs/core/src/agent/child_config.rs, codex-rs/core/src/compact_pending_input.rs, codex-rs/core/src/config/mod.rs]
symbols: [InterAgentCommunication, AgentControl, AgentRegistry, InputQueue, parent_turn_id]
related: [spine.tool-call-anatomy, spine.sq-eq-architecture, tool.spawn-agent-v2, tool.send-message, tool.followup-task, tool.wait-agent-v2, subsys.core.collaboration-modes]
evidence: explicit
status: verified
updated: f8cc658d46
---

> MultiAgent V2 的关键变化不只在 tool schema：spawn 继承 environment selections 与 parent/root turn provenance，并可经 `agent-roles` crate 收紧 child config；direct collaboration tool arguments 以 plaintext assistant-role envelope 进入目标上下文。V2 spawn 的准备与启动逻辑集中在 `core/src/thread_spawn.rs`，fork 历史清理在 `agent/history.rs`。V2 usage hint / mode hint 以 config 覆盖优先，其次 model catalog 的 `model_messages.multi_agent`，最后 bundled 文本。[E: codex-rs/core/src/thread_spawn.rs:102][E: codex-rs/core/src/thread_spawn.rs:157][E: codex-rs/core/src/agent/history.rs:480][E: codex-rs/core/src/session/multi_agents.rs:101][E: codex-rs/core/src/session/multi_agents.rs:159]

```mermaid
flowchart TD
    SPAWN["spawn_agent"] --> ROLE["agent-roles + apply_role_to_config"]
    ROLE --> CONFIG["child config + developer policy"]
    CONFIG --> FORK["none / full history"]
    FORK --> CHILD["new Codex thread"]
    MESSAGE["send_message / followup_task"] --> SOURCE["plaintext or encrypted communication"]
    SOURCE --> SUBMIT["Submission parent_turn_id / root_turn_id"]
    SUBMIT --> QUEUE["target InputQueue"]
    QUEUE --> TURN["optional trigger turn"]
    TURN --> META["child turn parent/root provenance"]
```

## Spawn

1. V2 handler 解析 `fork_turns`：默认 `all`，也可用 `none`；正整数字符串仅为兼容旧调用，一律当作 full history（不再按轮数截断）。`fork_context` 被显式拒绝。非 full-history fork **或** V2 带显式 `agent_type` 才会调用 `apply_spawn_agent_role`；full-history 且 role 后仍无 developer instructions 时回填 parent。V1 的 `reject_full_fork_agent_type_override` 只挡 V1 + full-history。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:232][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:233][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:246][E: codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs:251][E: codex-rs/core/src/agent/child_config.rs:67][E: codex-rs/core/src/agent/child_config.rs:68][E: codex-rs/core/src/agent/child_config.rs:95][E: codex-rs/core/src/agent/child_config.rs:100][E: codex-rs/core/src/agent/child_config.rs:105][E: codex-rs/core/src/agent/child_config.rs:209]
2. shared config 以 live turn 的 model/provider/reasoning/developer instructions 为基线。V2 配置了 `subagent_developer_instructions` 时它替换继承的 developer instructions。角色文件由 `codex-rs/agent-roles` 按 config layer 低→高合并；`apply_role_to_config` 可以覆盖 developer instructions、model、reasoning effort/summary、verbosity、personality 与 service tier；feature 只能关闭（限定的几项），skills 只能收紧。[E: codex-rs/core/src/agent/child_config.rs:202][E: codex-rs/core/src/agent/role.rs:48][E: codex-rs/core/src/agent/role.rs:78][E: codex-rs/core/src/agent/role.rs:90][E: codex-rs/core/src/agent/role.rs:104][E: codex-rs/agent-roles/src/loader.rs:29]
3. V1/V2 spawn 都把当前 `StepContext` 的 environment selections、parent thread id、parent turn id、root turn id 以及 `cyber_access_program` 放进 `SpawnAgentOptions`。V2 在 `expose_spawn_agent_environment_ids` 打开时还接受 `environment_ids`，为 child 选环境子集（默认关闭）。`ThreadManagerState::spawn_thread` 经 `TurnEnvironmentSnapshot::prepare_native_worker(is_resumed_thread)` 保留 offline 远端环境绑定；`LocalAgentControl::ensure_v2_agent_loaded` 在 V2 worker **resume/reload**（`evicted_environments` 含 `inherited_offline` 目标）时按 owner 当前绑定计算 `resume_config`（owner 校验失败时退回空 bindings，导致 `resume_config` 返回 `EnvironmentConfigState::Failed`），而初次 spawn 仍委托 `spawn_thread` → `prepare_native_worker(false)`。[E: codex-rs/core/src/thread_spawn.rs:240][E: codex-rs/core/src/thread_spawn.rs:241][E: codex-rs/core/src/thread_spawn.rs:242][E: codex-rs/core/src/thread_spawn.rs:245][E: codex-rs/core/src/thread_spawn.rs:248][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:147][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:148][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:151][E: codex-rs/core/src/tools/handlers/multi_agents/spawn.rs:154][E: codex-rs/core/src/thread_spawn.rs:111][E: codex-rs/core/src/thread_spawn.rs:113][E: codex-rs/core/src/config/mod.rs:1591][E: codex-rs/core/src/thread_manager.rs:3003][E: codex-rs/core/src/agent/control/spawn.rs:601][E: codex-rs/core/src/agent/control/spawn.rs:615]
4. full-history V2 spawn 按 child 实际模型解析 catalog，经 `session_usage_hints` 写入 `SpawnAgentOptions.multi_agent_v2_usage_hints`。config 覆盖优先；空 catalog/config 角色会抑制 bundled fallback。[E: codex-rs/core/src/thread_spawn.rs:204][E: codex-rs/core/src/thread_spawn.rs:221][E: codex-rs/core/src/thread_spawn.rs:247][E: codex-rs/core/src/session/multi_agents.rs:87][E: codex-rs/core/src/session/multi_agents.rs:101]
5. full fork 的 inherited history 清理取决于 `preserve_fork_prefix`（V2、该配置开启（默认开启）、且没有缺 `replacement_history` 的 legacy compaction 时成立）。成立时，response item（含 compaction replacement history）短路保留，只丢掉 child retention 显式为 false 的项：inherited `AgentMessage` **不会**被剔除，inherited developer fragment 也不做过滤或替换；另从 world state 移除 `multi_agent_usage_hint`，并追加一条“你是新 spawn 的子 agent”提示。不成立时才剔除全部 `AgentMessage`、过滤 parent usage-hint developer fragment、把 parent developer instructions 替换为 child override。child override 没有被替换进历史时（含前缀保留路径），在 context baseline 可保留且 parent 有 reference context 的条件下补入一次；V2 在 baseline 可保留时还追加 child 的 usage hint。[E: codex-rs/core/src/agent/history.rs:96][E: codex-rs/core/src/agent/history.rs:121][E: codex-rs/core/src/agent/history.rs:464][E: codex-rs/core/src/agent/history.rs:480][E: codex-rs/core/src/agent/history.rs:555][E: codex-rs/core/src/agent/history.rs:565][E: codex-rs/core/src/config/mod.rs:1587]

## Message source 与 envelope

router 只把 namespace 为 `collaboration` 且 `encrypted_function_args` 为显式空列表的 direct V2 `spawn_agent`、`send_message`、`followup_task` 标记为 `DirectPlaintextMessage`。handler 对 `DirectPlaintextMessage` 和 code-mode 来源按 plaintext 处理，其他来源保留 encrypted form。[E: codex-rs/core/src/tools/router.rs:78][E: codex-rs/core/src/tools/router.rs:81][E: codex-rs/core/src/tools/router.rs:88][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:59][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:60][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:62][E: codex-rs/core/src/tools/handlers/multi_agents_v2.rs:64]

plaintext envelope 的 Message Type 为 `NEW_TASK` 或 `MESSAGE`，正文包含 Task name、Sender 与 Payload。它作为 **assistant-role** contextual fragment 注入，不伪装成用户消息。[E: codex-rs/core/src/context/inter_agent_message.rs:17][E: codex-rs/core/src/context/inter_agent_message.rs:18][E: codex-rs/core/src/context/inter_agent_message.rs:52][E: codex-rs/core/src/context/inter_agent_message.rs:66]

`send_message` 只入队（`QueueOnly`），`followup_task` 用 `TriggerTurn`；shared message handler 通过 `AgentControl` 提交相同的 `Op::InterAgentCommunication`。`parent_turn_id` 仅非 `QueueOnly` 路径带上；`root_turn_id` 始终从 turn metadata 传。[E: codex-rs/core/src/tools/handlers/multi_agents_v2/send_message.rs:43][E: codex-rs/core/src/tools/handlers/multi_agents_v2/followup_task.rs:40][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:78][E: codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs:80][E: codex-rs/core/src/agent/control.rs:817]

## Parent / root turn provenance

core `Submission` 显式携带 optional `parent_turn_id` 与 `root_turn_id`。mailbox drain **先取最后一个 trigger mail 的 `start_options`**；`parent_turn_id` 再对所有 trigger mail 做 reduce（只保留全程一致的非空 id）；`root_turn_id` 取**第一个** trigger mail，且仅当该 mail 的 `parent_turn_id` 非空时才带上其 `root_turn_id`。[E: codex-rs/core/src/session/submission.rs:78][E: codex-rs/core/src/session/input_queue.rs:410][E: codex-rs/core/src/session/input_queue.rs:415][E: codex-rs/core/src/session/input_queue.rs:421]

queue-only message 不会单独创建 child turn；trigger 路径才走 `ensure_execution_capacity_for_turn_start`。[E: codex-rs/core/src/agent/control.rs:197][E: codex-rs/core/src/agent/control.rs:200]

## Registry 与 compaction

`AgentRegistry` 同时维护 live tree（`agent_tree`）与 canonical `thread_paths`；lookup/sync/migrate/replace 都维护二者一致。[E: codex-rs/core/src/agent/registry.rs:36][E: codex-rs/core/src/agent/registry.rs:37]

remote compaction V2 对 retained messages 使用 64k token 总预算，单条 AgentMessage 上限 10k，并排除 descendant `MESSAGE` / `CHANNEL_POST` 进度邮件与 `FINAL_ANSWER`（guardian 的引用回复除外）。child fork 默认（`preserve_fork_prefix`）不再剔除 inherited `AgentMessage`，只有关闭该路径时才剔除。[E: codex-rs/core/src/compact_remote_v2.rs:100][E: codex-rs/core/src/compact_remote_v2.rs:690][E: codex-rs/core/src/compact_remote_v2.rs:691][E: codex-rs/core/src/compact_remote_v2.rs:696][E: codex-rs/core/src/compact_remote_v2.rs:702][E: codex-rs/core/src/compact_pending_input.rs:10][E: codex-rs/core/src/agent/history.rs:96][E: codex-rs/core/src/agent/history.rs:480]

## Sources

- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/tools/handlers/multi_agents/spawn.rs`
- `codex-rs/core/src/tools/handlers/multi_agents_v2.rs`
- `codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs`
- `codex-rs/core/src/tools/handlers/multi_agents_v2/send_message.rs`
- `codex-rs/core/src/tools/handlers/multi_agents_v2/followup_task.rs`
- `codex-rs/core/src/tools/handlers/multi_agents_v2/message_tool.rs`
- `codex-rs/core/src/tools/handlers/multi_agents_common.rs`
- `codex-rs/core/src/agent/role.rs`
- `codex-rs/agent-roles/src/loader.rs`
- `codex-rs/core/src/agent/control.rs`
- `codex-rs/core/src/agent/control/spawn.rs`
- `codex-rs/core/src/agent/registry.rs`
- `codex-rs/core/src/session/input_queue.rs`
- `codex-rs/core/src/session/multi_agents.rs`
- `codex-rs/core/src/compact_remote_v2.rs`
- `codex-rs/core/src/context/inter_agent_message.rs`
- `codex-rs/protocol/src/protocol.rs`
- `codex-rs/core/src/session/submission.rs`
- `codex-rs/core/src/thread_spawn.rs`
- `codex-rs/core/src/thread_manager.rs`
- `codex-rs/core/src/agent/history.rs`
- `codex-rs/core/src/agent/child_config.rs`
- `codex-rs/core/src/compact_pending_input.rs`
- `codex-rs/core/src/config/mod.rs`

## 相关

- [spawn_agent V2](../surface/tools/spawn-agent-v2.md)
- [send_message](../surface/tools/send-message.md)
- [followup_task](../surface/tools/followup-task.md)
- [wait_agent V2](../surface/tools/wait-agent-v2.md)
- [Collaboration modes](../subsystems/core/collaboration-modes.md)
