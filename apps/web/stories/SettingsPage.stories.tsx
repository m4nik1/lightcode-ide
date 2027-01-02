import type { Meta, StoryObj } from "@storybook/react-vite";
import SettingsPage from "@/components/SettingsPage";
import { withAppState } from "./AppState";

const meta = {
  title: "Settings/Settings page",
  component: SettingsPage,
  decorators: [
    (Story) => <div className="flex h-screen flex-col bg-canvas"><Story /></div>,
    withAppState,
  ],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof SettingsPage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Picking a theme here also moves the Storybook toolbar. Arrow keys work too. */
export const Default: Story = {};

/** Under 448px of content width, the theme cards stack. */
export const Narrow: Story = {
  decorators: [(Story) => <div className="mx-auto max-w-96"><Story /></div>],
};
