import { trpcClient } from "@/utils/trpc";
import type { FileSearchResult } from "@/utils/trpc";
import { createContext, ReactNode, useContext, useEffect, useState } from "react";

const fileSearchContext = createContext<{
    query: string;
    setQuery: (query: string) => void;
    setCurrentProjectPath: (path: string) => void;
    searchResults: FileSearchResult[];
    /**
     * True while the results on hand answer an older query or project. They
     * stay visible (so the list doesn't flash empty) but must not be picked.
     */
    isSearching: boolean;
} | undefined>(undefined);

function searchKey(projectPath: string, query: string) {
  return `${projectPath}\u0000${query}`;
}

export function FileSearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  const [currentProjectPath, setCurrentProjectPath] = useState<string>('');
  const [searchResults, setSearchResults] = useState<FileSearchResult[]>([]);
  // Which project + query the current results answer.
  const [resultsKey, setResultsKey] = useState<string | null>(null);

  const hasProject = currentProjectPath.trim().length > 0;
  const currentKey = searchKey(currentProjectPath, query);
  const isSearching = hasProject && resultsKey !== currentKey;

  useEffect(() => {
    if (!currentProjectPath.trim()) {
        setSearchResults([]);
        setResultsKey(null);
        return;
    }

    // Searches the files then sets the results; a newer search (or a project
    // switch) makes this one stale, so its late answer is ignored.
    const key = searchKey(currentProjectPath, query);
    let stale = false;
    trpcClient.fileSearch
      .query({ projectPath: currentProjectPath, searchQuery: query })
      .then((results) => {
        if (stale) return;
        setSearchResults(results ?? []);
        setResultsKey(key);
      })
      .catch((err) => {
        console.error("file search failed: ", err);
        if (stale) return;
        // Settle on "no matches" rather than leaving the list searching forever.
        setSearchResults([]);
        setResultsKey(key);
      });
    return () => {
      stale = true;
    };
  }, [query, currentProjectPath]);

  return (
      <fileSearchContext.Provider
        value={{ query, setQuery, setCurrentProjectPath, searchResults, isSearching }}
      >
          {children}
      </fileSearchContext.Provider>
  );
}

export function useFileSearch() {
    const context = useContext(fileSearchContext);


    if(!context) {
        throw new Error("useFileSearch must be used within a FileSearchProvider");
    }

    return context;
}
