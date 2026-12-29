# 🎶 setlistfm-ts

[![npm](https://img.shields.io/npm/v/setlistfm-ts?color=%2300B2FF&label=npm)](https://www.npmjs.com/package/setlistfm-ts)
[![build](https://github.com/tkozzer/setlistfm-ts/actions/workflows/ci.yml/badge.svg)](https://github.com/tkozzer/setlistfm-ts/actions/workflows/ci.yml)
[![license](https://img.shields.io/github/license/tkozzer/setlistfm-ts)](./LICENSE)

> A lightweight, **zero-dependency**, type-safe TypeScript client for the [setlist.fm REST API v1.0](https://api.setlist.fm/docs/1.0/index.html).

Built entirely on native web & Node.js platform primitives (`fetch`, `URL`, `URLSearchParams`, `AbortController`), **setlistfm-ts** provides full coverage of all callable Setlist.fm v1.0 endpoints with atomic rate limiting, strict TypeScript types, and dual ESM + CommonJS support.

---

## 📦 Installation

**Requirements:** Node.js `>=20.0.0` (Node 22 LTS or 24 LTS recommended) or any runtime with standard `fetch`.

```bash
pnpm add setlistfm-ts
# or
npm install setlistfm-ts
# or
yarn add setlistfm-ts
```

---

## 🚀 Quick Start

```ts
import { createSetlistFMClient, extractPaginationInfo, RateLimitProfile } from "setlistfm-ts";

const client = createSetlistFMClient({
  apiKey: process.env.SETLISTFM_API_KEY!,
  userAgent: "my-app/1.0 (contact@example.com)",
  // Optional: defaults to STANDARD (2 req/sec, 1,440 req/day)
  rateLimit: { profile: RateLimitProfile.STANDARD },
});

// Artists
const artists = await client.searchArtists({ artistName: "Radiohead" });
const artist = await client.getArtist("a74b1b7f-71a5-4011-9441-d0b5e4122711");
const artistSetlists = await client.getArtistSetlists(artist.mbid, 1);

// Setlists
const setlist = await client.getSetlist("63de4613");
const searchResults = await client.searchSetlists({ artistMbid: artist.mbid, year: 2023 });

// Venues, Cities & Countries
const venues = await client.searchVenues({ name: "Madison Square Garden", country: "US" });
const venue = await client.getVenue("6bd6ca6e");
const venueSetlists = await client.getVenueSetlists("6bd6ca6e", 1);
const cities = await client.searchCities({ name: "London", country: "GB" });
const city = await client.getCityByGeoId("2643743");
const countries = await client.searchCountries();

// Users
const attended = await client.getUserAttended("someuser", 1);
const edited = await client.getUserEdited("someuser", 1);

// Pagination helper works directly on any paginated SDK response
const pageInfo = extractPaginationInfo(searchResults);
console.log(`Page ${pageInfo.currentPage}/${pageInfo.totalPages} (${pageInfo.totalItems} total)`);
```

You can also import individual endpoint functions directly (`getArtist`, `searchSetlists`, `getUserAttended`, etc.) alongside `HttpClient` for tree-shakable custom usage.

---

## 🔍 Setlist.fm API v1.0 Coverage

| Resource  | Endpoint                               | Client Method                           | Standalone Export   | Status                                             |
| --------- | -------------------------------------- | --------------------------------------- | ------------------- | -------------------------------------------------- |
| Artists   | `GET /1.0/artist/{mbid}`               | `client.getArtist(mbid)`                | `getArtist`         | ✅ Supported                                       |
| Artists   | `GET /1.0/artist/{mbid}/setlists`      | `client.getArtistSetlists(mbid, page?)` | `getArtistSetlists` | ✅ Supported                                       |
| Artists   | `GET /1.0/search/artists`              | `client.searchArtists(params)`          | `searchArtists`     | ✅ Supported                                       |
| Cities    | `GET /1.0/city/{geoId}`                | `client.getCityByGeoId(geoId)`          | `getCityByGeoId`    | ✅ Supported                                       |
| Cities    | `GET /1.0/search/cities`               | `client.searchCities(params?)`          | `searchCities`      | ✅ Supported                                       |
| Countries | `GET /1.0/search/countries`            | `client.searchCountries()`              | `searchCountries`   | ✅ Supported                                       |
| Setlists  | `GET /1.0/setlist/{setlistId}`         | `client.getSetlist(id)`                 | `getSetlist`        | ✅ Supported                                       |
| Setlists  | `GET /1.0/search/setlists`             | `client.searchSetlists(params)`         | `searchSetlists`    | ✅ Supported                                       |
| Setlists  | `GET /1.0/setlist/version/{versionId}` | —                                       | —                   | ⛔ Permanently returns `404` upstream (deprecated) |
| Venues    | `GET /1.0/venue/{venueId}`             | `client.getVenue(id)`                   | `getVenue`          | ✅ Supported                                       |
| Venues    | `GET /1.0/venue/{venueId}/setlists`    | `client.getVenueSetlists(id, page?)`    | `getVenueSetlists`  | ✅ Supported                                       |
| Venues    | `GET /1.0/search/venues`               | `client.searchVenues(params?)`          | `searchVenues`      | ✅ Supported                                       |
| Users     | `GET /1.0/user/{userId}`               | `client.getUser(userId)`                | `getUser`           | ⚠️ Deprecated upstream (always returns `200`)      |
| Users     | `GET /1.0/user/{userId}/attended`      | `client.getUserAttended(userId, page?)` | `getUserAttended`   | ✅ Supported                                       |
| Users     | `GET /1.0/user/{userId}/edited`        | `client.getUserEdited(userId, page?)`   | `getUserEdited`     | ✅ Supported                                       |

---

## ⚠️ Security & API Key Handling

Never embed Setlist.fm API keys in frontend/browser bundles or client-side storage. Keep `SETLISTFM_API_KEY` on the server (in environment variables or a secret manager) and proxy browser requests through your backend.

- **Cross-origin redirect protection:** `HttpClient` uses `redirect: "manual"` and blocks cross-origin redirects so `x-api-key` is never leaked to third-party origins.
- **Path encoding:** All path parameters (`mbid`, `geoId`, `setlistId`, `venueId`, `userId`) are percent-encoded with `encodeURIComponent`.

---

## ⚡ Rate Limiting & Error Handling

### Rate Limiting

- **`RateLimitProfile.STANDARD`** (default): 2 req/sec, 1,440 req/day
- **`RateLimitProfile.PREMIUM`**: 16 req/sec, 50,000 req/day
- **`RateLimitProfile.DISABLED`**: No client-side throttling

Slots are reserved atomically when requests are acquired so concurrent `Promise.all` calls and queued bursts never exceed configured limits.

### Unified Errors

All API errors extend `SetlistFMAPIError` (which extends `SetlistFMError`):

- `ValidationError` (`400`, or client-side validation failure)
- `AuthenticationError` (`401` / `403`, preserving exact status code)
- `NotFoundError` (`404`)
- `RateLimitError` (`429`, with parsed `retryAfter` in ms when `Retry-After` is present)
- `ServerError` (`5xx`, preserving exact status code)
- `TimeoutError` (request exceeded configured `timeout`)

---

## 🔄 Breaking Changes & Compatibility (Since `0.5.0`)

- **Node.js baseline:** Requires Node.js `>=20.0.0` (native `fetch`, `URL`, `URLSearchParams`, `AbortController`). Development/build tooling requires Node `>=22.18.0`.
- **Zero runtime dependencies:** Replaced `axios` with native `fetch` and `zod` with lightweight native `Schema<T>` validators (`SchemaError` instead of `ZodError`). `validateWithSchema()` remains structurally compatible with external validators.
- **ESM-first dual package:** Added `"type": "module"` with dual `./dist/index.mjs` + `./dist/index.d.mts` (ESM) and `./dist/index.cjs` + `./dist/index.d.cts` (CJS). Removed the unreferenced UMD build.
- **Unified domain types:**
  - `Set.encore` is consistently `number | undefined` across all endpoints (including `getArtistSetlists`).
  - `Venue.city`, `City.state`, and `City.stateCode` are consistently optional.
  - `User` matches official `json_User` (removed non-standard required `username` field).
- **Stricter validation & error semantics:** HTTP failures now throw typed subclasses (`NotFoundError`, `AuthenticationError`, etc.) extending `SetlistFMError`; `page = 0` throws `ValidationError` instead of being dropped; `searchSetlists({ p: 2 })` without a filter throws `ValidationError`; `DateSchema` rejects rolled-over dates like `2023-02-30`; `setLanguage()` validates 2-letter lowercase ISO 639-1 codes.

---

## 🛠️ Development

This project uses the unified **[Vite+](https://viteplus.dev)** toolchain (`vp`) with `pnpm` and `TypeScript`, consolidated in [`vite.config.ts`](./vite.config.ts).

```bash
vp install                # Install pinned dev/test tooling via pnpm
vp check                  # Run Oxfmt, Oxlint (type-aware), and tsrs type checks
vp fmt                    # Format files with Oxfmt
vp lint                   # Lint with Oxlint
vp test                   # Run unit & local HTTP contract tests (Vitest)
vp pack                   # Build minified ESM/CJS bundles + TypeScript declarations
pnpm test:coverage        # Run tests with V8 coverage thresholds
pnpm type-check           # Type-check src, examples, tests, configs with tsc
pnpm type-check:publish   # Strict publish-target type-check (src only)
pnpm build:verify         # Build minified package & run isolated npm pack consumer test
pnpm check                # vp check + tsc type-check + publish type-check
```

### Running Examples (from a cloned repo)

```bash
echo "SETLISTFM_API_KEY=your-api-key-here" > .env
node --env-file=.env examples/artists/basicArtistLookup.ts
# or run all 18 examples:
./examples/run-all-examples.sh
```

---

## 🛡️ License

[MIT](./LICENSE) — Copyright © 2025–2026 Tyler Kozlowski (`@tkozzer`)
