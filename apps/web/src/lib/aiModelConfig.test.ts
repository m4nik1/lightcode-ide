import { expect, test } from "vitest";
import { AI_MODEL_IDS, REASONING_EFFORTS, TITLE_MODEL_ID } from "./aiModelConfig";

test("model choices are unique, include both providers and support GPT titles", () => {
  expect(new Set(AI_MODEL_IDS).size).toBe(AI_MODEL_IDS.length);
  expect(AI_MODEL_IDS.some((id) => id.startsWith("claude-"))).toBe(true);
  expect(AI_MODEL_IDS).toContain(TITLE_MODEL_ID);
  expect(TITLE_MODEL_ID).toMatch(/^gpt-/);
  expect(REASONING_EFFORTS).toEqual(["low", "medium", "high"]);
});
