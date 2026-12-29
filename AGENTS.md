# AGENTS.md - setlistfm-ts

Guidance for AI agents working with **setlistfm-ts** — a zero-dependency, type-safe TypeScript client for the setlist.fm REST API v1.0.

## Architecture & Core Principles

- **Zero runtime dependencies**: Uses native platform `fetch`, `URL`, `URLSearchParams`, `AbortController`, and lightweight built-in `Schema<T>` validation (`src/shared/validation.ts`). Do not add runtime dependencies without strong justification.
- **Complete API v1.0 coverage**: All 14 callable Setlist.fm endpoints are implemented across `artists`, `cities`, `countries`, `setlists`, `users`, and `venues` (`GET /1.0/setlist/version/{versionId}` is deprecated upstream and always returns 404).
- **Single type & error source of truth**:
  - Canonical domain types live in `src/shared/types.ts` and are re-exported by endpoint modules and `src/index.ts`.
  - Unified error hierarchy lives in `src/shared/error.ts` (`SetlistFMError` -> `SetlistFMAPIError` -> `AuthenticationError`, `NotFoundError`, `RateLimitError`, `ValidationError`, `ServerError`, `TimeoutError`).
- **Atomic rate limiting**: `RateLimiter.waitForNextSlot()` reserves slots synchronously on dispatch and FIFO dequeue so concurrent requests never burst past configured limits.
- **Dual ESM/CJS package**: `package.json` uses `"type": "module"` and builds `dist/index.{mjs,cjs,d.mts,d.cts}` via `vp pack` (`pack` block in `vite.config.ts`).

## Branch Lifecycle & Release Rules

- **Strict flow (`dev -> preview -> main`)**:
  - Feature / `dev` changes PR into `preview` (fast single-runner offline CI gate).
  - Only reviewed, same-repo `preview -> main` PRs may target `main` (full release PR guard, audit, cross-OS matrix, plus **both distinct Codex Code Review and Codex Security Review** on the exact candidate SHA).
  - Never push directly to `preview` or `main`, never open `dev -> main` PRs, never merge `preview -> main` before CI + both Codex reviews + live smoke + human approval pass, and never bump release versions or trigger npm publishing unless explicitly approved by the maintainer.
- **Merged-PR OIDC release**: `.github/workflows/release.yml` runs on `main` pushes, fails closed via `.github/scripts/releaseGuard.mjs` unless the exact commit SHA is the merge commit of a merged same-repo `preview -> main` PR with an unpublished bumped SemVer, and publishes via npm Trusted Publishing (OIDC) behind the protected `npm` GitHub Environment.

## Project Structure

