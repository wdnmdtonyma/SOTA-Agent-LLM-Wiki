---
id: sdk.ts-structured-output
title: TypeScript structured output
kind: sdk
tier: T1
source: [sdk/typescript/src/turnOptions.ts, sdk/typescript/src/appServerOptions.ts, sdk/typescript/src/thread.ts, sdk/typescript/src/appServer.ts, sdk/typescript/README.md, sdk/typescript/samples/structured_output_zod.ts]
symbols: [TurnOptions, appServerOptions]
related: [sdk.ts-overview, sdk.ts-events-items, sdk.sdk-architecture]
evidence: explicit
status: verified
updated: c38deaad74
---

> TypeScript structured output 是 per-turn `outputSchema`：SDK 只接受 plain JSON object，直接放进 app-server `turn/start` 的 `outputSchema` 参数；不再写临时文件，`outputSchemaFile.ts` 已删除。[E: sdk/typescript/src/turnOptions.ts:12][E: sdk/typescript/src/appServerOptions.ts:33][E: sdk/typescript/src/appServerOptions.ts:100]

## 能回答的问题

- `outputSchema` 在哪个 option 上暴露？
- SDK 如何校验并传递 schema？
- 结果从哪里读取？
- Zod schema 是否内建？

## Public API

`TurnOptions.outputSchema?: unknown`；README 示例以 `thread.run(..., { outputSchema: schema })` 按 turn 传入。[E: sdk/typescript/src/turnOptions.ts:12][E: sdk/typescript/README.md:118][E: sdk/typescript/README.md:128]

Zod 由调用方用外部 `zod-to-json-schema`（`target: "openAi"`）转换。[E: sdk/typescript/README.md:132][E: sdk/typescript/README.md:141][E: sdk/typescript/samples/structured_output_zod.ts:5][E: sdk/typescript/samples/structured_output_zod.ts:6][E: sdk/typescript/samples/structured_output_zod.ts:17]

## 控制流

`appServerOptions()` 在 spawn 之前校验：非 undefined 且为 null、数组或非 object 时抛 `outputSchema must be a plain JSON object`。[E: sdk/typescript/src/appServerOptions.ts:29][E: sdk/typescript/src/appServerOptions.ts:30][E: sdk/typescript/src/appServerOptions.ts:31][E: sdk/typescript/src/appServerOptions.ts:33][E: sdk/typescript/src/appServer.ts:87][E: sdk/typescript/src/appServer.ts:94] 校验通过后由 `turnParams()` 写入 `turn/start` 参数。[E: sdk/typescript/src/appServerOptions.ts:100][E: sdk/typescript/src/appServer.ts:257]

设了 `outputSchema` 时，SDK 不跟随 goal continuation turn。[E: sdk/typescript/src/appServer.ts:262]

`Thread.run()` 不解析 JSON，`finalResponse` 仍是最后一个 `agent_message` 的 `text` 字符串，调用方自行解析。[E: sdk/typescript/src/thread.ts:101][E: sdk/typescript/src/thread.ts:116]

## 设计动机

走 app-server 协议后 schema 是请求字段，省去了临时文件的创建和清理。[I]

## Sources

- `sdk/typescript/src/turnOptions.ts`
- `sdk/typescript/src/appServerOptions.ts`
- `sdk/typescript/src/thread.ts`
- `sdk/typescript/src/appServer.ts`
- `sdk/typescript/README.md`
- `sdk/typescript/samples/structured_output_zod.ts`

## 相关

- `sdk.ts-overview` -> [TypeScript SDK 总览](ts-overview.md)
- `sdk.ts-events-items` -> [TypeScript events/items](ts-events-items.md)
