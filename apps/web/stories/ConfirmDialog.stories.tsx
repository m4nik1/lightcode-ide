import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

function Example(props: ComponentProps<typeof ConfirmDialog>) {
  const [open, setOpen] = useState(props.open);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Open dialog
      </Button>
      <ConfirmDialog {...props} open={open} onOpenChange={setOpen} />
    </>
  );
}

const meta = {
  title: "Primitives/Confirm dialog",
  component: ConfirmDialog,
  render: (args) => <Example {...args} />,
  args: {
    open: true,
    onOpenChange: fn(),
    onConfirm: fn(),
    title: "Turn on full access?",
    description:
      "Novus will be able to edit files anywhere on this computer and run commands without asking.",
    confirmLabel: "Turn on full access",
    tone: "default",
  },
  argTypes: {
    tone: { control: "inline-radio", options: ["default", "danger"] },
    description: { control: "text" },
    open: { control: false },
    returnFocusRef: { control: false },
  },
} satisfies Meta<typeof ConfirmDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Danger: Story = {
  args: {
    title: "Delete this chat?",
    description: "“Tidy up the sidebar spacing” and its messages will be removed. This can’t be undone.",
    confirmLabel: "Delete chat",
    tone: "danger",
  },
};
