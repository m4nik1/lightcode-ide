import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn, userEvent, within } from "storybook/test";
import { SidebarHeader } from "@/components/sidebar/SidebarHeader";
import { projects } from "./mocks/trpc";

const meta = {
  title: "Sidebar/Header",
  component: SidebarHeader,
  decorators: [(Story) => <div className="w-64"><Story /></div>],
  args: {
    projects,
    defaultProjectId: projects[0].id,
    loading: false,
    onNewChat: fn(),
    onAddProject: fn(),
  },
  argTypes: { action: { control: false } },
} satisfies Meta<typeof SidebarHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NewChat: Story = {};
export const ProjectMenu: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole("button", { name: /More ways to start/ }),
    );
  },
};
export const NoProjects: Story = { args: { projects: [], defaultProjectId: undefined } };
