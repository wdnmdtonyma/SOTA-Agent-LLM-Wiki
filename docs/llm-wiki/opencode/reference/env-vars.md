---
id: ref.env-vars
title: 环境变量与 Feature Flag 完整目录
kind: catalog
tier: T3
v: v2
source:
  - packages/core/src/flag.ts
  - packages/core/src/flag/resolve.ts
  - packages/schema/src/config/flag.ts
  - packages/cli/src/env.ts
  - packages/cli/src/server-process.ts
  - packages/cli/src/database-path.ts
  - packages/cli/src/config/config.ts
  - packages/cli/src/app-assets.ts
  - packages/cli/src/index.ts
  - packages/cli/src/mini-host.ts
  - packages/cli/src/ssh-askpass.ts
  - packages/cli/src/version.ts
  - packages/core/src/model.ts
  - packages/core/src/model-resolver.ts
  - packages/core/src/repository.ts
  - packages/core/src/worktree.ts
  - packages/core/src/tool/plugin/shell.ts
  - packages/core/src/shell.ts
  - packages/core/src/pty.ts
  - packages/cli/src/commands/commands.ts
  - packages/cli-rs/crates/cli/src/help.rs
  - packages/core/src/plugin/provider/gitlab.ts
  - packages/util/src/global.ts
  - packages/util/src/observability/logging.ts
symbols:
  - Flag.Service
  - FlagResolve.resolve
  - FlagResolve.Overrides
  - ConfigFlag.registry
  - ConfigFlag.ui
  - ConfigFlag.optInOnly
  - ConfigFlag.localOnly
  - Env.password
  - Env.session
related:
  - config.v2-schema
  - persistence.config-loading
  - persistence.installation
  - ref.config-keys
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> OpenCode 2.x 通过 `Flag.Service` + `ConfigFlag.registry` 管理 **21 个布尔 Feature Flag**（优先级：`localOnly` 频道锁 → `OPENCODE_FLAGS` → `experimental.<key>` → `experimental.all_flags: true` → `local`/`dev` 构建默认），并通过 `packages/cli/src/env.ts`、`server-process.ts` 及各运行模块读取全部运行时 `OPENCODE_*` 与外部提供商/系统环境变量。

## 能回答的问题

- `ConfigFlag.registry` 有哪 21 个 Flag，哪些属于 `optInOnly`、`localOnly` 或 `ui`？
- `OPENCODE_FLAGS` 的逗号语法、`all` 通配符与 `-flag` 否定如何与配置合并？
- `packages/cli/src/env.ts` 如何处理 `OPENCODE_PASSWORD` / `OPENCODE_SERVER_PASSWORD` 脱敏？
- 全仓出现的 `OPENCODE_*` 标识符中，哪些是运行时环境变量、哪些是编译期全局常量或非 env 字符串常量？

## 1. 21 个 Feature Flag 目录（`packages/schema/src/config/flag.ts`）

解析规则见 `packages/core/src/flag/resolve.ts` [E: packages/core/src/flag/resolve.ts:33]：

- `localOnly`（仅 `local`/`dev` 频道可开启，环境变量与配置均无法突破）：`opencode_api` [E: packages/schema/src/config/flag.ts:57]。
- `optInOnly`（跳过 `all` 通配符与 `all_flags: true`，所有构建均默认关闭）：`todo`、`model_speeds` [E: packages/schema/src/config/flag.ts:54]。
- `ui`（通过 `GET /api/experimental/flag` 暴露给前端客户端）：`full_codemode`、`mcp_apps`、`sidebar_multi_select` [E: packages/schema/src/config/flag.ts:52]。
- 其余 Flag 在 `local`/`dev` 构建默认 `true`，在 release/preview 频道默认 `false` [E: packages/core/src/flag/resolve.ts:22]。

