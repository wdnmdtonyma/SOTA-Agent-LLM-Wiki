---
id: tool.request-permissions
title: request_permissions 工具
kind: tool
tier: T1
source: [codex-rs/core/src/tools/spec_plan.rs, codex-rs/core/src/tools/handlers/shell_spec.rs, codex-rs/core/src/tools/handlers/request_permissions.rs, codex-rs/core/src/session/mod.rs, codex-rs/core/src/tools/router.rs, codex-rs/core/src/tools/approvals.rs, codex-rs/core/src/guardian/decision.rs, codex-rs/tools/src/tool_executor.rs, codex-rs/tools/src/tool_spec.rs, codex-rs/protocol/src/request_permissions.rs, codex-rs/protocol/src/models.rs, codex-rs/sandboxing/src/policy_transforms.rs, codex-rs/features/src/lib.rs, codex-rs/tui/src/app_event.rs, codex-rs/tui/src/app/event_dispatch.rs, codex-rs/tui/src/app/config_persistence.rs, codex-rs/core/src/session/prompts.rs, codex-rs/core/src/tools/handlers/mod.rs]
symbols: [create_request_permissions_tool, request_permissions_tool_description, RequestPermissionsHandler, RequestPermissionsArgs, RequestPermissionProfile, RequestPermissionsEvent, RequestPermissionsResponse, PermissionGrantScope, Session::request_permissions_for_environment, Session::notify_request_permissions_response]
related: [spine.tool-call-anatomy, subsys.core.tool-system, subsys.core.approval-policy, subsys.core.approval-guardian, subsys.core.approval-guardian-v2, tool.exec-command, tool.shell-command]
evidence: explicit
status: verified
updated: c38deaad74
---

> `permissions.request_permissions` 是 Codex 暴露给模型的增量权限申请工具：模型提交 filesystem/network permission profile，可选指定 `environment_id`，handler 按选中 environment 解析并规范化请求。session 先走共享 `ApprovalAction::RequestPermissions` → `request_guardian_approval`；返回 `None` 再落到客户端 pending path。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:153][E: codex-rs/core/src/tools/handlers/shell_spec.rs:154][E: codex-rs/core/src/tools/handlers/request_permissions.rs:94][E: codex-rs/core/src/tools/handlers/request_permissions.rs:131][E: codex-rs/core/src/session/mod.rs:4101][E: codex-rs/core/src/tools/approvals.rs:731]

## 能回答的问题

- `request_permissions` 的 wire name、ToolSpec 类型、schema 字段是什么?
- 它的 feature gate、exposure 和 environment 选择在哪里?
- `permissions.network` / `permissions.file_system` 如何进入协议结构?
- response 为什么会被裁剪为请求权限的子集?
- 共享 Guardian 路径、客户端 pending path 和授权记录路径如何分流?
- 它是否支持 parallel tool calls?

## 1 Identity

| 项 | 值 |
|---|---|
| wire name | namespace `permissions` / function `request_permissions`。[E: codex-rs/core/src/tools/handlers/request_permissions.rs:94][E: codex-rs/core/src/tools/handlers/shell_spec.rs:153][E: codex-rs/core/src/tools/handlers/shell_spec.rs:154][E: codex-rs/core/src/tools/handlers/shell_spec.rs:183] |
| concrete handler | `RequestPermissionsHandler { per_environment_context }`,`spec()` 调用 `create_request_permissions_tool`。[E: codex-rs/core/src/tools/handlers/request_permissions.rs:30][E: codex-rs/core/src/tools/handlers/request_permissions.rs:31][E: codex-rs/core/src/tools/handlers/request_permissions.rs:98] |
| ToolSpec | `ToolSpec::Namespace` 内一个 `ResponsesApiTool`,`strict: false`,无 output schema。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:187][E: codex-rs/core/src/tools/handlers/shell_spec.rs:194][E: codex-rs/core/src/tools/handlers/shell_spec.rs:196][E: codex-rs/core/src/tools/handlers/shell_spec.rs:199] |

