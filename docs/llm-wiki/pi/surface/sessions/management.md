---
id: surface.sessions.management
title: 会话管理(fork/tree/clone/resume)
kind: surface
tier: T1
pkg: coding-agent
source:
 - packages/coding-agent/src/core/session-manager.ts
 - packages/coding-agent/src/core/session-export.ts
 - packages/coding-agent/src/modes/interactive/session-share.ts
 - packages/coding-agent/src/modes/interactive/program-resume-reporter.ts
 - packages/coding-agent/src/main.ts
 - packages/coding-agent/src/core/settings-schema.ts
 - packages/coding-agent/src/core/settings-defaults.ts
 - packages/coding-agent/docs/sessions.md
 - packages/coding-agent/src/cli/session-picker.ts
 - packages/coding-agent/test/export-jsonl-share.test.ts
 - packages/coding-agent/CHANGELOG.md
 - packages/tui/src/program-resume.ts
symbols:
 - SessionManager
 - fork
 - clone
 - navigateTree
 - exportSessionToJsonl
 - exportSessionForShare
 - shareSession
 - ContextEditEntry
 - appendContextEdit
related:
 - spine.session-state-model
 - subsys.coding-agent.session-manager
 - ref.coding-agent.session-format
 - subsys.coding-agent.usage-accounting
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 会话管理面是 pi-coding-agent 暴露给用户的 session lifecycle：自动保存 JSONL 会话、浏览并恢复历史会话、在同一 session tree 内移动 active leaf，以及把已有路径复制到新的 session 文件继续工作。磁盘权威是 `SessionManager`。

## 能回答的问题

- `pi --continue`、`pi --resume`、`--session <path|id>`、`--fork <path|id>`、`--no-session`、`--name` 在用户文档中分别代表什么入口?
- `/resume` 的 picker 能做哪些用户可见操作?
- `/tree`、`/fork`、`/clone` 的用户语义差异是什么：同一文件内继续，还是新文件继续?
- `/share` 与 `/export` 分别写出什么? Radius 与 gh gist 谁先谁后?
- `exportSessionForShare()` 为什么要追加 `customType: "pi.share"`?
- `SessionManager` 如何用 `id` / `parentId` / `leafId` 表达树和 active branch?
- 新建 session、branched session、cross-project fork 如何记录 `parentSession`?
- 新 session 文件为什么在第一条 user/assistant 消息之前不落盘?
- `ContextEditEntry` 怎样改未来 provider context 而不改 raw history?
- session display name 在文件里如何持久化和读取?

## 用户入口

用户文档把 session 存储描述为自动保存（除非 `--no-session`），默认按 working directory 组织到 `~/.pi/agent/sessions/`。[E: packages/coding-agent/docs/sessions.md:7] [E: packages/coding-agent/docs/sessions.md:66] 启动入口：`pi --continue` 打开当前 cwd 最近 session，`pi --resume` 打开 session picker。[E: packages/coding-agent/docs/sessions.md:10] [E: packages/coding-agent/docs/sessions.md:14] 交互里 `/resume` 打开同一个 picker，`/new` 开始新 session。[E: packages/coding-agent/docs/sessions.md:14] 每个 session 固定记录创建时的 working directory；`--resume`/`/resume`/`--session`/`/import` 在 session 原工作目录运行，`--continue` 与 `--fork`（或跨目录 `--session` 选择 fork）在当前目录运行。若原工作目录已不存在（例如项目文件夹被重命名或删除），交互模式提供 **Continue**（临时在当前目录运行、不落盘）、**Fork**（复制为当前目录新 session）和 **Cancel**，非交互模式直接报错退出。[E: packages/coding-agent/docs/sessions.md:16] [E: packages/coding-agent/docs/sessions.md:20] [E: packages/coding-agent/docs/sessions.md:21] [E: packages/coding-agent/docs/sessions.md:22] [E: packages/coding-agent/docs/sessions.md:24] [E: packages/coding-agent/docs/sessions.md:26] [E: packages/coding-agent/docs/sessions.md:27] [E: packages/coding-agent/docs/sessions.md:28] [E: packages/coding-agent/docs/sessions.md:30] `/name` 或 `--name` 设置 display name；`/session` 用来核对当前 session file、ID、message count、token usage 和 cost。[E: packages/coding-agent/docs/sessions.md:32] `--no-session` 是 ephemeral run，退出后不能 resume。[E: packages/coding-agent/docs/sessions.md:70] 另可用 `--session-dir`、`PI_CODING_AGENT_SESSION_DIR` 或 `sessionDir` setting 改存储位置，CLI 选项优先；未指定这些覆盖时，按路径打开或跨目录打开的 session 仍把 `/new`、`/fork`、`/clone` 的新会话保存到该 session 自身 cwd 的默认目录。[E: packages/coding-agent/docs/sessions.md:66] [E: packages/coding-agent/docs/sessions.md:68]

