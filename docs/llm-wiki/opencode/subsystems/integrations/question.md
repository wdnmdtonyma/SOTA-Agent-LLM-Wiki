---
id: integrations.question
title: Form 与 Question 交互子系统
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/form.ts
  - packages/protocol/src/groups/form.ts
  - packages/server/src/handlers/form.ts
symbols:
  - Form
  - FormHandler
  - makeFormGroup
  - validateFields
  - validateAnswer
  - NotFoundError
  - AlreadySettledError
  - AlreadyExistsError
  - InvalidAnswerError
  - InvalidFormError
related:
  - tool.question
  - integrations.integration-v2
  - integrations.push-voice
  - server-api.v2-routes
  - persistence.eventing
  - ref.events
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的 `Form`（`@opencode/Form`）是一个按 `Location` 隔离的内存交互表单服务，用 `Cache` + `Deferred` 实现创建、阻塞等待、条件字段校验、回答/取消与会话删除自动结算，既支撑 `question` 工具，也复用在 `Integration` 认证方法表单校验上。

## 能回答的问题

- `Form.Service` 如何用 `Effect` 的 `Cache` 与 `Deferred` 管理 pending 表单与终态保留期？
- `ask()`、`create()`、`reply()`、`cancel()` 的并发不可中断语义及事件发布顺序是什么？
- `validateFields()` 与 `validateAnswer()` 如何校验 `when` 条件依赖、隐藏字段级联与五种字段类型？
- `Location` 关闭或关联会话被删除时，未结算的表单如何收尾？
- HTTP 协议组 `server.form` 与 `FormHandler` 暴露了哪些路由？

## 职责边界

- **`Form.Service`**（Location 级节点）[E: packages/core/src/form.ts:242]：持有本 `Location` 内所有 `pending` 及最近 10 分钟内结算的 `Form.Info`，发布 `Form.Event.Created` / `Replied` / `Cancelled` [E: packages/core/src/form.ts:10] [E: packages/core/src/form.ts:147] [E: packages/core/src/form.ts:191] [E: packages/core/src/form.ts:210]，并在 `Scope` 结束或收到 `SessionEvent.Deleted` 时自动取消未决表单 [E: packages/core/src/form.ts:229-235]。
- **`Form.validateFields` / `Form.validateAnswer`**：纯函数校验器，也被 `Integration` 用于校验 `oauth` / `key` / `external` 认证方法的表单定义与答案 [E: packages/core/src/form.ts:244] [E: packages/core/src/form.ts:285]。
- **`makeFormGroup` / `FormHandler`**：`packages/protocol/src/groups/form.ts` 与 `packages/server/src/handlers/form.ts` 实现 Location 级路由 `GET /api/form`（`form.list`）[E: packages/protocol/src/groups/form.ts:10-25] [E: packages/server/src/handlers/form.ts:7-12]；会话级的表单读取、回复与取消挂载在会话路由组中（见 [v2 路由表](../../surface/server-api/v2-routes.md)）。

## 关键文件

| 文件 | 作用域 / 角色 | 关键符号 |
|---|---|---|
| `packages/core/src/form.ts` | Location 服务、事件联动与完整表单校验器 | `Service`, `layer`, `node`, `validateAnswer`, `validateFields`, `NotFoundError`, `AlreadySettledError`, `AlreadyExistsError`, `InvalidAnswerError`, `InvalidFormError` |
| `packages/protocol/src/groups/form.ts` | `HttpApiGroup` 协议定义 `server.form` | `makeFormGroup` |
| `packages/server/src/handlers/form.ts` | HTTP handler 实现 | `FormHandler` |

## 数据模型

- **`Entry`**：内存存储项，含 `form: Info`、`state: State`（`pending` / `answered` / `cancelled`）和 `deferred: Deferred.Deferred<TerminalState>` [E: packages/core/src/form.ts:103-107]。
- **TTL 策略**：`Cache.makeWith` 对 `status === "pending"` 的条目设为 `Duration.infinity`，一旦进入终态（`answered` / `cancelled`）则改为 `RETENTION = Duration.minutes(10)` 自动过期 [E: packages/core/src/form.ts:10] [E: packages/core/src/form.ts:114-120]。
- **五种错误类**（均为 `Schema.TaggedError`）：`NotFoundError`、`AlreadySettledError`、`AlreadyExistsError`、`InvalidAnswerError`、`InvalidFormError` [E: packages/core/src/form.ts:39-69]。
- **字段类型**：`InputField`（`string`、`number`、`integer`、`boolean`、`multiselect`）以及 `external`（必须显式确认 `value === true`）[E: packages/core/src/form.ts:249-252] [E: packages/core/src/form.ts:266]。

## 控制流

### 1. 创建与等待（`create` / `ask`）

1. `create(input)` 在 `Effect.uninterruptible` 内生成/复用 `id`，查重后用 `validateFields(input.fields)` 校验字段定义 [E: packages/core/src/form.ts:128-135]。
2. 创建 `pending` `Entry` 与 `Deferred`，写入 `Cache`，并发布 `Form.Event.Created`；若事件发布失败则 `Cache.invalidate(forms, id)` 回滚 [E: packages/core/src/form.ts:141-147]。
3. 若写入期间 `closed` 已为 `true`（Location 正在关闭），立即调用 `cancel(id)` [E: packages/core/src/form.ts:148]。
4. `ask(input)` 使用 `Effect.uninterruptibleMask`：先不可中断地执行 `create(input)`，再在可中断窗口 `restore(Deferred.await(entry.deferred))` 等待终态；若等待协程被中断，`Effect.onInterrupt` 自动调用 `cancel(form.id)` [E: packages/core/src/form.ts:154-160]。

