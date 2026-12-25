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
  - packages/coding-agent/src/utils/shell.ts
  - packages/coding-agent/package.json
  - packages/mcp/package.json
  - packages/coding-agent/CHANGELOG.md
  - packages/mcp/CHANGELOG.md
  - packages/agent/src/agent-loop.ts
symbols: []
related:
  - surface.trust.model
  - surface.misc.containerization
evidence: explicit
status: verified
updated: cd9c7cd4bc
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

project trust 的 ground truth 有两层:文档列出用户可见语义,代码决定何时算作 trust-requiring project。安全文档说明,project trust 控制 Pi 是否加载 project-local settings、resources、packages 和 extensions,且它不是 sandbox,不会限制模型在目录中开始工作后要求 tools 做什么 [E: packages/coding-agent/docs/security.md:5] [E: packages/coding-agent/docs/security.md:7]。代码侧 `TRUST_REQUIRING_PROJECT_CONFIG_RESOURCES` 包含 `.pi/settings.json` 对应的 `settings.json`、`mcp.json`、`extensions`、`skills`、`prompts`、`themes`、`SYSTEM.md` 和 `APPEND_SYSTEM.md` [E: packages/coding-agent/src/core/trust-manager.ts:30] [E: packages/coding-agent/src/core/trust-manager.ts:31] [E: packages/coding-agent/src/core/trust-manager.ts:32] [E: packages/coding-agent/src/core/trust-manager.ts:33] [E: packages/coding-agent/src/core/trust-manager.ts:34] [E: packages/coding-agent/src/core/trust-manager.ts:35] [E: packages/coding-agent/src/core/trust-manager.ts:36] [E: packages/coding-agent/src/core/trust-manager.ts:37] [E: packages/coding-agent/src/core/trust-manager.ts:38]。`hasTrustRequiringProjectResources(cwd)` 还会沿 cwd 及祖先查找非用户全局目录的 `.agents/skills` [E: packages/coding-agent/src/core/trust-manager.ts:193] [E: packages/coding-agent/src/core/trust-manager.ts:194] [E: packages/coding-agent/src/core/trust-manager.ts:195] [E: packages/coding-agent/src/core/trust-manager.ts:203] [E: packages/coding-agent/src/core/trust-manager.ts:204] [E: packages/coding-agent/src/core/trust-manager.ts:198] [E: packages/coding-agent/src/core/trust-manager.ts:206]。

`resolveProjectTrusted()` 的顺序是:显式 override 直接返回;没有 trust-requiring resources 时返回 `options.trustStore.get(options.cwd) ?? true`;然后让预加载的 user/global/CLI extensions 处理 `project_trust`;再查 trust store;最后按 `options.defaultProjectTrust ?? SETTINGS_DEFAULTS.defaultProjectTrust` 的 `always`、`never`、`ask` 处理,没有 UI 时返回 false [E: packages/coding-agent/src/core/project-trust.ts:49] [E: packages/coding-agent/src/core/project-trust.ts:50] [E: packages/coding-agent/src/core/project-trust.ts:52] [E: packages/coding-agent/src/core/project-trust.ts:53] [E: packages/coding-agent/src/core/project-trust.ts:56] [E: packages/coding-agent/src/core/project-trust.ts:65] [E: packages/coding-agent/src/core/project-trust.ts:74] [E: packages/coding-agent/src/core/project-trust.ts:79] [E: packages/coding-agent/src/core/project-trust.ts:80] [E: packages/coding-agent/src/core/project-trust.ts:82] [E: packages/coding-agent/src/core/project-trust.ts:88] [E: packages/coding-agent/src/core/project-trust.ts:89]。`ProjectTrustStore` 把 decision 写到 agent dir 下的 `trust.json`,经 `findTrustFileKeys()` 用 `pathsEqual()` 匹配 normalized cwd(处理 Windows 上不同大小写键名),逐级向父目录查找最近 saved decision [E: packages/coding-agent/src/core/trust-manager.ts:46] [E: packages/coding-agent/src/core/trust-manager.ts:47] [E: packages/coding-agent/src/core/trust-manager.ts:50] [E: packages/coding-agent/src/core/trust-manager.ts:53] [E: packages/coding-agent/src/core/trust-manager.ts:60] [E: packages/coding-agent/src/core/trust-manager.ts:61] [E: packages/coding-agent/src/core/trust-manager.ts:220] [E: packages/coding-agent/src/core/trust-manager.ts:221]。此外 `docs/security.md` 提示:project `sessionDir` 会在 project trust 解析之前读取,因此拒绝 trust 不能撤回该初始会话目录查找 [E: packages/coding-agent/docs/security.md:31]。

