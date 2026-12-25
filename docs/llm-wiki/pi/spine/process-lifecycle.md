---
id: spine.process-lifecycle
title: 进程生命周期(argv→mode→session)
kind: flow
tier: T0
pkg: coding-agent
source:
  - packages/coding-agent/src/main.ts
  - packages/coding-agent/src/cli.ts
  - packages/coding-agent/src/cli/setup.ts
  - packages/coding-agent/src/cli/args.ts
  - packages/coding-agent/src/cli/auth-command.ts
  - packages/coding-agent/src/cli/auth-login.ts
  - packages/coding-agent/src/cli/auth-logout.ts
  - packages/coding-agent/src/bun/cli.ts
  - packages/coding-agent/src/core/session-manager.ts
  - packages/coding-agent/src/extensions/mcp/cli.lazy.ts
  - packages/coding-agent/src/extensions/mcp/cli.ts
  - packages/coding-agent/src/core/agent-session-services.ts
  - packages/coding-agent/src/package-manager-cli.ts
symbols: [main, parseArgs, resolveAppMode, runAuthCommand, runAuthLogin, runAuthLogout, runMcpCommand, loadMcpCommand, cleanupManagedInstall]
related: [spine.overview, surface.cli.overview, surface.modes.interactive, surface.modes.rpc, surface.sessions.management, surface.mcp.overview]
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `spine.process-lifecycle` 描述 `pi-coding-agent` 从 shell `argv` 进入进程、应用 `--agent-dir`、处理子命令（`auth login|logout|check|print-*`、package/config、`mcp`）、解析 CLI、选择 app mode、绑定 session/runtime，最后进入 interactive / RPC / print 的真实生命周期。`pi auth` 与 `pi mcp` 是 `parseArgs` 之前的独立 short-circuit，不创建 `AgentSession`。

```mermaid
flowchart TD
  Shell["shell argv"] --> Bun{"Bun packaged CLI?"}
  Bun -->|yes| BunShim["bun/cli.ts: sandbox-env-setup + runtime-setup"]
  Bun -->|no| NodeCli["cli.ts"]
  BunShim --> NodeCli
  NodeCli --> Setup["setupCli()"]
  Setup --> Main["main(cliArgs)"]
  Main --> AgentDir["applyAgentDirArg(--agent-dir) + takeProgramResumeToken() + setThemeJsonValidator()"]
  AgentDir --> Ext["builtInExtensions + inline factories + offline env"]
  Ext --> Auth{"runAuthCommand?"}
  Auth -->|yes| AuthExit["auth login / logout / check / print-api-key / print-bearer-token"]
  Auth -->|no| Bootstrap["cleanupManagedInstall + bootstrap settings/httpProxy"]
  Bootstrap --> Early["package/config commands"]
  Early --> Mcp{"args[0] === 'mcp'?"}
  Mcp -->|yes| McpExit["loadMcpCommand → runMcpCommand; return"]
  Mcp -->|no| Parse["parseArgs(args) (+ resumeFlags, getToolListError)"]
  Parse --> Diag{"error diagnostics?"}
  Diag -->|yes| Exit1["process.exit(1)"]
  Diag -->|no| Meta{"--version / --export?"}
  Meta -->|yes| MetaExit["print version or exportFromFile"]
  Meta -->|no| Mode["resolveAppMode(parsed, stdin.isTTY, stdout.isTTY)"]
  Mode --> Session["createSessionManager(parsed, cwd, sessionDir, settings)"]
  Session --> RuntimeFactory["createRuntime(): trust/settings/resources(--no-mcp)/model/tool options"]
  RuntimeFactory --> HelpList{"--help / --list-models?"}
  HelpList -->|yes| HelpExit["printHelp or listModels; process.exit(0)"]
  HelpList -->|no| Runtime["createAgentSessionRuntime(createRuntime, session cwd)"]
  Runtime --> Input["stdin + @files + messages => initialMessage/images"]
  Input --> Dispatch{"appMode"}
  Dispatch -->|rpc| Rpc["runRpcMode(runtime)"]
  Dispatch -->|interactive| Interactive["new InteractiveMode(..., programResumeToken, programResumeFlags).run()"]
  Dispatch -->|print/json| Print["runPrintMode(runtime, output mode)"]
```

