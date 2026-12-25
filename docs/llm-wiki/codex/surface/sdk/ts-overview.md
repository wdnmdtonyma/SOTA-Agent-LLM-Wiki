---
id: sdk.ts-overview
title: TypeScript SDK 总览
kind: sdk
tier: T1
source: [sdk/typescript/src/codex.ts, sdk/typescript/src/thread.ts, sdk/typescript/src/cli.ts, sdk/typescript/src/appServer.ts, sdk/typescript/src/appServerOptions.ts, sdk/typescript/src/appServerAuth.ts, sdk/typescript/src/appServerResume.ts, sdk/typescript/src/appServerGoals.ts, sdk/typescript/src/codexOptions.ts, sdk/typescript/src/threadOptions.ts, sdk/typescript/src/turnOptions.ts, sdk/typescript/src/functionTools.ts]
symbols: [typescript::Codex, typescript::Thread, Turn, RunResult, StreamedTurn, typescript::UserInput, Input, CodexOptions, ThreadOptions, CodexCli, runAppServerTurn, FunctionTool]
related: [sdk.ts-events-items, sdk.ts-structured-output, sdk.sdk-architecture]
evidence: explicit
status: verified
updated: f8cc658d46
---

> TypeScript SDK 是 `Codex` / `Thread` 之下的一层 app-server 客户端：每个 turn 由 `CodexCli` 启动一个独立的 `codex app-server --listen stdio://` 进程，经 stdio 交换 JSON-RPC，再把通知适配成 `ThreadEvent` 流。旧的 `codex exec --experimental-json` 传输（`exec.ts` / `CodexExec`）已移除。[E: sdk/typescript/src/codex.ts:12][E: sdk/typescript/src/codex.ts:15][E: sdk/typescript/src/thread.ts:71][E: sdk/typescript/src/cli.ts:31][E: sdk/typescript/src/cli.ts:90][E: sdk/typescript/src/cli.ts:93][E: sdk/typescript/src/cli.ts:94][E: sdk/typescript/src/cli.ts:95][E: sdk/typescript/src/appServer.ts:77][E: sdk/typescript/src/appServer.ts:77]

## 能回答的问题

- TS SDK 的 public entry point 是什么？
- `startThread()` 和 `resumeThread()` 如何创建 `Thread`？
- `Thread.runStreamed()` 和 `Thread.run()` 的差异是什么？
- `CodexOptions`、`ThreadOptions`、`TurnOptions` 暴露哪些字段？
- 一个 turn 的 app-server 握手顺序是什么？

## Public classes

`Codex` constructor 用 `CodexOptions` 创建 `CodexCli`；`startThread()` 返回没有 id 的 `Thread`，`resumeThread(id)` 返回带 id 的 `Thread`，两者都不立即启动进程。[E: sdk/typescript/src/codex.ts:14][E: sdk/typescript/src/codex.ts:15][E: sdk/typescript/src/codex.ts:22][E: sdk/typescript/src/codex.ts:23][E: sdk/typescript/src/codex.ts:33][E: sdk/typescript/src/codex.ts:34]

`Thread` 保存 `_cli`、`_id`、已注册的 tool catalog 和 thread options；`id` 在收到 `thread.started` 后写入。[E: sdk/typescript/src/thread.ts:41][E: sdk/typescript/src/thread.ts:42][E: sdk/typescript/src/thread.ts:43][E: sdk/typescript/src/thread.ts:44][E: sdk/typescript/src/thread.ts:45][E: sdk/typescript/src/thread.ts:48][E: sdk/typescript/src/thread.ts:80][E: sdk/typescript/src/thread.ts:83][E: sdk/typescript/src/thread.ts:84]

`Turn` / `RunResult` 含 `items`、`finalResponse`、nullable `usage`；`StreamedTurn` 暴露 `events: AsyncGenerator<ThreadEvent>`。[E: sdk/typescript/src/thread.ts:10][E: sdk/typescript/src/thread.ts:11][E: sdk/typescript/src/thread.ts:12][E: sdk/typescript/src/thread.ts:13][E: sdk/typescript/src/thread.ts:17][E: sdk/typescript/src/thread.ts:20][E: sdk/typescript/src/thread.ts:21]

## Options

`CodexOptions` 含 `codexPathOverride`、`baseUrl`、`apiKey`、`config`、`configOverrides`、`env`；提供 `env` 时不再继承 `process.env`。[E: sdk/typescript/src/codexOptions.ts:5][E: sdk/typescript/src/codexOptions.ts:6][E: sdk/typescript/src/codexOptions.ts:7][E: sdk/typescript/src/codexOptions.ts:8][E: sdk/typescript/src/codexOptions.ts:16][E: sdk/typescript/src/codexOptions.ts:21][E: sdk/typescript/src/codexOptions.ts:26][E: sdk/typescript/src/cli.ts:62] `--config` 的顺序是 structured `config` flatten、raw `configOverrides`、`openai_base_url`、然后是 thread 级 config；使用 API key 时再追加 `cli_auth_credentials_store="ephemeral"`。[E: sdk/typescript/src/cli.ts:55][E: sdk/typescript/src/cli.ts:56][E: sdk/typescript/src/cli.ts:57][E: sdk/typescript/src/cli.ts:58][E: sdk/typescript/src/cli.ts:59][E: sdk/typescript/src/cli.ts:96][E: sdk/typescript/src/cli.ts:97]

