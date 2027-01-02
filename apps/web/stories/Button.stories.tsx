import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ArrowUp,
  FolderPlus,
  MoreHorizontal,
  PanelLeft,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { fn } from "storybook/test";
import { Button } from "@/components/ui/button";

const variants = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
] as const;

const textSizes = ["xs", "sm", "default", "lg"] as const;
const iconSizes = ["icon-xs", "icon-sm", "icon", "icon-lg"] as const;

const meta = {
  title: "Primitives/Button",
  component: Button,
  tags: ["autodocs"],
  args: {
    variant: "default",
    size: "default",
    children: "Open this folder",
    disabled: false,
    onClick: fn(),
  },
  argTypes: {
    variant: { control: "inline-radio", options: variants },
    size: { control: "select", options: [...textSizes, ...iconSizes] },
    children: { control: "text" },
    disabled: { control: "boolean" },
  },
  parameters: {
    docs: {
      description: {
        component:
          "shadcn `base-mira` button backed by `@base-ui/react/button`. Compact height scale (`xs` 20px, `sm` 24px, `default` 28px, `lg` 32px) designed for dense workspace UIs.",
      },
    },
  },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Secondary: Story = { args: { variant: "secondary", children: "Secondary" } };
export const Outline: Story = { args: { variant: "outline", children: "Cancel" } };
export const Ghost: Story = { args: { variant: "ghost", children: "Go back" } };
export const Destructive: Story = {
  args: {
    variant: "destructive",
    children: (
      <>
        <Trash2 aria-hidden />
        Delete chat
      </>
    ),
  },
  argTypes: { children: { control: false } },
};
export const Link: Story = { args: { variant: "link", children: "View docs" } };
export const Disabled: Story = { args: { disabled: true } };
export const WithIcon: Story = {
  args: {
    variant: "outline",
    children: (
      <>
        <FolderPlus aria-hidden />
        Add project
      </>
    ),
  },
  argTypes: { children: { control: false } },
};

/** Full `base-mira` variant × size matrix. */
export const Matrix: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-line text-xs text-fg-muted">
              <th className="py-2 pr-4 font-medium">Variant</th>
              {textSizes.map((size) => (
                <th key={size} className="px-3 py-2 font-mono font-normal">
                  {size}
                </th>
              ))}
              <th className="px-3 py-2 font-mono font-normal">disabled</th>
            </tr>
          </thead>
          <tbody>
            {variants.map((variant) => (
              <tr key={variant} className="border-b border-line/60">
                <th className="py-3 pr-4 font-mono text-xs font-normal text-fg-muted">
                  {variant}
                </th>
                {textSizes.map((size) => (
                  <td key={size} className="px-3 py-3">
                    <Button variant={variant} size={size}>
                      Action
                    </Button>
                  </td>
                ))}
                <td className="px-3 py-3">
                  <Button variant={variant} disabled>
                    Disabled
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h3 className="mt-0 mb-2 text-xs font-medium text-fg-muted">
          Icon button sizes (Lucide)
        </h3>
        <div className="flex flex-wrap items-center gap-3">
          {([
            ["icon-xs", "Hide sidebar", PanelLeft],
            ["icon-sm", "New chat", SquarePen],
            ["icon", "Options", MoreHorizontal],
            ["icon-lg", "Close", X],
          ] as const).map(([size, label, Icon]) => (
            <div key={size} className="flex items-center gap-2">
              <Button variant="ghost" size={size} aria-label={label}>
                <Icon aria-hidden />
              </Button>
              <code className="font-mono text-[11px] text-fg-muted">{size}</code>
            </div>
          ))}
          <Button size="icon-lg" className="rounded-full" aria-label="Send message">
            <ArrowUp aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  ),
};
