import type { Meta, StoryObj } from "@storybook/react-vite";
import { Kbd, KbdGroup } from "@/components/ui/kbd";

const meta = {
  title: "Primitives/Kbd",
  component: Kbd,
  tags: ["autodocs"],
  args: { children: "⌘N" },
  parameters: {
    docs: {
      description: {
        component:
          "Compact keyboard shortcut hint from shadcn `base-mira`, used in the sidebar header, empty-state tips, and tooltips.",
      },
    },
  },
} satisfies Meta<typeof Kbd>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Single: Story = { args: { children: "@" } };
export const Combination: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <div className="flex flex-wrap items-center gap-4">
      <KbdGroup>
        <Kbd>⌘</Kbd>
        <Kbd>N</Kbd>
      </KbdGroup>
      <KbdGroup>
        <Kbd>⌘</Kbd>
        <Kbd>B</Kbd>
      </KbdGroup>
      <KbdGroup>
        <Kbd>⇧</Kbd>
        <Kbd>↩</Kbd>
      </KbdGroup>
      <Kbd>Esc</Kbd>
    </div>
  ),
};