trust 决策会实际影响 settings 和资源加载。`SettingsManager.loadFromStorage()` 在 scope 是 `"project"` 且 `projectTrusted` 为 false 时直接返回 `{}`;`setProjectTrusted(false)` 会清空内存 project settings 并重新合并 effective settings [E: packages/coding-agent/src/core/settings-manager.ts:368] [E: packages/coding-agent/src/core/settings-manager.ts:369] [E: packages/coding-agent/src/core/settings-manager.ts:370] [E: packages/coding-agent/src/core/settings-manager.ts:491] [E: packages/coding-agent/src/core/settings-manager.ts:500] [E: packages/coding-agent/src/core/settings-manager.ts:501] [E: packages/coding-agent/src/core/settings-manager.ts:503]。写 project settings 前还会调用 `assertProjectTrustedForWrite()`,未 trusted 时抛错 [E: packages/coding-agent/src/core/settings-manager.ts:571] [E: packages/coding-agent/src/core/settings-manager.ts:572] [E: packages/coding-agent/src/core/settings-manager.ts:573] [E: packages/coding-agent/src/core/settings-manager.ts:662] [E: packages/coding-agent/src/core/settings-manager.ts:679]。`DefaultResourceLoader.loadProjectTrustExtensions()` 在 bootstrap pass 强制 `settingsManager.setProjectTrusted(false)`,只加载 user/global 与临时 CLI extension 集,随后 `reload()` 才用 resolved project trust 重载完整资源 [E: packages/coding-agent/src/core/resource-loader.ts:547] [E: packages/coding-agent/src/core/resource-loader.ts:550] [E: packages/coding-agent/src/core/resource-loader.ts:551] [E: packages/coding-agent/src/core/resource-loader.ts:552] [E: packages/coding-agent/src/core/resource-loader.ts:562] [E: packages/coding-agent/src/core/resource-loader.ts:564] [E: packages/coding-agent/src/core/resource-loader.ts:565] [E: packages/coding-agent/src/core/resource-loader.ts:566]。

## Auth 与凭证面

当前 auth 主链已经从 `AuthStorage.getApiKey()`/`ModelRegistry` 拆开。`AuthStorage` 只实现持久化 `CredentialStore`:默认文件仍是 agent dir 下的 `auth.json`,写入使用 `0o600`,父目录使用 `0o700`,同步与异步读写都由 lockfile 包裹 [E: packages/coding-agent/src/core/auth-storage.ts:37] [E: packages/coding-agent/src/core/auth-storage.ts:64] [E: packages/coding-agent/src/core/auth-storage.ts:71] [E: packages/coding-agent/src/core/auth-storage.ts:98] [E: packages/coding-agent/src/core/auth-storage.ts:104] [E: packages/coding-agent/src/core/auth-storage.ts:108] [E: packages/coding-agent/src/core/auth-storage.ts:104] [E: packages/coding-agent/src/core/auth-storage.ts:132] [E: packages/coding-agent/src/core/auth-storage.ts:178] [E: packages/coding-agent/src/core/auth-storage.ts:188]。这些是本地文件权限与并发一致性措施,不是跨用户或跨机器的 secret isolation 边界 [I]。

