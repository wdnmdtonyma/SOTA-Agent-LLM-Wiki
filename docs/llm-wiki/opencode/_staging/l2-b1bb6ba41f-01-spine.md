# L2 Source-Falsification Audit Report (`l2-01-spine`)

- Target: OpenCode `2.6.7` (`b1bb6ba41f926619750a446c864d70b92dbdc26c`)
- Scope: 7 pages under `docs/llm-wiki/opencode/spine/`
- Anchors inspected: **237** initial → **244** post-fix (all in-bounds, non-blank, non-comment, non-brace)
- Issues found & fixed: **16** across 6 pages (`spine/v2-overview.md`: 0 issues)
- Unverifiable `[U]` items: **0** (therefore `uncertainty-2x-l2-01-spine.md` not created)

## Per-Page Summary

| Page | Initial `[E:]` | Post-fix `[E:]` | Issues Found & Fixed |
| --- | ---: | ---: | --- |
| `spine/overview.md` | 31 | 31 | 2 |
| `spine/boot.md` | 41 | 42 | 3 |
| `spine/cli-to-session.md` | 32 | 35 | 3 |
| `spine/v2-overview.md` | 15 | 15 | 0 |
| `spine/v2-admission.md` | 33 | 35 | 2 |
| `spine/v2-provider-turn.md` | 55 | 56 | 5 (+ diagram label sync) |
| `spine/v2-event-sourcing.md` | 30 | 30 | 1 |

## Findings & Fixes

### 1. `spine/overview.md` (31 → 31 anchors, 2 fixes)
1. Mermaid node label used `中间件占位` (contains forbidden word `占位`); changed to `中间件槽位` to match prose.
2. Item 1 listed `packages/cli-rs` under "另有独立的 Rust Cargo workspace" without noting it also belongs to the 36 Bun workspaces; clarified `（同时属于 Bun workspace）`.
- Verified counts: 36 Bun workspaces across `package.json:37` globs; 4 Cargo roots (`packages/ai-rs`, `packages/cli-rs`, `packages/desktop`, `packages/process-daemon`); `services/update` directory (`@opencode/update`) vs `services/README.md` link label `updates`.

### 2. `spine/boot.md` (41 → 42 anchors, 3 fixes)
1. **Conflated `/api/info` vs `unavailable` response** (Step 7): claimed `GET /api/info` returns `503 service_starting` citing `packages/server/src/process.ts:352`. Actual code routes pre-ready `GET /api/info` through `infoResponse` (`packages/server/src/process.ts:336`) returning `{ version, pid, urls, paths: { tmp } }` with `503` + `retry-after: 1` for `starting`/`stopping` and `500` for `failed` (no `code` field); all other authenticated routes hit `unavailable` (`process.ts:352`) returning `503` with `code: "service_starting" | "service_stopping" | "service_failed"`.
2. **Incomplete `EADDRINUSE` loop description** (Step 5): omitted that each 100 ms iteration inside the 15 s window also retries `launch` (`packages/cli/src/server-process.ts:196`), not only polling `findIncumbent`.
3. **Key decision precision**: scoped `503` + `retry-after: 1` explicitly to `starting`/`stopping`.

### 3. `spine/cli-to-session.md` (32 → 35 anchors, 3 fixes)
1. **Wrong response schema type in Mermaid diagram**: listed `SessionInbox.Info`; `packages/protocol/src/groups/session.ts:403` defines `success: Schema.Struct({ data: SessionInbox.User })`.
2. **Wrong middleware wiring & type-only anchor** (Step 3): claimed "Session 与 Permission/Form 路由分别挂 `sessionLocationMiddleware` 与 `formLocationMiddleware` [E: packages/protocol/src/api.ts:72]". Actual wiring: `makeFormGroup` mounts `locationMiddleware` (`api.ts:183`), `makeSessionGroup` mounts `sessionLocationMiddleware` and `formLocationMiddleware` (`api.ts:173`, with form endpoints in `groups/session.ts:906-973`), and `makePermissionGroup` mounts `locationMiddleware` and `sessionLocationMiddleware` (`api.ts:184`).
3. **Pre-ready status & URL check nuance** (Step 4): distinguished `GET /api/info` (`infoResponse`, `process.ts:336`, `503`/`500`) from other routes (`unavailable`, `process.ts:352`, `503` with `code`), and noted `rawRequestURL` also rejects `%2e`/`%2E` dot segments.

