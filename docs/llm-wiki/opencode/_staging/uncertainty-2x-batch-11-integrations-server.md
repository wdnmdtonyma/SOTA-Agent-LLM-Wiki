# Uncertainty Ledger — `batch-11-integrations-server` (`b1bb6ba41f`)

- **`integrations.commands`**：`packages/core/src/plugin/command/automation.txt` 存在于源码目录中，但 `CommandPlugin`（`packages/core/src/plugin/command.ts:30-33`）仅注册了 `init` 与 `review` 两个内置模板命令；未在本批次文件范围内确认 `automation.txt` 是否由其它模块引用或属于历史遗留。
- **`server.http-server`**：`ServerAuth.verifySession()`（`packages/server/src/auth.ts:52-64`）仅校验 `<seconds>.<mac>` 格式与 HMAC 签名而未拦截过期时间戳（注释称保留未来时间戳格式以兼容回滚到仍检查过期的旧版本）；是否在网关/上游另行施加过期吊销策略超出本批次源码范围。
- **`server.plugin-system`**：`PersistentPlugin`（`packages/core/src/plugin/persistent.ts:19-20`、`packages/core/src/plugin/persistent.ts:86-87`）在源码中标注了临时 `HACK`（通过 `synthetic` 消息与直接读取 `Session.Service` 维持 24 小时预算与时钟状态），后续版本可能替换为正式历史读取 API。
- **`integrations.artifacts-automations`**：`Artifact.Service` 在 `BlobStore.unsupportedLayer`（如 Cloudflare Durable Object）环境中是否由上层配置禁用 `artifacts` flag，不在本批次核心源码内体现。
