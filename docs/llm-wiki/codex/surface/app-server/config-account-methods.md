---
id: rpc.config-account-methods
title: config/account/model/system 方法
kind: rpc
tier: T1
source: [codex-rs/app-server-protocol/src/protocol/v2/bedrock.rs, codex-rs/app-server-protocol/src/protocol/v2/gcp.rs, codex-rs/app-server-protocol/src/protocol/v2/model_provider.rs, codex-rs/app-server-protocol/src/protocol/common.rs, codex-rs/app-server-protocol/src/protocol/v2/config.rs, codex-rs/app-server-protocol/src/protocol/v2/account.rs, codex-rs/app-server-protocol/src/protocol/v2/model.rs, codex-rs/app-server-protocol/src/protocol/v2/permissions.rs, codex-rs/app-server-protocol/src/protocol/v2/remote_control.rs, codex-rs/app-server-protocol/src/protocol/v2/windows_sandbox.rs, codex-rs/app-server-protocol/src/protocol/v2/feedback.rs, codex-rs/app-server-protocol/src/protocol/v2/plugin.rs, codex-rs/app-server-protocol/src/protocol/v2/experimental_feature.rs, codex-rs/app-server-protocol/src/protocol/v2/collaboration_mode.rs, codex-rs/app-server-protocol/src/protocol/v2/thread.rs, codex-rs/app-server-protocol/src/protocol/v2/environment.rs, codex-rs/app-server-protocol/src/protocol/v2/user_verification.rs, codex-rs/app-server/src/external_agent_migration/protocol.rs, codex-rs/app-server/src/external_agent_migration/processor.rs, codex-rs/app-server/src/model_catalog.rs, codex-rs/app-server/src/request_processors/catalog_processor.rs]
symbols: [ConfigReadParams, ConfigWriteResponse, ConfigRequirements, LoginAccountParams, LoginAccountResponse, GetAccountResponse, GetWorkspaceMessagesResponse, GetAccountTokenUsageParams, GetAccountTokenUsageResponse, ModelListParams, PermissionProfileListParams, ExternalAgentConfigDetectResponse, ExternalAgentConfigImportHistoryRecordParams, ExternalAgentConfigImportHistoryRecordSuccessParams, RemoteControlEnableResponse, FeedbackUploadParams, EnvironmentInfoParams, EnvironmentStatusParams, EnvironmentStatusResponse, UserVerificationCancelParams, GatewayOAuthReadResponse, GatewayOAuthLoginResponse, GatewayOAuthCancelResponse]
related: [surface.cli.external-agent-import, rpc.overview, rpc.notifications-system, rpc.thread-methods]
evidence: explicit
status: verified
updated: f8cc658d46
---

> config/account/model/system 方法是 app-server 面向设置页、登录页、model picker、feature gate、remote control、Windows sandbox 和外部 agent 配置迁移 UI 的 client request catalog。

## 能回答的问题

- config/account/model/permission/remoteControl/system 方法当前有哪些 wire method？
- 哪些方法是 experimental 或按 params 字段检查 experimental gate？
- `account/usage/read` 现在能读 account-wide 还是 thread usage？
- `server/diagnostics` 是否属于本 catalog？
- `userVerification/cancel` 取消的是哪一类 verification？

## 字段模型

config read/write/requirements/external-agent migration 类型都在 `v2/config.rs`；account login/read/rate-limit/usage/workspace-message 类型在 `v2/account.rs`；model、permission、remote control、Windows sandbox、feedback、environment、user-verification 分别在对应 v2 模块定义。[E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:368][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:392][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:419][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1044][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:78][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:159][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:498][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:509][E: codex-rs/app-server-protocol/src/protocol/v2/model.rs:77][E: codex-rs/app-server-protocol/src/protocol/v2/permissions.rs:405][E: codex-rs/app-server-protocol/src/protocol/v2/remote_control.rs:40][E: codex-rs/app-server-protocol/src/protocol/v2/windows_sandbox.rs:45][E: codex-rs/app-server-protocol/src/protocol/v2/feedback.rs:30][E: codex-rs/app-server-protocol/src/protocol/v2/environment.rs:38][E: codex-rs/app-server-protocol/src/protocol/v2/environment.rs:84][E: codex-rs/app-server-protocol/src/protocol/v2/user_verification.rs:172]

