import type { Meta, StoryObj } from "@storybook/react-vite";
import { screen, userEvent, within } from "storybook/test";
import { ThreadCard } from "@/components/sidebar/ThreadCard";
import { withAppState } from "./AppState";
import { threads } from "./mocks/trpc";

const [idle, running, longName, unused] = threads;

const meta = {
  title: "Sidebar/Chat row",
  component: ThreadCard,
  decorators: [(Story) => <ul className="m-0 min-h-40 w-60 list-none p-0"><Story /></ul>, withAppState],
  args: { thread: idle },
} satisfies Meta<typeof ThreadCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Selected: Story = { parameters: { app: { openThread: { id: idle.id } } } };
export const Running: Story = { args: { thread: running } };
export const LongName: Story = { args: { thread: longName } };
export const NoMessages: Story = { args: { thread: unused } };

const openOptions: Story["play"] = async ({ canvasElement }) => {
  await userEvent.click(within(canvasElement).getByRole("button", { name: /^Options for/ }));
};

export const Options: Story = { play: openOptions };
export const ContextMenuOpen: Story = {
  play: async ({ canvasElement }) => {
    const row = within(canvasElement).getByRole("button", {
      name: /^Tidy up the sidebar spacing/,
    });
    await userEvent.pointer({ keys: "[MouseRight]", target: row });
  },
};
/** A running chat can't be deleted, and the menu says why. */
export const OptionsWhileRunning: Story = { args: { thread: running }, play: openOptions };
export const DeleteFailed: Story = {
  parameters: { server: { failing: ["deleteThread"] } },
  play: async (context) => {
    await openOptions(context);
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete chat" }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete chat" }));
    await within(context.canvasElement).findByRole("alert");
  },
};
