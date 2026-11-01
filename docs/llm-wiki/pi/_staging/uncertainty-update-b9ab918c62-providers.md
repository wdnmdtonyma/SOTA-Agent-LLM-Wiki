# uncertainty-update-b9ab918c62-providers

- `packages/ai/src/providers/data/azure.json` 不在当前树里。catalog 里 Azure 模型如何分成 `azure-openai-responses` 与 `openai-completions`，依据是 `scripts/generate-models.ts` 的复制逻辑，不是读已生成的 json。
- `azureStreams()` / `lazyStream` / `resolveAzureBaseUrl` 只包住 `openai-completions`。`azure-openai-responses` 直接走 `azureOpenAIResponsesApi()`，endpoint 解析在 `api/azure-openai-responses.ts` 的异步函数里，这四页没有把那条也写成 `lazyStream`。
- coding-agent CHANGELOG 1.0.3 写旧 Azure 会话恢复后 prompt cache 不复用。`model-resolver.ts` 只证明 `restoreModelFromSession` 不把 `azure-openai-responses` 改写成 `azure`，provider map 没有该 id 时走通用模型回落。cache 是否复用没有对应源码行，所以没写进节点。