交互命令表把 `/tree`、`/fork`、`/clone` 列为 branch 动作：`/tree` 在当前 session file 内移动，`/fork` 从 earlier user message 创建新 session，`/clone` 把 active branch 复制到新 session。[E: packages/coding-agent/docs/sessions.md:42] [E: packages/coding-agent/docs/sessions.md:43] [E: packages/coding-agent/docs/sessions.md:44] `/export` 写出 HTML 或 JSONL；`/share` 上传并给出 viewer link，默认（`sessionShareDestination: "auto"`）有 Radius authentication 时走 Radius artifact，否则 private GitHub gist，也可设为 `"gist"` 或 `"radius"` 强制目标。[E: packages/coding-agent/docs/sessions.md:74] [E: packages/coding-agent/src/core/settings-defaults.ts:6] [E: packages/coding-agent/src/core/settings-schema.ts:260] CLI 参数互斥、`--session` path-vs-id 解析和 slash command handler dispatch 不在本节点 index source 内，因此这里只记录文档暴露的入口语义。[U]

## 存储模型与 resume 索引

`SessionHeader` 是文件级 header，包含 `type: "session"`、可选 `version`、`id`、`timestamp`、`cwd` 和可选 `parentSession`。[E: packages/coding-agent/src/core/session-manager.ts:43] [E: packages/coding-agent/src/core/session-manager.ts:49] `SessionEntryBase` 为非 header entry 提供 `type`、`id`、`parentId`、`timestamp`，而 `SessionEntry` union 覆盖 message、thinking/model change、usage、compaction、branch summary、custom/custom_message、`context_edit`、label、session_info 等 tree entry。[E: packages/coding-agent/src/core/session-manager.ts:57] [E: packages/coding-agent/src/core/session-manager.ts:175] [E: packages/coding-agent/src/core/session-manager.ts:183] [E: packages/coding-agent/src/core/session-manager.ts:192]

新 persist session **不会**在 `SessionManager.create()` 时立刻写文件。`_persist()` 在 `flushed === false` 时先调 `_hasConversation()`：只有存在 `type:"message"` 且 role 为 `user` 或 `assistant` 的 entry 才 `openSync(..., "wx")` 把已累积的 entries 一次写出；仅有 model/thinking/system setup 的打开-关闭不会留下文件。从 user 消息开始（而不是等第一条 assistant reply）是为了第一轮没完成时仍把 prompt 留在盘上（#10000）。[E: packages/coding-agent/src/core/session-manager.ts:1196] [E: packages/coding-agent/src/core/session-manager.ts:1198] [E: packages/coding-agent/src/core/session-manager.ts:1206] [E: packages/coding-agent/src/core/session-manager.ts:1208] [E: packages/coding-agent/CHANGELOG.md:1148] `createBranchedSession()` 复用同一规则：抽出的 path 已有 conversation 才立刻 `_rewriteFile()`，否则 `flushed = false` 等后续 `_persist()`。[E: packages/coding-agent/src/core/session-manager.ts:1769] [E: packages/coding-agent/src/core/session-manager.ts:1770] [E: packages/coding-agent/src/core/session-manager.ts:1773]

