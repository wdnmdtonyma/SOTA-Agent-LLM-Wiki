---
id: subsys.telemetry.contracts
title: pi-telemetry 契约与适配器
kind: subsystem
tier: T2
pkg: telemetry
source:
  - packages/telemetry/package.json
  - packages/telemetry/src/index.ts
  - packages/telemetry/src/metrics.ts
  - packages/telemetry/src/render.ts
  - packages/telemetry/src/memory.ts
  - packages/telemetry/src/noop.ts
  - packages/telemetry/src/testing/conformance.ts
  - packages/telemetry/src/testing/index.ts
  - packages/telemetry/src/testing/types.ts
  - packages/telemetry/README.md
  - packages/telemetry/test/conformance.test.ts
  - packages/telemetry/test/telemetry.test.ts
  - packages/ai/package.json
  - packages/chord/package.json
  - packages/durable/package.json
  - apps/roam/package.json
symbols:
  - TelemetryContext
  - TelemetrySpan
  - TelemetryPropagation
  - TelemetryCarrier
  - SpanLink
  - TelemetryMetrics
  - TelemetryCounter
  - TelemetryUpDownCounter
  - TelemetryHistogram
  - TelemetryStore
  - StoredSpan
  - StoredTrace
  - StoredMetric
  - TraceQuery
  - MetricQuery
  - NOOP_TELEMETRY_CONTEXT
  - NOOP_TELEMETRY_METRICS
  - NOOP_TELEMETRY_PROPAGATION
  - InMemoryTelemetryContext
  - telemetryNow
  - renderTrace
  - createTypedSpanStarter
  - createTypedMetrics
  - defineTelemetrySchema
  - createTelemetryAdapterConformance
related:
  - subsys.coding-agent.telemetry
  - subsys.durable.runtime
  - spine.agent-loop
  - spine.provider-stream
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `subsys.telemetry.contracts` 是 `@earendil-works/pi-telemetry`（**1.11.0**）的 vendor-neutral 契约层：显式 callback `TelemetryContext` / `TelemetrySpan`、跨进程传播 `TelemetryPropagation` 与 `SpanLink`、指标契约 `TelemetryMetrics` 与 typed metrics schema、存储查询接口 `TelemetryStore`、共享 `NOOP_TELEMETRY_CONTEXT`、进程内 `InMemoryTelemetryContext`、trace 文本渲染器 `./render` 以及 conformance 套件 `./testing`。本包零 runtime `dependencies`，现被 `pi-ai`、`chord`、`pi-durable`、`pi-roam` 消费。[E: packages/telemetry/package.json:2] [E: packages/telemetry/package.json:3] [E: packages/ai/package.json:87] [E: packages/chord/package.json:164] [E: packages/durable/package.json:191] [E: apps/roam/package.json:177]

## 能回答的问题

- `TelemetryContext.startSpan()` 如何拥有 span 生命周期，并向下透传 `metrics` 与 `propagation` 能力？
- 跨进程传播 `TelemetryPropagation`（`inject` / `extract` / `TelemetryCarrier`）和 `SpanLink` 的语义是什么？
- `TelemetryMetrics` 与 `createTypedMetrics()` 怎样约束指标名称、类型与低基数属性？
- `TelemetryStore` 与 `./render` 的 `renderTrace()` 怎样把存储读取与渲染解耦？
- `NOOP_TELEMETRY_CONTEXT`、`InMemoryTelemetryContext` 与 `./testing` conformance suite 各自保证哪些契约？
- 本节点与 `subsys.coding-agent.telemetry` 有什么区别？

## 职责边界

`@earendil-works/pi-telemetry` 版本 `1.11.0`，导出 **3** 个子路径：[E: packages/telemetry/package.json:3] [E: packages/telemetry/package.json:8]

