# Pi Wiki 增量更新简报（`b9ab918c62` → `cd9c7cd4bc`）

> 规范以 `../conventions.md` 为准。源码根：`pi/`（相对 wiki `../../../pi/`），已 checkout 到冻结 target **`cd9c7cd4bcb93a318d99a7d6e2ccc9cea3aac6c7`**（短 SHA **`cd9c7cd4bc`**）。base 为 **`b9ab918c626ad3dd5edb58de037540f9467def88`**（v1.0.3）。跨度：9,423 commits · 8,771 files changed（v1.0.4–v1.11.0 + `[Unreleased]`）。
> **硬纪律**：本简报只提供导航线索，**所有事实与 `[E: path:line]` 行号必须直接读 `pi/` 当前源码核实**，不得照抄简报或沿用失效行号。

## 1. Monorepo 结构与版本

- 公开包锁步版本 **`1.11.0`**（`coding-agent/CHANGELOG.md` 的 `[Unreleased]` 含 Radius MCP install description 与 bash spawn timer fix `#11613`）。
- 根 `packages/*` 共 **12** 个一阶源码包：`agent`, `ai`, `chord`, `codemode`, `coding-agent`, `durable`, `env` *(新增)*, `evals` *(private)*, `mcp`, `schema` *(新增)*, `telemetry`, `tui`。
- 新增 `apps/*`：**`apps/roam`**（`@earendil-works/pi-roam` `1.11.0`，Node `26.15.1+`）、**`apps/roam-mac`**（Swift/PiKit 原生 macOS App）、**`apps/roam-windows`**（C#/.NET 原生 Windows App）。
- 根 `workspaces` 仅列 3 个 extension examples：`with-deps`、`custom-provider-anthropic`、`gondolin`（v1.5.2，`private: true`）；`sandbox` 已删；`custom-provider-gitlab-duo` 仍在磁盘但**不在**根 `workspaces`。
- 根 `build` / `build:offline` 顺序：**`telemetry → schema → chord → tui → codemode → mcp → ai → durable → env → agent → coding-agent`**（`evals` 与 `apps/roam` 不在根 `build`）。
- 根工具链：TypeScript `7.1.1-rc`，`engines.node >=22.19.0`（`pi-roam` 需 Node `26.15.1+`）。
- `packages/coding-agent` 在 v1.2.0 **移除了对 `@earendil-works/chord` 的依赖**，新增 `@earendil-works/pi-schema` 依赖。

## 2. 已删除路径与退役节点（禁止再 cite）

已删除源码树：
- `packages/protocol/**`、`packages/client/**`、`packages/server/**`
- `packages/coding-agent/src/client/**`、`src/experimental/**`、`src/cli/experimental/**`
- `packages/coding-agent/src/core/telemetry.ts`、`core/provider-attribution.ts`（install telemetry `/api/report-install` 与 `enableInstallTelemetry` 在 v1.7.0 移除）
- `packages/ai/scripts/{generate-models,models-dev-reasoning-options,openrouter-catalog,openrouter-reasoning-options}.ts`（迁入 `packages/ai/catalog/**`）
- `packages/ai/src/utils/pi-user-agent.ts`（由 `packages/ai/src/utils/identity.ts` 取代）
- `packages/codemode/src/identifier.ts`（由 `packages/codemode/src/names.ts` 取代）
- `packages/coding-agent/src/modes/interactive/theme/theme-json.ts`（由 `theme-schema.ts` / `theme-tokens.ts` / `system-theme.ts` 取代）
- `packages/durable/src/harness/{events,output}.ts`、`packages/durable/src/session/observation.ts`
- `packages/coding-agent/test/{tool-search,experimental-cli-*}.test.ts`、`examples/extensions/sandbox/package.json`、`examples/plugins/pi-example-plugin/package.json`
- Chord 旧路径 `packages/chord/src/{api,types,bundler,node}.ts`、`src/facets/*`、`src/services/*`、`src/node/*`（已重构为 `src/{context,contracts,data,delta,documents,host,jobs,...}`）

已退役的 11 个 wiki 节点（**禁止**留在 `related:` 或正文 `.md` 链接里）：
`surface.sdk.remote-session`、`subsys.protocol.wire-protocol`、`subsys.protocol.cbor-framing`、`subsys.client.remote-session-client`、`subsys.client.session-leases`、`subsys.client.unix-transport`、`subsys.server.session-server`、`subsys.server.live-sessions`、`subsys.server.protocol-adapters`、`subsys.server.unix-transport`、`subsys.coding-agent.experimental-cli`。

新增 6 个 wiki 节点（可交叉引用）：
- `subsys.schema.validator` (`subsystems/schema/validator.md`)
- `subsys.env.remote-execution` (`subsystems/env/remote-execution.md`)
- `subsys.chord.plugins-surfaces` (`subsystems/chord/plugins-surfaces.md`)
- `subsys.ai.google-interactions` (`subsystems/ai/google-interactions.md`)
- `surface.roam.overview` (`surface/roam/overview.md`)
- `subsys.roam.architecture` (`subsystems/roam/architecture.md`)

## 3. 关键架构与行为变更（v1.0.4–v1.11.0）

