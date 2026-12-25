---
id: spine.overview
title: pi 源码总览
kind: flow
tier: T0
pkg: cross
source:
  - README.md
  - package.json
  - pi-test.sh
  - flake.nix
  - packages/telemetry/package.json
  - packages/schema/package.json
  - packages/schema/src/index.ts
  - packages/chord/package.json
  - packages/chord/src/index.ts
  - packages/codemode/package.json
  - packages/codemode/src/index.ts
  - packages/codemode/src/runtime/host.ts
  - packages/mcp/package.json
  - packages/mcp/src/index.ts
  - packages/mcp/src/client.ts
  - packages/durable/package.json
  - packages/durable/src/index.ts
  - packages/durable/src/harness/harness.ts
  - packages/durable/src/session/session.ts
  - packages/durable/src/tools/index.ts
  - packages/durable/src/storage/sqlite/node.ts
  - packages/env/package.json
  - packages/env/src/index.ts
  - packages/coding-agent/src/main.ts
  - packages/coding-agent/src/core/agent-session-runtime.ts
  - packages/coding-agent/src/core/agent-session-services.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/model-runtime.ts
  - packages/coding-agent/src/core/model-registry.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/tools/bash.ts
  - packages/coding-agent/src/core/tools/read.ts
  - packages/coding-agent/src/core/slash-commands.ts
  - packages/coding-agent/src/core/session-manager.ts
  - packages/coding-agent/src/extensions/index.ts
  - packages/coding-agent/src/extensions/mcp/cli.lazy.ts
  - packages/coding-agent/src/package-manager-cli.ts
  - packages/coding-agent/src/modes/rpc/rpc-types.ts
  - packages/coding-agent/src/modes/rpc/rpc-mode.ts
  - packages/coding-agent/package.json
  - packages/coding-agent/CHANGELOG.md
  - packages/coding-agent/test/builtin-tool-strict-mode.test.ts
  - packages/agent/src/index.ts
  - packages/agent/src/agent.ts
  - packages/agent/src/agent-loop.ts
  - packages/agent/src/stream-fn.ts
  - packages/agent/src/types.ts
  - packages/agent/src/proxy.ts
  - packages/agent/package.json
  - packages/agent/CHANGELOG.md
  - packages/ai/src/models.ts
  - packages/ai/src/types.ts
  - packages/ai/src/providers/all.ts
  - packages/ai/src/utils/transcript.ts
  - packages/ai/package.json
  - packages/evals/package.json
  - packages/tui/package.json
  - apps/roam/package.json
symbols:
  - main
  - Agent
  - runAgentLoop
  - getDefaultStreamFn
  - setDefaultStreamFn
  - streamProxy
  - AgentSession
  - ModelRuntime
  - ModelRegistry
  - Models
  - createSession
  - Harness
  - McpClient
  - CodemodeSandbox
  - RemoteExecutionEnv
  - compile
  - ROOT_CONVERSATION_ID
related:
  - spine.layered-architecture
  - spine.process-lifecycle
  - spine.agent-loop
  - spine.provider-stream
  - spine.session-state-model
  - spine.extension-lifecycle
  - subsys.schema.validator
  - subsys.env.remote-execution
  - subsys.chord.runtime
  - subsys.chord.delta
  - subsys.chord.plugins-surfaces
  - subsys.durable.runtime
  - subsys.durable.storage
  - subsys.ai.google-interactions
  - surface.roam.overview
  - subsys.roam.architecture
  - ref.package-index
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `spine.overview` 描述 Pi monorepo（公开包锁步版本 **1.11.0**，`[Unreleased]` 含 Radius MCP 安装描述变更与 bash spawn 计时修复 `#11613`，wiki target SHA `cd9c7cd4bc`）从 `pi-coding-agent` CLI 产品入口，经 `pi-agent-core` `Agent` loop，再到 multi-provider `pi-ai` streaming 的端到端主路径。一阶 `packages/*` 共 **12** 个：`telemetry`、`schema`、`chord`、`tui`、`codemode`、`mcp`、`ai`、`durable`、`env`、`agent`、`coding-agent`、`evals`；另增 `apps/*`（`roam`、`roam-mac`、`roam-windows`）。`@earendil-works/pi-agent-core` 只导出 `Agent` / loop / proxy stream / types；**可复用 session/harness 在 `pi-durable`**（含 SQLite 与可选 `pi-env` SSH 远端执行），不是 coding-agent `SessionManager` JSONL 的替代。`pi-coding-agent` 自 1.2.0 起不再依赖 `@earendil-works/chord`，而是依赖 `@earendil-works/pi-schema`。旧的 `packages/protocol`、`packages/client`、`packages/server` 与 `packages/coding-agent/src/{client,cli/experimental}` 已删除；`packages/coding-agent/src/experimental/source-resolver.ts` 仍保留并被 `pi-test.sh:84`、`packages/coding-agent/package.json:39-40` 及多处测试/脚本引用。[E: pi-test.sh:84] [E: packages/coding-agent/package.json:39] [E: packages/coding-agent/package.json:40]

## 能回答的问题

