import lightThread, { type TurnEnd } from "./lightThread.ts";
import {
  getProjectByThreadID,
  getThreadByID,
  loadMessagesFromThread,
  nextMessageSequence,
  storeMessage,
  renameThread,
  deleteThread,
  updateThreadType,
  getMessageByID,
  updateMessageModel,
} from "./database/lightQueries.ts";
import { CodexAppServerClient } from "@lightcode/codex-protocol";
import { TRPCError } from "@trpc/server";
import type { lightHarness } from "./types.ts";
import type { ServerNotification } from "@lightcode/codex-protocol";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import {
  TITLE_MODEL_ID,
  type AIModelId,
  type AIReasoningEffort,
} from "./aiModelConfig.ts";

type AIMessage = {
  threadID: string;
  projectID?: string;
  message: string;
  model: {
    model: AIModelId;
    thinking: AIReasoningEffort;
  };
  access: "read-only" | "workspace-write" | "danger-full-access";
  mode: "build" | "plan";
  // Ids the client gave the prompt and its reply, so a reloaded history can
  // be matched to the copies it already shows. A resent prompt keeps its id,
  // so the row its failed attempt saved is reused. Older clients send none.
  userMessageId?: string;
  assistantMessageId?: string;
};

export class ThreadService {
  recentThreads: lightThread[];
  threads: Map<string, lightThread>;
  // Threads with a turn in flight: claimed on sendMessage's first step, before
  // any provider work (a Codex turn has no turn id to stop for a while), and
  // released in its finally. Also reported to the sidebar as `running`.
  runningThreadIDs: Set<string>;
  harnessDriver: lightHarness;
  constructor(AIDriver: lightHarness) {
    this.recentThreads = [];
    this.threads = new Map();
    this.runningThreadIDs = new Set();
    this.harnessDriver = AIDriver;
  }

  async stopTurn(threadID: string) {
    console.log("Interrupting turn");

    const runningThread = this.threads.get(threadID);

    if (!runningThread) {
      throw new Error(`No active thread found for ${threadID}`);
    }

    await runningThread.stopTurn();
  }