| # | Flag 键 | 属性 | 功能摘要 | 行号 |
|---:|---|---|---|---:|
| 1 | `todo` | `optInOnly` | 启用实验性 `todowrite` 工具 | [E: packages/schema/src/config/flag.ts:11] |
| 2 | `media_blob` | standard | 新会话媒体写入去重 `blob_v2` 表而非内联 | [E: packages/schema/src/config/flag.ts:12] |
| 3 | `session_asset` | standard | 维护 `session_asset` 索引并暴露 `GET /api/experimental/session/:sessionID/asset` | [E: packages/schema/src/config/flag.ts:13] |
| 4 | `artifacts` | standard | 启用可插拔后端的实验性 artifacts | [E: packages/schema/src/config/flag.ts:15] |
| 5 | `console_watches` | standard | 经 OpenCode Console 监听 Slack/GitHub/MCP 事件并唤醒会话 | [E: packages/schema/src/config/flag.ts:16] |
| 6 | `model_promotions` | standard | 传递 models.dev 促销元数据（免费/折扣） | [E: packages/schema/src/config/flag.ts:18] |
| 7 | `model_speeds` | `optInOnly` | 将服务档位（fast/flex）合并为单模型速度选择器 | [E: packages/schema/src/config/flag.ts:20] |
| 8 | `full_codemode` | `ui` | 启用完整版 Code Mode | [E: packages/schema/src/config/flag.ts:22] |
| 9 | `codemode_repl` | standard | 跨 `execute` 持久化 Code Mode REPL 顶层绑定（依赖 `full_codemode`） | [E: packages/schema/src/config/flag.ts:23] |
| 10 | `codemode_agents` | standard | 允许 Code Mode 脚本调用 `agent()` 与 `llm()` | [E: packages/schema/src/config/flag.ts:25] |
| 11 | `machines` | standard | 允许工具路径携带机器前缀（如 `gpu:/work/train.py`） | [E: packages/schema/src/config/flag.ts:27] |
| 12 | `home_memory` | standard | 启用跨项目全局 `memory/`/`docs/`/`scripts/` 工作区 | [E: packages/schema/src/config/flag.ts:28] |
| 13 | `project_overlay` | standard | 从 `~/.config/opencode/project/<project-id>/` 读取个人项目覆写目录（优先级高于仓库 `.opencode`） | [E: packages/schema/src/config/flag.ts:30] |
| 14 | `opencode_api` | `localOnly` | 允许 Code Mode 脚本通过 `fetch("opencode:///api/...")` 进程内调用 HTTP API | [E: packages/schema/src/config/flag.ts:32] |
| 15 | `sqlite_fts` | standard | 启用后台 SQLite FTS5 会话全文索引及 `opencode.session.{search,read}` 工具 | [E: packages/schema/src/config/flag.ts:34] |
| 16 | `portkey` | standard | 在 `/connect` 中提供 Portkey 集成与模型目录加载 | [E: packages/schema/src/config/flag.ts:36] |
| 17 | `bifrost` | standard | 在 `/connect` 中提供 Bifrost 集成与网关模型加载 | [E: packages/schema/src/config/flag.ts:38] |
| 18 | `browser_stream_tunnel` | standard | 远程桌面浏览器 TCP 流量走单条预热二进制 WebSocket | [E: packages/schema/src/config/flag.ts:40] |
| 19 | `rich_media` | standard | 在 TUI 中内联/全屏/画中画展示与附加视频 | [E: packages/schema/src/config/flag.ts:42] |
| 20 | `mcp_apps` | `ui` | 在桌面端沙箱渲染 MCP Apps（`io.modelcontextprotocol/ui`） | [E: packages/schema/src/config/flag.ts:44] |
| 21 | `sidebar_multi_select` | `ui` | 桌面与 Web 侧栏支持 Shift/Cmd/Ctrl 多选会话与标签页 | [E: packages/schema/src/config/flag.ts:46] |

## 2. CLI `Env` 封装（`packages/cli/src/env.ts`）

