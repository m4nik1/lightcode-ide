import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent, within } from "storybook/test";
import Composer from "@/components/Composer";
import { withAppState } from "./AppState";

const meta = {
  title: "Chat/Composer",
  component: Composer,
  decorators: [
    (Story) => <div className="flex min-h-[480px] flex-col justify-end"><Story /></div>,
    withAppState,
  ],
  parameters: { app: { openThread: { id: "composer" } } },
} satisfies Meta<typeof Composer>;
export default meta;
type Story = StoryObj<typeof meta>;

const typing = (text: string): Story["play"] => async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  // The placeholder settles once projects and the open chat have loaded.
  await canvas.findByPlaceholderText(/Ask for a change/);
  await userEvent.type(canvas.getByRole("textbox"), text);
};

export const Empty: Story = {};
export const Draft: Story = { play: typing("Tidy up the sidebar spacing") };
/** Typing `@` searches the open project. Arrow keys move, Enter picks. */
export const FileMentions: Story = { play: typing("Look at @") };
export const NoMatchingFiles: Story = { play: typing("Look at @nothing") };
export const Replying: Story = {
  parameters: { app: { openThread: { id: "composer-replying" }, runningThreadID: "composer-replying" } },
};
/** Only one reply runs at a time, so sending waits for the other chat. */
export const ReplyingElsewhere: Story = {
  parameters: { app: { openThread: { id: "composer-waiting" }, runningThreadID: "another-chat" } },
};
export const NoProject: Story = {
  parameters: { app: { openThread: null }, server: { projects: [], threads: [] } },
};