| subpath | 源 | 角色 |
|---|---|---|
| `.` | `src/index.ts` | 核心契约、传播、链接、指标、`TelemetryStore`、noop、`InMemoryTelemetryContext`、`telemetryNow`、schema 工具 |
| `./render` | `src/render.ts` | `renderTrace(spans)`，独立出根依赖图 |
| `./testing` | `src/testing/index.ts` | `createTelemetryAdapterConformance()`（唯一依赖 `node:assert/strict` 的入口） |

[E: packages/telemetry/package.json:9] [E: packages/telemetry/package.json:14] [E: packages/telemetry/package.json:19] [E: packages/telemetry/src/testing/conformance.ts:1]

本包只有 `devDependencies`，不含 exporter、全局 current-span 状态或 backend SDK；Pi 各包显式传递 context 并在各自包中定义 domain schema（如 `pi-ai` 的 `AI_TELEMETRY_SCHEMA`、`pi-durable` 的 `DURABLE_TELEMETRY_SCHEMA`）。[E: packages/telemetry/README.md:13] [E: packages/telemetry/README.md:15] [E: packages/telemetry/README.md:567]

在当前 monorepo 中，`@earendil-works/pi-telemetry` 被四个包直接依赖：`@earendil-works/pi-ai`、`@earendil-works/chord`、`@earendil-works/pi-durable` 与 `@earendil-works/pi-roam`（均为 `1.11.0`）。[E: packages/ai/package.json:87] [E: packages/chord/package.json:164] [E: packages/durable/package.json:191] [E: apps/roam/package.json:177] 本节点不是 [subsys.coding-agent.telemetry](../coding-agent/telemetry.md)（后者覆盖 `PI_TIMING` 等产品侧开关）。

## 关键文件

- `packages/telemetry/src/index.ts`：`AttributeValue`、`TelemetryCarrier`、`TelemetryPropagation`、`SpanLink`、`StoredSpan`、`StoredTrace`、`TraceQuery`、`MetricQuery`、`StoredMetric`、`TelemetryStore`、`TelemetryContext`、`TelemetrySpan`、`defineTelemetrySchema()`、`createTypedSpanStarter()`，并 re-export `metrics` / `noop` / `memory`。[E: packages/telemetry/src/index.ts:3] [E: packages/telemetry/src/index.ts:10] [E: packages/telemetry/src/index.ts:13] [E: packages/telemetry/src/index.ts:95] [E: packages/telemetry/src/index.ts:102] [E: packages/telemetry/src/index.ts:109] [E: packages/telemetry/src/index.ts:179] [E: packages/telemetry/src/index.ts:456]
- `packages/telemetry/src/metrics.ts`：`TelemetryMetrics`、`TelemetryCounter`、`TelemetryUpDownCounter`、`TelemetryHistogram`、`TelemetryMetricDefinition`、`createTypedMetrics()`。[E: packages/telemetry/src/metrics.ts:37] [E: packages/telemetry/src/metrics.ts:45] [E: packages/telemetry/src/metrics.ts:129]
- `packages/telemetry/src/render.ts`：`renderTrace(spans)` 按时间森林渲染，并对控制字符做 `\uXXXX` 转义。[E: packages/telemetry/src/render.ts:5] [E: packages/telemetry/src/render.ts:28]
- `packages/telemetry/src/noop.ts`：`NOOP_TELEMETRY_METRICS`、`NOOP_TELEMETRY_PROPAGATION`、`NOOP_TELEMETRY_CONTEXT`。[E: packages/telemetry/src/noop.ts:13] [E: packages/telemetry/src/noop.ts:20] [E: packages/telemetry/src/noop.ts:37]
- `packages/telemetry/src/memory.ts`：`telemetryNow()` 与实现 `TelemetryContext` + `TelemetryPropagation` + `TelemetryMetrics` + `TelemetryStore` 的 `InMemoryTelemetryContext`。[E: packages/telemetry/src/memory.ts:116] [E: packages/telemetry/src/memory.ts:313]
- `packages/telemetry/src/testing/types.ts`、`conformance.ts`、`index.ts`：包含 `capabilities`、`metrics`、`propagation`、回调生命周期、状态、记录与父子关系的 conformance suite。[E: packages/telemetry/src/testing/types.ts:5] [E: packages/telemetry/src/testing/conformance.ts:44]

