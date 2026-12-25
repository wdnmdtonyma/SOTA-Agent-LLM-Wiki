# L2 Source-Falsification Audit: `l2-03-tool-subsys` (`b1bb6ba41f`)

- Verified HEAD: `opencode` `b1bb6ba41f926619750a446c864d70b92dbdc26c` (v2.6.7)
- Self-check: 6 pages, 422 `[E:]` anchors, `errors=0` (frontmatter `updated: b1bb6ba41f`, `related:` IDs, internal `.md` links, bracket-free `[E:]`, forbidden words including `above`).

## Exact Recounted Static Tool & Namespace Totals

| Source | Count | Explicitly Described Namespaces |
|---|---:|---|
| `packages/core/src/codemode/tool.ts` (`execute`) | 1 | — |
| `packages/core/src/tool/plugin/*.ts` (27 tool plugins; excludes `codemode-worker.ts`, `file-diff.ts`, `media-model.ts`; excludes `automation.ts:192` command & `codemode-agents.ts:813` skill) | 47 | `automation`, `machine`, `opencode` |
| `packages/core/src/plugin/provider/opencode-watches.ts` | 4 | `console_watch` |
| `packages/plugin-browser/src/tools.ts` + `rpc.ts` (`Browser.Operations`, L292–664) | 44 | `browser` |
| `packages/core/src/plugin/plan.ts` / `goal.ts` | 0 | — |
| **Total static declared tools** | **96** | **5 top-level described namespaces** (plus nested `opencode.session` and `browser.{tabs,files,network,trace,cpu,heap}`) |

Breakdown of the 47 core plugin tools: `artifact.ts` (4), `automation.ts` (6), `cancel.ts` (1), `cd.ts` (1), `classify.ts` (1), `codemode-agents.ts` (1), `cross-session.ts` (2), `edit.ts` (1), `glob.ts` (1), `grep.ts` (1), `image-generate.ts` (1), `machine.ts` (5), `mcp-events.ts` (1), `mcp-resource.ts` (2), `opencode.ts` (6), `patch.ts` (1), `question.ts` (1), `read.ts` (1), `session-interrupt.ts` (1), `session-search.ts` (2), `shell.ts` (1), `skill.ts` (1), `subagent.ts` (1), `todo.ts` (1), `video-generate.ts` (1), `websearch.ts` (1), `write.ts` (1).

## Per-Page Findings & Fixes

### 1. `subsystems/tools/v2.md`
- **Detail fix**: cache key string literal corrected from `${mode.full}${mode.repl}` to `${mode.full ? "1" : "0"}${mode.repl ? "1" : "0"}` (`tool.ts:647`).
- **Anchor fixes (line drift / wrong target)**:
  - `Snapshot` interface: `160-170` → `160-187`; `node`: `1004-1015` → `1004-1017`.
  - `register` schema checks: `960-983` → `960-994`; `commit`: `908-928` → `905-925`; `update`: `569-584` → `573-585`.
  - `AGENTS.md` MCP stable transform: `47` → `45`.
  - `snapshot` & `Snapshot.execute`: `631-634`/`635-638`/`616-668`/`670-678`/`679-686`/`688-696`/`701-753` → `631-635`/`636-641`/`644-697`/`698-707`/`708-715`/`716-725`/`733-775`.
  - `complete`/`normalizeToolError`: `241-275`/`887-898` → `280-304`/`886-896`.
  - `executeTool`/`runDurable`, `durableRunner`, `calls`: `297-332`/`404-514`/`382-400` → `314-360`/`414-541`/`389-408`.
  - `specs/v2/tools.md` output-bounding step: `133` → `136`.
  - `inputJsonSchemas`/`outputJsonSchemas` WeakMap anchor added (`runtime.ts:255-263`); snapshot cache anchor `620-644` → `651-688`; `toJsonSchema` helpers `274-358` → `274-389`.

### 2. `subsystems/tools/output-bounding.md`
- **Anchor fixes (line drift / wrong target)**:
  - `normalizeImages`: `tool.ts:199-230` → `205-238`.
  - `countLines`: `199-205` → `203-209`; regex `/^tool_[0-9a-f]{12}/`: `54` → `53`; `cleanupNode`/`node`: `184-196` → `188-200`.
  - `truncate` steps: `109`/`111-118`/`132-139`/`120-122`/`123`/`236-256`/`278-297`/`302-319`/`267-270`/`132-145` → `110`/`113-121`/`134-142`/`122-125`/`126`/`236-261`/`287-309`/`313-334`/`267-276`/`134-148`.
  - `write`: `93-105`/`93-106` → `92-107`; `cleanupLayer`: `168-182` → `168-188`; `save`: `151-154` → `151-156`; `metadata`: `141-145` → `143-148`; `splitCharacter`: `207-222` → `212-224`.
  - `specs/v2/tools.md` retention-failure quote: `148` (heading) → `152`.

