import type { Meta, StoryObj } from "@storybook/react-vite";

const styles = [
  { name: "Display title", spec: "26px semibold · -0.02em", use: "Empty chat heading", className: "text-[26px] font-semibold tracking-[-0.02em]", sample: "What should we build in novus?" },
  { name: "Dialog title", spec: "14px–15px semibold", use: "Dialogs & alert dialogs", className: "text-sm font-semibold", sample: "Choose a project folder" },
  { name: "Body", spec: "15px · 1.65 line height", use: "Messages and the composer", className: "text-[15px] leading-[1.65]", sample: "The list owns the gap, and each row owns its padding." },
  { name: "Interface", spec: "13px regular / medium", use: "Sidebar rows, breadcrumbs, status", className: "text-[13px]", sample: "Tidy up the sidebar spacing" },
  { name: "Mira control", spec: "12px medium (text-xs/relaxed)", use: "base-mira buttons & menu items", className: "text-xs/relaxed font-medium", sample: "Open this folder" },
  { name: "Caption", spec: "12px muted", use: "Menu labels, hints & descriptions", className: "text-xs text-fg-muted", sample: "Edits files inside this project" },
  { name: "Micro / Kbd", spec: "10px medium", use: "Keyboard hints & xs controls", className: "text-[0.625rem] font-medium uppercase tracking-wider text-fg-muted", sample: "⌘N · ESC · SHIFT+ENTER" },
  { name: "Code", spec: "JetBrains Mono · 13px", use: "Code blocks and inline tokens", className: "font-mono text-[13px]", sample: "const threads = await getThreads();" },
];

const meta = {
  title: "Foundations/Typography",
  parameters: { controls: { disable: true } },
} satisfies Meta;
export default meta;

/** SF Pro via macOS system fonts (`-apple-system`, `BlinkMacSystemFont`, `"SF Pro Text"`). */
export const Scale: StoryObj = {
  render: () => (
    <dl className="m-0 max-w-4xl">
      {styles.map(({ name, spec, use, className, sample }) => (
        <div
          key={name}
          className="grid gap-x-8 gap-y-2 border-b border-line py-4 sm:grid-cols-[220px_1fr] sm:items-baseline"
        >
          <dt>
            <span className="block font-medium text-fg">{name}</span>
            <span className="block font-mono text-[11px] text-fg-muted">{spec}</span>
            <span className="block text-xs text-fg-muted">{use}</span>
          </dt>
          <dd className={`m-0 ${className}`}>{sample}</dd>
        </div>
      ))}
    </dl>
  ),
};

export const Weights: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-4 text-[26px]">
      <p className="m-0 font-normal">Regular 400: 0123456789</p>
      <p className="m-0 font-medium">Medium 500: 0123456789</p>
      <p className="m-0 font-semibold">Semibold 600: 0123456789</p>
    </div>
  ),
};
