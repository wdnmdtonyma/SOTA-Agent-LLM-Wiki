---
id: subsys.chord.runtime
title: Chord 跨进程对象运行时（contracts / host / documents / jobs / store / links）
kind: subsystem
tier: T2
pkg: chord
source:
  - packages/chord/package.json
  - packages/chord/README.md
  - packages/chord/src/index.ts
  - packages/chord/src/context/index.ts
  - packages/chord/src/json.ts
  - packages/chord/src/watch.ts
  - packages/chord/src/output.ts
  - packages/chord/src/telemetry.ts
  - packages/chord/src/contracts/README.md
  - packages/chord/src/contracts/declare.ts
  - packages/chord/src/contracts/evolve.ts
  - packages/chord/src/contracts/host-kind.ts
  - packages/chord/src/contracts/schema.ts
  - packages/chord/src/contracts/contract.ts
  - packages/chord/src/data/errors.ts
  - packages/chord/src/data/principal.ts
  - packages/chord/src/documents/README.md
  - packages/chord/src/documents/definition.ts
  - packages/chord/src/documents/transaction.ts
  - packages/chord/src/host/README.md
  - packages/chord/src/host/facet.ts
  - packages/chord/src/host/host.ts
  - packages/chord/src/host/reference.ts
  - packages/chord/src/jobs/README.md
  - packages/chord/src/jobs/definition.ts
  - packages/chord/src/link/README.md
  - packages/chord/src/link/link.ts
  - packages/chord/src/link/ipc.ts
  - packages/chord/src/link/websocket.ts
  - packages/chord/src/link/binary.ts
  - packages/chord/src/link/text.ts
  - packages/chord/src/link/channel.ts
  - packages/chord/src/link/message.ts
  - packages/chord/src/link/part.ts
  - packages/chord/src/registries/README.md
  - packages/chord/src/registries/registry.ts
  - packages/chord/src/registries/entries.ts
  - packages/chord/src/state/README.md
  - packages/chord/src/state/watchable.ts
  - packages/chord/src/state/derive.ts
  - packages/chord/src/state/batch.ts
  - packages/chord/src/store/README.md
  - packages/chord/src/store/store.ts
  - packages/chord/src/store/table.ts
  - packages/chord/src/store/table-evolve.ts
  - packages/chord/src/store/query.ts
  - packages/chord/src/store/backend.ts
  - packages/chord/src/remote/README.md
symbols:
  - local
  - remote
  - method
  - evolve
  - hostKind
  - defineFacet
  - createHost
  - ChordHost
  - defineDocument
  - defineJob
  - defineRegistry
  - keyedEntries
  - orderedEntries
  - defineTable
  - evolveTable
  - openStore
  - sqliteBackend
  - query
  - constant
  - mapShared
  - memoryLinkPair
  - ipcLink
  - webSocketLink
  - binaryCodec
  - textCodec
  - Channel
  - PROTOCOL_VERSION
  - ChordError
  - isChordError
  - invalid
  - forbidden
  - PluginError
  - BACKGROUND_CONTEXT
  - withCancel
  - withTelemetry
  - traceIn
  - Watch
  - NativeWatch
  - OutputBuffer
  - Progress
  - isJsonValue
  - copyJson
  - CHORD_TELEMETRY_SCHEMA
related:
  - spine.layered-architecture
  - subsys.chord.delta
  - subsys.chord.plugins-surfaces
  - subsys.schema.validator
  - subsys.durable.runtime
  - ref.package-index
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `@earendil-works/chord`（`1.11.0`）是面向多进程应用（server、worker、浏览器标签页、终端沙箱）的**对象与热重载运行时**：插件通过同步 `defineFacet()` 声明 `local` / `remote` 对象契约与 registry 贡献，`createHost()` 按地址与 `principal` 托管对象实例、经 `memoryLinkPair` / `ipcLink` / `webSocketLink` 转发引用与状态帧，并在插件重载时保活宿主数据、连接与在途旧工作。**自 v1.2.0 起 `pi-coding-agent` 不再依赖 Chord**；它现在支撑 `pi-durable`、`pi-env` 与 `apps/roam`。[E: packages/chord/package.json:2][E: packages/chord/package.json:3][E: packages/chord/src/host/host.ts:623][E: packages/chord/src/host/facet.ts:114][E: packages/chord/README.md:3]

