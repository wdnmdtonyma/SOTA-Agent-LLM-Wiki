# L2 verification — durable @ b9ab918c62

Independent falsification. Wiki nodes were not edited. Source: `pi/` at `b9ab918c62` (`b9ab918c626ad3dd5edb58de037540f9467def88`). Tests were not run.

Nodes:

- `docs/llm-wiki/pi/subsystems/durable/runtime.md`
- `docs/llm-wiki/pi/subsystems/durable/harness.md`
- `docs/llm-wiki/pi/subsystems/durable/storage.md`

## Verdict

| Node | Result | Why |
|---|---|---|
| `subsys.durable.runtime` | **FAIL** | Assigned watch claim understates the polling set: `UNRELIABLE_FILE_SYSTEMS` continues past the six magics the page lists. |
| `subsys.durable.harness` | **FAIL** | Assigned progress / read / provider / version / barrel claims hold. Key-file bullet puts `defineTask` in `define.ts`. |
| `subsys.durable.storage` | **PASS** | Re-landed `mintId` / `seqFromNumber` cites land on the statements that do the work. Leftovers are off-by-one cites. |

## Assigned checks

| # | Check | Result | Anchor |
|---|---|---|---|
| 1 | `openBinaryReader` / `openDirReader` / `watch` / `scanLines` / `exec` argv / `onOutput` third arg | **PASS** (facts) | Interface in `env/index.ts`. Failure codes and BOM rules live in the JSDoc above several cited signature lines. |
| 2 | Windows + network/FUSE poll; macOS 500 ms; poll 2000 / 10_000 dirs; local `exec` is `{ stream }` only | **FAIL** on the magic inventory. The other four facts hold. | `node-watch.ts:55-67`, `:46-48`, `:172-176`, `:280`; `node.ts:721-724`. |
| 3 | progress default 100 ms; output stretched at 100 KiB/s; `read` is `openBinaryReader` + `scanLines` with the same result shape | **PASS** | `agent.ts:33-35`; `output.ts:251`, `:317`; `read.ts:34-36`, `:82`, `:142`, `:209`. |
| 4 | `ProviderDoc` / `uuidv7` / fork is `initial` and not copied / `ensureProviderSessionId` only from generation and compaction / root barrel | **PASS** | `provider.ts:12-18`, `:26-38`; `forks.ts:17`, `:75`; callers only `generation.ts:204` and `compaction.ts:171`. |
| 5 | storage `mintId` / seq cites hit the real statements | **PASS** | `memory.ts:413`, `sqlite/storage.ts:190`, `memory.ts:250`, `sqlite/storage.ts:171`. |
| 6 | version `1.0.3` at `package.json:3` | **PASS** | `packages/durable/package.json:3` is `"version": "1.0.3",`. |
| 7 | ≥8 `[E]` sampled per page | done | See sample tables. Not a full recount of every cite. |

---

## Refute list

Severity: **FALSE** = the sentence is wrong; **OVERNARROW** = the listed set is not the code's set; **E-MISMATCH** = the fact is true on a nearby line.

### `subsys.durable.runtime` — FAIL

1. **OVERNARROW — polling magics are not only NFS / SMB / CIFS / SMB2 / FUSE / 9P.**
   - Wiki: `anyUnreliable` 只在 linux / android 上 `statfs`。命中 NFS、SMB、CIFS、SMB2、FUSE、9P 这些 magic 就选 polling。Cites `node-watch.ts:456` and `:56-61`.
   - Platform guard holds: `node-watch.ts:456` returns false unless `linux` or `android`. It then `statfs`s the path, else the nearest existing ancestor, and stops at the first successful `statfs` (`:457-463`).
   - Mode selection holds: unspecified `mode` is `polling` when `win32` or `anyUnreliable`, else `native` (`:172-176`). Windows polls for every filesystem, because a native watcher keeps directories open (`:170-171`), not because of those magics.
   - The set does not stop at line 61. `UNRELIABLE_FILE_SYSTEMS` (`:55-67`) also contains Lustre (`:62`), GPFS (`:63`), Ceph (`:64`), OpenAFS (`:65`), kAFS (`:66`), sdcardfs (`:67`). Those select polling too. The six cites stop at 9P, so the evidence looks like the whole set.
   - Fix: name all twelve, and cite `:62-67` next to `:56-61`.