不落盘的 runtime API key 现在属于 `RuntimeCredentials`:它在内存 `overrides` map 中保存 key,读取时优先返回 override,否则委托底层 `CredentialStore` [E: packages/coding-agent/src/core/runtime-credentials.ts:4] [E: packages/coding-agent/src/core/runtime-credentials.ts:6] [E: packages/coding-agent/src/core/runtime-credentials.ts:14] [E: packages/coding-agent/src/core/runtime-credentials.ts:15] [E: packages/coding-agent/src/core/runtime-credentials.ts:26] [E: packages/coding-agent/src/core/runtime-credentials.ts:28]。`ModelRuntime.create()` 把默认 `AuthStorage` 包进这层 overlay,并同时加载 `models.json` 与 models store;`setRuntimeApiKey()` 先写内存 overlay，再由 `synchronizeCredentialState` 调用 `models.refresh({ allowNetwork: false, providers: [providerId] })`，随后 `updateModelSnapshot`，并由 `refreshProviderAvailability` 写入 availability snapshot [E: packages/coding-agent/src/core/model-runtime.ts:221] [E: packages/coding-agent/src/core/model-runtime.ts:222] [E: packages/coding-agent/src/core/model-runtime.ts:223] [E: packages/coding-agent/src/core/model-runtime.ts:229] [E: packages/coding-agent/src/core/model-runtime.ts:644] [E: packages/coding-agent/src/core/model-runtime.ts:631] [E: packages/coding-agent/src/core/model-runtime.ts:961] [E: packages/coding-agent/src/core/model-runtime.ts:370]。旧 `ModelRegistry` 仍存在,但它只保存 `ModelRuntime` 并把 lookup、auth 与 registration 调用转发给 runtime;它不再拥有凭证优先级 [E: packages/coding-agent/src/core/model-registry.ts:48] [E: packages/coding-agent/src/core/model-registry.ts:49] [E: packages/coding-agent/src/core/model-registry.ts:51] [E: packages/coding-agent/src/core/model-registry.ts:52] [E: packages/coding-agent/src/core/model-registry.ts:64] [E: packages/coding-agent/src/core/model-registry.ts:65] [E: packages/coding-agent/src/core/model-registry.ts:120] [E: packages/coding-agent/src/core/model-registry.ts:121] [E: packages/coding-agent/src/core/model-registry.ts:212] [E: packages/coding-agent/src/core/model-registry.ts:215]。

ai 层 `resolveProviderAuth()` 给出请求时的实际优先级:显式 per-request API key override 最先;随后读取 credential store;stored credential 一旦存在就 owns the provider,只有不存在 stored credential 时才调用 provider `apiKey` resolver 读取 ambient env/profile/ADC [E: packages/ai/src/auth/resolve.ts:33] [E: packages/ai/src/auth/resolve.ts:54] [E: packages/ai/src/auth/resolve.ts:56] [E: packages/ai/src/auth/resolve.ts:47] [E: packages/ai/src/auth/resolve.ts:71] [E: packages/ai/src/auth/resolve.ts:72] [E: packages/ai/src/auth/resolve.ts:82] [E: packages/ai/src/auth/resolve.ts:86] [E: packages/ai/src/auth/resolve.ts:90] [E: packages/ai/src/auth/resolve.ts:92]。coding-agent 的 `ModelRuntime.prepareRequest()` 再把 resolved `baseUrl`、API key、headers 和 env 放入请求;显式 request option 对 API key 有优先权,headers/env 按 key 合并 [E: packages/coding-agent/src/core/model-runtime.ts:706] [E: packages/coding-agent/src/core/model-runtime.ts:728] [E: packages/coding-agent/src/core/model-runtime.ts:738] [E: packages/coding-agent/src/core/model-runtime.ts:747] [E: packages/coding-agent/src/core/model-runtime.ts:748] [E: packages/coding-agent/src/core/model-runtime.ts:749]。另外 `ModelRuntime.dispose()` 会中止 `lifetime` 并等待进行中的 credential writes 完成,避免退出丢失轮换后的 OAuth refresh token (`#11692`) [E: packages/coding-agent/src/core/model-runtime.ts:676] [E: packages/coding-agent/src/core/model-runtime.ts:677] [E: packages/coding-agent/src/core/model-runtime.ts:678]。

