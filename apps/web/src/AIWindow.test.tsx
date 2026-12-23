// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AIWindow } from "./AIWindow";
import SettingsPage from "./components/SettingsPage";
import { useAIChat } from "./context/useAIChat";
import { aiTheme, aiThemeClassNames } from "./theme";

const api = vi.hoisted(() => ({
  getProjects: { query: vi.fn() },
  getAllThreads: { query: vi.fn() },
  addThread: { mutate: vi.fn() },
  deleteThread: { mutate: vi.fn() },
  addProject: { mutate: vi.fn() },
  listDirectories: { query: vi.fn() },
}));

vi.mock("./utils/trpc", () => ({ trpcClient: api }));
vi.mock("./components/Composer", () => ({ default: () => null }));
vi.mock("./components/ChatView", () => ({
  default: function Messages({ bottomInset }: { bottomInset: number }) {
    return <output>{useAIChat().model.model} at {bottomInset}</output>;
  },
}));

const projects = [
  { id: "a", name: "Alpha", path: "/Alpha" },
  { id: "b", name: "Beta", path: "C:\\Beta" },
];
const thread = {
  id: "1", name: "Discuss", project_id: "b", project_path: "C:\\Beta",
  project_name: "Beta", model: "gpt-6.3-astra", running: false,
};
const home = { path: "/home", parent: "/", directories: [{ name: "repo", path: "/home/repo" }] };
const repo = { path: "/home/repo", parent: "/home", directories: [] };
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));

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
  const row = await screen.findByTitle("Discuss · Beta");
  expect(screen.getByText("Responding")).toBeTruthy();
  expect(screen.getByText("gpt-6-luna at 24")).toBeTruthy();
  fireEvent.click(row);
  expect(row.getAttribute("aria-current")).toBe("page");
  expect(screen.getByText("gpt-6.3-astra at 24")).toBeTruthy();
  expect(screen.getByRole("banner").textContent).toBe("Beta/Discuss");
  fireEvent.keyDown(window, { key: "n" });
  expect(api.addThread.mutate).not.toHaveBeenCalled();
  fireEvent.keyDown(window, { key: "N", metaKey: true });
  await screen.findByText("Created");
  expect(api.addThread.mutate).toHaveBeenCalledWith({ projectId: "b", threadName: "Untitled chat" });
});

test("failed deletion keeps the chat open until a successful context menu deletion", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  api.getAllThreads.query.mockResolvedValue([thread]);
  api.deleteThread.mutate.mockRejectedValueOnce(new Error("offline"));
  mount();
  const row = await screen.findByTitle("Discuss · Beta");
  fireEvent.click(row);
  click("Delete Discuss");
  await waitFor(() => expect(error).toHaveBeenCalledWith("Failed to delete chat", expect.any(Error)));
  expect(row.getAttribute("aria-current")).toBe("page");
  fireEvent.contextMenu(row);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
  await waitFor(() => expect(screen.getByRole("banner").textContent).toBe(""));
  expect(api.deleteThread.mutate).toHaveBeenLastCalledWith({ threadID: "1" });
});

test("retrying a failed list allows creation in the default or an explicit project", async () => {
  api.getAllThreads.query.mockRejectedValueOnce(new Error("offline"));
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  api.addThread.mutate.mockRejectedValueOnce(new Error("offline"));
  mount();
  fireEvent.click(await screen.findByText("Retry"));
  await screen.findByText(/No chats yet/);
  fireEvent.click(screen.getByTitle("New chat in Alpha"));
  await waitFor(() => expect(error).toHaveBeenCalledWith("Failed to create chat", expect.any(Error)));
  expect(api.addThread.mutate).toHaveBeenCalledWith(expect.objectContaining({ projectId: "a" }));
  fireEvent.keyDown(button("New chat in project"), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Beta" }));
  await screen.findByText("Created");
  expect(screen.getByRole("banner").textContent).toBe("Beta/Created");
  fireEvent.keyDown(button("New chat in project"), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: /Add project/ }));
  await screen.findByRole("dialog");
});

test("empty sidebar opens a folder picker and restores focus on dismissal", async () => {
  api.getProjects.query.mockResolvedValue([]);
  mount();
  await screen.findByText(/Add a project folder/);
  fireEvent.keyDown(window, { key: "n", ctrlKey: true });
  expect(api.addThread.mutate).not.toHaveBeenCalled();
  const [icon, prompt] = screen.getAllByRole("button", { name: "Add project" });
  prompt.focus();
  fireEvent.click(prompt);
  expect(document.activeElement).toBe(screen.getByRole("dialog"));
  fireEvent.keyDown(window, { key: "Escape" });
  expect(document.activeElement).toBe(prompt);
  fireEvent.click(icon);
  const dialog = screen.getByRole("dialog");
  fireEvent.mouseDown(dialog);
  expect(screen.getByRole("dialog")).toBe(dialog);
  fireEvent.mouseDown(dialog.parentElement!);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("folder picker blocks stale selections, navigates up and home, then opens the selected folder", async () => {
  api.addProject.mutate.mockResolvedValue({ id: "repo", path: repo.path });
  mount();
  click("Add project");
  await screen.findByText("repo");
  const pending = Promise.withResolvers<typeof repo>();
  api.listDirectories.query.mockReturnValueOnce(pending.promise);
  click("repo");
  expect(button("Open folder").hasAttribute("disabled")).toBe(true);
  expect(button("repo").hasAttribute("disabled")).toBe(true);
  pending.resolve(repo);
  await screen.findByText("No subfolders.");
  click("Parent folder");
  await screen.findByText("repo");
  click("repo");
  await screen.findByText("No subfolders.");
  click("Home folder");
  await screen.findByText("repo");
  click("repo");
  await screen.findByText("No subfolders.");
  click("Open folder");
  await screen.findByText("Created");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(api.addProject.mutate).toHaveBeenCalledWith({ projectName: "repo", path: repo.path });
  expect(api.addThread.mutate).toHaveBeenCalledWith(expect.objectContaining({ projectId: "repo" }));
});

test("failed navigation offers a way back", async () => {
  mount();
  click("Add project");
  await screen.findByText("repo");
  api.listDirectories.query.mockRejectedValueOnce(new Error("offline"));
  click("repo");
  fireEvent.click(await screen.findByText("Go back"));
  await screen.findByText("repo");
  expect(api.listDirectories.query).toHaveBeenLastCalledWith({ path: home.path });
});

test("failed navigation can be retried without selecting a folder", async () => {
  mount();
  click("Add project");
  await screen.findByText("repo");
  api.listDirectories.query.mockRejectedValueOnce(new Error("offline"));
  click("repo");
  fireEvent.click(await screen.findByText("Retry"));
  await screen.findByText("No subfolders.");
  click("Cancel");
  expect(api.addProject.mutate).not.toHaveBeenCalled();
});

test("settings mounts and the window uses shared canvas colors", () => {
  const settings = render(<SettingsPage />);
  expect(settings.container.firstElementChild).toBeTruthy();
  mount();
  expect(screen.getByRole("banner").style.background).toBe(aiTheme.background);
  expect(screen.getByRole("navigation").classList.contains(aiThemeClassNames.sidebar)).toBe(true);
});