## 2 用途定位

该工具请求的是 permission profile,而不是直接执行命令。description 说明它等待客户端授予请求 profile 的子集,相对路径按选中 environment cwd 解析,获批权限自动应用到本 turn 后续 shell-like commands;若按 session scope 批准,则应用到剩余 session。开启 `PerEnvironmentContext` 时,description 要求多环境下必须传 `environment_id`。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:157][E: codex-rs/core/src/tools/handlers/shell_spec.rs:159][E: codex-rs/core/src/tools/handlers/shell_spec.rs:164][E: codex-rs/core/src/tools/handlers/shell_spec.rs:185]

## 3 输入 schema 表

| 字段 | 类型 | 必填 | 说明 | 运行时 |
|---|---|---:|---|---|
| `permissions` | object | 是 | 唯一 required 字段,含 `network` 与 `file_system`。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:179][E: codex-rs/core/src/tools/handlers/shell_spec.rs:191][E: codex-rs/core/src/tools/handlers/shell_spec.rs:285][E: codex-rs/core/src/tools/handlers/shell_spec.rs:288][E: codex-rs/core/src/tools/handlers/shell_spec.rs:289] | 规范化后为空则直接报错。[E: codex-rs/core/src/tools/handlers/request_permissions.rs:59][E: codex-rs/core/src/tools/handlers/request_permissions.rs:60][E: codex-rs/core/src/tools/handlers/request_permissions.rs:63][E: codex-rs/core/src/tools/handlers/request_permissions.rs:65] |
| `reason` | string | 否 | 可选短说明。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:170][E: codex-rs/core/src/tools/handlers/shell_spec.rs:172] | 进入审批 action 与 client event。[E: codex-rs/core/src/tools/handlers/request_permissions.rs:80][E: codex-rs/core/src/session/mod.rs:4176] |
| `environment_id` | string | 否 | 省略时用 primary environment(per-environment 模式下多环境必填)。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:176][E: codex-rs/core/src/tools/handlers/shell_spec.rs:177] | 参数结构接受 `environmentId` alias;hook 改写时两种拼写同时出现会报重复字段。[E: codex-rs/core/src/tools/handlers/request_permissions.rs:88][E: codex-rs/core/src/tools/handlers/request_permissions.rs:89][E: codex-rs/core/src/tools/handlers/request_permissions.rs:176][E: codex-rs/core/src/tools/handlers/request_permissions.rs:180] |
| `permissions.network.enabled` | boolean | 否 | true 表示请求网络访问。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:301][E: codex-rs/core/src/tools/handlers/shell_spec.rs:307] | 空 profile 由 `is_empty()` 判定。[E: codex-rs/protocol/src/request_permissions.rs:26][E: codex-rs/protocol/src/request_permissions.rs:27] |
| `permissions.file_system.read` | array<string> | 否 | 模型可见 schema 的路径数组。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:322] | handler 先按 environment 的 cwd / home 解析路径,再把 `read`/`write` 改写成 `file_system.entries`。协议 `FileSystemPermissions` 用 `entries`。[E: codex-rs/core/src/tools/handlers/request_permissions.rs:52][E: codex-rs/core/src/tools/handlers/request_permissions.rs:198][E: codex-rs/core/src/tools/handlers/request_permissions.rs:209][E: codex-rs/protocol/src/models.rs:111][E: codex-rs/protocol/src/models.rs:114] |
| `permissions.file_system.write` | array<string> | 否 | 同上。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:332] | 与 read 一起并入 `entries`。[E: codex-rs/core/src/tools/handlers/request_permissions.rs:198][E: codex-rs/core/src/tools/handlers/request_permissions.rs:211] |

`parameters` 关闭 additional properties。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:189][E: codex-rs/core/src/tools/handlers/shell_spec.rs:192]

## 4 输出

