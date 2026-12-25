# Uncertainty ledger — batch-12-persistence (`b1bb6ba41f`)

| Node | Claim | Reason | Source |
| --- | --- | --- | --- |
| `persistence.database` | `packages/core/src/database/drizzle/` fork 的原始上游 Drizzle ORM revision 未知 | 上游 README 明确写明复制 provenance 未知，且当前 `drizzle-orm` 依赖版本不代表复制来源 | `packages/core/src/database/drizzle/README.md:14` |
| `persistence.database` | Cloudflare Durable Object SQLite 错误码提取依赖未文档化的 `: (SQLITE_\w+)` 消息后缀 | 源码注释明确标注该后缀未文档化，若 workerd 变更格式则 `resultCode` 返回 `undefined` 且 `StorageFailure` 无法识别存储故障 | `packages/core/src/database/sqlite.workerd.ts:227-249` |
