import path from "node:path";
import { beforeEach, afterEach, it, expect, vi } from "vitest";

const shell = vi.hoisted(() => ({
  quit: vi.fn(),
  switch: vi.fn(),
  send: vi.fn(),
  url: vi.fn(),
  file: vi.fn(),
  icon: vi.fn(),
  create: vi.fn(),
  open: vi.fn(),
  invoke: vi.fn(),
  expose: vi.fn(),
  startServer: vi.fn(),
  stopServer: vi.fn(),
  external: vi.fn(),
  overlay: vi.fn(),
  windowOpen: vi.fn(),
  theme: { shouldUseDarkColors: false, themeSource: "system", on: vi.fn() },
  handlers: new Map<string, (...args: any[]) => any>(),
  packaged: false,
  squirrel: false,
}));
vi.mock("electron", () => ({
  app: {
    get isPackaged() {
      return shell.packaged;
    },
    getAppPath: () => "/dev",
    dock: { setIcon: shell.icon },
    commandLine: { appendSwitch: shell.switch },
    quit: shell.quit,
    whenReady: () => ({
      then: (ready: () => Promise<void>) => shell.handlers.set("ready", ready),
    }),
    on: shell.handlers.set.bind(shell.handlers),
  },
  BrowserWindow: class {
    constructor(options: unknown) {
      shell.create(options);
    }
    static getAllWindows() {
      return [];
    }
    webContents = {
      send: shell.send,
      setWindowOpenHandler: shell.windowOpen,
    };
    isDestroyed = () => false;
    setTitleBarOverlay = shell.overlay;
    loadURL = shell.url;
    loadFile = shell.file;
  },
  ipcMain: { handle: shell.handlers.set.bind(shell.handlers) },
  dialog: { showOpenDialog: shell.open },
  nativeTheme: shell.theme,
  shell: { openExternal: shell.external },
  contextBridge: { exposeInMainWorld: shell.expose },
  ipcRenderer: { invoke: shell.invoke },
}));
vi.mock("electron-squirrel-startup", () => ({
  get default() {
    return shell.squirrel;
  },
}));
vi.mock("../../server/index.ts", () => shell);

function platform(name: string, arch = "arm64", args: string[] = []) {
  vi.stubGlobal(
    "process",
    new Proxy(process, {
      get(target, key) {
        if (key === "platform") return name;
        if (key === "arch") return arch;
        if (key === "resourcesPath") return "/resources";
        if (key === "argv") return ["novus", ...args];
        return Reflect.get(target, key);
      },
    }),
  );
}
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  shell.handlers.clear();
  shell.packaged = false;
  shell.squirrel = false;
  shell.theme.shouldUseDarkColors = false;
  shell.theme.themeSource = "system";
  shell.stopServer.mockResolvedValue(undefined);
  vi.stubEnv("LIGHTCODE_CODEX_PATH", "/dev/codex");
  vi.stubGlobal("MAIN_WINDOW_VITE_DEV_SERVER_URL", "http://localhost:5173");
  vi.stubGlobal("MAIN_WINDOW_VITE_NAME", "renderer");
  platform("darwin");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
const fire = (name: string, ...args: unknown[]) =>
  shell.handlers.get(name)!(...args);

it("loads the dev renderer, exposes folder selection and reports server readiness", async () => {
  await import("../src/main");
  expect(fire("server:getStatus")).toBe("Stopped");
  await fire("ready");
  expect(shell.startServer).toHaveBeenCalledOnce();
  expect(shell.url).toHaveBeenCalledWith("http://localhost:5173");
  expect(shell.icon).toHaveBeenCalledWith(
    path.join("/dev", "assets", "novus.png"),
  );
  expect(shell.send).toHaveBeenCalledWith("server:status", "Ready");
  expect(fire("server:getStatus")).toBe("Ready");
  expect(process.env.LIGHTCODE_CODEX_PATH).toBe("/dev/codex");
  fire("dialog.openFolder");
  expect(shell.open).toHaveBeenCalledWith({ properties: ["openDirectory"] });
  fire("window-all-closed");
  expect(shell.quit).not.toHaveBeenCalled();
  fire("activate");
  expect(shell.create).toHaveBeenCalledTimes(2);
});

it("loads packaged Wayland resources and respects --no-server", async () => {
  shell.packaged = true;
  platform("linux", "x64", ["--no-server"]);
  vi.stubEnv("XDG_SESSION_TYPE", "wayland");
  vi.stubGlobal("MAIN_WINDOW_VITE_DEV_SERVER_URL", undefined);
  await import("../src/main");
  await fire("ready");
  expect(shell.switch).toHaveBeenCalledWith("class", "novus");
  expect(shell.switch).toHaveBeenCalledWith("disable-features", "Vulkan");
  expect(shell.file).toHaveBeenCalledWith(
    expect.stringContaining(path.join("renderer", "renderer", "index.html")),
  );
  expect(process.env.LIGHTCODE_CODEX_PATH).toBe(
    path.join("/resources", "x86_64-unknown-linux-musl", "bin", "codex"),
  );
  expect(fire("server:getStatus")).toBe("Disabled");
  expect(shell.startServer).not.toHaveBeenCalled();
  fire("before-quit", { preventDefault: vi.fn() });
  expect(shell.stopServer).not.toHaveBeenCalled();
  fire("window-all-closed");
  expect(shell.quit).toHaveBeenCalledOnce();
});

