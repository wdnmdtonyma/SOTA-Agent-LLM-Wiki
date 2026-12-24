---
id: subsys.platform.file-search
title: File search
kind: subsystem
tier: T2
source: [codex-rs/file-search/src/lib.rs, codex-rs/file-search/src/snapshot.rs, codex-rs/file-search/src/lib_tests.rs, codex-rs/file-search/src/cli.rs, codex-rs/file-search/src/main.rs, codex-rs/file-search/README.md]
symbols: [FileMatch, MatchType, IndexUnit, FileSearchOptions, FileSearchSession, create_session, run, file_search::run_main]
related: [subsys.platform.terminal-detection]
evidence: explicit
status: verified
updated: c38deaad74
---

> `codex_file_search` 是基于 `ignore::WalkBuilder` 与 Nucleo matcher 的 fuzzy file search crate：它同时提供 persistent session API、one-shot `run()` API 和 CLI reporter 输出层，并对 Nucleo 结果做按文件名加权的二次排序。[E: codex-rs/file-search/src/lib.rs:39][E: codex-rs/file-search/src/lib.rs:180][E: codex-rs/file-search/src/lib.rs:241][E: codex-rs/file-search/src/lib.rs:313][E: codex-rs/file-search/src/snapshot.rs:26]

## 能回答的问题

- `FileMatch`、`FileSearchOptions`、`FileSearchSession` 的字段和默认值是什么？
- session mode 怎样通过 query update、walker worker、matcher worker 和 reporter 协作？
- walker 怎样处理 hidden entries、symlinks、gitignore 和 override exclude patterns？
- CLI 的 JSON/plain/indices 输出分别是什么形态？
- CLI 没有 search pattern 时为什么不是 fuzzy search？

## 数据模型与 public API

`FileMatch` 包含 score、relative path、match type、root 和 optional indices；`full_path()` 用 `root.join(path)` 还原完整路径。[E: codex-rs/file-search/src/lib.rs:51][E: codex-rs/file-search/src/lib.rs:52][E: codex-rs/file-search/src/lib.rs:53][E: codex-rs/file-search/src/lib.rs:54][E: codex-rs/file-search/src/lib.rs:55][E: codex-rs/file-search/src/lib.rs:57][E: codex-rs/file-search/src/lib.rs:85] `MatchType` 只有 `File` 与 `Directory` 两种，并以 lowercase 序列化。[E: codex-rs/file-search/src/lib.rs:62][E: codex-rs/file-search/src/lib.rs:63][E: codex-rs/file-search/src/lib.rs:64]

`FileSearchOptions` 字段是 `limit`、`exclude`、`threads`、`index_unit: Option<IndexUnit>` 和 `respect_gitignore`；默认值是 limit 20、exclude empty、threads 2、index_unit None（不计算 highlight indices）、respect_gitignore true。`IndexUnit::Grapheme` 按匹配到的 grapheme 给一个位置（app-server 协议用），`IndexUnit::Scalar` 展开到每个 Unicode scalar（终端高亮用）。[E: codex-rs/file-search/src/lib.rs:113][E: codex-rs/file-search/src/lib.rs:115][E: codex-rs/file-search/src/lib.rs:117][E: codex-rs/file-search/src/lib.rs:121][E: codex-rs/file-search/src/lib.rs:122][E: codex-rs/file-search/src/lib.rs:126][E: codex-rs/file-search/src/lib.rs:134][E: codex-rs/file-search/src/lib.rs:141][E: codex-rs/file-search/src/lib.rs:144][E: codex-rs/file-search/src/lib.rs:145][E: codex-rs/file-search/src/lib.rs:146]

`FileSearchSession::update_query` 发送 `WorkSignal::QueryUpdated`，`Drop` 设置 shutdown flag 并发送 `WorkSignal::Shutdown`。[E: codex-rs/file-search/src/lib.rs:165][E: codex-rs/file-search/src/lib.rs:169][E: codex-rs/file-search/src/lib.rs:173][E: codex-rs/file-search/src/lib.rs:176] `SessionReporter` 用于 session snapshot progress/complete；CLI 的 `Reporter` trait 只负责最终 match/warning 输出。[E: codex-rs/file-search/src/lib.rs:151][E: codex-rs/file-search/src/lib.rs:153][E: codex-rs/file-search/src/lib.rs:156][E: codex-rs/file-search/src/lib.rs:235][E: codex-rs/file-search/src/lib.rs:236][E: codex-rs/file-search/src/lib.rs:238]

## Session 控制流

