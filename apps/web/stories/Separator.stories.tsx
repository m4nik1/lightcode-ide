import type { Meta, StoryObj } from "@storybook/react-vite";
import { Separator } from "@/components/ui/separator";

const meta = {
  title: "Primitives/Separator",
  component: Separator,
  tags: ["autodocs"],
  args: { orientation: "horizontal" },
  argTypes: {
    orientation: { control: "inline-radio", options: ["horizontal", "vertical"] },
  },
  parameters: {
    docs: {
      description: {
        component:
          "Accessible hairline divider backed by `@base-ui/react/separator`.",
      },
    },
  },
} satisfies Meta<typeof Separator>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Horizontal: Story = {
  render: () => (
    <div className="max-w-sm space-y-3">
      <div>
        <p className="m-0 font-medium">Novus workspace</p>
        <p className="m-0 text-xs text-fg-muted">
          Deep teal ink, cream sun, and sunset accents.
        </p>
      </div>
      <Separator />
      <div className="flex h-4 items-center gap-3 text-xs text-fg-secondary">
        <span>Foundations</span>
        <Separator orientation="vertical" />
        <span>Primitives</span>
        <Separator orientation="vertical" />
        <span>Chat</span>
      </div>
    </div>
  ),
};
