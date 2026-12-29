/**
 * @file releaseNotes.mjs
 * @description Zero-dependency deterministic release-note extractor and idempotent
 * post-publish Git tag / GitHub Release reconciler for `setlistfm-ts`.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { compareSemver, parseSemver, readFallbackVersion } from "./releaseGuard.mjs";

const COMMIT_SHA_RE = /^[0-9a-f]{40}$/;
const REPOSITORY_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const PKG_NAME_RE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
const MAX_TAG_DEREF_DEPTH = 5;
const MAX_RELEASE_PAGES = 5;

/**
 * Safely cancels any unread Fetch response body to avoid lingering sockets.
 */
async function discardBody(response) {
  if (!response?.body || response.bodyUsed) return;
  try {
    await response.body.cancel();
  } catch {
    // Ignore cancellation failures on closed streams.
  }
}

/**
 * Builds standard GitHub REST API headers without exposing token values in errors.
 */
function githubHeaders(token) {
  return {
    accept: "application/vnd.github+json",
    authorization: `Bearer ${token}`,
    "x-github-api-version": "2022-11-28",
    "user-agent": "setlistfm-ts-release-notes",
  };
}

/**
 * Promotes `### ` subheadings outside fenced code blocks to `## ` and rewrites
 * repo-relative Markdown links to tag-pinned GitHub blob URLs so links work on
 * GitHub Release pages as well as in `CHANGELOG.md`.
 */
export function promoteChangelogHeadings(markdown, blobBaseUrl = null) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let inFence = false;
  return lines
    .map((line) => {
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        return line;
      }
      if (inFence) return line;
      let updated = /^###\s+/.test(line) ? line.replace(/^###\s+/, "## ") : line;
      if (blobBaseUrl) {
        updated = updated.replace(
          /\[([^\]]+)\]\((?!https?:\/\/|mailto:|#|\/)([^)\s]+)\)/g,
          (_match, label, relPath) => `[${label}](${blobBaseUrl}/${relPath.replace(/^\.\//, "")})`,
        );
      }
      return updated;
    })
    .join("\n");
}

/**
 * Extracts and validates the dated release section `## [<version>] - YYYY-MM-DD`
 * from `CHANGELOG.md`. Fails closed if the version is invalid, missing, or empty.
 */