## 能回答的问题

- `pi` 命令从 `process.argv` 到 `main(cliArgs)` 经过哪些入口文件？`--agent-dir` 为什么最先解析？
- `pi auth login|logout|check|print-*` 与 `pi mcp` 在哪个入口拦截，为什么不走 `AgentSession`？
- `parseArgs` 如何把普通消息、`@file`、`resumeFlags`（OSC 7577）、`--no-mcp`、内置 flag 和扩展未知 flag 分流？
- `resolveAppMode` 如何在 `rpc`、`json`、`print`、`interactive` 之间做优先级判断？
- 为什么 `--help` / `--list-models` 在 `createRuntime` 内提前退出，而不是在创建完整 session 之后？
- session manager 如何在 mode dispatch 之前被创建、恢复、fork，`SessionManager._persist()` 又在何时真正落盘？
- Bun CLI 与 Node CLI 的生命周期差别在哪里？

## 入口启动 argv

Node 入口 `packages/coding-agent/src/cli.ts` 只做两件事：`setupCli()`，然后 `main(process.argv.slice(2))`。[E: packages/coding-agent/src/cli.ts:5] [E: packages/coding-agent/src/cli.ts:6] `process.title`、`PI_CODING_AGENT="true"`、`AI_AGENT="pi"`、吞掉 `process.emitWarning` 与默认 HTTP dispatcher 都在 `cli/setup.ts`。[E: packages/coding-agent/src/cli/setup.ts:5] [E: packages/coding-agent/src/cli/setup.ts:6] [E: packages/coding-agent/src/cli/setup.ts:7] [E: packages/coding-agent/src/cli/setup.ts:8] [E: packages/coding-agent/src/cli/setup.ts:12]

Bun 打包入口 `packages/coding-agent/src/bun/cli.ts` 静态 import `./sandbox-env-setup.ts`、`./runtime-setup.ts` 和 `../cli.ts`，随后仍走 `setupCli()` + `main(process.argv.slice(2))`。[E: packages/coding-agent/src/bun/cli.ts:2] [E: packages/coding-agent/src/bun/cli.ts:3] [E: packages/coding-agent/src/bun/cli.ts:4]

## main(cliArgs) 的早期分叉

`main(cliArgs)` 重置 timings 后，第一件事是 `applyAgentDirArg(cliArgs)`：在读取任何 agent dir 与识别子命令前处理 `--agent-dir <dir>`，使该 flag 对 `auth` / `package` / `config` / `mcp` 与常规会话同样生效。[E: packages/coding-agent/src/main.ts:606] [E: packages/coding-agent/src/main.ts:607] [E: packages/coding-agent/src/main.ts:610] [E: packages/coding-agent/src/main.ts:615] 紧接着 `takeProgramResumeToken()` 在启动子进程前取走 OSC 7577 恢复令牌，`setThemeJsonValidator(validateThemeJson)` 启用主题 JSON 校验，再展开 `builtInExtensions` 与 `options.extensionFactories`，并把 `--offline` / `PI_OFFLINE` 归一为 `PI_OFFLINE=1` 与 `PI_SKIP_VERSION_CHECK=1`。[E: packages/coding-agent/src/main.ts:619] [E: packages/coding-agent/src/main.ts:621] [E: packages/coding-agent/src/main.ts:622] [E: packages/coding-agent/src/main.ts:623] [E: packages/coding-agent/src/main.ts:625] [E: packages/coding-agent/src/main.ts:626]