`ContextEditEntry` 是 append-only 的 model-context 编辑：`targetId` 指向当前 branch 上一条可编辑 entry，`replacement: null` 从未来 provider context 省略该条，非 null 只替换 content，不改 raw history / UI history / 已记账 usage。可编辑目标是 `custom_message` 或 role 为 user/assistant/toolResult 的 `message`；`buildSessionProjection()` 对每个 target 只应用最新一条 edit（单条投影辅助函数 `projectContextEntry()` 已导出）。[E: packages/coding-agent/src/core/session-manager.ts:175] [E: packages/coding-agent/src/core/session-manager.ts:179] [E: packages/coding-agent/src/core/session-manager.ts:1410] [E: packages/coding-agent/src/core/session-manager.ts:1424] [E: packages/coding-agent/src/core/session-manager.ts:1438] [E: packages/coding-agent/src/core/session-manager.ts:522] [E: packages/coding-agent/src/core/session-manager.ts:546] [E: packages/coding-agent/src/core/session-manager.ts:584] `buildSessionContext()` 只是这份 projection 的 messages/thinking/model 视图，`SessionManager` 是 canonical。[E: packages/coding-agent/src/core/session-manager.ts:579] [E: packages/coding-agent/src/core/session-manager.ts:1547]

`SessionManager` 内部维护 `fileEntries`、`byId`、label maps、`sessionNameCache`（避免 footer 每帧全量反扫）和 `leafId`；`_appendEntry()` 在 `_persist()` 失败时回滚内存状态（`pop`、`sessionNameCache` 置空、`byId.delete`、恢复 `previousLeafId`）。[E: packages/coding-agent/src/core/session-manager.ts:1007] [E: packages/coding-agent/src/core/session-manager.ts:1009] [E: packages/coding-agent/src/core/session-manager.ts:1013] [E: packages/coding-agent/src/core/session-manager.ts:1223] [E: packages/coding-agent/src/core/session-manager.ts:1227] [E: packages/coding-agent/src/core/session-manager.ts:1232] [E: packages/coding-agent/src/core/session-manager.ts:1361] `SessionManager.open(path, sessionDir?, cwdOverride?)` 不传 `sessionDir` 时，新会话目录落在 session 自身 cwd 的默认目录（`~/.pi/agent/sessions/<encoded-cwd>/`），而不再取所打开文件的父目录；`getCustomSessionDir()` 返回显式自定义目录（或 `undefined`），`usesDefaultSessionDir()` 改为检查 `this.customSessionDir === undefined`。[E: packages/coding-agent/src/core/session-manager.ts:1028] [E: packages/coding-agent/src/core/session-manager.ts:1030] [E: packages/coding-agent/src/core/session-manager.ts:1168] [E: packages/coding-agent/src/core/session-manager.ts:1173] [E: packages/coding-agent/src/core/session-manager.ts:1178] [E: packages/coding-agent/src/core/session-manager.ts:1833] `appendMessage()`、`appendThinkingLevelChange()`、`appendModelChange()`、`appendCompaction()` 等 append 方法都把新 entry 的 `parentId` 设为当前 `leafId`，然后 `_appendEntry()` 将 `leafId` 前移到新 entry。[E: packages/coding-agent/src/core/session-manager.ts:1247] [E: packages/coding-agent/src/core/session-manager.ts:1251] [E: packages/coding-agent/src/core/session-manager.ts:1260] [E: packages/coding-agent/src/core/session-manager.ts:1318] [E: packages/coding-agent/src/core/session-manager.ts:1222] [E: packages/coding-agent/src/core/session-manager.ts:1226]

`buildSessionContext()` 委托 `buildSessionProjection()`：先沿 leaf 走到 root 选 path，再对每条 source entry 套最新 `context_edit`，最后扁平化 `messages`。session 文件可以保存多条分支，当前上下文来自 active leaf path 的投影，不是 raw `fileEntries`。[E: packages/coding-agent/src/core/session-manager.ts:546] [E: packages/coding-agent/src/core/session-manager.ts:554] [E: packages/coding-agent/src/core/session-manager.ts:579] [E: packages/coding-agent/src/core/session-manager.ts:1547]

