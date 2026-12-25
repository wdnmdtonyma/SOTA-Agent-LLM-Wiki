---
id: tui.prompt
title: Prompt 输入器、自动补全、历史与暂存
kind: subsystem
tier: T2
v: na
source:
  - packages/tui/src/component/prompt/index.tsx
  - packages/tui/src/component/prompt/autocomplete.tsx
  - packages/tui/src/component/prompt/draft-stash.ts
  - packages/tui/src/prompt/history.tsx
  - packages/tui/src/prompt/stash.tsx
  - packages/tui/src/prompt/frecency.tsx
  - packages/tui/src/prompt/mention.ts
  - packages/tui/src/prompt/parse.ts
  - packages/tui/src/prompt/restore.ts
symbols: [Prompt, PromptRef, PromptInterruptStatus, Autocomplete, AutocompleteRef, takeDraft, saveDraft, appendToSessionPrompt, clearRestoredSessionPrompt, usePromptHistory, persistablePrompt, usePromptStash, MAX_STASH_ENTRIES, useFrecency, MAX_FRECENCY_ENTRIES, realignPromptMentions, typedSkillMentions, parseSlashHead]
related: [tui.architecture, tui.home-screen, tui.session-screen, tui.keybindings, tui.dialog-kit, tui.cli-rs]
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> `Prompt`（`packages/tui/src/component/prompt/index.tsx`，`2,260` 行）是首页与会话页共用的多模态输入器，支持普通/Shell 双模式、`@` 引用 / `/` 命令 / 目录参数三种自动补全、基于 extmark 的 chip 提及、媒体附件、跨标签页草稿留存、与 Rust 客户端共享锁文件的 `prompt-stash.jsonl` 暂存及 `frecency.jsonl` 排序 [E: packages/tui/src/component/prompt/index.tsx:108] [E: packages/tui/src/component/prompt/autocomplete.tsx:55] [E: packages/tui/src/prompt/stash.tsx:60]。

## 能回答的问题

- `Prompt` 与 `Autocomplete` 如何协作支持 `@` 引用、`/` 斜杠命令与目录参数补全？
- 为何提及（mention）和粘贴块范围需要按终端显示列宽（`measureEditText`）而非 JS 字符串下标追踪？
- 切换会话标签或执行 undo/revert 时，内存草稿（`draft-stash.ts`）如何防止输入丢失并支持 redo 精确撤回？
- 提示历史（`prompt-history.jsonl`）与暂存（`prompt-stash.jsonl`）为何绝不内联保存图片/视频字节？
- `frecency.jsonl` 如何为文件补全打分与淘汰？

## 职责边界

- **所属层**：客户端输入编辑与本地草稿/历史管理层（`v: na`）。提交后的服务端 inbox 入队与投递语义见 [tui.sync-store](./sync-store.md)。
- **跨包协作**：`Prompt` 组件同时挂载 `<Slot path="prompt.footer" />` 族槽位（默认由 `opencode.prompt.footer` 填充），并通过 `PromptRef` 暴露给 `Home`、`SessionFrame` 与 `App` 的 `app.exit` 空输入守卫 [E: packages/tui/src/component/prompt/index.tsx:118] [E: packages/tui/src/app.tsx:1395]。

## 关键文件

