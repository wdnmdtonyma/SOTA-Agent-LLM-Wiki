# Writer brief — Codex wiki `9ded177ce7`

Read first: `docs/llm-wiki/codex/conventions.md`, `docs/llm-wiki/codex/RUN.md` §3–5, `docs/llm-wiki/codex/_RESEARCH-9ded177ce7.md`.

## Hard rules

- Source checkout: `/Users/makii/Project/SOTA-Agent-LLM-Wiki/codex` at `9ded177ce7`.
- Wiki root: `/Users/makii/Project/SOTA-Agent-LLM-Wiki/docs/llm-wiki/codex`.
- Frontmatter `updated: 9ded177ce7` and `status: verified` on every assigned node.
- Only edit assigned node `.md` files + your `_staging/uncertainty-<batch>.md`.
- Do **not** edit `index.json`, `llms.txt`, `README.md`, `reference/uncertainty.md`, any other batch's files, or anything under `codex/`.
- Every load-bearing claim needs `[E: relative/path:line]` pointing at the **code line**, not a comment/doc-comment. After editing, re-open the cited line and confirm it still matches.
- Every `source:` path must exist under `codex/` at target. If a path was deleted/renamed, relocate it.
- `## Sources` must match frontmatter `source`.
- Chinese prose, English identifiers. No `见上文` / `如前所述` / `as mentioned`.
- Keep the existing node template (identity / 能回答的问题 / tables / 控制流 / gotcha / Sources / 相关).
- Do not invent new related ids except the four new nodes listed in the research file.
- If a claim is no longer true, rewrite it. Do not just bump the SHA.
- If you cannot prove it, mark `[I]` or `[U]` and put `[U]` in your staging uncertainty file.
- Tool ground truth remains `codex-rs/core/src/tools/spec_plan.rs` (`add_core_tool_sources` → finalize).
- After finishing, every assigned file must have `updated: 9ded177ce7`.

## How to update an existing node

1. Read the current `.md`.
2. Read every `source:` file at target (and any new sibling files the research called out).
3. Diff mentally against the old claims: gates, types, counts, file paths, control flow.
4. Rewrite stale paragraphs; keep still-true structure.
5. Fix every drifted `[E: path:line]`.
6. Update frontmatter `source` / `symbols` if ownership moved.

## New nodes (only the assigned batch creates them)

Follow the subsystem template in `conventions.md`. Create the file under the path in the research table. Self-contained, evidence-heavy, verified.
