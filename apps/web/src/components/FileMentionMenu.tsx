import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AtomIcon,
  BracesIcon,
  FileCodeIcon,
  FileJsonIcon,
  FileTextIcon,
  ImageIcon,
  PackageIcon,
  type LucideIcon,
} from "lucide-react";
import { useFileSearch } from "../context/useFileSearch";
import type { FileSearchResult } from "@/utils/trpc";
import { cn } from "../lib/utils";
import FileItem from "./ui/FileItem";

export type WorkspaceEntry = {
  name: string;
  dir: string;
  kind: "file" | "folder";
};

/**
 * The project-relative path, e.g. `apps/web/src/main.tsx`. The finder's
 * `relativePath` already ends with the file name (a root file's is just its
 * name), so it is the mention as-is.
 */
export function entryPath(entry: FileSearchResult) {
  return entry.relativePath || entry.fileName;
}

/** The folder holding the file, or "" when it sits at the project root. */
export function entryDirectory(entry: FileSearchResult) {
  const path = entryPath(entry);
  const lastSeparator = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return lastSeparator === -1 ? "" : path.slice(0, lastSeparator);
}

export function mentionOptionId(index: number) {
  return `file-mention-option-${index}`;
}

// Mid-tone hues: each keeps at least 3:1 against both the light (#ffffff,
// #f6f6f3) and dark (#142020) menu backgrounds.
export function entryIcon(entry: FileSearchResult): {
  Icon: LucideIcon;
  colorClassName: string;
} {
  if (entry.fileName === "package.json") {
    return { Icon: FileJsonIcon, colorClassName: "text-danger" };
  }

  const extension = entry.fileName.slice(entry.fileName.lastIndexOf(".") + 1);

  switch (extension.toLowerCase()) {
    case "json":
      return { Icon: BracesIcon, colorClassName: "text-[#1f9178]" };
    case "png":
    case "jpg":
    case "jpeg":
    case "gif":
    case "webp":
      return { Icon: ImageIcon, colorClassName: "text-[#c855ab]" };
    case "svg":
      return { Icon: PackageIcon, colorClassName: "text-[#b87614]" };
    case "jsx":
    case "tsx":
      return { Icon: AtomIcon, colorClassName: "text-[#1f8bb3]" };
    case "js":
    case "ts":
      return { Icon: FileCodeIcon, colorClassName: "text-[#a8860f]" };
    default:
      return {
        Icon: FileTextIcon,
        colorClassName: "text-fg-muted",
      };
  }
}

type FileMentionMenuProps = {
  id: string;
  currentIndex: number;
  onSelect: (entry: FileSearchResult) => void;
};

export default function FileMentionMenu({
  id,
  currentIndex,
  onSelect,
}: FileMentionMenuProps) {
  const activeRowRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  const { searchResults, isSearching } = useFileSearch();
  const isEmpty = searchResults.length === 0;

  const updateOverflow = useCallback(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;

    setHasMoreBelow(
      scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight > 1,
    );
    // The rows move with scrolling; anchor their mask to the viewport's bottom.
    rowsRef.current?.style.setProperty(
      "--file-mention-fade-end",
      `${scroll.scrollTop + scroll.clientHeight - 8}px`,
    );
  }, []);

  useLayoutEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: "nearest" });
    updateOverflow();
  }, [currentIndex, searchResults, updateOverflow]);

  useEffect(() => {
    const observer = new ResizeObserver(updateOverflow);
    if (scrollRef.current) observer.observe(scrollRef.current);
    if (rowsRef.current) observer.observe(rowsRef.current);
    return () => observer.disconnect();
  }, [updateOverflow]);

  return (
    // Mouse down anywhere in the menu (rows, scrollbar) must not blur the
    // textarea, or the menu would close mid-drag.
    <div
      className="file-mention-menu"
      onMouseDown={(event) => event.preventDefault()}
    >
      {/* The empty note lives outside the listbox: it is plain text, not an
          option, so it can't be focused or announced as a choice. The
          composer's live region reads it out. */}
      {isEmpty ? (
        <p className="m-0 px-4 py-3 text-[13px] text-fg-muted">
          {isSearching ? "Searching…" : "No matching files"}
        </p>
      ) : null}
      <div
        ref={scrollRef}
        id={id}
        role="listbox"
        aria-label="Files in this project"
        className="file-mention-scroll"
        hidden={isEmpty}
        aria-busy={isSearching || undefined}
        onScroll={updateOverflow}
      >
        {/* Rows from the previous query stay in place while the next one
            loads, but inert: they can't be clicked or reached until the
            matching answer replaces them. The dim waits 150ms, so fast
            answers don't flicker. */}
        <div
          ref={rowsRef}
          inert={isSearching}
          className={cn(
            "file-mention-rows transition-opacity duration-150",
            isSearching ? "opacity-50 delay-150" : "opacity-100",
          )}
          data-more-below={hasMoreBelow}
        >
          {searchResults.map((entry, index) => (
            <FileItem
              key={entryPath(entry)}
              entry={entry}
              index={index}
              currentIndex={currentIndex}
              onSelect={onSelect}
              activeRowRef={activeRowRef}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
