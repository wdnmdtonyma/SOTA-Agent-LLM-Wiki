---
id: sdk.py-overview
title: Python SDK 总览
kind: sdk
tier: T1
source: [sdk/python/src/openai_codex/api.py, sdk/python/src/openai_codex/client.py, sdk/python/src/openai_codex/async_client.py, sdk/python/src/openai_codex/_run.py, sdk/python/src/openai_codex/_output.py, sdk/python/src/openai_codex/__init__.py, sdk/python/pyproject.toml, sdk/python/src/openai_codex/_approval_mode.py, sdk/python/src/openai_codex/_sandbox.py, sdk/python/src/openai_codex/_initialize_metadata.py, sdk/python/src/openai_codex/generated/v2_all.py, sdk/python/scripts/update_sdk_artifacts.py, sdk/python/tests/test_client_rpc_methods.py]
symbols: [python::Codex, AsyncCodex, python::Thread, AsyncThread, TurnHandle, AsyncTurnHandle, CodexClient, AsyncCodexClient, CodexConfig, TurnResult, ApprovalMode, Sandbox, python::PlanType]
related: [sdk.py-inputs-errors, sdk.sdk-architecture, rpc.overview, rpc.thread-methods, rpc.turn-methods]
evidence: explicit
status: verified
updated: f8cc658d46
---

> Python SDK package is now `openai_codex`: the high-level `Codex` / `AsyncCodex` APIs wrap a typed app-server JSON-RPC client (`CodexClient` / `AsyncCodexClient`) that starts `codex app-server --listen stdio://`, initializes metadata, exposes account/thread/turn helpers, and collects turn notifications into `TurnResult`.[E: sdk/python/pyproject.toml:6][E: sdk/python/src/openai_codex/api.py:91][E: sdk/python/src/openai_codex/api.py:94][E: sdk/python/src/openai_codex/client.py:215][E: sdk/python/src/openai_codex/client.py:248][E: sdk/python/src/openai_codex/client.py:257][E: sdk/python/src/openai_codex/async_client.py:61][E: sdk/python/src/openai_codex/_run.py:22]

## 能回答的问题

- Python SDK 当前包名、runtime dependency 和 public exports 是什么？
- `Codex` / `AsyncCodex` 如何启动、initialize 和关闭 app-server？
- `CodexClient` 如何发送 JSON-RPC、路由 responses / notifications / server requests？
- thread / turn / login / account / model helpers 覆盖哪些 public 操作？
- `TurnResult` 如何从 turn-scoped notifications 中收集 final response、items 和 usage？

## Package 与 exports

`pyproject.toml` 声明 package name 是 `openai-codex`，版本是 `0.0.0-dev`，classifier 已标记 Production/Stable，runtime dependency 包含 `pydantic>=2.12`、`packaging>=26.2` 和 pinned `openai-codex-cli-bin==0.153.4`。[E: sdk/python/pyproject.toml:5][E: sdk/python/pyproject.toml:6][E: sdk/python/pyproject.toml:15][E: sdk/python/pyproject.toml:19]

`openai_codex.__init__` re-export `Codex`、`AsyncCodex`、thread/turn handle、`TurnResult`、input types、`CodexConfig`、approval/sandbox enums、login handles、retry helper、typed error classes，以及 `ParsedTurnResult` / `OutputParseError`；不把 generated app-server v2 类型当作顶层公开名称 re-export。[E: sdk/python/src/openai_codex/__init__.py:15][E: sdk/python/src/openai_codex/__init__.py:17][E: sdk/python/src/openai_codex/__init__.py:73][E: sdk/python/src/openai_codex/__init__.py:86]

## Client lifecycle

`Codex` constructor creates `CodexClient`, calls `start()`, calls `initialize()`, validates initialize metadata, and closes the client before re-raising initialization failures.[E: sdk/python/src/openai_codex/api.py:88][E: sdk/python/src/openai_codex/api.py:92][E: sdk/python/src/openai_codex/api.py:91][E: sdk/python/src/openai_codex/api.py:92][E: sdk/python/src/openai_codex/api.py:93][E: sdk/python/src/openai_codex/api.py:94]

