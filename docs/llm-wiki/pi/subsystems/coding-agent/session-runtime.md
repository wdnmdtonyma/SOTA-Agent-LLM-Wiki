---
id: subsys.coding-agent.session-runtime
title: 会话运行时与生命周期
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/agent-session-runtime.ts
  - packages/coding-agent/src/core/agent-session-services.ts
  - packages/coding-agent/src/core/session-cwd.ts
symbols:
  - AgentSessionRuntime
  - CreateAgentSessionRuntimeFactory
  - createAgentSessionRuntime
related:
  - subsys.coding-agent.agent-session
  - subsys.coding-agent.session-services
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `AgentSessionRuntime` 是 pi-coding-agent 在一个 host 中持有“当前 `AgentSession` + 当前 cwd-bound services”的 lifecycle owner: `/new`、resume、fork、import 和 quit 都通过它先通知 extension、再 teardown 旧 session、再用同一个 factory 创建 replacement runtime, 并在替换 `ModelRuntime` 时调用 `ModelRuntime.dispose()` 等待未完成的凭证写入。

## 能回答的问题

- `createAgentSessionRuntime()` 和 `AgentSessionRuntime` 分别负责什么?
- `/new`、resume、fork、import 为什么会重新创建 cwd-bound services, 以及如何处理被替换的 `ModelRuntime`?
- session replacement 时 extension 事件的顺序是什么, 哪些事件可以取消?
- `withSession`、`setRebindSession()` 与 `takeUnreportedDiagnostics()` 分别解决什么问题?
- persisted session、in-memory session 和 import JSONL 在 runtime 层有什么差异?
- 缺失 session cwd 是在哪里阻断的, import 复制后的临时文件如何清理?

## 职责边界

`AgentSessionRuntime` 拥有当前 `AgentSession`、当前 `AgentSessionServices`、`CreateAgentSessionRuntimeFactory`、runtime diagnostics、model fallback message、已上报诊断去重集合 `reportedDiagnosticKeys`, 以及已退役 `ModelRuntime` 的 `retiredCredentialWrites` 集合 [E: packages/coding-agent/src/core/agent-session-runtime.ts:82] [E: packages/coding-agent/src/core/agent-session-runtime.ts:83] [E: packages/coding-agent/src/core/agent-session-runtime.ts:84] [E: packages/coding-agent/src/core/agent-session-runtime.ts:86] [E: packages/coding-agent/src/core/agent-session-runtime.ts:88]。`AgentSessionRuntime` 不解析模型、工具、settings 或 resources; 这些输入由 `CreateAgentSessionRuntimeFactory` 在目标 cwd 上创建 services 后解析, factory 的类型要求返回 `session`、`services` 和 diagnostics [E: packages/coding-agent/src/core/agent-session-runtime.ts:23] [E: packages/coding-agent/src/core/agent-session-runtime.ts:38]。

`createAgentSessionRuntime()` 是 initial creation helper: 它先用 `assertSessionCwdExists()` 校验 initial `SessionManager`, 然后调用 caller 提供的 `createRuntime(options)`, 最后把 result 包装成 `AgentSessionRuntime` [E: packages/coding-agent/src/core/agent-session-runtime.ts:474] [E: packages/coding-agent/src/core/agent-session-runtime.ts:483]。CLI main 的 `createRuntime` closure 会在每次 runtime creation 时重建 `SettingsManager`、调用 `createAgentSessionServices()`、解析 scoped models / session options, 再调用 `createAgentSessionFromServices()` [E: packages/coding-agent/src/main.ts:893] [E: packages/coding-agent/src/main.ts:904] [E: packages/coding-agent/src/main.ts:945]。因此 runtime replacement 复用同一套 process-global CLI inputs, 但 cwd-bound services 跟随目标 session cwd 重建 [I]。

## 关键文件

- `packages/coding-agent/src/core/agent-session-runtime.ts`: `AgentSessionRuntime`、`CreateAgentSessionRuntimeFactory`、`createAgentSessionRuntime()` 和 replacement methods 的权威实现 [E: packages/coding-agent/src/core/agent-session-runtime.ts:38] [E: packages/coding-agent/src/core/agent-session-runtime.ts:77] [E: packages/coding-agent/src/core/agent-session-runtime.ts:474]。
- `packages/coding-agent/src/core/agent-session-services.ts`: `AgentSessionServices` 定义 cwd、agentDir、modelRuntime、settingsManager、resourceLoader 和 diagnostics, 并把 service creation 与 `AgentSession` creation 拆成两个函数 [E: packages/coding-agent/src/core/agent-session-services.ts:73] [E: packages/coding-agent/src/core/agent-session-services.ts:135] [E: packages/coding-agent/src/core/agent-session-services.ts:220]。
- `packages/coding-agent/src/core/session-cwd.ts`: `assertSessionCwdExists()` 在 session file 记录的 cwd 不存在时抛 `MissingSessionCwdError`, 新增 `MissingSessionCwdChoice` (`"continue" | "fork"`) 和 `getMissingSessionCwdOptions()` 供交互式选择 [E: packages/coding-agent/src/core/session-cwd.ts:45] [E: packages/coding-agent/src/core/session-cwd.ts:48]。

