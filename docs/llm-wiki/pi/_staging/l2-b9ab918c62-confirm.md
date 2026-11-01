# L2 confirm `b9ab918c62`

Pi HEAD: `b9ab918c626ad3dd5edb58de037540f9467def88`（`git -C pi rev-parse --short=10 HEAD` = `b9ab918c62`）。只读对照，未改节点。核对范围仅限上一轮 FAIL、L3 声称已修的 12 条。每条都打开了引用行。

## 总判

`l2_fixes_hold`: **true**

FAIL 清单：无。全部成立。

## 逐条

### 1. `subsystems/ai/azure-openai-responses.md` — PASS

缺 endpoint 时 `resolveAzureConfig` 在第一个 `await` 之前同步抛。`createClient` 在 `azure-openai-responses.ts:162` 调用 `resolveAzureConfig`；`resolveAzureBaseUrl` 在 `azure-openai-config.ts:88` 同步 `throw`，中间没有 `await`。调用点是 `azure-openai-responses.ts:71`（`const client = createClient(...)`）。该语句之前没有 `await`；第一个 `await` 是 `:77` 的 `onPayload`。`catch` 在 `:115`，`:123` 写 `errorMessage`，`:124` `stream.push({ type: "error" ... })`，然后才是 `:129` `return stream`。

Completions 的 error/end 落在 `lazy.ts:56`（`outer.push` error）和 `:57`（`outer.end`）。`:54` 是 `.catch`。

`openai-responses-shared.ts`：`:244` 是 `type: "input_image"`；`:266` 是 `JSON.parse(block.thinkingSignature)`；`:283` 是 `type: "message"`。`:239` 的 `input_text` 是同句里的文本分支，不是图片行。

### 2. `reference/model-catalog.md` — PASS

shard 调用 `flattenChatModelCatalog` / `flattenImageModelCatalog` / `flattenClassifierModelCatalog`，不是 `flattenModelCatalog(provider, values)`。

- `qwen-token-plan-individual.models.ts:8` / `amazon-bedrock.models.ts:8`：`flattenChatModelCatalog(..., values)`
- 同两文件 `:11` / `:14`：image / classifier
- `model-catalog.ts:53`：`function flattenModelCatalog(groups, type)`
- `:62` / `:69` / `:76`：三个导出函数，内部再调私有函数

### 3. `reference/env-vars.md` — PASS

`AZURE_OPENAI_API_KEY` 的取值证据不是只引名字表。源列是 `env-api-keys.ts:142`（`getProviderEnvValue(envVar, env)`）和 `auth/helpers.ts:24`（`const value = await ctx.env(envVar)`）。`:90` 仍是 `azure: "AZURE_OPENAI_API_KEY"`，正文写明这一行不读值。变量字面量在 `azure.ts:48`。

### 4. provider-catalog / overview / provider-registry — PASS

三页里所有 `[E: packages/ai/src/providers/all.ts:N]` 都不是 `*` 开头的块注释行。注释本体在 `all.ts:51-52`（`* includes purely dynamic providers...` / `* catalog entry. */`），没有被打上 `[E]`。

`[E]` 落在代码行，包括 `:48` `export { radiusProvider };` 和 `:53` `export type BuiltinProvider = keyof typeof MODELS;`。过时注释本身标的是 `[I]`。

radius 仍在 `MODELS`：type 面 `models.generated.ts:79` `readonly "radius"`，value 面 `:122` `"radius": RADIUS_MODELS`。

### 5. `subsystems/ai/openai-responses.md` — PASS

`openai-responses.ts:363`：`options?.reasoningEffort ?? (options?.reasoningSummary ? "medium" : undefined)`。`reasoningSummary` 只有 truthy 才是 `"medium"`。`null` 是 falsy，局部变量是 `undefined`。`:383` 把 `reasoningEffort ?? "off"` 传给 `resolveSamplingParams`。Azure 同一三元在 `azure-openai-responses.ts:224`，`:243` 再用 `?? "off"`。类型里 `null` 仍合法（`openai-responses.ts:119`）。

### 6. `reference/core-types.md` — PASS

`ImageModel` 行的 `[E]` 是 `types.ts:1149`（`export interface ImageModel`）、`:1150`（`type: "image"`）、`:1152`（`output`），加上 `BaseModel` 的 `:1102` / `:1103`。`:913` 是 `sendSessionAffinityHeaders?: boolean`，只出现在 `AnthropicMessagesCompat` 那一行，不在 `ImageModel` 行。

### 7. `surface/providers/auth.md` — PASS

`setRuntimeApiKey` 在 `model-runtime.ts:613`。它调用 `synchronizeCredentialState`，`:602` 是 `this.models.refresh({ allowNetwork: false, providers: [providerId], signal })`。随后 `:606` `updateModelSnapshot()`，`:607` 调用 `:380` 的 `refreshProviderAvailability`。

### 8. `subsystems/durable/runtime.md` — PASS

`UNRELIABLE_FILE_SYSTEMS` 在 `node-watch.ts:55-68`。Lustre 到 sdcardfs 的行号指向那些字符串：`:62` Lustre、`:63` GPFS、`:64` Ceph、`:65` OpenAFS、`:66` kAFS、`:67` sdcardfs。`:56-61` 是 NFS、SMB、CIFS、SMB2、FUSE、9P。正文列出了这 12 个名字。

### 9. `subsystems/durable/harness.md` — PASS

`define.ts` 只有 `defineExtension`（`:6`）和 `defineTool`（`:13`），文件里没有 `defineTask`。`defineTask` 在 `tasks.ts:4`，`:7` `return { definition }`。关键文件两条分别引 `define.ts` 与 `tasks.ts`。

### 10. `surface/tools/bash.md` — PASS

非零退出是 return，不是 throw。`bash.ts:400` `if (exitCode !== 0)`，`:402` 追加 `` `Command exited with code ${exitCode}` ``，`:405` `isError: true`。`exitCode === null` 才 throw：`:386-387` `Command terminated without an exit code`。`:408` 是零退出的普通 return。

### 11. `surface/modes/interactive.md` — PASS

`{ kind: "updated", version }` 引的是真正写出 kind 的那一行：`config.ts:548` `{ kind: "updated", version: installed.version }`。`:547` 是 `installed.version !== VERSION` 条件。同句的 `:538` 是函数，`:540` 是 Bun / 无路径返回 `undefined`，`:545` 是 `ENOENT` → `{ kind: "removed" }`。

### 12. `reference/package-index.md` — PASS

`quickjs-wasi` 引 `packages/codemode/package.json:58` `"quickjs-wasi": "3.6.2"`，不是 `:57` 的 `"dependencies": {`。`cross-spawn` 引 `packages/mcp/package.json:54` `"cross-spawn": "7.0.6"`，不是 `:53` 的 `{`。coding-agent 侧 `:53` / `:54` 是 `@earendil-works/pi-codemode` 与 `pi-mcp` 的依赖行。
