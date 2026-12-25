// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, it, vi, expect } from "vitest";
import { AiChatProvider, useAIChat } from "../context/useAIChat";
import { FileSearchProvider, useFileSearch } from "../context/useFileSearch";
import Composer from "./Composer";
import ChatMessages from "./ChatView";

const api = vi.hoisted(() => ({
  send: vi.fn(),
  stop: vi.fn(),
  files: vi.fn(),
  session: vi.fn(),
}));
vi.mock("@/utils/trpc", () => ({
  trpcClient: {
    fileSearch: { query: api.files },
    stopTurn: { query: api.stop },
  },
}));
vi.mock("@/context/useThreads", () => ({
  useThreads: () => ({ currentThread: { id: "t", projectPath: "/repo" } }),
}));
vi.mock("@/context/useProjects", () => ({
  useProjects: () => ({
    getProjects: { data: [{ id: "p", name: "repo", path: "/repo" }] },
  }),
}));
vi.mock("@/context/useChatSession", () => ({ useChatSession: api.session }));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    value: vi.fn(),
    configurable: true,
  });
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    value: vi.fn(),
    configurable: true,
  });
  vi.spyOn(console, "log").mockImplementation(() => {});
  api.session.mockReturnValue({ sendQuery: api.send, messages: [] });
  api.files.mockResolvedValue(
    [
      "package.json",
      "main.ts",
      "foo.tsx",
      "a.SVG",
      "data.json",
      "icon.png",
      "README",
    ].map((fileName, index) => ({
      fileName,
      relativePath: index ? `src/${fileName}` : fileName,
    })),
  );
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

function StartTurn() {
  const { startTurn, endTurn } = useAIChat();
  const turn = useRef("");
  return (
    <>
      <button onClick={() => { turn.current = startTurn("t"); }}>Start</button>
      <button onClick={() => endTurn(turn.current)}>End</button>
    </>
  );
}
function compose() {
  render(
    <AiChatProvider>
      <FileSearchProvider>
        <Composer />
        <StartTurn />
      </FileSearchProvider>
    </AiChatProvider>,
  );
  return screen.getByRole<HTMLTextAreaElement>("textbox");
}
const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });

it("rejects blank sends, preserves Shift+Enter drafts, sends and stops a running turn", async () => {
  const field = compose();
  fireEvent.change(field, { target: { value: " " } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(button("Send message").disabled).toBe(true);
  fireEvent.change(field, { target: { value: "question" } });
  fireEvent.keyDown(field, { key: "Enter", shiftKey: true });
  expect(api.send).not.toHaveBeenCalled();
  fireEvent.keyDown(field, { key: "Enter" });
  expect(api.send).toHaveBeenCalledExactlyOnceWith("question", "build");
  expect(field.value).toBe("");
  api.stop.mockResolvedValue(undefined);
  fireEvent.click(button("Start"));
  fireEvent.click(button("Stop response"));
  expect(api.stop).toHaveBeenCalledExactlyOnceWith({ threadID: "t" });
  // Stop stays claimed until the reply's stream actually ends
  expect(button("Stopping response")).toBeTruthy();
  fireEvent.click(button("End"));
  await screen.findByTitle("Send message (Enter)");
});

it("sets model and reasoning in one menu trip and confirms full access", async () => {
  compose();
  fireEvent.keyDown(button("Model: GPT-6 Luna, Low reasoning"), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitemradio", { name: "Opus 5.5" }));
  fireEvent.click(screen.getByRole("menuitemradio", { name: /^High/ }));
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  await screen.findByRole("button", { name: "Model: Opus 5.5, High reasoning" });

  const chooseFullAccess = async () => {
    fireEvent.keyDown(button("Access: Edit project"), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitemradio", { name: /^Full access/ }));
    await screen.findByRole("alertdialog");
  };
  await chooseFullAccess();
  fireEvent.click(button("Cancel"));
  await screen.findByRole("button", { name: "Access: Edit project" });
  await chooseFullAccess();
  fireEvent.click(button("Turn on full access"));
  await screen.findByRole("button", { name: "Access: Full access" });
});

async function mention() {
  const field = compose();
  fireEvent.keyDown(field, { key: "@" });
  fireEvent.change(field, {
    target: { value: "check @ma later", selectionStart: 9 },
  });
  await screen.findByTitle("src/main.ts");
  await waitFor(() =>
    expect(screen.getByRole("listbox").getAttribute("aria-busy")).toBeNull(),
  );
  expect(api.files).toHaveBeenCalledWith({
    projectPath: "/repo",
    searchQuery: "ma",
  });
  return field;
}

it("navigates file matches without sending and restores the cursor before trailing text", async () => {
  const field = await mention();
  const list = screen.getByRole("listbox");
  Object.defineProperty(list, "scrollHeight", { value: 100 });
  fireEvent.scroll(list);
  expect(list.firstElementChild?.getAttribute("data-more-below")).toBe("true");
  for (const key of ["ArrowDown", "ArrowDown", "ArrowUp"])
    fireEvent.keyDown(field, { key });
  expect(screen.getByRole("option", { selected: true }).title).toBe(
    "src/main.ts",
  );
  fireEvent.keyDown(field, { key: "Enter" });
  expect(api.send).not.toHaveBeenCalled();
  expect(field.value).toBe("check @src/main.ts  later");
  await waitFor(() =>
    expect(field.selectionStart).toBe("check @src/main.ts ".length),
  );
  expect(screen.queryByRole("listbox")).toBeNull();
});

it("inserts root files by mouse without moving focus on mousedown", async () => {
  const field = await mention();
  const option = screen.getByTitle("package.json");
  expect(fireEvent.mouseDown(option)).toBe(false);
  fireEvent.click(option);
  expect(field.value).toBe("check @package.json  later");
  await waitFor(() => expect(document.activeElement).toBe(field));
});

it("dismisses mentions with Escape", async () => {
  const field = await mention();
  fireEvent.keyDown(field, { key: "Escape" });
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(field.value).toBe("check @ma later");
});

it("keeps mentions open on Space, so file names with spaces stay searchable", async () => {
  const field = await mention();
  fireEvent.keyDown(field, { key: " " });
  expect(screen.getByRole("listbox")).toBeTruthy();
});

it("reports file search failures and handles an empty retry", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const error = new Error("offline");
  api.files.mockRejectedValueOnce(error).mockResolvedValueOnce(null);
  const { result } = renderHook(useFileSearch, { wrapper: FileSearchProvider });
  expect(api.files).not.toHaveBeenCalled();
  await act(async () => {
    result.current.setCurrentProjectPath("/repo");
    result.current.setQuery("x");
  });
  expect(log).toHaveBeenCalledWith("file search failed: ", error);
  await act(async () => result.current.setQuery("y"));
  expect(api.files).toHaveBeenCalledTimes(2);
  expect(result.current.searchResults).toEqual([]);
});

it("requires a file search provider", () => {
  expect(() => renderHook(useFileSearch)).toThrow(/FileSearchProvider/);
});

it("renders user text literally and assistant Markdown with only safe links and no raw HTML", () => {
  const messages = [
    { id: "1", role: "user", text: "**literal**" },
    {
      id: "2",
      role: "assistant",
      text: "**bold** [safe](https://example.com) [unsafe](javascript:bad()) <script>bad()</script>",
    },
    { id: "3", role: "assistant", text: "" },
  ];
  const working = () => screen.queryByText("Working…", { selector: ".shimmer-text-muted" });
  api.session.mockReturnValue({ messages, thinking: true });
  const { container, rerender } = render(<ChatMessages />, { wrapper: AiChatProvider });
  expect(screen.getByText("**literal**")).toBeTruthy();
  expect(screen.getByText("bold").tagName).toBe("STRONG");
  const link = screen.getByRole("link", { name: "safe" });
  expect(link.getAttribute("href")).toBe("https://example.com");
  expect(link.getAttribute("rel")).toContain("noopener");
  expect(screen.getByText("unsafe").tagName).toBe("SPAN");
  expect(container.querySelector("script")).toBeNull();
  expect(working()).toBeTruthy();
  api.session.mockReturnValue({ messages, thinking: false });
  rerender(<ChatMessages />);
  expect(working()).toBeNull();
});

it("follows the reply until the reader scrolls up, then offers a jump back", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const scrollTo = vi.fn();
  const show = (text: string) =>
    api.session.mockReturnValue({
      messages: [
        { id: "1", role: "user", text: "question" },
        { id: "2", role: "assistant", text },
      ],
      thinking: false,
    });
  show("one");
  const { rerender } = render(<ChatMessages />, { wrapper: AiChatProvider });
  const viewport = screen.getByRole("list", { name: "Messages" }).parentElement!;
  Object.defineProperties(viewport, {
    scrollHeight: { value: 1000 },
    clientHeight: { value: 100 },
    scrollTo: { value: scrollTo },
  });
  viewport.scrollTop = 900;
  fireEvent.scroll(viewport);
  show("one two");
  rerender(<ChatMessages />);
  expect(scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: "auto" });

  scrollTo.mockClear();
  viewport.scrollTop = 400;
  fireEvent.scroll(viewport);
  show("one two three");
  rerender(<ChatMessages />);
  expect(scrollTo).not.toHaveBeenCalled();
  fireEvent.click(button("Jump to latest"));
  expect(scrollTo).toHaveBeenCalledOnce();
  expect(screen.queryByText("Jump to latest")).toBeNull();
});