## 能回答的问题

- Chord v2 的核心抽象（contract、facet、host、reference、document、derive、job、registry、store、link）如何协同？
- `local()` 与 `remote()` 契约、版本演化 `evolve()`、`hostAddress`、`ticks` 与 `admission` 分别控制什么？
- `host.get()` 与 `host.hold()` 如何在本机、路由（`host.route`）与父链路（`host.connect`）之间定位、共享与转发远端引用？
- `self.document()`、`self.table()`、`self.job()`、`self.derive()` 与 `self.open()` 在一次重试或插件重载中各自的生存期是什么？
- Link 协议（`PROTOCOL_VERSION = 5`）如何处理 origin 多路复用、状态窗口、事件窗口、压缩与心跳？
- `@earendil-works/chord` 与已重写的旧版 facet/service API（`defineService`/`createFacetHost`）以及其它 Pi 包是什么边界？

## 职责边界

Chord 依赖 `@earendil-works/pi-schema` 与 `@earendil-works/pi-telemetry`（无其它 workspace 依赖），`esbuild`、`react`、`ws` 为可选 peer dependencies。[E: packages/chord/package.json:163][E: packages/chord/package.json:164][E: packages/chord/package.json:167] 根入口 `@earendil-works/chord` 导出 contracts、data、documents、host、jobs、link、registries、state、store、surfaces 可移植部分与 `CHORD_TELEMETRY_SCHEMA`（外加供 `pi-durable` `StoreStorage` 使用的 `@internal` store 接口）。[E: packages/chord/src/index.ts:5][E: packages/chord/src/index.ts:14][E: packages/chord/src/index.ts:51][E: packages/chord/src/index.ts:52]

子路径 `./context`、`./json`、`./watch`、`./output` 提供与 host 无关的可移植原语；Delta 追踪器在 [subsys.chord.delta](delta.md)（`@earendil-works/chord/delta`）；Node 侧 plugins、HTTP、surfaces、web、react、tui、files、workers、compression、sqlite、telemetry-sqlite、sync 在 [subsys.chord.plugins-surfaces](plugins-surfaces.md)。[E: packages/chord/package.json:14][E: packages/chord/package.json:24][E: packages/chord/package.json:29][E: packages/chord/package.json:34]

## 关键文件

