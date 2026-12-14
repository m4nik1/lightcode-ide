import { query } from "@anthropic-ai/claude-agent-sdk"

export default class claudeDriver {

  buildClaudeOptions(model: string, path: string, sessionId: string | null) {
    return {
      cwd: path,
      // First turn lets Claude create a session; later turns resume it
      pathToClaudeCodeExecutable:'/Users/maniksoomro/.local/bin/claude',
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
