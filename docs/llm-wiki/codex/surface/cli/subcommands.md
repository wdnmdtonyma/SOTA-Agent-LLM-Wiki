---
id: cli.subcommands
title: CLI 子命令 catalog
kind: cli
tier: T1
source: [codex-rs/cli/src/main.rs, codex-rs/cli/src/queue_cmd.rs, codex-rs/cli/src/remote_control_cmd.rs, codex-rs/cli/src/doctor.rs, codex-rs/cli/src/doctor/disk.rs, codex-rs/cli/src/doctor/security.rs, codex-rs/cli/src/doctor/output.rs, codex-rs/cli/src/migrate_rollouts.rs, codex-rs/app-server-protocol/src/precomputed_exports.rs, codex-rs/cli/src/config_override_args.rs]
symbols: [MultitoolCli, Subcommand, AppServerCommand, AppServerSubcommand, DebugCommand, ExecServerCommand, RemoteControlCommand, FeatureToggles, FeaturesCli, DoctorCommand, MigrateRolloutsCommand, AgentsCommand, QueueCommand]
related: [spine.process-lifecycle, cli.global-flags, cli.exec-mode, surface.cli.external-agent-import, command.session-thread, config.skills-plugins-features, subsys.core.rollout-migration, subsys.platform.diagnostics]
evidence: explicit
status: verified
updated: c38deaad74
---

> CLI 子命令 catalog 覆盖当前 `codex` 根命令的 `Subcommand` enum：没有 subcommand 时进入 interactive TUI，有 subcommand 时由 `dispatch_cli()` 分派到 exec、auth、MCP **client** 管理、plugin、app-server、session 管理、sandbox、debug、features、doctor、数据迁移、agents、queue、hidden `tcp-tunnel` 等入口。[E: codex-rs/cli/src/main.rs:124][E: codex-rs/cli/src/main.rs:142][E: codex-rs/cli/src/main.rs:1129]

## 能回答的问题

- 当前 `codex` 根命令有哪些 top-level subcommand?
- 哪些 subcommand 有 alias、hidden 或平台条件编译?
- 根 `codex review` 与 `codex exec review` 的关系是什么?
- `--remote`、`--remote-auth-token-env` 和 root `--strict-config` 在哪些 subcommand 上被拒绝?
- `codex cloud` / `codex apply` 还存在吗?

## Catalog

`MultitoolCli` 挂载 config overrides、feature toggles、remote options、interactive TUI args 和 optional `Subcommand`。[E: codex-rs/cli/src/main.rs:124][E: codex-rs/cli/src/main.rs:126][E: codex-rs/cli/src/main.rs:129][E: codex-rs/cli/src/main.rs:132][E: codex-rs/cli/src/main.rs:135][E: codex-rs/cli/src/main.rs:138] 当前 `Subcommand` enum 有 **29** 个 top-level variant（含平台条件 `app` 与 hidden `TcpTunnel`）。`codex cloud`、`codex apply` 与 `stdio-to-uds` 子命令已删除，云端会话改用 `--cloud` flag；`codex mcp-server` 也不存在。[E: codex-rs/cli/src/main.rs:142][E: codex-rs/cli/src/main.rs:144][E: codex-rs/cli/src/main.rs:237]

