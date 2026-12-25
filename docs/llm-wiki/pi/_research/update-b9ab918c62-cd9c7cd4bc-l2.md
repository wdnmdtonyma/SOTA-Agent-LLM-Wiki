# L2 verification — `b9ab918c62` → `cd9c7cd4bc`

## Scope facts

- official default branch: `origin/main`
- base: `b9ab918c626ad3dd5edb58de037540f9467def88` (`v1.0.3` + `[Unreleased]`)
- target: `cd9c7cd4bcb93a318d99a7d6e2ccc9cea3aac6c7` (`v1.11.0` + `[Unreleased]`)
- upstream span: **9,423** commits; **8,771** files changed; `+1,627,459 / -68,740`（`name-status`: **7,606 A / 246 D / 916 M / 3 R**）
- inventory delta: **195 → 190** verified nodes（−11 retired, +6 added; 0 planned）
- L2 coverage: **38 / 190** 高价值/新建/目录页经 5 个只读独立 verifier 对照 `pi/` 源码证伪（>6,399 条 `[E:]` 引用逐条核验），随后 5 个并行 L3 fixer 逐条修正（一轮 L3，未做 L2b 复查）。

## Independent verifier matrix

| Group | Pages | Result | Key findings fixed in L3 |
|---|---:|---|---|
| L2-A（Spine + `package-index`） | 6 | 4 PASS (NIT) / 2 FAIL → fixed | `packages/coding-agent/src/experimental/source-resolver.ts` 仍保留并被 18 处引用（并非整目录删除）；`packages/evals/package.json` 无 `engines`；`apps/roam/package.json` 省略 `private`；`package.json:68,71`、`apps/roam/package.json:129`、`durable/src/index.ts:34,41,161`、`durable/package.json:192-193` 等锚点修正；`ModelRuntime.streamSimple` 直走 `prepareRequest()`；`onErrorResponse` 时机与 `emitToolCall` 不吞错 |
| L2-B（新/重写包节点） | 7 | `surface/roam/overview.md` spotless；1 PASS (NIT) / 5 FAIL → fixed | `pi-env http` daemon 不跟随重定向，`MAX_REDIRECTS = 20` 在 TS 客户端 `src/http.ts:5,182,201`；`apps/roam` 实际不导入 `./tui`/`./tui/launcher`/`./compression`/`./telemetry-sqlite`（改为核实的 16 个子路径）；`apps/roam/src/api/v1/server.ts` 导出 `StdioTransport` 而非 `PipeTransport`（`worker.ts` 才导出 `PipeTransport`）；修正 `schema`/`env`/`chord`/`roam` 全部漂移源/README 锚点与 `tracker` (`>`) vs `diff` (`>=`) 边界 |
| L2-C（AI 协议与目录） | 9 | `image-generation.md` spotless；3 PASS (NIT) / 5 FAIL (anchors only) → fixed | 全部事实计数正确；修正 `provider-catalog.md` 27 行 `model-resolver.ts` `-1` 偏移、`provider-registry.md` `radius` 锚点、`google-interactions.md` 10 处锚点、`model-discovery.md` 与 `classifiers.md` 锚点、`model-catalog.md` 生成写入顺序描述、`wire-protocol-catalog.md` `fetch` 说明补全 `pi-image` 与 5 个 classifier |
| L2-D（MCP/Codemode/CA） | 8 | 2 spotless / 3 PASS (NIT) / 3 FAIL → fixed | `McpClient.initializeOrDiscover()` 在 `rejection === "stateless"` 时使用完整 `connectTimeoutMs()` 并在 `!answered && !isConnectionLost` 时直接重抛 `discoverError`；`src/experimental/source-resolver.ts` 仍保留；`sendUserMessage()` 默认 `expandPromptTemplates ?? false`；`core/provider-attribution.ts` 实于 **v1.4.0** 移除（`core/telemetry.ts`/`enableInstallTelemetry`/`PI_TELEMETRY` 实于 **v1.7.0** 移除）；`LISTEN_RETRY_DELAYS_MS` 在第 4 次连续快速断开时停止重试；`mcp-auth-refresh-<sha256 前 16 位>`；确认 `52bddb5f7d` 在 `6f9680ef3d` 回退 |
| L2-E（8 个核心 catalog） | 8 | 4 PASS (NIT) / 4 FAIL (anchors/stale text) → fixed | **全部 8 个 catalog 计数 0 错误**；修正 `env-vars.md` 右侧 `源` 列 76 处未 rebase 行号及 2 处 `docs/environment-variables.md` 锚点（复核 121/121）；修正 `extension-events.md` 9 处 `docs/extensions.md` 漂移锚点；修正 `cli-flags.md` 残留 `62→66`、6 处 `printHelp()` 与 Commands 锚点及 `--local` 漏列 `pi mcp login/logout`；修正 `rpc-methods.md` `new_session` / `success()` 锚点与类型顺序 |

## Catalog audit (`cd9c7cd4bc`)

| 面 | `b9ab918c62` | `cd9c7cd4bc` |
|---|---:|---:|
| `builtinProviders()` | 42 | **43**（+`qwen-token-plan-individual-cn`；`googleAiUltraProvider` 单独导出） |
| 静态 `*.models.ts` 分片 | 42 | **44**（+`google-ai-ultra`、`qwen-token-plan-individual-cn`） |
| Wire APIs（chat / image / classifier） | 10 / 1 / 3（14） | **11 / 3 / 5（19）** |
| Built-in tools | 8 | **8** |
| Config keys | 93 | **101**（59 top-level + 36 nested + 6 `packages[]`） |
| Built-in slash commands | 24 | **24** |
| Keybindings（TUI + App） | 90 | **90**（47 + 43） |
| `ExtensionAPI.on` 事件 | 41 | **41** |
| RPC commands | 33 | **33** |
| CLI flags（global + subcommand） | 62 | **66**（43 + 23） |
| Env vars | 110 | **121**（120 具名 + 1 动态规则） |
| Interactive components | 48 | **51** |
| `pi-tui` 导出组件类 | 16 | **16**（`src/components/` 下 18 个 `.ts` 文件） |

## Remaining boundaries

- 独立 L2 覆盖 38 / 190 页；其余 152 页由 writer subagent 对照 `pi/` 源码自核并通过 `lint.mjs`（0 error / 0 warning），未逐页独立 L2。
- L3 修正后直接跑了源码逐行核验、`reconcile.mjs` 与 `lint.mjs`，未再做第二轮 L2b 复查。
- 未安装上游 `node_modules` 或 Rust/Swift/.NET 工具链，未跑上游运行测试。
- `packages/ai/src/providers/data/*.json` 被 gitignore，模型明细字段以 `packages/ai/catalog/**` 生成器逻辑为准。
- 写作过程中核实 `52bddb5f7d`（预注册 OAuth client 拒绝时保留登录态）已在 `6f9680ef3d` 回退；`HEAD` 仍会在 `invalid_client`/`unauthorized_client` 时清空凭证（见 `_staging/uncertainty-update-cd9c7cd4bc-mcp-cm-tel.md`）。