2. **HOLD — macOS 500 ms rescan.**
   - `FSEVENTS_SETTLE_MS = 500` (`node-watch.ts:46`).
   - Inside `#sync`, after `#reconcileWatchers` returns true (a watcher was added) and mode is not polling, `darwin` calls `#scheduleSettle()` (`:279-280`).
   - That timer calls `#flush` (`:237-240`), which calls `#sync(true)` (`:254`). It is a scheduled rescan, not a sleep inside `#sync`.

3. **HOLD — defaults and the directory cap.**
   - `DEFAULT_POLL_MS = 2000`, `DEFAULT_MAX_DIRECTORIES = 10_000` (`:47-48`).
   - Applied by `??` at `:153-154`.
   - `#scan` throws `BudgetExceeded` when the directory count exceeds the cap (`:307-308`).
   - `open` maps that to `FileError("invalid")` (`:181-182`). Later scans that throw are delivered as `{ error }` and `#stop` (`:258-264`), which the same section also says.

4. **HOLD — local `exec` passes `{ stream }` and does not implement `window`.**
   - `emit` calls `options.onOutput(text, context, { stream })` (`node.ts:721-724`).
   - Empty text is not delivered (`:722`).
   - `rg` of `options.window` / `options?.window` in `env/node.ts` is empty. `skipped` is never set.
   - stdout and stderr each have a `StreamDecoder`, wired at `:853-854`.

5. **HOLD — interface shapes, with cite slack.**
   - `openBinaryReader(path, { noFollow? }, context)` is `:193-197`. Directory → `is_directory`, other non-regular → `invalid`, final-component symlink + `noFollow` → `invalid`: that text is the JSDoc at `:189-191`, and the Node body at `:981-987`. Cite `:193` is only `openBinaryReader(`.
   - `scanLines({ startLine, endLine? }, context)` is the signature at `:106`. The 0-based / k-th newline / leading BOM rule is the JSDoc at `:102-104`. `LineScanner` implements it (`line-scan.ts:16`, newline `0x0a` at `:4`, BOM head at `:30-32`).
   - `LineScan` fields cited at `:143`, `:148`, `:155`, `:156` are `newlines`, `start`, `selectedBytes`, `firstLineBytes`. The sentence says the struct carries them. It also has `end`, `firstLineEnd`, `lastLineStart`.
   - `openDirReader` returns `DirReader` (`:207`). `next` returns `{ entries, done }` (`:166`). Node entry is `:1128`.
   - `watch(...)` starts at `:213`; the `FileWatcher` return type is `:217`. `WatchTarget` fields `:112`, `:114`, `:116` match. `WatchChange` is `:127`. `mode` is `:135`.
   - `exec` command type is `:315-316`. Node string branch is `:668` (shell config call is `:669`); argv is `command[0]` plus the rest (`:676-679`); empty argv is `ExecutionError("spawn_error")` at `:677`.
   - `onOutput` third parameter is `ShellOutputInfo` (`:260`). `stream: "stdout" | "stderr"` is `:299`, not the cited `:298` (`export interface ShellOutputInfo {`). `skipped?` is `:306`.
   - Node `scanLines` feeds 64 KiB chunks (`node.ts:521`) into `LineScanner` (`:517`). Windows `noFollow` `lstat`s then refuses the final symlink (`:973`); other platforms add `O_NOFOLLOW` (`:977`). The not-race-free note is a comment, marked `[I]` on the wiki. Correct.

### `subsys.durable.harness` — FAIL

1. **FALSE — `define.ts` does not contain `defineTask`.**
   - Wiki key-file bullet: `define.ts`：`defineExtension` / `defineTool` / `defineTask` 的配对 helpers。Cites `define.ts:6` and `:13`.
   - `:6` is `defineExtension`. `:13` is `defineTool`. The file ends at `wrapSection` (`:39-44`). No `defineTask`.
   - `defineTask` is `tasks.ts:4-7` and returns `{ definition }` (`:7`). The next bullet already says that.
   - Fix: drop `` `defineTask` `` from the `define.ts` bullet. Leave the `tasks.ts` bullet as the location.

