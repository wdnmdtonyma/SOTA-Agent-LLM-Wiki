---
id: subsys.coding-agent.file-mutation-queue
title: 文件变更串行化
kind: subsystem
tier: T2
pkg: coding-agent
source:
  - packages/coding-agent/src/core/tools/file-mutation-queue.ts
  - packages/coding-agent/src/core/tools/edit.ts
  - packages/coding-agent/src/core/tools/write.ts
  - packages/coding-agent/src/core/tools/index.ts
  - packages/coding-agent/src/core/sdk.ts
  - packages/coding-agent/src/index.ts
  - packages/coding-agent/test/file-mutation-queue.test.ts
symbols:
  - withFileMutationQueue
  - withFileMutationQueues
related:
  - surface.tools.edit
  - surface.tools.write
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 文件变更串行化子系统通过 `withFileMutationQueue()` / `withFileMutationQueues()` 把指向同一目标（或同一候选拼写集合）的 async mutation 按请求顺序排成 FIFO 链, 让默认并行的 `edit`、`write` 和扩展工具避免 read-modify-write 互相覆盖。

## 能回答的问题

- `edit` 与 `write` 怎样在并行调度下避免同文件竞争?
- `withFileMutationQueues()` 为什么对 `edit` 至关重要（含备选拼写查找与失败容错）?
- 队列键如何处理不存在路径、符号链接和 Windows 大小写不敏感路径?
- 某个 mutation 抛错或 abort 后, 后续同文件变更会不会卡死?
- 这个队列是进程内协调还是跨进程文件锁?

## 职责边界

`withFileMutationQueue<T>(filePath, fn)` 是单路径便捷入口, 直接委派给 `withFileMutationQueues([filePath], fn)` [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:36] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:37]。

`withFileMutationQueues<T>(filePaths, fn)` 接受一组候选路径（首项为原始输入拼写, 其余为 `readCandidates()` 推导出的备选拼写）, 在所有键上按到达顺序串行排队; 与这些键无交集的其它文件仍可并行 [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:47] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:49] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:50] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:60] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:66]。

## 关键文件

- `packages/coding-agent/src/core/tools/file-mutation-queue.ts`: `fileMutationQueues`、`registrationQueue`、`getMutationQueueKey()`、`withFileMutationQueue()`、`withFileMutationQueues()` [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:5] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:6] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:20] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:36] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:47]。
- `packages/coding-agent/src/core/tools/edit.ts`: 将 `candidates.map((c) => c.absolutePath)` 传入 `withFileMutationQueues()`, 把文件查找也包进锁窗口 [E: packages/coding-agent/src/core/tools/edit.ts:160] [E: packages/coding-agent/src/core/tools/edit.ts:164] [E: packages/coding-agent/src/core/tools/edit.ts:178]。
- `packages/coding-agent/src/core/tools/write.ts`: 在 `resolveToCwd()` 后将 `mkdir` + `writeFile` 包进 `withFileMutationQueue()` [E: packages/coding-agent/src/core/tools/write.ts:64] [E: packages/coding-agent/src/core/tools/write.ts:66]。
- `packages/coding-agent/test/file-mutation-queue.test.ts`: 覆盖同文件串行、不同文件并行、symlink alias、Windows 不存在文件大小写归并、并发 `edit`、`edit`+`write` 共享队列、abort 后保持锁定以及多候选拼写排队 [E: packages/coding-agent/test/file-mutation-queue.test.ts:38] [E: packages/coding-agent/test/file-mutation-queue.test.ts:56] [E: packages/coding-agent/test/file-mutation-queue.test.ts:77] [E: packages/coding-agent/test/file-mutation-queue.test.ts:109] [E: packages/coding-agent/test/file-mutation-queue.test.ts:132] [E: packages/coding-agent/test/file-mutation-queue.test.ts:161] [E: packages/coding-agent/test/file-mutation-queue.test.ts:206] [E: packages/coding-agent/test/file-mutation-queue.test.ts:251] [E: packages/coding-agent/test/file-mutation-queue.test.ts:324] [E: packages/coding-agent/test/file-mutation-queue.test.ts:355] [E: packages/coding-agent/test/file-mutation-queue.test.ts:370]。

## 数据模型与函数

`fileMutationQueues` 是 `Map<string, Promise<void>>`, `registrationQueue` 串行化注册阶段以保持请求到达顺序 [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:5] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:6] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:48]。

`getMutationQueueKey(filePath)` 先 `resolve(filePath)`, 若 `realpath()` 成功则返回 `getPathComparisonKey(await realpath(resolvedPath))`; 若错误码为 `ENOENT` 或 `ENOTDIR` 则返回 `getPathComparisonKey(resolvedPath)`, 其余错误继续抛出 [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:9] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:14] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:20] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:23] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:26] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:28]。`getPathComparisonKey()` 在 Windows 上将路径转小写, 使尚未创建的 `a.txt` 与 `A.txt` 共享同一队列 [E: packages/coding-agent/src/utils/paths.ts:40] [E: packages/coding-agent/src/utils/paths.ts:43]。

