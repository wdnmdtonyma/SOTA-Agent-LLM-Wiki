---
id: peripheral.effect-sqlite
title: Effect Drizzle SQLite 适配器（内联至 `packages/core`）
kind: subsystem
tier: T2
v: na
source:
  - packages/core/src/database/drizzle/README.md
  - packages/core/src/database/drizzle/index.ts
  - packages/core/src/database/drizzle/effect-sqlite/driver.ts
  - packages/core/src/database/drizzle.ts
  - packages/core/src/database/database.ts
  - packages/core/package.json
symbols:
  - EffectDrizzleSqlite
  - EffectSQLiteDatabase
  - DefaultServices
related:
  - persistence.database
  - ref.db-schema
evidence: explicit
status: verified
updated: b1bb6ba41f
---

> 原先独立的 `packages/effect-drizzle-sqlite/` 在 OpenCode `2.6.7` 中**仅剩 `examples/` 迁移样例目录**，不再是 Bun workspace 包；实际活跑的 Effect `SqlClient` × Drizzle SQLite 适配层已内联迁入 `packages/core/src/database/drizzle/`，并由 `packages/core/src/database/drizzle.ts` 重新导出为 `EffectDrizzleSqlite`。

## 能回答的问题

- `packages/effect-drizzle-sqlite/` 为什么不再有 `package.json` 与源码？
- 活跑的 `EffectDrizzleSqlite` 适配器现在位于哪里，包含哪些本地定制？
- 哪些 Effect SQLite driver 可插入该适配层？
- `packages/core/package.json` 是否对外导出了 `@opencode/core/database/drizzle`？

## 位置变更现状

- **遗留目录 `packages/effect-drizzle-sqlite/`**：不含 `package.json` 或 `src/`，仅存 `examples/migrations/20240101000000_create_users/` 示例目录 `[I]`。
- **活跑位置 `packages/core/src/database/drizzle/`**：被 `packages/core/src/database/drizzle.ts` 以 `export * from "./drizzle/index.js"` 暴露，并由 `packages/core/src/database/database.ts` 直接导入 `EffectDrizzleSqlite` [E: packages/core/src/database/drizzle.ts:1] [E: packages/core/src/database/database.ts:3]。

## 适配器结构与关键定制

`packages/core/src/database/drizzle/` 是基于上游 Drizzle ORM Effect SQLite 源码族维护的内部 fork（非生成代码），文件结构分为：

- `index.ts`：导出 `driver.js`、`session.js` 与命名空间 `EffectDrizzleSqlite` [E: packages/core/src/database/drizzle/index.ts:1] [E: packages/core/src/database/drizzle/index.ts:4]。
- `effect-sqlite/driver.ts` 与 `session.ts`：定义继承 `SQLiteEffectDatabase` 的 `EffectSQLiteDatabase` 与 `DefaultServices = EffectLogger.Default`，仅依赖泛型 `effect/sql/SqlClient`，可接入 `@effect/sql-sqlite-node`、`@effect/sql-sqlite-bun` 或 Durable Object SQLite [E: packages/core/src/database/drizzle/effect-sqlite/driver.ts:3] [E: packages/core/src/database/drizzle/effect-sqlite/driver.ts:10] [E: packages/core/src/database/drizzle/effect-sqlite/driver.ts:14]。
- `sqlite-core/effect/` 与 `internal/drizzle-utils.ts`：SQLite 查询构建器与辅助工具。

据 `packages/core/src/database/drizzle/README.md`，核心本地改动包括：

1. 面向泛型 `SqlClient` 的运行时无关驱动。
2. 在数据库操作边界以下抑制底层 SQL statement tracing。
3. 显式 SQLite 事务与 savepoint。
4. 面向 Durable Object SQLite 的原生事务委派。
5. 有意保留的查询构建器型变（variance）注解。

## Gotcha

> 源码差异提示：`packages/core/src/database/drizzle/README.md` 称受支持入口为 `@opencode/core/database/drizzle`，但检查 `packages/core/package.json` 的 `exports` 仅见 `./database/sqlite.{workerd,bun,node}` 与 `./database/v1-migration.*` 等条目，并未显式导出 `./database/drizzle` [E: packages/core/package.json:38] [E: packages/core/package.json:41] `[U]`。外部消费者若想导入需先确认包导出映射。

- 上游最初 fork 的 Drizzle ORM commit SHA 未知，root `package.json` 中固定 `drizzle-orm: "1.0.0-rc.5-169397b"` 仅作兼容依赖而非拷贝来源（见 `packages/core/src/database/drizzle/README.md`）。

## Sources

- `packages/core/src/database/drizzle/README.md`
- `packages/core/src/database/drizzle/index.ts`
- `packages/core/src/database/drizzle/effect-sqlite/driver.ts`
- `packages/core/src/database/drizzle.ts`
- `packages/core/src/database/database.ts`
- `packages/core/package.json`

## 相关

- [数据库持久化子系统](../persistence/database.md)
- [数据库 Schema 参考](../../reference/db-schema.md)