- `Env.password`：优先读取 `OPENCODE_PASSWORD`，回退旧名 `OPENCODE_SERVER_PASSWORD`，类型均为 `Config.Redacted` [E: packages/cli/src/env.ts:10]。
- `Env.session()`：复制 `process.env` 给子会话/工具进程时显式剔除 `OPENCODE_PASSWORD` 与 `OPENCODE_SERVER_PASSWORD` [E: packages/cli/src/env.ts:15]。
- 在 `stdio` server 模式下还会从当前进程 `delete` 上述两个变量以防泄露给子工具 [E: packages/cli/src/server-process.ts:88]。

## 3. 运行时 `OPENCODE_*` 环境变量目录

按职责分组（覆盖 `packages/{cli,core,ai,util}/src` 中全部运行时读取与注入点；另 `packages/tui` 与 `packages/simulation` 存在额外 UI/测试驱动变量如 `OPENCODE_DRIVE`、`OPENCODE_DRIVE_RENDERER`、`OPENCODE_STORY`、`OPENCODE_STORY_MEDIA`、`OPENCODE_ROUTE`、`OPENCODE_FAST_BOOT`、`OPENCODE_EDITOR_SSE_PORT`、`OPENCODE_NODE_ASSETS_DIR`、`OPENCODE_ZED_DB`）：

### Flag、服务鉴权、配置与数据目录

| 变量名 | 用途 | 关键锚点 |
|---|---|---|
| `OPENCODE_FLAGS` | 逗号分隔 Feature Flag 覆写（`key` / `-key` / `all`） | [E: packages/core/src/flag/resolve.ts:18] |
| `OPENCODE_PASSWORD` | 服务端密码（推荐） | [E: packages/cli/src/env.ts:10] |
| `OPENCODE_SERVER_PASSWORD` | 服务端密码旧名（兼容回退） | [E: packages/cli/src/env.ts:11] |
| `OPENCODE_CONFIG` | 指定主配置文件路径 | [E: packages/cli/src/server-process.ts:133] |
| `OPENCODE_CONFIG_CONTENT` | 内联 JSON 配置内容（virtual config source） | [E: packages/cli/src/server-process.ts:134] · [E: packages/core/src/config.ts:361] |
| `OPENCODE_CONFIG_DIR` | 覆盖全局配置目录 | [E: packages/cli/src/index.ts:162] · [E: packages/util/src/global.ts:79] |
| `OPENCODE_CLI_CONFIG_CONTENT` | 内联覆盖 `cli.json` 内容 | [E: packages/cli/src/config/config.ts:32] |
| `OPENCODE_CONFIG_PROJECT_DISABLE` / `OPENCODE_DISABLE_PROJECT_CONFIG` | 禁用项目级配置发现（前者优先） | [E: packages/cli/src/server-process.ts:126] |
| `OPENCODE_DB` | 覆盖 SQLite 数据库文件名 | [E: packages/cli/src/database-path.ts:6] |
| `OPENCODE_DISABLE_CHANNEL_DB` | 关闭按构建频道分库的默认行为 | [E: packages/cli/src/database-path.ts:8] |
| `OPENCODE_TEST_HOME` | 测试隔离 Home 目录（同时解锁注册间隔/绑定超时覆写） | [E: packages/util/src/global.ts:17] · [E: packages/cli/src/server-process.ts:163] |

### 模型、Provider 与 Claude/文件系统开关