- `packages/chord/src/contracts/{declare,contract,evolve,host-kind,schema}.ts`：`remote()`、`local()`、`method()`、`evolve()`、`hostKind()` 与基于 `pi-schema` 的契约构建器。[E: packages/chord/src/contracts/declare.ts:173][E: packages/chord/src/contracts/declare.ts:331][E: packages/chord/src/contracts/schema.ts:320][E: packages/chord/src/contracts/evolve.ts:336][E: packages/chord/src/contracts/host-kind.ts:37]
- `packages/chord/src/host/{host,facet,reference}.ts`：`createHost()` / `ChordHost`、`defineFacet()`、`Reference<C>`、`load` / `reload` / `accept` / `connect` / `route` / `revoke` / `root` / `activity`。[E: packages/chord/src/host/host.ts:623][E: packages/chord/src/host/host.ts:639][E: packages/chord/src/host/facet.ts:114][E: packages/chord/src/host/reference.ts:68]
- `packages/chord/src/data/{errors,principal}.ts`：`PROTOCOL_VERSION = 5`、`ChordError`（`CHORD_ERROR_REASONS`）、`PluginError`、`Principal`、`canonicalJson()`。[E: packages/chord/src/data/errors.ts:13][E: packages/chord/src/data/errors.ts:16][E: packages/chord/src/data/errors.ts:140][E: packages/chord/src/data/principal.ts:9]
- `packages/chord/src/documents/{definition,slot,keyed-slot,transaction}.ts`：`defineDocument()`、`Tx`、内存/持久化单例与 keyed 文档。[E: packages/chord/src/documents/definition.ts:69][E: packages/chord/src/documents/transaction.ts:31]
- `packages/chord/src/state/{watchable,derive,batch,writable,native-source}.ts`：`Source`、`Constant`、`Derive`、`mapShared()`、`Batch`、`NativeSource`、`WritableSource`。[E: packages/chord/src/state/watchable.ts:73][E: packages/chord/src/state/watchable.ts:297][E: packages/chord/src/state/derive.ts:55][E: packages/chord/src/state/derive.ts:282][E: packages/chord/src/state/batch.ts:23]
- `packages/chord/src/jobs/{definition,job,running,run-states,persisted}.ts`：`defineJob()` 与 Durable 三明治作业（intent → run → finish）。[E: packages/chord/src/jobs/definition.ts:68]
- `packages/chord/src/registries/{registry,entries}.ts`：`defineRegistry()`、`keyedEntries()`、`orderedEntries()`。[E: packages/chord/src/registries/registry.ts:84][E: packages/chord/src/registries/entries.ts:13][E: packages/chord/src/registries/entries.ts:38]
- `packages/chord/src/store/{store,table,table-evolve,query,backend}.ts`：`openStore()`、`sqliteBackend()`、`defineTable()`、`evolveTable()`、`query()`、live queries、named queries、cached tables、outbox 与导入导出。[E: packages/chord/src/store/store.ts:70][E: packages/chord/src/store/backend.ts:22][E: packages/chord/src/store/table.ts:54][E: packages/chord/src/store/table-evolve.ts:111][E: packages/chord/src/store/query.ts:45]
- `packages/chord/src/link/{link,ipc,websocket,binary,text,channel,message,part}.ts`：链路传输、`binaryCodec` / `textCodec`、`Channel`、`checkMessage`、`COMPRESS_ABOVE = 16 KiB`。[E: packages/chord/src/link/link.ts:19][E: packages/chord/src/link/ipc.ts:26][E: packages/chord/src/link/websocket.ts:30][E: packages/chord/src/link/binary.ts:87][E: packages/chord/src/link/text.ts:30][E: packages/chord/src/link/channel.ts:67][E: packages/chord/src/link/message.ts:292][E: packages/chord/src/link/part.ts:72]
- `packages/chord/src/remote/`：`HostLink`、`ProviderSide`、`ConsumerSide`、`RelayedHold`、`RemoteObject`、`Replica`、`CallWindow`、`Path`。[E: packages/chord/src/remote/replica.ts:41][E: packages/chord/src/remote/README.md:1]
- `packages/chord/src/{context/index,json,watch,output,telemetry}.ts`：显式 `Context`（含 `telemetry: TelemetrySpan` 与 `abortSignal`）、`isJsonValue` / `copyJson`、`Watch` / `NativeWatch`、`OutputBuffer` / `Progress`、`CHORD_TELEMETRY_SCHEMA`。[E: packages/chord/src/context/index.ts:11][E: packages/chord/src/context/index.ts:78][E: packages/chord/src/json.ts:31][E: packages/chord/src/json.ts:89][E: packages/chord/src/watch.ts:298][E: packages/chord/src/watch.ts:417][E: packages/chord/src/output.ts:130][E: packages/chord/src/output.ts:328][E: packages/chord/src/telemetry.ts:124]

## 数据模型

### Contracts、HostKind 与 Ticks

