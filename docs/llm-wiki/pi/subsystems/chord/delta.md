---
id: subsys.chord.delta
title: Chord delta 事务修订追踪、结构化 diff 与 op 编解码
kind: subsystem
tier: T2
pkg: chord
source:
  - packages/chord/package.json
  - packages/chord/src/delta/README.md
  - packages/chord/src/delta/index.ts
  - packages/chord/src/delta/tracker.ts
  - packages/chord/src/delta/diff.ts
  - packages/chord/src/delta/draft.ts
  - packages/chord/src/delta/pending.ts
  - packages/chord/src/delta/apply-immutable-trusted.ts
  - packages/chord/src/delta/revision-validator.ts
  - packages/chord/src/documents/slot.ts
  - packages/chord/src/documents/keyed-slot.ts
  - packages/chord/src/documents/transaction.ts
  - packages/chord/src/remote/replica.ts
  - packages/chord/src/remote/hold.ts
  - packages/chord/src/watch.ts
  - packages/chord/src/json.ts
symbols:
  - track
  - Tracker
  - Change
  - Prepared
  - Draft
  - appendText
  - StringKeys
  - diffRevisions
  - PendingOps
  - PendingTake
  - MAX_PENDING_OPS
  - apply
  - applyImmutable
  - applyImmutableBatches
  - applyImmutableTrusted
  - encoder
  - decoder
  - Encoder
  - Decoder
  - Op
  - WireOp
  - Path
  - NonEmptyPath
  - PathRef
  - Seg
  - isBase
  - isReplace
  - opAt
  - overlap
  - ownedSlice
  - assertValidOp
  - assertValidWireOp
  - assertSafePath
  - RESERVED_SEGMENTS
  - UnsafePathError
  - PathError
  - JsonRevisionValidator
  - isJsonValue
related:
  - subsys.chord.runtime
  - subsys.durable.runtime
  - subsys.durable.storage
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> `@earendil-works/chord/delta` 是独立于 host 的严格 JSON 不可变修订追踪与操作批次引擎：`track(initial)` 接管无别名 JSON 根，`beginChange()` / `prepare()` / `adopt()` 以 overlay draft 产出精确 `Op[]` 并交换根指针；`appendText()` 避免流式追加字符串时的 O(length) 退化；`diffRevisions()` 比较任意两帧修订；`PendingOps` 为慢消费端折叠积压；`encoder()` / `decoder()` 做每流独立的路径驻留编解码，支撑 Chord 的文档事务、远端 `Replica` 复制与 `pi-durable` 存储。[E: packages/chord/src/delta/tracker.ts:359][E: packages/chord/src/delta/tracker.ts:370][E: packages/chord/src/delta/diff.ts:548][E: packages/chord/src/delta/pending.ts:51][E: packages/chord/src/delta/index.ts:590][E: packages/chord/src/delta/index.ts:690]

## 能回答的问题

- `track()` / `beginChange()` / `prepare()` / `adopt()` / `prepareReplace()` 的生命周期与竞态失效（stale）规则是什么？
- 为什么流式追加长字符串必须用 `appendText()` 而不是 `draft.text += chunk`？
- `Op` 与 `WireOp` 的 7 种动词、路径驻留与短形式如何编码，为何必须一条有序流配一对 `encoder()` / `decoder()`？
- `PendingOps` 如何折叠慢消费端积压，何时会降级为整根替换？
- `applyImmutable()`、`applyImmutableBatches()`、`applyImmutableTrusted()` 与可变 `apply()` 的安全假设与拷贝策略有何差异？
- `delta` 如何接入 Chord v2 的 `documents/`、`remote/Replica`、`Watch`、`store/` 以及 `pi-durable`？

## 职责边界

`@earendil-works/chord/delta` 只依赖 `src/json.ts` 的 `JsonValue` 类型，不导入 Chord host、store 或任何 Node 模块，可同时运行在 Node、浏览器、Cloudflare Durable Objects 与终端沙箱中。[E: packages/chord/package.json:19][E: packages/chord/src/delta/index.ts:1]

注意 Chord v2 已经移除了旧版根入口的 `replicatedState()` / `services/state*.ts`；如今 `delta` 在 Chord 内部直接驱动 `documents/`（事务修订与持久化 checkpoint）、`state/derive.ts`（`diffRevisions`）、`watch.ts` 与 `remote/hold.ts`（`PendingOps`、`encoder`）、`remote/replica.ts`（`decoder`、`applyImmutable`）以及 `store/engine.ts`（`apply`）。[E: packages/chord/src/documents/slot.ts:198][E: packages/chord/src/remote/replica.ts:119][E: packages/chord/src/remote/hold.ts:1137][E: packages/chord/src/remote/replica.ts:123]

