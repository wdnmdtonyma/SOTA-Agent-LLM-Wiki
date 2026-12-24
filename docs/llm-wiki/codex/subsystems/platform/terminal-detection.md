---
id: subsys.platform.terminal-detection
title: 终端探测
kind: subsystem
tier: T2
source: [codex-rs/terminal-detection/src/lib.rs, codex-rs/terminal-detection/src/terminal_tests.rs, codex-rs/terminal-detection/src/color.rs]
symbols: [TerminalInfo, TerminalName, Multiplexer, TerminalBackend, StdoutColorLevel, terminal_info, user_agent, detect_terminal_info_from_env, detect_multiplexer]
related: [cli.global-flags, subsys.tui.architecture]
evidence: explicit
status: verified
updated: c38deaad74
---

> `codex_terminal_detection` 从 process environment 推导 terminal name/version/TERM/multiplexer/backend,并把结果格式化为 sanitized User-Agent token,同时提供 stdout 色深判断。源码注释说明该 metadata 服务 OpenTelemetry user-agent logging 与 TUI terminal-specific configuration choices,且 detection 不从 PATH 执行 helper。[E: codex-rs/terminal-detection/src/lib.rs:279][E: codex-rs/terminal-detection/src/lib.rs:312]

## 能回答的问题

- `TerminalInfo`、`TerminalName`、`Multiplexer`、`TerminalBackend` 的真实字段是什么？
- detection order 如何处理 `TERM_PROGRAM=tmux`、普通 `TERM_PROGRAM`、terminal-specific env vars、`TERM` fallback 和 unknown?
- tmux 与 zellij multiplexer 分别由哪些 env vars 识别？
- User-Agent token 怎样从 terminal info 生成并 sanitize?
- stdout / 交互 palette 的色深怎样判定？

## 数据模型

`TerminalInfo` 字段是 name、term_program、version、term、multiplexer 和新增的 backend。[E: codex-rs/terminal-detection/src/lib.rs:18][E: codex-rs/terminal-detection/src/lib.rs:20][E: codex-rs/terminal-detection/src/lib.rs:22][E: codex-rs/terminal-detection/src/lib.rs:24][E: codex-rs/terminal-detection/src/lib.rs:26][E: codex-rs/terminal-detection/src/lib.rs:28][E: codex-rs/terminal-detection/src/lib.rs:30] `TerminalBackend` 目前只有 `Vte { version: Option<u32> }`，独立于 terminal application 身份记录渲染后端。[E: codex-rs/terminal-detection/src/lib.rs:35][E: codex-rs/terminal-detection/src/lib.rs:37][E: codex-rs/terminal-detection/src/lib.rs:39]

`TerminalName` 覆盖 AppleTerminal、Ghostty、Rex、Orca、Iterm2、WarpTerminal、VsCode、WezTerm、Kitty、Alacritty、Konsole、GnomeTerminal、Vte、WindowsTerminal、Dumb 和 Unknown。[E: codex-rs/terminal-detection/src/lib.rs:45][E: codex-rs/terminal-detection/src/lib.rs:47][E: codex-rs/terminal-detection/src/lib.rs:49][E: codex-rs/terminal-detection/src/lib.rs:51][E: codex-rs/terminal-detection/src/lib.rs:53][E: codex-rs/terminal-detection/src/lib.rs:55][E: codex-rs/terminal-detection/src/lib.rs:57][E: codex-rs/terminal-detection/src/lib.rs:59][E: codex-rs/terminal-detection/src/lib.rs:61][E: codex-rs/terminal-detection/src/lib.rs:63][E: codex-rs/terminal-detection/src/lib.rs:65][E: codex-rs/terminal-detection/src/lib.rs:67][E: codex-rs/terminal-detection/src/lib.rs:69][E: codex-rs/terminal-detection/src/lib.rs:71][E: codex-rs/terminal-detection/src/lib.rs:73][E: codex-rs/terminal-detection/src/lib.rs:75][E: codex-rs/terminal-detection/src/lib.rs:77] `Multiplexer` variants 是 `Tmux { version }` 和 `Zellij { version }`；tmux version 仅在 `TERM_PROGRAM=tmux` 时取 `TERM_PROGRAM_VERSION`，zellij version 只来自 `ZELLIJ_VERSION`(不执行 `zellij --version`)。[E: codex-rs/terminal-detection/src/lib.rs:82][E: codex-rs/terminal-detection/src/lib.rs:84][E: codex-rs/terminal-detection/src/lib.rs:91][E: codex-rs/terminal-detection/src/lib.rs:414][E: codex-rs/terminal-detection/src/lib.rs:416][E: codex-rs/terminal-detection/src/lib.rs:420][E: codex-rs/terminal-detection/src/lib.rs:403]

