---
id: cli.exec-mode
title: exec 非交互模式
kind: cli
tier: T1
source: [codex-rs/exec/src/cli.rs, codex-rs/exec/src/lib.rs, codex-rs/exec/src/event_processor_with_jsonl_output.rs, codex-rs/exec/src/event_processor_with_human_output.rs, codex-rs/utils/cli/src/shared_options.rs, codex-rs/exec/src/launch_flags.rs, codex-rs/exec/src/conversation_options.rs, codex-rs/exec/src/remote.rs, codex-rs/exec/src/approval_warning.rs, codex-rs/utils/cli/src/cloud_options.rs]
symbols: [codex_exec::Cli, codex_exec::Command, ResumeArgs, ForkArgs, ReviewArgs, Color, codex_exec::run_main, run_exec_session, resolve_resume_thread_id, build_review_request, EventProcessorWithJsonOutput, EventProcessorWithHumanOutput]
related: [cli.subcommands, cli.global-flags, subsys.core.review-mode, rpc.overview, config.approval-sandbox]
evidence: explicit
status: verified
updated: c38deaad74
---

> `codex exec` 是 Codex 的非交互 CLI 模式：它解析 root prompt、`resume`/`fork`/`review` nested subcommands、JSONL/human 输出、session flags 和 shared model/sandbox/workdir flags，然后经 app-server client（默认 in-process，也可 `--remote` 或 `--cloud`）跑 user turn、fork 或 review。[E: codex-rs/exec/src/cli.rs:20][E: codex-rs/exec/src/cli.rs:226][E: codex-rs/exec/src/lib.rs:306][E: codex-rs/exec/src/lib.rs:985]

## 能回答的问题

- `codex exec` 有哪些专属 flags?
- `codex exec --json` 如何输出 JSONL?
- `codex exec resume --last <prompt>` 如何区分 session id 和 prompt?
- exec 模式如何通过 app-server API 启动 thread、turn 或 review?
- headless exec 的 approval/sandbox 默认与 interactive 有什么差异?
- persistent exec thread 如何请求 paginated history?

## Catalog