- Pi monorepo 当前 workspace 如何组成：12 个一阶源码包 + `apps/*`（`roam` / `roam-mac` / `roam-windows`）+ 3 个 extension examples？
- 根 `build` 顺序为什么是 `telemetry → schema → chord → tui → codemode → mcp → ai → durable → env → agent → coding-agent`，哪些目录不在根 `build` 里？
- `main()` 怎样把 `--agent-dir`、argv、settings、session、trust、`pi auth`、`pi mcp` 子命令和 mode 组装成一次可运行的 coding agent session？
- `pi-agent-core`、`pi-durable`、`pi-env`、`pi-coding-agent` 与 `apps/roam` 各自承担什么职责边界？
- 模型与 provider streaming（43 个 `builtinProviders()` + `googleAiUltraProvider(client)`、11 个 `KnownApi`）如何在 `pi-ai`、`ModelRuntime` 与 `Agent` stream function 之间交接？
- 内置工具、MCP、codemode、slash commands、RPC、schema 校验与 managed installer 的 ground truth 文件在哪里？

## 总览图

```mermaid
flowchart TD
  CLI["pi-coding-agent main(cliArgs)"] --> AgentDir["applyAgentDirArg(--agent-dir)"]
  AgentDir --> AuthCmd["pi auth login|logout|check|print-*"]
  AgentDir --> McpCmd["pi mcp subcommand"]
  AgentDir --> Parse["parseArgs + resolveAppMode"]
  Parse --> RuntimeFactory["CreateAgentSessionRuntimeFactory"]
  RuntimeFactory --> Services["createAgentSessionServices(cwd, agentDir)"]
  Services --> Registry["ModelRuntime + ResourceLoader + SettingsManager"]
  RuntimeFactory --> SDK["createAgentSessionFromServices"]
  SDK --> Session["AgentSession product facade"]
  SDK --> CoreAgent["pi-agent-core Agent"]
  Session --> ToolDefs["Built-in 8 + extension tool definitions"]
  Session --> BuiltIns["built-in extensions: llama.cpp / codemode / tool-search / mcp"]
  CoreAgent --> Loop["runAgentLoop / runAgentLoopContinue"]
  Loop --> LLM["streamAssistantResponse"]
  LLM --> StreamFn["coding-agent streamFn"]
  StreamFn --> PiAI["ModelRuntime.streamSimple -> pi-ai Provider"]
  PiAI --> Wire["11 KnownApi / 3 Image / 5 Classifier"]
  Loop --> ToolExec["validate + execute tool calls"]
  ToolExec --> Session
  CLI --> Modes["interactive / rpc / print mode"]
  Modes --> Session
  Telemetry["pi-telemetry contracts"] --> Chord["@earendil-works/chord v2"]
  Schema["pi-schema no-eval validator"] --> Chord
  Schema --> McpPkg["pi-mcp McpClient"]
  Schema --> PiAI
  Schema --> CoreAgent
  Schema --> Session
  Telemetry --> PiAI
  Codemode["pi-codemode CodemodeSandbox"] -.-> BuiltIns
  McpPkg -.-> BuiltIns
  Chord --> Durable["pi-durable createSession + Harness"]
  PiAI --> Durable
  Codemode --> Durable
  Chord --> Env["pi-env RemoteExecutionEnv"]
  Durable --> Env
  Durable --> Roam["apps/roam (pi-roam)"]
  Env --> Roam
  Chord --> Roam
```

## 端到端主路径

