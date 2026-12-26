# Wherever, Honestly

[Pick a restaurant together](https://wherever.aidenjang.com). Start a room, invite friends
by link, code or QR, and vote on the same restaurants. No account required.

## How it works

1. **Choose an area.** Everyone can share preferences. The host sets the filters and can add a timer.
2. **Vote.** Swipe, use the buttons or vote with the keyboard. Each person gets one super-like
   and one anonymous veto per round. You can undo your latest vote while the round is open.
3. **Make a plan.** The highest positive score wins after vetoes. The group gets a dinner
   ticket, directions and ranked backups. Share the plan as text or save an image with a map QR.
   If nothing wins, replay the deck or try a wider search.

Google Places supplies live results. The app labels sample restaurants when live search is
unavailable due to configuration or a spent search budget. Creating a room and voting require
a connection, even if the installed app opens offline.

## Run locally

Use Node.js 22.22.2 or a newer 22.x release and pnpm 9.15.0.
[package.json](package.json) lists the other supported Node versions.
If Corepack is unavailable, install the pinned CLI with `npm install -g pnpm@9.15.0`
and skip the Corepack step. On Windows, the local Worker needs the
[Microsoft Visual C++ x64 runtime](https://aka.ms/vs/17/release/vc_redist.x64.exe).

```sh
corepack enable pnpm
pnpm install --frozen-lockfile
cp -n packages/worker/.dev.vars.example packages/worker/.dev.vars
pnpm --filter @wherever/worker run db:migrate:local
pnpm run dev:worker
```

In a second terminal, run `pnpm run dev:web` from the repository root.
Open [the local app](http://localhost:5173). Vite proxies HTTP and WebSocket requests
to the [Worker](http://127.0.0.1:8787/api/health). If you change the Worker port,
set `API_PORT` for Vite.

The [local example](packages/worker/.dev.vars.example) selects sample restaurants.
In PowerShell, replace the copy step with
`if (!(Test-Path packages/worker/.dev.vars)) { Copy-Item packages/worker/.dev.vars.example packages/worker/.dev.vars }`.
Leave the key blank to avoid live Google requests. Town and ZIP searches require a key
even with a sample deck. The copy command preserves existing settings.

## Verify

```sh
pnpm --filter @wherever/web exec playwright install chromium webkit
pnpm run verify
```

[Verification](docs/quality.md) covers dependencies, migrations, source code, documentation,
the production build, room behavior and browser journeys. Tests use isolated storage and
sample restaurants. On `main`, CI deploys the tested client and Worker after applying
pending migrations.

## Development

[Shared rules](packages/shared) rank votes and validate messages. The [Worker](packages/worker)
uses Durable Objects for live rooms and D1 for session records and past picks.
The [React client](packages/web) handles the room, voting and ticket sharing.

[Architecture](docs/architecture.md) · [Decisions](DECISIONS.md) ·
[Hosting](DEPLOY.md) · [Migrations](packages/worker/migrations/README.md) ·
[Analytics](docs/ANALYTICS.md) · [Contributing](CONTRIBUTING.md) ·
[Security](.github/SECURITY.md) · [MIT](LICENSE)
