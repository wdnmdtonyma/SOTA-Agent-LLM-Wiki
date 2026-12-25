# UPDATE SCOPE — Pi Wiki（`b9ab918c62` → `cd9c7cd4bc`）

> 日期：2026-12-25
>
> **base**（上一轮 verified / 父仓旧 gitlink）：`b9ab918c626ad3dd5edb58de037540f9467def88`（产品 **1.0.3**）
>
> **target**（官方 `earendil-works/pi` `origin/main` 冻结快照）：`cd9c7cd4bcb93a318d99a7d6e2ccc9cea3aac6c7`（短 SHA **`cd9c7cd4bc`**，产品 **1.11.0** + `[Unreleased]`）
>
> 方法以 `RUN.md` 与 `conventions.md` 为准：影响分级 → 退役/新增节点 → 安全精确 `[E:]` rebase → 5 波并行写作 → reconcile & 共享索引更新 → 独立 L2（38 页）→ L3 修正 → reconcile ×2 → lint。

## 1. 上游跨度

```text
9,423 commits
8,771 files changed, 1,627,459 insertions(+), 68,740 deletions(-)
git diff --name-status --find-renames: 7,606 A / 246 D / 916 M / 3 R
```

覆盖发布：`v1.0.4`–`v1.11.0` + `[Unreleased]`（Radius MCP install description 与 `bash` spawn timer fix `#11613`）。HEAD：`fix(pi-roam): Back puts a transcript standing on its end at its new end`。

## 2. 机械 Rebase 与影响分级

1. `node docs/llm-wiki/pi/tools/rebase-evidence.mjs b9ab918c62... cd9c7cd4bc... HEAD --write --safe-only`：
   - 178 个文件，32,205 条引用；精确匹配 28,384（改写 21,627）；跳过低置信 3,067（contextual 2,824 / fuzzy 243）；unresolved 754。
2. 对照 184 个留存节点（已剔除 11 个退役节点）与 `[E:]` 引用路径（`_staging/impact-cd9c7cd4bc.json`）：

| 分级 | 数量 | 处理 |
|---|---:|---|
| A-BROKEN | 30 | 源码迁移/删除处全部重写并替换失效路径 |
| B-HEAVY | 58 | 重点核对语义变更与跳过锚点 |
| C-DRIFT | 93 | 逐批核对 diff 与未 rebase 锚点 |
| D-CLEAN | 3 | 复核并 bump SHA |

## 3. 节点清单变更（195 → 190）

### 退役（11 个，源码已删除）
- `surface.sdk.remote-session`
- `subsys.protocol.wire-protocol`、`subsys.protocol.cbor-framing`
- `subsys.client.remote-session-client`、`subsys.client.session-leases`、`subsys.client.unix-transport`
- `subsys.server.session-server`、`subsys.server.live-sessions`、`subsys.server.protocol-adapters`、`subsys.server.unix-transport`
- `subsys.coding-agent.experimental-cli`

并移除空的 `subsystems/{protocol,client,server}` 目录；`packages/coding-agent/src/experimental/source-resolver.ts` 仍保留并被 `pi-test.sh` 等引用。

### 新增（6 个）
- `subsys.schema.validator`（`subsystems/schema/validator.md`，`pkg: schema`）
- `subsys.env.remote-execution`（`subsystems/env/remote-execution.md`，`pkg: env`）
- `subsys.chord.plugins-surfaces`（`subsystems/chord/plugins-surfaces.md`，`pkg: chord`）
- `subsys.ai.google-interactions`（`subsystems/ai/google-interactions.md`，`pkg: ai`）
- `surface.roam.overview`（`surface/roam/overview.md`，`pkg: roam`）
- `subsys.roam.architecture`（`subsystems/roam/architecture.md`，`pkg: roam`）

分布：T0 `12` / T1 `37` / T2 `110` / T3 `31`，合计 **190**。

## 4. 主要架构与能力变化