1. `README.md` 把 Pi 定义为可定制的 agent harness；产品入口是 `@earendil-works/pi-coding-agent`。All Packages 表列出 chord、telemetry、ai、durable、agent-core、coding-agent、tui 这组用户可见库；实际 `packages/*` 源码包是 **12** 个，另含 `schema`、`codemode`、`mcp`、`env`、`evals`。[E: README.md:15] [E: README.md:78] [E: README.md:79] [E: README.md:80] [E: README.md:81] [E: README.md:82] [E: README.md:83] [E: README.md:84] 公开包锁步版本 **1.11.0**；coding-agent changelog 的 `[Unreleased]` 记录了 Radius MCP install description 变更与 bash spawn 计时修复（`#11613`），其下已发布版本为 `[1.11.0]`。[E: packages/coding-agent/package.json:3] [E: packages/coding-agent/CHANGELOG.md:3] [E: packages/coding-agent/CHANGELOG.md:13]
2. 根 `workspaces` 包含 `packages/*`、`apps/*`，再显式列入 3 个 coding-agent extension examples（`with-deps`、`custom-provider-anthropic`、`gondolin`）。`sandbox` 已删除，`custom-provider-gitlab-duo` 仍在磁盘但不在根 `workspaces`。[E: package.json:6] [E: package.json:7] [E: package.json:8] [E: package.json:9] [E: package.json:10] `packages/*` 共 **12** 个目录：`agent`、`ai`、`chord`、`codemode`、`coding-agent`、`durable`、`env`、`evals`、`mcp`、`schema`、`telemetry`、`tui`。根 `build` / `build:offline` 顺序是 **`telemetry → schema → chord → tui → codemode → mcp → ai → durable → env → agent → coding-agent`**；`evals`（`private: true`）与 `apps/roam` 不在根 `build` 脚本里。[E: package.json:14] [E: package.json:15] [E: packages/evals/package.json:2] [E: packages/evals/package.json:4]
3. 产品提供 Nix flake 与 pi.dev managed installer。`flake.nix` 描述为 `Pi coding agent`，README 入口是 `nix run github:earendil-works/pi/stable`。[E: flake.nix:2] [E: README.md:59] managed installer 在 Unix 上是 `curl -fsSL https://pi.dev/install.sh | sh`（Windows 为 `irm https://pi.dev/install.ps1 | iex`），pin 全部依赖并用 `pi update` 升级；直接 `npm install -g --ignore-scripts` 不 pin 传递依赖。[E: README.md:28] [E: README.md:34] [E: README.md:40] `main()` 启动时调用 `cleanupManagedInstall()` 清理 staging 目录。[E: packages/coding-agent/src/main.ts:636] [E: packages/coding-agent/src/package-manager-cli.ts:201]
4. `@earendil-works/pi-telemetry` 与 `@earendil-works/pi-schema` 是最底层的零 Pi 依赖库。`pi-telemetry` 提供 vendor-neutral telemetry contracts 与 typed schema utilities；`pi-schema` 提供无 `eval` 的 JSON Schema validator / builders（draft 2020-12 与 draft-7），导出 `compile`、`Validator`、`CoercingValidator`。[E: packages/telemetry/package.json:2] [E: packages/telemetry/package.json:4] [E: packages/schema/package.json:2] [E: packages/schema/package.json:4] [E: packages/schema/src/index.ts:36]
5. `@earendil-works/chord`（v2，标注 experimental，见 `packages/chord/src/index.ts:1`）是跨进程 object runtime：contracts、documents、store、links、plugins（热重载）、HTTP、web 与 terminal clients，依赖 `pi-schema` 与 `pi-telemetry`。[E: packages/chord/package.json:2] [E: packages/chord/package.json:4] [E: packages/chord/package.json:163] [E: packages/chord/package.json:164] 根入口导出 `./contracts`、`./data`、`./documents`、`./host`、`./jobs`、`./link`、`./registries`、`./state`、`./store`、`./surfaces` 等模块，不再使用旧的 `defineFacet` / `replicatedState` API。[E: packages/chord/src/index.ts:5] [E: packages/chord/src/index.ts:7] [E: packages/chord/src/index.ts:8] [E: packages/chord/src/index.ts:12] [E: packages/chord/src/index.ts:51]
6. `@earendil-works/pi-codemode` 运行依赖只有 `quickjs-wasi`，根入口导出 `CodemodeSandbox`（worker 线程 + QuickJS WASM VM）。[E: packages/codemode/package.json:2] [E: packages/codemode/package.json:80] [E: packages/codemode/src/index.ts:14] [E: packages/codemode/src/runtime/host.ts:84] `@earendil-works/pi-mcp` 是独立 MCP client，运行依赖 `pi-schema` 与 `cross-spawn`，根入口导出 `McpClient`。[E: packages/mcp/package.json:2] [E: packages/mcp/package.json:59] [E: packages/mcp/package.json:60] [E: packages/mcp/src/index.ts:3] [E: packages/mcp/src/client.ts:267]
7. `@earendil-works/pi-durable` 导出 `createSession`、`Harness`、`defineTask`、`defineTool`、`MemoryStorage`、`ROOT_CONVERSATION_ID`、`defineDoc` / `defineDocFamily`；运行依赖 `chord`、`pi-ai`、`pi-codemode`、外部 `@earendil-works/pi-images`、`pi-schema`、`pi-telemetry`、`@silvia-odwyer/photon`、`diff`。[E: packages/durable/package.json:2] [E: packages/durable/package.json:186] [E: packages/durable/package.json:187] [E: packages/durable/package.json:188] [E: packages/durable/package.json:189] [E: packages/durable/package.json:190] [E: packages/durable/package.json:191] [E: packages/durable/package.json:192] [E: packages/durable/package.json:193] [E: packages/durable/src/index.ts:2] [E: packages/durable/src/index.ts:34] [E: packages/durable/src/index.ts:41] [E: packages/durable/src/index.ts:150] [E: packages/durable/src/index.ts:160] [E: packages/durable/src/index.ts:161] [E: packages/durable/src/index.ts:256] [E: packages/durable/src/session/session.ts:143] [E: packages/durable/src/harness/harness.ts:635] SQLite 适配器在本包 `./storage/sqlite/node`（`openNodeSqliteStorage`）。[E: packages/durable/src/storage/sqlite/node.ts:15] `@earendil-works/pi-env` 为 `pi-durable` 提供 SSH 部署的远端 daemon 与 `RemoteExecutionEnv` 客户端，运行依赖 `chord` 与 `pi-durable`。[E: packages/env/package.json:2] [E: packages/env/package.json:4] [E: packages/env/package.json:49] [E: packages/env/package.json:50] [E: packages/env/src/index.ts:18]
8. `pi-agent-core` 运行依赖只剩 `pi-ai` 与 `pi-schema`；根入口只导出 `agent.ts`、`agent-loop.ts`、`proxy.ts`、`setDefaultStreamFn` 与 `types.ts`。[E: packages/agent/package.json:26] [E: packages/agent/package.json:27] [E: packages/agent/src/index.ts:1] [E: packages/agent/src/index.ts:2] [E: packages/agent/src/index.ts:3] [E: packages/agent/src/index.ts:4] [E: packages/agent/src/index.ts:5] `pi-coding-agent` 运行依赖 `pi-agent-core`、`pi-ai`、`pi-codemode`、`pi-mcp`、`pi-schema`、`pi-tui`，**不再依赖 `chord` 或 `pi-durable`**；`exports` 只暴露 `.` 与 `./rpc-entry`。默认 CLI 会话仍是 `SessionManager` v3 JSONL。[E: packages/coding-agent/package.json:14] [E: packages/coding-agent/package.json:44] [E: packages/coding-agent/package.json:45] [E: packages/coding-agent/package.json:46] [E: packages/coding-agent/package.json:47] [E: packages/coding-agent/package.json:48] [E: packages/coding-agent/package.json:49] [E: packages/coding-agent/src/core/session-manager.ts:41]
9. `apps/*` 收录 Pi Roam：服务器与 CLI `@earendil-works/pi-roam`（`apps/roam`，要求 Node `>=26.15.1`，依赖 `chord`、`pi-ai`、`pi-codemode`、`pi-durable`、`pi-env`、`pi-mcp`、`pi-schema` 等），以及原生桌面端 `apps/roam-mac`（Swift / `PiKit` / `Pi.xcodeproj`）和 `apps/roam-windows`（C# / .NET / `Pi.slnx` / `Pi.Core`）。[E: package.json:7] [E: apps/roam/package.json:2] [E: apps/roam/package.json:4] [E: apps/roam/package.json:129]
10. `main(cliArgs)` 是 `pi-coding-agent` 的 CLI 入口：先执行 `applyAgentDirArg(cliArgs)`（让 `--agent-dir` 生效于子命令前）、`takeProgramResumeToken()`（OSC 7577）与 `setThemeJsonValidator(validateThemeJson)`，再依次处理 `runAuthCommand`（含 `login`/`logout`/`check`/`print-api-key`/`print-bearer-token`）、`cleanupManagedInstall()`、package/config 子命令、以及懒加载的 `pi mcp` 子命令，随后进入 `parseArgs(args)`。[E: packages/coding-agent/src/main.ts:606] [E: packages/coding-agent/src/main.ts:610] [E: packages/coding-agent/src/main.ts:619] [E: packages/coding-agent/src/main.ts:621] [E: packages/coding-agent/src/main.ts:629] [E: packages/coding-agent/src/main.ts:636] [E: packages/coding-agent/src/main.ts:655] [E: packages/coding-agent/src/main.ts:668] [E: packages/coding-agent/src/main.ts:672] [E: packages/coding-agent/src/main.ts:678] [E: packages/coding-agent/src/extensions/mcp/cli.lazy.ts:2]
11. `resolveAppMode()` 决定 app mode：`rpc` 与 `json` 走显式 mode；`--print` 或非 TTY stdin/stdout 进入 print mode；其余进入 interactive mode。[E: packages/coding-agent/src/main.ts:110] [E: packages/coding-agent/src/main.ts:111] [E: packages/coding-agent/src/main.ts:114] [E: packages/coding-agent/src/main.ts:117] [E: packages/coding-agent/src/main.ts:120]
12. `createSessionManager()` 选择产品级 `SessionManager`：`--no-session` / help / list models 走 in-memory；`--fork` / `--session` / `--resume` / `--continue` / `--session-id` 分别 fork、open、select、continue 或 create。[E: packages/coding-agent/src/main.ts:400] [E: packages/coding-agent/src/main.ts:406] [E: packages/coding-agent/src/main.ts:410] [E: packages/coding-agent/src/main.ts:433] [E: packages/coding-agent/src/main.ts:457] [E: packages/coding-agent/src/main.ts:474] [E: packages/coding-agent/src/main.ts:478] [E: packages/coding-agent/src/main.ts:490]
13. `main()` 创建 `CreateAgentSessionRuntimeFactory`：在目标 cwd 下调用 `createAgentSessionServices()` 得到 `SettingsManager`、`ModelRuntime`、`ResourceLoader`（`--no-mcp` 传 `disabledBuiltinExtensions: ["mcp"]`），并在 `help` / `listModels` 时提前打印退出；否则把 model / thinking / scoped models / tool allow-deny / custom tools 交给 `createAgentSessionFromServices()`。[E: packages/coding-agent/src/main.ts:810] [E: packages/coding-agent/src/main.ts:827] [E: packages/coding-agent/src/main.ts:865] [E: packages/coding-agent/src/main.ts:933] [E: packages/coding-agent/src/main.ts:945]
14. `createAgentSessionRuntime()` 用该 factory 构造 `AgentSessionRuntime`；`switchSession()` / `newSession()` / `fork()` / `importFromJsonl()` 都通过保存的 `createRuntime` 重建并替换当前 runtime，并在退役旧 model runtime 时调用 `ModelRuntime.dispose()`。[E: packages/coding-agent/src/core/agent-session-runtime.ts:77] [E: packages/coding-agent/src/core/agent-session-runtime.ts:227] [E: packages/coding-agent/src/core/agent-session-runtime.ts:261] [E: packages/coding-agent/src/core/agent-session-runtime.ts:297] [E: packages/coding-agent/src/core/agent-session-runtime.ts:395] [E: packages/coding-agent/src/core/agent-session-runtime.ts:474] [E: packages/coding-agent/src/core/model-runtime.ts:676]
15. `createAgentSession()` 创建 core `Agent`，注入 coding-agent 的 `convertToLlm` wrapper、provider `streamFn`（内部 `ModelRuntime.streamSimple()`）、extension hooks、queue mode、transport、thinking budgets 与 `CacheWarmer`，然后创建 `AgentSession` facade。[E: packages/coding-agent/src/core/sdk.ts:192] [E: packages/coding-agent/src/core/sdk.ts:325] [E: packages/coding-agent/src/core/sdk.ts:396] [E: packages/coding-agent/src/core/sdk.ts:415] [E: packages/coding-agent/src/core/sdk.ts:448]
16. `Agent.prompt()` / `Agent.continue()` 是 stateful wrapper 到 loop 的调用点：`prompt()` 规范化输入后走 `runPromptMessages()` → `runAgentLoop()`；`continue()` 在最后一条消息不是 assistant 时走 `runContinuation()` → `runAgentLoopContinue()`，否则在 steering / follow-up 队列非空时改走 `runPromptMessages()`。[E: packages/agent/src/agent.ts:387] [E: packages/agent/src/agent.ts:398] [E: packages/agent/src/agent.ts:411] [E: packages/agent/src/agent.ts:417] [E: packages/agent/src/agent.ts:451] [E: packages/agent/src/agent.ts:464]
17. `runAgentLoop()` 把 prompt 追加到 context，emit `agent_start` / `turn_start` / message 事件后进入 `runLoop()`；`runLoop()` 负责 `prepareRequest`、assistant streaming、tool call detection、tool execution、`finishTurn`、`turn_end`、steering / follow-up polling。未传 `streamFn` 时走 `getDefaultStreamFn()`；`coding-agent` SDK 顶层通过 `setDefaultStreamFn(streamSimple)` 安装默认值。[E: packages/agent/src/agent-loop.ts:111] [E: packages/agent/src/agent-loop.ts:126] [E: packages/agent/src/agent-loop.ts:133] [E: packages/agent/src/agent-loop.ts:251] [E: packages/agent/src/agent-loop.ts:295] [E: packages/agent/src/stream-fn.ts:15] [E: packages/coding-agent/src/core/sdk.ts:47]
18. `streamAssistantResponse()` 先跑 `transformContext`，再 `convertToLlm`、`normalizeContext()` 折成 `TranscriptContext`，并合并 `DEFAULT_AGENT_IDENTITY` 后调用 `streamFunction`。[E: packages/agent/src/agent-loop.ts:398] [E: packages/agent/src/agent-loop.ts:404] [E: packages/agent/src/agent-loop.ts:406] [E: packages/agent/src/agent-loop.ts:415] [E: packages/ai/src/utils/transcript.ts:30] [E: packages/agent/src/types.ts:33] tool execution 若 `toolExecution === "sequential"` 或任一目标工具 `executionMode === "sequential"` 则串行，否则并行。[E: packages/agent/src/agent-loop.ts:518] [E: packages/agent/src/agent-loop.ts:529]
19. `main()` 最后按 app mode 派发：`rpc` 调 `runRpcMode(runtime)`，`interactive` 创建 `InteractiveMode(runtime, ...)` 并 `run()`（传入 `programResumeToken` 与 `programResumeFlags`），其余 print / json 调 `runPrintMode(runtime, ...)`。[E: packages/coding-agent/src/main.ts:1044] [E: packages/coding-agent/src/main.ts:1046] [E: packages/coding-agent/src/main.ts:1047] [E: packages/coding-agent/src/main.ts:1061] [E: packages/coding-agent/src/main.ts:1062] [E: packages/coding-agent/src/main.ts:1084] [E: packages/coding-agent/src/main.ts:1087]