`runAuthCommand(args)` 是最早的子命令拦截：`args[0] === "auth"` 时除 `check` / `print-api-key` / `print-bearer-token` 外，还直接分派 `auth login <provider>`（`runAuthLogin`）与 `auth logout <provider>`（`runAuthLogout`），均不创建 `AgentSession`。[E: packages/coding-agent/src/main.ts:629] [E: packages/coding-agent/src/main.ts:166] [E: packages/coding-agent/src/main.ts:173] [E: packages/coding-agent/src/main.ts:177] [E: packages/coding-agent/src/cli/auth-command.ts:72] [E: packages/coding-agent/src/cli/auth-login.ts:36] [E: packages/coding-agent/src/cli/auth-logout.ts:21] `auth check` 要求 `--provider` 或 `--model`，默认刷新过期 OAuth，`--no-refresh` 改用 `ReadOnlyAuthStorage`；`--json` 输出 JSON，否则打印 credential 或 `ready` / `not_ready` / `invalid`，退出码 0/1/2。[E: packages/coding-agent/src/cli/auth-command.ts:122] [E: packages/coding-agent/src/main.ts:222] [E: packages/coding-agent/src/main.ts:244]

auth 之后、`package/config` 之前，`main` 在 win32 清理 self-update quarantine，调用 `cleanupManagedInstall()`（按 `getActiveManagedInstallRoot()` 加锁清理 staging 目录），再用 startup cwd 创建 `projectTrusted: false` 的 bootstrap `SettingsManager` 应用 `httpProxy` 与 HTTP dispatcher。[E: packages/coding-agent/src/main.ts:633] [E: packages/coding-agent/src/main.ts:636] [E: packages/coding-agent/src/main.ts:650] [E: packages/coding-agent/src/main.ts:651] [E: packages/coding-agent/src/main.ts:652] [E: packages/coding-agent/src/package-manager-cli.ts:201]

随后 `handlePackageCommand(args, ...)`（成功且为 win32 `update` 时自然排空退出以避开 Node fetch 断言）与 `handleConfigCommand(args, ...)` 先行处理包管理与配置 TUI。[E: packages/coding-agent/src/main.ts:655] [E: packages/coding-agent/src/main.ts:664] [E: packages/coding-agent/src/main.ts:668]

`args[0] === "mcp"` 是下一个 short-circuit：懒加载 `extensions/mcp/cli.ts`，把 `args.slice(1)` 交给 `runMcpCommand`，退出码写入 `process.exitCode` 后 `return`，不调用 `parseArgs` 也不创建 session/runtime。[E: packages/coding-agent/src/main.ts:672] [E: packages/coding-agent/src/main.ts:673] [E: packages/coding-agent/src/main.ts:674] [E: packages/coding-agent/src/extensions/mcp/cli.lazy.ts:2] [E: packages/coding-agent/src/extensions/mcp/cli.ts:225]

## parseArgs 的输入模型

`parseArgs(args)` 初始化 `messages`、`fileArgs`、`unknownFlags`、`resumeFlags` 和 `diagnostics` 后线性扫描 argv。[E: packages/coding-agent/src/cli/args.ts:114] [E: packages/coding-agent/src/cli/args.ts:116] [E: packages/coding-agent/src/cli/args.ts:117] [E: packages/coding-agent/src/cli/args.ts:118] [E: packages/coding-agent/src/cli/args.ts:119] [E: packages/coding-agent/src/cli/args.ts:120]

