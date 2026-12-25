// Colors live once, as CSS variables in index.css (with light values), and
// Tailwind turns them into utilities (bg-canvas, text-fg, border-line, ...).
// These are the few shared control recipes, so every button and menu in the
// app has the same size, radius and states.

export const ui = {
  /** 32px square icon button: sidebar, top bar and composer tools. */
  iconButton:
    "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg data-[state=open]:bg-surface-hover data-[state=open]:text-fg disabled:pointer-events-none disabled:opacity-40",
  /** 32px text button with an optional leading icon. */
  ghostButton:
    "inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium text-fg-secondary transition-colors hover:bg-surface-hover hover:text-fg data-[state=open]:bg-surface-hover data-[state=open]:text-fg disabled:pointer-events-none disabled:opacity-40",
  secondaryButton:
    "inline-flex h-8 shrink-0 items-center justify-center gap-2 rounded-lg border border-line-strong px-3 text-[13px] font-medium text-fg transition-colors hover:bg-surface-hover disabled:pointer-events-none disabled:opacity-40",
  primaryButton:
    "inline-flex h-8 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-[13px] font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-40",
  dangerButton:
    "inline-flex h-8 shrink-0 items-center justify-center gap-2 rounded-lg bg-danger px-3 text-[13px] font-medium text-on-danger transition-colors hover:bg-danger-hover disabled:pointer-events-none disabled:opacity-40",
  /** Open/close motion for menus Radix renders outside dropdown-menu.tsx
   *  (e.g. the chat right-click menu): fade plus a 2px slide, 120ms. */
  menuMotion:
    "duration-120 ease-out data-[side=bottom]:slide-in-from-top-0.5 data-[side=left]:slide-in-from-right-0.5 data-[side=right]:slide-in-from-left-0.5 data-[side=top]:slide-in-from-bottom-0.5 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
  menuContent:
    "rounded-xl border border-line-strong bg-raised p-1 text-fg shadow-popover ring-0",
  /** The highlighted item gets a 2px sunset bar: 7.4:1 (dark) / 4.0:1 (light)
   *  against the menu surface; the background tint alone is ~1.2:1. */
  menuItem:
    "min-h-8 rounded-lg px-2 py-1.5 text-[13px] text-fg focus:bg-surface-active focus:text-fg focus:shadow-[inset_2px_0_0_var(--color-ring)]",
  menuLabel: "px-2 pt-1.5 pb-1 text-[12px] font-medium text-fg-muted",
  menuSeparator: "mx-1 my-1 bg-line",
} as const;
