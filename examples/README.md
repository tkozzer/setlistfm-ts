# Examples & Local Playground

Runnable TypeScript examples covering all 6 setlist.fm API v1.0 resource groups (`artists`, `cities`, `countries`, `setlists`, `users`, and `venues`), plus an offline-first local developer playground backed by original synthetic fixtures.

## Local Offline Playground (No API Key Required)

The local playground ([`playground/cli.ts`](../playground/cli.ts)) defaults to fictional synthetic fixtures over a local `127.0.0.1` loopback HTTP server (or in-memory mock `fetch`), making it safe for both interactive human exploration and agent workflows (`--json`):

```bash
# Default offline overview across all 6 resource groups
pnpm playground

# List scenarios, supported endpoints, and synthetic IDs
pnpm playground -- --list

# Run a specific scenario or single endpoint (with optional --json for agents/scripts)
pnpm playground -- --scenario pagination --json
pnpm playground -- --scenario errors --json
pnpm playground -- --endpoint getUserAttended --id synth-listener --page 1 --json
pnpm playground -- --transport fetch --endpoint getSetlist --id b000002
```

### Deliberate Opt-In Live Mode (Local Dev Only)

Live requests to `api.setlist.fm` are **disabled by default** and never bundled for browsers or logged. To run a single bounded live check later with your own authorized local API key, you must opt in explicitly via process environment variables and an explicit `--endpoint`:

```bash
SETLISTFM_ALLOW_LIVE=1 node --env-file=.env --import vite-plus/register playground/cli.ts \
  --live --endpoint searchCountries --max-requests 1
```

- Requires `--live`, `SETLISTFM_ALLOW_LIVE=1`, `SETLISTFM_API_KEY` (process environment only — never pass keys on the CLI or commit `.env`), and an explicit `--endpoint`.
- Forces `RateLimitProfile.STANDARD` and a hard cap (`--max-requests`, default `2`, maximum `5`).

## Running Standalone Examples Locally

Requires **Node.js `>=22.18.0`** (for native TypeScript stripping and `--env-file`) and a valid [setlist.fm API key](https://www.setlist.fm/settings/api).

```bash
# 1. Build dist/ so Node resolves the "setlistfm-ts" package self-reference
vp pack

# 2. Configure your local .env (gitignored; never commit real keys)
echo "SETLISTFM_API_KEY=your-api-key-here" > .env

# 3. Run any single example
node --env-file=.env examples/artists/basicArtistLookup.ts

# Or run all 19 examples sequentially
./examples/run-all-examples.sh
```

> [!NOTE]
> Automated tests run strictly offline behind [`tests/setup/offlineGuard.ts`](../tests/setup/offlineGuard.ts), which fails closed on any non-loopback `fetch`. See [`src/__test__/contract.test.ts`](../src/__test__/contract.test.ts) and [`tests/contract/offlineRegression.test.ts`](../tests/contract/offlineRegression.test.ts) for synthetic contract and regression tests.

## Available Examples (19)

| Resource  | File                                                                       | Demonstrates                                                                 |
| --------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Artists   | [`artists/basicArtistLookup.ts`](./artists/basicArtistLookup.ts)           | `getArtist` by MBID and error handling                                       |
| Artists   | [`artists/searchArtists.ts`](./artists/searchArtists.ts)                   | `searchArtists` with sorting, pagination, and `NotFoundError`                |
| Artists   | [`artists/getArtistSetlists.ts`](./artists/getArtistSetlists.ts)           | `getArtistSetlists(mbid, page)` pagination and year summaries                |
| Artists   | [`artists/completeExample.ts`](./artists/completeExample.ts)               | End-to-end artist discovery and setlist statistics                           |
| Cities    | [`cities/basicCityLookup.ts`](./cities/basicCityLookup.ts)                 | `getCityByGeoId` lookup and optional state handling                          |
| Cities    | [`cities/searchCities.ts`](./cities/searchCities.ts)                       | `searchCities` filters, pagination, and 404 empty-result handling            |
| Cities    | [`cities/completeExample.ts`](./cities/completeExample.ts)                 | Multi-city lookup and geographic analysis                                    |
| Countries | [`countries/basicCountriesLookup.ts`](./countries/basicCountriesLookup.ts) | `searchCountries` retrieval and code lookups                                 |
| Countries | [`countries/countriesAnalysis.ts`](./countries/countriesAnalysis.ts)       | Country distribution and city integration                                    |
| Countries | [`countries/completeExample.ts`](./countries/completeExample.ts)           | Complete country validation and reporting workflow                           |
| Setlists  | [`setlists/basicSetlistLookup.ts`](./setlists/basicSetlistLookup.ts)       | `getSetlist` details, sets, encores, and songs                               |
| Setlists  | [`setlists/searchSetlists.ts`](./setlists/searchSetlists.ts)               | `searchSetlists` by artist, year, date, venue, and tour                      |
| Setlists  | [`setlists/advancedAnalysis.ts`](./setlists/advancedAnalysis.ts)           | Song frequency, cover, guest, and temporal analysis                          |
| Setlists  | [`setlists/completeExample.ts`](./setlists/completeExample.ts)             | Full setlist discovery workflow                                              |
| Users     | [`users/userActivity.ts`](./users/userActivity.ts)                         | `getUserAttended`, `getUserEdited`, `extractPaginationInfo`, `NotFoundError` |
| Venues    | [`venues/basicVenueLookup.ts`](./venues/basicVenueLookup.ts)               | `getVenue` details and coordinates                                           |
| Venues    | [`venues/searchVenues.ts`](./venues/searchVenues.ts)                       | `searchVenues` by city, state, country, and name                             |
| Venues    | [`venues/getVenueSetlists.ts`](./venues/getVenueSetlists.ts)               | `getVenueSetlists(venueId, page)` multi-page history                         |
| Venues    | [`venues/completeExample.ts`](./venues/completeExample.ts)                 | Venue comparison across major music cities                                   |

## Further Reading

- [API Reference](../docs/api-reference.md)
- [Guides — Authentication, Rate Limiting, Pagination & Errors](../docs/guides.md)