| 命令 | enum variant | 门控 / alias | 分派语义与证据 | 定义位置 |
|---|---|---|---|---|
| 无 subcommand | `None` | 默认 interactive | prepend root config flags 后经 `launch_tui` 调用 `run_interactive_tui()`，传入 root remote options。[E: codex-rs/cli/src/main.rs:1219][E: codex-rs/cli/src/main.rs:2626] | `codex-rs/cli/src/main.rs:142` |
| `agents` | `Agents(AgentsCommand)` | 与无 subcommand 共用 interactive TUI | 打开 agent command center 浏览并切换 session；dispatch 设置 `agents_overview`，拒绝 initial prompt/images；连接远端时拒绝本地 provider/additional-directory 覆盖。[E: codex-rs/cli/src/main.rs:144][E: codex-rs/cli/src/main.rs:1226][E: codex-rs/cli/src/main.rs:1244][E: codex-rs/cli/src/main.rs:1247] | `codex-rs/cli/src/main.rs:144` |
| `tcp-tunnel` | `TcpTunnel(codex_tcp_tunnel::Args)` | hidden internal;拒绝 root `--strict-config` | 经 HTTP/3 CONNECT proxy 转发 SSH stdio 或本地 TCP socket；SSH 模式要求 ChatGPT OAuth 登录。[E: codex-rs/cli/src/main.rs:148][E: codex-rs/cli/src/main.rs:1256][E: codex-rs/cli/src/main.rs:1272] | `codex-rs/cli/src/main.rs:148` |
| `exec` | `Exec(ExecCli)` | alias `e`;接受 `--remote` 与 `--cloud` | 非交互执行；root `--remote` 被传给 exec（与 exec 自己的 endpoint 冲突时报错），继承 root shared options 与 config overrides 后调用 `codex_exec::run_main()`。[E: codex-rs/cli/src/main.rs:152][E: codex-rs/cli/src/main.rs:1289][E: codex-rs/cli/src/main.rs:1302][E: codex-rs/cli/src/main.rs:1189][E: codex-rs/cli/src/main.rs:1315] | `codex-rs/cli/src/main.rs:152` |
| `review` | `Review(ReviewCommand)` | 拒绝 root remote | exec review 的根级 wrapper；构造 `ExecCli`，设 `ExecCommand::Review`，再调用 `codex_exec::run_main()`。[E: codex-rs/cli/src/main.rs:155][E: codex-rs/cli/src/main.rs:1336] | `codex-rs/cli/src/main.rs:155` |
| `login` | `Login(LoginCommand)` | 拒绝 root remote | ChatGPT/device/API key/access token 登录与 `status`。[E: codex-rs/cli/src/main.rs:158][E: codex-rs/cli/src/main.rs:1822] | `codex-rs/cli/src/main.rs:158` |
| `git-credential` | `GitCredential(codex_cli::GitCredentialArgs)` | hidden;拒绝 root remote | 把现有 Codex 登录提供给 Git credential-helper 协议。[E: codex-rs/cli/src/main.rs:162][E: codex-rs/cli/src/main.rs:1817] | `codex-rs/cli/src/main.rs:162` |
| `logout` | `Logout(LogoutCommand)` | 拒绝 root remote | 删除已保存的认证凭据。[E: codex-rs/cli/src/main.rs:165][E: codex-rs/cli/src/main.rs:1866] | `codex-rs/cli/src/main.rs:165` |
| `mcp` | `Mcp(McpCli)` | 拒绝 root remote | 管理 **external** MCP servers（不是 Codex 自身的 MCP server）。[E: codex-rs/cli/src/main.rs:168][E: codex-rs/cli/src/main.rs:1346] | `codex-rs/cli/src/main.rs:168` |
| `plugin` | `Plugin(PluginCli)` | 拒绝 root remote | 管理 Codex plugins。[E: codex-rs/cli/src/main.rs:171][E: codex-rs/cli/src/main.rs:1358] | `codex-rs/cli/src/main.rs:171` |
| `app-server` | `AppServer(AppServerCommand)` | experimental | 不带 nested subcommand 时运行 app-server transport；nested 有 `daemon`、`proxy`、`generate-ts`、`generate-json-schema`、hidden `generate-internal-json-schema`。`--code-mode-host` 与 websocket auth args 挂在本命令上。[E: codex-rs/cli/src/main.rs:174][E: codex-rs/cli/src/main.rs:593][E: codex-rs/cli/src/main.rs:647][E: codex-rs/cli/src/main.rs:649][E: codex-rs/cli/src/main.rs:655][E: codex-rs/cli/src/main.rs:642] | `codex-rs/cli/src/main.rs:174` |
| `remote-control` | `RemoteControl(RemoteControlCommand)` | experimental;拒绝 root remote | 管理启用 remote control 的 app-server daemon；nested `start`/`stop`/`pair`。[E: codex-rs/cli/src/main.rs:177][E: codex-rs/cli/src/main.rs:1664][E: codex-rs/cli/src/remote_control_cmd.rs:61][E: codex-rs/cli/src/remote_control_cmd.rs:67] | `codex-rs/cli/src/main.rs:177` |
| `app` | `App(app_cmd::AppCommand)` | macOS/Windows only;拒绝 root remote | 启动 Desktop app，缺失时打开 installer。[E: codex-rs/cli/src/main.rs:181][E: codex-rs/cli/src/main.rs:1680] | `codex-rs/cli/src/main.rs:181` |
| `completion` | `Completion(CompletionCommand)` | 拒绝 root remote | 生成 shell completions。[E: codex-rs/cli/src/main.rs:184][E: codex-rs/cli/src/main.rs:1878] | `codex-rs/cli/src/main.rs:184` |
| `update` | `Update` | 拒绝 root remote | 更新 Codex；启用自动更新时也更新 managed background server。[E: codex-rs/cli/src/main.rs:190][E: codex-rs/cli/src/main.rs:1886] | `codex-rs/cli/src/main.rs:190` |
| `doctor` | `Doctor(DoctorCommand)` | 拒绝 root remote | 诊断本地安装、配置、认证和 runtime health。[E: codex-rs/cli/src/main.rs:193][E: codex-rs/cli/src/main.rs:1894] | `codex-rs/cli/src/main.rs:193` |
| `sandbox` | `Sandbox(SandboxCommand)` | OS-specific host sandbox;拒绝 root remote | `HostSandboxArgs` 在 macOS/Linux/Windows 分别为 Seatbelt/Linux sandbox/Windows sandbox command；nested `uninstall`，Windows 另解析 `sandbox setup`。[E: codex-rs/cli/src/main.rs:196][E: codex-rs/cli/src/main.rs:471][E: codex-rs/cli/src/main.rs:485][E: codex-rs/cli/src/main.rs:487][E: codex-rs/cli/src/main.rs:489][E: codex-rs/cli/src/main.rs:481][E: codex-rs/cli/src/main.rs:1945] | `codex-rs/cli/src/main.rs:196` |
| `debug` | `Debug(DebugCommand)` | 拒绝 root remote | `models`、`app-server`、`prompt-input` 和 hidden `trace-reduce`/`clear-memories`。[E: codex-rs/cli/src/main.rs:199][E: codex-rs/cli/src/main.rs:254][E: codex-rs/cli/src/main.rs:262][E: codex-rs/cli/src/main.rs:270] | `codex-rs/cli/src/main.rs:199` |
| `execpolicy` | `Execpolicy(ExecpolicyCommand)` | hidden;拒绝 root remote | execpolicy tooling。[E: codex-rs/cli/src/main.rs:203][E: codex-rs/cli/src/main.rs:516] | `codex-rs/cli/src/main.rs:203` |
| `resume` | `Resume(ResumeCommand)` | session wrapper;可带 remote options | 恢复 interactive session（默认 picker，`--last` 最近一条）。[E: codex-rs/cli/src/main.rs:206][E: codex-rs/cli/src/main.rs:1688] | `codex-rs/cli/src/main.rs:206` |
| `queue` | `Queue(QueueCommand)` | session wrapper;可带 remote options | 向已有 session 排队一条文本消息；要求 `--thread` 与非空 `--message`，可选 `--resume`；不支持 `--model`。[E: codex-rs/cli/src/main.rs:209][E: codex-rs/cli/src/main.rs:1726][E: codex-rs/cli/src/queue_cmd.rs:23][E: codex-rs/cli/src/queue_cmd.rs:27][E: codex-rs/cli/src/queue_cmd.rs:32][E: codex-rs/cli/src/queue_cmd.rs:97][E: codex-rs/cli/src/queue_cmd.rs:111] | `codex-rs/cli/src/main.rs:209` |
| `archive` | `Archive(SessionArchiveCommand)` | session wrapper;可带 remote options | 按 id 或 name 归档 saved session。[E: codex-rs/cli/src/main.rs:212][E: codex-rs/cli/src/main.rs:1713] | `codex-rs/cli/src/main.rs:212` |
| `delete` | `Delete(DeleteCommand)` | session wrapper | 永久删除 saved session；`--force` 影响确认策略。[E: codex-rs/cli/src/main.rs:215][E: codex-rs/cli/src/main.rs:1738] | `codex-rs/cli/src/main.rs:215` |
| `migrate-rollouts` | `MigrateRollouts(migrate_rollouts::MigrateRolloutsCommand)` | 拒绝 root remote | 检查或迁移 legacy local sessions 到 paginated thread history。[E: codex-rs/cli/src/main.rs:218][E: codex-rs/cli/src/main.rs:1752] | `codex-rs/cli/src/main.rs:218` |
| `migrate-nfs-db` | `MigrateNfsDb(migrate_nfs_db::MigrateNfsDbCommand)` | experimental;拒绝 root remote;接受 `--profile` | 把配置的 SQLite 数据库原地迁移到 DELETE journal mode。[E: codex-rs/cli/src/main.rs:221][E: codex-rs/cli/src/main.rs:1760] | `codex-rs/cli/src/main.rs:221` |
| `unarchive` | `Unarchive(SessionArchiveCommand)` | session wrapper;可带 remote options | 取消归档 saved session。[E: codex-rs/cli/src/main.rs:224][E: codex-rs/cli/src/main.rs:1773] | `codex-rs/cli/src/main.rs:224` |
| `fork` | `Fork(ForkCommand)` | session wrapper;可带 remote options | fork previous interactive session。[E: codex-rs/cli/src/main.rs:227][E: codex-rs/cli/src/main.rs:1786] | `codex-rs/cli/src/main.rs:227` |
| `responses-api-proxy` | `ResponsesApiProxy(ResponsesApiProxyArgs)` | hidden internal;拒绝 root remote | 运行 internal responses API proxy。[E: codex-rs/cli/src/main.rs:231][E: codex-rs/cli/src/main.rs:2029] | `codex-rs/cli/src/main.rs:231` |
| `exec-server` | `ExecServer(ExecServerCommand)` | experimental;拒绝 root remote | 运行 standalone exec-server service。[E: codex-rs/cli/src/main.rs:234][E: codex-rs/cli/src/main.rs:2038] | `codex-rs/cli/src/main.rs:234` |
| `features` | `Features(FeaturesCli)` | 拒绝 root remote | nested `list`、`enable <feature>`、`disable <feature>`；`enable` 受 feature policy 限制。[E: codex-rs/cli/src/main.rs:237][E: codex-rs/cli/src/main.rs:1066][E: codex-rs/cli/src/main.rs:2142] | `codex-rs/cli/src/main.rs:237` |

