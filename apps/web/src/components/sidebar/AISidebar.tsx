import type { KeyboardEvent, ReactNode } from "react";
import { NEW_CHAT_SHORTCUT, SidebarHeader } from "./SidebarHeader";
import { ui } from "../../theme";
import { cn } from "../../lib/utils";
import { useQuery } from "@tanstack/react-query";
import { ThreadCard } from "./ThreadCard";
import { SettledThreads } from "./SettledThreads";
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
};

export default function AISidebar({
  headerAction,
  reserveTrafficLights,
  overlay,
  onNavigate,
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
  const activeThreads = threads.filter((thread) => !thread.settled);
  const settledThreads = threads.filter((thread) => thread.settled);

  function startChat(projectId?: string) {
    void handleNewChat(projectId);
    onNavigate?.();
  }

  const secondaryButton = cn(ui.secondaryButton, "mt-3");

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
              <div
                key={row}
                aria-hidden
                className="h-3.5 animate-pulse rounded bg-surface-active"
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
            <button
              type="button"
              onClick={() => void getThreads.refetch()}
              className={secondaryButton}
            >
              Try again
            </button>
          </div>
        ) : threads.length === 0 ? (
          <p className="m-0 px-3 pt-1 leading-5 text-fg-muted">
            No chats yet. Press {NEW_CHAT_SHORTCUT} to start one.
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {activeThreads.map((thread) => (
              <ThreadCard key={thread.id} thread={thread} onOpen={onNavigate} />
            ))}
          </ul>
        )}
      </div>
      <SettledThreads threads={settledThreads} onOpen={onNavigate} />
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
