import { atom } from 'jotai'
import { atomFamily } from 'jotai-family'
import type { ChatMessage } from '@/components/ChatView';
import { trpcClient } from '@/utils/trpc';

/** How the chat's latest reply went. "running" until its stream ends. */
export type TurnOutcome = "running" | "ready" | "stopped" | "failed";

/** Whether the chat's saved messages have arrived from the server. */
export type HistoryStatus = "loading" | "ready" | "failed";

export type ThreadState = {
    messages: ChatMessage[];
    thinking: boolean;
    model: string;
    /** The latest reply started in this chat, so only this chat announces it. */
    lastTurn?: { id: string; outcome: TurnOutcome };
    history: HistoryStatus;
}

const initialThreadState: ThreadState = {
  messages: [],
  thinking: false,
  model: 'gpt-6.1-Sol',
  history: 'loading',
}

type UpdateThread = (update: (state: ThreadState) => ThreadState) => void;

/**
 * Saved history first, then the messages sent here before it arrived.
 *
 * A message sent here may already be saved (a retried load runs after the
 * send reached the server). The server saves each message under the id the
 * client gave it, so a saved message whose id is shown here is the same
 * message: the local copy (with its live status) is kept and the saved one
 * dropped. Messages are matched only by id, never by text.
 */
export function mergeHistory(saved: ChatMessage[], local: ChatMessage[]): ChatMessage[] {
  if (local.length === 0) return saved;
  const localIDs = new Set(local.map((m) => m.id));
  return [...saved.filter((m) => !localIDs.has(m.id)), ...local];
}

// Per chat, across mounts: a load that's in flight, and loads that finished.
const historyInFlight = new Set<string>();
const historyLoaded = new Set<string>();

/** Fetches a chat's saved messages. A failure is recorded on the chat, and
 *  the next mount or reload tries again. */
async function loadHistory(threadID: string, update: UpdateThread) {
  if (historyInFlight.has(threadID)) return;
  historyInFlight.add(threadID);
  update((s) => (s.history === "loading" ? s : { ...s, history: "loading" }));

  try {
    const saved = await trpcClient.loadMessages.query({ threadID });
    historyLoaded.add(threadID);
    update((s) => ({
      ...s,
      history: "ready",
      messages: mergeHistory(saved, s.messages),
    }));
  } catch (cause) {
    console.error("Couldn't load the chat's messages", cause);
    update((s) => ({ ...s, history: "failed" }));
  } finally {
    historyInFlight.delete(threadID);
  }
}

// One state per chat, created when the chat is first opened or started.
// It persists as long as the same threadID is looked up.
export const threadAtom = atomFamily((threadID: string) => {
  const threadState = atom<ThreadState>(initialThreadState)

  threadState.onMount = (set) => {
    if (!historyLoaded.has(threadID)) void loadHistory(threadID, set);
  }

  return threadState;
});

/** Loads a chat's saved messages again, after a failed load. */
export const reloadHistoryAtom = atom(null, (_get, set, threadID: string) =>
  loadHistory(threadID, (update) => set(threadAtom(threadID), update)),
);

// Read-only fallback when no thread is selected
const noThreadState: ThreadState = { ...initialThreadState, history: 'ready' }
export const noThreadAtom = atom(() => noThreadState)
