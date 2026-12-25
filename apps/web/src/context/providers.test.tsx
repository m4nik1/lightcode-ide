// @vitest-environment jsdom
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { AiChatProvider, useAIChat } from "./useAIChat";
import { ThreadProvider, useThreads } from "./useThreads";
import { useProjects } from "./useProjects";

const api = vi.hoisted(() => ({
  addThread: { mutate: vi.fn() },
  deleteThread: { mutate: vi.fn() },
  stopTurn: { query: vi.fn() },
  getProjects: { query: vi.fn() },
  addProject: { mutate: vi.fn() },
}));

vi.mock("../utils/trpc", () => ({ trpcClient: api }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

const thread = { id: "t", title: "Chat", projectId: "p", projectPath: "/repo" };

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  api.addThread.mutate.mockResolvedValue({ id: "t", name: "Chat" });
  api.getProjects.query.mockResolvedValue([]);
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <ThreadProvider>
          <AiChatProvider>{children}</AiChatProvider>
        </ThreadProvider>
      </QueryClientProvider>
    );
  }
  return { client, wrapper };
}

test("creation selects the returned chat and only deleting that chat clears selection", async () => {
  const { client, wrapper } = setup();
  const { result } = renderHook(useThreads, { wrapper });
  expect(result.current.currentThread).toBeNull();
  const key = ["threads", "p"];
  client.setQueryData(key, []);
  await act(async () => {
    expect(await result.current.newThread("p", "/repo")).toEqual(thread);
  });
  expect(api.addThread.mutate).toHaveBeenCalledWith({
    projectId: "p",
    threadName: "Untitled chat",
  });
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  expect(result.current.currentThread).toEqual(thread);

  await act(() => result.current.deleteThread("other"));
  expect(result.current.currentThread).toEqual(thread);

  client.setQueryData(key, [thread]);
  await act(() => result.current.deleteThread("t"));
  expect(api.deleteThread.mutate).toHaveBeenLastCalledWith({ threadID: "t" });
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  expect(result.current.currentThread).toBeNull();
});

test("failed deletion preserves selection", async () => {
  const { result } = renderHook(useThreads, setup());
  act(() => result.current.setThread(thread));
  api.deleteThread.mutate.mockRejectedValue(new Error("offline"));
  await expect(result.current.deleteThread("t")).rejects.toThrow("offline");
  expect(result.current.currentThread).toEqual(thread);
});

test("changing access preserves model and reasoning settings", () => {
  const { result } = renderHook(useAIChat, setup());
  expect(result.current.model).toEqual({ model: "gpt-6-luna", thinking: "low" });
  expect(result.current.access).toBe("workspace-write");
  act(() => result.current.modelSet("claude-opus-5-5", "high"));
  for (const access of ["read-only", "danger-full-access", "workspace-write"] as const) {
    act(() => result.current.accessSet(access));
    expect(result.current.access).toBe(access);
    expect(result.current.model).toEqual({ model: "claude-opus-5-5", thinking: "high" });
  }
});

const other = { ...thread, id: "other" };

test("stop targets the chat that owns the reply and holds the turn until it ends", async () => {
  const { result } = renderHook(() => ({ chat: useAIChat(), threads: useThreads() }), setup());
  act(() => result.current.chat.stopTurn());
  expect(api.stopTurn.query).not.toHaveBeenCalled();
  let turn = "";
  act(() => {
    result.current.threads.setThread(thread);
    turn = result.current.chat.startTurn("t");
  });
  expect(result.current.chat.isTurning).toBe(true);
  act(() => result.current.threads.setThread(other));
  expect(result.current.chat).toMatchObject({
    isTurning: false, isTurningElsewhere: true, turningThreadID: "t",
  });
  api.stopTurn.query.mockResolvedValue(undefined);
  await act(async () => {
    result.current.chat.stopTurn();
    result.current.chat.stopTurn();
  });
  expect(api.stopTurn.query).toHaveBeenCalledExactlyOnceWith({ threadID: "t" });
  // The server accepted the stop, but the reply's stream hasn't ended yet
  expect(result.current.chat).toMatchObject({ isStopping: true, turningThreadID: "t" });
  let ended = {};
  act(() => {
    ended = result.current.chat.endTurn(turn);
  });
  expect(ended).toEqual({ stopped: true });
  expect(result.current.chat).toMatchObject({ isStopping: false, turningThreadID: null });
});

