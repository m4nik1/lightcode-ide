import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { ArrowDown, Check, CircleAlert, Copy, FolderPlus, RotateCcw } from "lucide-react";
import { cn } from "../lib/utils";
import { ui } from "../theme";
import { useChatSession } from "@/context/useChatSession";
import { useAIChat } from "@/context/useAIChat";
import { useThreads } from "@/context/useThreads";
import { useProjects } from "@/context/useProjects";
import type { TurnOutcome } from "@/lib/threadAtoms";
import { Shimmer } from "./ai-elements/shimmer";
import { FolderPickerDialog } from "./FolderPickerDialog";

export type ChatMessage = {
  id: string;
  text: string;
  role: "user" | "assistant";
  /** Set on a reply that ended early: by the user, or by an error. */
  status?: "error" | "stopped";
  /** Plain-words cause shown under a failed reply. */
  error?: string;
  /** The mode a user message was sent in, so it can be sent again. */
  mode?: "build" | "plan";
};

/** Shared with the composer so the transcript and input line up exactly. */
export const CONTENT_COLUMN = "mx-auto w-full max-w-[760px]";

// How close to the bottom still counts as "following" the reply.
const FOLLOW_THRESHOLD = 48;

type CopyStatus = "idle" | "copied" | "failed";

const COPY_RESET_MS: Record<Exclude<CopyStatus, "idle">, number> = {
  copied: 1600,
  failed: 2000,
};

const COPY_TEXT: Record<CopyStatus, string> = {
  idle: "Copy",
  copied: "Copied",
  failed: "Couldn't copy",
};

/**
 * Speaks a message through the transcript's one polite status region.
 * `clear` takes it back out only if nothing newer has replaced it.
 */
type Announcer = { say: (message: string) => void; clear: (message: string) => void };

const AnnouncerContext = createContext<Announcer>({ say: () => {}, clear: () => {} });

/** Copies text and reports the result for a moment, for the button label. */
function useCopy() {
  const [status, setStatus] = useState<CopyStatus>("idle");
  const announcer = useContext(AnnouncerContext);

  useEffect(() => {
    if (status === "idle") return;
    const message = COPY_TEXT[status];
    announcer.say(message);
    const timer = setTimeout(() => {
      setStatus("idle");
      announcer.clear(message);
    }, COPY_RESET_MS[status]);
    return () => clearTimeout(timer);
  }, [status, announcer]);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch (error) {
      console.error("Copy failed", error);
      setStatus("failed");
    }
  }

  return { status, copy };
}

/** The visible label. Results are spoken by the shared status region, so the
 *  reset back to "Copy" isn't announced. */
function CopyLabel({ status }: { status: CopyStatus }) {
  return (
    <>
      {status === "copied" ? (
        <Check aria-hidden className="size-3.5" />
      ) : (
        <Copy aria-hidden className="size-3.5" />
      )}
      <span>{COPY_TEXT[status]}</span>
    </>
  );
}

function CodeBlock({ children, ...props }: ComponentProps<"pre">) {
  const preRef = useRef<HTMLPreElement>(null);
  const { status, copy } = useCopy();

  // react-markdown puts the language on the inner <code> as language-xyz
  const codeClass =
    (children as { props?: { className?: string } } | undefined)?.props
      ?.className ?? "";
  const language = /language-([\w+-]+)/.exec(codeClass)?.[1];

  return (
    <div className="code-block">
      <div className="flex h-9 items-center justify-between border-b border-line pr-1.5 pl-3.5">
        <span className="text-[12px] text-fg-muted">{language ?? "Code"}</span>
        <button
          type="button"
          onClick={() => void copy(preRef.current?.textContent ?? "")}
          aria-label={language ? `Copy ${language} code` : "Copy code"}
          className={cn(ui.ghostButton, "gap-1.5 px-2 text-[12px]")}
        >
          <CopyLabel status={status} />
        </button>
      </div>
      <pre ref={preRef} {...props}>
        {children}
      </pre>
    </div>
  );
}

