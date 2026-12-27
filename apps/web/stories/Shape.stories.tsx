import type { Meta, StoryObj } from "@storybook/react-vite";

const radii = [
  ["2px", "Kbd badges", "rounded-xs"],
  ["4px", "xs buttons & compact pills", "rounded-sm"],
  ["6px", "base-mira buttons, inputs, menu items", "rounded-md"],
  ["8px", "Menus, sidebar rows, split buttons", "rounded-lg"],
  ["12px", "Dialogs, alert dialogs, code blocks", "rounded-xl"],
  ["16px", "Messages & mention menu", "rounded-2xl"],
  ["20px", "Composer surface", "rounded-[20px]"],
  ["Full", "Send button, jump to latest", "rounded-full"],
];

const shadows = [
  ["Composer", "var(--shadow-composer)"],
  ["Popover", "var(--shadow-popover)"],
];

const meta = {
  title: "Foundations/Shape",
  parameters: { controls: { disable: true } },
} satisfies Meta;
export default meta;

export const Radius: StoryObj = {
  render: () => (
    <ul className="m-0 grid max-w-4xl list-none grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-6 p-0">
      {radii.map(([name, use, className]) => (
        <li key={name}>
          <div className={`mb-3 h-16 border border-border bg-surface ${className}`} />
          <p className="m-0 font-medium">
            {name}{" "}
            <code className="font-mono text-[11px] font-normal text-fg-muted">
              {className}
            </code>
          </p>
          <p className="m-0 text-xs text-fg-muted">{use}</p>
        </li>
      ))}
    </ul>
  ),
};

export const Shadow: StoryObj = {
  render: () => (
    <ul className="m-0 flex list-none flex-wrap gap-10 p-6">
      {shadows.map(([name, boxShadow]) => (
        <li
          key={name}
          className="flex h-28 w-56 items-center justify-center rounded-xl border border-border bg-raised font-medium"
          style={{ boxShadow }}
        >
          {name}
        </li>
      ))}
    </ul>
  ),
};