## 包边界

`@earendil-works/pi-telemetry` 是 vendor-neutral telemetry contracts，无 Pi workspace 依赖。[E: packages/telemetry/package.json:4] `@earendil-works/pi-schema` 是无 `eval` 的 JSON Schema 编译器与类型构建器，被 `chord`、`mcp`、`ai`、`durable`、`agent`、`coding-agent` 共同依赖。[E: packages/schema/package.json:4] [E: packages/chord/package.json:163] [E: packages/mcp/package.json:59] [E: packages/ai/package.json:86] [E: packages/durable/package.json:190] [E: packages/agent/package.json:27] [E: packages/coding-agent/package.json:48]

`@earendil-works/chord` 是跨进程 object runtime（contracts / documents / store / links / plugins / surfaces），依赖 `pi-schema` 与 `pi-telemetry`；服务于 `pi-durable`、`pi-env` 与 `apps/roam`，**不再被 `pi-coding-agent` 依赖**。[E: packages/chord/package.json:4] [E: packages/chord/package.json:163] [E: packages/chord/package.json:164] [E: packages/coding-agent/package.json:43]

`@earendil-works/pi-codemode` 提供 QuickJS WASM sandbox（`CodemodeSandbox`），无 Pi workspace 依赖；`@earendil-works/pi-mcp` 提供独立 `McpClient`，运行依赖 `pi-schema` 与 `cross-spawn`。[E: packages/codemode/package.json:80] [E: packages/codemode/src/runtime/host.ts:84] [E: packages/mcp/package.json:59] [E: packages/mcp/src/client.ts:267] `coding-agent` 把它们装配为内置 replaceable 扩展：`builtInExtensions` 含不可替换 `llama.cpp`，以及 replaceable `codemode`、`tool-search`、`mcp`。[E: packages/coding-agent/src/extensions/index.ts:7] [E: packages/coding-agent/src/extensions/index.ts:11] [E: packages/coding-agent/src/extensions/index.ts:12] [E: packages/coding-agent/src/extensions/index.ts:13]