## HTTP 出站配置面

`configureHttpDispatcher()` 是 process-wide HTTP 配置入口:CLI 经 `setupCli()`、RPC entry 在调用 `main()` 前都会调用它 [E: packages/coding-agent/src/cli.ts:5] [E: packages/coding-agent/src/cli/setup.ts:12] [E: packages/coding-agent/src/rpc-entry.ts:11]。该函数把 undici global dispatcher 设为 `EnvHttpProxyAgent`,默认 idle timeout 是 300000ms,并设置 `bodyTimeout` 与 `headersTimeout`;它还在可安全替换时安装 npm undici 的 `fetch`,让 fetch 与 dispatcher 使用同一 undici implementation [E: packages/coding-agent/src/core/http-dispatcher.ts:4] [E: packages/coding-agent/src/core/http-dispatcher.ts:81] [E: packages/coding-agent/src/core/http-dispatcher.ts:86] [E: packages/coding-agent/src/core/http-dispatcher.ts:87] [E: packages/coding-agent/src/core/http-dispatcher.ts:88] [E: packages/coding-agent/src/core/http-dispatcher.ts:91] [E: packages/coding-agent/src/core/http-dispatcher.ts:95] [E: packages/coding-agent/src/core/http-dispatcher.ts:100] [E: packages/coding-agent/src/core/http-dispatcher.ts:105] [E: packages/coding-agent/src/core/http-dispatcher.ts:109] [E: packages/coding-agent/src/core/http-dispatcher.ts:110]。`applyHttpProxySettings()` 只在 `HTTP_PROXY`/`HTTPS_PROXY` 未设置时把 `httpProxy` 写入环境变量 [E: packages/coding-agent/src/core/http-dispatcher.ts:45] [E: packages/coding-agent/src/core/http-dispatcher.ts:46] [E: packages/coding-agent/src/core/http-dispatcher.ts:48] [E: packages/coding-agent/src/core/http-dispatcher.ts:49]。

HTTP dispatcher 因而是 proxy/timeout 适配层,不是 allowlist、egress firewall 或 credential redaction layer [I]。本节点只确认 CLI/RPC 入口和 undici/fetch 全局路径;尚未逐 provider SDK 证明所有网络调用都遵循这个 dispatcher,所以不能把它写成完整网络隔离机制 [U]。

## Tool Execution 与扩展拦截

内置工具 ground truth 是 `packages/coding-agent/src/core/tools/index.ts`:当前 `ToolName` union 和 `allToolNames` 包含 `read`、`bash`、`powershell`、`edit`、`write`、`grep`、`find`、`ls` [E: packages/coding-agent/src/core/tools/index.ts:95] [E: packages/coding-agent/src/core/tools/index.ts:96] [E: packages/coding-agent/src/core/tools/index.ts:99]。`createAllToolDefinitions()` 为这八个名字生成 definition,其中包括 `powershell` [E: packages/coding-agent/src/core/tools/index.ts:182] [E: packages/coding-agent/src/core/tools/index.ts:183] [E: packages/coding-agent/src/core/tools/index.ts:184] [E: packages/coding-agent/src/core/tools/index.ts:185] [E: packages/coding-agent/src/core/tools/index.ts:186] [E: packages/coding-agent/src/core/tools/index.ts:187] [E: packages/coding-agent/src/core/tools/index.ts:188] [E: packages/coding-agent/src/core/tools/index.ts:189] [E: packages/coding-agent/src/core/tools/index.ts:190] [E: packages/coding-agent/src/core/tools/index.ts:191]。`AgentSession._buildRuntime()` 会用 settings 中的 image resize、shell command prefix 和 shell path 构造 base tool definitions,默认调用 `createAllToolDefinitions(this._cwd, { read, bash })`,再把 built-in tools 和 extension tools 包装后放进 runtime registry [E: packages/coding-agent/src/core/agent-session.ts:3893] [E: packages/coding-agent/src/core/agent-session.ts:3891] [E: packages/coding-agent/src/core/agent-session.ts:3892] [E: packages/coding-agent/src/core/agent-session.ts:3893] [E: packages/coding-agent/src/core/agent-session.ts:3901] [E: packages/coding-agent/src/core/agent-session.ts:3902] [E: packages/coding-agent/src/core/agent-session.ts:3903] [E: packages/coding-agent/src/core/agent-session.ts:3827] [E: packages/coding-agent/src/core/agent-session.ts:3828] [E: packages/coding-agent/src/core/agent-session.ts:3840] [E: packages/coding-agent/src/core/agent-session.ts:3844]。

