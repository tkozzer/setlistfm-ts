/**
 * @file releaseGuard.mjs
 * @description Zero-dependency release, SemVer, and branch lifecycle policy
 * verifier for `dev -> preview -> main`. Executed in GitHub Actions (`ci.yml`,
 * `release.yml`) and unit-tested locally with deterministic mocks.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-((?:alpha|beta|rc)\.\d+))?$/;

/**
 * Parses a strict SemVer string (`X.Y.Z` or `X.Y.Z-(alpha|beta|rc).N`) into
 * comparable components, or returns `null` if invalid.
 */
export function parseSemver(version) {
  if (typeof version !== "string") return null;
  const trimmed = version.trim();
  const match = SEMVER_RE.exec(trimmed);
  if (!match) return null;
  const major = Number.parseInt(match[1], 10);
  const minor = Number.parseInt(match[2], 10);
  const patch = Number.parseInt(match[3], 10);
  // Reject non-canonical leading zeros (e.g. "01.0.0")
  if (String(major) !== match[1] || String(minor) !== match[2] || String(patch) !== match[3]) {
    return null;
  }
  return {
    major,
    minor,
    patch,
    prerelease: match[4] ?? null,
  };
}

/**
 * Compares two valid SemVer strings (including numeric prerelease precedence,
 * e.g. `1.0.0-rc.10 > 1.0.0-rc.2` and `1.0.0 > 1.0.0-rc.1`).
 */
export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    throw new Error(`Invalid SemVer comparison: "${a}" vs "${b}"`);
  }
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;
  if (pa.prerelease === pb.prerelease) return 0;
  if (pa.prerelease === null) return 1;
  if (pb.prerelease === null) return -1;

  const [aTag, aNum] = pa.prerelease.split(".");
  const [bTag, bNum] = pb.prerelease.split(".");
  if (aTag !== bTag) return aTag.localeCompare(bTag);
  return Number.parseInt(aNum, 10) - Number.parseInt(bNum, 10);
}

/**
 * Evaluates CI workflow routing and branch policy for `dev -> preview -> main`.
 */
export function evaluateCiBranchPolicy({
  eventName,
  baseRef,
  headRef,
  headRepoFullName,
  repository,
}) {
  if (eventName === "workflow_dispatch") {
    return { allowed: true, tier: "preview", reason: "Manual CI dispatch" };
  }

  if (eventName !== "pull_request") {
    return {
      allowed: false,
      tier: "blocked",
      reason: `Unsupported CI event "${eventName}". CI runs on pull requests to preview or main (no direct pushes).`,
    };
  }

  if (baseRef === "preview") {
    return {
      allowed: true,
      tier: "preview",
      reason: `PR from "${headRef}" into "preview" uses fast offline quality gate`,
    };
  }

  if (baseRef === "main") {
    if (headRepoFullName !== repository) {
      return {
        allowed: false,
        tier: "blocked",
        reason: `PRs targeting "main" must originate from "${repository}" (got "${headRepoFullName ?? "unknown"}"). Open a PR to "preview" first.`,
      };
    }
    if (headRef !== "preview") {
      return {
        allowed: false,
        tier: "blocked",
        reason: `Only "preview" may PR into "main" (got "${headRef}"). Follow dev -> preview -> main.`,
      };
    }
    return {
      allowed: true,
      tier: "release-pr",
      reason: 'Verified same-repo "preview -> main" release PR',
    };
  }

  return {
    allowed: false,
    tier: "blocked",
    reason: `Unsupported PR target branch "${baseRef}". Target "preview" (for changes) or "main" (from preview only).`,
  };
}

/**
 * Evaluates merged-PR provenance for `release.yml`.
 */