| 文件 | 角色 |
| --- | --- |
| `packages/tui/src/component/prompt/index.tsx` | 2,260 行主输入器：`Prompt`、`PromptRef`、`PromptInterruptStatus`、粘贴摘要与提交调度 [E: packages/tui/src/component/prompt/index.tsx:108] |
| `packages/tui/src/component/prompt/autocomplete.tsx` | 1,166 行弹窗补全：`false | "reference" | "command" | "directory"`、位置轮询（50ms）与破坏性命令二次确认 [E: packages/tui/src/component/prompt/autocomplete.tsx:55] |
| `packages/tui/src/component/prompt/draft-stash.ts` | 92 行按标签页隔离的内存草稿与 undo/revert 回填追踪 [E: packages/tui/src/component/prompt/draft-stash.ts:8] |
| `packages/tui/src/prompt/history.tsx` | 357 行：`PromptInfo` 类型、`appendPrompt()`/`removePrompt()` 范围平移、`persistablePrompt()` 与 `usePromptHistory()` [E: packages/tui/src/prompt/history.tsx:31] [E: packages/tui/src/prompt/history.tsx:327] |
| `packages/tui/src/prompt/stash.tsx` | 121 行 `PromptStashProvider`：`Flock` 锁保护的 `prompt-stash.jsonl`（上限 `50` 条）与文件监听 [E: packages/tui/src/prompt/stash.tsx:18] |
| `packages/tui/src/prompt/frecency.tsx` | 80 行 `FrecencyProvider`：`frecency.jsonl`（上限 `1000` 条）与衰减公式 [E: packages/tui/src/prompt/frecency.tsx:10] |
| `packages/tui/src/prompt/mention.ts` | `realignPromptMentions()`、`realignPromptInputMentions()`、`promptMentionsToCells()`、`typedSkillMentions()`、`expandPromptInputPastedText()` [E: packages/tui/src/prompt/mention.ts:20] |
| `packages/tui/src/prompt/parse.ts` | `parseFileLineRange()`、`stripFileLineRange()` 与 `parseSlashHead()` [E: packages/tui/src/prompt/parse.ts:1] |
| `packages/tui/src/prompt/restore.ts` | `usePromptRestore()` 协调撤销/回滚后提示恢复 [E: packages/tui/src/prompt/restore.ts:16] |

## 数据模型

### `PromptInfo` 与 `PromptRef`

```ts
export type PromptInfo = Types.DeepMutable<Pick<PromptInput.Prompt, "text" | "agents" | "skills">> & {
  files?: PromptFile[]
  pasted: PastedText[]
  mode?: "normal" | "shell"
}
```

- `PromptFile` 在协议 `FileAttachment` 上额外附加两个仅留存在 TUI 内的字段：`path`（本地粘贴附件路径）与 `server`（服务端文件来源 URL 的 `origin`，旧记录为 `""`）[E: packages/tui/src/prompt/history.tsx:29]。
- `ChipData` 存储在 OpenTUI textarea 的 extmark 上，保证撤销（undo）恢复 chip 时保留其关联的 `file`/`agent`/`skill` 元数据 [E: packages/tui/src/prompt/history.tsx:43]。
- `DRAFT_RETENTION_MIN_CHARS = 20` [E: packages/tui/src/component/prompt/index.tsx:130]。

### 持久化文件（位于 `<state>`）

| 文件 | 上限 | 并发与格式 |
| --- | --- | --- |
| `prompt-history.jsonl` | 视读取/裁剪策略 | JSONL 追加历史；媒体字节落盘到 `<state>/prompt-media/` [E: packages/tui/src/prompt/history.tsx:138] |
| `prompt-stash.jsonl` | `MAX_STASH_ENTRIES = 50` | 使用 `Flock.withLock(..., { dir: path.join(paths.state, "locks") })`，与 Rust TUI 共用同一锁键和锁目录；写前重读磁盘，绝不直接回写内存缓存 [E: packages/tui/src/prompt/stash.tsx:18] [E: packages/tui/src/prompt/stash.tsx:60] |
| `frecency.jsonl` | `MAX_FRECENCY_ENTRIES = 1000` | 按绝对路径记录 `{ frequency, lastOpen }`，权重公式 `frequency / (1 + (now - lastOpen) / 86400000)` [E: packages/tui/src/prompt/frecency.tsx:10] |

## 控制流

### 1. 自动补全（`Autocomplete`）

- 弹出时通过 `keymap.mode.push("autocomplete")` 抢占 `up`/`down`/`tab`/`return`/`escape` 按键并在关闭时自动弹出模式 [E: packages/tui/src/component/prompt/autocomplete.tsx:133]。
- 每 `50ms` 轮询锚点 `<box>` 的 `{ x, y, width }`，防止窗口变化或上方提示换行导致浮层错位 [E: packages/tui/src/component/prompt/autocomplete.tsx:140]。
- `visible` 为四态：`false`、`"reference"`（`@` 文件/目录/Agent/Skill 补全）、`"command"`（`/` 命令补全）、`"directory"`（命令参数目录补全）[E: packages/tui/src/component/prompt/autocomplete.tsx:55]。
- `AutocompleteOption` 支持 `destructive: { id, confirm, run }` 字段实现破坏性命令的两步确认，以及 `queueable` 标记 [E: packages/tui/src/component/prompt/autocomplete.tsx:71]。

