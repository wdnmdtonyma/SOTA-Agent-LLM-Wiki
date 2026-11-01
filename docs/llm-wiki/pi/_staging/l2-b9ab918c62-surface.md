# L2 verification — b9ab918c62 surface / keybindings / versions

Independent falsification. Source of truth: `pi/` at `b9ab918c626ad3dd5edb58de037540f9467def88`. Short SHA **`b9ab918c62`** matches (`git rev-parse --short=12` is `b9ab918c626a`). Wiki nodes were not edited.

Method: open every required behavior against current source; mechanically check every `[E: path:line]` in the 14 nodes (file exists, line in range); then read at least four `[E]` on each behavior node and three version lines on each version node, trying to make the cited line fail the adjacent claim.

Mechanical census: **2993** `[E:]` citations. **0** missing files, **0** out of range, **0** blank landings. Changelog headings flagged by a comment heuristic (`## [Unreleased]`, `## [1.0.3]`, `## [1.0.1]`) are real evidence lines.

## Required facts

These HOLD. They are not a reason to PASS a node whose `[E:]` still misses.

| Check | Result | Actual |
|---|---|---|
| `home` / `end` → `cursorLineStart` / `cursorLineEnd` | HOLD | `TUI_KEYBINDINGS` `defaultKeys` `["home","ctrl+a"]` / `["end","ctrl+e"]` (`packages/tui/src/keybindings.ts:98-104`). Editor and input call `moveToLineStart` / `moveToLineEnd` (`editor.ts:872-878`, `input.ts:186-192`). `KEYBINDINGS` does not override these four ids |
| `ctrl+home` / `ctrl+end` → alt-screen top / bottom | HOLD | `tui.altScreen.top` / `bottom` `defaultKeys` `"ctrl+home"` / `"ctrl+end"` (`keybindings.ts:208-209`). `TuiAltScreen` matches them and calls `scrollToTop` / `scrollToBottom` (`tui-alt-screen.ts:778-783`). Test “routes Home and End to the focused component and Ctrl+Home/End to the transcript” (`tui-alt-screen.test.ts:901`) |
| Directory totals 47 and 90 | HOLD | `TUI_KEYBINDINGS` **47** (23 editor + 4 input + 6 select + 14 altScreen). `AppKeybindings` **43**. Spread plus 4 overrides (`undo`, `previousPrompt`, `nextPrompt`, `search`) keeps unique ids at **90**. Catalog table in `default-keybindings.md` is 90 unique rows (47 `tui.*` + 43 `app.*`). `keybinding-actions.md` title and table are the 47 TUI actions |
| `DEAD_TERMINAL_ERROR_CODES` | HOLD | `new Set(["EIO","EPIPE","ENOTCONN","ENOTTY"])` (`interactive-mode.ts:293`). `isDeadTerminalError` is true only when `error.code` is in that set (`:295-300`) |
| Dead terminal → `process.exit(129)`, no crash record, no `/bug` | HOLD | `uncaughtCrash` calls `emergencyTerminalExit()` before `recordCrash` / `crashReportInstructions` (`:4314-4315`, then `:4334-4337`). `emergencyTerminalExit` is `process.exit(129)` (`:4292-4298`) |
| stdout is included | HOLD | `registerSignalHandlers` attaches the same `terminalErrorHandler` to `process.stdin`, `process.stdout`, and `process.stderr` (`:4378-4379`). Dead-terminal stream errors take `emergencyTerminalExit`; other errors `throw error` (`:4369-4373`). The stdin `read` / `setRawMode` sentence is `[I]`, and the comment at `:4375-4376` matches it |
| `detectInstallChange` / Bun binary | HOLD | Function at `config.ts:538`. `isBunBinary` is the compiled binary (`$bunfs` / `~BUN` / `%7EBUN`, `:21-22`), not `isBunRuntime`. `if (isBunBinary \|\| !packageJsonPath) return undefined` is `:540`. `ENOENT` → `{ kind: "removed" }`, other read errors → `undefined` (`:545`). Version mismatch → `{ kind: "updated", version }` is the next line **`:548`**, not the cited `:547` |
| `renderHighlightedHtml` per line | HOLD | With a formatter, `flushText` splits on `\n`, formats non-empty lines, keeps empty lines, then joins (`syntax-highlight.ts:158-162`). `highlightCode` then `split("\n")` (`theme.ts:1019`). `Theme.fg` writes the color then `\x1b[39m` on the non-dim path (`:364`); dim tokens use `\x1b[22;39m` (`:363`) |
| `subst` → `text` | HOLD | `subst: (s) => t.fg("text", s)` (`theme.ts:969`) |
| Public `version` is line 3 `1.0.3` | HOLD | All 13 `packages/*/package.json` files: line 3 is `"version": "1.0.3"`. Twelve are public; `pi-evals` is private and also `1.0.3` |
| Extension example `version` is line 4 | HOLD | `with-deps`, `custom-provider-anthropic`, `custom-provider-gitlab-duo`, `sandbox`, `gondolin`: line 3 `"private": true`, line 4 `"version": "1.0.3"` |
| coding-agent → `pi-codemode` / `pi-mcp` | HOLD | `package.json:53` `"@earendil-works/pi-codemode": "^1.0.3"`, `:54` `"@earendil-works/pi-mcp": "^1.0.3"` |
| Historical `[1.0.1]` | HOLD | Every package changelog that has the heading still says `## [1.0.1] - 2026-10-03`. coding-agent is line **46**. agent-core breaking text under `[1.0.0]` is still `CHANGELOG.md:15`. None of those headings were rewritten to `1.0.3` |
| Example plugin | HOLD | `pi-example-plugin/package.json:3` is `"version": "1.0.0"`, `:4` is `"private": true` |

