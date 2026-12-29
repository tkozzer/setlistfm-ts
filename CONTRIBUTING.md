# Contributing to `setlistfm-ts`

Thanks for contributing to **setlistfm-ts**, a zero-dependency TypeScript client for the [setlist.fm REST API v1.0](https://api.setlist.fm/docs/1.0/index.html).

## Prerequisites

- **Development Node.js:** `^22.18.0 || ^24.11.0 || >=26.0.0` (published library supports Node `>=20.0.0`)
- **[Vite+](https://viteplus.dev) (`vp`)** and **`pnpm@12.31.0`** (`packageManager` in [`package.json`](./package.json))

## Branch Lifecycle (`dev -> preview -> main`)

1. **Feature / `dev` work -> PR to `preview`:** Develop on `dev` or short-lived feature branches and open a PR into `preview`. CI runs the single fast offline gate (`Quality & Offline Gate`) using synthetic fixtures with zero external network calls.
2. **Release candidate -> PR from `preview` to `main`:** Only reviewed, same-repo `preview -> main` PRs with an explicit version bump may target `main`. Release PRs must pass CI (`Release Branch & Version Guard`, `Quality & Offline Gate` with dependency audit, and the cross-OS compatibility matrix), **both distinct Codex Code Review (`@codex review`) and Codex Security Review (`@codex security review`) on the exact candidate SHA**, the authorized live smoke gate, and maintainer approval.
3. **No direct pushes or shortcuts:** Direct pushes to `preview` or `main` and direct `dev -> main` PRs are blocked by branch rulesets and workflow guards. Merging an approved `preview -> main` PR triggers the gated OIDC release workflow ([`docs/releasing.md`](./docs/releasing.md)).

## Getting Started

```bash
git clone https://github.com/tkozzer/setlistfm-ts.git
cd setlistfm-ts
vp install
vp check
pnpm test
```

## Quick Local & Pre-Commit Checks

Before opening a PR, run the fast local offline checks:

```bash
vp check                  # Format (Oxfmt), type-aware lint (Oxlint), and tsrs type check (<2s)
pnpm test                 # Offline unit, synthetic contract & regression tests
```

Optional local staged-file hook (configured via `staged` in [`vite.config.ts`](./vite.config.ts)):

```bash
vp staged                 # Run vp check --fix on staged files
# Optional: vp hooks enable  (opt in to local pre-commit hooks)
```

## All Commands & Scripts

```bash
vp check                  # Format check (Oxfmt), type-aware lint (Oxlint), and tsrs type check
vp check --fix            # Auto-format and apply safe lint fixes
vp fmt                    # Format codebase with Oxfmt
vp lint                   # Lint codebase with Oxlint
vp test                   # Run all discovered Vitest suites
vp pack                   # Build minified ESM/CJS bundles & TypeScript declarations
pnpm test                 # Offline unit, contract & regression tests (src/ + tests/contract/)
pnpm test:coverage        # Offline tests with V8 coverage thresholds (95/90/95/95)
pnpm type-check           # Type-check src, examples, tests, playground, configs with tsc
pnpm type-check:publish   # Type-check published src only with tsc
pnpm build:dev            # Development build with sourcemaps
pnpm build:verify         # Production build + isolated pnpm pack consumer check
pnpm playground           # Offline-first local developer playground (synthetic fixtures)
pnpm check                # Run vp check + type-check + type-check:publish
```

## Standards

- **Zero runtime dependencies:** Use native platform primitives (`fetch`, `URL`, `URLSearchParams`, `AbortController`, ES2022).
- **Type safety:** Keep canonical domain types in [`src/shared/types.ts`](./src/shared/types.ts) and prefer `type` over `interface`.
- **Testing:** Import test APIs from `"vite-plus/test"`, add unit tests alongside source files, and cover HTTP/encoding/error regressions in [`src/__test__/contract.test.ts`](./src/__test__/contract.test.ts) and [`tests/contract/offlineRegression.test.ts`](./tests/contract/offlineRegression.test.ts) using the original synthetic fixtures in [`tests/fixtures/`](./tests/fixtures/syntheticData.ts). All Vitest runs load [`tests/setup/offlineGuard.ts`](./tests/setup/offlineGuard.ts), which fails closed on any non-loopback network call.
- **Documentation:** Keep one authoritative home per fact ([API Reference](./docs/api-reference.md), [Guides](./docs/guides.md), [Examples & Playground](./examples/README.md), [Releasing](./docs/releasing.md)).
- **Conventional Commits:** Use `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `build:`, `ci:`, `chore:`, and `feat!:` / `BREAKING CHANGE:` for breaking changes.

## Running Examples Locally

Use `pnpm playground` for offline exploration (no API key needed). To run standalone live examples with your own key, build first so Node resolves `"setlistfm-ts"`:

```bash
vp pack
echo "SETLISTFM_API_KEY=your-api-key-here" > .env
node --env-file=.env examples/artists/basicArtistLookup.ts
```

For branch rulesets, release gates, and npm Trusted Publishing, see [`docs/releasing.md`](./docs/releasing.md).
