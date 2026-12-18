import { createContext, useRef, useState, useContext, type ReactNode } from "react";
import { trpcClient } from "../utils/trpc";
import type { AIModelId, AIReasoningEffort } from "../lib/aiModelConfig";
import { useThreads } from "./useThreads";

type AccessMode = "read-only" | "workspace-write" | "danger-full-access";

type AIContext = {
  model: AIModel;
  modelSet: (model: AIModelId, thinking: AIReasoningEffort) => void;
  access: AccessMode;
  accessSet: (access: AccessMode) => void;
  /** A reply is running in the chat that's open. */
  isTurning: boolean;
  /** A reply is running in a different chat. */
  isTurningElsewhere: boolean;
  /** The chat whose reply this window is running, from the moment it's sent
   *  (before the server reports it running), or null. */
  turningThreadID: string | null;
  /** Stop was pressed and the running reply hasn't ended yet. */
  isStopping: boolean;
  /** Claims the running reply for a chat and returns the turn's id. */
  startTurn: (threadID: string) => string;
  /**
   * Releases a turn, but only if it still owns the running reply, so a late
   * cleanup from an older stream can't clear a newer one. Reports whether
   * the user stopped it.
   */
  endTurn: (turnID: string) => { stopped: boolean };
  /** Asks the server to stop the running reply. It keeps ownership until
   *  its stream actually ends. */
  stopTurn: () => void;
};

type Turn = { id: string; threadID: string; stopping: boolean };

type AIModel = {
  model: AIModelId;
  thinking: AIReasoningEffort;
};

const aiContext = createContext<AIContext | undefined>(undefined);

export function AiChatProvider({ children }: { children: ReactNode }) {
  const { currentThread } = useThreads();
  // Tracks which chat owns the running reply, so Stop always targets it
  // even after switching to another chat. The ref is read synchronously by
  // stream cleanup; the state drives rendering.
  const turnRef = useRef<Turn | null>(null);
  const [turn, setTurnState] = useState<Turn | null>(null);
  // Turns the user asked to stop, so their end reads as "stopped", not failed.
  const stoppedTurns = useRef(new Set<string>());
  const isTurning = turn !== null && turn.threadID === currentThread?.id;
  const isTurningElsewhere = turn !== null && !isTurning;
  const isStopping = turn?.stopping ?? false;
  const turningThreadID = turn?.threadID ?? null;

  function commitTurn(next: Turn | null) {
    turnRef.current = next;
    setTurnState(next);
  }

  const [model, setModel] = useState<AIModel>({
    model: "gpt-6-luna",
    thinking: "low",
  });
  const [access, setAccess] = useState<AccessMode>("workspace-write");

  function startTurn(threadID: string) {
    const id = crypto.randomUUID();
    commitTurn({ id, threadID, stopping: false });
    return id;
  }

  function endTurn(turnID: string) {
    const stopped = stoppedTurns.current.delete(turnID);
    if (turnRef.current?.id === turnID) commitTurn(null);
    return { stopped };
  }

  function stopTurn() {
    const current = turnRef.current;
    if (!current || current.stopping) return;

    stoppedTurns.current.add(current.id);
    commitTurn({ ...current, stopping: true });

    trpcClient.stopTurn
      .query({ threadID: current.threadID })
      .catch((error: unknown) => {
        console.error("Couldn't stop the reply", error);
        // Let the user try again; if the stream still ends, it counts as failed.
        stoppedTurns.current.delete(current.id);
        if (turnRef.current?.id === current.id) {
          commitTurn({ ...turnRef.current, stopping: false });
        }
      });
  }

  function modelSet(model: AIModelId, thinking: AIReasoningEffort) {
    setModel({ model, thinking });
  }

  function accessSet(access: AccessMode) {
    setAccess(access);
  }

  return (
    <aiContext.Provider
      value={{
        model,
        modelSet,
        access,
        accessSet,
        isTurning,
        isTurningElsewhere,
        turningThreadID,
        isStopping,
        startTurn,
        endTurn,
        stopTurn,
      }}
    >
      {children}
    </aiContext.Provider>
  );
}

export function useAIChat() {
  const context = useContext(aiContext);

  if (!context) {
    throw new Error("useAIChat must be used within an AiChatProvider!");
  }

  return context;
}
