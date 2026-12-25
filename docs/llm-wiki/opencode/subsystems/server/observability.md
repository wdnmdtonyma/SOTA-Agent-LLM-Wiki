---
id: server.observability
title: 可观测性：日志压缩、OTLP Tracing、请求脱敏与性能剖析
kind: subsystem
tier: T2
v: v2
source:
  - packages/server/src/request-tracing.ts
  - packages/core/src/event-logger.ts
  - packages/util/src/observability.ts
  - packages/util/src/observability/logging.ts
  - packages/util/src/observability/otlp.ts
  - packages/util/src/observability/shared.ts
  - packages/util/src/observability/tracing.ts
  - packages/util/src/heap-snapshot.ts
  - packages/cli/src/cpu-profile.ts
  - packages/cli/src/heap.ts
symbols:
  - REDACTED_URL_PARAMS
  - withoutParentSpan
  - EventLogger
  - Observability
  - Logging
  - Otlp
  - runID
  - HeapSnapshot
  - CpuProfile
  - Heap
related:
  - server.http-server
  - ref.env-vars
  - persistence.eventing
  - cli.commands
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的可观测性体系以 `@opencode/util/observability` 为核心，提供共享文件日志原地截断（50 MiB → 25 MiB）、可选 OTLP Logs/Traces 导出、HTTP 请求 URL 凭据脱敏与父 span 剥离（`withoutParentSpan`）、关键事件日志器（`EventLogger`），以及基于 POSIX 信号触发的 10 秒 CPU Profile 与 V8 Heap Snapshot 抓取工具。

## 能回答的问题

- `Logging.trim()` 为什么用“原地前移拷贝 + `truncate`”而非 rename 轮转，以及多进程如何用 `mkdir` 锁协调？
- `Observability.node` 为什么用 `Layer.suspend()` 且 `runID()` 为什么惰性生成？
- 设置哪些环境变量会开启 stderr 日志、调节日志级别或启用 OTLP Logs/Traces 导出？
- `REDACTED_URL_PARAMS` 与 `withoutParentSpan` 分别解决什么安全与链路拓扑问题？
- 如何通过 `SIGPROF` 与 `SIGUSR1` 在运行中的 CLI/服务进程上抓取 CPU Profile 与堆快照？

## 职责边界

| 文件 | 角色 / 关键符号 |
|---|---|
| `packages/util/src/observability.ts` | 组合本地日志与可选 OTLP Logs/Traces 层（`Layer.suspend` 兼容 workerd）[E: packages/util/src/observability.ts:20-56] |
| `packages/util/src/observability/logging.ts` | 结构化 `key=value` 格式化器、共享日志文件追加、`trim()` 原地压缩与 stderr 输出 [E: packages/util/src/observability/logging.ts:9-176] |
| `packages/util/src/observability/otlp.ts` | OTLP `/v1/logs` 与 `/v1/traces` JSON 导出与资源属性解析 [E: packages/util/src/observability/otlp.ts:17-87] |
| `packages/util/src/observability/shared.ts` | 惰性生成 8 位进程级 `runID()` [E: packages/util/src/observability/shared.ts:3-7] |
| `packages/util/src/observability/tracing.ts` | `withoutParentSpan` 剥离 `Tracer.ParentSpan` [E: packages/util/src/observability/tracing.ts:4-7] |
| `packages/server/src/request-tracing.ts` | 重导出 `withoutParentSpan` 并定义 `REDACTED_URL_PARAMS` [E: packages/server/src/request-tracing.ts:1-14] |
| `packages/core/src/event-logger.ts` | Global discard 节点，记录 5 类配置/目录变更总线事件 [E: packages/core/src/event-logger.ts:7-19] |
| `packages/util/src/heap-snapshot.ts` | 进程级单并发 `HeapSnapshot.write()`（`0o600` 权限创建）[E: packages/util/src/heap-snapshot.ts:7-41] |
| `packages/cli/src/cpu-profile.ts` | `SIGPROF` 触发 10 秒 Inspector CPU Profile [E: packages/cli/src/cpu-profile.ts:8-68] |
| `packages/cli/src/heap.ts` | `SIGUSR1` 触发 `HeapSnapshot.write()` [E: packages/cli/src/heap.ts:5-24] |

