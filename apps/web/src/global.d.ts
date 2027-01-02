/// <reference types="vite/client" />

export {};

declare global {
  interface Window {
    electronAPI?: {
      openFolder: () => Promise<{ canceled: boolean; filePaths: string[] }>;
      setTheme?: (theme: "novus" | "light" | "dark") => Promise<void>;
    };
  }
}
