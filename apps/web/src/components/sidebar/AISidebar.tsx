import type { KeyboardEvent, ReactNode } from "react";
import { Settings } from "lucide-react";
import { NEW_CHAT_SHORTCUT, SidebarHeader } from "./SidebarHeader";
import { cn } from "../../lib/utils";
import { shortcut } from "../../lib/platform";
import { Button } from "../ui/button";
import { Kbd } from "../ui/kbd";
import { Skeleton } from "../ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { ThreadCard } from "./ThreadCard";
import { trpcClient } from "../../utils/trpc";
import { useProjects } from "../../context/useProjects";
import { useNewChat } from "../../context/useNewChat";
import { FolderPickerDialog } from "../FolderPickerDialog";

const TABBABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

/**
 * Keeps Tab and Shift+Tab cycling inside the overlay drawer, which is modal:
 * from the last control Tab wraps to the first, and back. Keys from a Radix
 * menu or dialog opened here bubble up through React's portal but live
 * outside the drawer's DOM, so they are left alone (menus trap Tab
 * themselves).
 */
function trapTab(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Tab" || event.defaultPrevented) return;
  const container = event.currentTarget;
  if (!(event.target instanceof Node) || !container.contains(event.target)) {
    return;
  }

  const tabbables = Array.from(
    container.querySelectorAll<HTMLElement>(TABBABLE),
  ).filter((el) => el.getClientRects().length > 0 && !el.closest("[inert]"));
  if (tabbables.length === 0) {
    event.preventDefault();
    return;
  }

  const first = tabbables[0];
  const last = tabbables[tabbables.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === container)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

type AISidebarProps = {
  headerAction?: ReactNode;
  reserveTrafficLights?: boolean;
  /** Narrow windows: float over the conversation as a drawer. */
  overlay?: boolean;
  /** Called after starting or opening a chat (closes the narrow drawer). */
  onNavigate?: () => void;
  settingsOpen?: boolean;
  onOpenSettings: () => void;
};

export default function AISidebar({
  headerAction,
  reserveTrafficLights,
  overlay,
  onNavigate,
  settingsOpen,
  onOpenSettings,
}: AISidebarProps) {
  const {
    getProjects,
    createProject,
    addProjectFromPath,
    isFolderPickerOpen,
    setFolderPickerOpen,
  } = useProjects();
  // The ⌘N shortcut lives in AIWindow so it works with the sidebar hidden
  const { projects, defaultProjectId, handleNewChat } = useNewChat();
  const getThreads = useQuery({
    queryKey: ["threads"],
    queryFn: () => trpcClient.getAllThreads.query(),
    // Poll only while a thread is responding, so its spinner clears on its own
    refetchInterval: (query) =>
      query.state.data?.some(({ running }) => running) ? 1500 : false,
  });
  const threads = getThreads.data ?? [];

  function startChat(projectId?: string) {
    void handleNewChat(projectId);
    onNavigate?.();
  }

  // Docked, the sidebar is a navigation landmark. As the narrow overlay it's
  // a modal drawer (the chat behind it is inert), and ARIA doesn't allow a
  // dialog role on <nav>, so the element changes with the mode.
  const Container = overlay ? "div" : "nav";
  const modalProps = overlay
    ? ({ role: "dialog", "aria-modal": true, onKeyDown: trapTab } as const)
    : {};

  return (
    <Container
      id="chat-sidebar"
      aria-label="Chats"
      {...modalProps}
      className={cn(
        "flex h-full w-64 shrink-0 flex-col border-r border-line bg-canvas text-[13px] text-fg",
        overlay
          ? "fixed inset-y-0 left-0 z-40 max-w-[85vw] shadow-popover"
          : "relative",
      )}
    >
      <SidebarHeader
        projects={projects}
        defaultProjectId={defaultProjectId}
        loading={getProjects.isLoading}
        onNewChat={startChat}
        onAddProject={() => void createProject()}
        action={headerAction}
        reserveTrafficLights={reserveTrafficLights}
      />

      <div className="chat-messages-scrollbar relative min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <h2 className="m-0 px-3 pt-1 pb-1.5 text-[12px] font-medium text-fg-muted">
          Chats
        </h2>
        {getProjects.isLoading || getThreads.isLoading ? (
          <div className="space-y-3 px-3 pt-2">
            <span role="status" className="sr-only">
              Loading chats
            </span>
            {[0, 1, 2].map((row) => (
              <Skeleton
                key={row}
                aria-hidden
                className="h-3.5 bg-surface-active"
                style={{ width: `${72 - row * 16}%` }}
              />
            ))}
          </div>
        ) : projects.length === 0 ? (
          // The header's Add project button is the sidebar's one way in
          <p className="m-0 px-3 pt-1 leading-5 text-fg-muted">
            Add a project folder to start chatting about its code.
          </p>
        ) : getThreads.isError && !getThreads.data ? (
          <div role="alert" className="px-3 pt-1">
            <p className="m-0 leading-5 text-fg-muted">
              Chats didn’t load. Check that the Novus server is running.
            </p>
            <Button
              variant="outline"
              onClick={() => void getThreads.refetch()}
              className="mt-3"
            >
              Try again
            </Button>
          </div>
        ) : threads.length === 0 ? (
          <p className="m-0 px-3 pt-1 leading-5 text-fg-muted">
            No chats yet. Press {NEW_CHAT_SHORTCUT} to start one.
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {threads.map((thread) => (
              <ThreadCard
                key={thread.id}
                thread={thread}
                settingsOpen={settingsOpen}
                onOpen={onNavigate}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="shrink-0 border-t border-line p-2">
        <Button
          variant="ghost"
          size="lg"
          onClick={onOpenSettings}
          aria-current={settingsOpen ? "page" : undefined}
          className={cn(
            "h-9 w-full justify-start gap-2.5 rounded-lg px-3 text-[13px] text-fg-secondary",
            settingsOpen &&
              "bg-surface-active text-fg hover:bg-surface-active dark:hover:bg-surface-active",
          )}
        >
          <Settings aria-hidden className="size-4 text-fg-muted" />
          <span className="flex-1 text-left">Settings</span>
          <Kbd
            className={cn(
              "bg-transparent px-0 font-normal text-fg-disabled",
              settingsOpen && "text-fg-muted",
            )}
          >
            {shortcut(",")}
          </Kbd>
        </Button>
      </div>
      {isFolderPickerOpen && (
        <FolderPickerDialog
          onCancel={() => setFolderPickerOpen(false)}
          onSelect={(projectFolderPath) => {
            setFolderPickerOpen(false);
            void addProjectFromPath(projectFolderPath);
          }}
        />
      )}
    </Container>
  );
}
