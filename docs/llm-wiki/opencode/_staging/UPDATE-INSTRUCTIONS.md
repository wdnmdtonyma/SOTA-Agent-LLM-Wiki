# UPDATE INSTRUCTIONS — opencode wiki 2.x 重整（7945de2089 → b1bb6ba41f）

> 给所有 authoring subagent 用。事实一律以 `opencode/` checkout `b1bb6ba41f` 为准，**绝不**靠旧节点文案或本文件转述臆造。写每个节点前必须打开被引用的源文件核实符号、字段、行为与行号。

## 目标快照

- **base（上一轮 verified / v1.18.33）**: `7945de208964a49300d7f770d1a71d078db9a4c4`
- **target（官方 `anomalyco/opencode` `origin/dev`，已冻结）**: `b1bb6ba41f926619750a446c864d70b92dbdc26c`
- **短 SHA (`updated:`)**: `b1bb6ba41f`
- **跨度**: 16,515 commits · 20,789 files changed · +4,145,325 / -1,278,673
- **发布版本**: **`2.6.7`**（根 `package.json:5`）
- **工具链**: `bun@1.4.4`、`effect` `4.1.0`、`typescript` `npm:@typescript/typescript6@6.0.2`、`@typescript/native` `npm:typescript@7.1.0-beta`
- **workspace packages**: `package.json` `workspaces.packages`（`packages/*`、`packages/plugins/*`、`services/*`、`packages/data/*`）展开共 **36** 个 Bun workspace package；另有 Rust Cargo workspace（`packages/ai-rs`、`packages/cli-rs`、`packages/desktop`、`packages/process-daemon`）与 `sdks/vscode`。
- **V1 → V2 切换已完成**: `packages/opencode/` 已彻底删除；`packages/core/` 是唯一活跑运行时；`packages/llm/` 演进为多模态 `@opencode/ai`（`packages/ai`）并与 Rust `opencode-ai`（`packages/ai-rs`）通过共享 cassette 保持同步；`packages/desktop` 重写为 **OpenCode (Rune)**（Rust/WebGPU Cargo workspace），替代原 Electron + `packages/app`；原 `packages/{console,web,stats,function,enterprise,slack,storybook,containers}` 与 `sst.config.ts`/`infra/` 由 `packages/data/{app,core,server}`、`services/{site,data,update,files,legacy}` 与 `packages/plugins/*` 替代。

## 写作与 Lint 硬规则（违反任何一条会导致 `tools/lint.mjs` 报错或告警）

1. **只改自己批次分配的 `.md` 文件**，以及可选 `docs/llm-wiki/opencode/_staging/uncertainty-2x-<batch>.md`。**绝不要**修改 `index.json`、`llms.txt`、`README.md`、`conventions.md`、`RUN.md`、`reference/uncertainty.md`、`tools/*`、其它批次文件或 `opencode/` 源码。
2. **YAML Frontmatter 语法（极简解析器限制！）**:
   - `parseFrontmatter()` **只支持**单行 inline `[a, b, c]` 或空值后跟 `- item` 的块列表。**禁止**多行 `[ ... ]` 数组！路径多时用块列表：
     ```yaml
     ---
     id: tool.read
     title: Read 工具
     kind: tool
     tier: T1
     v: v2
     source:
       - packages/core/src/tool/plugin/read.ts
       - packages/core/src/tool/read-filesystem.ts
     symbols: [ReadTool, ReadToolFileSystem]
     related: [subsys.tools.v2, ref.tool-catalog]
     evidence: explicit
     status: verified
     updated: b1bb6ba41f
     ---
     ```
   - 必填键：`id`、`title`、`kind`、`tier`、`v`、`status`；写完必补 `source`、`symbols`、`related`、`evidence`、`updated: b1bb6ba41f`。
   - `id` 末段必须等于文件名（不含 `.md`）；`tier` 目录对应：`T0→spine/`、`T1→surface/`、`T2→subsystems/`、`T3→reference/`。
   - `kind` 取值：`flow | tool | surface | subsystem | reference | catalog`。
   - `v` 取值约定：OpenCode 2.x 运行时/工具/catalog 用 `v2`；仅 V1→V2 迁移与 legacy 兼容层（`config.v1-core`、`config.migration`、`peripheral.services-dist-legacy`）用 `shared`；TUI UI/clients/ai-rs/cli-rs/infra/peripheral/TUI reference/`ref.package-index`/`ref.uncertainty` 用 `na`。
   - 纯 `v2` / `na` 节点直接描述当前 2.x 实现，**不要**保留已删除 `packages/opencode` 的旧 V1/V2 双栏。
