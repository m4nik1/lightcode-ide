import { useEffect, type ReactNode } from "react";
import type { Decorator } from "@storybook/react-vite";
import { QueryClientProvider } from "@tanstack/react-query";
import { useStore } from "jotai";
import type { ChatMessage } from "@/components/ChatView";
import type { thread } from "@/components/sidebar/types";
import { AiChatProvider, useAIChat } from "@/context/useAIChat";
import { FileSearchProvider } from "@/context/useFileSearch";
import { ThemeProvider } from "@/context/useTheme";
import { ThreadProvider, useThreads } from "@/context/useThreads";
import { threadAtom } from "@/lib/threadAtoms";
import { projects, queryClient } from "./mocks/trpc";

/** Where a story starts, passed as the `app` parameter. */
export type AppState = {
  /** The open chat. Its messages persist by id, so each story needs its own.
   *  Storybook merges parameters, so null clears one set for the whole file. */
  openThread?: (Partial<thread> & { id: string }) | null;
  messages?: ChatMessage[];
  /** The chat with a reply running: the open one, or another. */
  runningThreadID?: string;
  access?: ReturnType<typeof useAIChat>["access"];
};

export function openedThread(overrides: Partial<thread> & { id: string }): thread {
  return {
    title: "Tidy up the sidebar spacing",
    projectId: projects[0].id,
    projectPath: projects[0].path,
    ...overrides,
  };
}

function StartIn({ app, children }: { app: AppState; children: ReactNode }) {
  const store = useStore();
  const { setThread } = useThreads();
  const { startTurn, accessSet } = useAIChat();

  useEffect(() => {
    const { openThread, messages, runningThreadID, access } = app;
    if (openThread) {
      if (messages) {
        store.set(threadAtom(openThread.id), (s) => ({ ...s, messages }));
      }
      setThread(openedThread(openThread));
    }
    if (runningThreadID) startTurn(runningThreadID);
    if (access) accessSet(access);
    // Only the starting point: the story is interactive from here on.
  }, []);

  return children;
}

/** The providers AIWindow sets up, for components that read app state. */
export const withAppState: Decorator = (Story, { parameters }) => (
  <ThemeProvider>
    <QueryClientProvider client={queryClient}>
      <FileSearchProvider>
        <ThreadProvider>
          <AiChatProvider>
            <StartIn app={(parameters.app as AppState | undefined) ?? {}}>
              <Story />
            </StartIn>
          </AiChatProvider>
        </ThreadProvider>
      </FileSearchProvider>
    </QueryClientProvider>
  </ThemeProvider>
);
