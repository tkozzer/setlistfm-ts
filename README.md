# setlistfm-ts

[![npm](https://img.shields.io/npm/v/setlistfm-ts?color=%2300B2FF&label=npm)](https://www.npmjs.com/package/setlistfm-ts)
[![CI](https://github.com/tkozzer/setlistfm-ts/actions/workflows/ci.yml/badge.svg)](https://github.com/tkozzer/setlistfm-ts/actions/workflows/ci.yml)
[![license](https://img.shields.io/github/license/tkozzer/setlistfm-ts)](./LICENSE)

A small, **zero-dependency**, type-safe TypeScript client for the [setlist.fm REST API v1.0](https://api.setlist.fm/docs/1.0/index.html). Built on native `fetch`, `URL`, `URLSearchParams`, and `AbortController` with full coverage of all 14 callable endpoints, atomic rate limiting, and dual ESM + CommonJS exports.

## Installation

Requires **Node.js `>=20.0.0`** (Node 22 LTS or 24 LTS recommended) or any modern runtime with standard `fetch`.

```bash
pnpm add setlistfm-ts
# or
npm install setlistfm-ts
```

## Quick Start

```ts
import { createSetlistFMClient, extractPaginationInfo, RateLimitProfile } from "setlistfm-ts";

const client = createSetlistFMClient({
  apiKey: process.env.SETLISTFM_API_KEY!,
  userAgent: "my-app/1.0 (contact@example.com)",
  rateLimit: { profile: RateLimitProfile.STANDARD },
});

const artist = await client.getArtist("a74b1b7f-71a5-4011-9441-d0b5e4122711");
const results = await client.searchSetlists({ artistMbid: artist.mbid, year: 2023 });
const page = extractPaginationInfo(results);

console.log(
  `${artist.name}: ${page.totalItems} setlists (page ${page.currentPage}/${page.totalPages})`,
);
```

## Important Caveats

- **Keep API keys server-side:** Never bundle `SETLISTFM_API_KEY` into browser or client-side code; proxy frontend requests through your backend. `HttpClient` blocks cross-origin redirects so `x-api-key` is never forwarded to third-party origins.
- **Rate limits are enforced by default:** `RateLimitProfile.STANDARD` (2 req/sec, 1,440 req/day) is enabled automatically with atomic slot reservation so concurrent calls stay within setlist.fm limits. Switch to `RateLimitProfile.PREMIUM` (16 req/sec, 50,000 req/day) or `RateLimitProfile.DISABLED` as needed.

## Documentation

- **[API Reference](./docs/api-reference.md)** — Full endpoint coverage matrix, client methods, all 14 standalone endpoint functions, types, errors, validation schemas, and utilities
- **[Guides & Migration](./docs/guides.md)** — Authentication, rate limiting, pagination, error handling, runtime support, and breaking changes since `0.5.0`
- **[Examples & Local Playground](./examples/README.md)** — Offline synthetic playground (`pnpm playground`) and 19 verified TypeScript examples across all 6 API resource groups
- **[Contributing](./CONTRIBUTING.md)** — Local Vite+ (`vp`), `pnpm`, and TypeScript development workflow
- **[Releasing](./docs/releasing.md)** — Version reconciliation, npm Trusted Publishing (OIDC), and release checklist
- **[Security](./SECURITY.md)** — Vulnerability reporting and API-key handling policy
- **[Changelog](./CHANGELOG.md)** — Release history

## License

[MIT](./LICENSE) — Copyright © 2025–2026 Tyler Kozlowski (`@tkozzer`)
