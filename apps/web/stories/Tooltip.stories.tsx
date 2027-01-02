import type { Meta, StoryObj } from "@storybook/react-vite";
import { PanelLeft, SquarePen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const meta = {
  title: "Primitives/Tooltip",
  component: Tooltip,
  tags: ["autodocs"],
  parameters: {
    controls: { disable: true },
    docs: {
      description: {
        component:
          "shadcn `base-mira` tooltip backed by `@base-ui/react/tooltip`, paired with `Kbd` for shortcut discovery on icon buttons.",
      },
    },
  },
} satisfies Meta<typeof Tooltip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OpenWithShortcut: Story = {
  decorators: [(Story) => <div className="flex min-h-28 items-center justify-center"><Story /></div>],
  render: () => (
    <Tooltip defaultOpen>
      <TooltipTrigger
        render={
          <Button variant="ghost" size="icon-lg" aria-label="Hide sidebar" />
        }
      >
        <PanelLeft aria-hidden />
      </TooltipTrigger>
      <TooltipContent side="bottom">
        <span>Hide sidebar</span>
        <Kbd>⌘B</Kbd>
      </TooltipContent>
    </Tooltip>
  ),
};

export const HoverToolbar: Story = {
  render: () => (
    <div className="flex items-center gap-1">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button variant="ghost" size="icon-lg" aria-label="Hide sidebar" />
          }
        >
          <PanelLeft aria-hidden />
        </TooltipTrigger>
        <TooltipContent side="bottom">
          <span>Hide sidebar</span>
          <Kbd>⌘B</Kbd>
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button variant="ghost" size="icon-lg" aria-label="New chat" />
          }
        >
          <SquarePen aria-hidden />
        </TooltipTrigger>
        <TooltipContent side="bottom">
          <span>New chat</span>
          <Kbd>⌘N</Kbd>
        </TooltipContent>
      </Tooltip>
    </div>
  ),
};