不声明 output schema;handler 把 `RequestPermissionsResponse` 序列化为 JSON 文本返回。请求在收到回应前被取消时返回错误文本。[E: codex-rs/core/src/tools/handlers/shell_spec.rs:194][E: codex-rs/core/src/tools/handlers/request_permissions.rs:142][E: codex-rs/core/src/tools/handlers/request_permissions.rs:146][E: codex-rs/core/src/tools/handlers/request_permissions.rs:152]

响应含 `permissions`、`scope`(默认 `Turn`,另有 `Session`)和 `strict_auto_review`。[E: codex-rs/protocol/src/request_permissions.rs:12][E: codex-rs/protocol/src/request_permissions.rs:14][E: codex-rs/protocol/src/request_permissions.rs:65][E: codex-rs/protocol/src/request_permissions.rs:66][E: codex-rs/protocol/src/request_permissions.rs:68][E: codex-rs/protocol/src/request_permissions.rs:71]

## 5 注册与门控

`Feature::RequestPermissionsTool` 开启时注册(UnderDevelopment,默认关闭)。exposure 由 `exposure_when_discoverable` 决定:exec 可用且未被 code mode 排除时 `Deferred`;否则非 `CodeModeOnly` 且可 defer 时 `DeferredModelOnly`,其余 `DirectModelOnly`。[E: codex-rs/core/src/tools/spec_plan.rs:1762][E: codex-rs/core/src/tools/spec_plan.rs:1764][E: codex-rs/core/src/tools/spec_plan.rs:1766][E: codex-rs/core/src/tools/spec_plan.rs:141][E: codex-rs/core/src/tools/spec_plan.rs:143][E: codex-rs/core/src/tools/spec_plan.rs:146][E: codex-rs/features/src/lib.rs:1886][E: codex-rs/features/src/lib.rs:1887][E: codex-rs/features/src/lib.rs:1888]

## 6 parallel support

handler 没有覆盖 `supports_parallel_tool_calls()`,使用默认 false。[E: codex-rs/core/src/tools/handlers/request_permissions.rs:92][E: codex-rs/tools/src/tool_executor.rs:135][E: codex-rs/core/src/tools/registry.rs:797]

## 7 handler 走读

