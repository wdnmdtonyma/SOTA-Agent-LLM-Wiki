# L2 Source-Falsification Report: `l2-02-tools` (`b1bb6ba41f`)

Verifier scope: 8 tool pages under `docs/llm-wiki/opencode/surface/tools/`, checked directly against `opencode/` HEAD `b1bb6ba41f926619750a446c864d70b92dbdc26c`.

Total `[E:]` anchors inspected: **317** (plus 4 inline `path:line` citations).
`[U]` items created: **0** (no `uncertainty-2x-l2-02-tools.md` needed).

## Page Summary

| # | Page | `[E:]` Anchors | Issues Found & Fixed |
|---|---|---:|---|
| 1 | `surface/tools/read.md` | 38 | **6** fixes: (1) inline `internal.ts:254` (`QuestionTool.Plugin`) → `internal.ts:255` (`ReadTool.Plugin`); (2) `read.ts:100` (`new ToolFailure`) → `read.ts:92` (`virtualFs`) in §2; (3) `read.ts:100` → `read.ts:111` (`ReadToolFileSystem.read`) in §6.2; (4) `agent.ts` policy phrasing tightened (`build`/`plan` default-allow vs `explore` explicit `* deny` + `read allow` + `.env` rules); (5) added `!paged` fast-path condition (`count <= MAX_READ_LINES && Buffer.byteLength(content) <= MAX_READ_BYTES`); (6) scoped `sessionInstructions.discover` to non-`skill://` reads. |
| 2 | `surface/tools/edit.md` | 25 | **3** fixes: (1) falsified OR → AND in `metadata.files` reuse (`preview && result.resource === target.resource && formatted === replaced`, `edit.ts:388-391`); (2) falsified `missHint` whitespace rule (does not strip all whitespace; runs `normalizeForMatch`, collapses runs to single space, then `trim()`, `edit.ts:224`); (3) wrong location ("顶部") and forbidden keyword `TODO` → `Plugin` 定义前 (`edit.ts:278-280`) 的 3 条待办注释. |
| 3 | `surface/tools/bash.md` | 29 | **3** fixes: (1) `resolveOutput` phrasing tightened to "最多按 `CODEMODE_MAX_BYTES`（1 MiB）额外重读输出" (not guaranteed full if > 1 MiB); (2) `shell.ts:359` (`export const reattach`) → `shell.ts:352` (`const reattached = new WeakMap`); (3) scoped `outputLength` metadata to notifications with `jobID` and `output`. |
| 4 | `surface/tools/apply-patch.md` | 15 | **0 issues**. All wire name, grammar, `Output`, `withLock`, `recased`, `FileWrite.authorize`, `internal.ts:241`, and `CodeModeDiffs` claims verified verbatim. |
| 5 | `surface/tools/execute.md` | 95 | **5** fixes: (1) added `schema` non-undefined requirement to `structured_output` gating (`codemode-agents.ts:84`); (2) added `error.kind === "ToolFailure"` condition to `Failed call:` summary (`codemode/tool.ts:1547`); (3) anchor `codemode-agents.ts:45` (`LLM_ATTEMPTS`) → `codemode-agents.ts:46` (`REMINDER_PROMPT`); (4) scoped `lowVariant` to when `ref.variant === undefined` (`codemode-agents.ts:831`); (5) scoped `resumeSession` interrupt-to-`CallError` conversion to `waitAgent`/`awaitQuiescence` (`worker.drainTurn` calls `sessions.resume` with `onInterrupt`). |
| 6 | `surface/tools/subagent.md` | 30 | **1** fix: noted `cancelHook` skips `stopTree` / `jobs.cancelSession` when `CodeModeAgents.isStopping(id)` is true (`subagent-job.ts:44-48`). Verified `CancelTool` reference against `cancel.ts:58`. |
| 7 | `surface/tools/artifact.md` | 25 | **2** fixes: (1) spacing typo `额外leaf级` → `额外 leaf 级`; (2) qualified `complete: false` `omitted` retention with `sameLayout` and `${assets}/` boundary (`packages/core/src/artifact.ts:459-473`). |
| 8 | `surface/tools/browser.md` | 60 | **3** fixes: (1) spacing typo `可选ticket 认证` → `可选 ticket 认证`; (2) `wait` timeout return shape expanded to `{ ...tab, met: false, waited, elapsedMs, observed? }` (`rpc.ts:218`, `tools.ts:34`); (3) anchor `tools.ts:16` (`register`) → `tools.ts:499` (100 ms `Effect.sleep` poll inside `until`). Confirmed 44 operations in `Browser.Operations` and `browser_stream_tunnel` wiring in `internal.ts:313`. |

## Self-Check

- YAML frontmatter (`updated: b1bb6ba41f`), `related:` IDs (against `index.json`, 180 IDs), `source:` paths, internal `.md` links: **0 errors**.
- `[E: path:line]` syntax (no bracket/paren paths) and bounds across all 317 anchors + 4 inline `path:line` refs: **0 errors**.
- Upstream `.md` links: **0**.
- Forbidden words (`above`, `below`, `TODO`, `FIXME`, `TBD`, `待补充`, `见上`, `如上所述`, `如下所示`, `上述`): **0 hits**.
