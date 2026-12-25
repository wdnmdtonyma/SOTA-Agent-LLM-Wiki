---
id: surface.cli.overview
title: CLI 调用与子命令/模式选择
kind: surface
tier: T1
pkg: coding-agent
source:
 - packages/coding-agent/src/cli/args.ts
 - packages/coding-agent/src/cli/agent-dir-arg.ts
 - packages/coding-agent/src/cli/auth-command.ts
 - packages/coding-agent/src/cli/auth-login.ts
 - packages/coding-agent/src/cli/auth-logout.ts
 - packages/coding-agent/src/cli/credential-print.ts
 - packages/coding-agent/src/main.ts
 - packages/coding-agent/src/config.ts
 - packages/coding-agent/src/extensions/mcp/cli.ts
 - packages/coding-agent/src/extensions/mcp/cli.lazy.ts
 - packages/coding-agent/src/package-manager-cli.ts
 - README.md
 - flake.nix
 - packages/coding-agent/docs/usage.md
 - packages/coding-agent/test/suite/regressions/7269-cli-end-of-options.test.ts
symbols:
 - parseArgs
 - Args
 - printHelp
 - applyAgentDirArg
 - parseAuthCommand
 - runAuthLogin
 - runAuthLogout
 - parseCredentialPrintCommand
 - resolveCredentialForPrint
 - resolveAppMode
 - runMcpCommand
 - cleanupManagedInstall
related:
 - spine.process-lifecycle
 - ref.coding-agent.cli-flags
 - surface.modes.interactive
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `surface.cli.overview` 描述 `pi` 用户可见 CLI surface: argv 如何被 `parseArgs()` 拆成 `Args`,哪些子命令(含 `pi mcp`)在 agent runtime 前短路,`resolveAppMode()` 如何选择 interactive / print / json / rpc,以及 1.0.3 的 managed installer / Nix 入口。

## 能回答的问题

- `pi [options] [@files...] [messages...]` 的用户输入如何映射到 `Args`?
- `--mode json`、`--mode rpc`、`--print`、TTY 状态和 piped stdin 谁决定最终模式?
- `--mode` 非法值是 warning 还是 error,会不会进入 session?
- `install/remove/update/list/config` 这些 package/config commands 是否进入 agent session?
- `pi mcp` 在哪一层短路,会不会创建 agent session?
- managed installer 与 Nix flake 的 one-liner 是什么,和 `npm install -g` 差在哪?
- `--help`、`--list-models`、`--export`、`--version` 这类一次性命令在哪里退出?
- `@file`、普通 messages、unknown extension flags 分别落到 `Args` 的哪个字段?
- `--` end-of-options 如何让以 `-` 开头的 prompt 不再被当成 flag?
- CLI flags 如何影响 model、thinking、tools、resources、project trust 和 session?

## 用户可见入口

用户文档把 CLI 形态写成 `pi [options] [@files...] [messages...]`,并把 package commands、modes、model options、session options、tool options、resource options、other options 和 file arguments 分区说明;Other Options 表含 `--` end-of-options 。

`printHelp()` 使用同一组用户面分区输出 help: usage 写作 `[options] [--] [@files...] [messages...]`;commands 包括 `install`、`remove`、`uninstall`、`update`、`list`、`config`、`auth`、`mcp`,options 包括 provider/model/API key/system prompt/mode/print/session/tools/resources/`--use-theme`/`--tui-mode`/trust/offline/`--`/help/version 等 [E: packages/coding-agent/src/cli/args.ts:323] [E: packages/coding-agent/src/cli/args.ts:337] [E: packages/coding-agent/src/cli/args.ts:339] [E: packages/coding-agent/src/cli/args.ts:287] [E: packages/coding-agent/src/cli/args.ts:288] [E: packages/coding-agent/src/cli/args.ts:350] [E: packages/coding-agent/src/cli/args.ts:385] [E: packages/coding-agent/src/cli/args.ts:387] [E: packages/coding-agent/src/cli/args.ts:395]。

`printHelp()` 还会追加 extension-provided CLI flags: extension flag 的 value marker 由 `flag.type === "string"` 决定,description 优先来自 flag 自身,否则显示 registering extension path [E: packages/coding-agent/src/cli/args.ts:324] [E: packages/coding-agent/src/cli/args.ts:326] [E: packages/coding-agent/src/cli/args.ts:328] [E: packages/coding-agent/src/cli/args.ts:329] [E: packages/coding-agent/src/cli/args.ts:330]。

## 安装入口与 `pi mcp`

