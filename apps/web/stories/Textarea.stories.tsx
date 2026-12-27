import type { Meta, StoryObj } from "@storybook/react-vite";
import { Textarea } from "@/components/ui/textarea";

const meta = {
  title: "Primitives/Textarea",
  component: Textarea,
  tags: ["autodocs"],
  args: { "aria-label": "Message", placeholder: "Ask for a change", disabled: false },
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
  parameters: {
    docs: {
      description: {
        component: "Grows with its content. The composer restyles it to sit inside its own border.",
      },
    },
  },
} satisfies Meta<typeof Textarea>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Filled: Story = {
  args: { defaultValue: "Tidy up the sidebar spacing.\nKeep the options button at 32px." },
};
export const Invalid: Story = { args: { "aria-invalid": true, defaultValue: "Not valid" } };
export const Disabled: Story = { args: { disabled: true } };