## 环境变量与常数

| 环境变量 / 常量 | 值 / 作用 |
|---|---|
| `OTEL_EXPORTER_OTLP_ENDPOINT` | 若设置则启用 `<endpoint>/v1/logs` 与 `<endpoint>/v1/traces`（JSON 序列化）；构建失败时 `Layer.catchCause(() => local)` 优雅降级回本地日志 [E: packages/util/src/observability.ts:22] [E: packages/util/src/observability.ts:48] [E: packages/util/src/observability/otlp.ts:67] [E: packages/util/src/observability/otlp.ts:79] |
| `OTEL_EXPORTER_OTLP_HEADERS` | 逗号分隔 `k=v` 请求头 [E: packages/util/src/observability/otlp.ts:17-27] |
| `OTEL_RESOURCE_ATTRIBUTES` | URL 编码的逗号分隔资源属性 [E: packages/util/src/observability/otlp.ts:30-42] |
| `OPENCODE_LOG_LEVEL` | `DEBUG` / `INFO`（默认）/ `WARN` / `ERROR` [E: packages/util/src/observability/logging.ts:164-172] |
| `OPENCODE_PRINT_LOGS` | 设为 `"1"` 时同时写入 `process.stderr` [E: packages/util/src/observability/logging.ts:159-161] |
| `LOG_MAX_BYTES` / `LOG_KEEP_BYTES` | `50 MiB` 触发压缩，保留末尾约 `25 MiB`（向后对齐到下一个换行符）[E: packages/util/src/observability/logging.ts:9-10] [E: packages/util/src/observability/logging.ts:110-112] |
| `LOG_TRIM_INTERVAL` / `LOG_TRIM_LOCK_STALE_MS` | 每 `1 hour` 检查一次；`<target>.trim` 目录锁超过 `5 分钟` 视作陈旧锁 [E: packages/util/src/observability/logging.ts:11-13] |

## 关键机制

### 1. 共享文件日志与原地压缩（`Logging.trim`）

- 文件路径：非 `local` 渠道写入 `<log>/opencode.log`；`local` 渠道写入 `<log>/opencode-<sanitizedChannel>.log` [E: packages/util/src/observability/logging.ts:59-61]。
- 格式器：把 `timestamp`、`level`、`run`（8 位 UUID 前缀）、平铺后的消息对象（循环引用标 `[Circular]`）、`cause`、`spans` 与 `annotations` 拼成 `key=value` 行 [E: packages/util/src/observability/logging.ts:16-56]。
- **为何原地压缩**：机器上所有 OpenCode 进程均以 `O_APPEND` 打开**同一个**日志文件；若用 temp+rename 轮转，其他进程会继续写入已被 unlink 的旧 inode 导致日志丢失。`trim()` 用跨平台原子的 `mkdir("<target>.trim")` 加锁（包在 `acquireRelease` 内防止中断遗留锁），以 `r+` 打开后定位 `size - keep` 之后的下一个 `\n`（`lineStart`），用 `64 KiB` 分块前移拷贝至 EOF 再 `truncate` [E: packages/util/src/observability/logging.ts:86-123] [E: packages/util/src/observability/logging.ts:145-154]。

### 2. `Observability` workerd 兼容性

`Observability.node` 使用 `Layer.suspend(() => layer())`，`runID()` 仅在首次调用时生成 8 位 UUID，避免模块顶层执行文件 I/O 或随机数生成触犯 workerd 全局作用域限制 [E: packages/util/src/observability.ts:53-56] [E: packages/util/src/observability/shared.ts:3-7]。

### 3. 请求脱敏与 Trace 拓扑