## 数据模型

### Context、Span、传播与链接

- `TelemetryContext` 含可选 `readonly metrics?: TelemetryMetrics`、`readonly propagation?: TelemetryPropagation` 与 `startSpan(options, callback): Promise<T>`；`TelemetrySpan` 扩展它并增加 `addLink`、`addEvent`、`setAttributes`、`setStatus`。[E: packages/telemetry/src/index.ts:102] [E: packages/telemetry/src/index.ts:109]
- `TelemetryCarrier` 是不透明 JSON 字符串映射 `Record<string, string>`；`TelemetryPropagation` 提供同步 `inject(context)` 与 `extract(carrier)`。[E: packages/telemetry/src/index.ts:10] [E: packages/telemetry/src/index.ts:13]
- `SpanLink` 为 `{ context: TelemetryContext; attributes?: SpanAttributes }`，既可在 `SpanOptions.links` 传入也可通过 `span.addLink()` 追加。[E: packages/telemetry/src/index.ts:19] [E: packages/telemetry/src/index.ts:24] [E: packages/telemetry/src/index.ts:110]
- `AttributeValue` 仅限 `string | number | boolean` 及其 readonly 数组；`SpanStatus` 为 `{ status: "ok" }` 或 `{ status: "error"; error?: { name; message } }`。[E: packages/telemetry/src/index.ts:3] [E: packages/telemetry/src/index.ts:30]

### Metrics 与 Typed Schema

- `TelemetryMetrics` 提供同步工厂 `counter()`、`upDownCounter()`、`histogram()`（仅 histogram 接受 `boundaries` 与可选 exemplar `context`）。[E: packages/telemetry/src/metrics.ts:15] [E: packages/telemetry/src/metrics.ts:29] [E: packages/telemetry/src/metrics.ts:37]
- `TelemetrySchemaDefinition` 含 `version`、`spans` 与可选 `metrics` map；`TelemetryMetricAttributeDefinition` 将 `cardinality` 限制为 `"low"`。[E: packages/telemetry/src/index.ts:172] [E: packages/telemetry/src/metrics.ts:43]
- `defineTelemetrySchema()` 是 typed identity（无运行时校验）；`createTypedSpanStarter()` 仅在编译期约束 span 名与属性（运行期丢弃 `_schemas`）；而 **`createTypedMetrics()` 会在运行期读取并保留 schema 里的 instrument 元数据**（`description`、`unit`、`boundaries`），但仍不做属性校验。[E: packages/telemetry/src/index.ts:179] [E: packages/telemetry/src/index.ts:456] [E: packages/telemetry/src/metrics.ts:129] [E: packages/telemetry/src/metrics.ts:136]

### Stored Telemetry 与渲染

- `TelemetryStore` 定义 `findTraces(query?)`、`getTrace(traceId)` 与 `findMetrics(query)`。[E: packages/telemetry/src/index.ts:95]
- `StoredSpan` 带微秒级精度毫秒时间戳 `startedMs`、`endedMs`（由 `telemetryNow()` 提供，`performance.now()` 锚定墙钟，偏差超过 `TOLERANCE_MS = 10` ms 时重锚）、相对偏移 `events[].timeMs` 及含 `traceId`/`spanId` 的 `links`。[E: packages/telemetry/src/index.ts:36] [E: packages/telemetry/src/memory.ts:105] [E: packages/telemetry/src/memory.ts:116]
- `TraceQuery` 支持 `name`、`attributes`、`errors: true`、`startMin`/`startMax`、`limit`（默认 20）与不透明分页 `cursor`。[E: packages/telemetry/src/index.ts:59]
- `StoredMetric` 记录 `intervalMs`、`name`、`kind`、`unit?`、`attributes`、`count`、`sum`、`min`、`max`。[E: packages/telemetry/src/index.ts:82]

## 控制流

### `startSpan` 生命周期与 Noop