| 变量名 | 用途 | 关键锚点 |
|---|---|---|
| `OPENCODE_API_KEY` | OpenCode provider API key | [E: packages/ai/src/providers/opencode.ts:27] |
| `OPENCODE_MODELS_URL` | 自定义 models.dev 拉取 URL | [E: packages/cli/src/server-process.ts:119] |
| `OPENCODE_MODELS_PATH` | 本地模型目录 JSON 文件路径 | [E: packages/cli/src/server-process.ts:120] |
| `OPENCODE_DISABLE_MODELS_FETCH` | 禁用远程模型目录拉取 | [E: packages/cli/src/server-process.ts:121] |
| `OPENCODE_DISABLE_FREE_MODELS` | 隐藏免费模型 | [E: packages/core/src/model.ts:152] |
| `OPENCODE_DISABLE_GZIP` | 关闭向 OpenCode 域名的请求体 gzip 压缩 | [E: packages/core/src/model-resolver.ts:362] |
| `OPENCODE_DISABLE_CLAUDE_CODE` | 同时禁用 `.claude` skills 与 `CLAUDE.md` 指令读取 | [E: packages/cli/src/server-process.ts:130] |
| `OPENCODE_DISABLE_CLAUDE_CODE_SKILLS` | 仅禁用 `.claude` skills | [E: packages/cli/src/server-process.ts:131] |
| `OPENCODE_DISABLE_CLAUDE_CODE_PROMPT` | 仅禁用 `CLAUDE.md` 指令 | [E: packages/cli/src/server-process.ts:139] |
| `OPENCODE_CLAUDE_PATH` | 覆盖 `claude` 可执行文件路径 | [E: packages/core/src/plugin/provider/claude-agent/claude/io.ts:27] |
| `OPENCODE_FILEWATCHER_DISABLE` / `OPENCODE_DISABLE_FILEWATCHER` / `OPENCODE_EXPERIMENTAL_DISABLE_FILEWATCHER` | 关闭文件监听器（按顺序取首个非空值） | [E: packages/cli/src/server-process.ts:147] |
| `OPENCODE_DISABLE_FFF` | 开关 fff 文件索引（Windows 默认关，其他平台默认开） | [E: packages/cli/src/server-process.ts:152] |

### 二进制路径、CLI 运行时、观测与注入变量

| 变量名 | 用途 | 关键锚点 |
|---|---|---|
| `OPENCODE_CLIENT` | 上报客户端名（回退 compile-time `OPENCODE_ARTIFACT`） | [E: packages/cli/src/index.ts:171] · [E: packages/cli/src/server-process.ts:105] |
| `OPENCODE_DISABLE_AUTOUPDATE` | 关闭 CLI 自动更新 | [E: packages/cli/src/services/updater.ts:609] |
| `OPENCODE_PRINT_LOGS` / `OPENCODE_LOG_LEVEL` | 日志打印到 stderr 与日志等级覆写 | [E: packages/util/src/observability/logging.ts:160] · [E: packages/util/src/observability/logging.ts:165] |
| `OPENCODE_DIRECT_TRACE` | 启用 `mini-host` 直连启动 trace 输出 | [E: packages/cli/src/mini-host.ts:50] |
| `OPENCODE_SHOW_TTFD` | 显示 TUI 首帧耗时（`1`/`true`） | [E: packages/cli/src/mini-host.ts:164] |
| `OPENCODE_SIMULATE` | 启用仿真模式 | [E: packages/cli/src/server-process.ts:114] |
| `OPENCODE_WEB_DIR` | 自定义静态 Web UI 资产目录 | [E: packages/cli/src/app-assets.ts:25] |
| `OPENCODE_GIT_BASH_PATH` | Windows Git Bash 路径 | [E: packages/cli/src/server-process.ts:143] |
| `OPENCODE_NODE_PTY_PATH` | 自定义 `@lydell/node-pty` 加载路径 | [E: packages/core/src/pty/pty.node.ts:8] |
| `OPENCODE_PTY_BIN` / `OPENCODE_PTY_HANDOFF` | 持久 PTY daemon 二进制路径与交接控制 | [E: packages/core/src/persistent-pty/binary.bun.ts:8] · [E: packages/cli/src/server-process.ts:49] |
| `OPENCODE_PARCEL_WATCHER_PATH` | 自定义 parcel watcher 原生绑定路径 | [E: packages/core/src/filesystem/watcher-binding.ts:11] |
| `OPENCODE_PHOTON_WASM_PATH` | 自定义 `photon_rs_bg.wasm` 路径 | [E: packages/core/src/image/photon-wasm.node.ts:3] |
| `OPENCODE_RIPGREP_PATH` | 随包解包的 `rg` 路径 | [E: packages/core/src/ripgrep/binary.ts:96] |
| `OPENCODE_REPO_CLONE_GITHUB_BASE_URL` | GitHub 仓库克隆基址覆写 | [E: packages/core/src/repository.ts:165] |
| `OPENCODE_SERVICE_BIND_TIMEOUT_MS` | 测试下服务端口竞争等待超时 | [E: packages/cli/src/server-process.ts:187] |
| `OPENCODE_SERVICE_REGISTRATION_INTERVAL_MS` | 测试下服务注册心跳间隔 | [E: packages/cli/src/server-process.ts:164] |
| `OPENCODE_SSH_ASKPASS_PORT` / `OPENCODE_SSH_ASKPASS_TOKEN` | SSH askpass 回调端口与鉴权 token | [E: packages/cli/src/ssh-askpass.ts:11] · [E: packages/cli/src/ssh-askpass.ts:18] |
| `OPENCODE_TERMINAL` | **由 PTY/Shell 运行时注入子进程**为 `"1"`（非宿主输入变量） | [E: packages/core/src/pty.ts:188] · [E: packages/core/src/shell.ts:81] |
| `OPENCODE_TUI_CHANNEL` | 传给 TUI 的构建频道 | [E: packages/cli/src/commands/handlers/default.ts:110] |
| `OPENCODE_SESSION_ID` | **由 Shell 工具注入子进程**的会话 ID（连同 `AGENT=1`、`OPENCODE=1`、`AI_AGENT=opencode`） | [E: packages/core/src/tool/plugin/shell.ts:633] · [E: packages/core/src/tool/plugin/shell.ts:636] |
| `OPENCODE_WORKTREE_BASE` / `OPENCODE_WORKTREE_PATH` | **由 Worktree 钩子注入**的源目录与新建 worktree 路径 | [E: packages/core/src/worktree.ts:249] |

