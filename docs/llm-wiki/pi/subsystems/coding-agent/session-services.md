---
id: subsys.coding-agent.session-services
title: cwd 绑定运行服务
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/agent-session-services.ts
  - packages/coding-agent/src/core/resource-loader.ts
  - packages/coding-agent/src/cli/args.ts
  - packages/coding-agent/src/main.ts
symbols:
  - AgentSessionServices
  - createAgentSessionServices
  - createAgentSessionFromServices
related:
  - subsys.coding-agent.session-runtime
  - subsys.coding-agent.model-registry
  - subsys.coding-agent.resource-loader
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.coding-agent.session-services` 描述 pi-coding-agent 的 cwd-bound runtime services: `createAgentSessionServices()` 先把 cwd、agentDir、settings、`ModelRuntime`(含 `google-ai-ultra`)、resource loader(支持 `disabledBuiltinExtensions` / `--no-mcp`)、virtual models 和 setup diagnostics 绑定成一个 coherent bundle, `createAgentSessionFromServices()` 再用这个 bundle 构造 `AgentSession`。

## 能回答的问题

- `AgentSessionServices` 里有哪些 cwd-bound services?
- `createAgentSessionServices()` 什么时候解析 cwd 和 agentDir, 以及如何透传 `--no-mcp` / `disabledBuiltinExtensions`?
- extension provider、native provider、virtual model 注册和 `models.json` 解析错误怎样进入 diagnostics?
- `createAgentSessionFromServices()` 为什么不重新创建 settings/model/resource loader?
- 这个节点和 `subsys.coding-agent.session-runtime`、`subsys.coding-agent.model-registry`、`subsys.coding-agent.resource-loader` 的边界是什么?

## 职责边界

`packages/coding-agent/src/core/agent-session-services.ts` 是 cwd-bound service bundle 的装配层: 它定义 setup diagnostic、services 创建入参、从 services 创建 session 的入参、`AgentSessionServices` bundle, 以及两个 public factory [E: packages/coding-agent/src/core/agent-session-services.ts:25] [E: packages/coding-agent/src/core/agent-session-services.ts:37] [E: packages/coding-agent/src/core/agent-session-services.ts:54] [E: packages/coding-agent/src/core/agent-session-services.ts:73] [E: packages/coding-agent/src/core/agent-session-services.ts:135] [E: packages/coding-agent/src/core/agent-session-services.ts:220]。

本节点不权威解释 `AgentSession` 内部 loop、tool 注册、prompt/message 生命周期或 session switching; `createAgentSessionFromServices()` 只是把已创建 services 和已解析 session options 转交给 `createAgentSession()` [E: packages/coding-agent/src/core/agent-session-services.ts:223] [E: packages/coding-agent/src/core/agent-session-services.ts:229] [E: packages/coding-agent/src/core/agent-session-services.ts:237] [I]。

## 关键文件

- `packages/coding-agent/src/core/agent-session-services.ts`: 覆盖 `AgentSessionRuntimeDiagnostic`、`CreateAgentSessionServicesOptions`、`CreateAgentSessionFromServicesOptions`、`AgentSessionServices`、`applyExtensionFlagValues()`、`createAgentSessionServices()` 和 `createAgentSessionFromServices()` [E: packages/coding-agent/src/core/agent-session-services.ts:25] [E: packages/coding-agent/src/core/agent-session-services.ts:37] [E: packages/coding-agent/src/core/agent-session-services.ts:54] [E: packages/coding-agent/src/core/agent-session-services.ts:73] [E: packages/coding-agent/src/core/agent-session-services.ts:82] [E: packages/coding-agent/src/core/agent-session-services.ts:135] [E: packages/coding-agent/src/core/agent-session-services.ts:220]。
- `packages/coding-agent/src/core/resource-loader.ts`: `DefaultResourceLoaderOptions.disabledBuiltinExtensions` 允许按名禁用内置扩展(如 `"mcp"`), 即使 settings 或 `-e` 启用了它 [E: packages/coding-agent/src/core/resource-loader.ts:328] [E: packages/coding-agent/src/core/resource-loader.ts:628]。
- `packages/coding-agent/src/cli/args.ts` 与 `packages/coding-agent/src/main.ts`: `--no-mcp` 设置 `parsed.noMcp = true`, `main.ts` 据此把 `disabledBuiltinExtensions: ["mcp"]` 传进 `createAgentSessionServices()` 的 `resourceLoaderOptions` [E: packages/coding-agent/src/cli/args.ts:38] [E: packages/coding-agent/src/cli/args.ts:235] [E: packages/coding-agent/src/main.ts:827] [E: packages/coding-agent/src/main.ts:865]。

## 数据模型

`AgentSessionRuntimeDiagnostic` 是 services/session diagnostics 的统一形状: `type` 只能是 `"info" | "warning" | "error"`, `message` 是展示给上层的字符串 [E: packages/coding-agent/src/core/agent-session-services.ts:25] [E: packages/coding-agent/src/core/agent-session-services.ts:26] [E: packages/coding-agent/src/core/agent-session-services.ts:27]。

`CreateAgentSessionServicesOptions` 要求 `cwd`, 允许调用方注入 `agentDir`、`settingsManager`、`modelRuntime`、`modelRuntimeSignal`、extension flag values、`DefaultResourceLoaderOptions` 中除 `cwd`/`agentDir`/`settingsManager` 外的字段(含 `disabledBuiltinExtensions`), 以及 `ResourceLoaderReloadOptions`。没有 `authStorage` / `ModelRegistry` 字段 [E: packages/coding-agent/src/core/agent-session-services.ts:37] [E: packages/coding-agent/src/core/agent-session-services.ts:41] [E: packages/coding-agent/src/core/agent-session-services.ts:44] [E: packages/coding-agent/src/core/resource-loader.ts:328]。

`AgentSessionServices` 是 services bundle: 保存 resolved `cwd`、resolved `agentDir`、`modelRuntime`、`settingsManager`、`resourceLoader` 和创建阶段 `diagnostics` [E: packages/coding-agent/src/core/agent-session-services.ts:73] [E: packages/coding-agent/src/core/agent-session-services.ts:74] [E: packages/coding-agent/src/core/agent-session-services.ts:76] [E: packages/coding-agent/src/core/agent-session-services.ts:79]。

`CreateAgentSessionFromServicesOptions` 把 services 与 session-specific inputs 分开: `services` 和 `sessionManager` 必填, model/thinking/scoped models/tool allowlist-denylist/noTools/customTools/sessionStartEvent 可选 [E: packages/coding-agent/src/core/agent-session-services.ts:54] [E: packages/coding-agent/src/core/agent-session-services.ts:55] [E: packages/coding-agent/src/core/agent-session-services.ts:64]。

## 控制流

1. `createAgentSessionServices@packages/coding-agent/src/core/agent-session-services.ts:135` 先用 `resolvePath(options.cwd)` 得到 effective cwd; `agentDir` 显式传入时也走 `resolvePath`, 否则走 `getAgentDir()` [E: packages/coding-agent/src/core/agent-session-services.ts:138] [E: packages/coding-agent/src/core/agent-session-services.ts:139]。
2. 复用调用方传入的 `modelRuntime` 与 `settingsManager`; 缺省时 `ModelRuntime.create({ authPath: join(agentDir, "auth.json"), modelsPath: join(agentDir, "models.json"), signal: options.modelRuntimeSignal })`(内部会同时注册内置 providers 与 `googleAiUltraProvider(PI_GOOGLE_AI_ULTRA_CLIENT)` [E: packages/coding-agent/src/core/model-runtime.ts:234]), 再 `SettingsManager.create(cwd, agentDir)` [E: packages/coding-agent/src/core/agent-session-services.ts:140] [E: packages/coding-agent/src/core/agent-session-services.ts:142] [E: packages/coding-agent/src/core/agent-session-services.ts:147]。
3. 创建 `DefaultResourceLoader`, 展开 `options.resourceLoaderOptions`(如 `disabledBuiltinExtensions`), 再强制写入 resolved `cwd`、resolved `agentDir` 和 `settingsManager` [E: packages/coding-agent/src/core/agent-session-services.ts:148] [E: packages/coding-agent/src/core/agent-session-services.ts:150] [E: packages/coding-agent/src/core/agent-session-services.ts:152]。`DefaultResourceLoader.reload()` 在筛选 extensionPaths 时会过滤掉 `disabledBuiltinExtensions` 中的内置扩展(例如 `--no-mcp` 时的 `"mcp"`) [E: packages/coding-agent/src/core/resource-loader.ts:628]。
4. `resourceLoader.reload(options.resourceLoaderReloadOptions)` 在 provider/virtual-model 注册和 flag application 之前执行, 因此后续 `getExtensions()` 读取的是已 reload 后的扩展结果 [E: packages/coding-agent/src/core/agent-session-services.ts:154] [E: packages/coding-agent/src/core/agent-session-services.ts:157]。
5. 依次 flush 三类待注册项并清空各自队列: `pendingProviderRegistrations` 调 `modelRuntime.registerProvider()`, `pendingNativeProviderRegistrations` 调 `modelRuntime.registerNativeProvider()`, `pendingVirtualModelRegistrations` 调 `modelRuntime.registerVirtualModel()`; 任何抛错都被捕获为 `type: "error"` diagnostic [E: packages/coding-agent/src/core/agent-session-services.ts:158] [E: packages/coding-agent/src/core/agent-session-services.ts:169] [E: packages/coding-agent/src/core/agent-session-services.ts:170] [E: packages/coding-agent/src/core/agent-session-services.ts:181] [E: packages/coding-agent/src/core/agent-session-services.ts:182] [E: packages/coding-agent/src/core/agent-session-services.ts:193]。
6. 执行 `await modelRuntime.refresh({ allowNetwork: false })`, 并检查 `modelRuntime.getError()`; 若 `models.json` 解析或校验失败, 以 `type: "warning"`(而非 `error`, 以免 CLI 直接退出)写入 `diagnostics` [E: packages/coding-agent/src/core/agent-session-services.ts:194] [E: packages/coding-agent/src/core/agent-session-services.ts:197] [E: packages/coding-agent/src/core/agent-session-services.ts:199]。
7. 调用 `applyExtensionFlagValues(resourceLoader, options.extensionFlagValues)` 把 boolean/string flag 写入 `extensionsResult.runtime.flagValues`, 缺失 string 值或 unknown flag 产生 `error` diagnostic [E: packages/coding-agent/src/core/agent-session-services.ts:82] [E: packages/coding-agent/src/core/agent-session-services.ts:106] [E: packages/coding-agent/src/core/agent-session-services.ts:110] [E: packages/coding-agent/src/core/agent-session-services.ts:114] [E: packages/coding-agent/src/core/agent-session-services.ts:120] [E: packages/coding-agent/src/core/agent-session-services.ts:201]。
8. 返回 `AgentSessionServices` 对象; `createAgentSessionFromServices()` 直接把 `services` 中的基础设施字段与会话专属 options 透传给 `createAgentSession()` [E: packages/coding-agent/src/core/agent-session-services.ts:203] [E: packages/coding-agent/src/core/agent-session-services.ts:220] [E: packages/coding-agent/src/core/agent-session-services.ts:223]。

## 设计动机与权衡

services creation 与 session creation 拆成两个 factory, 使 caller 可以先拿到目标 cwd 的 services, 再解析 model、thinking、tools 等 session inputs [E: packages/coding-agent/src/core/agent-session-services.ts:135] [E: packages/coding-agent/src/core/agent-session-services.ts:220] [I]。

`models.json` 校验错误被降级为 `warning` 而非 `error`, 因为 `ModelRuntime` 仍可用内置模型继续工作, 若标为 `error` 会导致 CLI 直接退出 [E: packages/coding-agent/src/core/agent-session-services.ts:197] [E: packages/coding-agent/src/core/agent-session-services.ts:199]。

`DefaultResourceLoader` 的 cwd/agentDir/settingsManager 在 services 层强制覆盖, 保证 service bundle 内部一致性 [E: packages/coding-agent/src/core/agent-session-services.ts:44] [E: packages/coding-agent/src/core/agent-session-services.ts:150] [E: packages/coding-agent/src/core/agent-session-services.ts:152]。

## Gotcha

- `pendingProviderRegistrations`、`pendingNativeProviderRegistrations` 与 `pendingVirtualModelRegistrations` 在 flush 后全部被置为空数组; 重用同一个 `extensionsResult.runtime` 时不能再读取这些字段 [E: packages/coding-agent/src/core/agent-session-services.ts:169] [E: packages/coding-agent/src/core/agent-session-services.ts:181] [E: packages/coding-agent/src/core/agent-session-services.ts:193]。
- boolean extension flag value 总是被写入 `true`; 只有 string flag 使用传入的字符串值 [E: packages/coding-agent/src/core/agent-session-services.ts:106] [E: packages/coding-agent/src/core/agent-session-services.ts:110]。
- `createAgentSessionFromServices()` 不返回 `services.diagnostics`; 诊断信息留在 `services.diagnostics`, 并由 `AgentSessionRuntime.takeUnreportedDiagnostics()` 去重上报 [E: packages/coding-agent/src/core/agent-session-services.ts:79] [E: packages/coding-agent/src/core/agent-session-services.ts:223]。
- `disabledBuiltinExtensions` 在 `DefaultResourceLoader` 中优先于 settings 与 `-e`, 因此 `--no-mcp` 能彻底屏蔽内置 MCP 扩展 [E: packages/coding-agent/src/core/resource-loader.ts:328] [E: packages/coding-agent/src/core/resource-loader.ts:628]。

## 跨包边界

[subsys.coding-agent.session-runtime](session-runtime.md) 负责持有当前 `AgentSession` 和 `AgentSessionServices`, 并在 cwd/session 切换时重建 runtime 及调用旧 `ModelRuntime.dispose()` [I]。

[subsys.coding-agent.model-registry](model-registry.md) 覆盖 `ModelRuntime` 的 provider 合成、virtual models 与 `google-ai-ultra` 注册; 本节点只说明 services factory 如何创建/接收它并 flush 扩展注册队列 [E: packages/coding-agent/src/core/agent-session-services.ts:142] [E: packages/coding-agent/src/core/agent-session-services.ts:160] [E: packages/coding-agent/src/core/agent-session-services.ts:184]。

[subsys.coding-agent.resource-loader](resource-loader.md) 覆盖 `DefaultResourceLoader` 的资源发现与 `disabledBuiltinExtensions` 过滤; 本节点只说明 services factory 如何创建并 reload 它 [E: packages/coding-agent/src/core/agent-session-services.ts:148] [E: packages/coding-agent/src/core/agent-session-services.ts:154]。

## Sources

- packages/coding-agent/src/core/agent-session-services.ts
- packages/coding-agent/src/core/resource-loader.ts
- packages/coding-agent/src/cli/args.ts
- packages/coding-agent/src/main.ts

## 相关

- [subsys.coding-agent.session-runtime](session-runtime.md): 运行时对象如何持有 services/session, 以及 cwd/session switching 如何触发新 runtime。
- [subsys.coding-agent.model-registry](model-registry.md): `ModelRuntime` / `ModelRegistry` 的 provider registration、模型查找和 auth/API key 解析。
- [subsys.coding-agent.resource-loader](resource-loader.md): `DefaultResourceLoader` 如何发现 extensions/skills/prompts/themes/context files 并过滤内置扩展。
