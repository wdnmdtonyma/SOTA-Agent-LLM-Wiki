# Uncertainty Ledger — batch-04-tools-subsys-ref (`b1bb6ba41f`)

| 节点 | 条目 | 类型 | 依据与边界 |
|---|---|---|---|
| `subsys.tools.codemode` | `psychoscript/effect` 内部字节码引擎的堆内存上限、指令超时颗粒度与快照二进制序列化格式 | `[U]` | 外部 npm 依赖，不在 `opencode/` 源码树内；仅已核实 `packages/codemode/src/codemode/codemode.ts` 传入的 `maxValueDepth: 256`、`typescript: true`、`translate` 与 `ExecutionLimits` |
