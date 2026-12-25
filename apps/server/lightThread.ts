import { CodexAppServerClient } from '@lightcode/codex-protocol'
import type { AIReasoningEffort } from './aiModelConfig.ts'
import claudeDriver, { type AccessMode, type CollaborationMode } from "./claudeDriver.ts";
import type { Query, SDKMessage, SDKResultMessage } from '@anthropic-ai/claude-agent-sdk';
import type { ServerNotification, TurnStartParams } from '@lightcode/codex-protocol';

type SandboxPolicy = NonNullable<TurnStartParams["sandboxPolicy"]>;

// The composer's access setting as a Codex sandbox for one turn.
function sandboxPolicyFor(access: AccessMode, cwd: string): SandboxPolicy {
  switch (access) {
    case "read-only":
      return { type: "readOnly", networkAccess: false };
    case "workspace-write":
      return {
        type: "workspaceWrite",
        writableRoots: [cwd],
        networkAccess: false,
        excludeTmpdirEnvVar: false,
        excludeSlashTmp: false,
      };
    case "danger-full-access":
      return { type: "dangerFullAccess" };
  }
}

const PLAN_MODE_INSTRUCTIONS = `<collaboration_mode>
# Collaboration Mode: Plan

Develop a complete implementation plan with the user.
Inspect the workspace using read-only operations only.
Do not edit files or run mutating commands until the collaboration mode changes.
</collaboration_mode>`;

/**
 * The final event of every turn, for either provider, so the client can tell
 * a finished reply from a failed or interrupted one. `error` is the
 * provider's own message, when it gave one.
 */
export type TurnEnd = {
  type: "turn_end";
  status: "completed" | "failed" | "interrupted";
  error?: string;
};

const ENDED_EARLY = "The reply ended before it finished.";

// A Claude result as a turn outcome. A "success" result can still carry
// is_error (an API error reported as the reply), so both are checked.
function claudeTurnEnd(result: SDKResultMessage): TurnEnd {
  if (result.subtype === "success") {
    return result.is_error
      ? { type: "turn_end", status: "failed", error: result.result || undefined }
      : { type: "turn_end", status: "completed" };
  }

  const reasons: Record<typeof result.subtype, string | undefined> = {
    error_max_turns: "It reached the turn limit.",
    error_max_budget_usd: "It reached the spending limit.",
    error_max_structured_output_retries: undefined,
    error_during_execution: undefined,
  };
  const error = result.errors.filter(Boolean).join(" ") || reasons[result.subtype];
  return { type: "turn_end", status: "failed", ...(error ? { error } : {}) };
}

/**
 * One Novus chat. Each provider keeps its own session here, created the first
 * time that provider is used in the chat, so the chat can switch between GPT
 * and Claude models. The two sessions don't share history: a provider joining
 * mid-chat starts without the earlier conversation.
 */
export default class lightThread {
  codexInstance: CodexAppServerClient;
  claudeInstance: claudeDriver;
  /** The Codex thread for this chat, once a GPT model has been used. */
  codexThreadID: string | null = null;
  /** The running Codex turn, so stopTurn can interrupt it. */
  turnId: string | null = null;
  /** The Claude session for this chat, once a Claude model has been used. */
  claudeSessionID: string | null = null;
  title: string;
  /** The running Claude turn, so stopTurn can cancel it. */
  claudeAbort: AbortController | null = null;
  claudeQuery: Query | null = null;
  constructor(codexInstance: CodexAppServerClient,  claudeInstance: claudeDriver) {
    this.codexInstance = codexInstance;
    this.claudeInstance = claudeInstance;
    this.title = "Untitled Thread"
  }

  // Starts this chat's Codex thread on its first GPT turn.
  private async ensureCodexThread(path: string, access: AccessMode): Promise<string> {
    if (this.codexThreadID) return this.codexThreadID;

    if (this.codexInstance === null) {
      throw new Error("Harness is not available");
    }

    // The approval policy is about the full access dropdown that is shown
    const started = await this.codexInstance.startThread({
      cwd: path,
      sandbox: access,
      approvalPolicy: "never",
    });

    console.log("Started new thread: ", started)

    this.codexThreadID = started.thread.id;
    return this.codexThreadID;
  }

