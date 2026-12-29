# Releasing `setlistfm-ts`

This project uses the simple **`dev -> preview -> main`** branch lifecycle and **npm Trusted Publishing (OIDC)** with Sigstore provenance. All CI runs use offline synthetic fixtures with zero live Setlist.fm API keys, and releases fail closed until merged `preview -> main` provenance, SemVer bump, npm Trusted Publisher config, and maintainer approval in the `npm` GitHub Environment all pass.

---

## 1. Branch Lifecycle & Workflow Matrix

| Event / Action | `.github/workflows/ci.yml` | `.github/workflows/release.yml` | Notes |
| --- | --- | --- | --- |
| PR `dev` or `feat/*` -> `preview` | **1 job:** `Quality & Offline Gate` (Ubuntu Node 24) | Does not run | Fast feedback (`vp check`, `tsc`, offline coverage, `build:verify`); no macOS/Windows matrix |
| PR `dev` / `feat/*` / fork -> `main` | **`Release Branch & Version Guard` FAILS CLOSED** | Does not run | Immediately blocks illegal PRs without wasting matrix runner minutes |
| PR `preview` -> `main` (same repo) | **5 jobs:** Guard -> Quality (+ `pnpm audit`) -> 3-leg OS/Node matrix (Ubuntu 22, macOS 24, Windows 24) | Does not run | Full release verification before merge |
| Closed / unmerged PR to `main` | Does not run | Does not run | Unmerged closures never trigger release |
| Direct push to `preview` or `main` | Blocked by branch ruleset | **FAILS CLOSED** (`releaseGuard.mjs` finds no merged `preview -> main` PR for `github.sha`) | Even a ruleset bypass cannot publish |
| Successful merged `preview -> main` PR on `main` | Does not re-run (avoids duplicate matrix) | **`verify` -> protected `npm` approval -> `publish` (OIDC)** | Verifies exact `merge_commit_sha`, bumped unpublished SemVer, offline gate, then publishes via OIDC |
| Manual `workflow_dispatch` on `release.yml` | — | **`dry_run: true` (safe default):** verify + `pnpm pack --dry-run`; skips `publish` / OIDC | Setting `dry_run: false` still requires `refs/heads/main`, merged `preview -> main` provenance, and `npm` environment approval |

---

## 2. Deterministic SemVer Decision Rules & `0.8.0` Baseline

`package.json` `"version"` is the **single authoritative version source** (`vp pack` injects it at build time as `__SETLISTFM_TS_VERSION__`).

### SemVer Decision Matrix

| Series | Bump | When to Use |
| --- | --- | --- |
| **Pre-1.0 (`0.y.z`, current)** | **Patch (`0.y.(z+1)`)** | Backwards-compatible bug fixes, type/doc fixes, internal refactors, or security/tooling updates with no breaking API or runtime changes. |
| **Pre-1.0 (`0.y.z`, current)** | **Minor (`0.(y+1).0`)** | **Breaking changes** (`feat!:`, `fix!:`, `BREAKING CHANGE:`, runtime baseline raises, public export/type changes) or notable new features/endpoints. |
| **Stable (`1.0.0+`)** | **Major (`(x+1).0.0`)** | Breaking API, behavior, or runtime baseline changes (including initial `1.0.0` graduation after live smoke verification and maintainer approval). |
| **Stable (`1.0.0+`)** | **Minor (`x.(y+1).0`)** | Backwards-compatible new features or endpoints. |
| **Stable (`1.0.0+`)** | **Patch (`x.y.(z+1)`)** | Backwards-compatible bug fixes and security patches. |
| **Prerelease** | **`X.Y.Z-(alpha\|beta\|rc).N`** | Explicit opt-in validation builds only; published under a matching npm dist-tag (`--tag next` / `rc`) and blocked by `releaseGuard.mjs` from publishing to `latest` via `main`. |

### Automated Consistency Checks (Fail-Closed in `releaseGuard.mjs`)

Every `preview -> main` PR and `main` release checks all six invariants automatically:

1. **Strict SemVer format:** `package.json` `"version"` matches `X.Y.Z` (no leading `v`, no leading zeros, no accidental prerelease on `latest`).
2. **Strictly monotonic bump:** `package.json` `"version"` is strictly greater than `main`'s current version (rejects equal or downgraded versions).
3. **Runtime fallback parity:** `FALLBACK_VERSION` in [`src/shared/metadata.ts`](../src/shared/metadata.ts) equals `package.json` `"version"`.
4. **Dated changelog entry:** [`CHANGELOG.md`](../CHANGELOG.md) contains `## [<version>] - YYYY-MM-DD` with at least one release note bullet.
5. **No Git tag collision:** `v<version>` does not already exist as a Git tag.
6. **No duplicate npm publish:** `GET https://registry.npmjs.org/setlistfm-ts/<version>` returns HTTP `404`.

### Current `0.8.0` Release Candidate Baseline

| Source | Version |
| --- | --- |
| Live on npm (`npm view setlistfm-ts version`) | `0.5.0` |
| Latest Git tag on `origin` | `v0.7.1` (`v0.7.2`–`v0.7.6` untagged) |
| Current `origin/main` `package.json` | `0.7.6` |
| Prepared release candidate (`package.json`, `FALLBACK_VERSION`, `CHANGELOG.md`) | **`0.8.0`** |

