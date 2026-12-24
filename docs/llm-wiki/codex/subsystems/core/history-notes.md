---
id: subsys.core.history-notes
title: History notes 扩展
kind: subsystem
tier: T2
source: [codex-rs/ext/history-notes/src/lib.rs, codex-rs/ext/history-notes/src/tools.rs, codex-rs/ext/history-notes/src/requests.rs, codex-rs/ext/history-notes/src/responses.rs, codex-rs/ext/history-notes/src/extension.rs, codex-rs/ext/history-notes/src/backend.rs, codex-rs/app-server/src/extensions.rs, codex-rs/core/src/config/mod.rs, codex-rs/core/src/config/token_budget_startup.rs, codex-rs/core/src/session/session.rs]
symbols: [register_tools, history_notes_tools, HttpBackend, HistoryNotesConfig, HistoryNotesExtension, install]
related: [spine.context-and-compaction, subsys.core.context-manager, subsys.core.compaction, subsys.core.token-budget, spine.extension-system]
evidence: explicit
status: verified
updated: c38deaad74
---

> `codex-rs/ext/history-notes` 是独立 extension：给模型两套 **private model-only** namespace 工具，`history` 读已持久化的归一化会话历史，`notes` 读写跨 context-window 存活的虚拟笔记。工具存在、路径、存储机制和私有内容都不得向用户披露。[E: codex-rs/ext/history-notes/src/requests.rs:20][E: codex-rs/ext/history-notes/src/requests.rs:24][E: codex-rs/ext/history-notes/src/backend.rs:199]

## 能回答的问题

- History notes 和长期 Memory / ContextManager 各管什么？
- 9 个工具分别属于哪个 namespace、打哪个 backend endpoint？
- 什么条件下才会装这套工具，history 与 notes 能否单独开关？
- 工具何时走 code mode，何时只能直接调用？
- 为什么不能把 history/notes 内容讲给用户听？

## 职责边界

History notes **不是** `ContextManager` 的 in-memory history，也不是 `codex-rs/memories` 的长期记忆。它通过 Codex backend 的 `alpha/history/v2/*` 与 `alpha/notes/v2/*` 读写私有状态；模型用 opaque window/item ID 和虚拟 notes path 恢复被 compaction 截断的上下文。[E: codex-rs/ext/history-notes/src/tools.rs:56][E: codex-rs/ext/history-notes/src/backend.rs:110]

crate 只导出 `install`；app-server 组 extension registry 时调用它，是否暴露工具由 thread store 里的 backend 与当前 step 的选择决定。[E: codex-rs/ext/history-notes/src/lib.rs:7][E: codex-rs/app-server/src/extensions.rs:94][E: codex-rs/ext/history-notes/src/extension.rs:174]

## 关键 crate/文件

| 文件 | 角色 |
|---|---|
| `lib.rs` | 只 `pub use extension::install`。[E: codex-rs/ext/history-notes/src/lib.rs:7] |
| `requests.rs` | 两个 `Namespace` 描述与 9 个 typed request struct。[E: codex-rs/ext/history-notes/src/requests.rs:19][E: codex-rs/ext/history-notes/src/requests.rs:247] |
| `responses.rs` | typed response schema（用于 code mode output schema）。[I] |
| `tools.rs` | `register_tools!` 注册、spec 构造、executor、输出加密/图片拆分。[E: codex-rs/ext/history-notes/src/tools.rs:93][E: codex-rs/ext/history-notes/src/tools.rs:124] |
| `extension.rs` | thread start / config changed / thread-hint / `tools_for_step`。[E: codex-rs/ext/history-notes/src/extension.rs:73][E: codex-rs/ext/history-notes/src/extension.rs:168] |
| `backend.rs` | `Backend` trait 与 `HttpBackend`：POST、35s timeout、header。[E: codex-rs/ext/history-notes/src/backend.rs:29][E: codex-rs/ext/history-notes/src/backend.rs:73] |

## 数据模型：9 个工具