- **`local(name, { version, params, members })`**：进程内对象契约；`members` 是扁平表，可包含 JSON state schema、`method(args?, result?)`、`keyed(schema)`、`event(schema)`、`queries(Item, argsMap)`、`ordered(Row, { key, order?, direction? })` 与 `cached(cachedFacts(...))`；从不跨链路。[E: packages/chord/src/contracts/declare.ts:331][E: packages/chord/src/contracts/schema.ts:240][E: packages/chord/src/contracts/schema.ts:253][E: packages/chord/src/contracts/schema.ts:274][E: packages/chord/src/contracts/schema.ts:320][E: packages/chord/src/contracts/README.md:33]
- **`remote(name, { version, params, hostAddress, state, methods, events?, ticks?, admission? })`**：跨进程对象契约，每个实例按 `(type, version, fingerprint, params, hostAddress, principalKey)` 定位；`hostAddress(params)` 返回 `hostKind()` 构造的 `Address`；`ticks` 声明可授权能力及其 `gives` 闭包（被 tick 授予的成员仅在授权时对调用方可见）；`admission` 声明随授权传给工厂的 JSON 元数据。[E: packages/chord/src/contracts/declare.ts:173][E: packages/chord/src/contracts/host-kind.ts:37][E: packages/chord/src/contracts/contract.ts:245][E: packages/chord/src/contracts/README.md:20]
- **`evolve(prev, (e) => ...)`**：通过结构化编辑生成新版本与指纹，提供方用 `AcceptsTable` 直接把旧版本映射到当前版本；`params` 与“成员是否受 tick 管制”不可通过演化改变。[E: packages/chord/src/contracts/evolve.ts:336][E: packages/chord/src/contracts/README.md:70]
- 保留成员/tick 名：`then`、`release`、`granted`、`state`、`retry`；`$bytes` 仅在含 `bytes()` 叶的方法载荷中作为字节段引用保留。[E: packages/chord/src/contracts/README.md:107][E: packages/chord/src/contracts/README.md:109]

### Facet、Object 与 Reference

`defineFacet<P>((host, self) => ...)` 严格同步，只做声明：`host.serve(Type, factory, { linger?, admit? })`、`host.serve(Registry, { compose, accepts? })`、`host.references(Type)` 与 `self.contribute(Registry, value)`；facet 自身不再持有 document、native、routine 或 job——这些全部归属对象。[E: packages/chord/src/host/facet.ts:18][E: packages/chord/src/host/facet.ts:75][E: packages/chord/src/host/facet.ts:114]

对象工厂的 `self` 提供：
- **状态与事务**：`self.document(Def)`（单例或 keyed，`persist: true` 仅限无参 `local` 对象且 host 配置了 `store`）、`self.tx(async (tx) => ...)`、`self.writable(initial)`、`self.derive(sources, compute)`。[E: packages/chord/src/documents/definition.ts:69][E: packages/chord/src/documents/transaction.ts:31][E: packages/chord/src/state/derive.ts:55]
- **表与读取**：`self.table(Def)`、`self.query(table, q, limit)`（live query）、`self.queries(table, ...)`（named queries）、`self.liveQuery(...)` / `self.count(...)` / `self.list(...)`、`self.cache(table, ...)`（内存缓存表 + `tx.check()`）。[E: packages/chord/src/store/table.ts:54][E: packages/chord/src/store/query.ts:45][E: packages/chord/src/store/README.md:45][E: packages/chord/src/store/README.md:67]
- **副作用与作业**：`self.open(openFn, closeFn)`（native 资源，失败自动退避重试，`broken(err)` 放弃重试）、`self.on(source, fn)`（routine）、`self.onLive(fn)`、`self.job(JobDef, { run, finish? })`（支持内存及 `persist: { resume: "rerun" | "abandon" }` 持久化作业）、`self.retryOn(...registryValues)`。[E: packages/chord/src/jobs/definition.ts:68][E: packages/chord/src/jobs/README.md:113][E: packages/chord/src/host/README.md:255]

`host.hold(Type, params, ctx)` 立即返回 `Reference<C>`，其 `state`（`RefState`）在 `loading` / `live` / `failed`（含 `transient`、`broken`、`waiting`、`denied`）/ `ended` 间迁移；`host.get()` 是等待至 `live` 的便利包装（遇 `broken` 立即拒接，其余等待到 `readyTimeout`）。[E: packages/chord/src/host/reference.ts:68][E: packages/chord/src/host/README.md:312][E: packages/chord/src/host/README.md:342]

### Context、Watch、Output 与错误模型

