import type { Meta, StoryObj } from "@storybook/react-vite";
import { Skeleton } from "@/components/ui/skeleton";

const meta = {
  title: "Primitives/Skeleton",
  component: Skeleton,
  tags: ["autodocs"],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          "Placeholder pulse used while chat lists and metadata load.",
      },
    },
  },
} satisfies Meta<typeof Skeleton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SidebarRows: Story = {
  render: () => (
    <div className="w-60 space-y-3">
      {[72, 56, 40].map((width) => (
        <Skeleton
          key={width}
          className="h-3.5 bg-surface-active"
          style={{ width: `${width}%` }}
        />
      ))}
    </div>
  ),
};

export const MessageBlock: Story = {
  render: () => (
    <div className="max-w-md space-y-2.5">
      <Skeleton className="h-4 w-2/5 bg-surface-active" />
      <Skeleton className="h-3.5 w-full bg-surface-active" />
      <Skeleton className="h-3.5 w-5/6 bg-surface-active" />
    </div>
  ),
};