产品 1.0.3 的用户安装面是 pi.dev managed installer 与 Nix flake。README 的 Unix one-liner 是 `curl -fsSL https://pi.dev/install.sh | sh`;Windows 是 `powershell -c "irm https://pi.dev/install.ps1 | iex"`。installer pin 全部依赖,升级走 `pi update`。直接 `npm install -g --ignore-scripts @earendil-works/pi-coding-agent` **不** pin 传递依赖。[E: README.md:28] [E: README.md:34] [E: README.md:37] [E: README.md:40] 全局 npm 安装上成功 `pi update` 后会打印同一条 installer one-liner,提示迁到 managed install。[E: packages/coding-agent/src/package-manager-cli.ts:1326] [E: packages/coding-agent/src/package-manager-cli.ts:1330] [E: packages/coding-agent/src/package-manager-cli.ts:1332]

Nix 入口是 `nix run github:earendil-works/pi/stable`;`flake.nix` 描述为 `Pi coding agent`。`stable` 指向最新 release,安装用 `nix profile add github:earendil-works/pi/stable`。[E: README.md:59] [E: flake.nix:2]

`main()` 在 package/config 短路之前调用 `cleanupManagedInstall()`,清掉 managed staging 里的 `update-*` 目录。[E: packages/coding-agent/src/main.ts:636] [E: packages/coding-agent/src/package-manager-cli.ts:201]

`pi mcp` 是 agent runtime 前短路的子命令:`args[0] === "mcp"` 时懒加载 `runMcpCommand(args.slice(1), { cwd, agentDir })` 后 return,不走 `parseArgs()`,不创建 session。[E: packages/coding-agent/src/main.ts:672] [E: packages/coding-agent/src/main.ts:673] [E: packages/coding-agent/src/main.ts:674] [E: packages/coding-agent/src/extensions/mcp/cli.lazy.ts:2] 子命令是 `add` / `remove` / `list` / `login` / `logout`。[E: packages/coding-agent/src/extensions/mcp/cli.ts:225] [E: packages/coding-agent/src/extensions/mcp/cli.ts:235] 会话内 `/mcp` 与 `mcp.json` 不在本 CLI 节点展开。

## Args 数据模型

`Args` 是 CLI surface 的解析结果结构,覆盖 provider/model/apiKey/systemPrompt/thinking/session/model scope/tools/extensions/skills/prompt templates/themes/`useTheme`/context files/list models/offline/`tuiMode`/verbose/project trust 等字段 [E: packages/coding-agent/src/cli/args.ts:13] [E: packages/coding-agent/src/cli/args.ts:45] [E: packages/coding-agent/src/cli/args.ts:46] [E: packages/coding-agent/src/cli/args.ts:51] [E: packages/coding-agent/src/cli/args.ts:52] [E: packages/coding-agent/src/cli/args.ts:53]。

`Args.messages` 保存普通 prompt fragments,`Args.fileArgs` 保存去掉 `@` 前缀后的 file arguments,`Args.unknownFlags` 保存 unknown long flags 以供 extension flags 使用,`Args.diagnostics` 保存 warning/error 级解析诊断 [E: packages/coding-agent/src/cli/args.ts:54] [E: packages/coding-agent/src/cli/args.ts:55] [E: packages/coding-agent/src/cli/args.ts:57] [E: packages/coding-agent/src/cli/args.ts:64]。

`Mode` 类型只允许 `"text" | "json" | "rpc"`,而 app-level mode 还会在 `main.ts` 中派生出 `"print"` 和 `"interactive"` [E: packages/coding-agent/src/cli/args.ts:11] [E: packages/coding-agent/src/main.ts:110] [E: packages/coding-agent/src/main.ts:117] [E: packages/coding-agent/src/main.ts:120]。`--mode` 缺值或后一项以 `-` 开头时报 error `"--mode requires text, json, or rpc"`;值不是这三者时报 `Invalid mode "<value>". Valid values: text, json, rpc`。error 级 diagnostic 让 `main` `process.exit(1)`,所以非法 `--mode` 不会进入 session。[E: packages/coding-agent/src/cli/args.ts:140] [E: packages/coding-agent/src/cli/args.ts:142] [E: packages/coding-agent/src/cli/args.ts:143] [E: packages/coding-agent/src/cli/args.ts:147] [E: packages/coding-agent/src/cli/args.ts:149] [E: packages/coding-agent/src/cli/args.ts:150] [E: packages/coding-agent/src/main.ts:679] [E: packages/coding-agent/src/main.ts:684] [E: packages/coding-agent/src/main.ts:685]

## parseArgs 扫描规则

