// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AIWindow } from "./AIWindow";
import { useAIChat } from "./context/useAIChat";

// jsdom has no matchMedia, and AIWindow reads it on import. Wide layout on a
// dark system, until a test narrows the window.
const narrow = vi.hoisted(() => {
  const media = { matches: false, listeners: new Set<() => void>() };
  window.matchMedia = ((query: string) => ({
    get matches() {
      return query.includes("max-width") && media.matches;
    },
    addEventListener: (_: string, listener: () => void) => media.listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => media.listeners.delete(listener),
  })) as unknown as typeof window.matchMedia;
  return media;
});
function setNarrow(matches: boolean) {
  act(() => {
    narrow.matches = matches;
    narrow.listeners.forEach((listener) => listener());
  });
}

const api = vi.hoisted(() => ({
  getProjects: { query: vi.fn() },
  getAllThreads: { query: vi.fn() },
  addThread: { mutate: vi.fn() },
  deleteThread: { mutate: vi.fn() },
  addProject: { mutate: vi.fn() },
  listDirectories: { query: vi.fn() },
}));

const composerEscape = vi.hoisted(() => vi.fn());

vi.mock("./utils/trpc", () => ({ trpcClient: api }));
vi.mock("./components/Composer", async (original) => ({
  ...(await original<typeof import("./components/Composer")>()),
  // Its draft and window-level Esc are what visiting Settings must not disturb.
  default: function Draft() {
    useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") composerEscape();
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, []);
    return <textarea id="composer-input" aria-label="Message Novus" />;
  },
}));
vi.mock("./components/ChatView", async (original) => ({
  ...(await original<typeof import("./components/ChatView")>()),
  default: function Messages() {
    return <output>{useAIChat().model.model}</output>;
  },
}));

const projects = [
  { id: "a", name: "Alpha", path: "/Alpha" },
  { id: "b", name: "Beta", path: "C:\\Beta" },
];
const thread = {
  id: "1", name: "Discuss", project_id: "b", project_path: "C:\\Beta",
  project_name: "Beta", model: "gpt-6.3-astra", running: false,
  created_at: Date.now() - 3_600_000,
};
const home = { path: "/home", parent: "/", directories: [{ name: "repo", path: "/home/repo" }] };
const repo = { path: "/home/repo", parent: "/home", directories: [] };
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const banner = () => screen.getByRole("banner").textContent;
const chatRow = () => screen.findByRole("button", { name: /^Discuss/ });
/** Opens the menu next to New chat and picks an item. */
async function pickFromNewChatMenu(item: RegExp) {
  fireEvent.click(await screen.findByRole("button", { name: /^More ways to start/ }));
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}
async function openFolderPicker() {
  await pickFromNewChatMenu(/^Add project/);
  await screen.findByRole("button", { name: "repo" });
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  api.getProjects.query.mockResolvedValue(projects);
  api.getAllThreads.query.mockResolvedValue([]);
  api.addThread.mutate.mockResolvedValue({ id: "new", name: "Created" });
  api.listDirectories.query.mockImplementation(async ({ path }) => path === repo.path ? repo : home);
});

afterEach(() => {
  cleanup();
  narrow.matches = false;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(<QueryClientProvider client={client}><AIWindow /></QueryClientProvider>);
}

test("opening a chat restores its model, breadcrumb and default project for shortcuts", async () => {
  api.getAllThreads.query.mockResolvedValue([
    thread, { ...thread, id: "2", name: "Busy", model: null, running: true },
  ]);
  mount();
  expect(screen.getByText("Loading chats")).toBeTruthy();
  const row = await chatRow();
  for (const detail of ["Beta", "1h"]) expect(row.textContent).toContain(detail);
  expect(screen.getByRole("button", { name: /^Busy.*Responding/ })).toBeTruthy();
  expect(screen.getByText("gpt-6-luna")).toBeTruthy();
  fireEvent.click(row);
  expect(row.getAttribute("aria-current")).toBe("page");
  expect(screen.getByText("gpt-6.3-astra")).toBeTruthy();
  expect(banner()).toBe("BetaDiscuss");
  fireEvent.keyDown(window, { key: "n" });
  expect(api.addThread.mutate).not.toHaveBeenCalled();
  fireEvent.keyDown(window, { key: "N", metaKey: true });
  await screen.findByText("Created");
  expect(api.addThread.mutate).toHaveBeenCalledWith({ projectId: "b", threadName: "Untitled chat" });
});

test("failed deletion keeps the chat open until a confirmed context menu deletion", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  api.getAllThreads.query.mockResolvedValue([thread]);
  api.deleteThread.mutate.mockRejectedValueOnce(new Error("offline"));
  mount();
  const row = await chatRow();
  fireEvent.click(row);
  fireEvent.click(button("Options for Discuss"));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Delete chat" }));
  await screen.findByRole("alertdialog");
  expect(api.deleteThread.mutate).not.toHaveBeenCalled();
  click("Delete chat");
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't delete this chat");
  expect(error).toHaveBeenCalledWith("Failed to delete chat", expect.any(Error));
  expect(row.getAttribute("aria-current")).toBe("page");
  fireEvent.contextMenu(row);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Delete chat" }));
  await screen.findByRole("alertdialog");
  click("Delete chat");
  await waitFor(() => expect(banner()).toBe(""));
  expect(api.deleteThread.mutate).toHaveBeenLastCalledWith({ threadID: "1" });
});

