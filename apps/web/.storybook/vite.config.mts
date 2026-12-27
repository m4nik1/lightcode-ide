import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const appDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Separate from the app's config, which would also start the Novus server.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      // Every component import of the API client gets the in-memory one.
      {
        find: /^(@|\.\.?(\/\.\.)*)\/utils\/trpc$/,
        replacement: path.join(appDir, 'stories/mocks/trpc.ts'),
      },
      { find: '@', replacement: path.join(appDir, 'src') },
    ],
  },
});