`parseArgs(args)` 初始化 `messages`、`fileArgs`、`unknownFlags`、`diagnostics`,然后线性扫描 argv [E: packages/coding-agent/src/cli/args.ts:114] [E: packages/coding-agent/src/cli/args.ts:115] [E: packages/coding-agent/src/cli/args.ts:116] [E: packages/coding-agent/src/cli/args.ts:117] [E: packages/coding-agent/src/cli/args.ts:118] [E: packages/coding-agent/src/cli/args.ts:120] [E: packages/coding-agent/src/cli/args.ts:123]。

扫描器先识别 `--` end-of-options:命中后把剩余 argv 全部当 positional,以 `@` 开头的进 `fileArgs`(去掉 leading `@`),其余进 `messages`,然后 `break` 结束解析。因此 `--` 之后的 `-c`、`--provider` 不会再当 flag;regression `#7269` 覆盖 dash-prefixed prompt 与 `--` 后保留 `@file` [E: packages/coding-agent/src/cli/args.ts:127] [E: packages/coding-agent/src/cli/args.ts:128] [E: packages/coding-agent/src/cli/args.ts:129] [E: packages/coding-agent/src/cli/args.ts:130] [E: packages/coding-agent/src/cli/args.ts:132] [E: packages/coding-agent/src/cli/args.ts:135] [E: packages/coding-agent/test/suite/regressions/7269-cli-end-of-options.test.ts:17] [E: packages/coding-agent/test/suite/regressions/7269-cli-end-of-options.test.ts:29]。

常规 flags 大多按固定名字消费后一个 argv: `--provider`、`--model`、`--api-key`、`--system-prompt`、`--session`、`--session-id`、`--fork`、`--session-dir` 都在解析时读取紧随值 [E: packages/coding-agent/src/cli/args.ts:160] [E: packages/coding-agent/src/cli/args.ts:162] [E: packages/coding-agent/src/cli/args.ts:164] [E: packages/coding-agent/src/cli/args.ts:166] [E: packages/coding-agent/src/cli/args.ts:179] [E: packages/coding-agent/src/cli/args.ts:181] [E: packages/coding-agent/src/cli/args.ts:183] [E: packages/coding-agent/src/cli/args.ts:185]。

`--agent-dir <dir>` 在 `main()` 最开头由 `applyAgentDirArg(cliArgs)` 摘出并解析为绝对路径写入 `PI_CODING_AGENT_DIR`（`--` 后的参数仍按 message 处理），使所有子命令、扩展 `getAgentDir()` 和子进程共享该目录；缺目录参数时报错退出 [E: packages/coding-agent/src/cli/agent-dir-arg.ts:19] [E: packages/coding-agent/src/cli/agent-dir-arg.ts:21] [E: packages/coding-agent/src/cli/agent-dir-arg.ts:32] [E: packages/coding-agent/src/cli/agent-dir-arg.ts:40] [E: packages/coding-agent/src/main.ts:610] [E: packages/coding-agent/src/cli/args.ts:364]。

`--no-mcp` 写入 `Args.noMcp`，在 `createRuntime` 中传给 `resourceLoaderOptions.disabledBuiltinExtensions: parsed.noMcp ? ["mcp"] : undefined`，禁用内置 MCP 扩展而不关闭其它内置扩展 [E: packages/coding-agent/src/cli/args.ts:38] [E: packages/coding-agent/src/cli/args.ts:235] [E: packages/coding-agent/src/cli/args.ts:379] [E: packages/coding-agent/src/main.ts:865]。`Args.resumeFlags` 按原始输入顺序保留限制与资源类 flags（如 `-t`、`-xt`、`-e`、`--no-mcp`、`--models` 等）供终端 OSC 7577 恢复命令重放 [E: packages/coding-agent/src/cli/args.ts:63] [E: packages/coding-agent/src/cli/args.ts:82] [E: packages/coding-agent/src/cli/args.ts:94] [E: packages/coding-agent/src/cli/args.ts:315]。

`--models` 以逗号拆分并 trim。`--tools/-t` 和 `--exclude-tools/-xt` 均以逗号拆分、trim 并过滤空项，且支持 `*` glob 通配符；`--tools/-t` 另经 `getToolListError(tools)` 校验，允许纯 `+name`/`-name` 增删列表，但禁止与普通工具名混用或在 `+name`/`-name` 中使用 `*` [E: packages/coding-agent/src/cli/args.ts:186] [E: packages/coding-agent/src/cli/args.ts:195] [E: packages/coding-agent/src/cli/args.ts:200] [E: packages/coding-agent/src/cli/args.ts:202] [E: packages/coding-agent/src/cli/args.ts:206] [E: packages/coding-agent/src/cli/args.ts:371] [E: packages/coding-agent/src/cli/args.ts:374] [E: packages/coding-agent/src/core/settings-manager.ts:99] [E: packages/coding-agent/src/core/settings-manager.ts:102] [E: packages/coding-agent/src/core/settings-manager.ts:104]。

