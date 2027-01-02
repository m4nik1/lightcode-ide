import { useEffect } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import FileMentionMenu from "@/components/FileMentionMenu";
import { useFileSearch } from "@/context/useFileSearch";
import { withAppState } from "./AppState";
import { projects } from "./mocks/trpc";

function MentionPreview({
  query,
  currentIndex,
  onSelect,
}: {
  query: string;
  currentIndex: number;
  onSelect: (entry: { fileName: string; relativePath: string }) => void;
}) {
  const { setCurrentProjectPath, setQuery } = useFileSearch();

  useEffect(() => {
    setCurrentProjectPath(projects[0].path);
    setQuery(query);
  }, [query, setCurrentProjectPath, setQuery]);

  return (
    <div className="relative mx-auto mt-[360px] w-full max-w-[640px]">
      <FileMentionMenu
        id="story-file-mention-listbox"
        currentIndex={currentIndex}
        onSelect={onSelect}
      />
      <div className="rounded-xl border border-dashed border-border bg-surface/50 px-4 py-3 text-xs text-fg-muted">
        Composer anchor (@{query})
      </div>
    </div>
  );
}

const meta = {
  title: "Chat/File mention menu",
  component: MentionPreview,
  decorators: [withAppState],
  args: {
    query: "",
    currentIndex: 1,
    onSelect: fn(),
  },
  argTypes: {
    query: { control: "text" },
    currentIndex: { control: { type: "number", min: 0, max: 9 } },
  },
} satisfies Meta<typeof MentionPreview>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AllFiles: Story = {};
export const Filtered: Story = { args: { query: "src/", currentIndex: 0 } };
export const NoMatches: Story = { args: { query: "nonexistent", currentIndex: 0 } };