`CodexConfig` fields are `codex_bin`, `launch_args_override`, `config_overrides`, `cwd`, `env`, `client_name`, `client_title`, `client_version`, and `experimental_api`; default binary resolution uses the pinned `openai-codex-cli-bin` package unless `codex_bin` or `launch_args_override` overrides it.[E: sdk/python/src/openai_codex/client.py:204][E: sdk/python/src/openai_codex/client.py:205][E: sdk/python/src/openai_codex/client.py:212][E: sdk/python/src/openai_codex/client.py:114][E: sdk/python/src/openai_codex/client.py:179][E: sdk/python/src/openai_codex/client.py:248]

`CodexClient.start()` builds `[codex_bin, --config ..., app-server, --listen, stdio://]` when no launch override is provided, merges caller env/cwd, prepends bundled path dirs, opens text stdin/stdout/stderr pipes, and starts one stderr drain thread plus one stdout reader thread.[E: sdk/python/src/openai_codex/client.py:243][E: sdk/python/src/openai_codex/client.py:248][E: sdk/python/src/openai_codex/client.py:255][E: sdk/python/src/openai_codex/client.py:257][E: sdk/python/src/openai_codex/client.py:259][E: sdk/python/src/openai_codex/client.py:262][E: sdk/python/src/openai_codex/client.py:269][E: sdk/python/src/openai_codex/client.py:282][E: sdk/python/src/openai_codex/client.py:282]

`initialize()` sends the `initialize` request with clientInfo and `experimentalApi` capability, then sends the `initialized` notification; it also records `serverInfo.version` for later runtime-capability checks. Metadata validation fills missing `serverInfo` from `userAgent` when possible and errors if user agent, server name, or server version are missing.[E: sdk/python/src/openai_codex/client.py:305][E: sdk/python/src/openai_codex/client.py:315][E: sdk/python/src/openai_codex/client.py:321][E: sdk/python/src/openai_codex/client.py:325][E: sdk/python/src/openai_codex/_initialize_metadata.py:19][E: sdk/python/src/openai_codex/_initialize_metadata.py:30][E: sdk/python/src/openai_codex/_initialize_metadata.py:39][E: sdk/python/src/openai_codex/_initialize_metadata.py:45]

## Public sync surface

`Codex` exposes account helpers for API-key login, browser ChatGPT login, device-code ChatGPT login, account read, and logout.[E: sdk/python/src/openai_codex/api.py:110][E: sdk/python/src/openai_codex/api.py:121][E: sdk/python/src/openai_codex/api.py:125][E: sdk/python/src/openai_codex/api.py:129][E: sdk/python/src/openai_codex/api.py:133]

Generated flat methods on `Codex` wrap thread lifecycle: `thread_start`, `thread_list`, `thread_resume`, `thread_fork`, `thread_archive`, and `thread_unarchive`; `models()` is an adjacent public helper. start/resume/fork map public `ApprovalMode` and `Sandbox` to generated app-server params. These helpers do not wrap `thread/attachment/*` or `memory/status`.[E: sdk/python/src/openai_codex/api.py:138][E: sdk/python/src/openai_codex/api.py:178][E: sdk/python/src/openai_codex/api.py:209][E: sdk/python/src/openai_codex/api.py:249][E: sdk/python/src/openai_codex/api.py:291][E: sdk/python/src/openai_codex/api.py:295][E: sdk/python/src/openai_codex/api.py:302]

`Thread.run()` starts a turn via `Thread.turn()`, consumes the returned `TurnHandle.stream()`, and closes the generator; `Thread.turn()` normalizes public input to wire input, constructs `TurnStartParams`, calls `CodexClient._start_turn(..., for_handle=True)`, and returns `TurnHandle` with the attached subscription.[E: sdk/python/src/openai_codex/api.py:622][E: sdk/python/src/openai_codex/api.py:647][E: sdk/python/src/openai_codex/api.py:664][E: sdk/python/src/openai_codex/api.py:690][E: sdk/python/src/openai_codex/api.py:707][E: sdk/python/src/openai_codex/api.py:710]

`TurnHandle` exposes `steer()`, `interrupt()`, `stream()`, and `run()`; `stream()` reads the subscription attached at `turn/start` and yields until the matching `turn/completed`, then closes the subscription in finally. A handle constructed without a subscription falls back to `_subscribe_turn_notifications`.[E: sdk/python/src/openai_codex/api.py:899][E: sdk/python/src/openai_codex/api.py:907][E: sdk/python/src/openai_codex/api.py:911][E: sdk/python/src/openai_codex/api.py:915][E: sdk/python/src/openai_codex/api.py:918][E: sdk/python/src/openai_codex/api.py:924][E: sdk/python/src/openai_codex/api.py:891][E: sdk/python/src/openai_codex/client.py:678]