## Verdict per node

| Node | Verdict | Why |
|---|---|---|
| `surface.modes.interactive` | **FAIL** | Dead-terminal and stdout story holds. `{ kind: "updated" }` is cited one line early |
| `surface.config.keybindings` | **PASS** | `home`/`end`, `ctrl+home`/`ctrl+end`, 47 and 90 |
| `ref.coding-agent.default-keybindings` | **PASS** | Catalog is 90 rows; the four keys match source |
| `subsys.tui.keybinding-matching` | **FAIL** | Home/End binding holds. Modifier bitmask integers are the next lines |
| `ref.tui.keybinding-actions` | **PASS** | 47-row TUI catalog; Home/End vs Ctrl+Home/End match |
| `subsys.coding-agent.theme-controller` | **PASS** | Per-line color and `subst` → `text` hold. Test expected-array cites skip two neighbors |
| `spine.overview` | **FAIL** | 1.0.3 / `[1.0.1]` / `[Unreleased]` hold. `private: true` and server export paths land on the wrong lines |
| `spine.layered-architecture` | **PASS** | Lockstep `1.0.3`, `^1.0.3` codemode/mcp, export lines checked below |
| `spine.agent-loop` | **PASS** | `pi-agent-core` `1.0.3`; `[1.0.1]` heading untouched; loop samples hold |
| `ref.package-index` | **FAIL** | Version column and example/plugin versions hold. Two dependency `[E]` cite the `{` line |
| `surface.cli.overview` | **PASS** | Installer lines hold. One follow-up print cite is an empty `console.log` |
| `subsys.coding-agent.experimental-cli` | **FAIL** | Session path shape is true; the cited lines do not contain the hash, sqlite name, or 10s comment |
| `subsys.mcp.client` | **PASS** | `1.0.3` on line 3; `cross-spawn` `7.0.6` is on the sibling cite `:54` |
| `subsys.codemode.runtime` | **PASS** | `1.0.3`, `quickjs-wasi` on `:58`, coding-agent `^1.0.3` on `:53` |

L3 should retarget the misses below. Leave the Home/End, dead-terminal, Bun-binary, per-line highlight, and 1.0.3 / 1.0.0 plugin / `[1.0.1]` story as written.

---

## surface.modes.interactive — FAIL

### Refute

1. **Claim:** `version` 与当前 `VERSION` 不同得到 `{ kind: "updated", version }`.
   **Cite:** `[E: packages/coding-agent/src/config.ts:547]`
   **Actual L547:** `return installed.version && installed.version !== VERSION`
   **Expected:** `{ kind: "updated", version: installed.version }` is **L548**. L549 is `: undefined`.
   **Fact:** true. **Evidence:** one line early.
   **Fix:** change `:547` to `:548` (keep `:538`, `:540`, `:545`).

### Samples that survived (4)