export function extractChangelogSection(version, repoRoot = ".") {
  if (!parseSemver(version)) {
    throw new Error(`Invalid SemVer version for changelog extraction: "${version ?? ""}"`);
  }

  const changelogPath = resolve(repoRoot, "CHANGELOG.md");
  const text = readFileSync(changelogPath, "utf-8").replace(/\r\n/g, "\n");
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const headingRe = new RegExp(`^## \\[${escaped}\\] - (\\d{4}-\\d{2}-\\d{2})\\s*$`, "m");
  const match = headingRe.exec(text);

  if (!match) {
    throw new Error(
      `CHANGELOG.md is missing dated release section "## [${version}] - YYYY-MM-DD".`,
    );
  }

  const date = match[1];
  const after = text.slice(match.index + match[0].length);
  const nextHeadingIdx = after.search(/^## \[/m);
  const rawSection = nextHeadingIdx === -1 ? after : after.slice(0, nextHeadingIdx);

  // Strip leading/trailing whitespace and trailing horizontal rules between versions
  const body = rawSection
    .trim()
    .replace(/(?:\n+---\s*)+$/g, "")
    .trim();

  if (!/^\s*-\s+\S+/m.test(body)) {
    throw new Error(`CHANGELOG.md section "## [${version}] - ${date}" contains no release bullets.`);
  }

  return { version, date, body };
}

/**
 * Resolves the highest valid SemVer tag strictly lower than `version` from a list
 * of Git tags (e.g. `["v0.7.1", "v0.7.0", "v0.5.0"]` -> `"v0.7.1"`).
 */
export function resolvePreviousTag(version, existingTags = []) {
  const target = parseSemver(version);
  if (!target) {
    throw new Error(`Invalid SemVer version: "${version ?? ""}"`);
  }

  const candidates = [];
  for (const rawTag of existingTags) {
    if (typeof rawTag !== "string" || !rawTag.startsWith("v")) continue;
    const tagVersion = rawTag.slice(1);
    const parsed = parseSemver(tagVersion);
    if (!parsed) continue;
    if (compareSemver(tagVersion, version) < 0) {
      candidates.push({ tag: rawTag, version: tagVersion, isPrerelease: parsed.prerelease !== null });
    }
  }

  if (candidates.length === 0) return null;

  // Prefer stable tags as comparison baseline for stable releases when available
  const pool =
    target.prerelease === null && candidates.some((c) => !c.isPrerelease)
      ? candidates.filter((c) => !c.isPrerelease)
      : candidates;

  pool.sort((a, b) => compareSemver(b.version, a.version));
  return pool[0].tag;
}

/**
 * Lists local `v*` Git tags in `repoRoot`, returning an empty array on failure.
 */
export function listLocalGitTags(repoRoot = ".") {
  try {
    const out = execFileSync("git", ["tag", "-l", "v*"], {
      cwd: repoRoot,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Deterministically formats concise, factual GitHub Release notes from a verified
 * `CHANGELOG.md` section and exact release metadata.
 */
export function formatReleaseNotes({
  pkgName,
  version,
  date,
  body,
  repository,
  commitSha,
  previousTag = null,
}) {
  if (!PKG_NAME_RE.test(pkgName ?? "")) {
    throw new Error(`Invalid npm package name: "${pkgName ?? ""}"`);
  }
  if (!parseSemver(version)) {
    throw new Error(`Invalid SemVer version: "${version ?? ""}"`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) {
    throw new Error(`Invalid ISO release date: "${date ?? ""}"`);
  }
  if (typeof body !== "string" || !/^\s*-\s+\S+/m.test(body)) {
    throw new Error("Release notes body must contain at least one bullet item.");
  }
  if (!REPOSITORY_RE.test(repository ?? "")) {
    throw new Error(`Invalid GitHub repository slug: "${repository ?? ""}"`);
  }
  if (!COMMIT_SHA_RE.test(commitSha ?? "")) {
    throw new Error(`Invalid 40-char commit SHA: "${commitSha ?? ""}"`);
  }

  const tagName = `v${version}`;
  if (previousTag !== null && previousTag !== undefined) {
    if (
      typeof previousTag !== "string" ||
      !previousTag.startsWith("v") ||
      !parseSemver(previousTag.slice(1))
    ) {
      throw new Error(`Invalid previous tag: "${String(previousTag)}"`);
    }
    if (previousTag === tagName) {
      throw new Error(`Previous tag "${previousTag}" cannot equal release tag "${tagName}".`);
    }
  }

  const blobBaseUrl = `https://github.com/${repository}/blob/${tagName}`;
  const promotedBody = promoteChangelogHeadings(body, blobBaseUrl).trim();
  const shortSha = commitSha.slice(0, 7);
  const encodedPkg = pkgName.startsWith("@")
    ? `@${encodeURIComponent(pkgName.slice(1)).replace("%2F", "/")}`
    : encodeURIComponent(pkgName);

  const detailLines = [
    `- **Package:** [\`${pkgName}@${version}\`](https://www.npmjs.com/package/${encodedPkg}/v/${encodeURIComponent(version)}) (\`npm install ${pkgName}@${version}\`)`,
    `- **Release date:** ${date}`,
    `- **Commit:** [\`${shortSha}\`](https://github.com/${repository}/commit/${commitSha})`,
    `- **Changelog:** [\`CHANGELOG.md\`](https://github.com/${repository}/blob/${tagName}/CHANGELOG.md)`,
  ];

  if (previousTag) {
    detailLines.push(
      `- **Compare:** [\`${previousTag}...${tagName}\`](https://github.com/${repository}/compare/${previousTag}...${tagName})`,
    );
  }

  return `${promotedBody}\n\n## Release Details\n\n${detailLines.join("\n")}\n`;
}

/**
 * Resolves an existing Git tag `vX.Y.Z` via GitHub Git Data API and dereferences
 * annotated tags to the underlying commit SHA.
 */
export async function resolveTagCommitSha(repository, tagName, token, fetchImpl = globalThis.fetch) {
  const expectedRef = `refs/tags/${tagName}`;
  const url = `https://api.github.com/repos/${repository}/git/ref/tags/${encodeURIComponent(tagName)}`;
  const response = await fetchImpl(url, { headers: githubHeaders(token) });

  if (response.status === 404) {
    await discardBody(response);
    return { exists: false, commitSha: null };
  }
  if (!response.ok) {
    await discardBody(response);
    throw new Error(`GitHub API git/ref/tags/${tagName} returned HTTP ${response.status}`);
  }

  const data = await response.json();
  // GitHub returns an array of prefix-matching refs when exact ref does not exist
  const refObj = Array.isArray(data)
    ? data.find((item) => item && item.ref === expectedRef)
    : data?.ref === expectedRef
      ? data
      : null;

  if (!refObj) {
    return { exists: false, commitSha: null };
  }

  let obj = refObj.object;
  for (let depth = 0; depth < MAX_TAG_DEREF_DEPTH; depth++) {
    if (!obj || typeof obj.sha !== "string") {
      throw new Error(`Tag "${tagName}" resolved to an invalid Git object.`);
    }
    if (obj.type === "commit") {
      return { exists: true, commitSha: obj.sha };
    }
    if (obj.type !== "tag") {
      throw new Error(`Tag "${tagName}" points to unsupported Git object type "${obj.type}".`);
    }

    const tagResp = await fetchImpl(
      `https://api.github.com/repos/${repository}/git/tags/${encodeURIComponent(obj.sha)}`,
      { headers: githubHeaders(token) },
    );
    if (!tagResp.ok) {
      await discardBody(tagResp);
      throw new Error(`GitHub API git/tags/${obj.sha} returned HTTP ${tagResp.status}`);
    }
    const tagData = await tagResp.json();
    obj = tagData?.object;
  }

  throw new Error(`Tag "${tagName}" exceeded maximum annotated tag dereference depth.`);
}

/**
 * Checks whether a draft GitHub Release already uses `tagName` (which `releases/tags/<tag>` omits).
 */
async function hasConflictingDraftRelease(repository, tagName, token, fetchImpl) {
  for (let page = 1; page <= MAX_RELEASE_PAGES; page++) {
    const url = `https://api.github.com/repos/${repository}/releases?per_page=100&page=${page}`;
    const response = await fetchImpl(url, { headers: githubHeaders(token) });
    if (!response.ok) {
      await discardBody(response);
      throw new Error(`GitHub API releases list returned HTTP ${response.status}`);
    }
    const releases = await response.json();
    if (!Array.isArray(releases)) {
      throw new Error("GitHub API releases list returned an unexpected payload.");
    }
    if (releases.some((rel) => rel && rel.draft === true && rel.tag_name === tagName)) {
      return true;
    }
    if (releases.length < 100) {
      return false;
    }
  }
  return false;
}

/**
 * Idempotently creates the immutable `vX.Y.Z` Git tag and GitHub Release for an
 * already-published npm release at exact `commitSha`.
 *
 * - Fresh run: creates tag at `commitSha`, then creates published GitHub Release.
 * - Partial-failure retry (tag already points to exact `commitSha`, release missing):
 *   reuses verified tag and creates missing GitHub Release.
 * - Full-completion retry (tag points to exact `commitSha` and published release exists):
 *   succeeds idempotently without duplicating or overwriting history.
 * - Conflict (tag points to another commit, draft release collides, or release exists
 *   without matching tag): fails closed.
 */
export async function reconcilePostPublishRelease({
  repository,
  version,
  commitSha,
  releaseBody,
  token,
  fetchImpl = globalThis.fetch,
}) {
  const parsed = parseSemver(version);
  if (!parsed) {
    throw new Error(`Invalid SemVer version: "${version ?? ""}"`);
  }
  if (!REPOSITORY_RE.test(repository ?? "")) {
    throw new Error(`Invalid GitHub repository slug: "${repository ?? ""}"`);
  }
  if (!COMMIT_SHA_RE.test(commitSha ?? "")) {
    throw new Error(`Invalid 40-char commit SHA: "${commitSha ?? ""}"`);
  }
  if (typeof releaseBody !== "string" || releaseBody.trim().length === 0) {
    throw new Error("Release body must be non-empty.");
  }
  if (typeof token !== "string" || token.trim().length === 0) {
    throw new Error("GITHUB_TOKEN is required to create the post-publish Git tag and Release.");
  }

  const tagName = `v${version}`;
  const isPrerelease = parsed.prerelease !== null;

  // 1. Inspect existing tag ref (fail closed on SHA mismatch)
  let tagState = await resolveTagCommitSha(repository, tagName, token, fetchImpl);
  if (tagState.exists && tagState.commitSha !== commitSha) {
    throw new Error(
      `Conflicting Git tag "${tagName}" already points to ${tagState.commitSha} (expected ${commitSha}). Refusing to overwrite tag history.`,
    );
  }

  // 2. Inspect existing published or draft GitHub Release
  const releaseByTagUrl = `https://api.github.com/repos/${repository}/releases/tags/${encodeURIComponent(tagName)}`;
  const existingRelResp = await fetchImpl(releaseByTagUrl, { headers: githubHeaders(token) });

  if (existingRelResp.ok) {
    const existingRel = await existingRelResp.json();
    if (existingRel?.draft === true) {
      throw new Error(
        `Conflicting draft GitHub Release exists for "${tagName}". Refusing to overwrite.`,
      );
    }
    if (!tagState.exists) {
      throw new Error(
        `Conflicting GitHub Release "${tagName}" exists without a verified tag at ${commitSha}.`,
      );
    }
    if (
      typeof existingRel?.target_commitish === "string" &&
      COMMIT_SHA_RE.test(existingRel.target_commitish) &&
      existingRel.target_commitish !== commitSha
    ) {
      throw new Error(
        `Conflicting GitHub Release "${tagName}" targets ${existingRel.target_commitish} (expected ${commitSha}).`,
      );
    }
    return {
      status: "already-exists",
      tagName,
      commitSha,
      tagCreated: false,
      releaseCreated: false,
      releaseUrl: typeof existingRel?.html_url === "string" ? existingRel.html_url : null,
    };
  }

  if (existingRelResp.status !== 404) {
    await discardBody(existingRelResp);
    throw new Error(
      `GitHub API releases/tags/${tagName} returned unexpected HTTP ${existingRelResp.status}`,
    );
  }
  await discardBody(existingRelResp);

  if (await hasConflictingDraftRelease(repository, tagName, token, fetchImpl)) {
    throw new Error(
      `Conflicting draft GitHub Release exists for "${tagName}". Refusing to duplicate or overwrite.`,
    );
  }

  // 3. Create immutable Git tag ref if missing
  let tagCreated = false;
  if (!tagState.exists) {
    const createRefResp = await fetchImpl(
      `https://api.github.com/repos/${repository}/git/refs`,
      {
        method: "POST",
        headers: {
          ...githubHeaders(token),
          "content-type": "application/json",
        },
        body: JSON.stringify({
          ref: `refs/tags/${tagName}`,
          sha: commitSha,
        }),
      },
    );

    if (createRefResp.status === 422) {
      await discardBody(createRefResp);
      // Concurrent retry may have created the tag; verify exact SHA before continuing
      tagState = await resolveTagCommitSha(repository, tagName, token, fetchImpl);
      if (!tagState.exists || tagState.commitSha !== commitSha) {
        throw new Error(
          `Tag creation race for "${tagName}" resolved to ${tagState.commitSha ?? "missing"} (expected ${commitSha}).`,
        );
      }
    } else if (createRefResp.ok) {
      await discardBody(createRefResp);
      tagCreated = true;
    } else {
      await discardBody(createRefResp);
      throw new Error(`GitHub API git/refs creation for "${tagName}" returned HTTP ${createRefResp.status}`);
    }
  }

  // 4. Create GitHub Release referencing the exact verified commit and tag
  const createRelResp = await fetchImpl(`https://api.github.com/repos/${repository}/releases`, {
    method: "POST",
    headers: {
      ...githubHeaders(token),
      "content-type": "application/json",
    },
    body: JSON.stringify({
      tag_name: tagName,
      target_commitish: commitSha,
      name: tagName,
      body: releaseBody,
      draft: false,
      prerelease: isPrerelease,
      generate_release_notes: false,
      make_latest: isPrerelease ? "false" : "true",
    }),
  });

  if (createRelResp.status === 422) {
    await discardBody(createRelResp);
    // Concurrent retry may have created the release; verify exact state before succeeding
    const retryCheck = await fetchImpl(releaseByTagUrl, { headers: githubHeaders(token) });
    if (retryCheck.ok) {
      const existing = await retryCheck.json();
      const validCommitish =
        typeof existing?.target_commitish !== "string" ||
        !COMMIT_SHA_RE.test(existing.target_commitish) ||
        existing.target_commitish === commitSha;
      if (existing?.draft !== true && validCommitish) {
        return {
          status: "already-exists",
          tagName,
          commitSha,
          tagCreated,
          releaseCreated: false,
          releaseUrl: typeof existing?.html_url === "string" ? existing.html_url : null,
        };
      }
    } else {
      await discardBody(retryCheck);
    }
    throw new Error(`GitHub API release creation for "${tagName}" failed with HTTP 422.`);
  }

  if (!createRelResp.ok) {
    await discardBody(createRelResp);
    throw new Error(
      `GitHub API release creation for "${tagName}" returned HTTP ${createRelResp.status}`,
    );
  }

  const created = await createRelResp.json();
  return {
    status: tagCreated ? "created" : "recovered-release",
    tagName,
    commitSha,
    tagCreated,
    releaseCreated: true,
    releaseUrl: typeof created?.html_url === "string" ? created.html_url : null,
  };
}

function parseArgFlag(argv, flag) {
  const idx = argv.indexOf(flag);
  return idx !== -1 && idx + 1 < argv.length ? argv[idx + 1] : undefined;
}

async function runCli() {
  const command = process.argv[2];
  const pkg = JSON.parse(readFileSync(resolve("package.json"), "utf-8"));
  const fallbackVersion = readFallbackVersion(".");

  if (fallbackVersion !== pkg.version) {
    throw new Error(
      `Version mismatch: package.json is "${pkg.version}" but FALLBACK_VERSION is "${fallbackVersion ?? "missing"}".`,
    );
  }

  const repository = process.env.GITHUB_REPOSITORY || "tkozzer/setlistfm-ts";

  if (command === "preview") {
    const shaArg =
      parseArgFlag(process.argv, "--sha") ||
      process.env.GITHUB_SHA ||
      execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).trim();
    const prevTagArg = parseArgFlag(process.argv, "--prev-tag");
    const section = extractChangelogSection(pkg.version, ".");
    const previousTag = prevTagArg ?? resolvePreviousTag(pkg.version, listLocalGitTags("."));
    const notes = formatReleaseNotes({
      pkgName: pkg.name,
      version: section.version,
      date: section.date,
      body: section.body,
      repository,
      commitSha: shaArg,
      previousTag,
    });
    process.stdout.write(notes);
    return;
  }

  if (command === "publish-release") {
    const expectedVersion = process.env.EXPECTED_VERSION;
    if (!expectedVersion || expectedVersion !== pkg.version) {
      throw new Error(
        `Version mismatch: verified workflow version "${expectedVersion ?? "missing"}" != package.json "${pkg.version}".`,
      );
    }
    const parsed = parseSemver(pkg.version);
    if (!parsed || parsed.prerelease !== null) {
      throw new Error(
        `Post-publish release on main requires a stable SemVer X.Y.Z version (got "${pkg.version}").`,
      );
    }

    const ref = process.env.GITHUB_REF;
    if (ref !== "refs/heads/main") {
      throw new Error(`Post-publish GitHub Release may only run on refs/heads/main (got "${ref ?? ""}").`);
    }

    const sha = process.env.GITHUB_SHA;
    const headSha = process.env.GIT_HEAD_SHA;
    if (!sha || !headSha || sha !== headSha) {
      throw new Error(`Exact commit mismatch: expected "${sha ?? ""}" but checked out "${headSha ?? ""}".`);
    }

    const section = extractChangelogSection(pkg.version, ".");
    const previousTag = resolvePreviousTag(pkg.version, listLocalGitTags("."));
    const releaseBody = formatReleaseNotes({
      pkgName: pkg.name,
      version: section.version,
      date: section.date,
      body: section.body,
      repository,
      commitSha: sha,
      previousTag,
    });

    const result = await reconcilePostPublishRelease({
      repository,
      version: pkg.version,
      commitSha: sha,
      releaseBody,
      token: process.env.GITHUB_TOKEN,
    });

    console.log(
      `PASS: post-publish release ${result.tagName} (${result.status}) at ${result.commitSha}` +
        (result.releaseUrl ? ` -> ${result.releaseUrl}` : ""),
    );
    return;
  }

  console.error("Usage: node .github/scripts/releaseNotes.mjs <preview|publish-release>");
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch((err) => {
    console.error(`::error::${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