`--thinking` 只接受 `off/minimal/low/medium/high/xhigh/max`;非法值不会退出解析,而是写入 warning 诊断 [E: packages/coding-agent/src/cli/args.ts:67] [E: packages/coding-agent/src/cli/args.ts:69] [E: packages/coding-agent/src/cli/args.ts:211] [E: packages/coding-agent/src/cli/args.ts:213] [E: packages/coding-agent/src/cli/args.ts:214] [E: packages/coding-agent/src/cli/args.ts:216] [E: packages/coding-agent/src/cli/args.ts:218]。

`--print/-p` 设置 `print = true`;如果后一个 argv 不是 `@file` 且不是普通 flag,或者是以 `---` 开头的文本,它会被当作 message 消费 [E: packages/coding-agent/src/cli/args.ts:221] [E: packages/coding-agent/src/cli/args.ts:222] [E: packages/coding-agent/src/cli/args.ts:223] [E: packages/coding-agent/src/cli/args.ts:224] [E: packages/coding-agent/src/cli/args.ts:225] [E: packages/coding-agent/src/cli/args.ts:226]。

以 `@` 开头的 argv 进入 `fileArgs`,普通非 flag argv 进入 `messages`;unknown long flags 支持 `--flag=value`、`--flag value` 和布尔 `--flag`,而 unknown short flag 会产生 error 诊断 [E: packages/coding-agent/src/cli/args.ts:291] [E: packages/coding-agent/src/cli/args.ts:292] [E: packages/coding-agent/src/cli/args.ts:293] [E: packages/coding-agent/src/cli/args.ts:296] [E: packages/coding-agent/src/cli/args.ts:301] [E: packages/coding-agent/src/cli/args.ts:304] [E: packages/coding-agent/src/cli/args.ts:307] [E: packages/coding-agent/src/cli/args.ts:308] [E: packages/coding-agent/src/cli/args.ts:309] [E: packages/coding-agent/src/cli/args.ts:310]。

## 早期一次性命令

`main(args)` 在 `parseArgs` 前先处理 package/config commands: `handlePackageCommand(args, ...)` 命中后按 `process.exitCode` 退出,`handleConfigCommand(args, ...)` 命中后直接返回 [E: packages/coding-agent/src/main.ts:655] [E: packages/coding-agent/src/main.ts:656] [E: packages/coding-agent/src/main.ts:664] [E: packages/coding-agent/src/main.ts:668] [E: packages/coding-agent/src/main.ts:669]。因此 `install/remove/uninstall/update/list/config` 是 CLI bootstrap surface,不是普通 agent turn surface;`mcp` 同属 Commands,但走后面的独立短路。[E: packages/coding-agent/src/cli/args.ts:340] [E: packages/coding-agent/src/cli/args.ts:345] [E: packages/coding-agent/src/cli/args.ts:288] [I]。

`--offline` 是特殊早期环境开关: `main` 在 `parseArgs` 前检查 argv 或 `PI_OFFLINE`,并设置 `PI_OFFLINE=1` 与 `PI_SKIP_VERSION_CHECK=1` [E: packages/coding-agent/src/main.ts:573] [E: packages/coding-agent/src/main.ts:623] [E: packages/coding-agent/src/main.ts:624] [E: packages/coding-agent/src/main.ts:625] [E: packages/coding-agent/src/main.ts:626]。