  async *sendMessage(
    input: AIMessage,
  ): AsyncGenerator<ServerNotification | SDKMessage | TurnEnd> {
    // One turn per thread; claim it before any async work so overlapping
    // requests can't store a message or clear another turn's running state
    if (this.runningThreadIDs.has(input.threadID)) {
      throw new Error(`Thread ${input.threadID} already has a turn running`);
    }

    this.runningThreadIDs.add(input.threadID);

    try {
      const project = getProjectByThreadID(input.threadID);
      if (!project) {
        throw new Error(`No project found for thread ${input.threadID}`);
      }

      const isCodex = input.model.model.includes("gpt");

      // Check the ids before anything changes or a provider runs, so a
      // replayed or mismatched request fails without side effects.
      const userMessageID = input.userMessageId ?? crypto.randomUUID();
      const saved = getMessageByID(userMessageID);
      if (
        saved &&
        (saved.thread_id !== input.threadID ||
          saved.role?.toLowerCase() !== "user" ||
          saved.text !== input.message)
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This message id is already used by a different message.",
        });
      }
      if (input.assistantMessageId && getMessageByID(input.assistantMessageId)) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "This reply was already saved.",
        });
      }

      // The cached chat holds a session per provider and starts each one on
      // its first turn, so switching models mid-chat works in either direction
      let findThread = this.threads.get(input.threadID);
      if (!findThread) {
        console.log("A thread does not exist making a new one...");
        findThread = new lightThread(
          this.harnessDriver.codex.getInstance(),
          this.harnessDriver.claude,
        );
        this.threads.set(input.threadID, findThread);
        this.recentThreads.push(findThread);
      }

      // The chat's provider follows the latest model used. The sidebar's
      // model comes from the latest stored message, which is this one.
      updateThreadType.get(isCodex ? "codex" : "claude", input.threadID);

      // A resent prompt keeps its id: if its failed attempt saved it, reuse
      // that row (with the model now used) instead of saving a second copy.
      if (saved) {
        updateMessageModel(saved.id, input.model.model, input.model.thinking);
      } else {
        storeMessage.get(
          userMessageID,
          input.threadID,
          input.message,
          input.model.model,
          input.model.thinking,
          "user",
          nextMessageSequence(input.threadID),
        );
      }

      // The reply is saved under the client's id, so it matches the bubble
      // the client streamed it into. Used once; any later save gets its own.
      let replyID = input.assistantMessageId;
      const saveReply = (text: string) => {
        storeMessage.get(
          replyID ?? crypto.randomUUID(),
          input.threadID,
          text,
          input.model.model,
          input.model.thinking,
          "assistant",
          nextMessageSequence(input.threadID),
        );
        replyID = undefined;
      };

      console.log(
        `Sending message to ${input.model.model} with ${input.model.thinking}`,
      );
      if (isCodex) {
        // Final answers are held until the turn ends and saved only if it
        // completed, so a failed or stopped turn leaves no reply behind
        // (matching Claude, which saves only a successful result). They are
        // saved as one reply, like the single bubble the client shows.
        const finalAnswers: string[] = [];
        for await (const event of findThread.sendCodexQueryStream(
          input.model.model,
          input.model.thinking,
          input.mode,
          input.message,
          input.access,
          project.path,
        )) {
          if (
            "method" in event &&
            event.method == "item/completed" &&
            event.params.item.type === "agentMessage" &&
            event.params.item.phase == "final_answer"
          ) {
            finalAnswers.push(event.params.item.text);
          }
          if (
            "type" in event &&
            event.type === "turn_end" &&
            event.status === "completed" &&
            finalAnswers.length > 0
          ) {
            saveReply(finalAnswers.join("\n\n"));
          }
          yield event;
        }
      } else {
        // Held until the turn ends, like Codex above: a stop can still land
        // after Claude reports its result, and a stopped turn saves no reply.
        let finalAnswer = "";
        for await (const event of findThread.sendClaudeQueryStream(
          input.model.model,
          input.model.thinking,
          input.access,
          input.mode,
          input.message,
          project.path,
        )) {
          // Only a successful result is the reply; error results settle the
          // turn as failed through the turn_end event instead
          if (
            event.type === "result" &&
            event.subtype === "success" &&
            !event.is_error
          ) {
            finalAnswer = event.result;
          }
          if (
            event.type === "turn_end" &&
            event.status === "completed" &&
            finalAnswer
          ) {
            saveReply(finalAnswer);
          }
          console.log("claude event: ", event);
          yield event;
        }
      }
    } finally {
      this.runningThreadIDs.delete(input.threadID);
    }
  }

  async deleteThread(threadID: string) {
    // Deleting mid-reply would drop the chat's only stop handle and leave the
    // turn running. While it starts up there may be nothing to stop yet, so
    // refuse until the turn ends rather than try. No await comes before the
    // removal, so a turn can't start between this check and the delete.
    if (this.runningThreadIDs.has(threadID)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Stop the reply before deleting this chat.",
      });
    }

    const thread = this.threads.get(threadID);
    if (thread) {
      this.threads.delete(threadID);
      this.recentThreads = this.recentThreads.filter((t) => t !== thread);
    }

    // Removes the thread and its messages in one transaction
    deleteThread(threadID);
  }

  async generateTitle(threadID: string): Promise<string> {
    const existing = getThreadByID(threadID);
    if (existing && existing.name && existing.name !== "Untitled chat") {
      return existing.name;
    }

    // Get the first message from the thread
    const messages = loadMessagesFromThread(threadID);
    const firstMessage = messages.find(
      (message) => message.role === "user",
    )?.text;

    if (!firstMessage) {
      throw new Error("No user message found in the thread");
    }

    let title = "";

    const runningThread = await this.harnessDriver.codex
      .getInstance()
      .startThread({ ephemeral: true });

    for await (const event of this.harnessDriver.codex
      .getInstance()
      .streamTurn({
        threadId: runningThread.thread.id,
        model: TITLE_MODEL_ID,
        effort: "low",
        input: [
          {
            type: "text",
            text: `Generate a short title only for this user message:\n${firstMessage}`,
            text_elements: [],
          },
        ],
      })) {
      if (
        event.method === "item/completed" &&
        event.params.item.type === "agentMessage"
      ) {
        title = event.params.item.text.trim();
      }
    }

    if (title !== "" && title !== "Untitled chat") {
      renameThread.get(title, threadID);
    }

    // The turn is completed here
    return title;
  }
}
