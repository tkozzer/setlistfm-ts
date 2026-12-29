# Contributing to `setlistfm-ts`

Thanks for contributing to **setlistfm-ts**, a zero-dependency TypeScript client for the [setlist.fm REST API v1.0](https://api.setlist.fm/docs/1.0/index.html).

## Prerequisites

- Node.js `>=22.18.0` (Node 24 LTS recommended for development; published library supports Node `>=20.0.0`)
- `pnpm` (`packageManager` in `package.json`)

## Getting Started

```bash
git clone https://github.com/tkozzer/setlistfm-ts.git
cd setlistfm-ts
pnpm install
pnpm check
```

## Scripts

```bash
pnpm type-check           # Type-check src, examples, tests, configs
pnpm type-check:publish   # Type-check published src only
pnpm lint                 # Run ESLint (@antfu/eslint-config)
pnpm lint:fix             # Auto-fix ESLint and stylistic issues
pnpm test                 # Run unit & local loopback HTTP contract tests
pnpm test:watch           # Vitest watch mode
pnpm test:coverage        # Run tests with V8 coverage thresholds
pnpm build                # Development build with sourcemaps
pnpm build:verify         # Production build + isolated npm pack consumer check
pnpm check                # Run type-check + lint + test
```

## Guidelines

- **Zero runtime dependencies:** Use native platform primitives (`fetch`, `URL`, `URLSearchParams`, `AbortController`, standard ES2022+).
- **Type safety:** Keep all domain types unified in `src/shared/types.ts` and avoid `any` in `src/`.
- **Testing:** Add unit tests alongside source files and update `src/__test__/contract.test.ts` for HTTP/API changes. Do not use real API keys or make live Setlist.fm API calls in tests.
- **Conventional Commits:** Use `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `ci:`, and `feat!:` / `BREAKING CHANGE:` for breaking changes.

## Running Examples Locally

```bash
echo "SETLISTFM_API_KEY=your-api-key-here" > .env
node --env-file=.env examples/artists/basicArtistLookup.ts
node --env-file=.env examples/setlists/basicSetlistLookup.ts
```