- `DEAD_TERMINAL_ERROR_CODES` at `:293` is the four-code set. `:300` is the `has(code)` check.
- `process.exit(129)` is `:4298`. `recordCrash("uncaught_exception"` is `:4334`, after the dead-terminal return.
- Stream handler list is `:4378`: `stdin`, `stdout`, `stderr`.
- `maybeShowInstallChangeWarning` early-return is `:2185`; the field initializer `:551` is `installChangeWarningShown = false`, and `:2184-2188` are the function.

### Extra sample miss (same node)

**Claim:** settings 依次使用 `externalEditor`、`VISUAL`、`EDITOR`，再回落 `notepad` / `nano`.
**Cites:** `settings-manager.ts:1054` and `:1063`.
**Actual:** `:1054` is `getExternalEditorCommand(): string {`. `:1055` reads `settings.externalEditor`. `:1059` is `process.env.VISUAL || process.env.EDITOR`. `:1063` is the notepad/nano return.
**Fix:** cite `:1055`, `:1059`, `:1063`.

`throw error` for non-dead stream errors is `:4373`. The current cites stop at `:4371` (`emergencyTerminalExit`) and `:4378`. Add `:4373`.

---

## surface.config.keybindings — PASS

Samples:

1. `cursorLineStart` `defaultKeys: ["home", "ctrl+a"]` is `:98-99`. `cursorLineEnd` is `:102-103`.
2. `tui.altScreen.top` / `bottom` are `:208-209`.
3. `KEYBINDINGS` overrides only `undo` (`core/keybindings.ts:77-79`), `previousPrompt` (`:81`), `nextPrompt` (`:85`), `search` (`:89`).
4. Recount: 47 TUI keys in the object at `:71-210`, 43 `app.*` in `AppKeybindings` `:14-57`, merged unique ids 90. The prose numbers match.

---

## ref.coding-agent.default-keybindings — PASS

Samples:

1. Table row `tui.editor.cursorLineStart` = `home`, `ctrl+a`, cites `:98-100`. Source matches.
2. Row `tui.altScreen.top` = `ctrl+home`, cite `:208`. Source matches. `cursorLineEnd` / `bottom` rows match `:102-104` and `:209`.
3. Row count of `` `tui.*` `` / `` `app.*` `` action ids is 47 + 43 = 90, all unique.
4. `app.suspend` cites `:96-98`. `:97` is `defaultKeys: process.platform === "win32" ? [] : "ctrl+z"`. WSL is not in that ternary; `useWindowsKeybindings` does not clear `ctrl+z`. The row text matches.

---

## subsys.tui.keybinding-matching — FAIL

Home/End required fact holds: cites `:99`, `:103`, `:208`, `:209` are the `defaultKeys` lines. `matchesKey` `case "home"` is `:996`, unmodified branch `:997`, modified legacy branch `:1003`, `case "end"` `:1008`.

### Refute

**Claim:** bitmask `shift=1`、`alt=2`、`ctrl=4`、`super=8`.
**Cite:** `[E: packages/tui/src/keys.ts:292]` plus `:825-829`.
**Actual L292:** `const MODIFIERS = {`
**Actual L825-829:** `let modifier = 0` and `modifier |= MODIFIERS.shift` (and alt/ctrl/super). No integer literals.
**Expected:**

```
293: shift: 1,
294: alt: 2,
295: ctrl: 4,
296: super: 8,
```

**Fact:** true. **Evidence:** the integers are the next four lines.
**Fix:** replace `:292` with `:293` `:294` `:295` `:296`. Keep `:826-829` for the `|=` uses.

Other samples that survived: raw backspace `\x7f` / `\x08` is `keys.ts:731-733`; `TUI_KEYBINDINGS` count anchors `:71`, `:143` (first input), `:147` (first select), `:160` (first altScreen), `:209` (last) match 23+4+6+14.

---

## ref.tui.keybinding-actions — PASS

Samples:

1. Title and body say 47. Table regex count is 47 `tui.*` rows.
2. `tui.editor.cursorLineStart` row cites `:98-99` and says bare `home` belongs to the editor. Source matches.
3. `tui.altScreen.top` / `bottom` rows cite `:208` / `:209` as `ctrl+home` / `ctrl+end`. Source matches.
4. Unmodified `pageUp` row cite `:114` is `defaultKeys: ["pageUp", "ctrl+pageUp"]`. Alt-screen `pageUp` cite `:160` is `defaultKeys: "pageUp"`. Both match the “unmodified pageUp is shared” sentence.

