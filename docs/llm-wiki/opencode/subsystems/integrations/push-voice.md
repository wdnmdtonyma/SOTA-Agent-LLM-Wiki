---
id: integrations.push-voice
title: 移动端 Push 推送与 Realtime Voice 语音子系统
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/push/crypto.ts
  - packages/core/src/push/list.ts
  - packages/core/src/push/sender.ts
  - packages/core/src/push/watcher.ts
  - packages/core/src/voice.ts
  - specs/v2/push.md
symbols:
  - PushCrypto
  - PushList
  - PushSender
  - PushWatcher
  - Voice
  - InvalidRequestError
  - UnavailableError
related:
  - integrations.question
  - integrations.integration-v2
  - execution.permissions-v2
  - model-layer.ai-multimodal
  - server.plugin-system
  - server-api.v2-routes-ext
  - persistence.eventing
  - ref.events
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 新增了端到端加密的移动端 Push 通知管线（`PushCrypto` / `PushList` / `PushSender` / `PushWatcher`，契约见 `specs/v2/push.md`）与实时语音服务 `Voice`（`@opencode/Voice`，基于 `@opencode/ai/experimental` 的 `Realtime` 引擎）。

## 能回答的问题

- 服务端如何与手机端协商 P-256 ECDH + HKDF 密钥并用 AES-256-GCM 封装推送密文？
- `PushList.Service` 如何在 `KV` 中存储设备、全局/单设备/单会话 bell 级别以及处理过期与 `404`/`410` 清理？
- `PushSender.message()` 超过 2,600 字节上限时按什么精确顺序裁剪字段？
- `PushWatcher` 如何监听会话/权限/表单事件、避免对子代理或已立即查看的回合误推，并在 hook 运行期间协调 `clear`？
- `Voice.Service` 如何发现内置引擎（含 OpenCode Hosted GPT-Live）与自定义 `realtime` 模型，以及如何解析凭据？

## 职责边界

- **`PushCrypto`**（`packages/core/src/push/crypto.ts`）：纯加密原语，负责 P-256 ECDH 密钥协商（HKDF-SHA256）与 AES-256-GCM 密封 [E: packages/core/src/push/crypto.ts:6-38]。
- **`PushList.Service`**（Global 级节点）[E: packages/core/src/push/list.ts:360]：持久化设备注册表（`push:device:<id>`）、全局设置（`push:settings`）与会话级 bell（`push:session:<id>`），并订阅 `SessionEvent.Deleted` 自动清理 [E: packages/core/src/push/list.ts:74-77] [E: packages/core/src/push/list.ts:331-338]。
- **`PushSender.Service`**（Global 级节点）[E: packages/core/src/push/sender.ts:270]：按 2,600 字节上限裁剪 JSON 载荷，记录 `push:sent:<id>`，经 relay POST 投递（最多 3 次，禁止重定向，关闭 tracer），并支持静默 `clear` [E: packages/core/src/push/sender.ts:41-46] [E: packages/core/src/push/sender.ts:176-258]。
- **`PushWatcher`**（Global discard 节点）[E: packages/core/src/push/watcher.ts:325-328]：订阅表单、权限与会话生命周期事件，经目标 `Location` 的 `push.send` 插件 hook 后交由 `PushSender` 发送或清除 [E: packages/core/src/push/watcher.ts:71-112]。
- **`Voice.Service`**（Location 级节点）[E: packages/core/src/voice.ts:255-260]：列出可用的实时语音模型（`models()`）并调用 `Realtime.connect()` 建立会话传输（`session()`）[E: packages/core/src/voice.ts:194-250]。

## 关键文件

| 文件 | 作用域 / 角色 | 关键符号 |
|---|---|---|
| `packages/core/src/push/crypto.ts` | E2EE 密钥协商与密封 | `context`, `agree`, `newServerKey`, `seal` |
| `packages/core/src/push/list.ts` | Global 服务、KV 持久化与通知规则 | `Service`, `Stored`, `InvalidError`, `NotFoundError`, `node` |
| `packages/core/src/push/sender.ts` | Global 服务、裁剪、重试投递与静默清除 | `Service`, `Notification`, `message`, `node` |
| `packages/core/src/push/watcher.ts` | Global 事件监听与插件 hook 协调 | `node`（name: `push-watcher`） |
| `packages/core/src/voice.ts` | Location 服务、语音模型列表与建连 | `Service`, `ModelInfo`, `Models`, `SessionInput`, `InvalidRequestError`, `UnavailableError`, `node` |
| `specs/v2/push.md` | 移动端推送 JSON 协议契约文档 | — |

## Push 数据模型与加密契约

- **端到端加密**：
  - 域分离上下文常量：`context = "OpenCode mobile notifications v2"` [E: packages/core/src/push/crypto.ts:6]。
  - `agree(server, phoneKey, id)` 严格校验手机公钥为规范 base64 编码的 65 字节未压缩 P-256 点（首字节 `0x04`），通过 `createECDH("prime256v1")` 计算共享秘密后做 `hkdfSync("sha256", shared, id, context, 32)` [E: packages/core/src/push/crypto.ts:14-30]。
  - `seal(secret, id, plaintext, nonce = randomBytes(12))` 使用 AES-256-GCM，AAD 设为 `${context}:${id}`，输出 `base64(nonce || ciphertext || authTag)` [E: packages/core/src/push/crypto.ts:34-38]。
