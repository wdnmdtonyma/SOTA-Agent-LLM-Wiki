---
id: rpc.notifications-system
title: server notifications: system
kind: rpc
tier: T1
source: [codex-rs/app-server-protocol/src/protocol/common.rs, codex-rs/app-server-protocol/src/protocol/v2/notification.rs, codex-rs/app-server-protocol/src/protocol/v2/account.rs, codex-rs/app-server-protocol/src/protocol/v2/mcp.rs, codex-rs/app-server-protocol/src/protocol/v2/fs.rs, codex-rs/app-server-protocol/src/protocol/v2/process.rs, codex-rs/app-server-protocol/src/protocol/v2/model.rs, codex-rs/app-server-protocol/src/protocol/v2/config.rs, codex-rs/app-server-protocol/src/protocol/v2/environment.rs, codex-rs/app-server-protocol/src/protocol/v2/windows_sandbox.rs, codex-rs/app-server-protocol/src/protocol/v2/plugin.rs, codex-rs/app-server-protocol/src/protocol/v2/command_exec.rs, codex-rs/app-server-protocol/src/protocol/v2/apps.rs, codex-rs/app-server-protocol/src/protocol/v2/remote_control.rs, codex-rs/login/src/callback_params.rs, codex-rs/app-server/src/request_processors/account_processor.rs, codex-rs/app-server/src/model_catalog.rs, codex-rs/app-server/README.md]
symbols: [ErrorNotification, ServerRequestResolvedNotification, AccountUpdatedNotification, GatewayOAuthChangedNotification, ModelListChangedNotification, McpServerStatusUpdatedNotification, EnvironmentConnectionNotification, FsChangedNotification, ProcessOutputDeltaNotification, ModelSafetyBufferingUpdatedNotification, ConfigWarningNotification]
related: [surface.cli.external-agent-import, rpc.overview, rpc.fs-command-methods, rpc.config-account-methods, rpc.mcp-skills-plugin-methods, rpc.notifications-thread, rpc.server-requests]
evidence: explicit
status: verified
updated: f8cc658d46
---

> system server notifications 是 app-server 推给客户端的 error/warning、server-request resolution、account、MCP、app list、remote control、fs/process/model/config/Windows/fuzzy-search 等非 thread-item 事件 catalog。

## 能回答的问题

- system notification 当前有哪些 wire method？
- account login completion、server request resolution、fs changed、process output delta 分别用哪些 payload？
- 哪些 system notifications 被 experimental gate 保护？
- system notification 与 thread/turn/item notification 如何分工？

## 共性机制

本节点列出不属于 thread/turn/item/hook/raw-response streaming 面的 **35** 个 `ServerNotification`；它们与 thread catalog 的 56 条合计覆盖源码宏里的 **91** 个 server notification（90 个 `=> "wire"` + `AccountLoginCompleted`）。[E: codex-rs/app-server-protocol/src/protocol/common.rs:2170][E: codex-rs/app-server-protocol/src/protocol/common.rs:2246][E: codex-rs/app-server-protocol/src/protocol/common.rs:2249][E: codex-rs/app-server-protocol/src/protocol/common.rs:2302]

`AccountLoginCompleted` 在宏调用中通过 serde/TS/strum rename 固定为 `account/login/completed`，不是默认 camelCase wire name。[E: codex-rs/app-server-protocol/src/protocol/common.rs:2299][E: codex-rs/app-server-protocol/src/protocol/common.rs:2300][E: codex-rs/app-server-protocol/src/protocol/common.rs:2301][E: codex-rs/app-server-protocol/src/protocol/common.rs:2302]

该 notification 的 payload 含 nullable `onboardingEntrypoint`，当前唯一值是 `life_sciences`。browser OAuth callback 只接受原 state 或精确追加 `.onboarding_entrypoint=life_sciences` 的 state，并把解析结果传入完成通知；任意其他 suffix 不应被解释为 onboarding entrypoint。[E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:1048][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:1055][E: codex-rs/login/src/callback_params.rs:1][E: codex-rs/login/src/callback_params.rs:10][E: codex-rs/login/src/callback_params.rs:10][E: codex-rs/app-server/src/request_processors/account_processor.rs:769][E: codex-rs/app-server/src/request_processors/account_processor.rs:786]

## Notification catalog

