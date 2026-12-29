# Releasing `setlistfm-ts`

This project uses the simple **`dev -> preview -> main`** branch lifecycle and **npm Trusted Publishing (OIDC)** with Sigstore provenance. All CI runs use offline synthetic fixtures with zero live Setlist.fm API keys, and releases fail closed until merged `preview -> main` provenance, SemVer bump, npm Trusted Publisher config, and maintainer approval in the `npm` GitHub Environment all pass.

---

## 1. Branch Lifecycle & Workflow Matrix

| Event / Action | `.github/workflows/ci.yml` | `.github/workflows/release.yml` | Notes |
| --- | --- | --- | --- |
| PR `dev` or `feat/*` -> `preview` | **1 job:** `Quality & Offline Gate` (Ubuntu Node 24) | Does not run | Fast feedback (`vp check`, `tsc`, offline coverage, `build:verify`); no macOS/Windows matrix |
| PR `dev` / `feat/*` / fork -> `main` | **`Release Branch & Version Guard` FAILS CLOSED** | Does not run | Immediately blocks illegal PRs without wasting matrix runner minutes |
| PR `preview` -> `main` (same repo) | **5 jobs:** Guard -> Quality (+ `pnpm audit`) -> 3-leg OS/Node matrix (Ubuntu 22, macOS 24, Windows 24) | Does not run | Full release verification plus distinct **Codex Code Review** and **Codex Security Review** on exact candidate SHA before merge |
| Closed / unmerged PR to `main` | Does not run | Does not run | Unmerged closures never trigger release |
| Direct push to `preview` or `main` | Blocked by branch ruleset | **FAILS CLOSED** (`releaseGuard.mjs` finds no merged `preview -> main` PR for `github.sha`) | Even a ruleset bypass cannot publish |
| Successful merged `preview -> main` PR on `main` | Does not re-run (avoids duplicate matrix) | **`verify` -> protected `npm` approval -> `publish` (OIDC) -> `github-release` (`contents: write`)** | Verifies exact `merge_commit_sha`, bumped unpublished SemVer, changelog notes, and offline gate; publishes via OIDC; then idempotently creates immutable `vX.Y.Z` tag and GitHub Release |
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
  - `Compatibility (24 on macos-26-intel)`
  - `Compatibility (24 on windows-latest)`
- Note: Use **Create a merge commit** or **Squash and merge** for `preview -> main` so `merge_commit_sha` matches `github.sha` on `main`.

### D. Mandatory Distinct Codex Code Review & Codex Security Review (`preview -> main`)

Every `preview -> main` release PR must pass **two distinct official Codex reviews** (`chatgpt-codex-connector`) on the **exact candidate commit SHA** before human approval and merge:

1. **Codex Code Review** — triggered automatically on PR open or manually via `@codex review`.
2. **Codex Security Review** — triggered separately via `@codex security review` (never substituted by generic lint/audit or combined into Code Review).

**Freshness & remediation rules:**
- Verify in the PR's `chatgpt-codex-connector` summary (`codex-review-state:v1`) that **both** `code_review` and `security_review` report `status: "completed"`, `commit_sha` matching the exact candidate PR HEAD SHA, and `has_unresolved_findings: false`.
- Address every actionable finding via the normal `dev -> preview` PR flow (never direct pushes to `preview` or `main`), re-run affected CI checks, and re-request **both** `@codex review` and `@codex security review` on the updated candidate SHA until both complete cleanly.
- Never fake approval, substitute generic lint/`pnpm audit`, or bypass review if unavailable; stop and record the blocker instead.

**Proposed Enforcement Options (for Maintainer Approval — Zero Expanded Access):**
- **Option 1 (Native Codex Merge Gate + Ruleset):** Enable Codex's native merge gate in [Codex Cloud Settings](https://chatgpt.com/codex/cloud/settings/general) (for both code review and security review check runs) and add the emitted check run names to the `main` Branch Ruleset required status checks.
- **Option 2 (Read-Only CI Gate in `releaseGuard.mjs`):** Add a dedicated `Codex Review Gates` job on `preview -> main` PRs (using only `pull-requests: read` via the default `GITHUB_TOKEN`, no secrets or write permissions) that parses the PR's `chatgpt-codex-connector[bot]` `codex-review-state:v1` state and fails closed unless both `code_review` and `security_review` are `completed` on the exact `github.event.pull_request.head.sha` with `has_unresolved_findings: false`, then require `Codex Review Gates` in the `main` Branch Ruleset.

