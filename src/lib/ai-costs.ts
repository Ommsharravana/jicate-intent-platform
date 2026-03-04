// Centralized AI model pricing — single source of truth
// Update these when Anthropic changes pricing

export const AI_MODEL_COSTS = {
  'claude-sonnet-4-6': { inputPerMillion: 3, outputPerMillion: 15 },
  'claude-opus-4-6': { inputPerMillion: 15, outputPerMillion: 75 },
  'claude-haiku-4-5': { inputPerMillion: 0.80, outputPerMillion: 4 },
} as const;

export type AIModelId = keyof typeof AI_MODEL_COSTS;

export function calculateApiCost(model: AIModelId, inputTokens: number, outputTokens: number): number {
  const costs = AI_MODEL_COSTS[model];
  return (inputTokens * costs.inputPerMillion / 1_000_000) + (outputTokens * costs.outputPerMillion / 1_000_000);
}
