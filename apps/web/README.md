# Novus web

The shared Novus React UI lives here. `apps/novus` contains the Electron shell
and builds this same frontend with its Forge renderer configuration.

From the repository root:

```sh
npm run web
```

This starts the local server (port 2024) alongside Vite. Open
http://127.0.0.1:5175. The server is required for projects, files, and AI
chat. Set `NOVUS_WEB_NO_SERVER=1` to reuse a server you started yourself with
`npm run server`. In a browser, **Add project** opens a folder browser for the
server's machine; Electron uses its native folder picker.

```sh
npm run web:build
npm run web:preview
```

Both development and preview proxy `/trpc` to the local server on port 2024.
When serving `dist` elsewhere, configure the same reverse proxy, or set
`VITE_API_URL` at build time to a server URL that permits the site's origin.
Use `npm run novus` to launch the Electron version, which starts its own server.

## Design system

```sh
npm run storybook        # http://127.0.0.1:6006
npm run storybook:build  # static copy in apps/web/storybook-static
```

Storybook shows the real components on in-memory data, so it needs no server.
Stories live in `stories/`, outside `src`, to stay out of the app's build and
coverage. `stories/mocks/trpc.ts` answers the API calls; set the `server` and
`app` parameters on a story to change its data or starting state.

Primitives in `src/components/ui/` are shadcn/ui components generated with
`"style": "base-mira"` (`@base-ui/react`) and `"iconLibrary": "lucide"` (see
`components.json`). Colors, shadcn semantic tokens, and fonts live in
`src/index.css`.

There are three themes: `novus`, `light` and `dark`, set as `data-theme` on
`<html>`. People choose one on the Settings page; `src/context/useTheme.tsx`
saves it as `novus.theme` and the script in `src/index.html` applies it before
first paint. The first launch follows the system preference. Storybook's
toolbar uses the same names. Use the `light:` and `dark:` variants rather than
`prefers-color-scheme`, so styles follow the chosen theme.
