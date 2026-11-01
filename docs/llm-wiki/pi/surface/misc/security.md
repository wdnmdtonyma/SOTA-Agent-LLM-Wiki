---
id: surface.misc.security
title: 安全模型
kind: surface
tier: T1
pkg: coding-agent
source:
  - packages/coding-agent/docs/security.md
  - SECURITY.md
  - packages/coding-agent/src/core/trust-manager.ts
  - packages/coding-agent/src/core/project-trust.ts
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/src/core/resource-loader.ts
  - packages/coding-agent/src/core/package-manager.ts
  - packages/coding-agent/docs/packages.md
  - packages/coding-agent/src/core/auth-storage.ts
  - packages/coding-agent/src/core/runtime-credentials.ts
  - packages/coding-agent/src/core/model-runtime.ts
  - packages/coding-agent/src/core/model-registry.ts
  - packages/ai/src/auth/resolve.ts
  - packages/ai/src/models.ts
  - packages/coding-agent/src/core/http-dispatcher.ts
  - packages/coding-agent/src/cli.ts
  - packages/coding-agent/src/cli/setup.ts
  - packages/coding-agent/src/rpc-entry.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/extensions/types.ts
  - packages/coding-agent/src/core/extensions/runner.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/agent/src/agent-loop.ts
symbols: []
related:
  - surface.trust.model
  - surface.misc.containerization
evidence: explicit
status: verified
updated: b9ab918c62
---

> `surface.misc.security` 描述 pi-coding-agent 的用户可见安全边界:Pi 是本地编码代理,默认与启动它的本地用户处在同一 OS 权限边界内;project trust、auth resolution、HTTP dispatcher 和 tool execution hook 都是运行时门控或配置面,不是内置沙箱。

## 能回答的问题

- Pi 的安全边界是不是内置 sandbox?
- project trust 保护什么资源,不保护什么执行行为?
- `~/.pi/agent/auth.json`、`--api-key`、环境变量和 provider auth 的优先级是什么?
- HTTP proxy/idle timeout 配置是不是网络出站安全策略?
- 扩展能否在工具执行前阻止或改写工具调用?
- 不可信仓库或无人值守任务应该放在哪里运行?

## 安全边界总览

Pi 的安全政策把 Pi 定义为在启动它的本地用户权限内运行的 coding agent;监控它的操作或把它放进 container、VM 或其它 sandbox 是用户职责 [E: SECURITY.md:6] [E: SECURITY.md:7] [E: SECURITY.md:8] [E: SECURITY.md:9]。同一政策还把本地用户账号以及该用户可写文件视为与 Pi 进程相同的 trust boundary;如果攻击者已经能改用户 home、workspace、shell startup、环境或 Pi 配置,通常就能影响 Pi 或其它本地开发工具 [E: SECURITY.md:11] [E: SECURITY.md:12] [E: SECURITY.md:13] [E: SECURITY.md:14]。因此,本节点把“能否跨 OS 权限边界”作为安全边界问题,把“模型输出让本地用户态工具做危险事”视作 local-agent 操作风险 [I]。

`packages/coding-agent/docs/security.md` 对用户面的说法更直接:Pi 没有内置 sandbox;内置工具可以按 Pi 进程权限读文件、写文件、编辑文件、运行 shell command,扩展 TypeScript 模块也以相同权限运行 [E: packages/coding-agent/docs/security.md:31] [E: packages/coding-agent/docs/security.md:33]。安全文档把 project trust 定位成 input-loading guard:它阻止仓库在获批前静默改变 Pi settings 或 extensions,但不让不可信代码、不可信 prompt 或模型输出变安全 [E: packages/coding-agent/docs/security.md:37]。仓库级 prompt injection、注释、文档、context file 或 build output 注入被安全文档列为预期 local-agent 风险 [E: packages/coding-agent/docs/security.md:37] [I]。

## Project Trust 是加载门控

