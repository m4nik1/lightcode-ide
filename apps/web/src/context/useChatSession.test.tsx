// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { afterEach, expect, it, vi } from "vitest";
import { threadAtom } from "@/lib/threadAtoms";
import { useChatSession } from "./useChatSession";

const api = vi.hoisted(() => ({
  chat: vi.fn(),
  title: vi.fn(),
  projects: vi.fn(),
  invalidate: vi.fn(),
  newThread: vi.fn(),
  setThread: vi.fn(),
  setTurn: vi.fn(),
  threads: vi.fn(),
  ai: vi.fn(),
}));
vi.mock("./useThreads", () => ({ useThreads: api.threads }));
vi.mock("./useAIChat", () => ({ useAIChat: api.ai }));
vi.mock("@/utils/trpc", () => ({
  trpcClient: {
    queryAI: { query: api.chat },
    getProjects: { query: api.projects },
    getThreadTitle: { mutate: api.title },
    loadMessages: { query: async () => [] },
  },
  queryClient: {
    fetchQuery: ({ queryFn }: { queryFn: () => unknown }) => queryFn(),
    invalidateQueries: api.invalidate,
  },
}));

const thread = { id: "t", title: "New" };

function setup(model: string, selected = true) {
  api.ai.mockReturnValue({
    model: { model },
    access: "read-only",
    setTurn: api.setTurn,
  });
  api.threads.mockReturnValue({
    currentThread: selected ? thread : null,
    newThread: api.newThread,
    setThread: api.setThread,
  });
  const store = createStore();
  const { result } = renderHook(useChatSession, {
    wrapper: ({ children }) => <Provider store={store}>{children}</Provider>,
  });
  return { result, state: () => store.get(threadAtom(thread.id)) };
}

afterEach(() => {
  cleanup();
  threadAtom.remove(thread.id);
  vi.resetAllMocks();
});

it("creates only one thread and sends once when two sends race before selection", async () => {
  const { result, state } = setup("gpt", false);
  api.projects.mockResolvedValue([{ id: "p", path: "/project" }]);
  api.newThread.mockResolvedValue(thread);
  api.chat.mockResolvedValue([]);
  await act(async () => {
    await Promise.all([
      result.current.sendQuery(" hello ", "plan"),
      result.current.sendQuery("again", "plan"),
    ]);
  });
  expect(api.newThread).toHaveBeenCalledExactlyOnceWith("p", "/project");
  expect(api.chat).toHaveBeenCalledExactlyOnceWith({
    threadID: "t",
    message: "hello",
    model: { model: "gpt" },
    mode: "plan",
    access: "read-only",
  });
  expect(state().messages).toMatchObject([
    { role: "user", text: "hello" },
    { role: "assistant", text: "" },
  ]);
});

it("accepts another send after finding no project", async () => {
  const { result } = setup("gpt", false);
  api.projects
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ id: "p", path: "/" }]);
  api.newThread.mockResolvedValue(thread);
  api.chat.mockResolvedValue([]);
  await act(async () => {
    await result.current.sendQuery("first", "build");
    await result.current.sendQuery("retry", "build");
  });
  expect(api.chat).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ message: "retry" }),
  );
});

it("streams Codex deltas, clears thinking and refreshes only the matching thread title", async () => {
  const { result, state } = setup("gpt-5");
  api.title.mockResolvedValue("Generated");
  api.chat.mockImplementation(async function* () {
    yield { method: "turn/started" };
    expect(state().thinking).toBe(true);
    yield { method: "item/agentMessage/delta", params: { delta: "Hello" } };
    expect(state().thinking).toBe(false);
    yield { method: "item/agentMessage/delta", params: { delta: " world" } };
    yield { method: "turn/completed" };
    expect(state().thinking).toBe(false);
  });
  await act(() => result.current.sendQuery("hi", "build"));
  expect(result.current.messages).toMatchObject([
    { text: "hi" },
    { text: "Hello world" },
  ]);
  expect(api.setTurn.mock.calls).toEqual([[true], [false]]);
  expect(api.title).toHaveBeenCalledExactlyOnceWith({ threadID: "t" });
  const update = api.setThread.mock.calls[0][0];
  expect(update(thread)).toEqual({ ...thread, title: "Generated" });
  const other = { ...thread, id: "other" };
  expect(update(other)).toBe(other);
  expect(api.invalidate).toHaveBeenLastCalledWith({ queryKey: ["threads"] });
  expect(api.invalidate.mock.invocationCallOrder.at(-1)).toBeGreaterThan(
    api.title.mock.invocationCallOrder[0],
  );
});

function delta(type: string, text = "") {
  return {
    type: "stream_event",
    event: { type: "content_block_delta", delta: { type, text } },
  };
}

it("shows Claude thinking and tool activity separately from assistant text", async () => {
  const { result, state } = setup("claude");
  api.chat.mockImplementation(async function* () {
    yield delta("thinking_delta");
    expect(state().thinking).toBe(true);
    yield delta("text_delta", "one");
    expect(state().thinking).toBe(false);
    yield delta("input_json_delta");
    expect(state().thinking).toBe(true);
    yield delta("text_delta", " two");
    expect(state().thinking).toBe(false);
  });
  await act(() => result.current.sendQuery("hi", "build"));
  expect(result.current.messages).toMatchObject([
    { text: "hi" },
    { text: "one two" },
  ]);
  expect(api.setThread).not.toHaveBeenCalled();
});

it("ends the turn and propagates stream errors", async () => {
  const { result } = setup("claude");
  api.chat.mockImplementation(async function* () {
    yield delta("thinking_delta");
    throw new Error("offline");
  });
  await act(async () => {
    await expect(result.current.sendQuery("hi", "build")).rejects.toThrow(
      "offline",
    );
  });
  expect(result.current.thinking).toBe(false);
  expect(api.setTurn).toHaveBeenLastCalledWith(false);
  expect(api.title).not.toHaveBeenCalled();
});
