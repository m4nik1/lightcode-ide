import {
  Dropdown,
  DropdownGroup,
  DropdownRadioGroup,
  DropdownRadioItem,
  DropdownSeparator,
  DropdownTriggerButton,
} from "./ui/Dropdown";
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
    <Dropdown
      disabled={disabled}
      align="start"
      side="top"
      sideOffset={8}
      contentClassName="min-w-60"
      trigger={
        <DropdownTriggerButton
          aria-label={triggerLabel}
          title={triggerLabel}
          // Button is shrink-0; here the trigger gives way first so the
          // toolbar never overflows on a narrow window.
          className="shrink min-w-0"
          chevronClassName="opacity-100 text-fg-muted"
        >
          <ProviderIcon aria-hidden className="size-4 shrink-0" />
          {/* The space keeps the words apart where the name is matched to the text */}
          <span className="truncate">{modelLabels[selectedModel]}</span>{" "}
          <span className="hidden shrink-0 font-normal text-fg-muted sm:inline">
            {effortLabels[thinking]}
          </span>
        </DropdownTriggerButton>
      }
    >
      <DropdownRadioGroup
        aria-label="Model"
        value={selectedModel}
        onValueChange={(value) => modelSet(value as AIModelId, thinking)}
      >
        {providerGroups.map((group) => (
          <DropdownGroup key={group.id} label={group.label}>
            {group.models.map((id) => {
              const Icon = modelIcon(id);
              return (
                <DropdownRadioItem key={id} value={id} keepOpen>
                  <Icon aria-hidden className="size-4" />
                  {modelLabels[id]}
                </DropdownRadioItem>
              );
            })}
          </DropdownGroup>
        ))}
      </DropdownRadioGroup>
      <DropdownSeparator />
      <DropdownRadioGroup
        label="Reasoning"
        value={thinking}
        onValueChange={(value) =>
          modelSet(selectedModel, value as AIReasoningEffort)
        }
      >
        {REASONING_EFFORTS.map((effort) => (
          <DropdownRadioItem key={effort} value={effort} keepOpen>
            <span>{effortLabels[effort]}</span>
            <span className="ml-auto pl-4 text-xs text-fg-muted">
              {effortHints[effort]}
            </span>
          </DropdownRadioItem>
        ))}
      </DropdownRadioGroup>
    </Dropdown>
  );
}