`terminal_info()` 用 `OnceLock<TerminalInfo>` cache 当前 process 的 detected result,`user_agent()` 调用 cached `terminal_info().user_agent_token()`。[E: codex-rs/terminal-detection/src/lib.rs:228][E: codex-rs/terminal-detection/src/lib.rs:274][E: codex-rs/terminal-detection/src/lib.rs:275][E: codex-rs/terminal-detection/src/lib.rs:279] 另有 `is_ssh_session()`(检查 `SSH_TTY`/`SSH_CONNECTION`)和 `is_vscode_dev_container()`(VsCode 且 `REMOTE_CONTAINERS=true`)。[E: codex-rs/terminal-detection/src/lib.rs:269][E: codex-rs/terminal-detection/src/lib.rs:270][E: codex-rs/terminal-detection/src/lib.rs:219][E: codex-rs/terminal-detection/src/lib.rs:224]

## Detection flow

`detect_terminal_info_from_env` 先调用 `detect_terminal_identity_from_env` 得到身份，再补 VTE backend:只要存在 `VTE_VERSION` 或身份本身是 `Vte` 就写 `backend`；版本优先取 `VTE_VERSION` 原值，其次 terminal version,解析失败为 `None`。[E: codex-rs/terminal-detection/src/lib.rs:294][E: codex-rs/terminal-detection/src/lib.rs:295][E: codex-rs/terminal-detection/src/lib.rs:298][E: codex-rs/terminal-detection/src/lib.rs:300][E: codex-rs/terminal-detection/src/lib.rs:306]

身份探测先算 multiplexer。非空且不是 tmux 的 `TERM_PROGRAM` 直接返回(未识别的值归为 `Unknown` 但保留 term_program)，并 mask 后续 probes;`TERM_PROGRAM=tmux` 则被跳过，继续按环境变量探测。[E: codex-rs/terminal-detection/src/lib.rs:312][E: codex-rs/terminal-detection/src/lib.rs:313][E: codex-rs/terminal-detection/src/lib.rs:316][E: codex-rs/terminal-detection/src/lib.rs:319][E: codex-rs/terminal-detection/src/lib.rs:320]

之后顺序为：`GHOSTTY_RESOURCES_DIR`、`WEZTERM_VERSION`、`ITERM_SESSION_ID`/`ITERM_PROFILE`/`ITERM_PROFILE_NAME`、`KITTY_WINDOW_ID` 或含 kitty 的 `TERM`、`ALACRITTY_SOCKET` 或 `TERM=alacritty`、`KONSOLE_VERSION`、`GNOME_TERMINAL_SCREEN`、`VTE_VERSION`、`WT_SESSION`、`TERM` fallback、unknown。[E: codex-rs/terminal-detection/src/lib.rs:323][E: codex-rs/terminal-detection/src/lib.rs:327][E: codex-rs/terminal-detection/src/lib.rs:332][E: codex-rs/terminal-detection/src/lib.rs:336][E: codex-rs/terminal-detection/src/lib.rs:345][E: codex-rs/terminal-detection/src/lib.rs:358][E: codex-rs/terminal-detection/src/lib.rs:363][E: codex-rs/terminal-detection/src/lib.rs:371][E: codex-rs/terminal-detection/src/lib.rs:376][E: codex-rs/terminal-detection/src/lib.rs:385][E: codex-rs/terminal-detection/src/lib.rs:388] `TERM_SESSION_ID` 不再识别为 Apple Terminal;Apple Terminal 只经 `TERM_PROGRAM` 识别。[E: codex-rs/terminal-detection/src/lib.rs:294][E: codex-rs/terminal-detection/src/lib.rs:444] `TERM` fallback 中 `dumb`、`xterm-ghostty`、`xterm-rex`、`wezterm`/`wezterm-mux` 有专门 name,其余为 `Unknown`。[E: codex-rs/terminal-detection/src/lib.rs:150][E: codex-rs/terminal-detection/src/lib.rs:151][E: codex-rs/terminal-detection/src/lib.rs:152][E: codex-rs/terminal-detection/src/lib.rs:153]

`detect_multiplexer` 用非空 `TMUX` 或 `TMUX_PANE` 识别 tmux,用非空 `ZELLIJ`、`ZELLIJ_SESSION_NAME` 或 `ZELLIJ_VERSION` 识别 zellij,否则 `None`。[E: codex-rs/terminal-detection/src/lib.rs:391][E: codex-rs/terminal-detection/src/lib.rs:392][E: codex-rs/terminal-detection/src/lib.rs:398] 旧版本的 tmux client termtype/termname 查询(`tmux display-message`)已不在当前源码。[I]

## User-Agent formatting