1. `create_session` 至少要求一个 search directory，构建 override matcher、work channel、Nucleo instance 和 shared `SessionInner`。[E: codex-rs/file-search/src/lib.rs:180][E: codex-rs/file-search/src/lib.rs:195][E: codex-rs/file-search/src/lib.rs:197][E: codex-rs/file-search/src/lib.rs:198][E: codex-rs/file-search/src/lib.rs:204][E: codex-rs/file-search/src/lib.rs:214]
2. `create_session` 分别 spawn matcher worker 与 walker worker，然后返回 `FileSearchSession`。[E: codex-rs/file-search/src/lib.rs:227][E: codex-rs/file-search/src/lib.rs:230][E: codex-rs/file-search/src/lib.rs:232]
3. walker 用 `WalkBuilder` 遍历所有 roots（重复 root 只 walk 一次；嵌套 root 保留两次 walk，并只为嵌套子树记录已送出的相对路径），设置 `threads(inner.threads)`、`hidden(false)`、`follow_links(true)` 和 `require_git(true)`；每次 visit 都检查 cancel/shutdown。[E: codex-rs/file-search/src/lib.rs:444][E: codex-rs/file-search/src/lib.rs:447][E: codex-rs/file-search/src/lib.rs:453][E: codex-rs/file-search/src/lib.rs:463][E: codex-rs/file-search/src/lib.rs:465][E: codex-rs/file-search/src/lib.rs:467][E: codex-rs/file-search/src/lib.rs:470][E: codex-rs/file-search/src/lib.rs:494]
4. 当 `respect_gitignore` 为 false 时，walker 同时关闭 `.gitignore`、git global、git exclude、`.ignore` 和 parent ignore scanning。[E: codex-rs/file-search/src/lib.rs:471][E: codex-rs/file-search/src/lib.rs:473][E: codex-rs/file-search/src/lib.rs:474][E: codex-rs/file-search/src/lib.rs:475][E: codex-rs/file-search/src/lib.rs:476][E: codex-rs/file-search/src/lib.rs:477]
5. walker 把相对路径作为 matcher column 注入；`IndexedEntry` 只携带 root index 与 walker 观察到的 `MatchType`（ASCII 路径直接复用 matcher column，Unicode 路径另存完整相对路径，因为 matcher column 每个 grapheme 只保留一个 codepoint）。[E: codex-rs/file-search/src/lib.rs:68][E: codex-rs/file-search/src/lib.rs:69][E: codex-rs/file-search/src/lib.rs:73][E: codex-rs/file-search/src/lib.rs:77][E: codex-rs/file-search/src/lib.rs:517][E: codex-rs/file-search/src/lib.rs:529]
6. matcher worker 接收 `QueryUpdated` 后丢弃进行中的 ranking 并 reparse Nucleo pattern；snapshot changed 时启动 `snapshot::Ranking`，按时间片推进（使新 query 或取消能抢占），完成后通过 `SessionReporter::on_update` 发布 snapshot。[E: codex-rs/file-search/src/lib.rs:563][E: codex-rs/file-search/src/lib.rs:554][E: codex-rs/file-search/src/lib.rs:566][E: codex-rs/file-search/src/lib.rs:600][E: codex-rs/file-search/src/lib.rs:607][E: codex-rs/file-search/src/lib.rs:611][E: codex-rs/file-search/src/snapshot.rs:55][E: codex-rs/file-search/src/snapshot.rs:123]

## Path 与排序 helpers

`build_override_matcher` 把每个 exclude string 转成 ignore override 的 negated pattern `!{exclude}`，并在 walker 上安装 override matcher。[E: codex-rs/file-search/src/lib.rs:386][E: codex-rs/file-search/src/lib.rs:393][E: codex-rs/file-search/src/lib.rs:395][E: codex-rs/file-search/src/lib.rs:396][E: codex-rs/file-search/src/lib.rs:398][E: codex-rs/file-search/src/lib.rs:399][E: codex-rs/file-search/src/lib.rs:480] `get_file_path` 在多个 roots 中选择最深匹配 root，并返回该 root index 与相对 path string。[E: codex-rs/file-search/src/lib.rs:402][E: codex-rs/file-search/src/lib.rs:404][E: codex-rs/file-search/src/lib.rs:405][E: codex-rs/file-search/src/lib.rs:406][E: codex-rs/file-search/src/lib.rs:408][E: codex-rs/file-search/src/lib.rs:409][E: codex-rs/file-search/src/lib.rs:411][E: codex-rs/file-search/src/lib.rs:417][E: codex-rs/file-search/src/lib.rs:418]

单个非否定 fuzzy atom 且 query 不含路径分隔符时，`Ranking` 按 basename 加权：文件名命中获得 `NAME_BONUS`（长度完全相等时三倍），最多一个同名精确目录获得两倍，其余沿用 Nucleo 分数；其它 query 直接取 Nucleo 的 top-N。[E: codex-rs/file-search/src/snapshot.rs:23][E: codex-rs/file-search/src/snapshot.rs:45][E: codex-rs/file-search/src/snapshot.rs:65][E: codex-rs/file-search/src/snapshot.rs:92][E: codex-rs/file-search/src/snapshot.rs:94][E: codex-rs/file-search/src/snapshot.rs:108] `cmp_by_score_desc_then_path_asc` 是一个公开 comparator helper，按 score descending、path ascending 生成排序闭包；crate 内只有测试用的 `sort_matches` 调用它。[E: codex-rs/file-search/src/lib.rs:333][E: codex-rs/file-search/src/lib.rs:342]

## CLI 与输出