`src/delta/revision-validator.ts` 中的 `JsonRevisionValidator` 仍留在磁盘上，但未从 `src/delta/index.ts` 导出，也未被 Chord、Durable 或 Roam 的 `src/` 引用（仅 `test/delta-traversal.bench.ts` 使用）。[E: packages/chord/src/delta/revision-validator.ts:8][E: packages/chord/src/delta/index.ts:144]

## 关键文件

- `packages/chord/src/delta/index.ts`：`Op` / `WireOp`、`isBase` / `isReplace` / `opAt` / `overlap` / `ownedSlice`、`RESERVED_SEGMENTS`、`UnsafePathError`、`PathError`、`assertValidOp` / `assertValidWireOp` / `assertSafePath`、`apply` / `applyImmutable` / `applyImmutableBatches`、`encoder` / `decoder`，以及重导出 `diffRevisions`、`track`、`appendText`、`PendingOps`。[E: packages/chord/src/delta/index.ts:32][E: packages/chord/src/delta/index.ts:76][E: packages/chord/src/delta/index.ts:107][E: packages/chord/src/delta/index.ts:138][E: packages/chord/src/delta/index.ts:165][E: packages/chord/src/delta/index.ts:186][E: packages/chord/src/delta/index.ts:245][E: packages/chord/src/delta/index.ts:360][E: packages/chord/src/delta/index.ts:443][E: packages/chord/src/delta/index.ts:453][E: packages/chord/src/delta/index.ts:590][E: packages/chord/src/delta/index.ts:690]
- `packages/chord/src/delta/tracker.ts`：`track()`、`Tracker`、`Change`、`Prepared`、`appendText()`、`StringKeys`、`MAX_DELTA_OPERATIONS = 4_096` 与 `materializeOperations()`。[E: packages/chord/src/delta/tracker.ts:18][E: packages/chord/src/delta/tracker.ts:130][E: packages/chord/src/delta/tracker.ts:139][E: packages/chord/src/delta/tracker.ts:147][E: packages/chord/src/delta/tracker.ts:153][E: packages/chord/src/delta/tracker.ts:359][E: packages/chord/src/delta/tracker.ts:370][E: packages/chord/src/delta/tracker.ts:408]
- `packages/chord/src/delta/diff.ts`：`diffRevisions(before, after)`（含 `MAX_DELTA_OPERATIONS = 4_096`、LCS 数组匹配、前缀/重叠字符串 diff 与代价回退阈值 `65_536`）。[E: packages/chord/src/delta/diff.ts:5][E: packages/chord/src/delta/diff.ts:548][E: packages/chord/src/delta/diff.ts:555]
- `packages/chord/src/delta/pending.ts`：`PendingOps`、`PendingTake` 与 `MAX_PENDING_OPS = 10_000`。[E: packages/chord/src/delta/pending.ts:9][E: packages/chord/src/delta/pending.ts:12][E: packages/chord/src/delta/pending.ts:51]
- `packages/chord/src/delta/apply-immutable-trusted.ts`：跳过不可信校验、每条路径仅浅拷贝一次并用 `copyWithin` splice 的 `applyImmutableTrusted()`。[E: packages/chord/src/delta/apply-immutable-trusted.ts:15]
- `packages/chord/src/delta/draft.ts`：`Draft<T, Depth>` 递归可变视图类型（展开深度上限 8）。[E: packages/chord/src/delta/draft.ts:2]
- `packages/chord/src/delta/revision-validator.ts`：历史遗留/基准用的 `JsonRevisionValidator`（未对外导出）。[E: packages/chord/src/delta/revision-validator.ts:8]
- `packages/chord/src/delta/README.md`：所有权合同、放置规则、操作表与 `appendText` 性能说明。[E: packages/chord/src/delta/README.md:1]

## 数据模型

### `Tracker`、`Change`、`Prepared`

