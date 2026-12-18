import { test as base, expect } from "@playwright/test";
import { fork } from "node:child_process";
import { mkdtemp, mkdir, rm, realpath, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { createRequire } from "node:module";

const test = base.extend({
  home: async ({}, use) => {
    const home = await mkdtemp(join(await realpath(tmpdir()), "novus-e2e-"));
    await mkdir(join(home, "SampleProject"));
    await writeFile(join(home, "SampleProject", "sample.ts"), "export const sample = 1;");
    try {
      await use(home);
    } finally {
      await rm(home, { recursive: true, force: true });
    }
  },
  app: async ({ page, home }, use) => {
    const binary = process.platform === "win32" ? "claude.exe" : "claude";
    const cli = createRequire(import.meta.url).resolve(
      `@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}/${binary}`
    );
    const server = fork(new URL("./server.mjs", import.meta.url), [], {
      cwd: home,
      env: {
        HOME: home, USERPROFILE: home, PATH: process.env.PATH,
        NOVUS_WEB_NO_SERVER: "1", CLAUDE_CODE_PATH: cli,
        ANTHROPIC_API_KEY: "local-test-key", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      },
      stdio: ["ignore", "ignore", "inherit", "ipc"],
    });
    const exited = once(server, "exit");
    try {
      const [url] = await Promise.race([once(server, "message"), exited]);
      if (typeof url !== "string") throw Error("Test server exited before startup");
      await page.goto(url);
      await page.getByLabel("Add project", { exact: true }).click();
      await page.getByText("SampleProject", { exact: true }).click();
      await page.getByRole("button", { name: "Open folder" }).click();
      await expect(page.locator("header").getByText("SampleProject")).toBeVisible();
      await use(page);
    } finally {
      server.kill();
      await exited;
    }
  },
});

async function send(page, prompt) {
  const editor = page.getByRole("textbox", { name: "Message" });
  await editor.fill(prompt);
  await editor.press("Enter");
}

async function chooseClaude(page) {
  await page.getByText("GPT-6 Luna", { exact: true }).click();
  await page.getByRole("menuitem", { name: "Opus 5.5" }).click();
}

test("switches from Codex to Claude, resumes Claude and restores history after reload", async ({ app }) => {
  await send(app, "Start with Codex");
  await expect(app.getByText("Codex reply")).toBeVisible();
  await expect(app.locator("header").getByText("Example conversation")).toBeVisible();
  await chooseClaude(app);
  await send(app, "Switch to Claude");
  await expect(app.getByText("First Claude reply")).toBeVisible();
  await expect(app.getByLabel("Send message", { exact: true })).toBeVisible();
  await send(app, "Continue with Claude");
  await expect(app.getByText("Resumed Claude reply")).toBeVisible();
  await expect(app.getByLabel("Send message", { exact: true })).toBeVisible();
  await app.reload();
  await app.getByTitle("Example conversation · SampleProject").click();
  for (const text of ["Codex reply", "First Claude reply", "Resumed Claude reply"]) {
    await expect(app.getByText(text, { exact: true })).toBeVisible();
  }
  await app.getByLabel("Delete Example conversation").click();
  await expect(app.getByTitle("Example conversation · SampleProject")).toHaveCount(0);
});

test("interrupts a live Claude stream without saving the partial answer", async ({ app }) => {
  await chooseClaude(app);
  await send(app, "pause this response");
  await expect(app.getByText("Waiting for cancellation")).toBeVisible();
  await app.getByLabel("Stop response").click();
  await expect(app.locator("header").getByText("Example conversation")).toBeVisible();
  await app.reload();
  await app.getByTitle("Example conversation · SampleProject").click();
  await expect(app.getByText("pause this response")).toBeVisible();
  await expect(app.getByText("Waiting for cancellation")).toHaveCount(0);
});

test("finds a real project file and inserts its mention into a read-only turn", async ({ app }) => {
  await app.getByText("Auto", { exact: true }).click();
  await app.getByRole("menuitem", { name: /Read only/ }).click();
  const editor = app.getByRole("textbox", { name: "Message" });
  await editor.pressSequentially("Inspect @s");
  await expect(app.getByRole("option", { name: /sample.ts/ })).toBeVisible();
  await editor.press("Enter");
  await expect(editor).toHaveValue("Inspect @sample.ts ");
  const request = app.waitForRequest(req => req.url().includes("queryAI"));
  await editor.press("Enter");
  const url = new URL((await request).url());
  // tRPC can batch the file-search reset with the chat submission.
  const index = url.pathname.split("/").at(-1).split(",").indexOf("queryAI");
  const input = JSON.parse(url.searchParams.get("input"));
  expect(input[index]).toMatchObject({ access: "read-only", message: "Inspect @sample.ts" });
  await expect(app.getByText("Codex reply")).toBeVisible();
});

test("Claude executes the Read tool in the selected project under read-only access", async ({ app }) => {
  await chooseClaude(app);
  await app.getByText("Auto", { exact: true }).click();
  await app.getByRole("menuitem", { name: /Read only/ }).click();
  await send(app, "inspect the fixture");
  await expect(app.getByText("Read succeeded")).toBeVisible();
  await expect(app.locator("header").getByText("Example conversation")).toBeVisible();
});

test("Claude writes a new file in workspace-write mode", async ({ app, home }) => {
  await chooseClaude(app);
  await send(app, "create the fixture");
  await expect(app.getByText("Write succeeded")).toBeVisible();
  expect(await readFile(join(home, "SampleProject", "created.txt"), "utf8")).toBe("Written by Claude");
  await expect(app.locator("header").getByText("Example conversation")).toBeVisible();
});

test("Claude cannot write the same file in read-only mode", async ({ app, home }) => {
  await chooseClaude(app);
  await app.getByText("Auto", { exact: true }).click();
  await app.getByRole("menuitem", { name: /Read only/ }).click();
  await send(app, "create the fixture");
  await expect(app.getByText("Write failed")).toBeVisible();
  await expect(app.locator("header").getByText("Example conversation")).toBeVisible();
  await expect(readFile(join(home, "SampleProject", "created.txt"))).rejects.toMatchObject({ code: "ENOENT" });
});