test("a late cleanup can't release a newer turn", () => {
  const { result } = renderHook(useAIChat, setup());
  let first = "";
  act(() => {
    first = result.current.startTurn("t");
    result.current.startTurn("other");
  });
  act(() => {
    expect(result.current.endTurn(first)).toEqual({ stopped: false });
  });
  expect(result.current.turningThreadID).toBe("other");
});

test("browser creation opens the picker and ignores paths without a folder name", async () => {
  const { result } = renderHook(useProjects, setup());
  await act(() => result.current.createProject());
  expect(result.current.isFolderPickerOpen).toBe(true);
  await result.current.addProjectFromPath("/");
  expect(api.addProject.mutate).not.toHaveBeenCalled();
});

test("canceling native folder selection leaves projects unchanged", async () => {
  vi.stubGlobal("electronAPI", { openFolder: async () => ({ filePaths: [] }) });
  const { result } = renderHook(useProjects, setup());
  await act(() => result.current.createProject());
  expect(result.current.isFolderPickerOpen).toBe(false);
  expect(api.addProject.mutate).not.toHaveBeenCalled();
});

test.each(["/work/repo/", "C:\\work\\repo"])("adding %s refreshes projects and opens a chat at the server path", async (path) => {
  vi.stubGlobal("electronAPI", { openFolder: async () => ({ filePaths: [path] }) });
  const { result } = renderHook(() => ({ projects: useProjects(), threads: useThreads() }), setup());
  await waitFor(() => expect(result.current.projects.getProjects.isSuccess).toBe(true));
  const project = { id: "p", path: "/repo", name: "repo" };
  api.addProject.mutate.mockResolvedValue(project);
  api.getProjects.query.mockResolvedValue([project]);
  await act(() => result.current.projects.createProject());
  expect(api.addProject.mutate).toHaveBeenCalledWith({ projectName: "repo", path });
  expect(result.current.projects.getProjects.data).toEqual([project]);
  expect(result.current.threads.currentThread).toEqual(thread);
});

test("failed interruption keeps the active turn visible", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const { result } = renderHook(() => ({ chat: useAIChat(), threads: useThreads() }), setup());
  let turn = "";
  act(() => {
    result.current.threads.setThread(thread);
    turn = result.current.chat.startTurn("t");
  });
  const failure = new Error("offline");
  api.stopTurn.query.mockRejectedValue(failure);
  await act(async () => result.current.chat.stopTurn());
  expect(error).toHaveBeenCalledWith(expect.any(String), failure);
  expect(result.current.chat).toMatchObject({ isTurning: true, isStopping: false });
  act(() => {
    expect(result.current.chat.endTurn(turn)).toEqual({ stopped: false });
  });
});

test("a new project remains available when its initial chat fails", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const { client, wrapper } = setup();
  const { result } = renderHook(useProjects, { wrapper });
  await waitFor(() => expect(result.current.getProjects.isSuccess).toBe(true));
  const project = { id: "p", name: "repo", path: "/repo" };
  api.addProject.mutate.mockResolvedValue(project);
  api.getProjects.query.mockResolvedValue([project]);
  api.addThread.mutate.mockRejectedValue(new Error("offline"));
  await act(() => result.current.addProjectFromPath("/repo"));
  expect(client.getQueryData(["projects"])).toEqual([project]);
  expect(error).toHaveBeenCalledWith("Failed to create chat for new project", expect.any(Error));
});

test("chat and thread hooks require their providers", () => {
  expect(() => renderHook(useAIChat)).toThrow(/AiChatProvider/);
  expect(() => renderHook(useThreads)).toThrow(/within its provider/);
});