- `REDACTED_URL_PARAMS` 在 Effect 默认脱敏参数之上追加 `AUTH_TOKEN_QUERY` 与 `MACHINE_FILE_TICKET_QUERY`，覆盖所有 URL 传递的 Basic 凭据、连接票据与文件票据 [E: packages/server/src/request-tracing.ts:11-14]。
- `withoutParentSpan` 从 Effect `Context` 中移除 `Tracer.ParentSpan`，被 `ServerFetch.build` 与 `ServerProcess.start` 用于确保每个 HTTP 请求与后台任务拥有独立 trace 而非挂载在启动 span 下 [E: packages/util/src/observability/tracing.ts:4-7]。

### 4. `EventLogger` 与诊断信号

- `EventLogger`（`@opencode/EventLogger` 节点名 `event-logger`）监听 `Bus`，仅将 `agent.updated`、`provider.updated`、`model.updated`、`command.updated`、`config.updated` 五类事件以 `info` 级别落日志 [E: packages/core/src/event-logger.ts:7-19]。
- **`CpuProfile.listen`**（非 Windows）：监听 `SIGPROF`（`Queue.dropping(1)` 防重入），通过 `node:inspector` `Session` 采集 `10 seconds` CPU profile，写入 `<log>/cpu-<pid>-<timestamp>.cpuprofile` [E: packages/cli/src/cpu-profile.ts:8-68]。
- **`Heap.listen`**（非 Windows）：监听 `SIGUSR1`，委托 `HeapSnapshot.write(global.log)`；后者持进程级单并发 `Semaphore(1)`（与 HTTP debug 端点共享），以 `open(file, "wx", 0o600)` 预创建仅属主可读的快照文件再调用 `v8.writeHeapSnapshot()`，返回路径与快照前 `process.memoryUsage()` [E: packages/cli/src/heap.ts:5-24] [E: packages/util/src/heap-snapshot.ts:7-41]。

## 设计动机与权衡

- **接受数毫秒的 `trim` 尾部竞争**：原地压缩在末次读取与 `truncate` 之间有数毫秒窗口可能丢失极少量并发追加行，换取不给每次日志写入加跨进程文件锁 [E: packages/util/src/observability/logging.ts:86]。
- **陈旧锁回收只放弃本轮**：`breakStaleLock()` 发现锁目录 mtime 超过 5 分钟时删除锁但仍返回 `false`，待下一小时周期再争抢，降低三进程竞态面 [E: packages/util/src/observability/logging.ts:133-140]。
- **堆快照 `0o600`**：V8 堆快照可能包含凭据与 prompt 明文，必须在写入前先以 `0o600` 排他创建文件 [E: packages/util/src/heap-snapshot.ts:15-23]。

## Gotchas

- `Logger.toFile` 注释明确警告禁止把 `batchWindow` 设为 `0`，否则会导致空闲 CPU 飙高 [E: packages/util/src/observability/logging.ts:66]。
- `HeapSnapshot.write()` 会同步阻塞事件循环，且序列化期间进程内存本身会上升 [E: packages/util/src/heap-snapshot.ts:15]。
- `CpuProfile.listen` 与 `Heap.listen` 在 `win32` 平台直接空返回 [E: packages/cli/src/cpu-profile.ts:10] [E: packages/cli/src/heap.ts:7]。

## Sources

- `packages/server/src/request-tracing.ts`
- `packages/core/src/event-logger.ts`
- `packages/util/src/observability.ts`
- `packages/util/src/observability/logging.ts`
- `packages/util/src/observability/otlp.ts`
- `packages/util/src/observability/shared.ts`
- `packages/util/src/observability/tracing.ts`
- `packages/util/src/heap-snapshot.ts`
- `packages/cli/src/cpu-profile.ts`
- `packages/cli/src/heap.ts`

## 相关

- [HTTP Server](http-server.md)
- [环境变量参考](../../reference/env-vars.md)
- [Eventing](../persistence/eventing.md)
- [CLI 命令列表](../../surface/cli/commands.md)
