const maxResponseTokens = 1600;

const models = {
  claude: {
    label: "Claude Sonnet Latest",
    openrouterModel: "~anthropic/claude-sonnet-latest",
    temperature: 0.7,
    maxTokens: maxResponseTokens,
  },
  gpt: {
    label: "GPT Latest",
    openrouterModel: "~openai/gpt-latest",
    temperature: 0.7,
    maxTokens: maxResponseTokens,
  },
  gemini: {
    label: "Gemini Pro Latest",
    openrouterModel: "~google/gemini-pro-latest",
    temperature: 0.7,
    maxTokens: maxResponseTokens,
  },
  kimi: {
    label: "Kimi Latest",
    openrouterModel: "~moonshotai/kimi-latest",
    temperature: 0.7,
    maxTokens: maxResponseTokens,
  },
  glm: {
    label: "GLM Latest",
    openrouterModel: "z-ai/glm-5.1",
    temperature: 0.7,
    maxTokens: maxResponseTokens,
  },
} as const;

export type ModelKey = keyof typeof models;

type RoundOverrides = Partial<Record<number, readonly [ModelKey, ModelKey]>>;

export const appConfig = {
  roundsPerTest: 10,
  models,
  defaultPair: ["claude", "gpt"] as const,
  roundOverrides: {
    3: ["gemini", "gpt"],
    7: ["kimi", "glm"],
    9: ["gemini", "claude"],
  } as RoundOverrides,
  vote: {
    tieSnapThreshold: 8,
  },
} as const;

export function getRoundPair(roundNumber: number): readonly [ModelKey, ModelKey] {
  return appConfig.roundOverrides[roundNumber] ?? appConfig.defaultPair;
}

export function getModelConfig(modelKey: ModelKey) {
  return appConfig.models[modelKey];
}
