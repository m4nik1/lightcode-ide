import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ThreadService } from "../ThreadService.ts";
import { TITLE_MODEL_ID, type AIModelId } from "../aiModelConfig.ts";
import type { lightHarness } from "../types.ts";

const db = vi.hoisted(() => ({
  getProjectByThreadID: vi.fn(() => ({ path: "/repo" })),
  getThreadByID: vi.fn(() => ({ name: "Untitled chat" })),
  loadMessagesFromThread: vi.fn<() => { role: string; text: string }[]>(
    () => [],
  ),
  storeMessage: { get: vi.fn() },
  updateThreadType: { get: vi.fn() },
  renameThread: { get: vi.fn() },
  deleteThread: vi.fn(),
  getMessageByID: vi.fn<
    (id: string) => Record<string, unknown> | undefined
  >(() => undefined),
  updateMessageModel: vi.fn(),
}));
vi.mock("../database/lightQueries.ts", () => ({
  ...db,
  nextMessageSequence: () => db.storeMessage.get.mock.calls.length + 1,
}));
vi.mock("@anthropic-ai/claude-agent-sdk", () => ({ query: vi.fn() }));

const started = { method: "turn/started", params: { turn: { id: "turn" } } };
const completed = (text: string, phase = "final_answer") => ({
  method: "item/completed",
  params: { item: { type: "agentMessage", phase, text } },
});
const turnCompleted = (status = "completed") => ({
  method: "turn/completed",
  params: { turn: { status } },
});
const turnEnd = (status = "completed") => ({ type: "turn_end", status });
const init = { type: "system", session_id: "session" };
const failedResult = {
  type: "result",
  subtype: "error_during_execution",
  errors: [],
};
const success = { type: "result", subtype: "success", result: "answer" };

