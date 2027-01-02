import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClientProvider } from "@tanstack/react-query";
import { userEvent, within } from "storybook/test";
import { AIWindow } from "@/AIWindow";
import { queryClient } from "./mocks/trpc";

const meta = {
  title: "App/Window",
  component: AIWindow,
  decorators: [
    (Story) => (
      <QueryClientProvider client={queryClient}>
        <div className="h-screen"><Story /></div>
      </QueryClientProvider>
    ),
  ],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AIWindow>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The whole app on mock data. Sending a message streams a sample reply. */
export const NewChat: Story = {};
export const OpenChat: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole("button", { name: /^Tidy up the sidebar spacing/ }),
    );
  },
};
export const Settings: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole("button", { name: /^Settings/ }),
    );
  },
};
export const FirstRun: Story = { parameters: { server: { projects: [], threads: [] } } };