- **`Context`**（`@earendil-works/chord/context`）：显式传递 `abortSignal`、`telemetry: TelemetrySpan` 与类型化 `ContextKey<T>`，默认无操作上下文为 `BACKGROUND_CONTEXT` / `TODO_CONTEXT`；`withTelemetry` / `traceIn` 派生子 span，`withCancel` / `withAbortSignal` / `withoutAbortSignal` 控制取消。[E: packages/chord/src/context/index.ts:4][E: packages/chord/src/context/index.ts:11][E: packages/chord/src/context/index.ts:78][E: packages/chord/src/context/index.ts:91][E: packages/chord/src/context/index.ts:99][E: packages/chord/src/context/index.ts:111][E: packages/chord/src/context/index.ts:123]
- **`WatchHandle<T>` / `NativeWatchHandle<T>`**（`@earendil-works/chord/watch`）：`Watch` 用 `PendingOps` 折叠慢消费积压（超过 10,000 op 退化为 `[["r", value]]`），可恢复失败发 `{ kind: "failed", error }` 而保持开启，文档退役带 `retired: true`；`NativeWatch` 按身份比较且超过 100 项时折叠为最新值。[E: packages/chord/src/watch.ts:33][E: packages/chord/src/watch.ts:38][E: packages/chord/src/watch.ts:298][E: packages/chord/src/watch.ts:417][E: packages/chord/README.md:191]
- **`OutputBuffer` / `Progress`**（`@earendil-works/chord/output`）：有界 head/tail 输出窗口与自适应提交节流器（默认 `PROGRESS_BYTES_PER_SECOND = 100 KiB/s`）。[E: packages/chord/src/output.ts:130][E: packages/chord/src/output.ts:306][E: packages/chord/src/output.ts:328]
- **`ChordError`**：结构化可序列化错误，按 `code`（`CHORD_ERROR_REASONS`）收窄 `reason`；`PluginError` 承载插件业务错误；非二者异常跨链路折叠为 `code: "internal"` 且绝不发送 stack/cause。[E: packages/chord/src/data/errors.ts:16][E: packages/chord/src/data/errors.ts:33][E: packages/chord/src/data/errors.ts:140][E: packages/chord/src/link/README.md:167]

## 控制流

### 启动、发布、路由与引用定位

1. **创建与路由**：`createHost<P, R>(options)` 配置 `address`、`principal`、`principalKey`、`store`、`revokedBy`、`compression`、`heartbeat`（默认 15 s ping / 30 s close）、`callWindow`（默认 10,000，trusted 链路不宣告）与 `eventWindow`（默认 32）；在 `load` 之前用 `host.route(Kind, { authorize, resolve }, ctx)` 注册子宿主路由（返回 `{ link, principal, trusted?, codec? }`）。[E: packages/chord/src/host/host.ts:623][E: packages/chord/src/host/README.md:119][E: packages/chord/src/host/README.md:323]
2. **加载**：`host.load([{ name, facet }], ctx)` 仅调用一次：同步执行各插件 setup 并一次性发布（服务、registry、贡献，每个被服务的 registry 立刻 compose 一次），随后激活全部无参 `local` 宿主级对象并等待它们各自的首次结果；单个插件 setup 失败不会拉垮 host，只计入 `LoadReport.failed`。[E: packages/chord/src/host/README.md:270][E: packages/chord/src/host/README.md:281]
3. **寻址规则**：`local` 类型或 `hostAddress` 指向本机的 `remote` 类型留在本地匹配（不匹配则进 unbound 索引等待后续发布）；匹配 `host.route` 的地址经授权后走该路由链路；其余 `remote` 类型走 `host.connect` 的父链路（无父链路或来自父链路自身的请求不回环，报 `unavailable`）。[E: packages/chord/src/host/README.md:328][E: packages/chord/src/host/README.md:329][E: packages/chord/src/host/README.md:330]
4. **共享引用与中继**：同一 host 上相同共享键（type、version、fingerprint、params、address、principal JSON 与 incarnation）的多个引用共享一条线级 `hold`（`RemoteObject`）；经过 relay 的 hold 不被水合（never hydrated），也不解析 `params` / `args` / `result` / `state` part，仅替换 `origin` 号并原样转发（含压缩状态）。[E: packages/chord/src/remote/README.md:57][E: packages/chord/src/remote/README.md:217][E: packages/chord/src/host/README.md:340]
5. **撤销与生命周期**：`host.revoke(r, ctx)` 按 `revokedBy(principal)` 立即终止目标对象及尚未绑定的请求（返回 `forbidden` reason `revoked`），向下游路由链路广播 `revoke` 并关闭匹配子链路；无参对象随 host 存活，带参对象在最后引用释放（及可选 `linger` 窗口）后销毁。[E: packages/chord/src/host/README.md:146][E: packages/chord/src/host/README.md:155][E: packages/chord/src/host/README.md:347]

