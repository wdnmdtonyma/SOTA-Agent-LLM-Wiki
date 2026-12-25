---
id: session-v2.message-lowering
title: Session V2 Message Lowering、Blob 存储、资产索引与自适应限制
kind: subsystem
tier: T2
v: v2
source:
  - packages/core/src/session/runner/to-llm-message.ts
  - packages/core/src/session/thinking-signature.ts
  - packages/core/src/session/media-limit.ts
  - packages/core/src/session/asset.ts
  - packages/core/src/session/blob.ts
  - packages/core/src/session/hook-message.ts
  - packages/core/src/session/synthetic.ts
symbols:
  - toLLMMessages
  - userContent
  - canInline
  - HOSTED_JSON_RESULT_KEY
  - ThinkingSignature
  - MediaLimit
  - SessionAsset
  - SessionBlob
  - SessionHookMessage
  - SessionSynthetic
related:
  - spine.v2-provider-turn
  - session-v2.history-selection
  - session-v2.llm-event-publisher
  - session-v2.context-instructions
  - session-v2.inbox
  - session-v2.projector
  - model-layer.llm-schema
  - server.plugin-system
  - ref.db-schema
  - ref.events
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 的请求降级（lowering）与媒体生命周期子系统：`toLLMMessages` 将投影后的会话历史翻译为 `@opencode/ai` 规范消息（含原生 state 作用域裁剪、断点截断与检查点标签转义），配合 `ThinkingSignature` 与 `MediaLimit` 学习 provider 拒绝特征，`SessionHookMessage` 兼容钩子元数据命名，`SessionSynthetic` 注入合成消息，`SessionBlob` 管理内容寻址媒体外置，`SessionAsset` 按需维护会话媒体资产索引。

## 能回答的问题

- `toLLMMessages` 如何区分 `sameProvider`、`sameModel` 与 `canReplay`，并在流被截断时裁剪工具调用和推理块？
- `ThinkingSignature` 与 `MediaLimit` 的学习状态分别按什么键隔离、如何留出 prompt cache 缓冲？
- `SessionBlob` 如何同时兼容 `blob_v2` 文件存储与旧版 SQLite `blob` 表，并用 `WeakMap` 为模型提供只读文件路径提示？
- `SessionAsset` 为什么只跟踪被客户端 list 过的会话，如何避免唤醒冷沙箱和探测外部网络路径？
- `SessionHookMessage` 为何在插件钩子边界转换 `native` 与 `providerMetadata`？

## 职责边界与关键文件

| 模块 | 作用域 | 职责 | 源文件 |
|---|---|---|---|
| `toLLMMessages` | 纯函数 | 把 `SessionMessage.Info[]` 转换为 `@opencode/ai/effect` `Message[]` | `packages/core/src/session/runner/to-llm-message.ts` |
| `ThinkingSignature` | Global | 记住拒绝空 thinking signature 的路由并按需设置 `compatibility.requireSignature = true` | `packages/core/src/session/thinking-signature.ts` |
| `MediaLimit` | Global | 学习各路由/会话的媒体数量上限与总字节上限，压缩后清空会话级限制 | `packages/core/src/session/media-limit.ts` |
| `SessionHookMessage` | 纯函数 | 在核心请求消息与插件钩子之间双向映射 `native` ↔ `providerMetadata` | `packages/core/src/session/hook-message.ts` |
| `SessionSynthetic` | 工厂函数 | 无中断地校验会话、向 inbox 准入 `synthetic` 项并按需 `poke` | `packages/core/src/session/synthetic.ts` |
| `SessionBlob` | 工具模块 | `experimental.media_blob` 控制的内容寻址媒体外置、64MB LRU 缓存、引用计数与旧表兜底 | `packages/core/src/session/blob.ts` |
| `SessionAsset` | Global | 懒维护 `session_asset` 表并发布瞬时 `SessionAsset.Event.*` | `packages/core/src/session/asset.ts` |

## 控制流与核心机制

### 1. 消息降级：`toLLMMessages`

`toLLMMessages(messages, model, metadataKey, paths, credentialID)` 逐条映射 11 种消息类型 [E: packages/core/src/session/runner/to-llm-message.ts:365] [E: packages/core/src/session/runner/to-llm-message.ts:459]：

