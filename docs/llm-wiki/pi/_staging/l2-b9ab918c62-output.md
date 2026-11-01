# L2 verification — b9ab918c62 output files / image() / bash spill

Independent falsification. Wiki nodes were not edited. Source: `pi/` at `b9ab918c626ad3dd5edb58de037540f9467def88` (short prefix **`b9ab918c62`**; `git rev-parse --short=12` prints `b9ab918c626a`). Compared with base `4c6fb7cfe8` only to see what the helper migration actually changed. No runtime tests (`node_modules` absent).

Nodes:

- `docs/llm-wiki/pi/surface/codemode/overview.md`
- `docs/llm-wiki/pi/subsystems/coding-agent/codemode.md`
- `docs/llm-wiki/pi/subsystems/coding-agent/output-truncation.md`
- `docs/llm-wiki/pi/subsystems/coding-agent/mcp.md`
- `docs/llm-wiki/pi/surface/tools/bash.md`
- `docs/llm-wiki/pi/subsystems/coding-agent/bash-executor.md`

## Verdict

| Node | Result | Why |
|---|---|---|
| `surface.codemode.overview` | **PASS** | `image()` path, write-failure keep, MIME throw, `0o600`/`flag: "wx"`, and the interactive restart hint all match source. |
| `subsys.coding-agent.codemode` | **PASS** | Same image/spill/helper facts. Restart hint is cited on interactive-mode / `detectInstallChange`, not as codemode-package UI. |
| `subsys.coding-agent.output-truncation` | **PASS** | `flag` vs `flags`, prefixes, and raw-vs-sanitized bytes match the callers. |
| `subsys.coding-agent.mcp` | **PASS** | `saveToTempFile` → `writeOutputFile("pi-mcp", …)`; image resources skip the writer; write errors stay in the result text. |
| `surface.tools.bash` | **FAIL** | New output-file `[E]` hold. Pre-existing control flow is false: non-zero exit returns `isError`, it does not throw; `exitCode === null` throws, it does not return success. |
| `subsys.coding-agent.bash-executor` | **PASS** | Random path is gone; helper is `createOutputFileStream("pi-bash", ".log")`. Sanitize / `truncateTail` are the old behavior, not described as part of the helper change. |

Assigned checks 1–5 hold on the current tree. Check 4 holds: the bash-executor diff only replaces path creation. The node failure is a separate `[E]` on `surface.tools.bash`.

## Assigned checks

| # | Check | Result | Anchor |
|---|---|---|---|
| 1 | `output-files.ts` mode `0o600`, create flag `wx` | **PASS** | `OUTPUT_FILE_MODE = 0o600` (`output-files.ts:15`). `writeFile(..., { mode, flag: "wx" })` (`:26`). `createWriteStream(..., { mode, flags: "wx" })` (`:33`). Path is `join(tmpdir(), \`${prefix}-${randomBytes(8).toString("hex")}${extension}\`)` (`:19`), 8 bytes → 16 hex chars. |
| 2 | `image()` path text before the image block; write failure still returns the image and the script result; unregistered MIME throws | **PASS** | `saveImages` returns `[{ type: "text", text }, item]` (`execute.ts:305`). Success label `[Image saved to ${path} (${kind})]` (`:292`); `kind` is `` `${mimeType}, ${formatSize(bytes.length)}` `` (`:285`). Write `catch` returns the could-not-be-saved label (`:293-294`) and still emits the image. `executeCodemode` returns that content (`:470-471`) for both ok and failed scripts (`saveImages` is unconditional at `:465`). Unregistered MIME `throw new Error(...)` is **before** the `try` (`:287` vs `:290`), so that case rejects the whole call. Prelude `image()` only emits png/jpeg/gif/webp (`prelude-source.ts:294-326`), matching `IMAGE_EXTENSIONS` (`execute.ts:269-274`). |
| 3 | mcp / accumulator / bash-executor really call the helpers, prefixes as written | **PASS** | See caller table below. No other `writeOutputFile` / `createOutputFileStream` call sites under `packages/coding-agent/src`. |
| 4 | bash-executor random path replaced by the helper; sanitize / truncate not rewritten as if they changed | **PASS** | `4c6fb7cfe8` `ensureTempFile` was `randomBytes(8)` + `join(tmpdir(), \`pi-bash-${id}.log\`)` + `createWriteStream(path)` with no mode and no `wx`. HEAD is only `createOutputFileStream("pi-bash", ".log")` (`bash-executor.ts:66`). The `stripAnsi` → `sanitizeBinaryOutput` → `.replace(/\\r/g, "")` line and `truncateTail(fullOutput)` are unchanged aside from the line shift. Wiki still describes that pipeline as current behavior. |
| 5 | Restart hint cited from codemode pages points at the detector, and is not described as codemode-package behavior | **PASS** | Both pages say the UI belongs to interactive mode. `maybeShowInstallChangeWarning` is `interactive-mode.ts:2184`. Assistant-error call is `:2175` inside `maybeSuggestBugReport`. `detectInstallChange()` call is `:2186`. Definition is `config.ts:538`. Warning text is `:2197`. None of these paths are under `packages/codemode` or `extensions/codemode`. |