### 2. 草稿暂存与 Undo/Redo 精确撤回

- **跨重挂草稿**：`saveDraft(sessionID, { prompt, cursor })` 与消费型 `takeDraft(sessionID)`（取后即删，防止陈旧副本覆盖新输入）保存在模块级 `byTab` Map [E: packages/tui/src/component/prompt/draft-stash.ts:10]。
- **撤销/回滚回填**：`appendToSessionPrompt()` 在异步 `undo`/`revert` 返回后，若目标会话的 composer 仍挂载则直接追加并切回 `"normal"` 模式，否则写回 `byTab` 草稿；除非传入 `{ redoable: false }`，否则记录追加偏移量 `at` 到 `restored` Map [E: packages/tui/src/component/prompt/draft-stash.ts:42]。
- **Redo 撤回**：`clearRestoredSessionPrompt()` 从后向前调用 `removePrompt()`，只移除先前自动回填的文本与区间重叠的 chip/粘贴块，保留用户后续新敲的内容 [E: packages/tui/src/component/prompt/draft-stash.ts:77] [E: packages/tui/src/prompt/history.tsx:84]。

### 3. 媒体剥离与重排

`persistablePrompt()` 在写入历史或 stash 前剥离内联 `data:(video|image)/...;base64,` 载荷，保留本地 `file://` URI 或将字节持久化至 `<state>/prompt-media/`；服务端文件额外记下 `server` origin，防止跨服务器回忆时串读另一台机器的路径 [E: packages/tui/src/prompt/history.tsx:150]。

## 设计动机与权衡

- **按列宽而非 UTF-16 下标记录区间**：OpenTUI textarea 的 extmark 与提及范围使用显示列宽（`measureEditText(text, { widthMethod })`）；`appendPrompt()` 与 `removePrompt()` 统一用列宽平移，避免 CJK/emoji 字符导致提及高亮偏移 [E: packages/tui/src/prompt/history.tsx:52] [E: packages/tui/src/prompt/mention.ts:89]。
- **双客户端共享锁**：`prompt-stash.jsonl` 的锁目录 `<state>/locks` 与 Rust `opencode-native`（`crates/local/src/lock.rs`）字节级兼容，多终端与 TS/RS 混用时不会互相覆盖暂存条 [E: packages/tui/src/prompt/stash.tsx:60]。

## Gotcha

- `appendToSessionPrompt()` 必须在调用 `composer.set()` 之前读取 `before.text.length`，因为 Solid store 写入会原地合并到 `composer.current` 代理所指向的对象 [E: packages/tui/src/component/prompt/draft-stash.ts:57]。
- `PromptStashProvider` 监听 `paths.state` 目录变更时按文件名过滤 `prompt-stash.jsonl`，并通过串行 promise 链 `pending` 序列化磁盘读取与更新 [E: packages/tui/src/prompt/stash.tsx:87]。
- `parseFrecency()` 启动重读后会立即按最新 1,000 条覆盖回写 `frecency.jsonl`，起到离线日志压缩作用 [E: packages/tui/src/prompt/frecency.tsx:41]。

## Sources

- `packages/tui/src/component/prompt/index.tsx`
- `packages/tui/src/component/prompt/autocomplete.tsx`
- `packages/tui/src/component/prompt/draft-stash.ts`
- `packages/tui/src/prompt/history.tsx`
- `packages/tui/src/prompt/stash.tsx`
- `packages/tui/src/prompt/frecency.tsx`
- `packages/tui/src/prompt/mention.ts`
- `packages/tui/src/prompt/parse.ts`
- `packages/tui/src/prompt/restore.ts`
- `packages/tui/src/app.tsx`

## 相关

- [tui.architecture](./architecture.md)
- [tui.home-screen](./home-screen.md)
- [tui.session-screen](./session-screen.md)
- [tui.keybindings](./keybindings.md)
- [tui.dialog-kit](./dialog-kit.md)
- [tui.cli-rs](./cli-rs.md)