### 插件热重载（`host.reload`）

1. 按插件暂存（staging）：未改动或构建/求值失败的插件沿用已加载 facet；若某插件新代码在 setup/录制 `self` 阶段失败，回退其旧版本并按“闭包规则”递归回退依赖该失败插件新契约的变更插件，直至不动点。[E: packages/chord/src/host/README.md:283][E: packages/chord/src/host/README.md:288]
2. 提交新集合：受影响的活跃对象全部重启，**旧工作**（提交时已在途的方法调用及经其 `ctx` 派生的调用）继续跑在旧 attempt 上直到排空（受 `reloadDrainTimeout` 限制，默认 5 s），新调用在闸门处等待新代码；旧 attempt 的 `documents` 与 `listMemory` 保留给新 attempt。[E: packages/chord/src/host/README.md:137][E: packages/chord/src/host/README.md:301][E: packages/chord/src/host/README.md:305]
3. 提交后每项 fate 与唤醒均被逐项隔离，异常上报 `onError`（`object_failed` / `reload_step_failed`）而不再拒接整个 `reload`。[E: packages/chord/src/host/README.md:198][E: packages/chord/src/host/README.md:200][E: packages/chord/src/host/README.md:294]

### 链路协议与流控（`PROTOCOL_VERSION = 5`）

1. 建连交换 `hello { protocol: 5, incarnation, calls? }`（版本不符立即关闭链路）。[E: packages/chord/src/data/errors.ts:13][E: packages/chord/src/link/channel.ts:108][E: packages/chord/src/link/channel.ts:287]
2. 编码可选 `binaryCodec`（默认，紧凑 varint + 原始 `Uint8Array` 视图，无外层长度）或 `textCodec`（调试用 JSON 元组）；除 trusted 链路外，每次解码都经 `checkMessage`（编译后的 `pi-schema`）验证信封，但**不**解析内部 `Part`。[E: packages/chord/src/link/binary.ts:87][E: packages/chord/src/link/text.ts:30][E: packages/chord/src/link/message.ts:292]
3. 超过 `COMPRESS_ABOVE = 16 KiB` 的 JSON part 由发起端按同步 `Compression`（Node 下 `nodeCompression`）尝试 raw deflate；中继原样转发，无同步解压器的浏览器端用 `DecompressionStream` 异步解压并按顺序缓冲后续消息。[E: packages/chord/src/link/part.ts:72][E: packages/chord/src/remote/README.md:24]
4. **窗口**：每个 origin 最多允许 `K = 2` 个未确认的 `bound`/`state` 消息（超出时新变更压入 `PendingOps` 队列折叠，首绑与调用答复可绕过窗口）；`event` 独立走 `eventWindow`（满则丢弃计数 `chord.events.dropped`）；`call` 走对端 `hello.calls` 宣告的 `CallWindow`。[E: packages/chord/src/remote/README.md:70][E: packages/chord/src/remote/README.md:79][E: packages/chord/src/remote/README.md:92][E: packages/chord/src/remote/README.md:198]

## 设计动机与权衡

