export type ParsedSemver = {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
};

export type CiBranchPolicyInput = {
  eventName?: string;
  baseRef?: string;
  headRef?: string;
  headRepoFullName?: string;
  repository?: string;
};

export type CiBranchPolicyResult = {
  allowed: boolean;
  tier: "preview" | "release-pr" | "blocked";
  reason: string;
};

export type AssociatedPullRequest = {
  number?: number;
  state?: string;
  merged_at?: string | null;
  merge_commit_sha?: string | null;
  base?: { ref?: string; repo?: { full_name?: string } };
  head?: { ref?: string; repo?: { full_name?: string } };
};

export type ReleaseProvenanceInput = {
  eventName?: string;
  ref?: string;
  sha?: string;
  headSha?: string;
  dryRun?: boolean;
  repository?: string;
  associatedPulls?: readonly AssociatedPullRequest[];
};

export type ReleaseProvenanceResult = {
  allowed: boolean;
  shouldPublish: boolean;
  prNumber?: number;
  reason: string;
};

export type ReleaseVersionInput = {
  pkgVersion?: string;
  fallbackVersion?: string | null;
  baseVersion?: string | null;
  hasChangelogEntry?: boolean;
  tagExists?: boolean;
  npmExists?: boolean;
  allowPrerelease?: boolean;
};

export type ReleaseVersionResult = {
  allowed: boolean;
  reason: string;
};

export function parseSemver(version: string): ParsedSemver | null;
export function compareSemver(a: string, b: string): number;
export function evaluateCiBranchPolicy(input: CiBranchPolicyInput): CiBranchPolicyResult;
export function evaluateReleaseProvenance(input: ReleaseProvenanceInput): ReleaseProvenanceResult;
export function evaluateReleaseVersion(input: ReleaseVersionInput): ReleaseVersionResult;
export function readGitPackageVersion(gitRef?: string, repoRoot?: string): string | null;
export function checkGitTagExists(version: string, repoRoot?: string): boolean;
export function hasDatedChangelogEntry(version: string, repoRoot?: string): boolean;
export function readFallbackVersion(repoRoot?: string): string | null;
export function checkNpmVersionExists(
  pkgName: string,
  version: string,
  fetchImpl?: typeof globalThis.fetch,
): Promise<boolean>;
export function fetchAssociatedPulls(
  repository: string,
  sha: string,
  token: string,
  fetchImpl?: typeof globalThis.fetch,
): Promise<AssociatedPullRequest[]>;
