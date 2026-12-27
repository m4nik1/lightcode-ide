import path from "node:path";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { createAppRouter } from "../appRouter.ts";
import { AI_MODEL_IDS, REASONING_EFFORTS, TITLE_MODEL_ID } from "../aiModelConfig.ts";
import database from "../database/lightDB.ts";
import * as queries from "../database/lightQueries.ts";

// Run the production schema and migrations without touching ~/.lightcode.
vi.mock("node:fs", () => ({ default: { mkdirSync: vi.fn() } }));
vi.mock("node:sqlite", async () => {
  const sqlite = await vi.importActual<typeof import("node:sqlite")>("node:sqlite");
  return {
    DatabaseSync: class extends sqlite.DatabaseSync {
      constructor() { super(":memory:"); }
    },
  };
});

const service = {
  generateTitle: vi.fn(async () => "Title"),
  stopTurn: vi.fn(),
  deleteThread: vi.fn(),
  runningThreadIDs: new Set<string>(),
  sendMessage: vi.fn(async function* () { yield { type: "done" }; }),
};
const search = { indexProject: vi.fn(), executeFileSearch: vi.fn() };
const caller = createAppRouter(
  service as unknown as Parameters<typeof createAppRouter>[0],
  search as unknown as Parameters<typeof createAppRouter>[1],
).createCaller({});

beforeEach(() => {
  database.exec("DELETE FROM messages; DELETE FROM threads; DELETE FROM projects;");
  service.runningThreadIDs.clear();
  vi.clearAllMocks();
});
afterAll(() => database.close());

it("creates a project and thread, joins project metadata and tracks changes", async () => {
  const project = await caller.addProject({ projectName: "Example", path: "/example" });
  expect(await caller.getProjects()).toEqual([project]);
  const thread = await caller.addThread({ projectId: project.id, threadName: "Draft" });
  const id = String(thread?.id);
  expect(queries.getProjectByThreadID(id)).toEqual(project);
  expect(queries.getThreadByID(id)).toMatchObject({ name: "Draft", type: null });
  queries.renameThread.get("Updated", id);
  queries.updateThreadType.get("claude", id);
  expect(queries.getThreadByID(id)).toMatchObject({ type: "claude" });
  service.runningThreadIDs.add(id);
  expect(await caller.getAllThreads()).toEqual([
    expect.objectContaining({ id, name: "Updated", project_name: "Example",
      project_path: "/example", running: true, model: null }),
  ]);
  queries.storeMessage.get("m", id, "hello", "model", null, "user", 1);
  queries.deleteThread(id);
  expect(queries.loadMessagesFromThread(id)).toEqual([]);
  expect(queries.getThreadByID(id)).toBeUndefined();
  expect(queries.getProjectByThreadID(id)).toBeUndefined();
  expect(await caller.getAllThreads()).toEqual([]);
});

it("settles and unsettles a chat without touching the others or its messages", async () => {
  queries.createProject({ id: "p", name: "Example", path: "/example" });
  for (const id of ["a", "b"]) queries.createThread.get(id, "p", id, null, 1, 1);
  queries.storeMessage.get("m", "a", "hello", "model", null, "user", 1);
  const settled = async () =>
    Object.fromEntries((await caller.getAllThreads()).map((t) => [t.id, t.settled]));
  expect(await settled()).toEqual({ a: false, b: false });
  await caller.setThreadSettled({ threadID: "a", settled: true });
  expect(await settled()).toEqual({ a: true, b: false });
  expect(queries.loadMessagesFromThread("a")).toHaveLength(1);
  await caller.setThreadSettled({ threadID: "a", settled: false });
  expect(await settled()).toEqual({ a: false, b: false });
});

