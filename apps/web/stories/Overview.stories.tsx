import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ArrowUp,
  ChevronDown,
  FolderPlus,
  Layers,
  Lock,
  PanelLeft,
  Sparkles,
  SquarePen,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Shimmer } from "@/components/ai-elements/shimmer";

const specs = [
  { label: "Component library", value: "shadcn/ui" },
  { label: "Style preset", value: "base-mira" },
  { label: "Primitives", value: "@base-ui/react" },
  { label: "Icon library", value: "lucide-react" },
  { label: "UI typeface", value: "SF Pro" },
  { label: "Code typeface", value: "JetBrains Mono" },
];

const palettePreview = [
  { name: "canvas", token: "bg-canvas" },
  { name: "surface", token: "bg-surface" },
  { name: "raised", token: "bg-raised" },
  { name: "primary", token: "bg-primary" },
  { name: "ring", token: "bg-ring" },
  { name: "danger", token: "bg-danger" },
  { name: "warning", token: "bg-warning" },
];

function DesignSystemOverview() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 py-4">
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-2 text-xs text-accent-text">
          <Layers aria-hidden className="size-3.5" />
          <span className="font-medium tracking-wide uppercase">
            Novus Design System
          </span>
        </div>
        <h1 className="m-0 text-[26px] font-semibold tracking-[-0.02em] text-fg">
          Compact, accessible workspace UI built on shadcn{" "}
          <code className="rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[20px] font-medium text-accent-text">
            base-mira
          </code>
        </h1>
        <p className="m-0 max-w-2xl text-[14px] leading-relaxed text-fg-muted">
          Every control in Novus is built from real shadcn{" "}
          <code className="font-mono text-xs text-fg-secondary">base-mira</code>{" "}
          components powered by Base UI primitives, Lucide icons, and SF Pro
          typography. Switch between <strong>Novus</strong>,{" "}
          <strong>Light</strong>, and <strong>Dark</strong> (neutral dark with
          white accent) in the toolbar above, or on the app’s Settings page.
        </p>
      </header>

      <dl className="m-0 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {specs.map(({ label, value }) => (
          <div
            key={label}
            className="rounded-xl border border-line bg-surface px-3 py-2.5"
          >
            <dt className="text-[11px] text-fg-muted">{label}</dt>
            <dd className="m-0 mt-0.5 font-mono text-xs font-medium text-fg">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-sm font-semibold">Buttons & density</h2>
            <span className="font-mono text-[11px] text-fg-muted">
              base-mira · h-7 default
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Delete</Button>
            <Button variant="link">Learn more</Button>
          </div>
          <Separator className="bg-line" />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="xs" variant="outline">
              Extra small
            </Button>
            <Button size="sm" variant="outline">
              Small
            </Button>
            <Button size="default" variant="outline">
              Default
            </Button>
            <Button size="lg" variant="outline">
              Large
            </Button>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button variant="ghost" size="icon" aria-label="Toggle sidebar" />
                }
              >
                <PanelLeft aria-hidden />
              </TooltipTrigger>
              <TooltipContent>
                <span>Toggle sidebar</span>
                <Kbd>⌘B</Kbd>
              </TooltipContent>
            </Tooltip>
            <Button size="icon" className="rounded-full" aria-label="Send">
              <ArrowUp aria-hidden />
            </Button>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-sm font-semibold">
              Menus, shortcuts & status
            </h2>
            <span className="font-mono text-[11px] text-fg-muted">
              @base-ui/react · lucide
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="outline" />}
              >
                <Sparkles aria-hidden />
                Actions
                <ChevronDown aria-hidden className="size-3.5 text-fg-muted" />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-52">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Workspace</DropdownMenuLabel>
                  <DropdownMenuItem>
                    <SquarePen aria-hidden />
                    New chat
                    <DropdownMenuShortcut>⌘N</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <FolderPlus aria-hidden />
                    Add project…
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive">
                  <Trash2 aria-hidden />
                  Delete chat
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <KbdGroup>
              <Kbd>⌘</Kbd>
              <Kbd>N</Kbd>
            </KbdGroup>
            <Kbd>@</Kbd>
            <Separator orientation="vertical" className="h-4 bg-line" />
            <Shimmer as="span" className="text-xs">
              Working…
            </Shimmer>
          </div>
          <Textarea
            aria-label="Preview composer"
            rows={2}
            placeholder="Type @ to reference a file in this workspace…"
          />
        </section>

        <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-sm font-semibold">Theme & semantic palette</h2>
            <span className="font-mono text-[11px] text-fg-muted">
              src/index.css
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {palettePreview.map(({ name, token }) => (
              <div key={name} className="flex flex-col items-center gap-1.5">
                <div
                  className={`h-10 w-full rounded-lg border border-border ${token}`}
                />
                <span className="font-mono text-[10px] text-fg-muted">
                  {name}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-sm font-semibold">Loading & access cues</h2>
            <span className="font-mono text-[11px] text-fg-muted">
              Skeleton · Lucide
            </span>
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3.5 w-3/4 bg-surface-active" />
            <Skeleton className="h-3.5 w-1/2 bg-surface-active" />
          </div>
          <div className="flex items-center gap-2 text-xs text-fg-muted">
            <Lock aria-hidden className="size-3.5 text-fg-secondary" />
            <span>
              All icons use <code className="font-mono">lucide-react</code>;
              only provider marks (Claude, OpenAI) and the Novus sunrise mark
              are custom SVGs.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}

const meta = {
  title: "Overview",
  parameters: { controls: { disable: true } },
} satisfies Meta;
export default meta;

export const NovusDesignSystem: StoryObj = {
  render: () => <DesignSystemOverview />,
};
