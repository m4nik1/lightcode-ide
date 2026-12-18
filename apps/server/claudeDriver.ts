import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";

// Prefer the user's installed CLI. Search PATH plus common install folders,
// since GUI-launched Electron apps often get a minimal PATH.
function findClaudeExecutable(): string {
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

  return found ?? "claude";
}

export default class claudeDriver {
  buildClaudeOptions(model: string, cwdPath: string, sessionId: string | null) {
    return {
      cwd: cwdPath,
      // First turn lets Claude create a session; later turns resume it
      pathToClaudeCodeExecutable: findClaudeExecutable(),
      ...(sessionId ? { resume: sessionId } : {}),
      allowedTools: ["Read", "Glob", "Grep"],
      model: model,
      permissionMode: "acceptEdits" as const,
      includePartialMessages: true,
    };
  }

  streamTurn(prompt: string, sessionId: string | null, path: string, model: string) {
    return query({
      prompt,
      options: this.buildClaudeOptions(model, path, sessionId),
    });
  }
}