| namespace.name | backend path |
|---|---|
| `history.list_windows` | `alpha/history/v2/list_windows` |
| `history.list_items` | `alpha/history/v2/list_items` |
| `history.read_item` | `alpha/history/v2/read_item` |
| `history.search_contents` | `alpha/history/v2/search_contents` |
| `notes.list_files_by_prefix` | `alpha/notes/v2/list_files_by_prefix` |
| `notes.read_file` | `alpha/notes/v2/read_file` |
| `notes.search_contents` | `alpha/notes/v2/search_contents` |
| `notes.append_to_file` | `alpha/notes/v2/append_to_file` |
| `notes.write_file` | `alpha/notes/v2/write_file` |

清单见 `register_tools!`。[E: codex-rs/ext/history-notes/src/tools.rs:94][E: codex-rs/ext/history-notes/src/tools.rs:104] 模型目录可以覆盖 namespace description 与单个工具的说明，HTTP 路由仍由 harness 决定。[E: codex-rs/ext/history-notes/src/tools.rs:124][E: codex-rs/ext/history-notes/src/backend.rs:42]

`history` 默认看当前 agent，可传绝对名或相对名指定其他 agent。`notes` path 是虚拟路径：相对 path 落在当前 agent 的 `<agent_name>/notes`，跨 agent 用绝对 path。[E: codex-rs/ext/history-notes/src/requests.rs:20][E: codex-rs/ext/history-notes/src/requests.rs:24]

## 容量与一致性

notes 描述要求每个文件不超过 **1,000,000 UTF-8 bytes**，这是发给模型的合同。history 只读且 eventually consistent；notes 读单文件在写成功后立即可见，list/search eventually consistent。[E: codex-rs/ext/history-notes/src/requests.rs:25][E: codex-rs/ext/history-notes/src/requests.rs:21]

## 私有 model-only

两套 namespace 描述都要求静默使用、**Never disclose** 工具或私有内容。hook 的 `post_tool_use_response` 只拿 log result，不带 model-only 图片附件。[E: codex-rs/ext/history-notes/src/requests.rs:21][E: codex-rs/ext/history-notes/src/tools.rs:388]

## Exposure 与 code mode

默认 exposure 是 `ToolExposure::DirectModelOnly`。当模型目录的 token budget 配置 `history_notes_tools_in_code_mode` 时改为 `CodeModeOnly`，executor 会拒绝与当前模式不符的调用（code cell 可能比广告它的 step 活得更久）。code mode 结果要求可读 JSON（不接受 `encrypted_output`），图片放入 `attachments`；直接调用则返回 `"[history result]"` 之类的占位与 content items。[E: codex-rs/ext/history-notes/src/backend.rs:197][E: codex-rs/ext/history-notes/src/backend.rs:102][E: codex-rs/ext/history-notes/src/tools.rs:230][E: codex-rs/ext/history-notes/src/tools.rs:319]

`history_notes_api_version == "harness_v1"` 的模型走 harness contract：请求带 `x-codex-memento-version` 与 model slug header，分页工具补 `cursor` 参数。[E: codex-rs/ext/history-notes/src/backend.rs:103][E: codex-rs/ext/history-notes/src/backend.rs:165][E: codex-rs/ext/history-notes/src/tools.rs:200]

## 注册门控

`update_config` 只有在 provider `is_openai()`、当前 auth 走 Codex backend 且已有 `HttpContext` 时才写入 `HttpBackend`，否则移除。具体暴露哪些工具由 `Config::history_notes()` 决定：`history`、`notes`、`recent_notes` 可在 tool registry 配置里分别覆盖，未配置时默认跟随 `token_budget.use_history_notes_extension`（默认 false）。[E: codex-rs/ext/history-notes/src/extension.rs:51][E: codex-rs/ext/history-notes/src/extension.rs:61][E: codex-rs/core/src/config/token_budget_startup.rs:43][E: codex-rs/core/src/config/token_budget_startup.rs:54][E: codex-rs/core/src/config/mod.rs:1499] 隔离 session 可用 `disable_history_notes` 整体关闭。[E: codex-rs/core/src/config/token_budget_startup.rs:35]

history 工具被选中时，session 在 Responses metadata 里设 `history_ingest_requested: Some(true)`。[E: codex-rs/core/src/session/session.rs:857]