| flag / arg / 子命令 | 定义字段 | 类型 / 默认 | 语义与证据 | 定义位置 |
|---|---|---|---|---|
| `PROMPT` | `Cli::prompt` | optional positional | root initial instructions；有显式 prompt 且 stdin piped 时，stdin 追加为 `<stdin>` block，`-` 表示强制读 stdin。[E: codex-rs/exec/src/cli.rs:138][E: codex-rs/exec/src/lib.rs:3037] | `codex-rs/exec/src/cli.rs:138` |
| `resume` | `Command::Resume(ResumeArgs)` | nested subcommand | 恢复 previous session；解析到 thread id 后发 `thread/resume`，否则 fallback 到 `thread/start`。[E: codex-rs/exec/src/cli.rs:229][E: codex-rs/exec/src/lib.rs:2496][E: codex-rs/exec/src/lib.rs:1257] | `codex-rs/exec/src/cli.rs:229` |
| `fork` | `Command::Fork(ForkArgs)` | nested subcommand | fork previous session 到新 thread；发 `thread/fork`。无 prompt 时可以只 fork。[E: codex-rs/exec/src/cli.rs:232][E: codex-rs/exec/src/lib.rs:1330][E: codex-rs/exec/src/lib.rs:1132] | `codex-rs/exec/src/cli.rs:232` |
| `review` | `Command::Review(ReviewArgs)` | nested subcommand | 非交互 code review；先构造 `ReviewRequest`，再发送 `review/start`。[E: codex-rs/exec/src/cli.rs:236][E: codex-rs/exec/src/lib.rs:3050][E: codex-rs/exec/src/lib.rs:1551] | `codex-rs/exec/src/cli.rs:236` |
| `--strict-config` | `Cli::strict_config` | bool global false | config.toml 含当前版本不认识字段时出错。[E: codex-rs/exec/src/cli.rs:65][E: codex-rs/exec/src/lib.rs:727] | `codex-rs/exec/src/cli.rs:65` |
| `--thread-source SOURCE` | `Cli::thread_source` | optional `ThreadSource` | 给新创建或 fork 的 thread 标记 source classification。[E: codex-rs/exec/src/cli.rs:72][E: codex-rs/exec/src/lib.rs:1922] | `codex-rs/exec/src/cli.rs:72` |
| shared flags | `Cli::shared` | flatten `ExecSharedCliOptions` | 继承 `SharedCliOptions` 的 image/model/oss/profile/sandbox/approve-for-me/dangerous-bypass/hook-trust/cwd/worktree/add-dir。[E: codex-rs/exec/src/cli.rs:68][E: codex-rs/exec/src/lib.rs:374] | `codex-rs/exec/src/cli.rs:68` |
| `--worktree` | `SharedCliOptions::worktree` | bool false | 在新建的 managed Git worktree 中运行；与 `--ephemeral`、`--ignore-user-config`、`resume`、`review` 互斥，且要求本地执行。[E: codex-rs/utils/cli/src/shared_options.rs:76][E: codex-rs/exec/src/lib.rs:395][E: codex-rs/exec/src/lib.rs:399][E: codex-rs/exec/src/lib.rs:472] | `codex-rs/utils/cli/src/shared_options.rs:76` |
| `--skip-git-repo-check` | `Cli::skip_git_repo_check` | bool global false | 允许在非 Git 目录运行；未设置且不是 dangerous bypass 时，找不到 repo root 就退出。[E: codex-rs/exec/src/cli.rs:81][E: codex-rs/exec/src/lib.rs:1159] | `codex-rs/exec/src/cli.rs:81` |
| `--trust` | `Cli::trust` | bool global false | 为当前项目和后续 chat 持久化 trust（含 sandbox 外的 MCP command），即使 `--ephemeral` 也持久化；不覆盖显式 untrusted 项目。[E: codex-rs/exec/src/cli.rs:86][E: codex-rs/exec/src/lib.rs:639] | `codex-rs/exec/src/cli.rs:86` |
| `--ephemeral` | `Cli::ephemeral` | bool global false | 不持久化 session 文件。[E: codex-rs/exec/src/cli.rs:90][E: codex-rs/exec/src/lib.rs:717][E: codex-rs/exec/src/lib.rs:1919] | `codex-rs/exec/src/cli.rs:90` |
| `--ignore-user-config` | `Cli::ignore_user_config` | bool global false | 不加载 `$CODEX_HOME/config.toml`；写入 loader overrides。[E: codex-rs/exec/src/cli.rs:94][E: codex-rs/exec/src/lib.rs:463] | `codex-rs/exec/src/cli.rs:94` |
| `--ignore-rules` | `Cli::ignore_rules` | bool global false | 不加载 user/project execpolicy `.rules`。[E: codex-rs/exec/src/cli.rs:98][E: codex-rs/exec/src/lib.rs:464] | `codex-rs/exec/src/cli.rs:98` |
| `--approve-for-me` / hidden `--not-so-yolo` | `SharedCliOptions::auto_review` | bool false | 注入 `approvals_reviewer="auto_review"` 等 config overrides（on-request + workspace-write）；与 `--sandbox`/dangerous bypass 冲突。[E: codex-rs/utils/cli/src/shared_options.rs:49][E: codex-rs/utils/cli/src/shared_options.rs:52][E: codex-rs/exec/src/lib.rs:373] | `codex-rs/utils/cli/src/shared_options.rs:49` |
| `--approvals-reviewer user\|auto-review` | `PromptOptions::approvals_reviewer` | optional string | 选择 on-request/granular approval 的 reviewer，仅限本地 prompt/resume/fork；resume 会保存。[E: codex-rs/exec/src/launch_flags.rs:32][E: codex-rs/exec/src/launch_flags.rs:74] | `codex-rs/exec/src/launch_flags.rs:32` |
| `--web-search disabled\|cached\|indexed\|live` | `PromptOptions::web_search` | optional string | 本地 exec 的内置 web search mode。[E: codex-rs/exec/src/launch_flags.rs:28] | `codex-rs/exec/src/launch_flags.rs:28` |
| `--subagents` / `--no-subagents` | `ExecLaunchFlags` | bool false | 为新的本地 thread 默认开启或关闭 subagent tools。[E: codex-rs/exec/src/launch_flags.rs:14][E: codex-rs/exec/src/launch_flags.rs:21] | `codex-rs/exec/src/launch_flags.rs:8` |
| `--read-memories` / `--no-read-memories` | `MemoryOptions` | bool false | 新的本地 prompt 或 review 是否读取 saved memories。[E: codex-rs/exec/src/conversation_options.rs:34][E: codex-rs/exec/src/conversation_options.rs:38] | `codex-rs/exec/src/conversation_options.rs:31` |
| `--effort` / `--reasoning-summary` / `--verbosity` | `ConversationOptions` | optional | conversation 的 reasoning effort、reasoning summary 与 response detail。[E: codex-rs/exec/src/conversation_options.rs:12][E: codex-rs/exec/src/conversation_options.rs:16][E: codex-rs/exec/src/conversation_options.rs:20] | `codex-rs/exec/src/conversation_options.rs:9` |
| `--service-tier TIER` | `NewConversationOptions::service_tier` | optional non-empty string | 为新的本地 prompt、fork 或 review 请求 service tier。[E: codex-rs/exec/src/conversation_options.rs:27] | `codex-rs/exec/src/conversation_options.rs:24` |
| `--cyber-access-program` | `Cli::cyber_access_program` | `standard`/`daybreak_blue`/`daybreak_red` | experimental，仅 OpenAI provider；review 不支持，fork 需要 prompt。[E: codex-rs/exec/src/cli.rs:77][E: codex-rs/exec/src/lib.rs:364] | `codex-rs/exec/src/cli.rs:77` |
| `--cloud` / `--env ENV_ID` | `Cli::cloud` (`CloudOptions`) | bool / optional id | 在 Codex Cloud 打开 session；`--env` 需要 `--cloud`，不能与本地 provider/profile/权限/worktree 选项组合。[E: codex-rs/utils/cli/src/cloud_options.rs:11][E: codex-rs/utils/cli/src/cloud_options.rs:15][E: codex-rs/utils/cli/src/cloud_options.rs:51][E: codex-rs/exec/src/remote.rs:117] | `codex-rs/utils/cli/src/cloud_options.rs:8` |
| `--remote ADDR` / `--remote-auth-token-env ENV_VAR` | `Cli::remote`, `Cli::remote_auth_token_env` | optional | 连接到已有 app-server，改走 `remote::run`。[E: codex-rs/exec/src/cli.rs:52][E: codex-rs/exec/src/cli.rs:61][E: codex-rs/exec/src/lib.rs:315] | `codex-rs/exec/src/cli.rs:52` |
| `--output-schema FILE` | `Cli::output_schema` | optional path global | 读取 JSON Schema 并放入 `TurnStartParams.output_schema`；`review` 子命令不支持。[E: codex-rs/exec/src/cli.rs:103][E: codex-rs/exec/src/lib.rs:355] | `codex-rs/exec/src/cli.rs:103` |
| `--color always\|never\|auto` | `Cli::color` | enum default `auto` | 控制 ANSI 输出；`auto` 检测 stdout/stderr support。[E: codex-rs/exec/src/cli.rs:114][E: codex-rs/exec/src/cli.rs:417][E: codex-rs/exec/src/lib.rs:411] | `codex-rs/exec/src/cli.rs:114` |
| `--json` / `--experimental-json` | `Cli::json` | bool global false | 选择 JSONL event processor；`emit()` 把每个 `ThreadEvent` 序列化为一行写到 stdout。[E: codex-rs/exec/src/cli.rs:123][E: codex-rs/exec/src/lib.rs:1024][E: codex-rs/exec/src/event_processor_with_jsonl_output.rs:140][E: codex-rs/exec/src/event_processor_with_jsonl_output.rs:148] | `codex-rs/exec/src/cli.rs:123` |
| `-o, --output-last-message FILE` | `Cli::last_message_file` | optional path global | json/human processors 都接收该路径；启动 agent 前先绑定输出文件。[E: codex-rs/exec/src/cli.rs:132][E: codex-rs/exec/src/lib.rs:1171] | `codex-rs/exec/src/cli.rs:132` |
| `resume SESSION_ID [PROMPT]` | `ResumeArgs::session_id`, `ResumeArgs::prompt` | optional strings | 第一个 positional 是 session id 或 thread name，第二个是 resumed prompt。[E: codex-rs/exec/src/cli.rs:283][E: codex-rs/exec/src/cli.rs:307] | `codex-rs/exec/src/cli.rs:283` |
| `resume --last` | `ResumeArgs::last` | bool false | 按 updated time 选最近一条 thread。[E: codex-rs/exec/src/cli.rs:287][E: codex-rs/exec/src/lib.rs:2504] | `codex-rs/exec/src/cli.rs:287` |
| `resume --all` | `ResumeArgs::all` | bool false | 禁用 cwd filtering。[E: codex-rs/exec/src/cli.rs:291] | `codex-rs/exec/src/cli.rs:291` |
| `resume -i, --image FILE` | `ResumeArgs::images` | image path list | resume prompt 的 images。[E: codex-rs/exec/src/cli.rs:301] | `codex-rs/exec/src/cli.rs:301` |
| `resume --last PROMPT` | `ResumeArgsRaw` -> `ResumeArgs` | conditional reinterpretation | `--last` 且没有第二个 positional 时，raw `session_id` 被重新解释为 prompt。[E: codex-rs/exec/src/cli.rs:337][E: codex-rs/exec/src/cli.rs:338] | `codex-rs/exec/src/cli.rs:333` |
| `fork SESSION_ID [PROMPT]` | `ForkArgs::session_id`, `ForkArgs::prompt` | required id, optional prompt | fork 指定 session；prompt/images 在 fork 后作为 user turn。[E: codex-rs/exec/src/cli.rs:254][E: codex-rs/exec/src/lib.rs:1104] | `codex-rs/exec/src/cli.rs:245` |
| `review --uncommitted` | `ReviewArgs::uncommitted` | bool false | review staged、unstaged、untracked changes；与 base/commit/prompt 冲突。[E: codex-rs/exec/src/cli.rs:388][E: codex-rs/exec/src/lib.rs:3052] | `codex-rs/exec/src/cli.rs:388` |
| `review --base BRANCH` | `ReviewArgs::base` | optional string | review 相对 base branch 的 changes。[E: codex-rs/exec/src/cli.rs:396][E: codex-rs/exec/src/lib.rs:3054] | `codex-rs/exec/src/cli.rs:396` |
| `review --commit SHA` / `--title TITLE` | `ReviewArgs::commit`, `commit_title` | optional string | review 指定 commit；`--title` 要求 `--commit`。[E: codex-rs/exec/src/cli.rs:404][E: codex-rs/exec/src/cli.rs:408][E: codex-rs/exec/src/lib.rs:3056] | `codex-rs/exec/src/cli.rs:404` |
| `review PROMPT` | `ReviewArgs::prompt` | optional positional | 自定义 review instructions；`-` 从 stdin 读，空 prompt 报错。[E: codex-rs/exec/src/cli.rs:412][E: codex-rs/exec/src/lib.rs:3063] | `codex-rs/exec/src/cli.rs:412` |

