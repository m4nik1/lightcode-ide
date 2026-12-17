import os from "node:os";
import path from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";

function getClaudeExecutablePath(): string {
  if (process.env.CLAUDE_CODE_PATH) {
    return process.env.CLAUDE_CODE_PATH;
  }

  switch (process.platform) {
    case "linux":
      return "/home/manik/.local/share/vite-plus/bin/claude";
    case "win32":
      return "C:\\Program Files\\Claude\\claude.exe";
    case "darwin":
    default:
      return path.join(os.homedir(), ".local", "bin", "claude");
  }
}

export default class claudeDriver {

  buildClaudeOptions(model: string, cwdPath: string, sessionId: string | null) {
    return {
      cwd: cwdPath,
      // First turn lets Claude create a session; later turns resume it
      pathToClaudeCodeExecutable: getClaudeExecutablePath(),
      ...(sessionId ? { resume: sessionId } : {}),
      allowedTools: ['Read', 'Glob', 'Grep'],
      model: model,
      permissionMode: 'acceptEdits' as const,
      includePartialMessages: true,
    }
  }

  streamTurn(prompt: string, sessionId: string | null, path: string, model: string) {
    return query({ prompt, options: this.buildClaudeOptions(model, path, sessionId) });
  }
}
