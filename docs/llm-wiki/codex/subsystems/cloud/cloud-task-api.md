---
id: subsys.cloud.cloud-task-api
title: Cloud task API
kind: subsystem
tier: T2
source: [codex-rs/cloud-client/src/lib.rs, codex-rs/cloud-client/src/discovery.rs, codex-rs/cloud-client/src/environments.rs, codex-rs/cloud-client/src/fork.rs, codex-rs/cloud-client/src/prewarm.rs, codex-rs/cloud-client/src/history.rs, codex-rs/cloud-client/src/turns.rs, codex-rs/cloud-client/src/activation.rs, codex-rs/cloud-client/src/types.rs, codex-rs/cloud-client/README.md, codex-rs/app-server-client/src/lib.rs, codex-rs/app-server-client/src/cloud.rs, codex-rs/cli/src/main.rs]
symbols: [codex_cloud_client::Client, ThreadActivation, ThreadListQuery, HistoryPage, SubmissionMode, MutationError]
related: [subsys.cloud.cloud-tasks, subsys.platform.git-utils]
evidence: explicit
status: verified
updated: f8cc658d46
---

> 旧的 Cloud tasks API（`cloud-tasks` / `cloud-tasks-client` / `cloud-tasks-mock-client` crate、`CloudBackend` trait、`codex cloud` 子命令）已从源码树删除。现在对应的后端接口是 `codex-cloud-client`（`codex-rs/cloud-client`）：一个对 Codex Cloud ThreadService 走原生 gRPC（HTTP/2）的客户端，以 thread/turn 为单位，而不是 task/attempt。[E: codex-rs/cloud-client/src/lib.rs:120][E: codex-rs/cli/src/main.rs:341]

## 能回答的问题

- `CloudBackend` / `codex cloud` 还在吗？替代物是什么？
- cloud client 暴露哪些 thread 操作？
- 哪些请求会重试，mutation 失败后怎么判断结果？
- 凭据和 endpoint 有什么约束？
- 谁在消费这个 client？

## 职责边界

`codex-cloud-client` 只负责传输和协议：凭据与账号选择归调用方，丢弃 live stream 只是 detach，不会中断 thread 或替调用方回答审批。[I] CLI 侧用 `--cloud` 选项把交互式 session、agents、resume、fork、exec 接到 Cloud 后端。[E: codex-rs/cli/src/main.rs:1136][E: codex-rs/cli/src/main.rs:1147] TUI/exec 经 `app-server-client` 的 `CloudClient` 间接使用它。[E: codex-rs/app-server-client/src/lib.rs:26][E: codex-rs/app-server-client/src/lib.rs:293][E: codex-rs/app-server-client/src/cloud.rs:268]

## 操作面

| 能力 | 入口 |
|---|---|
| 构造与连接 | `Client::new` [E: codex-rs/cloud-client/src/lib.rs:147] |
| 线程发现/列表/移动 section | `discover_thread` / `list_threads` / `move_thread_to_section` [E: codex-rs/cloud-client/src/discovery.rs:79][E: codex-rs/cloud-client/src/discovery.rs:102][E: codex-rs/cloud-client/src/discovery.rs:191] |
| 预热默认环境 thread | `prewarm_default_thread` [E: codex-rs/cloud-client/src/prewarm.rs:40] |
| 激活并取得权威设置 | `activate` 返回 `ThreadActivation` [E: codex-rs/cloud-client/src/activation.rs:257] |
| resume / 实时事件流 | `resume` / `attach` [E: codex-rs/cloud-client/src/lib.rs:261][E: codex-rs/cloud-client/src/lib.rs:407] |
| 历史分页 | `list_turns` / `list_items` [E: codex-rs/cloud-client/src/history.rs:115][E: codex-rs/cloud-client/src/history.rs:142] |
| 发送消息 / 中断 turn | `add_user_message` / `interrupt_turn` [E: codex-rs/cloud-client/src/turns.rs:133][E: codex-rs/cloud-client/src/turns.rs:295] |
| fork | `fork_thread` [E: codex-rs/cloud-client/src/fork.rs:42] |
| 环境 | `list_saved_environments` / `read_environment_file` [E: codex-rs/cloud-client/src/environments.rs:43][E: codex-rs/cloud-client/src/environments.rs:86] |

`SubmissionMode` 由调用方显式选择 `Steer`、`Queue` 或 `StartIfIdle`。[E: codex-rs/cloud-client/src/turns.rs:16][E: codex-rs/cloud-client/src/turns.rs:17][E: codex-rs/cloud-client/src/turns.rs:18][E: codex-rs/cloud-client/src/turns.rs:19]

## 约束与错误语义

- endpoint 必须是 HTTPS 的 origin（无 path/query/userinfo），明文 HTTP 只允许 loopback。[E: codex-rs/cloud-client/src/lib.rs:153][E: codex-rs/cloud-client/src/lib.rs:156][E: codex-rs/cloud-client/src/lib.rs:159][E: codex-rs/cloud-client/src/lib.rs:164]
- 本地请求 deadline 150 秒，gRPC 消息上限 64 MiB。[E: codex-rs/cloud-client/src/lib.rs:112][E: codex-rs/cloud-client/src/lib.rs:113][E: codex-rs/cloud-client/src/lib.rs:187][E: codex-rs/cloud-client/src/lib.rs:188]
- 只有读取和初次 Attach setup 会对损坏的 gRPC status 重试一次；Resume 与 mutation 从不重试，因为可能已被服务端接纳。[E: codex-rs/cloud-client/README.md:17][E: codex-rs/cloud-client/README.md:19]
- `MutationError::InvalidRequest` 表示本地校验拒绝、什么都没发出；`OutcomeUnknown` 表示结果不确定，需要先和服务端状态对账再决定是否重试。[E: codex-rs/cloud-client/src/turns.rs:108][E: codex-rs/cloud-client/src/turns.rs:109][E: codex-rs/cloud-client/src/turns.rs:113]

## Sources

- `codex-rs/cloud-client/src/lib.rs`
- `codex-rs/cloud-client/src/discovery.rs`
- `codex-rs/cloud-client/src/environments.rs`
- `codex-rs/cloud-client/src/fork.rs`
- `codex-rs/cloud-client/src/prewarm.rs`
- `codex-rs/cloud-client/src/history.rs`
- `codex-rs/cloud-client/src/turns.rs`
- `codex-rs/cloud-client/src/activation.rs`
- `codex-rs/cloud-client/src/types.rs`
- `codex-rs/cloud-client/README.md`
- `codex-rs/app-server-client/src/lib.rs`
- `codex-rs/app-server-client/src/cloud.rs`
- `codex-rs/cli/src/main.rs`

## 相关

- `subsys.cloud.cloud-tasks`: 旧 cloud tasks CLI/TUI 节点（对应 crate 已删除）。
- `subsys.platform.git-utils`: 旧 apply 路径使用过的本地 patch engine。