### Caller / prefix table (check 3)

| Caller | Helper | Prefix / extension | Wiki |
|---|---|---|---|
| `OutputAccumulator.ensureTempFile` | `createOutputFileStream(this.tempFilePrefix, ".log")` (`output-accumulator.ts:249`) | default `"pi-output"` (`:61`); bash tool passes `bashToolConfig.tempFilePrefix` `"pi-bash"` (`bash.ts:276`, `:424`) | output-truncation, bash |
| `executeBashWithOperations` `ensureTempFile` | `createOutputFileStream("pi-bash", ".log")` (`bash-executor.ts:66`) | `pi-bash` / `.log` | bash-executor, bash, output-truncation |
| codemode `spillOutput` | `writeOutputFile("pi-codemode", ".txt", text)` (`execute.ts:262`) | `pi-codemode` / `.txt` | both codemode pages, output-truncation |
| codemode `saveImages` | `writeOutputFile("pi-codemode", extension, bytes)` (`execute.ts:291`) | `.png` / `.jpg` / `.gif` / `.webp` | both codemode pages, output-truncation |
| MCP `saveToTempFile` | `writeOutputFile("pi-mcp", extension, data)` (`tools.ts:70`) | `.txt` from `limitMcpContent` (`:133`); URI suffix or `.bin` from `blockToContent` (`:189`, `extensionOf` `:154-156`) | mcp, output-truncation |

`flag` vs `flags` is not swapped. `writeOutputFile` pages say `flag: "wx"` and cite `:26`. Stream pages say `flags: "wx"` and cite `:33`. output-truncation states both.

MCP image skip holds: `block.type === "resource" && "blob" in block.resource && !mimeType?.startsWith("image/")` (`tools.ts:183`). `image/*` falls through to `toLlmContent` (`:196`). Text MIME (`text/*`, `application/json`, `+json`, `+xml`, `:163`) is decoded, not saved (`:186`). Write failures are caught (`:135-136`, `:191-193`) and the rest of the result still returns.

## Citation mechanical pass

Every `[E: path:line]` on the six nodes: file exists, line in range, line is not blank / comment-only / a lone brace.

| Node | `[E]` | bad anchors |
|---|---:|---:|
| `surface.codemode.overview` | 202 | 0 |
| `subsys.coding-agent.codemode` | 200 | 0 |
| `subsys.coding-agent.output-truncation` | 227 | 0 |
| `subsys.coding-agent.mcp` | 215 | 0 |
| `surface.tools.bash` | 211 | 0 |
| `subsys.coding-agent.bash-executor` | 165 | 0 |
| **total** | **1220** | **0** |

L1-clean. The bash failure is semantic: the cited lines are real code and do not say what the sentence says.

---

## Refute

Severity: **FALSE** = the sentence is wrong; **E-MISMATCH** = the fact is true on another line; **NIT** = do not retarget unless editing the page anyway.

### `surface.tools.bash` — FAIL

1. **FALSE — non-zero exit is a returned `isError` result, not a thrown Error.**
   - Wiki §4: `非零 exit code 被转成 thrown Error, 错误文本会追加已经收集到的输出和 Command exited with code N`。 `[E: bash.ts:372]`
   - `:372` is `const snapshot = await finishOutput();` inside the `catch` of `ops.exec` throwing. It is not the exit-code branch.
   - After a normal `exec` return, `exitCode !== 0` **returns** `{ content, details, structuredContent, isError: true }` with text `` `Command exited with code ${exitCode}` `` (`bash.ts:400-406`). It does not `throw`.
   - Schema comment on the same file: a non-zero exit is an error result for the model; scripts still resolve to the structured value (`bash.ts:52-54`). `wrapToolDefinition` forwards `execute` and does not turn `isError` into a throw (`tool-definition-wrapper.ts:21-28`).
   - L3: replace the sentence with: 非零 exit 返回 `isError: true` 的 tool result，content 追加 `Command exited with code N`，不 throw。把 `[E: bash.ts:372]` 换成 `[E: bash.ts:400]` `[E: bash.ts:402]` `[E: bash.ts:405]`。abort/timeout 的 throw 保持 `[E: bash.ts:375]` `[E: bash.ts:379]`，`:372` 只留给 catch 里的 `finishOutput()`。