### 4. `spine/v2-overview.md` (15 → 15 anchors, 0 fixes)
- All load-bearing claims, symbols, 4 `(time_suspended, doorbell)` states, and `[E:]` anchors verified against `opencode/` source.

### 5. `spine/v2-admission.md` (33 → 35 anchors, 2 fixes)
1. **Wrong line anchor in Step 5**: cited `packages/core/src/session/session.ts:167` (which is `execution.poke` inside `steerInbox`) for `Session.prompt`; updated to `packages/core/src/session/session.ts:208`.
2. **Overstated `admitCompaction` and `Session.move` rules** (Step 7): `admitCompaction` defaults `wake` to `true` (`inbox.ts:229-236`) rather than ringing unconditionally; `SessionMove.move` (`packages/core/src/session/move.ts:144`, `:161`) only admits a `move` row into `session_inbox` (with `wake: true`) when the Session is active and source is available — idle or unavailable-source moves apply `SessionEvent.Moved` directly without ringing the doorbell.

### 6. `spine/v2-provider-turn.md` (55 → 56 anchors, 5 fixes + diagram label sync)
1. **Omitted `experimental.idle` skip condition** (Step 2): `Parked` or non-`BetweenTurns` drains return `DrainResult.Complete()` without running `experimental.idle` (`llm.ts:213`).
2. **Wrong line anchor for `unsupportedParts`** (Step 5): cited `packages/core/src/session/model-request.ts:184` (internal helper `unsupportedMedia`); updated to `packages/core/src/session/model-request.ts:337`.
3. **Imprecise WebSocket hook names & timeout** (Step 5): renamed `ws.handshake`/`send`/`receive` to `experimental.ws.handshake`/`experimental.ws.send`/`experimental.ws.receive`, clarified `input.webSocket === "session"` (`llm.ts:380`), and noted `model.chunkTimeout ?? IDLE_TIMEOUT_MS`.
4. **Overstated `!recorded.outputStarted` description** (Step 7): changed "未产生可见输出前" to `!recorded.outputStarted`, covering `text-start`, `reasoning-start`, `tool-input-start`, `tool-input-error`, and `tool-call` (`packages/core/src/session/runner/publish-stream-event.ts:39`).
5. **Omitted `OutputLimit` continuation branch** (Step 7 + diagram): when `needsContinuation` is `true`, `OutputLimit` continues executing tools directly instead of injecting `CONTINUE_AFTER_OUTPUT_LIMIT` (unless 3 consecutive `length` finishes already exhausted the cap); clarified `hasVisibleOutput` for `EmptyResponse`.

### 7. `spine/v2-event-sourcing.md` (30 → 30 anchors, 1 fix)
1. **Minor omitted edge case** (Step 8): noted `log.synced` omits `seq` when `target < 0` (empty aggregate history, `packages/core/src/bus.ts:833`).

## Self-Check Verification

Python verification across all 7 edited files passed with `0 errors`:
- Valid YAML frontmatter with `updated: b1bb6ba41f` and valid `related:` IDs against `index.json` (180 nodes).
- 244 `[E: path:line]` anchors: all in-bounds, non-blank, non-comment, non-brace/punct-only, no bracket paths.
- 0 forbidden English/Chinese words (`above`, `below`, `todo`, `fixme`, `tbd`, `placeholder`, `wip`, `如上`, `上述`, `如下`, `见上`, `见下`, `详见上文`, `详见下文`, `待补充`, `占位`).
- All internal `.md` links resolve inside `docs/llm-wiki/opencode/`; no markdown links to upstream `.md` files.
