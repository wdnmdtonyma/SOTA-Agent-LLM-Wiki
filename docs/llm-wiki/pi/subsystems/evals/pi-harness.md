---
id: subsys.evals.pi-harness
title: Pi 行为评测 Harness
kind: subsystem
tier: T2
pkg: evals
source:
  - packages/evals/package.json
  - packages/evals/README.md
  - packages/evals/src/cli.ts
  - packages/evals/src/docker.ts
  - packages/evals/src/plan.ts
  - packages/evals/src/harness.ts
  - packages/evals/evals/smoke.eval.ts
  - packages/evals/evals/documentation-audit.eval.ts
  - packages/evals/evals/codemode-tools.eval.ts
  - packages/evals/vitest.evals.config.ts
  - packages/evals/test/harness.test.ts
  - packages/evals/docker/entrypoint.ts
symbols:
  - PiCodingAgentInput
  - PiCodingAgentHarnessOptions
  - resolveModelSelection
  - applyIsolatedEnvironment
  - verifySystemPrompt
  - createPiCodingAgentHarness
  - DOCUMENTATION_EVAL_TOOLS
  - resolveDocumentationVariant
  - excludePiDocumentation
  - createPiDocumentationEvalHarness
  - buildImages
  - discoverCases
  - runTask
related:
  - subsys.evals.comparative-harness
  - subsys.coding-agent.agent-session
  - subsys.coding-agent.model-resolver
  - subsys.coding-agent.usage-accounting
evidence: explicit
status: verified
updated: cd9c7cd4bc
---

> 私有 `@earendil-works/pi-evals`（版本 **`1.11.0`**）把真实 `AgentSession` 适配成 `vitest-evals` harness。`evals/` 扁平用例分三组 Vitest project：`docs`（`*.docs.eval.ts`，由 `eval:docs` 在 Docker `without_docs` / `with_docs` 镜像成对跑）、`host`（`smoke.eval.ts`、`codemode-tools.eval.ts` 等非 docs/audit 用例）、`audit`（`documentation-audit.eval.ts`，按需 `eval:audit`）。另有独立 `lab/` 临时脚本目录用于真实模型 ad-hoc codemode 实验。[E: packages/evals/package.json:2] [E: packages/evals/package.json:3] [E: packages/evals/package.json:4] [E: packages/evals/README.md:7] [E: packages/evals/README.md:9] [E: packages/evals/README.md:10]

## 能回答的问题

- `eval` / `eval:host` / `eval:audit` / `eval:docs` 怎样分流用例？CLI 怎样解析 `--provider` / `--model` / `--runs-per-variant`？
- `createPiCodingAgentHarness()` 支持哪些配置项（含 `extensions`）与隔离/输出投影？
- 单 prompt、prompt/reload 序列、abort 与 cleanup 怎样执行？
- 隔离环境（临时 HOME、`PI_EVAL_*` 擦除、容器 sandbox）与认证从哪来？
- 文档 eval 默认工具为什么不含 shell？`createPiDocumentationEvalHarness()` 为何拒绝在 host 上跑？
- `smoke.eval.ts`、`documentation-audit.eval.ts` 与新增 `codemode-tools.eval.ts` 各验证什么？

## 职责边界

`@earendil-works/pi-evals` 是仓库私有包，不在根 `build` 中，不作为下游 runtime API 发布。[E: packages/evals/package.json:4]

`eval:host` 用 `--project host` 跑本机烟测与工具 loadout 比较；`eval:audit` 用 `--project audit` 按需跑全量文档审计；`eval:docs` 用 `node --experimental-strip-types src/cli.ts` 编排 Docker 比较；`eval` 先 `eval:host` 再 `eval:docs`，`--` 后的额外参数仅传给 `eval:docs`。[E: packages/evals/package.json:8] [E: packages/evals/package.json:9] [E: packages/evals/package.json:10] [E: packages/evals/package.json:11] [E: packages/evals/README.md:30]

文档 lift 的成对规划、镜像差异与 pass-rate 报告在 [subsys.evals.comparative-harness](./comparative-harness.md)。

## 关键文件