it("orders tied rows by insertion, scopes sequence numbers and displays the latest model", async () => {
  queries.createProject({ id: "p", name: "Example", path: "/example" });
  for (const id of ["a", "b"]) queries.createThread.get(id, "p", id, null, 1, 1);
  expect(queries.nextMessageSequence("a")).toBe(1);
  queries.storeMessage.get("x", "a", "second", "old", null, "assistant", 3);
  queries.storeMessage.get("y", "a", "first", "old", "high", "USER", 1);
  queries.storeMessage.get("z", "a", "third", "new", null, null, 3);
  expect(queries.nextMessageSequence("a")).toBe(4);
  expect(queries.nextMessageSequence("b")).toBe(1);
  expect(await caller.loadMessages({ threadID: "b" })).toEqual([]);
  expect(await caller.loadMessages({ threadID: "a" })).toEqual([
    { id: "y", text: "first", role: "user" },
    { id: "x", text: "second", role: "assistant" },
    { id: "z", text: "third", role: "assistant" },
  ]);
  expect(await caller.getAllThreads()).toMatchObject([
    { id: "b", running: false, model: null },
    { id: "a", running: false, model: "new" },
  ]);
});

const input = {
  threadID: "a", message: "hello", mode: "plan", access: "read-only",
  model: { model: TITLE_MODEL_ID, thinking: "medium" },
} as const;

it("forwards every configured model and reasoning effort and streams service events", async () => {
  for (const model of AI_MODEL_IDS) {
    for (const thinking of REASONING_EFFORTS) {
      const request = { ...input, model: { model, thinking } };
      const events = await caller.queryAI(request);
      expect(await Array.fromAsync(events)).toEqual([{ type: "done" }]);
      expect(service.sendMessage).toHaveBeenLastCalledWith(request);
    }
  }
});

it.each([
  { mode: "auto" },
  { access: "admin" },
  { model: { ...input.model, model: "unknown" } },
  { model: { ...input.model, thinking: "unknown" } },
  { threadID: 42 },
])("rejects malformed query input %j before starting a turn", async (invalid) => {
  await expect(caller.queryAI({ ...input, ...invalid } as typeof input))
    .rejects.toMatchObject({ code: "BAD_REQUEST" });
  expect(service.sendMessage).not.toHaveBeenCalled();
});

it("skips file search when the index is unavailable", async () => {
  search.indexProject.mockResolvedValueOnce(undefined);
  expect(await caller.fileSearch({ projectPath: "/example", searchQuery: "foo" })).toEqual([]);
  expect(search.executeFileSearch).not.toHaveBeenCalled();
});

it("forwards title, interruption and deletion to the selected thread", async () => {
  const request = { threadID: "target" };
  expect(await caller.getThreadTitle(request)).toBe("Title");
  await caller.stopTurn(request);
  await caller.deleteThread(request);
  for (const call of [service.generateTitle, service.stopTurn, service.deleteThread]) {
    expect(call).toHaveBeenCalledExactlyOnceWith("target");
  }
});

it("greets named and anonymous clients", async () => {
  expect(await caller.greeting()).toEqual({ text: "hello world" });
  expect(await caller.greeting({ name: "Sam" })).toEqual({ text: "hello Sam" });
});

it("passes the selected project index and search term through to file search", async () => {
  const index = {};
  const results = [{ fileName: "foo.ts", relativePath: "src/foo.ts" }];
  search.indexProject.mockResolvedValueOnce(index);
  search.executeFileSearch.mockReturnValueOnce(results);
  expect(await caller.fileSearch({ projectPath: "/example", searchQuery: "foo" })).toEqual(results);
  expect(search.indexProject).toHaveBeenCalledWith("/example");
  expect(search.executeFileSearch).toHaveBeenCalledWith(index, "foo");
});

const directory = vi.hoisted(() => ({ readdir: vi.fn(), stat: vi.fn() }));
vi.mock("node:fs/promises", () => directory);

it("sorts directories and linked folders, skipping files and broken links", async () => {
  const root = path.resolve("/projects");
  const entry = (name: string, kind: string) => ({
    name, isDirectory: () => kind === "dir", isSymbolicLink: () => kind === "link",
  });
  directory.readdir.mockResolvedValueOnce([
    entry("z", "dir"), entry("file", "file"), entry("a", "link"), entry("broken", "link"),
  ]);
  directory.stat.mockResolvedValueOnce(entry("target", "dir")).mockRejectedValueOnce(new Error("missing"));
  expect(await caller.listDirectories({ path: root })).toEqual({
    path: root, parent: path.dirname(root),
    directories: ["a", "z"].map(name => ({ name, path: path.join(root, name) })),
  });
});
