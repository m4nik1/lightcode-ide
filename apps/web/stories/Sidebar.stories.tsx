import type { Meta, StoryObj } from "@storybook/react-vite";
import { PanelLeft } from "lucide-react";
import AISidebar from "@/components/sidebar/AISidebar";
import { Button } from "@/components/ui/button";
import { withAppState } from "./AppState";

const meta = {
  title: "Sidebar/Sidebar",
  component: AISidebar,
  decorators: [(Story) => <div className="h-screen"><Story /></div>, withAppState],
  parameters: {
    layout: "fullscreen",
    app: { openThread: { id: "t-sidebar" } },
  },
  args: {
    reserveTrafficLights: false,
    onOpenSettings: () => {},
    headerAction: (
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label="Hide sidebar"
        className="text-fg-muted hover:text-fg"
      >
        <PanelLeft aria-hidden className="size-4" />
      </Button>
    ),
  },
  argTypes: { headerAction: { control: false } },
} satisfies Meta<typeof AISidebar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Chats: Story = {};
export const SettingsOpen: Story = { args: { settingsOpen: true } };
export const Loading: Story = { parameters: { server: { loading: true } } };
export const NoChats: Story = { parameters: { app: { openThread: null }, server: { threads: [] } } };
export const NoProjects: Story = {
  parameters: { app: { openThread: null }, server: { projects: [], threads: [] } },
};
export const LoadFailed: Story = { parameters: { server: { failing: ["getAllThreads"] } } };