- **Bell 优先级**：单设备会话级 `device.sessions[sessionID]?.level` → 全局会话级 `sessions[sessionID]?.level` → 设备默认 `device.settings.default`（新建设备默认 `"all"`）；级别为 `"none"` 全忽略，`"attention"` 仅接收 `attention: true`（权限/表单或插件显式标记）[E: packages/core/src/push/list.ts:171] [E: packages/core/src/push/sender.ts:164] [E: packages/core/src/push/sender.ts:207-212]。
- **注册校验**：`callbackURL` 必须为 `https:` 且不含 `username`/`password`；`expiresAt` 必须晚于当前时间；同一设备用相同 `publicKey` 重注册时复用既有 `serverKey`/`secret` [E: packages/core/src/push/list.ts:84-86] [E: packages/core/src/push/list.ts:165-184]。
- **通知信封**（`v: 1`）：包含 `type`（`permission` / `form` / `turn` / `plugin` / `clear`）、`id`、`time`、`sessionID`、`directory`、`attention`、`title`、`body`（≤ 200 Unicode 码点）、`data` [E: packages/core/src/push/sender.ts:43] [E: packages/core/src/push/sender.ts:124-139]。

## 控制流

### 1. Push 裁剪顺序（`PushSender.message`）

若初始 UTF-8 字节数超过 `maxMessageBytes = 2600`，按 `specs/v2/push.md` 规定顺序逐级裁剪并标记 `data.truncated = true` [E: packages/core/src/push/sender.ts:41] [E: packages/core/src/push/sender.ts:99-114]：

1. 移除 `inlineReply`
2. 移除 `text`
3. 从末尾截断 `error.message`（追加 `"…"`，截空则返回 `undefined`）
4. 按顺序保留 `resources`；首个放不下的尝试截短，余项丢弃并写 `resourceCount`
5. 去除首个 `field` 各 `option` 的 `description`
6. 从末尾截断首个 `field` 的 `description`
7. 兜底只保留 `requestID`、`formID`、`replySessionID`、`kind`、`fieldCount`、`decisions`、`outcome`、`messageID`、`idleMessageID`、`background` 与 `truncated: true`，并省略 `directory` [E: packages/core/src/push/sender.ts:149-160]

### 2. Push 投递、重试与清除

1. `deliver()` 先检查全局 `paused`、设备 `paused` 与 bell 级别，在**发 HTTP 前**就把接收设备集合写入 `kv("push:sent:<id>")`，确保推送在途时到达的 `clear` 也能覆盖这些手机 [E: packages/core/src/push/sender.ts:204-221]。
2. `push()` 以 `redirect: "manual"`、10 秒超时且禁用 HTTP tracer 向 relay 发送 `{ box }`（静默清除时为 `{ box, silent: true }`）[E: packages/core/src/push/sender.ts:176-184]。收到 `404`/`410` 时调用 `list.removeGone(id, callbackURL)`（仅当 callbackURL 未变化才删除）；其他 4xx 不重试；5xx/超时最多重试 3 次，间隔 1 秒 [E: packages/core/src/push/sender.ts:187-195]。
3. `send()`、`clear()`、`clearSession()` 均 `forkIn(scope)` 后台执行不阻塞事件流 [E: packages/core/src/push/sender.ts:258-265]。

### 3. `PushWatcher` 事件触发与防竞态

1. **权限请求**（`Permission.Event.Asked`）：解析顶层会话（`topLevel()`）作为打开目标，在 `asking` map 记录待答请求，发送 `attention: true` 的 `permission` 通知（`replySessionID` 保留真正提问的子会话）[E: packages/core/src/push/watcher.ts:220-241]。
2. **表单问题**（`Form.Event.Created`）：仅当 `form.metadata?.kind === "question"` 时推送，附带首个字段；单字段且类型为 `string`/`multiselect` 时设 `inlineReply: true` [E: packages/core/src/push/watcher.ts:176-216]。
3. **回合结束**（`SessionEvent.Execution.Succeeded / Failed`）：仅面向顶层会话且忽略无模型步（未触发 `Step.Started`）的成功执行（如 move/revert/手动压缩）；若成功时自身仍有运行中的 `subagent` job 则暂缓推送（运行中的 `shell` 不阻塞，仅写入 `background` 计数），提取末条 assistant 消息末尾 500 字符作为 `text` [E: packages/core/src/push/watcher.ts:119-171] [E: packages/core/src/push/watcher.ts:292-317]。
4. **清除触发**：`Permission.Event.Replied`、`Form.Event.Replied/Cancelled`、`SessionEvent.InboxEnqueued`（仅 `type === "user"`）、`SessionEvent.Viewed`（仅 `event.created - event.data.idle >= 5_000`，防止已打开会话的客户端瞬间误消通知）[E: packages/core/src/push/watcher.ts:21] [E: packages/core/src/push/watcher.ts:261-288]、`Execution.Interrupted`（清除 `asking` 中未答请求）[E: packages/core/src/push/watcher.ts:306]、`SessionEvent.Archived/Deleted`。
5. **hook 在途防误发**：`sendThroughHooks()` 借用目标 `Location` 的 `PluginHooks.Service`；若存在 `push.send` hook，将条目放入 `hooking` 集合并在独立 fiber 执行，期间若收到 `clear` 则标记 `entry.cleared = true`，hook 返回后放弃发送 [E: packages/core/src/push/watcher.ts:46-112]。仅允许 hook 修改 `title`、`body`、`attention`、`data` 与 `skip` [E: packages/core/src/push/watcher.ts:99-106]。