  async stopTurn() {
    // A Claude turn stops by aborting its query
    if (this.claudeAbort) {
      this.claudeAbort.abort();
      this.claudeQuery?.close();
      return;
    }

    if(this.codexThreadID === null || this.turnId === null || this.codexInstance === null) {
      throw new Error("Thread has not been created or turn has not been started")
    }

    const turnInterrupt = await this.codexInstance.interruptTurn({
      threadId: this.codexThreadID,
      turnId: this.turnId
    })

    console.log("Turn interrupted: ", turnInterrupt);
  }

  async *sendCodexQueryStream(
    model: string,
    thinking: AIReasoningEffort,
    mode: "plan" | "build",
    query: string,
    access: AccessMode,
    cwd: string,
  ): AsyncGenerator<ServerNotification | TurnEnd> {
    if(this.codexInstance == null) {
      throw new Error("Harness is not available");
    }

    const threadId = await this.ensureCodexThread(cwd, access);

    // Legacy: will be removed in the future
    const modeInstructions = mode === "plan" ? PLAN_MODE_INSTRUCTIONS : "";

    let end: TurnEnd | null = null;
    // A non-retried error notification, in case the completed turn omits it
    let lastError: string | undefined;

    try {
      for await (const event of this.codexInstance.streamTurn({
        threadId,
        model: model,
        effort: thinking,
        // Apply the composer's access setting on every turn, not only the first
        sandboxPolicy: sandboxPolicyFor(access, cwd),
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
        if (event.method == "error" && !event.params.willRetry) {
          lastError = event.params.error.message;
        }
        if (event.method == "turn/completed") {
          const { status, error } = event.params.turn;
          if (status === "completed" || status === "interrupted") {
            end = { type: "turn_end", status };
          } else {
            // "failed", or a turn that claims to be done while still in progress
            const message = error?.message ?? lastError;
            end = { type: "turn_end", status: "failed", ...(message ? { error: message } : {}) };
          }
        }
        console.log(event)
        yield event;
      }
    } finally {
      this.turnId = null;
    }

    yield end ?? { type: "turn_end", status: "failed", error: lastError ?? ENDED_EARLY };
  }

  async *sendClaudeQueryStream(
    model: string,
    thinking: AIReasoningEffort,
    access: AccessMode,
    mode: CollaborationMode,
    query: string,
    cwd: string,
  ) : AsyncGenerator<SDKMessage | TurnEnd> {
    if(this.claudeInstance == null) {
      throw new Error("Harness is not available");
    }

    const abort = new AbortController();
    this.claudeAbort = abort;
    let end: TurnEnd | null = null;
    try {
      // No session yet (a new chat, or one that has only used GPT so far)
      // lets Claude start one; later turns resume it
      this.claudeQuery = this.claudeInstance.streamTurn(
        query,
        this.claudeSessionID,
        cwd,
        model,
        access,
        mode,
        thinking,
        abort,
      );
      for await (const event of this.claudeQuery) {
        // Capture Claude's generated session ID on the first turn so later turns resume it
        if (!this.claudeSessionID && "session_id" in event && event.session_id) {
          this.claudeSessionID = event.session_id;
        }
        if (event.type === "result") {
          end = claudeTurnEnd(event);
        }
        yield event;
      }
    } catch(err) {
      // Stopping on purpose ends the stream quietly
      if (!abort.signal.aborted) {
        console.error("Error in sendClaudeQueryStream: ", err)
        throw err
      }
    } finally {
      this.claudeAbort = null;
      this.claudeQuery = null;
    }

    // A stop wins over whatever the aborted query reported last
    if (abort.signal.aborted) {
      yield { type: "turn_end", status: "interrupted" };
      return;
    }

    yield end ?? { type: "turn_end", status: "failed", error: ENDED_EARLY };
  }

  getInstance() {
    return this.codexInstance;
  }
}