### 非运行时 env 的同名 `OPENCODE_*` 标识符（防混淆）

- **编译期 `declare const` 与派生常量**：`OPENCODE_VERSION`、`OPENCODE_CHANNEL`、`OPENCODE_ARTIFACT`、`OPENCODE_RELEASE_HIGHLIGHTS` [E: packages/cli/src/version.ts:4]、`OPENCODE_HIGHLIGHTS`（由 `OPENCODE_RELEASE_HIGHLIGHTS` 解析导出） [E: packages/cli/src/version.ts:26]、`OPENCODE_LOCAL`（`channel === "local"`） [E: packages/cli/src/version.ts:28]、`OPENCODE_CLI_NAME`（TS CLI 中为 `declare const` [E: packages/cli/src/commands/commands.ts:32]，Rust `cli-rs` 则在运行时通过 `std::env::var("OPENCODE_CLI_NAME")` 读取 [E: packages/cli-rs/crates/cli/src/help.rs:38]）、`OPENCODE_LIBC` [E: packages/core/src/filesystem/watcher-binding.ts:3]。
- **文件魔数常量**：`OPENCODE_CODEMODE_SNAPSHOT`（Code Mode 快照头魔数，非环境变量） [E: packages/core/src/codemode/snapshot-file.ts:11]。
- **提示词占位符**：`${OPENCODE_TOOL_GUIDANCE}`（模板替换占位符，非环境变量） [E: packages/core/src/session/system-prompt.ts:37]。
- **注释提及**：`OPENCODE_GITLAB_AUTH_CLIENT_ID` 仅见于 `gitlab.ts` 注释（历史插件变量说明），当前源码不读取 [E: packages/core/src/plugin/provider/gitlab.ts:28]。

## 4. 关键非 `OPENCODE_*` 环境变量