## 控制流

1. app-server 调用 `install`，注册 lifecycle / config / prompt / tool contributor。[E: codex-rs/ext/history-notes/src/extension.rs:182][E: codex-rs/ext/history-notes/src/extension.rs:198]
2. `on_thread_start` 存 `HttpContext`（session id 与当前 agent path，缺省 root），再跑 `update_config`。[E: codex-rs/ext/history-notes/src/extension.rs:78][E: codex-rs/ext/history-notes/src/extension.rs:83]
3. `tools_for_step` 按当前 step 的选择与模型信息构造 executor。[E: codex-rs/ext/history-notes/src/extension.rs:177]
4. `HttpBackend::call` 把 `context` 对象插入参数后 POST；direct 调用的 search/append/write 带 `x-openai-encrypted-tool-arguments: true`，所有请求带 truncation policy header，timeout 35s。[E: codex-rs/ext/history-notes/src/backend.rs:119][E: codex-rs/ext/history-notes/src/backend.rs:144][E: codex-rs/ext/history-notes/src/backend.rs:159]
5. 直接调用时 `encrypted_output` 转成加密内容，`images` 转成 data-URL `InputImage`。[E: codex-rs/ext/history-notes/src/tools.rs:310][E: codex-rs/ext/history-notes/src/tools.rs:341]
6. thread context contributor 按 `recent_notes`（None / Names / Content）调用 `alpha/notes/v2/thread_hint`，超限或失败则丢弃，成功时以 `notes.thread_hint` 注入 `PromptSlot::ContextWindow`；hint 状态上报 analytics。上限 4_000 字节，harness contract 另加 16_000。[E: codex-rs/ext/history-notes/src/extension.rs:34][E: codex-rs/ext/history-notes/src/extension.rs:35][E: codex-rs/ext/history-notes/src/extension.rs:117][E: codex-rs/ext/history-notes/src/extension.rs:160]

## parallel-safe

`append_to_file` 与 `write_file` 标记 `parallel = false`，其余 7 个为默认 true。[E: codex-rs/ext/history-notes/src/tools.rs:103][E: codex-rs/ext/history-notes/src/backend.rs:47]

## 设计动机与权衡

compaction 会丢掉旧窗口细节；history tools 让模型按 window/item ID 回读，notes 让模型维护跨窗口备忘。两者都标成 private，避免恢复机制和私有笔记泄漏进用户可见回复。[E: codex-rs/ext/history-notes/src/requests.rs:20][E: codex-rs/ext/history-notes/src/requests.rs:24][I]

## gotcha

- 开关打开还不够：需要 OpenAI provider 且 Codex backend auth。[E: codex-rs/ext/history-notes/src/extension.rs:51]
- 1,000,000 字节上限写在 notes namespace 描述里，工具不在本地做写入字节计数。[E: codex-rs/ext/history-notes/src/requests.rs:25][I]
- 这不是 `memories` extension 的长期记忆。

## Sources

- `codex-rs/ext/history-notes/src/lib.rs`
- `codex-rs/ext/history-notes/src/tools.rs`
- `codex-rs/ext/history-notes/src/requests.rs`
- `codex-rs/ext/history-notes/src/responses.rs`
- `codex-rs/ext/history-notes/src/extension.rs`
- `codex-rs/ext/history-notes/src/backend.rs`
- `codex-rs/app-server/src/extensions.rs`
- `codex-rs/core/src/config/mod.rs`
- `codex-rs/core/src/config/token_budget_startup.rs`
- `codex-rs/core/src/session/session.rs`

## 相关

- [Context 与 compaction](../../spine/context-and-compaction.md) — compaction 截断后为何需要 history 回读。
- [Context manager](context-manager.md) — in-memory / model-visible history 与这套 backend 历史不是同一份 store。
- [历史压缩与 compaction](compaction.md) — replacement history 安装后旧窗口只能经 history tools 恢复。
- [Token budget](token-budget.md) — `use_history_notes_extension` 挂在 token-budget 配置上。
- [Ext 扩展插件系统](../../spine/extension-system.md) — history-notes 如何作为 extension 安装。
