import type { Meta, StoryObj } from "@storybook/react-vite";
import ChatMessages, { type ChatMessage } from "@/components/ChatView";
import { withAppState, type AppState } from "./AppState";
import { sampleReply } from "./mocks/trpc";

const question: ChatMessage = {
  id: "question",
  role: "user",
  text: "Why does the sidebar spacing look uneven?",
};

function chat(id: string, reply: Partial<ChatMessage>, running = false): { app: AppState } {
  return {
    app: {
      openThread: { id },
      messages: [question, { id: "reply", role: "assistant", text: "", ...reply }],
      runningThreadID: running ? id : undefined,
    },
  };
}

const partial = "The spacing comes from two places. The first is";

const meta = {
  title: "Chat/Transcript",
  component: ChatMessages,
  decorators: [
    (Story) => <div className="flex h-screen flex-col"><Story /></div>,
    withAppState,
  ],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof ChatMessages>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Reply: Story = { parameters: chat("transcript-reply", { text: sampleReply }) };
export const Working: Story = { parameters: chat("transcript-working", {}, true) };
export const Streaming: Story = { parameters: chat("transcript-streaming", { text: partial }, true) };
export const Stopped: Story = {
  parameters: chat("transcript-stopped", { text: partial, status: "stopped" }),
};
export const Failed: Story = {
  parameters: chat("transcript-failed", {
    status: "error",
    error: "The reply couldn't start. Check that the Novus server is running.",
  }),
};
export const HistoryFailed: Story = {
  parameters: {
    app: { openThread: { id: "transcript-history" } },
    server: { failing: ["loadMessages"] },
  },
};
export const NewChat: Story = {};
export const NoProject: Story = { parameters: { server: { projects: [], threads: [] } } };
