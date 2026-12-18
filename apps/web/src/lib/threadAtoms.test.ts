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

afterEach(() => {
  threadAtom.remove("thread");
  load.mockReset();
  vi.restoreAllMocks();
});

it("loads saved messages once across remounts", async () => {
  load.mockResolvedValue(saved);
  const store = createStore();
  const atom = threadAtom("thread");
  const unsubscribe = store.sub(atom, () => {});
  await Promise.resolve();
  expect(store.get(atom).messages).toEqual(saved);
  unsubscribe();
  store.sub(atom, () => {})();
  expect(load).toHaveBeenCalledExactlyOnceWith({ threadID: "thread" });
});

it("prepends history, preferring saved IDs while preserving pending order and thinking", async () => {
  const history = Promise.withResolvers<typeof saved>();
  load.mockReturnValue(history.promise);
  const store = createStore();
  const atom = threadAtom("thread");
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
    messages: [...saved, ...pending],
  });
  unsubscribe();
});

it("retries on remount after a failed load", async () => {
  const failed = Promise.withResolvers<void>();
  vi.spyOn(console, "error").mockImplementation(() => failed.resolve());
  load.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(saved);
  const store = createStore();
  const atom = threadAtom("thread");
  const unsubscribe = store.sub(atom, () => {});
  await failed.promise;
  unsubscribe();
  const stop = store.sub(atom, () => {});
  await Promise.resolve();
  expect(load).toHaveBeenCalledTimes(2);
  expect(store.get(atom).messages).toEqual(saved);
  stop();
});
