// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { THEME_IDS, THEME_KEY, ThemeProvider, useTheme } from "./useTheme";

const root = document.documentElement;
let stored: Map<string, string>;

function systemPrefers(scheme: "light" | "dark") {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes(scheme) }));
}

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
  systemPrefers("dark");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete root.dataset.theme;
  delete window.electronAPI;
});

function Probe() {
  const { theme, setTheme } = useTheme();
  return (
    <>
      <output>{theme}</output>
      {THEME_IDS.map((id) => (
        <button key={id} onClick={() => setTheme(id)}>{id}</button>
      ))}
    </>
  );
}
const mount = () => render(<ThemeProvider><Probe /></ThemeProvider>);
const shown = () => screen.getByRole("status").textContent;

/** Runs the inline script index.html ships, and returns the theme it set. */
function boot() {
  delete root.dataset.theme;
  const html = readFileSync(`${import.meta.dirname}/../index.html`, "utf8");
  new Function(/<script>([\s\S]*?)<\/script>/.exec(html)![1])();
  return root.dataset.theme;
}

test.each([
  ["novus", "light", "novus"],
  ["light", "dark", "light"],
  ["dark", "light", "dark"],
  [null, "light", "light"],
  [null, "dark", "novus"],
  ["novus-light", "light", "light"],
  ["sepia", "dark", "novus"],
] as const)("saved %s on a %s system starts in %s, in the boot script and the app", (saved, system, expected) => {
  if (saved) stored.set(THEME_KEY, saved);
  systemPrefers(system);
  expect(boot()).toBe(expected);
  delete root.dataset.theme;
  mount();
  expect(shown()).toBe(expected);
  expect(root.dataset.theme).toBe(expected);
  expect(stored.get(THEME_KEY)).toBe(expected);
});

test("choosing a theme updates the page, storage and Electron", () => {
  const setTheme = vi.fn().mockResolvedValue(undefined);
  window.electronAPI = { openFolder: vi.fn(), setTheme };
  mount();
  expect(setTheme.mock.calls).toEqual([["novus"]]);
  fireEvent.click(screen.getByText("dark"));
  expect(shown()).toBe("dark");
  expect(root.dataset.theme).toBe("dark");
  expect(stored.get(THEME_KEY)).toBe("dark");
  expect(setTheme.mock.calls).toEqual([["novus"], ["dark"]]);
});

test("the theme still works for the session without storage", () => {
  const denied = () => { throw new Error("denied"); };
  vi.stubGlobal("localStorage", { getItem: denied, setItem: denied });
  systemPrefers("light");
  expect(boot()).toBe("light");
  mount();
  expect(shown()).toBe("light");
  fireEvent.click(screen.getByText("dark"));
  expect(root.dataset.theme).toBe("dark");
});

test("a theme chosen in another tab is followed; other changes are ignored", () => {
  mount();
  const store = (key: string, newValue: string | null) =>
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key, newValue })); });
  store("novus.sidebarOpen", "light");
  store(THEME_KEY, "sepia");
  store(THEME_KEY, null);
  expect(shown()).toBe("novus");
  store(THEME_KEY, "light");
  expect(shown()).toBe("light");
  expect(root.dataset.theme).toBe("light");
});

test("useTheme outside its provider is reported", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() => render(<Probe />)).toThrow("useTheme must be used within its provider");
});
