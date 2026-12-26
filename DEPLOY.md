# Hosting and configuration

One Cloudflare Worker on `wherever.aidenjang.com` serves the SPA, API, and sockets.
There is no separate Pages deployment or cross-origin production API.

## Normal delivery

Pushing to `main` starts CI. The complete check job, including browser journeys,
must succeed before delivery downloads the verified web assets and runs
`pnpm run deploy:assets`. The Worker applies pending remote D1 migrations, then
ships code and assets together without rebuilding the client. A failure stops
the chain.

The repository secret `CLOUDFLARE_API_TOKEN` needs Workers Scripts and D1 permissions.
The configured custom domain and D1 binding live in `packages/worker/wrangler.toml`.
The asset fallback supports `/s/:code` and `/share` directly.

## Manual delivery

From the repository root, after authentication and browser setup:

```bash
pnpm run deploy
```

The root command runs full verification, then builds the client and applies remote
migrations before delivery.
Use `run`; the bare package-manager command of that name has different behavior.
Remote migrations and delivery modify production and should be performed deliberately.

## Restaurant configuration

The committed Worker source flag selects Google; without a key it falls back to
sample restaurants. The [local example](packages/worker/.dev.vars.example) selects `mock`.
Leave its key blank to disable live photo and geocoding requests as well.
`RESTAURANT_SOURCE` accepts `google` or `mock`; unknown values log a warning and
serve labeled samples. Live searches require `GOOGLE_PLACES_API_KEY` as a Worker
secret. Location lookup also requires the provider's Geocoding API.

Standard keys require Places API (New) and a linked billing account. Maps Demo
Keys have separate no-billing access and feature limits, including no
user-submitted photos or reviews; missing billing alone does not diagnose a Demo
Key failure. Check the provider rejection before upgrading a project. See
[Demo Key capabilities](https://developers.google.com/maps/demo-key).
Keep API restrictions on the required services; website referrer restrictions do
not fit requests made by a server-side Worker.

`SEARCH_MONTHLY_CAP`, `PHOTO_MONTHLY_CAP`, and `GEOCODE_MONTHLY_CAP` each default to
950 monthly requests. Configuration can lower a cap, including zero to stop that
request kind, but cannot raise it above 950. Invalid values disable that kind.
The global usage meter commits each reservation atomically before contacting
Google, counts failed attempts, and refuses requests if the meter is unavailable.
A room can reuse details already in memory. New photo and geocoding requests
do not use a shared cache. Exhausted searches serve labeled samples. Exhausted
photo and location requests return 429 before contacting Google.

Counters reset at midnight Pacific time on the first of the month, matching
[Google's free-usage reset](https://developers.google.com/maps/billing-and-pricing/overview).
Existing search/photo counts survive deployments. Older stored records gain a
geocoding counter without resetting those counts. The month is reported as YYYY-MM.

These limits cover this Worker's requests, not other uses of the same key or
billing account. Local development has a separate usage meter. Restrict the key
to the required APIs and set provider quotas as a second backstop. Billing alerts
do not stop requests. Keep billing enabled for real photos; a Demo Key cannot
provide them even when the application has photo reservations remaining.

The recorded production setup restricts the key to Places API (New) and Geocoding API.
Recheck these settings in Google Cloud when changing credentials; repository tests
cannot inspect the key's current restrictions or project quotas. The Worker calls
Google server-side; website referrer restrictions do not apply, and
an IP allowlist requires stable outbound addresses that this deployment does not
provide. Keep the key secret; API restrictions do not bind it to this Worker.

The recorded project quotas allow 950 requests per day each for Nearby Search,
GetPhotoMedia, and Geocoding v3, so the full monthly allowance can be used in one
day. Room recovery also needs the Places API (New) GetPlace method. Set its daily
quota to 30, at most 930 requests in a 31-day month. The Worker still counts each
GetPlace request against the same 950 monthly reservations as Nearby Search.
Keep unused Places and Geocoding v4 methods at zero. Requests outside the Worker
bypass its monthly counter, and other projects on the same billing account can
consume the same free allowances.

Photo URLs are relative by default. `PUBLIC_API_BASE` is an optional alternate
photo origin; leave it empty for normal same-origin operation.

## Operations

Workers Logs retains application diagnostics. Query strings are redacted and
automatic invocation logs are disabled because invite codes occur in paths.
These settings do not erase earlier logs. From the root:

```bash
pnpm --filter @wherever/worker exec wrangler tail
```

`GET /api/health` reports the configured source. `GET /api/usage` reports search,
photo, and geocoding reservations and caps. The daily scheduled handler prunes old D1 session rows
and visited records. Each room expires independently. Check `room_cleanup_failed`
for the number of failed room cleanups. Failed rows stay indexed for retry and the
sweep continues with the other rooms.

`room_creation_failed` reports a reservation or initialization failure. A retry
in the same form can finish a partially created room. Repeated
`room_codes_unavailable` events indicate that code allocation needs investigation.

If starting a round reports that restaurants could not load, check Workers Logs
for `places_search_failed`. It records the HTTP status and Google rejection codes,
not credentials, locations, or raw provider messages. `BILLING_DISABLED`,
`SERVICE_DISABLED`, and key-restriction errors need a provider configuration fix;
waiting or loosening dinner filters will not resolve them. A successful search
with no matching restaurants is a separate outcome. The health route checks the
Worker, not whether Google will accept a live search.

If a winning restaurant's details are missing after an idle room resumes, check
Workers Logs for `places_details_failed`. A quota rejection such as
`RESOURCE_EXHAUSTED` can indicate a zero or exhausted GetPlace quota. Check the
GetPlace quota separately from Nearby Search in the Google Cloud console.

`geocode_failed` records a bounded provider rejection code, without the search
query, key, or raw provider message. A true zero-result response returns 404;
provider refusal or malformed provider data returns 502 so the client offers retry.

`restaurant_deck_failed` records the action (start or replay) and omits raw exceptions.
The room keeps its retryable state. A successful
direct test with a key does not confirm that the deployed Worker has the same
key configured or that the rest of its deck-loading path succeeds.

Follow [migration guidance](packages/worker/migrations/README.md) when changing the schema.