function setup() {
  const codex = {
    startThread: vi.fn(async () => ({ thread: { id: "codex-id" } })),
    interruptTurn: vi.fn(),
    streamTurn: vi.fn((): unknown[] => [
      started,
      completed("progress", "commentary"),
      completed("done"),
      turnCompleted(),
    ]),
  };
  const claude = {
    streamTurn: vi.fn(
      () => [init, failedResult, success] as unknown,
    ),
  };
  const service = new ThreadService({
    codex: { getInstance: () => codex },
    claude,
  } as unknown as lightHarness);
  const send = (
    model: AIModelId = "claude-opus-5-5",
    mode: "plan" | "build" = "build",
    ids: { userMessageId?: string; assistantMessageId?: string } = {},
  ) =>
    service.sendMessage({
      threadID: "local",
      message: "hello",
      model: { model, thinking: "high" },
      mode,
      access: "workspace-write",
      ...ids,
    });
  return { service, codex, claude, send };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const gpt = "gpt-6.3-astra";
it("starts Codex lazily, resumes Claude independently and stores only final answers", async () => {
  const { send, codex, claude } = setup();
  const events = await Array.fromAsync(send());
  expect(events).toEqual([init, failedResult, success, turnEnd()]);
  expect(codex.startThread).not.toHaveBeenCalled();
  await Array.fromAsync(send(gpt));
  await Array.fromAsync(send());
  await Array.fromAsync(send(gpt));
  expect(codex.startThread).toHaveBeenCalledExactlyOnceWith({
    cwd: "/repo",
    sandbox: "workspace-write",
    approvalPolicy: "never",
  });
  expect(claude.streamTurn).toHaveBeenNthCalledWith(
    2,
    "hello",
    "session",
    "/repo",
    "claude-opus-5-5",
    "workspace-write",
    "build",
    "high",
    expect.any(AbortController),
  );
  expect(db.updateThreadType.get.mock.calls).toEqual(
    ["claude", "codex", "claude", "codex"].map((type) => [type, "local"]),
  );
  const texts = [
    "hello",
    "answer",
    "hello",
    "done",
    "hello",
    "answer",
    "hello",
    "done",
  ];
  expect(db.storeMessage.get.mock.calls).toEqual(
    texts.map((text, index) => [
      expect.any(String),
      "local",
      text,
      index % 4 < 2 ? "claude-opus-5-5" : gpt,
      "high",
      index % 2 ? "assistant" : "user",
      index + 1,
    ]),
  );
});

it("never resumes a new Claude session with a Codex ID", async () => {
  const { send, claude } = setup();
  await Array.fromAsync(send(gpt));
  await Array.fromAsync(send());
  expect(claude.streamTurn).toHaveBeenCalledWith(
    "hello",
    null,
    "/repo",
    "claude-opus-5-5",
    "workspace-write",
    "build",
    "high",
    expect.any(AbortController),
  );
});

it("claims a thread before asynchronous startup and releases it on early return", async () => {
  const { send, service } = setup();
  const stream = send(gpt);
  const first = stream.next();
  await expect(send().next()).rejects.toThrow("already has a turn running");
  await first;
  await expect(send().next()).rejects.toThrow("already has a turn running");
  expect(db.storeMessage.get).toHaveBeenCalledTimes(1);
  await stream.return(undefined);
  expect(service.runningThreadIDs.size).toBe(0);
  expect(service.threads.get("local")?.turnId).toBeNull();
  await Array.fromAsync(send());
});

it("forwards plan instructions and interrupts the active Codex turn only", async () => {
  const { send, service, codex } = setup();
  codex.streamTurn.mockReturnValueOnce([
    started,
    completed("partial"),
    turnCompleted("interrupted"),
  ]);
  const stream = send(gpt, "plan");
  expect((await stream.next()).value).toEqual(started);
  expect(codex.streamTurn).toHaveBeenCalledWith({
    threadId: "codex-id",
    model: gpt,
    effort: "high",
    sandboxPolicy: {
      type: "workspaceWrite",
      writableRoots: ["/repo"],
      networkAccess: false,
      excludeTmpdirEnvVar: false,
      excludeSlashTmp: false,
    },
    input: [
      {
        type: "text",
        text: expect.stringMatching(/Collaboration Mode: Plan[\s\S]*hello$/),
        text_elements: [],
      },
    ],
  });
  await service.stopTurn("local");
  expect(codex.interruptTurn).toHaveBeenCalledWith({
    threadId: "codex-id",
    turnId: "turn",
  });
  expect(await Array.fromAsync(stream)).toEqual([
    completed("partial"),
    turnCompleted("interrupted"),
    turnEnd("interrupted"),
  ]);
  // Only the prompt: an interrupted turn saves no reply
  expect(db.storeMessage.get).toHaveBeenCalledOnce();
  await expect(service.stopTurn("local")).rejects.toThrow(
    "turn has not been started",
  );
});

it.each([true, false])(
  "cleans up Claude stream failures (aborted=%s)",
  async (abort) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { send, service, claude } = setup();
    const failure = new Error("stream failed");
    const close = vi.fn();
    claude.streamTurn.mockReturnValueOnce({
      close,
      async *[Symbol.asyncIterator]() {
        yield init;
        throw failure;
      },
    });
    const stream = send();
    await stream.next();
    const thread = service.threads.get("local")!;
    const controller = thread.claudeAbort!;
    if (abort) {
      await service.stopTurn("local");
      expect(controller.signal.aborted).toBe(true);
      expect(close).toHaveBeenCalledOnce();
      expect(await Array.fromAsync(stream)).toEqual([turnEnd("interrupted")]);
    } else {
      await expect(stream.next()).rejects.toBe(failure);
    }
    expect(thread.claudeAbort).toBeNull();
    expect(thread.claudeQuery).toBeNull();
    expect(service.runningThreadIDs.size).toBe(0);
    expect(db.storeMessage.get).toHaveBeenCalledOnce();
  },
);

it("doesn't save a Claude reply when the turn is stopped after its result", async () => {
  const { send, service, claude } = setup();
  claude.streamTurn.mockReturnValueOnce({
    close: vi.fn(),
    async *[Symbol.asyncIterator]() {
      yield init;
      yield success;
    },
  });
  const stream = send();
  await stream.next();
  expect((await stream.next()).value).toEqual(success);
  await service.stopTurn("local");
  expect(await Array.fromAsync(stream)).toEqual([turnEnd("interrupted")]);
  expect(db.storeMessage.get).toHaveBeenCalledOnce();
  expect(db.storeMessage.get.mock.calls[0]).toContain("user");
});