---

## subsys.coding-agent.theme-controller — PASS

Samples:

1. `flushText` formatter branch splits at `syntax-highlight.ts:160` and maps at `:161`. `join("\n")` is **`:162`**. Add `:162` if the join is part of the `[E]` set. The split/map cites already support per-line coloring.
2. `Theme.fg` reset `\x1b[39m` is `:364`. Signature is `:361`. Dim colors reset with `\x1b[22;39m` at `:363`. The cited non-dim path is what `syntaxString` uses.
3. `subst` → `t.fg("text", s)` is `:969`.
4. Python docstring test: fixture `:101` contains `"""`, `line one`, a blank line, `line two`. `syntaxString` ANSI is `:102`. Expected `"""` line is `:104`. Expected blank is `:106` (`""`). Assertion is `:112`. **`line one` expected ANSI is `:105`. `line two` is `:107`.** Those two lines are not cited. The claim is still true. **Fix (non-blocking):** add `:105` and `:107`.

`highlightCode`’s `highlight(...).split("\n")` is `:1019`; `:1004` is the function signature. Both are acceptable for that sentence.

---

## spine.overview — FAIL

Version samples that survived:

1. `packages/coding-agent/package.json:3` is `"version": "1.0.3"`.
2. `CHANGELOG.md:3` is `## [Unreleased]`, `:7` is the multiline syntax-highlight fix (only bullet in that section), `:9` is `## [1.0.3] - 2026-10-05`, `:46` is `## [1.0.1] - 2026-10-03`.
3. `packages/chord/package.json:3` is `"version": "1.0.3"`. Root monorepo `package.json:68` is `"version": "0.0.3"` (cited from package-index; overview’s public-package `1.0.3` cites are the package files, not the root).

### Refutes

1. **Claim:** `pi-evals` 是 `private: true`，脚本是 `eval:host` + `eval:docs`.
   **Cites:** `packages/evals/package.json:2`, `:3`, `:8`.
   **Actual L2:** `"name": "@earendil-works/pi-evals"`. **L3:** `"version": "1.0.3"`. **L4:** `"private": true`. **L8:** `"eval": "npm run eval:host && npm run eval:docs --"`.
   **Fact:** true. **Evidence:** `private` is not on any cited line.
   **Fix:** replace `:3` with `:4` in that sentence. Keep `:2` and `:8`.

2. **Claim:** `pi-server` 只导出 `.` / `./testing` / `./unix`.
   **Cite:** `[E: packages/server/package.json:8]`
   **Actual L8:** `"exports": {`
   **Expected:** `"."` at **L9**, `"./testing"` at **L13**, `"./unix"` at **L17**.
   **Fact:** true. **Evidence:** the brace does not name the paths. `index.ts:1` and `server.ts:46` are the `Server` class side of the same sentence, not the export map.
   **Fix:** replace `:8` with `:9`, `:13`, `:17`.

`evals` 不在根 `build` 里 is shown by `package.json:15` (the `cd` chain has no `evals`). The extra `packages/evals/package.json:2` and `:3` on that sentence name the package and its version; they do not show absence. Drop them from that sentence or leave them only on the inventory sentence. Not a second factual miss.

---

## spine.layered-architecture — PASS

Version samples:

1. `packages/chord/package.json:3` → `"version": "1.0.3"`. Description `:4`. `esbuild` is `:66`.
2. `packages/codemode/package.json:3` → `1.0.3`. `quickjs-wasi` is `:58` (this node cites `:58`, not the `{` line).
3. `packages/coding-agent/package.json:53-55` are `^1.0.3` for `pi-codemode`, `pi-mcp`, `pi-tui`. `pi-protocol` / `pi-client` / `pi-server` are `devDependencies` at `:78-80`.

Also re-checked and held: durable `createSession` export `index.ts:101`, `MemoryStorage` `:102`, `defineTask` `:103`, `Harness` `:39`, `defineTool` `:25`, `createRegistry` `:43`, `ROOT_CONVERSATION_ID` `:184`. `CodemodeSandbox` export `codemode/src/index.ts:13`. `McpClient` `mcp/src/index.ts:2`, `StdioTransport` `:58`, `StreamableHttpTransport` `:63`, class `client.ts:153`.

