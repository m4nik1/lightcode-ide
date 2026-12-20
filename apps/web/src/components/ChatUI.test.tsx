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
  vi.spyOn(console, "log").mockImplementation(() => {});
  api.session.mockReturnValue({ sendQuery: api.send });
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
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

function StartTurn() {
  const { setTurn } = useAIChat();
  return <button onClick={() => setTurn(true)}>Start</button>;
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
  await screen.findByTitle("Send message (Enter)");
});

it("switches providers, reasoning and access through the toolbar menus", async () => {
  compose();
  for (const [from, to] of [
    ["GPT-6 Luna", "Opus 5.5"],
    ["Low", "High"],
    ["Auto", "Full access"],
  ]) {
    fireEvent.keyDown(button(from), { key: "Enter" });
    fireEvent.click(
      await screen.findByRole("menuitem", { name: new RegExp(to) }),
    );
    await screen.findByRole("button", { name: to });
  }
  expect(button("Opus 5.5")).toBeTruthy();
});

async function mention() {
  const field = compose();
  fireEvent.keyDown(field, { key: "@" });
  fireEvent.change(field, {
    target: { value: "check @ma later", selectionStart: 9 },
  });
  await screen.findByTitle("src/main.ts");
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

it.each(["Escape", " "])("dismisses mentions with %j", async (key) => {
  const field = await mention();
  fireEvent.keyDown(field, { key });
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(field.value).toBe("check @ma later");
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

it("renders user text literally and assistant Markdown without active links or raw HTML", () => {
  const messages = [
    { id: "1", role: "user", text: "**literal**" },
    {
      id: "2",
      role: "assistant",
      text: "**bold** [link](https://example.com) <script>bad()</script>",
    },
    { id: "3", role: "assistant", text: "" },
  ];
  api.session.mockReturnValue({ messages, thinking: true });
  const { container, rerender } = render(<ChatMessages />);
  expect(screen.getByText("**literal**")).toBeTruthy();
  expect(screen.getByText("bold").tagName).toBe("STRONG");
  expect(screen.getByText("link").tagName).toBe("SPAN");
  expect(container.querySelector("script")).toBeNull();
  expect(screen.getAllByText("Working")).toHaveLength(1);
  const viewport = container.firstElementChild as HTMLElement;
  Object.defineProperties(viewport, {
    scrollHeight: { value: 200 },
    clientHeight: { value: 100 },
  });
  viewport.scrollTop = 40;
  rerender(<ChatMessages bottomInset={80} />);
  expect(viewport.style.paddingBottom).toBe("80px");
  expect(viewport.scrollTop).toBe(40);
  api.session.mockReturnValue({ messages: [...messages], thinking: false });
  rerender(<ChatMessages bottomInset={80} />);
  expect(viewport.scrollTop).toBe(200);
  expect(screen.queryByText("Working")).toBeNull();
});