1. 公开 API 无 `end()`，`startSpan()` 同步调用 callback 一次，返回/resolve 视为 `ok`，同步 throw 或异步 reject 保留同一值并默认标记 `error`。[E: packages/telemetry/src/noop.ts:4] [E: packages/telemetry/src/memory.ts:263] [E: packages/telemetry/src/memory.ts:265]
2. `setStatus()` last-write-wins，显式状态不被自动 error 覆盖；`setAttributes()` 合并，忽略 `undefined`；settle 之后所有写入 inert，已 settle parent 上新建子 span 走 inert fallback（但仍执行 callback 并保留 `metrics` / `propagation` 能力）。[E: packages/telemetry/src/memory.ts:214] [E: packages/telemetry/src/memory.ts:235] [E: packages/telemetry/src/memory.ts:250] [E: packages/telemetry/src/memory.ts:254]
3. `NOOP_TELEMETRY_CONTEXT` 是冻结的单例 span，附带 `NOOP_TELEMETRY_METRICS` 与 `NOOP_TELEMETRY_PROPAGATION`，所有嵌套 span 复用自身。[E: packages/telemetry/src/noop.ts:25] [E: packages/telemetry/src/noop.ts:37] [E: packages/telemetry/test/telemetry.test.ts:146] [E: packages/telemetry/test/telemetry.test.ts:153]

### `InMemoryTelemetryContext`

- 同时实现 `TelemetryContext`、`TelemetryPropagation`、`TelemetryMetrics`、`TelemetryStore`。[E: packages/telemetry/src/memory.ts:313]
- 使用 `WeakMap<TelemetryContext, TelemetryCarrier>` 保持 settled span 的 carrier 身份用于 `inject()` 与 `addLink()`；`extract()` 对缺失或非字符串字段回退到当前实例根上下文，跨 recorder 的 parent 置 `parentId: null` 但保留 `parentContext`。[E: packages/telemetry/src/memory.ts:129] [E: packages/telemetry/src/memory.ts:333] [E: packages/telemetry/src/memory.ts:339]
- `getSpans()` 按 start 顺序返回不含时间戳的 detached `RecordedTelemetrySpan` 快照；`getMetrics()` 返回未聚合的 `RecordedTelemetryMeasurement` 日志；`findTraces()` 只返回已 settle 的 span 并按最新 trace start 降序分页；`findMetrics()` 将每条测量映射为 10 秒区间内的 count-1 `StoredMetric` 行。[E: packages/telemetry/src/memory.ts:395] [E: packages/telemetry/src/memory.ts:440] [E: packages/telemetry/src/memory.ts:458] [E: packages/telemetry/src/memory.ts:473]

### `renderTrace()` 与 Conformance

`renderTrace(spans)`（`@earendil-works/pi-telemetry/render`）按 `id` 去重，把缺父或孤儿 span 当作根，按 `startedMs` 排序输出森林，展示属性、微秒级耗时、状态、事件偏移 `(+Xms)` 与跨 trace link；对 C0/C1/DEL 控制字符做 `\uXXXX` 转义防终端注入。[E: packages/telemetry/src/render.ts:5] [E: packages/telemetry/src/render.ts:28] [E: packages/telemetry/src/render.ts:54]

`createTelemetryAdapterConformance(factory)` 接受带可选 `propagation`、`metrics`、`getMetrics()` 的 `TelemetryAdapterFixture`，校验能力透传（`capabilities`）、有序指标与 exemplar（`metrics`）、生命周期、状态、属性合并、父子关系与传播；本包 `conformance.test.ts` 用 `InMemoryTelemetryContext` 跑完整套件。[E: packages/telemetry/src/testing/conformance.ts:44] [E: packages/telemetry/src/testing/conformance.ts:48] [E: packages/telemetry/src/testing/conformance.ts:75] [E: packages/telemetry/test/conformance.test.ts:5] [E: packages/telemetry/test/conformance.test.ts:26]

## 设计动机与权衡