`LoginAccountParams` 是 tagged enum，`LoginAccountResponse` 同样是 tagged enum；`AccountLoginCompleted` 是 server notification，而不是 `account/login/start` 的同步 response。[E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:78][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:159][E: codex-rs/app-server-protocol/src/protocol/common.rs:2299][E: codex-rs/app-server-protocol/src/protocol/common.rs:2302]

`server/diagnostics` 不属于本 catalog：它是 process-local diagnostics，收在 overview。`thread/approveGuardianDeniedAction` 也不属于本 catalog，收在 thread catalog。[E: codex-rs/app-server-protocol/src/protocol/common.rs:563][E: codex-rs/app-server-protocol/src/protocol/common.rs:826]

`account/usage/read` 不再是无 params 的 `Option<()>`。宏用 `NullableGetAccountTokenUsageParams` 保留“省略 params / explicit undefined”兼容，params 可带 optional `threadId`：省略时读 account-wide token activity，提供时读该 thread 的 estimated usage；response 含 `summary`、optional `dailyUsageBuckets` 与 optional `threadUsage`。[E: codex-rs/app-server-protocol/src/protocol/common.rs:1557][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:504][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:498][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:501][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:509]

`externalAgentConfig/import/recordHistory` 继续与真正执行 import 的 `externalAgentConfig/import` 分离。record-history payload 使用专门的 `ExternalAgentConfigImportHistoryRecordTypeResultParams`/success params，success 可携带原 session `title`。[E: codex-rs/app-server-protocol/src/protocol/common.rs:1675][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1138][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1146][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1152]

`ExternalAgentConfigDetectResponse` 的协议 shape 含 detected `connectors`，source 可为 remote MCP config 或 session tool use。当前 processor 会从 detected sessions 计算 connector candidates，再交给 `detect_response()` 映射进 response，不再固定返回空列表。[E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1044][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:1047][E: codex-rs/app-server/src/external_agent_migration/processor.rs:162][E: codex-rs/app-server/src/external_agent_migration/processor.rs:173][E: codex-rs/app-server/src/external_agent_migration/protocol.rs:34][E: codex-rs/app-server/src/external_agent_migration/protocol.rs:40]

config write error 有 `ConfigRequirementReadonly`，用于值被 managed requirement 锁定而非整个 config layer 只读的情况。`ConfigRequirements` 覆盖 browser-use、PathUri-backed sqlite/log/model-catalog paths、startup update check、login shell、feedback 与 Windows private-desktop constraints，以及 approval reviewer、permission profiles、managed hooks、network 和 models requirements。[E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:381][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:419][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:437][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:440][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:442][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:442][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:464][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:464][E: codex-rs/app-server-protocol/src/protocol/v2/config.rs:471]

`userVerification/cancel` 取消本连接上的 native verification RPC（不是 elicitation）；unknown 或已完成的 request 是 no-op，不回滚已完成效果。[E: codex-rs/app-server-protocol/src/protocol/common.rs:597][E: codex-rs/app-server-protocol/src/protocol/v2/user_verification.rs:172][E: codex-rs/app-server-protocol/src/protocol/v2/user_verification.rs:181]

Gateway OAuth 的 `read`/`login` 接受可省略的 params（`Nullable…Params`），`cancel` 无 params。[E: codex-rs/app-server-protocol/src/protocol/common.rs:1284][E: codex-rs/app-server-protocol/src/protocol/common.rs:1289][E: codex-rs/app-server-protocol/src/protocol/common.rs:1294]`account/gatewayOAuth/read` 返回 `provider_id` / `provider_name` / `required`、optional `status`（非 gateway provider 时 status 为 null）与 optional `error`；**从不含 credentials**。[E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:828][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:829][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:832][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:838][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:839] `login`/`cancel` 的同步 response 是空 struct；进度走 notification `account/gatewayOAuth/changed`。[E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:845][E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:869][E: codex-rs/app-server-protocol/src/protocol/common.rs:2246]

## 新增方法要点