agent-core 的 tool execution path 先从 assistant message 取 `toolCall` blocks;如果全局 `toolExecution` 是 sequential 或某个工具声明 `executionMode === "sequential"`,就走 sequential path,否则 parallel path [E: packages/agent/src/agent-loop.ts:518] [E: packages/agent/src/agent-loop.ts:525] [E: packages/agent/src/agent-loop.ts:526] [E: packages/agent/src/agent-loop.ts:527] [E: packages/agent/src/agent-loop.ts:529] [E: packages/agent/src/agent-loop.ts:530] [E: packages/agent/src/agent-loop.ts:532]。执行前 `prepareToolCall()` 会查工具是否存在、prepare arguments、validate arguments,然后调用 `config.beforeToolCall`;如果 before hook 返回 `{ block: true }`,它会生成 error tool result 而不执行工具 [E: packages/agent/src/agent-loop.ts:711] [E: packages/agent/src/agent-loop.ts:738] [E: packages/agent/src/agent-loop.ts:735] [E: packages/agent/src/agent-loop.ts:736] [E: packages/agent/src/agent-loop.ts:737] [E: packages/agent/src/agent-loop.ts:738] [E: packages/agent/src/agent-loop.ts:754] [E: packages/agent/src/agent-loop.ts:760] [E: packages/agent/src/agent-loop.ts:757]。

coding-agent 把 extension `tool_call` 事件接到 agent-core 的 `beforeToolCall`：`_installAgentToolHooks()` 把 `agent.beforeToolCall` 赋给 `_beforeToolCall` [E: packages/coding-agent/src/core/agent-session.ts:740] [E: packages/coding-agent/src/core/agent-session.ts:741] [E: packages/coding-agent/src/core/agent-session.ts:742]；`_beforeToolCall()` 在没有 `tool_call` handler 时返回 undefined，否则调用 `runner.emitToolCall()` 并传入 `toolName`、`toolCallId` 和 `input` [E: packages/coding-agent/src/core/agent-session.ts:779] [E: packages/coding-agent/src/core/agent-session.ts:780] [E: packages/coding-agent/src/core/agent-session.ts:784] [E: packages/coding-agent/src/core/agent-session.ts:785] [E: packages/coding-agent/src/core/agent-session.ts:786] [E: packages/coding-agent/src/core/agent-session.ts:787] [E: packages/coding-agent/src/core/agent-session.ts:789]。agent-core 在 validate arguments 后调用 `beforeToolCall`,block result 会转成 error tool result 而不执行工具 [E: packages/agent/src/agent-loop.ts:735] [E: packages/agent/src/agent-loop.ts:736] [E: packages/agent/src/agent-loop.ts:737] [E: packages/agent/src/agent-loop.ts:754] [E: packages/agent/src/agent-loop.ts:749] [E: packages/agent/src/agent-loop.ts:760] [E: packages/agent/src/agent-loop.ts:757] [E: packages/agent/src/agent-loop.ts:751]。扩展类型文档进一步说明 `event.input` 可原地修改、后续 handler 会看到前序修改且 mutation 后不会重新 validation [I]。runner 对 `tool_call` handler 顺序执行;一旦某个 result 带 `block`,立即返回该 result [E: packages/coding-agent/src/core/extensions/runner.ts:1262] [E: packages/coding-agent/src/core/extensions/runner.ts:1267] [E: packages/coding-agent/src/core/extensions/runner.ts:1268] [E: packages/coding-agent/src/core/extensions/runner.ts:1270] [E: packages/coding-agent/src/core/extensions/runner.ts:1272] [E: packages/coding-agent/src/core/extensions/runner.ts:1273]。