在 `withFileMutationQueues()` 中, 首项 `written` 失败会照常拒绝, 而备选路径 `others` 若 `getMutationQueueKey()` 失败（例如符号链接环、超长文件名）则 `.catch(() => getPathComparisonKey(resolve(filePath)))` 退回词法键, 不提前弄挂本次编辑 [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:49] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:53] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:55]。

## 控制流

1. 调用方解析路径后进入 `withFileMutationQueue(absolutePath, fn)` 或 `withFileMutationQueues(candidates, fn)` [E: packages/coding-agent/src/core/tools/write.ts:66] [E: packages/coding-agent/src/core/tools/edit.ts:164]。
2. 在 `registrationQueue.then(...)` 中解析并去重所有 `keys`, 取各键当前 tail 合成 `currentQueue = Promise.all(currentQueues)` [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:48] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:51] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:60] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:66]。
3. 构造 `chainedQueue = currentQueue.then(() => nextQueue)`, 将全部 `keys` 的 map entry 更新为 `chainedQueue` [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:67] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:68]。
4. `registrationQueue` 被吞掉 rejection 复位, 确保某次键解析异常不毒化后续注册 [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:72] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:74]。
5. 等待 `registration` 与 `currentQueue` 后运行 `return await fn()` [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:77] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:78] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:80]。
6. `finally` 中调用 `releaseNext()`, 并仅在 `fileMutationQueues.get(key) === chainedQueue` 时删除各 `key` [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:82] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:84] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:85]。

## 设计动机与权衡

- `registrationQueue` 避免并发操作在异步 `realpath()` 期间重排顺序 [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:6] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:48]。
- `edit` 在入队时囊括所有候选拼写, 使 `edit` 在查找文件期间也能保持与后续 `write` / `edit` 的严格顺序, 而其它无关文件无需等待 [E: packages/coding-agent/src/core/tools/edit.ts:164] [E: packages/coding-agent/test/file-mutation-queue.test.ts:324]。
- `edit` 与 `write` 回调内仅在 `await` 后轮询 `signal.aborted`, 不注册 abort listener 提前 reject, 以免 in-flight 写入未结束前队列被解锁 [E: packages/coding-agent/src/core/tools/edit.ts:171] [E: packages/coding-agent/src/core/tools/write.ts:71] [E: packages/coding-agent/test/file-mutation-queue.test.ts:206] [E: packages/coding-agent/test/file-mutation-queue.test.ts:251]。

## gotcha

- 本队列是进程内 `Map<string, Promise<void>>`, 不是 OS 文件锁或跨进程锁 [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:5]。
- 仅 `withFileMutationQueue`（单数）从 `core/tools/index.ts`、`core/sdk.ts`、`src/index.ts` 对外 re-export; 复数 `withFileMutationQueues` 仅在 `file-mutation-queue.ts` 导出 [E: packages/coding-agent/src/core/tools/index.ts:20] [E: packages/coding-agent/src/core/sdk.ts:40] [E: packages/coding-agent/src/core/sdk.ts:137] [E: packages/coding-agent/src/index.ts:399] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:47]。
- 传入键解析失败的 `written` 路径（如非 `ENOENT`/`ENOTDIR` 错误）会直接拒绝而不会运行 `fn()` [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:25] [E: packages/coding-agent/src/core/tools/file-mutation-queue.ts:28]。

## 跨包边界

[surface.tools.edit](../../surface/tools/edit.md) 与 [surface.tools.write](../../surface/tools/write.md) 分别详写两个内置变更工具; 本节点只覆盖它们的共享串行化队列。`pi-agent-core` 不包含该队列, 并发协调属于 `pi-coding-agent` 层。

## Sources

- packages/coding-agent/src/core/tools/file-mutation-queue.ts
- packages/coding-agent/src/core/tools/edit.ts
- packages/coding-agent/src/core/tools/write.ts
- packages/coding-agent/src/core/tools/index.ts
- packages/coding-agent/src/core/sdk.ts
- packages/coding-agent/src/index.ts
- packages/coding-agent/src/utils/paths.ts
- packages/coding-agent/test/file-mutation-queue.test.ts

## 相关

- [surface.tools.edit](../../surface/tools/edit.md): `edit` 的 schema、exact replacement、diff 输出和 `EditOperations`。
- [surface.tools.write](../../surface/tools/write.md): `write` 的完整覆盖写入、父目录创建和 `WriteOperations`。