project trust 的 ground truth 有两层:文档列出用户可见语义,代码决定何时算作 trust-requiring project。安全文档说明,project trust 控制 Pi 是否加载 project-local settings、resources、packages 和 extensions,且它不是 sandbox,不会限制模型在目录中开始工作后要求 tools 做什么 [E: packages/coding-agent/docs/security.md:5] [E: packages/coding-agent/docs/security.md:7]。代码侧 `TRUST_REQUIRING_PROJECT_CONFIG_RESOURCES` 包含 `.pi/settings.json` 对应的 `settings.json`、`mcp.json`、`extensions`、`skills`、`prompts`、`themes`、`SYSTEM.md` 和 `APPEND_SYSTEM.md` [E: packages/coding-agent/src/core/trust-manager.ts:30] [E: packages/coding-agent/src/core/trust-manager.ts:31] [E: packages/coding-agent/src/core/trust-manager.ts:32] [E: packages/coding-agent/src/core/trust-manager.ts:33] [E: packages/coding-agent/src/core/trust-manager.ts:34] [E: packages/coding-agent/src/core/trust-manager.ts:35] [E: packages/coding-agent/src/core/trust-manager.ts:36] [E: packages/coding-agent/src/core/trust-manager.ts:37] [E: packages/coding-agent/src/core/trust-manager.ts:38]。`hasTrustRequiringProjectResources(cwd)` 还会沿 cwd 及祖先查找非用户全局目录的 `.agents/skills` [E: packages/coding-agent/src/core/trust-manager.ts:186] [E: packages/coding-agent/src/core/trust-manager.ts:187] [E: packages/coding-agent/src/core/trust-manager.ts:188] [E: packages/coding-agent/src/core/trust-manager.ts:196] [E: packages/coding-agent/src/core/trust-manager.ts:197] [E: packages/coding-agent/src/core/trust-manager.ts:198] [E: packages/coding-agent/src/core/trust-manager.ts:199]。

`resolveProjectTrusted()` 的顺序是:显式 override 直接返回;没有 trust-requiring resources 时返回 trusted;然后让预加载的 user/global/CLI extensions 处理 `project_trust`;再查 trust store;最后按 `defaultProjectTrust` 的 `always`、`never`、`ask` 处理,没有 UI 时返回 false [E: packages/coding-agent/src/core/project-trust.ts:46] [E: packages/coding-agent/src/core/project-trust.ts:47] [E: packages/coding-agent/src/core/project-trust.ts:50] [E: packages/coding-agent/src/core/project-trust.ts:54] [E: packages/coding-agent/src/core/project-trust.ts:63] [E: packages/coding-agent/src/core/project-trust.ts:72] [E: packages/coding-agent/src/core/project-trust.ts:77] [E: packages/coding-agent/src/core/project-trust.ts:78] [E: packages/coding-agent/src/core/project-trust.ts:80] [E: packages/coding-agent/src/core/project-trust.ts:86] [E: packages/coding-agent/src/core/project-trust.ts:87]。`ProjectTrustStore` 把 decision 写到 agent dir 下的 `trust.json`,并按 cwd 的规范化路径向父目录查找最近 saved decision [E: packages/coding-agent/src/core/trust-manager.ts:45] [E: packages/coding-agent/src/core/trust-manager.ts:48] [E: packages/coding-agent/src/core/trust-manager.ts:50] [E: packages/coding-agent/src/core/trust-manager.ts:53] [E: packages/coding-agent/src/core/trust-manager.ts:54] [E: packages/coding-agent/src/core/trust-manager.ts:213] [E: packages/coding-agent/src/core/trust-manager.ts:214]。

