# Contributing to `setlistfm-ts`

Thanks for contributing to **setlistfm-ts**, a zero-dependency TypeScript client for the [setlist.fm REST API v1.0](https://api.setlist.fm/docs/1.0/index.html).

## Prerequisites

- **Development Node.js:** `^22.18.0 || ^24.11.0 || >=26.0.0` (published library supports Node `>=20.0.0`)
- **[Vite+](https://viteplus.dev) (`vp`)** and **`pnpm@12.31.0`** (`packageManager` in [`package.json`](./package.json))

## Getting Started

```bash
git clone https://github.com/tkozzer/setlistfm-ts.git
cd setlistfm-ts
vp install
vp check
vp test
```

## Commands & Scripts

```bash
vp check                  # Format check (Oxfmt), type-aware lint (Oxlint), and tsrs type check
vp check --fix            # Auto-format and apply safe lint fixes
vp fmt                    # Format codebase with Oxfmt
vp lint                   # Lint codebase with Oxlint
vp test                   # Run unit & local loopback HTTP contract tests
vp test watch             # Watch mode
vp pack                   # Build minified ESM/CJS bundles & TypeScript declarations
pnpm type-check           # Type-check src, examples, tests, configs with tsc
pnpm type-check:publish   # Type-check published src only with tsc
pnpm test:coverage        # Run tests with V8 coverage thresholds (95/90/95/95)
pnpm build:dev            # Development build with sourcemaps
pnpm build:verify         # Production build + isolated package consumer check
pnpm playground           # Offline-first local developer playground (synthetic fixtures)
pnpm check                # Run vp check + type-check + type-check:publish
```

## Standards

- **Zero runtime dependencies:** Use native platform primitives (`fetch`, `URL`, `URLSearchParams`, `AbortController`, ES2022).
- **Type safety:** Keep canonical domain types in [`src/shared/types.ts`](./src/shared/types.ts) and prefer `type` over `interface`.
- **Testing:** Import test APIs from `"vite-plus/test"`, add unit tests alongside source files, and cover HTTP/encoding/error regressions in [`src/__test__/contract.test.ts`](./src/__test__/contract.test.ts) and [`tests/contract/offlineRegression.test.ts`](./tests/contract/offlineRegression.test.ts) using the original synthetic fixtures in [`tests/fixtures/`](./tests/fixtures/syntheticData.ts). All Vitest runs load [`tests/setup/offlineGuard.ts`](./tests/setup/offlineGuard.ts), which fails closed on any non-loopback network call.
- **Documentation:** Keep one authoritative home per fact ([API Reference](./docs/api-reference.md), [Guides](./docs/guides.md), [Examples](./examples/README.md), [Releasing](./docs/releasing.md)).
- **Conventional Commits:** Use `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `build:`, `ci:`, `chore:`, and `feat!:` / `BREAKING CHANGE:` for breaking changes.

## Running Examples Locally

Build the package first so Node resolves `"setlistfm-ts"` via package self-reference:

```bash
vp pack
echo "SETLISTFM_API_KEY=your-api-key-here" > .env
node --env-file=.env examples/artists/basicArtistLookup.ts
```

For release instructions and npm Trusted Publishing, see [`docs/releasing.md`](./docs/releasing.md).