## 控制流

`run_main()` 先应用 launch/conversation flags、校验 cloud 组合；`--remote` 端点存在时直接进入 `remote::run`，否则解构 flags 并构造 `ConfigOverrides`、加载 config。[E: codex-rs/exec/src/lib.rs:306][E: codex-rs/exec/src/lib.rs:307][E: codex-rs/exec/src/lib.rs:310][E: codex-rs/exec/src/lib.rs:315][E: codex-rs/exec/src/lib.rs:692] `--cloud` 在 config 加载后走 `remote::run_cloud`。[E: codex-rs/exec/src/lib.rs:789]

exec 不再无条件把 approval policy 设为 `never`：`ConfigOverrides.approval_policy` 只在 dangerous bypass 时为 `AskForApproval::Never`，其余沿用配置。[E: codex-rs/exec/src/lib.rs:696] 当线程的 reviewer 是人且 policy 不是 `never` 时，exec 向 stderr 打 warning，并对收到的 approval request 直接 reject；MCP elicitation 自动 cancel。[E: codex-rs/exec/src/approval_warning.rs:13][E: codex-rs/exec/src/approval_warning.rs:18][E: codex-rs/exec/src/lib.rs:2733][E: codex-rs/exec/src/lib.rs:2757][E: codex-rs/exec/src/lib.rs:2744]