- `packages/evals/package.json`：脚本 `eval` / `eval:host` / `eval:audit` / `eval:docs` / `test`（走 `vitest.test.config.ts`）；已移除 `autoevals` 依赖，保留 `vitest-evals` 与 `@vitest-evals/core` `0.15.0`。[E: packages/evals/package.json:8] [E: packages/evals/package.json:9] [E: packages/evals/package.json:10] [E: packages/evals/package.json:11] [E: packages/evals/package.json:12] [E: packages/evals/package.json:18] [E: packages/evals/package.json:20]
- `packages/evals/vitest.evals.config.ts`：定义 `docs`、`host`（排除 `*.docs.eval.ts` 与 `documentation-audit.eval.ts`）、`audit` 三个 project；均 `fileParallelism: false`、`maxWorkers: 1`、timeout 300s；容器内 `PI_EVAL_CONTAINER === "1"` 不加 workspace source alias。[E: packages/evals/vitest.evals.config.ts:9] [E: packages/evals/vitest.evals.config.ts:10] [E: packages/evals/vitest.evals.config.ts:15] [E: packages/evals/vitest.evals.config.ts:16] [E: packages/evals/vitest.evals.config.ts:25] [E: packages/evals/vitest.evals.config.ts:26] [E: packages/evals/vitest.evals.config.ts:27] [E: packages/evals/vitest.evals.config.ts:36] [E: packages/evals/vitest.evals.config.ts:37] [E: packages/evals/vitest.evals.config.ts:56]
- `packages/evals/src/cli.ts`：`eval:docs` 编排入口。[E: packages/evals/src/cli.ts:27] [E: packages/evals/src/cli.ts:128] [E: packages/evals/src/cli.ts:151]
- `packages/evals/src/docker.ts`：`buildImages` / `discoverCases` / `runTask` / `requireEvalAuthFile`。[E: packages/evals/src/docker.ts:38] [E: packages/evals/src/docker.ts:101] [E: packages/evals/src/docker.ts:161]
- `packages/evals/src/harness.ts`：`createPiCodingAgentHarness`、`createPiDocumentationEvalHarness`、`DOCUMENTATION_EVAL_TOOLS`、隔离与 transcript/usage 投影。[E: packages/evals/src/harness.ts:473] [E: packages/evals/src/harness.ts:487] [E: packages/evals/src/harness.ts:520]
- `packages/evals/evals/smoke.eval.ts`、`documentation-audit.eval.ts`、`codemode-tools.eval.ts`：host 与 audit 套件。

## 数据模型

`PiCodingAgentInput` 是 prompt `string`，或 `{ type: "prompt"; content: string } | { type: "reload" }` 序列。[E: packages/evals/src/harness.ts:43]

`PiCodingAgentHarnessOptions` 含 `name`、`model`（`{ provider, id }`）、`noTools`、`tools`、`customTools`、新增 **`extensions?: readonly InlineExtension[]`**（如加载内置 `codemode` 或 `tool_search`）、`workspaceFiles`、`transformSystemPrompt`、`expectedPiDocumentation`；`output` 将 `{ response, session, systemPrompt, agentDir }` 投影为 JSON-safe 输出。[E: packages/evals/src/harness.ts:50] [E: packages/evals/src/harness.ts:51] [E: packages/evals/src/harness.ts:52] [E: packages/evals/src/harness.ts:53] [E: packages/evals/src/harness.ts:54] [E: packages/evals/src/harness.ts:55] [E: packages/evals/src/harness.ts:57] [E: packages/evals/src/harness.ts:58] [E: packages/evals/src/harness.ts:59] [E: packages/evals/src/harness.ts:60] [E: packages/evals/src/harness.ts:64]

`DOCUMENTATION_EVAL_TOOLS` 为 `["read", "write", "edit", "grep", "find", "ls"]`，不含 shell 与 web-search。[E: packages/evals/src/harness.ts:487] [E: packages/evals/README.md:99]

## Runner 与模型选择

`parseEvalCli` 接受 `--provider` / `--model` / `--runs-per-variant`、以 `.docs.eval.ts` 结尾的路径，以及 `-t` / `--testNamePattern`；`--provider` 与 `--model` 须成对，或来自 `PI_PROVIDER` / `PI_MODEL`。[E: packages/evals/src/cli.ts:24] [E: packages/evals/src/cli.ts:27] [E: packages/evals/src/cli.ts:71] [E: packages/evals/src/cli.ts:76] [E: packages/evals/src/cli.ts:115] `--runs-per-variant` / `PI_EVAL_RUNS_PER_VARIANT` 为正安全整数，缺省 1。[E: packages/evals/src/cli.ts:79] [E: packages/evals/src/cli.ts:80] [E: packages/evals/README.md:66]

`resolveModelSelection()` 优先 options 的 `{ provider, id }`，否则 trim 读取 `PI_PROVIDER` / `PI_MODEL`。[E: packages/evals/src/harness.ts:73] [E: packages/evals/src/harness.ts:77] `eval:host`、`eval:audit` 与 `eval:docs` 都需要 `PI_PROVIDER` 与 `PI_MODEL`。[E: packages/evals/README.md:24]

## eval:docs 控制流

