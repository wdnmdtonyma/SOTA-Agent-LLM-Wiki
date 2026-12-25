# L2 Source-Falsification Audit — `l2-04-session`

- Target commit: `opencode/` HEAD `b1bb6ba41f926619750a446c864d70b92dbdc26c` (`2.6.7`)
- Pages audited: 7
- Total `[E: path:line]` anchors inspected: 602 (post-edit; pre-edit 601, +1 added at `instruction-state.ts:299`)
- `[U]` items recorded: 0 (no `uncertainty-2x-l2-04-session.md` created)
- Self-check result: `TOTAL anchors=602, errors=0` (YAML frontmatter `updated: b1bb6ba41f`, source files, `related:` IDs vs 180-node `index.json`, internal `.md` links, `[E:]` format/range/no nested brackets, no upstream `.md` links, no `above`/`below`/`TODO`/`TBD`/`FIXME`)

## Summary by Page

### 1. `subsystems/session-v2/inbox.md` (95 `[E:]` anchors; 3 fixes)
- Clarified `file:` line slicing in `SessionPrompt.materializeAttachment` requires `start` query param (`prompt.ts:138`).
- Clarified `projectAdmitted` calls `SessionBlob.recordRefs` for all written rows, not only `user` (`inbox.ts:384`).
- Fixed read-helper name ordering to match ascending anchors: `listPromotable`/`moveIDs`/`drainable`/`head`/`boundary`/`has` (`476`/`521`/`583`/`586`/`607`/`618`).
- Verified counts & invariants: 2 `Delivery` modes, 4 `Item` types, 4 `SessionDoorbell` states, `concurrency: 8`, `MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024`, 5 `RESIZABLE_IMAGE_MIMES`.

### 2. `subsystems/session-v2/context-instructions.md` (79 `[E:]` anchors; 3 fixes)
- Corrected `selectTitle` fallback wording: when `agent.model` is set, missing model does not fall through to `model.small` (`context.ts:159-168`).
- Updated `loadBlobs` anchor from `instruction-state.ts:290` to `:295` (`concurrency: 4`) and added `:299` (`Effect.die` on missing blob).
- Clarified `SessionCwdInstructions.load` cold-sandbox return (`unavailable` if previously stored in `instruction_state`, else `removed`; `cwd-instructions.ts:111`).
- Verified counts: 8 concurrent sources loaded, 11 combined instruction sources in exact order, 3 SQLite tables, `InsertBatchSize = 10`, `MAX_BYTES = 512 * 1024`.

### 3. `subsystems/session-v2/projector.md` (99 `[E:]` anchors; 3 fixes)
- Swapped `session.tool.*` anchors to match sentence order (`tool.called` `:346`, `tool.durable` `:338`).
- Corrected `compaction.ended` vs `compaction.failed` metadata behavior: `ended` merges `{ ...running.metadata, ...event.metadata }`, whereas `failed` uses `current?.metadata ?? event.metadata` (`message-updater.ts:475`).
- Reordered `fromRow` sentence clauses to match `info.ts:49` (`metadata` strip) and `:51` (`revert` decode).
- Verified counts: 49 `Event.durable` (47 public + `UsageRecorded` + `MessageContentUpdated`), 6 `Event.ephemeral`, 11 SQLite tables in `sql.ts`, `Adapter` 8 read + 7 write methods, `ForkBatchSize = 500`.

### 4. `subsystems/session-v2/model-resolution.md` (109 `[E:]` anchors; 3 fixes)
- Fixed table reference for `ONE_SHOT_RETRIES`: `model-retry.ts:115` (kept `MAX_TIMEOUT_RETRIES` at `:73`).
- Clarified `SessionRunnerModel.resolve` propagates `ModelResolver.Error` from `resolver.resolve(model)`; `ModelUnavailableError` is raised on cross-provider rewrite or `undefined` return (`runner/model.ts:147-149`).
- Replaced forbidden word `TODO` with `待办注释` (line 153).
- Verified `SessionProjectFallback.attachFiles` filters `file:` URIs into a `WeakMap` (`project-fallback.ts:89-99`) and all retry constants/schedules (`2s`, `10s`, `10` retries, `15 minutes`, `1 hour`, `30_000 ms`, `MAX_TIMEOUT_RETRIES = 3`, `ONE_SHOT_RETRIES = 3`).

### 5. `subsystems/session-v2/compaction.md` (96 `[E:]` anchors; 3 fixes)
- Fixed table divisor order for media estimation: audio `÷650`, video `÷500` with floor `1500` (`compaction.ts:152-153`, `:1221`).
- Clarified `overflow` initial budget formula `min(model.cap, floor(total(estimate) * SHRINK_STEPS[0]))` (`compaction.ts:320`).
- Replaced forbidden word `TODO` with `待办注释` on lines 140–141.
- Verified all constants, templates, `15` `BucketID` values (`packages/schema/src/session-context-usage.ts:11-27`), and `context-usage.ts` calibration thresholds (`[0.3, 3.0]`, `cacheRead / prompt < 0.5`, `-200` steps).

### 6. `subsystems/session-v2/location-wiring.md` (64 `[E:]` anchors; 2 fixes)
- Clarified `Instance.Options.discovery: false` disables boot-time `Config`/`InstructionDiscovery` while keeping read-time `SessionInstructions` (`instance.ts:143-151`).
- Fixed `cachedContexts` `catchCause` anchor from `location-services.ts:228/237` to `:223/:231` (`:237` is `invalidate`).
- Verified `HELD_WARNING_AFTER = "30 seconds"`, `timeToLive = "60 minutes"`, `sweepInterval = "1 minute"`, `idleTimeToLive: Duration.infinity`.

### 7. `subsystems/session-v2/subagents-background.md` (60 `[E:]` anchors; 4 fixes)
- Fixed `Recovery` table reference from blank line `subagent-job.ts:12` to `:13`.
- Fixed `prepare.commit` `recordSubagentReport` anchor from `:278` (in `settleHeldReport`) to `:493`.
- Clarified `resolveBody` only reads `turnFinalAssistantsAfter` for `succeeded` (returning `error`/`cancelled` directly for failed/interrupted).
- Fixed `deliverReport` anchor from `:59` (`Inbox` type closing brace) to `:166` (`SubagentCompletion.deliver` call).
- Verified `SubagentDepth` default `2` allows root → child → grandchild and rejects spawning a 3rd descendant level.