`track(initial)` 在 O(1) 内接管无别名、无环的严格 JSON 根（不遍历、不 freeze），初始 `revision = 0`；`beginChange()` 打开指向当前根的 overlay `Draft<T>`；`prepare()` 在不改变权威指针的情况下物化候选值与 `Op[]`；`prepareReplace(value)` 整根比较（深相等则返回空 `ops` 并复用旧根，否则 `[["r", value]]`）；`adopt(prepared)` 校验归属、状态（`"prepared"`）、`baseRevision` 与 `prepared.base === this.#value` 后执行不可失败的指针交换，同时推进 `revision` 并使其他竞争 draft/prepared 变为 stale。[E: packages/chord/src/delta/tracker.ts:139][E: packages/chord/src/delta/tracker.ts:264][E: packages/chord/src/delta/tracker.ts:271][E: packages/chord/src/delta/tracker.ts:284][E: packages/chord/src/delta/tracker.ts:303][E: packages/chord/src/delta/tracker.ts:359]

### Decoded `Op` 词汇（7 种动词）

| Tuple | 含义 | 允许靶向根？ |
| --- | --- | --- |
| `["r", value]` | 整值替换 | 是（唯一能换根） |
| `["s", path, value]` | 设置对象属性或数组元素 | 否（`NonEmptyPath`） |
| `["d", path]` | 删除对象属性或数组元素 | 否（`NonEmptyPath`） |
| `["a", path, text]` | 字符串尾部追加 | 否（`NonEmptyPath`） |
| `["t", path, count]` | 丢掉字符串前端 `count` 个 UTF-16 code unit | 否（`NonEmptyPath`） |
| `["p", path, index, remove, items]` | 数组 splice | 是（`Path` 可空） |
| `["m", path, permutation]` | 原地重排数组：`new[i] = old[permutation[i]]` | 是（`Path` 可空） |

[E: packages/chord/src/delta/index.ts:32][E: packages/chord/src/delta/index.ts:76] `isBase(ops)` 当且仅当 `ops.length > 0 && ops[0][0] === "r"`；`opAt(path, op)` 把子值上的 op 重写到父容器指定路径下（`"r"` 变成 `"s"`），供 `jobs/running.ts` 与 `host/list-ops.ts` 复用。[E: packages/chord/src/delta/index.ts:76][E: packages/chord/src/delta/index.ts:79]

### Wire `WireOp` 编码压缩

`WireOp` 在 `Op` 之上增加两种跨边界压缩，语义不变：[E: packages/chord/src/delta/index.ts:52]
- **二次使用路径驻留**：`["#", id, path]` 在路径**第二次**出现时分配数字 ID，后续以整数 `PathRef` 引用（首次出现直接内联，避免单次路径负收益）。[E: packages/chord/src/delta/index.ts:590][E: packages/chord/src/delta/index.ts:650]
- **批内短形式**：若与**本 batch** 上一条 op 路径相同，省略路径字段（靠元组长度歧义消除）；短形式不跨 batch，避免跳批或乱序污染，仅 ID 字典跨 batch，遇到 `["r", value]` 时清空字典形成恢复点。[E: packages/chord/src/delta/index.ts:602][E: packages/chord/src/delta/index.ts:611][E: packages/chord/src/delta/index.ts:621]

## 控制流

### Overlay 追踪与 `appendText()` 快路径

1. **写入校验**：对 draft 的属性赋值及 `push`/`unshift`/`splice`/`fill`/`copyWithin` 会先克隆并验证严格 JSON；非严格值（循环、accessor、symbol 键、类实例、稀疏数组、`bigint`、`NaN`/`Infinity`、嵌套 `undefined`）在修改 draft 前抛 `TypeError`。[E: packages/chord/src/delta/README.md:134]
2. **字符串追加退化与修复**：普通 `draft.text += chunk` 让代理只看到完整新字符串，`prepare()` 必须比对前缀并让 V8 先把 rope 拉平，单次成本 O(length)，流式追加呈二次方退化；`appendText(draft, key, text)` 直接记录 `["a", path, ownedSlice(text, 0)]`，成本仅 O(text.length)，同一 change 内多次追加自动合并为一条 op；若同 change 内又对同一键普通赋值或删除，则退回前缀比较。[E: packages/chord/src/delta/tracker.ts:370][E: packages/chord/src/delta/index.ts:138][E: packages/chord/src/delta/README.md:221]
3. **`ownedSlice()` 防内存滞留**：V8 对长度 ≥13 的 `slice` 会以 sliced string 视图钉住整根母串；`ownedSlice()` 通过 `` `${text.slice(start, end)} `.slice(0, -1) `` 强制复制出独立小串，避免 delta op 或 watch backlog 长期滞留巨型旧串。[E: packages/chord/src/delta/index.ts:138]
4. **物化与超限回退**：`prepare()` 若 dirty 为空则 `ops = []` 且复用 base；简单对象变更走 `cloneNode`；包含 `p`/`m` 动词的 batch 退回 `applyImmutable()`（原生 splice 更快），其余走跳过校验的 `applyImmutableTrusted()`；若 `emitOperations` 中 op 数超过 `MAX_DELTA_OPERATIONS = 4_096`，直接返回 `[["r", cloneNode(context.root!)]]`。[E: packages/chord/src/delta/tracker.ts:408][E: packages/chord/src/delta/tracker.ts:1781]
5. **竞争草稿管理**：`TrackerImpl` 把最新打开的 draft 强引用在 `#open`（单事务常见路径零 `WeakRef` 开销），开第二个 draft 时才把旧的降级进 `#competitors` `WeakRef` 集合；`adopt()` 在 O(1) 内将所有竞争者标记为 stale。[E: packages/chord/src/delta/tracker.ts:242][E: packages/chord/src/delta/tracker.ts:350]