这组 hook 是可扩展的 policy/interception point,不是默认权限沙箱:没有 `tool_call` handler 时 `_beforeToolCall()` 返回 undefined,agent-core 会继续执行已验证的工具调用 [E: packages/coding-agent/src/core/agent-session.ts:779] [E: packages/coding-agent/src/core/agent-session.ts:780] [I]。工具真正执行发生在 `prepared.tool.execute(toolCall.id, args, signal, updateCallback)`,异常会转成 error tool result [E: packages/agent/src/agent-loop.ts:835] [E: packages/agent/src/agent-loop.ts:835] [E: packages/agent/src/agent-loop.ts:836] [E: packages/agent/src/agent-loop.ts:837] [E: packages/agent/src/agent-loop.ts:838] [E: packages/agent/src/agent-loop.ts:848] [E: packages/agent/src/agent-loop.ts:853] [E: packages/agent/src/agent-loop.ts:854]。

## Package 依赖与 host module

扩展/skill 以 Pi 进程权限跑，因此 package 的依赖声明也是安全边界的一部分。host-provided 包（`@earendil-works/pi-ai` / `pi-agent-core` / `pi-coding-agent` / `pi-tui`、`typebox`）必须写在 `peerDependencies` 且 range `"*"`，不要写进 `dependencies` 或 bundle [E: packages/coding-agent/docs/packages.md:106] [E: packages/coding-agent/docs/packages.md:112] [E: packages/coding-agent/docs/packages.md:114]。

managed npm 与 git 安装都抑制自动 peer 安装：npm `--legacy-peer-deps`，bun `--omit=peer`，pnpm `auto-install-peers=false`。git clone 后的 `getGitDependencyInstallArgs()` 同样 omit peer，所以 git 扩展不会自动装一份 Pi [E: packages/coding-agent/src/core/package-manager.ts:2062] [E: packages/coding-agent/src/core/package-manager.ts:2070] [E: packages/coding-agent/src/core/package-manager.ts:2076] [E: packages/coding-agent/src/core/package-manager.ts:2029] [E: packages/coding-agent/src/core/package-manager.ts:2032] [E: packages/coding-agent/src/core/package-manager.ts:2037] [E: packages/coding-agent/src/core/package-manager.ts:2042] [E: packages/coding-agent/src/core/package-manager.ts:2129]。

## 供应链加固、遥测移除与 Windows Shell 传输

- **`cross-spawn` 7.1.2 (GHSA-ghv9-86vm-4v8m)**:`coding-agent` 与 `mcp` 均固定 `cross-spawn` 为 `7.1.2`，修复 Windows 上经 `cmd.exe` spawn batch 文件时的命令注入；参数含换行会抛错，带内嵌参数的 MCP `command`（如 `"npx -y foo"`）会被当作单一命令引用并失败 [E: packages/coding-agent/package.json:53] [E: packages/mcp/package.json:60] [E: packages/coding-agent/CHANGELOG.md:195] [E: packages/mcp/CHANGELOG.md:54]。
- **`minimatch` 100,000 模式展开上限**:`coding-agent` 已升级 `minimatch`（CHANGELOG 记录 11.0.9 修复 GHSA-cf2h-pxjq-68xw、GHSA-hqmv-qgp3-jx75、GHSA-c859-jr93-m5j4 并启用 100,000 展开上限；当前 `package.json` 固定 `11.0.13`），避免模型选择、package filter 与 Windows `find` 中的超长通配符挂起进程 [E: packages/coding-agent/package.json:60] [E: packages/coding-agent/CHANGELOG.md:196]。
- **安装遥测已移除（v1.7.0）**:移除了新装与更新上报（`/api/report-install`）、`enableInstallTelemetry` 设置（及对应 `SettingsManager` getter/setter）与 `PI_TELEMETRY` [E: packages/coding-agent/CHANGELOG.md:243]。
- **Windows `commandTransport: "env"`**:Git Bash / 非 WSL 的 Windows `bash.exe` 由 `getShellConfig()` 返回 `commandTransport: "env"`，把命令经 `SHELL_COMMAND_ENV_VAR`（`"PI_BASH_COMMAND"`）传入并在 `eval` 前 `unset`，防止 Cygwin 运行时在约 8 KB 处截断引号参数或在换行处拆词（`#12340`）；调用 `getShellConfig()` 的扩展必须适配该传输模式 [E: packages/coding-agent/src/utils/shell.ts:10] [E: packages/coding-agent/src/utils/shell.ts:14] [E: packages/coding-agent/src/utils/shell.ts:39] [E: packages/coding-agent/src/utils/shell.ts:44] [E: packages/coding-agent/CHANGELOG.md:177]。