2. **HOLD — progress defaults and the 100 KiB/s stretch.**
   - `DEFAULT_PROGRESS_POLICY` is `partialIntervalMs: 100`, `outputIntervalMs: 100` (`agent.ts:33-35`).
   - `resolveSettings` spreads caller `settings.progress` over that default (`:60`).
   - Generation reads `runtime.settings.progress.partialIntervalMs` (`generation.ts:372`) and arms `setTimeout(flush, interval)`. It does not apply the byte rate.
   - Tool progress passes `outputIntervalMs` into `Progress` (`tool.ts:330`).
   - `PROGRESS_BYTES_PER_SECOND = 100 * 1024` (`output.ts:251`).
   - Next commit time is `started + Math.max(minIntervalMs, (bytes * 1000) / PROGRESS_BYTES_PER_SECOND)` (`:317`). The prose says the next moment is pushed to `max(...)` and drops `started +`. The delay term and the 100 KiB/s rate match the line. On write failure the wait is only `minIntervalMs` (`:321`); the page does not mention that path.
   - `bytes` is what `publishProgress` returns: UTF-8 length of the output diff plus changed details / new diagnostics (`tool.ts:296-324`), then the formula stretches from that.

3. **HOLD — `read` still `openBinaryReader` + `scanLines`; result shape unchanged.**
   - `openBinaryReader(absolutePath, undefined, context)` at `read.ts:82`.
   - `scanLines({ startLine, endLine? })` at `:142`.
   - `ReadToolDetails` is only optional `truncation` (`:34-37`).
   - Text result: `content` is `[]` or one text block (`:209`); truncation sits on `details.truncation` (`:188`, `:198`).
   - Image magic runs before the scan (`:111`). Hit → `content: []`, `isError: true`, diagnostic `unsupported_image` (`:117-126`).
   - `readHead` uses `READ_CHUNK = 64 * 1024` (`:39`) and stops at `DEFAULT_MAX_LINES` or `DEFAULT_MAX_BYTES + 1` (`:67`).
   - Size or mtime change retries once; the second mismatch throws (`:89-90`).
   - Chunked scanning is inside `NodeBinaryReader.scanLines`, not in `read.ts`. The harness sentence “`scanLines` 按块扫字节” cites `read.ts:142`, which is the call.

4. **HOLD — provider session UUID.**
   - `ProviderState` is `{ sessionId: string }` (`provider.ts:7-9`).
   - `ProviderDoc` is `pi.provider`, `history: "latest"`, `fork: "initial"`, `initial: () => ({ sessionId: uuidv7() })` (`:12-18`).
   - `ForkPolicy` is only `"asOf" | "current"` (`forks.ts:17`). `source.fork !== policy` skips the document (`:75`). `"initial"` is not copied.
   - Create/fork calls `tx.doc(ProviderDoc)` in the same commit (`harness.ts:360`). Missing document takes `definition.initial()` at `transaction.ts:607` (family docs pass a seed; `ProviderDoc` does not). `:591` is `if (loaded !== undefined)`, the branch where the document already exists. Keep `:607`; drop `:591` or cite it as the guard that falls through.
   - `ensureProviderSessionId` snapshots first (`provider.ts:30-31`); if missing, one commit does `tx.doc(ProviderDoc)` and returns `sessionId` (`:33-38`).
   - Repo search: the only call sites are `generation.ts:204` (`streamSimple` options, used at `:402`) and `compaction.ts:171` (`completeSimple` at `:174`). It is not a root-barrel export.

5. **HOLD — root barrel exports the listed symbols. It also exports many more; the sentence does not say “only”.**

   | Claim | Line |
   |---|---|
   | `DEFAULT_PROGRESS_POLICY` | `index.ts:16` |
   | `defineTool` / `defineExtension` / `hook` / `section` / `wrapTool` / `wrapSection` | `:25` |
   | `CompactionTask` | `:22` (uncited) |
   | `GenerationTask` | `:37` (uncited) |
   | `Harness` | `:39` |
   | `ProviderDoc` / `ProviderState` | `:42` |
   | `createRegistry` | `:43` (uncited) |
   | `ToolTask` | `:45` (uncited) |
   | `ProgressPolicy` | `:76` |
   | `createSession` | `:101` |
   | `MemoryStorage` | `:102` (uncited; `:103` is `defineTask`) |
   | `defineTask` | `:103` |

   `ensureProviderSessionId` is not in this list. `./env` is a subpath (`package.json:15`), not the root barrel.