trust 决策会实际影响 settings 和资源加载。`SettingsManager.loadFromStorage()` 在 scope 是 `"project"` 且 `projectTrusted` 为 false 时直接返回 `{}`;`setProjectTrusted(false)` 会清空内存 project settings 并重新合并 effective settings [E: packages/coding-agent/src/core/settings-manager.ts:473] [E: packages/coding-agent/src/core/settings-manager.ts:474] [E: packages/coding-agent/src/core/settings-manager.ts:475] [E: packages/coding-agent/src/core/settings-manager.ts:582] [E: packages/coding-agent/src/core/settings-manager.ts:591] [E: packages/coding-agent/src/core/settings-manager.ts:592] [E: packages/coding-agent/src/core/settings-manager.ts:594]。写 project settings 前还会调用 `assertProjectTrustedForWrite()`,未 trusted 时抛错 [E: packages/coding-agent/src/core/settings-manager.ts:662] [E: packages/coding-agent/src/core/settings-manager.ts:663] [E: packages/coding-agent/src/core/settings-manager.ts:664] [E: packages/coding-agent/src/core/settings-manager.ts:753] [E: packages/coding-agent/src/core/settings-manager.ts:770]。`DefaultResourceLoader.loadProjectTrustExtensions()` 在 bootstrap pass 强制 `settingsManager.setProjectTrusted(false)`,只加载 user/global 与临时 CLI extension 集,随后 `reload()` 才用 resolved project trust 重载完整资源 [E: packages/coding-agent/src/core/resource-loader.ts:497] [E: packages/coding-agent/src/core/resource-loader.ts:500] [E: packages/coding-agent/src/core/resource-loader.ts:501] [E: packages/coding-agent/src/core/resource-loader.ts:502] [E: packages/coding-agent/src/core/resource-loader.ts:512] [E: packages/coding-agent/src/core/resource-loader.ts:514] [E: packages/coding-agent/src/core/resource-loader.ts:515] [E: packages/coding-agent/src/core/resource-loader.ts:516]。

## Auth 与凭证面

当前 auth 主链已经从 `AuthStorage.getApiKey()`/`ModelRegistry` 拆开。`AuthStorage` 只实现持久化 `CredentialStore`:默认文件仍是 agent dir 下的 `auth.json`,写入使用 `0o600`,父目录使用 `0o700`,同步与异步读写都由 lockfile 包裹 [E: packages/coding-agent/src/core/auth-storage.ts:25] [E: packages/coding-agent/src/core/auth-storage.ts:52] [E: packages/coding-agent/src/core/auth-storage.ts:59] [E: packages/coding-agent/src/core/auth-storage.ts:96] [E: packages/coding-agent/src/core/auth-storage.ts:102] [E: packages/coding-agent/src/core/auth-storage.ts:106] [E: packages/coding-agent/src/core/auth-storage.ts:102] [E: packages/coding-agent/src/core/auth-storage.ts:128] [E: packages/coding-agent/src/core/auth-storage.ts:176] [E: packages/coding-agent/src/core/auth-storage.ts:186]。这些是本地文件权限与并发一致性措施,不是跨用户或跨机器的 secret isolation 边界 [I]。

不落盘的 runtime API key 现在属于 `RuntimeCredentials`:它在内存 `overrides` map 中保存 key,读取时优先返回 override,否则委托底层 `CredentialStore` [E: packages/coding-agent/src/core/runtime-credentials.ts:4] [E: packages/coding-agent/src/core/runtime-credentials.ts:6] [E: packages/coding-agent/src/core/runtime-credentials.ts:12] [E: packages/coding-agent/src/core/runtime-credentials.ts:13] [E: packages/coding-agent/src/core/runtime-credentials.ts:24] [E: packages/coding-agent/src/core/runtime-credentials.ts:26]。`ModelRuntime.create()` 把默认 `AuthStorage` 包进这层 overlay,并同时加载 `models.json` 与 models store;`setRuntimeApiKey()` 先写内存 overlay，再由 `synchronizeCredentialState` 调用 `models.refresh({ allowNetwork: false, providers: [providerId] })`，随后 `updateModelSnapshot`，并由 `refreshProviderAvailability` 写入 availability snapshot [E: packages/coding-agent/src/core/model-runtime.ts:215] [E: packages/coding-agent/src/core/model-runtime.ts:216] [E: packages/coding-agent/src/core/model-runtime.ts:217] [E: packages/coding-agent/src/core/model-runtime.ts:223] [E: packages/coding-agent/src/core/model-runtime.ts:616] [E: packages/coding-agent/src/core/model-runtime.ts:602] [E: packages/coding-agent/src/core/model-runtime.ts:606] [E: packages/coding-agent/src/core/model-runtime.ts:413]。旧 `ModelRegistry` 仍存在,但它只保存 `ModelRuntime` 并把 lookup、auth 与 registration 调用转发给 runtime;它不再拥有凭证优先级 [E: packages/coding-agent/src/core/model-registry.ts:48] [E: packages/coding-agent/src/core/model-registry.ts:49] [E: packages/coding-agent/src/core/model-registry.ts:51] [E: packages/coding-agent/src/core/model-registry.ts:52] [E: packages/coding-agent/src/core/model-registry.ts:64] [E: packages/coding-agent/src/core/model-registry.ts:65] [E: packages/coding-agent/src/core/model-registry.ts:120] [E: packages/coding-agent/src/core/model-registry.ts:121] [E: packages/coding-agent/src/core/model-registry.ts:212] [E: packages/coding-agent/src/core/model-registry.ts:215]。

