import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ClaudeDriver from "../claudeDriver.ts";

const files = vi.hoisted(() => new Set<string>());
vi.mock("node:fs", () => ({
  default: {
    statSync: (file: string) =>
      files.has(file) ? { isFile: () => true } : undefined,
    existsSync: () => true,
    realpathSync: (file: string) => file,
  },
}));
vi.mock("@anthropic-ai/claude-agent-sdk", () => ({ query: vi.fn() }));

const driver = new ClaudeDriver();
const bin = process.platform === "win32" ? "claude.exe" : "claude";
const options = () =>
  driver.buildClaudeOptions(
    "model",
    "/repo",
    null,
    "workspace-write",
    "build",
    "low",
  );

beforeEach(() => {
  files.clear();
  vi.stubEnv("CLAUDE_CODE_PATH", undefined);
  vi.stubEnv("PATH", ["/empty", "/tools"].join(path.delimiter));
});
afterEach(() => vi.unstubAllEnvs());

it("prefers an explicit CLI over PATH and PATH over common installs", () => {
  files.add(path.join(os.homedir(), ".local", "bin", bin));
  files.add(path.join("/tools", bin));
  vi.stubEnv("CLAUDE_CODE_PATH", "/override");
  expect(options().pathToClaudeCodeExecutable).toBe("/override");
  vi.stubEnv("CLAUDE_CODE_PATH", undefined);
  expect(options().pathToClaudeCodeExecutable).toBe(path.join("/tools", bin));
});

it.each([
  path.join(os.homedir(), ".local", "bin"),
  "/opt/homebrew/bin",
  "/usr/local/bin",
])("finds a GUI install in %s without PATH", (dir) => {
  vi.stubEnv("PATH", undefined);
  files.add(path.join(dir, bin));
  expect(options().pathToClaudeCodeExecutable).toBe(path.join(dir, bin));
});

it("leaves bundled executable and initial session selection to the SDK", () => {
  const result = options();
  for (const key of [
    "pathToClaudeCodeExecutable",
    "resume",
    "abortController",
  ]) {
    expect(result).not.toHaveProperty(key);
  }
});

it.each([
  ["read-only", "build", "dontAsk"],
  ["workspace-write", "build", "acceptEdits"],
  ["danger-full-access", "build", "bypassPermissions"],
  ["read-only", "plan", "plan"],
  ["workspace-write", "plan", "plan"],
  ["danger-full-access", "plan", "plan"],
] as const)("enforces %s in %s mode", (access, mode, permissionMode) => {
  const controller = new AbortController();
  const result = driver.buildClaudeOptions(
    "model",
    "/repo",
    "session",
    access,
    mode,
    "high",
    controller,
  );
  expect(result).toMatchObject({
    model: "model",
    cwd: "/repo",
    resume: "session",
    includePartialMessages: true,
    permissionMode,
    effort: "high",
  });
  expect(result.abortController).toBe(controller);
  const read = ["Read", "Glob", "Grep"];
  const edit = ["Edit", "MultiEdit", "Write", "NotebookEdit"];
  const shell = ["Bash", "PowerShell"];
  if (permissionMode === "bypassPermissions") {
    expect(result.allowDangerouslySkipPermissions).toBe(true);
    expect(result.tools).toEqual({ type: "preset", preset: "claude_code" });
    expect(result).not.toHaveProperty("disallowedTools");
    return;
  }
  expect(result).not.toHaveProperty("allowDangerouslySkipPermissions");
  // Edit tools are never pre-approved, so edits outside the project are checked
  expect(result.allowedTools).toEqual(read);
  if (permissionMode === "acceptEdits") {
    expect(result.tools).toEqual([...read, ...edit]);
    expect(result.disallowedTools).toEqual(shell);
  } else {
    expect(result.tools).toEqual(read);
    expect(result.disallowedTools).toEqual([...edit, ...shell]);
  }
});

it.each([
  ["Write", { file_path: "src/new.ts" }, "allow"],
  ["Edit", { file_path: "/repo/index.ts" }, "allow"],
  ["Edit", { file_path: "/other/index.ts" }, "deny"],
  ["Write", { file_path: "../other.ts" }, "deny"],
  ["Write", {}, "deny"],
  ["Read", {}, "allow"],
  ["Bash", { command: "ls" }, "deny"],
])("project edit access answers %s %j with %s", async (tool, input, behavior) => {
  const canUseTool = options().canUseTool!;
  const context = {} as Parameters<typeof canUseTool>[2];
  expect(await canUseTool(tool, input, context)).toMatchObject({ behavior });
});
