export type ChangelogSection = {
  version: string;
  date: string;
  body: string;
};

export type FormatReleaseNotesInput = {
  pkgName: string;
  version: string;
  date: string;
  body: string;
  repository: string;
  commitSha: string;
  previousTag?: string | null;
};

export type TagResolutionResult = {
  exists: boolean;
  commitSha: string | null;
};

export type ReconcilePostPublishReleaseInput = {
  repository: string;
  version: string;
  commitSha: string;
  releaseBody: string;
  token: string;
  fetchImpl?: typeof globalThis.fetch;
};

export type ReconcilePostPublishReleaseResult = {
  status: "created" | "recovered-release" | "already-exists";
  tagName: string;
  commitSha: string;
  tagCreated: boolean;
  releaseCreated: boolean;
  releaseUrl: string | null;
};

export function promoteChangelogHeadings(markdown: string, blobBaseUrl?: string | null): string;
export function extractChangelogSection(version: string, repoRoot?: string): ChangelogSection;
export function resolvePreviousTag(version: string, existingTags?: readonly string[]): string | null;
export function listLocalGitTags(repoRoot?: string): string[];
export function formatReleaseNotes(input: FormatReleaseNotesInput): string;
export function resolveTagCommitSha(
  repository: string,
  tagName: string,
  token: string,
  fetchImpl?: typeof globalThis.fetch,
): Promise<TagResolutionResult>;
export function reconcilePostPublishRelease(
  input: ReconcilePostPublishReleaseInput,
): Promise<ReconcilePostPublishReleaseResult>;
