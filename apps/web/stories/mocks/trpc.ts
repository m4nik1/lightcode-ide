// Stands in for src/utils/trpc.ts in Storybook (see .storybook/vite.config.mts):
// the same calls, answered from memory. Stories change the data through the
// `server` parameter, which resets before each story.
import { QueryClient } from "@tanstack/react-query";
import type {
  FileSearchResult,
  MessageRow,
  ProjectRow,
  ThreadListRow,
} from "../../src/utils/trpc";

export const projects: ProjectRow[] = [
  { id: "p-novus", name: "novus", path: "/Users/sam/code/novus" },
  { id: "p-site", name: "marketing-site", path: "/Users/sam/code/marketing-site" },
];

function threadRow(
  id: string,
  name: string,
  project: ProjectRow,
  model: string | null,
  minutesAgo = 0,
  running = false,
): ThreadListRow {
  return {
    id,
    name,
    project_id: project.id,
    project_name: project.name,
    project_path: project.path,
    created_at: Date.now() - minutesAgo * 60_000,
    model,
    running,
  };
}

export const threads: ThreadListRow[] = [
  threadRow("t-sidebar", "Tidy up the sidebar spacing", projects[0], "claude-opus-5-6"),
  threadRow("t-migrate", "Explain the thread migration", projects[0], "gpt-6.2-sol", 12, true),
  threadRow("t-hero", "Rewrite the hero copy for the spring launch page", projects[1], "claude-haiku-5-5", 60),
  threadRow("t-new", "Untitled chat", projects[1], null, 3 * 24 * 60),
];

export const sampleReply = `The spacing comes from **two places**, so the rows never line up:

1. \`ThreadCard\` pads its own row.
2. The list adds a gap on top of that.

Keep one of them:

\`\`\`tsx
export function ThreadList({ threads }: Props) {
  // The list owns the gap; rows own their padding.
  return <ul className="flex flex-col gap-0.5">{threads.map(renderRow)}</ul>;
}
\`\`\`

| Element | Before | After |
| --- | --- | --- |
| Row gap | 6px | 2px |
| Row padding | 12px | 8px |

> The options button keeps its 32px target.

See the [Tailwind spacing docs](https://tailwindcss.com/docs/padding) for the scale.`;

const files: FileSearchResult[] = [
  "package.json",
  "src/main.ts",
  "src/AIWindow.tsx",
  "src/components/Composer.tsx",
  "src/components/sidebar/ThreadCard.tsx",
  "scripts/release.js",
  "tsconfig.json",
  "assets/novus.svg",
  "assets/screenshot.png",
  "README.md",
].map((relativePath) => ({
  relativePath,
  fileName: relativePath.split("/").at(-1) ?? relativePath,
}));

const home = "/Users/sam";
const folders: Record<string, string[]> = {
  "/": ["Users"],
  "/Users": ["sam"],
  [home]: ["Desktop", "Documents", "code"],
  [`${home}/code`]: ["marketing-site", "novus", "playground"],
};

type Call = "getAllThreads" | "deleteThread" | "loadMessages" | "listDirectories" | "queryAI";

export type ServerState = {
  projects: ProjectRow[];
  threads: ThreadListRow[];
  messages: Record<string, MessageRow[]>;
  /** Calls that fail, to show error states. */
  failing: Call[];
  /** Project and chat lists never arrive, to show loading states. */
  loading: boolean;
};

let state: ServerState;
let stopped = false;

export function resetServer(overrides: Partial<ServerState> = {}) {
  stopped = false;
  state = {
    projects: [...projects],
    threads: [...threads],
    messages: {
      "t-sidebar": [
        { id: "m1", role: "user", text: "Why does the sidebar spacing look uneven?" },
        { id: "m2", role: "assistant", text: sampleReply },
      ],
    },
    failing: [],
    loading: false,
    ...overrides,
  };
}
resetServer();

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function check(call: Call) {
  if (state.failing.includes(call)) throw new Error(`${call} fails in this story`);
}

async function list<T>(rows: () => T[]) {
  if (state.loading) await new Promise(() => {});
  return rows();
}

const demoReply =
  "This is Storybook, so no model is running. The reply streams in from the mock server to show how the transcript behaves.\n\nTry **Stop**, or send another message.";

async function* streamReply(model: string) {
  stopped = false;
  await wait(900);
  for (const word of demoReply.split(/(?<= )/)) {
    if (stopped) {
      yield { type: "turn_end", status: "interrupted" };
      return;
    }
    yield model.startsWith("gpt-")
      ? { method: "item/agentMessage/delta", params: { delta: word } }
      : {
          type: "stream_event",
          event: { type: "content_block_delta", delta: { type: "text_delta", text: word } },
        };
    await wait(45);
  }
  yield { type: "turn_end", status: "completed" };
}

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

export const trpcClient = {
  getProjects: { query: () => list(() => state.projects) },
  getAllThreads: {
    query: async () => {
      check("getAllThreads");
      return list(() => state.threads);
    },
  },
  addProject: {
    mutate: async ({ projectName, path }: { projectName: string; path: string }) => {
      const project = { id: crypto.randomUUID(), name: projectName, path };
      state.projects = [...state.projects, project];
      return project;
    },
  },
  addThread: {
    mutate: async ({ threadName, projectId }: { threadName: string; projectId: string }) => {
      const project = state.projects.find(({ id }) => id === projectId) ?? projects[0];
      const thread = threadRow(crypto.randomUUID(), threadName, project, null);
      state.threads = [thread, ...state.threads];
      return { id: thread.id, name: thread.name };
    },
  },
  deleteThread: {
    mutate: async ({ threadID }: { threadID: string }) => {
      check("deleteThread");
      state.threads = state.threads.filter(({ id }) => id !== threadID);
    },
  },
  loadMessages: {
    query: async ({ threadID }: { threadID: string }) => {
      check("loadMessages");
      return state.messages[threadID] ?? [];
    },
  },
  queryAI: {
    query: async ({ model }: { model: { model: string } }) => {
      check("queryAI");
      return streamReply(model.model);
    },
  },
  getThreadTitle: {
    mutate: async ({ threadID }: { threadID: string }) =>
      state.threads.find(({ id }) => id === threadID)?.name ?? "Untitled chat",
  },
  stopTurn: {
    query: async () => {
      stopped = true;
    },
  },
  fileSearch: {
    query: async ({ searchQuery }: { searchQuery: string }) =>
      files.filter(({ relativePath }) =>
        relativePath.toLowerCase().includes(searchQuery.toLowerCase()),
      ),
  },
  listDirectories: {
    query: async ({ path }: { path?: string | null }) => {
      await wait(150);
      check("listDirectories");
      const current = path ?? home;
      const prefix = current === "/" ? "" : current;
      return {
        path: current,
        parent: current === "/" ? null : current.slice(0, current.lastIndexOf("/")) || "/",
        directories: (folders[current] ?? []).map((name) => ({
          name,
          path: `${prefix}/${name}`,
        })),
      };
    },
  },
};