默认 session 目录由 cwd 编码成 `--<resolved-cwd-with-separators-replaced>--`，放在 agent dir 的 `sessions` 子目录下；`getDefaultSessionDir()` 会在目录不存在时创建它。[E: packages/coding-agent/src/core/session-manager.ts:592] [E: packages/coding-agent/src/core/session-manager.ts:595] [E: packages/coding-agent/src/core/session-manager.ts:599] `SessionManager.list(cwd, sessionDir?)` 从目录读 `.jsonl`，构造 `SessionInfo`，必要时按 cwd 过滤，并按 `modified` 新到旧排序；`SessionManager.listAll()` 默认扫描 `getSessionsDir()` 下各 project 子目录，收集 `.jsonl` 后同样按 `modified` 新到旧排序。[E: packages/coding-agent/src/core/session-manager.ts:1953] [E: packages/coding-agent/src/core/session-manager.ts:1907] [E: packages/coding-agent/src/core/session-manager.ts:1967] [E: packages/coding-agent/src/core/session-manager.ts:2002] [E: packages/coding-agent/src/core/session-manager.ts:2006]

`buildSessionInfo()` 读取 header、message count、first user message、全文搜索文本、latest `session_info` name、`parentSessionPath` 和 created/modified 时间；这些字段是 resume 列表、搜索、命名显示和 threaded 展示可用的数据基础。[E: packages/coding-agent/src/core/session-manager.ts:804] [E: packages/coding-agent/src/core/session-manager.ts:836] [E: packages/coding-agent/src/core/session-manager.ts:855] [E: packages/coding-agent/src/core/session-manager.ts:871] [E: packages/coding-agent/src/core/session-manager.ts:883] [I]

## `/resume` 与 session picker

用户文档说明 `/resume` 会为当前 project 打开 interactive session picker，`pi --resume` 在启动时打开同一个 picker。[E: packages/coding-agent/docs/sessions.md:14] picker 的可见能力包括搜索、rename、delete，以及显示 paths、切换 sort、只看 named sessions；具体快捷键文档指向 keybindings。[E: packages/coding-agent/docs/sessions.md:34]

`selectSession()` 的 index source 只证明 picker 封装层：它接收 current/all 两个 `SessionsLoader`，创建 startup TUI，实例化 `SessionSelectorComponent`，选中或取消时先调用 `stopUi()`（停止 UI 并 `flushStdout()`，避免进程退出前终端模式重置序列丢失 `#12133`）再 resolve path 或 `null`。[E: packages/coding-agent/src/cli/session-picker.ts:16] [E: packages/coding-agent/src/cli/session-picker.ts:21] [E: packages/coding-agent/src/cli/session-picker.ts:27] [E: packages/coding-agent/src/cli/session-picker.ts:29] [E: packages/coding-agent/src/cli/session-picker.ts:32] [E: packages/coding-agent/src/cli/session-picker.ts:38] [E: packages/coding-agent/src/cli/session-picker.ts:44] `SessionSelectorComponent` 内部的 threaded/recent/fuzzy 排序实现、active-session 删除拦截和 rename UI 细节不在本节点 index source 内，本页只把它们作为用户文档级能力或相邻实现边界处理。[U]

## `/tree`:同文件内移动 leaf

用户文档把 `/tree` 定义为在当前 session file 内移动到 earlier point；对照表写明 `/tree` 的 Result 是 Moves within the current session file，而 `/fork` 和 `/clone` 都创建新 session。[E: packages/coding-agent/docs/sessions.md:42] [E: packages/coding-agent/docs/sessions.md:43] [E: packages/coding-agent/docs/sessions.md:44] 选择 user message 会把文本放回 editor；选择 assistant 或其它 entry 则在该点继续、editor 为空。[E: packages/coding-agent/docs/sessions.md:46] 离开一条 branch 时可以附带 LLM 生成的 branch summary。[E: packages/coding-agent/docs/sessions.md:48]

`SessionManager.branch(branchFromId)` 校验目标 entry 存在后只把 `leafId` 移到该 entry；`resetLeaf()` 把 `leafId` 设为 `null`，用于下一次 append 创建新的 root entry。[E: packages/coding-agent/src/core/session-manager.ts:1629] [E: packages/coding-agent/src/core/session-manager.ts:1633] [E: packages/coding-agent/src/core/session-manager.ts:1641] `branchWithSummary(branchFromId, summary, ...)` 先把 `leafId` 设到目标位置，再 append 一个 `branch_summary` entry；该 entry 的 `parentId` 是 `branchFromId`，并记录 `fromId`、`summary`、可选 `details` 和 `fromHook`。[E: packages/coding-agent/src/core/session-manager.ts:1650] [E: packages/coding-agent/src/core/session-manager.ts:1661] [E: packages/coding-agent/src/core/session-manager.ts:1665] [E: packages/coding-agent/src/core/session-manager.ts:1667]