1. `parseEvalCli` 解析 argv，创建 `packages/evals/.eval/<timestamp>_<UUID>/`（mode `0700`）。[E: packages/evals/src/cli.ts:27] [E: packages/evals/src/cli.ts:89] [E: packages/evals/src/cli.ts:128] [E: packages/evals/README.md:103]
2. `requireEvalAuthFile` 校验 host `auth.json` 含所选 provider 凭证。[E: packages/evals/src/docker.ts:67] [E: packages/evals/src/docker.ts:84]
3. `buildImages` 构建 `without_docs` 与 `with_docs` 两镜像（id 相同则 abort）。[E: packages/evals/src/docker.ts:38] [E: packages/evals/src/cli.ts:132]
4. `discoverCases` 要求两变体 cohort 一致，然后 `createTaskPlan` 生成交替队列。[E: packages/evals/src/cli.ts:144] [E: packages/evals/src/cli.ts:151] [E: packages/evals/src/plan.ts:1]
5. 写入 `protocol.json`（含 SHA-256 `protocolDigest`）与 `expected-runs.json`。[E: packages/evals/src/cli.ts:153] [E: packages/evals/src/cli.ts:168]
6. 逐条 `runTask`（`--rm --read-only`、tmpfs、只读挂载 `auth.json` 到 `/run/pi-eval-secrets/auth.json`、注入 `PI_EVAL_SANDBOX_UID/GID=65532`），失败记录 `errored` 不中断队列，每步重写 `observations.jsonl`。[E: packages/evals/src/cli.ts:175] [E: packages/evals/src/cli.ts:178] [E: packages/evals/src/docker.ts:101] [E: packages/evals/src/docker.ts:110]
7. `summarizeEvalObservations` 写 `report.json` / `report.txt`，存在 `blockedPairs` 时退出码 1。[E: packages/evals/src/cli.ts:186] [E: packages/evals/src/cli.ts:192]

## Harness 装配与 session

`createPiCodingAgentHarness()` 默认 name `pi-coding-agent`。[E: packages/evals/src/harness.ts:473] [E: packages/evals/src/harness.ts:478]

- 隔离环境：`mkdtemp("pi-eval-")` 下建 `workspace` / `home` / `agentDir`，`applyIsolatedEnvironment` 重写 `HOME`/`USERPROFILE`/`PI_CODING_AGENT_DIR` 并清除所有 `PI_EVAL_*`。[E: packages/evals/src/harness.ts:84] [E: packages/evals/src/harness.ts:276] [E: packages/evals/src/harness.ts:299]
- 认证：隔离前从 host `auth.json` 读 `readStoredCredential` 进 `InMemoryCredentialStore`，再 `ModelRuntime.create({ credentials })`；仅 runtime key 时调 `setRuntimeApiKey`。[E: packages/evals/src/harness.ts:305] [E: packages/evals/src/harness.ts:306] [E: packages/evals/src/harness.ts:314]
- 扩展注入：把 `options.extensions` 放入 `extensionFactories`（有 `transformSystemPrompt` 时追加 hidden `eval-system-prompt-transform`）；`createAgentSessionFromServices` 固定 `thinkingLevel: "off"`，并断言仅加载了预期 `<inline:…>` 扩展，没有意外发现的本地/全局扩展。[E: packages/evals/src/harness.ts:280] [E: packages/evals/src/harness.ts:284] [E: packages/evals/src/harness.ts:339] [E: packages/evals/src/harness.ts:348] [E: packages/evals/src/harness.ts:352]
- 文档 harness：`createPiDocumentationEvalHarness()` 校验 `PI_EVAL_CONTAINER === "1"` 与 `PI_EVAL_SANDBOX_UID/GID`；`without_docs` 传 `excludePiDocumentation` 删除 `\n<docs>\n`…`\n</docs>` 段并要求 `\n<cwd>\n` 在其后；`verifySystemPrompt` 核对 `\n<rules>\n` 与 `\n<docs>\nPi documentation (read only`。[E: packages/evals/src/harness.ts:256] [E: packages/evals/src/harness.ts:260] [E: packages/evals/src/harness.ts:496] [E: packages/evals/src/harness.ts:527] [E: packages/evals/src/harness.ts:534]
- 清理与 artifact：读 native session JSONL 写入 `piSessionJsonl`，再 dispose session、删 temp root、还原环境变量；主错与清理错合并为 `AggregateError`。[E: packages/evals/src/harness.ts:420] [E: packages/evals/src/harness.ts:436] [E: packages/evals/src/harness.ts:451]

## Host 与 Audit 套件