### `diffRevisions(before, after)`

1. 递归比较两帧不可变 JSON：对象键增删改发出 `s`/`d`，字符串先测前缀追加再调用 `overlap()`（最长后缀/前缀探测，扫描窗口 65,536，候选上限 8）产出 `t`+`a` 或 `s`，数组做匹配与重排。[E: packages/chord/src/delta/diff.ts:4][E: packages/chord/src/delta/diff.ts:66][E: packages/chord/src/delta/index.ts:107]
2. 若 op 数触及 `MAX_DELTA_OPERATIONS = 4_096`（`overflowedBatches`），直接回退为 `[["r", after]]`；若估算 `deltaCost >= 65_536` 且 `deltaCost >= jsonCost(after) + 6`，同样回退为 `[["r", after]]`。[E: packages/chord/src/delta/diff.ts:5][E: packages/chord/src/delta/diff.ts:548][E: packages/chord/src/delta/diff.ts:555]

### 慢消费端折叠（`PendingOps`）

1. 队列仅有一批积压时保存原数组引用（零折叠开销）；第二批到来才转入 `folding` 状态并建立 `leaves: Map<string, number>` 索引（键为 `JSON.stringify(path)`）。[E: packages/chord/src/delta/pending.ts:55][E: packages/chord/src/delta/pending.ts:154]
2. 以 `"r"` 开头的批次直接丢弃全部积压（包括已溢出状态）并替换为新批次；叶 op（`"a"`、基本类型 `"s"`）在同一路径上合并（`a+a` 拼接、`s` 覆盖 `s`/`a`、字符串 `s` 后接 `a` 拼接）；任何结构 op（`p`/`m`/`d`/`t`、容器 `s`）清空叶索引。[E: packages/chord/src/delta/pending.ts:60][E: packages/chord/src/delta/pending.ts:108][E: packages/chord/src/delta/pending.ts:163]
3. 折叠后仍超过 `MAX_PENDING_OPS = 10_000` 则置为 `replace` 状态；消费方 `take()` 收到 `{ kind: "replace" }` 时以当前权威值发送 `[["r", value]]`。[E: packages/chord/src/delta/pending.ts:12][E: packages/chord/src/delta/pending.ts:94][E: packages/chord/src/delta/pending.ts:124]

### Appliers 与不可信路径校验