`--mode` 只接受 `text`、`json`、`rpc`；缺值或非法值会产生 error diagnostic，随后 `main` 直接 `process.exit(1)`。[E: packages/coding-agent/src/cli/args.ts:140] [E: packages/coding-agent/src/cli/args.ts:143] [E: packages/coding-agent/src/cli/args.ts:147] [E: packages/coding-agent/src/cli/args.ts:150] [E: packages/coding-agent/src/main.ts:678] [E: packages/coding-agent/src/main.ts:679] [E: packages/coding-agent/src/main.ts:684] [E: packages/coding-agent/src/main.ts:685] `--tools` / `-t` 会通过 `getToolListError()` 校验 `*` 通配与 `+name`/`-name` 语法；`--no-mcp` 写入 `Args.noMcp`；`--print` / `-p`、`--use-theme`、`--tui-mode`（`regular` / `fullscreen`）均在此解析。[E: packages/coding-agent/src/cli/args.ts:221] [E: packages/coding-agent/src/cli/args.ts:222] [E: packages/coding-agent/src/cli/args.ts:235] [E: packages/coding-agent/src/cli/args.ts:246] [E: packages/coding-agent/src/cli/args.ts:249] [E: packages/coding-agent/src/cli/args.ts:251] [E: packages/coding-agent/src/cli/args.ts:269] [E: packages/coding-agent/src/cli/args.ts:271] [E: packages/coding-agent/src/cli/args.ts:275] [E: packages/coding-agent/src/cli/args.ts:280]

限制与资源类参数（如 `--tools`、`--exclude-tools`、`--no-mcp`、`--extension`、`--models` 等）按原样记入 `resumeFlags`，供终端 OSC 7577 恢复命令复现权限边界。[E: packages/coding-agent/src/cli/args.ts:63] [E: packages/coding-agent/src/cli/args.ts:94] [E: packages/coding-agent/src/cli/args.ts:111] `@` 开头参数进 `fileArgs`，普通非 flag 参数进 `messages`，未知长 flag 进 `unknownFlags`（供扩展 flag 消费）。[E: packages/coding-agent/src/cli/args.ts:291] [E: packages/coding-agent/src/cli/args.ts:292] [E: packages/coding-agent/src/cli/args.ts:293] [E: packages/coding-agent/src/cli/args.ts:296] [E: packages/coding-agent/src/cli/args.ts:301] [E: packages/coding-agent/src/cli/args.ts:304] [E: packages/coding-agent/src/cli/args.ts:309] [E: packages/coding-agent/src/cli/args.ts:310]

无 error diagnostic 时，`--version/-v` 打印 `VERSION` 并退出；`--export` 调用 `exportFromFile` 并退出。[E: packages/coding-agent/src/main.ts:690] [E: packages/coding-agent/src/main.ts:692] [E: packages/coding-agent/src/main.ts:695] [E: packages/coding-agent/src/main.ts:699]

## resolveAppMode 模式选择

`resolveAppMode(parsed, stdinIsTTY, stdoutIsTTY)` 优先级：`--mode rpc` > `--mode json` > `--print` 或任一 stdio 非 TTY（进入 `print`）> `interactive`。[E: packages/coding-agent/src/main.ts:110] [E: packages/coding-agent/src/main.ts:111] [E: packages/coding-agent/src/main.ts:114] [E: packages/coding-agent/src/main.ts:117] [E: packages/coding-agent/src/main.ts:120] `toPrintOutputMode` 把 `json` 映射为 print mode 的 `"json"` 输出，其余非 RPC mode 映射为 `"text"`。[E: packages/coding-agent/src/main.ts:123] [E: packages/coding-agent/src/main.ts:124] [E: packages/coding-agent/src/main.ts:1087]

非 interactive 且非纯 metadata 命令（`--help` / `--list-models`）时接管 stdout；RPC mode 禁止 `@file` 参数。[E: packages/coding-agent/src/main.ts:709] [E: packages/coding-agent/src/main.ts:710] [E: packages/coding-agent/src/main.ts:712] [E: packages/coding-agent/src/main.ts:715] [E: packages/coding-agent/src/main.ts:716] [E: packages/coding-agent/src/main.ts:717] [E: packages/coding-agent/src/main.ts:127] [E: packages/coding-agent/src/main.ts:128]

## session 选择与 cwd 固定

