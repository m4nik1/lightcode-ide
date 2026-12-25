import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { CircleAlert, SquareIcon } from "lucide-react";
import { Textarea } from "./ui/textarea";
import ModelPicker from "./ModelPicker";
import AccessPicker from "./AccessPicker";
import SendArrowIcon from "./icons/SendArrowIcon";
import { cn } from "../lib/utils";
import { useAIChat } from "../context/useAIChat";
import { useFileSearch } from "../context/useFileSearch";
import type { FileSearchResult } from "@/utils/trpc";
import FileMentionMenu, { entryPath, mentionOptionId } from "./FileMentionMenu";
import { useThreads } from "@/context/useThreads";
import { useChatSession } from "@/context/useChatSession";
import { useProjects } from "@/context/useProjects";
import { CONTENT_COLUMN } from "./ChatView";

const LISTBOX_ID = "file-mention-listbox";

/**
 * Radix dialogs, alert dialogs and menus while open: they own the keyboard,
 * so window-level shortcuts stand aside. Matching data-state leaves out the
 * narrow sidebar drawer (role="dialog" with no data-state).
 */
export const OPEN_OVERLAY = [
  '[role="dialog"][data-state="open"]',
  '[role="alertdialog"][data-state="open"]',
  '[role="menu"][data-state="open"]',
].join(", ");

const BUSY_ELSEWHERE = "Novus is replying in another chat";
const SEND_FAILED =
  "Message not sent. Check that the Novus server is running, then send again.";