2. **FALSE — `exitCode === null` throws; it is not a success return. Non-zero does not throw.**
   - Wiki §7 step 6: `` `exitCode !== 0 && exitCode !== null` 会抛错; `exitCode === 0` 或 `null` 会按成功路径返回 text result ``。 `[E: bash.ts:381]` `[E: bash.ts:372]` `[E: bash.ts:374]`
   - `:386-387`: `exitCode === null` → `throw new Error(... "Command terminated without an exit code")`.
   - `:400-406`: non-zero → return `isError: true` (see item 1).
   - `:408`: `exitCode === 0` → return the text result.
   - `:381` is `throw err` for an `ops.exec` rejection that is neither abort nor timeout. `:374` is the abort check. Neither line reads `exitCode`.
   - L3: rewrite step 6 to the three branches above and cite `:386`, `:400`, `:408`. Drop `:381` / `:372` / `:374` from this sentence.

This claim is unchanged in the working-tree diff against `4c6fb7cfe8` wiki. The new output-file citations on this page are not the failure. L3 still has to fix it before the node can go back to verified.

### Nits (do not fail the node)

3. **E-MISMATCH — success empty output cites the abort branch.**
   - Wiki §4: 成功时空输出显示 `(no output)`。 `[E: bash.ts:338]` `[E: bash.ts:374]`
   - `:338` is `formatOutput(..., emptyText = "(no output)")`. Success calls `formatOutput(snapshot)` at `:385` and returns at `:408`.
   - `:374` is the abort check. The catch calls `formatOutput(snapshot, "")` (`:373`), so an aborted empty command does **not** use `(no output)`.
   - L3: drop `:374` from that clause. Cite `:338` and `:385` (or `:408`).

4. **NIT — prose `@line` on bash-executor, `[E]` tags on the same sentences are already right.**
   - Step 1 prose says `executeBashWithOperations@:50`. `:50` is `cwd: string`. The function starts at `:48`.
   - Step 6 prose says `operations.exec@:108`. `:108` is blank. The call is `:104-106`, which the `[E]` tags already cite.
   - L3: change the prose anchors to `:48` and `:104`.

5. **NIT — output-truncation step 4 prose `OutputAccumulator.append@:71` is a blank line.** `[E]` tags `:69` `:70` `:72` `:76` match the append body. L3: point the prose anchor at `:64` or `:69`.

6. **NIT — restart hint also runs on tool errors.** `tool_execution_end` with `event.isError` calls `maybeShowInstallChangeWarning()` (`interactive-mode.ts:3620`). Codemode pages only describe the assistant-error path (`:2175`). They do not say that path is the only one. L3, optional: add `:3620` so a failed on-demand tool load is not read as assistant-`stopReason` only.

7. **NIT — resume command is conditional.** `formatResumeCommand` returns `undefined` when stdout is not a TTY, the session is not persisted, or the session file is missing (`interactive-mode.ts:338-343`). The warning then says `Restart ${APP_NAME}.` (`:2196`) and does not include a continue command. `subsys.coding-agent.codemode` states the resume command as what the warning gives. L3, optional: say the command is included only when `formatResumeCommand()` returns a string, and cite `:2194-2196`.

8. **NIT — `executeBashWithOperations("seq 3000")` tail assertion is the next line.** bash-executor cites `tools.test.ts:864` for “开头和结尾”. `:864` is `toContain("1\n2\n3")`. The tail is `:865` (`2998\n2999\n3000`). Fact is true. Add `[E: packages/coding-agent/test/tools.test.ts:865]`.

9. **NIT — overview content-header bundle cites the pre-header map.** `surface.codemode.overview` §5 cites `execute.ts:442` among the evidence that returned `content` starts with the Script completed/failed header. `:442` maps `result.output` into `items`. The header string is `:467`; the returned array is `:471`. Fact is true. Drop `:442` from the header clause or keep it only for “content comes from script output, not nested tool results”.

## Spot-checked new `[E]` (at least five per page)

These are citations added or retargeted in the working tree versus the `4c6fb7cfe8` wiki. Each line below was read. They hold.

### `surface.codemode.overview`