### 4. `Voice.Service` 模型发现与建连

1. **`offered()` 枚举顺序**：返回 `[...availableCustom, ...builtIns.flat(), ...unavailableCustom]` [E: packages/core/src/voice.ts:191]。
   - **内置引擎**：遍历 `Realtime.engines`，默认查找 `engine.provider` 的 `key` 或环境变量连接；对 `openai-live` 若无 OpenAI key 则回退到 `opencode`（OpenCode Console）的 `key`/`oauth` 连接；即使本地已有 OpenAI key，也会额外把 Console 的托管语音以 `opencode/<id>` 并列露出，避免被遮蔽 [E: packages/core/src/voice.ts:78-149]。
   - **自定义 `realtime` 模型**：筛出带 `model.realtime` 且未出现在内置列表的模型，校验 `protocol`、传输类型交集、端点（非原生 provider 须有 `settings.baseURL`）及鉴权（`auth: "none"`、内联 `settings.apiKey`、或 provider 连接；`auth === "direct"` 时拒绝 OAuth）[E: packages/core/src/voice.ts:152-185]。
2. **`session(input)`**：验证模型存在且支持 `input.transport.type`，解析凭据（OpenCode Console 托管连接支持 `oauth` access token 并透传 `x-opencode-org-id` header；非托管 provider 仅接受 `key` 凭据），调用 `Realtime.connect()` 并把 `REJECTED` 类 `AIError` 映射为 `InvalidRequestError`，其余映射为 `UnavailableError` [E: packages/core/src/voice.ts:200-250] [E: packages/core/src/voice.ts:300-359]。

## 设计动机与权衡

- **Relay 零知识**：relay 只看到 `{ box, silent? }` 与目标设备回调 URL，看不到会话标题、命令或问题文本；AAD 绑定 `${context}:${id}` 防止密文跨设备或协议重放 [E: packages/core/src/push/crypto.ts:34-38]。
- **5 秒 `viewedAfter` 冷却窗**：客户端停留在该会话页面时会在回合刚结束瞬间上报 `viewed`，5 秒延迟判定避免刚产生的推送被立刻秒清 [E: packages/core/src/push/watcher.ts:21] [E: packages/core/src/push/watcher.ts:284]。
- **先写 `push:sent:<id>` 再发 HTTP**：牺牲少量 KV 写入换取在途消息可被及时 `clear` 的一致性 [E: packages/core/src/push/sender.ts:214-219]。
- **Voice 拒绝 ChatGPT OAuth**：内置 OpenAI 语音引擎仅接受 API key 或 OpenCode Console 托管连接，明确报错提示 ChatGPT 登录无法启动语音会话 [E: packages/core/src/voice.ts:337-342]。

## Gotchas

- `PushWatcher` 的 `stepped` 与 `asking` 均为进程内存状态，服务器重启会丢失执行中回合的追踪，不影响已落盘的 `push:sent:*` [E: packages/core/src/push/watcher.ts:40-43]。
- `PushSender.push()` 对任意 `2xx` 之外的非 `404`/`410` 4xx 状态直接放弃并记 warning，不会自动删设备 [E: packages/core/src/push/sender.ts:189-193]。
- `Voice` 中 `opencode` 托管 GPT-Live 强制要求模型配置中存在 `settings.baseURL`（否则 `sessionAccess` 返回 `undefined` 报 `UnavailableError`）[E: packages/core/src/voice.ts:323]。
- `PushList.setSettings({ paused: false, until: ... })` 会归一化保存为 `{ paused: false }`（丢弃 `until`）[E: packages/core/src/push/list.ts:300]。

## Sources

- `packages/core/src/push/crypto.ts`
- `packages/core/src/push/list.ts`
- `packages/core/src/push/sender.ts`
- `packages/core/src/push/watcher.ts`
- `packages/core/src/voice.ts`
- `specs/v2/push.md`

## 相关

- [Question / Form](question.md)
- [Integration v2](integration-v2.md)
- [Permissions v2](../execution/permissions-v2.md)
- [AI Multimodal](../model-layer/ai-multimodal.md)
- [Plugin System](../server/plugin-system.md)
- [v2 扩展路由表](../../surface/server-api/v2-routes-ext.md)
- [Eventing](../persistence/eventing.md)
- [事件目录](../../reference/events.md)
