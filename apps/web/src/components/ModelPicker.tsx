import { ChevronDownIcon } from "lucide-react";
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
import { cn } from "../lib/utils";
import { ui } from "../theme";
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

// Picking a radio item keeps the menu open, so model and effort can both be
// set in one trip. Escape or a click outside still closes it.
function keepOpen(event: Event) {
  event.preventDefault();
}

/** One menu for the two settings that describe "who answers": model and effort. */
export default function ModelPicker({ disabled = false }: { disabled?: boolean }) {
  const { model, modelSet } = useAIChat();
  const { model: selectedModel, thinking } = model;
  const ProviderIcon = modelIcon(selectedModel);
  const triggerLabel = `Model: ${modelLabels[selectedModel]}, ${effortLabels[thinking]} reasoning`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button
          type="button"
          aria-label={triggerLabel}
          title={triggerLabel}
          // ghostButton is shrink-0; here the trigger gives way first so the
          // toolbar never overflows on a narrow window.
          className={cn(
            ui.ghostButton,
            "group/trigger shrink min-w-0 gap-1.5 px-2 disabled:pointer-events-none disabled:opacity-40",
          )}
        >
          <ProviderIcon aria-hidden className="size-4 shrink-0" />
          <span className="truncate">{modelLabels[selectedModel]}</span>
          <span className="hidden shrink-0 font-normal text-fg-muted sm:inline">
            {effortLabels[thinking]}
          </span>
          <ChevronDownIcon
            aria-hidden
            className="size-3.5 shrink-0 text-fg-muted transition-transform group-data-[state=open]/trigger:rotate-180"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="top"
        sideOffset={8}
        className={cn(ui.menuContent, "w-auto min-w-60")}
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
              <DropdownMenuLabel
                id={`model-group-${group.id}`}
                className={ui.menuLabel}
              >
                {group.label}
              </DropdownMenuLabel>
              {group.models.map((id) => {
                const Icon = modelIcon(id);
                return (
                  <DropdownMenuRadioItem
                    key={id}
                    value={id}
                    onSelect={keepOpen}
                    className={cn(ui.menuItem, "pr-8")}
                  >
                    <Icon aria-hidden className="size-4" />
                    {modelLabels[id]}
                  </DropdownMenuRadioItem>
                );
              })}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator className={ui.menuSeparator} />
        <DropdownMenuLabel className={ui.menuLabel}>Reasoning</DropdownMenuLabel>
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
              onSelect={keepOpen}
              className={cn(ui.menuItem, "pr-8")}
            >
              <span>{effortLabels[effort]}</span>
              <span className="ml-auto pl-4 text-[12px] text-fg-muted">
                {effortHints[effort]}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
