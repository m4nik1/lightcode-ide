import { useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog } from "radix-ui";
import { ArrowUp, Folder, House, Loader2, X } from "lucide-react";
import { trpcClient } from "../utils/trpc";
import { ui } from "../theme";
import { cn } from "../lib/utils";

type FolderPickerDialogProps = {
  onSelect: (path: string) => void;
  onCancel: () => void;
};

// Browser stand-in for Electron's native folder dialog. It browses folders on
// the machine running the Novus server, since that's where projects live.
export function FolderPickerDialog({ onSelect, onCancel }: FolderPickerDialogProps) {
  // null means the server's home directory.
  const [currentPath, setCurrentPath] = useState<string | null>(null);
  // Last folder that listed successfully, so a failed open can step back.
  const [previousPath, setPreviousPath] = useState<string | null>(null);
  const listing = useQuery({
    queryKey: ["listDirectories", currentPath],
    queryFn: () => trpcClient.listDirectories.query({ path: currentPath }),
    placeholderData: (previous) => previous,
  });

  const data = listing.data;
  // While a new path loads, `data` is the previous folder's placeholder; acting
  // on it would open or navigate from the wrong folder.
  const isCurrent = Boolean(data) && !listing.isPlaceholderData && !listing.isError;

  // Always open while mounted and has no Trigger, so remember what had focus
  // (before Radix moves it inside) and hand it back on close.
  const openerRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const active = document.activeElement;
    openerRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
  }, []);

  function restoreFocus(event: Event) {
    // Opened from a menu item, the opener is gone by now; fall back to the
    // menu's trigger, then New chat, then the composer, never <body>.
    const opener = openerRef.current;
    const target = opener?.isConnected
      ? opener
      : (document.querySelector<HTMLElement>("[data-new-chat-menu]") ??
        document.querySelector<HTMLElement>("[data-new-chat]") ??
        document.getElementById("composer-input"));
    if (!target) return;
    event.preventDefault();
    target.focus();
  }

  function navigate(path: string | null) {
    if (isCurrent && data) setPreviousPath(data.path);
    setCurrentPath(path);
  }

  // Radix traps focus inside and closes on Escape or an outside click.
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={restoreFocus}
          className="fixed top-1/2 left-1/2 z-50 flex h-[min(480px,calc(100%-48px))] w-[calc(100%-32px)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line-strong bg-raised text-fg shadow-popover"
        >
          <div className="flex items-center justify-between pt-3 pr-2 pb-1 pl-4">
            <Dialog.Title className="m-0 text-[15px] font-semibold">
              Choose a project folder
            </Dialog.Title>
            <Dialog.Close aria-label="Close" className={ui.iconButton}>
              <X aria-hidden className="size-4" />
            </Dialog.Close>
          </div>
          <div className="flex items-center gap-1 border-b border-line px-3 pb-2">
            <button
              type="button"
              aria-label="Parent folder"
              title="Parent folder"
              className={ui.iconButton}
              disabled={!isCurrent || !data?.parent}
              onClick={() => isCurrent && data?.parent && navigate(data.parent)}
            >
              <ArrowUp aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              aria-label="Home folder"
              title="Home folder"
              className={ui.iconButton}
              onClick={() => navigate(null)}
            >
              <House aria-hidden className="size-4" />
            </button>
            <p
              className="m-0 min-w-0 flex-1 truncate pl-1 text-[13px] text-fg-muted"
              title={listing.isError ? (currentPath ?? undefined) : data?.path}
              dir="rtl"
            >
              {/* rtl keeps the deepest folder visible when the path truncates */}
              <bdi>
                {listing.isError
                  ? (currentPath ?? "Home folder")
                  : (data?.path ?? "Loading…")}
              </bdi>
            </p>
            {listing.isFetching && (
              <Loader2 aria-hidden className="size-4 animate-spin text-fg-muted" />
            )}
            {/* Always mounted, so screen readers hear the text change. */}
            <span role="status" className="sr-only">
              {listing.isFetching ? "Loading folder" : ""}
            </span>
          </div>

          <div className="chat-messages-scrollbar min-h-0 flex-1 overflow-y-auto p-1.5">
            {listing.isError ? (
              <div role="alert" className="px-3 py-2 text-[13px]">
                <p className="m-0 text-danger">
                  This folder couldn’t be opened. Check that the Novus server is
                  running, then try again.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    className={ui.secondaryButton}
                    onClick={() => void listing.refetch()}
                  >
                    Try again
                  </button>
                  {previousPath !== null && previousPath !== currentPath && (
                    <button
                      type="button"
                      className={ui.ghostButton}
                      onClick={() => setCurrentPath(previousPath)}
                    >
                      Go back
                    </button>
                  )}
                </div>
              </div>
            ) : data && data.directories.length === 0 ? (
              <p className="m-0 px-3 py-2 text-[13px] text-fg-muted">
                This folder has no subfolders. Open it, or go up a level.
              </p>
            ) : (
              <ul className={cn("m-0 list-none p-0", !isCurrent && "opacity-50")}>
                {data?.directories.map((directory) => (
                  <li key={directory.path}>
                    <button
                      type="button"
                      className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors hover:bg-surface-hover focus-visible:-outline-offset-2 disabled:cursor-not-allowed"
                      disabled={!isCurrent}
                      onClick={() => isCurrent && navigate(directory.path)}
                    >
                      <Folder aria-hidden className="size-4 shrink-0 text-fg-muted" />
                      <span className="truncate">{directory.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
            <Dialog.Close className={ui.secondaryButton}>Cancel</Dialog.Close>
            <button
              type="button"
              disabled={!isCurrent}
              onClick={() => isCurrent && data && onSelect(data.path)}
              className={ui.primaryButton}
            >
              Open this folder
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