选择 user/custom message 时回填编辑器、选择 non-user entry 时只移动 leaf 的具体 handler 逻辑不在本节点 index source 内；本页只能引用用户文档的 selection behavior，不把 runtime handler 行为标为 `[E]`。[U]

## `/fork` 与 `/clone`:新文件继续

用户文档把 `/fork` 定义为从 previous user message 创建 new session，把 `/clone` 定义为 duplicate current active branch into a new session；两者都产出独立 session file。[E: packages/coding-agent/docs/sessions.md:43] [E: packages/coding-agent/docs/sessions.md:44] `SessionManager.createBranchedSession(leafId)` 是 index source 中可核到的底层文件抽取能力：它取 root-to-leaf path，过滤 label entry 并重新串接 retained path 的 `parentId`，创建新 header，并在持久化模式下让 `parentSession` 指向旧 session file。[E: packages/coding-agent/src/core/session-manager.ts:1682] [E: packages/coding-agent/src/core/session-manager.ts:1692] [E: packages/coding-agent/src/core/session-manager.ts:1715] [E: packages/coding-agent/src/core/session-manager.ts:1725] [E: packages/coding-agent/src/core/session-manager.ts:1731]

`createBranchedSession()` 还会把 path 上已有 label 作为新文件尾部的 label entries 重建；落盘规则与 `_persist()` 相同：抽出的 path 已有 user 或 assistant message 才立刻 `_rewriteFile()`，否则 `flushed = false`。[E: packages/coding-agent/src/core/session-manager.ts:1735] [E: packages/coding-agent/src/core/session-manager.ts:1769] [E: packages/coding-agent/src/core/session-manager.ts:1773] `SessionManager.forkFrom(sourcePath, targetCwd, sessionDir?, options?)` 是跨 project/source file 的文件级 fork：读取 source entries，生成 target cwd 下的新 header，把 `parentSession` 设为 source path，再通过单个 fd（`openSync(..., "wx")`）一次写入 header 与所有非 header entry 并返回新 `SessionManager`。[E: packages/coding-agent/src/core/session-manager.ts:1863] [E: packages/coding-agent/src/core/session-manager.ts:1896] [E: packages/coding-agent/src/core/session-manager.ts:1902] [E: packages/coding-agent/src/core/session-manager.ts:1906] [E: packages/coding-agent/src/core/session-manager.ts:1911] [E: packages/coding-agent/src/core/session-manager.ts:1918]

`/fork` 和 `/clone` 到 `createBranchedSession()` 的 exact interactive/RPC dispatch 不在 index source 中；当前源能直接证明用户文档语义和 `SessionManager` 的新文件抽取/复制能力，不能直接证明每个 UI 命令如何调用底层 API。[U]

## 命名、重命名与 session info

用户文档给出 `/name` 或 `--name` 作为设置 human-readable session name 的入口；named sessions 更容易在 `/resume` 和 `pi --resume` 中找到。[E: packages/coding-agent/docs/sessions.md:32] `appendSessionInfo(name)` 会把换行替换为空格并 trim，再 append `type: "session_info"` entry；`getSessionName()` 从后往前找最新 `session_info`，并把空名视为清除。[E: packages/coding-agent/src/core/session-manager.ts:1347] [E: packages/coding-agent/src/core/session-manager.ts:1348] [E: packages/coding-agent/src/core/session-manager.ts:1354] [E: packages/coding-agent/src/core/session-manager.ts:1361] [E: packages/coding-agent/src/core/session-manager.ts:836] [E: packages/coding-agent/src/core/session-manager.ts:1325]

## `/share` 与 `/export`