若 `package.json.dependencies` 仍列出 host-provided 名，`collectExtensionPackageWarnings()` 往 extension load 结果写入 warning：物理副本会绕过 loader mapping 并制造 duplicate runtime modules [E: packages/coding-agent/src/core/resource-loader.ts:61] [E: packages/coding-agent/src/core/resource-loader.ts:95] [E: packages/coding-agent/src/core/resource-loader.ts:101]。这是诊断，不是沙箱。

## 不可信工作负载的运行建议

安全文档把整进程放进 container / VM / sandbox 列为最强的实用隔离：host 文件和进程只要不暴露进环境就受保护；凭证和网络若被挂进去则仍可及 [E: packages/coding-agent/docs/security.md:16]。无论哪种跑法，只提供任务所需文件和服务，凭证尽量留在环境外或用短时窄权限，不需要网络时限制网络 [E: packages/coding-agent/docs/security.md:21]。具体部署步骤指向 containerization 文档 [E: packages/coding-agent/docs/security.md:23]。降低影响的实践包括：只给任务所需文件、变更前快照/备份、审查 extension/package、窄权限短时凭证、把 diff/输出应用到其它系统前先 review [E: packages/coding-agent/docs/security.md:88] [E: packages/coding-agent/docs/security.md:89] [E: packages/coding-agent/docs/security.md:90] [E: packages/coding-agent/docs/security.md:91] [E: packages/coding-agent/docs/security.md:92]。

## 跨包关系

`surface.trust.model` 是本节点的用户面 sibling:它应细化 trust prompt、trust store、project resource discovery 和 saved parent decision。本节点只把 project trust 放在安全边界总览里,并明确它不是 sandbox [I]。

`surface.misc.containerization` 是运行不可信工作负载的 sibling:本节点引用安全文档中的 container/VM/micro-VM 建议,但不展开具体部署步骤 [I]。

`subsys.ai.auth-resolution` 描述 ai 包 provider auth resolver;本节点只使用 `resolveProviderAuth()` 与 `ModelsImpl.applyAuth()` 解释 credential 如何进入 request auth [E: packages/ai/src/auth/resolve.ts:33] [E: packages/ai/src/models.ts:922]。

`subsys.coding-agent.http-dispatcher` 描述 coding-agent 的 undici global dispatcher 与 proxy/timeout配置;本节点只把它归入“网络配置面,非 sandbox” [I]。

`subsys.agent-core.tool-invocation` 描述 agent-core 的 sequential/parallel tool-call 执行细节;本节点只抽取 before hook、block 和 execute call 作为安全相关行为 [E: packages/agent/src/agent-loop.ts:518] [E: packages/agent/src/agent-loop.ts:737] [E: packages/agent/src/agent-loop.ts:835]。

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
- `packages/coding-agent/src/utils/shell.ts`
- `packages/coding-agent/package.json`
- `packages/mcp/package.json`
- `packages/coding-agent/CHANGELOG.md`
- `packages/mcp/CHANGELOG.md`
- `packages/agent/src/agent-loop.ts`

## 相关

- [surface.trust.model](../trust/model.md) - project trust 的完整用户面模型:提示、保存、父目录继承和资源加载门控。
- [surface.misc.containerization](containerization.md) - 不可信仓库和无人值守任务的容器、VM、micro-VM 运行策略。