3. **正文结构**（见 `conventions.md`）：中文讲解、英文标识符/路径/符号；开头一句话 blockquote 定义 → `## 能回答的问题`（3–6 问）→ 主题 H2/H3（工具页按 Identity/用途定位/输入 schema/输出限制/权限/execute 走读/设计动机与 edge）→ `## Sources` → `## 相关`。
4. **证据锚点 `[E: path:line]`（相对 `opencode/`）**:
   - 每条 load-bearing 且非显然的论断就近挂 `[E: relative/path:line]`，核对真实源码行号。
   - **严禁**指向空行、注释行（`//`、`/*`、`*`）或文件外行号（lint 会 error）。
   - **避免**指向纯括号/标点行（如 `}`、`);`、`},`，lint 会 warning）。必须落在有实质声明/语句的代码行上！
   - **严禁**在 `[E: ...]` 中使用含 `[` 或 `]` 的路径（例如 SolidStart 路由 `[id]`、`[...slug]`，lint 正则会在首个 `]` 截断）！此类路由文件只用反引号路径 + `[I]` 标注，并在 `source:` 中写父目录。
   - 不确定的论断诚实标 `[I]` 或 `[U]`，并将 `[U]` 汇总写入 `_staging/uncertainty-2x-<batch>.md`。
5. **正文链接与 `## Sources` 规则**:
   - 任何指向非 `http(s)` 的 `.md` markdown 链接 `[label](foo.md)` 都会被 lint 当作 wiki 内部节点链接校验。**绝不要**把上游仓的 `.md` 写成 markdown 链接（如 `[session.md](specs/v2/session.md)`）！上游 `.md` 路径一律写成反引号 `` `specs/v2/session.md` `` 或 `[E: specs/v2/session.md:10]`。
   - 跨节点链接必须指向下方 180 节点清单里的**真实存在路径**（相对当前 `.md` 文件路径），`related:` 中的 id 也必须全部来自下方 180 节点清单。**严禁**引用 48 个已退役节点（例如 `spine.v1-turn-loop`、`spine.v1-v2-relationship`、`tool.task`、`tool.webfetch`、`tool.lsp`、`tool.plan-exit`、`tool.invalid`、`tool.external-directory`、`cli.opencode-yargs`、`config.v1-misc`、`config.v1-providers-mcp-lsp`、`config.v2-compat`、`plugin-api.v1-hooks`、`server-api.v1-routes`、`subsys.tools.v1`、`session-v1.*`、`session-v2.system-context-*`、`model-layer.provider-registry-v1`、`model-layer.provider-transforms`、`execution.patch-v1`、`execution.permissions-v1`、`execution.shell-v1`、`integrations.ide`、`integrations.lsp`、`persistence.storage-v1`、`clients.app*`、`clients.console`、`clients.storybook`、`clients.web`、`infra.sst`、`peripheral.{containers,enterprise,function,slack,stats}`、`ref.{ai-sdk-provider-map,bash-arity,lsp-language-map,lsp-servers,tool-prompts,tool-schema-conversion}`）。
   - `## Sources` 中出现的所有 `packages/...`、`services/...`、`specs/...`、根文件等路径都必须真实存在于 `opencode/`。
6. **自包含禁词（lint warning！）**:
   - 正文（**含代码块、mermaid 图标签、英文引用**）中**禁止**出现：`见上文`、`如前所述`、`见 Part`、`见上节`、`前面提到`、`as mentioned`，以及独立英文单词 `above`（正则 `(?<![A-Za-z])above(?![A-Za-z])`！遇到源码注释/描述里的 `above` 请改写为 `earlier` / `preceding` / `上方` / `上述`）。
7. **不要**新建本批次之外的节点，**不要**起 subagent，**不要**跑 `git commit`，**不要**宣称上游 Bun/Cargo 测试已通过。完成前可用 python/node 脚本自检自己批次文件的 frontmatter、`[E: path:line]` 行内容、禁词与 `related:` id，确保 0 问题。

## 180 节点权威清单（`id | path | tier | v | kind`）