const SAFE_LINK = /^(https?:|mailto:)/i;

const markdownComponents: Components = {
  // `node` is react-markdown's AST node; keep it off the DOM element.
  a: ({ href, children, node: _node, ...props }) =>
    href && SAFE_LINK.test(href) ? (
      <a {...props} href={href} target="_blank" rel="noreferrer noopener">
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
  pre: ({ node: _node, ...props }) => <CodeBlock {...props} />,
  // Wide tables scroll inside the wrapper and keep real table layout.
  table: ({ node: _node, ...props }) => (
    <div className="table-scroll">
      <table {...props} />
    </div>
  ),
};

// Languages come only from the fence (```ts); unknown ones stay plain text.
const rehypePlugins: ComponentProps<typeof ReactMarkdown>["rehypePlugins"] = [
  [rehypeHighlight, { detect: false }],
];

/** Actions under a finished reply. Always visible but quiet; they brighten
 *  while the reply is hovered and on hover or focus of the button itself. */
function ReplyActions({ text }: { text: string }) {
  const { status, copy } = useCopy();

  return (
    <div className="mt-2 -ml-2 flex">
      <button
        type="button"
        onClick={() => void copy(text)}
        aria-label="Copy reply"
        className={cn(
          ui.ghostButton,
          "gap-1.5 px-2 text-[12px] text-fg-muted group-hover/reply:text-fg-secondary focus-visible:text-fg",
        )}
      >
        <CopyLabel status={status} />
      </button>
    </div>
  );
}

/** Shown under a reply that ended early. A failure names the cause and, on
 *  the latest reply, offers to send the message again. */
function ReplyEnding({
  message,
  canRetry,
  retryBlocked,
  onRetry,
}: {
  message: ChatMessage;
  canRetry: boolean;
  retryBlocked: boolean;
  onRetry: () => void;
}) {
  if (message.status === "stopped") {
    return (
      <p className={cn("m-0 text-[13px] text-fg-muted", message.text && "mt-3")}>
        Stopped
      </p>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1",
        message.text && "mt-3",
      )}
    >
      <p className="m-0 flex items-start gap-2 text-[13px] leading-5 text-fg-secondary">
        <CircleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0 text-danger" />
        <span>{message.error}</span>
      </p>
      {canRetry && (
        <button
          type="button"
          onClick={() => {
            if (!retryBlocked) onRetry();
          }}
          // Focusable while blocked, so keyboard users can reach the reason.
          aria-disabled={retryBlocked || undefined}
          title={retryBlocked ? "Wait for the running reply to finish" : undefined}
          aria-label={
            retryBlocked ? "Try again. Wait for the running reply to finish" : undefined
          }
          className={cn(
            ui.ghostButton,
            "-ml-2 gap-1.5 px-2 text-[13px] aria-disabled:cursor-not-allowed aria-disabled:text-fg-disabled aria-disabled:hover:bg-transparent aria-disabled:hover:text-fg-disabled",
          )}
        >
          <RotateCcw aria-hidden className="size-3.5" />
          Try again
        </button>
      )}
    </div>
  );
}

/** Shown when a chat's saved messages didn't load, in place of the empty
 *  state, or above messages sent since. Try again unmounts on success, so
 *  focus moves to the composer first. */
function HistoryError({
  partial,
  onRetry,
}: {
  /** Messages sent since are showing; only the earlier ones are missing. */
  partial: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1",
        partial ? "pt-8" : "justify-center px-6 pb-8 text-center",
      )}
    >
      <p className="m-0 flex items-start gap-2 text-[13px] leading-5 text-fg-secondary">
        <CircleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0 text-danger" />
        <span>
          {partial
            ? "Earlier messages couldn't load. Check that the Novus server is running."
            : "Couldn't load this chat. Check that the Novus server is running."}
        </span>
      </p>
      <button
        type="button"
        onClick={() => {
          document.getElementById("composer-input")?.focus();
          onRetry();
        }}
        className={cn(ui.ghostButton, "gap-1.5 px-2 text-[13px]", partial && "-ml-2")}
      >
        <RotateCcw aria-hidden className="size-3.5" />
        Try again
      </button>
    </div>
  );
}

