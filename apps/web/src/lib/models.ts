import type { ComponentType, SVGProps } from "react";
import { MessageSquare } from "lucide-react";
import ClaudeIcon from "../components/icons/ClaudeIcon";
import OpenAIIcon from "../components/icons/OpenAIIcon";
import type { AIModelId, AIReasoningEffort } from "./aiModelConfig";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

export const modelLabels: Record<AIModelId, string> = {
  "claude-opus-5-6": "Opus 5.6",
  "claude-opus-5-5": "Opus 5.5",
  "claude-haiku-5-5": "Haiku 5.5",
  "gpt-6.3-astra": "GPT-6.3 Astra",
  "gpt-6.2-sol": "GPT-6.2 Sol",
  "gpt-6.2-astra": "GPT-6.2 Astra",
  "gpt-6.1-sol": "GPT-6.1 Sol",
  "gpt-6-luna": "GPT-6 Luna",
};

export const effortLabels: Record<AIReasoningEffort, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

/** Human name for any stored model id, falling back to the raw id. */
export function modelLabel(model: string | null | undefined) {
  if (!model) return null;
  return modelLabels[model as AIModelId] ?? model;
}

/** The provider's logo for a model id; a generic chat icon if unknown. */
export function modelIcon(model: string | null | undefined): Icon {
  if (model?.startsWith("claude-")) return ClaudeIcon;
  if (model?.startsWith("gpt-")) return OpenAIIcon;
  return MessageSquare;
}