`main` 校验 `--fork` / `--session-id` 互斥、执行迁移、建立 startup settings manager（interactive 下可触发 first-time setup 并应用 `--use-theme` override），再解析 `sessionDir` 并调用 `createSessionManager()`。[E: packages/coding-agent/src/main.ts:720] [E: packages/coding-agent/src/main.ts:721] [E: packages/coding-agent/src/main.ts:724] [E: packages/coding-agent/src/main.ts:727] [E: packages/coding-agent/src/main.ts:732] [E: packages/coding-agent/src/main.ts:737] [E: packages/coding-agent/src/main.ts:738] [E: packages/coding-agent/src/main.ts:746] [E: packages/coding-agent/src/main.ts:751]

`createSessionManager` 对 `--no-session` / `--help` / `--list-models` 使用 in-memory session；持久分支按 `--fork` > `--session` > `--resume` > `--continue` > `--session-id` > `SessionManager.create()` 构造。[E: packages/coding-agent/src/main.ts:400] [E: packages/coding-agent/src/main.ts:406] [E: packages/coding-agent/src/main.ts:410] [E: packages/coding-agent/src/main.ts:433] [E: packages/coding-agent/src/main.ts:457] [E: packages/coding-agent/src/main.ts:474] [E: packages/coding-agent/src/main.ts:478] [E: packages/coding-agent/src/main.ts:490] `SessionManager.open(path)` 未传 `sessionDir` 时新会话落到 session cwd 的默认目录，配合 `getCustomSessionDir()` 与 `usesDefaultSessionDir()` 区分自定义目录。[E: packages/coding-agent/src/core/session-manager.ts:1816] [E: packages/coding-agent/src/core/session-manager.ts:1173] [E: packages/coding-agent/src/core/session-manager.ts:1178] 新持久会话此时不写盘；`SessionManager._persist()` 等出现 user 或 assistant 消息才 `openSync(..., "wx")`（`#10000`）。[E: packages/coding-agent/src/core/session-manager.ts:1196] [E: packages/coding-agent/src/core/session-manager.ts:1202] [E: packages/coding-agent/src/core/session-manager.ts:1206] [E: packages/coding-agent/src/core/session-manager.ts:1208]

恢复的 session 若缺失 cwd，interactive 弹窗让用户选 continue / fork，非 interactive 打印 `MissingSessionCwdError` 并退出。[E: packages/coding-agent/src/main.ts:752] [E: packages/coding-agent/src/main.ts:754] [E: packages/coding-agent/src/main.ts:773] [E: packages/coding-agent/src/main.ts:774]

## runtime 与 AgentSession 装配

`createRuntime` 闭包解析 project trust 后调用 `createAgentSessionServices()`（缺省 `ModelRuntime.create({ authPath: join(agentDir, "auth.json"), modelsPath: join(agentDir, "models.json"), signal })`），并把 `--no-mcp` 转为 `disabledBuiltinExtensions: parsed.noMcp ? ["mcp"] : undefined` 传给 `ResourceLoader`。[E: packages/coding-agent/src/main.ts:810] [E: packages/coding-agent/src/main.ts:826] [E: packages/coding-agent/src/main.ts:827] [E: packages/coding-agent/src/main.ts:836] [E: packages/coding-agent/src/main.ts:865] [E: packages/coding-agent/src/core/agent-session-services.ts:135] [E: packages/coding-agent/src/core/agent-session-services.ts:142]

`buildSessionOptions` 汇总模型、thinking、工具 allow/deny；`--api-key` 在有目标 model 时写入 runtime auth storage。[E: packages/coding-agent/src/main.ts:493] [E: packages/coding-agent/src/main.ts:573] [E: packages/coding-agent/src/main.ts:583] [E: packages/coding-agent/src/main.ts:588] [E: packages/coding-agent/src/main.ts:591] [E: packages/coding-agent/src/main.ts:913] [E: packages/coding-agent/src/main.ts:920] 扩展加载错误与警告作为 diagnostics 收集，不直接印刷到 terminal，以便 `/new` / `/resume` / `/fork` 重建时由当前 mode 统一呈现。[E: packages/coding-agent/src/main.ts:879] [E: packages/coding-agent/src/main.ts:880] [E: packages/coding-agent/src/main.ts:884]