`run_exec_session()` 根据 `--json` 选择 `EventProcessorWithJsonOutput` 或 human processor，再把 command 归一成 `InitialOperation::Review`、`InitialOperation::UserTurn` 或 `InitialOperation::ForkOnly`。[E: codex-rs/exec/src/lib.rs:985][E: codex-rs/exec/src/lib.rs:1024][E: codex-rs/exec/src/lib.rs:1070][E: codex-rs/exec/src/lib.rs:1132]

本地路径启动 `InProcessAppServerClient`；resume 走 `thread/resume`，fork 走 `thread/fork`，否则 `thread/start`；随后 user turn 发 `turn/start`，review 发 `review/start`。内置 OpenAI provider 且确认未登录时，user turn/review 在启动 thread 前报错退出。[E: codex-rs/exec/src/lib.rs:1179][E: codex-rs/exec/src/lib.rs:1257][E: codex-rs/exec/src/lib.rs:1330][E: codex-rs/exec/src/lib.rs:1874][E: codex-rs/exec/src/lib.rs:1495][E: codex-rs/exec/src/lib.rs:1551][E: codex-rs/exec/src/lib.rs:1204]

非 ephemeral 的 `thread/start` 默认请求 `history_mode: Paginated`；若 app-server 返回 `paginated threads require thread/turns/list and thread/items/list support`，exec 清掉 `history_mode` 重试。[E: codex-rs/exec/src/lib.rs:1921][E: codex-rs/exec/src/lib.rs:1892][E: codex-rs/exec/src/lib.rs:1894]