```
setlistfm-ts/
├── src/
│   ├── client.ts                  # Main SetlistFMClient & createSetlistFMClient
│   ├── client.types.ts            # Public client interface (SetlistFMClientPublic)
│   ├── index.ts                   # Public exports (client, 14 endpoints, types, errors, utils)
│   ├── __test__/                  # Client, export, and local HTTP contract tests
│   ├── endpoints/                 # artists, cities, countries, setlists, users, venues
│   ├── shared/                    # error.ts, metadata.ts, pagination.ts, types.ts, validation.ts
│   └── utils/                     # http.ts (native fetch), rateLimiter.ts, logger.ts
├── tests/
│   ├── setup/offlineGuard.ts      # Fail-closed test guard blocking non-loopback outbound fetch
│   ├── fixtures/                  # Original synthetic API v1.0 dataset + mock fetch & loopback HTTP server
│   ├── contract/                  # Deterministic offline API & CI/release policy regression suites
│   └── buildVerification.test.ts  # dist + isolated pnpm pack ESM/CJS/strict tsc consumer test
├── playground/
│   └── cli.ts                     # Offline-first local developer & agent playground (opt-in bounded live mode)
├── docs/
│   ├── api-reference.md           # Authoritative reference for all public exports & endpoints
│   ├── guides.md                  # Auth, rate limiting, pagination, errors, runtime & migration
│   ├── releasing.md               # dev->preview->main lifecycle, rulesets & npm Trusted Publishing (OIDC)
│   └── setlist-fm-docs/           # Preserved upstream API v1.0 spec mirror & reference fixture
├── examples/                      # 19 typed examples across all 6 resources + run-all-examples.sh
├── .github/
│   ├── scripts/releaseGuard.mjs   # Zero-dep branch, merged-PR provenance & SemVer policy verifier
│   ├── workflows/ci.yml           # Tiered Vite+ CI (fast preview PR gate; full matrix on preview->main PR)
│   ├── workflows/release.yml      # Merged-PR provenance-verified OIDC release (safe dry_run default)
│   ├── release.yml                # Native GitHub release notes categories
│   └── dependabot.yml             # Weekly dev-dep & Actions updates targeting preview
├── vite.config.ts                 # Unified Vite+ config (pack, test, resolve, fmt, staged, lint)
├── pnpm-workspace.yaml            # Pinned toolchain catalog (vite-plus, typescript, coverage)
├── tsconfig.json                  # Development TypeScript configuration
├── tsconfig.build.json            # Declaration build configuration for vp pack
└── tsconfig.publish.json          # Strict publish-target type-check configuration
```

## Coding & Documentation Standards

- Strict TypeScript (`vp check`, `pnpm type-check`, and `pnpm type-check:publish`), avoid `any` in production code.
- Import test APIs from `"vite-plus/test"` (never `"vitest"` directly).
- Prefer `type` over `interface`, double quotes, 2-space indentation, semicolons, and named exports.
- Start TypeScript source files with concise file-header JSDoc (`@file`, `@description`, `@author`, `@module`), add JSDoc on exported APIs/types (documenting actual thrown SDK error classes), and keep inline comments focused on _why_ rather than _what_.
- Maintain one home per fact in documentation (`README.md` minimal; details in `docs/api-reference.md`, `docs/guides.md`, `docs/releasing.md`, `CONTRIBUTING.md`, `examples/README.md`). Use real `"setlistfm-ts"` imports, valid relative links, `oxlint-disable` (never `eslint-disable`), and avoid referencing removed tools (`axios`, `zod`, `dotenv`, `tsx`, `rollup`, `eslint`).
- Use Conventional Commits (`<type>(<scope>): <imperative summary>`, max 72 chars; plain Markdown, `BREAKING CHANGE:` when applicable).
- Percent-encode all path parameters with `encodeURIComponent` and serialize query parameters via `URLSearchParams`.
- Never expose real API keys or run live Setlist.fm API calls in automated tests; all test runs enforce `tests/setup/offlineGuard.ts`.

## Required Programmatic Checks

```bash
vp check                  # Oxfmt + type-aware Oxlint + tsrs type checks
pnpm test                 # Offline unit, contract & policy regression tests
pnpm test:coverage        # V8 coverage with enforced thresholds (95/90/95/95)
vp pack                   # Minified ESM/CJS/d.ts production bundle (tsdown via Vite+)
pnpm type-check           # TypeScript checks across src, examples, tests, playground, configs
pnpm type-check:publish   # Strict publish-target type-check (src only)
pnpm build:verify         # Production vp pack + isolated pnpm pack ESM/CJS/tsc consumer test
pnpm playground -- --json # Offline synthetic playground (human or agent JSON output)
pnpm check                # vp check + type-check + type-check:publish
```

## Runtime & Tooling Baselines

- **Consumer runtime**: Node.js `>=20.0.0` (Node 22 LTS / 24 LTS recommended).
- **Development/build**: Node.js `^22.18.0 || ^24.11.0 || >=26.0.0` (`devEngines.runtime`) with Vite+ (`vite-plus@1.12.0`), `pnpm@12.31.0`, and `typescript@7.1.2`.
