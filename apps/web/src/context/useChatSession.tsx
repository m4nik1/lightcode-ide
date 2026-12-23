/*
  Manages the chat sessions for the selected thread
  Also passes thinking traces to the chatView/messages
*/

import { useRef } from "react";
import { useAIChat } from "./useAIChat";
import { trpcClient } from "@/utils/trpc";
import { useThreads } from "./useThreads";
import { queryClient } from "../utils/trpc";
import {
  noThreadAtom,
  reloadHistoryAtom,
  threadAtom,
  type ThreadState,
  type TurnOutcome,
} from "@/lib/threadAtoms";
import { useAtomValue, useStore } from "jotai";

type Mode = "build" | "plan";

// Causes shown under a failed reply, in plain words with the likely fix.
const START_FAILED =
  "The reply couldn't start. Check that the Novus server is running.";
const STREAM_FAILED =
  "The reply didn't finish. Check that the Novus server is running.";
const REPLY_FAILED = "The model couldn't finish this reply. Try again.";

// Why a message couldn't be sent at all. sendQuery rejects with these, so the
// composer can show them and give the draft back.
const NO_PROJECT = "Add a project folder to start a chat.";
const CHAT_START_FAILED =
  "Couldn't start a chat. Check that the Novus server is running.";

const CHAT_STARTING = "Your chat is still starting. Try again in a moment.";

// Longest provider error shown under a failed reply; the full text is logged.
const PROVIDER_ERROR_MAX = 160;

/** A provider error as a short, single-line cause for a failed reply. */
function replyFailedCause(providerError: string | undefined): string {
  const line = providerError?.replace(/\s+/g, " ").trim().replace(/[.:]+$/, "");
  if (!line) return REPLY_FAILED;
  const short =
    line.length > PROVIDER_ERROR_MAX
      ? `${line.slice(0, PROVIDER_ERROR_MAX - 1).trimEnd()}…`
      : line;
  return `The model couldn't finish this reply: ${short}. Try again.`;
}

/** The server's last event for a turn, for either provider. */
type TurnEnd = {
  type: "turn_end";
  status: "completed" | "failed" | "interrupted";
  error?: string;
};

function isTurnEnd(chunk: unknown): chunk is TurnEnd {
  if (typeof chunk !== "object" || chunk === null) return false;
  const { type, status } = chunk as { type?: unknown; status?: unknown };
  return (
    type === "turn_end" &&
    (status === "completed" || status === "failed" || status === "interrupted")
  );
}

/** A Claude streaming delta. The shared AIEvent type only describes Codex. */
type ClaudeDelta = {
  type: "stream_event";
  event: {
    type: "content_block_delta";
    delta: { type: string; text?: string };
  };
};

function isClaudeDelta(chunk: unknown): chunk is ClaudeDelta {
  if (typeof chunk !== "object" || chunk === null) return false;
  const { type, event } = chunk as { type?: unknown; event?: unknown };
  if (type !== "stream_event" || typeof event !== "object" || event === null) {
    return false;
  }
  const { type: eventType, delta } = event as { type?: unknown; delta?: unknown };
  return (
    eventType === "content_block_delta" &&
    typeof delta === "object" &&
    delta !== null &&
    typeof (delta as { type?: unknown }).type === "string"
  );
}

/** Settles the reply's placeholder once its turn is over. A finished reply
 *  with no text is dropped, so no empty bubble is left behind. */
function settleReply(
  state: ThreadState,
  assistantMessageID: string,
  turnID: string,
  outcome: Exclude<TurnOutcome, "running">,
  error: string | null,
): ThreadState {
  return {
    ...state,
    thinking: false,
    lastTurn: { id: turnID, outcome },
    messages: state.messages.flatMap((m) => {
      if (m.id !== assistantMessageID) return [m];
      if (outcome === "stopped") return [{ ...m, status: "stopped" as const }];
      if (outcome === "failed") {
        return [{ ...m, status: "error" as const, error: error ?? STREAM_FAILED }];
      }
      return m.text ? [m] : [];
    }),
  };
}

