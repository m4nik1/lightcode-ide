import { useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUp, Folder, House, Loader2, X } from "lucide-react";
import { trpcClient } from "../utils/trpc";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "./ui/dialog";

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
  // (before Base UI moves it inside) and hand it back on close.
  const openerRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const active = document.activeElement;
    openerRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
  }, []);

  function restoreFocus() {
    // Opened from a menu item, the opener is gone by now; fall back to the
    // menu's trigger, then New chat, then the composer, never <body>.
    const opener = openerRef.current;
    const target = opener?.isConnected
      ? opener
      : (document.querySelector<HTMLElement>("[data-new-chat-menu]") ??
        document.querySelector<HTMLElement>("[data-new-chat]") ??
        document.getElementById("composer-input"));
    return target ?? true;
  }

  function navigate(path: string | null) {
    if (isCurrent && data) setPreviousPath(data.path);
    setCurrentPath(path);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent
        showCloseButton={false}
        finalFocus={restoreFocus}
        className="flex h-[min(480px,calc(100%-48px))] max-w-lg flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
      >
        <div className="flex items-center justify-between pt-3 pr-2 pb-1 pl-4">
          <DialogTitle className="m-0 text-[15px] font-semibold">
            Choose a project folder
          </DialogTitle>
          <DialogClose
            aria-label="Close"
            render={
              <Button
                variant="ghost"
                size="icon-lg"
                className="text-fg-muted hover:text-fg"
              />
            }
          >
            <X aria-hidden className="size-4" />
          </DialogClose>
        </div>
        <div className="flex items-center gap-1 border-b border-line px-3 pb-2">
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Parent folder"
            title="Parent folder"
            className="text-fg-muted hover:text-fg"
            disabled={!isCurrent || !data?.parent}
            onClick={() => isCurrent && data?.parent && navigate(data.parent)}
          >
            <ArrowUp aria-hidden className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Home folder"
            title="Home folder"
            className="text-fg-muted hover:text-fg"
            onClick={() => navigate(null)}
          >
            <House aria-hidden className="size-4" />
          </Button>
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
                <Button
                  variant="outline"
                  onClick={() => void listing.refetch()}
                >
                  Try again
                </Button>
                {previousPath !== null && previousPath !== currentPath && (
                  <Button
                    variant="ghost"
                    onClick={() => setCurrentPath(previousPath)}
                  >
                    Go back
                  </Button>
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
                    className="flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px] transition-colors hover:bg-surface-hover focus-visible:-outline-offset-2 disabled:cursor-not-allowed"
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
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button
            disabled={!isCurrent}
            onClick={() => isCurrent && data && onSelect(data.path)}
          >
            Open this folder
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