`pi auth` 也是 normal runtime 前短路的一次性 command surface：`runAuthCommand()` 先处理 `help`、`auth login <provider> [--api-key] [--no-browser]` 和 `auth logout <provider>`，再交给 `parseAuthCommand()` 识别 `check`、`print-api-key` 与 `print-bearer-token` [E: packages/coding-agent/src/cli/auth-command.ts:39] [E: packages/coding-agent/src/cli/auth-command.ts:41] [E: packages/coding-agent/src/cli/auth-command.ts:42] [E: packages/coding-agent/src/cli/auth-command.ts:72] [E: packages/coding-agent/src/main.ts:166] [E: packages/coding-agent/src/main.ts:171] [E: packages/coding-agent/src/main.ts:176]。`runAuthLogin()` 要求交互终端，默认走 OAuth 账户登录（`--no-browser` 切到非浏览器方式，`--api-key` 改存 API key），登录后刷新 provider catalog（15s 超时），并在 provider 为 Radius 时自动配置全局 `mcp.json` [E: packages/coding-agent/src/cli/auth-login.ts:24] [E: packages/coding-agent/src/cli/auth-login.ts:37] [E: packages/coding-agent/src/cli/auth-login.ts:57] [E: packages/coding-agent/src/cli/auth-login.ts:90] [E: packages/coding-agent/src/cli/auth-login.ts:91]。`runAuthLogout()` 移除 `auth.json` 中存储的凭证并保留环境变量与 `models.json` 配置 [E: packages/coding-agent/src/cli/auth-logout.ts:15] [E: packages/coding-agent/src/cli/auth-logout.ts:21] [E: packages/coding-agent/src/cli/auth-logout.ts:54]。`auth check` 要求 `--provider` 或 `--model`,可加 `--json`、`--credentials`、`--no-refresh`;默认会 refresh 过期 OAuth,成功 stdout 写 `ready` 或 JSON,exit code `ready=0` / `not_ready=1` / `invalid=2` [E: packages/coding-agent/src/cli/auth-command.ts:19] [E: packages/coding-agent/src/cli/auth-command.ts:107] [E: packages/coding-agent/src/cli/auth-command.ts:132] [E: packages/coding-agent/src/main.ts:215] [E: packages/coding-agent/src/main.ts:240] [E: packages/coding-agent/src/main.ts:244]。`print-api-key` 与 `print-bearer-token` 都要求 `--provider` 或 `--model`;bearer token 额外接受带 `ms/s/m/h` 单位的 `--min-expiry` [E: packages/coding-agent/src/cli/auth-command.ts:20] [E: packages/coding-agent/src/cli/auth-command.ts:96] [E: packages/coding-agent/src/cli/auth-command.ts:138]。auth commands 拒绝 `--api-key`、message、`@file` 和 extension unknown flags [E: packages/coding-agent/src/cli/auth-command.ts:125] [E: packages/coding-agent/src/cli/auth-command.ts:129]。

`pi update` 支持自定义自更新命令：环境变量 `PI_SELF_UPDATE_COMMAND`（按空白切分 argv，无引号转义）优先于全局 `selfUpdateCommand` 设置，支持 `{packageName}`、`{version}`、`{installSpec}` 占位符，并覆盖安装方式检测 [E: packages/coding-agent/src/cli/args.ts:519] [E: packages/coding-agent/src/config.ts:341] [E: packages/coding-agent/src/config.ts:342] [E: packages/coding-agent/src/package-manager-cli.ts:683] [E: packages/coding-agent/src/package-manager-cli.ts:1244]。

`runAuthCommand()` 在 `main()` 里最先短路(在 `handlePackageCommand` / `handleConfigCommand` / `pi mcp` 之前);非 check 路径用禁用 model network 的 `ModelRuntime` 把 credential 单独写到 stdout,check 路径走 `checkProviderAuth()` [E: packages/coding-agent/src/main.ts:166] [E: packages/coding-agent/src/main.ts:629] [E: packages/coding-agent/src/main.ts:655] [E: packages/coding-agent/src/main.ts:668] [E: packages/coding-agent/src/main.ts:672] [E: packages/coding-agent/src/main.ts:204] [E: packages/coding-agent/src/main.ts:214] [E: packages/coding-agent/src/main.ts:224]。

`--version` 在 `parseArgs` 后立即打印 `VERSION` 并退出;`--export <file>` 在 mode/session/runtime 选择前调用 `exportFromFile(parsed.export, outputPath)`,其中 output path 来自第一个 parsed message [E: packages/coding-agent/src/main.ts:678] [E: packages/coding-agent/src/main.ts:690] [E: packages/coding-agent/src/main.ts:691] [E: packages/coding-agent/src/main.ts:692] [E: packages/coding-agent/src/main.ts:695] [E: packages/coding-agent/src/main.ts:698] [E: packages/coding-agent/src/main.ts:699] [E: packages/coding-agent/src/main.ts:705] [E: packages/coding-agent/src/main.ts:706]。

`--help` 与 `--list-models` 在 `createRuntime` 内部（`createAgentSessionFromServices()` 之前）执行并 `process.exit(0)`：它们需要已加载扩展的 flags 或 model catalog，但不创建 session 或触发账户默认模型选择；`diagnostics` 经 `writeDiagnosticsToStderr()` 输出 [E: packages/coding-agent/src/main.ts:931] [E: packages/coding-agent/src/main.ts:932] [E: packages/coding-agent/src/main.ts:934] [E: packages/coding-agent/src/main.ts:937] [E: packages/coding-agent/src/main.ts:939] [E: packages/coding-agent/src/main.ts:940] [E: packages/coding-agent/src/main.ts:942]。