export function evaluateReleaseProvenance({
  eventName,
  ref,
  sha,
  headSha,
  dryRun = false,
  repository,
  associatedPulls = [],
}) {
  if (!sha || !headSha || sha !== headSha) {
    return {
      allowed: false,
      shouldPublish: false,
      reason: `Exact commit mismatch: expected "${sha ?? ""}" but checked out "${headSha ?? ""}".`,
    };
  }

  if (eventName === "workflow_dispatch" && dryRun) {
    return {
      allowed: true,
      shouldPublish: false,
      reason: "Manual workflow_dispatch dry-run: skips npm publish and OIDC environment",
    };
  }

  if (eventName !== "push" && eventName !== "workflow_dispatch") {
    return {
      allowed: false,
      shouldPublish: false,
      reason: `Unsupported release trigger "${eventName}". Releases require a merged preview -> main PR on main.`,
    };
  }

  if (ref !== "refs/heads/main") {
    return {
      allowed: false,
      shouldPublish: false,
      reason: `Releases may only run on "refs/heads/main" (got "${ref ?? ""}").`,
    };
  }

  const validMerges = associatedPulls.filter(
    (pr) =>
      pr &&
      pr.state === "closed" &&
      Boolean(pr.merged_at) &&
      pr.merge_commit_sha === sha &&
      pr.base?.ref === "main" &&
      pr.base?.repo?.full_name === repository &&
      pr.head?.ref === "preview" &&
      pr.head?.repo?.full_name === repository,
  );

  if (validMerges.length !== 1) {
    return {
      allowed: false,
      shouldPublish: false,
      reason:
        validMerges.length === 0
          ? `Commit ${sha} on main is not the merge commit of a merged same-repo "preview -> main" PR (direct pushes, unmerged PRs, dev -> main, and forks are blocked).`
          : `Expected exactly 1 merged "preview -> main" PR for ${sha}, found ${validMerges.length}.`,
    };
  }

  return {
    allowed: true,
    shouldPublish: true,
    prNumber: validMerges[0].number,
    reason: `Verified merged preview -> main PR #${validMerges[0].number} at ${sha}`,
  };
}

/**
 * Verifies deterministic SemVer & cross-artifact consistency:
 * - Authoritative `package.json` `"version"` is strict SemVer
 * - Prereleases are blocked from publishing to `main`/`latest` unless explicitly allowed
 * - Exact match with `FALLBACK_VERSION` in `src/shared/metadata.ts`
 * - Matching dated non-empty entry in `CHANGELOG.md`
 * - Strictly greater than previous `main` version (no equal/downgrade)
 * - No existing `v<version>` Git tag collision
 * - Not already published on npm (`npmExists === false`)
 */
export function evaluateReleaseVersion({
  pkgVersion,
  fallbackVersion,
  baseVersion,
  hasChangelogEntry,
  tagExists = false,
  npmExists,
  allowPrerelease = false,
}) {
  const parsed = parseSemver(pkgVersion);
  if (!parsed) {
    return {
      allowed: false,
      reason: `package.json version "${pkgVersion ?? ""}" is not valid SemVer (expected X.Y.Z or X.Y.Z-(alpha|beta|rc).N).`,
    };
  }

  if (parsed.prerelease !== null && !allowPrerelease) {
    return {
      allowed: false,
      reason: `Prerelease version "${pkgVersion}" cannot publish to the default "latest" dist-tag via main. Use a stable X.Y.Z version or explicit prerelease dist-tag workflow.`,
    };
  }

  if (fallbackVersion !== pkgVersion) {
    return {
      allowed: false,
      reason: `Version drift: package.json is "${pkgVersion}" but src/shared/metadata.ts FALLBACK_VERSION is "${fallbackVersion ?? "missing"}".`,
    };
  }

  if (hasChangelogEntry === false) {
    return {
      allowed: false,
      reason: `CHANGELOG.md is missing a dated release section "## [${pkgVersion}] - YYYY-MM-DD" with notes.`,
    };
  }

  if (baseVersion !== undefined && baseVersion !== null) {
    if (!parseSemver(baseVersion)) {
      return {
        allowed: false,
        reason: `Base branch package.json version "${baseVersion}" is not valid SemVer.`,
      };
    }
    if (compareSemver(pkgVersion, baseVersion) <= 0) {
      return {
        allowed: false,
        reason: `Release version "${pkgVersion}" must be strictly greater than current main version "${baseVersion}" (no equal or downgrade versions).`,
      };
    }
  }

  if (tagExists) {
    return {
      allowed: false,
      reason: `Git tag "v${pkgVersion}" already exists. Choose a new SemVer version.`,
    };
  }

  if (npmExists !== false) {
    return {
      allowed: false,
      reason:
        npmExists === true
          ? `Version "${pkgVersion}" is already published on npm. Duplicate npm publishes are blocked.`
          : `Could not verify whether version "${pkgVersion}" exists on npm (fail-closed).`,
    };
  }

  return {
    allowed: true,
    reason: `Version "${pkgVersion}" is valid, synchronized (package/fallback/changelog), bumped, untagged, and unpublished on npm`,
  };
}