### T0 Spine (13)
- `spine.overview` | `spine/overview.md` | T0 | v2 | flow
- `spine.boot` | `spine/boot.md` | T0 | v2 | flow
- `spine.cli-to-session` | `spine/cli-to-session.md` | T0 | v2 | flow
- `spine.v2-overview` | `spine/v2-overview.md` | T0 | v2 | flow
- `spine.v2-admission` | `spine/v2-admission.md` | T0 | v2 | flow
- `spine.v2-coordinator` | `spine/v2-coordinator.md` | T0 | v2 | flow
- `spine.v2-provider-turn` | `spine/v2-provider-turn.md` | T0 | v2 | flow
- `spine.v2-context-epoch` | `spine/v2-context-epoch.md` | T0 | v2 | flow
- `spine.v2-event-sourcing` | `spine/v2-event-sourcing.md` | T0 | v2 | flow
- `spine.trace-first-prompt` | `spine/trace-first-prompt.md` | T0 | v2 | flow
- `spine.trace-tool-call` | `spine/trace-tool-call.md` | T0 | v2 | flow
- `spine.trace-steer-mid-turn` | `spine/trace-steer-mid-turn.md` | T0 | v2 | flow
- `spine.trace-compaction-overflow` | `spine/trace-compaction-overflow.md` | T0 | v2 | flow

### T1 Surface — Tools (25)
- `tool.read` | `surface/tools/read.md` | T1 | v2 | tool
- `tool.edit` | `surface/tools/edit.md` | T1 | v2 | tool
- `tool.write` | `surface/tools/write.md` | T1 | v2 | tool
- `tool.bash` | `surface/tools/bash.md` | T1 | v2 | tool
- `tool.glob` | `surface/tools/glob.md` | T1 | v2 | tool
- `tool.grep` | `surface/tools/grep.md` | T1 | v2 | tool
- `tool.apply-patch` | `surface/tools/apply-patch.md` | T1 | v2 | tool
- `tool.file-diff` | `surface/tools/file-diff.md` | T1 | v2 | tool
- `tool.todowrite` | `surface/tools/todowrite.md` | T1 | v2 | tool
- `tool.skill` | `surface/tools/skill.md` | T1 | v2 | tool
- `tool.question` | `surface/tools/question.md` | T1 | v2 | tool
- `tool.plan-goal` | `surface/tools/plan-goal.md` | T1 | v2 | tool
- `tool.execute` | `surface/tools/execute.md` | T1 | v2 | tool
- `tool.subagent` | `surface/tools/subagent.md` | T1 | v2 | tool
- `tool.session-control` | `surface/tools/session-control.md` | T1 | v2 | tool
- `tool.session-search` | `surface/tools/session-search.md` | T1 | v2 | tool
- `tool.artifact` | `surface/tools/artifact.md` | T1 | v2 | tool
- `tool.automation` | `surface/tools/automation.md` | T1 | v2 | tool
- `tool.machine` | `surface/tools/machine.md` | T1 | v2 | tool
- `tool.mcp-tools` | `surface/tools/mcp-tools.md` | T1 | v2 | tool
- `tool.media-generate` | `surface/tools/media-generate.md` | T1 | v2 | tool
- `tool.classify` | `surface/tools/classify.md` | T1 | v2 | tool
- `tool.opencode` | `surface/tools/opencode.md` | T1 | v2 | tool
- `tool.websearch` | `surface/tools/websearch.md` | T1 | v2 | tool
- `tool.browser` | `surface/tools/browser.md` | T1 | v2 | tool

### T1 Surface — Agents / Prompts / CLI / Config / Providers / API / SDK / Plugins (24)
- `agent.builtins` | `surface/agents/builtins.md` | T1 | v2 | surface
- `agent.config` | `surface/agents/config.md` | T1 | v2 | surface
- `prompt.system-prompts` | `surface/prompts/system-prompts.md` | T1 | v2 | surface
- `cli.lildax-framework` | `surface/cli/lildax-framework.md` | T1 | v2 | surface
- `cli.commands` | `surface/cli/commands.md` | T1 | v2 | catalog
- `cli.run` | `surface/cli/run.md` | T1 | v2 | surface
- `config.v2-schema` | `surface/config/v2-schema.md` | T1 | v2 | surface
- `config.v2-integrations` | `surface/config/v2-integrations.md` | T1 | v2 | surface
- `config.v1-core` | `surface/config/v1-core.md` | T1 | shared | surface
- `config.migration` | `surface/config/migration.md` | T1 | shared | surface
- `config.tui` | `surface/config/tui.md` | T1 | na | surface
- `provider.resolution` | `surface/providers/resolution.md` | T1 | v2 | surface
- `provider.auth-accounts` | `surface/providers/auth-accounts.md` | T1 | v2 | surface
- `provider.catalog` | `surface/providers/catalog.md` | T1 | v2 | catalog
- `provider.snowflake-cortex` | `surface/providers/snowflake-cortex.md` | T1 | v2 | surface
- `provider.claude-agent` | `surface/providers/claude-agent.md` | T1 | v2 | surface
- `server-api.overview` | `surface/server-api/overview.md` | T1 | v2 | surface
- `server-api.v2-routes` | `surface/server-api/v2-routes.md` | T1 | v2 | catalog
- `server-api.v2-routes-ext` | `surface/server-api/v2-routes-ext.md` | T1 | v2 | catalog
- `sdk.overview` | `surface/sdk/overview.md` | T1 | v2 | surface
- `sdk.surface` | `surface/sdk/surface.md` | T1 | v2 | catalog
- `plugin-api.v2-hooks` | `surface/plugin-api/v2-hooks.md` | T1 | v2 | catalog
- `plugin-api.tui` | `surface/plugin-api/tui.md` | T1 | na | surface
- `plugin-api.official-plugins` | `surface/plugin-api/official-plugins.md` | T1 | v2 | surface

