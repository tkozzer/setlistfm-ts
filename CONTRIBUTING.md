# Contributing to `setlistfm-ts`

Thanks for contributing to **setlistfm-ts**, a zero-dependency TypeScript client for the [setlist.fm REST API v1.0](https://api.setlist.fm/docs/1.0/index.html).

## Prerequisites

- Node.js `^22.18.0 || ^24.11.0 || >=26.0.0` for development (published library supports Node `>=20.0.0`)
- [Vite+](https://viteplus.dev) (`vp`) and `pnpm@12.31.0` (`packageManager` in `package.json`)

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
pnpm test:coverage        # Run tests with V8 coverage thresholds
pnpm build:dev            # Development build with sourcemaps
pnpm build:verify         # Production build + isolated npm pack consumer check
pnpm check                # Run vp check + type-check + type-check:publish
```

## Guidelines

- **Zero runtime dependencies:** Use native platform primitives (`fetch`, `URL`, `URLSearchParams`, `AbortController`, standard ES2022+).
- **Type safety:** Keep all domain types unified in `src/shared/types.ts` and avoid `any` in `src/`.
- **Testing:** Import test helpers from `"vite-plus/test"`, add unit tests alongside source files, and update `src/__test__/contract.test.ts` for HTTP/API changes. Do not use real API keys or make live Setlist.fm API calls in tests.
- **Conventional Commits:** Use `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `ci:`, and `feat!:` / `BREAKING CHANGE:` for breaking changes.

## Running Examples Locally

```bash
echo "SETLISTFM_API_KEY=your-api-key-here" > .env
node --env-file=.env examples/artists/basicArtistLookup.ts
node --env-file=.env examples/setlists/basicSetlistLookup.ts
```
