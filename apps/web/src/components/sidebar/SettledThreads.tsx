import { useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "../../lib/utils";
import type { ThreadListRow } from "../../utils/trpc";
import { ThreadCard } from "./ThreadCard";

type SettledThreadsProps = {
  threads: ThreadListRow[];
  /** Called after a chat is opened (closes the narrow drawer). */
  onOpen?: () => void;
};

/** Settled chats, collapsed at the foot of the sidebar until opened. */
export function SettledThreads({ threads, onOpen }: SettledThreadsProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  if (threads.length === 0) return null;

  return (
    <section
      aria-label="Settled chats"
      className="flex max-h-1/2 shrink-0 flex-col border-t border-line p-2"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen(!open)}
        className="flex h-8 w-full shrink-0 items-center gap-1.5 rounded-lg px-3 text-left text-[12px] font-medium text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg focus-visible:-outline-offset-2"
      >
        <ChevronRight
          aria-hidden
          className={cn(
            "size-3.5 shrink-0 transition-transform",
            open && "rotate-90",
          )}
        />
        Settled
        <span className="ml-auto tabular-nums">{threads.length}</span>
      </button>
      {open && (
        <ul
          id={listId}
          className="chat-messages-scrollbar m-0 mt-0.5 flex min-h-0 list-none flex-col gap-0.5 overflow-y-auto p-0"
        >
          {threads.map((thread) => (
            <ThreadCard key={thread.id} thread={thread} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </section>
  );
}
