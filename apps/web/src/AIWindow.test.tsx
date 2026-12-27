// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AIWindow } from "./AIWindow";
import SettingsPage from "./components/SettingsPage";
import { useAIChat } from "./context/useAIChat";

// jsdom has no matchMedia, and AIWindow reads it on import. Wide layout.
vi.hoisted(() => {
  window.matchMedia = (() => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

const api = vi.hoisted(() => ({
  getProjects: { query: vi.fn() },
  getAllThreads: { query: vi.fn() },
  addThread: { mutate: vi.fn() },
  deleteThread: { mutate: vi.fn() },
  setThreadSettled: { mutate: vi.fn() },
  addProject: { mutate: vi.fn() },
  listDirectories: { query: vi.fn() },
}));

vi.mock("./utils/trpc", () => ({ trpcClient: api }));
vi.mock("./components/Composer", async (original) => ({
  ...(await original<typeof import("./components/Composer")>()),
  default: () => null,
}));
vi.mock("./components/ChatView", () => ({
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
  project_name: "Beta", model: "gpt-6.3-astra", running: false, settled: false,
};
const home = { path: "/home", parent: "/", directories: [{ name: "repo", path: "/home/repo" }] };
const repo = { path: "/home/repo", parent: "/home", directories: [] };
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const banner = () => screen.getByRole("banner").textContent;
const chatRow = () => screen.findByRole("button", { name: /^Discuss/ });
/** Opens the menu next to New chat and picks an item. */
async function pickFromNewChatMenu(item: RegExp) {
  fireEvent.keyDown(await screen.findByRole("button", { name: /^More ways to start/ }), { key: "Enter" });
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
  fireEvent.contextMenu(row);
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
  fireEvent.contextMenu(await chatRow());
  const item = await screen.findByRole("menuitem", { name: /Stop the reply before deleting/ });
  expect(item.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(item);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("settling moves a chat into the Settled dropdown and unsettling brings it back", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  let settled = false;
  api.getAllThreads.query.mockImplementation(async () => [
    { ...thread, settled }, { ...thread, id: "2", name: "Other" },
  ]);
  api.setThreadSettled.mutate.mockImplementation(async (input) => { settled = input.settled; });
  api.setThreadSettled.mutate.mockRejectedValueOnce(new Error("offline"));
  mount();
  fireEvent.click(await chatRow());
  expect(screen.queryByRole("button", { name: /^Settled/ })).toBeNull();
  click("Settle Discuss");
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't move this chat");
  expect(error).toHaveBeenCalledWith("Failed to settle chat", expect.any(Error));
  click("Settle Discuss");
  const dropdown = await screen.findByRole("button", { name: /^Settled/ });
  expect(api.setThreadSettled.mutate).toHaveBeenLastCalledWith({ threadID: "1", settled: true });
  expect(dropdown.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("button", { name: /^Discuss/ })).toBeNull();
  expect(banner()).toBe("BetaDiscuss");
  fireEvent.click(dropdown);
  await chatRow();
  click("Unsettle Discuss");
  await waitFor(() => expect(screen.queryByRole("button", { name: /^Settled/ })).toBeNull());
  expect(button("Settle Discuss")).toBeTruthy();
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
  expect(dialog.contains(document.activeElement)).toBe(true);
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

test("settings mounts and the sidebar can be hidden and shown again", async () => {
  const settings = render(<SettingsPage />);
  expect(settings.container.firstElementChild).toBeTruthy();
  settings.unmount();
  mount();
  await screen.findByText(/No chats yet/);
  expect(screen.getByRole("navigation", { name: "Chats" })).toBeTruthy();
  click("Hide sidebar");
  expect(screen.queryByRole("navigation")).toBeNull();
  expect(document.activeElement).toBe(button("Show sidebar"));
  fireEvent.keyDown(window, { key: "b", ctrlKey: true });
  expect(screen.getByRole("navigation", { name: "Chats" })).toBeTruthy();
});
