import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

function DemoAlert({ size = "default" }: { size?: "default" | "sm" }) {
  const [open, setOpen] = useState(true);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="outline" />}>
        Open alert dialog
      </AlertDialogTrigger>
      <AlertDialogContent size={size}>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <ShieldAlert aria-hidden className="text-warning" />
          </AlertDialogMedia>
          <AlertDialogTitle>Reset workspace permissions?</AlertDialogTitle>
          <AlertDialogDescription>
            Novus will return to edit-project access for all active threads.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => setOpen(false)}>
            Reset access
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const meta = {
  title: "Primitives/Alert dialog",
  component: AlertDialog,
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          "Interrupting confirmation modal from shadcn `base-mira` (`@base-ui/react/alert-dialog`). Powers Novus's `ConfirmDialog`.",
      },
    },
  },
} satisfies Meta<typeof AlertDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { render: () => <DemoAlert size="default" /> };
export const Compact: Story = { render: () => <DemoAlert size="sm" /> };