`--help` 与 `--list-models` 现在在 `createRuntime` 内、调用 `createAgentSessionFromServices()` 之前提前打印并 `process.exit(0)`：它们需要扩展 flags 与模型目录，但不需要创建会话或拉取账号默认模型。[E: packages/coding-agent/src/main.ts:931] [E: packages/coding-agent/src/main.ts:933] [E: packages/coding-agent/src/main.ts:936] [E: packages/coding-agent/src/main.ts:938] 正常路径由 `createAgentSessionFromServices()` 产出 session，再由 `createAgentSessionRuntime()` 包装成 `runtime`，并用 `runtime.takeUnreportedDiagnostics()` 标记已报告的启动诊断。[E: packages/coding-agent/src/main.ts:945] [E: packages/coding-agent/src/main.ts:975] [E: packages/coding-agent/src/main.ts:987]

## 初始输入与 mode dispatch

非 RPC mode 会调用 `readPipedStdin()`，读到内容且当前为 interactive 时将 `appMode` 改为 `"print"`。[E: packages/coding-agent/src/main.ts:993] [E: packages/coding-agent/src/main.ts:994] [E: packages/coding-agent/src/main.ts:995] [E: packages/coding-agent/src/main.ts:996] `prepareInitialMessage` 把 `fileArgs` 与 stdin 合成初始消息与图片。[E: packages/coding-agent/src/main.ts:253] [E: packages/coding-agent/src/main.ts:260] [E: packages/coding-agent/src/main.ts:261] [E: packages/coding-agent/src/main.ts:265] [E: packages/coding-agent/src/main.ts:1001]

runtime 存在 error diagnostic 或非 interactive 且无可用 model 时 `process.exit(1)`；`PI_STARTUP_BENCHMARK` 仅允许 interactive，跑完 `interactiveMode.init()` 后调用 `await runtime.dispose()` 并退出。RPC 非 offline 时在后台触发 `modelRuntime.refresh()`。[E: packages/coding-agent/src/main.ts:1015] [E: packages/coding-agent/src/main.ts:1023] [E: packages/coding-agent/src/main.ts:1029] [E: packages/coding-agent/src/main.ts:1035] [E: packages/coding-agent/src/main.ts:1039] [E: packages/coding-agent/src/main.ts:1065] [E: packages/coding-agent/src/main.ts:1071] [E: packages/coding-agent/src/main.ts:1080]

最终 dispatch：`rpc` 调 `runRpcMode(runtime)`；`interactive` 创建 `InteractiveMode(runtime, ...)`（含 `tuiMode`、`initialThemeSetting`、`programResumeToken`、`programResumeFlags`）并 `run()`；print / json 调 `runPrintMode(runtime, ...)`，随后 `stopThemeWatcher()`、`restoreStdout()` 并设置 `process.exitCode`。[E: packages/coding-agent/src/main.ts:1044] [E: packages/coding-agent/src/main.ts:1046] [E: packages/coding-agent/src/main.ts:1047] [E: packages/coding-agent/src/main.ts:1049] [E: packages/coding-agent/src/main.ts:1059] [E: packages/coding-agent/src/main.ts:1060] [E: packages/coding-agent/src/main.ts:1061] [E: packages/coding-agent/src/main.ts:1062] [E: packages/coding-agent/src/main.ts:1084] [E: packages/coding-agent/src/main.ts:1087] [E: packages/coding-agent/src/main.ts:1093] [E: packages/coding-agent/src/main.ts:1094] [E: packages/coding-agent/src/main.ts:1096]