it.each([
  ["an empty result", { ...success, result: "" }],
  ["an API error reported as a result", { ...success, is_error: true }],
])("doesn't save a Claude reply for %s", async (_name, result) => {
  const { send, claude } = setup();
  claude.streamTurn.mockReturnValueOnce([init, result]);
  await Array.fromAsync(send());
  expect(db.storeMessage.get).toHaveBeenCalledOnce();
});

it("saves under the client's ids and reuses a resent prompt's row", async () => {
  const { send } = setup();
  const ids = { userMessageId: "prompt", assistantMessageId: "reply" };
  await Array.fromAsync(send(undefined, "build", ids));
  expect(db.storeMessage.get.mock.calls.map(([id]) => id)).toEqual([
    "prompt",
    "reply",
  ]);
  db.storeMessage.get.mockClear();
  db.getMessageByID.mockImplementation((id) =>
    id === "prompt"
      ? { id, thread_id: "local", role: "user", text: "hello" }
      : undefined,
  );
  await Array.fromAsync(
    send(gpt, "build", { ...ids, assistantMessageId: "second" }),
  );
  db.getMessageByID.mockImplementation(() => undefined);
  expect(db.updateMessageModel).toHaveBeenCalledWith("prompt", gpt, "high");
  expect(db.storeMessage.get.mock.calls.map(([id]) => id)).toEqual(["second"]);
});

it("refuses to delete a thread while its reply is running", async () => {
  const { send, service } = setup();
  const stream = send();
  await stream.next();
  await expect(service.deleteThread("local")).rejects.toThrow("Stop the reply");
  expect(db.deleteThread).not.toHaveBeenCalled();
  await stream.return(undefined);
});

it("deletes cached and persisted threads", async () => {
  const { send, service } = setup();
  await Array.fromAsync(send());
  await service.deleteThread("local");
  expect(db.deleteThread).toHaveBeenCalledWith("local");
  expect(service.threads.has("local")).toBe(false);
  await expect(service.stopTurn("local")).rejects.toThrow("No active thread");
});

it("keeps an existing title and rejects empty history without calling Codex", async () => {
  const { service, codex } = setup();
  db.getThreadByID.mockReturnValueOnce({ name: "Existing" });
  await expect(service.generateTitle("local")).resolves.toBe("Existing");
  await expect(service.generateTitle("local")).rejects.toThrow(
    "No user message",
  );
  expect(codex.startThread).not.toHaveBeenCalled();
});

it.each([" Topic ", "  ", "Untitled chat"])(
  "generates %j from the first user message",
  async (title) => {
    const { service, codex } = setup();
    db.loadMessagesFromThread.mockReturnValueOnce([
      { role: "assistant", text: "intro" },
      { role: "user", text: "first" },
      { role: "user", text: "second" },
    ]);
    codex.streamTurn.mockReturnValueOnce([completed(title)]);
    await expect(service.generateTitle("local")).resolves.toBe(title.trim());
    expect(codex.startThread).toHaveBeenCalledWith({ ephemeral: true });
    expect(codex.streamTurn).toHaveBeenCalledWith({
      threadId: "codex-id",
      model: TITLE_MODEL_ID,
      effort: "low",
      input: [
        {
          type: "text",
          text: expect.stringMatching(/\nfirst$/),
          text_elements: [],
        },
      ],
    });
    expect(db.renameThread.get.mock.calls).toEqual(
      title.trim() === "Topic" ? [["Topic", "local"]] : [],
    );
  },
);

it("releases the thread when the project lookup fails before dispatch", async () => {
  const { service, send } = setup();
  db.getProjectByThreadID.mockReturnValueOnce(undefined!);
  await expect(send().next()).rejects.toThrow("No project found for thread local");
  expect(service.runningThreadIDs.size).toBe(0);
  expect(db.storeMessage.get).not.toHaveBeenCalled();
});