### E. Protected GitHub Environment — `npm`
In **Settings -> Environments**, create an environment named **`npm`**:
- Enable **Required reviewers** and add `@tkozzer`.
- Set **Deployment branches and tags** to **Selected branches and tags** -> **`main`** only.

### F. npmjs.com Trusted Publishing (OIDC)
In `https://www.npmjs.com/package/setlistfm-ts/access` -> **Trusted Publishers -> GitHub Actions**, add:
- **Organization / user:** `tkozzer`
- **Repository:** `setlistfm-ts` (matches `package.json` `repository.url`: `git+https://github.com/tkozzer/setlistfm-ts.git`)
- **Workflow filename:** `release.yml`
- **Environment name:** `npm`

Delete any unused legacy `OPENAI_API_KEY`, `PAT_TOKEN`, or static `NPM_TOKEN` repository secrets once Trusted Publishing is active.

> [!IMPORTANT]
> **Always pack with `pnpm pack` before publishing (never pack with raw `npm pack` / `npm publish` directly from the repo directory).**
> `package.json` uses pnpm's `"catalog:"` protocol in `devDependencies`. In [`.github/workflows/release.yml`](../.github/workflows/release.yml), the unprivileged `verify` job packs the resolved tarball via `pnpm pack --config.ignore-scripts=true` and records its SHA-256 digest; the OIDC-enabled `publish` job uses only SHA-pinned official GitHub `actions/*` (`download-artifact` + `setup-node`), verifies the tarball SHA-256 and resolved `package.json`, and publishes the immutable `.tgz` via `npm publish <tarball> --access public --provenance --ignore-scripts`.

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
node .github/scripts/releaseNotes.mjs preview
```

### Cutting a Release (`dev -> preview -> main`)

1. Merge reviewed work from `dev` (or feature branches) into `preview` via PR (`Quality & Offline Gate` green).
2. On `preview` (via a short PR from `dev`), apply the chosen version bump (`0.8.0` or `1.0.0`) and `CHANGELOG.md` entry.
3. Optional safe dry run: trigger **Actions -> Release -> Run workflow** on `preview` with `dry_run: true` (validates and dry-run packs without touching `environment: npm` or OIDC).
4. Open a **`preview -> main`** PR. Confirm all 5 required CI checks pass (`Release Branch & Version Guard`, `Quality & Offline Gate`, and the 3 OS/Node compatibility legs), run both distinct **Codex Code Review** (`@codex review`) and **Codex Security Review** (`@codex security review`) on the exact candidate SHA (remediating any findings via `dev -> preview` and re-running both reviews until clean), complete the authorized local live API smoke gate, and obtain maintainer review approval.
5. Merge **`preview -> main`**. [`.github/workflows/release.yml`](../.github/workflows/release.yml) automatically runs `verify` on the exact merge commit, then pauses at the protected **`npm`** environment awaiting `@tkozzer` approval.
6. Approve the **`npm`** deployment to verify the packed tarball's SHA-256 and publish with OIDC Trusted Publishing and Sigstore provenance (`npm publish "./release-artifact/$TARBALL_NAME" --access public --provenance --ignore-scripts`).
7. After `publish` succeeds, the separate **`github-release`** job (scoped strictly to `contents: write` with no `npm` environment or `id-token` access) runs `.github/scripts/releaseNotes.mjs publish-release` to idempotently create the immutable `vX.Y.Z` Git tag and GitHub Release from verified `CHANGELOG.md` notes on the exact `main` merge commit. Then sync `preview` and `dev` with `main`.
8. Confirm live registry metadata:

```bash
npm view setlistfm-ts version dist-tags
```
