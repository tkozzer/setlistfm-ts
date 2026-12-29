# Guides & Migration

Operational guides for authentication, rate limiting, pagination, error handling, runtime support, and upgrading from `0.5.0`. For exact signatures and exported symbols, see the [API Reference](./api-reference.md).

---

## Authentication & Security

Every setlist.fm request requires an API key (`x-api-key`) and a descriptive `User-Agent` header.

```ts
import { createSetlistFMClient } from "setlistfm-ts";

const client = createSetlistFMClient({
  apiKey: process.env.SETLISTFM_API_KEY!,
  userAgent: "my-music-app/1.0 (https://example.com; contact@example.com)",
  language: "en", // optional ISO 639-1 2-letter lowercase code
});
```

- **Server-side only:** Keep `SETLISTFM_API_KEY` in server environment variables or a secret manager. Never expose it in frontend bundles, mobile apps, or public repositories.
- **Cross-origin redirect protection:** `HttpClient` uses `redirect: "manual"`, follows up to 3 same-origin redirects, and rejects cross-origin redirects with `SetlistFMAPIError` so `x-api-key` is never leaked to third-party origins.
- **Path encoding:** All path parameters (`mbid`, `geoId`, `setlistId`, `venueId`, `userId`) are percent-encoded with `encodeURIComponent`.
- **Dynamic language switching:** Call `client.setLanguage("de")` to update `Accept-Language` at runtime; invalid codes throw `ValidationError`.

---

## Rate Limiting

The client enforces setlist.fm rate limits automatically via an atomic `RateLimiter`.

| Profile | Requests / Second | Requests / Day | Default |
| --- | ---: | ---: | --- |
| `RateLimitProfile.STANDARD` | 2 | 1,440 | Yes |
| `RateLimitProfile.PREMIUM` | 16 | 50,000 | No |
| `RateLimitProfile.DISABLED` | Unlimited | Unlimited | No |

```ts
import { createSetlistFMClient, RateLimitProfile } from "setlistfm-ts";

const client = createSetlistFMClient({
  apiKey: process.env.SETLISTFM_API_KEY!,
  userAgent: "my-app/1.0",
  rateLimit: {
    profile: RateLimitProfile.PREMIUM,
    maxQueueSize: 100,
    onRateLimitApproached: (remaining, resetTime) => {
      console.warn(`Rate limit low: ${remaining} remaining until ${new Date(resetTime).toISOString()}`);
    },
  },
});

const status = client.getRateLimitStatus();
console.log(status.requestsThisSecond, status.requestsThisDay, status.profile);
```

- **Atomic slot reservation:** `RateLimiter.waitForNextSlot()` reserves slots synchronously on dispatch and FIFO dequeue, so concurrent `Promise.all` bursts never exceed configured limits.
- **Custom limits:** Override `requestsPerSecond`, `requestsPerDay`, `maxQueueSize`, or `enableQueueing` inside `rateLimit` when needed.

---

## Pagination

Paginated endpoints return `itemsPerPage`, `page`, and `total`. Use the exported pagination helpers to iterate cleanly without manual math:

```ts
import {
  createSetlistFMClient,
  delay,
  extractPaginationInfo,
  getNextPageParams,
} from "setlistfm-ts";

const client = createSetlistFMClient({
  apiKey: process.env.SETLISTFM_API_KEY!,
  userAgent: "my-app/1.0",
});

let page = 1;
const maxPages = 3;

while (page <= maxPages) {
  const response = await client.searchSetlists({ artistName: "Phish", year: 2024, p: page });
  const info = extractPaginationInfo(response);

  console.log(`Page ${info.currentPage}/${info.totalPages} (${response.setlist.length} items)`);

  const next = getNextPageParams(info);
  if (!next?.p) break;
  page = next.p;
  await delay(500);
}
```

Use `getPrevPageParams(info)` to step backward and `validatePaginationParams({ p })` to validate user-supplied page numbers.

---

## Error Handling

All runtime errors extend `SetlistFMError` (`src/shared/error.ts`). HTTP responses are mapped via `createErrorFromResponse`:

- **`ValidationError` (`400`)** — Client-side input validation failure (e.g., invalid MBID, `page = 0`, missing search filter, rolled-over date) or upstream `400`.
- **`AuthenticationError` (`401` / `403`)** — Missing, invalid, or forbidden API key (preserves exact `statusCode`).
- **`NotFoundError` (`404`)** — Resource not found, or search query returned zero matches (setlist.fm returns HTTP `404` for empty search results).
- **`RateLimitError` (`429`)** — Upstream rate limit exceeded; includes parsed `retryAfter` (in milliseconds) when `Retry-After` is returned.
- **`ServerError` (`5xx`)** — Upstream setlist.fm server error (preserves exact `statusCode`).
- **`TimeoutError` (`statusCode: undefined`)** — Request exceeded configured `timeout`. (Aborts from a caller-provided `AbortSignal` throw `SetlistFMAPIError`.)