- `evals/smoke.eval.ts`：`noTools: "all"` 断言首都问答含 `Paris`、无 errors、`totalTokens > 0`。[E: packages/evals/evals/smoke.eval.ts:5] [E: packages/evals/evals/smoke.eval.ts:10]
- `evals/documentation-audit.eval.ts`（现位于独立 `audit` project，按需 `npm run eval:audit`）：harness 名 `documentation-page-audit`，工具 `read` / `grep` / `find` / `ls` + 自定义 `submit_documentation_audit`（`terminate: true`，`verdict: match | mismatch | inconclusive`）；**新增断言**：模型必须真正 `read` 过目标文档页且至少 `read` 过一个 `packages/coding-agent/src` 下的源码文件，然后恰好调用一次 audit tool 且 `verdict === "match"`。[E: packages/evals/evals/documentation-audit.eval.ts:9] [E: packages/evals/evals/documentation-audit.eval.ts:17] [E: packages/evals/evals/documentation-audit.eval.ts:27] [E: packages/evals/evals/documentation-audit.eval.ts:34] [E: packages/evals/evals/documentation-audit.eval.ts:39] [E: packages/evals/evals/documentation-audit.eval.ts:65] [E: packages/evals/evals/documentation-audit.eval.ts:67] [E: packages/evals/evals/documentation-audit.eval.ts:74] [E: packages/evals/evals/documentation-audit.eval.ts:78]
- `evals/codemode-tools.eval.ts`（新增 host 套件）：用真实 `createCodemodeExtension` 与 `createToolSearchExtension` 在 11 个无关 namespace 中比较「codemode + `api()`」「`tool_search`」「参数描述含契约的 codemode 变体」，检验分页、slug、整数分单位等细节是否被正确读取。[E: packages/evals/evals/codemode-tools.eval.ts:8] [E: packages/evals/README.md:45]
- `packages/evals/lab/`：独立于 Vitest 套件的 ad-hoc CLI 工具（`node lab.ts`），用 42 个真实 MCP server catalog 跑 `codemode` 与 `api()` 实验。[E: packages/evals/lab/README.md:3] [E: packages/evals/lab/README.md:7]

## 设计动机、权衡与 gotcha

- `judgeThreshold: null` 让低分成为比较数据而非基础设施失败。[E: packages/evals/README.md:136] [E: packages/evals/README.md:138]
- 文档审计拆出独立 `audit` project，避免 `eval:host` 默认全量扫描数十篇文档。[E: packages/evals/README.md:30] [E: packages/evals/vitest.evals.config.ts:26]
- 文档默认工具不含 shell，防绕过只读边界读 root-only evaluator 源码；但容器有网络供 provider 使用。[E: packages/evals/README.md:99]
- `enterToolSandbox` 是 POSIX `setuid`/`setgid`/`setgroups([])` 降权到 `65532`，要求以 root 启动。[E: packages/evals/src/harness.ts:160] [E: packages/evals/src/harness.ts:173]
- 未安装上游 `node_modules`，本页未在本机跑 `packages/evals` 的 vitest。[U]

## 跨包边界

- [subsys.coding-agent.agent-session](../coding-agent/agent-session.md)：`createAgentSessionFromServices` 驱动的 session façade。
- [subsys.coding-agent.model-resolver](../coding-agent/model-resolver.md)：`ModelRuntime.create` / `getModel` / `getAuth`。
- [subsys.coding-agent.usage-accounting](../coding-agent/usage-accounting.md)：token / tool call / cost 统计来源。
- [subsys.evals.comparative-harness](./comparative-harness.md)：Docker 文档变体、任务计划与 `.eval/` 报告格式。

## Sources

- packages/evals/package.json
- packages/evals/README.md
- packages/evals/src/cli.ts
- packages/evals/src/docker.ts
- packages/evals/src/plan.ts
- packages/evals/src/harness.ts
- packages/evals/evals/smoke.eval.ts
- packages/evals/evals/documentation-audit.eval.ts
- packages/evals/evals/codemode-tools.eval.ts
- packages/evals/vitest.evals.config.ts
- packages/evals/test/harness.test.ts
- packages/evals/docker/entrypoint.ts
- packages/evals/lab/README.md

## 相关

- [subsys.evals.comparative-harness](./comparative-harness.md): Docker 文档变体、`createTaskPlan` 交替顺序与 `report.json`/`report.txt`。
- [subsys.coding-agent.agent-session](../coding-agent/agent-session.md): eval harness 驱动的产品 session façade。
- [subsys.coding-agent.model-resolver](../coding-agent/model-resolver.md): provider/model 与认证解析。
- [subsys.coding-agent.usage-accounting](../coding-agent/usage-accounting.md): token、tool call 与 cost 统计来源。
