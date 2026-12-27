import { expect, it, vi } from "vitest";
import database from "../database/lightDB.ts";

vi.mock("node:fs", () => ({ default: { mkdirSync: vi.fn() } }));
vi.mock("node:sqlite", async () => {
  const sqlite =
    await vi.importActual<typeof import("node:sqlite")>("node:sqlite");
  return {
    DatabaseSync: class extends sqlite.DatabaseSync {
      constructor() {
        super(":memory:");
        this.exec(
          "CREATE TABLE threads (id TEXT PRIMARY KEY); INSERT INTO threads VALUES ('old')",
        );
      }
    },
  };
});

it("adds the provider and settled columns to existing threads without losing rows", () => {
  try {
    expect(database.prepare("SELECT id, type, settled FROM threads").all()).toEqual([
      { id: "old", type: null, settled: 0 },
    ]);
  } finally {
    database.close();
  }
});