| Variant | Wire method | Payload type | Gate | Evidence |
|---|---|---|---|---|
| `Error` | `error` | `v2::ErrorNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2172] |
| `SkillsChanged` | `skills/changed` | `v2::SkillsChangedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2182] |
| `ProjectChanged` | `project/changed` | `v2::ProjectChangedNotification` | experimental: project/changed | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2193] |
| `EnvironmentConnected` | `thread/environment/connected` | `v2::EnvironmentConnectionNotification` | experimental: thread/environment/connected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2197] |
| `EnvironmentDisconnected` | `thread/environment/disconnected` | `v2::EnvironmentConnectionNotification` | experimental: thread/environment/disconnected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2199] |
| `CommandExecOutputDelta` | `command/exec/outputDelta` | `v2::CommandExecOutputDeltaNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2225] |
| `ProcessOutputDelta` | `process/outputDelta` | `v2::ProcessOutputDeltaNotification` | experimental: process/outputDelta | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2228] |
| `ProcessExited` | `process/exited` | `v2::ProcessExitedNotification` | experimental: process/exited | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2233] |
| `ServerRequestResolved` | `serverRequest/resolved` | `v2::ServerRequestResolvedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2239] |
| `McpServerOauthLoginCompleted` | `mcpServer/oauthLogin/completed` | `v2::McpServerOauthLoginCompletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2241] |
| `McpServerStatusUpdated` | `mcpServer/startupStatus/updated` | `v2::McpServerStatusUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2242] |
| `McpServerEventStream` | `mcpServer/event/stream/notification` | `v2::McpServerEventStreamNotification` | experimental: mcpServer/event/stream/notification | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2244] |
| `AccountUpdated` | `account/updated` | `v2::AccountUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2245] |
| `GatewayOAuthChanged` | `account/gatewayOAuth/changed` | `v2::GatewayOAuthChangedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2246] |
| `AccountRateLimitsUpdated` | `account/rateLimits/updated` | `v2::AccountRateLimitsUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2247] |
| `AppListUpdated` | `app/list/updated` | `v2::AppListUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2248] |
| `ModelListChanged` | `model/list/changed` | `v2::ModelListChangedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2249] |
| `RemoteControlStatusChanged` | `remoteControl/status/changed` | `v2::RemoteControlStatusChangedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2250] |
| `ExternalAgentConfigImportProgress` | `externalAgentConfig/import/progress` | `v2::ExternalAgentConfigImportProgressNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2251] |
| `ExternalAgentConfigImportCompleted` | `externalAgentConfig/import/completed` | `v2::ExternalAgentConfigImportCompletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2252] |
| `FsChanged` | `fs/changed` | `v2::FsChangedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2253] |
| `ModelRerouted` | `model/rerouted` | `v2::ModelReroutedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2259] |
| `ModelVerification` | `model/verification` | `v2::ModelVerificationNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2260] |
| `AuthRecoveryStarted` | `modelProvider/authRecoveryStarted` | `v2::AuthRecoveryNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2261] |
| `AuthRecoveryCompleted` | `modelProvider/authRecoveryCompleted` | `v2::AuthRecoveryNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2262] |
| `ModelSafetyBufferingUpdated` | `model/safetyBuffering/updated` | `v2::ModelSafetyBufferingUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2265] |
| `Warning` | `warning` | `v2::WarningNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2266] |
| `GuardianWarning` | `guardianWarning` | `v2::GuardianWarningNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2267] |
| `DeprecationNotice` | `deprecationNotice` | `v2::DeprecationNoticeNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2268] |
| `ConfigWarning` | `configWarning` | `v2::ConfigWarningNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2269] |
| `FuzzyFileSearchSessionUpdated` | `fuzzyFileSearch/sessionUpdated` | `FuzzyFileSearchSessionUpdatedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2270] |
| `FuzzyFileSearchSessionCompleted` | `fuzzyFileSearch/sessionCompleted` | `FuzzyFileSearchSessionCompletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2271] |
| `WindowsWorldWritableWarning` | `windows/worldWritableWarning` | `v2::WindowsWorldWritableWarningNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2296] |
| `WindowsSandboxSetupCompleted` | `windowsSandbox/setupCompleted` | `v2::WindowsSandboxSetupCompletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2297] |
| `AccountLoginCompleted` | `account/login/completed` | `v2::AccountLoginCompletedNotification` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:2302] |

两个 environment connection notifications 共用只含 `thread_id` 与 `environment_id` 的 payload；虽然 wire name 以 `thread/` 开头，它们描述 execution-environment connectivity，因此归 system catalog。[E: codex-rs/app-server-protocol/src/protocol/v2/environment.rs:76][E: codex-rs/app-server-protocol/src/protocol/v2/environment.rs:77][E: codex-rs/app-server-protocol/src/protocol/v2/environment.rs:78]

`account/gatewayOAuth/changed` payload 含 optional `auth_url`（仅发给发起 login 的连接）、`provider_id`、`status` 与 optional `error`。[E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:746][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:750][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:751]

`model/list/changed`（`ModelListChangedNotification { model_provider: String }`，wire 字段 camelCase `modelProvider`）在默认 provider 首次成功响应 `model/list` 后向该 server 上已初始化且未 opt-out 的客户端广播：当默认 provider 变更，或 provider/cache 刷新改变了完整模型列表（含 reasoning levels 与 speeds）时发出；仅 ETag 续期或刷新结果相同不触发通知。客户端收到后应对默认列表以及该 provider 的任意列表以相同 filter、不带 `cursor` 从第一页重拉 `model/list`。[E: codex-rs/app-server-protocol/src/protocol/v2/model.rs:231][E: codex-rs/app-server-protocol/src/protocol/v2/model.rs:235][E: codex-rs/app-server-protocol/src/protocol/v2/model.rs:236][E: codex-rs/app-server/src/model_catalog.rs:327][E: codex-rs/app-server/README.md:318]

## Sources

- `codex-rs/app-server-protocol/src/protocol/common.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/notification.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/account.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/mcp.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/fs.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/process.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/model.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/config.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/environment.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/windows_sandbox.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/plugin.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/command_exec.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/apps.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/remote_control.rs`
- `codex-rs/login/src/callback_params.rs`
- `codex-rs/app-server/src/request_processors/account_processor.rs`
- `codex-rs/app-server/src/model_catalog.rs`
- `codex-rs/app-server/README.md`

## 相关

- `rpc.overview` -> [App-Server 协议总览](overview.md)
- `rpc.notifications-thread` -> [server notifications: thread/turn/item](notifications-thread.md)
- `rpc.server-requests` -> [server->client requests](server-requests.md)
- [从外部 agent 导入](../cli/external-agent-import.md)