`exportSessionToJsonl(sessionManager, outputPath?, createTrailingEntries?)` 写出一份 **current branch** JSONL：新 header（复用当前 session id/cwd、`version: CURRENT_SESSION_VERSION`）、再按 `getBranch()` 顺序复制 entry，并把 `parentId` 重写成从 `null` 起的线性链；可选 `createTrailingEntries(parentId, timestamp)` 接到最后一条之后。[E: packages/coding-agent/src/core/session-export.ts:32] [E: packages/coding-agent/src/core/session-export.ts:14] [E: packages/coding-agent/src/core/session-export.ts:23] [E: packages/coding-agent/src/core/session-export.ts:36] [E: packages/coding-agent/src/core/session-manager.ts:1519] 它不要求 session 文件已落盘。[E: packages/coding-agent/src/core/session-export.ts:43]

`exportSessionForShare()` 在这条 JSONL 末尾追加一条 `type: "custom"`、`customType: "pi.share"` 的 presentation entry：`data.systemPrompt` 是当前 `session.state.systemPrompt`，`data.tools` 是 active tools 的 name/description/parameters；不含 `renderedTools` / theme / version。[E: packages/coding-agent/src/modes/interactive/session-share.ts:50] [E: packages/coding-agent/src/modes/interactive/session-share.ts:33] [E: packages/coding-agent/src/modes/interactive/session-share.ts:38] [E: packages/coding-agent/test/export-jsonl-share.test.ts:95] [E: packages/coding-agent/test/export-jsonl-share.test.ts:107] 这条 custom entry **不进入** LLM context：`sessionEntryToContextMessages()` 对其它 type（含 `custom`）返回空数组；回归测试对 share 文件 `open()` 后的 context roles 只有 user/assistant/toolResult。[E: packages/coding-agent/src/core/session-manager.ts:465] [E: packages/coding-agent/src/core/session-manager.ts:128] [E: packages/coding-agent/test/export-jsonl-share.test.ts:113] 测试还断言 share 导出不改 conversation entry 的 id，只把 parentId 线性化，且普通 `exportToJsonl()` 不会写入 `pi.share`。[E: packages/coding-agent/test/export-jsonl-share.test.ts:72] [E: packages/coding-agent/test/export-jsonl-share.test.ts:83]

`shareSession()` 读取 `settingsManager.getSessionShareDestination()`（`"auto" | "gist" | "radius"`，默认 `"auto"`）：非 `"gist"` 时先尝试 Radius artifact，`"radius"` 且未登录则直接报错不回退；`"auto"` 在 provider/token 缺失时才检查 `gh auth status`，把 **HTML** 做成 `--public=false` gist。此外 `mkdtempSync` 失败和子进程 `error` 事件都会被捕获转为错误提示，避免崩溃。[E: packages/coding-agent/src/modes/interactive/session-share.ts:57] [E: packages/coding-agent/src/modes/interactive/session-share.ts:60] [E: packages/coding-agent/src/modes/interactive/session-share.ts:76] [E: packages/coding-agent/src/modes/interactive/session-share.ts:77] [E: packages/coding-agent/src/modes/interactive/session-share.ts:79] [E: packages/coding-agent/src/modes/interactive/session-share.ts:86] [E: packages/coding-agent/src/modes/interactive/session-share.ts:199] Radius 上传一旦开始，失败也不会自动改走 gist。[E: packages/coding-agent/src/modes/interactive/session-share.ts:157]

用户文档把 `/export` 写成 HTML 或 JSONL；interactive `/export` 的分流（路径是否以 `.jsonl` 结尾）在 `interactive-mode.ts`，不在本节点 source 内，这里只记录 export helper 本身与文档语义。[E: packages/coding-agent/docs/sessions.md:74] [U]

## 终端程序恢复（OSC 7577）

