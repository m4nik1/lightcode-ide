import { EventEmitter } from "node:events";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startServer, stopServer } from "../index.ts";
import CodexDriver from "../codexDriver.ts";
import Search from "../lightspeedSearch.ts";
import ClaudeDriver from "../claudeDriver.ts";

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  close: vi.fn(),
  client: vi.fn(),
  create: vi.fn(),
  query: vi.fn(),
  handler: vi.fn(),
  adapter: vi.fn(),
  http: vi.fn(),
}));
vi.mock("@lightcode/codex-protocol", () => ({
  CodexAppServerClient: class {
    constructor(options: unknown) {
      mocks.client(options);
    }
    connect = mocks.connect;
    close = mocks.close;
  },
}));
vi.mock("@anthropic-ai/claude-agent-sdk", () => ({ query: mocks.query }));
vi.mock("@ff-labs/fff-node", () => ({ FileFinder: { create: mocks.create } }));
vi.mock("../database/lightQueries.ts", () => ({}));
vi.mock("../appRouter.ts", () => ({ createAppRouter: () => ({}) }));
vi.mock("@trpc/server/adapters/standalone", () => ({
  createHTTPHandler: mocks.adapter,
}));
vi.mock("node:http", () => ({ createServer: mocks.http }));

function serverFixture() {
  const server = Object.assign(new EventEmitter(), {
    listening: true,
    listen: vi.fn((_port: number, _host: string, ready: () => void) => ready()),
    close: vi.fn((done: () => void) => done()),
  });
  mocks.http.mockReturnValue(server);
  return server;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.adapter.mockReturnValue(mocks.handler);
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("shares a pending startup, serves trusted preflights, and delegates other requests", async () => {
  const server = serverFixture();
  const start = startServer({ codexPathOverride: "/test/codex" });
  expect(startServer()).toBe(start);
  await start;
  await startServer();
  expect(mocks.client).toHaveBeenCalledWith(
    expect.objectContaining({ codexPathOverride: "/test/codex" }),
  );
  expect(mocks.connect).toHaveBeenCalledOnce();
  expect(server.listen).toHaveBeenCalledExactlyOnceWith(
    2024,
    "127.0.0.1",
    expect.any(Function),
  );
  expect(mocks.adapter.mock.calls[0][0].createContext()).toEqual({});
  const handle = mocks.http.mock.calls[0][0];
  for (const origin of [
    "null",
    "http://localhost:5173",
    "http://127.0.0.1:5174",
  ]) {
    const res = { setHeader: vi.fn(), end: vi.fn(), statusCode: 0 };
    handle({ method: "OPTIONS", headers: { origin } }, res);
    expect(res.statusCode).toBe(204);
    expect(res.end).toHaveBeenCalledOnce();
    expect(res.setHeader).toHaveBeenCalledWith(
      "Access-Control-Allow-Origin",
      origin,
    );
    expect(res.setHeader).toHaveBeenCalledWith("Vary", "Origin");
    expect(res.setHeader).toHaveBeenCalledWith(
      "Access-Control-Allow-Headers",
      "content-type,trpc-accept",
    );
  }
  expect(mocks.handler).not.toHaveBeenCalled();
  const req = {
    method: "GET",
    headers: { origin: "https://untrusted.example" },
  };
  const res = { setHeader: vi.fn() };
  handle(req, res);
  expect(res.setHeader).not.toHaveBeenCalled();
  expect(mocks.handler).toHaveBeenCalledWith(req, res);
  await stopServer();
  expect(server.close).toHaveBeenCalledBefore(mocks.close);
});

it("closes Codex after a bind error and allows a retry during shutdown", async () => {
  const server = serverFixture();
  server.listen.mockImplementationOnce(() => {
    server.emit("error", new Error("busy"));
  });
  await expect(startServer()).rejects.toThrow("busy");
  expect(mocks.close).toHaveBeenCalledOnce();
  await Promise.all([
    startServer({ host: "localhost", port: 0 }),
    stopServer(),
  ]);
  expect(server.listen).toHaveBeenLastCalledWith(
    0,
    "localhost",
    expect.any(Function),
  );
  expect(server.close).toHaveBeenCalledOnce();
  expect(mocks.close).toHaveBeenCalledTimes(2);
});

it("forwards Codex stream and interrupt calls without replacing results", () => {
  const client = {
    streamTurn: vi.fn(() => []),
    interruptTurn: vi.fn(async () => ({})),
  };
  const driver = new CodexDriver(
    client as unknown as ConstructorParameters<typeof CodexDriver>[0],
  );
  const params = { threadId: "thread", input: [] };
  expect(driver.getInstance()).toBe(client);
  expect(driver.streamTurn(params)).toBe(
    client.streamTurn.mock.results[0].value,
  );
  expect(client.streamTurn).toHaveBeenCalledWith(params);
  const interrupt = { threadId: "thread", turnId: "turn" };
  expect(driver.interruptTurn(interrupt)).toBe(
    client.interruptTurn.mock.results[0].value,
  );
  expect(client.interruptTurn).toHaveBeenCalledWith(interrupt);
});

it("dispatches the Claude prompt and resume options to the SDK", () => {
  vi.stubEnv("CLAUDE_CODE_PATH", "/fake");
  const stream = { close: vi.fn() };
  mocks.query.mockReturnValue(stream);
  expect(
    new ClaudeDriver().streamTurn(
      "hello",
      "session",
      "/repo",
      "model",
      "read-only",
      "build",
    ),
  ).toBe(stream);
  expect(mocks.query).toHaveBeenCalledWith({
    prompt: "hello",
    options: expect.objectContaining({
      resume: "session",
      cwd: "/repo",
      permissionMode: "dontAsk",
    }),
  });
});

it("reuses the scanned project and returns only filename and relative path", async () => {
  const search = new Search();
  const file = { fileName: "index.ts", relativePath: "src/index.ts" };
  const finder = {
    waitForScan: vi.fn(),
    fileSearch: vi.fn(() => ({
      ok: true,
      value: { items: [{ ...file, score: 99 }] },
    })),
  };
  mocks.create
    .mockReturnValueOnce({ ok: true, value: finder })
    .mockReturnValue({ ok: true, value: {} });
  const instance = await search.indexProject("/repo");
  expect(mocks.create).toHaveBeenCalledWith({ basePath: "/repo" });
  expect(await search.indexProject("/repo")).toBe(instance);
  expect(finder.waitForScan).toHaveBeenCalledExactlyOnceWith(250);
  expect(search.executeFileSearch(instance!, "index")).toEqual([file]);
  expect(finder.fileSearch).toHaveBeenCalledWith("index", { pageSize: 10 });
});

it("reports native indexing and search errors", async () => {
  const search = new Search();
  mocks.create.mockReturnValueOnce({ ok: false, error: "missing path" });
  await expect(search.indexProject("/missing")).rejects.toThrow("missing path");
  const finder = {
    waitForScan: vi.fn(),
    fileSearch: () => ({ ok: false, error: "scan failed" }),
  };
  mocks.create.mockReturnValueOnce({ ok: true, value: finder });
  const instance = await search.indexProject("/repo");
  expect(() => search.executeFileSearch(instance!, "test")).toThrow(
    "scan failed",
  );
});

it("rejects unavailable providers and uninitialized Codex streams", async () => {
  const { default: LightThread } = await import("../lightThread.ts");
  const thread = new LightThread(null!, null!);
  expect(thread.getInstance()).toBeNull();
  await expect(thread.createThread("/repo", "read-only")).rejects.toThrow(
    "Harness is not available",
  );
  const codex = () =>
    thread.sendCodexQueryStream("model", "low", "build", "hi").next();
  await expect(codex()).rejects.toThrow("Thread has not been created");
  thread.thread = { thread: { id: "id" } } as NonNullable<typeof thread.thread>;
  thread.codexThreadId = "id";
  await expect(codex()).rejects.toThrow("Harness is not available");
  await expect(
    thread
      .sendClaudeQueryStream("model", "low", "read-only", "plan", "hi", "/repo")
      .next(),
  ).rejects.toThrow("Harness is not available");
});

it.each([true, false])(
  "reports standalone server startup (failed=%s)",
  async (failed) => {
    vi.resetModules();
    const { fileURLToPath } = await import("node:url");
    const entry = fileURLToPath(new URL("../index.ts", import.meta.url));
    const runtime = Object.create(process, {
      argv: { value: ["node", entry] },
      exitCode: { value: 0, writable: true },
    });
    vi.stubGlobal("process", runtime);
    try {
      const server = serverFixture();
      if (failed)
        server.listen.mockImplementationOnce(() => {
          server.emit("error", new Error("busy"));
        });
      const report = vi
        .spyOn(console, failed ? "error" : "log")
        .mockImplementation(() => {});
      const standalone = await import("../index.ts");
      await vi.waitFor(() => expect(report).toHaveBeenCalledOnce());
      expect(runtime.exitCode).toBe(failed ? 1 : 0);
      if (!failed) await standalone.stopServer();
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
