import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { FolderPickerDialog } from "@/components/FolderPickerDialog";
import { withAppState } from "./AppState";

const meta = {
  title: "Sidebar/Folder picker",
  component: FolderPickerDialog,
  decorators: [withAppState],
  parameters: { layout: "fullscreen" },
  args: { onSelect: fn(), onCancel: fn() },
} satisfies Meta<typeof FolderPickerDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Used in the browser. The desktop app opens the system's own folder dialog. */
export const Browse: Story = {};
export const Failed: Story = { parameters: { server: { failing: ["listDirectories"] } } };
