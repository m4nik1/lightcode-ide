import { ChevronDownIcon } from "lucide-react";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { useAIChat } from "../context/useAIChat";
import {
  AI_MODEL_IDS,
  REASONING_EFFORTS,
  type AIModelId,
  type AIReasoningEffort,
} from "../lib/aiModelConfig";
import { effortLabels, modelIcon, modelLabels } from "../lib/models";

const effortHints: Record<AIReasoningEffort, string> = {
  low: "Fastest",
  medium: "Balanced",
  high: "Most thorough",
};

// Models grouped by who makes them, so a switch across providers is a
// visible choice. One radio group still holds them all: one model is picked.
const providerGroups = [
  {
    id: "claude",
    label: "Claude",
    models: AI_MODEL_IDS.filter((id) => id.startsWith("claude-")),
  },
  {
    id: "openai",
    label: "OpenAI",
    models: AI_MODEL_IDS.filter((id) => id.startsWith("gpt-")),
  },
];

/** One menu for the two settings that describe "who answers": model and effort. */
export default function ModelPicker({ disabled = false }: { disabled?: boolean }) {
  const { model, modelSet } = useAIChat();
  const { model: selectedModel, thinking } = model;
  const ProviderIcon = modelIcon(selectedModel);
  const triggerLabel = `Model: ${modelLabels[selectedModel]}, ${effortLabels[thinking]} reasoning`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        render={
          <Button
            variant="ghost"
            size="lg"
            aria-label={triggerLabel}
            title={triggerLabel}
            className="group/trigger shrink min-w-0 gap-1.5 px-2 text-fg-secondary hover:text-fg"
          />
        }
      >
        <ProviderIcon aria-hidden className="size-4 shrink-0" />
        {/* The space keeps the words apart where the name is matched to the text */}
        <span className="truncate">{modelLabels[selectedModel]}</span>{" "}
        <span className="hidden shrink-0 font-normal text-fg-muted sm:inline">
          {effortLabels[thinking]}
        </span>
        <ChevronDownIcon
          aria-hidden
          className="size-3.5 shrink-0 text-fg-muted transition-transform group-data-popup-open/trigger:rotate-180"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="top"
        sideOffset={8}
        className="w-auto min-w-60"
      >
        <DropdownMenuRadioGroup
          aria-label="Model"
          value={selectedModel}
          onValueChange={(value) => modelSet(value as AIModelId, thinking)}
        >
          {providerGroups.map((group) => (
            <DropdownMenuGroup
              key={group.id}
              aria-labelledby={`model-group-${group.id}`}
            >
              <DropdownMenuLabel id={`model-group-${group.id}`}>
                {group.label}
              </DropdownMenuLabel>
              {group.models.map((id) => {
                const Icon = modelIcon(id);
                return (
                  <DropdownMenuRadioItem
                    key={id}
                    value={id}
                    closeOnClick={false}
                  >
                    <Icon aria-hidden className="size-4" />
                    {modelLabels[id]}
                  </DropdownMenuRadioItem>
                );
              })}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup aria-labelledby="reasoning-group-label">
          <DropdownMenuLabel id="reasoning-group-label">Reasoning</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            aria-label="Reasoning"
            value={thinking}
            onValueChange={(value) =>
              modelSet(selectedModel, value as AIReasoningEffort)
            }
          >
            {REASONING_EFFORTS.map((effort) => (
              <DropdownMenuRadioItem
                key={effort}
                value={effort}
                closeOnClick={false}
              >
                <span>{effortLabels[effort]}</span>
                <span className="ml-auto pl-4 text-xs text-fg-muted">
                  {effortHints[effort]}
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