- **Monorepo**：12 个 `packages/*`（移除 `protocol`/`client`/`server`，新增 `schema`/`env`）、3 个 `apps/*`（`roam` `1.11.0` + `roam-mac` SwiftUI/`PiKit` + `roam-windows` WinUI 3/WebView2）、3 个 workspace extension examples（`sandbox` 已删，`custom-provider-gitlab-duo` 不在根 `workspaces`）；公开包锁步 **1.11.0**；TypeScript **7.1.1-rc**；根 `build` 顺序：`telemetry → schema → chord → tui → codemode → mcp → ai → durable → env → agent → coding-agent`。
- **解耦**：`pi-coding-agent` 在 v1.2.0 移除对 `@earendil-works/chord` 的依赖，改依赖 `@earendil-works/pi-schema`；`core/provider-attribution.ts` 在 v1.4.0 移除；install telemetry（`core/telemetry.ts`、`/api/report-install`、`enableInstallTelemetry`、`PI_TELEMETRY`）在 v1.7.0 移除。
- **Chord v2**：整体重构为 `contracts`/`data`/`delta`/`documents`/`host`/`jobs`/`links`/`registries`/`store`/`plugins`/`http`/`surfaces`/`web`/`react`/`tui`/`sqlite`/`sync` 等子路径。
- **`pi-env` 与 `apps/roam`**：Rust `pi-env` daemon + Durable `RemoteExecutionEnv`/`LocalExecutionEnv`/`DaemonCommandsExecutionEnv`；`pi-roam`（Node `>=26.15.1`）基于 Chord + Durable 的 supervisor/worker 架构与 **44** 个内置插件。
- **`pi-ai`**：`packages/ai/catalog/` 取代旧 `scripts/generate-models.ts`；`43` `builtinProviders()` + 独立导出的 `googleAiUltraProvider(client)`，`44` 静态 `*.models.ts` 分片；`19` wire APIs（`11` chat 含 `google-interactions`、`3` image 含 `openrouter-chat-images` 改名与新 `openrouter-images`/`pi-image`、`5` classifier 含 `openai-decisions`/`pi-decision`）；`models.json` 支持 `type: "image" | "classifier"` 与 overrides；Anthropic message threads、`kimi-coding` 转 `openai-completions`、切换模型丢弃异源 thinking block。
- **`pi-durable`**：5 存储后端（含 `IndexedDbStorage`、`SqliteStorage` schema v3、Chord `StoreStorage`），内置 `./codemode`/`./tool-search`/`./images`/`./tools`。
- **`pi-mcp` / `pi-codemode` / `pi-coding-agent` / `pi-tui`**：MCP `2026-07-28` 无状态协议与 `mcp.schema.json`（注：`52bddb5f7d` 已在 `6f9680ef3d` 回退）；codemode `api()` 查询与图片落盘；`ModelRuntime.dispose()`、`pi.appendUsage()`、`reachesTools`/`directCallError`/`registerPendingNamespace`、`--agent-dir`/`--no-mcp`/`--tools` 通配与 `+name`/`-name`、Windows `commandTransport: "env"`、OSC 7501/7577、`markdown.showLinkUrls`、`@` 纯路径补全、自适应帧率与 50k 行复用。

## 5. 工具与文档更新

- `tools/lint.mjs`：`PKGS` 新增 `schema`/`env`/`roam`，`SRC_TOKEN` 扩展至 `apps/`、`nix/`、`flake.{nix,lock}`。
- `tools/generate-model-catalog.mjs`：改读 `packages/ai/catalog/**` 并重生成 `reference/model-catalog.md`。
- `_staging/uncertainty-update-853a80d26c-interactive.md`：移除漂移的 `docs/sessions.md:34` `[E:]` 引用。
- `conventions.md`、`README.md`、`RUN.md`、`llms.txt`、`index.json` 全部同步至 `cd9c7cd4bc` 与 190 节点。

## 6. L2 证伪与验证边界

详见 `_research/update-b9ab918c62-cd9c7cd4bc-l2.md`。5 个只读独立 verifier 覆盖 **38 / 190** 页（>6,399 条 `[E:]`），全部 catalog 计数零错误；检出并经 5 个 L3 fixer 修正全部实质偏差与锚点漂移（一轮 L3，未做 L2b 复查）。其余 152 页为 writer 自核 + `lint.mjs` 全绿。未安装上游 `node_modules`，未跑上游测试。

## 7. 最终验证

```bash
git -C pi rev-parse HEAD              # cd9c7cd4bcb93a318d99a7d6e2ccc9cea3aac6c7
git -C pi status --porcelain          # 空（clean）
node docs/llm-wiki/pi/tools/reconcile.mjs
node docs/llm-wiki/pi/tools/reconcile.mjs   # 第二次：0 节点更新, 0 新节点登记
node docs/llm-wiki/pi/tools/lint.mjs        # 0 error(s), 0 warning(s)
```

父仓工作树 `pi` gitlink 指向 `cd9c7cd4bcb93a318d99a7d6e2ccc9cea3aac6c7`（改动未 commit，待用户确认）。