`@earendil-works/pi-durable` 提供 `createSession(storage)` Session kernel、`Harness.open()` 可复用 harness、document tokens，以及 Memory / JSONL / IndexedDB / Store / SQLite `Storage`。`./tools` 导出 `createCodingTools()` / `CodingTools` 扩展，调用方自行安装，不是 coding-agent 的 `SessionManager` JSONL。[E: packages/durable/src/index.ts:150] [E: packages/durable/src/harness/harness.ts:635] [E: packages/durable/src/tools/index.ts:34] [E: packages/durable/src/tools/index.ts:46] `@earendil-works/pi-env` 提供部署到 SSH 远端的 daemon 与 `RemoteExecutionEnv` 客户端，依赖 `chord` 与 `pi-durable`。[E: packages/env/package.json:49] [E: packages/env/package.json:50] [E: packages/env/src/index.ts:18]

`pi-agent-core` 是可复用 **Agent loop**（不是 session/harness 包）：`Agent` 持有 transcript、listener、steering / follow-up queue、`streamFunction` 与 hooks；`runAgentLoop` / `runAgentLoopContinue` 消费 context snapshot、loop config、event sink 和 `StreamFn`；`streamProxy()` 把请求转发到服务端。[E: packages/agent/src/agent.ts:196] [E: packages/agent/src/agent-loop.ts:111] [E: packages/agent/src/agent-loop.ts:137] [E: packages/agent/src/proxy.ts:108]