- `modelProvider/list` 返回 `data`、`default_provider_id` 与 `can_change_default`；`config/write` 提交 provider settings patch；`default/set` 设置新 thread 默认使用的 provider。[E: codex-rs/app-server-protocol/src/protocol/v2/model_provider.rs:16][E: codex-rs/app-server-protocol/src/protocol/v2/model_provider.rs:241][E: codex-rs/app-server-protocol/src/protocol/v2/model_provider.rs:255]
- `account/gcp/setup` 配置 Vertex AI 的 project、location（默认 `global`）与可选 credential file。[E: codex-rs/app-server-protocol/src/protocol/v2/gcp.rs:11]
- `account/bedrock/checkGovCloudRequirements` 是 advisory 检查，返回 `is_gov_cloud` 与 `should_warn`。[E: codex-rs/app-server-protocol/src/protocol/v2/bedrock.rs:85]
- `accountSession/switch` 按保存的 `session_id` 与 `account_id` 切换登录，可允许 Core 启动浏览器 SSO。[E: codex-rs/app-server-protocol/src/protocol/v2/account.rs:249]
- `feedback/save` 把 feedback 打成 ZIP 写到 app-server 主机上的指定路径，文件归调用方。[E: codex-rs/app-server-protocol/src/protocol/v2/feedback.rs:66]
- `model/list` change-watching：`CatalogRequestProcessor::model_list` 通过 `supported_models(presets)` 转换完整 catalog 快照，先发送当前分页响应，再在服务默认 catalog 时挂载 `ModelCatalog::watch_model_list`，监听默认 provider 切换或列表变化并发送 `model/list/changed`。[E: codex-rs/app-server/src/request_processors/catalog_processor.rs:302][E: codex-rs/app-server/src/request_processors/catalog_processor.rs:305][E: codex-rs/app-server/src/request_processors/catalog_processor.rs:306][E: codex-rs/app-server/src/request_processors/catalog_processor.rs:308][E: codex-rs/app-server/src/model_catalog.rs:240][E: codex-rs/app-server/src/model_catalog.rs:332]

## 方法 catalog

本 catalog 覆盖 **60** 个 config/account/model/system 方法。相对上一版的 47 个，新增三个 `modelProvider/{list,config/write,default/set}`、`account/gcp/setup`、`account/bedrock/checkGovCloudRequirements`、三个 `accountSession/{add,list,switch}`、`account/securitySetup/read`、两个 `account/voiceSettings/{read,write}`、`account/organizationMessages/dismiss` 与 `feedback/save`。`hooks/list` 只在 mcp/skills/plugin catalog，不在本表。


