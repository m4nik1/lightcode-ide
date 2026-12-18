import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 90000,
  expect: { timeout: 30000 },
  use: {
    channel: process.env.PLAYWRIGHT_CHANNEL ||
      (existsSync("/Applications/Google Chrome.app") ? "chrome" : undefined),
    trace: "retain-on-failure",
  },
});