### T2 Subsystems (92)
- `subsys.tools.v2` | `subsystems/tools/v2.md` | T2 | v2 | subsystem
- `subsys.tools.output-bounding` | `subsystems/tools/output-bounding.md` | T2 | v2 | subsystem
- `subsys.tools.codemode` | `subsystems/tools/codemode.md` | T2 | v2 | subsystem
- `subsys.tools.input-repair-policy` | `subsystems/tools/input-repair-policy.md` | T2 | v2 | subsystem
- `session-v2.inbox` | `subsystems/session-v2/inbox.md` | T2 | v2 | subsystem
- `session-v2.context-instructions` | `subsystems/session-v2/context-instructions.md` | T2 | v2 | subsystem
- `session-v2.history-selection` | `subsystems/session-v2/history-selection.md` | T2 | v2 | subsystem
- `session-v2.projector` | `subsystems/session-v2/projector.md` | T2 | v2 | subsystem
- `session-v2.llm-event-publisher` | `subsystems/session-v2/llm-event-publisher.md` | T2 | v2 | subsystem
- `session-v2.message-lowering` | `subsystems/session-v2/message-lowering.md` | T2 | v2 | subsystem
- `session-v2.model-resolution` | `subsystems/session-v2/model-resolution.md` | T2 | v2 | subsystem
- `session-v2.compaction` | `subsystems/session-v2/compaction.md` | T2 | v2 | subsystem
- `session-v2.location-wiring` | `subsystems/session-v2/location-wiring.md` | T2 | v2 | subsystem
- `session-v2.subagents-background` | `subsystems/session-v2/subagents-background.md` | T2 | v2 | subsystem
- `session-v2.search-revert-transfer` | `subsystems/session-v2/search-revert-transfer.md` | T2 | v2 | subsystem
- `session-v2.usage-stats-errors` | `subsystems/session-v2/usage-stats-errors.md` | T2 | v2 | subsystem
- `model-layer.llm-protocol-engine` | `subsystems/model-layer/llm-protocol-engine.md` | T2 | v2 | subsystem
- `model-layer.llm-schema` | `subsystems/model-layer/llm-schema.md` | T2 | v2 | subsystem
- `model-layer.llm-protocols` | `subsystems/model-layer/llm-protocols.md` | T2 | v2 | subsystem
- `model-layer.llm-tools` | `subsystems/model-layer/llm-tools.md` | T2 | v2 | subsystem
- `model-layer.ai-multimodal` | `subsystems/model-layer/ai-multimodal.md` | T2 | v2 | subsystem
- `model-layer.ai-rs` | `subsystems/model-layer/ai-rs.md` | T2 | na | subsystem
- `model-layer.auth` | `subsystems/model-layer/auth.md` | T2 | v2 | subsystem
- `model-layer.copilot` | `subsystems/model-layer/copilot.md` | T2 | v2 | subsystem
- `model-layer.model-catalog-v2` | `subsystems/model-layer/model-catalog-v2.md` | T2 | v2 | subsystem
- `model-layer.credential-v2` | `subsystems/model-layer/credential-v2.md` | T2 | v2 | subsystem
- `execution.permissions-v2` | `subsystems/execution/permissions-v2.md` | T2 | v2 | subsystem
- `execution.shell-v2` | `subsystems/execution/shell-v2.md` | T2 | v2 | subsystem
- `execution.core-shell-v2` | `subsystems/execution/core-shell-v2.md` | T2 | v2 | subsystem
- `execution.patch-v2` | `subsystems/execution/patch-v2.md` | T2 | v2 | subsystem
- `execution.file-access-mutation` | `subsystems/execution/file-access-mutation.md` | T2 | v2 | subsystem
- `execution.snapshots` | `subsystems/execution/snapshots.md` | T2 | v2 | subsystem
- `execution.git` | `subsystems/execution/git.md` | T2 | v2 | subsystem
- `execution.worktree` | `subsystems/execution/worktree.md` | T2 | v2 | subsystem
- `execution.background` | `subsystems/execution/background.md` | T2 | v2 | subsystem
- `execution.pty` | `subsystems/execution/pty.md` | T2 | v2 | subsystem
- `execution.machines-environments` | `subsystems/execution/machines-environments.md` | T2 | v2 | subsystem
- `integrations.integration-v2` | `subsystems/integrations/integration-v2.md` | T2 | v2 | subsystem
- `integrations.mcp-client` | `subsystems/integrations/mcp-client.md` | T2 | v2 | subsystem
- `integrations.acp` | `subsystems/integrations/acp.md` | T2 | v2 | subsystem
- `integrations.skills` | `subsystems/integrations/skills.md` | T2 | v2 | subsystem
- `integrations.commands` | `subsystems/integrations/commands.md` | T2 | v2 | subsystem
- `integrations.formatters` | `subsystems/integrations/formatters.md` | T2 | v2 | subsystem
- `integrations.question` | `subsystems/integrations/question.md` | T2 | v2 | subsystem
- `integrations.image` | `subsystems/integrations/image.md` | T2 | v2 | subsystem
- `integrations.artifacts-automations` | `subsystems/integrations/artifacts-automations.md` | T2 | v2 | subsystem
- `integrations.push-voice` | `subsystems/integrations/push-voice.md` | T2 | v2 | subsystem
- `persistence.config-loading` | `subsystems/persistence/config-loading.md` | T2 | v2 | subsystem
- `persistence.database` | `subsystems/persistence/database.md` | T2 | v2 | subsystem
- `persistence.project-instance-location` | `subsystems/persistence/project-instance-location.md` | T2 | v2 | subsystem
- `persistence.repository-cache` | `subsystems/persistence/repository-cache.md` | T2 | v2 | subsystem
- `persistence.project-directories` | `subsystems/persistence/project-directories.md` | T2 | v2 | subsystem
- `persistence.eventing` | `subsystems/persistence/eventing.md` | T2 | v2 | subsystem
- `persistence.installation` | `subsystems/persistence/installation.md` | T2 | v2 | subsystem
- `persistence.filesystem-search` | `subsystems/persistence/filesystem-search.md` | T2 | v2 | subsystem
- `tui.architecture` | `subsystems/tui/architecture.md` | T2 | na | subsystem
- `tui.routing` | `subsystems/tui/routing.md` | T2 | na | subsystem
- `tui.sync-store` | `subsystems/tui/sync-store.md` | T2 | na | subsystem
- `tui.session-screen` | `subsystems/tui/session-screen.md` | T2 | na | subsystem
- `tui.home-screen` | `subsystems/tui/home-screen.md` | T2 | na | subsystem
- `tui.theming` | `subsystems/tui/theming.md` | T2 | na | subsystem
- `tui.keybindings` | `subsystems/tui/keybindings.md` | T2 | na | subsystem
- `tui.feature-plugins` | `subsystems/tui/feature-plugins.md` | T2 | na | subsystem
- `tui.prompt` | `subsystems/tui/prompt.md` | T2 | na | subsystem
- `tui.dialog-kit` | `subsystems/tui/dialog-kit.md` | T2 | na | subsystem
- `tui.runtime-hosting` | `subsystems/tui/runtime-hosting.md` | T2 | v2 | subsystem
- `tui.run-scrollback` | `subsystems/tui/run-scrollback.md` | T2 | v2 | subsystem
- `tui.cli-rs` | `subsystems/tui/cli-rs.md` | T2 | na | subsystem
- `server.http-server` | `subsystems/server/http-server.md` | T2 | v2 | subsystem
- `server.embedded-public-api` | `subsystems/server/embedded-public-api.md` | T2 | v2 | subsystem
- `server.sharing` | `subsystems/server/sharing.md` | T2 | v2 | subsystem
- `server.control-plane` | `subsystems/server/control-plane.md` | T2 | v2 | subsystem
- `server.observability` | `subsystems/server/observability.md` | T2 | v2 | subsystem
- `server.plugin-system` | `subsystems/server/plugin-system.md` | T2 | v2 | subsystem
- `clients.desktop` | `subsystems/clients/desktop.md` | T2 | na | subsystem
- `clients.rune-crates` | `subsystems/clients/rune-crates.md` | T2 | na | subsystem
- `clients.rune-features-plugins` | `subsystems/clients/rune-features-plugins.md` | T2 | na | subsystem
- `clients.rune-engines` | `subsystems/clients/rune-engines.md` | T2 | na | subsystem
- `clients.ui` | `subsystems/clients/ui.md` | T2 | na | subsystem
- `clients.rich-renderers` | `subsystems/clients/rich-renderers.md` | T2 | na | subsystem
- `infra.build-monorepo` | `subsystems/infra/build-monorepo.md` | T2 | na | subsystem
- `infra.native-binary-release` | `subsystems/infra/native-binary-release.md` | T2 | na | subsystem
- `infra.ci-workflows` | `subsystems/infra/ci-workflows.md` | T2 | na | subsystem
- `infra.nix` | `subsystems/infra/nix.md` | T2 | na | subsystem
- `peripheral.data-platform` | `subsystems/peripheral/data-platform.md` | T2 | na | subsystem
- `peripheral.service-site` | `subsystems/peripheral/service-site.md` | T2 | na | subsystem
- `peripheral.services-dist-legacy` | `subsystems/peripheral/services-dist-legacy.md` | T2 | shared | subsystem
- `peripheral.process-daemon` | `subsystems/peripheral/process-daemon.md` | T2 | na | subsystem
- `peripheral.simulation` | `subsystems/peripheral/simulation.md` | T2 | na | subsystem
- `peripheral.http-recorder` | `subsystems/peripheral/http-recorder.md` | T2 | na | subsystem
- `peripheral.effect-sqlite` | `subsystems/peripheral/effect-sqlite.md` | T2 | na | subsystem
- `peripheral.script-identity` | `subsystems/peripheral/script-identity.md` | T2 | na | subsystem