## 数据模型

`CreateAgentSessionRuntimeFactory` 的输入是 `cwd`、`agentDir`、`sessionManager`, 以及可选 `sessionStartEvent` 和 `projectTrustContext`; 当 replacement 返回一个新的 `modelRuntime` 时, 旧实例会被 `ModelRuntime.dispose()` 退役, 不能再次返回 [E: packages/coding-agent/src/core/agent-session-runtime.ts:38] [E: packages/coding-agent/src/core/agent-session-runtime.ts:211]。`CreateAgentSessionRuntimeResult` 扩展 `CreateAgentSessionResult`, 额外返回 `AgentSessionServices` 和 `AgentSessionRuntimeDiagnostic[]` [E: packages/coding-agent/src/core/agent-session-runtime.ts:23]。

`takeUnreportedDiagnostics()` 按 `${type}\0${message}` 对 `_diagnostics` 去重并返回尚未上报过的项, 避免 unchanged settings warning 在每次 `/new` / `/resume` / `/fork` / import 后重复弹出 [E: packages/coding-agent/src/core/agent-session-runtime.ts:132] [E: packages/coding-agent/src/core/agent-session-runtime.ts:134]。

`setRebindSession()` 保存一个 async callback, replacement 完成后 `finishSessionReplacement()` 会先调用它, 再把 `session.createReplacedSessionContext()` 交给 optional `withSession` callback [E: packages/coding-agent/src/core/agent-session-runtime.ts:141] [E: packages/coding-agent/src/core/agent-session-runtime.ts:222]。`setBeforeSessionInvalidate()` 保存一个 synchronous callback, `teardownCurrent()` 和 `dispose()` 都在 `session_shutdown` handlers 完成后、`session.dispose()` 前调用它 [E: packages/coding-agent/src/core/agent-session-runtime.ts:153] [E: packages/coding-agent/src/core/agent-session-runtime.ts:462]。

## 控制流