1. 只接受 Function payload。[E: codex-rs/core/src/tools/handlers/request_permissions.rs:121][E: codex-rs/core/src/tools/handlers/request_permissions.rs:124]
2. 经 `selected_executor` 取本次调用的 environment。[E: codex-rs/core/src/tools/handlers/request_permissions.rs:130][E: codex-rs/core/src/tools/handlers/mod.rs:209]
3. `PreparedPermissionRequest::parse` 解析路径、改写 entries、反序列化并用 `normalize_additional_permissions_with_context` 规范化;空 profile 直接报错。[E: codex-rs/core/src/tools/handlers/request_permissions.rs:44][E: codex-rs/core/src/tools/handlers/request_permissions.rs:50][E: codex-rs/core/src/tools/handlers/request_permissions.rs:52][E: codex-rs/core/src/tools/handlers/request_permissions.rs:59][E: codex-rs/core/src/tools/handlers/request_permissions.rs:63]
4. session 找不到该 `environment_id`、approval policy 为 `Never`,或 granular policy 不允许 request permissions 时,返回空权限 turn-scope response。[E: codex-rs/core/src/session/mod.rs:4045][E: codex-rs/core/src/session/mod.rs:4059][E: codex-rs/core/src/session/mod.rs:4061][E: codex-rs/core/src/session/mod.rs:4069]
5. 否则构造 `ApprovalAction::RequestPermissions` 调 `request_guardian_approval`(可被取消);返回 `Some` 时映射授权,`None` 才走客户端路径。[E: codex-rs/core/src/session/mod.rs:4079][E: codex-rs/core/src/session/mod.rs:4098][E: codex-rs/core/src/session/mod.rs:4101][E: codex-rs/core/src/session/mod.rs:4106]
6. 映射:`Approved` / `ApprovedExecpolicyAmendment` / network allow → turn scope;只有 `ApprovedForSession` → session scope;其余(含 deny、abort、timeout、MCP policy amendment)→ 空权限。[E: codex-rs/core/src/session/mod.rs:4108][E: codex-rs/core/src/session/mod.rs:4117][E: codex-rs/core/src/session/mod.rs:4120][E: codex-rs/core/src/session/mod.rs:4128][E: codex-rs/core/src/session/mod.rs:4129]
7. 客户端路径注册 pending entry,发 `EventMsg::RequestPermissions`(带 `reply_id` 与 environment id),等待回应或取消。[E: codex-rs/core/src/session/mod.rs:4157][E: codex-rs/core/src/session/mod.rs:4162][E: codex-rs/core/src/session/mod.rs:4170][E: codex-rs/core/src/session/mod.rs:4171][E: codex-rs/core/src/session/mod.rs:4184]
8. 回应经 session prompt 分发到 `answer_permissions`,取出 pending entry、normalize、记录并唤醒 handler。[E: codex-rs/core/src/session/prompts.rs:174][E: codex-rs/core/src/session/mod.rs:4276][E: codex-rs/core/src/session/mod.rs:4282][E: codex-rs/core/src/session/mod.rs:4287][E: codex-rs/core/src/session/mod.rs:4292][E: codex-rs/core/src/session/mod.rs:4297]
9. normalize 拒绝 session-scope 的 strict auto review,并把授予权限与请求权限求交;空权限原样返回。[E: codex-rs/core/src/session/mod.rs:4305][E: codex-rs/core/src/session/mod.rs:4313][E: codex-rs/core/src/session/mod.rs:4318]
10. turn scope 记到 originating turn state(可带 strict auto review),session scope 记到 session services 并标记 MCP runtime 需刷新;记录键是 environment id。[E: codex-rs/core/src/session/mod.rs:4339][E: codex-rs/core/src/session/mod.rs:4341][E: codex-rs/core/src/session/mod.rs:4347][E: codex-rs/core/src/session/mod.rs:4348][E: codex-rs/core/src/session/mod.rs:4352]
11. TUI 侧通过 `AppEvent::SelectPermissionProfile` 选择 named permission profile,必要时经 `thread/settings/update` 发给 app-server。[E: codex-rs/tui/src/app_event.rs:1949][E: codex-rs/tui/src/app/config_persistence.rs:266][E: codex-rs/tui/src/app/config_persistence.rs:315]

## Sources

- codex-rs/core/src/tools/handlers/mod.rs
- codex-rs/core/src/session/prompts.rs
- `codex-rs/core/src/tools/spec_plan.rs`
- `codex-rs/core/src/tools/handlers/shell_spec.rs`
- `codex-rs/core/src/tools/handlers/request_permissions.rs`
- `codex-rs/core/src/session/mod.rs`
- `codex-rs/core/src/tools/router.rs`
- `codex-rs/core/src/tools/approvals.rs`
- `codex-rs/core/src/guardian/decision.rs`
- `codex-rs/tools/src/tool_executor.rs`
- `codex-rs/tools/src/tool_spec.rs`
- `codex-rs/protocol/src/request_permissions.rs`
- `codex-rs/protocol/src/models.rs`
- `codex-rs/sandboxing/src/policy_transforms.rs`
- `codex-rs/features/src/lib.rs`
- `codex-rs/tui/src/app_event.rs`
- `codex-rs/tui/src/app/event_dispatch.rs`
- `codex-rs/tui/src/app/config_persistence.rs`

## 相关

- [exec_command 工具](exec-command.md) — 后续 shell-like command 会自动看到 turn/session grants。
- [shell_command（已退役）](shell-command.md) — 已不再注册 handler；granted permissions 由后续 `exec_command` 消费。
- [Guardian V1](../../subsystems/core/approval-guardian.md)
- [Guardian V2](../../subsystems/core/approval-guardian-v2.md)