### 3. `subsystems/tools/codemode.md`
- **Factual fixes**:
  - `codemode/tool.ts` row claimed it owns catalog caching; clarified LRU cache lives in `core/src/tool.ts` while `codemode/tool.ts` exports `catalog` builder (`1224-1244`).
  - `read()` mismatch handling clarified: cancels inner durable work only when `RunState` decodes (`Option.isSome(decoded)`), then removes snapshot.
- **Anchor fixes**:
  - `codemode/tool.ts`: `528-559` → `528-609`, `1092-1097` → `1092-1141`, added `1224-1244`; `// @input:` `273-279` → `275-280`.
  - `packages/codemode/src/codemode/codemode.ts`: `maxValueDepth`/`translate` `318-324` → `366-371`; duplicate globals `296-300` → `325-331`; `ExecutionLimits` `57-72` → `60-73`.
  - `runExtensions`: wrong file `packages/codemode/src/codemode/tool.ts:185-190` → `packages/core/src/codemode/tool.ts:211-214`.
  - `tool-runtime.ts`: `fieldWeights`/`prefixWeight` `213-224` → `222-235`; `shared`/`FinalizationRegistry` `270-297` → `293-303`.
  - `snapshot-file.ts`: `11-72` → `11-74`; `fetch.ts`: `224-239` → `229-242`, `127-205` → `127-222`; `api.ts`: `154-193` → `164-195`; `job.ts`: `22-36` → `22-38` + added `134-184`; `agents.ts`: `23-40` → `23-41`.
- Verified all `CodeModeApi.allowed` routes match `packages/core/src/codemode/api.ts:34-88`.
- Confirmed 1 `[U]` item (`psychoscript` internals) recorded in `_staging/uncertainty-2x-l2-03-tool-subsys.md`.

### 4. `subsystems/tools/input-repair-policy.md`
- **Falsified factual claim removed**: claimed `usesPatch` (`model-policy.ts:35-36`) duplicated `!id.includes("gpt-4") && !id.includes("gpt-4")` and skipped `modelID.includes("gpt-4")`. Actual source at `b1bb6ba41f` checks `!id.includes("gpt-4") && !modelID.includes("gpt-4")` on lines 35–36. Replaced with accurate description.
- **Anchor fixes**:
  - `tool-input-repair.ts`: `46-54` → `46-55`; `56` → `57`; `maxDepth` `22` → `23` and `55-57` → `56-58`; `WeakMap` `128-130` → `126` + `130`; JSON parse `163`/`195` → `162`/`193`; `closed` `294-296` → `294-298`; `dropsNull`/`dropsEmpty` `281-289` → `286-292`; boolean coercion `146-151` → `145-150`; nullable/union `138-145`/`249-265` → `138-144`/`253-267`; `repairArray` `196-217` → `196-219`; `$ref` `235-247` → `239-250`.
  - `AGENTS.md` defect/interruption rule: `28` → `30` (both rows).

### 5. `reference/tool-interface.md`
- **Anchor fixes**:
  - `Tool.Info`: `packages/schema/src/tool.ts:144-158` → `147-161`; `description`: `160` → `156`; `execute`: `160` → `158`.
  - `permission` filter: `packages/core/src/tool.ts:608` (`flags.changes()`) → `635` (`PermissionPolicy.isActionDenied`).
  - `options.codemode`: `schema/tool.ts:78-86` → `80-92`, `core/src/tool.ts:965-971` → `970-984`; `pinned`: `schema/tool.ts:91` → `94`.
  - `runtime.ts`: `274-358` → `274-389`; `288-291` → `288-292`; `168-174` → `16-21` + `164-177`.

### 6. `reference/tool-catalog.md`
- **Counts verified**: 96 static tools (`1 + 47 + 4 + 44`), 5 explicitly described top-level namespaces, 0 tools in `PlanPlugin`/`GoalPlugin`.
- **Factual fixes**:
  - `opencode_session_create`: output `{ sessionID }` → `{ sessionID, directory }`; expanded input summary (`title?`, `directory?`, `agent?`, `model?`, `prompt?`).
  - `opencode_session_prompt`: added output `{ delivered }`.
  - `browser_find`: added `interactive?`, `maxLines?`, `maxChars?` (`snapshotOptions`).
  - Browser operations #30, #31, #35, #38, #40, #41, #42, #43: `limit` is `optional` (`rpc.ts:76-80`) — corrected to `limit?`.
- **Anchor fixes**:
  - `execute`: `codemode/tool.ts:257-267` + `1093-1155` → `67-72` + `286-295` + `1092-1104`.
  - `cross-session.ts`: added `25-36` and updated `38` → `38-42`.
  - `plugin-browser/src/tools.ts`: `192-214` → `200-223`.
