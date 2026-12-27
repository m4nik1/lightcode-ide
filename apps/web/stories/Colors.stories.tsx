import { useEffect, useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, Copy } from "lucide-react";

const brandGroups: { title: string; tokens: [name: string, use: string][] }[] = [
  {
    title: "Surfaces",
    tokens: [
      ["canvas", "Window and sidebar background"],
      ["surface", "Composer, code blocks, inputs"],
      ["surface-hover", "Hovered rows and buttons"],
      ["surface-active", "Selected rows, your messages"],
      ["raised", "Menus and dialogs"],
      ["scrim", "Behind dialogs and the narrow drawer"],
    ],
  },
  {
    title: "Text",
    tokens: [
      ["fg", "Main text"],
      ["fg-secondary", "Unselected rows, button labels"],
      ["fg-muted", "Labels and descriptions"],
      ["fg-disabled", "Placeholders and shortcuts"],
    ],
  },
  {
    title: "Lines",
    tokens: [
      ["line", "Hairline dividers"],
      ["line-strong", "Control, menu and dialog borders"],
    ],
  },
  {
    title: "Action and accent",
    tokens: [
      ["primary", "The main action"],
      ["primary-hover", "Main action, hovered"],
      ["on-primary", "Text on primary"],
      ["ring", "Focus and highlighted menu items"],
      ["accent-text", "Links and running chats"],
      ["selection", "Selected text and file mentions"],
    ],
  },
  {
    title: "Status",
    tokens: [
      ["danger", "Errors and deleting"],
      ["danger-hover", "Delete, hovered"],
      ["on-danger", "Text on danger"],
      ["warning", "Full access"],
      ["warning-hover", "Full access, hovered"],
    ],
  },
];

const shadcnGroups: { title: string; tokens: [name: string, use: string][] }[] = [
  {
    title: "shadcn base-mira semantic tokens",
    tokens: [
      ["background", "Maps to --color-canvas"],
      ["foreground", "Maps to --color-fg"],
      ["card", "Maps to --color-surface"],
      ["popover", "Maps to --color-raised"],
      ["primary", "Maps to --color-primary"],
      ["primary-foreground", "Maps to --color-on-primary"],
      ["secondary", "Maps to --color-surface-hover"],
      ["secondary-foreground", "Maps to --color-fg"],
      ["muted", "Maps to --color-surface-hover"],
      ["muted-foreground", "Maps to --color-fg-muted"],
      ["accent", "Maps to --color-surface-active"],
      ["accent-foreground", "Maps to --color-fg"],
      ["destructive", "Maps to --color-danger"],
      ["destructive-foreground", "Maps to --color-on-danger"],
      ["border", "Maps to --color-line-strong"],
      ["input", "Maps to --color-line-strong"],
      ["ring", "Maps to --color-ring"],
    ],
  },
];

function Swatch({ name, use, theme }: { name: string; use: string; theme: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (ref.current) {
      setValue(getComputedStyle(ref.current).getPropertyValue(`--color-${name}`).trim());
    }
  }, [name, theme]);

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(`--color-${name}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // Clipboard may be unavailable in non-secure contexts.
    }
  }

  return (
    <li>
      <button
        type="button"
        onClick={() => void copyToken()}
        className="group flex w-full items-center gap-3 rounded-lg border border-transparent p-1.5 text-left transition-colors hover:border-line hover:bg-surface"
      >
        <div
          ref={ref}
          className="size-11 shrink-0 rounded-lg border border-border"
          style={{ background: `var(--color-${name})` }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-fg">{name}</span>
            {copied ? (
              <Check aria-hidden className="size-3 text-accent-text" />
            ) : (
              <Copy
                aria-hidden
                className="size-3 text-fg-muted opacity-0 transition-opacity group-hover:opacity-100"
              />
            )}
          </div>
          <p className="m-0 truncate text-[12px] text-fg-muted">{use}</p>
          <code className="font-mono text-[11px] text-fg-muted">{value}</code>
        </div>
      </button>
    </li>
  );
}

function PalettePage({
  groups,
  theme,
}: {
  groups: { title: string; tokens: [name: string, use: string][] }[];
  theme: string;
}) {
  return (
    <div className="flex max-w-5xl flex-col gap-9">
      {groups.map(({ title, tokens }) => (
        <section key={title}>
          <h2 className="mt-0 mb-3 text-[15px] font-semibold">{title}</h2>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3 p-0">
            {tokens.map(([name, use]) => (
              <Swatch key={name} name={name} use={use} theme={theme} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const meta = {
  title: "Foundations/Colors",
  parameters: { controls: { disable: true } },
} satisfies Meta;
export default meta;

/** Click any swatch to copy its CSS variable name. Switch between Novus, Light, and Dark in the toolbar. Values live in `src/index.css`. */
export const ThemePalette: StoryObj = {
  render: (_args, { globals }) => (
    <PalettePage groups={brandGroups} theme={String(globals.theme)} />
  ),
};

/** Standard shadcn `base-mira` semantic tokens mapped onto the active theme. */
export const ShadcnSemanticTokens: StoryObj = {
  render: (_args, { globals }) => (
    <PalettePage groups={shadcnGroups} theme={String(globals.theme)} />
  ),
};
