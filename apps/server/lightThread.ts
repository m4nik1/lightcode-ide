import { CodexAppServerClient } from "@lightcode/codex-protocol";
import type { ThreadStartResponse } from "@lightcode/codex-protocol";
import type { AIReasoningEffort } from "./aiModelConfig.ts";
import claudeDriver, {
  type ClaudeAccessMode,
  type ClaudeCollaborationMode,
} from "./claudeDriver.ts";
import { type Query, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";

const PLAN_MODE_INSTRUCTIONS = `<collaboration_mode>
# Collaboration Mode: Plan

Develop a complete implementation plan with the user.
Inspect the workspace using read-only operations only.
Do not edit files or run mutating commands until the collaboration mode changes.
</collaboration_mode>`;

export default class lightThread {
  codexInstance: CodexAppServerClient;
  claudeInstance: claudeDriver;
  thread: null | ThreadStartResponse;
  turnId: null | string;
  codexThreadId: null | string;
  claudeSessionId: null | string;
  activeClaudeQuery: null | Query;
  activeClaudeAbort: null | AbortController;
  title: string;
  constructor(
    codexInstance: CodexAppServerClient,
    claudeInstance: claudeDriver,
  ) {
    this.codexInstance = codexInstance;
    this.claudeInstance = claudeInstance;

    // TODO: Fix these damn null variables
    this.thread = null;
    this.codexThreadId = null;
    this.claudeSessionId = null;
    this.activeClaudeQuery = null;
    this.activeClaudeAbort = null;
    this.turnId = null;
    this.title = "Untitled Thread";
  }

  async createThread(
    path: string,
    access: "read-only" | "workspace-write" | "danger-full-access",
  ) {
    const codexInstance = this.codexInstance;
    if (codexInstance === null) {
      throw new Error("Harness is not available");
    }

    // The approval policy is about the full access dropdown that is shown
    this.thread = await codexInstance.startThread({
      cwd: path,
      sandbox: access,
      approvalPolicy: "never",
    });

    console.log("Started new thread: ", this.thread);

    this.codexThreadId = this.thread.thread.id;

    return this;
  }

  async stopTurn() {
    // Cancel an active Claude turn before checking Codex-only state
    if (this.activeClaudeQuery || this.activeClaudeAbort) {
      this.activeClaudeAbort?.abort();
      this.activeClaudeQuery?.close();
      return;
    }

    // The thread should stop here
    if (
      this.thread === null ||
      this.codexThreadId === null ||
      this.turnId === null ||
      this.codexInstance === null
    ) {
      throw new Error(
        "Thread has not been created or turn has not been started",
      );
    }

    const turnInterrupt = await this.codexInstance.interruptTurn({
      threadId: this.codexThreadId,
      turnId: this.turnId,
    });

    console.log("Turn interrupted: ", turnInterrupt);
  }

  async *sendCodexQueryStream(
    model: string,
    thinking: AIReasoningEffort,
    mode: "plan" | "build",
    query: string,
  ) {
    if (!this.thread || !this.codexThreadId) {
      throw new Error("Thread has not been created");
    }

    if (this.codexInstance == null) {
      throw new Error("Harness is not available");
    }

    // Legacy: will be removed in the future
    const modeInstructions = mode === "plan" ? PLAN_MODE_INSTRUCTIONS : "";

    try {
      for await (const event of this.codexInstance.streamTurn({
        threadId: this.codexThreadId,
        model: model,
        effort: thinking,
        input: [
          {
            type: "text",
            text: `${modeInstructions}\n\n${query}`,
            text_elements: [],
          },
        ],
      })) {
        // Remember the turn so stopTurn can interrupt it
        if (event.method == "turn/started") {
          this.turnId = event.params.turn.id;
        }
        console.log(event);
        yield event;
      }
    } finally {
      this.turnId = null;
    }
  }

  async *sendClaudeQueryStream(
    model: string,
    thinking: AIReasoningEffort,
    access: ClaudeAccessMode,
    mode: ClaudeCollaborationMode,
    query: string,
    cwd: string,
  ): AsyncGenerator<SDKMessage> {
    if (this.claudeInstance == null) {
      throw new Error("Harness is not available");
    }

    const abortController = new AbortController();
    const activeQuery = this.claudeInstance.streamTurn(
      query,
      this.claudeSessionId,
      cwd,
      model,
      access,
      mode,
      abortController,
    );
    this.activeClaudeQuery = activeQuery;
    this.activeClaudeAbort = abortController;

    try {
      for await (const event of activeQuery) {
        // Capture Claude's generated session ID on the first turn so later turns resume it
        if (
          !this.claudeSessionId &&
          "session_id" in event &&
          event.session_id
        ) {
          this.claudeSessionId = event.session_id;
        }
        yield event;
      }
    } catch (err) {
      if (abortController.signal.aborted) {
        return;
      }
      console.error("Error in sendClaudeQueryStream: ", err);
      throw err;
    } finally {
      this.activeClaudeQuery = null;
      this.activeClaudeAbort = null;
    }
  }

  getInstance() {
    return this.codexInstance;
  }
}