const TURN_ANNOUNCEMENT: Record<TurnOutcome, string> = {
  running: "Novus is working",
  ready: "Reply ready",
  stopped: "Reply stopped",
  failed: "Reply failed",
};

/** The Novus mark: a sun rising over a ruled horizon, drawn in theme colors. */
function SunriseMark() {
  return (
    <svg
      viewBox="28 40 200 172"
      aria-hidden="true"
      className="h-14 w-auto overflow-visible"
    >
      <g className="sun-rise">
        <circle cx="141" cy="110" r="10" className="fill-ring" />
        <path
          className="fill-fg"
          d="M48 133A80 80 0 1 1 208 133H201C211 91 177 62 142 64C104 66 77 95 80 133Z"
        />
      </g>
      <path
        className="fill-fg-muted"
        d="M33 133L82 129L117 133L75 137ZM168 133L202 130L224 133L201 136ZM42 144L91 140L112 144L79 149ZM174 144L199 140L215 144L190 148ZM55 155L91 151L127 155L81 160ZM160 155L192 151L209 155L181 159ZM59 166L107 162L140 166L99 171ZM151 166L188 162L200 166L176 170ZM69 177L126 173L192 177L129 182ZM82 188L140 184L181 188L121 192ZM98 198L130 195L160 198L124 201ZM113 207L141 205L150 207L127 209Z"
      />
    </svg>
  );
}