API key 来自 `apiKey` 或 `CODEX_API_KEY`：SDK 强制 `cli_auth_credentials_store="ephemeral"`，确认有效配置确为 ephemeral 后才调 `account/login/start`。[E: sdk/typescript/src/appServerAuth.ts:5][E: sdk/typescript/src/appServerAuth.ts:7][E: sdk/typescript/src/appServerAuth.ts:11][E: sdk/typescript/src/appServerAuth.ts:21][E: sdk/typescript/src/appServerAuth.ts:25]

`ThreadOptions` 暴露 `model`、`threadSource`、`sandboxMode`、`workingDirectory`、`skipGitRepoCheck`、`modelReasoningEffort`（含 `max`、`ultra`、`persistent`）、`networkAccessEnabled`、`webSearchMode` / `webSearchEnabled`、`approvalPolicy`、`additionalDirectories`。[E: sdk/typescript/src/threadOptions.ts:11][E: sdk/typescript/src/threadOptions.ts:12][E: sdk/typescript/src/threadOptions.ts:13][E: sdk/typescript/src/threadOptions.ts:17][E: sdk/typescript/src/threadOptions.ts:18][E: sdk/typescript/src/threadOptions.ts:20][E: sdk/typescript/src/threadOptions.ts:21][E: sdk/typescript/src/threadOptions.ts:22][E: sdk/typescript/src/threadOptions.ts:23][E: sdk/typescript/src/threadOptions.ts:24][E: sdk/typescript/src/threadOptions.ts:25][E: sdk/typescript/src/threadOptions.ts:26][E: sdk/typescript/src/threadOptions.ts:27][E: sdk/typescript/src/threadOptions.ts:28][E: sdk/typescript/src/threadOptions.ts:29] `TurnOptions` 暴露 `cyberAccessProgram`、`outputSchema`、实验性 `tools` 和 `signal`。[E: sdk/typescript/src/turnOptions.ts:10][E: sdk/typescript/src/turnOptions.ts:12][E: sdk/typescript/src/turnOptions.ts:17][E: sdk/typescript/src/turnOptions.ts:19]

## Run control flow

`runStreamed()` 返回 `runStreamedInternal()` 的 generator；后者组装 `TurnTools` 并委托给 `runAppServerTurn()`。[E: sdk/typescript/src/thread.ts:60][E: sdk/typescript/src/thread.ts:61][E: sdk/typescript/src/thread.ts:70][E: sdk/typescript/src/thread.ts:71] 一个 turn 的流程：

1. `appServerOptions()` 校验 schema、解析 cwd、做 git repo 检查并生成参数；不在 repo 内且未设 `skipGitRepoCheck` 时报错。[E: sdk/typescript/src/appServer.ts:87][E: sdk/typescript/src/appServerOptions.ts:33][E: sdk/typescript/src/appServerOptions.ts:36][E: sdk/typescript/src/appServerOptions.ts:37][E: sdk/typescript/src/appServerOptions.ts:125]
2. spawn app-server 后发 `initialize`（`experimentalApi: true`）和 `initialized`。[E: sdk/typescript/src/appServer.ts:94][E: sdk/typescript/src/appServer.ts:195][E: sdk/typescript/src/appServer.ts:197][E: sdk/typescript/src/appServer.ts:201]
3. resume 时先解析 thread id（非 UUID 值按 title 经 `thread/list` 查找，歧义即报错），再发 `thread/resume`；否则发 `thread/start`，携带 `dynamicTools`；按 title 查找无匹配时也走 `thread/start`。有 API key，或 resume 时带显式覆盖项时，`thread/start` / `thread/resume` 之前还会先调 `config/read`（API key 情况下再登录）。[E: sdk/typescript/src/appServer.ts:205][E: sdk/typescript/src/appServer.ts:212][E: sdk/typescript/src/appServer.ts:216][E: sdk/typescript/src/appServerResume.ts:72][E: sdk/typescript/src/appServer.ts:202][E: sdk/typescript/src/appServer.ts:232][E: sdk/typescript/src/appServer.ts:237][E: sdk/typescript/src/appServer.ts:242][E: sdk/typescript/src/appServerResume.ts:17][E: sdk/typescript/src/appServerResume.ts:23][E: sdk/typescript/src/appServerResume.ts:47][E: sdk/typescript/src/appServerResume.ts:75]
4. 收到 thread 响应后发 `turn/start`，并 yield `thread.started`。[E: sdk/typescript/src/appServer.ts:255][E: sdk/typescript/src/appServer.ts:265][E: sdk/typescript/src/appServer.ts:268]
5. 通知经 `AppServerEvents` 适配；`turn.failed` 在事件交付后以 error 结束，`interrupted` 抛 `Turn interrupted`。[E: sdk/typescript/src/appServer.ts:380][E: sdk/typescript/src/appServer.ts:383][E: sdk/typescript/src/appServer.ts:387]