---

## spine.agent-loop — PASS

Version samples:

1. `packages/agent/package.json:3` → `"version": "1.0.3"`.
2. `CHANGELOG.md:15` is the 1.0.0 breaking bullet (harness removal). Heading `## [1.0.1] - 2026-10-03` remains **line 9**. `## [1.0.3]` is line 5.
3. Runtime deps `:26-27` are `pi-ai` `^1.0.3` and `typebox` only.

Behavior samples:

1. `prepareRequest` call is `agent-loop.ts:219`.
2. `finishTurn` is `:286`, `turn_end` is `:287`, `{ action: "end" }` returns at `:289-291`.
3. `export type AgentEvent` is `types.ts:514`; `agent_start` / `agent_end` follow at `:516-517`.
4. Public index is five lines: `export *` agent, agent-loop, proxy, named `setDefaultStreamFn`, `export *` types (`src/index.ts:1-5`).

---

## ref.package-index — FAIL

Version samples that survived:

1. Public packages: each `packages/<name>/package.json:3` is `"version": "1.0.3"` (chord, tui, telemetry, codemode, mcp, ai, agent, protocol, client, server, coding-agent; durable the same). `pi-tui` `main` is `:6` `dist/index.js`; `types` is `:53` `./dist/index.d.ts`.
2. Five extension examples: version on **line 4** `1.0.3`, `private` on line 3. Table cites `:2` `:3` `:4` in that order.
3. `pi-example-plugin`: `:2` name, `:3` **`1.0.0`**, `:4` `private: true`. Root `package.json:63` is `typescript` `7.0.2`, `:66` is `engines.node` `>=22.19.0`, `:68` is root `version` `0.0.3`. `local-release.mjs:10-21` is 12 public packages ending at coding-agent on **line 21**.

### Refutes

1. **Claim:** mcp 运行依赖只有 `cross-spawn`.
   **Cite:** `[E: packages/mcp/package.json:53]` (sibling cite is `coding-agent/package.json:54`, the consumer range, not the mcp dep).
   **Actual L53:** `"dependencies": {`
   **Expected:** `"cross-spawn": "7.0.6"` at **L54**.
   **Fix:** change mcp `:53` to `:54` in that cell.

2. **Claim:** codemode 运行依赖只有 `quickjs-wasi`.
   **Cite:** `[E: packages/codemode/package.json:57]`
   **Actual L57:** `"dependencies": {`
   **Expected:** `"quickjs-wasi": "3.6.2"` at **L58**.
   **Fix:** change `:57` to `:58`. `coding-agent/package.json:53` stays as the `^1.0.3` consumer cite.

`exports": {` opening lines (`chord`/`mcp`/`codemode` package.json `:8`, and similar) sit next to cites of the actual subpath keys. Those openings can stay.

---

## surface.cli.overview — PASS

Samples:

1. README Unix installer is `:28` `curl -fsSL https://pi.dev/install.sh | sh`. Windows is `:34`. Pin / `pi update` sentence is `:37`. Unpinned npm install is `:40`.
2. `--print` / `-p` is `cli/args.ts:170-175`, including the `---` message rule.
3. Piped stdin downgrades interactive to print at `main.ts:892-895`.
4. Successful npm `pi update` builds the same one-liner at `package-manager-cli.ts:1098-1102` (`:1102` is the `curl` string). **`:1104` is `console.log()` (blank line).** The bold print of `installerCommand` is **`:1107`**. Fact holds. **Fix (non-blocking):** replace `:1104` with `:1107`.

The prose “产品 1.0.3” is the lockstep version already checked on `coding-agent/package.json:3`. This node does not cite that line in the installer paragraph.

---

## subsys.coding-agent.experimental-cli — FAIL

### Refute

**Claim:** `selectSession()` 放在 `~/.pi/agent/experimental/durable-sessions/<cwd-sha256-24>/<timestamp-uuid>/session.sqlite`；`--continue` 打开最新目录；crash lock 10s 后 stale.
**Cites:** `sessions.ts:20`, `:23`, `:48`.
**Actual:**

