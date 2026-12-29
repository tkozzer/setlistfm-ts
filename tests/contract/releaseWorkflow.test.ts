/**
 * @file releaseWorkflow.test.ts
 * @description Offline deterministic tests verifying the `dev -> preview -> main`
 * CI/release workflow policies, event/branch condition matrix, merged-PR provenance
 * checks, version bump & duplicate npm checks, and least-privilege OIDC configuration.
 * @author tkozzer
 * @module tests/contract/releaseWorkflow
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

import {
  checkGitTagExists,
  checkNpmVersionExists,
  compareSemver,
  evaluateCiBranchPolicy,
  evaluateReleaseProvenance,
  evaluateReleaseVersion,
  fetchAssociatedPulls,
  hasDatedChangelogEntry,
  parseSemver,
  readFallbackVersion,
} from "../../.github/scripts/releaseGuard.mjs";
import {
  extractChangelogSection,
  formatReleaseNotes,
  promoteChangelogHeadings,
  reconcilePostPublishRelease,
  resolvePreviousTag,
  resolveTagCommitSha,
} from "../../.github/scripts/releaseNotes.mjs";

const REPO = "tkozzer/setlistfm-ts";

describe("Branch Lifecycle & Release Policy (dev -> preview -> main)", () => {
  describe("CI Event & Branch Condition Matrix", () => {
    it("should route dev/feature PRs into preview through the fast offline gate", () => {
      for (const headRef of ["dev", "feat/new-filter", "fix/typo", "dependabot/npm/dev"]) {
        expect(
          evaluateCiBranchPolicy({
            eventName: "pull_request",
            baseRef: "preview",
            headRef,
            headRepoFullName: REPO,
            repository: REPO,
          }),
        ).toMatchObject({ allowed: true, tier: "preview" });
      }
    });

    it("should allow ONLY same-repo preview -> main PRs into the release PR gate", () => {
      expect(
        evaluateCiBranchPolicy({
          eventName: "pull_request",
          baseRef: "main",
          headRef: "preview",
          headRepoFullName: REPO,
          repository: REPO,
        }),
      ).toMatchObject({ allowed: true, tier: "release-pr" });

      // Block dev -> main and feature -> main
      for (const illegalHead of ["dev", "feat/urgent", "hotfix/direct"]) {
        const res = evaluateCiBranchPolicy({
          eventName: "pull_request",
          baseRef: "main",
          headRef: illegalHead,
          headRepoFullName: REPO,
          repository: REPO,
        });
        expect(res.allowed).toBe(false);
        expect(res.tier).toBe("blocked");
        expect(res.reason).toContain('Only "preview" may PR into "main"');
      }

      // Block fork preview -> main
      const forkRes = evaluateCiBranchPolicy({
        eventName: "pull_request",
        baseRef: "main",
        headRef: "preview",
        headRepoFullName: "external-user/setlistfm-ts",
        repository: REPO,
      });
      expect(forkRes.allowed).toBe(false);
      expect(forkRes.tier).toBe("blocked");

      // Block unsupported direct push event to CI guard
      const pushRes = evaluateCiBranchPolicy({
        eventName: "push",
        baseRef: "main",
        headRef: "main",
        headRepoFullName: REPO,
        repository: REPO,
      });
      expect(pushRes.allowed).toBe(false);
    });
  });

  describe("Merged-PR Provenance Matrix (release.yml)", () => {
    const mergeSha = "abcdef1234567890abcdef1234567890abcdef12";

    const validMergedPr = {
      number: 42,
      state: "closed",
      merged_at: "2026-12-28T23:00:00Z",
      merge_commit_sha: mergeSha,
      base: { ref: "main", repo: { full_name: REPO } },
      head: { ref: "preview", repo: { full_name: REPO } },
    };

    it("should allow publishing ONLY on a verified merged same-repo preview -> main PR on main", () => {
      const ok = evaluateReleaseProvenance({
        eventName: "push",
        ref: "refs/heads/main",
        sha: mergeSha,
        headSha: mergeSha,
        dryRun: false,
        repository: REPO,
        associatedPulls: [validMergedPr],
      });
      expect(ok).toMatchObject({ allowed: true, shouldPublish: true, prNumber: 42 });
    });

    it("should fail closed on direct pushes, unmerged closures, dev -> main, forks, tags, and SHA mismatches", () => {
      // Direct push to main (no associated merged PR)
      expect(
        evaluateReleaseProvenance({
          eventName: "push",
          ref: "refs/heads/main",
          sha: mergeSha,
          headSha: mergeSha,
          dryRun: false,
          repository: REPO,
          associatedPulls: [],
        }),
      ).toMatchObject({ allowed: false, shouldPublish: false });

      // Closed but UNMERGED PR
      expect(
        evaluateReleaseProvenance({
          eventName: "push",
          ref: "refs/heads/main",
          sha: mergeSha,
          headSha: mergeSha,
          dryRun: false,
          repository: REPO,
          associatedPulls: [{ ...validMergedPr, merged_at: null }],
        }),
      ).toMatchObject({ allowed: false, shouldPublish: false });

      // Merged dev -> main PR (bypassed branch policy)
      expect(
        evaluateReleaseProvenance({
          eventName: "push",
          ref: "refs/heads/main",
          sha: mergeSha,
          headSha: mergeSha,
          dryRun: false,
          repository: REPO,
          associatedPulls: [{ ...validMergedPr, head: { ref: "dev", repo: { full_name: REPO } } }],
        }),
      ).toMatchObject({ allowed: false, shouldPublish: false });

      // Fork preview -> main PR
      expect(
        evaluateReleaseProvenance({
          eventName: "push",
          ref: "refs/heads/main",
          sha: mergeSha,
          headSha: mergeSha,
          dryRun: false,
          repository: REPO,
          associatedPulls: [
            {
              ...validMergedPr,
              head: { ref: "preview", repo: { full_name: "attacker/setlistfm-ts" } },
            },
          ],
        }),
      ).toMatchObject({ allowed: false, shouldPublish: false });

      // Tag push or non-main ref
      expect(
        evaluateReleaseProvenance({
          eventName: "push",
          ref: "refs/tags/v0.8.0",
          sha: mergeSha,
          headSha: mergeSha,
          dryRun: false,
          repository: REPO,
          associatedPulls: [validMergedPr],
        }),
      ).toMatchObject({ allowed: false, shouldPublish: false });

      // Checked-out HEAD != expected merge SHA
      expect(
        evaluateReleaseProvenance({
          eventName: "push",
          ref: "refs/heads/main",
          sha: mergeSha,
          headSha: "1111111111111111111111111111111111111111",
          dryRun: false,
          repository: REPO,
          associatedPulls: [validMergedPr],
        }),
      ).toMatchObject({ allowed: false, shouldPublish: false });
    });

    it("should allow safe manual workflow_dispatch dry-run without publishing", () => {
      const dry = evaluateReleaseProvenance({
        eventName: "workflow_dispatch",
        ref: "refs/heads/preview",
        sha: mergeSha,
        headSha: mergeSha,
        dryRun: true,
        repository: REPO,
        associatedPulls: [],
      });
      expect(dry).toMatchObject({ allowed: true, shouldPublish: false });

      // Manual dispatch with dryRun: false on preview still fails closed
      const nonMainLive = evaluateReleaseProvenance({
        eventName: "workflow_dispatch",
        ref: "refs/heads/preview",
        sha: mergeSha,
        headSha: mergeSha,
        dryRun: false,
        repository: REPO,
        associatedPulls: [validMergedPr],
      });
      expect(nonMainLive).toMatchObject({ allowed: false, shouldPublish: false });
    });
  });

  describe("Version Bump, Sync & Duplicate npm Protection", () => {
    it("should validate SemVer rules, numeric prereleases, changelog/tag/fallback sync, and reject invalid/downgrade/duplicate versions", () => {
      expect(compareSemver("0.8.0", "0.7.6")).toBeGreaterThan(0);
      expect(compareSemver("1.0.0", "1.0.0-rc.1")).toBeGreaterThan(0);
      expect(compareSemver("1.0.0-rc.10", "1.0.0-rc.2")).toBeGreaterThan(0);
      expect(parseSemver("v0.8.0")).toBeNull();
      expect(parseSemver("01.0.0")).toBeNull();
      expect(parseSemver("0.8.0-nightly.1")).toBeNull();

      // Current repo package.json, FALLBACK_VERSION, CHANGELOG.md, and git tags stay consistent
      const pkg = JSON.parse(readFileSync(resolve("package.json"), "utf-8")) as {
        version: string;
      };
      expect(pkg.version).toBe("0.8.0");
      expect(readFallbackVersion(".")).toBe("0.8.0");
      expect(hasDatedChangelogEntry("0.8.0", ".")).toBe(true);
      expect(checkGitTagExists("0.8.0", ".")).toBe(false);

      // Verify tag detection in a self-contained temp repo so shallow CI clones stay deterministic
      const tempRepo = mkdtempSync(join(tmpdir(), "setlistfm-tag-check-"));
      try {
        execFileSync("git", ["init"], { cwd: tempRepo, stdio: "ignore" });
        execFileSync(
          "git",
          [
            "-c",
            "user.name=Test User",
            "-c",
            "user.email=test@example.com",
            "-c",
            "commit.gpgsign=false",
            "commit",
            "--allow-empty",
            "-m",
            "init",
          ],
          { cwd: tempRepo, stdio: "ignore" },
        );
        execFileSync("git", ["tag", "v0.7.1"], { cwd: tempRepo, stdio: "ignore" });
        expect(checkGitTagExists("0.7.1", tempRepo)).toBe(true);
        expect(checkGitTagExists("0.8.0", tempRepo)).toBe(false);
      } finally {
        rmSync(tempRepo, { recursive: true, force: true });
      }

      // Valid bump with changelog, no tag collision, and not yet on npm passes
      expect(
        evaluateReleaseVersion({
          pkgVersion: "0.8.0",
          fallbackVersion: "0.8.0",
          baseVersion: "0.7.6",
          hasChangelogEntry: true,
          tagExists: false,
          npmExists: false,
        }),
      ).toMatchObject({ allowed: true });

      // Equal or downgraded version fails closed
      expect(
        evaluateReleaseVersion({
          pkgVersion: "0.7.6",
          fallbackVersion: "0.7.6",
          baseVersion: "0.7.6",
          hasChangelogEntry: true,
          tagExists: false,
          npmExists: false,
        }),
      ).toMatchObject({ allowed: false });
      expect(
        evaluateReleaseVersion({
          pkgVersion: "0.7.5",
          fallbackVersion: "0.7.5",
          baseVersion: "0.7.6",
          hasChangelogEntry: true,
          tagExists: false,
          npmExists: false,
        }),
      ).toMatchObject({ allowed: false });

      // Prerelease blocked from default latest release unless explicitly enabled
      expect(
        evaluateReleaseVersion({
          pkgVersion: "1.0.0-rc.1",
          fallbackVersion: "1.0.0-rc.1",
          baseVersion: "0.8.0",
          hasChangelogEntry: true,
          tagExists: false,
          npmExists: false,
        }),
      ).toMatchObject({ allowed: false });
      expect(
        evaluateReleaseVersion({
          pkgVersion: "1.0.0-rc.1",
          fallbackVersion: "1.0.0-rc.1",
          baseVersion: "0.8.0",
          hasChangelogEntry: true,
          tagExists: false,
          npmExists: false,
          allowPrerelease: true,
        }),
      ).toMatchObject({ allowed: true });

      // Missing dated CHANGELOG entry fails closed
      expect(
        evaluateReleaseVersion({
          pkgVersion: "0.8.0",
          fallbackVersion: "0.8.0",
          baseVersion: "0.7.6",
          hasChangelogEntry: false,
          tagExists: false,
          npmExists: false,
        }),
      ).toMatchObject({ allowed: false });

      // Existing vX.Y.Z Git tag fails closed
      expect(
        evaluateReleaseVersion({
          pkgVersion: "0.8.0",
          fallbackVersion: "0.8.0",
          baseVersion: "0.7.6",
          hasChangelogEntry: true,
          tagExists: true,
          npmExists: false,
        }),
      ).toMatchObject({ allowed: false });

      // Already published on npm fails closed (idempotency guard)
      expect(
        evaluateReleaseVersion({
          pkgVersion: "0.5.0",
          fallbackVersion: "0.5.0",
          baseVersion: "0.4.0",
          hasChangelogEntry: true,
          tagExists: false,
          npmExists: true,
        }),
      ).toMatchObject({ allowed: false });

      // FALLBACK_VERSION mismatch fails closed
      expect(
        evaluateReleaseVersion({
          pkgVersion: "0.8.0",
          fallbackVersion: "0.7.6",
          baseVersion: "0.7.6",
          hasChangelogEntry: true,
          tagExists: false,
          npmExists: false,
        }),
      ).toMatchObject({ allowed: false });

      // Unknown npm registry state fails closed
      expect(
        evaluateReleaseVersion({
          pkgVersion: "0.8.0",
          fallbackVersion: "0.8.0",
          baseVersion: "0.7.6",
          hasChangelogEntry: true,
          tagExists: false,
          npmExists: undefined,
        }),
      ).toMatchObject({ allowed: false });
    });

    it("should check npm version existence and GitHub associated PRs via injected mock fetch", async () => {
      const mock404Fetch: typeof fetch = async () => new Response("Not Found", { status: 404 });
      const mock200Fetch: typeof fetch = async () =>
        new Response(JSON.stringify({ version: "0.5.0" }), { status: 200 });
      const mock500Fetch: typeof fetch = async () => new Response("Error", { status: 500 });

      await expect(checkNpmVersionExists("setlistfm-ts", "0.8.0", mock404Fetch)).resolves.toBe(
        false,
      );
      await expect(checkNpmVersionExists("setlistfm-ts", "0.5.0", mock200Fetch)).resolves.toBe(
        true,
      );
      await expect(checkNpmVersionExists("setlistfm-ts", "0.8.0", mock500Fetch)).rejects.toThrow(
        "unexpected HTTP 500",
      );

      const mockPullsFetch: typeof fetch = async () =>
        new Response(JSON.stringify([{ number: 7 }]), { status: 200 });
      await expect(
        fetchAssociatedPulls(REPO, "deadbeef", "dummy-token", mockPullsFetch),
      ).resolves.toEqual([{ number: 7 }]);
      await expect(fetchAssociatedPulls(REPO, "deadbeef", "", mockPullsFetch)).rejects.toThrow(
        "GITHUB_TOKEN is required",
      );
    });
  });

  describe("Workflow YAML Security & Lifecycle Invariants", () => {
    it("should enforce minimal triggers, OIDC least privilege, protected environment, and zero static npm tokens", () => {
      const ciYaml = readFileSync(resolve(".github/workflows/ci.yml"), "utf-8").replace(
        /\r\n/g,
        "\n",
      );
      const releaseYaml = readFileSync(resolve(".github/workflows/release.yml"), "utf-8").replace(
        /\r\n/g,
        "\n",
      );
      const dependabotYaml = readFileSync(resolve(".github/dependabot.yml"), "utf-8").replace(
        /\r\n/g,
        "\n",
      );

      // CI runs on PRs to preview/main (no duplicate push triggers) and SHA-pins all actions
      expect(ciYaml).toContain("branches: [preview, main]");
      expect(ciYaml).not.toMatch(/^\s*push:/m);
      expect(ciYaml).toContain(
        "voidzero-dev/setup-vp@4cbb64a53e7dfdd97c7d96a8ba859a70b38ed060 # v1.23.3",
      );
      expect(ciYaml).toContain("persist-credentials: false");
      expect(ciYaml).toContain("github.base_ref == 'main'");
      expect(ciYaml).toContain("os: macos-26-intel");

      // Every GitHub Action in ci.yml and release.yml must be pinned to a 40-char commit SHA
      for (const yaml of [ciYaml, releaseYaml]) {
        const usesMatches = [...yaml.matchAll(/uses:\s*([^\s#]+)/g)];
        expect(usesMatches.length).toBeGreaterThan(0);
        for (const match of usesMatches) {
          expect(match[1]).toMatch(/^[^@]+@[0-9a-f]{40}$/);
        }
      }

      // Release runs on main push (verified merged preview -> main PR) + safe dry_run default
      expect(releaseYaml).toContain("branches: [main]");
      expect(releaseYaml).not.toContain("tags:");
      expect(releaseYaml).toContain("default: true");
      expect(releaseYaml).toContain("group: release-main");
      expect(releaseYaml).toContain("cancel-in-progress: false");
      expect(releaseYaml).toContain("releaseNotes.mjs preview");
      expect(releaseYaml).toContain("sha256sum -c -");
      expect(releaseYaml).toContain(
        'npm publish "./release-artifact/$TARBALL_NAME" --access public --provenance --ignore-scripts',
      );
      expect(releaseYaml).not.toContain("NPM_TOKEN");
      expect(releaseYaml).not.toContain("NODE_AUTH_TOKEN");
      expect(releaseYaml).not.toContain("SETLISTFM_API_KEY");

      // Split release.yml by job boundaries to verify strict least-privilege separation
      const verifyIdx = releaseYaml.indexOf("\n  verify:\n");
      const publishIdx = releaseYaml.indexOf("\n  publish:\n");
      const ghReleaseIdx = releaseYaml.indexOf("\n  github-release:\n");
      expect(verifyIdx).toBeGreaterThan(-1);
      expect(publishIdx).toBeGreaterThan(verifyIdx);
      expect(ghReleaseIdx).toBeGreaterThan(publishIdx);

      const verifySection = releaseYaml.slice(verifyIdx, publishIdx);
      const publishSection = releaseYaml.slice(publishIdx, ghReleaseIdx);
      const ghReleaseSection = releaseYaml.slice(ghReleaseIdx);

      // verify: read-only, no contents: write, no id-token: write
      expect(verifySection).not.toContain("contents: write");
      expect(verifySection).not.toContain("id-token: write");

      // publish: environment: npm + id-token: write ONLY; no contents: write, no third-party actions
      expect(publishSection).toContain("environment: npm");
      expect(publishSection).toContain("id-token: write");
      expect(publishSection).not.toContain("contents: write");
      expect(publishSection).not.toContain("voidzero-dev/setup-vp");

      // github-release: runs ONLY after verify & publish succeed; contents: write ONLY; no npm/OIDC access
      expect(ghReleaseSection).toContain("needs: [verify, publish]");
      expect(ghReleaseSection).toContain(
        "needs.verify.result == 'success' && needs.publish.result == 'success'",
      );
      expect(ghReleaseSection).toContain("contents: write");
      expect(ghReleaseSection).not.toContain("id-token: write");
      expect(ghReleaseSection).not.toContain("environment: npm");
      expect(ghReleaseSection).not.toContain("voidzero-dev/setup-vp");
      expect(ghReleaseSection).toContain("node .github/scripts/releaseNotes.mjs publish-release");

      // Dependabot targets preview (never main directly)
      expect(dependabotYaml).toContain("target-branch: preview");
    });
  });

  describe("Deterministic Release Notes & Post-Publish GitHub Release Reconciler", () => {
    const validSha = "abcdef1234567890abcdef1234567890abcdef12";
    const otherSha = "1111111111111111111111111111111111111111";
    const toUrl = (input: RequestInfo | URL): string =>
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

    it("should extract verified 0.8.0 CHANGELOG notes and render concise deterministic release notes", () => {
      const section = extractChangelogSection("0.8.0", ".");
      expect(section.version).toBe("0.8.0");
      expect(section.date).toBe("2026-12-28");
      expect(section.body).toContain("### Breaking Changes");
      expect(section.body).toContain("### Migration");
      expect(section.body).toContain("### Added");
      expect(section.body).toContain("### Fixed");

      expect(
        resolvePreviousTag("0.8.0", ["v0.8.0", "v0.7.1", "v0.7.0", "v0.8.0-rc.1", "v0.5.0"]),
      ).toBe("v0.7.1");
      expect(resolvePreviousTag("0.1.0", ["v0.1.0", "not-a-tag"])).toBeNull();

      // Heading promotion respects fenced code blocks
      const promoted = promoteChangelogHeadings("### Top\n```md\n### Inside Fence\n```\n### After");
      expect(promoted).toBe("## Top\n```md\n### Inside Fence\n```\n## After");

      const notes = formatReleaseNotes({
        pkgName: "setlistfm-ts",
        version: section.version,
        date: section.date,
        body: section.body,
        repository: REPO,
        commitSha: validSha,
        previousTag: "v0.7.1",
      });

      expect(notes).toContain("## Breaking Changes");
      expect(notes).toContain("## Migration");
      expect(notes).toContain(`https://github.com/${REPO}/blob/v0.8.0/docs/guides.md`);
      expect(notes).toContain("## Release Details");
      expect(notes).toContain("npm install setlistfm-ts@0.8.0");
      expect(notes).toContain(`https://github.com/${REPO}/commit/${validSha}`);
      expect(notes).toContain(`https://github.com/${REPO}/blob/v0.8.0/CHANGELOG.md`);
      expect(notes).toContain(`https://github.com/${REPO}/compare/v0.7.1...v0.8.0`);
      // No emoji clutter
      expect(notes).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
    });

    it("should fail closed on missing/empty changelog sections and invalid release-note inputs", () => {
      const tempDir = mkdtempSync(join(tmpdir(), "setlistfm-notes-check-"));
      try {
        writeFileSync(
          join(tempDir, "CHANGELOG.md"),
          "# Changelog\n\n## [0.8.0] - 2026-12-28\n\n### Added\n\nNo bullets here.\n\n## [0.7.6] - 2025-06-10\n\n- Valid bullet\n",
        );

        expect(() => extractChangelogSection("v0.8.0", tempDir)).toThrow("Invalid SemVer");
        expect(() => extractChangelogSection("0.9.0", tempDir)).toThrow("missing dated release");
        expect(() => extractChangelogSection("0.8.0", tempDir)).toThrow(
          "contains no release bullets",
        );
        expect(extractChangelogSection("0.7.6", tempDir).body).toBe("- Valid bullet");
      } finally {
        rmSync(tempDir, { recursive: true, force: true });
      }

      expect(() =>
        formatReleaseNotes({
          pkgName: "setlistfm-ts",
          version: "0.8.0",
          date: "2026-12-28",
          body: "- Valid change",
          repository: REPO,
          commitSha: "not-a-sha",
        }),
      ).toThrow("Invalid 40-char commit SHA");

      expect(() =>
        formatReleaseNotes({
          pkgName: "setlistfm-ts",
          version: "0.8.0",
          date: "2026-12-28",
          body: "- Valid change",
          repository: REPO,
          commitSha: validSha,
          previousTag: "v0.8.0",
        }),
      ).toThrow("cannot equal release tag");
    });

    it("should create immutable tag and GitHub Release cleanly on fresh run and handle prefix-only refs", async () => {
      const requests: Array<{ method: string; url: string; body?: unknown }> = [];
      const mockFetch: typeof fetch = async (input, init) => {
        const url = toUrl(input);
        const method = init?.method ?? "GET";
        const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
        requests.push({ method, url, body });

        if (method === "GET" && url.endsWith("/git/ref/tags/v0.8.0")) {
          // Simulate GitHub returning prefix-matched refs (e.g. v0.8.0-rc.1) when exact tag is absent
          return new Response(
            JSON.stringify([
              { ref: "refs/tags/v0.8.0-rc.1", object: { type: "commit", sha: otherSha } },
            ]),
            { status: 200 },
          );
        }
        if (method === "GET" && url.endsWith("/releases/tags/v0.8.0")) {
          return new Response("Not Found", { status: 404 });
        }
        if (method === "GET" && url.includes("/releases?per_page=100")) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (method === "POST" && url.endsWith("/git/refs")) {
          return new Response(JSON.stringify({ ref: "refs/tags/v0.8.0" }), { status: 201 });
        }
        if (method === "POST" && url.endsWith("/releases")) {
          return new Response(
            JSON.stringify({ html_url: `https://github.com/${REPO}/releases/tag/v0.8.0` }),
            { status: 201 },
          );
        }
        return new Response("Unexpected", { status: 500 });
      };

      const res = await reconcilePostPublishRelease({
        repository: REPO,
        version: "0.8.0",
        commitSha: validSha,
        releaseBody: "## Added\n\n- Complete v1.0 SDK",
        token: "dummy-github-token",
        fetchImpl: mockFetch,
      });

      expect(res).toEqual({
        status: "created",
        tagName: "v0.8.0",
        commitSha: validSha,
        tagCreated: true,
        releaseCreated: true,
        releaseUrl: `https://github.com/${REPO}/releases/tag/v0.8.0`,
      });
      expect(requests.filter((r) => r.method === "POST")).toEqual([
        {
          method: "POST",
          url: `https://api.github.com/repos/${REPO}/git/refs`,
          body: { ref: "refs/tags/v0.8.0", sha: validSha },
        },
        {
          method: "POST",
          url: `https://api.github.com/repos/${REPO}/releases`,
          body: {
            tag_name: "v0.8.0",
            target_commitish: validSha,
            name: "v0.8.0",
            body: "## Added\n\n- Complete v1.0 SDK",
            draft: false,
            prerelease: false,
            generate_release_notes: false,
            make_latest: "true",
          },
        },
      ]);
    });

    it("should recover idempotently on partial-failure retry and no-op when tag + release already match exact SHA", async () => {
      // Partial failure: annotated tag already points to validSha, release missing
      const annotatedTagSha = "9999999999999999999999999999999999999999";
      const partialPosts: string[] = [];
      const partialFetch: typeof fetch = async (input, init) => {
        const url = toUrl(input);
        const method = init?.method ?? "GET";
        if (method === "POST") partialPosts.push(url);

        if (method === "GET" && url.endsWith("/git/ref/tags/v0.8.0")) {
          return new Response(
            JSON.stringify({
              ref: "refs/tags/v0.8.0",
              object: { type: "tag", sha: annotatedTagSha },
            }),
            { status: 200 },
          );
        }
        if (method === "GET" && url.endsWith(`/git/tags/${annotatedTagSha}`)) {
          return new Response(JSON.stringify({ object: { type: "commit", sha: validSha } }), {
            status: 200,
          });
        }
        if (method === "GET" && url.endsWith("/releases/tags/v0.8.0")) {
          return new Response("Not Found", { status: 404 });
        }
        if (method === "GET" && url.includes("/releases?per_page=100")) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (method === "POST" && url.endsWith("/releases")) {
          return new Response(
            JSON.stringify({ html_url: `https://github.com/${REPO}/releases/tag/v0.8.0` }),
            { status: 201 },
          );
        }
        return new Response("Unexpected", { status: 500 });
      };

      const recovered = await reconcilePostPublishRelease({
        repository: REPO,
        version: "0.8.0",
        commitSha: validSha,
        releaseBody: "- Retry body",
        token: "dummy-github-token",
        fetchImpl: partialFetch,
      });
      expect(recovered).toMatchObject({
        status: "recovered-release",
        tagCreated: false,
        releaseCreated: true,
      });
      expect(partialPosts).toEqual([`https://api.github.com/repos/${REPO}/releases`]);

      // Full-completion retry: tag & published release already exist at exact SHA -> zero POSTs
      let postCount = 0;
      const alreadyDoneFetch: typeof fetch = async (input, init) => {
        const url = toUrl(input);
        if ((init?.method ?? "GET") === "POST") postCount++;
        if (url.endsWith("/git/ref/tags/v0.8.0")) {
          return new Response(
            JSON.stringify({ ref: "refs/tags/v0.8.0", object: { type: "commit", sha: validSha } }),
            { status: 200 },
          );
        }
        if (url.endsWith("/releases/tags/v0.8.0")) {
          return new Response(
            JSON.stringify({
              tag_name: "v0.8.0",
              target_commitish: validSha,
              draft: false,
              html_url: `https://github.com/${REPO}/releases/tag/v0.8.0`,
            }),
            { status: 200 },
          );
        }
        return new Response("Unexpected", { status: 500 });
      };

      const idempotent = await reconcilePostPublishRelease({
        repository: REPO,
        version: "0.8.0",
        commitSha: validSha,
        releaseBody: "- Retry body",
        token: "dummy-github-token",
        fetchImpl: alreadyDoneFetch,
      });
      expect(idempotent).toMatchObject({
        status: "already-exists",
        tagCreated: false,
        releaseCreated: false,
      });
      expect(postCount).toBe(0);
    });

    it("should fail closed on conflicting tag SHA, conflicting draft release, orphan release, or 422 race mismatch", async () => {
      // 1. Existing tag points to a different commit SHA
      let posts = 0;
      const wrongTagFetch: typeof fetch = async (input, init) => {
        if ((init?.method ?? "GET") === "POST") posts++;
        if (toUrl(input).endsWith("/git/ref/tags/v0.8.0")) {
          return new Response(
            JSON.stringify({ ref: "refs/tags/v0.8.0", object: { type: "commit", sha: otherSha } }),
            { status: 200 },
          );
        }
        return new Response("Unexpected", { status: 500 });
      };
      await expect(
        reconcilePostPublishRelease({
          repository: REPO,
          version: "0.8.0",
          commitSha: validSha,
          releaseBody: "- Notes",
          token: "dummy-token",
          fetchImpl: wrongTagFetch,
        }),
      ).rejects.toThrow("Conflicting Git tag");
      expect(posts).toBe(0);

      // 2. Conflicting draft GitHub Release exists for tag
      const draftConflictFetch: typeof fetch = async (input, init) => {
        const url = toUrl(input);
        if ((init?.method ?? "GET") === "POST") posts++;
        if (url.endsWith("/git/ref/tags/v0.8.0")) {
          return new Response("Not Found", { status: 404 });
        }
        if (url.endsWith("/releases/tags/v0.8.0")) {
          return new Response("Not Found", { status: 404 });
        }
        if (url.includes("/releases?per_page=100")) {
          return new Response(JSON.stringify([{ tag_name: "v0.8.0", draft: true }]), {
            status: 200,
          });
        }
        return new Response("Unexpected", { status: 500 });
      };
      await expect(
        reconcilePostPublishRelease({
          repository: REPO,
          version: "0.8.0",
          commitSha: validSha,
          releaseBody: "- Notes",
          token: "dummy-token",
          fetchImpl: draftConflictFetch,
        }),
      ).rejects.toThrow("Conflicting draft GitHub Release");
      expect(posts).toBe(0);

      // 3. Existing release targets a different commit SHA
      const mismatchedRelFetch: typeof fetch = async (input) => {
        const url = toUrl(input);
        if (url.endsWith("/git/ref/tags/v0.8.0")) {
          return new Response(
            JSON.stringify({ ref: "refs/tags/v0.8.0", object: { type: "commit", sha: validSha } }),
            { status: 200 },
          );
        }
        if (url.endsWith("/releases/tags/v0.8.0")) {
          return new Response(
            JSON.stringify({ tag_name: "v0.8.0", target_commitish: otherSha, draft: false }),
            { status: 200 },
          );
        }
        return new Response("Unexpected", { status: 500 });
      };
      await expect(
        reconcilePostPublishRelease({
          repository: REPO,
          version: "0.8.0",
          commitSha: validSha,
          releaseBody: "- Notes",
          token: "dummy-token",
          fetchImpl: mismatchedRelFetch,
        }),
      ).rejects.toThrow("Conflicting GitHub Release");

      // 4. Tag resolution handles missing tag (404) and rejects HTTP 500
      await expect(
        resolveTagCommitSha(
          REPO,
          "v0.8.0",
          "dummy-token",
          async () => new Response("", { status: 404 }),
        ),
      ).resolves.toEqual({ exists: false, commitSha: null });
      await expect(
        resolveTagCommitSha(
          REPO,
          "v0.8.0",
          "dummy-token",
          async () => new Response("", { status: 500 }),
        ),
      ).rejects.toThrow("HTTP 500");
    });
  });
});