function EmptyState() {
  const { currentThread } = useThreads();
  const {
    getProjects,
    createProject,
    addProjectFromPath,
    isFolderPickerOpen,
    setFolderPickerOpen,
  } = useProjects();

  if (getProjects.isLoading) return null;

  const projects = getProjects.data ?? [];
  // The top bar only renders the page's h1 when a chat is open; otherwise
  // this title is the page heading.
  const Title = currentThread ? "h2" : "h1";
  const projectName =
    currentThread?.projectPath.split(/[\\/]/).filter(Boolean).at(-1) ??
    projects[0]?.name;

  let body: ReactNode;
  if (projects.length === 0) {
    body = (
      <>
        <Title className="m-0 text-[26px] font-semibold tracking-[-0.02em] text-balance">
          Open a project to begin
        </Title>
        <p className="m-0 max-w-[44ch] text-[15px] leading-relaxed text-fg-muted text-pretty">
          Novus works inside a folder on your computer. Pick one, then ask for
          changes, explanations or reviews of its code.
        </p>
        <button
          type="button"
          onClick={() => void createProject()}
          className={cn(ui.primaryButton, "mt-2 h-9 px-4")}
        >
          <FolderPlus aria-hidden className="size-4" />
          Add project folder
        </button>
      </>
    );
  } else {
    body = (
      <>
        <Title className="m-0 text-[26px] font-semibold tracking-[-0.02em] text-balance">
          What should we build in {projectName}?
        </Title>
        <p className="m-0 text-[13px] text-fg-muted">
          Type{" "}
          <kbd className="rounded-md border border-line-strong bg-surface px-1.5 py-0.5 font-sans text-[12px] text-fg-secondary">
            @
          </kbd>{" "}
          to point Novus at a file.
        </p>
      </>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 pb-8 text-center">
      <SunriseMark />
      {body}
      {isFolderPickerOpen && (
        <FolderPickerDialog
          onCancel={() => setFolderPickerOpen(false)}
          onSelect={(path) => {
            setFolderPickerOpen(false);
            void addProjectFromPath(path);
          }}
        />
      )}
    </div>
  );
}

export default function ChatMessages() {
  const { messages, thinking, threadID, lastTurn, history, retryReply, reloadHistory } =
    useChatSession();
  // `thinking` flips off on every text delta; isTurning spans the whole reply.
  const { isTurning, isTurningElsewhere } = useAIChat();
  const scrollRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const followRef = useRef(true);
  const lastScrollTop = useRef(0);
  const [showJump, setShowJump] = useState(false);
  const hasMessages = messages.length > 0;
  const lastMessage = messages.at(-1);
  const lastUserId = messages.findLast((m) => m.role === "user")?.id;

  function distanceFromBottom() {
    const el = scrollRef.current;
    return el ? el.scrollHeight - el.scrollTop - el.clientHeight : 0;
  }

  // Only scrolling up leaves follow mode, and reaching the bottom rejoins it.
  // Resizes and our own downward scrolls (including a smooth jump in
  // progress) never unpin you or summon the jump button.
  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const scrolledUp = el.scrollTop < lastScrollTop.current;
    lastScrollTop.current = el.scrollTop;

    const atBottom = distanceFromBottom() <= FOLLOW_THRESHOLD;
    if (atBottom) followRef.current = true;
    else if (scrolledUp) followRef.current = false;
    setShowJump(!followRef.current && !atBottom);
  }

  function scrollToBottom(behavior: ScrollBehavior = "auto") {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }

  // While following, stay pinned when the content or the viewport changes
  // size: late images, window resizes, the composer growing.
  useEffect(() => {
    const el = scrollRef.current;
    const list = listRef.current;
    if (!hasMessages || !el || !list) return;
    const observer = new ResizeObserver(() => {
      if (followRef.current) scrollToBottom();
    });
    observer.observe(el);
    observer.observe(list);
    return () => observer.disconnect();
  }, [hasMessages]);

  // Sending a message always brings you back to the latest reply.
  useLayoutEffect(() => {
    followRef.current = true;
    setShowJump(false);
    scrollToBottom();
  }, [lastUserId]);

  // Streamed text only scrolls the view if you were already at the bottom,
  // so scrolling up to read earlier output isn't interrupted.
  useLayoutEffect(() => {
    if (followRef.current) scrollToBottom();
    else setShowJump(true);
  }, [lastMessage?.text, thinking]);

  // One polite status region for the transcript. Streamed tokens aren't read
  // one by one; screen readers hear when a reply starts and ends, and the
  // result of each copy.
  const [announcement, setAnnouncement] = useState("");
  const [announcer] = useState<Announcer>(() => ({
    say: setAnnouncement,
    clear: (message) => setAnnouncement((current) => (current === message ? "" : current)),
  }));
  // Driven by the open chat's own turn record, so a reply is announced only
  // in the chat that started it, and switching chats never says "Reply ready".
  const announced = useRef<{ threadID?: string; turn?: string }>({});
  const turnKey = lastTurn && `${lastTurn.id}:${lastTurn.outcome}`;
  const turnOutcome = lastTurn?.outcome;
  useEffect(() => {
    const previous = announced.current;
    announced.current = { threadID, turn: turnKey };
    // A different chat was opened: its last turn is old news, and the
    // previous chat's status mustn't linger. Entering a chat whose reply is
    // still running says so once.
    if (previous.threadID !== threadID) {
      setAnnouncement(turnOutcome === "running" ? TURN_ANNOUNCEMENT.running : "");
      return;
    }
    if (!turnKey || !turnOutcome || previous.turn === turnKey) return;
    setAnnouncement(TURN_ANNOUNCEMENT[turnOutcome]);
  }, [threadID, turnKey, turnOutcome]);

  // Kept mounted in both branches so the region exists before it speaks.
  const status = (
    <p role="status" className="sr-only">
      {announcement}
    </p>
  );

  if (!hasMessages) {
    return (
      <AnnouncerContext.Provider value={announcer}>
        <div className="relative flex min-h-0 flex-1 flex-col">
          {status}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {/* An existing chat isn't empty until its history says so. Loads
                are local and quick, so loading shows nothing. */}
            {history === "failed" ? (
              <div className="flex flex-1 flex-col justify-center">
                <HistoryError partial={false} onRetry={reloadHistory} />
              </div>
            ) : history === "ready" ? (
              <EmptyState />
            ) : null}
          </div>
        </div>
      </AnnouncerContext.Provider>
    );
  }

  return (
    <AnnouncerContext.Provider value={announcer}>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {status}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="chat-messages-scrollbar min-h-0 flex-1 overflow-y-auto px-4 sm:px-6"
        >
          {history === "failed" && (
            <div className={CONTENT_COLUMN}>
              <HistoryError partial onRetry={reloadHistory} />
            </div>
          )}
          <ol
            ref={listRef}
            aria-label="Messages"
            className={cn(CONTENT_COLUMN, "my-0 flex list-none flex-col gap-6 px-0 pt-8 pb-6")}
          >
            {messages.map((message, index) => {
              const isUser = message.role === "user";
              const isLast = index === messages.length - 1;
              const replyRunning = isLast && (isTurning || thinking);
              const showWorking = isLast && (thinking || (isTurning && !message.text));
              // A settled reply with nothing to show would be an empty bubble.
              if (!isUser && !message.text && !message.status && !showWorking) {
                return null;
              }

              return (
                <li
                  key={message.id}
                  className={cn("flex", isUser ? "justify-end" : "justify-start")}
                >
                  <h2 className="sr-only">{isUser ? "You said" : "Novus said"}</h2>
                  {isUser ? (
                    <div className="max-w-[85%] whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl rounded-br-md bg-surface-active px-4 py-2.5 text-[15px] leading-[1.65] text-fg">
                      {message.text}
                    </div>
                  ) : (
                    <div className="group/reply min-w-0 flex-1">
                      <div className="chat-prose">
                        {message.text && (
                          <ReactMarkdown
                            components={markdownComponents}
                            remarkPlugins={[remarkGfm]}
                            rehypePlugins={rehypePlugins}
                            skipHtml
                          >
                            {message.text}
                          </ReactMarkdown>
                        )}
                        {showWorking && (
                          <div className={cn(message.text && "mt-3")}>
                            <Shimmer as="span" className="text-[13px]">
                              Working…
                            </Shimmer>
                          </div>
                        )}
                      </div>
                      {/* Outside .chat-prose so its paragraph styles don't apply. */}
                      {message.status && !replyRunning && (
                        <ReplyEnding
                          message={message}
                          canRetry={isLast && message.status === "error"}
                          retryBlocked={isTurning || isTurningElsewhere}
                          onRetry={() => {
                            // The button unmounts on retry; keep focus in the composer.
                            document.getElementById("composer-input")?.focus();
                            retryReply(message.id);
                          }}
                        />
                      )}
                      {message.text && !replyRunning && (
                        <ReplyActions text={message.text} />
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        {showJump && (
          <button
            type="button"
            onClick={() => {
              followRef.current = true;
              // The button unmounts once hidden; keep focus in the composer.
              document.getElementById("composer-input")?.focus();
              setShowJump(false);
              const reduceMotion = window.matchMedia(
                "(prefers-reduced-motion: reduce)",
              ).matches;
              scrollToBottom(reduceMotion ? "auto" : "smooth");
            }}
            className="absolute bottom-3 left-1/2 inline-flex h-8 -translate-x-1/2 items-center gap-1.5 rounded-full border border-line-strong bg-raised px-3 text-[12px] font-medium text-fg-secondary shadow-popover transition-colors hover:text-fg"
          >
            <ArrowDown aria-hidden className="size-3.5" />
            Jump to latest
          </button>
        )}
      </div>
    </AnnouncerContext.Provider>
  );
}
