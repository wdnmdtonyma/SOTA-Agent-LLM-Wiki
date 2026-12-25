# `[U]` 记录 — Batch 4（Roam + Durable，`cd9c7cd4bc`）

- `surface.roam.overview`：Pi Roam 在 Windows 上标注为进行中（`ERNDL-1059`），强杀直接终止进程、SSH hosts 不可用且内置文件 vault 密钥未加密；后续正式支持范围与密钥加密方案待上游完成。
- `subsys.durable.harness`：`pi-coding-agent`（`pi` CLI）当前仍不依赖 `@earendil-works/pi-durable`，默认会话仍为 `SessionManager` v3 JSONL；未来是否迁移到 `Harness` 尚无源码证据。
