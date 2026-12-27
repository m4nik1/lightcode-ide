import { useId, useRef, type KeyboardEvent } from "react";
import { Check, Moon, Sparkles, Sun, type LucideIcon } from "lucide-react";
import { THEME_IDS, useTheme, type ThemeId } from "../context/useTheme";
import { shortcut } from "../lib/platform";
import { cn } from "../lib/utils";
import { CONTENT_COLUMN } from "./ChatView";
import { Button } from "./ui/button";
import { Kbd } from "./ui/kbd";
import { Separator } from "./ui/separator";

type ThemeOption = {
  label: string;
  description: string;
  icon: LucideIcon;
  /** Fixed colors from index.css: each card shows its own theme, whichever
   *  one is active, so it can't use the live tokens. */
  colors: { canvas: string; surface: string; primary: string; accent: string };
};

const THEMES: Record<ThemeId, ThemeOption> = {
  novus: {
    label: "Novus",
    description: "Deep teal, cream and sunset",
    icon: Sparkles,
    colors: { canvas: "#0b1414", surface: "#111c1c", primary: "#f6e9c8", accent: "#e79b65" },
  },
  light: {
    label: "Light",
    description: "Warm paper, teal and terracotta",
    icon: Sun,
    colors: { canvas: "#f6f6f3", surface: "#ffffff", primary: "#18302f", accent: "#c4652a" },
  },
  dark: {
    label: "Dark",
    description: "Neutral dark with a white accent",
    icon: Moon,
    colors: { canvas: "#09090b", surface: "#111113", primary: "#ffffff", accent: "#ffffff" },
  },
};

/** The app in miniature: sidebar rows, two messages and the composer. */
function ThemePreview({ colors }: Pick<ThemeOption, "colors">) {
  const { canvas, surface, primary, accent } = colors;
  const bar = (className: string, opacity: number) => (
    <span
      className={cn("block h-1 rounded-full", className)}
      style={{ background: primary, opacity }}
    />
  );
  const hairline = `color-mix(in srgb, ${primary} 18%, transparent)`;

  return (
    <span
      aria-hidden
      className="flex h-24 w-full overflow-hidden rounded-t-[7px]"
      style={{ background: canvas }}
    >
      <span
        className="flex w-[30%] shrink-0 flex-col gap-1.5 border-r p-2 pt-3"
        style={{ borderColor: hairline }}
      >
        {bar("w-full", 0.55)}
        {bar("w-3/4", 0.25)}
        {bar("w-5/6", 0.25)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5 p-2 pt-3">
        {bar("w-2/5 self-end", 0.55)}
        {bar("w-4/5", 0.35)}
        {bar("w-3/5", 0.35)}
        <span
          className="mt-auto flex h-5 items-center justify-between rounded-md border px-1.5"
          style={{ background: surface, borderColor: hairline }}
        >
          {bar("w-1/3", 0.25)}
          <span className="size-2 rounded-full" style={{ background: accent }} />
        </span>
      </span>
    </span>
  );
}

function ThemePicker({ describedBy }: { describedBy: string }) {
  const { theme, setTheme } = useTheme();
  const id = useId();
  const cards = useRef<Partial<Record<ThemeId, HTMLButtonElement | null>>>({});

  // A radio group is one Tab stop; arrows move the choice and focus together.
  // Space and Enter are the button's own click.
  function onKeyDown(event: KeyboardEvent) {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!step || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    const count = THEME_IDS.length;
    const next = THEME_IDS[(THEME_IDS.indexOf(theme) + step + count) % count];
    setTheme(next);
    cards.current[next]?.focus();
  }

  return (
    <div className="@container">
      <div
        role="radiogroup"
        aria-label="Theme"
        aria-describedby={describedBy}
        onKeyDown={onKeyDown}
        className="grid gap-3 @md:grid-cols-3"
      >
        {THEME_IDS.map((value) => {
          const { label, description, icon: Icon, colors } = THEMES[value];
          const selected = value === theme;
          return (
            <Button
              key={value}
              ref={(node) => {
                cards.current[value] = node;
              }}
              variant="outline"
              role="radio"
              aria-checked={selected}
              aria-labelledby={`${id}-${value}-label`}
              aria-describedby={`${id}-${value}-description`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTheme(value)}
              className={cn(
                "h-auto flex-col items-stretch justify-start gap-0 rounded-lg p-0 text-left whitespace-normal",
                // Focus is an outline outside the card, so it reads apart
                // from the ring that marks the selected one.
                "focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring focus-visible:outline-solid",
                selected && "border-ring ring-1 ring-ring focus-visible:ring-1 focus-visible:ring-ring",
              )}
            >
              <ThemePreview colors={colors} />
              <span className="flex flex-col gap-1 border-t border-line p-3">
                <span className="flex items-center gap-1.5 text-[13px] leading-5 text-fg">
                  <Icon aria-hidden className="size-3.5 text-fg-muted" />
                  <span id={`${id}-${value}-label`}>{label}</span>
                  {selected && (
                    <Check aria-hidden className="ml-auto size-3.5 text-accent-text" />
                  )}
                </span>
                <span
                  id={`${id}-${value}-description`}
                  className="text-xs leading-4 font-normal text-fg-muted"
                >
                  {description}
                </span>
                <span aria-hidden className="mt-1.5 flex gap-1">
                  {Object.entries(colors).map(([name, color]) => (
                    <span
                      key={name}
                      className="size-3.5 rounded-full border border-line-strong"
                      style={{ background: color }}
                    />
                  ))}
                </span>
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}

/** Shown in place of the chat. The top bar carries its h1 and the way back. */
export default function SettingsPage() {
  const id = useId();
  return (
    <div className="chat-messages-scrollbar min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
      <div className={cn(CONTENT_COLUMN, "flex flex-col gap-6 pt-8 pb-6")}>
        <section aria-labelledby={`${id}-appearance`} className="flex flex-col gap-4">
          <h2
            id={`${id}-appearance`}
            className="m-0 text-[17px] leading-6 font-semibold tracking-[-0.01em]"
          >
            Appearance
          </h2>
          <div>
            <h3 className="m-0 text-[13px] leading-5 font-medium">Theme</h3>
            <p id={`${id}-theme`} className="m-0 text-xs leading-5 text-fg-muted">
              Applies right away and is remembered on this device.
            </p>
          </div>
          <ThemePicker describedBy={`${id}-theme`} />
        </section>
        <Separator className="bg-line" />
        <p className="m-0 flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
          <Kbd>{shortcut(",")}</Kbd> opens Settings from anywhere.
          <Kbd>Esc</Kbd> returns to your chat.
        </p>
      </div>
    </div>
  );
}
