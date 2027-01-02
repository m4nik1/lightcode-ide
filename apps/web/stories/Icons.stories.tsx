import { useState, type ComponentType, type SVGProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ArrowDown,
  ArrowUp,
  Atom,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Copy,
  FileCode,
  FileJson,
  FileText,
  Folder,
  FolderPlus,
  House,
  Image,
  Loader2,
  LoaderCircle,
  Lock,
  LockOpen,
  MessageSquare,
  MoreHorizontal,
  Package,
  PanelLeft,
  PencilLine,
  RotateCcw,
  Square,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import ClaudeIcon from "@/components/icons/ClaudeIcon";
import OpenAIIcon from "@/components/icons/OpenAIIcon";

type IconSet = Record<string, ComponentType<SVGProps<SVGSVGElement>>>;

const brandMarks: IconSet = { ClaudeIcon, OpenAIIcon };
const lucideIcons: IconSet = {
  ArrowDown,
  ArrowUp,
  Atom,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Copy,
  FileCode,
  FileJson,
  FileText,
  Folder,
  FolderPlus,
  House,
  Image,
  Loader2,
  LoaderCircle,
  Lock,
  LockOpen,
  MessageSquare,
  MoreHorizontal,
  Package,
  PanelLeft,
  PencilLine,
  RotateCcw,
  Square,
  SquarePen,
  Trash2,
  X,
};

const sizes = [
  { label: "12px", className: "size-3" },
  { label: "14px", className: "size-3.5" },
  { label: "16px", className: "size-4" },
  { label: "20px", className: "size-5" },
] as const;

function LucideBrowser() {
  const [query, setQuery] = useState("");
  const [sizeIndex, setSizeIndex] = useState(2);
  const [copied, setCopied] = useState<string | null>(null);
  const size = sizes[sizeIndex];

  const entries = Object.entries(lucideIcons).filter(([name]) =>
    name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  async function copyName(name: string) {
    try {
      await navigator.clipboard.writeText(name);
      setCopied(name);
      setTimeout(() => setCopied((cur) => (cur === name ? null : cur)), 1200);
    } catch {
      // Clipboard may be unavailable.
    }
  }

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label="Filter Lucide icons"
          placeholder="Filter Lucide icons…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-7 w-56 rounded-md border border-input bg-surface px-2.5 text-xs text-fg outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
        />
        <div className="flex items-center gap-1" role="group" aria-label="Icon size">
          {sizes.map((option, index) => (
            <Button
              key={option.label}
              size="sm"
              variant={index === sizeIndex ? "secondary" : "ghost"}
              onClick={() => setSizeIndex(index)}
            >
              {option.label}
            </Button>
          ))}
        </div>
        <span className="ml-auto text-xs text-fg-muted">
          {entries.length} icons · click to copy
        </span>
      </div>
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(124px,1fr))] gap-2 p-0">
        {entries.map(([name, Icon]) => (
          <li key={name}>
            <button
              type="button"
              onClick={() => void copyName(name)}
              className="flex w-full flex-col items-center gap-2.5 rounded-lg border border-line bg-surface/40 py-4 transition-colors hover:border-border hover:bg-surface"
            >
              <Icon aria-hidden className={size.className} />
              <span className="font-mono text-[11px] text-fg-muted">
                {copied === name ? "Copied" : name}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BrandGrid() {
  return (
    <ul className="m-0 grid max-w-4xl list-none grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3 p-0">
      {Object.entries(brandMarks).map(([name, Icon]) => (
        <li
          key={name}
          className="flex flex-col items-center gap-3 rounded-lg border border-line bg-surface/40 py-5"
        >
          <Icon aria-hidden className="size-5" />
          <span className="font-mono text-xs text-fg-muted">{name}</span>
        </li>
      ))}
    </ul>
  );
}

const meta = {
  title: "Foundations/Icons",
  parameters: { controls: { disable: true } },
} satisfies Meta;
export default meta;

/** Novus uses `lucide-react` (`"iconLibrary": "lucide"` in `components.json`) for every UI icon, including Send (`ArrowUp`). */
export const Lucide: StoryObj = { render: () => <LucideBrowser /> };

/** Third-party provider marks in `src/components/icons`. */
export const BrandMarks: StoryObj = { render: () => <BrandGrid /> };