/**
 * Reads `package.json` version at a specific git revision, or returns `null` if unavailable.
 */
export function readGitPackageVersion(gitRef, repoRoot = ".") {
  if (!gitRef || /^0+$/.test(gitRef)) return null;
  try {
    const raw = execFileSync("git", ["show", `${gitRef}:package.json`], {
      cwd: repoRoot,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const parsed = JSON.parse(raw);
    return typeof parsed.version === "string" ? parsed.version : null;
  } catch {
    return null;
  }
}

/**
 * Returns `true` if `v<version>` already exists as a Git tag.
 */
export function checkGitTagExists(version, repoRoot = ".") {
  if (!version) return false;
  try {
    const out = execFileSync("git", ["tag", "-l", `v${version}`], {
      cwd: repoRoot,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out.trim() === `v${version}`;
  } catch {
    return false;
  }
}

/**
 * Returns `true` if `CHANGELOG.md` contains a dated heading `## [<version>] - YYYY-MM-DD`
 * followed by at least one non-empty bullet or note before the next `## [` heading.
 */
export function hasDatedChangelogEntry(version, repoRoot = ".") {
  if (!version) return false;
  try {
    const text = readFileSync(resolve(repoRoot, "CHANGELOG.md"), "utf-8");
    const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const headingRe = new RegExp(`^## \\[${escaped}\\] - \\d{4}-\\d{2}-\\d{2}\\s*$`, "m");
    const match = headingRe.exec(text);
    if (!match) return false;
    const after = text.slice(match.index + match[0].length);
    const nextHeadingIdx = after.search(/^## \[/m);
    const sectionBody = nextHeadingIdx === -1 ? after : after.slice(0, nextHeadingIdx);
    return /^\s*-\s+\S+/m.test(sectionBody);
  } catch {
    return false;
  }
}

/**
 * Extracts `FALLBACK_VERSION` from `src/shared/metadata.ts`.
 */
export function readFallbackVersion(repoRoot = ".") {
  const metadataSource = readFileSync(resolve(repoRoot, "src/shared/metadata.ts"), "utf-8");
  const match = /const FALLBACK_VERSION = "([^"]+)";/.exec(metadataSource);
  return match ? match[1] : null;
}

/**
 * Checks whether `<pkgName>@<version>` already exists on the public npm registry.
 * Returns `true` if published, `false` on HTTP 404, or throws on unexpected errors (fail-closed).
 */
export async function checkNpmVersionExists(pkgName, version, fetchImpl = globalThis.fetch) {
  const url = `https://registry.npmjs.org/${encodeURIComponent(pkgName)}/${encodeURIComponent(version)}`;
  const response = await fetchImpl(url, {
    headers: { accept: "application/json" },
  });
  if (response.status === 404) return false;
  if (response.ok) return true;
  throw new Error(`npm registry returned unexpected HTTP ${response.status} for ${pkgName}@${version}`);
}

/**
 * Queries GitHub REST API for pull requests associated with a commit SHA on `main`.
 */
export async function fetchAssociatedPulls(repository, sha, token, fetchImpl = globalThis.fetch) {
  if (!token) {
    throw new Error("GITHUB_TOKEN is required to verify merged PR provenance");
  }
  const url = `https://api.github.com/repos/${repository}/commits/${sha}/pulls`;
  const response = await fetchImpl(url, {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      "user-agent": "setlistfm-ts-release-guard",
    },
  });
  if (!response.ok) {
    throw new Error(`GitHub API commits/${sha}/pulls returned HTTP ${response.status}`);
  }
  return await response.json();
}

async function runCli() {
  const command = process.argv[2];
  const pkg = JSON.parse(readFileSync(resolve("package.json"), "utf-8"));
  const fallbackVersion = readFallbackVersion(".");
  const hasChangelogEntry = hasDatedChangelogEntry(pkg.version, ".");
  const tagExists = checkGitTagExists(pkg.version, ".");

  if (command === "ci-release-pr") {
    const branchResult = evaluateCiBranchPolicy({
      eventName: process.env.GITHUB_EVENT_NAME,
      baseRef: process.env.PR_BASE_REF,
      headRef: process.env.PR_HEAD_REF,
      headRepoFullName: process.env.PR_HEAD_REPO,
      repository: process.env.GITHUB_REPOSITORY,
    });
    if (!branchResult.allowed || branchResult.tier !== "release-pr") {
      console.error(`::error::${branchResult.reason}`);
      process.exit(1);
    }

    const baseVersion =
      process.env.BASE_PACKAGE_VERSION ||
      readGitPackageVersion(process.env.BASE_SHA, ".") ||
      undefined;
    const npmExists = await checkNpmVersionExists(pkg.name, pkg.version);
    const versionResult = evaluateReleaseVersion({
      pkgVersion: pkg.version,
      fallbackVersion,
      baseVersion,
      hasChangelogEntry,
      tagExists,
      npmExists,
    });
    if (!versionResult.allowed) {
      console.error(`::error::${versionResult.reason}`);
      process.exit(1);
    }

    console.log(`PASS: ${branchResult.reason}`);
    console.log(`PASS: ${versionResult.reason}`);
    return;
  }

  if (command === "release-verify") {
    const dryRun = process.env.INPUT_DRY_RUN === "true";
    const eventName = process.env.GITHUB_EVENT_NAME;
    const sha = process.env.GITHUB_SHA;
    const headSha = process.env.GIT_HEAD_SHA;
    const repository = process.env.GITHUB_REPOSITORY;

    let associatedPulls = [];
    if (!(eventName === "workflow_dispatch" && dryRun)) {
      associatedPulls = await fetchAssociatedPulls(repository, sha, process.env.GITHUB_TOKEN);
    }

    const provenance = evaluateReleaseProvenance({
      eventName,
      ref: process.env.GITHUB_REF,
      sha,
      headSha,
      dryRun,
      repository,
      associatedPulls,
    });
    if (!provenance.allowed) {
      console.error(`::error::${provenance.reason}`);
      process.exit(1);
    }

    const baseVersion = dryRun
      ? undefined
      : process.env.BASE_PACKAGE_VERSION ||
        readGitPackageVersion(process.env.BEFORE_SHA, ".") ||
        undefined;
    const npmExists = await checkNpmVersionExists(pkg.name, pkg.version);
    const versionResult = evaluateReleaseVersion({
      pkgVersion: pkg.version,
      fallbackVersion,
      baseVersion,
      hasChangelogEntry,
      tagExists: dryRun ? false : tagExists,
      npmExists: dryRun && npmExists ? false : npmExists,
    });
    if (!dryRun && !versionResult.allowed) {
      console.error(`::error::${versionResult.reason}`);
      process.exit(1);
    }

    console.log(`PASS: ${provenance.reason}`);
    console.log(
      dryRun
        ? `DRY-RUN INFO: package.json=${pkg.version}, FALLBACK_VERSION=${fallbackVersion}, changelogEntry=${hasChangelogEntry}, tagExists=${tagExists}, alreadyOnNpm=${npmExists}`
        : `PASS: ${versionResult.reason}`,
    );
    return;
  }

  console.error("Usage: node .github/scripts/releaseGuard.mjs <ci-release-pr|release-verify>");
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch((err) => {
    console.error(`::error::${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