| Variant | Wire method | Params type | Response type | Gate | Evidence |
|---|---|---|---|---|---|
| `UserVerificationStatus` | `userVerification/status` | `v2::UserVerificationStatusParams` | `v2::UserVerificationStatusResponse` | experimental: userVerification/status | [E: codex-rs/app-server-protocol/src/protocol/common.rs:570] |
| `UserVerificationEnroll` | `userVerification/enroll` | `v2::UserVerificationEnrollParams` | `v2::UserVerificationEnrollResponse` | experimental: userVerification/enroll | [E: codex-rs/app-server-protocol/src/protocol/common.rs:577] |
| `UserVerificationDelete` | `userVerification/delete` | `v2::UserVerificationDeleteParams` | `v2::UserVerificationDeleteResponse` | experimental: userVerification/delete | [E: codex-rs/app-server-protocol/src/protocol/common.rs:584] |
| `UserVerificationVerify` | `userVerification/verify` | `v2::UserVerificationVerifyParams` | `v2::UserVerificationVerifyResponse` | experimental: userVerification/verify | [E: codex-rs/app-server-protocol/src/protocol/common.rs:591] |
| `UserVerificationCancel` | `userVerification/cancel` | `v2::UserVerificationCancelParams` | `v2::UserVerificationCancelResponse` | experimental: userVerification/cancel | [E: codex-rs/app-server-protocol/src/protocol/common.rs:598] |
| `ModelList` | `model/list` | `v2::ModelListParams` | `v2::ModelListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1279] |
| `GatewayOAuthRead` | `account/gatewayOAuth/read` | `v2::NullableGatewayOAuthReadParams` | `v2::GatewayOAuthReadResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1284] |
| `GatewayOAuthLogin` | `account/gatewayOAuth/login` | `v2::NullableGatewayOAuthLoginParams` | `v2::GatewayOAuthLoginResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1289] |
| `GatewayOAuthCancel` | `account/gatewayOAuth/cancel` | `Option<()>` | `v2::GatewayOAuthCancelResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1294] |
| `ModelProviderList` | `modelProvider/list` | `v2::ModelProviderListParams` | `v2::ModelProviderListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1299] |
| `ModelProviderConfigWrite` | `modelProvider/config/write` | `v2::ModelProviderConfigWriteParams` | `v2::ModelProviderConfigWriteResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1304] |
| `ModelProviderDefaultSet` | `modelProvider/default/set` | `v2::ModelProviderDefaultSetParams` | `v2::ConfigWriteResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1309] |
| `ModelProviderCapabilitiesRead` | `modelProvider/capabilities/read` | `v2::ModelProviderCapabilitiesReadParams` | `v2::ModelProviderCapabilitiesReadResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1315] |
| `ExperimentalFeatureList` | `experimentalFeature/list` | `v2::ExperimentalFeatureListParams` | `v2::ExperimentalFeatureListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1320] |
| `PermissionProfileList` | `permissionProfile/list` | `v2::PermissionProfileListParams` | `v2::PermissionProfileListResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1325] |
| `ExperimentalFeatureEnablementSet` | `experimentalFeature/enablement/set` | `v2::ExperimentalFeatureEnablementSetParams` | `v2::ExperimentalFeatureEnablementSetResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1330] |
| `RemoteControlEnable` | `remoteControl/enable` | `v2::NullableRemoteControlEnableParams` | `v2::RemoteControlEnableResponse` | experimental: remoteControl/enable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1336] |
| `RemoteControlDisable` | `remoteControl/disable` | `v2::NullableRemoteControlDisableParams` | `v2::RemoteControlDisableResponse` | experimental: remoteControl/disable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1342] |
| `RemoteControlStatusRead` | `remoteControl/status/read` | `Option<()>` | `v2::RemoteControlStatusReadResponse` | experimental: remoteControl/status/read | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1348] |
| `RemoteControlPairingStart` | `remoteControl/pairing/start` | `v2::RemoteControlPairingStartParams` | `v2::RemoteControlPairingStartResponse` | experimental: remoteControl/pairing/start | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1354] |
| `RemoteControlPairingStatus` | `remoteControl/pairing/status` | `v2::RemoteControlPairingStatusParams` | `v2::RemoteControlPairingStatusResponse` | experimental: remoteControl/pairing/status | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1360] |
| `RemoteControlClientsList` | `remoteControl/client/list` | `v2::RemoteControlClientsListParams` | `v2::RemoteControlClientsListResponse` | experimental: remoteControl/client/list | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1366] |
| `RemoteControlClientsRevoke` | `remoteControl/client/revoke` | `v2::RemoteControlClientsRevokeParams` | `v2::RemoteControlClientsRevokeResponse` | experimental: remoteControl/client/revoke | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1372] |
| `CollaborationModeList` | `collaborationMode/list` | `v2::CollaborationModeListParams` | `v2::CollaborationModeListResponse` | experimental: collaborationMode/list | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1379] |
| `MockExperimentalMethod` | `mock/experimentalMethod` | `v2::MockExperimentalMethodParams` | `v2::MockExperimentalMethodResponse` | experimental: mock/experimentalMethod | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1386] |
| `EnvironmentAdd` | `environment/add` | `v2::EnvironmentAddParams` | `v2::EnvironmentAddResponse` | experimental: environment/add | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1393] |
| `EnvironmentInfo` | `environment/info` | `v2::EnvironmentInfoParams` | `v2::EnvironmentInfoResponse` | experimental: environment/info | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1400] |
| `EnvironmentStatus` | `environment/status` | `v2::EnvironmentStatusParams` | `v2::EnvironmentStatusResponse` | experimental: environment/status | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1407] |
| `WindowsSandboxSetupStart` | `windowsSandbox/setupStart` | `v2::WindowsSandboxSetupStartParams` | `v2::WindowsSandboxSetupStartResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1457] |
| `WindowsSandboxReadiness` | `windowsSandbox/readiness` | `Option<()>` | `v2::WindowsSandboxReadinessResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1462] |
| `LoginAccount` | `account/login/start` | `v2::LoginAccountParams` | `v2::LoginAccountResponse` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1468] |
| `BedrockDiscover` | `account/bedrock/discover` | `v2::BedrockDiscoverParams` | `v2::BedrockDiscoverResponse` | experimental: account/bedrock/discover | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1476] |
| `BedrockSetup` | `account/bedrock/setup` | `v2::BedrockSetupParams` | `v2::BedrockSetupResponse` | experimental: account/bedrock/setup | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1483] |
| `GcpSetup` | `account/gcp/setup` | `v2::GcpSetupParams` | `v2::GcpSetupResponse` | experimental: account/gcp/setup | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1490] |
| `BedrockCheckGovCloudRequirements` | `account/bedrock/checkGovCloudRequirements` | `v2::BedrockCheckGovCloudRequirementsParams` | `v2::BedrockCheckGovCloudRequirementsResponse` | experimental: account/bedrock/checkGovCloudRequirements | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1497] |
| `CancelLoginAccount` | `account/login/cancel` | `v2::CancelLoginAccountParams` | `v2::CancelLoginAccountResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1503] |
| `AccountSessionsAdd` | `accountSession/add` | `v2::AccountSessionsAddParams` | `v2::AccountSessionsAddResponse` | experimental: accountSession/add | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1510] |
| `AccountSessionsList` | `accountSession/list` | `v2::AccountSessionsListParams` | `v2::AccountSessionsResponse` | experimental: accountSession/list | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1517] |
| `AccountSessionsSwitch` | `accountSession/switch` | `v2::AccountSessionsSwitchParams` | `v2::AccountSessionsSwitchResponse` | experimental: accountSession/switch | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1525] |
| `LogoutAccount` | `account/logout` | `Option<()>` | `v2::LogoutAccountResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1532] |
| `GetAccountSecuritySetup` | `account/securitySetup/read` | `Option<()>` | `v2::GetAccountSecuritySetupResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1538] |
| `GetAccountRateLimits` | `account/rateLimits/read` | `v2::NullableGetAccountRateLimitsParams` | `v2::GetAccountRateLimitsResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1544] |
| `ConsumeAccountRateLimitResetCredit` | `account/rateLimitResetCredit/consume` | `v2::ConsumeAccountRateLimitResetCreditParams` | `v2::ConsumeAccountRateLimitResetCreditResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1550] |
| `GetAccountTokenUsage` | `account/usage/read` | `v2::NullableGetAccountTokenUsageParams` | `v2::GetAccountTokenUsageResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1556] |
| `AccountVoiceSettingsRead` | `account/voiceSettings/read` | `v2::NullableAccountVoiceSettingsReadParams` | `v2::AccountVoiceSettingsReadResponse` | experimental: account/voiceSettings/read | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1563] |
| `AccountVoiceSettingsWrite` | `account/voiceSettings/write` | `v2::AccountVoiceSettingsWriteParams` | `v2::AccountVoiceSettingsWriteResponse` | experimental: account/voiceSettings/write | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1569] |
| `GetWorkspaceMessages` | `account/workspaceMessages/read` | `Option<()>` | `v2::GetWorkspaceMessagesResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1575] |
| `DismissOrganizationMessage` | `account/organizationMessages/dismiss` | `v2::DismissOrganizationMessageParams` | `v2::DismissOrganizationMessageResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1581] |
| `SendAddCreditsNudgeEmail` | `account/sendAddCreditsNudgeEmail` | `v2::SendAddCreditsNudgeEmailParams` | `v2::SendAddCreditsNudgeEmailResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1587] |
| `FeedbackUpload` | `feedback/upload` | `v2::FeedbackUploadParams` | `v2::FeedbackUploadResponse` | params-inspected | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1593] |
| `FeedbackSave` | `feedback/save` | `v2::FeedbackSaveParams` | `v2::FeedbackSaveResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1600] |
| `ConfigRead` | `config/read` | `v2::ConfigReadParams` | `v2::ConfigReadResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1660] |
| `ExternalAgentConfigDetect` | `externalAgentConfig/detect` | `v2::ExternalAgentConfigDetectParams` | `v2::ExternalAgentConfigDetectResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1665] |
| `ExternalAgentConfigImport` | `externalAgentConfig/import` | `v2::ExternalAgentConfigImportParams` | `v2::ExternalAgentConfigImportResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1670] |
| `ExternalAgentConfigImportHistoryRecord` | `externalAgentConfig/import/recordHistory` | `v2::ExternalAgentConfigImportHistoryRecordParams` | `v2::ExternalAgentConfigImportHistoryRecordResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1675] |
| `ExternalAgentConfigImportHistoriesRead` | `externalAgentConfig/import/readHistories` | `Option<()>` | `v2::ExternalAgentConfigImportHistoriesReadResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1680] |
| `ConfigValueWrite` | `config/value/write` | `v2::ConfigValueWriteParams` | `v2::ConfigWriteResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1685] |
| `ConfigBatchWrite` | `config/batchWrite` | `v2::ConfigBatchWriteParams` | `v2::ConfigWriteResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1691] |
| `ConfigRequirementsRead` | `configRequirements/read` | `Option<()>` | `v2::ConfigRequirementsReadResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1698] |
| `GetAccount` | `account/read` | `v2::GetAccountParams` | `v2::GetAccountResponse` | stable | [E: codex-rs/app-server-protocol/src/protocol/common.rs:1704] |

`environment/status` 是 shared-read、non-recovering probe：返回 `Ready`、`Pending`、`Disconnected` 或 `Unknown`，只在需要解释状态时带 optional error；调用不会启动或恢复 environment。[E: codex-rs/app-server-protocol/src/protocol/v2/environment.rs:126][E: codex-rs/app-server-protocol/src/protocol/v2/environment.rs:129][E: codex-rs/app-server-protocol/src/protocol/v2/environment.rs:133][E: codex-rs/app-server-protocol/src/protocol/v2/environment.rs:137][E: codex-rs/app-server-protocol/src/protocol/v2/environment.rs:139]

`AuthMode` 除 ChatGPT / API key / headers 外还有 `agentIdentity`、`personalAccessToken`、`bedrockApiKey` 与 `bedrockAccessKeys`。`headers` 与 `agentIdentity` 不是 human ChatGPT account，但属于 Codex-backend auth；`personalAccessToken` 同时算 ChatGPT account 与 Codex-backend auth。[E: codex-rs/app-server-protocol/src/protocol/common.rs:44][E: codex-rs/app-server-protocol/src/protocol/common.rs:49][E: codex-rs/app-server-protocol/src/protocol/common.rs:54][E: codex-rs/app-server-protocol/src/protocol/common.rs:59][E: codex-rs/app-server-protocol/src/protocol/common.rs:64][E: codex-rs/app-server-protocol/src/protocol/common.rs:71][E: codex-rs/app-server-protocol/src/protocol/common.rs:85]

## Sources

- `codex-rs/app-server-protocol/src/protocol/v2/bedrock.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/gcp.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/model_provider.rs`
- `codex-rs/app-server-protocol/src/protocol/common.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/config.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/account.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/model.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/permissions.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/remote_control.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/windows_sandbox.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/feedback.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/plugin.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/experimental_feature.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/collaboration_mode.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/thread.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/environment.rs`
- `codex-rs/app-server-protocol/src/protocol/v2/user_verification.rs`
- `codex-rs/app-server/src/external_agent_migration/protocol.rs`
- `codex-rs/app-server/src/external_agent_migration/processor.rs`
- `codex-rs/app-server/src/model_catalog.rs`
- `codex-rs/app-server/src/request_processors/catalog_processor.rs`

## 相关

- `rpc.overview` -> [App-Server 协议总览](overview.md)
- `rpc.notifications-system` -> [server notifications: system](notifications-system.md)
- [从外部 agent 导入](../cli/external-agent-import.md)
