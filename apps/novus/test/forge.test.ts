import type { ResolvedForgeConfig } from "@electron-forge/shared-types";
import path from "node:path";
import { beforeEach, expect, it, vi } from "vitest";
import config from "../forge.config";

const fs = vi.hoisted(() => ({
  existsSync: vi.fn((_dir: string) => true),
  readdirSync: vi.fn((dir: string) => path.basename(dir) === "@ff-labs"
    ? ["fff-node", "fff-bin-test", "other"]
    : ["ffi-rs-test", "other"]),
  mkdirSync: vi.fn(),
  rmSync: vi.fn(),
  cpSync: vi.fn(),
}));
vi.mock("node:fs", () => fs);

beforeEach(() => {
  vi.clearAllMocks();
  fs.existsSync.mockReturnValue(true);
});

it("stages each native package once outside asar and ignores unrelated packages", async () => {
  await config.hooks!.prePackage!(config as ResolvedForgeConfig, "darwin", "arm64");
  const staging = path.join((await import("node:os")).tmpdir(), "novus-external-resources", "node_modules");
  expect(config.packagerConfig?.extraResource).toContain(staging);
  expect(fs.rmSync).toHaveBeenCalledWith(staging, { recursive: true, force: true });
  expect(fs.cpSync).toHaveBeenCalledTimes(4);
  for (const pkg of ["@ff-labs/fff-node", "ffi-rs", "@ff-labs/fff-bin-test", "@yuuang/ffi-rs-test"]) {
    expect(fs.cpSync).toHaveBeenCalledWith(
      path.resolve(import.meta.dirname, "../node_modules", pkg),
      path.join(staging, pkg),
      { recursive: true, dereference: true },
    );
  }
});

it("reports missing required dependencies before packaging", async () => {
  fs.existsSync.mockImplementation((dir: string) => path.basename(dir) !== "ffi-rs");
  await expect(config.hooks!.prePackage!(config as ResolvedForgeConfig, "darwin", "arm64"))
    .rejects.toThrow("External native package 'ffi-rs' not found");
});

it("falls back to hoisted native dependencies when the app has no local modules", async () => {
  const local = path.resolve(import.meta.dirname, "../node_modules");
  fs.existsSync.mockImplementation(dir => !dir.startsWith(local));
  await config.hooks!.prePackage!(config as ResolvedForgeConfig, "darwin", "arm64");
  expect(fs.readdirSync).toHaveBeenCalledTimes(2);
  expect(fs.cpSync).toHaveBeenCalledWith(
    path.resolve(import.meta.dirname, "../../../node_modules/ffi-rs"),
    expect.any(String), expect.objectContaining({ dereference: true }),
  );
});

it("fails early when no matching Codex distribution is installed", async () => {
  vi.resetModules();
  fs.existsSync.mockReturnValue(false);
  await expect(import("../forge.config")).rejects.toThrow("Codex CLI binary not found");
});