ai 层 `resolveProviderAuth()` 给出请求时的实际优先级:显式 per-request API key override 最先;随后读取 credential store;stored credential 一旦存在就 owns the provider,只有不存在 stored credential 时才调用 provider `apiKey` resolver 读取 ambient env/profile/ADC [E: packages/ai/src/auth/resolve.ts:33] [E: packages/ai/src/auth/resolve.ts:54] [E: packages/ai/src/auth/resolve.ts:56] [E: packages/ai/src/auth/resolve.ts:47] [E: packages/ai/src/auth/resolve.ts:71] [E: packages/ai/src/auth/resolve.ts:72] [E: packages/ai/src/auth/resolve.ts:82] [E: packages/ai/src/auth/resolve.ts:86] [E: packages/ai/src/auth/resolve.ts:90] [E: packages/ai/src/auth/resolve.ts:92]。coding-agent 的 `ModelRuntime.prepareRequest()` 再把 resolved `baseUrl`、API key、headers 和 env 放入请求;显式 request option 对 API key 有优先权,headers/env 按 key 合并 [E: packages/coding-agent/src/core/model-runtime.ts:650] [E: packages/coding-agent/src/core/model-runtime.ts:672] [E: packages/coding-agent/src/core/model-runtime.ts:674] [E: packages/coding-agent/src/core/model-runtime.ts:678] [E: packages/coding-agent/src/core/model-runtime.ts:684] [E: packages/coding-agent/src/core/model-runtime.ts:685] [E: packages/coding-agent/src/core/model-runtime.ts:686]。

## HTTP 出站配置面

`configureHttpDispatcher()` 是 process-wide HTTP 配置入口:CLI 经 `setupCli()`、RPC entry 在调用 `main()` 前都会调用它 [E: packages/coding-agent/src/cli.ts:5] [E: packages/coding-agent/src/cli/setup.ts:12] [E: packages/coding-agent/src/rpc-entry.ts:11]。该函数把 undici global dispatcher 设为 `EnvHttpProxyAgent`,默认 idle timeout 是 300000ms,并设置 `bodyTimeout` 与 `headersTimeout`;它还在可安全替换时安装 npm undici 的 `fetch`,让 fetch 与 dispatcher 使用同一 undici implementation [E: packages/coding-agent/src/core/http-dispatcher.ts:4] [E: packages/coding-agent/src/core/http-dispatcher.ts:81] [E: packages/coding-agent/src/core/http-dispatcher.ts:86] [E: packages/coding-agent/src/core/http-dispatcher.ts:87] [E: packages/coding-agent/src/core/http-dispatcher.ts:88] [E: packages/coding-agent/src/core/http-dispatcher.ts:91] [E: packages/coding-agent/src/core/http-dispatcher.ts:95] [E: packages/coding-agent/src/core/http-dispatcher.ts:100] [E: packages/coding-agent/src/core/http-dispatcher.ts:105] [E: packages/coding-agent/src/core/http-dispatcher.ts:109] [E: packages/coding-agent/src/core/http-dispatcher.ts:110]。`applyHttpProxySettings()` 只在 `HTTP_PROXY`/`HTTPS_PROXY` 未设置时把 `httpProxy` 写入环境变量 [E: packages/coding-agent/src/core/http-dispatcher.ts:45] [E: packages/coding-agent/src/core/http-dispatcher.ts:46] [E: packages/coding-agent/src/core/http-dispatcher.ts:48] [E: packages/coding-agent/src/core/http-dispatcher.ts:49]。

