import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { query, type Query } from "@anthropic-ai/claude-agent-sdk";

export type ClaudeAccessMode =
  | "read-only"
  | "workspace-write"
  | "danger-full-access";

export type ClaudeCollaborationMode = "build" | "plan";

const READ_ONLY_DISALLOWED_TOOLS = [
  "Edit",
  "Write",
  "NotebookEdit",
  "Bash",
  "PowerShell",
];

// Prefer the user's installed CLI. Search PATH plus common install folders,
// since GUI-launched Electron apps often get a minimal PATH.
function findClaudeExecutable(): string | undefined {
  if (process.env.CLAUDE_CODE_PATH) return process.env.CLAUDE_CODE_PATH;

  const bin = process.platform === "win32" ? "claude.exe" : "claude";
  const dirs = [
    ...(process.env.PATH ?? "").split(path.delimiter).filter(Boolean),
    path.join(os.homedir(), ".local", "bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
  ];

  const found = dirs
    .map((dir) => path.join(dir, bin))
    .find((p) => fs.statSync(p, { throwIfNoEntry: false })?.isFile());

  return found;
}

export default class claudeDriver {
  buildClaudeOptions(
    model: string,
    cwdPath: string,
    sessionId: string | null,
    access: ClaudeAccessMode,
    mode: ClaudeCollaborationMode,
    abortController?: AbortController,
  ) {
    const executable = findClaudeExecutable();
    const isReadOnly = mode === "plan" || access === "read-only";
    const permissionOptions = isReadOnly
      ? {
          permissionMode:
            mode === "plan" ? ("plan" as const) : ("dontAsk" as const),
          disallowedTools: READ_ONLY_DISALLOWED_TOOLS,
        }
      : access === "danger-full-access"
        ? {
            permissionMode: "bypassPermissions" as const,
            allowDangerouslySkipPermissions: true,
          }
        : {
            permissionMode: "acceptEdits" as const,
          };

    return {
      cwd: cwdPath,
      // Omit override when discovery fails so the SDK can resolve its bundled binary
      // TODO: Remove the ... objects that append stuff to this
      ...(executable ? { pathToClaudeCodeExecutable: executable } : {}),
      // First turn lets Claude create a session; later turns resume it
      ...(sessionId ? { resume: sessionId } : {}),
      ...(abortController ? { abortController } : {}),
      allowedTools: ["Read", "Glob", "Grep"],
      model: model,
      ...permissionOptions,
      includePartialMessages: true,
    };
  }

  streamTurn(
    prompt: string,
    sessionId: string | null,
    path: string,
    model: string,
    access: ClaudeAccessMode,
    mode: ClaudeCollaborationMode,
    abortController?: AbortController,
  ): Query {
    return query({
      prompt,
      options: this.buildClaudeOptions(
        model,
        path,
        sessionId,
        access,
        mode,
        abortController,
      ),
    });
  }
}
