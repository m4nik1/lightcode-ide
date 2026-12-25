import type { ReactNode } from "react";
import { CheckIcon, ChevronDownIcon, FolderPlus, SquarePen } from "lucide-react";
import { cn } from "../../lib/utils";
import { shortcut } from "../../lib/platform";
import { ui } from "../../theme";
import type { ProjectRow } from "../../utils/trpc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";

type SidebarHeaderProps = {
  projects: ProjectRow[];
  // Project a plain "New chat" (or the shortcut) starts in
  defaultProjectId?: string;
  /** Projects are still loading: keep the New chat control, disabled. */
  loading?: boolean;
  onNewChat: (projectId?: string) => void;
  onAddProject: () => void;
  /** Rendered at the right of the title-bar strip (the sidebar toggle). */
  action?: ReactNode;
  /** Leave room for the macOS window buttons in the title-bar strip. */
  reserveTrafficLights?: boolean;
};

export const NEW_CHAT_SHORTCUT = shortcut("N");

export function SidebarHeader({
  projects,
  defaultProjectId,
  loading,
  onNewChat,
  onAddProject,
  action,
  reserveTrafficLights,
}: SidebarHeaderProps) {
  const defaultProject = projects.find(({ id }) => id === defaultProjectId);

  return (
    <div className="shrink-0">
      {/* Same height as the chat's top bar so the two read as one title bar */}
      <div
        className={cn(
          "app-drag flex h-11 items-center justify-end px-2",
          reserveTrafficLights && "pl-20",
        )}
      >
        {/* The strip drags the window; its controls must stay clickable */}
        <div className="app-no-drag flex items-center">{action}</div>
      </div>
      <div className="px-2 pt-1 pb-3">
        {!loading && projects.length === 0 ? (
          // No project to chat in yet: adding one is the only way forward
          <button
            type="button"
            onClick={onAddProject}
            className={cn(ui.secondaryButton, "h-9 w-full")}
          >
            <FolderPlus aria-hidden className="size-4" />
            Add project
          </button>
        ) : (
          <div className="flex h-9 items-stretch rounded-lg border border-line-strong bg-surface">
            <button
              type="button"
              data-new-chat
              onClick={() => onNewChat()}
              disabled={projects.length === 0}
              title={defaultProject ? `New chat in ${defaultProject.name}` : undefined}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-l-[7px] pr-2 pl-3 text-left text-[13px] font-medium text-fg transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <SquarePen aria-hidden className="size-4 shrink-0 text-fg-muted" />
              <span className="min-w-0 flex-1 truncate">New chat</span>
              <kbd className="shrink-0 font-sans text-[12px] font-normal text-fg-disabled">
                {NEW_CHAT_SHORTCUT}
              </kbd>
            </button>
            <span aria-hidden className="my-1.5 w-px bg-line" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  data-new-chat-menu
                  aria-label="More ways to start: choose a project or add one"
                  title="Choose a project or add one"
                  className="group/trigger inline-flex w-9 shrink-0 items-center justify-center rounded-r-[7px] text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg data-[state=open]:bg-surface-hover data-[state=open]:text-fg"
                >
                  <ChevronDownIcon
                    aria-hidden
                    className="size-4 transition-transform group-data-[state=open]/trigger:rotate-180"
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={6}
                className={cn(ui.menuContent, "w-60")}
              >
                {projects.length > 0 && (
                  <>
                    <DropdownMenuLabel className={ui.menuLabel}>
                      New chat in
                    </DropdownMenuLabel>
                    {projects.map((project) => (
                      <DropdownMenuItem
                        key={project.id}
                        title={project.path}
                        onSelect={() => onNewChat(project.id)}
                        className={ui.menuItem}
                      >
                        {project.id === defaultProject?.id ? (
                          <CheckIcon aria-hidden className="size-4" />
                        ) : (
                          <span aria-hidden className="size-4 shrink-0" />
                        )}
                        <span className="min-w-0 truncate">
                          {project.name}
                          {project.id === defaultProject?.id && (
                            <span className="sr-only"> (default)</span>
                          )}
                        </span>
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator className={ui.menuSeparator} />
                  </>
                )}
                <DropdownMenuItem onSelect={onAddProject} className={ui.menuItem}>
                  <FolderPlus aria-hidden className="size-4" />
                  Add project…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
    </div>
  );
}