- **观测与网络**：`OTEL_EXPORTER_OTLP_ENDPOINT`、`OTEL_EXPORTER_OTLP_HEADERS` [E: packages/cli/src/index.ts:169]、`NO_PROXY`。
- **终端与路径**：`NO_COLOR`、`COLORTERM`、`COLORFGBG`、`TERM`、`TERM_PROGRAM`、`SHELL`、`COMSPEC`、`PATH`、`PATHEXT`、`HOME`、`APPDATA`、`XDG_CONFIG_HOME`、`XDG_STATE_HOME`、`ZDOTDIR`、`LANG`、`LC_ALL`、`LC_CTYPE`、`DEVELOPER_DIR`、`OSC7577_TOKEN`、`SSH_ASKPASS_PROMPT`。
- **Git 隔离**：`GIT_CONFIG_GLOBAL`、`GIT_CONFIG_NOSYSTEM`、`GIT_CONFIG_SYSTEM` [E: packages/core/src/git.ts:256]。
- **Provider / Cloud 专有**：
  - AWS / Bedrock：`AWS_CONFIG_FILE`、`AWS_SHARED_CREDENTIALS_FILE`、`AWS_REGION`、`AWS_DEFAULT_REGION`
  - Azure：`AZURE_RESOURCE_NAME`、`AZURE_COGNITIVE_SERVICES_RESOURCE_NAME`
  - Google Vertex：`GOOGLE_CLOUD_PROJECT`、`GOOGLE_VERTEX_PROJECT`、`GCP_PROJECT`、`GCLOUD_PROJECT`、`GOOGLE_CLOUD_LOCATION`、`GOOGLE_VERTEX_LOCATION`、`VERTEX_LOCATION`、`CLOUDSDK_CONFIG`
  - Claude Agent SDK：`ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL`、`ANTHROPIC_CUSTOM_HEADERS`、`API_TIMEOUT_MS`、`CLAUDE_CONFIG_DIR`、`CLAUDE_CODE_EXTRA_BODY`、`CLAUDE_STREAM_IDLE_TIMEOUT_MS`
  - Cloudflare：`CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_GATEWAY_ID`
  - GitLab：`GITLAB_INSTANCE_URL`、`GITLAB_OAUTH_CLIENT_ID`、`GITLAB_TOKEN`
  - 其他：`DATABRICKS_HOST`、`MODAL_PROXY_TOKEN`、`AICORE_SERVICE_KEY`、`AICORE_DEPLOYMENT_ID`、`AICORE_RESOURCE_GROUP`、`SNOWFLAKE_ACCOUNT`、`SNOWFLAKE_CORTEX_PAT`、`SNOWFLAKE_CORTEX_TOKEN`。

## Sources

- `packages/core/src/flag.ts`
- `packages/core/src/flag/resolve.ts`
- `packages/schema/src/config/flag.ts`
- `packages/cli/src/env.ts`
- `packages/cli/src/server-process.ts`
- `packages/cli/src/database-path.ts`
- `packages/cli/src/config/config.ts`
- `packages/cli/src/app-assets.ts`
- `packages/cli/src/index.ts`
- `packages/cli/src/mini-host.ts`
- `packages/cli/src/ssh-askpass.ts`
- `packages/cli/src/version.ts`
- `packages/core/src/model.ts`
- `packages/core/src/model-resolver.ts`
- `packages/core/src/repository.ts`
- `packages/core/src/worktree.ts`
- `packages/core/src/tool/plugin/shell.ts`
- `packages/core/src/shell.ts`
- `packages/core/src/pty.ts`
- `packages/cli/src/commands/commands.ts`
- `packages/cli-rs/crates/cli/src/help.rs`
- `packages/core/src/plugin/provider/gitlab.ts`
- `packages/util/src/global.ts`
- `packages/util/src/observability/logging.ts`

## 相关

- [V2 配置 Schema](../surface/config/v2-schema.md)
- [配置加载子系统](../subsystems/persistence/config-loading.md)
- [安装与更新子系统](../subsystems/persistence/installation.md)
- [配置键全集目录](./config-keys.md)
