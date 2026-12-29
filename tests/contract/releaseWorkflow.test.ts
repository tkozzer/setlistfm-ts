/**
 * @file releaseWorkflow.test.ts
 * @description Offline deterministic tests verifying the `dev -> preview -> main`
 * CI/release workflow policies, event/branch condition matrix, merged-PR provenance
 * checks, version bump & duplicate npm checks, and least-privilege OIDC configuration.
 * @author tkozzer
 * @module tests/contract/releaseWorkflow
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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
      const ciYaml = readFileSync(resolve(".github/workflows/ci.yml"), "utf-8");
      const releaseYaml = readFileSync(resolve(".github/workflows/release.yml"), "utf-8");
      const dependabotYaml = readFileSync(resolve(".github/dependabot.yml"), "utf-8");

      // CI runs on PRs to preview/main (no duplicate push triggers) and SHA-pins all actions
      expect(ciYaml).toContain("branches: [preview, main]");
      expect(ciYaml).not.toMatch(/^\s*push:/m);
      expect(ciYaml).toContain(
        "voidzero-dev/setup-vp@4cbb64a53e7dfdd97c7d96a8ba859a70b38ed060 # v1.23.3",
      );
      expect(ciYaml).toContain("persist-credentials: false");
      expect(ciYaml).toContain("github.base_ref == 'main'");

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
      expect(releaseYaml).toContain("environment: npm");
      expect(releaseYaml).toContain("id-token: write");
      expect(releaseYaml).toContain("sha256sum -c -");
      expect(releaseYaml).toContain(
        'npm publish "./release-artifact/$TARBALL_NAME" --access public --provenance --ignore-scripts',
      );
      // Keep third-party setup actions completely out of the OIDC-enabled publish job
      const publishSection = releaseYaml.slice(releaseYaml.indexOf("\n  publish:\n"));
      expect(publishSection).not.toContain("voidzero-dev/setup-vp");
      expect(releaseYaml).not.toContain("NPM_TOKEN");
      expect(releaseYaml).not.toContain("NODE_AUTH_TOKEN");
      expect(releaseYaml).not.toContain("SETLISTFM_API_KEY");

      // Dependabot targets preview (never main directly)
      expect(dependabotYaml).toContain("target-branch: preview");
    });
  });
});
