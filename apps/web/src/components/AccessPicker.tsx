import { useRef, useState } from "react";
import { ChevronDownIcon, LockIcon, LockOpenIcon, PencilLine } from "lucide-react";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { cn } from "../lib/utils";
import { useAIChat } from "../context/useAIChat";

type AccessMode = "read-only" | "workspace-write" | "danger-full-access";

const accessOptions: {
  value: AccessMode;
  label: string;
  description: string;
  Icon: typeof LockIcon;
}[] = [
  {
    value: "read-only",
    label: "Read only",
    description: "Answers questions, never edits",
    Icon: LockIcon,
  },
  {
    value: "workspace-write",
    label: "Edit project",
    description: "Edits files inside this project",
    Icon: PencilLine,
  },
  {
    value: "danger-full-access",
    label: "Full access",
    description: "Edits any file and runs commands",
    Icon: LockOpenIcon,
  },
];

/** What the agent may touch. Full access always asks before it's turned on. */
export default function AccessPicker({ disabled = false }: { disabled?: boolean }) {
  const { access, accessSet } = useAIChat();
  const [confirmOpen, setConfirmOpen] = useState(false);
  // The menu item that opens the confirmation unmounts with the menu, so the
  // dialog hands focus back to the trigger instead.
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected =
    accessOptions.find((option) => option.value === access) ?? accessOptions[1];
  const isFullAccess = access === "danger-full-access";

  function choose(value: AccessMode) {
    if (value === "danger-full-access" && !isFullAccess) {
      setConfirmOpen(true);
      return;
    }
    accessSet(value);
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={disabled}
          render={
            <Button
              ref={triggerRef}
              variant="ghost"
              size="lg"
              aria-label={`Access: ${selected.label}`}
              // Below sm the trigger is icon-only; the tooltip names the mode.
              title={`Access: ${selected.label}`}
              className={cn(
                "group/trigger gap-1.5 px-2 text-fg-secondary hover:text-fg",
                isFullAccess &&
                  "text-warning hover:text-warning-hover data-popup-open:text-warning",
              )}
            />
          }
        >
          <selected.Icon aria-hidden className="size-4" strokeWidth={1.75} />
          <span className="hidden sm:inline">{selected.label}</span>
          <ChevronDownIcon
            aria-hidden
            className="size-3.5 opacity-70 transition-transform group-data-popup-open/trigger:rotate-180"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side="top"
          sideOffset={8}
          className="w-auto min-w-64"
        >
          <DropdownMenuGroup aria-labelledby="access-group-label">
            <DropdownMenuLabel id="access-group-label">
              What Novus can change
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              aria-label="What Novus can change"
              value={access}
              onValueChange={(value) => choose(value as AccessMode)}
            >
              {accessOptions.map(({ value, label, description, Icon }) => (
                <DropdownMenuRadioItem
                  key={value}
                  value={value}
                  closeOnClick
                  className="items-start"
                >
                  <Icon
                    aria-hidden
                    strokeWidth={1.75}
                    className={cn(
                      "mt-0.5 size-4",
                      value === "danger-full-access" && "text-warning",
                    )}
                  />
                  <span className="flex flex-col gap-0.5">
                    <span>{label}</span>
                    <span className="text-xs text-fg-muted">{description}</span>
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Turn on full access?"
        description="Novus will be able to edit files anywhere on this computer and run commands without asking. Use this only for tasks you trust."
        confirmLabel="Turn on full access"
        onConfirm={() => accessSet("danger-full-access")}
        returnFocusRef={triggerRef}
      />
    </>
  );
}