### 2. 回复、取消与自动结算

1. `reply({ id, answer })` 在 `Effect.uninterruptible` 内校验条目存在且为 `pending`，再调用 `validateAnswer()`；通过后先发布 `Form.Event.Replied`，再更新 `Cache` 为 `{ status: "answered", answer }`，最后 `Deferred.succeed` 唤醒等待者 [E: packages/core/src/form.ts:183-196]。
2. `cancel(id, options)` 同理先发布 `Form.Event.Cancelled`，再更新状态为 `{ status: "cancelled", message? }` 并唤醒 `Deferred` [E: packages/core/src/form.ts:202-212]。
3. `close` 将 `closed = true` 并对所有 `pending` 表单逐个 `cancel`；注册为 `Effect.addFinalizer(() => close)` [E: packages/core/src/form.ts:217-225]。
4. 后台订阅 `SessionEvent.Deleted`，调用 `InteractionSettlement.settle` 清理已删除会话的 pending 表单 [E: packages/core/src/form.ts:231-235]。

### 3. `validateFields` 与 `validateAnswer`

1. **`validateFields()`**（创建期）：禁止空表单与重复 `key`；每个非 `external` 字段的 `when` 条件必须指向**更早出现**的字段（禁止前向引用或环），且 `when.value` 类型匹配目标字段；若目标字段选项集合是封闭的（`multiselect` 无 `custom`，或 `string` 有 `options` 且无 `custom`），`when.value` 必须落在声明的 `options` 中 [E: packages/core/src/form.ts:285-315]。
2. **`validateAnswer()`**（提交期）：
   - 拒绝未知键 [E: packages/core/src/form.ts:245-247]。
   - `external` 字段必须为 `true` [E: packages/core/src/form.ts:250-253]。
   - 用 `isActive()` 检查 `when` 全部满足；引用字段未作答时无论 `eq` 还是反向操作符均视为 `false`，因此隐藏字段会**级联**使依赖它的字段失活 [E: packages/core/src/form.ts:266-277]。
   - 失活字段不可传值，激活且 `required` 字段不可缺失 [E: packages/core/src/form.ts:255-260]。
   - 类型校验：`string` 检查非空（required）、`minLength`/`maxLength`、`pattern`（正则语法错误也会返回校验失败）、`format`（`email` / `uri` / `date` / `date-time`）及封闭 `options`；`number`/`integer` 检查 `Number.isFinite` / `Number.isInteger`、`minimum`/`maximum`；`boolean` 检查布尔；`multiselect` 检查字符串数组、非空、`minItems`/`maxItems` 与封闭 `options` [E: packages/core/src/form.ts:320-362]。

### 4. HTTP 端点 `GET /api/form`

1. `makeFormGroup` 将 `GET /api/form` 挂载到 `server.form` 组并套用 `locationMiddleware` 与 `LocationQuery` [E: packages/protocol/src/groups/form.ts:7-26]。
2. `FormHandler` 从上下文取出 `Form.Service` 并返回 `form.list()`（仅列出 `pending` 表单，可按 `sessionID` 过滤）[E: packages/server/src/handlers/form.ts:7-12] [E: packages/core/src/form.ts:170-175]。

## 设计动机与权衡

- **先发事件、再写终态与唤醒**：保证监听器（如 `PushWatcher`）在 `ask()` 调用方继续推进前就能看到结算事件，且所有状态变更包在 `Effect.uninterruptible` 内防止半结算状态 [E: packages/core/src/form.ts:183-196]。
- **终态保留 10 分钟**：用 `Cache` 的动态 `timeToLive` 实现 `pending` 永不过期、终态 10 分钟后自动回收，方便移动端点击延迟通知或断线客户端查询 `form.state(id)` [E: packages/core/src/form.ts:114-120]。
- **创建期禁前向引用**：强制 `when` 只引用更早字段，在静态上消除条件环依赖并保证单遍线性校验 [E: packages/core/src/form.ts:288-296]。

## Gotchas

- `forms` `Cache` 的 lookup 函数是 `Effect.die(...)`，必须只通过 `Cache.set` / `Cache.getSuccess` 访问 [E: packages/core/src/form.ts:114]。
- `when` 校验中的 `external` 字段不会加入 `earlier` 映射，因此其他字段不能以 `external` 字段为条件目标 [E: packages/core/src/form.ts:292-297]。
- `isDateTime()` 仅使用 `!Number.isNaN(new Date(value).getTime())`，接受 JS `Date` 可解析的宽松格式而非严格 ISO 8601 [E: packages/core/src/form.ts:377-378]。
- `Form.Service` 为纯内存态，进程重启后未决表单不会恢复。

## Sources

- `packages/core/src/form.ts`
- `packages/protocol/src/groups/form.ts`
- `packages/server/src/handlers/form.ts`

## 相关

- [Question 工具](../../surface/tools/question.md)
- [Integration v2](integration-v2.md)
- [Push & Voice](push-voice.md)
- [v2 路由表](../../surface/server-api/v2-routes.md)
- [Eventing](../persistence/eventing.md)
- [事件目录](../../reference/events.md)