- **`assertValidOp` / `assertValidWireOp`**：校验动词、参数个数、非空路径约束（`s`/`d`/`a`/`t`）、整数约束、`m` 的置换必须为双射；未知动词抛 `TypeError` 而非静默跳过。[E: packages/chord/src/delta/index.ts:186][E: packages/chord/src/delta/index.ts:245]
- **原型污染防护**：`RESERVED_SEGMENTS = {"__proto__", "constructor", "prototype"}`；tracker 在保留键处的变更会折成最近安全祖先的 `s` 或根的 `r`；applier 与 `decoder()` 遇保留段抛 `UnsafePathError`，且写属性一律用 `Object.defineProperty`（走路径只查 `Object.hasOwn`），避免触发原型 setter/getter。[E: packages/chord/src/delta/index.ts:165][E: packages/chord/src/delta/index.ts:167][E: packages/chord/src/delta/index.ts:313][E: packages/chord/src/delta/index.ts:412]
- **防稀疏数组 DoS**：数组 `s` 下标仅允许现有元素或恰好 `length`（append 1），更大下标抛 `UnsafePathError`，堵住 `["s", ["xs", 4294967290], 1]` 分配攻击；`p` 插入按 10,000 项分块 splice。[E: packages/chord/src/delta/index.ts:338][E: packages/chord/src/delta/index.ts:388]
- **`applyImmutable` vs `applyImmutableBatches` vs `applyImmutableTrusted` vs `apply`**：`applyImmutable` 委托 `applyImmutableBatches(target, [ops])`，后者跨多批共享一个 `owned: WeakSet<object>` 写时复制作用域（不暴露中间帧，追加数组用 `concat` 优化避免双拷贝）；`applyImmutableTrusted` 假定 op 由自身 tracker 产出而跳过 `assertValidOp`；可变 `apply()` 直接原地改写并领养 `"r"` 载荷，不得把同一内存批次扇出给多个可变副本。[E: packages/chord/src/delta/index.ts:360][E: packages/chord/src/delta/index.ts:443][E: packages/chord/src/delta/index.ts:453][E: packages/chord/src/delta/apply-immutable-trusted.ts:15]

### 在 Chord 复制与文档中的接线

- **文档（`documents/`）**：`slot.ts` 与 `keyed-slot.ts` 每个文档持有一个 `Tracker`；`transaction.ts` 用 `beginChange()` 收集 `tx.draft()` 修改并在提交时 `adopt()`；持久化文档把 exact `Op[]` 写入 store（达 `checkpointWhen` 时另写新 base）。[E: packages/chord/src/documents/slot.ts:198][E: packages/chord/src/documents/slot.ts:213][E: packages/chord/src/documents/transaction.ts:629]
- **远端提供端（`remote/hold.ts`）**：每个 hold 的每个状态成员懒建独立 `encoder()`，窗口满时用 `PendingOps` 折叠 raw ops。[E: packages/chord/src/remote/hold.ts:1136][E: packages/chord/src/remote/hold.ts:1137]
- **远端消费端（`remote/replica.ts`）**：`Replica` 继承 `Source`，首次收到增量 change 时懒建 `decoder()`（静态成员省去 0.3 KiB 开销），通过 `applyImmutable()` 生成新帧；`failed` / `none` 状态恢复时强制首条 op 为 `"r"`；`restart()` 重建 `decoder()`；`Replica` 依赖链路 JSON 解析保障载荷严格性，自身不重复运行 `JsonRevisionValidator`。[E: packages/chord/src/remote/replica.ts:41][E: packages/chord/src/remote/replica.ts:120][E: packages/chord/src/remote/replica.ts:119][E: packages/chord/src/remote/replica.ts:123][E: packages/chord/src/remote/replica.ts:124][E: packages/chord/src/remote/replica.ts:133]

## 设计动机与权衡

- **所有权合同而非 `Object.freeze`**：在零拷贝与热路径性能优先下，依赖调用方遵守“已移交/已发布值不可变”合同；`Object.freeze` 在大树与 V8 隐藏类下成本高昂。[E: packages/chord/src/delta/README.md:6]
- **Prepare-time overlay 而非 mutation log**：不保存历史操作流，避免高频覆写同一字段产生冗余日志，同时从 diff 还原 `a`/`t`/`p`/`m` 紧凑原语。[E: packages/chord/src/delta/tracker.ts:205]
- **一对编码/解码器绑定一条有序流**：在共享连接上给每个 hold 的每个成员独立字典，既隔离恢复点（`"r"` 清空字典），又防止单个成员错误拖垮其他状态流。[E: packages/chord/src/delta/index.ts:590][E: packages/chord/src/remote/hold.ts:1136]
- **双阈值回退整根替换**：`tracker` 在 op 数超过 4,096 条（`> 4_096`），`diffRevisions` 在达到 4,096 条（`>= 4_096`）或估算字节成本 ≥64 KiB 且不小于快照时主动退回 `"r"`，防止病态编辑生成比全量快照更大的 delta。[E: packages/chord/src/delta/tracker.ts:1781][E: packages/chord/src/delta/diff.ts:10][E: packages/chord/src/delta/diff.ts:551][E: packages/chord/src/delta/diff.ts:555]

## Gotcha