`Thread.run()` / `AsyncThread.run()` 接受 `output_type`（Pydantic `BaseModel` 子类），与 `output_schema` 互斥：SDK 把模型 schema 归一化为 strict 格式，turn 完成后严格校验 `final_response`，返回带 `parsed` 的 `ParsedTurnResult`；非 completed、无回复或校验失败时抛 `OutputParseError`（保留原 `result`）。[E: sdk/python/src/openai_codex/api.py:646][E: sdk/python/src/openai_codex/api.py:662][E: sdk/python/src/openai_codex/_output.py:21][E: sdk/python/src/openai_codex/_output.py:75][E: sdk/python/src/openai_codex/_output.py:94][E: sdk/python/src/openai_codex/_output.py:103][E: sdk/python/src/openai_codex/_output.py:119]

## Async surface

`AsyncCodex` wraps `AsyncCodexClient`, initializes lazily on context entry or first awaited API use, protects initialization with `asyncio.Lock`, and mirrors login/account/thread/model helpers after `_ensure_initialized()`.[E: sdk/python/src/openai_codex/api.py:319][E: sdk/python/src/openai_codex/api.py:325][E: sdk/python/src/openai_codex/api.py:335][E: sdk/python/src/openai_codex/api.py:335][E: sdk/python/src/openai_codex/api.py:363][E: sdk/python/src/openai_codex/api.py:396][E: sdk/python/src/openai_codex/api.py:566]

`AsyncCodexClient` is a thin async wrapper around `CodexClient`: it owns one sync client and calls blocking sync operations through `asyncio.to_thread()`. `_start_turn` uses a dedicated executor so a cancelled waiter can still close the attached subscription.[E: sdk/python/src/openai_codex/async_client.py:56][E: sdk/python/src/openai_codex/async_client.py:59][E: sdk/python/src/openai_codex/async_client.py:72][E: sdk/python/src/openai_codex/async_client.py:80][E: sdk/python/src/openai_codex/async_client.py:290][E: sdk/python/src/openai_codex/async_client.py:53]

`AsyncThread` mirrors sync turn/run/read/name/compact methods and returns `AsyncTurnHandle`; async turn start also attaches the subscription at `_start_turn`, and `stream()` awaits `_subscription.next` until matching `turn/completed`.[E: sdk/python/src/openai_codex/api.py:753][E: sdk/python/src/openai_codex/api.py:813][E: sdk/python/src/openai_codex/api.py:857][E: sdk/python/src/openai_codex/api.py:935][E: sdk/python/src/openai_codex/api.py:869][E: sdk/python/src/openai_codex/api.py:873][E: sdk/python/src/openai_codex/api.py:968][E: sdk/python/src/openai_codex/api.py:973][E: sdk/python/src/openai_codex/api.py:976]

## Result collection

`TurnResult` records id, status, error, start/completion timestamps, duration, final_response, completed items, and token usage.[E: sdk/python/src/openai_codex/_run.py:22][E: sdk/python/src/openai_codex/_run.py:25][E: sdk/python/src/openai_codex/_run.py:26][E: sdk/python/src/openai_codex/_run.py:27][E: sdk/python/src/openai_codex/_run.py:28][E: sdk/python/src/openai_codex/_run.py:31][E: sdk/python/src/openai_codex/_run.py:32][E: sdk/python/src/openai_codex/_run.py:33]

The sync and async collectors gather matching `ItemCompletedNotification`, `ThreadTokenUsageUpdatedNotification`, and `TurnCompletedNotification`; missing completion raises, failed turns raise the server turn error message when present, and final response is the latest final-answer agent message or the last unknown-phase agent message.[E: sdk/python/src/openai_codex/_run.py:45][E: sdk/python/src/openai_codex/_run.py:52][E: sdk/python/src/openai_codex/_run.py:60][E: sdk/python/src/openai_codex/_run.py:68][E: sdk/python/src/openai_codex/_run.py:75][E: sdk/python/src/openai_codex/_run.py:81][E: sdk/python/src/openai_codex/_run.py:84][E: sdk/python/src/openai_codex/_run.py:87][E: sdk/python/src/openai_codex/_run.py:102][E: sdk/python/src/openai_codex/_run.py:111][E: sdk/python/src/openai_codex/_run.py:117][E: sdk/python/src/openai_codex/_run.py:132]

## Approval and sandbox presets

