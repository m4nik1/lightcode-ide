import { useEffect, useRef, useState } from "react";
import { CircleAlert, LoaderCircle, MoreHorizontal, Trash2 } from "lucide-react";
import { TRPCClientError } from "@trpc/client";
import { ContextMenu } from "radix-ui";
import { cn } from "../../lib/utils";
import { ui } from "../../theme";
import type { ThreadListRow } from "../../utils/trpc";
import { useThreads } from "@/context/useThreads";
import { useAIChat } from "@/context/useAIChat";
import { AI_MODEL_IDS } from "@/lib/aiModelConfig";
import { modelIcon, modelLabel } from "@/lib/models";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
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

// Shown under the row when a delete is refused or doesn't reach the server.
const DELETE_FAILED =
  "Couldn't delete this chat. Check that the Novus server is running.";

function deleteFailedCause(error: unknown): string {
  // The server refuses while a reply is running, with copy meant for the user.
  if (error instanceof TRPCClientError && error.data?.code === "CONFLICT") {
    return error.message;
  }
  return DELETE_FAILED;
}

type ThreadCardProps = {
  thread: ThreadListRow;
  /** Called after this chat is opened (closes the narrow drawer). */
  onOpen?: () => void;
};

export function ThreadCard({ thread, onOpen }: ThreadCardProps) {
  const { currentThread, setThread, deleteThread } = useThreads();
  const { model, modelSet, turningThreadID } = useAIChat();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const itemRef = useRef<HTMLLIElement>(null);
  const rowRef = useRef<HTMLButtonElement>(null);
  const optionsRef = useRef<HTMLButtonElement>(null);
  // The menu item that opened the dialog unmounts, so focus goes back to the
  // control the menu belonged to: the row (context menu) or the options button.
  // Both stay mounted while the delete is in flight, so a refused delete
  // leaves focus where it was.
  const confirmReturnRef = useRef<HTMLButtonElement | null>(null);

  // The server only reports a reply running once its stream has begun; this
  // window knows the moment the message is sent.
  const running = thread.running || turningThreadID === thread.id;

  // "Stop the reply first" is stale once the reply ends.
  const wasRunning = useRef(running);
  useEffect(() => {
    if (wasRunning.current && !running) setDeleteError(null);
    wasRunning.current = running;
  }, [running]);

  function askToDelete(from: HTMLButtonElement | null) {
    confirmReturnRef.current = from;
    setDeleteError(null);
    setConfirmDelete(true);
  }
  const isSelected = currentThread?.id === thread.id;
  const ModelLogo = modelIcon(thread.model);

  // Where focus goes once this row is removed: the next chat, else the
  // previous one, else New chat.
  function nextFocusTarget() {
    const rows = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        "#chat-sidebar [data-thread-row]",
      ),
    );
    const index = rows.indexOf(rowRef.current as HTMLButtonElement);
    return (
      (index === -1 ? undefined : (rows[index + 1] ?? rows[index - 1])) ??
      document.querySelector<HTMLButtonElement>("#chat-sidebar [data-new-chat]")
    );
  }

  function handleConfirm() {
    void handleDelete(nextFocusTarget());
  }

  async function handleDelete(focusAfter: HTMLElement | null) {
    try {
      await deleteThread(thread.id);
    } catch (error) {
      // The row stays; the cause shows under it and focus stays on its opener.
      console.error("Failed to delete chat", error);
      setDeleteError(deleteFailedCause(error));
      return;
    }
    // This row is about to unmount; move focus on if it's still here (or
    // already lost), but not if the user has moved elsewhere meanwhile.
    const active = document.activeElement;
    const focusIsHere =
      !active || active === document.body || itemRef.current?.contains(active);
    if (focusIsHere && focusAfter?.isConnected) focusAfter.focus();
  }

  function open() {
    setDeleteError(null);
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
    <li ref={itemRef} className="group">
      <div className="relative">
        <ContextMenu.Root>
          <ContextMenu.Trigger asChild>
            <button
              ref={rowRef}
              type="button"
              data-thread-row
              aria-current={isSelected ? "page" : undefined}
              onClick={open}
              className={cn(
                "flex w-full select-none items-center rounded-lg px-3 py-2 text-left transition-colors focus-visible:-outline-offset-2",
                isSelected ? "bg-surface-active" : "hover:bg-surface-hover",
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span
                  className={cn(
                    "truncate pr-7 text-[13px] leading-5",
                    isSelected ? "font-medium text-fg" : "text-fg-secondary",
                  )}
                >
                  {thread.name}
                </span>
                <span className="flex min-w-0 items-center justify-between gap-2 text-[12px] leading-4 text-fg-muted">
                  <span className="truncate">{thread.project_name}</span>
                  <span className="sr-only">
                    {running
                      ? ", Responding"
                      : `, ${modelLabel(thread.model) ?? "No messages yet"}`}
                  </span>
                  {running ? (
                    <LoaderCircle
                      aria-hidden
                      className="size-3 shrink-0 animate-spin text-accent-text"
                    />
                  ) : (
                    <ModelLogo aria-hidden className="size-3 shrink-0" />
                  )}
                </span>
              </span>
            </button>
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Content className={cn(ui.menuContent, ui.menuMotion, "z-50 min-w-40")}>
              <ContextMenu.Item
                aria-disabled={running || undefined}
                onSelect={(event) => {
                  if (running) return event.preventDefault();
                  askToDelete(rowRef.current);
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
            the open chat, and always on touch screens. Aligned to the top-right
            title line (24px target at 6px inset; title pr-7 keeps it clear) so
            the bottom-right AI icon stays unobstructed. */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              ref={optionsRef}
              type="button"
              aria-label={`Options for ${thread.name}`}
              className={cn(
                ui.iconButton,
                "absolute top-1.5 right-1.5 size-6 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100",
                isSelected && "opacity-100",
              )}
            >
              <MoreHorizontal aria-hidden className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="right" className={cn(ui.menuContent, "w-44")}>
            <DropdownMenuItem
              aria-disabled={running || undefined}
              onSelect={(event) => {
                if (running) return event.preventDefault();
                askToDelete(optionsRef.current);
              }}
              className={cn(ui.menuItem, deleteItemClass)}
            >
              <DeleteItemLabel running={running} />
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {deleteError && (
        <p
          role="alert"
          className="m-0 flex items-start gap-1.5 px-3 pt-0.5 pb-1.5 text-[12px] leading-4 text-fg-secondary"
        >
          <CircleAlert aria-hidden className="mt-px size-3 shrink-0 text-danger" />
          <span>{deleteError}</span>
        </p>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        returnFocusRef={confirmReturnRef}
        title="Delete this chat?"
        description={
          <>
            “{thread.name}” and its messages will be removed. This can’t be
            undone.
          </>
        }
        confirmLabel="Delete chat"
        tone="danger"
        onConfirm={handleConfirm}
      />
    </li>
  );
}