1. `createAgentSessionRuntime@packages/coding-agent/src/core/agent-session-runtime.ts:474` 校验 initial cwd (`assertSessionCwdExists`), 调用 `createRuntime(options)`, 并用 result 初始化 `AgentSessionRuntime` [E: packages/coding-agent/src/core/agent-session-runtime.ts:483]。
2. `switchSession(sessionPath)` 先发 `session_before_switch` with `reason: "resume"`; 如果 handler 返回 cancel, 方法直接返回 cancelled, 不 teardown 当前 session [E: packages/coding-agent/src/core/agent-session-runtime.ts:227] [E: packages/coding-agent/src/core/agent-session-runtime.ts:235] [E: packages/coding-agent/src/core/agent-session-runtime.ts:236]。未取消时它用 `SessionManager.open(sessionPath, this.session.sessionManager.getCustomSessionDir(), options?.cwdOverride)` 打开目标文件(仅保留显式自定义 sessionDir, 否则落回目标 session cwd 的默认目录)、校验 cwd、发 `session_shutdown`、用目标 cwd 创建 replacement runtime、再调用 `apply()` 和 `finishSessionReplacement()` [E: packages/coding-agent/src/core/agent-session-runtime.ts:241] [E: packages/coding-agent/src/core/agent-session-runtime.ts:243] [E: packages/coding-agent/src/core/agent-session-runtime.ts:246] [E: packages/coding-agent/src/core/agent-session-runtime.ts:247] [E: packages/coding-agent/src/core/agent-session-runtime.ts:257]。
3. `apply(result)` 切换 `_session`、`_services`、`_diagnostics`、`_modelFallbackMessage`; 若 `result.services.modelRuntime !== previousModelRuntime`, 则对被替换的旧 runtime 调用 `previousModelRuntime.dispose()`, 把返回的 settling promise 加入 `retiredCredentialWrites`, 结束后移除 [E: packages/coding-agent/src/core/agent-session-runtime.ts:204] [E: packages/coding-agent/src/core/agent-session-runtime.ts:205] [E: packages/coding-agent/src/core/agent-session-runtime.ts:211] [E: packages/coding-agent/src/core/agent-session-runtime.ts:212] [E: packages/coding-agent/src/core/agent-session-runtime.ts:213]。
4. `newSession()` 先发 `session_before_switch` with `reason: "new"`; 未取消时读取 `this.session.sessionManager.getCustomSessionDir()`, 对 persisted manager 调 `SessionManager.create(this.cwd, sessionDir)`, 对 in-memory manager 调 `SessionManager.inMemory(this.cwd)` [E: packages/coding-agent/src/core/agent-session-runtime.ts:261] [E: packages/coding-agent/src/core/agent-session-runtime.ts:266] [E: packages/coding-agent/src/core/agent-session-runtime.ts:272] [E: packages/coding-agent/src/core/agent-session-runtime.ts:274] [E: packages/coding-agent/src/core/agent-session-runtime.ts:275]。如果传 `parentSession`, 在 teardown 前写入新 manager [E: packages/coding-agent/src/core/agent-session-runtime.ts:276] [E: packages/coding-agent/src/core/agent-session-runtime.ts:277]。
5. `fork(entryId, { position })` 默认 `position: "before"`, 先发 `session_before_fork`; 取消时返回 `{ cancelled: true }` [E: packages/coding-agent/src/core/agent-session-runtime.ts:297] [E: packages/coding-agent/src/core/agent-session-runtime.ts:301] [E: packages/coding-agent/src/core/agent-session-runtime.ts:302]。`position: "before"` 要求 selected entry 是 user message 并提取 `selectedText`; `position: "at"` 把 selected entry id 当 target leaf [E: packages/coding-agent/src/core/agent-session-runtime.ts:314] [E: packages/coding-agent/src/core/agent-session-runtime.ts:317] [E: packages/coding-agent/src/core/agent-session-runtime.ts:320]。persisted fork 使用 `getCustomSessionDir()`, target leaf 存在时用 `SessionManager.open(currentSessionFile, sessionDir, this.cwd)` 保留当前运行的 cwd(“continue in current cwd”后它可能不同于 header cwd), 再调用 `createBranchedSession(targetLeafId)` [E: packages/coding-agent/src/core/agent-session-runtime.ts:330] [E: packages/coding-agent/src/core/agent-session-runtime.ts:332] [E: packages/coding-agent/src/core/agent-session-runtime.ts:351] [E: packages/coding-agent/src/core/agent-session-runtime.ts:352]。
6. `importFromJsonl(inputPath, cwdOverride?)` 先检查文件存在并确保 session dir; 若 `pathsEqual(destinationPath, resolvedPath)` 为 false 则 `copyFileSync(..., COPYFILE_EXCL)` [E: packages/coding-agent/src/core/agent-session-runtime.ts:395] [E: packages/coding-agent/src/core/agent-session-runtime.ts:407] [E: packages/coding-agent/src/core/agent-session-runtime.ts:422]。随后用 `SessionManager.open(destinationPath, this.session.sessionManager.getCustomSessionDir(), cwdOverride)` 打开目标并调用 `assertSessionCwdExists()`; 若校验抛错且刚刚新建了副本, 则 `rmSync(destinationPath, { force: true })` 清理副本避免残留孤儿文件 [E: packages/coding-agent/src/core/agent-session-runtime.ts:425] [E: packages/coding-agent/src/core/agent-session-runtime.ts:431] [E: packages/coding-agent/src/core/agent-session-runtime.ts:434]。
7. `dispose()` 面向进程退出: 先 `await this.session.abort()`, 发 `session_shutdown` (`reason: "quit"`), 调 `beforeSessionInvalidate`, 执行 `this.session.dispose()`, 最后 `await Promise.all([this.services.modelRuntime.settleCredentialWrites(), ...this.retiredCredentialWrites])`, 防止单次使用的 OAuth refresh token 在写入完成前因进程退出而丢失 (`#11692`) [E: packages/coding-agent/src/core/agent-session-runtime.ts:456] [E: packages/coding-agent/src/core/agent-session-runtime.ts:457] [E: packages/coding-agent/src/core/agent-session-runtime.ts:458] [E: packages/coding-agent/src/core/agent-session-runtime.ts:462] [E: packages/coding-agent/src/core/agent-session-runtime.ts:463] [E: packages/coding-agent/src/core/agent-session-runtime.ts:464]。

## 设计动机与权衡