`pi-coding-agent` 是产品装配层：`main()` 管理 `--agent-dir`、argv、settings、session、trust、runtime 与 mode dispatch；`AgentSession` 把 `Agent`、`SessionManager`（`CURRENT_SESSION_VERSION = 3`）、`SettingsManager`、`ResourceLoader`、`ModelRuntime` 封装成产品会话。[E: packages/coding-agent/src/core/agent-session-services.ts:220] [E: packages/coding-agent/src/core/sdk.ts:448] [E: packages/coding-agent/src/core/session-manager.ts:41] [E: packages/coding-agent/src/core/session-manager.ts:999] 本地 RPC mode 由 `runRpcMode()` 读取 JSONL stdin 的 `RpcCommand`。[E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:55] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:20]

`pi-ai` 是 provider / runtime LLM API 层：`builtinProviders()` 构造 **43** 个 built-in provider factory（`all.ts:49` 同时再导出 `googleAiUltraProvider` 与 `radiusProvider`；`radiusProvider()` 已在 `builtinProviders()` 内，仅 `googleAiUltraProvider(client)` 不进 `builtinProviders()`），静态 `*.models.ts` 分片共 **44** 个；wire API 含 **11** 个 `KnownApi`（新增 `google-interactions`）、**3** 个 `KnownImageApi`、**5** 个 `KnownClassifierApi`。[E: packages/ai/src/providers/all.ts:49] [E: packages/ai/src/providers/all.ts:135] [E: packages/ai/src/providers/all.ts:169] [E: packages/ai/src/providers/all.ts:184] [E: packages/ai/src/types.ts:67] [E: packages/ai/src/types.ts:82] [E: packages/ai/src/types.ts:86]

`pi-tui` 是差分渲染终端 UI 库。[E: packages/tui/package.json:4] `pi-evals` 是 `private: true` 的评测消费者，脚本包含 `eval:host`、`eval:audit`、`eval:docs`。[E: packages/evals/package.json:4] [E: packages/evals/package.json:6]

`apps/roam`（`@earendil-works/pi-roam`）、`apps/roam-mac` 与 `apps/roam-windows` 构成基于 `chord` + `pi-durable` + `pi-env` + `pi-ai` 的 Roam 产品栈（详见 [surface.roam.overview](../surface/roam/overview.md) 与 [subsys.roam.architecture](../subsystems/roam/architecture.md)）。[E: apps/roam/package.json:2] [E: apps/roam/package.json:4]