CLI args 支持 `--json`、`--limit/-l`、`--cwd/-C`、`--compute-indices`、`--threads`、repeatable `--exclude/-e` 和 optional pattern。[E: codex-rs/file-search/src/cli.rs:10][E: codex-rs/file-search/src/cli.rs:13][E: codex-rs/file-search/src/cli.rs:17][E: codex-rs/file-search/src/cli.rs:21][E: codex-rs/file-search/src/cli.rs:25][E: codex-rs/file-search/src/cli.rs:34][E: codex-rs/file-search/src/cli.rs:38][E: codex-rs/file-search/src/cli.rs:41] CLI default limit 是 64，threads 默认是 2；代码注释说明 2 threads 是经验默认值。[E: codex-rs/file-search/src/cli.rs:17][E: codex-rs/file-search/src/cli.rs:34][I]

`run_main` 没有 pattern 时不是 fuzzy search：Unix fallback 执行 `ls -al`，Windows fallback 执行 `cmd /c <search_directory>`，然后返回。[E: codex-rs/file-search/src/lib.rs:257][E: codex-rs/file-search/src/lib.rs:260][E: codex-rs/file-search/src/lib.rs:262][E: codex-rs/file-search/src/lib.rs:271] 有 pattern 时，CLI 构造 `FileSearchOptions`，`--compute-indices` 映射为 `IndexUnit::Scalar`，并把 `respect_gitignore` 固定为 true。[E: codex-rs/file-search/src/lib.rs:286][E: codex-rs/file-search/src/lib.rs:293][E: codex-rs/file-search/src/lib.rs:146]

`StdioReporter` 在 JSON 模式逐行序列化 `FileMatch`；plain 模式下，如果 `--compute-indices` 且 stdout 是 terminal，会用 indices 对匹配字符加粗；否则只打印 relative path。[E: codex-rs/file-search/src/main.rs:14][E: codex-rs/file-search/src/main.rs:16][E: codex-rs/file-search/src/main.rs:29][E: codex-rs/file-search/src/main.rs:31][E: codex-rs/file-search/src/main.rs:33][E: codex-rs/file-search/src/main.rs:45][E: codex-rs/file-search/src/main.rs:49][E: codex-rs/file-search/src/main.rs:59][E: codex-rs/file-search/src/main.rs:60]

## 设计动机与权衡

persistent session 把 filesystem traversal 和 query updates 分离，适合 UI 在用户持续输入时复用同一次 walk，而 one-shot `run()` 通过 `RunReporter` 等待 complete snapshot，适合 CLI 或同步调用点。[I] 这个分层由 `FileSearchSession::update_query`、`walker_worker`、`matcher_worker`、`run()` 和 `RunReporter::wait_for_complete` 共同体现。[E: codex-rs/file-search/src/lib.rs:165][E: codex-rs/file-search/src/lib.rs:433][E: codex-rs/file-search/src/lib.rs:539][E: codex-rs/file-search/src/lib.rs:313][E: codex-rs/file-search/src/lib.rs:319][E: codex-rs/file-search/src/lib.rs:658]

walker 使用 `require_git(true)` 并让 `respect_gitignore` 控制是否关闭 ignore processing，目的是让默认 `.gitignore` 语义更接近 git repo 边界，同时仍允许 API caller 显式搜索 ignored files。[I] 这个意图由源码注释和 `respect_gitignore` 分支共同体现。[E: codex-rs/file-search/src/lib.rs:470][E: codex-rs/file-search/src/lib.rs:471]

## Gotchas

- `respect_gitignore` 是 API 选项，默认 true；CLI 没有暴露关闭它的 flag，并且在 `run_main` 中固定传 true。[E: codex-rs/file-search/src/lib.rs:134][E: codex-rs/file-search/src/lib.rs:146][E: codex-rs/file-search/src/lib.rs:286][E: codex-rs/file-search/src/lib.rs:293]
- walker 默认允许 hidden entries，并且会 follow symlinks；不要把它理解成 `ignore` crate 的默认 hidden/symlink 行为。[E: codex-rs/file-search/src/lib.rs:465][E: codex-rs/file-search/src/lib.rs:467]
- match type 来自 walker 的 `DirEntry::file_type()`，不是对匹配 path 的第二次 filesystem 查询；对应回归测试要求 followed directory symlink 仍分类为 `Directory`。[E: codex-rs/file-search/src/lib.rs:513][E: codex-rs/file-search/src/lib.rs:514][E: codex-rs/file-search/src/lib_tests.rs:529][E: codex-rs/file-search/src/lib_tests.rs:545]
- `--compute-indices` 在 JSON 模式下仍会让 `FileMatch.indices` 被计算并序列化；plain 模式只有 stdout 是 terminal 时才用 indices 做加粗展示。[E: codex-rs/file-search/src/lib.rs:293][E: codex-rs/file-search/src/main.rs:16]

## Sources

- `codex-rs/file-search/src/lib.rs`
- `codex-rs/file-search/src/snapshot.rs`
- `codex-rs/file-search/src/lib_tests.rs`
- `codex-rs/file-search/src/cli.rs`
- `codex-rs/file-search/src/main.rs`
- `codex-rs/file-search/README.md`

## 相关

- `subsys.platform.terminal-detection`: CLI plain output 是否高亮依赖 terminal 能力判断。