```ts
import {
  AuthenticationError,
  NotFoundError,
  RateLimitError,
  ServerError,
  SetlistFMAPIError,
  TimeoutError,
  ValidationError,
} from "setlistfm-ts";

try {
  const artist = await client.getArtist("a74b1b7f-71a5-4011-9441-d0b5e4122711");
  console.log(artist.name);
} catch (error: unknown) {
  if (error instanceof ValidationError) {
    console.error("Invalid input:", error.message, error.field);
  } else if (error instanceof NotFoundError) {
    console.error("Not found:", error.message);
  } else if (error instanceof AuthenticationError) {
    console.error(`Auth failed (${error.statusCode}):`, error.message);
  } else if (error instanceof RateLimitError) {
    console.error("Rate limited; retry after (ms):", error.retryAfter);
  } else if (error instanceof TimeoutError) {
    console.error("Request timed out:", error.message);
  } else if (error instanceof ServerError) {
    console.error(`Upstream error (${error.statusCode}):`, error.message);
  } else if (error instanceof SetlistFMAPIError) {
    console.error("API error:", error.statusCode, error.message);
  } else {
    throw error;
  }
}
```

---

## Runtime Support & Advanced Usage

- **Supported runtimes:** Node.js `>=20.0.0` (Node 22 LTS / 24 LTS recommended), plus modern Deno, Bun, and Workers runtimes providing ES2022 + standard Web Fetch (`fetch`, `URL`, `URL.canParse`, `URLSearchParams`, `AbortController`).
- **Dual ESM & CommonJS:** Ships `"type": "module"` with conditional exports for ESM (`dist/index.mjs` + `dist/index.d.mts`) and CommonJS (`dist/index.cjs` + `dist/index.d.cts`).
- **Tree-shakable standalone endpoints & custom `fetch` / `baseUrl`:**

```ts
import { getArtist, HttpClient, RateLimitProfile } from "setlistfm-ts";

const http = new HttpClient({
  apiKey: "dummy-test-key",
  userAgent: "test-suite/1.0",
  baseUrl: "http://127.0.0.1:4010/rest/1.0",
  rateLimit: { profile: RateLimitProfile.DISABLED },
});

const artist = await getArtist(http, "a74b1b7f-71a5-4011-9441-d0b5e4122711");
```

- **Per-request `AbortSignal` / `timeout`:** Pass `{ signal, timeout }` as the third argument to `http.get(endpoint, params, options)`.

---

## Breaking Changes & Migration (Since `0.5.0`)

1. **Node.js baseline raised to `>=20.0.0`** (relies on native `fetch`, `URL`, `URLSearchParams`, `AbortController`). Development and build tooling requires Node `^22.18.0 || ^24.11.0 || >=26.0.0`.
2. **Zero runtime dependencies (`axios` and `zod` removed):**
   - `HttpClient` uses native `fetch` instead of Axios; callers inspecting `client.getHttpClient()` receive the native `HttpClient` rather than an Axios wrapper.
   - Exported schemas are lightweight native `Schema<T>` objects throwing `SchemaError` instead of `ZodError`. `validateWithSchema()` remains structurally compatible with external validators exposing `.issues` or `.errors` and still throws `ValidationError`.
3. **ESM-first dual package & UMD removal:** Added `"type": "module"` with dual `.mjs`/`.d.mts` and `.cjs`/`.d.cts` outputs; removed the unreferenced browser UMD bundle.
4. **Unified domain types:**
   - `Set.encore` is consistently `number | undefined` across all endpoints (previously `boolean | undefined` in shared types and `getArtistSetlists`).
   - `Venue.city`, `City.state`, and `City.stateCode` are consistently optional.
   - `User` matches official `json_User` (`userId` required; removed non-standard required `username` field).
5. **Unified errors & stricter input validation:**
   - All HTTP errors throw typed subclasses extending `SetlistFMAPIError` -> `SetlistFMError`, preserving exact `403` and `5xx` status codes.
   - `client.getArtistSetlists(mbid, 0)` throws `ValidationError` instead of silently dropping `0`; `client.getVenueSetlists(id, page?)` now accepts `page?`; `searchSetlists({ p: 2 })` without a filter throws `ValidationError`; `DateSchema` rejects rolled-over dates (e.g., `2023-02-30`); `setLanguage()` validates ISO 639-1 2-letter lowercase codes; `SetlistFMClient` rejects blank `apiKey`/`userAgent`.