## 关键决策点

`CreateAgentSessionRuntimeFactory` 把 process-global inputs 与 cwd-bound services 分开：factory 接受 cwd、agentDir、sessionManager、sessionStartEvent、projectTrustContext；`createAgentSessionServices()` 在 effective cwd 下创建 `ModelRuntime`、`SettingsManager`、`DefaultResourceLoader`，reload 资源并注册 extension providers。[E: packages/coding-agent/src/main.ts:810] [E: packages/coding-agent/src/core/agent-session-services.ts:135] [E: packages/coding-agent/src/core/agent-session-services.ts:158]

`AgentSession._buildRuntime()` 是产品工具和 extension runtime 的重装点：默认用 `createAllToolDefinitions()` 创建 8 个内置工具，再构造 `ExtensionRunner`；默认 active built-in tools 为 `read`、`bash`、`edit`、`write`。[E: packages/coding-agent/src/core/agent-session.ts:3886] [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3917] [E: packages/coding-agent/src/core/agent-session.ts:3932]

`read` / `bash` / `powershell` / `edit` / `write` 默认带 `constrainedSampling: { type: "json_schema", strict: "prefer" }`，不依赖 `PI_EXPERIMENTAL`；`grep` / `find` / `ls` 未设置该字段。[E: packages/coding-agent/src/core/tools/bash.ts:309] [E: packages/coding-agent/src/core/tools/read.ts:247] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:13] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:18] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:23] [E: packages/coding-agent/test/builtin-tool-strict-mode.test.ts:27]

`ModelRuntime` 是 `pi-coding-agent` 对 `pi-ai` 的产品侧运行时：实现 `Models`，加载 built-ins 与 `models.json`（含 `"type": "classifier" | "image"` 及 overrides），合成 extension provider，提供 `dispose()` 在会话替换退役时停止刷新并等待凭据写入结束。[E: packages/coding-agent/src/core/model-runtime.ts:175] [E: packages/coding-agent/src/core/model-runtime.ts:676] [E: packages/coding-agent/src/core/model-runtime.ts:783] `ModelRegistry` 只是传给 extension 的同步 compatibility facade。[E: packages/coding-agent/src/core/model-registry.ts:48]

根工具链使用 TypeScript **7.1.1-rc**，根与除 `packages/evals`（`packages/evals/package.json` 省略 `engines`）外的所有 `packages/*` 的 `engines.node` 为 `>=22.19.0`；`apps/roam` 要求 `>=26.15.1`。[E: package.json:68] [E: package.json:71] [E: apps/roam/package.json:129]

## Ground Truth 索引

内置工具集 ground truth 在 `packages/coding-agent/src/core/tools/index.ts`：`ToolName` / `allToolNames` 为 8 个（`read`、`bash`、`powershell`、`edit`、`write`、`grep`、`find`、`ls`），`createCodingToolDefinitions()`（4 个）与 `createReadOnlyToolDefinitions()`（4 个）均不含 `powershell`，`createAllToolDefinitions()` 含全部 8 个。[E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:96] [E: packages/coding-agent/src/core/tools/index.ts:164] [E: packages/coding-agent/src/core/tools/index.ts:173] [E: packages/coding-agent/src/core/tools/index.ts:182]

provider 集 ground truth 在 `packages/ai/src/providers/all.ts`：`builtinProviders()` 返回 43 个 factory（含 `radiusProvider()`），`all.ts:49` 同时再导出 `googleAiUltraProvider`（不进 `builtinProviders()`）与 `radiusProvider`，`builtinModels()` 创建 `Models` collection 并逐个 `setProvider()`。[E: packages/ai/src/providers/all.ts:49] [E: packages/ai/src/providers/all.ts:135] [E: packages/ai/src/providers/all.ts:169] [E: packages/ai/src/providers/all.ts:184] [E: packages/ai/src/providers/all.ts:187]

slash command ground truth 在 `BUILTIN_SLASH_COMMANDS`（24 个，不含由 mcp 扩展注册的 `/mcp`）；RPC command union 在 `rpc-types.ts`，派发在 `rpc-mode.ts` 的 `switch (command.type)`。[E: packages/coding-agent/src/core/slash-commands.ts:19] [E: packages/coding-agent/src/core/slash-commands.ts:28] [E: packages/coding-agent/src/modes/rpc/rpc-types.ts:20] [E: packages/coding-agent/src/modes/rpc/rpc-mode.ts:404]

durable、env、schema 的包级 ground truth 分别在 `packages/durable/src/index.ts`、`packages/env/src/index.ts`、`packages/schema/src/index.ts`。[E: packages/durable/src/index.ts:150] [E: packages/env/src/index.ts:18] [E: packages/schema/src/index.ts:36]

## 指向 T1/T2 深挖