export default function Composer() {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // The Send/Stop button: one node React reuses as the reply starts and ends.
  const actionButtonRef = useRef<HTMLButtonElement>(null);
  const [value, setValue] = useState("");
  // The latest draft, for code that resumes after an await.
  const valueRef = useRef(value);
  valueRef.current = value;
  const [search, setSearch] = useState(false);
  const [activeIndex, setIndex] = useState(0);
  // Why the last message couldn't be sent; cleared by the next edit or send.
  const [sendError, setSendError] = useState<string | null>(null);

  const { isTurning, isTurningElsewhere, isStopping, stopTurn } = useAIChat();
  const { currentThread } = useThreads();
  const { sendQuery, messages } = useChatSession();
  const { getProjects } = useProjects();
  const { setQuery, setCurrentProjectPath, searchResults, isSearching } =
    useFileSearch();

  const hasProject = Boolean(currentThread) || (getProjects.data?.length ?? 0) > 0;
  // One reply at a time: a reply running in any chat blocks sending here.
  const canSend =
    hasProject && value.trim().length > 0 && !isTurning && !isTurningElsewhere;
  const onlyBusyElsewhere =
    hasProject && value.trim().length > 0 && !isTurning && isTurningElsewhere;
  const showMentions = search && hasProject;
  // Before a chat exists, mentions search the project a new chat would start
  // in (sendQuery uses the first project too).
  const mentionProjectPath =
    currentThread?.projectPath ?? getProjects.data?.[0]?.path ?? "";

  // A fresh answer is a new list: start again from its top match, so the
  // highlight never lands on whatever happens to share the old position.
  useEffect(() => {
    setIndex(0);
  }, [searchResults]);

  // Esc stops the reply from anywhere in the window, not just the textarea.
  // Skipped when something else claimed it first: the textarea's own Esc
  // (which also closes the mention menu), the narrow drawer (AIWindow closes
  // it, and it's still open here, so it wins), or an open dialog or menu.
  const onWindowKeyDown = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    // Esc during IME composition cancels the composition, not the reply.
    if (event.isComposing) return;
    if (!isTurning || showMentions) return;
    if (document.querySelector(OPEN_OVERLAY)) return;
    if (document.querySelector('#chat-sidebar[role="dialog"]')) return;
    event.preventDefault();
    stopTurn();
  });

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) =>
      onWindowKeyDown(event);
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // When the reply ends, Stop turns back into Send, which is disabled with an
  // empty draft, so a focused button would drop focus to <body>. Hand it to
  // the textarea instead. A layout effect runs before the browser's focus
  // fix-up, while the button still counts as focused.
  // Some engines blur a button the moment it becomes disabled, and an earlier
  // layout effect can force that fix-up first, so also remember whether the
  // button had focus until it lost it to nowhere (relatedTarget null).
  const wasTurning = useRef(isTurning);
  const actionHadFocus = useRef(false);
  useLayoutEffect(() => {
    const ended = wasTurning.current && !isTurning;
    wasTurning.current = isTurning;
    if (!ended) return;
    const active = document.activeElement;
    if (
      active === actionButtonRef.current ||
      (actionHadFocus.current && (active === null || active === document.body))
    ) {
      textareaRef.current?.focus();
    }
    actionHadFocus.current = false;
  }, [isTurning]);
  const trackActionFocus = {
    onFocus: () => {
      actionHadFocus.current = true;
    },
    onBlur: (event: React.FocusEvent<HTMLButtonElement>) => {
      // Focus moved to something real: the user left on purpose.
      if (event.relatedTarget) actionHadFocus.current = false;
    },
  };

  async function handleSend() {
    if (!canSend) return;
    const text = value;
    // Clear at once so sending feels instant; the text comes back on failure.
    setValue("");
    setSearch(false);
    setSendError(null);
    try {
      // Rejects only when the message never reached the chat. Once it is in
      // the transcript, failures show there and this resolves.
      await sendQuery(text, "build");
    } catch (error) {
      // Put the draft back unless something new was typed in the meantime.
      const restored = !valueRef.current.trim();
      if (restored) setValue(text);
      setSendError(
        error instanceof Error && error.message ? error.message : SEND_FAILED,
      );
      requestAnimationFrame(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        textarea.focus();
        if (restored) textarea.setSelectionRange(text.length, text.length);
      });
    }
  }

  function closeMentions() {
    setSearch(false);
    setQuery("");
  }

  function openMentions() {
    setIndex(0);
    setSearch(true);
    setCurrentProjectPath(mentionProjectPath);
  }

  function handleFileSelect(entry: FileSearchResult) {
    const cursorPosition = textareaRef.current?.selectionStart ?? value.length;
    const mentionStart = value.lastIndexOf("@", cursorPosition - 1);
    const replacementStart =
      mentionStart === -1 ? cursorPosition : mentionStart;
    const mention = `@${entryPath(entry)} `;
    const nextCursorPosition = replacementStart + mention.length;

    setValue(
      value.slice(0, replacementStart) + mention + value.slice(cursorPosition),
    );
    setSearch(false);
    setQuery("");
    setIndex(0);

    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(
        nextCursorPosition,
        nextCursorPosition,
      );
    });
  }

  function onValueChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setValue(e.target.value);
    setSendError(null);

    // While mentioning, the query is everything from the @ to the cursor
    if (search) {
      const cursorPosition = e.target.selectionStart;
      const mentionStart = e.target.value.lastIndexOf("@", cursorPosition - 1);
      // The @ was deleted: the mention is over.
      if (mentionStart === -1) {
        closeMentions();
        return;
      }
      setQuery(e.target.value.slice(mentionStart + 1, cursorPosition));
      setCurrentProjectPath(mentionProjectPath);
    } else {
      setQuery("");
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    if (!hasProject) return;

    if (showMentions) {
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setIndex((currentIndex) => Math.max(0, currentIndex - 1));
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setIndex((currentIndex) =>
          Math.min(Math.max(searchResults.length - 1, 0), currentIndex + 1),
        );
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        closeMentions();
        return;
      }
      // Shift+Tab (or Tab with any modifier) is navigation, not a pick: close
      // the menu and let focus move as usual.
      const plainTab =
        event.key === "Tab" &&
        !event.shiftKey &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey;
      if (event.key === "Tab" && !plainTab) {
        closeMentions();
        return;
      }
      // Space doesn't close the menu, so multi-word file names stay searchable.
      if (event.key === "Enter" || plainTab) {
        // The rows on screen answer an older query: picking one would insert
        // the wrong file, and closing would lose the search. Wait for it.
        if (isSearching) {
          event.preventDefault();
          return;
        }
        const selectedEntry = searchResults[activeIndex];
        if (selectedEntry) {
          event.preventDefault();
          handleFileSelect(selectedEntry);
          return;
        }
        // Nothing to pick: Enter closes the menu and keeps the text, and
        // never falls through to Send. Tab moves focus as usual (blur closes).
        if (event.key === "Enter") {
          event.preventDefault();
          closeMentions();
          return;
        }
      }
    }

    // Esc stops only a reply in this chat; one elsewhere is stopped there.
    if (event.key === "Escape" && isTurning) {
      event.preventDefault();
      stopTurn();
      return;
    }

    // Enter sends; while a reply is running it does nothing, so a draft is
    // never lost and the reply is only stopped on purpose.
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
      return;
    }

    if (event.key === "@" && !search) openMentions();
  }

  const placeholder = !hasProject
    ? "Add a project folder to start chatting"
    : isTurningElsewhere
      ? `${BUSY_ELSEWHERE}…`
      : messages.length > 0
      ? "Send a follow-up"
        : "Ask for a change, an explanation or a review";

  const activeOptionId =
    showMentions && !isSearching && searchResults[activeIndex]
      ? mentionOptionId(activeIndex)
      : undefined;

  const resultCount = searchResults.length;
  const mentionStatus = !showMentions
    ? ""
    : isSearching
      ? "Searching…"
      : resultCount === 0
      ? "No matching files"
      : `${resultCount} ${resultCount === 1 ? "file" : "files"} found`;

  return (
    <div className={cn(CONTENT_COLUMN, "relative min-w-0")}>
      {showMentions ? (
        <FileMentionMenu
          id={LISTBOX_ID}
          currentIndex={activeIndex}
          onSelect={handleFileSelect}
        />
      ) : null}
      {sendError ? (
        <p
          role="alert"
          className="m-0 mb-2 flex items-start gap-2 px-1 text-[13px] leading-5 text-fg-secondary"
        >
          <CircleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0 text-danger" />
          {sendError}
        </p>
      ) : null}
      <div className="composer-surface">
        <p id="composer-hint" className="sr-only">
          Enter to send, Shift+Enter for a new line. Type @ to mention a file.
        </p>
        <p id="composer-no-project-hint" className="sr-only">
          Add a project folder first, then you can start chatting.
        </p>
        <div role="status" className="sr-only">
          {mentionStatus}
        </div>
        {/* A plain multiline textbox that owns the mention list. readOnly
            rather than disabled keeps it focusable, so the hint is read out. */}
        <Textarea
          ref={textareaRef}
          id="composer-input"
          value={value}
          onChange={onValueChange}
          onKeyDown={handleKeyDown}
          onBlur={closeMentions}
          readOnly={!hasProject}
          aria-disabled={hasProject ? undefined : true}
          aria-label="Message Novus"
          aria-describedby={
            hasProject ? "composer-hint" : "composer-no-project-hint"
          }
          aria-autocomplete="list"
          aria-controls={showMentions ? LISTBOX_ID : undefined}
          aria-activedescendant={activeOptionId}
          placeholder={placeholder}
          rows={2}
          className="chat-messages-scrollbar max-h-60 min-h-14 resize-none rounded-none border-0 bg-transparent px-4 pt-3.5 pb-1 text-[15px] leading-6 text-fg shadow-none placeholder:text-fg-disabled focus-visible:ring-0 aria-disabled:cursor-not-allowed dark:bg-transparent"
        />
        <div className="flex min-w-0 items-center gap-1 px-2 pb-2">
          <ModelPicker disabled={!hasProject} />

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <AccessPicker disabled={!hasProject} />
            {isTurning ? (
              <button
                ref={actionButtonRef}
                {...trackActionFocus}
                type="button"
                onClick={stopTurn}
                aria-disabled={isStopping || undefined}
                aria-label={isStopping ? "Stopping response" : "Stop response"}
                title={isStopping ? "Stopping…" : "Stop response (Esc)"}
                className="ml-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary transition-[background-color,color,opacity] hover:bg-primary-hover aria-disabled:cursor-wait aria-disabled:bg-primary/50 aria-disabled:text-on-primary/60 aria-disabled:hover:bg-primary/50"
              >
                <SquareIcon aria-hidden className="size-3" fill="currentColor" />
              </button>
            ) : (
              <button
                ref={actionButtonRef}
                {...trackActionFocus}
                type="button"
                onClick={() => void handleSend()}
                // Blocked only by a reply in another chat: stay focusable
                // (handleSend no-ops) so the reason in the label is reachable.
                disabled={!canSend && !onlyBusyElsewhere}
                aria-disabled={onlyBusyElsewhere || undefined}
                aria-label={isTurningElsewhere ? `Send message. ${BUSY_ELSEWHERE}` : "Send message"}
                title={isTurningElsewhere ? BUSY_ELSEWHERE : "Send message (Enter)"}
                className="ml-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary transition-[background-color,color,opacity] hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-35 aria-disabled:cursor-not-allowed aria-disabled:bg-primary/35 aria-disabled:text-on-primary/50 aria-disabled:hover:bg-primary/35"
              >
                <SendArrowIcon aria-hidden className="size-[18px]" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
