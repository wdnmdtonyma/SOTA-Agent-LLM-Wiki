# uncertainty-update-b9ab918c62-azure

Node: `subsys.ai.azure-openai-responses`

- [U] 本 checkout 没有 `packages/ai/src/providers/data/azure.json`。`pi/.gitignore` 忽略 `packages/ai/src/providers/data/`。`AZURE_MODELS` 在运行时从这份未入库 JSON 摊平，本节点没有重读生成后的逐模型行。`azure/deepseek-v4-pro` 的 `api`、`provider`、`baseUrl`、cost、compat，以及 `applyThinkingLevelMetadata` 在 `thinkingLevelMap === undefined` 时套用 `AZURE_DEEPSEEK_V4_THINKING_LEVEL_MAP` 的规则，以 `packages/ai/scripts/generate-models.ts` 为准。若生成过程中 `applyModelsDevReasoningOptionMetadata` 先写入 thinking map，Azure 专用 map 不会再套；本文件的 `recordModelsDevReasoningOptions` 调用没有把 provider 写成 `"azure"` 或 `"deepseek"`。
