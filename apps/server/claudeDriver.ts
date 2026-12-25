import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  query,
  type CanUseTool,
  type Options,
  type Query,
} from "@anthropic-ai/claude-agent-sdk";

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

export type AccessMode = "read-only" | "workspace-write" | "danger-full-access";
export type CollaborationMode = "build" | "plan";

const READ_TOOLS = ["Read", "Glob", "Grep"];
const EDIT_TOOLS = ["Edit", "MultiEdit", "Write", "NotebookEdit"];
const SHELL_TOOLS = ["Bash", "PowerShell"];

// The composer's reasoning setting maps 1:1 onto the SDK's `effort` levels,
// which steer adaptive thinking depth (low ≈ minimal, high ≈ deep).
export type ClaudeEffort = "low" | "medium" | "high";

// Resolves symlinks on the longest existing prefix of `target`, so a path
// that doesn't exist yet (a new file) still compares against the real root.
function realPathOf(target: string): string {
  let existing = target;
  const rest: string[] = [];
  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);
    if (parent === existing) break;
    rest.unshift(path.basename(existing));
    existing = parent;
  }
  try {
    return path.join(fs.realpathSync(existing), ...rest);
  } catch {
    return target;
  }
}

function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return (
    relative === "" ||
    (!relative.startsWith("..") && !path.isAbsolute(relative))
  );
}

// Second line of defense for "edit project": acceptEdits already auto-approves
// edits inside cwd, so this mostly sees the calls that would otherwise prompt
// (edits outside the project). Edit tools are deliberately NOT in
// allowedTools, because an allow rule would approve them anywhere on disk
// and skip this callback.
function projectOnlyEdits(projectRoot: string): CanUseTool {
  const root = realPathOf(path.resolve(projectRoot));
  return async (toolName, input) => {
    if (EDIT_TOOLS.includes(toolName)) {
      const raw = input.file_path ?? input.notebook_path;
      if (typeof raw !== "string" || raw === "") {
        return { behavior: "deny", message: `${toolName} needs a file path.` };
      }
      const target = realPathOf(path.resolve(root, raw));
      if (!isInside(root, target)) {
        return {
          behavior: "deny",
          message: `Edit project access only allows changes inside ${root}.`,
        };
      }
      return { behavior: "allow" };
    }
    if (READ_TOOLS.includes(toolName)) return { behavior: "allow" };
    return {
      behavior: "deny",
      message: `${toolName} isn't available with Edit project access.`,
    };
  };
}

// Maps the composer's access setting onto Claude's tools, so the label the
// user picked is what the agent can actually do on this turn. `tools` is the
// restriction (the model only sees these built-ins); `allowedTools` merely
// auto-approves, and `disallowedTools` is kept as a belt-and-braces deny list.
// Plan mode is read-only whatever the access setting.
function accessOptions(
  access: AccessMode,
  mode: CollaborationMode,
  projectRoot: string,
): Partial<Options> {
  if (mode === "plan") {
    return { ...accessOptions("read-only", "build", projectRoot), permissionMode: "plan" };
  }
  switch (access) {
    case "read-only":
      return {
        tools: READ_TOOLS,
        allowedTools: READ_TOOLS,
        disallowedTools: [...EDIT_TOOLS, ...SHELL_TOOLS],
        // Anything not pre-approved is denied instead of prompting
        permissionMode: "dontAsk",
      };
    case "workspace-write":
      return {
        tools: [...READ_TOOLS, ...EDIT_TOOLS],
        allowedTools: READ_TOOLS,
        disallowedTools: SHELL_TOOLS,
        permissionMode: "acceptEdits",
        canUseTool: projectOnlyEdits(projectRoot),
      };
    case "danger-full-access":
      return {
        tools: { type: "preset", preset: "claude_code" },
        permissionMode: "bypassPermissions",
        allowDangerouslySkipPermissions: true,
      };
  }
}

export default class claudeDriver {
  buildClaudeOptions(
    model: string,
    cwdPath: string,
    sessionId: string | null,
    access: AccessMode,
    mode: CollaborationMode,
    effort: ClaudeEffort,
    abortController?: AbortController,
  ): Options {
    const executable = findClaudeExecutable();
    return {
      cwd: cwdPath,
      // Omit override when discovery fails so the SDK can resolve its bundled binary
      // TODO: Remove the ... objects that append stuff to this
      ...(executable ? { pathToClaudeCodeExecutable: executable } : {}),
      // First turn lets Claude create a session; later turns resume it
      ...(sessionId ? { resume: sessionId } : {}),
      ...accessOptions(access, mode, cwdPath),
      ...(abortController ? { abortController } : {}),
      model: model,
      effort,
      includePartialMessages: true,
    };
  }

  streamTurn(
    prompt: string,
    sessionId: string | null,
    path: string,
    model: string,
    access: AccessMode,
    mode: CollaborationMode,
    effort: ClaudeEffort,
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
        effort,
        abortController,
      ),
    });
  }
}