### `pi-ai`
- `builtinProviders()` 现为 **43** 个 factory（新增 `qwen-token-plan-individual-cn`）；`providers/all.ts` 另导出 `googleAiUltraProvider(client)`（不进 `builtinProviders()`，由应用传入自有 Google client 注册）；静态 `*.models.ts` 分片共 **44** 个。
- Wire API 共 **19** 个：`KnownApi` **11**（新增 `google-interactions`），`KnownImageApi` **3**（原 chat-completions 版改名为 `openrouter-chat-images`，新 `openrouter-images` 对应 `POST /images`，另加 `pi-image`），`KnownClassifierApi` **5**（`typesafe-system-one`、`cloudflare-workers-ai-system-one`、`llama-cpp-classify`、`openai-decisions`、`pi-decision`）。
- `models.json` 支持 `"type": "classifier" | "image"` 条目及 `imageModelOverrides` / `classifierModelOverrides`。
- Anthropic message threads、`kimi-coding` 切到 OpenAI Chat Completions（`/coding/v1`）、切换模型时丢弃异源模型 thinking block、OpenRouter per-key 模型列表、`after_provider_response` 在 4xx/5xx 与每次重试均触发、`Usage.cost.totalFromProvider`、`AssistantMessage.responseModel`。

### `pi-coding-agent` / `pi-tui` / `pi-mcp` / `pi-codemode`
- CLI：`--agent-dir <dir>`、`--no-mcp`、`--tools` / `--exclude-tools` 支持 `*` 通配与 `+name`/`-name` 增删、`pi auth login|logout <provider>`（`cli/auth-login.ts`、`cli/auth-logout.ts`）。
- API：`ModelRuntime.dispose()`、`ToolDefinition.directCallError(name, loadout)`、`ToolDefinition.reachesTools`、namespace `aliases`、`pi.registerPendingNamespace()` / `pi.getPendingNamespaces()`、`pi.appendUsage()`、`BeforeAgentStartEvent` 在空闲 `sendMessage(..., { triggerTurn: true })` 时也会触发、`agent_settled.aborted`、`tool_execution_end.durationMs`、`outputPad`。
- MCP：支持无状态修订 `2026-07-28`（`server/discover`、`subscriptions/listen`、`mcp.json` 中 `"protocol": "2026-07-28"`）、发布 `mcp.schema.json`、pre-registered OAuth client 被拒时保留登录态（`52bddb5f7d`）、`cross-spawn` 7.1.2。
- Codemode：`api()` 查询、图片结果落盘与 `tools.read()` 返回 image block、`models.classify()` 支持 `images` 与 `responseId`、`models.generateImages()` 支持 `{ aspectRatio, size }` 及 Radius / OpenRouter `/images`、worker 池排队（`PI_CODEMODE_MAX_WORKERS`）。
- Windows `getShellConfig()` breaking change：Git Bash / `bash.exe`（除 WSL）返回 `commandTransport: "env"` 与 `SHELL_COMMAND_ENV_VAR`。
- `SessionManager.open(path)` 无 `sessionDir` 时新会话落到 session cwd 默认目录；新增 `getCustomSessionDir()`；`usesDefaultSessionDir()` 语义更新。
- TUI/交互：`markdown.showLinkUrls`、`file://` 可点击文件链接、`@` 补全插入纯路径、OSC 7501 `program-status-reporter.ts`（`blockedKind` / `blocked`）、OSC 7577 program resume、`PI_CLIPBOARD_OSC52=1`、`PI_SELF_UPDATE_COMMAND` / `selfUpdateCommand`、Radius 默认推荐模型与 footer `(sub)` / `(payg)` 计费标识（`core/billing.ts`、`core/radius-mcp.ts`）、分项 transcript notice 设置、自适应流式帧间隔与 50k 行 transcript 复用。

## 4. 写作与 L1 校验纪律

1. **只改本批分配的节点 `.md` 文件**；严禁改 `index.json`、`llms.txt`、`README.md`、`reference/uncertainty.md`、`tools/*`、`pi/` 或别批节点。
2. 先读 `impact-cd9c7cd4bc.json` 中本批节点的 `missing`、`bad_anchors`、`unchanged_cites_in_modified_files`，再查源码（`git -C pi diff b9ab918c62 cd9c7cd4bc -- <paths>` 或直接读取目标文件带行号）。
3. **行号精确**：每个 `[E: path:line]` 必须落在真实可执行/声明代码行上，禁止空行、`//`/`/*`/`*` 注释行、尽量避免纯括号行（`}`/`});`）；不确定的论断降为 `[I]` 或 `[U]`。
4. **自包含禁词**：正文避开 `见上文`、`如前所述`、`见 Part`、`见上节`、`前面提到`、`as mentioned` 及英文独立词 `above`（改写为“超过”/`over`）。
5. Frontmatter 保持简单 YAML（勿在数组行加 `#` 注释、勿用 `|`/`>` 多行块）；写完后置 `status: verified`、`updated: cd9c7cd4bc`。
6. 完成后跑 `node docs/llm-wiki/pi/tools/lint.mjs`，过滤查看本批 `node:<path>` 行，确保本批 **0 error**（跨批/未更新链接除外）。未安装 `node_modules`，不要宣称跑过上游测试。
