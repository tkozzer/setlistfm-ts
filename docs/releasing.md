# Releasing `setlistfm-ts`

This guide covers version reconciliation, npm Trusted Publishing (OIDC) with provenance, and the manual/gated release workflow. No automated workflow publishes to npm without an explicit version tag or manual dispatch plus GitHub Environment approval.

---

## 1. Current Release Baseline & Version Reconciliation

Before cutting the next release, reconcile the existing 3-way version drift:

| Source | Current Version |
| --- | --- |
| Published on npm (`npm view setlistfm-ts version`) | `0.5.0` |
| Latest Git tag on `origin` | `v0.7.1` (`v0.7.2`–`v0.7.6` untagged) |
| `package.json` & `FALLBACK_VERSION` | `0.7.6` |

Because the revived SDK introduces breaking changes since `0.5.0` (zero runtime dependencies, `"type": "module"`, Node `>=20.0.0`, unified `Set.encore`/`City`/`Venue`/`User` types), choose either:

- **`0.8.0`** — pre-1.0 minor breaking release, or
- **`1.0.0`** — first stable release reflecting complete Setlist.fm API v1.0 coverage.

When bumping the version, update all four version references together:

1. [`package.json`](../package.json) (`"version"`)
2. [`src/shared/metadata.ts`](../src/shared/metadata.ts) (`FALLBACK_VERSION`)
3. [`src/shared/__test__/metadata.test.ts`](../src/shared/__test__/metadata.test.ts) & [`tests/buildVerification.test.ts`](../tests/buildVerification.test.ts) (expected version assertions)
4. [`CHANGELOG.md`](../CHANGELOG.md) (promote `[Unreleased]` to `[X.Y.Z] - YYYY-MM-DD`)

---

## 2. One-Time GitHub & npm Trusted Publishing (OIDC) Setup

`setlistfm-ts` uses **npm Trusted Publishing (OIDC)** with automatic Sigstore provenance via [`.github/workflows/release.yml`](../.github/workflows/release.yml) — no long-lived `NPM_TOKEN` or `NODE_AUTH_TOKEN` secrets are required.

1. **Create the GitHub Environment (`npm`):**
   - In GitHub repository **Settings -> Environments**, create an environment named `npm`.
   - Enable **Required reviewers** (add `@tkozzer`) and restrict deployment branches/tags to `main` and `v*.*.*` tags so no release can publish without manual approval.
2. **Register the Trusted Publisher on npmjs.com:**
   - Open `https://www.npmjs.com/package/setlistfm-ts/access` -> **Trusted Publishers** -> **GitHub Actions**.
   - Enter exact case-sensitive values matching `package.json`'s `repository.url` (`git+https://github.com/tkozzer/setlistfm-ts.git`):
     - **Organization / user:** `tkozzer`
     - **Repository:** `setlistfm-ts`
     - **Workflow filename:** `release.yml`
     - **Environment name:** `npm`
3. **Remove legacy secrets (recommended):**
   - Delete any unused `OPENAI_API_KEY`, `PAT_TOKEN`, or legacy granular `NPM_TOKEN` secrets from repository settings once OIDC Trusted Publishing is confirmed.

> [!IMPORTANT]
> **Always publish with `pnpm publish` (never raw `npm publish`).**
> `package.json` uses pnpm's `"catalog:"` protocol in `devDependencies`. `pnpm publish` automatically rewrites `"catalog:"` entries to concrete versions in the published tarball, whereas raw `npm publish` packs literal `"catalog:"` strings.

---

## 3. Local Pre-Release Verification & Packaging Dry Run

Run the full verification gate locally before tagging:

```bash
vp check
pnpm type-check
pnpm type-check:publish
pnpm test:coverage
pnpm build:verify
pnpm audit --audit-level=high
pnpm pack --dry-run
```

Confirm:

- Packed tarball contains only `LICENSE`, `README.md`, `package.json`, and `dist/index.{mjs,cjs,d.mts,d.cts}` (7 files, zero `.map` files).
- `package.json` inside the tarball has zero `dependencies` and resolved `devDependencies` (no literal `"catalog:"` strings).
- Optional manual live smoke test against setlist.fm using your own `.env` (never commit `.env`):

```bash
vp pack
node --env-file=.env examples/artists/basicArtistLookup.ts
node --env-file=.env examples/users/userActivity.ts
```

---

## 4. Cutting a Release

1. Ensure the PR from the release branch into `main` is merged and [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) is green on `main`.
2. Verify the bumped version on `main` (e.g., `0.8.0` or `1.0.0`), then test the release workflow in dry-run mode first:
   - Run **Actions -> Release -> Run workflow** with `dry_run: true` (builds, tests, packs, and validates without publishing).
3. Create and push the annotated version tag matching `package.json`:

```bash
git checkout main
git pull --ff-only
git tag -a v0.8.0 -m "Release v0.8.0"
git push origin v0.8.0
```

4. Approve the pending deployment in the `npm` GitHub Environment.
   - `release.yml` verifies `vX.Y.Z` matches `package.json`, runs `vp check`, `tsc`, `test:coverage`, and `build:verify`, and publishes with `pnpm publish --access public --provenance --no-git-checks` on Node 24 (`voidzero-dev/setup-vp@v1.23.3`).
5. Create the GitHub Release for `v0.8.0` using GitHub's native **Generate release notes** (configured by [`.github/release.yml`](../.github/release.yml)).
6. Verify the live package in a clean temp directory:

```bash
npm view setlistfm-ts version dist-tags
```