6. **HOLD — version.** `packages/durable/package.json:3` is `"version": "1.0.3",`. `:2` is the npm name. README `:3` is the Experimental callout.

7. **HOLD — previous exclusivity fixes that this page now states.**
   - `Harness.open(await openNodeSqliteStorage(...))` at `session-worker.ts:784-785`, `experimental/durable/runtime.ts:138-139`, `vacation/runtime.ts:135-136`.
   - `PI_EXPERIMENTAL === "1"` is `experimental.ts:2`. `runExperimentalCommand` gates `server` / `client` at `commands.ts:86`. The worker open lines do not read that variable.
   - `close` sets `#closed` and returns `super.close` (`harness.ts:322-324`). `beforeClose` is `this.#tasks.join()` (`:328-329`).
   - `buildEnv` returns `undefined` without `options.env` (`harness.ts:227`). `requireEnv` throws `No execution environment is configured` (`tools/env.ts:5-6`).
   - `outputLimits.retain: "tail"` at `bash.ts:53`. `onOutput` forwards `info.skipped` (`:72`). `window` is set only when `api.outputWindow` is defined (`:75`).
   - `outputWindow` for tail retention carries `maxBytes` / `maxLines`, `minIntervalMs: outputIntervalMs`, `bytesPerSecond: PROGRESS_BYTES_PER_SECOND` (`tool.ts:197-205`). Head retention leaves it `undefined`.
   - Node ignores that `window`. Commit pacing still happens in `Progress`. The two pages do not contradict each other.

8. **E-MISMATCH — `pi.tool` `call` still cited at the `defineTask` line.**
   - Wiki control-flow step 8 cites `tool.ts:50`, `:88`, `:98`.
   - `:50` is `export const ToolTask = defineTask(`. `call` starts at `:55`. `replay ?? "unsafe"` is `:88`. Both-safe recovery is `:98`. The interrupted message is `:107`.
   - Behavior matches. Point the first cite at `:55`.

### `subsys.durable.storage` — PASS

Re-landed lines point at the code the sentences describe:

| Wiki claim | Cited line | That line |
|---|---|---|
| Memory `mintId` returns `idFromNumber(this.nextId++)` | `memory.ts:413` | `return idFromNumber<I>(this.nextId++);` |
| function that contains it | `memory.ts:410` | `async mintId<I extends Id<string>>(): Promise<I> {` |
| SQLite same return | `sqlite/storage.ts:190` | same `return idFromNumber<I>(this.nextId++);` |
| SQLite function | `sqlite/storage.ts:187` | `async mintId...` |
| `prepareCommit` default seq | `memory.ts:250` | `seq: Seq = seqFromNumber(this.nextSeq)` |
| SQLite `commit` seq | `sqlite/storage.ts:171` | `const committedSeq = seqFromNumber(metadata.next_seq);` |
| JSONL delegates | `jsonl/storage.ts:309` | `return this.store.mintId<I>();` (`store` getter `:831-833` returns the inner `MemoryStorage`) |
| recover brands sidecar ids | `jsonl/storage.ts:739`, `:742` | `idFromNumber<TaskId>` / `idFromNumber<DocumentId>` |
| gotcha `nextId++` | `memory.ts:413`, `sqlite/storage.ts:190` | the increment expressions, not the function headers |

`:410` and `:187` are the function headers and are cited together with the `return` lines. They are not a substitute for those returns. The gotcha no longer cites only the headers.

Residual citation slack. Facts stay true. Do not treat these as a failed re-land:

1. **E-MISMATCH — “`mintId()` 是实例内存计数器” still cites `memory.ts:410`.** The increment is `:413`. Same sentence is `storage.md` around the cross-process paragraph. The gotcha below it already cites `:413`.
2. **E-MISMATCH — reclaim flush.** `jsonl/storage.ts:509` and `:527` are `if (this.fsync)`. `flushFile(this.mainPath)` is `:510`. Temp sidecar `flushFile` is `:528`.
3. **E-MISMATCH — SQLite close drain.** `:506` is `close()`, `:514` is `closeDatabase()`. The admitted-read wait is `:515-518`.
4. **E-MISMATCH — “`0` disables auto-checkpoint”.** Comment is `sqlite/node.ts:10`. `:11` is the optional field. Default `1_000` is `:16`. Pragma is `:192`.
5. **HOLD — `testing/index.ts:17`** is `export { createStorageConformance }`. The old closing-brace cite is gone.
6. **HOLD —** `fsync` assignment is `jsonl/storage.ts:256` (`options.fsync ?? false`). WAL then `synchronous = NORMAL` are `sqlite/node.ts:190-191`. Node `transaction` is `await callback(...)` at `:145`. Initial `next_id = '2'` is `migrations.ts:15`. Schema version 1 is `:88`; `CURRENT_SQLITE_SCHEMA_VERSION` is `:90`.

---

## Sampled `[E]` (at least eight per page)

### `runtime.md`

| Cite | Verdict |
|---|---|
| `packages/durable/package.json:3` | **HOLD** `"version": "1.0.3",` |
| `env/index.ts:193` | **E-MISMATCH** signature; codes are JSDoc `:189-191` and `node.ts:981-987` |
| `env/index.ts:106` | **partial** options shape holds; 0-based / BOM text is JSDoc `:102-104` |
| `env/index.ts:260` | **HOLD** third arg is `ShellOutputInfo` |
| `env/index.ts:298` | **E-MISMATCH** interface brace; `stream` union is `:299` |
| `env/index.ts:306` | **HOLD** `skipped?` |
| `env/node.ts:724` | **HOLD** `onOutput(text, context, { stream })` |
| `env/node.ts:677` | **HOLD** empty argv → `spawn_error` |
| `env/node-watch.ts:56-61` | **OVERNARROW** first six magics only |
| `env/node-watch.ts:47-48` | **HOLD** 2000 ms, 10_000 directories |
| `env/node-watch.ts:46` + `:280` | **HOLD** 500 ms settle after a new darwin watcher |
| `env/node.ts:973` + `:977` | **HOLD** Windows `lstat` vs `O_NOFOLLOW` |
| `testing/storage-conformance.ts:95` | **HOLD** `mintId()` is `2` |
| `testing/storage-conformance.ts:28` | **HOLD** `commit` of `{ id: ROOT_CONVERSATION_ID }` inside `createRoot` |
| `types.ts:39` | **HOLD** `ROOT_CONVERSATION_ID = 1` |
| `ids.ts:5` + `:10` | **HOLD** `value as I` / `value as Seq` |

### `harness.md`

| Cite | Verdict |
|---|---|
| `packages/durable/package.json:3` | **HOLD** `1.0.3` |
| `src/index.ts:42` | **HOLD** `ProviderDoc`, `ProviderState` |
| `src/index.ts:16` + `:76` | **HOLD** `DEFAULT_PROGRESS_POLICY`, `ProgressPolicy` |
| `harness/define.ts:6` + `:13` | **FALSE** as a home for `defineTask`; the two functions themselves are there |
| `tasks.ts:7` | **HOLD** `return { definition }` |
| `provider.ts:17` + `:18` | **HOLD** `fork: "initial"`, `uuidv7()` |
| `session/forks.ts:75` | **HOLD** skip when `fork !== policy` |
| `generation.ts:204` + `:402` | **HOLD** `sessionId` into `streamSimple` |
| `compaction.ts:171` + `:174` | **HOLD** `sessionId` into `completeSimple` |
| `agent.ts:34` + `:35` | **HOLD** both intervals `100` |
| `output.ts:251` + `:317` | **HOLD** `100 * 1024` and the `max` delay |
| `tools/read.ts:82` + `:142` + `:36` + `:209` | **HOLD** reader, scan, `truncation`, text `content` |
| `tools/bash.ts:72` + `:75` | **HOLD** `info.skipped`; `window` only if `outputWindow` is set |
| `tool.ts:203` | **HOLD** `bytesPerSecond: PROGRESS_BYTES_PER_SECOND` |
| `tool.ts:50` | **E-MISMATCH** `defineTask` line; `call` is `:55` |
| `experimental/durable/runtime.ts:138-139` | **HOLD** `Harness.open(await openNodeSqliteStorage(...))` |
| `experimental.ts:2` | **HOLD** `PI_EXPERIMENTAL === "1"` |

