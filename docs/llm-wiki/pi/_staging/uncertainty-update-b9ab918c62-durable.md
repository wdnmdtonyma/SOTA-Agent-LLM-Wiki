# uncertainty-update-b9ab918c62-durable

本批：`subsys.durable.runtime`、`subsys.durable.harness`、`subsys.durable.storage`。`updated: b9ab918c62`，`status: draft`。

未安装上游 `node_modules`，没有跑 `packages/durable` 的 vitest、env conformance 或 storage conformance，不宣称这些测试在本机通过。[U]

## [I]

- `FileWatcher` / `WatchChange` 的可靠性说明（`native` 大约两秒内上报、`paths` 可多余但健康时不漏、`polling` 可能错过两次快照之间被撤销的变更、返回 watcher 时覆盖已建立）写在 `packages/durable/src/env/index.ts` 的接口注释里。节点里标了 [I]；模式选择、500 ms macOS rescan、`overflow` / `error` 交付用代码行 [E]。
- Windows `openBinaryReader` 的 `noFollow` 先 `lstat` 再打开。源码注释写明这次检查不是 race-free。
- `Seq` “严格递增、允许 gap”来自 `types.ts` 上 `Seq` 的类型注释。
- `@earendil-works/pi-durable/testing` 现在还导出 `createEnvConformance` / `registerEnvConformance`（`packages/durable/src/testing/index.ts` 第 2–3 行）。storage 节点只重落了漂移行号，没有把 env conformance 写进去。

## [U]

- 自定义 `ExecutionEnv` 若实现 `ShellExecOptions.window`，省略量是否满足 `OutputBuffer` 对 `skipped` 的约定（略过部分比窗口至少多一个字节或一行），本 filler 未跑 `createEnvConformance`。`NodeExecutionEnv.exec` 的 `onOutput` 第三参只带 `{ stream }`。