export function useChatSession() {
  const store = useStore();
  // A first chat is being created, so a second send can't create another.
  const isPreparingRef = useRef(false);
  const { model, access, startTurn, endTurn, isTurning, isTurningElsewhere } =
    useAIChat();
  const { currentThread, setThread, newThread } = useThreads();

  const threadID = currentThread?.id;
  const { messages, thinking, lastTurn, history } = useAtomValue(
    threadID ? threadAtom(threadID) : noThreadAtom,
  );

  /** Fetches the open chat's saved messages again after a failed load. */
  function reloadHistory() {
    if (threadID) void store.set(reloadHistoryAtom, threadID);
  }

  /**
   * Sends a message in the open chat, starting a chat in the first project if
   * none is open.
   *
   * Rejects, with an Error whose message is short user-facing copy, only when
   * the message never reached the transcript: there is no project, or the chat
   * couldn't be created. Once the message is in the transcript, every failure
   * shows there (with "Try again") and this resolves.
   *
   * `userMessageID` resends a failed reply's prompt under its first id; the
   * server then reuses the copy the failed attempt saved instead of storing
   * it twice. The reply always gets a fresh id.
   */
  async function sendQuery(
    value: string,
    mode: Mode,
    { userMessageID = crypto.randomUUID() }: { userMessageID?: string } = {},
  ): Promise<void> {
    const text = value.trim();
    if (!text) return;
    // Rejects rather than returning, so the composer gives the draft back.
    if (isPreparingRef.current) throw new Error(CHAT_STARTING);

    // No chat selected yet: start one in the first project instead of dropping the message
    let thread = currentThread;
    if (!thread) {
      isPreparingRef.current = true;
      try {
        const projects = await queryClient.fetchQuery({
          queryKey: ["projects"],
          queryFn: () => trpcClient.getProjects.query(),
        });
        const project = projects[0];
        if (!project?.path) throw new Error(NO_PROJECT);
        thread = await newThread(project.id, project.path);
      } catch (cause) {
        if (cause instanceof Error && cause.message === NO_PROJECT) throw cause;
        console.error("Couldn't create the chat", cause);
        throw new Error(CHAT_START_FAILED);
      } finally {
        isPreparingRef.current = false;
      }
    }

    const threadID = thread.id;

    const assistantMessageID = crypto.randomUUID();

    function appendReply(responseText: string) {
      store.set(threadAtom(threadID), (s) => ({
        ...s,
        thinking: false,
        messages: s.messages.map((m) =>
          m.id == assistantMessageID ? { ...m, text: m.text + responseText } : m,
        ),
      }));
    }

    function markThinking() {
      store.set(threadAtom(threadID), (s) =>
        s.thinking ? s : { ...s, thinking: true },
      );
    }

    // Claimed in the same tick as the placeholder, so the two render together.
    // Nothing between here and endTurn below throws: every failure from now on
    // is caught and shown inline, so the turn is always released.
    const turnID = startTurn(threadID);

    // If the chat's history is still loading, it lands ahead of these.
    store.set(threadAtom(threadID), (s) => ({
      ...s,
      lastTurn: { id: turnID, outcome: "running" },
      messages: [
        ...s.messages,
        { id: userMessageID, text, role: "user", mode },
        { id: assistantMessageID, text: "", role: "assistant" },
      ],
    }));

    let streamError: string | null = null;
    let streamStarted = false;
    let turnEnd: TurnEnd | null = null;

    try {
      const streamChat = await trpcClient.queryAI.query({
        threadID,
        message: text,
        model: model,
        mode,
        access,
        userMessageId: userMessageID,
        assistantMessageId: assistantMessageID,
      });
      streamStarted = true;

      const isCodex = model.model.includes("gpt");
      let markedRunning = false;

      for await (const chunk of streamChat as AsyncIterable<unknown>) {
        // The server has marked the thread running by the first event, for
        // either provider; this starts the sidebar's running indicator.
        if (!markedRunning) {
          markedRunning = true;
          void queryClient.invalidateQueries({ queryKey: ["threads"] });
        }

        if (isTurnEnd(chunk)) {
          turnEnd = chunk;
        } else if (isCodex) {
          const event = chunk as { method?: string; params?: { delta?: unknown } };
          if (event.method == "item/agentMessage/delta") {
            if (typeof event.params?.delta === "string") {
              appendReply(event.params.delta);
            }
          } else if (event.method != "turn/completed") {
            markThinking();
          }
        } else if (isClaudeDelta(chunk)) {
          const { delta } = chunk.event;
          if (delta.type === "text_delta" && typeof delta.text === "string") {
            appendReply(delta.text);
          } else if (
            delta.type === "thinking_delta" ||
            delta.type === "input_json_delta"
          ) {
            markThinking();
          }
        }
      }

      // A stream that ends without saying how the turn went didn't finish.
      if (!turnEnd) streamError = STREAM_FAILED;
    } catch (cause) {
      console.error("The reply failed", cause);
      streamError = streamStarted ? STREAM_FAILED : START_FAILED;
    }

    // Releases the turn only if this stream still owns it.
    const { stopped } = endTurn(turnID);

    // The turn's own outcome decides how the reply settles. After a Stop, a
    // stream error or a failure is the cancel surfacing, so it reads as
    // stopped; a turn that completed anyway reads as ready.
    let outcome: Exclude<TurnOutcome, "running">;
    let error: string | null = null;
    if (turnEnd?.status === "completed") {
      outcome = "ready";
    } else if (turnEnd?.status === "interrupted" || stopped) {
      outcome = "stopped";
    } else if (turnEnd?.status === "failed") {
      if (turnEnd.error) console.error("The model reported an error", turnEnd.error);
      outcome = "failed";
      error = replyFailedCause(turnEnd.error);
    } else {
      outcome = "failed";
      error = streamError ?? STREAM_FAILED;
    }

    store.set(threadAtom(threadID), (s) =>
      settleReply(s, assistantMessageID, turnID, outcome, error),
    );
    void queryClient.invalidateQueries({ queryKey: ["threads"] });

    // The server likely isn't reachable, or the turn produced nothing worth
    // titling, so don't ask it for a title.
    if (outcome === "failed") return;

    try {
      // Get the new thread title
      const title = await trpcClient.getThreadTitle.mutate({
        threadID,
      });

      // Only update the title if one was generated and the user is still on this thread
      if (title) {
        setThread((current) =>
          current?.id == threadID && current.title != title
            ? { ...current, title }
            : current,
        );
      }
    } catch (cause) {
      console.error("Couldn't title the chat", cause);
    } finally {
      // Lets the thread list know its out of date, even if titling failed
      await queryClient.invalidateQueries({
        queryKey: ["threads"],
      });
    }
  }

  /** Sends a failed reply's message again: the failed pair is removed first,
   *  so the transcript reads as if it had worked the first time. If it can't
   *  be sent at all, the pair comes back with the new cause. */
  function retryReply(assistantMessageID: string) {
    if (!threadID || isTurning || isTurningElsewhere) return;
    const retryThreadID = threadID;

    const current = store.get(threadAtom(retryThreadID)).messages;
    const index = current.findIndex((m) => m.id === assistantMessageID);
    const userMessage = index > 0 ? current[index - 1] : undefined;
    const failedReply = current[index];
    if (!userMessage || userMessage.role !== "user" || !failedReply) return;

    store.set(threadAtom(retryThreadID), (s) => ({
      ...s,
      messages: s.messages.filter(
        (m) => m.id !== assistantMessageID && m.id !== userMessage.id,
      ),
    }));
    sendQuery(userMessage.text, userMessage.mode ?? "build", {
      userMessageID: userMessage.id,
    }).catch(
      (cause: unknown) => {
        const message =
          cause instanceof Error && cause.message ? cause.message : START_FAILED;
        store.set(threadAtom(retryThreadID), (s) => ({
          ...s,
          lastTurn: { id: crypto.randomUUID(), outcome: "failed" },
          messages: [
            ...s.messages,
            userMessage,
            { ...failedReply, status: "error", error: message },
          ],
        }));
      },
    );
  }

  return {
    sendQuery,
    retryReply,
    reloadHistory,
    messages,
    thinking,
    threadID,
    lastTurn,
    history,
  };
}
