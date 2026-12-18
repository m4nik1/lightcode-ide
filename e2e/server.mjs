import { createServer } from "node:http";
import { once } from "node:events";
import { resolve } from "node:path";
import { createServer as createVite } from "vite";
import { createHTTPHandler } from "@trpc/server/adapters/standalone";
import { model } from "./model.mjs";

// This process only runs with a fresh HOME supplied by the Playwright fixture.
if (!process.send || process.env.HOME !== process.cwd()) throw Error("Expected isolated test home");
model.listen(0, "127.0.0.1");
await once(model, "listening");
process.env.ANTHROPIC_BASE_URL = "http://127.0.0.1:" + model.address().port;
const root = resolve(import.meta.dirname, "..");
const { createAppRouter } = await import("../apps/server/appRouter.ts");
const { ThreadService } = await import("../apps/server/ThreadService.ts");
const { default: Claude } = await import("../apps/server/claudeDriver.ts");
const { default: Search } = await import("../apps/server/lightspeedSearch.ts");
const codex = {
  async startThread({ ephemeral }) {
    return { thread: { id: ephemeral ? "title" : "chat" } };
  },
  async *streamTurn({ threadId }) {
    const text = threadId === "title" ? "Example conversation" : "Codex reply";
    yield { method: "turn/started", params: { turn: { id: "turn" } } };
    yield { method: "item/agentMessage/delta", params: { delta: text } };
    yield { method: "item/completed", params: { item: { type: "agentMessage", text, phase: "final_answer" } } };
    yield { method: "turn/completed", params: {} };
  },
};
const service = new ThreadService({ codex: { getInstance: () => codex }, claude: new Claude() });
const api = createServer(createHTTPHandler({ router: createAppRouter(service, new Search()) }));
api.listen(0, "127.0.0.1");
await once(api, "listening");
const web = await createVite({
  configFile: resolve(root, "apps/web/vite.config.mts"),
  define: { "import.meta.env.VITE_API_URL": JSON.stringify("/api") },
  server: {
    host: "127.0.0.1", port: 0,
    proxy: { "/api": { target: "http://127.0.0.1:" + api.address().port, rewrite: url => url.slice(4) } },
  },
});
await web.listen();
process.send(web.resolvedUrls.local[0]);
process.on("disconnect", () => process.exit());
