import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

function DemoDialog({ initialOpen = true }: { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        Open dialog
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Project instructions</DialogTitle>
          <DialogDescription>
            Add workspace notes Novus should keep in mind for every chat in this folder.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label="Project instructions"
          defaultValue="Prefer shadcn base-mira primitives and Lucide icons."
          rows={3}
        />
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={() => setOpen(false)}>Save notes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const meta = {
  title: "Primitives/Dialog",
  component: Dialog,
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          "Modal dialog from shadcn `base-mira` (`@base-ui/react/dialog`). Used directly by `FolderPickerDialog`.",
      },
    },
  },
} satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = { render: () => <DemoDialog initialOpen /> };
export const Closed: Story = { render: () => <DemoDialog initialOpen={false} /> };
