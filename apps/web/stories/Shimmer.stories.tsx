import type { Meta, StoryObj } from "@storybook/react-vite";
import { Shimmer } from "@/components/ai-elements/shimmer";

const meta = {
  title: "Primitives/Shimmer",
  component: Shimmer,
  tags: ["autodocs"],
  args: { children: "Working…", as: "span", className: "text-[13px]" },
  argTypes: {
    as: { control: false },
    // Accepted by the component, but nothing reads them.
    duration: { table: { disable: true } },
    spread: { table: { disable: true } },
  },
  parameters: {
    docs: {
      description: {
        component: "Shown while a reply has no text yet. It holds still when the system asks for reduced motion.",
      },
    },
  },
} satisfies Meta<typeof Shimmer>;
export default meta;

export const Working: StoryObj<typeof meta> = {};