## 模式选择

用户文档把 default 列为 interactive mode,`-p/--print` 列为 print response and exit,`--mode json` 列为 JSON lines events,`--mode rpc` 列为 stdin/stdout RPC 。

`resolveAppMode(parsed, stdinIsTTY, stdoutIsTTY)` 的真实优先级是: `parsed.mode === "rpc"` 返回 `rpc`;`parsed.mode === "json"` 返回 `json`;`parsed.print || !stdinIsTTY || !stdoutIsTTY` 返回 `print`;否则返回 `interactive` [E: packages/coding-agent/src/main.ts:110] [E: packages/coding-agent/src/main.ts:111] [E: packages/coding-agent/src/main.ts:112] [E: packages/coding-agent/src/main.ts:114] [E: packages/coding-agent/src/main.ts:115] [E: packages/coding-agent/src/main.ts:117] [E: packages/coding-agent/src/main.ts:118] [E: packages/coding-agent/src/main.ts:120]。

`json` 是 app mode,但执行器复用 print path: `toPrintOutputMode(appMode)` 把 `json` 映射为 `"json"`,其他非 RPC print path 映射为 `"text"`,最后 `runPrintMode(runtime, { mode: toPrintOutputMode(appMode), ... })` 执行 [E: packages/coding-agent/src/main.ts:123] [E: packages/coding-agent/src/main.ts:124] [E: packages/coding-agent/src/main.ts:1087] [E: packages/coding-agent/src/main.ts:1088]。

RPC mode 有两个输入约束: 用户文档定义 RPC over stdin/stdout,`main` 不为 RPC 读取 piped stdin;并且 `--mode rpc` 搭配 `@file` 会报错退出 [E: packages/coding-agent/src/main.ts:715] [E: packages/coding-agent/src/main.ts:716] [E: packages/coding-agent/src/main.ts:717] [E: packages/coding-agent/src/main.ts:993]。

非 RPC mode 会读取 piped stdin;如果最初是 interactive 但读到了 stdin 内容,`main` 会把 app mode 改成 print [E: packages/coding-agent/src/main.ts:993] [E: packages/coding-agent/src/main.ts:994] [E: packages/coding-agent/src/main.ts:995] [E: packages/coding-agent/src/main.ts:996]。这意味着 `resolveAppMode()` 的 TTY 判断不是最终模式的唯一输入,piped stdin 的实际内容会在 runtime 创建后再做一次降级 [I]。

## CLI 对 runtime 的影响

`main` 在解析后先打印 diagnostics:error 级诊断会退出,warning 级诊断只打印 [E: packages/coding-agent/src/main.ts:678] [E: packages/coding-agent/src/main.ts:679] [E: packages/coding-agent/src/main.ts:682] [E: packages/coding-agent/src/main.ts:684] [E: packages/coding-agent/src/main.ts:685]。

session 相关 flags 在进入 mode dispatch 前决定 session manager:`--no-session`、help、listModels 使用 in-memory session;`--fork`、`--session`、`--resume`、`--continue`、`--session-id` 分别进入 fork/open/select/continue/open-or-create 分支 [E: packages/coding-agent/src/main.ts:400] [E: packages/coding-agent/src/main.ts:406] [E: packages/coding-agent/src/main.ts:410] [E: packages/coding-agent/src/main.ts:433] [E: packages/coding-agent/src/main.ts:457] [E: packages/coding-agent/src/main.ts:474] [E: packages/coding-agent/src/main.ts:478] [E: packages/coding-agent/src/main.ts:490]。

resource flags 被 resolve 为 cwd-relative paths 后交给 resource loader options:`--extension/-e`、`--skill`、`--prompt-template`、`--theme` 添加显式资源路径,`--no-extensions`、`--no-skills`、`--no-prompt-templates`、`--no-themes`、`--no-context-files` 禁用对应 discovery/loading [E: packages/coding-agent/src/main.ts:796] [E: packages/coding-agent/src/main.ts:797] [E: packages/coding-agent/src/main.ts:798] [E: packages/coding-agent/src/main.ts:799] [E: packages/coding-agent/src/main.ts:857] [E: packages/coding-agent/src/main.ts:860] [E: packages/coding-agent/src/main.ts:861] [E: packages/coding-agent/src/main.ts:862] [E: packages/coding-agent/src/main.ts:863] [E: packages/coding-agent/src/main.ts:864] [E: packages/coding-agent/src/main.ts:866] [E: packages/coding-agent/src/main.ts:867] [E: packages/coding-agent/src/main.ts:868] [E: packages/coding-agent/src/main.ts:869]。