- **切忌在草稿上用 `+=` 流式追加大字符串**：`draft.text += chunk` 每次 `prepare()` 扫描全串（O(length)），应改用 `appendText(draft, key, chunk)`；derive 的 `diffRevisions()` 无法使用 `appendText`，因此会支付 O(length)。[E: packages/chord/src/delta/README.md:221][E: packages/chord/src/delta/README.md:249]
- **把已移交对象二次修改或同一对象挂两处**：`track()` / `prepareReplace()` 不遍历根，别名引用会导致 `prepared.value` 与 `ops` 重放结果静默分叉。[E: packages/chord/src/delta/README.md:127]
- **`draft.obj.k = undefined` 删除键，但数组中放 `undefined` 直接抛错**：嵌套在对象/数组内的 `undefined` 也会抛 `TypeError`，不会像 `JSON.stringify` 那样静默丢弃。[E: packages/chord/src/delta/README.md:146]
- **不要从 op 形状推断业务语义**：批次精确但不规范化（例如清空数组可能是 `"r"` 也可能是 `"p"`）；唯一契约是重放后的值。[E: packages/chord/src/delta/index.ts:32][E: packages/chord/src/delta/README.md:198]
- **`decode()` 不复制载荷，`apply()` 会领养 `"r"` 载荷**：把同一内存 `WireOp[]` 解码或 `apply()` 给两个可变副本会导致共享别名污染；必须各自独立序列化或在扇出点深拷贝。[E: packages/chord/src/delta/index.ts:377][E: packages/chord/src/delta/README.md:83]
- **遗漏 settle 的 draft**：若 `beginChange()` 后未调用 `prepare()` 或 `abort()`，该 draft 会被 `#open` 强引用至下一次 `beginChange()` 或 `adopt()`。[E: packages/chord/src/delta/tracker.ts:242]
- **`JsonRevisionValidator` 未被接线**：虽然 `src/delta/revision-validator.ts` 存在，但它既未从 `delta` 导出也没有被 `Replica` 调用；非链路来源的外部批次必须自行校验载荷严格性。[E: packages/chord/src/delta/revision-validator.ts:8][E: packages/chord/src/remote/replica.ts:120]

## 跨包边界

- **[subsys.chord.runtime](runtime.md)**：Chord `documents/`、`state/derive.ts`、`jobs/running.ts`、`store/engine.ts` 与 `remote/{hold,replica}.ts` 直接消费 `src/delta/index.ts`；`delta` 不反向依赖任何上层。
- **[subsys.durable.runtime](../durable/runtime.md) 与 [subsys.durable.storage](../durable/storage.md)**：`pi-durable` 大量直接导入 `@earendil-works/chord/delta`（`storage/{memory,indexeddb,sqlite/storage}.ts` 用 `apply`/`applyImmutableBatches`，`harness/` 用 `Draft`/`appendText`/`overlap`/`ownedSlice`/`applyImmutable`）。[E: packages/durable/src/storage/sqlite/storage.ts:2][E: packages/durable/src/harness/json.ts:1]

## Sources

- packages/chord/package.json
- packages/chord/src/delta/README.md
- packages/chord/src/delta/index.ts
- packages/chord/src/delta/tracker.ts
- packages/chord/src/delta/diff.ts
- packages/chord/src/delta/draft.ts
- packages/chord/src/delta/pending.ts
- packages/chord/src/delta/apply-immutable-trusted.ts
- packages/chord/src/delta/revision-validator.ts
- packages/chord/src/documents/slot.ts
- packages/chord/src/documents/keyed-slot.ts
- packages/chord/src/documents/transaction.ts
- packages/chord/src/remote/replica.ts
- packages/chord/src/remote/hold.ts
- packages/chord/src/watch.ts
- packages/chord/src/json.ts
- packages/durable/src/storage/sqlite/storage.ts
- packages/durable/src/harness/json.ts

## 相关

- [subsys.chord.runtime](runtime.md): Chord contracts/host/documents/jobs/store/remote 运行时，消费 `delta` 驱动修订与复制。
- [subsys.durable.runtime](../durable/runtime.md): Durable harness 使用 `Draft`、`appendText`、`overlap`、`ownedSlice` 与 `applyImmutable`。
- [subsys.durable.storage](../durable/storage.md): Durable 的 SQLite / IndexedDB / Memory 存储后端使用 `apply` 与 `applyImmutableBatches`。