it.each([false, true])(
  "waits for shutdown and lets the second quit proceed (failure=%s)",
  async (fail) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    if (fail) {
      shell.startServer.mockRejectedValueOnce(new Error("busy"));
      shell.stopServer.mockRejectedValueOnce(new Error("closed"));
    }
    await import("../src/main");
    await fire("ready");
    expect(fire("server:getStatus")).toBe(fail ? "Stopped (error)" : "Ready");
    const event = { preventDefault: vi.fn() };
    const quit = new Promise<void>((resolve) =>
      shell.quit.mockImplementationOnce(() => resolve()),
    );
    fire("before-quit", event);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    await quit;
    fire("before-quit", event);
    expect(shell.stopServer).toHaveBeenCalledOnce();
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledTimes(fail ? 2 : 0);
  },
);

it("opens web and mail links in the system browser and blocks everything else", async () => {
  await import("../src/main");
  await fire("ready");
  const open = shell.windowOpen.mock.calls[0][0];
  for (const url of ["https://example.com", "mailto:a@example.com"]) {
    expect(open({ url })).toEqual({ action: "deny" });
    expect(shell.external).toHaveBeenLastCalledWith(url);
  }
  expect(open({ url: "file:///etc/passwd" })).toEqual({ action: "deny" });
  expect(shell.external).toHaveBeenCalledTimes(2);
});

it("recolors the Linux title bar when the system theme changes", async () => {
  platform("linux", "x64");
  await import("../src/main");
  await fire("ready");
  expect(shell.create).toHaveBeenCalledWith(
    expect.objectContaining({
      titleBarOverlay: expect.objectContaining({ color: "#f6f6f3" }),
    }),
  );
  const [event, update] = shell.theme.on.mock.calls[0];
  expect(event).toBe("updated");
  shell.theme.shouldUseDarkColors = true;
  update();
  expect(shell.overlay).toHaveBeenCalledWith(
    expect.objectContaining({ color: "#0b1414" }),
  );
});

it("paints the window buttons and native UI in the theme the web app reports", async () => {
  platform("linux", "x64");
  await import("../src/main");
  // Before there is a window, the choice is kept for its first paint
  fire("theme:set", {}, "dark");
  expect(shell.overlay).not.toHaveBeenCalled();
  await fire("ready");
  expect(shell.create).toHaveBeenCalledWith(
    expect.objectContaining({
      titleBarOverlay: { color: "#09090b", symbolColor: "#fafafa", height: 44 },
    }),
  );
  for (const [theme, color, symbolColor, source] of [
    ["novus", "#0b1414", "#f4efe3", "dark"],
    ["light", "#f6f6f3", "#102221", "light"],
    ["dark", "#09090b", "#fafafa", "dark"],
  ]) {
    fire("theme:set", {}, theme);
    expect(shell.overlay).toHaveBeenLastCalledWith({ color, symbolColor, height: 44 });
    expect(shell.theme.themeSource).toBe(source);
  }
  // The system changing no longer matters, and unknown themes are ignored
  shell.theme.on.mock.calls[0][1]();
  expect(shell.overlay).toHaveBeenLastCalledWith(expect.objectContaining({ color: "#09090b" }));
  const calls = shell.overlay.mock.calls.length;
  for (const theme of ["sepia", "toString", null]) fire("theme:set", {}, theme);
  expect(shell.overlay).toHaveBeenCalledTimes(calls);
  expect(shell.theme.themeSource).toBe("dark");
});

it("sets only the native mode on macOS, which has no title bar overlay", async () => {
  await import("../src/main");
  await fire("ready");
  fire("theme:set", {}, "light");
  expect(shell.theme.themeSource).toBe("light");
  expect(shell.overlay).not.toHaveBeenCalled();
});

it("quits on Squirrel startup and resolves the packaged Windows executable", async () => {
  shell.squirrel = true;
  shell.packaged = true;
  platform("win32", "x64");
  await import("../src/main");
  expect(shell.quit).toHaveBeenCalledOnce();
  expect(process.env.LIGHTCODE_CODEX_PATH).toBe(
    path.join("/resources", "x86_64-pc-windows-msvc", "bin", "codex.exe"),
  );
});

it("rejects unsupported packaged targets", async () => {
  shell.packaged = true;
  platform("linux", "ia32");
  await expect(import("../src/server-env")).rejects.toThrow(
    "Unsupported Codex target: linux-ia32",
  );
});

it("exposes only the folder picker and theme through preload", async () => {
  await import("../src/preload");
  const [name, api] = shell.expose.mock.calls[0];
  expect(name).toBe("electronAPI");
  expect(Object.keys(api)).toEqual(["openFolder", "setTheme"]);
  shell.invoke.mockResolvedValueOnce({ filePaths: ["/repo"] });
  expect(await api.openFolder()).toEqual({ filePaths: ["/repo"] });
  expect(shell.invoke).toHaveBeenCalledWith("dialog.openFolder");
  await api.setTheme("dark");
  expect(shell.invoke).toHaveBeenCalledWith("theme:set", "dark");
});
