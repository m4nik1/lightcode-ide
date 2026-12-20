// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import ReactDOM from "react-dom/client";

vi.mock("./utils/trpc", () => ({ queryClient: new QueryClient() }));
vi.mock("./AIWindow", async () => {
  const { useQueryClient } = await import("@tanstack/react-query");
  return { AIWindow: () => useQueryClient() && <main>Mounted</main> };
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

test("renderer reports a missing mount point", async () => {
  vi.resetModules();
  await expect(import("./main")).rejects.toThrow("Renderer root element was not found");
});

test("renderer mounts the window with a query client", async () => {
  vi.resetModules();
  const element = document.createElement("div");
  element.id = "root";
  document.body.append(element);
  const create = vi.spyOn(ReactDOM, "createRoot");
  await act(async () => { await import("./main"); });
  expect(element.textContent).toBe("Mounted");
  act(() => create.mock.results[0].value.unmount());
});