- **统一本地与远端对象模型**：调用方永远只拿 `Reference<C>`（从不直接持实例），使本地、IPC worker、浏览器 tab 与终端沙箱共享同一套加载/重试/授权/热重载语义，代价是所有跨边界状态必须遵守严格 JSON 与异步方法边界。[E: packages/chord/README.md:7][E: packages/chord/src/host/reference.ts:68]
- **中继零解析**：relay 只看信封与 `origin`，不解 `params` / `args` / `state` JSON，既避免 CPU 浪费也隔离未受信任载荷（由终点的 `limits` 与 `checkArgs` 把关）。[E: packages/chord/src/host/README.md:340][E: packages/chord/src/remote/README.md:57][E: packages/chord/src/remote/README.md:65]
- **文档与表分离 + 组提交（Group Commit）**：`openStore` 串行化提交步骤并把队列内并发提交合并为单次后端事务（`store.commitSeries`），内存文档写与表写/job 启动原子同提交。[E: packages/chord/src/store/README.md:5][E: packages/chord/src/documents/README.md:58]
- **Registry 级联淘汰**：当贡献方退出或 provider 替换时，registry 在同一 batch 中立刻淘汰依赖该输入的衍生值与旧版映射，杜绝重载后继续持有已退役代码闭包。[E: packages/chord/src/registries/README.md:46][E: packages/chord/src/registries/README.md:47]
- **显式 `Context` 取代 ambient ALS**：`Context` 携带 `abortSignal` 与 `telemetry: TelemetrySpan`，在浏览器、Worker 与 Node 间行为一致且避免异步上下文串扰。[E: packages/chord/src/context/index.ts:11]

## Gotcha

- **旧版 Chord API 已彻底删除**：先前的服务/facet API 与独立的远程客户端包均已移除，全部被上述 `contracts`/`host`/`documents`/`store`/`link`/`node/plugins` 架构替代。[E: packages/chord/src/index.ts:5]
- **必须先 `connect` 再 `load`（worker），先 `route` 再 `load`（server）**：否则依赖远端对象的宿主级无参对象会停在等待状态；调用 `host.get`/`hold`/`registry` 早于 `host.load` 会立刻抛 `not_ready`。[E: packages/chord/src/host/README.md:85][E: packages/chord/src/host/README.md:250][E: packages/chord/src/host/README.md:317]
- **事务回调 `self.tx` 内禁止嵌套 `self.tx` 或跨对象调用**：未做死锁检测，会直接挂起；同时必须 `await` 每个返回 Promise 的 `tx.*` 调用，且不要把 draft 逃逸出回调。[E: packages/chord/src/documents/README.md:61][E: packages/chord/src/documents/README.md:63]
- **不可变归属合同**：`Watchable`、`Constant` 与文档读取返回值在进程内与提供方共享容器（不 freeze），调用方修改会静默损坏权威状态。[E: packages/chord/README.md:149]
- **跨 host 同时启动的激活环**：激活链 `chain`（最多 32 个实例 ID）只在创建时快照，双方同时起步的分布式环不会被即时检测，而是在 `readyTimeout` 后报 `parked_long`。[E: packages/chord/src/host/README.md:186][E: packages/chord/src/host/README.md:195]
- **匿名 HTTP 请求的作用域**：`host.root(..., { principal: undefined })` 在访问 `remote` 对象时被拒绝 `forbidden`，但调用的 `local` 对象内部发起的请求仍以 host 自身 `principal` 身份运行。[E: packages/chord/src/node/http/README.md:107]
- **闭对象参数限制**：`remote`/`local` 方法的 `args` 中每个对象都必须是闭对象（`additionalProperties: false`），`map()` 除外；`params` 仅限必填 `str`/`int`/`bool`/字符串 `oneOf`。[E: packages/chord/src/contracts/README.md:112][E: packages/chord/src/contracts/README.md:114][E: packages/chord/src/contracts/README.md:115]

## 跨包边界

