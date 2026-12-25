# Batch 10 Uncertainty Notes (`cd9c7cd4bc`)

1. **`52bddb5f7d` reverted in `HEAD` (`cd9c7cd4bc`)** (`subsys.mcp.client`, `subsys.coding-agent.mcp`, `surface.mcp.overview`)
   - The update brief mentions commit `52bddb5f7d` ("a rejected pre-registered OAuth client keeps its sign-in").
   - Although `52bddb5f7d` is in git ancestry, it was reverted before `cd9c7cd4bc` (see revert commit `6f9680ef3d` on `ERNDL-1976`).
   - Verified via `git -C pi grep -n "OAuthClientRejectedError\|OAuthRegistrationUnsupportedError\|preRegisteredClient"` (no matches) and direct reads of `packages/mcp/src/oauth/{errors,flow,auth-provider,sign-in}.ts`: `invalid_client` / `unauthorized_client` still invalidate credentials per `packages/mcp/src/oauth/flow.ts:473`.
   - Wiki pages accurately reflect `HEAD` (`cd9c7cd4bc`) and note this discrepancy.

2. **Upstream tests not executed locally** (all 4 standalone packages: `codemode`, `mcp`, `telemetry`, `evals`)
   - `node_modules` are not installed in this checkout, so vitest suites were not executed; all claims are verified statically against source and test files at `cd9c7cd4bc`.