### `storage.md`

| Cite | Verdict |
|---|---|
| `memory.ts:413` | **HOLD** `idFromNumber(this.nextId++)` |
| `sqlite/storage.ts:190` | **HOLD** same |
| `memory.ts:250` | **HOLD** `seqFromNumber(this.nextSeq)` |
| `sqlite/storage.ts:171` | **HOLD** `seqFromNumber(metadata.next_seq)` |
| `jsonl/storage.ts:309` | **HOLD** delegates to inner `MemoryStorage.mintId` |
| `jsonl/storage.ts:739` + `:742` | **HOLD** sidecar `idFromNumber` |
| `jsonl/storage.ts:256` | **HOLD** `fsync ?? false` |
| `jsonl/storage.ts:509` | **E-MISMATCH** `if (this.fsync)`; `flushFile` is `:510` |
| `sqlite/storage.ts:506` | **E-MISMATCH** `close()` header; drain is `:515` |
| `sqlite/node.ts:190` + `:191` | **HOLD** WAL, `NORMAL` |
| `sqlite/node.ts:145` | **HOLD** `await callback(...)` |
| `sqlite/migrations.ts:15` | **HOLD** `next_id = '2'`, `next_seq = 1` |
| `testing/index.ts:17` | **HOLD** `createStorageConformance` |
| `memory.ts:241` | **HOLD** `nextId = 2` |

---

## Executable fixes

Do not edit these nodes from this report. Apply the following, then re-cite.

1. **`runtime.md` watch paragraph.** Replace the six-magic sentence with the full `UNRELIABLE_FILE_SYSTEMS` list: NFS, SMB, CIFS, SMB2, FUSE, 9P, Lustre, GPFS, Ceph, OpenAFS, kAFS, sdcardfs. Add `[E: packages/durable/src/env/node-watch.ts:62]` through `:67`. Leave the linux/android “只” and the Windows `win32` clause as they are.
2. **`runtime.md` cite slack (optional, facts already true).** `openBinaryReader` codes: `env/index.ts:189-191` or `env/node.ts:984-986`. `scanLines` rules: `env/index.ts:102-104`. `stream` union: `env/index.ts:299`. `rangeDecoder` `ignoreBOM`: `env/decode.ts:9`. `StreamDecoder` uses it at `:19`; U+FEFF strip stays `:28`.
3. **`harness.md` key files.** Change the `define.ts` bullet to `` `defineExtension` / `defineTool` `` only. `defineTask` stays on the `tasks.ts` bullet (`tasks.ts:4`, `:7`).
4. **`harness.md` optional.** `tool.ts:50` → `:55` for the `call` phase. `transaction.ts:591` → keep `:607` for `initial()`. Progress sentence: next time is `started + max(minIntervalMs, bytes * 1000 / PROGRESS_BYTES_PER_SECOND)` (`output.ts:317`).
5. **`storage.md` optional.** Cross-process counter cite `memory.ts:410` → `:413`. Reclaim `:509` → `:510`, `:527` → `:528`. Close drain `:506`/`:514` → `:515-518`. “0 disables” cite `sqlite/node.ts:10` (comment) plus `:11` (field).

## What not to “fix” away

- Windows polls whenever `mode` is unset, including local disks.
- macOS native mode schedules one 500 ms `#flush` after a newly installed watcher.
- Default poll interval is 2000 ms. Default directory cap is 10_000. `open` fails that cap with `FileError("invalid")`.
- `NodeExecutionEnv.exec` never reads `window` and never sets `skipped`.
- Both progress intervals default to 100. Only `Progress` (tool output) stretches by `100 * 1024` bytes/s. Generation partials use `partialIntervalMs` alone.
- `read` still returns text `content` plus optional `details.truncation`. Images stay `unsupported_image` with empty content.
- Fork does not copy `ProviderDoc`. A new conversation gets a new `uuidv7()` from `initial()`. Only generation and compaction call `ensureProviderSessionId`.
- `@earendil-works/pi-durable` version `1.0.3` is `packages/durable/package.json:3`.
- Memory and SQLite `mintId` are `return idFromNumber<I>(this.nextId++)` at `memory.ts:413` and `sqlite/storage.ts:190`.