- `:20` `const root = join(`
- `:23` `"durable-sessions",`
- `:24` `createHash("sha256").update(cwd).digest("hex").slice(0, 24)` — **not cited**
- `:21` `getAgentDir()` — default is `~/.pi/agent` only when `PI_CODING_AGENT_DIR` is unset (`config.ts:605-610`)
- `:40` timestamp-uuid directory — **not cited**
- `:47` comment “stale after 10 s” — **not cited**. `:48` is `lockfile.lock(directory, {` and does not pass `stale`
- `:55` `session.sqlite` — **not cited**
- `--continue` / `-c` is `durable/main.ts:9`, not the cited `:6` (`function parseArgs`)

**Fact:** the path shape, default agent dir, continue flag, and 10s comment are in source. **Evidence:** the three cites show the `join` and the string `durable-sessions` plus the lock call.

**Fix:**

- sessions path: cite `:21`, `:23`, `:24`, `:40`, `:55`
- 10s: cite `:47`
- durable `main.ts`: replace `:6` with `:9`; keep `:15` (`openDurable`) and add `:17` (`runDurableTui`)
- vacation copy: `vacation/sessions.ts:23` is `"vacation-sessions"` (holds). Hash is `:24`. `vacation/main.ts:6` is also `function parseArgs`; the flag is `:9`

`tsconfig.build.json:19` exclude list `src/client`, `src/experimental`, `src/cli/experimental` holds. `package.json:22` is the `./client` source-only key; the `"source"` field is `:23`.

---

## subsys.mcp.client — PASS

Version / dep samples:

1. `package.json:2` name `@earendil-works/pi-mcp`, `:3` `"version": "1.0.3"`, `:51` `"node": ">=22.19.0"`.
2. `dependencies` 只有 `cross-spawn` `7.0.6` cites **both** `:53` (`"dependencies": {`) and **`:54`** (`"cross-spawn": "7.0.6"`). The package name is on the second cite. Keep `:54`.
3. `exports` `./oauth` is `:14`, `./testing` is `:19`.
4. `export class McpClient` is `client.ts:153`. README `:3` says it does not depend on the official MCP SDK or other pi packages. coding-agent consumer range is `coding-agent/package.json:54` `^1.0.3`.

---

## subsys.codemode.runtime — PASS

Version samples:

1. `packages/codemode/package.json:3` → `"version": "1.0.3"`.
2. `quickjs-wasi` `3.6.2` is **`:58`** (this node cites `:58`).
3. `packages/coding-agent/package.json:53` → `"@earendil-works/pi-codemode": "^1.0.3"`. `engines.node` is codemode `package.json:55`.

Behavior samples:

1. `export class CodemodeSandbox` is `host.ts:285`. `execute(code, ...)` is `:339`.
2. `image()` rejects `http`/`https` with `TypeErrorCtor` at `prelude-source.ts:306-307`.
3. Export subpaths `./declarations`, `./source`, `./worker` are package.json `:14`, `:19`, `:24`. `CodemodeSandbox` re-export is `src/index.ts:13`.

---

## What L3 should change

1. `interactive.md`: `config.ts:547` → `:548`. Add `settings-manager.ts:1055` and `:1059`. Add `interactive-mode.ts:4373`.
2. `keybinding-matching.md`: `keys.ts:292` → `:293` `:294` `:295` `:296`.
3. `overview.md`: evals `private` cite `:3` → `:4`. Server exports `:8` → `:9` `:13` `:17`.
4. `package-index.md`: mcp dependency `:53` → `:54`. codemode dependency `:57` → `:58`.
5. `experimental-cli.md`: retarget `selectSession` to `:21` `:23` `:24` `:40` `:47` `:55`. Durable and vacation `main.ts:6` → `:9`.
6. Optional, facts already true: theme test add `:105` and `:107`; syntax `join` is `:162`; cli print cite `:1104` → `:1107`.

Do not rewrite Home/End, the 47/90 counts, `DEAD_TERMINAL_ERROR_CODES`, `process.exit(129)`, the stdout/stderr handler, the Bun-binary skip, per-line `renderHighlightedHtml`, `subst` → `text`, lockstep `1.0.3`, extension-example version-on-line-4, `^1.0.3` codemode/mcp, plugin `1.0.0`, or changelog `[1.0.1]`.

## Not executed

- `node_modules` is not installed. No `npm test` / `test.sh`.
- Did not edit wiki nodes or run `tools/lint.mjs`.