`user_agent_token` 优先 `term_program[/version]`，否则用非空 `term`，再退到 `TerminalName`-specific token,最后 `sanitize_header_value`：不属于 ASCII alphanumeric、`-`、`_`、`.`、`/` 的字符替换为 `_`。[E: codex-rs/terminal-detection/src/lib.rs:177][E: codex-rs/terminal-detection/src/lib.rs:178][E: codex-rs/terminal-detection/src/lib.rs:183][E: codex-rs/terminal-detection/src/lib.rs:210][E: codex-rs/terminal-detection/src/lib.rs:431][E: codex-rs/terminal-detection/src/lib.rs:432]

`terminal_name_from_term_program` 会 trim、删除空格/连字符/下划线/点号并转小写后匹配，含新增的 `rex`、`orca`。[E: codex-rs/terminal-detection/src/lib.rs:435][E: codex-rs/terminal-detection/src/lib.rs:439][E: codex-rs/terminal-detection/src/lib.rs:446][E: codex-rs/terminal-detection/src/lib.rs:447]

## 色深

新增 `color` 模块并导出 `StdoutColorLevel`(TrueColor/Ansi256/Ansi16/Unknown)、`stdout_color_level`、`terminal_color_level`。[E: codex-rs/terminal-detection/src/lib.rs:9][E: codex-rs/terminal-detection/src/lib.rs:10][E: codex-rs/terminal-detection/src/lib.rs:12][E: codex-rs/terminal-detection/src/color.rs:10] `stdout_color_level` 基于 `supports_color`；仅有 16 色时，若 `TERM=xterm-ghostty` 且没有 `FORCE_COLOR`、`CLICOLOR_FORCE` 未开启，则升为 TrueColor。[E: codex-rs/terminal-detection/src/color.rs:18][E: codex-rs/terminal-detection/src/color.rs:19][E: codex-rs/terminal-detection/src/color.rs:30][E: codex-rs/terminal-detection/src/color.rs:31] `terminal_color_level` 另对 Windows Terminal(`WT_SESSION`，或 16 色且 name 为 WindowsTerminal)在无 `FORCE_COLOR` 时升为 TrueColor。[E: codex-rs/terminal-detection/src/color.rs:42][E: codex-rs/terminal-detection/src/color.rs:56][E: codex-rs/terminal-detection/src/color.rs:60]

## Tests

`terminal_tests.rs` 的 `FakeEnvironment` 只保存 vars。[E: codex-rs/terminal-detection/src/terminal_tests.rs:5][E: codex-rs/terminal-detection/src/terminal_tests.rs:6] 用例覆盖 `TERM_PROGRAM` 优先级、各 terminal、Rex/Orca、dev container、zellij version、以及 VTE backend 在 GNOME 身份优先时的保留与 malformed 版本。[E: codex-rs/terminal-detection/src/terminal_tests.rs:64][E: codex-rs/terminal-detection/src/terminal_tests.rs:274][E: codex-rs/terminal-detection/src/terminal_tests.rs:282][E: codex-rs/terminal-detection/src/terminal_tests.rs:46][E: codex-rs/terminal-detection/src/terminal_tests.rs:381][E: codex-rs/terminal-detection/src/terminal_tests.rs:948][E: codex-rs/terminal-detection/src/terminal_tests.rs:969]

## 设计动机与权衡

优先使用 `TERM_PROGRAM` 与显式 vendor env vars,再退到 generic `TERM`，是为了得到更具体的 product token,同时保留未知环境的可用性。[I] VTE backend 与应用身份分开存放，是因为身份探测可能在考虑 VTE 之前就返回。[E: codex-rs/terminal-detection/src/lib.rs:298]

## Gotchas

- 非 tmux 的非空 `TERM_PROGRAM` 会 mask `WEZTERM_VERSION`、`WT_SESSION` 等后续 probes。[E: codex-rs/terminal-detection/src/lib.rs:294]
- `TerminalName::Unknown` 不等于没有 terminal metadata:term_program 或 term 仍可能保留。[E: codex-rs/terminal-detection/src/lib.rs:319][E: codex-rs/terminal-detection/src/lib.rs:148]
- `terminal_info()` 有 `OnceLock` cache,同一 process 里改 env 不会刷新结果。[E: codex-rs/terminal-detection/src/lib.rs:228][E: codex-rs/terminal-detection/src/lib.rs:281]

## Sources

- `codex-rs/terminal-detection/src/lib.rs`
- `codex-rs/terminal-detection/src/color.rs`
- `codex-rs/terminal-detection/src/terminal_tests.rs`

## 相关

- `cli.global-flags`: CLI 运行环境与 user agent/terminal metadata 的入口。
- `subsys.tui.architecture`: TUI 运行在 detected terminal 环境中。
