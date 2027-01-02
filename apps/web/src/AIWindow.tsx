import {
  Activity,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type Ref,
} from "react";
import { ArrowLeft, ChevronRight, PanelLeft, SquarePen } from "lucide-react";
import AISidebar from "./components/sidebar/AISidebar";
import Composer, { OPEN_OVERLAY } from "./components/Composer";
import ChatMessages from "./components/ChatView";
import SettingsPage from "./components/SettingsPage";
import { AiChatProvider } from "./context/useAIChat";
import { ThreadProvider, useThreads } from "./context/useThreads";
import { ThemeProvider } from "./context/useTheme";
import { FileSearchProvider } from "./context/useFileSearch";
import { useNewChat } from "./context/useNewChat";
import { cn } from "./lib/utils";
import { isMac, shortcut } from "./lib/platform";
import { Button } from "./components/ui/button";
import { Kbd } from "./components/ui/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./components/ui/tooltip";

const SIDEBAR_KEY = "novus.sidebarOpen";
const NARROW_QUERY = "(max-width: 767px)";

// Title-bar insets for the Electron shell (apps/novus/src/main.ts hides the
// native title bar everywhere):
// - macOS draws its traffic lights over the top-left corner; pl-20 (80px)
//   clears the three buttons and their 20px left margin.
// - Windows/Linux draw min/max/close over the top-right corner via
//   titleBarOverlay; pr-[140px] clears Windows' three 46px buttons.
const isElectron = Boolean(window.electronAPI);
const hasMacTrafficLights = isElectron && isMac;
const hasWindowControlsOverlay = isElectron && !isMac;

const narrowMedia = window.matchMedia(NARROW_QUERY);

function subscribeToNarrow(onChange: () => void) {
  narrowMedia.addEventListener("change", onChange);
  return () => narrowMedia.removeEventListener("change", onChange);
}

/** Below 768px the sidebar is an overlay drawer instead of a column. */
function useIsNarrow() {
  return useSyncExternalStore(subscribeToNarrow, () => narrowMedia.matches);
}

function readStoredPreference() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== "false";
  } catch {
    return true;
  }
}

function storePreference(open: boolean) {
  try {
    localStorage.setItem(SIDEBAR_KEY, String(open));
  } catch {
    // Storage can be unavailable; the toggle still works for this session.
  }
}

function SidebarToggle({
  open,
  onToggle,
  ref,
}: {
  open: boolean;
  onToggle: () => void;
  ref?: Ref<HTMLButtonElement>;
}) {
  const label = open ? "Hide sidebar" : "Show sidebar";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            ref={ref}
            variant="ghost"
            size="icon-lg"
            onClick={onToggle}
            aria-label={label}
            aria-expanded={open}
            aria-controls="chat-sidebar"
            className="app-no-drag text-fg-muted hover:text-fg"
          />
        }
      >
        <PanelLeft aria-hidden className="size-4" />
      </TooltipTrigger>
      <TooltipContent side="bottom">
        <span>{label}</span>
        <Kbd>{shortcut("B")}</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}

function ChatTopBar({
  sidebarOpen,
  onToggleSidebar,
  toggleRef,
  canStartChat,
  onNewChat,
  settingsOpen,
  onCloseSettings,
}: {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  toggleRef: Ref<HTMLButtonElement>;
  canStartChat: boolean;
  onNewChat: () => void;
  settingsOpen: boolean;
  onCloseSettings: () => void;
}) {
  const { currentThread } = useThreads();
  const projectName = currentThread?.projectPath
    .split(/[\\/]/)
    .filter(Boolean)
    .at(-1);

  return (
    <header
      className={cn(
        "app-drag flex h-11 shrink-0 items-center gap-2 border-b border-line px-3",
        !sidebarOpen && hasMacTrafficLights && "pl-20",
        hasWindowControlsOverlay && "pr-[140px]",
      )}
    >
      {!sidebarOpen && (
        <div className="flex shrink-0 items-center gap-0.5">
          <SidebarToggle
            ref={toggleRef}
            open={false}
            onToggle={onToggleSidebar}
          />
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-lg"
                  onClick={onNewChat}
                  disabled={!canStartChat}
                  aria-label="New chat"
                  className="app-no-drag text-fg-muted hover:text-fg"
                />
              }
            >
              <SquarePen aria-hidden className="size-4" />
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <span>New chat</span>
              <Kbd>{shortcut("N")}</Kbd>
            </TooltipContent>
          </Tooltip>
        </div>
      )}
      {settingsOpen ? (
        <div className="flex min-w-0 flex-1 items-center gap-2 text-[13px]">
          <Button
            variant="ghost"
            onClick={onCloseSettings}
            className="app-no-drag text-fg-muted hover:text-fg"
          >
            <ArrowLeft aria-hidden />
            Back to chat
          </Button>
          <h1 className="m-0 truncate text-[13px] font-medium text-fg">Settings</h1>
        </div>
      ) : currentThread ? (
        <div className="flex min-w-0 flex-1 items-center gap-1.5 px-1 text-[13px]">
          <span
            className="max-w-[40%] shrink-0 truncate text-fg-muted"
            title={currentThread.projectPath}
          >
            {projectName}
          </span>
          <ChevronRight aria-hidden className="size-3.5 shrink-0 text-fg-disabled" />
          <h1
            className="m-0 min-w-0 truncate text-[13px] font-medium text-fg"
            title={currentThread.title}
          >
            {currentThread.title}
          </h1>
        </div>
      ) : null}
    </header>
  );
}