HTTP dispatcher 因而是 proxy/timeout 适配层,不是 allowlist、egress firewall 或 credential redaction layer [I]。本节点只确认 CLI/RPC 入口和 undici/fetch 全局路径;尚未逐 provider SDK 证明所有网络调用都遵循这个 dispatcher,所以不能把它写成完整网络隔离机制 [U]。

## Tool Execution 与扩展拦截

内置工具 ground truth 是 `packages/coding-agent/src/core/tools/index.ts`:当前 `ToolName` union 和 `allToolNames` 包含 `read`、`bash`、`powershell`、`edit`、`write`、`grep`、`find`、`ls` [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:96] [E: packages/coding-agent/src/core/tools/index.ts:99]。`createAllToolDefinitions()` 为这八个名字生成 definition,其中包括 `powershell` [E: packages/coding-agent/src/core/tools/index.ts:182] [E: packages/coding-agent/src/core/tools/index.ts:183] [E: packages/coding-agent/src/core/tools/index.ts:184] [E: packages/coding-agent/src/core/tools/index.ts:185] [E: packages/coding-agent/src/core/tools/index.ts:186] [E: packages/coding-agent/src/core/tools/index.ts:187] [E: packages/coding-agent/src/core/tools/index.ts:188] [E: packages/coding-agent/src/core/tools/index.ts:189] [E: packages/coding-agent/src/core/tools/index.ts:190] [E: packages/coding-agent/src/core/tools/index.ts:191]。`AgentSession._buildRuntime()` 会用 settings 中的 image resize、shell command prefix 和 shell path 构造 base tool definitions,默认调用 `createAllToolDefinitions(this._cwd, { read, bash })`,再把 built-in tools 和 extension tools 包装后放进 runtime registry [E: packages/coding-agent/src/core/agent-session.ts:3565] [E: packages/coding-agent/src/core/agent-session.ts:3563] [E: packages/coding-agent/src/core/agent-session.ts:3564] [E: packages/coding-agent/src/core/agent-session.ts:3565] [E: packages/coding-agent/src/core/agent-session.ts:3573] [E: packages/coding-agent/src/core/agent-session.ts:3574] [E: packages/coding-agent/src/core/agent-session.ts:3575] [E: packages/coding-agent/src/core/agent-session.ts:3500] [E: packages/coding-agent/src/core/agent-session.ts:3501] [E: packages/coding-agent/src/core/agent-session.ts:3513] [E: packages/coding-agent/src/core/agent-session.ts:3517]。

agent-core 的 tool execution path 先从 assistant message 取 `toolCall` blocks;如果全局 `toolExecution` 是 sequential 或某个工具声明 `executionMode === "sequential"`,就走 sequential path,否则 parallel path [E: packages/agent/src/agent-loop.ts:508] [E: packages/agent/src/agent-loop.ts:515] [E: packages/agent/src/agent-loop.ts:516] [E: packages/agent/src/agent-loop.ts:517] [E: packages/agent/src/agent-loop.ts:519] [E: packages/agent/src/agent-loop.ts:520] [E: packages/agent/src/agent-loop.ts:522]。执行前 `prepareToolCall()` 会查工具是否存在、prepare arguments、validate arguments,然后调用 `config.beforeToolCall`;如果 before hook 返回 `{ block: true }`,它会生成 error tool result 而不执行工具 [E: packages/agent/src/agent-loop.ts:710] [E: packages/agent/src/agent-loop.ts:728] [E: packages/agent/src/agent-loop.ts:725] [E: packages/agent/src/agent-loop.ts:726] [E: packages/agent/src/agent-loop.ts:727] [E: packages/agent/src/agent-loop.ts:728] [E: packages/agent/src/agent-loop.ts:744] [E: packages/agent/src/agent-loop.ts:750] [E: packages/agent/src/agent-loop.ts:747]。

