export const AI_MODEL_IDS = [
  "claude-opus-5-6",
  "claude-opus-5-5",
  "claude-haiku-5-5",
  "gpt-6.3-astra",
  "gpt-6.2-sol",
  "gpt-6.2-astra",
  "gpt-6.1-sol",
  "gpt-6-luna",
] as const;

export type AIModelId = (typeof AI_MODEL_IDS)[number];

export const REASONING_EFFORTS = ["low", "medium", "high"] as const;

export type AIReasoningEffort = (typeof REASONING_EFFORTS)[number];

export const TITLE_MODEL_ID: AIModelId = "gpt-6-luna";