- **依赖**：仅 `@earendil-works/pi-schema`（见 [subsys.schema.validator](../schema/validator.md)）与 `@earendil-works/pi-telemetry`。[E: packages/chord/package.json:163][E: packages/chord/package.json:164]
- **包内协作**：状态修订追踪、diff、`PendingOps` 与路径安全见 [subsys.chord.delta](delta.md)；Node plugins/HTTP/surfaces/web/react/tui/files/workers/sqlite/telemetry-sqlite/sync 见 [subsys.chord.plugins-surfaces](plugins-surfaces.md)。
- **被依赖**：
  - `@earendil-works/pi-durable`：依赖 Chord 的 `delta`、`context`、`watch`、`output`、`sqlite`、`telemetry-sqlite` 与内部 `store` adapter 接口（详见 [subsys.durable.runtime](../durable/runtime.md)）。
  - `@earendil-works/pi-env`：依赖 `@earendil-works/chord/context`（详见 [subsys.env.remote-execution](../env/remote-execution.md)）。
  - `apps/roam`：完整消费 Chord 的 multi-host、plugins、HTTP、web/tui surfaces、workers 与 store。
  - `@earendil-works/pi-coding-agent`：已于 v1.2.0 移除对 Chord 的依赖。[E: packages/coding-agent/package.json:44]

## Sources

- packages/chord/package.json
- packages/chord/README.md
- packages/chord/src/index.ts
- packages/chord/src/context/index.ts
- packages/chord/src/json.ts
- packages/chord/src/watch.ts
- packages/chord/src/output.ts
- packages/chord/src/telemetry.ts
- packages/chord/src/contracts/README.md
- packages/chord/src/contracts/declare.ts
- packages/chord/src/contracts/evolve.ts
- packages/chord/src/contracts/host-kind.ts
- packages/chord/src/contracts/schema.ts
- packages/chord/src/contracts/contract.ts
- packages/chord/src/data/errors.ts
- packages/chord/src/data/principal.ts
- packages/chord/src/documents/README.md
- packages/chord/src/documents/definition.ts
- packages/chord/src/documents/transaction.ts
- packages/chord/src/host/README.md
- packages/chord/src/host/facet.ts
- packages/chord/src/host/host.ts
- packages/chord/src/host/reference.ts
- packages/chord/src/jobs/README.md
- packages/chord/src/jobs/definition.ts
- packages/chord/src/link/README.md
- packages/chord/src/link/link.ts
- packages/chord/src/link/ipc.ts
- packages/chord/src/link/websocket.ts
- packages/chord/src/link/binary.ts
- packages/chord/src/link/text.ts
- packages/chord/src/link/channel.ts
- packages/chord/src/link/message.ts
- packages/chord/src/link/part.ts
- packages/chord/src/registries/README.md
- packages/chord/src/registries/registry.ts
- packages/chord/src/registries/entries.ts
- packages/chord/src/state/README.md
- packages/chord/src/state/watchable.ts
- packages/chord/src/state/derive.ts
- packages/chord/src/state/batch.ts
- packages/chord/src/store/README.md
- packages/chord/src/store/store.ts
- packages/chord/src/store/table.ts
- packages/chord/src/store/table-evolve.ts
- packages/chord/src/store/query.ts
- packages/chord/src/store/backend.ts
- packages/chord/src/remote/README.md
- packages/chord/src/remote/replica.ts
- packages/coding-agent/package.json

## 相关

- [spine.layered-architecture](../../spine/layered-architecture.md): Pi monorepo 分层与构建顺序，`coding-agent` 不再依赖 Chord。
- [subsys.chord.delta](delta.md): `@earendil-works/chord/delta` 事务修订追踪、diff、`PendingOps` 与路径安全。
- [subsys.chord.plugins-surfaces](plugins-surfaces.md): Chord 的 Node 插件加载/构建/热重载、HTTP、surfaces、web/react/tui 与 sqlite/sync 扩展。
- [subsys.schema.validator](../schema/validator.md): Chord 契约与链路信封校验所依赖的无 eval JSON Schema 引擎。
- [subsys.durable.runtime](../durable/runtime.md): 复用 Chord delta/watch/store adapter 的 durable 会话运行时。
- [ref.package-index](../../reference/package-index.md): monorepo 包清单与锁步版本。