coding-agent 把 extension `tool_call` 事件接到 agent-core 的 `beforeToolCall`：`_installAgentToolHooks()` 把 `agent.beforeToolCall` 赋给 `_beforeToolCall` [E: packages/coding-agent/src/core/agent-session.ts:624] [E: packages/coding-agent/src/core/agent-session.ts:625] [E: packages/coding-agent/src/core/agent-session.ts:626]；`_beforeToolCall()` 在没有 `tool_call` handler 时返回 undefined，否则调用 `runner.emitToolCall()` 并传入 `toolName`、`toolCallId` 和 `input` [E: packages/coding-agent/src/core/agent-session.ts:635] [E: packages/coding-agent/src/core/agent-session.ts:636] [E: packages/coding-agent/src/core/agent-session.ts:640] [E: packages/coding-agent/src/core/agent-session.ts:641] [E: packages/coding-agent/src/core/agent-session.ts:642] [E: packages/coding-agent/src/core/agent-session.ts:643] [E: packages/coding-agent/src/core/agent-session.ts:645]。agent-core 在 validate arguments 后调用 `beforeToolCall`,block result 会转成 error tool result 而不执行工具 [E: packages/agent/src/agent-loop.ts:725] [E: packages/agent/src/agent-loop.ts:726] [E: packages/agent/src/agent-loop.ts:727] [E: packages/agent/src/agent-loop.ts:744] [E: packages/agent/src/agent-loop.ts:758] [E: packages/agent/src/agent-loop.ts:750] [E: packages/agent/src/agent-loop.ts:747] [E: packages/agent/src/agent-loop.ts:741]。扩展类型文档进一步说明 `event.input` 可原地修改、后续 handler 会看到前序修改且 mutation 后不会重新 validation [I]。runner 对 `tool_call` handler 顺序执行;一旦某个 result 带 `block`,立即返回该 result [E: packages/coding-agent/src/core/extensions/runner.ts:1242] [E: packages/coding-agent/src/core/extensions/runner.ts:1247] [E: packages/coding-agent/src/core/extensions/runner.ts:1248] [E: packages/coding-agent/src/core/extensions/runner.ts:1250] [E: packages/coding-agent/src/core/extensions/runner.ts:1252] [E: packages/coding-agent/src/core/extensions/runner.ts:1253]。

这组 hook 是可扩展的 policy/interception point,不是默认权限沙箱:没有 `tool_call` handler 时 `_beforeToolCall()` 返回 undefined,agent-core 会继续执行已验证的工具调用 [E: packages/coding-agent/src/core/agent-session.ts:635] [E: packages/coding-agent/src/core/agent-session.ts:636] [I]。工具真正执行发生在 `prepared.tool.execute(toolCall.id, args, signal, updateCallback)`,异常会转成 error tool result [E: packages/agent/src/agent-loop.ts:829] [E: packages/agent/src/agent-loop.ts:829] [E: packages/agent/src/agent-loop.ts:830] [E: packages/agent/src/agent-loop.ts:831] [E: packages/agent/src/agent-loop.ts:832] [E: packages/agent/src/agent-loop.ts:841] [E: packages/agent/src/agent-loop.ts:845] [E: packages/agent/src/agent-loop.ts:846]。

## Package 依赖与 host module

扩展/skill 以 Pi 进程权限跑，因此 package 的依赖声明也是安全边界的一部分。host-provided 包（`@earendil-works/pi-ai` / `pi-agent-core` / `pi-coding-agent` / `pi-tui`、`typebox`）必须写在 `peerDependencies` 且 range `"*"`，不要写进 `dependencies` 或 bundle [E: packages/coding-agent/docs/packages.md:82] [E: packages/coding-agent/docs/packages.md:88] [E: packages/coding-agent/docs/packages.md:90]。

managed npm 与 git 安装都抑制自动 peer 安装：npm `--legacy-peer-deps`，bun `--omit=peer`，pnpm `auto-install-peers=false`。git clone 后的 `getGitDependencyInstallArgs()` 同样 omit peer，所以 git 扩展不会自动装一份 Pi [E: packages/coding-agent/src/core/package-manager.ts:1845] [E: packages/coding-agent/src/core/package-manager.ts:1852] [E: packages/coding-agent/src/core/package-manager.ts:1865] [E: packages/coding-agent/src/core/package-manager.ts:1821] [E: packages/coding-agent/src/core/package-manager.ts:1824] [E: packages/coding-agent/src/core/package-manager.ts:1916]。