When bumping for future releases, update all four files together before opening `preview -> main`:

1. [`package.json`](../package.json) (`"version"`)
2. [`src/shared/metadata.ts`](../src/shared/metadata.ts) (`FALLBACK_VERSION`)
3. [`src/shared/__test__/metadata.test.ts`](../src/shared/__test__/metadata.test.ts) & [`tests/buildVerification.test.ts`](../tests/buildVerification.test.ts) (expected version assertions)
4. [`CHANGELOG.md`](../CHANGELOG.md) (dated `## [X.Y.Z] - YYYY-MM-DD` section)

---

## 3. One-Time Remote GitHub & npm Setup (Free Public Repo Features)

No paid GitHub plans or static npm tokens are required. Configure these once before the first merge to `main`:

### A. Branches
- Ensure `main`, `preview`, and `dev` exist on `origin` (reconcile stale `origin/preview` and prune obsolete legacy branches when ready).

### B. GitHub Branch Ruleset — `preview`
In **Settings -> Rules -> Rulesets** (target branch `preview`):
- Restrict deletions and block force pushes.
- Require a pull request before merging (blocks direct pushes to `preview`).
- Require status check to pass:
  - `Quality & Offline Gate`

### C. GitHub Branch Ruleset — `main`
In **Settings -> Rules -> Rulesets** (target branch `main`):
- Restrict deletions and block force pushes.
- Require a pull request before merging with **≥ 1 approving review** and **dismiss stale approvals** (blocks direct pushes to `main`).
- Require conversation resolution and up-to-date branch before merging.
- Require status checks to pass:
  - `Release Branch & Version Guard`
  - `Quality & Offline Gate`
  - `Compatibility (22 on ubuntu-latest)`
  - `Compatibility (24 on macos-latest)`
  - `Compatibility (24 on windows-latest)`
- Note: Use **Create a merge commit** or **Squash and merge** for `preview -> main` so `merge_commit_sha` matches `github.sha` on `main`.

### D. Protected GitHub Environment — `npm`
In **Settings -> Environments**, create an environment named **`npm`**:
- Enable **Required reviewers** and add `@tkozzer`.
- Set **Deployment branches and tags** to **Selected branches and tags** -> **`main`** only.

### E. npmjs.com Trusted Publishing (OIDC)
In `https://www.npmjs.com/package/setlistfm-ts/access` -> **Trusted Publishers -> GitHub Actions**, add:
- **Organization / user:** `tkozzer`
- **Repository:** `setlistfm-ts` (matches `package.json` `repository.url`: `git+https://github.com/tkozzer/setlistfm-ts.git`)
- **Workflow filename:** `release.yml`
- **Environment name:** `npm`

Delete any unused legacy `OPENAI_API_KEY`, `PAT_TOKEN`, or static `NPM_TOKEN` repository secrets once Trusted Publishing is active.

> [!IMPORTANT]
> **Always publish with `pnpm publish` (never raw `npm publish`).**
> `package.json` uses pnpm's `"catalog:"` protocol in `devDependencies`. `pnpm publish` resolves `"catalog:"` entries to concrete versions in the published tarball, whereas raw `npm publish` packs literal `"catalog:"` strings.

---

## 4. Local Pre-Release Dry Run & Release Procedure

### Local Verification (Strictly Offline)

```bash
vp check
pnpm type-check
pnpm type-check:publish
pnpm test:coverage
pnpm build:verify
pnpm audit --audit-level=high
pnpm pack --dry-run --config.ignore-scripts=true
```

### Cutting a Release (`dev -> preview -> main`)

1. Merge reviewed work from `dev` (or feature branches) into `preview` via PR (`Quality & Offline Gate` green).
2. On `preview` (via a short PR from `dev`), apply the chosen version bump (`0.8.0` or `1.0.0`) and `CHANGELOG.md` entry.
3. Optional safe dry run: trigger **Actions -> Release -> Run workflow** on `preview` with `dry_run: true` (validates and dry-run packs without touching `environment: npm` or OIDC).
4. Open a **`preview -> main`** PR. Confirm all 5 required checks pass (`Release Branch & Version Guard`, `Quality & Offline Gate`, and the 3 OS/Node compatibility legs) and approve the PR.
5. Merge **`preview -> main`**. [`.github/workflows/release.yml`](../.github/workflows/release.yml) automatically runs `verify` on the exact merge commit, then pauses at the protected **`npm`** environment awaiting `@tkozzer` approval.
6. Approve the **`npm`** deployment to publish with OIDC Trusted Publishing and Sigstore provenance (`pnpm publish --access public --provenance --no-git-checks --ignore-scripts`).
7. Create the GitHub Release and tag `vX.Y.Z` on the published `main` merge commit using GitHub's native **Generate release notes** (configured by [`.github/release.yml`](../.github/release.yml)), and sync `preview` and `dev` with `main`.
8. Confirm live registry metadata:

```bash
npm view setlistfm-ts version dist-tags
```