### T3 Reference (26)
- `ref.tool-interface` | `reference/tool-interface.md` | T3 | v2 | reference
- `ref.tool-wire-protocol` | `reference/tool-wire-protocol.md` | T3 | v2 | reference
- `ref.tool-catalog` | `reference/tool-catalog.md` | T3 | v2 | catalog
- `ref.llm-protocol-catalog` | `reference/llm-protocol-catalog.md` | T3 | v2 | catalog
- `ref.llm-provider-facade-catalog` | `reference/llm-provider-facade-catalog.md` | T3 | v2 | catalog
- `ref.llm-event-catalog` | `reference/llm-event-catalog.md` | T3 | v2 | catalog
- `ref.auth-combinators` | `reference/auth-combinators.md` | T3 | v2 | reference
- `ref.copilot-tool-catalog` | `reference/copilot-tool-catalog.md` | T3 | v2 | catalog
- `ref.reasoning-variant-tables` | `reference/reasoning-variant-tables.md` | T3 | v2 | catalog
- `ref.permission-actions` | `reference/permission-actions.md` | T3 | v2 | catalog
- `ref.patch-format` | `reference/patch-format.md` | T3 | v2 | reference
- `ref.config-keys` | `reference/config-keys.md` | T3 | v2 | catalog
- `ref.env-vars` | `reference/env-vars.md` | T3 | v2 | catalog
- `ref.db-schema` | `reference/db-schema.md` | T3 | v2 | catalog
- `ref.id-prefixes` | `reference/id-prefixes.md` | T3 | v2 | catalog
- `ref.formatters` | `reference/formatters.md` | T3 | v2 | catalog
- `ref.themes` | `reference/themes.md` | T3 | na | catalog
- `ref.keybinds` | `reference/keybinds.md` | T3 | na | catalog
- `ref.tui-slots` | `reference/tui-slots.md` | T3 | na | catalog
- `ref.tui-dialogs` | `reference/tui-dialogs.md` | T3 | na | catalog
- `ref.tui-api` | `reference/tui-api.md` | T3 | na | reference
- `ref.events` | `reference/events.md` | T3 | v2 | catalog
- `ref.glossary` | `reference/glossary.md` | T3 | v2 | reference
- `ref.uncertainty` | `reference/uncertainty.md` | T3 | na | reference (自动生成，勿手改)
- `ref.package-index` | `reference/package-index.md` | T3 | na | catalog
- `ref.data-model` | `reference/data-model.md` | T3 | v2 | reference