| 消息类型 | 降级结果 | 证据 |
|---|---|---|
| `agent-switched`、`idle` | 丢弃（`[]`） | [E: packages/core/src/session/runner/to-llm-message.ts:373] |
| `model-switched` | 仅当切换前后为同一 provider+model 且两端变体均可映射（`default`→`undefined`、`persistent`→`"disabled"` 或属于 `ReasoningEfforts`）时输出 `Message.effort` | [E: packages/core/src/session/runner/to-llm-message.ts:348] [E: packages/core/src/session/runner/to-llm-message.ts:354] |
| `location-switched` | 转为 user 文本通知目录切换 | [E: packages/core/src/session/runner/to-llm-message.ts:378] |
| `user` | 顺序为 `skills` → `text` → `userAttachmentContent`；对相同元数据和字节的内联 `@` 引用媒体去重；若 `paths` 含 `blob` 文件路径则附加只读路径提示（连不可内联的二进制类型也能交给工具读取） | [E: packages/core/src/session/runner/to-llm-message.ts:162] [E: packages/core/src/session/runner/to-llm-message.ts:168] [E: packages/core/src/session/runner/to-llm-message.ts:177] |
| `synthetic` / `skill` | 转为 user 消息；`system` 转为 `Message.system` | [E: packages/core/src/session/runner/to-llm-message.ts:396] [E: packages/core/src/session/runner/to-llm-message.ts:400] |
| `shell` | `metadata.background === true` 时丢弃（结果经完成 inbox 进入一次）；否则转为 user 命令+输出消息 | [E: packages/core/src/session/runner/to-llm-message.ts:404] |
| `compaction` | 仅处理 `status === "completed"`；对 `conversation-checkpoint`/`summary`/`recent-context`/`subagents`/`background-work` 闭合标签做 XML 转义防提前闭合；有 `native.messages` 时解码 `NativeWindow` 原样重放（并按需追加子代理/后台清单 user 消息）；否则生成 `<conversation-checkpoint>` 文本块 | [E: packages/core/src/session/runner/to-llm-message.ts:28] [E: packages/core/src/session/runner/to-llm-message.ts:414] [E: packages/core/src/session/runner/to-llm-message.ts:426] |
| `assistant` | 按下方作用域与截断规则输出 | [E: packages/core/src/session/runner/to-llm-message.ts:256] |

**Assistant 降级关键规则**：

- **三层作用域**：`sameProvider`（同 providerID）、`sameModel`（同 providerID+id）、`canReplay`（`sameModel && SessionHistory.sameCredential`）[E: packages/core/src/session/runner/to-llm-message.ts:262] [E: packages/core/src/session/runner/to-llm-message.ts:265]。
- **失败流切片**：非 `aborted` 错误时截取到最后一个已运行的本地工具调用为止，防止重试请求以半截 assistant 结尾 [E: packages/core/src/session/runner/to-llm-message.ts:269]。
- **截断保护（`cut`）**：`error !== undefined || finish === undefined` 时，末尾 block 不重放 provider `native` 状态，丢弃未运行工具调用（保留 `tool.input*` 错误让模型重发），且丢弃后面再无文本/工具输出的推理块 [E: packages/core/src/session/runner/to-llm-message.ts:279] [E: packages/core/src/session/runner/to-llm-message.ts:280] [E: packages/core/src/session/runner/to-llm-message.ts:284] [E: packages/core/src/session/runner/to-llm-message.ts:299]。
- **托管 vs 本地工具**：调用侧 `native` 仅在 `canReplay` 重放；托管工具（`executed === true`）结果侧 `native` 放宽至 `sameProvider`，并在剥离 `HOSTED_JSON_RESULT_KEY`（`$opencodeJsonResult`）后按需将单文本结果还原为 `{ type: "json", value }` [E: packages/core/src/session/runner/to-llm-message.ts:191] [E: packages/core/src/session/runner/to-llm-message.ts:196] [E: packages/core/src/session/runner/to-llm-message.ts:219] [E: packages/core/src/session/runner/to-llm-message.ts:319] [E: packages/core/src/session/runner/to-llm-message.ts:329]。仅当 `meaningful.length > 0` 时输出 assistant 消息，后接本地 `Message.tool` 结果 [E: packages/core/src/session/runner/to-llm-message.ts:342]。

### 2. 自适应限制：`ThinkingSignature` 与 `MediaLimit`