| `[E]` | Line supports |
|---|---|
| `output-files.ts:15` | `OUTPUT_FILE_MODE = 0o600` |
| `output-files.ts:26` | `flag: "wx"` on `writeFile` |
| `execute.ts:287` | throw before `writeOutputFile` when MIME has no extension |
| `execute.ts:294` | write-failure label, still inside `label()` |
| `execute.ts:305` | text item then the original image block |
| `interactive-mode.ts:2184` | `maybeShowInstallChangeWarning` itself |
| `tool.ts:143` | description says `image()` saves a temp file and the result names the path |

### `subsys.coding-agent.codemode`

| `[E]` | Line supports |
|---|---|
| `execute.ts:262` | `writeOutputFile("pi-codemode", ".txt", text)` |
| `execute.ts:291` | image bytes through the same helper |
| `execute.ts:465` | `saveImages` after `truncateOutput`, before the header |
| `output-files.ts:15` / `:26` | mode and `flag: "wx"` |
| `config.ts:525` | bundled-node worker cached as a `data:` URL (`#10439`) |
| `config.ts:538` | `detectInstallChange` definition |
| `interactive-mode.ts:2186` | `const change = detectInstallChange()` |

### `subsys.coding-agent.output-truncation`

| `[E]` | Line supports |
|---|---|
| `output-files.ts:26` | `flag: "wx"` |
| `output-files.ts:33` | `flags: "wx"` on the stream |
| `output-accumulator.ts:61` | default prefix `"pi-output"` |
| `output-accumulator.ts:249` | `createOutputFileStream(this.tempFilePrefix, ".log")` |
| `output-accumulator.ts:74` | stream writes the raw `Buffer` from `append` |
| `bash.ts:424` | bash prefix `"pi-bash"` |
| `bash-executor.ts:78` | sanitize-then-write text, not raw bytes |
| `execute.ts:262` / `mcp/tools.ts:70` | codemode and MCP `writeOutputFile` prefixes |

### `subsys.coding-agent.mcp`

| `[E]` | Line supports |
|---|---|
| `tools.ts:69-70` | `saveToTempFile` returns `writeOutputFile("pi-mcp", extension, data)` |
| `tools.ts:133` | truncated model text saved as `.txt` |
| `tools.ts:136` | `Could not save the full output` on write failure |
| `tools.ts:163` | text MIME set |
| `tools.ts:183` | non-image blob gate |
| `tools.ts:189` | binary save |
| `tools.ts:193` | `could not be saved` text, no rethrow |
| `tools.ts:196` | `image/*` (and other non-matching blocks) go to `toLlmContent` |
| `output-files.ts:26` | `flag: "wx"` |

### `surface.tools.bash` (new output-file cites only; node still FAIL)

| `[E]` | Line supports |
|---|---|
| `bash.ts:276` | `new OutputAccumulator({ tempFilePrefix: config.tempFilePrefix })` |
| `bash.ts:424` | `tempFilePrefix: "pi-bash"` |
| `output-accumulator.ts:249` | `createOutputFileStream` |
| `output-files.ts:15` / `:19` / `:33` | mode, temp path, `flags: "wx"` |
| `bash-executor.ts:66` | direct helper uses the same stream helper |
| `output-accumulator.ts:241` | spill when raw bytes, decoded bytes, or lines exceed the cap |

### `subsys.coding-agent.bash-executor`

| `[E]` | Line supports |
|---|---|
| `bash-executor.ts:66` | `createOutputFileStream("pi-bash", ".log")` — not `randomBytes` |
| `bash-executor.ts:67-68` | already-buffered chunks written first |
| `bash-executor.ts:78` | decode, strip ANSI, sanitize, drop `\r` (unchanged pipeline) |
| `bash-executor.ts:86` | sanitized text written to the stream |
| `bash-executor.ts:110` | `truncateTail(fullOutput)` (unchanged) |
| `output-files.ts:15` / `:19` / `:33` | `0o600`, 16 hex chars, `flags: "wx"` |

## What was not overturned

- Duplicate image base64 is saved once (`labels` keyed by `item.data`, `execute.ts:300-303`).
- `details.fullOutputPath` is only the truncated **text** spill (`:337`, `:469`), not the image path.
- `saveImages` runs after truncation, so the path label is not inside the joined text that `truncateOutput` cuts (`:462-465`, `:336`).
- MCP `structuredContent` is the `CallToolResult` minus `_meta` (`tools.ts:222-226`), not the truncated model text.
- `4c6fb7cfe8` → HEAD on `bash-executor.ts` does not change `onData` sanitize order, the rolling buffer (`DEFAULT_MAX_BYTES * 2`), or `truncateTail`.

## Remaining `[U]`

- Vitest for codemode image save, MCP temp files, and bash spill was not run.
- `wx` “does not follow a link already at that path” is the source comment plus Node `O_EXCL` behavior. Not executed here.
