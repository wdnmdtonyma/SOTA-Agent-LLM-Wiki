# Uncertainty Ledger — Wave 3 `batch-14-clients-infra-periph`

记录本批次核对 `opencode/`（HEAD `b1bb6ba41f`）时发现的源码注释/文档与实际配置不一致或待核实项：

1. **`clients.rune-engines` — CEF 版本号注释滞后**
   - `packages/desktop/apps/browser-engine/Cargo.toml:24` 固定 `cef = "=158.1.0"` 与 `cef-dll-sys = "=158.1.0"`，但 `packages/desktop/apps/browser-engine/src/lib.rs:1`、`packages/desktop/crates/browser-extensions/src/lib.rs:5` 与 `packages/desktop/features/browser/src/lib.rs` 文档注释仍写 “CEF 156”。待确认是注释未随升级更新还是特定平台仍沿用旧表述。

2. **`peripheral.effect-sqlite` — `README.md` 声称的包导出路径未出现在 `packages/core/package.json`**
   - `packages/core/src/database/drizzle/README.md:19` 声称受支持入口为 `@opencode/core/database/drizzle`，但 `packages/core/package.json` 的 `exports` 字段未列出 `./database/drizzle`（仅导出 `./database/sqlite.{workerd,bun,node}` 与 `./database/v1-migration.*`）。目前仅包内 `packages/core/src/database/database.ts` 通过相对路径 `./drizzle.js` 消费。

3. **`peripheral.services-dist-legacy` & `infra.ci-workflows` — `services/README.md` 目录与工作流名称滞后**
   - `services/README.md:11` 将更新服务目录写为 `updates` 并指向 `release.yml`，实际目录为 `services/update/`，并由独立工作流 `.github/workflows/deploy-update.yml` 部署。