test("a chat that is replying can't be deleted", async () => {
  api.getAllThreads.query.mockResolvedValue([{ ...thread, running: true }]);
  mount();
  await chatRow();
  fireEvent.click(button("Options for Discuss"));
  const item = await screen.findByRole("menuitem", { name: /Stop the reply before deleting/ });
  expect(item.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(item);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("retrying a failed list allows creation in the default or an explicit project", async () => {
  api.getAllThreads.query.mockRejectedValueOnce(new Error("offline"));
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  api.addThread.mutate.mockRejectedValueOnce(new Error("offline"));
  mount();
  fireEvent.click(await screen.findByText("Try again"));
  await screen.findByText(/No chats yet/);
  fireEvent.click(screen.getByTitle("New chat in Alpha"));
  await waitFor(() => expect(error).toHaveBeenCalledWith("Failed to create chat", expect.any(Error)));
  expect(api.addThread.mutate).toHaveBeenCalledWith(expect.objectContaining({ projectId: "a" }));
  await pickFromNewChatMenu(/^Beta/);
  await screen.findByText("Created");
  expect(banner()).toBe("BetaCreated");
  await pickFromNewChatMenu(/^Add project/);
  await screen.findByRole("dialog");
});

test("empty sidebar opens a folder picker and restores focus on dismissal", async () => {
  api.getProjects.query.mockResolvedValue([]);
  mount();
  await screen.findByText(/Add a project folder/);
  fireEvent.keyDown(window, { key: "n", ctrlKey: true });
  expect(api.addThread.mutate).not.toHaveBeenCalled();
  const prompt = button("Add project");
  prompt.focus();
  fireEvent.click(prompt);
  const dialog = await screen.findByRole("dialog");
  await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(prompt));
});

test("folder picker blocks stale selections, navigates up and home, then opens the selected folder", async () => {
  api.addProject.mutate.mockResolvedValue({ id: "repo", path: repo.path });
  mount();
  await openFolderPicker();
  const pending = Promise.withResolvers<typeof repo>();
  api.listDirectories.query.mockReturnValueOnce(pending.promise);
  click("repo");
  expect(button("Open this folder").hasAttribute("disabled")).toBe(true);
  expect(button("repo").hasAttribute("disabled")).toBe(true);
  pending.resolve(repo);
  await screen.findByText(/no subfolders/);
  click("Parent folder");
  await screen.findByText("repo");
  click("repo");
  await screen.findByText(/no subfolders/);
  click("Home folder");
  await screen.findByText("repo");
  click("repo");
  await screen.findByText(/no subfolders/);
  click("Open this folder");
  await screen.findByText("Created");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(api.addProject.mutate).toHaveBeenCalledWith({ projectName: "repo", path: repo.path });
  expect(api.addThread.mutate).toHaveBeenCalledWith(expect.objectContaining({ projectId: "repo" }));
});

test("failed navigation offers a way back", async () => {
  mount();
  await openFolderPicker();
  api.listDirectories.query.mockRejectedValueOnce(new Error("offline"));
  click("repo");
  fireEvent.click(await screen.findByText("Go back"));
  await screen.findByText("repo");
  expect(api.listDirectories.query).toHaveBeenLastCalledWith({ path: home.path });
});

test("failed navigation can be retried without selecting a folder", async () => {
  mount();
  await openFolderPicker();
  api.listDirectories.query.mockRejectedValueOnce(new Error("offline"));
  click("repo");
  fireEvent.click(await screen.findByText("Try again"));
  await screen.findByText(/no subfolders/);
  click("Cancel");
  expect(api.addProject.mutate).not.toHaveBeenCalled();
});

test("the sidebar can be hidden and shown again", async () => {
  mount();
  await screen.findByText(/No chats yet/);
  expect(screen.getByRole("navigation", { name: "Chats" })).toBeTruthy();
  click("Hide sidebar");
  expect(screen.queryByRole("navigation")).toBeNull();
  expect(document.activeElement).toBe(button("Show sidebar"));
  fireEvent.keyDown(window, { key: "b", ctrlKey: true });
  expect(screen.getByRole("navigation", { name: "Chats" })).toBeTruthy();
});

const composer = () => screen.queryByRole("textbox", { name: "Message Novus" });
const settingsHeading = () => screen.queryByRole("heading", { level: 1, name: "Settings" });
const settingsButton = () => screen.getByRole("button", { name: /^Settings/ });
const radio = (name: string) => screen.getByRole("radio", { name });
const pressComma = () =>
  fireEvent.keyDown(document.activeElement!, { key: ",", metaKey: true });
const pressEscape = () => fireEvent.keyDown(document.activeElement!, { key: "Escape" });

test("settings opens from the sidebar and Back returns to the open chat", async () => {
  api.getAllThreads.query.mockResolvedValue([thread]);
  mount();
  const row = await chatRow();
  fireEvent.click(row);
  expect(settingsButton().getAttribute("aria-current")).toBeNull();
  fireEvent.click(settingsButton());
  expect(settingsHeading()).toBeTruthy();
  expect(composer()).toBeNull();
  // One current page: Settings, not the chat it covers
  expect(settingsButton().getAttribute("aria-current")).toBe("page");
  expect(row.getAttribute("aria-current")).toBeNull();
  // Opening it again changes nothing
  fireEvent.click(settingsButton());
  expect(settingsHeading()).toBeTruthy();
  click("Back to chat");
  expect(settingsHeading()).toBeNull();
  expect(composer()).toBeTruthy();
  expect(banner()).toBe("BetaDiscuss");
  expect(row.getAttribute("aria-current")).toBe("page");
});

test("the shortcut toggles settings, keeping the draft and handing focus back", async () => {
  mount();
  await screen.findByText(/No chats yet/);
  const input = composer() as HTMLTextAreaElement;
  fireEvent.change(input, { target: { value: "half a thought" } });
  input.focus();
  fireEvent.keyDown(input, { key: "," });
  expect(settingsHeading()).toBeNull();
  fireEvent.keyDown(input, { key: ",", ctrlKey: true, isComposing: true });
  expect(settingsHeading()).toBeNull();
  pressComma();
  expect(settingsHeading()).toBeTruthy();
  expect(document.activeElement).toBe(radio("Novus"));
  pressComma();
  expect(settingsHeading()).toBeNull();
  expect(composer()).toBe(input);
  expect(input.value).toBe("half a thought");
  expect(document.activeElement).toBe(input);
});

test("Escape leaves settings without reaching the composer", async () => {
  mount();
  await screen.findByText(/No chats yet/);
  (document.activeElement as HTMLElement).blur();
  pressEscape();
  expect(composerEscape).toHaveBeenCalledOnce();
  pressComma();
  pressEscape();
  expect(settingsHeading()).toBeNull();
  expect(composerEscape).toHaveBeenCalledOnce();
  // Nothing had focus before, so the composer gets it
  expect(document.activeElement).toBe(composer());
});

test("an open menu keeps the shortcuts from switching views", async () => {
  mount();
  fireEvent.click(await screen.findByRole("button", { name: /^More ways to start/ }));
  await screen.findByRole("menuitem", { name: /^Alpha/ });
  fireEvent.keyDown(window, { key: ",", metaKey: true });
  expect(screen.queryByText("Appearance")).toBeNull();
});

test("opening or starting a chat leaves settings", async () => {
  api.getAllThreads.query.mockResolvedValue([thread]);
  mount();
  fireEvent.click(await chatRow());
  fireEvent.click(settingsButton());
  // The chat that's already open counts too
  fireEvent.click(await chatRow());
  expect(settingsHeading()).toBeNull();
  fireEvent.click(settingsButton());
  fireEvent.keyDown(window, { key: "n", ctrlKey: true });
  expect(settingsHeading()).toBeNull();
  await screen.findByText("Created");
});

test("adding a project from settings opens its first chat", async () => {
  api.addProject.mutate.mockResolvedValue({ id: "repo", path: repo.path });
  mount();
  await screen.findByText(/No chats yet/);
  fireEvent.click(settingsButton());
  await openFolderPicker();
  click("repo");
  await screen.findByText(/no subfolders/);
  click("Open this folder");
  await screen.findByText("Created");
  expect(settingsHeading()).toBeNull();
});

test("without a project the new chat shortcut stays in settings", async () => {
  api.getProjects.query.mockResolvedValue([]);
  mount();
  await screen.findByText(/Add a project folder/);
  fireEvent.click(settingsButton());
  fireEvent.keyDown(window, { key: "n", ctrlKey: true });
  expect(settingsHeading()).toBeTruthy();
  expect(api.addThread.mutate).not.toHaveBeenCalled();
});

test("themes switch by click and arrow keys as one tab stop", async () => {
  mount();
  await screen.findByText(/No chats yet/);
  fireEvent.click(settingsButton());
  expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeTruthy();
  const applied = () => document.documentElement.dataset.theme;
  const checked = () =>
    screen.getAllByRole("radio").filter((el) => el.getAttribute("aria-checked") === "true");
  const tabStops = () => screen.getAllByRole("radio").filter((el) => el.tabIndex === 0);

  expect(checked()).toEqual([radio("Novus")]);
  fireEvent.click(radio("Dark"));
  expect(applied()).toBe("dark");
  expect(checked()).toEqual([radio("Dark")]);
  expect(tabStops()).toEqual([radio("Dark")]);

  radio("Dark").focus();
  for (const [key, name] of [
    ["ArrowRight", "Novus"], ["ArrowDown", "Light"], ["ArrowUp", "Novus"], ["ArrowLeft", "Dark"],
  ]) {
    fireEvent.keyDown(document.activeElement!, { key });
    expect(document.activeElement).toBe(radio(name));
    expect(checked()).toEqual([radio(name)]);
    expect(tabStops()).toEqual([radio(name)]);
    expect(applied()).toBe(name.toLowerCase());
  }
  fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft", altKey: true });
  fireEvent.keyDown(document.activeElement!, { key: "a" });
  expect(applied()).toBe("dark");
});

test("in a narrow window the drawer closes for settings, and Escape closes it first", async () => {
  mount();
  await screen.findByText(/No chats yet/);
  setNarrow(true);
  expect(screen.queryByRole("dialog", { name: "Chats" })).toBeNull();
  click("Show sidebar");
  fireEvent.click(settingsButton());
  expect(screen.queryByRole("dialog", { name: "Chats" })).toBeNull();
  expect(settingsHeading()).toBeTruthy();
  click("Show sidebar");
  // Off the toggle, whose tooltip would take the first Escape
  act(() => settingsButton().focus());
  await waitFor(() => expect(screen.queryByText("Hide sidebar")).toBeNull());
  pressEscape();
  expect(screen.queryByRole("dialog", { name: "Chats" })).toBeNull();
  expect(settingsHeading()).toBeTruthy();
  // The Settings button that opened the page went with the drawer
  radio("Novus").focus();
  pressEscape();
  expect(settingsHeading()).toBeNull();
  expect(document.activeElement).toBe(composer());
  setNarrow(false);
  expect(screen.getByRole("navigation", { name: "Chats" })).toBeTruthy();
});

test("Tab cycles inside the narrow drawer, which ends at Settings", async () => {
  // jsdom has no layout, and the trap skips controls without a box
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  mount();
  await screen.findByText(/No chats yet/);
  setNarrow(true);
  click("Show sidebar");
  const first = button("Hide sidebar");
  const last = settingsButton();
  const tab = (shiftKey = false) =>
    fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey });
  act(() => first.focus());
  tab(true);
  expect(document.activeElement).toBe(last);
  tab();
  expect(document.activeElement).toBe(first);
  // Between the ends the browser moves focus itself
  expect(tab()).toBe(true);
  expect(document.activeElement).toBe(first);
});