`ApprovalMode` exposes `deny_all` and `auto_review`; `auto_review` maps to `AskForApprovalValue.on_request` plus `ApprovalsReviewer.auto_review`, while `deny_all` maps to `AskForApprovalValue.never` and no reviewer.[E: sdk/python/src/openai_codex/_approval_mode.py:13][E: sdk/python/src/openai_codex/_approval_mode.py:16][E: sdk/python/src/openai_codex/_approval_mode.py:17][E: sdk/python/src/openai_codex/_approval_mode.py:20][E: sdk/python/src/openai_codex/_approval_mode.py:28][E: sdk/python/src/openai_codex/_approval_mode.py:31][E: sdk/python/src/openai_codex/_approval_mode.py:32][E: sdk/python/src/openai_codex/_approval_mode.py:34][E: sdk/python/src/openai_codex/_approval_mode.py:35]

`Sandbox` exposes `read_only`, `workspace_write`, and `full_access`; thread lifecycle uses `_sandbox_mode`, while per-turn overrides use `_sandbox_policy` with generated readOnly/workspaceWrite/dangerFullAccess policy roots.[E: sdk/python/src/openai_codex/_sandbox.py:15][E: sdk/python/src/openai_codex/_sandbox.py:24][E: sdk/python/src/openai_codex/_sandbox.py:25][E: sdk/python/src/openai_codex/_sandbox.py:26][E: sdk/python/src/openai_codex/_sandbox.py:36][E: sdk/python/src/openai_codex/_sandbox.py:43][E: sdk/python/src/openai_codex/_sandbox.py:46][E: sdk/python/src/openai_codex/_sandbox.py:48][E: sdk/python/src/openai_codex/_sandbox.py:53][E: sdk/python/src/openai_codex/_sandbox.py:61][E: sdk/python/src/openai_codex/_sandbox.py:65][E: sdk/python/src/openai_codex/_sandbox.py:69]

## Generated protocol compatibility

Python generator 会把 generated `PlanType` 固定改写为 `str, Enum`，并通过 `_missing_` 为任意非空、尚未知的 runtime plan string 创建动态 enum member。这样使用较新 `codex_bin` 时，account payload 的新 plan value 仍保持 typed，而不是因 SDK catalog 滞后而 validation 失败。[E: sdk/python/scripts/update_sdk_artifacts.py:620][E: sdk/python/scripts/update_sdk_artifacts.py:747][E: sdk/python/scripts/update_sdk_artifacts.py:769][E: sdk/python/src/openai_codex/generated/v2_all.py:3614][E: sdk/python/src/openai_codex/generated/v2_all.py:3639]

这是 generated protocol 的前向兼容修复，不是高层 `Codex`/`Thread` API 新增。`self_serve_business_prolite` 现已是静态 enum member；回归仍用该值做 account payload round-trip，未知非空 string 继续走 `_missing_`。[E: sdk/python/src/openai_codex/generated/v2_all.py:3622][E: sdk/python/src/openai_codex/generated/v2_all.py:3640][E: sdk/python/tests/test_client_rpc_methods.py:368][E: sdk/python/tests/test_client_rpc_methods.py:370][E: sdk/python/tests/test_client_rpc_methods.py:390]

## 设计动机

Python SDK keeps the rich app-server protocol surface (TypeScript now uses the same protocol behind a narrower facade), so it can expose login/account/thread/turn control and routed notifications through typed generated models.[I] The async layer deliberately reuses the sync stdio transport through thread offloading, keeping one message router and one stdout reader as the single source of transport ordering.[I]

## Sources

- `sdk/python/src/openai_codex/api.py`
- `sdk/python/src/openai_codex/client.py`
- `sdk/python/src/openai_codex/async_client.py`
- `sdk/python/src/openai_codex/_run.py`
- `sdk/python/src/openai_codex/_output.py`
- `sdk/python/src/openai_codex/__init__.py`
- `sdk/python/pyproject.toml`
- `sdk/python/src/openai_codex/_approval_mode.py`
- `sdk/python/src/openai_codex/_sandbox.py`
- `sdk/python/src/openai_codex/_initialize_metadata.py`
- `sdk/python/src/openai_codex/generated/v2_all.py`
- `sdk/python/scripts/update_sdk_artifacts.py`
- `sdk/python/tests/test_client_rpc_methods.py`

## 相关

- `sdk.py-inputs-errors` -> [Python inputs/errors](py-inputs-errors.md)
- `sdk.sdk-architecture` -> [SDK 架构对照](sdk-architecture.md)