在设置了 `OSC7577_TOKEN` 的终端中，pi 启动时在 `main.ts` 经 `takeProgramResumeToken()` 读取并移除该环境变量（避免子进程、编辑器或扩展伪造恢复命令）。[E: packages/coding-agent/src/main.ts:619] [E: packages/tui/src/program-resume.ts:28] 交互模式创建 `ProgramResumeReporter`，用 OSC 7577 协议向终端上报带 HMAC 签名的当前会话恢复命令（`pi --session <id>`，含非默认 `--agent-dir` 及原启动限制/资源 flags）；切换或新建会话时更新，用户正常退出时清除，而终端挂起/重启（`SIGHUP`/`SIGTERM`）时保留以便恢复。[E: packages/coding-agent/src/modes/interactive/program-resume-reporter.ts:15] [E: packages/coding-agent/src/modes/interactive/program-resume-reporter.ts:29] [E: packages/coding-agent/src/modes/interactive/program-resume-reporter.ts:46] [E: packages/coding-agent/src/modes/interactive/program-resume-reporter.ts:52] [E: packages/tui/src/program-resume.ts:67] [E: packages/coding-agent/CHANGELOG.md:247] [E: packages/coding-agent/CHANGELOG.md:249] [E: packages/coding-agent/CHANGELOG.md:250]

## Gotcha

- `--session <path|id>` 的 path/id 解析、全局匹配后是否 fork 到当前 cwd、以及参数互斥校验都不在本节点 index source 中；这些事实需要用 CLI 入口节点或更宽 source 复核。[U]
- `/clone` 是否在 interactive mode 中复用 fork runtime、以及 RPC wire 命令如何映射 fork/clone，不在本节点 index source 中；本页只保留用户文档语义和 `SessionManager.createBranchedSession()` 的文件级能力。[U]
- 新 session / branched session 文件可能延迟写盘：`_hasConversation()` 要求 user **或** assistant message，不只是 assistant。只有 setup entries 的打开-关闭不会留下 JSONL。跨项目 `forkFrom()` 则立刻写盘。[E: packages/coding-agent/src/core/session-manager.ts:1196] [E: packages/coding-agent/src/core/session-manager.ts:1769] [E: packages/coding-agent/src/core/session-manager.ts:1906]
- `appendContextEdit()` 不改 raw `fileEntries` 里的目标 message；省略后 `/session` 用量仍会计入那条 assistant usage，threshold compaction 则改走投影估算。详见 [subsys.coding-agent.usage-accounting](../../subsystems/coding-agent/usage-accounting.md)。[I]

## 跨包关系

[subsys.coding-agent.session-manager](../../subsystems/coding-agent/session-manager.md) 是本节点的存储/树 API 下钻页：它应解释 `SessionManager` 如何 load、migrate、append、branch、list 和 build context；本节点只覆盖用户可见 resume/tree/fork/clone/name/delete workflow。[I]

[spine.session-state-model](../../spine/session-state-model.md) 说明产品 `SessionManager` JSONL、durable session 与进程内 `AgentState.messages` 分层。本节点的 index source 只能证明 coding-agent `SessionManager` 的 root-to-leaf context 投影；产品路径上 canonical provider context 就是这份投影。[I]

[ref.coding-agent.session-format](../../reference/session-format.md) 应列全 JSONL v3 entry schema、版本迁移和兼容字段；本节点只引用 header、`parentSession`、`session_info`、`branch_summary`、`ContextEditEntry` 等会话管理面直接触达的字段。[I]

## Sources

- packages/coding-agent/src/core/session-manager.ts
- packages/coding-agent/src/core/session-export.ts
- packages/coding-agent/src/modes/interactive/session-share.ts
- packages/coding-agent/src/modes/interactive/program-resume-reporter.ts
- packages/coding-agent/src/main.ts
- packages/coding-agent/src/core/settings-schema.ts
- packages/coding-agent/src/core/settings-defaults.ts
- packages/coding-agent/docs/sessions.md
- packages/coding-agent/src/cli/session-picker.ts
- packages/coding-agent/test/export-jsonl-share.test.ts
- packages/coding-agent/CHANGELOG.md
- packages/tui/src/program-resume.ts

## 相关

- [spine.session-state-model](../../spine/session-state-model.md): 会话树如何从 current leaf 投影为 LLM context。
- [subsys.coding-agent.session-manager](../../subsystems/coding-agent/session-manager.md): `SessionManager` 的 JSONL 读写、tree index、branch 和 list 机制。
- [ref.coding-agent.session-format](../../reference/session-format.md): session JSONL v3 文件格式和 entry catalog。
- [subsys.coding-agent.usage-accounting](../../subsystems/coding-agent/usage-accounting.md): context-edit 不改 raw usage totals，但会让 threshold 估算丢弃 edit 前的 assistant usage。