`AgentSessionRuntime` 把 “current session pointer” 和 “target cwd-bound services” 捆在一起, 避免 resume 到另一个 cwd 后继续使用旧 `SettingsManager`、`ModelRuntime` 或 `ResourceLoader` [E: packages/coding-agent/src/core/agent-session-runtime.ts:204] [E: packages/coding-agent/src/core/agent-session-runtime.ts:207] [I]。`apply()` 只在 `modelRuntime` 引用确实变化时才调用 `dispose()`, 这样共享单个 `ModelRuntime` 的 factory 不会被误关停, 而每次新建 `ModelRuntime` 的 replacement 则立即中止旧 runtime 的刷新与新 OAuth refresh, 同时保留已在飞行的 token 写入等待 `dispose()` 排空 [E: packages/coding-agent/src/core/agent-session-runtime.ts:211] [E: packages/coding-agent/src/core/agent-session-runtime.ts:212] [E: packages/coding-agent/src/core/agent-session-runtime.ts:464]。

`switchSession`、`newSession`、`fork` 与 `importFromJsonl` 都改用 `getCustomSessionDir()` 而非 `getSessionDir()`, 确保从某个自定义路径打开的会话不会把后续新建会话意外塞回原文件的父目录, 而是正确归入用户的 `--session-dir` 或目标 cwd 的默认目录 [E: packages/coding-agent/src/core/agent-session-runtime.ts:243] [E: packages/coding-agent/src/core/agent-session-runtime.ts:272] [E: packages/coding-agent/src/core/agent-session-runtime.ts:330] [E: packages/coding-agent/src/core/agent-session-runtime.ts:427] [I]。

## Gotcha

- `switchSession()` 和 `importFromJsonl()` 都会在 teardown 前校验目标 session cwd; 如果 cwd 不存在且没有 override, `MissingSessionCwdError` 会阻断 replacement, 当前 runtime 不会被 dispose [E: packages/coding-agent/src/core/agent-session-runtime.ts:246] [E: packages/coding-agent/src/core/agent-session-runtime.ts:431]。`importFromJsonl()` 失败时还会删掉本次刚复制的文件 [E: packages/coding-agent/src/core/agent-session-runtime.ts:434]。
- `emitBeforeFork()` 发生在 entry lookup 之前, 所以 cancelling handler 可以取消一个 missing entry fork; 如果未取消, `getEntry(entryId)` 缺失会抛 `"Invalid entry ID for forking"` [E: packages/coding-agent/src/core/agent-session-runtime.ts:302] [E: packages/coding-agent/src/core/agent-session-runtime.ts:309] [E: packages/coding-agent/src/core/agent-session-runtime.ts:311]。
- `fork()` 的 persisted branch 分支显式把 `this.cwd` 传给 `SessionManager.open()`, 而不是重新采用 header 里的旧 cwd [E: packages/coding-agent/src/core/agent-session-runtime.ts:351]。
- `importFromJsonl()` 使用 `pathsEqual(destinationPath, resolvedPath)` 判断源是否已在目标 session dir 中, 适配大小写不敏感或路径归一化差异 [E: packages/coding-agent/src/core/agent-session-runtime.ts:407]。
- `dispose()` 退出前先 `await this.session.abort()`, 再发 `session_shutdown`, 最后等待当前与所有已退役 `ModelRuntime` 的凭证写入落盘 [E: packages/coding-agent/src/core/agent-session-runtime.ts:457] [E: packages/coding-agent/src/core/agent-session-runtime.ts:464]。

## 跨包边界

[subsys.coding-agent.agent-session](agent-session.md) 覆盖 `AgentSession` 自身的 prompt、event persistence、tool registry、compaction、extension binding 和 per-session state; `AgentSessionRuntime` 只负责替换哪个 `AgentSession` 是 current, 并协调 `ModelRuntime.dispose()` 与 `settleCredentialWrites()` [I]。

[subsys.coding-agent.session-services](session-services.md) 覆盖 `AgentSessionServices` 和 `createAgentSessionServices()` / `createAgentSessionFromServices()` 的 service construction; `AgentSessionRuntime` 消费这些 services 并在 replacement 后保存新 services pointer [E: packages/coding-agent/src/core/agent-session-runtime.ts:24] [E: packages/coding-agent/src/core/agent-session-runtime.ts:207]。

## Sources

- packages/coding-agent/src/core/agent-session-runtime.ts
- packages/coding-agent/src/core/agent-session-services.ts
- packages/coding-agent/src/core/session-cwd.ts

## 相关

- [subsys.coding-agent.agent-session](agent-session.md): `AgentSession` 的 per-session agent state、extension binding、prompt loop、tool registry 和 compaction。
- [subsys.coding-agent.session-services](session-services.md): cwd-bound services 的创建、diagnostics、resource loader、settings manager 和 `ModelRuntime`。