## 共性规则

`--enable`/`--disable` 在 dispatch 前转换成 `features.<name>=true/false` 追加到 root config overrides。[E: codex-rs/cli/src/main.rs:1037][E: codex-rs/cli/src/main.rs:1158][E: codex-rs/cli/src/config_override_args.rs:96]

多数非交互命令调用 `reject_remote_mode_for_subcommand()` 拒绝 root `--remote` 与 `--remote-auth-token-env`。[E: codex-rs/cli/src/main.rs:2415][E: codex-rs/cli/src/main.rs:2422] `exec`、`agents`、`resume`、`queue`、`fork` 和 session archive/delete/unarchive wrappers 改为合并 remote options。[E: codex-rs/cli/src/main.rs:1302]

root `--strict-config` 的可继承集合是 interactive、`agents`、exec、review、exec-server、resume/queue/archive/delete/unarchive/fork、doctor 和 root app-server；其余子命令被拒绝。[E: codex-rs/cli/src/main.rs:1219][E: codex-rs/cli/src/main.rs:2519][E: codex-rs/cli/src/main.rs:2520][E: codex-rs/cli/src/main.rs:2541]

root `--profile` 只允许用于 interactive、`agents`、exec、review、resume/queue/archive/delete/unarchive/fork、mcp、migrate-nfs-db、sandbox 和 `debug prompt-input`。[E: codex-rs/cli/src/main.rs:2107][E: codex-rs/cli/src/main.rs:2126][E: codex-rs/cli/src/main.rs:2129][E: codex-rs/cli/src/main.rs:2132]

