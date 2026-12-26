# Quality checks

## Setup

Use the pinned pnpm version and supported Node runtime from [README](../README.md).
For browser verification, install Chromium and WebKit:

```bash
pnpm --filter @wherever/web exec playwright install chromium webkit
pnpm run verify
```

Linux runners also need browser system dependencies; CI installs them with the
browser engines. `verify` builds production assets before the browser suite.

## What each layer establishes

| Check                   | Evidence                                                                                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Repository gates        | Matching CI order, module/state ceilings, declared CSS variables, comment hygiene, documentation references, unused code          |
| Types, lint, formatting | Consistent source contracts and style                                                                                             |
| Build and emitted CSS   | Production bundle and classes present in generated styles                                                                         |
| Shared tests            | Ranking, veto/super-like rules, filters, codes, wording, travel and revisit behavior                                              |
| Worker tests            | Real runtime, production D1 migrations, room lifecycle, host handover, anonymity, limits, and replay concurrency                  |
| Web tests               | Socket ownership/reconnects, delayed location results, clipboard/share failure and cancellation                                   |
| Browser journeys        | Production interface plus a real local Worker, joins, voting, replay, dialogs, keyboard focus, recovery, and accessibility audits |

## Focused commands

```bash
pnpm --filter @wherever/shared run test
pnpm --filter @wherever/worker run test
pnpm --filter @wherever/web run test
pnpm run e2e
pnpm run security:check
pnpm run check:migrations
```

The browser suite uses isolated local Wrangler data, sample restaurants, and a
separate local IP budget for each scenario/engine. Native rate limiting stays
enabled. It refuses to reuse a development server. API/browser fixtures never
require live provider keys.
An interrupted-upload regression checks that client cancellation leaves the Worker,
existing room, and new session creation usable.
Creation cancellation and location retry run in both browser engines. The first-visit
offline test cuts the connection to the local Worker and reopens the landing page in
Chromium and WebKit. A separate Chromium test verifies that private navigation preserves
the public shell and that previously visited legal pages reopen offline.

Failures retain a screenshot and trace in the web package's ignored test-output
directory. Wrangler logs are saved in `.wrangler/e2e-logs/` at the repository root.
CI uploads both as the `browser-test-diagnostics` artifact when checks fail.
Use the trace viewer with the file path printed by Playwright.

The dependency audit runs locally and in CI, including development tools and
transitive packages. The targeted esbuild override patches Drizzle's legacy config
loader until its upstream dependency is updated. Worker tests clear binding storage
and apply production D1 migrations before each case.

## Interface review

Table card keeps the restaurant and voting controls on one paper surface. Wide rooms
pair the active card with room progress, the invite with the roster, and the winner
with backups and round actions. Narrow screens put the current task first. The
winner’s directions and sharing actions sit beside the pick at every width.

Review phone, tablet, and desktop widths, long names and addresses, the create/join
forms, lobby filters, active and exhausted decks, details, result/backups/history,
and failures. Include keyboard focus, enlarged text, reduced motion, and stronger
contrast. Check for page errors, overflow, and automated WCAG A/AA findings.

Build the web app and run its preview locally, then in a second terminal:

```bash
WHEREVER_UI_URL=http://127.0.0.1:4173 pnpm --filter @wherever/web run capture:ui
```

Use `WHEREVER_UI_OUTPUT` to choose the output directory and `WHEREVER_UI_CASE` to
review one fixture state. Only local preview origins are accepted. Default captures
are ignored; summarize relevant findings and unavailable checks in the change description.

The capture set includes short and landscape phones, tablets, laptops and wide desktops.
The large phone and laptop run with normal motion. Other sizes request reduced motion.
Extra form captures simulate keyboard space by reducing the viewport after focusing a field.
Check scrolling and the native keyboard separately on devices.

On Windows, Playwright's WebKit build can crash during native view transitions.
The local WebKit project defaults to reduced motion there. Chromium, the explicit
motion checks and WebKit on Linux still exercise normal motion.

The capture tool uses browser-only socket and API fixtures with production assets.
Use Worker integration tests to verify backend behavior.

## Manual walkthrough

Use sample data and two browsers. Create a room, share a link and join as a guest.
Check that the host controls the area and filters. Cancel a location edit and verify
that the previous area remains selected. Try the keyboard controls and gestures,
then check Undo after reconnecting. Finish at different times and confirm that
vetoes stay anonymous. Try a backup, save a ticket and replay the round.

Check the gallery’s attribution against the selected photo. Refuse camera access
and use manual code entry. Cancel sharing, then simulate a clipboard failure and
verify that the plan remains selectable. Avoid live provider requests for error tests.

Browser emulation cannot establish physical camera performance, native sharing,
installed-app recovery, wake lock behavior or spoken screen-reader output. Sample
runs cannot verify live provider access, billing or quotas. Record these limits
alongside any device checks.

## Review artifacts

Keep screenshots, traces, videos and review reports in ignored `test-results/` output
or a temporary directory. Use synthetic data. The narrow and wide screenshots in
`packages/web/public/` ship with the install manifest. Refresh them with the landing
page and keep the manifest dimensions in sync.

Use `pnpm --filter @wherever/web run gen:icons` to regenerate the install icons
and social preview from their SVG sources.
