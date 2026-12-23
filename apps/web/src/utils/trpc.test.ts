// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";

const link = vi.hoisted(() => vi.fn());
vi.mock("@trpc/client", () => ({
  httpBatchStreamLink: link,
  createTRPCClient: vi.fn(),
}));

afterEach(() => {
  delete window.electronAPI;
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each([
  [false, "", "/trpc"],
  [true, "", "http://localhost:2024"],
  [true, "https://example.test/api", "https://example.test/api"],
] as const)("selects the streaming endpoint for Electron=%s and override=%s", async (electron, override, url) => {
  if (electron) window.electronAPI = { openFolder: vi.fn() };
  vi.stubEnv("VITE_API_URL", override);
  await import("./trpc");
  expect(link).toHaveBeenLastCalledWith({ url });
});