unknown long flags 从 `Args.unknownFlags` 传给 `createAgentSessionServices({ extensionFlagValues })`,因此它们是 extension-visible CLI input,不是 built-in `Args` 字段 [E: packages/coding-agent/src/cli/args.ts:293] [E: packages/coding-agent/src/cli/args.ts:296] [E: packages/coding-agent/src/cli/args.ts:301] [E: packages/coding-agent/src/cli/args.ts:304] [E: packages/coding-agent/src/main.ts:827] [E: packages/coding-agent/src/main.ts:832] [I]。

`resourceLoader.getExtensions().errors` 在 `createRuntime` 中转为 error diagnostic，随后与 `startupSettingsDiagnostics` 合并去重；`takeProgramResumeToken()` 在所有模式下早于子进程启动取出 OSC 7577 token 并传给 `InteractiveMode` [E: packages/coding-agent/src/main.ts:619] [E: packages/coding-agent/src/main.ts:880] [E: packages/coding-agent/src/main.ts:882] [E: packages/coding-agent/src/main.ts:1061] [E: packages/coding-agent/src/main.ts:1062]。

`main.ts` 的 `buildSessionOptions()` 把 `--no-tools` / `--no-builtin-tools` / `--tools` / `--exclude-tools` 复制进 session options [E: packages/coding-agent/src/main.ts:583] [E: packages/coding-agent/src/main.ts:584] [E: packages/coding-agent/src/main.ts:588] [E: packages/coding-agent/src/main.ts:591]。

`--tui-mode regular|fullscreen` 写入 `Args.tuiMode`,并传给 `InteractiveMode`;缺值或非法值产生 error diagnostic。旧名 `--ui-mode` 与隐藏 alias `--alt` 已删除 [E: packages/coding-agent/src/cli/args.ts:51] [E: packages/coding-agent/src/cli/args.ts:269] [E: packages/coding-agent/src/cli/args.ts:271] [E: packages/coding-agent/src/cli/args.ts:387] [E: packages/coding-agent/src/main.ts:1059]。

`--use-theme <name[/name]>` 写入 `Args.useTheme`;interactive 启动时用 `applyOverrides({ theme })` 覆盖本次 theme,并作为 `InteractiveMode` 的 `initialThemeSetting`。它不持久化 settings [E: packages/coding-agent/src/cli/args.ts:46] [E: packages/coding-agent/src/cli/args.ts:246] [E: packages/coding-agent/src/cli/args.ts:385] [E: packages/coding-agent/src/main.ts:737] [E: packages/coding-agent/src/main.ts:738] [E: packages/coding-agent/src/main.ts:1060]。

`--api-key` 只会在已解析出 session model 时写入 runtime auth storage;没有 model 时产生 error 诊断,提示必须通过 `--model`、`--provider/--model` 或 `--models` 指定模型 [E: packages/coding-agent/src/main.ts:913] [E: packages/coding-agent/src/main.ts:914] [E: packages/coding-agent/src/main.ts:917] [E: packages/coding-agent/src/main.ts:853]。

## 初始输入与 dispatch

`prepareInitialMessage(parsed, autoResizeImages, stdinContent)` 在没有 `@file` 时直接调用 `buildInitialMessage({ parsed, stdinContent })`;有 `@file` 时先 `processFileArguments(parsed.fileArgs, { autoResizeImages })`,再把 file text/images 与 stdinContent 一起交给 initial-message builder [E: packages/coding-agent/src/main.ts:253] [E: packages/coding-agent/src/main.ts:260] [E: packages/coding-agent/src/main.ts:261] [E: packages/coding-agent/src/main.ts:265] [E: packages/coding-agent/src/main.ts:266] [E: packages/coding-agent/src/main.ts:268] [E: packages/coding-agent/src/main.ts:269] [E: packages/coding-agent/src/main.ts:270]。

最终 mode dispatch 是三分支: `rpc` 调用 `runRpcMode(runtime)`;`interactive` 创建 `InteractiveMode(runtime, ...)` 并 `run()`;其余 print/json path 调用 `runPrintMode(runtime, { mode, messages, initialMessage, initialImages })` [E: packages/coding-agent/src/main.ts:1044] [E: packages/coding-agent/src/main.ts:1046] [E: packages/coding-agent/src/main.ts:1047] [E: packages/coding-agent/src/main.ts:1049] [E: packages/coding-agent/src/main.ts:1055] [E: packages/coding-agent/src/main.ts:1056] [E: packages/coding-agent/src/main.ts:1057] [E: packages/coding-agent/src/main.ts:1058] [E: packages/coding-agent/src/main.ts:1084] [E: packages/coding-agent/src/main.ts:1087] [E: packages/coding-agent/src/main.ts:1088] [E: packages/coding-agent/src/main.ts:1089] [E: packages/coding-agent/src/main.ts:1090] [E: packages/coding-agent/src/main.ts:1091]。

