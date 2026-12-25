import { createStore } from "jotai";
import { afterEach, expect, it, vi } from "vitest";
import { threadAtom, type ThreadState } from "./threadAtoms";

const load = vi.hoisted(() => vi.fn());
vi.mock("@/utils/trpc", () => ({
  trpcClient: { loadMessages: { query: load } },
}));

const saved = [
  { id: "1", text: "question", role: "user" },
  { id: "2", text: "answer", role: "assistant" },
];

// Loads are remembered per chat for the life of the app, so each test uses its
// own chat id.
afterEach(() => {
  load.mockReset();
  vi.restoreAllMocks();
});

it("loads saved messages once across remounts", async () => {
  load.mockResolvedValue(saved);
  const store = createStore();
  const atom = threadAtom("remounted");
  const unsubscribe = store.sub(atom, () => {});
  await Promise.resolve();
  expect(store.get(atom).messages).toEqual(saved);
  unsubscribe();
  store.sub(atom, () => {})();
  expect(load).toHaveBeenCalledExactlyOnceWith({ threadID: "remounted" });
});

it("prepends history, keeping the local copy of a message and pending order", async () => {
  const history = Promise.withResolvers<typeof saved>();
  load.mockReturnValue(history.promise);
  const store = createStore();
  const atom = threadAtom("merged");
  const unsubscribe = store.sub(atom, () => {});
  const pending: ThreadState["messages"] = [
    { id: "3", role: "user", text: "follow up" },
    { id: "4", role: "assistant", text: "" },
  ];
  store.set(atom, (state) => ({
    ...state,
    thinking: true,
    messages: [{ id: "2", role: "assistant", text: "partial" }, ...pending],
  }));
  history.resolve(saved);
  await history.promise;
  expect(store.get(atom)).toMatchObject({
    thinking: true,
    history: "ready",
    messages: [
      saved[0],
      { id: "2", role: "assistant", text: "partial" },
      ...pending,
    ],
  });
  unsubscribe();
});

it("retries on remount after a failed load", async () => {
  const failed = Promise.withResolvers<void>();
  vi.spyOn(console, "error").mockImplementation(() => failed.resolve());
  load.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(saved);
  const store = createStore();
  const atom = threadAtom("failed");
  const unsubscribe = store.sub(atom, () => {});
  await failed.promise;
  await vi.waitFor(() => expect(store.get(atom).history).toBe("failed"));
  unsubscribe();
  const stop = store.sub(atom, () => {});
  await vi.waitFor(() => expect(store.get(atom).messages).toEqual(saved));
  expect(load).toHaveBeenCalledTimes(2);
  stop();
});