新 thread 总是把 resolved `config.approvals_reviewer` 传入 `thread/start`。[E: codex-rs/exec/src/lib.rs:1915] resume/fork 通过 `inherited_thread_permissions()` 继承保存的 approvals，仅在显式请求时覆盖。[E: codex-rs/exec/src/lib.rs:1957]

Ctrl+C（Unix 上还包括 terminate signal）触发 `turn/interrupt`。[E: codex-rs/exec/src/lib.rs:1445][E: codex-rs/exec/src/lib.rs:1671]

## Sources

- `codex-rs/exec/src/cli.rs`
- `codex-rs/exec/src/lib.rs`
- `codex-rs/exec/src/event_processor_with_jsonl_output.rs`
- `codex-rs/exec/src/event_processor_with_human_output.rs`
- `codex-rs/utils/cli/src/shared_options.rs`
- `codex-rs/exec/src/launch_flags.rs`
- `codex-rs/exec/src/conversation_options.rs`
- `codex-rs/exec/src/remote.rs`
- `codex-rs/exec/src/approval_warning.rs`
- `codex-rs/utils/cli/src/cloud_options.rs`

## 相关

- [CLI 子命令 catalog](subcommands.md) - 覆盖 `codex exec` 如何从 root dispatch 进入。
- [CLI 全局 flag](global-flags.md) - 覆盖 exec 继承的 shared flags。
- [Review mode](../../subsystems/core/review-mode.md) - 解释 review task 的 core 语义。