## Gotcha

- `--mode text` 只被 `parseArgs` 作为合法 `Mode` 接收;`resolveAppMode()` 没有 `parsed.mode === "text"` 分支,所以它仍会按 `--print` / TTY 规则落到 print 或 interactive。`--mode html` 这类非法值则是 error diagnostic + `process.exit(1)`,不会 silent fallback。[E: packages/coding-agent/src/cli/args.ts:140] [E: packages/coding-agent/src/cli/args.ts:147] [E: packages/coding-agent/src/cli/args.ts:154] [E: packages/coding-agent/src/main.ts:110] [E: packages/coding-agent/src/main.ts:684] [E: packages/coding-agent/src/main.ts:685] [I]。
- `--list-models` 可带可不带 search pattern: 后一个 argv 只要不是 flag 或 `@file` 就会被消费为 search string,否则 `listModels = true` [E: packages/coding-agent/src/cli/args.ts:262] [E: packages/coding-agent/src/cli/args.ts:264] [E: packages/coding-agent/src/cli/args.ts:265] [E: packages/coding-agent/src/cli/args.ts:267]。
- `--name` 缺值会在 `parseArgs` 阶段产生 error;空白值则在 `main` 阶段 trim 后报 `--name requires a non-empty value` [E: packages/coding-agent/src/cli/args.ts:170] [E: packages/coding-agent/src/cli/args.ts:174] [E: packages/coding-agent/src/main.ts:777] [E: packages/coding-agent/src/main.ts:778] [E: packages/coding-agent/src/main.ts:780]。
- `--fork` 不能与 `--session`、`--continue`、`--resume`、`--no-session` 合用;`--session-id` 不能与 `--session`、`--continue`、`--resume` 合用 [E: packages/coding-agent/src/main.ts:341] [E: packages/coding-agent/src/main.ts:344] [E: packages/coding-agent/src/main.ts:352] [E: packages/coding-agent/src/main.ts:357] [E: packages/coding-agent/src/main.ts:360] [E: packages/coding-agent/src/main.ts:367]。

## 跨包关系

`spine.process-lifecycle` 是端到端 process flow:它从 shell argv 继续展开 session/runtime/mode dispatch;本节点只 owns 用户可见 CLI surface、`Args` 字段和 mode selection 规则 [E: packages/coding-agent/src/main.ts:573] [E: packages/coding-agent/src/cli/args.ts:114] [I]。

`ref.coding-agent.cli-flags` 应是完整 CLI flag catalog;本节点只按功能区解释 flag classes,不逐一枚举所有实例 [I]。

`surface.modes.interactive` 应 owns `InteractiveMode` 内部 UI 和 turn orchestration;本节点只证明 interactive 是 CLI dispatch 的一个目标,实际创建点是 `new InteractiveMode(runtime, ...)` [E: packages/coding-agent/src/main.ts:1047] [E: packages/coding-agent/src/main.ts:1049] [I]。

## Sources

- packages/coding-agent/src/cli/args.ts
- packages/coding-agent/src/cli/agent-dir-arg.ts
- packages/coding-agent/src/cli/auth-command.ts
- packages/coding-agent/src/cli/auth-login.ts
- packages/coding-agent/src/cli/auth-logout.ts
- packages/coding-agent/src/cli/credential-print.ts
- packages/coding-agent/src/main.ts
- packages/coding-agent/src/config.ts
- packages/coding-agent/src/extensions/mcp/cli.ts
- packages/coding-agent/src/extensions/mcp/cli.lazy.ts
- packages/coding-agent/src/package-manager-cli.ts
- README.md
- flake.nix
- packages/coding-agent/docs/usage.md
- packages/coding-agent/test/suite/regressions/7269-cli-end-of-options.test.ts

## 相关

- [spine.process-lifecycle](../../spine/process-lifecycle.md): 从 shell argv 到 runtime/session/mode dispatch 的端到端生命周期。
- [ref.coding-agent.cli-flags](../../reference/cli-flags.md): CLI flags 完整目录与逐项字段。
- [surface.modes.interactive](../modes/interactive.md): interactive mode 的 TUI 和用户 turn 入口。
