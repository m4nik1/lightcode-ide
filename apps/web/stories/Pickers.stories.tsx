import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent, within } from "storybook/test";
import AccessPicker from "@/components/AccessPicker";
import ModelPicker from "@/components/ModelPicker";
import { withAppState } from "./AppState";

const meta = {
  title: "Chat/Pickers",
  decorators: [
    // The menus open upward, as they do above the composer.
    (Story) => <div className="flex min-h-[560px] items-end"><Story /></div>,
    withAppState,
  ],
  args: { disabled: false },
} satisfies Meta<{ disabled: boolean }>;
export default meta;
type Story = StoryObj<typeof meta>;

const open: Story["play"] = async ({ canvasElement }) => {
  await userEvent.click(within(canvasElement).getByRole("button"));
};

export const Model: Story = { render: (args) => <ModelPicker {...args} /> };
export const ModelOpen: Story = { ...Model, play: open };
export const Access: Story = { render: (args) => <AccessPicker {...args} /> };
export const AccessOpen: Story = { ...Access, play: open };
/** Full access turns the control amber, and always asks before it's turned on. */
export const FullAccess: Story = {
  ...Access,
  parameters: { app: { access: "danger-full-access" } },
};