function ChatLayout() {
  const isNarrow = useIsNarrow();
  const [sidebarOpen, setSidebarOpen] = useState(
    () => !narrowMedia.matches && readStoredPreference(),
  );
  const { projects, handleNewChat } = useNewChat();
  const { currentThread } = useThreads();
  const [view, setView] = useState<"chat" | "settings">("chat");
  const settingsOpen = view === "settings";

  const topToggleRef = useRef<HTMLButtonElement>(null);
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  // Where focus was when the narrow drawer opened, to hand it back on close
  const drawerOpenerRef = useRef<HTMLElement | null>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  // Where focus was when Settings opened, to hand it back on close
  const settingsOpenerRef = useRef<HTMLElement | null>(null);

  function setOpen(open: boolean) {
    if (open) {
      const active = document.activeElement;
      drawerOpenerRef.current =
        isNarrow && active instanceof HTMLElement && active !== document.body
          ? active
          : null;
    }
    setSidebarOpen(open);
    // Only the wide layout remembers the choice; the drawer always starts shut.
    if (!isNarrow) storePreference(open);
  }

  function toggleSidebar() {
    setOpen(!sidebarOpen);
  }

  function closeDrawer() {
    if (isNarrow) setOpen(false);
  }

  function showChat() {
    setView("chat");
    closeDrawer();
  }

  function openSettings() {
    if (!settingsOpen) {
      const active = document.activeElement;
      settingsOpenerRef.current = active instanceof HTMLElement ? active : null;
      setView("settings");
    }
    closeDrawer();
  }

  function startNewChat() {
    // Without a project no chat starts, so Settings stays open.
    if (projects.length > 0) setView("chat");
    void handleNewChat();
    closeDrawer();
  }

  // Adding a project from the sidebar opens its first chat once it's created.
  const threadID = currentThread?.id;
  useEffect(() => {
    if (threadID) setView("chat");
  }, [threadID]);

  // Crossing the breakpoint: the drawer closes going narrow, and the stored
  // preference comes back going wide.
  const wasNarrow = useRef(isNarrow);
  useEffect(() => {
    if (wasNarrow.current === isNarrow) return;
    wasNarrow.current = isNarrow;
    setSidebarOpen(!isNarrow && readStoredPreference());
  }, [isNarrow]);

  // Each toggle unmounts with the panel it lives in. When that drops focus to
  // <body>, move it to the toggle that's now visible (or back to whatever had
  // focus before the drawer opened). The drawer takes focus when it opens.
  const wasOpen = useRef(sidebarOpen);
  useEffect(() => {
    if (wasOpen.current === sidebarOpen) return;
    wasOpen.current = sidebarOpen;

    const active = document.activeElement;
    const focusLost = !active || active === document.body;

    if (sidebarOpen) {
      if (focusLost || isNarrow) sidebarToggleRef.current?.focus();
      return;
    }
    const opener = drawerOpenerRef.current;
    drawerOpenerRef.current = null;
    if (focusLost) {
      (opener?.isConnected ? opener : topToggleRef.current)?.focus();
    }
  }, [sidebarOpen, isNarrow]);

  // Switching views hides or unmounts the focused control. Go to the page
  // that opened, or back to what had focus before Settings (else the
  // composer). Focus that's still visible, like a sidebar row, stays put.
  const wasSettingsOpen = useRef(settingsOpen);
  useEffect(() => {
    if (wasSettingsOpen.current === settingsOpen) return;
    wasSettingsOpen.current = settingsOpen;

    const active = document.activeElement;
    const focusLost = !active || active === document.body;
    if (settingsOpen) {
      // Narrow, the drawer it may have been opened from is gone as well.
      if (focusLost || isNarrow || chatRef.current?.contains(active)) {
        document
          .querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
          ?.focus();
      }
      return;
    }
    const opener = settingsOpenerRef.current;
    settingsOpenerRef.current = null;
    if (focusLost) {
      const target =
        opener?.isConnected && opener !== document.body
          ? opener
          : document.getElementById("composer-input");
      target?.focus();
    }
  }, [settingsOpen, isNarrow]);

  // Registered here, not in the sidebar, so ⌘N works with the sidebar hidden.
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // Keys typed while an input method is composing belong to the IME.
    if (event.isComposing) return;
    // A confirm dialog, folder picker or menu owns the keyboard while open.
    if (document.querySelector(OPEN_OVERLAY)) return;
    const key = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && key === "b") {
      event.preventDefault();
      toggleSidebar();
    } else if ((event.metaKey || event.ctrlKey) && key === "n") {
      event.preventDefault();
      startNewChat();
    } else if ((event.metaKey || event.ctrlKey) && key === ",") {
      event.preventDefault();
      if (settingsOpen) showChat();
      else openSettings();
    } else if (
      key === "escape" &&
      isNarrow &&
      sidebarOpen &&
      // Radix menus and dialogs claim their own Escape first
      !event.defaultPrevented
    ) {
      // Claimed, so the composer's window-level Esc doesn't also stop a reply
      event.preventDefault();
      setOpen(false);
    } else if (key === "escape" && settingsOpen && !event.defaultPrevented) {
      event.preventDefault();
      setView("chat");
    }
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      {sidebarOpen && isNarrow && (
        // Pointer-only scrim, hidden from assistive tech: keyboard users
        // have Escape and the Hide sidebar button.
        <div
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-scrim"
        />
      )}
      {sidebarOpen && (
        <AISidebar
          overlay={isNarrow}
          headerAction={
            <SidebarToggle
              ref={sidebarToggleRef}
              open
              onToggle={toggleSidebar}
            />
          }
          reserveTrafficLights={hasMacTrafficLights}
          onNavigate={showChat}
          settingsOpen={settingsOpen}
          onOpenSettings={openSettings}
        />
      )}
      {/* While the narrow drawer covers it, the chat is inert so Tab and
          screen readers can't reach the obscured composer. */}
      <main
        inert={sidebarOpen && isNarrow}
        className="flex min-w-0 flex-1 flex-col"
      >
        <ChatTopBar
          sidebarOpen={sidebarOpen}
          onToggleSidebar={toggleSidebar}
          toggleRef={topToggleRef}
          canStartChat={projects.length > 0}
          onNewChat={() => startNewChat()}
          settingsOpen={settingsOpen}
          onCloseSettings={() => setView("chat")}
        />
        {settingsOpen && <SettingsPage />}
        {/* Hidden rather than unmounted, so the draft survives a visit to
            Settings. Activity also detaches the composer's window-level Esc,
            which would otherwise stop a reply from there. */}
        <div ref={chatRef} className="contents">
          <Activity mode={settingsOpen ? "hidden" : "visible"}>
            <ChatMessages />
            <div className="shrink-0 px-4 pb-4 sm:px-6 sm:pb-5">
              <Composer />
            </div>
          </Activity>
        </div>
      </main>
    </>
  );
}

export function AIWindow() {
  return (
    <ThemeProvider>
      <div className="flex h-full bg-canvas font-sans text-[13px] text-fg">
        <TooltipProvider delay={300}>
          <FileSearchProvider>
            <ThreadProvider>
              <AiChatProvider>
                <ChatLayout />
              </AiChatProvider>
            </ThreadProvider>
          </FileSearchProvider>
        </TooltipProvider>
      </div>
    </ThemeProvider>
  );
}
