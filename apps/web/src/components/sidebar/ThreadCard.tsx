import { useEffect, useRef, useState } from "react";
import { CircleAlert, LoaderCircle, Trash2 } from "lucide-react";
import { TRPCClientError } from "@trpc/client";
import { ContextMenu } from "radix-ui";
import { cn } from "../../lib/utils";
import { ui } from "../../theme";
import type { ThreadListRow } from "../../utils/trpc";
import { useThreads } from "@/context/useThreads";
import { useAIChat } from "@/context/useAIChat";
import { AI_MODEL_IDS } from "@/lib/aiModelConfig";
import { modelIcon, modelLabel } from "@/lib/models";
import { ConfirmDialog } from "../ui/ConfirmDialog";

// Deleting a chat mid-reply would drop its stop handle, so the item is
// unavailable until the reply ends (the server refuses it too). It stays focusable (aria-disabled, not
// disabled) so keyboard and screen-reader users still reach the hint. Disabled text uses fg-disabled at full
// opacity (>=4.5:1) instead of the primitives' opacity-50, so the hint stays
// readable. Highlighted, the text darkens to danger-hover, which keeps 4.5:1
// on bg-surface-active in both themes (plain danger is 4.28:1 in light).
const deleteItemClass =
  "items-start text-danger focus:text-danger-hover aria-disabled:cursor-not-allowed aria-disabled:text-fg-disabled aria-disabled:focus:text-fg-disabled";

function DeleteItemLabel({ running }: { running: boolean }) {
  return (
    <>
      <Trash2 aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span className="flex flex-col">
        Delete chat
        {running && (
          <span className="text-[12px] leading-4 text-fg-disabled">
            Stop the reply before deleting
          </span>
        )}
      </span>
    </>
  );
}

const SETTLE_FAILED =
  "Couldn't move this chat. Check that the Novus server is running.";

function deleteFailedCause(error: unknown): string {
  // The server refuses while a reply is running, with copy meant for the user.
  if (error instanceof TRPCClientError && error.data?.code === "CONFLICT") {
    return error.message;
  }
  return "Couldn't delete this chat. Check that the Novus server is running.";
}

type ThreadCardProps = {
  thread: ThreadListRow;
  /** Called after this chat is opened (closes the narrow drawer). */
  onOpen?: () => void;
};

export function ThreadCard({ thread, onOpen }: ThreadCardProps) {
  const { currentThread, setThread, deleteThread, setThreadSettled } =
    useThreads();
  const { model, modelSet, turningThreadID } = useAIChat();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const rowRef = useRef<HTMLButtonElement>(null);

  // The server only reports a reply running once its stream has begun; this
  // window knows the moment the message is sent.
  const running = thread.running || turningThreadID === thread.id;

  // "Stop the reply first" is stale once the reply ends.
  const wasRunning = useRef(running);
  useEffect(() => {
    if (wasRunning.current && !running) setActionError(null);
    wasRunning.current = running;
  }, [running]);

  function askToDelete() {
    setActionError(null);
    setConfirmDelete(true);
  }
  const isSelected = currentThread?.id === thread.id;
  const settleLabel = thread.settled ? "Unsettle" : "Settle";
  const ModelLogo = modelIcon(thread.model);

  async function handleDelete() {
    try {
      await deleteThread(thread.id);
    } catch (error) {
      // The row stays; the cause shows under it.
      console.error("Failed to delete chat", error);
      setActionError(deleteFailedCause(error));
    }
  }

  async function handleSettle() {
    setActionError(null);
    try {
      await setThreadSettled(thread.id, !thread.settled);
    } catch (error) {
      console.error("Failed to settle chat", error);
      setActionError(SETTLE_FAILED);
    }
  }

  function open() {
    setActionError(null);
    setThread({
      id: thread.id,
      title: thread.name,
      projectId: thread.project_id,
      projectPath: thread.project_path,
    });

    // Restore the model this thread last used, if it's still a known model
    const lastModel = AI_MODEL_IDS.find((id) => id === thread.model);
    if (lastModel) modelSet(lastModel, model.thinking);
    onOpen?.();
  }

  return (
    <li className="group">
      <div className="relative">
        <ContextMenu.Root>
          <ContextMenu.Trigger asChild>
            <button
              ref={rowRef}
              type="button"
              aria-current={isSelected ? "page" : undefined}
              onClick={open}
              className={cn(
                "flex w-full select-none items-center rounded-lg py-2 pl-3 text-left transition-colors focus-visible:-outline-offset-2",
                thread.settled ? "pr-20" : "pr-16",
                isSelected ? "bg-surface-active" : "hover:bg-surface-hover",
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span
                  className={cn(
                    "truncate text-[13px] leading-5",
                    isSelected ? "font-medium text-fg" : "text-fg-secondary",
                  )}
                >
                  {thread.name}
                </span>
                <span className="flex min-w-0 items-center gap-1.5 text-[12px] leading-4 text-fg-muted">
                  <span className="sr-only">
                    {running
                      ? "Responding, "
                      : `${modelLabel(thread.model) ?? "No messages yet"}, `}
                  </span>
                  {running ? (
                    <LoaderCircle
                      aria-hidden
                      className="size-3 shrink-0 animate-spin text-accent-text"
                    />
                  ) : (
                    <ModelLogo aria-hidden className="size-3 shrink-0" />
                  )}
                  <span className="truncate">{thread.project_name}</span>
                </span>
              </span>
            </button>
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Content
              className={cn(ui.menuContent, ui.menuMotion, "z-50 min-w-40")}
            >
              <ContextMenu.Item
                aria-disabled={running || undefined}
                onSelect={(event) => {
                  if (running) return event.preventDefault();
                  askToDelete();
                }}
                className={cn(
                  ui.menuItem,
                  "flex cursor-default select-none items-center gap-2 outline-hidden",
                  deleteItemClass,
                )}
              >
                <DeleteItemLabel running={running} />
              </ContextMenu.Item>
            </ContextMenu.Content>
          </ContextMenu.Portal>
        </ContextMenu.Root>

        {/* A sibling of the row (buttons can't nest). Shown on hover, focus,
            the open chat, and always on touch screens. The row's right padding
            keeps titles clear of it. */}
        <button
          type="button"
          aria-label={`${settleLabel} ${thread.name}`}
          onClick={() => void handleSettle()}
          className={cn(
            ui.secondaryButton,
            "absolute top-1/2 right-2 h-6 -translate-y-1/2 rounded-md px-2 text-[12px] text-fg-secondary opacity-0 hover:text-fg group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100",
            isSelected && "opacity-100",
          )}
        >
          {settleLabel}
        </button>
      </div>

      {actionError && (
        <p
          role="alert"
          className="m-0 flex items-start gap-1.5 px-3 pt-0.5 pb-1.5 text-[12px] leading-4 text-fg-secondary"
        >
          <CircleAlert
            aria-hidden
            className="mt-px size-3 shrink-0 text-danger"
          />
          <span>{actionError}</span>
        </p>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        returnFocusRef={rowRef}
        title="Delete this chat?"
        description={
          <>
            “{thread.name}” and its messages will be removed. This can’t be
            undone.
          </>
        }
        confirmLabel="Delete chat"
        tone="danger"
        onConfirm={() => void handleDelete()}
      />
    </li>
  );
}