- **显式传递替代 `AsyncLocalStorage`**：适配 Node、Bun、浏览器与 Workers，零运行时依赖。[E: packages/telemetry/README.md:581]
- **可选能力挂在 context/span 上**：一个适配器统一提供 span、propagation 与 metrics，子 span 与提取的 parent 继承同一能力，避免业务签名到处传多个对象。[E: packages/telemetry/src/index.ts:102] [E: packages/telemetry/README.md:67]
- **存储与渲染拆 subpath**：`TelemetryStore` 只定义读取契约（`InMemoryTelemetryContext` 与 `@earendil-works/chord/telemetry-sqlite` 实现），`./render` 独立出根入口图。[E: packages/telemetry/package.json:14] [E: packages/telemetry/README.md:304] [E: packages/telemetry/README.md:312]

## Gotcha

- `createTypedSpanStarter()` / `defineTelemetrySchema()` 不在运行期校验 span 名或属性；`createTypedMetrics()` 仅在运行期读取 instrument 元数据，也不校验属性。[E: packages/telemetry/src/index.ts:179] [E: packages/telemetry/src/index.ts:456] [E: packages/telemetry/src/metrics.ts:136]
- union 型 span 名必须先收窄，以保持 name 与 attributes 的编译期关联。[E: packages/telemetry/test/telemetry.test.ts:123]
- 在已 settle 的 memory parent 上开子 span 不会入库，但 callback 仍会执行并保留 `metrics`/`propagation`。[E: packages/telemetry/src/memory.ts:195] [E: packages/telemetry/src/memory.ts:214]
- **v1.4+ 契约语义收紧**：`TelemetryContext` 文档明确信任 typed inputs，不再要求适配器吞掉畸形输入异常或运行期防御 unreadable proxy。[E: packages/telemetry/src/index.ts:102] [E: packages/telemetry/README.md:125]
- `InMemoryTelemetryContext` 无界且进程内，不适合直接用作长期生产存储。[E: packages/telemetry/README.md:295]
- 未安装上游 `node_modules`，本页未在本机跑 `packages/telemetry` 的 vitest。[U]

## 跨包边界

- 消费方：`@earendil-works/pi-ai`（`AI_TELEMETRY_SCHEMA`）、`@earendil-works/chord`（含 SQLite `TelemetryStore`）、`@earendil-works/pi-durable`（`DURABLE_TELEMETRY_SCHEMA`）、`@earendil-works/pi-roam`。[E: packages/ai/package.json:87] [E: packages/chord/package.json:164] [E: packages/durable/package.json:191] [E: apps/roam/package.json:177]
- [subsys.coding-agent.telemetry](../coding-agent/telemetry.md)：产品层 `PI_TIMING` 等开关，与本契约包分离。
- [subsys.durable.runtime](../durable/runtime.md)：`pi-durable` 运行时边界。
- [spine.agent-loop](../../spine/agent-loop.md) 与 [spine.provider-stream](../../spine/provider-stream.md)：显式 span 传播主线。

## Sources

- packages/telemetry/package.json
- packages/telemetry/src/index.ts
- packages/telemetry/src/metrics.ts
- packages/telemetry/src/render.ts
- packages/telemetry/src/memory.ts
- packages/telemetry/src/noop.ts
- packages/telemetry/src/testing/conformance.ts
- packages/telemetry/src/testing/index.ts
- packages/telemetry/src/testing/types.ts
- packages/telemetry/README.md
- packages/telemetry/test/conformance.test.ts
- packages/telemetry/test/telemetry.test.ts
- packages/ai/package.json
- packages/chord/package.json
- packages/durable/package.json
- apps/roam/package.json

## 相关

- [subsys.coding-agent.telemetry](../coding-agent/telemetry.md): coding-agent 的产品侧 timing / 诊断开关，与本契约包分离。
- [subsys.durable.runtime](../durable/runtime.md): `pi-durable` session/runtime 边界。
- [spine.agent-loop](../../spine/agent-loop.md): agent loop 端到端走读。
- [spine.provider-stream](../../spine/provider-stream.md): provider stream 走读。