- `spine.layered-architecture`：从 package-level 展开 12 个 `packages/*`、`apps/*` 与构建顺序。
- `spine.process-lifecycle`：展开 `--agent-dir`、`pi auth`、`pi mcp`、session selection、project trust、runtime creation、mode dispatch。
- `spine.agent-loop`：展开 `Agent.prompt()` / `runAgentLoop()` 的 streaming、tool calls、`finishTurn`、steering、follow-up 与 `missingToolError`。
- `spine.provider-stream`：展开 `ModelRuntime`、`TranscriptContext`、`resolveTranscriptTools`、43 个 provider 与 11 个 `KnownApi`。
- `spine.session-state-model`：对比产品 `SessionManager` v3 JSONL 与 `pi-durable` `Session` / `Harness`。
- `subsys.schema.validator` / `subsys.env.remote-execution` / `subsys.chord.plugins-surfaces` / `subsys.ai.google-interactions` / `surface.roam.overview` / `subsys.roam.architecture`：覆盖 1.11.0 新增子系统与 Roam 应用层。[I]

## Sources

- README.md
- package.json
- pi-test.sh
- flake.nix
- packages/telemetry/package.json
- packages/schema/package.json
- packages/schema/src/index.ts
- packages/chord/package.json
- packages/chord/src/index.ts
- packages/codemode/package.json
- packages/codemode/src/index.ts
- packages/codemode/src/runtime/host.ts
- packages/mcp/package.json
- packages/mcp/src/index.ts
- packages/mcp/src/client.ts
- packages/durable/package.json
- packages/durable/src/index.ts
- packages/durable/src/harness/harness.ts
- packages/durable/src/session/session.ts
- packages/durable/src/tools/index.ts
- packages/durable/src/storage/sqlite/node.ts
- packages/env/package.json
- packages/env/src/index.ts
- packages/coding-agent/src/main.ts
- packages/coding-agent/src/core/agent-session-runtime.ts
- packages/coding-agent/src/core/agent-session-services.ts
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/core/agent-session.ts
- packages/coding-agent/src/core/model-runtime.ts
- packages/coding-agent/src/core/model-registry.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/tools/bash.ts
- packages/coding-agent/src/core/tools/read.ts
- packages/coding-agent/src/core/slash-commands.ts
- packages/coding-agent/src/core/session-manager.ts
- packages/coding-agent/src/extensions/index.ts
- packages/coding-agent/src/extensions/mcp/cli.lazy.ts
- packages/coding-agent/src/package-manager-cli.ts
- packages/coding-agent/src/modes/rpc/rpc-types.ts
- packages/coding-agent/src/modes/rpc/rpc-mode.ts
- packages/coding-agent/package.json
- packages/coding-agent/CHANGELOG.md
- packages/coding-agent/test/builtin-tool-strict-mode.test.ts
- packages/agent/src/index.ts
- packages/agent/src/agent.ts
- packages/agent/src/agent-loop.ts
- packages/agent/src/stream-fn.ts
- packages/agent/src/types.ts
- packages/agent/src/proxy.ts
- packages/agent/package.json
- packages/agent/CHANGELOG.md
- packages/ai/src/models.ts
- packages/ai/src/types.ts
- packages/ai/src/providers/all.ts
- packages/ai/src/utils/transcript.ts
- packages/ai/package.json
- packages/evals/package.json
- packages/tui/package.json
- apps/roam/package.json

## 相关

- [spine.layered-architecture](layered-architecture.md) - 分层架构与包边界。
- [spine.process-lifecycle](process-lifecycle.md) - 进程生命周期（`--agent-dir` → argv → mode → session）。
- [spine.agent-loop](agent-loop.md) - agent 回合循环（一次 turn）。
- [spine.provider-stream](provider-stream.md) - provider 流式调用（统一 → wire → 归一）。
- [spine.session-state-model](session-state-model.md) - 产品 SessionManager 与 durable Session。
- [spine.extension-lifecycle](extension-lifecycle.md) - 扩展加载；内置 mcp / codemode 由此装配。
- [subsys.schema.validator](../subsystems/schema/validator.md) - 无 eval JSON Schema 校验器。
- [subsys.env.remote-execution](../subsystems/env/remote-execution.md) - SSH 远端执行 daemon 与 `RemoteExecutionEnv`。
- [subsys.chord.runtime](../subsystems/chord/runtime.md) - Chord v2 contracts / documents / store / host。
- [subsys.chord.delta](../subsystems/chord/delta.md) - delta tracking。
- [subsys.chord.plugins-surfaces](../subsystems/chord/plugins-surfaces.md) - Chord plugins 与 client surfaces。
- [subsys.durable.runtime](../subsystems/durable/runtime.md) - `createSession` / document tokens。
- [subsys.durable.storage](../subsystems/durable/storage.md) - Memory / JSONL / SQLite / Store backends。
- [subsys.ai.google-interactions](../subsystems/ai/google-interactions.md) - Google Interactions API adapter。
- [surface.roam.overview](../surface/roam/overview.md) - Pi Roam 产品面与原生桌面端。
- [subsys.roam.architecture](../subsystems/roam/architecture.md) - Pi Roam 服务端与插件架构。
- [ref.package-index](../reference/package-index.md) - monorepo 包索引与工具链。
