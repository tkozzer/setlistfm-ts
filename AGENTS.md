# AGENTS.md - setlistfm-ts

Canonical agent guidance for **setlistfm-ts** — a zero-dependency TypeScript SDK for the setlist.fm REST API v1.0.

## Scope & Architecture

- **SDK library only (no consumer-facing skill)**: Keep this repository focused on the runtime TypeScript client, tests, examples, and documentation; do not ship consumer-facing AI skills or prompt packs.
- **Zero runtime dependencies**: Use native `fetch`, `URL`, `URLSearchParams`, `AbortController`, and built-in `Schema<T>` validation (`src/shared/validation.ts`).
- **Complete API v1.0 coverage**: All 14 callable endpoints live under `src/endpoints/` (`artists`, `cities`, `countries`, `setlists`, `users`, `venues`); `GET /1.0/setlist/version/{versionId}` is intentionally omitted because upstream returns HTTP 404.
- **Single source of truth**: Canonical types in `src/shared/types.ts`, unified errors in `src/shared/error.ts`, cancellation-aware atomic `RateLimiter` in `src/utils/rateLimiter.ts`, and dual ESM/CJS builds (`dist/index.{mjs,cjs,d.mts,d.cts}`) via `vp pack` in `vite.config.ts`.

## Strict TypeScript, Coding & Documentation Standards

- **No explicit or implicit `any`**: Enforced repository-wide (source, tests, examples, playground) by `"strict": true` (`noImplicitAny`) in `tsconfig*.json` and `"typescript/no-explicit-any": "error"` in `vite.config.ts`. Prefer `unknown`, explicit types, and typed test doubles.
- **Tooling & style**: Import test APIs from `"vite-plus/test"` (never `"vitest"`). Prefer `type` over `interface`, double quotes, 2-space indentation, semicolons, and named exports.
- **JSDoc & comments**: Start TypeScript source files with concise file-header JSDoc (`@file`, `@description`, `@author`, `@module`), document exported APIs/types and thrown SDK error classes, and keep inline comments focused on _why_.
- **HTTP safety**: Percent-encode path parameters with `encodeURIComponent`, serialize query parameters via `URLSearchParams`, block cross-origin redirects, and cancel discarded response bodies.
- **Docs & commits**: Keep one home per fact (`README.md` minimal; authoritative details in `docs/api-reference.md`, `docs/guides.md`, `docs/releasing.md`, `CONTRIBUTING.md`, `examples/README.md`). Use real `"setlistfm-ts"` imports, valid relative links, `oxlint-disable` (never `eslint-disable`), no references to removed legacy tools (`axios`, `zod`, `dotenv`, `tsx`, `rollup`, `eslint`), and Conventional Commits (`<type>(<scope>): <imperative summary>`, max 72 chars).
- **Offline tests only**: Never expose real API keys or make live Setlist.fm calls in tests; `tests/setup/offlineGuard.ts` fails closed on non-loopback `fetch`.

## Branch Lifecycle & Release Gates

- **Strict flow (`dev -> preview -> main`)**:
  - Feature / `dev` changes PR into `preview` (fast offline `Quality & Offline Gate`).
  - Only reviewed, same-repo `preview -> main` PRs may target `main` (5-job CI matrix + audit, plus **both distinct Codex Code Review and Codex Security Review** on the exact candidate SHA, authorized live smoke gate, and maintainer approval).
  - Never push directly to `preview` or `main`, never open `dev -> main` PRs, and never bump versions, merge to `main`, or publish without explicit maintainer approval.
- **Guarded OIDC release & post-publish GitHub Release**: `.github/workflows/release.yml` runs on `main` pushes:
  1. `verify` (read-only) enforces merged `preview -> main` provenance, SemVer/changelog/tag/npm checks (`.github/scripts/releaseGuard.mjs`, `.github/scripts/releaseNotes.mjs`), offline tests, and packs a SHA-256-verified tarball.
  2. `publish` (`environment: npm`, `id-token: write`, zero third-party actions) verifies the tarball digest and publishes via npm Trusted Publishing (OIDC) with Sigstore provenance.
  3. `github-release` (`contents: write` only, zero OIDC/npm access, runs only after `publish` succeeds) idempotently creates the immutable `vX.Y.Z` Git tag and GitHub Release from verified `CHANGELOG.md` notes.

## Deterministic Tooling & Checks

```bash
pnpm check                                       # vp check (Oxfmt + type-aware Oxlint) + tsc + publish tsc
pnpm test                                        # Offline unit, contract & release-policy tests
pnpm test:coverage                               # V8 coverage (thresholds: 95/90/95/95)
pnpm build:verify                                # vp pack + isolated pnpm pack ESM/CJS/strict tsc consumer test
pnpm playground -- --json                        # Offline synthetic playground (human or agent JSON output)
node .github/scripts/releaseNotes.mjs preview    # Preview deterministic GitHub Release notes from CHANGELOG.md
```

## Runtime & Toolchain Baselines

- **Consumer runtime**: Node.js `>=20.0.0` (Node 22 LTS / 24 LTS recommended).
- **Development/build**: Node.js `^22.18.0 || ^24.11.0 || >=26.0.0` (`devEngines.runtime`), Vite+ (`vite-plus@1.12.0`), `pnpm@12.31.0`, `typescript@7.1.2`.