若 `package.json.dependencies` 仍列出 host-provided 名，`collectExtensionPackageWarnings()` 往 extension load 结果写入 warning：物理副本会绕过 loader mapping 并制造 duplicate runtime modules [E: packages/coding-agent/src/core/resource-loader.ts:53] [E: packages/coding-agent/src/core/resource-loader.ts:87] [E: packages/coding-agent/src/core/resource-loader.ts:93]。这是诊断，不是沙箱。

## 不可信工作负载的运行建议

安全文档把整进程放进 container / VM / sandbox 列为最强的实用隔离：host 文件和进程只要不暴露进环境就受保护；凭证和网络若被挂进去则仍可及 [E: packages/coding-agent/docs/security.md:16]。无论哪种跑法，只提供任务所需文件和服务，凭证尽量留在环境外或用短时窄权限，不需要网络时限制网络 [E: packages/coding-agent/docs/security.md:21]。具体部署步骤指向 containerization 文档 [E: packages/coding-agent/docs/security.md:23]。降低影响的实践包括：只给任务所需文件、变更前快照/备份、审查 extension/package、窄权限短时凭证、把 diff/输出应用到其它系统前先 review [E: packages/coding-agent/docs/security.md:88] [E: packages/coding-agent/docs/security.md:89] [E: packages/coding-agent/docs/security.md:90] [E: packages/coding-agent/docs/security.md:91] [E: packages/coding-agent/docs/security.md:92]。

## 跨包关系

`surface.trust.model` 是本节点的用户面 sibling:它应细化 trust prompt、trust store、project resource discovery 和 saved parent decision。本节点只把 project trust 放在安全边界总览里,并明确它不是 sandbox [I]。

`surface.misc.containerization` 是运行不可信工作负载的 sibling:本节点引用安全文档中的 container/VM/micro-VM 建议,但不展开具体部署步骤 [I]。

`subsys.ai.auth-resolution` 描述 ai 包 provider auth resolver;本节点只使用 `resolveProviderAuth()` 与 `ModelsImpl.applyAuth()` 解释 credential 如何进入 request auth [E: packages/ai/src/auth/resolve.ts:33] [E: packages/ai/src/models.ts:842]。

`subsys.coding-agent.http-dispatcher` 描述 coding-agent 的 undici global dispatcher 与 proxy/timeout配置;本节点只把它归入“网络配置面,非 sandbox” [I]。

`subsys.agent-core.tool-invocation` 描述 agent-core 的 sequential/parallel tool-call 执行细节;本节点只抽取 before hook、block 和 execute call 作为安全相关行为 [E: packages/agent/src/agent-loop.ts:508] [E: packages/agent/src/agent-loop.ts:727] [E: packages/agent/src/agent-loop.ts:829]。

## Sources

- `packages/coding-agent/docs/security.md`
- `SECURITY.md`
- `packages/coding-agent/src/core/trust-manager.ts`
- `packages/coding-agent/src/core/project-trust.ts`
- `packages/coding-agent/src/core/settings-manager.ts`
- `packages/coding-agent/src/core/resource-loader.ts`
- `packages/coding-agent/src/core/package-manager.ts`
- `packages/coding-agent/docs/packages.md`
- `packages/coding-agent/src/core/auth-storage.ts`
- `packages/coding-agent/src/core/runtime-credentials.ts`
- `packages/coding-agent/src/core/model-runtime.ts`
- `packages/coding-agent/src/core/model-registry.ts`
- `packages/ai/src/auth/resolve.ts`
- `packages/ai/src/models.ts`
- `packages/coding-agent/src/core/http-dispatcher.ts`
- `packages/coding-agent/src/cli.ts`
- `packages/coding-agent/src/cli/setup.ts`
- `packages/coding-agent/src/rpc-entry.ts`
- `packages/coding-agent/src/core/agent-session.ts`
- `packages/coding-agent/src/core/extensions/types.ts`
- `packages/coding-agent/src/core/extensions/runner.ts`
- `packages/coding-agent/src/core/tools/index.ts`
- `packages/agent/src/agent-loop.ts`

## 相关

- [surface.trust.model](../trust/model.md) - project trust 的完整用户面模型:提示、保存、父目录继承和资源加载门控。
- [surface.misc.containerization](containerization.md) - 不可信仓库和无人值守任务的容器、VM、micro-VM 运行策略。