SDK 是非交互的：MCP elicitation 一律回 `cancel`，其他非 `item/tool/call` 的 server request 回 `-32601`，因此无法批准 approval。[E: sdk/typescript/src/appServer.ts:323][E: sdk/typescript/src/appServer.ts:335][E: sdk/typescript/src/appServer.ts:342] 自定义 rules 解析失败时拒绝运行 turn。[E: sdk/typescript/src/appServer.ts:352][E: sdk/typescript/src/appServer.ts:353][E: sdk/typescript/src/appServer.ts:355]

取消（`AbortSignal` 或丢弃 iterator）时发 `turn/interrupt`、关闭 stdin，2 秒后仍存活则 SIGKILL。[E: sdk/typescript/src/appServer.ts:155][E: sdk/typescript/src/appServer.ts:170][E: sdk/typescript/src/appServer.ts:186][E: sdk/typescript/src/appServer.ts:187][E: sdk/typescript/src/appServer.ts:428] 存在 active goal 时，SDK 在同一进程上继续跟随后续 goal turn（设了 `outputSchema` 或处于 plan mode 时不跟随），最多等 30 秒。[E: sdk/typescript/src/appServer.ts:260][E: sdk/typescript/src/appServer.ts:262][E: sdk/typescript/src/appServerGoals.ts:72][E: sdk/typescript/src/appServerGoals.ts:73][E: sdk/typescript/src/appServerGoals.ts:76]

`Thread.run()` 消费同一流：`turn.started` 清空 final response，收集 `item.completed`，最后一个 `agent_message` 为 `finalResponse`，多个 `turn.completed` 的 usage 累加。[E: sdk/typescript/src/thread.ts:96][E: sdk/typescript/src/thread.ts:97][E: sdk/typescript/src/thread.ts:98][E: sdk/typescript/src/thread.ts:99][E: sdk/typescript/src/thread.ts:101][E: sdk/typescript/src/thread.ts:103][E: sdk/typescript/src/thread.ts:104][E: sdk/typescript/src/thread.ts:108]

## Input 与 function tools

`UserInput` 支持 `text` 和 `local_image`；`Input` 为 string 或数组。[E: sdk/typescript/src/thread.ts:28][E: sdk/typescript/src/thread.ts:30][E: sdk/typescript/src/thread.ts:34][E: sdk/typescript/src/thread.ts:38] 图片以 `localImage` 项排在前面，所有文本段以空行拼成一个 `text` 项；空 prompt 报错。[E: sdk/typescript/src/appServerOptions.ts:71][E: sdk/typescript/src/appServerOptions.ts:75][E: sdk/typescript/src/appServerOptions.ts:76][E: sdk/typescript/src/appServerOptions.ts:77]

`FunctionTool`（`name`、`description`、`inputSchema`、`execute`）在宿主进程内执行。新建 thread 的首个 turn 定义 tool schema，同一 `Thread` 对象的后续 turn 传入不一致的定义会报错（`resumeThread()` 得到的对象没有已登记 schema，SDK 不做此校验）；host 异常只向模型返回 `Tool failed`。[E: sdk/typescript/src/functionTools.ts:5][E: sdk/typescript/src/functionTools.ts:6][E: sdk/typescript/src/functionTools.ts:7][E: sdk/typescript/src/functionTools.ts:9][E: sdk/typescript/src/functionTools.ts:11][E: sdk/typescript/src/functionTools.ts:38][E: sdk/typescript/src/functionTools.ts:40][E: sdk/typescript/src/functionTools.ts:57][E: sdk/typescript/src/functionTools.ts:61][E: sdk/typescript/src/thread.ts:80][E: sdk/typescript/src/thread.ts:83][E: sdk/typescript/src/appServer.ts:304]

## 设计动机

从 `exec` JSONL 切到 app-server 协议后，SDK 能使用 dynamic tools、`turn/interrupt` 等双向能力，同时保持原有 `ThreadEvent` 形状以兼容调用方。[I]

## Sources

- `sdk/typescript/src/codex.ts`
- `sdk/typescript/src/thread.ts`
- `sdk/typescript/src/cli.ts`
- `sdk/typescript/src/appServer.ts`
- `sdk/typescript/src/appServerOptions.ts`
- `sdk/typescript/src/appServerAuth.ts`
- `sdk/typescript/src/appServerResume.ts`
- `sdk/typescript/src/appServerGoals.ts`
- `sdk/typescript/src/codexOptions.ts`
- `sdk/typescript/src/threadOptions.ts`
- `sdk/typescript/src/turnOptions.ts`
- `sdk/typescript/src/functionTools.ts`

## 相关

- `sdk.ts-events-items` -> [TypeScript events/items](ts-events-items.md)
- `sdk.ts-structured-output` -> [TypeScript structured output](ts-structured-output.md)
- `sdk.sdk-architecture` -> [SDK 架构对照](sdk-architecture.md)