- **`ThinkingSignature`**：内存 `Set<string>` 记录拒绝空思考签名的 `SessionRunnerModel.routeKey`；`apply` 仅在 `model.compatibility?.requireSignature === undefined` 时覆写为 `true`（尊重模型显式配置）[E: packages/core/src/session/thinking-signature.ts:17] [E: packages/core/src/session/thinking-signature.ts:19]。
- **`MediaLimit`**：支持 `KINDS = ["image", "pdf", "video", "audio"]` [E: packages/core/src/session/media-limit.ts:8]：
  - `parseMediaCountLimit` 通过正则提取报错涉及的媒体类型与数字上限 [E: packages/core/src/session/media-limit.ts:62]。
  - 显式请求级数量上限（不含 `per turn`/`per message`）写入按 `routeKey` 全局共享的 `routeCounts`；回退折半、turn/message 级上限与总字节上限 `totalBytes` 隔离在 `(sessionID, routeKey)` [E: packages/core/src/session/media-limit.ts:106] [E: packages/core/src/session/media-limit.ts:128]。
  - `toWindow(trigger)` 留出约 25% 缓冲（`target = Math.max(1, Math.floor(trigger * 0.75))`）以稳定 prompt cache；`recordPayloadFailure` 每次把 `trigger` 收到 `min(prev - 1, sentBytes - 1)` 并将 `target` 减半 [E: packages/core/src/session/media-limit.ts:72] [E: packages/core/src/session/media-limit.ts:155]。
  - `clearSession(sessionID)` 在压缩缩减历史后清掉该会话的学习上限 [E: packages/core/src/session/media-limit.ts:164]。

### 3. 插件边界与合成注入：`SessionHookMessage` & `SessionSynthetic`

- **`SessionHookMessage`**：在 `@opencode/ai` 将 `providerMetadata` 更名为 `native` 后，`toHook` / `fromHook` 在消息和 content part 层双向重命名；若钩子已显式设置 `native`，`fromHook` 优先保留 `native` [E: packages/core/src/session/hook-message.ts:12] [E: packages/core/src/session/hook-message.ts:24]。
- **`SessionSynthetic.make(store, inbox, poke)`**：整体 `Effect.uninterruptible`，先验证会话存在（缺失抛 `NotFoundError`），再向 `SessionInbox.admit` 注入 `synthetic` 项（默认 `delivery: "steer"`、`wake: input.resume !== false`），将 `LifecycleConflict` 转为 `SyntheticConflictError`，最后在非 `resume: false` 且无 staged revert 时调用 `poke(sessionID)` [E: packages/core/src/session/synthetic.ts:10] [E: packages/core/src/session/synthetic.ts:16] [E: packages/core/src/session/synthetic.ts:48] [E: packages/core/src/session/synthetic.ts:50]。

### 4. 内容寻址媒体外置：`SessionBlob`

- **开关与保留策略**：由 `experimental.media_blob` 控制（`enabled` 读当前 `Flag.Service`，`enabledFor` 切入会话 Location 配置且吞掉非中断缺陷）[E: packages/core/src/session/blob.ts:383] [E: packages/core/src/session/blob.ts:396]。`text/plain` 与 `application/x-directory` 始终保持内联（`keptInline`）[E: packages/core/src/session/blob.ts:424]。`ForkMedia` `Context.Reference` 默认 `false` [E: packages/core/src/session/blob.ts:413]。
- **读取与缓存**：模块级 LRU `cache` 上限 `CACHE_LIMIT = 64 * 1024 * 1024`（按 base64 字符串长度计）[E: packages/core/src/session/blob.ts:132]。先查 `blob_v2` 文件存储，缺失时回退查询旧版 SQLite `blob` 表（无需启动迁移）[E: packages/core/src/session/blob.ts:148] [E: packages/core/src/session/blob.ts:189]。丢失或未被引用的 blob 统一渲染为 `[media unavailable: ...]` 占位文本 [E: packages/core/src/session/blob.ts:69]。
- **引用计数与路径提示**：`recordRefs` / `link` 为每个会话建立其专属的 `blob_v2` 行（通过 `blob_ref_v2` 关联，避免复用无引用资产如生成视频），`syncRefs` 清理不再被消息引用的旧行，`releaseMessage` / `releaseFrom` / `releaseSession` 在删除无引用 `blob_v2` 行后通知 `BlobStore.release` 清理磁盘文件 [E: packages/core/src/session/blob.ts:544] [E: packages/core/src/session/blob.ts:558] [E: packages/core/src/session/blob.ts:665] [E: packages/core/src/session/blob.ts:697]。`noteStored` 利用 `WeakMap<FileAttachment, BlobStore.Hash>` 记住解码来源哈希，供 `attachmentPaths` 产出磁盘只读文件路径 [E: packages/core/src/session/blob.ts:756] [E: packages/core/src/session/blob.ts:768]。

### 5. 会话媒体资产索引：`SessionAsset`