## doctor 检查面

`codex doctor` 是 read-mostly：它不修复状态，只生成 redacted human/JSON 报告；overall Fail 以 exit 1 结束。[E: codex-rs/cli/src/doctor.rs:342][E: codex-rs/cli/src/doctor.rs:356] 当前固定检查包括：

- **disk**：`disk` 比较 `CODEX_HOME` 与 worktree 可用空间；低于 1 GiB Fail，低于 5 GiB Warning。[E: codex-rs/cli/src/doctor.rs:399][E: codex-rs/cli/src/doctor/disk.rs:12][E: codex-rs/cli/src/doctor/disk.rs:13][E: codex-rs/cli/src/doctor/disk.rs:15]
- **security / endpoint**：`endpoint protection` 探测 macOS/Windows endpoint protection 产品。[E: codex-rs/cli/src/doctor.rs:378]

## Sources

- `codex-rs/cli/src/main.rs`
- `codex-rs/cli/src/queue_cmd.rs`
- `codex-rs/cli/src/remote_control_cmd.rs`
- `codex-rs/cli/src/doctor.rs`
- `codex-rs/cli/src/doctor/disk.rs`
- `codex-rs/cli/src/doctor/security.rs`
- `codex-rs/cli/src/doctor/output.rs`
- `codex-rs/cli/src/migrate_rollouts.rs`
- `codex-rs/cli/src/config_override_args.rs`
- `codex-rs/app-server-protocol/src/precomputed_exports.rs`

## 相关

- [进程生命周期](../../spine/process-lifecycle.md) - 解释 `main()`、arg0 dispatch 与进程入口。
- [CLI 全局 flag](global-flags.md) - 覆盖 root option surface、shared flags、remote 和 config override。
- [exec 非交互模式](exec-mode.md) - 深入 `codex exec` 的 flags、resume/review 与事件循环。
- [从外部 agent 导入](external-agent-import.md) - `/import` 与 externalAgentConfig RPC 的迁移入口。
- [Code Mode runtime](../../subsystems/core/code-mode-runtime.md) - `--code-mode-host` 的 URL 校验、共享连接和 host transport。
