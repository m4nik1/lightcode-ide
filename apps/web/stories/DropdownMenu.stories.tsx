import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown, FolderPlus, SquarePen, Trash2 } from "lucide-react";
import { userEvent, within } from "storybook/test";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function Trigger() {
  return (
    <DropdownMenuTrigger render={<Button variant="outline" />}>
      Open menu
      <ChevronDown aria-hidden className="size-3.5" />
    </DropdownMenuTrigger>
  );
}

const meta = {
  title: "Primitives/Dropdown menu",
  component: DropdownMenu,
  decorators: [(Story) => <div className="min-h-64"><Story /></div>],
  parameters: { controls: { disable: true } },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Open menu" }));
  },
} satisfies Meta<typeof DropdownMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Built on shadcn `base-mira` (`@base-ui/react/menu`) with Lucide icons and Novus's sunset highlight bar. */
export const Actions: Story = {
  render: () => (
    <DropdownMenu>
      <Trigger />
      <DropdownMenuContent className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Chat</DropdownMenuLabel>
          <DropdownMenuItem>
            <SquarePen aria-hidden /> New chat
            <DropdownMenuShortcut>⌘N</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem disabled>
            <FolderPlus aria-hidden /> Add project…
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>New chat in</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>novus</DropdownMenuItem>
              <DropdownMenuItem>marketing-site</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">
          <Trash2 aria-hidden /> Delete chat
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
};

function ChoicesMenu() {
  const [effort, setEffort] = useState("medium");
  const [hints, setHints] = useState(true);
  return (
    <DropdownMenu>
      <Trigger />
      <DropdownMenuContent className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Reasoning</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            aria-label="Reasoning"
            value={effort}
            onValueChange={setEffort}
          >
            <DropdownMenuRadioItem value="low" closeOnClick={false}>
              Low
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="medium" closeOnClick={false}>
              Medium
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="high" closeOnClick={false}>
              High
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={hints}
          onCheckedChange={setHints}
          closeOnClick={false}
        >
          Show hints
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export const Choices: Story = { render: () => <ChoicesMenu /> };
