# Testing Novus

Use Node 24 or newer and run `npm ci` at the repository root. Keep optional native packages installed for Claude and file search.

| Command | What it checks |
| --- | --- |
| `npm test` | Server, Novus, web, and Codex protocol tests |
| `npm run coverage` | V8 coverage and minimums for the three app workspaces |
| `npm run test:e2e` | Browser journeys in Chromium |
| `npm run test:smoke -w @lightcode/codex-protocol` | Local Codex app-server startup and shutdown |
| `npm run typecheck -w @lightcode/server -w @novus/web -w @novus/app` | Application TypeScript checks |

Coverage must reach 90% for each of lines, branches, functions, and statements in each app. Open the generated `coverage/index.html` inside a workspace for details. The reports include server runtime and database modules, the web renderer, and Novus source and Forge config. They exclude tests, the legacy desktop app, protocol package, and browser runs.

## Browser setup

Run `npx playwright install chromium` once, or set `PLAYWRIGHT_CHANNEL=chrome` to use an installed Chrome. On macOS the suite automatically uses Chrome when present in Applications. Run a single journey with `npm run test:e2e -- -g "Read tool"`.

Each test starts a Vite renderer and a loopback tRPC server with the application router, thread service, and SQLite database. It uses a temporary home and project. Claude runs through the SDK's native CLI with a local Messages API fixture and a dummy key. The CLI executes actual file operations. Codex responses and title generation use a deterministic provider. The Electron shell has separate mocked lifecycle tests.

Playwright saves traces for unexpected failures under `test-results/`. Open one with `npx playwright show-trace path/to/trace.zip`.