## 关键决策点

- `--agent-dir <dir>` 在识别子命令前执行 `applyAgentDirArg`，保证 `pi auth`、`pi mcp` 与主会话共用同一个配置目录。[E: packages/coding-agent/src/main.ts:610]
- `auth`（含 `login` / `logout`）/ package / config / `mcp` 子命令全部早于通用 `parseArgs`，不创建 `AgentSession`。[E: packages/coding-agent/src/main.ts:629] [E: packages/coding-agent/src/main.ts:655] [E: packages/coding-agent/src/main.ts:668] [E: packages/coding-agent/src/main.ts:672] [I]
- `--no-mcp` 不禁用 `parseArgs`，而是在 `createRuntime` 中以 `disabledBuiltinExtensions: ["mcp"]` 关闭内置 MCP 扩展。[E: packages/coding-agent/src/cli/args.ts:235] [E: packages/coding-agent/src/main.ts:865]
- `--mode` 非法值是 parse-time error，会在创建 session 之前 `process.exit(1)`。[E: packages/coding-agent/src/cli/args.ts:147] [E: packages/coding-agent/src/main.ts:684] [E: packages/coding-agent/src/main.ts:685]
- `help` / `listModels` 使用 in-memory session 且在 `createRuntime` 内部提前退出，避免无谓创建 `AgentSession`。[E: packages/coding-agent/src/main.ts:406] [E: packages/coding-agent/src/main.ts:931] [E: packages/coding-agent/src/main.ts:933]
- `resumeFlags` 保留用户输入的原始限制/资源参数，避免 OSC 7577 恢复命令丢失工具或信任边界。[E: packages/coding-agent/src/cli/args.ts:63] [E: packages/coding-agent/src/main.ts:1062]

## 指向 T1/T2 深挖

- `surface.cli.overview`：CLI flags、`--agent-dir`、`--no-mcp`、`pi auth` 子命令与 help 文案。
- `surface.mcp.overview`：`pi mcp` 子命令、`.pi/mcp.json`、`/mcp` 与 OAuth 用户面。
- `surface.modes.interactive`：`InteractiveMode` TUI 接管、OSC 7501/7577 与初始 prompt。
- `surface.modes.rpc`：`runRpcMode(runtime)` JSONL RPC 协议。
- `spine.overview`：coding-agent 入口在全仓库 12 包 + `apps/*` 分层中的位置。

## Sources

- packages/coding-agent/src/main.ts
- packages/coding-agent/src/cli.ts
- packages/coding-agent/src/cli/setup.ts
- packages/coding-agent/src/cli/args.ts
- packages/coding-agent/src/cli/auth-command.ts
- packages/coding-agent/src/cli/auth-login.ts
- packages/coding-agent/src/cli/auth-logout.ts
- packages/coding-agent/src/bun/cli.ts
- packages/coding-agent/src/core/session-manager.ts
- packages/coding-agent/src/extensions/mcp/cli.lazy.ts
- packages/coding-agent/src/extensions/mcp/cli.ts
- packages/coding-agent/src/core/agent-session-services.ts
- packages/coding-agent/src/package-manager-cli.ts

## 相关

- [spine.overview](overview.md) - 把本页 CLI 入口放回 monorepo 分层栈。
- [surface.cli.overview](../surface/cli/overview.md) - 用户可见 CLI flags 与子命令面。
- [surface.modes.interactive](../surface/modes/interactive.md) - TUI interactive mode 的可见面。
- [surface.modes.rpc](../surface/modes/rpc.md) - 无头 RPC mode 的命令面。
- [surface.sessions.management](../surface/sessions/management.md) - 产品 JSONL session 选择、fork、落盘。
- [surface.mcp.overview](../surface/mcp/overview.md) - `pi mcp` / `/mcp` / `.pi/mcp.json` 用户面。
