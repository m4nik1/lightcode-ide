import type { Meta, StoryObj } from "@storybook/react-vite";
import { Copy, FolderPlus, SquarePen, Trash2 } from "lucide-react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";

const meta = {
  title: "Primitives/Context menu",
  component: ContextMenu,
  decorators: [(Story) => <div className="min-h-64"><Story /></div>],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          "Right-click menu from shadcn `base-mira` (`@base-ui/react/context-menu`), used on sidebar chat rows.",
      },
    },
  },
} satisfies Meta<typeof ContextMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

export const RightClickTarget: Story = {
  render: () => (
    <ContextMenu defaultOpen>
      <ContextMenuTrigger className="flex h-36 w-72 items-center justify-center rounded-xl border border-dashed border-border bg-surface/50 text-xs text-fg-muted">
        Right-click anywhere in this area
      </ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <ContextMenuGroup>
          <ContextMenuLabel>Chat actions</ContextMenuLabel>
          <ContextMenuItem>
            <SquarePen aria-hidden />
            New chat
            <ContextMenuShortcut>⌘N</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem>
            <Copy aria-hidden />
            Copy title
          </ContextMenuItem>
          <ContextMenuItem>
            <FolderPlus aria-hidden />
            Open folder
          </ContextMenuItem>
        </ContextMenuGroup>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive">
          <Trash2 aria-hidden />
          Delete chat
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  ),
};