1. **按需订阅与单会话串行**：只在某会话被客户端调用 `list` 或 `get` 后才加入内存 `followed` Map，每会话独占一个 `Semaphore(1)` 写锁与 `pending` 队列，避免慢沙箱阻塞其他会话 [E: packages/core/src/session/asset.ts:70] [E: packages/core/src/session/asset.ts:246]。遇到序列号缺口或 `SessionEvent.Moved` 时全量 `indexSession`，否则增量索引单条消息 [E: packages/core/src/session/asset.ts:171] [E: packages/core/src/session/asset.ts:411]。
2. **冷沙箱与超时保护**：`placement` 检查 `environments.availability(id)._tag !== "Ready"`，冷沙箱期间不注入 `environment`、跳过文件存在性探测并保留既有行 [E: packages/core/src/session/asset.ts:98]。探测超时 `CHECK_TIMEOUT = "10 seconds"`，就绪环境下的失败探测按 `RETRY_AFTER = 30_000` ms 退避 [E: packages/core/src/session/asset.ts:318] [E: packages/core/src/session/asset.ts:321]。
3. **五类来源与安全过滤**：`extract` 从用户 `files` 与 `metadata.attachments`（`user`）、`synthetic` 生成器通知（`generated`，识别 `generate_image`/`experimental_image_generate`/`generate_video`/`experimental_video_generate`）、已完成 `tool` 的 file 内容与 `read`/`write`（含 Code Mode `execute` 的 `metadata.toolCalls` 按输入路径对齐而非完成顺序）、以及已完成 assistant 文本提及（`reply`，经 `mentionedAssets`）提取资产 [E: packages/core/src/session/asset.ts:798] [E: packages/core/src/session/asset.ts:801] [E: packages/core/src/session/asset.ts:827] [E: packages/core/src/session/asset.ts:872] [E: packages/core/src/session/asset.ts:940] [E: packages/core/src/session/asset.ts:969] [E: packages/core/src/session/asset.ts:996]。非会话目录内的网络路径（UNC/设备路径/协议相对 URL）会被过滤防跨主机探测 [E: packages/core/src/session/asset.ts:805]。
4. **查询、去重与 Revert**：使用 `seq.position` 游标分页；`distinct` 按 `key`（`file:<envID>:<path>` 或 `sha256:<hash>`）保留首次出现 [E: packages/core/src/session/asset.ts:266] [E: packages/core/src/session/asset.ts:277] [E: packages/core/src/session/asset.ts:282] [E: packages/core/src/session/asset.ts:662]。staged revert 通过 `revertSeq` 隐藏回滚点及之后的行；committed revert 触发 `sweep` 清理无对应 `session_message` 的资产行并发布 `SessionAsset.Event.Removed` [E: packages/core/src/session/asset.ts:184] [E: packages/core/src/session/asset.ts:509]。

## 设计动机与 gotcha

- **不信任历史未完成工具的 `time.ran`**：V1 迁移消息可能缺失 `time.ran`，因此 `ranTool` 将 `state.status === "completed"` 也视为已运行 [E: packages/core/src/session/runner/to-llm-message.ts:253]。
- **`blob` 读取权限与未引用保护**：`SessionBlob.read` 与 `loadMeta` 默认 `referencedOnly: true`，保证未被引用的待清理 blob 不会被媒体路由暴露 [E: packages/core/src/session/blob.ts:282] [E: packages/core/src/session/blob.ts:353]。
- **`SessionAsset` 仅在 `list`/`get` 后实时追踪**：未曾被客户端查看过的会话不占用事件监听与磁盘探针开销，待首次列表读取时同步 catch up [E: packages/core/src/session/asset.ts:247]。
- **`storedFile` 复制提示**：由于 `blob_v2` 磁盘文件是只读且无扩展名的，提示文本明确指导模型复制并赋予写权限后再编辑 [E: packages/core/src/session/runner/to-llm-message.ts:121]。

## Sources

- `packages/core/src/session/runner/to-llm-message.ts`
- `packages/core/src/session/thinking-signature.ts`
- `packages/core/src/session/media-limit.ts`
- `packages/core/src/session/asset.ts`
- `packages/core/src/session/blob.ts`
- `packages/core/src/session/hook-message.ts`
- `packages/core/src/session/synthetic.ts`

## 相关

- [V2 Provider 回合](../../spine/v2-provider-turn.md)
- [历史选择与存储](./history-selection.md)
- [LLM 流式事件发布](./llm-event-publisher.md)
- [上下文与指令发现](./context-instructions.md)
- [Inbox、Doorbell 与 Prompt 准入](./inbox.md)
- [Projector](./projector.md)
- [LLM Schema](../model-layer/llm-schema.md)
- [插件系统](../server/plugin-system.md)
- [数据库 Schema 参考](../../reference/db-schema.md)
- [事件清单参考](../../reference/events.md)
